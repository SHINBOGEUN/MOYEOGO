import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXPENSE_REMINDER_SETTINGS,
  expenseReminderDay,
  expenseReminderHourLabel,
  parseExpenseReminderSettings,
  planExpenseReminders,
  shouldOfferReminderPrompt,
} from '../src/domain/expenseReminder.ts';

const trip = (overrides = {}) => ({
  groupId: 'g1',
  id: 't1',
  name: '제주 우정여행',
  dateRange: '2026. 12. 20. ~ 2026. 12. 22.',
  isTreasurer: true,
  ...overrides,
});
const plan = (trips, { settings = DEFAULT_EXPENSE_REMINDER_SETTINGS, notificationsEnabled = true, now = new Date(2026, 11, 17, 10) } = {}) =>
  planExpenseReminders({ trips, settings, notificationsEnabled, now });

test('3-day trip schedules one reminder per day at 21:00 for the treasurer', () => {
  const plans = plan([trip()]);
  assert.equal(plans.length, 3);
  assert.deepEqual(plans.map((item) => item.identifier), [
    'expense-reminder:t1:2026-12-20',
    'expense-reminder:t1:2026-12-21',
    'expense-reminder:t1:2026-12-22',
  ]);
  assert.ok(plans.every((item) => item.fireAt.getHours() === 21 && item.fireAt.getMinutes() === 0));
  assert.equal(plans[0].title, '제주 우정여행 · 1일째');
  assert.equal(plans[1].title, '제주 우정여행 · 2일째');
  assert.equal(plans[2].title, '제주 우정여행 · 마지막 날');
  assert.match(plans[2].body, /마지막 날/);
});

test('ended, settled, switched off or app notifications off → nothing', () => {
  assert.equal(plan([trip({ endedAt: '2026-12-21T05:00:00.000Z' })]).length, 0);
  assert.equal(plan([trip({ settledAt: '2026-12-21T05:00:00.000Z' })]).length, 0);
  assert.equal(plan([trip()], { settings: { audience: 'off', hour: 21 } }).length, 0);
  assert.equal(plan([trip()], { notificationsEnabled: false }).length, 0);
});

test('non-treasurer gets none by default, all trips when they opt in', () => {
  assert.equal(plan([trip({ isTreasurer: false })]).length, 0);
  assert.equal(plan([trip({ isTreasurer: false })], { settings: { audience: 'all', hour: 21 } }).length, 3);
});

test('past days and today after the hour are skipped', () => {
  const plans = plan([trip()], { now: new Date(2026, 11, 21, 21, 30) });
  assert.deepEqual(plans.map((item) => item.date), ['2026-12-22']);
  const before = plan([trip()], { now: new Date(2026, 11, 21, 20, 59) });
  assert.deepEqual(before.map((item) => item.date), ['2026-12-21', '2026-12-22']);
});

test('chosen hour is used', () => {
  assert.ok(plan([trip()], { settings: { audience: 'treasurer', hour: 20 } }).every((item) => item.fireAt.getHours() === 20));
});

test('started early adds days before the range with a plain title', () => {
  const plans = plan([trip({ startedAt: new Date(2026, 11, 19, 9).toISOString() })]);
  assert.deepEqual(plans.map((item) => item.date), ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22']);
  assert.equal(plans[0].title, '제주 우정여행');
});

test('long trip names are cut at 14 characters', () => {
  const [first] = plan([trip({ name: '가나다라마바사아자차카타파하거너' })]);
  assert.equal(first.title, '가나다라마바사아자차카타파하… · 1일째');
});

test('settings parse with safe defaults', () => {
  assert.deepEqual(parseExpenseReminderSettings(null), { audience: 'treasurer', hour: 21 });
  assert.deepEqual(parseExpenseReminderSettings('{"audience":"all","hour":22}'), { audience: 'all', hour: 22 });
  assert.deepEqual(parseExpenseReminderSettings('{"audience":"x","hour":7}'), { audience: 'treasurer', hour: 21 });
  assert.deepEqual(parseExpenseReminderSettings('not json'), { audience: 'treasurer', hour: 21 });
});

test('day label inside and outside the range', () => {
  assert.deepEqual(expenseReminderDay('2026. 12. 20. ~ 2026. 12. 22.', new Date(2026, 11, 21, 21)), { dayNumber: 2, last: false });
  assert.equal(expenseReminderDay('2026. 12. 20. ~ 2026. 12. 22.', new Date(2026, 11, 23, 21)), null);
});

test('promptedAt survives parsing, junk is dropped', () => {
  assert.deepEqual(parseExpenseReminderSettings('{"audience":"treasurer","hour":21,"promptedAt":"2026-12-17T10:00:00.000Z"}'),
    { audience: 'treasurer', hour: 21, promptedAt: '2026-12-17T10:00:00.000Z' });
  assert.deepEqual(parseExpenseReminderSettings('{"audience":"all","hour":20,"promptedAt":5}'), { audience: 'all', hour: 20 });
});

test('hour label for the prompt sheet', () => {
  assert.equal(expenseReminderHourLabel(20), '저녁 8시');
  assert.equal(expenseReminderHourLabel(21), '밤 9시');
  assert.equal(expenseReminderHourLabel(22), '밤 10시');
});

test('prompt is offered once per device to the treasurer of a dated, unfinished trip', () => {
  const offer = (tripValue, { settings = DEFAULT_EXPENSE_REMINDER_SETTINGS, notificationsEnabled = true, now = new Date(2026, 11, 17, 10) } = {}) =>
    shouldOfferReminderPrompt({ trip: tripValue, settings, notificationsEnabled, now });
  assert.equal(offer(trip()), true);
  assert.equal(offer(trip(), { now: new Date(2026, 11, 22, 23) }), true, 'last day still counts');
  assert.equal(offer(trip(), { now: new Date(2026, 11, 23, 9) }), false, 'period over');
  assert.equal(offer(trip({ isTreasurer: false })), false);
  assert.equal(offer(trip({ dateRange: '' })), false, 'no dates');
  assert.equal(offer(trip({ endedAt: '2026-12-21T05:00:00.000Z' })), false);
  assert.equal(offer(trip({ settledAt: '2026-12-21T05:00:00.000Z' })), false);
  assert.equal(offer(null), false);
  assert.equal(offer(trip(), { notificationsEnabled: false }), false);
  assert.equal(offer(trip(), { settings: { audience: 'off', hour: 21 } }), false);
  assert.equal(offer(trip(), { settings: { audience: 'treasurer', hour: 21, promptedAt: '2026-12-17T09:00:00.000Z' } }), false, 'asked before');
});
