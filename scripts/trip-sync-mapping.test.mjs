import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mergeRemoteTripSyncSnapshot, mergeTripExpenses, preserveTripSyncEntities,
  separateCachedSharedGroupExpenses, setTripExpenseDraft,
} from '../src/domain/tripSyncMapping.ts';
import { calculateBalances } from '../src/domain/settlement.ts';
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
assert.deepEqual(merged.expenses.map(({ id }) => id), ['shared-expense']);
assert.deepEqual(merged.expenseDrafts, [{ expense: baseTrip.expenses[1], legacy: true }]);
assert.equal(merged.expenses[0].title, 'new');
assert.equal(merged.photos.length, 1);
assert.equal(merged.photos[0].id, 'local-photo');
assert.equal(merged.coverPhotoId, undefined);
assert.equal(merged.settledAt, undefined);
assert.equal(merged.syncRevision, 8);

test('after a restart only the server expense is counted until the draft is acknowledged', () => {
  const [serverExpense] = snapshot.expenses;
  const locallySavedExpense = { ...baseTrip.expenses[0], version: undefined };
  const pendingExpense = { ...baseTrip.expenses[1], participantIds: ['m1', 'm2'] };
  const draft = { expense: pendingExpense, submission: { commandId: 'original-command', safeToResend: true } };
  const trip = setTripExpenseDraft({ ...baseTrip, expenses: [locallySavedExpense] }, pendingExpense.id, draft);
  const restarted = JSON.parse(JSON.stringify(trip));
  const refreshed = mergeRemoteTripSyncSnapshot(restarted, snapshot);
  const members = [{ id: 'm1', name: 'Kim' }, { id: 'm2', name: 'Lee' }];

  assert.deepEqual(refreshed.expenses, [serverExpense]);
  assert.deepEqual(refreshed.expenseDrafts, [draft]);
  assert.deepEqual(calculateBalances(members, refreshed.expenses), { m1: 0, m2: 0 });

  const acknowledgedSnapshot = { ...snapshot, groupRevision: 9, expenses: [serverExpense, { ...pendingExpense, version: 1 }] };
  const acknowledged = mergeRemoteTripSyncSnapshot(refreshed, acknowledgedSnapshot);
  assert.equal(acknowledged.expenseDrafts, undefined);
  assert.deepEqual(acknowledged.expenses, acknowledgedSnapshot.expenses);
  assert.equal(acknowledged.expenses.reduce((sum, { amount }) => sum + amount, 0), 250);
  assert.deepEqual(calculateBalances(members, acknowledged.expenses), { m1: -25, m2: 25 });
  assert.deepEqual(mergeRemoteTripSyncSnapshot(acknowledged, acknowledgedSnapshot), acknowledged);
});

test('a save response replaces an already duplicated expense at its first position', () => {
  const [serverExpense] = snapshot.expenses;
  const [olderExpense, pendingExpense] = baseTrip.expenses;
  const higherVersionCopy = { ...olderExpense, version: 3 };
  const expenses = mergeTripExpenses([pendingExpense, olderExpense, higherVersionCopy], [serverExpense]);

  assert.deepEqual(expenses, [pendingExpense, serverExpense]);
  assert.strictEqual(expenses[1], serverExpense);
  assert.equal(expenses.reduce((sum, expense) => sum + expense.amount, 0), 250);

  const { version: _version, ...unversionedCopy } = olderExpense;
  const expensesWithUnversionedCopy = mergeTripExpenses([pendingExpense, unversionedCopy, olderExpense], [serverExpense]);
  assert.deepEqual(expensesWithUnversionedCopy, [pendingExpense, serverExpense]);
  assert.strictEqual(expensesWithUnversionedCopy[1], serverExpense);
  assert.equal(expensesWithUnversionedCopy.reduce((sum, expense) => sum + expense.amount, 0), 250);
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

test('a full-group refresh reuses the input group and trip when there is no local copy', () => {
  const [remoteGroup] = staleGroup;
  const [refreshedGroup] = preserveTripSyncEntities(staleGroup, []);

  assert.strictEqual(refreshedGroup.trips[0], remoteGroup.trips[0]);
  assert.strictEqual(refreshedGroup, remoteGroup);
});

const previousGroup = {
  id: 'g', name: 'G', ownerMemberId: 'm1',
  members: [{ id: 'm1', name: 'Kim' }, { id: 'm2', name: 'Lee' }],
  trips: [baseTrip, { ...baseTrip, id: 'trip-2' }],
};

test('a full-group refresh reuses local objects for equal snapshots with and without trip sync', () => {
  for (const trip of [baseTrip, merged]) {
    const previous = { ...previousGroup, trips: [trip] };
    const remote = structuredClone(previous);
    remote.trips[0].endedAt = undefined;

    const [refreshedGroup] = preserveTripSyncEntities([remote], [previous]);
    assert.strictEqual(refreshedGroup.trips[0], trip);
    assert.strictEqual(refreshedGroup, previous);
  }
});

test('a remote revision mismatch skips nested expense comparison', () => {
  const previous = { ...previousGroup, trips: [baseTrip] };
  const remote = structuredClone(previous);
  const [remoteTrip] = remote.trips;
  let readExpenseTitle = false;
  remoteTrip.expenses[0] = {
    ...remoteTrip.expenses[0],
    get title() {
      readExpenseTitle = true;
      return baseTrip.expenses[0].title;
    },
  };
  remoteTrip.syncRevision = 0;

  const [refreshedGroup] = preserveTripSyncEntities([remote], [previous]);

  assert.strictEqual(refreshedGroup, remote);
  assert.equal(readExpenseTitle, false);
});

test('a full-group refresh accepts changed trip metadata at the same revision', () => {
  const previous = { ...previousGroup, trips: [merged] };
  const remote = structuredClone(previous);
  remote.trips[0].name = 'Updated shared trip';

  const [refreshedGroup] = preserveTripSyncEntities([remote], [previous]);
  const [refreshedTrip] = refreshedGroup.trips;

  assert.equal(refreshedTrip.syncRevision, merged.syncRevision);
  assert.equal(refreshedTrip.name, remote.trips[0].name);
});

test('a stale full-group snapshot can reuse a trip after synced data is restored', () => {
  assert.strictEqual(restored, localGroup[0].trips[0]);

  const [remote] = withUris;
  const [remoteTrip] = remote.trips;
  const staleRevision = { ...remote, trips: [{ ...remoteTrip, syncRevision: snapshot.groupRevision - 1 }] };
  const [refreshedGroup] = preserveTripSyncEntities([staleRevision], localGroup);

  assert.strictEqual(refreshedGroup.trips[0], localGroup[0].trips[0]);
});

test('a full-group refresh accepts changed trip fields and preserves an unchanged sibling', () => {
  const tripChanges = [
    { name: 'Updated trip' },
    { startedAt: '2026-10-01' },
    { settledAt: undefined },
    { expenses: [...baseTrip.expenses].reverse() },
    { expenses: [{ ...baseTrip.expenses[0], participantIds: ['m1', 'm2'] }, baseTrip.expenses[1]] },
    { expenses: [{ ...baseTrip.expenses[0], createdByUserId: 'account-1' }, baseTrip.expenses[1]] },
    { photos: [...baseTrip.photos].reverse() },
    { photos: [{ ...baseTrip.photos[0], latitude: 37 }, baseTrip.photos[1]] },
  ];
  for (const changes of tripChanges) {
    const remote = structuredClone(previousGroup);
    Object.assign(remote.trips[0], changes);

    const [refreshedGroup] = preserveTripSyncEntities([remote], [previousGroup]);
    assert.notStrictEqual(refreshedGroup, previousGroup);
    assert.notStrictEqual(refreshedGroup.trips[0], baseTrip);
    assert.deepEqual(refreshedGroup.trips[0], remote.trips[0]);
    assert.strictEqual(refreshedGroup.trips[1], previousGroup.trips[1]);
  }
});

test('a full-group refresh accepts group metadata changes and preserves its trips', () => {
  const groupChanges = [
    { name: 'Updated group' },
    { ownerMemberId: 'm2' },
    { members: [{ id: 'm1', name: 'Updated member' }, previousGroup.members[1]] },
    { members: [...previousGroup.members].reverse() },
  ];
  for (const changes of groupChanges) {
    const remote = { ...structuredClone(previousGroup), ...changes };

    const [refreshedGroup] = preserveTripSyncEntities([remote], [previousGroup]);
    assert.notStrictEqual(refreshedGroup, previousGroup);
    assert.deepEqual(refreshedGroup, remote);
    assert.strictEqual(refreshedGroup.trips[0], previousGroup.trips[0]);
    assert.strictEqual(refreshedGroup.trips[1], previousGroup.trips[1]);
  }
});

test('a full-group refresh preserves remote trip additions, deletions, and order', () => {
  const [first, second] = previousGroup.trips;
  const added = { ...baseTrip, id: 'trip-3' };
  for (const trips of [[first, second, added], [second], [second, first]]) {
    const remote = structuredClone({ ...previousGroup, trips });

    const [refreshedGroup] = preserveTripSyncEntities([remote], [previousGroup]);
    assert.notStrictEqual(refreshedGroup, previousGroup);
    assert.deepEqual(refreshedGroup.trips, remote.trips);
    trips.forEach((trip, index) => {
      assert.strictEqual(refreshedGroup.trips[index], trip === added ? remote.trips[index] : trip);
    });
  }
});

test('a full-group refresh keeps pending expense drafts out of the confirmed total', () => {
  const [staleExpense] = staleGroup[0].trips[0].expenses;
  const remoteTrip = { ...staleGroup[0].trips[0], expenses: [staleExpense, { ...staleExpense, amount: 2 }] };
  const remoteGroups = [{ ...staleGroup[0], trips: [remoteTrip] }];
  const [{ trips: [{ expenses, expenseDrafts }] }] = preserveTripSyncEntities(remoteGroups, localGroup);

  assert.deepEqual(expenses, snapshot.expenses);
  assert.deepEqual(expenseDrafts, [{ expense: baseTrip.expenses[1], legacy: true }]);
});

test('a shared cache excludes unversioned expenses while a device-only group keeps them', () => {
  const [confirmed, pending] = baseTrip.expenses;
  const deviceTrip = { ...baseTrip, expenses: [pending], photos: [] };
  const deviceGroup = { ...previousGroup, trips: [deviceTrip] };
  const sharedGroup = { ...deviceGroup, sharedDbId: 'db-group' };
  const cached = JSON.parse(JSON.stringify({ ...sharedGroup, trips: [{ ...deviceTrip, expenses: [confirmed, pending] }] }));

  assert.strictEqual(separateCachedSharedGroupExpenses(deviceGroup), deviceGroup);
  const [separated] = separateCachedSharedGroupExpenses(cached).trips;
  assert.deepEqual(separated.expenses, [confirmed]);
  assert.deepEqual(separated.expenseDrafts, [{ expense: pending, legacy: true }]);

  const [remote] = preserveTripSyncEntities([sharedGroup], [cached]);
  assert.deepEqual(remote.trips[0].expenses, []);
  assert.equal(remote.trips[0].expenseDrafts, undefined);
});

test('a stale group snapshot cannot restore an expense deleted by normalized sync', () => {
  const afterDeletion = mergeRemoteTripSyncSnapshot(baseTrip, { ...snapshot, expenses: [] });
  const knownShared = { ...previousGroup, sharedDbId: 'db-group' };
  const remote = { ...knownShared, trips: [{ ...baseTrip, expenses: [baseTrip.expenses[0]] }] };
  const local = { ...knownShared, trips: [afterDeletion] };

  const [refreshed] = preserveTripSyncEntities([remote], [local]);
  assert.deepEqual(refreshed.trips[0].expenses, []);
  assert.deepEqual(refreshed.trips[0].expenseDrafts, afterDeletion.expenseDrafts);
});

test('a full-group refresh also removes duplicate expenses before trip sync is loaded', () => {
  const [firstExpense] = baseTrip.expenses;
  const otherExpense = baseTrip.expenses[1];
  const remoteTrip = {
    ...staleGroup[0].trips[0],
    expenses: [firstExpense, otherExpense, { ...firstExpense, amount: 2, version: 2 }],
  };
  const siblingTrip = { ...baseTrip, id: 'trip-2' };
  const remoteGroup = { ...staleGroup[0], trips: [remoteTrip, siblingTrip] };

  for (const previousGroups of [[], staleGroup]) {
    const [refreshedGroup] = preserveTripSyncEntities([remoteGroup], previousGroups);
    const [refreshedTrip, refreshedSibling] = refreshedGroup.trips;
    assert.notStrictEqual(refreshedGroup, remoteGroup);
    assert.notStrictEqual(refreshedTrip, remoteTrip);
    assert.deepEqual(refreshedTrip.expenses, [firstExpense, otherExpense]);
    assert.strictEqual(refreshedTrip.expenses[0], firstExpense);
    assert.strictEqual(refreshedSibling, siblingTrip);
  }
});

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
