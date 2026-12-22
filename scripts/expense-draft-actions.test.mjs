import assert from 'node:assert/strict';
import test from 'node:test';
import {
  draftInactiveMembers,
  draftInactiveMembersMessage,
  expenseDraftDeleteConfirm,
  expenseDraftRowActions,
  settlementCompleteConfirmBody,
  settlementDraftBlockMessage,
  settlementDraftBlockTarget,
} from '../src/domain/expenseDraftActions.ts';

const expense = { id: 'e1', title: '저녁', amount: 30000, payerId: 'm1', participantIds: ['m1', 'm2', 'm3'] };
const fresh = { expense };
const resendable = { expense: { ...expense, id: 'e2', title: '택시' }, submission: { commandId: 'c', safeToResend: true } };
const unconfirmed = { expense: { ...expense, id: 'e3', title: '카페' }, submission: { commandId: 'c', safeToResend: false } };
const legacy = { expense: { ...expense, id: 'e4' }, legacy: true };
const keys = (actions) => actions.map(({ key, disabled }) => `${key}${disabled ? ':off' : ''}`);

test('every draft state has delete; delete disabled only while sending', () => {
  assert.deepEqual(keys(expenseDraftRowActions(fresh, { busy: false, settled: false })), ['review', 'delete']);
  assert.deepEqual(keys(expenseDraftRowActions(resendable, { busy: false, settled: false })), ['resend', 'delete']);
  assert.deepEqual(keys(expenseDraftRowActions(unconfirmed, { busy: false, settled: false })), ['delete']);
  assert.deepEqual(keys(expenseDraftRowActions(legacy, { busy: false, settled: true })), ['review:off', 'delete']);
  assert.deepEqual(keys(expenseDraftRowActions(resendable, { busy: true, settled: false })), ['resend:off', 'delete:off']);
  assert.deepEqual(keys(expenseDraftRowActions(fresh, { busy: true, settled: false })), ['review:off', 'delete:off']);
});

test('resend button label matches the settlement block alert button', () => {
  const rowLabel = expenseDraftRowActions(resendable, { busy: false, settled: false })[0].label;
  const target = settlementDraftBlockTarget([unconfirmed, resendable]);
  assert.equal(settlementDraftBlockMessage(target).actionLabel, rowLabel);
  assert.equal(rowLabel, '다시 제출');
  assert.equal(settlementDraftBlockMessage(settlementDraftBlockTarget([fresh])).actionLabel, '초안 검토');
});

test('delete confirm names the expense and says only this phone; server-unknown drafts add the list note', () => {
  const plain = expenseDraftDeleteConfirm(fresh, '30,000원');
  assert.match(plain.body, /저녁 · 30,000원/);
  assert.match(plain.body, /이 폰에 있는 초안만 지워져요/);
  assert.doesNotMatch(plain.body, /목록에는 그대로/);
  for (const draft of [resendable, unconfirmed, legacy]) {
    assert.match(expenseDraftDeleteConfirm(draft, '30,000원').body, /이미 저장된 지출이면 목록에는 그대로 남아요/);
  }
});

test('inactive members are found by member status only (removed and pending)', () => {
  const members = [{ id: 'm1', name: '민준' }, { id: 'm2', name: '서연' }, { id: 'm3', name: '지호' }, { id: 'm4', name: '하늘' }];
  assert.deepEqual(draftInactiveMembers(expense, members, undefined), []);
  assert.deepEqual(draftInactiveMembers(expense, members, { m1: 'active', m2: 'active', m3: 'active', m4: 'removed' }), []);
  const found = draftInactiveMembers(expense, members, { m1: 'removed', m2: 'active', m3: 'pending', m4: 'active' });
  assert.deepEqual(found.map(({ name }) => name), ['민준', '지호']);
  assert.match(draftInactiveMembersMessage(['민준', '지호']), /^민준, 지호님은 지금 모임에 없어요/);
  assert.match(draftInactiveMembersMessage([]), /빼고 다시 저장/);
});

test('block target is the first draft that can still be saved or resent', () => {
  assert.equal(settlementDraftBlockTarget(null), null);
  assert.equal(settlementDraftBlockTarget([unconfirmed]), null);
  assert.deepEqual(settlementDraftBlockTarget([unconfirmed, resendable, fresh]), { expenseId: 'e2', action: 'resend', title: '택시' });
  assert.deepEqual(settlementDraftBlockTarget([fresh, resendable]), { expenseId: 'e1', action: 'review', title: '저녁' });
  const message = settlementDraftBlockMessage({ expenseId: 'e1', action: 'review', title: '저녁' });
  assert.match(message.body, /"저녁"/);
  assert.match(message.body, /여행 화면의 공유 지출 초안/);
});

test('complete confirm adds the other-phone draft line only for shared groups', () => {
  assert.doesNotMatch(settlementCompleteConfirmBody(false), /친구가/);
  assert.match(settlementCompleteConfirmBody(true), /친구가 자기 폰에 저장만 하고 제출하지 않은 지출은 빠져요/);
});
