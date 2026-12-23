import type { SupabaseClient } from '@supabase/supabase-js';
import type { Expense } from '../domain/settlement';
import type { TripPhoto } from '../domain/models';
import { photoFieldsFromRemoteNote, type RemotePhotoNote } from '../domain/photoNote.ts';
import { isPhotoDate, isPhotoTime } from '../domain/photoDate.ts';

const PHOTO_BUCKET = 'moyeogo-trip-photos';
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

export type SyncAction =
  | 'photo.upsert' | 'photo.set_cover' | 'photo.delete'
  | 'expense.create' | 'expense.update' | 'expense.delete'
  | 'settlement.complete' | 'settlement.reopen';

export type RemoteTripSyncStage =
  | 'sync' | 'photo_storage_upload' | 'photo_upsert' | 'photo_set_cover'
  | 'photo_download' | 'photo_remote_delete' | 'photo_storage_cleanup';

export type SyncCommandResult<T> = {
  commandId: string;
  eventId: string;
  groupId: string;
  tripId: string;
  groupRevision: number;
  entity: T | null;
  entityVersion: number;
  deleted: boolean;
  /** Current cover state revision returned by photo commands. */
  coverVersion?: number;
};

export type RemotePhoto = Omit<TripPhoto, 'uri'> & {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  version: number;
};
export type RemoteExpense = Expense & { version: number };
export type RemoteSettlement = { tripId: string; settledAt: string | null; version: number };
export type RemoteSettlementTransfer = {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  completedAt: string | null;
};
export type RemoteSettlementRequest = { requestId: string; requestedAt: string; inputVersion: number; status: 'pending'; transfers: RemoteSettlementTransfer[] };
export type RemoteTripSyncSnapshot = {
  groupRevision: number;
  coverPhotoId?: string;
  coverVersion: number;
  settledAt?: string;
  settlementVersion: number;
  inputVersion: number;
  photos: RemotePhoto[];
  expenses: RemoteExpense[];
  /** Server has photo notes (261223_59). Missing = old server: hide shared-photo note writes. */
  photoNotesSupported: boolean;
  canEditPhotoDates: boolean;
};
export type RemoteSyncEvent = {
  id: string;
  group_id: string;
  trip_client_id: string;
  entity_type: 'photo' | 'expense' | 'settlement';
  entity_client_id: string;
  action: string;
  entity_version: number;
  group_revision: number;
};
export type RemotePhotoInput = Omit<RemotePhoto, 'version' | 'uri'>;

export class RemoteTripSyncError extends Error {
  public readonly code: string;
  public readonly stage: RemoteTripSyncStage;
  /** Present when a command RPC was attempted; callers must reuse the identical request and key. */
  public readonly commandId?: string;
  /** True only for expense/settlement RPCs protected by the persisted idempotency table. */
  public readonly safeToResend: boolean;
  public readonly remoteState: 'rejected' | 'unknown';

  constructor(
    code: string,
    message: string,
    stage: RemoteTripSyncStage = 'sync',
    retry?: { commandId: string; safeToResend: boolean; remoteState?: 'rejected' | 'unknown' },
  ) {
    super(message);
    this.code = code;
    this.stage = stage;
    this.commandId = retry?.commandId;
    this.safeToResend = retry?.safeToResend ?? false;
    this.remoteState = retry?.remoteState ?? 'unknown';
    this.name = 'RemoteTripSyncError';
  }
}

function normalizeError(error: unknown, stage: RemoteTripSyncStage = 'sync'): RemoteTripSyncError {
  const rawMessage = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message : '';
  const known = [
    'authentication_required', 'trip_not_found_or_forbidden', 'invalid_sync_command',
    'idempotency_key_reused', 'sync_version_conflict', 'expense_change_forbidden',
    'expense_delete_forbidden', 'invalid_expense_payload', 'invalid_expense_member',
    'trip_settled', 'settlement_already_complete', 'settlement_not_complete',
    'invalid_settlement_entity_id', 'invalid_photo_metadata', 'photo_object_not_found',
    'photo_change_forbidden', 'photo_delete_forbidden', 'cover_photo_not_registered',
    'cover_photo_must_change_first',
  ];
  const serverCode = error instanceof RemoteTripSyncError ? error.code : known.find((candidate) => rawMessage.includes(candidate));
  const code = serverCode ?? ({
    photo_storage_upload: 'photo_storage_upload_failed', photo_upsert: 'photo_upsert_failed',
    photo_set_cover: 'photo_set_cover_failed', photo_download: 'photo_download_failed',
    photo_remote_delete: 'photo_remote_delete_failed', photo_storage_cleanup: 'photo_storage_cleanup_failed',
  } as Partial<Record<RemoteTripSyncStage, string>>)[stage] ?? 'remote_trip_sync_failed';
  // Server/Storage messages can contain URLs, object keys, auth details, or credentials.
  // Expose only a local, stage-specific message; retain no raw cause on the UI error.
  const message = ({
    photo_storage_upload: 'Could not upload the photo to shared storage.',
    photo_upsert: 'Could not register the photo metadata.',
    photo_set_cover: 'Could not set the trip cover photo.',
    photo_download: 'Could not download the shared photo.',
    photo_remote_delete: 'Could not delete the shared photo record.',
    photo_storage_cleanup: 'The photo record was deleted, but its stored file could not be removed.',
  } as Partial<Record<RemoteTripSyncStage, string>>)[stage] ?? 'Could not sync trip data.';
  return new RemoteTripSyncError(code, message, stage);
}

function assertId(value: string, label: string): void {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) throw new Error(`Invalid ${label}.`);
}

async function command<T>(
  client: SupabaseClient,
  args: {
    groupDbId: string; tripId: string; action: SyncAction; entityId: string;
    payload?: Record<string, unknown>; expectedVersion: number | null; idempotencyKey?: string;
  },
): Promise<SyncCommandResult<T>> {
  assertId(args.tripId, 'trip ID');
  assertId(args.entityId, 'entity ID');
  const commandId = args.idempotencyKey ?? createIdempotencyKey();
  // The database persists idempotency results for expense/settlement RPCs. The
  // photo wrappers also perform non-transactional Storage work, so do not offer
  // whole-operation retries for those actions from this command-level error.
  const safeToResend = args.action.startsWith('expense.') || args.action.startsWith('settlement.');
  const stage = args.action === 'photo.upsert' ? 'photo_upsert' : args.action === 'photo.set_cover' ? 'photo_set_cover' : 'sync';
  let data: unknown;
  let error: unknown;
  try {
    ({ data, error } = await client.rpc('apply_group_trip_sync_change', {
      requested_group_id: args.groupDbId,
      requested_trip_id: args.tripId,
      requested_action: args.action,
      requested_entity_id: args.entityId,
      requested_payload: args.payload ?? {},
      expected_version: args.expectedVersion,
      idempotency_key: commandId,
    }));
  } catch (cause) {
    const normalized = normalizeError(cause, stage);
    throw new RemoteTripSyncError(normalized.code, normalized.message, normalized.stage, { commandId, safeToResend });
  }
  if (error) {
    const normalized = normalizeError(error, stage);
    const definitiveServerCodes = new Set([
      'authentication_required', 'trip_not_found_or_forbidden', 'invalid_sync_command',
      'idempotency_key_reused', 'sync_version_conflict', 'expense_change_forbidden',
      'expense_delete_forbidden', 'invalid_expense_payload', 'invalid_expense_member',
      'trip_settled', 'settlement_already_complete', 'settlement_not_complete',
      'invalid_settlement_entity_id', 'invalid_photo_metadata', 'photo_object_not_found',
      'photo_change_forbidden', 'photo_delete_forbidden', 'cover_photo_not_registered',
      'cover_photo_must_change_first',
    ]);
    throw new RemoteTripSyncError(normalized.code, normalized.message, normalized.stage, {
      commandId, safeToResend, remoteState: definitiveServerCodes.has(normalized.code) ? 'rejected' : 'unknown',
    });
  }
  if (!data || typeof data !== 'object' || !('eventId' in data) || typeof data.eventId !== 'string') {
    throw new RemoteTripSyncError('invalid_sync_response', 'Server returned an invalid sync result.', 'sync', { commandId, safeToResend });
  }
  return { ...(data as Omit<SyncCommandResult<T>, 'commandId'>), commandId };
}

export function createIdempotencyKey(): string {
  // UUID v4; crypto.randomUUID is not available in every supported React Native runtime.
  const bytes = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Read all normalized records from one server-side MVCC snapshot. */
export async function loadRemoteTripSync(
  client: SupabaseClient,
  groupDbId: string,
  tripId: string,
): Promise<RemoteTripSyncSnapshot> {
  assertId(tripId, 'trip ID');
  const { data, error } = await client.rpc('load_group_trip_sync_snapshot', {
    requested_group_id: groupDbId,
    requested_trip_id: tripId,
  });
  if (error) throw normalizeError(error);
  if (!data || typeof data !== 'object') {
    throw new RemoteTripSyncError('trip_not_found_or_forbidden', 'Trip is missing or you do not have access.');
  }
  const snapshot = data as Record<string, any>;
  if (!Array.isArray(snapshot.photos) || !Array.isArray(snapshot.expenses) || !Number.isSafeInteger(Number(snapshot.inputVersion))) {
    throw new RemoteTripSyncError('invalid_sync_snapshot', 'Server returned an invalid trip sync snapshot.');
  }
  return {
    groupRevision: Number(snapshot.groupRevision ?? 0),
    coverPhotoId: snapshot.coverPhotoId ?? undefined,
    coverVersion: Number(snapshot.coverVersion ?? 0),
    settledAt: snapshot.settledAt ?? undefined,
    settlementVersion: Number(snapshot.settlementVersion ?? 0),
    inputVersion: Number(snapshot.inputVersion),
    photos: snapshot.photos.map((row: Record<string, any>) => ({
      id: row.id, uri: '', storageKey: row.storageKey, mimeType: row.mimeType,
      sizeBytes: Number(row.sizeBytes), width: row.width ?? undefined, height: row.height ?? undefined,
      latitude: row.latitude ?? undefined, longitude: row.longitude ?? undefined,
      addedAt: row.addedAt, version: Number(row.version),
      ...(snapshot.photoNotesSupported === true ? photoFieldsFromRemoteNote(parseRemotePhotoNote(row.note)) : {}),
    })),
    expenses: snapshot.expenses.map((row: Record<string, any>) => ({
      id: row.id, title: row.title, amount: Number(row.amount),
      payerId: row.payerId, participantIds: row.participantIds,
      createdByUserId: row.createdByUserId ?? undefined, version: Number(row.version),
    })),
    photoNotesSupported: snapshot.photoNotesSupported === true,
    canEditPhotoDates: snapshot.photoNotesSupported === true && snapshot.canEditPhotoDates === true,
  };
}

export async function createRemoteExpense(
  client: SupabaseClient, groupDbId: string, tripId: string, expense: Expense, idempotencyKey?: string,
) {
  return command<RemoteExpense>(client, {
    groupDbId, tripId, action: 'expense.create', entityId: expense.id, payload: expense,
    expectedVersion: null, idempotencyKey,
  });
}

export async function updateRemoteExpense(
  client: SupabaseClient, groupDbId: string, tripId: string, expense: Expense, expectedVersion: number, idempotencyKey?: string,
) {
  return command<RemoteExpense>(client, {
    groupDbId, tripId, action: 'expense.update', entityId: expense.id, payload: expense,
    expectedVersion, idempotencyKey,
  });
}

export async function deleteRemoteExpense(
  client: SupabaseClient, groupDbId: string, tripId: string, expenseId: string, expectedVersion: number, idempotencyKey?: string,
) {
  return command<null>(client, { groupDbId, tripId, action: 'expense.delete', entityId: expenseId, expectedVersion, idempotencyKey });
}

export async function completeRemoteSettlement(
  client: SupabaseClient, groupDbId: string, tripId: string, inputVersion: number, expectedVersion: number, idempotencyKey?: string,
) {
  const commandId = idempotencyKey ?? createIdempotencyKey();
  const { data, error } = await client.rpc('complete_group_trip_settlement', {
    requested_group_id: groupDbId, requested_trip_id: tripId,
    requested_input_version: inputVersion, requested_settlement_version: expectedVersion, requested_idempotency_key: commandId,
  });
  if (error) throw normalizeError(error);
  if (!data || typeof data !== 'object' || !Number.isSafeInteger(Number((data as any).entityVersion))) {
    throw new RemoteTripSyncError('invalid_settlement_result', 'Server returned an invalid settlement result.');
  }
  return { ...(data as SyncCommandResult<RemoteSettlement>), commandId };
}

export async function reopenRemoteSettlement(
  client: SupabaseClient, groupDbId: string, tripId: string, expectedVersion: number, idempotencyKey?: string,
) {
  return command<RemoteSettlement>(client, {
    groupDbId, tripId, action: 'settlement.reopen', entityId: tripId, expectedVersion, idempotencyKey,
  });
}

export async function loadRemoteSettlementRequest(
  client: SupabaseClient, groupDbId: string, tripId: string,
): Promise<RemoteSettlementRequest | null> {
  const { data, error } = await client.rpc('load_group_trip_settlement_request', {
    requested_group_id: groupDbId, requested_trip_id: tripId,
  });
  if (error) throw normalizeError(error);
  if (data === null) return null;
  if (!data || typeof data !== 'object' || typeof (data as any).requestId !== 'string' || typeof (data as any).requestedAt !== 'string' ||
      !Number.isSafeInteger(Number((data as any).inputVersion)) || (data as any).status !== 'pending' ||
      !Array.isArray((data as any).transfers)) {
    throw new RemoteTripSyncError('invalid_settlement_request', 'Server returned an invalid settlement request.');
  }
  const transfers = (data as any).transfers.map((item: any) => {
    if (!item || typeof item.fromMemberId !== 'string' || typeof item.toMemberId !== 'string' ||
        !Number.isSafeInteger(Number(item.amount)) || Number(item.amount) <= 0 ||
        (item.completedAt !== null && typeof item.completedAt !== 'string')) {
      throw new RemoteTripSyncError('invalid_settlement_request', 'Server returned an invalid settlement transfer.');
    }
    return { fromMemberId: item.fromMemberId, toMemberId: item.toMemberId, amount: Number(item.amount), completedAt: item.completedAt };
  });
  return { requestId: (data as any).requestId, requestedAt: (data as any).requestedAt, inputVersion: Number((data as any).inputVersion), status: 'pending', transfers };
}

const SETTLEMENT_REQUEST_POLL_MS = 15000;

export function subscribeRemoteSettlementRequest(
  client: SupabaseClient, groupDbId: string, tripId: string, userId: string,
  onRequest: (request: RemoteSettlementRequest | null) => void,
  onError: (error: unknown) => void,
  canRefresh: () => boolean,
) {
  let closed = false;
  let reading = false;
  let queued = false;
  let mutating = false;
  let generation = 0;

  const refresh = async () => {
    if (closed || !canRefresh()) return;
    if (reading || mutating) { queued = true; return; }
    reading = true;
    queued = false;
    const readGeneration = generation;
    const isCurrent = () => !closed && canRefresh() && readGeneration === generation;
    try {
      const request = await loadRemoteSettlementRequest(client, groupDbId, tripId);
      if (isCurrent()) onRequest(request);
    } catch (error) {
      if (isCurrent()) onError(error);
    } finally {
      reading = false;
      if (queued) void refresh();
    }
  };

  const beginMutation = () => {
    if (closed || mutating || !canRefresh()) return null;
    mutating = true;
    generation += 1;
    return () => {
      mutating = false;
      void refresh();
    };
  };

  // These published streams are hints. Partial confirmations have no sync event,
  // and request notifications only reach members who owe a transfer.
  void refresh();
  const channel = client.channel(`settlement-request-${groupDbId}-${tripId}-${createIdempotencyKey()}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'group_sync_events', filter: `group_id=eq.${groupDbId}`,
    }, ({ new: row }) => {
      if (row.trip_client_id === tripId && row.entity_type !== 'photo') void refresh();
    })
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'group_notifications', filter: `recipient_user_id=eq.${userId}`,
    }, ({ new: row }) => {
      if (row.notification_type === 'settlement_requested' && row.group_id === groupDbId && row.trip_client_id === tripId) {
        void refresh();
      }
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') void refresh();
    });
  const timer = setInterval(() => { void refresh(); }, SETTLEMENT_REQUEST_POLL_MS);

  return {
    refresh,
    beginMutation,
    unsubscribe: () => {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      void client.removeChannel(channel);
    },
  };
}

export async function requestRemoteSettlement(
  client: SupabaseClient, groupDbId: string, tripId: string,
  inputVersion: number,
  transfers: Array<{ fromMemberId: string; toMemberId: string; amount: number }>,
): Promise<RemoteSettlementRequest> {
  const { data, error } = await client.rpc('request_group_trip_settlement', {
    requested_group_id: groupDbId, requested_trip_id: tripId, requested_input_version: inputVersion, requested_transfers: transfers,
  });
  if (error) throw normalizeError(error);
  if (!data || typeof data !== 'object' || typeof (data as any).requestId !== 'string' || typeof (data as any).requestedAt !== 'string' ||
      Number((data as any).inputVersion) !== inputVersion || !Array.isArray((data as any).transfers)) {
    throw new RemoteTripSyncError('invalid_settlement_request', 'Server returned an invalid settlement request.');
  }
  return data as RemoteSettlementRequest;
}

export async function completeRemoteSettlementTransfer(
  client: SupabaseClient, groupDbId: string, tripId: string, transferIndex: number, inputVersion: number,
): Promise<RemoteSettlementRequest | null> {
  const { data, error } = await client.rpc('complete_group_trip_settlement_transfer', {
    requested_group_id: groupDbId, requested_trip_id: tripId, requested_transfer_index: transferIndex, requested_input_version: inputVersion,
  });
  if (error) throw normalizeError(error);
  if (data === null) return null;
  if (!data || typeof data !== 'object' || typeof (data as any).requestedAt !== 'string' || !Array.isArray((data as any).transfers)) {
    throw new RemoteTripSyncError('invalid_settlement_request', 'Server returned an invalid settlement request.');
  }
  return data as RemoteSettlementRequest;
}

/** Publish a new photo. A matching live record resolves an ambiguous retry without rewriting it. */
export async function uploadRemoteTripPhoto(
  client: SupabaseClient,
  groupDbId: string,
  tripId: string,
  photo: RemotePhotoInput & { bytes: Uint8Array },
  isCurrent = () => true,
  beforeRegister?: () => Promise<void>,
): Promise<{ entity: RemotePhoto; groupRevision: number }> {
  const storageKey = `${groupDbId}/${tripId}/${photo.id}`;
  try {
    await uploadRemoteTripPhotoObject(client, groupDbId, tripId, photo, true);
    if (!isCurrent()) throw new Error('photo_session_changed');
    await beforeRegister?.();
    if (!isCurrent()) throw new Error('photo_session_changed');
    const result = await command<RemotePhoto>(client, {
      groupDbId, tripId, action: 'photo.upsert', entityId: photo.id, expectedVersion: null,
      payload: {
        storageKey, mimeType: photo.mimeType, sizeBytes: photo.sizeBytes, width: photo.width, height: photo.height,
        latitude: photo.latitude, longitude: photo.longitude, addedAt: photo.addedAt,
      },
    });
    if (!result.entity) throw normalizeError(null, 'photo_upsert');
    const { width, height, latitude, longitude } = result.entity;
    return { entity: { ...result.entity, width: width ?? undefined, height: height ?? undefined,
      latitude: latitude ?? undefined, longitude: longitude ?? undefined }, groupRevision: result.groupRevision };
  } catch (error) {
    if (!isCurrent()) throw error;
    const snapshot = await loadRemoteTripSync(client, groupDbId, tripId).catch(() => undefined);
    const registered = snapshot?.photos.find((item) => item.id === photo.id && item.storageKey === storageKey &&
      item.mimeType === photo.mimeType && item.sizeBytes === photo.sizeBytes && item.width === photo.width &&
      item.height === photo.height && item.latitude === photo.latitude && item.longitude === photo.longitude &&
      Date.parse(item.addedAt) === Date.parse(photo.addedAt));
    if (snapshot && registered) return { entity: registered, groupRevision: snapshot.groupRevision };
    // Keep the private object for retry. A missing snapshot or record cannot prove that a pending command failed.
    throw error;
  }
}

/** Uploads the private object. Migration uses insert-only uploads before publishing the group. */
export async function uploadRemoteTripPhotoObject(
  client: SupabaseClient,
  groupDbId: string,
  tripId: string,
  photo: { id: string; mimeType: string; sizeBytes: number; bytes: Uint8Array },
  upsert: boolean,
): Promise<string> {
  assertId(tripId, 'trip ID');
  assertId(photo.id, 'photo ID');
  if (photo.sizeBytes !== photo.bytes.byteLength || photo.sizeBytes > MAX_PHOTO_BYTES || photo.sizeBytes < 1) {
    throw new RemoteTripSyncError('invalid_photo_size', 'Photo must be between 1 byte and 20 MiB.');
  }
  const storageKey = `${groupDbId}/${tripId}/${photo.id}`;
  let uploadError: unknown;
  try {
    ({ error: uploadError } = await client.storage.from(PHOTO_BUCKET).upload(storageKey, photo.bytes, {
      contentType: photo.mimeType, upsert,
    }));
  } catch (error) {
    throw normalizeError(error, 'photo_storage_upload');
  }
  if (uploadError) throw normalizeError(uploadError, 'photo_storage_upload');
  return storageKey;
}

export async function setRemoteTripCover(
  client: SupabaseClient, groupDbId: string, tripId: string, photo: RemotePhoto, expectedCoverVersion: number,
  idempotencyKey?: string,
) {
  const { version: _version, ...metadata } = photo;
  const { id, storageKey, mimeType, sizeBytes, width, height, latitude, longitude, addedAt } = metadata;
  return command<RemotePhoto & { coverPhotoId: string }>(client, {
    groupDbId, tripId, action: 'photo.set_cover', entityId: photo.id, expectedVersion: expectedCoverVersion,
    idempotencyKey, payload: { id, storageKey, mimeType, sizeBytes, width, height, latitude, longitude, addedAt },
  });
}

export async function deleteRemoteTripPhoto(
  client: SupabaseClient, groupDbId: string, tripId: string, photoId: string, expectedVersion: number, idempotencyKey?: string,
): Promise<{
  groupRevision: number; entity: { coverPhotoId: string | null } | null; coverVersion?: number;
  storageObjectDeleted: boolean; storageCleanupError?: RemoteTripSyncError;
}> {
  let result: { groupRevision: number; entity: { coverPhotoId: string | null } | null; coverVersion?: number };
  const storageKey = `${groupDbId}/${tripId}/${photoId}`;
  try {
    result = await command<{ coverPhotoId: string | null }>(client, {
      groupDbId, tripId, action: 'photo.delete', entityId: photoId, expectedVersion, idempotencyKey,
    });
  } catch (error) {
    const rejected = error instanceof RemoteTripSyncError && error.remoteState === 'rejected';
    // A missing live row can mean an earlier delete committed. Require an authorized tombstone.
    const tombstone = !rejected || error.code === 'sync_version_conflict'
      ? await loadTripPhotoCleanupKeys(client, groupDbId, tripId, photoId).catch(() => []) : [];
    const snapshot = tombstone.includes(storageKey)
      ? await loadRemoteTripSync(client, groupDbId, tripId).catch(() => undefined) : undefined;
    if (!snapshot) {
      const normalized = normalizeError(error, 'photo_remote_delete');
      throw new RemoteTripSyncError(normalized.code, normalized.message, 'photo_remote_delete');
    }
    result = { groupRevision: snapshot.groupRevision, entity: { coverPhotoId: snapshot.coverPhotoId ?? null },
      coverVersion: snapshot.coverVersion };
  }
  try {
    await removeTripPhotoObjects(client, groupDbId, tripId, [storageKey]);
    return { ...result, storageObjectDeleted: true };
  } catch (error) {
    return { ...result, storageObjectDeleted: false, storageCleanupError: normalizeError(error, 'photo_storage_cleanup') };
  }
}

export async function cancelRemoteTripPhotoUpload(client: SupabaseClient, groupDbId: string, tripId: string, photoId: string) {
  const { data, error } = await client.rpc('cancel_group_trip_photo_upload', {
    requested_group_id: groupDbId, requested_trip_id: tripId, requested_photo_id: photoId,
  });
  if (error || (data !== null && (!Number.isSafeInteger(data) || data < 1))) {
    throw normalizeError(error, 'photo_remote_delete');
  }
  return data as number | null;
}

async function loadTripPhotoCleanupKeys(client: SupabaseClient, groupDbId: string, tripId: string, photoId?: string): Promise<string[]> {
  const { data, error } = await client.rpc('list_group_trip_photo_cleanup_keys', {
    requested_group_id: groupDbId, requested_trip_id: tripId, requested_photo_id: photoId ?? null,
  });
  if (error || !Array.isArray(data)) throw normalizeError(error, 'photo_storage_cleanup');
  return data;
}

async function removeTripPhotoObjects(client: SupabaseClient, groupDbId: string, tripId: string, keys: string[]) {
  if (keys.length === 0) return;
  try {
    const { error } = await client.storage.from(PHOTO_BUCKET).remove(keys);
    if (error) throw error;
    // Storage can return an empty successful response when RLS filters out the requested key.
    const remaining = await loadTripPhotoCleanupKeys(client, groupDbId, tripId);
    if (keys.some((key) => remaining.includes(key))) throw normalizeError(null, 'photo_storage_cleanup');
  } catch (error) {
    throw normalizeError(error, 'photo_storage_cleanup');
  }
}

export async function retryTripPhotoCleanup(client: SupabaseClient, groupDbId: string, tripId: string) {
  const keys = await loadTripPhotoCleanupKeys(client, groupDbId, tripId);
  for (let index = 0; index < keys.length; index += 100) {
    await removeTripPhotoObjects(client, groupDbId, tripId, keys.slice(index, index + 100));
  }
}

/** Download bytes through authenticated Storage RLS; callers may cache them only in app-private storage. */
export async function downloadRemoteTripPhoto(client: SupabaseClient, storageKey: string): Promise<Uint8Array> {
  let data: Blob | null;
  let error: unknown;
  try {
    ({ data, error } = await client.storage.from(PHOTO_BUCKET).download(storageKey, {}, { cache: 'no-store' }));
  } catch (caught) {
    throw normalizeError(caught, 'photo_download');
  }
  if (error) throw normalizeError(error, 'photo_download');
  if (!data) throw normalizeError(null, 'photo_download');
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (bytes.byteLength < 1 || bytes.byteLength > MAX_PHOTO_BYTES) {
    throw new RemoteTripSyncError('invalid_download_size', 'Downloaded photo has an invalid size.');
  }
  return bytes;
}

/**
 * Subscribe to one group's invalidation stream. Every subscribe/reconnect and event triggers an
 * authoritative trip fetch. The consumer should ignore snapshots older than its current revision.
 */
export function subscribeRemoteTripSync(
  client: SupabaseClient,
  groupDbId: string,
  tripId: string,
  onSnapshot: (snapshot: RemoteTripSyncSnapshot, event?: RemoteSyncEvent) => void,
  onError?: (error: Error) => void,
): () => void {
  let closed = false;
  let loading = false;
  let refreshQueued = false;
  let queuedEvent: RemoteSyncEvent | undefined;
  let lastRevision = -1;
  const refresh = async (event?: RemoteSyncEvent) => {
    if (closed) return;
    if (loading) { refreshQueued = true; queuedEvent = event ?? queuedEvent; return; }
    loading = true;
    try {
      const snapshot = await loadRemoteTripSync(client, groupDbId, tripId);
      if (!closed && snapshot.groupRevision >= lastRevision) {
        lastRevision = snapshot.groupRevision;
        onSnapshot(snapshot, event);
      }
    } catch (error) {
      if (!closed) onError?.(error instanceof Error ? error : new Error(String(error)));
    } finally {
      loading = false;
      if (refreshQueued && !closed) {
        const nextEvent = queuedEvent;
        refreshQueued = false;
        queuedEvent = undefined;
        void refresh(nextEvent);
      }
    }
  };
  const channel = client.channel(`group-trip-sync-${groupDbId}-${tripId}-${createIdempotencyKey()}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'group_sync_events', filter: `group_id=eq.${groupDbId}`,
    }, (payload) => {
      const event = payload.new as RemoteSyncEvent;
      if (event.trip_client_id === tripId) void refresh(event);
    })
    .subscribe((status, error) => {
      if (closed) return;
      if (status === 'SUBSCRIBED') void refresh();
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        onError?.(error instanceof Error ? error : new Error(`Trip sync subscription ${status.toLowerCase()}.`));
      }
    });
  return () => {
    if (closed) return;
    closed = true;
    void client.removeChannel(channel);
  };
}

// --- 사진 한마디·날짜 (261223_59 공통계약) ---

export type PhotoNoteAction = 'caption.set' | 'caption.clear' | 'date.file' | 'date.set';

/** 계약 오류 문자열 + 'unsupported'(서버에 함수 없음 = 옛 서버) + 'network'(그 밖: 연결·알 수 없음, 대기 유지). */
export type PhotoNoteErrorCode =
  | 'authentication_required' | 'invalid_photo_note' | 'photo_note_not_found' | 'photo_note_forbidden'
  | 'photo_date_forbidden' | 'photo_note_conflict' | 'photo_date_editor_forbidden' | 'photo_date_editor_invalid_member'
  | 'unsupported' | 'network';

const PHOTO_NOTE_ERROR_CODES: readonly PhotoNoteErrorCode[] = [
  'authentication_required', 'invalid_photo_note', 'photo_note_not_found', 'photo_note_forbidden',
  'photo_date_forbidden', 'photo_note_conflict', 'photo_date_editor_forbidden', 'photo_date_editor_invalid_member',
];

export class PhotoNoteError extends Error {
  public readonly code: PhotoNoteErrorCode;

  constructor(code: PhotoNoteErrorCode) {
    super(`Photo note request failed: ${code}`);
    this.code = code;
    this.name = 'PhotoNoteError';
  }
}

/** Supabase/PostgREST 오류 → 계약 코드. 서버 원문은 밖으로 내지 않는다. */
export function classifyPhotoNoteError(error: unknown): PhotoNoteErrorCode {
  if (error instanceof PhotoNoteError) return error.code;
  const fields = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const message = typeof fields.message === 'string' ? fields.message : '';
  const known = PHOTO_NOTE_ERROR_CODES.find((code) => message.includes(code));
  if (known) return known;
  if (fields.code === 'PGRST202' || fields.code === '42883' || /could not find the function/i.test(message)) return 'unsupported';
  return 'network';
}

/** 서버 PhotoNote JSON 검사. 모양이 틀리면 undefined(메모 없음으로 본다). */
export function parseRemotePhotoNote(value: unknown): RemotePhotoNote | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const note = value as Record<string, unknown>;
  const text = (field: unknown) => typeof field === 'string' && field ? field : null;
  const version = (field: unknown) => Number.isSafeInteger(Number(field)) && Number(field) >= 0 ? Number(field) : 0;
  const takenOn = isPhotoDate(note.takenOn) ? note.takenOn : null;
  const time = typeof note.takenTime === 'string' ? note.takenTime.slice(0, 8) : null;
  const takenTime = isPhotoTime(time) ? time : null;
  return {
    caption: text(note.caption), captionMemberId: text(note.captionMemberId), captionMemberName: text(note.captionMemberName),
    captionMemberActive: note.captionMemberActive !== false, takenOn, takenTime,
    dateSetManually: note.dateSetManually === true, captionVersion: version(note.captionVersion), dateVersion: version(note.dateVersion),
    canEditCaption: note.canEditCaption === true, canClearCaption: note.canClearCaption === true,
  };
}

/** set_group_trip_photo_note 한 번. 성공 = 서버 PhotoNote. 실패 = PhotoNoteError(code). */
export async function setRemotePhotoNote(
  client: SupabaseClient, groupDbId: string, tripId: string, photoId: string,
  request: { action: PhotoNoteAction; caption?: string | null; takenOn?: string | null; takenTime?: string | null; expectedVersion?: number | null },
): Promise<RemotePhotoNote> {
  assertId(tripId, 'trip ID');
  assertId(photoId, 'photo ID');
  let data: unknown;
  let error: unknown;
  try {
    ({ data, error } = await client.rpc('set_group_trip_photo_note', {
      target_group_id: groupDbId,
      target_trip_id: tripId,
      target_photo_id: photoId,
      note_action: request.action,
      note_caption: request.caption ?? null,
      note_taken_on: request.takenOn ?? null,
      note_taken_time: request.takenTime ?? null,
      expected_version: request.expectedVersion ?? null,
    }));
  } catch (caught) {
    throw new PhotoNoteError(classifyPhotoNoteError(caught));
  }
  if (error) throw new PhotoNoteError(classifyPhotoNoteError(error));
  const note = parseRemotePhotoNote(data);
  if (!note) throw new PhotoNoteError('network');
  return note;
}

/** 모임장만: 멤버의 사진 날짜 고치기 권한 켜기·끄기. */
export async function setRemotePhotoDateEditor(
  client: SupabaseClient, groupDbId: string, userId: string, enabled: boolean,
): Promise<boolean> {
  let data: unknown;
  let error: unknown;
  try {
    ({ data, error } = await client.rpc('set_group_photo_date_editor', {
      target_group_id: groupDbId, target_user_id: userId, enabled,
    }));
  } catch (caught) {
    throw new PhotoNoteError(classifyPhotoNoteError(caught));
  }
  if (error) throw new PhotoNoteError(classifyPhotoNoteError(error));
  return data === true;
}

/** 이 모임에서 사진 날짜 권한을 받은 계정 목록(활성 멤버). */
export async function listRemotePhotoDateEditors(
  client: SupabaseClient, groupDbId: string,
): Promise<Array<{ userId: string; grantedAt: string }>> {
  let data: unknown;
  let error: unknown;
  try {
    ({ data, error } = await client.rpc('list_group_photo_date_editors', { target_group_id: groupDbId }));
  } catch (caught) {
    throw new PhotoNoteError(classifyPhotoNoteError(caught));
  }
  if (error) throw new PhotoNoteError(classifyPhotoNoteError(error));
  if (!Array.isArray(data)) throw new PhotoNoteError('network');
  return data.filter((row) => row && typeof row.user_id === 'string')
    .map((row) => ({ userId: row.user_id as string, grantedAt: typeof row.granted_at === 'string' ? row.granted_at : '' }));
}
