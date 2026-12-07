import type { Expense, Member } from './settlement';

export type TripExpenseDraft = {
  expense: Expense;
  /** An old cached expense whose provenance still needs a server check. */
  legacy?: true;
  submission?: { commandId: string; safeToResend: boolean };
};

export type Trip = {
  id: string;
  name: string;
  destination: string;
  detailAddress: string;
  dateRange: string;
  treasurerId: string;
  expenses: Expense[];
  /** Private to the account's local snapshot. */
  expenseDrafts?: TripExpenseDraft[];
  startedAt?: string;
  endedAt?: string;
  photos?: TripPhoto[];
  coverPhotoId?: string;
  settledAt?: string;
  /** Revision of the normalized shared-trip records last merged on this device. */
  syncRevision?: number;
};

export type TripPhoto = {
  id: string;
  uri: string;
  addedAt: string;
  latitude?: number;
  longitude?: number;
  /** Fixed consent for this device's unsubmitted photo. */
  shareLocation?: boolean;
  /** Present only for photos registered in the shared trip sync store. */
  storageKey?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  version?: number;
};

export type Group = {
  id: string;
  name: string;
  /** Cached identity for recognizing a shared group before the next server read. */
  sharedDbId?: string;
  /** Imported records can retain an owner at any position in the saved roster. */
  ownerMemberId?: string;
  members: Member[];
  trips: Trip[];
};
