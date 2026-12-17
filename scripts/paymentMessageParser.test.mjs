import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePaymentAmount } from '../src/domain/paymentMessageParser.ts';

const found = (amount) => ({ amount, isCancel: false });
const failed = { isCancel: false };

test('reads won amounts with and without commas', () => {
  assert.deepEqual(parsePaymentAmount('신한카드 승인 12,000원 일시불'), found(12000));
  assert.deepEqual(parsePaymentAmount('국민카드 12000원 승인'), found(12000));
  assert.deepEqual(parsePaymentAmount('결제 12,000 원'), found(12000));
});

test('reads ₩ and KRW amounts', () => {
  assert.deepEqual(parsePaymentAmount('승인 ₩12,000'), found(12000));
  assert.deepEqual(parsePaymentAmount('KRW 12,000 approved'), found(12000));
  assert.deepEqual(parsePaymentAmount('승인 34,500KRW'), found(34500));
});

test('reads the payment amount in a multi-line notification talk', () => {
  const message = [
    '[Web발신]',
    '삼성카드 승인',
    '홍*동',
    '45,800원 일시불',
    '12/17 19:42 바다횟집',
    '누적 1,234,500원',
  ].join('\n');
  assert.deepEqual(parsePaymentAmount(message), found(45800));
});

test('skips balance, cumulative, limit and point numbers on the same line', () => {
  assert.deepEqual(parsePaymentAmount('출금 30,000원 잔액 120,000원'), found(30000));
  assert.deepEqual(parsePaymentAmount('잔액 120,000원 출금 30,000원'), found(30000));
  assert.deepEqual(parsePaymentAmount('누적 500,000원\n결제 8,900원'), found(8900));
  assert.deepEqual(parsePaymentAmount('사용 9,000원\n잔여한도 991,000원\n포인트 90원'), found(9000));
  assert.deepEqual(parsePaymentAmount('잔액 120,000원'), failed);
});

test('picks the candidate nearest to a payment word when several remain', () => {
  assert.deepEqual(parsePaymentAmount('3,000원 할인 적용\n승인 27,000원'), found(27000));
  assert.deepEqual(parsePaymentAmount('5,000원 / 7,000원'), found(5000));
});

test('cancel messages are flagged and give no amount', () => {
  assert.deepEqual(parsePaymentAmount('신한카드 승인취소 12,000원'), { isCancel: true });
  assert.deepEqual(parsePaymentAmount('[취소] 결제 8,000원'), { isCancel: true });
});

test('foreign currency only, zero, over 100 million and card numbers fail', () => {
  assert.deepEqual(parsePaymentAmount('해외승인 USD 12.50 AMAZON'), failed);
  assert.deepEqual(parsePaymentAmount('승인 0원'), failed);
  assert.deepEqual(parsePaymentAmount('승인 100,000,001원'), failed);
  assert.deepEqual(parsePaymentAmount('승인 100,000,000원'), found(100000000));
  assert.deepEqual(parsePaymentAmount('카드 1234-5678 승인'), failed);
});

test('empty or number-free text fails', () => {
  assert.deepEqual(parsePaymentAmount(''), failed);
  assert.deepEqual(parsePaymentAmount('   \n '), failed);
  assert.deepEqual(parsePaymentAmount('오늘 저녁 뭐 먹지'), failed);
});
