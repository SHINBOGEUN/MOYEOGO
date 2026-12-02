// Shared Expo push sending for Database Webhook Edge Functions.
// Tokens, message bodies and Expo error details never leave this module.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export type PushDevice = {
  token: string;
  platform: 'ios' | 'android';
  deviceId?: string;
  lastSeenAt?: string;
};

export type PushMessage = {
  title: string;
  body: string;
  androidChannelId: string;
  data: Record<string, string | null>;
};

type ExpoTicket = {
  status?: string;
  details?: { error?: string };
};

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const expoTokenPattern = /^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{16,200}\]$/;

export function equalSecret(actual: string | null, expected: string): boolean {
  if (!actual) return false;
  const a = new TextEncoder().encode(actual);
  const b = new TextEncoder().encode(expected);
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return difference === 0;
}

export function json(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

// The caller must claim the event in the database before calling this, so a
// replay cannot send the same notification again, even after a timeout.
export async function sendExpoPush(
  admin: SupabaseClient,
  devices: PushDevice[],
  message: PushMessage,
): Promise<{ accepted: number; failed: number }> {
  const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (expoAccessToken) headers.Authorization = `Bearer ${expoAccessToken}`;
  const validDevices = devices.filter((device) =>
    device && expoTokenPattern.test(device.token) && (device.platform === 'ios' || device.platform === 'android'));
  let accepted = 0;
  let failed = devices.length - validDevices.length;

  for (let start = 0; start < validDevices.length; start += 100) {
    const batch = validDevices.slice(start, start + 100);
    const messages = batch.map((device) => ({
      to: device.token,
      title: message.title,
      body: message.body,
      sound: 'default',
      ...(device.platform === 'android' ? { channelId: message.androidChannelId } : {}),
      data: message.data,
    }));

    let tickets: ExpoTicket[];
    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST', headers, body: JSON.stringify(messages), signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) { failed += batch.length; continue; }
      const payload = await response.json() as { data?: ExpoTicket[] | ExpoTicket };
      tickets = Array.isArray(payload.data) ? payload.data : payload.data && batch.length === 1 ? [payload.data] : [];
    } catch {
      failed += batch.length;
      continue;
    }
    const disabledAt = new Date().toISOString();
    for (const [index, device] of batch.entries()) {
      const ticket = tickets[index];
      if (ticket?.status === 'ok') {
        accepted++;
        continue;
      }
      failed++;
      if (ticket?.details?.error === 'DeviceNotRegistered' && device.deviceId && device.lastSeenAt) {
        // A response for the previous registration must not disable a newer one.
        const { error } = await admin.from('user_devices').update({ disabled_at: disabledAt })
          .eq('id', device.deviceId).eq('last_seen_at', device.lastSeenAt).is('disabled_at', null);
        if (error) console.error('push_device_disable_failed');
      }
    }
  }
  return { accepted, failed };
}
