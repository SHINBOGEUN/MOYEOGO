import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../supabase/migrations/202610240001_group_trip_sync_commands.sql', import.meta.url), 'utf8');
const photoDeleteBranch = migration.split("elsif requested_action = 'photo.delete' then")[1]
  ?.split("elsif requested_action like 'expense.%' then")[0];

test('photo.delete locks only live rows and authorizes only live rows before mutation', () => {
  assert.ok(photoDeleteBranch, 'photo.delete branch exists');
  assert.match(photoDeleteBranch, /select p\.version into ver[\s\S]*?p\.deleted_at is null for update;/);
  assert.match(photoDeleteBranch, /if not exists \(select 1[\s\S]*?p\.deleted_at is null[\s\S]*?p\.added_by_user_id=uid/);
  assert.match(photoDeleteBranch, /update public\.group_trip_sync_photos p set deleted_at=now\(\)[\s\S]*?and p\.deleted_at is null;/);
});

const operations = readFileSync(new URL('../supabase/migrations/202612020003_trip_photo_operations.sql', import.meta.url), 'utf8');

test('tombstone reads are limited to the remove API and the active uploader or owner', () => {
  const read = operations.split('create policy moyeogo_trip_photo_objects_read_active')[1].split('create policy')[0];
  const cleanup = operations.split('create policy moyeogo_trip_photo_cleanup_select')[1].split('create function public.list')[0];
  assert.match(read, /object\.get_authenticated[\s\S]*?is_active_trip_path\(name\)[\s\S]*?p\.deleted_at is null/);
  assert.doesNotMatch(read, /delete_many|object\.sign/);
  assert.equal([...cleanup.matchAll(/object\.delete_many/g)].length, 2);
  assert.equal([...cleanup.matchAll(/can_remove_tombstone\(name\)/g)].length, 2);
  assert.match(operations, /p\.deleted_at is not null\s+and m\.user_id = \(select auth\.uid\(\)\) and m\.status = 'active'\s+and \(p\.added_by_user_id = m\.user_id or g\.owner_user_id = m\.user_id\)/);
  assert.match(operations, /grant execute on function public\.list_group_trip_photo_cleanup_keys\(uuid,text,text\) to authenticated/);
});

test('operator cleanup claims exclude live and reserved files and block competing registration', () => {
  const inventory = operations.split('create view moyeogo_photo_private.cleanup_candidates')[1].split('revoke')[0];
  assert.match(inventory, /p\.storage_key is null or p\.deleted_at is not null/);
  assert.match(inventory, /deleted_parent[\s\S]*?interval '24 hours'[\s\S]*?local_data_migration_photos[\s\S]*?job\.verified_at is null/);
  assert.match(operations, /check_photo_object\(\)[\s\S]*?pg_advisory_xact_lock[\s\S]*?cleanup_claims[\s\S]*?o\.owner_id = new\.added_by_user_id::text/);
  assert.match(operations, /claim_trip_photo_cleanup\(object_key text\)[\s\S]*?pg_advisory_xact_lock[\s\S]*?cleanup_candidates[\s\S]*?insert into moyeogo_photo_private\.cleanup_claims/);
  assert.match(operations, /t\.value - 'photos' - 'coverPhotoId'/);
  assert.doesNotMatch(operations, /delete from storage\.objects/i);
});
