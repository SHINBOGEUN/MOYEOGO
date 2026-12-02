// Database Webhook target for INSERT on public.group_notifications.
// Deploy with JWT verification disabled; this handler authenticates the
// dedicated webhook secret and reads the notification again from Postgres.
// Settlement amounts and push tokens are never logged or returned.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { equalSecret, json, sendExpoPush, uuidPattern, type PushDevice } from '../_shared/expoPush.ts';
import { groupNotificationChannel, groupPushMessage } from '../_shared/groupPushMessage.ts';

type WebhookPayload = {
  type?: string;
  schema?: string;
  table?: string;
  record?: { id?: unknown };
};

type ClaimedGroupPush = {
  id: string;
  type: string;
  groupId: string | null;
  groupDbId: string | null;
  groupName: string | null;
  memberName: string | null;
  tripId: string | null;
  tripName: string | null;
  settlementRequestId: string | null;
  tokens: PushDevice[];
};

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const webhookSecret = Deno.env.get('GROUP_NOTIFICATIONS_WEBHOOK_SECRET');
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
      webhook.table !== 'group_notifications' ||
      typeof notificationId !== 'string' || !uuidPattern.test(notificationId)) {
    return json(400, { error: 'invalid_event' });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.rpc('claim_group_notification_push', {
    notification_id: notificationId,
  });
  if (error) return json(500, { error: 'claim_failed' });
  if (!data) return json(200, { attempted: false, reason: 'already_claimed_or_missing' });

  const push = data as ClaimedGroupPush;
  if (!Array.isArray(push.tokens) || push.tokens.length === 0) {
    return json(200, { attempted: true, deviceCount: 0 });
  }
  const message = groupPushMessage(push);
  if (!message) return json(200, { attempted: true, deviceCount: 0, reason: 'unsupported_type' });

  const { accepted, failed } = await sendExpoPush(admin, push.tokens, {
    ...message,
    androidChannelId: groupNotificationChannel,
    data: {
      notificationId: push.id,
      kind: push.type,
      groupId: push.groupId,
      groupDbId: push.groupDbId,
      tripId: push.tripId,
    },
  });
  // Counts are safe to expose to the webhook caller; tokens and Expo errors are not.
  return json(200, { attempted: true, deviceCount: push.tokens.length, accepted, failed });
});
