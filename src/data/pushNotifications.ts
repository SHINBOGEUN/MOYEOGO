import type { SupabaseClient } from '@supabase/supabase-js';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { Platform } from 'react-native';

const tokenStorageKey = 'moyeogo:expo-push-token:v1';
const pendingTokenStorageKey = 'moyeogo:expo-push-token-pending:v1';
export const friendNotificationChannel = 'friend-updates';
export const groupNotificationChannel = 'group-updates';

type StoredPushToken = { userId: string; token: string };
type PendingPushToken = { userId: string | null; token: string };
type PushRegistrationResult = 'registered' | 'permission-denied' | 'cancelled' | 'unsupported';

// Native (FCM/APNs) token used by the latest registration in this app session.
let lastDevicePushToken: string | null = null;
let pushMutation: Promise<void> = Promise.resolve();

function supportsPushTokens(): boolean {
  return Platform.OS === 'ios' || (Platform.OS === 'android' && !isRunningInExpoGo());
}

function mutatePushTokens<T>(operation: () => Promise<T>): Promise<T> {
  const result = pushMutation.then(operation);
  pushMutation = result.then(() => undefined, () => undefined);
  return result;
}

function deviceTokenKey(devicePushToken: Notifications.DevicePushToken): string {
  return `${devicePushToken.type}:${typeof devicePushToken.data === 'string' ? devicePushToken.data : JSON.stringify(devicePushToken.data)}`;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function storedToken(): Promise<StoredPushToken | null> {
  const raw = await Storage.getItem(tokenStorageKey);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredPushToken;
    return typeof parsed.userId === 'string' && typeof parsed.token === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

async function pendingToken(): Promise<PendingPushToken | null> {
  const raw = await Storage.getItem(pendingTokenStorageKey);
  if (!raw) return null;
  // Earlier builds stored just the token string.
  if (!raw.startsWith('{')) return { userId: null, token: raw };
  try {
    const parsed = JSON.parse(raw) as StoredPushToken;
    return typeof parsed.userId === 'string' && typeof parsed.token === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

async function pushAccessToken(client: SupabaseClient, userId: string, isCurrent: () => boolean) {
  if (!isCurrent()) return null;
  const { data, error } = await client.auth.getSession();
  if (!isCurrent()) return null;
  if (error) throw error;
  if (data.session?.user.id !== userId) throw new Error('Push session changed');
  return data.session.access_token;
}

async function removeTokens(
  client: SupabaseClient,
  userId: string,
  isCurrent: () => boolean,
  stored: StoredPushToken | null,
  pending: PendingPushToken | null,
): Promise<void> {
  for (const token of new Set([stored?.token, pending?.token].filter((value): value is string => Boolean(value)))) {
    const accessToken = await pushAccessToken(client, userId, isCurrent);
    if (!accessToken || !isCurrent()) return;
    const { error } = await client.rpc('unregister_my_push_token', { push_token: token })
      .setHeader('Authorization', `Bearer ${accessToken}`);
    // Propagate the failure and keep this token until the server confirms removal on retry.
    if (error) throw error;
    if (stored?.token === token) await Storage.removeItem(tokenStorageKey);
    if (pending?.token === token) await Storage.removeItem(pendingTokenStorageKey);
  }
}

export async function unregisterPushToken(
  client: SupabaseClient,
  userId: string,
  isCurrent = () => true,
): Promise<void> {
  await mutatePushTokens(async () => {
    await removeTokens(client, userId, isCurrent, await storedToken(), await pendingToken());
  });
}

export async function clearStalePushToken(
  client: SupabaseClient,
  currentUserId: string,
  isCurrent = () => true,
): Promise<void> {
  await mutatePushTokens(async () => {
    const previous = await storedToken();
    const pending = await pendingToken();
    await removeTokens(
      client, currentUserId, isCurrent,
      previous?.userId !== currentUserId ? previous : null,
      pending?.userId !== currentUserId ? pending : null,
    );
  });
}

export async function registerPushToken(
  client: SupabaseClient,
  userId: string,
  isCurrent = () => true,
  rotatedDeviceToken?: Notifications.DevicePushToken,
): Promise<PushRegistrationResult> {
  if (!supportsPushTokens()) return 'unsupported';
  const platform = Platform.OS;
  await clearStalePushToken(client, userId, isCurrent);
  if (!isCurrent()) return 'cancelled';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(friendNotificationChannel, {
      name: '친구 알림',
      importance: Notifications.AndroidImportance.HIGH,
    });
    await Notifications.setNotificationChannelAsync(groupNotificationChannel, {
      name: '모임·정산 알림',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!isCurrent()) return 'cancelled';
  if (permission.canAskAgain && !permission.granted && permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!isCurrent()) return 'cancelled';
  if (!permission.granted && permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL) {
    // Permission turned off in OS settings: stop the server sending to this device.
    await unregisterPushToken(client, userId, isCurrent);
    return 'permission-denied';
  }

  const projectId = Constants.easConfig?.projectId
    ?? Constants.expoConfig?.extra?.eas?.projectId
    ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (!projectId) throw new Error('EAS project ID is required for push notifications');
  const devicePushToken = rotatedDeviceToken ?? await Notifications.getDevicePushTokenAsync();
  if (!isCurrent()) return 'cancelled';
  lastDevicePushToken = deviceTokenKey(devicePushToken);
  const token = (await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken })).data;
  // Serialize only local and server changes so logout can finish while Expo
  // is still waiting for permission, a native token, or a network response.
  return mutatePushTokens(async () => {
    if (!isCurrent()) return 'cancelled';
    const old = await storedToken();
    const pending = await pendingToken();
    if (pending && pending.token !== token) {
      await removeTokens(client, userId, isCurrent, old?.token === pending.token ? old : null, pending);
    }
    const registration = { userId, token } satisfies StoredPushToken;
    if (!isCurrent()) return 'cancelled';
    // Retain both the last confirmed token and the in-flight token until the server responds.
    await Storage.setItem(pendingTokenStorageKey, JSON.stringify(registration));
    const accessToken = await pushAccessToken(client, userId, isCurrent);
    if (!accessToken || !isCurrent()) return 'cancelled';
    const { error } = await client.rpc('register_my_push_token', { push_token: token, platform })
      .setHeader('Authorization', `Bearer ${accessToken}`);
    if (error) throw error;
    if (!isCurrent()) return 'cancelled';
    if (old && old.token !== token && old.token !== pending?.token) {
      await removeTokens(client, userId, isCurrent, old, null);
    }
    if (!isCurrent()) return 'cancelled';
    await Storage.setItem(tokenStorageKey, JSON.stringify(registration));
    await Storage.removeItem(pendingTokenStorageKey);
    return 'registered';
  });
}

/**
 * Calls onChange when the OS rotates this device's push token; re-run registerPushToken then.
 * iOS reports the same token again on every registration, so only a token that differs
 * from the one used by the last registration counts as a change (this avoids a loop).
 */
export function subscribePushTokenChanges(onChange: (token: Notifications.DevicePushToken) => void): () => void {
  if (!supportsPushTokens()) return () => undefined;
  const subscription = Notifications.addPushTokenListener((devicePushToken) => {
    const key = deviceTokenKey(devicePushToken);
    if (!lastDevicePushToken || key === lastDevicePushToken) return;
    lastDevicePushToken = key;
    onChange(devicePushToken);
  });
  return () => subscription.remove();
}
