// Supabase Edge Function: send-daily-reminders
// Invoked every 30 minutes via pg_cron + pg_net with header `x-cron-secret`.
// Sends a gentle Web Push reminder to opted-in users who have NOT logged a real
// transaction today in their local timezone, and prunes expired 404/410 endpoints.

import {createClient} from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const DEFAULT_TIMEZONE = 'Asia/Manila';

interface ReminderPrefRow {
  user_id: string;
  enabled: boolean;
  reminder_hour: number;
  reminder_minute: number;
  timezone: string | null;
  last_reminded_local_date: string | null;
}

interface PushSubRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface TxRecordRow {
  data: {
    date?: string;
    isReconciliation?: boolean;
    isBalanceAdjustment?: boolean;
  } | null;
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
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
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

function isRealLoggedTransactionForDate(
  data: TxRecordRow['data'],
  localDate: string
): boolean {
  if (!data || data.date !== localDate) return false;
  if (data.isReconciliation || data.isBalanceAdjustment) return false;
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
  let checked = 0;
  let skippedAlreadyLogged = 0;
  let sent = 0;
  let pruned = 0;

  const {data: prefRows, error: prefErr} = await admin
    .from('reminder_preferences')
    .select('user_id, enabled, reminder_hour, reminder_minute, timezone, last_reminded_local_date')
    .eq('enabled', true);

  if (prefErr) {
    return jsonResponse({error: 'Failed to load reminder preferences', detail: prefErr.message}, 500);
  }

  const rows = (prefRows ?? []) as ReminderPrefRow[];

  for (const pref of rows) {
    checked += 1;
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

    // Smart skip check: query personal & shared transactions dated `localDate`
    const [personalRes, sharedRes] = await Promise.all([
      admin
        .from('user_records')
        .select('data')
        .eq('owner_id', pref.user_id)
        .eq('collection', 'transactions')
        .filter('data->>date', 'eq', localDate)
        .limit(20),
      admin
        .from('space_records')
        .select('data')
        .eq('owner_id', pref.user_id)
        .eq('collection', 'transactions')
        .filter('data->>date', 'eq', localDate)
        .limit(20),
    ]);

    const todayTxs: TxRecordRow[] = [
      ...((personalRes.data ?? []) as TxRecordRow[]),
      ...((sharedRes.data ?? []) as TxRecordRow[]),
    ];

    const hasRealEntryToday = todayTxs.some((row) =>
      isRealLoggedTransactionForDate(row.data, localDate)
    );

    if (hasRealEntryToday) {
      skippedAlreadyLogged += 1;
      await admin
        .from('reminder_preferences')
        .update({
          last_reminded_local_date: localDate,
          updated_at: now.toISOString(),
        })
        .eq('user_id', pref.user_id);
      continue;
    }

    const {data: subRows, error: subErr} = await admin
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .eq('user_id', pref.user_id)
      .limit(10);

    if (subErr || !subRows || subRows.length === 0) {
      continue;
    }

    const payload = JSON.stringify({
      title: 'Quick check-in',
      body: 'Anything to log today? Takes 5 seconds.',
      url: '/?quick-log=1',
      tag: `stakd-daily-reminder-${localDate}`,
    });

    let userDelivered = false;
    const expiredIds: string[] = [];

    for (const sub of subRows as PushSubRow[]) {
      if (!isAllowedPushEndpoint(sub.endpoint)) {
        expiredIds.push(sub.id);
        continue;
      }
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
        userDelivered = true;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as {statusCode?: unknown}).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    }

    if (expiredIds.length > 0) {
      const {error: delErr} = await admin
        .from('push_subscriptions')
        .delete()
        .in('id', expiredIds);
      if (!delErr) {
        pruned += expiredIds.length;
      }
    }

    if (userDelivered) {
      await admin
        .from('reminder_preferences')
        .update({
          last_reminded_local_date: localDate,
          updated_at: now.toISOString(),
        })
        .eq('user_id', pref.user_id);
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
