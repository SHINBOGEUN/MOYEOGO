import assert from 'node:assert/strict';
import test from 'node:test';
import { createSingleFlight } from '../src/domain/singleFlight.ts';

test('a second run started before the first finishes is ignored', async () => {
  const flight = createSingleFlight();
  let calls = 0;
  let finish;
  const first = flight.run(() => { calls += 1; return new Promise((resolve) => { finish = resolve; }); });
  const second = await flight.run(() => { calls += 1; });
  assert.equal(second, undefined);
  assert.equal(calls, 1);
  finish('done');
  assert.equal(await first, 'done');
  await flight.run(() => { calls += 1; });
  assert.equal(calls, 2);
});

test('a synchronous task stays locked until the deferred release runs', async () => {
  let release;
  const flight = createSingleFlight((r) => { release = r; });
  let calls = 0;
  const first = flight.run(() => { calls += 1; });
  const second = flight.run(() => { calls += 1; });
  await Promise.all([first, second]);
  assert.equal(calls, 1);
  assert.equal(flight.isBusy(), true);
  release();
  assert.equal(flight.isBusy(), false);
});

test('a throwing task still releases the lock', async () => {
  const flight = createSingleFlight();
  await assert.rejects(flight.run(() => { throw new Error('x'); }));
  assert.equal(flight.isBusy(), false);
});
