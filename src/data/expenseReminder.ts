// 여행 중 저녁 결제 확인 알림 예약(로컬 알림, Expo Go에서도 동작). 무엇을 예약할지는 src/domain/expenseReminder.ts.
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { Linking, Platform } from 'react-native';
import {
  EXPENSE_REMINDER_KIND,
  isExpenseReminderIdentifier,
  parseExpenseReminderSettings,
  type ExpenseReminderPlan,
  type ExpenseReminderSettings,
} from '../domain/expenseReminder';

const settingsStorageKey = 'moyeogo.expenseReminder.v1';
export const expenseReminderChannel = 'expense-reminder';

let lastSignature: string | null = null;
let queue: Promise<void> = Promise.resolve();

export async function loadExpenseReminderSettings(): Promise<ExpenseReminderSettings> {
  return parseExpenseReminderSettings(await Storage.getItem(settingsStorageKey).catch(() => null));
}

export async function saveExpenseReminderSettings(settings: ExpenseReminderSettings): Promise<void> {
  await Storage.setItem(settingsStorageKey, JSON.stringify(settings));
}

/** 권한이 없으면 요청한다. 거부되면 false. */
export async function ensureExpenseReminderPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** 시트를 띄울지 정하는 OS 권한 상태. 'ask' = 아직 한 번도 묻지 않음(undetermined). 거부됐으면 시트 없이 둔다 */
export async function getExpenseReminderPermissionState(): Promise<'granted' | 'ask' | 'denied'> {
  if (Platform.OS === 'web') return 'denied';
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  return current.status === 'undetermined' && current.canAskAgain ? 'ask' : 'denied';
}

export function openPhoneNotificationSettings() {
  void Linking.openSettings().catch(() => undefined);
}

async function applyPlans(plans: ExpenseReminderPlan[]) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter(({ identifier }) => isExpenseReminderIdentifier(identifier))
    .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined)));
  if (plans.length === 0) return;
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(expenseReminderChannel, {
      name: '여행 중 저녁 결제 확인',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  for (const plan of plans) {
    await Notifications.scheduleNotificationAsync({
      identifier: plan.identifier,
      content: {
        title: plan.title,
        body: plan.body,
        data: { kind: EXPENSE_REMINDER_KIND, groupId: plan.groupId, tripId: plan.tripId },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.fireAt, channelId: expenseReminderChannel },
    }).catch(() => undefined);
  }
}

/** 이 기기의 저녁 확인 예약을 plans와 같게 맞춘다. 같은 목록이면 아무것도 안 한다. 빈 목록 = 모두 취소. */
export function syncExpenseReminders(plans: ExpenseReminderPlan[]): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  const signature = JSON.stringify(plans.map((plan) => [plan.identifier, plan.fireAt.getTime(), plan.title, plan.groupId]));
  if (signature === lastSignature) return queue;
  lastSignature = signature;
  queue = queue.then(() => applyPlans(plans)).catch(() => {
    // 실패하면 다음 호출에서 다시 맞춘다
    lastSignature = null;
  });
  return queue;
}

/** 권한이 막 바뀐 뒤처럼 같은 목록이어도 다시 맞춰야 할 때 */
export function resetExpenseReminderSync() {
  lastSignature = null;
}
