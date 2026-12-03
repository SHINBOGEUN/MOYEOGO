import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeRemoteTripSyncSnapshot, mergeTripExpenses, preserveTripSyncEntities } from '../src/domain/tripSyncMapping.ts';
import { preserveLocalGroupPhotoUris, submitTripPhotoBatch } from '../src/data/localGroupPhotos.ts';

const baseTrip = {
  id: 'trip-1', name: 'Trip', destination: '', detailAddress: '', dateRange: '', treasurerId: 'm1',
  expenses: [
    { id: 'shared-expense', title: 'old', amount: 100, payerId: 'm1', participantIds: ['m1'], version: 1 },
    { id: 'local-expense', title: 'local', amount: 50, payerId: 'm2', participantIds: ['m2'] },
  ],
  photos: [
    { id: 'shared-photo', uri: 'file:///cache/shared.jpg', addedAt: '2026-10-01', version: 1, storageKey: 'group/trip/photo' },
    { id: 'local-photo', uri: 'file:///document/local.jpg', addedAt: '2026-10-02' },
  ],
  coverPhotoId: 'shared-photo', settledAt: '2026-10-03',
};

const snapshot = {
  groupRevision: 8, coverPhotoId: undefined, coverVersion: 2,
  settledAt: undefined, settlementVersion: 3,
  photos: [],
  expenses: [{ id: 'shared-expense', title: 'new', amount: 200, payerId: 'm2', participantIds: ['m2'], version: 2 }],
};

const merged = mergeRemoteTripSyncSnapshot(baseTrip, snapshot);
assert.deepEqual(merged.expenses.map(({ id }) => id), ['shared-expense', 'local-expense']);
assert.equal(merged.expenses[0].title, 'new');
assert.equal(merged.photos.length, 1);
assert.equal(merged.photos[0].id, 'local-photo');
assert.equal(merged.coverPhotoId, undefined);
assert.equal(merged.settledAt, undefined);
assert.equal(merged.syncRevision, 8);

test('an expense saved locally, refreshed, and acknowledged is counted only once', () => {
  const [serverExpense] = snapshot.expenses;
  const locallySavedExpense = { ...baseTrip.expenses[0], version: undefined };
  const pendingExpense = baseTrip.expenses[1];
  const trip = { ...baseTrip, expenses: [locallySavedExpense, pendingExpense] };
  const refreshed = mergeRemoteTripSyncSnapshot(trip, snapshot);

  assert.deepEqual(refreshed.expenses, [serverExpense, pendingExpense]);
  const acknowledgedExpenses = mergeTripExpenses(refreshed.expenses, [serverExpense]);
  assert.deepEqual(acknowledgedExpenses, [serverExpense, pendingExpense]);
  assert.equal(acknowledgedExpenses.reduce((sum, expense) => sum + expense.amount, 0), 250);
  assert.deepEqual(mergeTripExpenses(acknowledgedExpenses, [serverExpense]), acknowledgedExpenses);
  assert.deepEqual(mergeRemoteTripSyncSnapshot({ ...refreshed, expenses: acknowledgedExpenses }, snapshot).expenses, acknowledgedExpenses);
});

test('a save response replaces an already duplicated expense at its first position', () => {
  const [serverExpense] = snapshot.expenses;
  const [olderExpense, pendingExpense] = baseTrip.expenses;
  const localCopy = { ...olderExpense, version: undefined };
  const expenses = mergeTripExpenses([pendingExpense, olderExpense, localCopy], [serverExpense]);

  assert.deepEqual(expenses, [pendingExpense, serverExpense]);
  assert.equal(expenses.reduce((sum, expense) => sum + expense.amount, 0), 250);
});

const staleGroup = [{ id: 'g', name: 'G', members: [], trips: [{ ...baseTrip,
  expenses: [{ id: 'shared-expense', title: 'stale', amount: 1, payerId: 'm1', participantIds: ['m1'] }],
  photos: [], coverPhotoId: 'stale',
}] }];
const localGroup = [{ id: 'g', name: 'G', members: [], trips: [{ ...merged,
  photos: [{ ...merged.photos[0], uri: 'file:///document/local.jpg' }],
}] }];
const withUris = preserveLocalGroupPhotoUris(staleGroup, localGroup);
const restored = preserveTripSyncEntities(withUris, localGroup)[0].trips[0];
assert.equal(restored.expenses[0].title, 'new');
assert.equal(restored.photos[0].uri, 'file:///document/local.jpg');
assert.equal(restored.coverPhotoId, undefined);

test('group and trip refreshes never revive a removed shared photo or its cover', () => {
  const local = [{ id: 'g', name: 'G', members: [], trips: [baseTrip] }];
  const empty = [{ id: 'g', name: 'G', members: [], trips: [{ ...baseTrip, photos: [], coverPhotoId: undefined }] }];
  const partial = preserveLocalGroupPhotoUris(empty, local)[0].trips[0];
  assert.deepEqual(partial.photos.map((photo) => photo.id), ['local-photo']);
  assert.equal(partial.coverPhotoId, undefined);

  const stale = [{ ...empty[0], trips: [baseTrip] }];
  const afterDeletion = [{ ...local[0], trips: [mergeRemoteTripSyncSnapshot(baseTrip, snapshot)] }];
  const canonical = preserveTripSyncEntities(preserveLocalGroupPhotoUris(stale, afterDeletion), afterDeletion)[0].trips[0];
  assert.deepEqual(canonical.photos.map((photo) => photo.id), ['local-photo']);
  assert.equal(canonical.coverPhotoId, undefined);
});

test('an older download cannot supply the URI for a different shared version', () => {
  const shared = baseTrip.photos[0];
  const refreshed = mergeRemoteTripSyncSnapshot(baseTrip, { ...snapshot, photos: [{ ...shared, version: 2 }] });
  assert.equal(refreshed.photos[0].uri, '');
  assert.equal(refreshed.photos[1].uri, baseTrip.photos[1].uri);
});

test('sharing a batch continues after a failed file and reports the exact partial result', async () => {
  const attempted = [];
  const denied = new Error('upload denied');
  const result = await submitTripPhotoBatch(['one', 'two', 'three'], async (id) => {
    attempted.push(id);
    if (id === 'two') throw denied;
  });
  assert.deepEqual(attempted, ['one', 'two', 'three']);
  assert.deepEqual(result, { shared: 2, failures: [denied] });
});
