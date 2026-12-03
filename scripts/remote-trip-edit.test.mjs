import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/data/remoteGroups.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const api = {};
new Function('exports', 'require', outputText)(api, (name) => {
  assert.equal(name, './supabase');
  return { supabase: null };
});

const groupDbId = '00000000-0000-0000-0000-000000000313';
const original = {
  name: 'Trip A', destination: 'Seoul', detailAddress: '', dateRange: '2020. 1. 1. - 2020. 1. 2.', treasurerId: 'owner',
};
const details = {
  name: 'Edited A', destination: 'Busan', detailAddress: 'Station', dateRange: '2020. 2. 1. - 2020. 2. 2.', treasurerId: 'member',
};

test('trip edit sends only the original and requested editable fields for the target trip', async () => {
  const calls = [];
  const client = { rpc: async (...args) => {
    calls.push(args);
    return { data: null, error: null };
  } };
  const existing = { ...original, id: 'trip-a', expenses: [{ id: 'expense' }], photos: [{ id: 'photo' }], settledAt: '2020-01-02' };
  const { detailAddress, ...legacyTrip } = existing;

  await api.editRemoteGroupTripDetails(client, groupDbId, existing.id, legacyTrip, { ...details, expenses: [] });

  assert.deepEqual(calls, [['edit_group_trip_details', {
    requested_group_id: groupDbId,
    requested_trip_id: existing.id,
    expected_details: original,
    requested_details: details,
  }]]);
});

test('trip edit reports the server conflict to the caller', async () => {
  const client = { rpc: async () => ({ data: null, error: { message: 'group_trip_details_conflict' } }) };
  await assert.rejects(api.editRemoteGroupTripDetails(client, groupDbId, 'trip-a', original, details),
    (error) => error instanceof api.RemoteGroupApiError && error.code === 'group_trip_details_conflict');
});
