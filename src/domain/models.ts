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
  /** Last shared snapshot carried photo notes (server has 261223_59). */
  photoNotesSupported?: boolean;
  /** Last shared snapshot said this account may change photo dates. */
  canEditPhotoDates?: boolean;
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
  /** Capture date 'YYYY-MM-DD' from the file's EXIF or a person. No time zone conversion. */
  takenOn?: string;
  /** Capture time 'HH:MM:SS' from the file's EXIF. A manual date change keeps it. */
  takenTime?: string;
  /** True once a person set the date (or "unknown"); file dates never replace it. */
  dateSetManually?: boolean;
  /** Server note state for shared photos; the caption itself for device-only groups. */
  note?: TripPhotoNote;
  /** This device's caption/date changes not yet confirmed by the server. */
  pendingNote?: TripPhotoPendingNote;
  /** Device marker: the stored file was already read for a capture date (261223_59 step 4). */
  fileDateRead?: true;
};

export type TripPhotoNote = {
  caption?: string;
  captionMemberId?: string;
  captionMemberName?: string;
  captionMemberActive?: boolean;
  captionVersion: number;
  dateVersion: number;
  canEditCaption?: boolean;
  canClearCaption?: boolean;
};

export type TripPhotoPendingNote = {
  /** text null = clear. baseVersion = captionVersion seen when written (0 = empty). */
  caption?: { text: string | null; baseVersion: number; updatedAt: string; conflict?: true };
  /** takenOn null = "date unknown". */
  date?: { takenOn: string | null; baseVersion: number; conflict?: true };
  /** The file's own capture date, sent once by the uploader via date.file. */
  fileDate?: { takenOn: string; takenTime?: string };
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
