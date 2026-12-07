import assert from 'node:assert/strict';
import test from 'node:test';
import { subscribeRemoteSettlementRequest } from '../src/data/remoteTripSync.ts';

const request = {
  requestId: 'request', requestedAt: '2026-12-07T00:00:00Z', inputVersion: 5, status: 'pending',
  transfers: [
    { fromMemberId: 'member-1', toMemberId: 'member-3', amount: 12000, completedAt: null },
    { fromMemberId: 'member-2', toMemberId: 'member-3', amount: 3000, completedAt: null },
  ],
};
const partiallyComplete = {
  ...request,
  transfers: [{ ...request.transfers[0], completedAt: '2026-12-07T00:01:00Z' }, request.transfers[1]],
};
const settlementEvent = { trip_client_id: 'trip', entity_type: 'settlement' };
const notification = { group_id: 'group-uuid', trip_client_id: 'trip', notification_type: 'settlement_requested' };
const flush = () => new Promise(setImmediate);

function setup(t) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const handlers = new Map();
  const reads = [];
  const received = [];
  const errors = [];
  let removed = 0;
  let statusChanged;
  let active = true;
  const channel = {
    on(event, filter, handle) { handlers.set(filter.table, { event, filter, handle }); return this; },
    subscribe(handle) { statusChanged = handle; return this; },
  };
  const client = {
    channel: () => channel,
    removeChannel: (removedChannel) => { assert.equal(removedChannel, channel); removed += 1; },
    rpc: (name, params) => {
      assert.equal(name, 'load_group_trip_settlement_request');
      assert.deepEqual(params, { requested_group_id: 'group-uuid', requested_trip_id: 'trip' });
      const read = Promise.withResolvers();
      reads.push(read);
      return read.promise;
    },
  };
  const sync = subscribeRemoteSettlementRequest(client, 'group-uuid', 'trip', 'viewer',
    (value) => received.push(value), (error) => errors.push(error), () => active);
  t.after(sync.unsubscribe);
  return {
    sync, reads, received, errors,
    removed: () => removed,
    setActive: (value) => { active = value; },
    reconnect: () => statusChanged('SUBSCRIBED'),
    event: (table, row) => handlers.get(table).handle({ new: row }),
    filterFor: (table) => handlers.get(table).filter.filter,
    reply: async (index, data, error = null) => {
      reads[index].resolve({ data, error });
      await flush();
    },
  };
}

test('open settlement sees another account request and polls for partial transfer confirmation', async (t) => {
  const viewer = setup(t);
  assert.equal(viewer.filterFor('group_notifications'), 'recipient_user_id=eq.viewer');
  assert.equal(viewer.filterFor('group_sync_events'), 'group_id=eq.group-uuid');
  await viewer.reply(0, null);

  viewer.event('group_notifications', { ...notification, group_id: 'other-group' });
  viewer.event('group_sync_events', { ...settlementEvent, trip_client_id: 'other-trip' });
  assert.equal(viewer.reads.length, 1);
  viewer.event('group_notifications', notification);
  await viewer.reply(1, request);

  t.mock.timers.tick(15000);
  await viewer.reply(2, partiallyComplete);
  assert.equal(viewer.received.at(-1).transfers.filter((transfer) => transfer.completedAt).length, 1);

  viewer.event('group_sync_events', settlementEvent);
  await viewer.reply(3, null);
  assert.deepEqual(viewer.received, [null, request, partiallyComplete, null]);
});

test('settlement refresh queues one follow-up for concurrent events and reconnect', async (t) => {
  const viewer = setup(t);
  viewer.reconnect();
  viewer.event('group_notifications', notification);
  t.mock.timers.tick(15000);
  assert.equal(viewer.reads.length, 1);
  await viewer.reply(0, null);
  assert.equal(viewer.reads.length, 2);
  await viewer.reply(1, request);
  assert.equal(viewer.reads.length, 2);
  assert.deepEqual(viewer.received, [null, request]);
});

test('settlement write invalidates stale reads and refreshes only after the write finishes', async (t) => {
  const viewer = setup(t);
  const finish = viewer.sync.beginMutation();
  assert.ok(finish);
  assert.equal(viewer.sync.beginMutation(), null);
  viewer.event('group_sync_events', settlementEvent);
  await viewer.reply(0, request);
  assert.deepEqual(viewer.received, []);
  assert.equal(viewer.reads.length, 1);

  finish();
  await viewer.reply(1, partiallyComplete);
  assert.deepEqual(viewer.received, [partiallyComplete]);
  assert.deepEqual(viewer.errors, []);
});

test('settlement polling pauses in background and ignores late responses after leaving', async (t) => {
  const viewer = setup(t);
  await viewer.reply(0, null, { message: 'connection lost' });
  assert.equal(viewer.errors.length, 1);

  viewer.setActive(false);
  t.mock.timers.tick(15000);
  viewer.reconnect();
  assert.equal(viewer.reads.length, 1);
  viewer.setActive(true);
  const resumed = viewer.sync.refresh();
  await viewer.reply(1, request);
  await resumed;

  viewer.reconnect();
  viewer.sync.unsubscribe();
  await viewer.reply(2, partiallyComplete);
  t.mock.timers.tick(15000);
  viewer.reconnect();
  assert.equal(viewer.reads.length, 3);
  assert.equal(viewer.removed(), 1);
  assert.deepEqual(viewer.received, [request]);
});
