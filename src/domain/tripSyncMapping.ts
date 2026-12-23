import type { Group, Trip, TripExpenseDraft, TripPhoto } from './models';
import type { Expense } from './settlement';
import type { RemoteTripSyncSnapshot } from '../data/remoteTripSync';
import { isSameSharedPhoto, isTripPhotoDraft } from '../data/localGroupPhotos.ts';
import { reconcilePhotoNote } from './photoNote.ts';

/**
 * Keep each ID's first entry and position in `expenses`, regardless of version.
 * A full-group snapshot's duplicate versions do not determine which value is authoritative.
 * Entries in `incomingExpenses` overwrite values for the same ID without moving them.
 */
export function mergeTripExpenses(expenses: readonly Expense[], incomingExpenses: readonly Expense[]): Expense[] {
  const byId = new Map<string, Expense>();
  for (const expense of expenses) {
    if (!byId.has(expense.id)) byId.set(expense.id, expense);
  }
  for (const expense of incomingExpenses) {
    byId.set(expense.id, expense);
  }
  return [...byId.values()];
}

export function isKnownSharedGroup(group: Group): boolean {
  return Boolean(group.sharedDbId || group.trips.some((trip) => trip.syncRevision !== undefined
    || trip.photos?.some((photo) => photo.storageKey)
    || trip.expenses.some((expense) => expense.version !== undefined)
    || trip.expenseDrafts?.length));
}

export function separateCachedSharedGroupExpenses(group: Group): Group {
  return isKnownSharedGroup(group)
    ? { ...group, trips: group.trips.map((trip) => separateCachedSharedExpenses(trip)) }
    : group;
}

/** Use only for known shared trips. A fresh server list can resolve IDs in an older cache. */
function separateCachedSharedExpenses(trip: Trip, serverExpenses: readonly Expense[] = []): Trip {
  const drafts = new Map(trip.expenseDrafts?.map((draft) => [draft.expense.id, draft]));
  const confirmedIds = new Set(serverExpenses.map(({ id }) => id));
  for (const expense of trip.expenses) {
    if (expense.version === undefined && !confirmedIds.has(expense.id) && !drafts.has(expense.id)) {
      drafts.set(expense.id, { expense, legacy: true });
    }
  }
  if (drafts.size === (trip.expenseDrafts?.length ?? 0) && trip.expenses.every(({ version }) => version !== undefined)) return trip;
  return {
    ...trip,
    expenses: trip.expenses.filter(({ version }) => version !== undefined),
    expenseDrafts: drafts.size ? [...drafts.values()] : undefined,
  };
}

export function setTripExpenseDraft(trip: Trip, expenseId: string, draft?: TripExpenseDraft): Trip {
  const drafts = (trip.expenseDrafts ?? []).filter(({ expense }) => expense.id !== expenseId);
  if (draft && !trip.expenses.some(({ id }) => id === expenseId)) drafts.unshift(draft);
  return { ...trip, expenseDrafts: drafts.length ? drafts : undefined };
}

/** Merge normalized shared entities without replacing the trip's local snapshot fields. */
export function mergeRemoteTripSyncSnapshot(trip: Trip, snapshot: RemoteTripSyncSnapshot): Trip {
  const localPhotos = new Map((trip.photos ?? []).map((photo) => [photo.id, photo]));
  const remotePhotoIds = new Set(snapshot.photos.map((photo) => photo.id));
  const remotePhotos: TripPhoto[] = snapshot.photos.map((photo) => {
    const local = localPhotos.get(photo.id);
    // 한마디·날짜는 사진 version과 따로 바뀐다: 같은 사진이면 내 저장 대기를 남기고 서버 값과 맞춘다.
    return reconcilePhotoNote({ ...photo, uri: local && isSameSharedPhoto(local, photo) ? local.uri : '' }, local, snapshot.photoNotesSupported);
  });
  const localOnlyPhotos = (trip.photos ?? []).filter((photo) => isTripPhotoDraft(photo) && !remotePhotoIds.has(photo.id));
  const expenses = mergeTripExpenses(snapshot.expenses, []);
  const remoteExpenseIds = new Set(expenses.map(({ id }) => id));
  const drafts = separateCachedSharedExpenses(trip, expenses).expenseDrafts
    ?.filter(({ expense }) => !remoteExpenseIds.has(expense.id));

  return {
    ...trip,
    photos: [...remotePhotos, ...localOnlyPhotos],
    expenses,
    expenseDrafts: drafts?.length ? drafts : undefined,
    coverPhotoId: snapshot.coverPhotoId,
    settledAt: snapshot.settledAt,
    syncRevision: snapshot.groupRevision,
    photoNotesSupported: snapshot.photoNotesSupported,
    canEditPhotoDates: snapshot.canEditPhotoDates,
  };
}

/** Keep normalized sync entities when a legacy full-group snapshot refreshes. */
export function preserveTripSyncEntities(remoteGroups: Group[], localGroups: Group[]): Group[] {
  const localByGroupId = new Map(localGroups.map((group) => [group.id, group]));
  return remoteGroups.map((remoteGroup) => {
    const localGroup = localByGroupId.get(remoteGroup.id);
    const localTrips = new Map((localGroup?.trips ?? []).map((trip) => [trip.id, trip]));
    const trips = remoteGroup.trips.map((remoteTrip) => {
      const localTrip = localTrips.get(remoteTrip.id);
      const trip = mergeFullGroupTrip(remoteTrip, localTrip, Boolean(remoteGroup.sharedDbId));
      // Compare the merged revision because the full-group merge can restore the local syncRevision.
      return localTrip && sameSnapshotValue(trip, localTrip) ? localTrip : trip;
    });
    // After matching id, compare name, ownerMemberId, members, and trips.
    // Include any new Group fields here so changes from the remote snapshot are retained.
    if (localGroup
      && remoteGroup.name === localGroup.name
      && remoteGroup.sharedDbId === localGroup.sharedDbId
      && remoteGroup.ownerMemberId === localGroup.ownerMemberId
      && trips.length === localGroup.trips.length
      && trips.every((trip, index) => trip === localGroup.trips[index])
      && sameSnapshotValue(remoteGroup.members, localGroup.members)) {
      return localGroup;
    }

    return trips.every((trip, index) => trip === remoteGroup.trips[index]) ? remoteGroup : { ...remoteGroup, trips };
  });
}

function mergeFullGroupTrip(remoteTrip: Trip, localTrip: Trip | undefined, isShared: boolean): Trip {
  const cached = localTrip && separateCachedSharedExpenses(localTrip, remoteTrip.expenses);
  // The normalized snapshot owns amounts and deletions once loaded. The full
  // group RPC can still carry obsolete expenses in its legacy JSON.
  const normalized = cached?.syncRevision !== undefined ? cached : undefined;
  const expenses = normalized?.expenses ?? mergeTripExpenses(isShared
    ? remoteTrip.expenses.filter(({ version }) => version !== undefined) : remoteTrip.expenses, []);
  const confirmedIds = new Set(expenses.filter(({ version }) => version !== undefined).map(({ id }) => id));
  const legacyIds = new Set(remoteTrip.expenses.map(({ id }) => id));
  const drafts = cached?.expenseDrafts?.filter(({ expense, legacy }) =>
    !confirmedIds.has(expense.id) && !(legacy && legacyIds.has(expense.id)));
  const expenseDrafts = drafts?.length ? drafts : undefined;
  const { photos, coverPhotoId, settledAt, syncRevision, photoNotesSupported, canEditPhotoDates } = normalized ?? remoteTrip;
  if (expenses.length === remoteTrip.expenses.length
    && expenses.every((expense, index) => expense === remoteTrip.expenses[index])
    && photos === remoteTrip.photos
    && coverPhotoId === remoteTrip.coverPhotoId
    && settledAt === remoteTrip.settledAt
    && syncRevision === remoteTrip.syncRevision
    && photoNotesSupported === remoteTrip.photoNotesSupported
    && canEditPhotoDates === remoteTrip.canEditPhotoDates
    && expenseDrafts === remoteTrip.expenseDrafts) {
    return remoteTrip;
  }

  const merged: Trip = { ...remoteTrip, expenses, expenseDrafts, photos, coverPhotoId, settledAt, syncRevision };
  // 정규화 스냅샷에서 온 사진 메모 표시만 옮긴다(없으면 키를 만들지 않음).
  if (photoNotesSupported !== undefined) merged.photoNotesSupported = photoNotesSupported; else delete merged.photoNotesSupported;
  if (canEditPhotoDates !== undefined) merged.canEditPhotoDates = canEditPhotoDates; else delete merged.canEditPhotoDates;
  return merged;
}

/** Compare plain snapshot data in array order and treat omitted fields like undefined. */
function sameSnapshotValue(first: unknown, second: unknown): boolean {
  if (Object.is(first, second)) return true;
  if (Array.isArray(first) || Array.isArray(second)) {
    return Array.isArray(first) && Array.isArray(second)
      && first.length === second.length
      && first.every((value, index) => sameSnapshotValue(value, second[index]));
  }
  if (!first || !second || typeof first !== 'object' || typeof second !== 'object') return false;

  const firstFields = first as Record<string, unknown>;
  const secondFields = second as Record<string, unknown>;
  const firstRevision = firstFields.syncRevision;
  if (typeof firstRevision === 'number' && Object.hasOwn(firstFields, 'syncRevision')) {
    const secondRevision = Object.hasOwn(secondFields, 'syncRevision') ? secondFields.syncRevision : undefined;
    if (!Object.is(firstRevision, secondRevision)) return false;
  }

  return Object.keys(firstFields).every((key) => {
    const secondValue = Object.hasOwn(secondFields, key) ? secondFields[key] : undefined;
    return sameSnapshotValue(firstFields[key], secondValue);
  })
    && Object.keys(secondFields).every((key) => secondFields[key] === undefined || Object.hasOwn(firstFields, key));
}
