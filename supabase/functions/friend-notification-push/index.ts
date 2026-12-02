// Database Webhook target for INSERT on public.friend_notifications.
// Deploy with JWT verification disabled; this handler authenticates the
// dedicated webhook secret and reads the notification again from Postgres.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { equalSecret, json, sendExpoPush, uuidPattern, type PushDevice } from '../_shared/expoPush.ts';

type WebhookPayload = {
  type?: string;
  schema?: string;
  table?: string;
  record?: { id?: unknown };
};

type ClaimedPush = {
  id: string;
  kind: 'friend_request' | 'friend_accepted';
  actor_nickname: string;
  source_request_id: string;
  tokens: PushDevice[];
};

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const webhookSecret = Deno.env.get('FRIEND_NOTIFICATIONS_WEBHOOK_SECRET');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!webhookSecret || !supabaseUrl || !serviceKey) {
    return json(503, { error: 'server_not_configured' });
  }
  if (!equalSecret(request.headers.get('x-webhook-secret'), webhookSecret)) {
    return json(401, { error: 'unauthorized' });
  }

  let webhook: WebhookPayload | null;
  try {
    const raw = await request.text();
    if (raw.length > 32_768) return json(413, { error: 'payload_too_large' });
    webhook = JSON.parse(raw) as WebhookPayload | null;
  } catch {
    return json(400, { error: 'invalid_payload' });
  }
  const notificationId = webhook?.record?.id;
  if (webhook?.type !== 'INSERT' || webhook.schema !== 'public' ||
      webhook.table !== 'friend_notifications' ||
      typeof notificationId !== 'string' || !uuidPattern.test(notificationId)) {
    return json(400, { error: 'invalid_event' });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.rpc('claim_friend_notification_push', {
    notification_id: notificationId,
  });
  if (error) return json(500, { error: 'claim_failed' });
  if (!data) return json(200, { attempted: false, reason: 'already_claimed_or_missing' });

  const push = data as ClaimedPush;
  if (!Array.isArray(push.tokens) || push.tokens.length === 0) {
    return json(200, { attempted: true, deviceCount: 0 });
  }

  const title = push.kind === 'friend_request' ? '친구 요청' : '친구가 되었어요';
  const body = push.kind === 'friend_request'
    ? `${push.actor_nickname}님이 친구 요청을 보냈어요.`
    : `${push.actor_nickname}님이 친구 요청을 수락했어요.`;
  const { accepted, failed } = await sendExpoPush(admin, push.tokens, {
    title,
    body,
    androidChannelId: 'friend-updates',
    data: {
      notificationId: push.id,
      kind: push.kind,
      sourceRequestId: push.source_request_id,
    },
  });
  // Counts are safe to expose to the webhook caller; tokens and Expo errors are not.
  return json(200, { attempted: true, deviceCount: push.tokens.length, accepted, failed });
});
