// Supabase Edge Function: send-daily-reminders
// Invoked every 30 minutes via pg_cron + pg_net with header `x-cron-secret`.
// Sends a gentle Web Push reminder to opted-in users who have NOT logged a real
// transaction today in their local timezone, and prunes expired 404/410 endpoints.

import {createClient} from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const DEFAULT_TIMEZONE = 'Asia/Manila';
const PREF_PAGE_SIZE = 1000;
const SUB_PAGE_SIZE = 1000;
const MAX_SUBS_PER_USER = 10;
// 100 UUIDs stays well under 8 KB PostgREST/proxy URL length limits even when commas encode as %2C.
const IN_CHUNK_SIZE = 100;
const TX_CHECK_CONCURRENCY = 16;
const PUSH_CONCURRENCY = 20;
const TX_LIMIT_PER_TABLE = 20;
const TX_SELECT =
  'date:data->>date,isReconciliation:data->>isReconciliation,isBalanceAdjustment:data->>isBalanceAdjustment';

interface ReminderPrefRow {
  user_id: string;
  enabled: boolean;
  reminder_hour: number;
  reminder_minute: number;
  timezone: string | null;
  last_reminded_local_date: string | null;
}

interface DueUser {
  userId: string;
  localDate: string;
}

interface PushSubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface TxProjectionRow {
  date?: string | null;
  isReconciliation?: boolean | string | null;
  isBalanceAdjustment?: boolean | string | null;
}

const dateTimeFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getDateTimeFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = dateTimeFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    dateTimeFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

function getLocalDateTimeParts(
  now: Date,
  timeZone: string
): {localDate: string; hour: number; minute: number} {
  const resolveWithTz = (tz: string) => {
    const formatter = getDateTimeFormatter(tz);
    const parts = formatter.formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const rawHour = Number(get('hour'));
    const rawMinute = Number(get('minute'));
    return {
      localDate: `${get('year')}-${get('month')}-${get('day')}`,
      hour: Number.isFinite(rawHour) ? rawHour % 24 : 0,
      minute: Number.isFinite(rawMinute) ? rawMinute : 0,
    };
  };

  try {
    return resolveWithTz(timeZone || DEFAULT_TIMEZONE);
  } catch {
    return resolveWithTz(DEFAULT_TIMEZONE);
  }
}

function isWithinReminderSlot(
  localHour: number,
  localMinute: number,
  targetHour: number,
  targetMinute: number
): boolean {
  const normHour = Math.max(0, Math.min(23, Math.floor(targetHour)));
  const normMin = targetMinute >= 30 ? 30 : 0;
  if (localHour !== normHour) return false;
  if (normMin === 0) return localMinute >= 0 && localMinute < 30;
  return localMinute >= 30 && localMinute < 60;
}

function isTruthyFlag(value: boolean | string | null | undefined): boolean {
  return value === true || value === 'true';
}

function isRealLoggedTransactionForDate(
  row: TxProjectionRow | null | undefined,
  localDate: string
): boolean {
  if (!row || row.date !== localDate) return false;
  if (isTruthyFlag(row.isReconciliation) || isTruthyFlag(row.isBalanceAdjustment)) {
    return false;
  }
  return true;
}

function isAllowedPushEndpoint(rawUrl: string): boolean {
  if (!rawUrl || rawUrl.length < 16 || rawUrl.length > 2048) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'fcm.googleapis.com' ||
      host === 'android.googleapis.com' ||
      host === 'updates.push.services.mozilla.com' ||
      host === 'web.push.apple.com' ||
      host.endsWith('.push.apple.com') ||
      host.endsWith('.push.services.mozilla.com') ||
      host.endsWith('.notify.windows.com') ||
      host.endsWith('.push.opera.com')
    );
  } catch {
    return false;
  }
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  let nextIndex = 0;
  await Promise.all(
    Array.from({length: workerCount}, async () => {
      while (true) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        if (currentIndex >= items.length) break;
        await worker(items[currentIndex]);
      }
    })
  );
}

function addUserToDateMap(
  map: Map<string, Set<string>>,
  localDate: string,
  userId: string
): void {
  let users = map.get(localDate);
  if (!users) {
    users = new Set<string>();
    map.set(localDate, users);
  }
  users.add(userId);
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'Content-Type': 'application/json'},
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({error: 'Method not allowed'}, 405);
  }

  const expectedSecret = (Deno.env.get('CRON_SECRET') ?? '').trim();
  const providedSecret = (req.headers.get('x-cron-secret') ?? '').trim();
  if (!expectedSecret || !providedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({error: 'Unauthorized'}, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const vapidPublicKey = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim();
  const vapidPrivateKey = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim();
  const vapidSubject = (Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@stakd.app').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({error: 'Missing Supabase server credentials'}, 500);
  }
  if (!vapidPublicKey || !vapidPrivateKey) {
    return jsonResponse({error: 'Missing VAPID keys'}, 500);
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {persistSession: false, autoRefreshToken: false},
  });

  const now = new Date();
  let skippedAlreadyLogged = 0;
  let sent = 0;
  let pruned = 0;

  // 1. Paginate all enabled reminder preferences deterministically so users
  //    beyond PostgREST's 1,000-row cap are never silently skipped.
  const prefRows: ReminderPrefRow[] = [];
  let prefOffset = 0;
  while (true) {
    const {data, error: prefErr} = await admin
      .from('reminder_preferences')
      .select('user_id, enabled, reminder_hour, reminder_minute, timezone, last_reminded_local_date')
      .eq('enabled', true)
      .order('user_id', {ascending: true})
      .range(prefOffset, prefOffset + PREF_PAGE_SIZE - 1);

    if (prefErr) {
      return jsonResponse({error: 'Failed to load reminder preferences', detail: prefErr.message}, 500);
    }

    const page = (data ?? []) as ReminderPrefRow[];
    prefRows.push(...page);
    if (page.length < PREF_PAGE_SIZE) break;
    prefOffset += PREF_PAGE_SIZE;
  }

  const checked = prefRows.length;

  // 2. Filter due users in memory using each user's local timezone slot and idempotency date.
  const dueUsers: DueUser[] = [];
  const seenDueUserIds = new Set<string>();
  for (const pref of prefRows) {
    const {localDate, hour: localHour, minute: localMinute} = getLocalDateTimeParts(
      now,
      pref.timezone || DEFAULT_TIMEZONE
    );

    if (!isWithinReminderSlot(localHour, localMinute, pref.reminder_hour, pref.reminder_minute)) {
      continue;
    }

    if (pref.last_reminded_local_date === localDate) {
      continue;
    }

    if (seenDueUserIds.has(pref.user_id)) {
      continue;
    }
    seenDueUserIds.add(pref.user_id);
    dueUsers.push({userId: pref.user_id, localDate});
  }

  if (dueUsers.length === 0) {
    return jsonResponse({
      ok: true,
      checked,
      skippedAlreadyLogged,
      sent,
      pruned,
    });
  }

  // 3. Batch-fetch push subscriptions BEFORE checking transactions so unsubscribed
  //    users are skipped with zero transaction queries.
  const subsByUserId = new Map<string, PushSubRow[]>();
  const seenSubIds = new Set<string>();
  const dueUserIdChunks = chunkArray(
    dueUsers.map((u) => u.userId),
    IN_CHUNK_SIZE
  );

  for (const chunk of dueUserIdChunks) {
    let subOffset = 0;
    while (true) {
      const {data, error: subErr} = await admin
        .from('push_subscriptions')
        .select('id, user_id, endpoint, p256dh, auth')
        .in('user_id', chunk)
        .order('id', {ascending: true})
        .range(subOffset, subOffset + SUB_PAGE_SIZE - 1);

      if (subErr) {
        console.error('Failed to load push subscriptions chunk:', subErr.message);
        break;
      }

      const page = (data ?? []) as PushSubRow[];
      for (const sub of page) {
        if (seenSubIds.has(sub.id)) continue;
        seenSubIds.add(sub.id);
        let list = subsByUserId.get(sub.user_id);
        if (!list) {
          list = [];
          subsByUserId.set(sub.user_id, list);
        }
        if (list.length < MAX_SUBS_PER_USER) {
          list.push(sub);
        }
      }

      if (page.length < SUB_PAGE_SIZE) break;
      subOffset += SUB_PAGE_SIZE;
    }
  }

  const subscribedDueUsers = dueUsers.filter((u) => {
    const subs = subsByUserId.get(u.userId);
    return subs !== undefined && subs.length > 0;
  });

  // 4. Smart skip check: query only narrow JSONB fields with bounded concurrency.
  //    Avoid SQL .neq() on JSONB booleans because NULL drops normal transactions.
  const usersToRemind: {userId: string; localDate: string; subs: PushSubRow[]}[] = [];
  const markRemindedByDate = new Map<string, Set<string>>();

  await runWithConcurrency(subscribedDueUsers, TX_CHECK_CONCURRENCY, async ({userId, localDate}) => {
    const [personalRes, sharedRes] = await Promise.all([
      admin
        .from('user_records')
        .select(TX_SELECT)
        .eq('owner_id', userId)
        .eq('collection', 'transactions')
        .filter('data->>date', 'eq', localDate)
        .limit(TX_LIMIT_PER_TABLE),
      admin
        .from('space_records')
        .select(TX_SELECT)
        .eq('owner_id', userId)
        .eq('collection', 'transactions')
        .filter('data->>date', 'eq', localDate)
        .limit(TX_LIMIT_PER_TABLE),
    ]);

    const todayTxs: TxProjectionRow[] = [
      ...((personalRes.data ?? []) as TxProjectionRow[]),
      ...((sharedRes.data ?? []) as TxProjectionRow[]),
    ];

    const hasRealEntryToday = todayTxs.some((row) =>
      isRealLoggedTransactionForDate(row, localDate)
    );

    if (hasRealEntryToday) {
      skippedAlreadyLogged += 1;
      addUserToDateMap(markRemindedByDate, localDate, userId);
      return;
    }

    if (personalRes.error || sharedRes.error) {
      console.error(
        'Failed to check daily transactions for user:',
        userId,
        personalRes.error?.message ?? null,
        sharedRes.error?.message ?? null
      );
      return;
    }

    const subs = subsByUserId.get(userId);
    if (subs && subs.length > 0) {
      usersToRemind.push({userId, localDate, subs});
    }
  });

  // 5. Send Web Push notifications with bounded concurrency and collect expired endpoints.
  const payloadByDate = new Map<string, string>();
  const getPayloadForDate = (localDate: string): string => {
    let payload = payloadByDate.get(localDate);
    if (!payload) {
      payload = JSON.stringify({
        title: 'Quick check-in',
        body: 'Anything to log today? Takes 5 seconds.',
        url: '/?quick-log=1',
        tag: `stakd-daily-reminder-${localDate}`,
      });
      payloadByDate.set(localDate, payload);
    }
    return payload;
  };

  interface PushTask {
    userId: string;
    localDate: string;
    sub: PushSubRow;
    payload: string;
  }

  const expiredIdSet = new Set<string>();
  const pushTasks: PushTask[] = [];

  for (const user of usersToRemind) {
    const payload = getPayloadForDate(user.localDate);
    for (const sub of user.subs) {
      if (!isAllowedPushEndpoint(sub.endpoint)) {
        expiredIdSet.add(sub.id);
        continue;
      }
      pushTasks.push({
        userId: user.userId,
        localDate: user.localDate,
        sub,
        payload,
      });
    }
  }

  await runWithConcurrency(pushTasks, PUSH_CONCURRENCY, async ({userId, localDate, sub, payload}) => {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {p256dh: sub.p256dh, auth: sub.auth},
        },
        payload,
        {TTL: 3600, urgency: 'normal'}
      );
      sent += 1;
      addUserToDateMap(markRemindedByDate, localDate, userId);
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as {statusCode?: unknown}).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        expiredIdSet.add(sub.id);
      }
    }
  });

  // 6. Batch-delete expired push subscriptions in chunks.
  const expiredIdChunks = chunkArray(Array.from(expiredIdSet), IN_CHUNK_SIZE);
  for (const chunk of expiredIdChunks) {
    const {error: delErr} = await admin
      .from('push_subscriptions')
      .delete()
      .in('id', chunk);

    if (delErr) {
      console.error('Failed to prune expired push subscriptions chunk:', delErr.message);
    } else {
      pruned += chunk.length;
    }
  }

  // 7. Batch-update last_reminded_local_date grouped by localDate in chunks.
  const nowIso = now.toISOString();
  for (const [localDate, userIds] of markRemindedByDate.entries()) {
    const userIdChunks = chunkArray(Array.from(userIds), IN_CHUNK_SIZE);
    for (const chunk of userIdChunks) {
      const {error: updateErr} = await admin
        .from('reminder_preferences')
        .update({
          last_reminded_local_date: localDate,
          updated_at: nowIso,
        })
        .in('user_id', chunk);

      if (updateErr) {
        console.error(
          'Failed to batch-update last_reminded_local_date:',
          localDate,
          updateErr.message
        );
      }
    }
  }

  return jsonResponse({
    ok: true,
    checked,
    skippedAlreadyLogged,
    sent,
    pruned,
  });
});
