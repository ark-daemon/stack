// Supabase Edge Function: send-push-reminders
// Schedule daily via pg_cron or Supabase Scheduled Functions (e.g., 8:00 AM PHT / 00:00 UTC).
// Required Secrets (supabase secrets set ...):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (e.g. mailto:hello@stakd.app)
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:alerts@stakd.app';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', {status: 405});
  }

  if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey) {
    return new Response(
      JSON.stringify({error: 'Missing Supabase or VAPID environment secrets'}),
      {status: 500, headers: {'Content-Type': 'application/json'}}
    );
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  const admin = createClient(supabaseUrl, serviceRoleKey);

  const today = new Date();
  const todayISO = today.toISOString().slice(0, 10);
  const plus2 = new Date(today.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);

  const {data: subs, error: subErr} = await admin.from('push_subscriptions').select('*');
  if (subErr || !subs || subs.length === 0) {
    return new Response(JSON.stringify({sent: 0}), {
      headers: {'Content-Type': 'application/json'},
    });
  }

  const userIds = Array.from(new Set(subs.map((s) => s.user_id)));
  let sent = 0;

  for (const uid of userIds) {
    const {data: recRows} = await admin
      .from('user_records')
      .select('data')
      .eq('owner_id', uid)
      .eq('collection', 'recurringItems');

    const dueItems = (recRows ?? [])
      .map((r) => r.data as {title?: string; status?: string; nextDueDate?: string; amount?: number; currency?: string})
      .filter((item) => item.status === 'active' && item.nextDueDate && item.nextDueDate <= plus2);

    if (dueItems.length === 0) continue;

    const first = dueItems[0];
    const body =
      dueItems.length === 1
        ? `${first.title} (${first.currency ?? 'PHP'} ${Number(first.amount ?? 0).toLocaleString()}) is due ${first.nextDueDate === todayISO ? 'today' : first.nextDueDate}.`
        : `${first.title} and ${dueItems.length - 1} other recurring bill${dueItems.length > 2 ? 's' : ''} are due soon.`;

    const payload = JSON.stringify({
      title: 'stakd · Bill Reminder',
      body,
      url: '/',
      tag: `stakd-due-${todayISO}`,
    });

    const userSubs = subs.filter((s) => s.user_id === uid);
    for (const sub of userSubs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {p256dh: sub.p256dh, auth: sub.auth},
          },
          payload
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode = (err as {statusCode?: number})?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
        }
      }
    }
  }

  return new Response(JSON.stringify({sent}), {
    headers: {'Content-Type': 'application/json'},
  });
});
