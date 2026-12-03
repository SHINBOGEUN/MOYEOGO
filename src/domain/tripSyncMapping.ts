import type { Group, Trip, TripPhoto } from './models';
import type { Expense } from './settlement';
import type { RemoteTripSyncSnapshot } from '../data/remoteTripSync';
import { isSameSharedPhoto, isTripPhotoDraft } from '../data/localGroupPhotos.ts';

/** Keep each ID's first position and use its incoming value when available. */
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

/** Merge normalized shared entities without replacing the trip's local snapshot fields. */
export function mergeRemoteTripSyncSnapshot(trip: Trip, snapshot: RemoteTripSyncSnapshot): Trip {
  const localPhotos = new Map((trip.photos ?? []).map((photo) => [photo.id, photo]));
  const remotePhotoIds = new Set(snapshot.photos.map((photo) => photo.id));
  const remotePhotos: TripPhoto[] = snapshot.photos.map((photo) => {
    const local = localPhotos.get(photo.id);
    return { ...photo, uri: local && isSameSharedPhoto(local, photo) ? local.uri : '' };
  });
  const localOnlyPhotos = (trip.photos ?? []).filter((photo) => isTripPhotoDraft(photo) && !remotePhotoIds.has(photo.id));
  const remoteExpenses = snapshot.expenses.map((expense) => ({ ...expense }));
  const remoteExpenseIds = new Set(remoteExpenses.map((expense) => expense.id));
  const localOnlyExpenses = trip.expenses.filter((expense) => expense.version === undefined && !remoteExpenseIds.has(expense.id));

  return {
    ...trip,
    photos: [...remotePhotos, ...localOnlyPhotos],
    expenses: mergeTripExpenses(remoteExpenses, localOnlyExpenses),
    coverPhotoId: snapshot.coverPhotoId,
    settledAt: snapshot.settledAt,
    syncRevision: snapshot.groupRevision,
  };
}

/** Keep normalized sync entities when a legacy full-group snapshot refreshes. */
export function preserveTripSyncEntities(remoteGroups: Group[], localGroups: Group[]): Group[] {
  const localByGroupId = new Map(localGroups.map((group) => [group.id, group]));
  return remoteGroups.map((remoteGroup) => {
    const localGroup = localByGroupId.get(remoteGroup.id);
    if (!localGroup) return remoteGroup;
    const localTrips = new Map(localGroup.trips.map((trip) => [trip.id, trip]));
    return {
      ...remoteGroup,
      trips: remoteGroup.trips.map((remoteTrip) => {
        const localTrip = localTrips.get(remoteTrip.id);
        if (localTrip?.syncRevision === undefined) return remoteTrip;
        const localExpensesById = new Map(localTrip.expenses.map((expense) => [expense.id, expense]));
        const remoteExpenseIds = new Set(remoteTrip.expenses.map((expense) => expense.id));
        return {
          ...remoteTrip,
          expenses: [
            ...remoteTrip.expenses.filter((expense) => expense.version === undefined || localExpensesById.has(expense.id))
              .map((expense) => localExpensesById.get(expense.id)?.version !== undefined
              ? localExpensesById.get(expense.id)!
              : expense),
            ...localTrip.expenses.filter((expense) => !remoteExpenseIds.has(expense.id)),
          ],
          photos: localTrip.photos,
          coverPhotoId: localTrip.coverPhotoId,
          settledAt: localTrip.settledAt,
          syncRevision: localTrip.syncRevision,
        };
      }),
    };
  });
}
