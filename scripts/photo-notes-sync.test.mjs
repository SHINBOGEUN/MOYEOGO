import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captionConflict, checkPhotoCaption, effectivePhotoCaption, photoNoteAbilities, photoNoteSaveState,
  reconcilePhotoNote, resolvePhotoNoteConflict, withFileTakenAt, withPhotoCaption, withPhotoTakenOn,
  withReadFileDate, withSharedPhotoEntity, canManagePhotoDateEditor,
} from '../src/domain/photoNote.ts';
import { mergeRemoteTripSyncSnapshot, preserveTripSyncEntities } from '../src/domain/tripSyncMapping.ts';
import { preserveLocalGroupPhotoUris } from '../src/data/localGroupPhotos.ts';
import {
  classifyPhotoNoteError, listRemotePhotoDateEditors, loadRemoteTripSync, setRemotePhotoDateEditor, setRemotePhotoNote,
} from '../src/data/remoteTripSync.ts';
import { sendPendingPhotoNote, sendMigratedPhotoNotes, planMigratedPhotoNotes } from '../src/data/photoNoteSync.ts';
import { attachMigratedPhotoNotes } from '../src/domain/photoNote.ts';

const serverNote = (extra = {}) => ({
  caption: null, captionMemberId: null, captionMemberName: null, captionMemberActive: true,
  takenOn: null, takenTime: null, dateSetManually: false, captionVersion: 0, dateVersion: 0,
  canEditCaption: true, canClearCaption: false, ...extra,
});
const sharedPhoto = (extra = {}) => ({
  id: 'p1', uri: 'file:///p1.jpg', addedAt: '2026-10-16T00:00:00Z', storageKey: 'g/t/p1', mimeType: 'image/jpeg',
  sizeBytes: 10, version: 1, ...extra,
});
const draftPhoto = (extra = {}) => ({ id: 'd1', uri: 'file:///d1.jpg', addedAt: '2026-10-16T00:00:00Z', ...extra });
const snapshotRow = (note, extra = {}) => ({
  id: 'p1', storageKey: 'g/t/p1', mimeType: 'image/jpeg', sizeBytes: 10, width: null, height: null,
  latitude: null, longitude: null, addedAt: '2026-10-16T00:00:00Z', version: 1, note, ...extra,
});
const serverSnapshot = (rows, extra = {}) => ({
  groupRevision: 9, coverPhotoId: null, coverVersion: 0, settledAt: null, settlementVersion: 0, inputVersion: 1,
  photos: rows, expenses: [], ...extra,
});
const clientReturning = (data, calls = []) => ({ rpc: async (name, args) => { calls.push([name, args]); return { data, error: null }; } });

test('caption check: 60 code points ok, 61 rejected, emoji counted like char_length, newline becomes a space', () => {
  assert.deepEqual(checkPhotoCaption('가'.repeat(60)), { ok: true, caption: '가'.repeat(60), length: 60 });
  assert.equal(checkPhotoCaption('가'.repeat(61)).reason, 'too_long');
  assert.equal(checkPhotoCaption('😀'.repeat(60)).ok, true);
  assert.equal(checkPhotoCaption('😀'.repeat(61)).ok, false);
  assert.equal(checkPhotoCaption('👨‍👩‍👧').length, 5); // ZWJ 가족 = 코드포인트 5개(서버 char_length와 같음)
  assert.deepEqual(checkPhotoCaption(' 바다\n좋아\r\n최고 '), { ok: true, caption: '바다 좋아 최고', length: 8 });
  assert.equal(checkPhotoCaption('   \n  ').reason, 'empty');
  assert.equal(checkPhotoCaption('').reason, 'empty');
});

test('snapshot mapping: new server carries note fields, old server has none and says unsupported', async () => {
  const note = serverNote({ caption: '노을', captionMemberId: 'm1', captionMemberName: '민지', takenOn: '2026-10-16',
    takenTime: '17:09:00', captionVersion: 2, dateVersion: 1, canEditCaption: false, canClearCaption: true });
  const fresh = await loadRemoteTripSync(clientReturning(serverSnapshot([snapshotRow(note)], { photoNotesSupported: true, canEditPhotoDates: true })), 'g', 't');
  assert.equal(fresh.photoNotesSupported, true);
  assert.equal(fresh.canEditPhotoDates, true);
  assert.equal(fresh.photos[0].takenOn, '2026-10-16');
  assert.equal(fresh.photos[0].takenTime, '17:09:00');
  assert.deepEqual(fresh.photos[0].note, { caption: '노을', captionMemberId: 'm1', captionMemberName: '민지', captionMemberActive: true,
    captionVersion: 2, dateVersion: 1, canEditCaption: false, canClearCaption: true });
  const old = await loadRemoteTripSync(clientReturning(serverSnapshot([snapshotRow(undefined)], { canEditPhotoDates: true })), 'g', 't');
  assert.equal(old.photoNotesSupported, false);
  assert.equal(old.canEditPhotoDates, false);
  assert.equal('note' in old.photos[0], false);
  assert.equal('takenOn' in old.photos[0], false);
  const empty = await loadRemoteTripSync(clientReturning(serverSnapshot([snapshotRow(null)], { photoNotesSupported: true })), 'g', 't');
  assert.equal('note' in empty.photos[0], false);
});

test('merge keeps a pending caption, drops it once the server has the same text, flags a conflict when the version moved', () => {
  const trip = { id: 't', name: 'T', expenses: [], photos: [sharedPhoto({ pendingNote: { caption: { text: '내 글', baseVersion: 0, updatedAt: 'x' } } })] };
  const snapshot = (note) => ({ groupRevision: 3, coverVersion: 0, settlementVersion: 0, inputVersion: 1, expenses: [],
    photoNotesSupported: true, canEditPhotoDates: false,
    photos: [{ ...sharedPhoto(), uri: '', ...(note ? { note } : {}) }] });
  const kept = mergeRemoteTripSyncSnapshot(trip, snapshot());
  assert.equal(kept.photos[0].pendingNote.caption.text, '내 글');
  assert.equal(kept.photos[0].uri, 'file:///p1.jpg');
  assert.equal(kept.photoNotesSupported, true);
  assert.equal(photoNoteSaveState(kept.photos[0]).caption, 'unsaved');
  const same = mergeRemoteTripSyncSnapshot(trip, snapshot({ caption: '내 글', captionVersion: 1, dateVersion: 0 }));
  assert.equal(same.photos[0].pendingNote, undefined);
  const other = mergeRemoteTripSyncSnapshot(trip, snapshot({ caption: '민지 글', captionMemberId: 'm2', captionMemberName: '민지', captionVersion: 1, dateVersion: 0 }));
  assert.equal(photoNoteSaveState(other.photos[0]).caption, 'conflict');
  assert.deepEqual(captionConflict(other.photos[0], 'm1'), { kind: 'other', mine: '내 글', server: '민지 글', serverMemberName: '민지' });
  assert.equal(captionConflict(other.photos[0], 'm2').kind, 'same-member');
  assert.equal(effectivePhotoCaption(other.photos[0]), '내 글');
  const taken = resolvePhotoNoteConflict(other.photos[0], 'caption', 'server');
  assert.equal(effectivePhotoCaption(taken), '민지 글');
  const mine = resolvePhotoNoteConflict(other.photos[0], 'caption', 'mine');
  assert.deepEqual(mine.pendingNote.caption, { text: '내 글', baseVersion: 1, updatedAt: 'x' });
});

test('old server: merge keeps this phone\'s date, caption and pending; full-group refresh keeps them too', () => {
  const local = sharedPhoto({ takenOn: '2026-10-16', takenTime: '10:00:00', pendingNote: { fileDate: { takenOn: '2026-10-16', takenTime: '10:00:00' } } });
  const trip = { id: 't', name: 'T', expenses: [], photos: [local] };
  const merged = mergeRemoteTripSyncSnapshot(trip, { groupRevision: 3, coverVersion: 0, settlementVersion: 0, inputVersion: 1, expenses: [],
    photoNotesSupported: false, canEditPhotoDates: false, photos: [{ ...sharedPhoto(), uri: '' }] });
  assert.equal(merged.photos[0].takenOn, '2026-10-16');
  assert.deepEqual(merged.photos[0].pendingNote, local.pendingNote);
  const groups = [{ id: 'g', name: 'G', members: [], trips: [{ id: 't', name: 'T', expenses: [], photos: [{ ...sharedPhoto(), uri: '' }] }] }];
  const localGroups = [{ ...groups[0], trips: [{ ...groups[0].trips[0], photos: [local] }] }];
  const refreshed = preserveLocalGroupPhotoUris(groups, localGroups);
  assert.deepEqual(refreshed[0].trips[0].photos[0].pendingNote, local.pendingNote);
  const normalizedLocal = [{ ...localGroups[0], trips: [{ ...merged }] }];
  const full = preserveTripSyncEntities(groups, normalizedLocal);
  assert.equal(full[0].trips[0].photoNotesSupported, false);
  assert.deepEqual(full[0].trips[0].photos[0].pendingNote, local.pendingNote);
});

test('new server: pending date conflict and file date dropped once the server has a date', () => {
  const remote = sharedPhoto({ uri: '', takenOn: '2026-10-17', dateSetManually: true, note: { captionVersion: 0, dateVersion: 2 } });
  const local = sharedPhoto({ pendingNote: { date: { takenOn: '2026-10-18', baseVersion: 1 }, fileDate: { takenOn: '2026-10-16' } } });
  const merged = reconcilePhotoNote(remote, local, true);
  assert.deepEqual(merged.pendingNote, { date: { takenOn: '2026-10-18', baseVersion: 1, conflict: true } });
  const sameDate = reconcilePhotoNote(remote, sharedPhoto({ pendingNote: { date: { takenOn: '2026-10-17', baseVersion: 1 } } }), true);
  assert.equal(sameDate.pendingNote, undefined);
});

test('share overwrite keeps the file date and draft caption as pending, without re-uploading', () => {
  const draft = withPhotoCaption(withFileTakenAt(draftPhoto(), { takenOn: '2026-10-16', takenTime: '09:00:00' }, true), '첫 글', true, 'now');
  assert.deepEqual(draft.pendingNote, { fileDate: { takenOn: '2026-10-16', takenTime: '09:00:00' }, caption: { text: '첫 글', baseVersion: 0, updatedAt: 'now' } });
  const entity = { id: 'd1', addedAt: draft.addedAt, storageKey: 'g/t/d1', mimeType: 'image/jpeg', sizeBytes: 10, version: 1 };
  const shared = withSharedPhotoEntity(draft, entity, draft.uri);
  assert.equal(shared.storageKey, 'g/t/d1');
  assert.equal(shared.takenOn, '2026-10-16');
  assert.deepEqual(shared.pendingNote, draft.pendingNote);
  // 기기 전용 모임 글(note.caption)도 공유 전 사진이면 대기로 넘긴다.
  const deviceStyle = withSharedPhotoEntity(draftPhoto({ note: { caption: '폰 글', captionVersion: 0, dateVersion: 0 } }), entity, 'file:///d1.jpg');
  assert.equal(deviceStyle.pendingNote.caption.text, '폰 글');
});

test('device-only groups save at once; shared groups queue; same text as server clears the queue', () => {
  const device = withPhotoTakenOn(withPhotoCaption(draftPhoto(), '혼자 글', false), null, false);
  assert.equal(device.note.caption, '혼자 글');
  assert.equal(device.dateSetManually, true);
  assert.equal(device.pendingNote, undefined);
  const shared = sharedPhoto({ note: { caption: '그대로', captionVersion: 3, dateVersion: 0 } });
  assert.equal(withPhotoCaption(shared, '그대로', true).pendingNote, undefined);
  assert.deepEqual(withPhotoCaption(shared, null, true, 't').pendingNote, { caption: { text: null, baseVersion: 3, updatedAt: 't' } });
  assert.deepEqual(withPhotoTakenOn(shared, '2026-10-17', true).pendingNote, { date: { takenOn: '2026-10-17', baseVersion: 0 } });
});

test('file date backfill never touches a person\'s date and marks the photo as read', () => {
  const manual = sharedPhoto({ dateSetManually: true });
  assert.equal(withReadFileDate(manual, { takenOn: '2026-10-16' }, true), manual);
  const read = withReadFileDate(sharedPhoto(), undefined, true);
  assert.equal(read.fileDateRead, true);
  assert.equal(withReadFileDate(read, { takenOn: '2026-10-16' }, true), read);
  const found = withReadFileDate(sharedPhoto(), { takenOn: '2026-10-16' }, true);
  assert.deepEqual(found.pendingNote, { fileDate: { takenOn: '2026-10-16' } });
  assert.equal(withReadFileDate(draftPhoto(), { takenOn: '2026-10-16' }, false).pendingNote, undefined);
});

test('abilities: server values, device-only owner, old server hides writes on shared photos', () => {
  const shared = { groupShared: true, trip: { photoNotesSupported: true, canEditPhotoDates: false } };
  const others = sharedPhoto({ note: { caption: '남의 글', captionVersion: 1, dateVersion: 0, canEditCaption: false, canClearCaption: true } });
  assert.deepEqual(photoNoteAbilities(others, shared), { mode: 'shared', canWriteCaption: false, canEditCaption: false,
    canClearCaption: true, canEditDate: false, showAuthor: true, showDateHint: true });
  const empty = photoNoteAbilities(sharedPhoto(), { groupShared: true, trip: { photoNotesSupported: true, canEditPhotoDates: true } });
  assert.equal(empty.canWriteCaption, true);
  assert.equal(empty.canEditDate, true);
  assert.equal(empty.showDateHint, false);
  const old = photoNoteAbilities(sharedPhoto(), { groupShared: true, trip: {} });
  assert.equal(old.mode, 'unsupported');
  assert.equal(old.canWriteCaption || old.canEditDate || old.canClearCaption, false);
  const oldDraft = photoNoteAbilities(draftPhoto(), { groupShared: true, trip: {} });
  assert.equal(oldDraft.canWriteCaption, true);
  assert.equal(oldDraft.canEditDate, false);
  const device = photoNoteAbilities(draftPhoto({ note: { caption: 'x', captionVersion: 0, dateVersion: 0 } }), { groupShared: false, trip: {} });
  assert.deepEqual(device, { mode: 'device', canWriteCaption: false, canEditCaption: true, canClearCaption: true,
    canEditDate: true, showAuthor: false, showDateHint: false });
  assert.equal(canManagePhotoDateEditor({ groupShared: true, serverSupported: true, isOwner: true, targetIsAccountMember: true, targetIsSelf: false }), true);
  assert.equal(canManagePhotoDateEditor({ groupShared: true, serverSupported: false, isOwner: true, targetIsAccountMember: true, targetIsSelf: false }), false);
  assert.equal(canManagePhotoDateEditor({ groupShared: true, serverSupported: true, isOwner: false, targetIsAccountMember: true, targetIsSelf: false }), false);
});

test('RPC args and error classification match the shared contract', async () => {
  const calls = [];
  const note = await setRemotePhotoNote(clientReturning(serverNote({ caption: '글', captionVersion: 1 }), calls), 'g', 't', 'p1',
    { action: 'caption.set', caption: '글', expectedVersion: 0 });
  assert.equal(note.caption, '글');
  assert.deepEqual(calls[0], ['set_group_trip_photo_note', {
    target_group_id: 'g', target_trip_id: 't', target_photo_id: 'p1', note_action: 'caption.set',
    note_caption: '글', note_taken_on: null, note_taken_time: null, expected_version: 0,
  }]);
  assert.equal(await setRemotePhotoDateEditor(clientReturning(true, calls), 'g', 'u', true), true);
  assert.deepEqual(calls[1], ['set_group_photo_date_editor', { target_group_id: 'g', target_user_id: 'u', enabled: true }]);
  assert.deepEqual(await listRemotePhotoDateEditors(clientReturning([{ user_id: 'u', granted_at: '2026-12-23T00:00:00Z' }], calls), 'g'),
    [{ userId: 'u', grantedAt: '2026-12-23T00:00:00Z' }]);
  assert.deepEqual(calls[2], ['list_group_photo_date_editors', { target_group_id: 'g' }]);
  assert.equal(classifyPhotoNoteError({ message: 'photo_note_conflict', code: 'P0001' }), 'photo_note_conflict');
  assert.equal(classifyPhotoNoteError({ message: 'x', code: 'PGRST202' }), 'unsupported');
  assert.equal(classifyPhotoNoteError({ message: 'function does not exist', code: '42883' }), 'unsupported');
  assert.equal(classifyPhotoNoteError(new TypeError('Network request failed')), 'network');
  assert.equal(classifyPhotoNoteError({ message: 'photo_date_editor_invalid_member' }), 'photo_date_editor_invalid_member');
  await assert.rejects(setRemotePhotoNote({ rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }) },
    'g', 't', 'p1', { action: 'date.file', takenOn: '2026-10-16' }), (error) => error.code === 'unsupported');
});

function scriptedClient(responses, calls = []) {
  return { calls, rpc: async (name, args) => {
    calls.push(args);
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next.error ? { data: null, error: next.error } : { data: next, error: null };
  } };
}

test('send: file date, then manual date on top of it, then caption; all saved clears pending', async () => {
  const photo = sharedPhoto({ pendingNote: {
    fileDate: { takenOn: '2026-10-16', takenTime: '09:00:00' }, date: { takenOn: '2026-10-17', baseVersion: 0 },
    caption: { text: '글', baseVersion: 0, updatedAt: 'x' } } });
  const client = scriptedClient([
    serverNote({ takenOn: '2026-10-16', takenTime: '09:00:00', dateVersion: 1 }),
    serverNote({ takenOn: '2026-10-17', takenTime: '09:00:00', dateSetManually: true, dateVersion: 2 }),
    serverNote({ caption: '글', captionMemberId: 'm1', captionMemberName: '나', takenOn: '2026-10-17', takenTime: '09:00:00',
      dateSetManually: true, captionVersion: 1, dateVersion: 2, canClearCaption: true }),
  ]);
  const result = await sendPendingPhotoNote(client, 'g', 't', photo);
  assert.deepEqual(result.issues, []);
  assert.deepEqual(client.calls.map((args) => [args.note_action, args.expected_version]), [['date.file', null], ['date.set', 1], ['caption.set', 0]]);
  assert.equal(client.calls[0].note_taken_time, '09:00:00');
  assert.equal(result.photo.pendingNote, undefined);
  assert.equal(result.photo.note.caption, '글');
  assert.equal(result.photo.takenOn, '2026-10-17');
  assert.equal(result.photo.dateSetManually, true);
});

test('send: offline keeps everything pending; old server stops; draft photos are not sent', async () => {
  const photo = sharedPhoto({ pendingNote: { caption: { text: '글', baseVersion: 0, updatedAt: 'x' } } });
  const offline = await sendPendingPhotoNote(scriptedClient([new TypeError('Network request failed')]), 'g', 't', photo);
  assert.deepEqual(offline.issues, ['stopped']);
  assert.equal(offline.stoppedBy, 'network');
  assert.deepEqual(offline.photo.pendingNote, photo.pendingNote);
  const old = await sendPendingPhotoNote(scriptedClient([{ error: { code: 'PGRST202', message: 'Could not find the function' } }]), 'g', 't', photo);
  assert.equal(old.stoppedBy, 'unsupported');
  assert.deepEqual(old.photo.pendingNote, photo.pendingNote);
  const draft = draftPhoto({ pendingNote: photo.pendingNote });
  const client = scriptedClient([]);
  assert.equal((await sendPendingPhotoNote(client, 'g', 't', draft)).photo, draft);
  assert.equal(client.calls.length, 0);
});

test('send: conflict keeps my text flagged; lost date permission drops the pending date; deleted photo drops all', async () => {
  const photo = sharedPhoto({ pendingNote: { date: { takenOn: '2026-10-17', baseVersion: 1 }, caption: { text: '늦은 글', baseVersion: 0, updatedAt: 'x' } } });
  const result = await sendPendingPhotoNote(scriptedClient([
    { error: { message: 'photo_date_forbidden' } }, { error: { message: 'photo_note_conflict' } },
  ]), 'g', 't', photo);
  assert.deepEqual(result.issues, ['dateForbidden', 'conflict']);
  assert.deepEqual(result.photo.pendingNote, { caption: { text: '늦은 글', baseVersion: 0, updatedAt: 'x', conflict: true } });
  const gone = await sendPendingPhotoNote(scriptedClient([{ error: { message: 'photo_note_not_found' } }]), 'g', 't', photo);
  assert.deepEqual(gone.issues, ['notFound']);
  assert.equal(gone.photo.pendingNote, undefined);
  // 올린 사람이 아니면 date.file 거절 → 다시 보내지 않음.
  const notUploader = await sendPendingPhotoNote(scriptedClient([{ error: { message: 'photo_note_forbidden' } }]), 'g', 't',
    sharedPhoto({ pendingNote: { fileDate: { takenOn: '2026-10-16' } } }));
  assert.equal(notUploader.photo.pendingNote, undefined);
});

test('after phone-record migration, device notes go out through the new function', async () => {
  const calls = [];
  const client = { rpc: async (name, args) => { calls.push([name, args]); return { data: serverNote({ captionVersion: 1 }), error: null }; } };
  const originals = [{ id: 'local-g', name: 'G', members: [], trips: [{ id: 't', name: 'T', expenses: [], photos: [
    draftPhoto({ takenOn: '2026-10-16', takenTime: '10:00:00', note: { caption: '추억', captionVersion: 0, dateVersion: 0 } }),
    draftPhoto({ id: 'd2' }),
  ] }] }];
  const result = await sendMigratedPhotoNotes(client, planMigratedPhotoNotes(originals, new Map([['local-g', 'db-g']])));
  assert.deepEqual(calls.map(([, args]) => [args.target_group_id, args.target_photo_id, args.note_action]),
    [['db-g', 'd1', 'date.file'], ['db-g', 'd1', 'caption.set']]);
  assert.deepEqual(result, { sent: 1, failed: 0, unsent: [] });
});

test('60b-5: migration notes that fail stay as unsent, and attach to the new photo as pendingNote', async () => {
  const originals = [{ id: 'local-g', name: 'G', members: [], trips: [{ id: 't', name: 'T', expenses: [], photos: [
    draftPhoto({ note: { caption: '추억', captionVersion: 0, dateVersion: 0 } }),
    draftPhoto({ id: 'd2', note: { caption: '바다', captionVersion: 0, dateVersion: 0 } }),
  ] }] }];
  const planned = planMigratedPhotoNotes(originals, new Map([['local-g', 'db-g']]));
  assert.deepEqual(planned.map((entry) => [entry.groupDbId, entry.tripId, entry.photoId, entry.pendingNote.caption.text]),
    [['db-g', 't', 'd1', '추억'], ['db-g', 't', 'd2', '바다']]);
  // 연결이 끊기면 멈추고, 그 사진과 남은 사진 모두 unsent
  const result = await sendMigratedPhotoNotes(scriptedClient([new Error('Network request failed')]), planned);
  assert.equal(result.sent, 0);
  assert.deepEqual(result.unsent.map((entry) => entry.photoId), ['d1', 'd2']);
  assert.equal(result.unsent[0].pendingNote.caption.text, '추억');

  // 스냅샷을 받으면 이 여행 사진에만 붙고, 이미 대기가 있는 사진은 덮지 않는다
  const photos = [sharedPhoto({ id: 'd1', storageKey: 'db-g/t/d1' }), sharedPhoto({ id: 'd2', storageKey: 'db-g/t/d2', pendingNote: { caption: { text: '새 글', baseVersion: 0, updatedAt: 'x' } } })];
  const other = { groupDbId: 'db-x', tripId: 't', photoId: 'd1', pendingNote: { caption: { text: '남의', baseVersion: 0, updatedAt: 'x' } } };
  const attached = attachMigratedPhotoNotes(photos, [...result.unsent, other], 'db-g', 't');
  assert.equal(attached.attached, 1);
  assert.equal(attached.photos[0].pendingNote.caption.text, '추억');
  assert.equal(attached.photos[1].pendingNote.caption.text, '새 글');
  // 겹치는 d2 한마디는 버리지 않고 rest(이전 작업)에 남는다
  assert.deepEqual(attached.rest.map((entry) => [entry.groupDbId, entry.photoId, entry.pendingNote.caption?.text]),
    [['db-g', 'd2', '바다'], ['db-x', 'd1', '남의']]);
});

test('60c: leftover migrated note merges with a non-conflicting pending, waits on a conflicting one, attaches later', () => {
  const caption = { text: '추억', baseVersion: 0, updatedAt: 'a' };
  const migrated = { groupDbId: 'db-g', tripId: 't', photoId: 'd1', pendingNote: { caption, fileDate: { takenOn: '2026-10-16' } } };
  // 날짜만 대기 중 + 이전 글(한마디·파일 날짜): 한마디는 합치고, 날짜 칸은 겹쳐서 남긴다
  const dateOnly = sharedPhoto({ id: 'd1', storageKey: 'db-g/t/d1', pendingNote: { date: { takenOn: '2026-10-17', baseVersion: 1 } } });
  const first = attachMigratedPhotoNotes([dateOnly], [migrated], 'db-g', 't');
  assert.equal(first.attached, 1);
  assert.deepEqual(first.photos[0].pendingNote, { date: { takenOn: '2026-10-17', baseVersion: 1 }, caption });
  assert.deepEqual(first.rest, [{ ...migrated, pendingNote: { fileDate: { takenOn: '2026-10-16' } } }]);

  // 한마디가 대기 중이면 덮지 않고 통째로 남긴다(붙인 것 없음 → 이전 작업 그대로)
  const captionPending = sharedPhoto({ id: 'd1', storageKey: 'db-g/t/d1', pendingNote: { caption: { text: '새 글', baseVersion: 0, updatedAt: 'b' } } });
  const blocked = attachMigratedPhotoNotes([captionPending], [{ ...migrated, pendingNote: { caption } }], 'db-g', 't');
  assert.equal(blocked.attached, 0);
  assert.equal(blocked.photos[0].pendingNote.caption.text, '새 글');
  assert.deepEqual(blocked.rest, [{ ...migrated, pendingNote: { caption } }]);

  // 그 대기가 끝난 뒤(대기 없음) 다음 스냅샷에서 남은 것이 붙는다
  const done = sharedPhoto({ id: 'd1', storageKey: 'db-g/t/d1' });
  const later = attachMigratedPhotoNotes([done], [...first.rest, ...blocked.rest], 'db-g', 't');
  assert.equal(later.attached, 1);
  assert.deepEqual(later.photos[0].pendingNote, { fileDate: { takenOn: '2026-10-16' }, caption });
  assert.deepEqual(later.rest, []);
});
