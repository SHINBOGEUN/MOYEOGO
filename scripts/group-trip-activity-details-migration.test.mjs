import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sql = readFileSync(new URL('../supabase/migrations/202610250003_group_trip_activity_details.sql', import.meta.url), 'utf8');

test('activity detail RPC is scoped, five-row paginated, and joins audit by exact event key', () => {
  assert.match(sql, /a\.event_id\s*=\s*e\.id/);
  assert.match(sql, /a\.action\s*=\s*e\.action/);
  assert.match(sql, /m\.status\s*=\s*'active'/);
  assert.match(sql, /trip\.value\s*->>\s*'id'\s*=\s*requested_trip_id/);
  assert.match(sql, /e\.group_id\s*=\s*requested_group_id/);
  assert.match(sql, /e\.trip_client_id\s*=\s*requested_trip_id/);
  assert.match(sql, /least\(greatest\(coalesce\(requested_limit, 5\), 1\), 5\)/);
  assert.match(sql, /order by e\.created_at desc, e\.id desc/);
  assert.match(sql, /\(e\.created_at, e\.id\) < \(cursor_time, cursor_event_id\)/);
});

test('only create events project title and amount, with no entity ID or raw audit state', () => {
  assert.match(sql, /case when p\.action = 'expense\.create' then p\.after_state ->> 'title' end/);
  assert.match(sql, /case when p\.action = 'expense\.create' then \(p\.after_state ->> 'amount'\)::bigint end/);
  assert.match(sql, /returns table\s*\([\s\S]*?expense_title text,[\s\S]*?expense_amount_krw bigint,[\s\S]*?next_cursor text\s*\)/);
  assert.doesNotMatch(sql, /entity_client_id|actor_user_id,\s*expense_title|after_state jsonb/);
  assert.match(sql, /grant execute on function public\.list_group_trip_activity\(uuid, text, integer, text\) to authenticated/);
  assert.match(sql, /revoke all on function public\.list_group_trip_activity\(uuid, text, integer, text\) from public, anon/);
});

const fixSql = readFileSync(new URL('../supabase/migrations/202612240001_fix_group_trip_activity_ambiguous.sql', import.meta.url), 'utf8');
const rollbackSql = readFileSync(new URL('../supabase/rollback/202612240001.sql', import.meta.url), 'utf8');
const lf = (text) => text.replace(/\r\n/g, '\n');
const fromCreate = (text) => lf(text).slice(lf(text).indexOf('create or replace function public.list_group_trip_activity('));
const bareCteColumns = /select created_at, id from page|select \* from candidates order by created_at/;

test('65b fix qualifies the CTE columns that clashed with RETURNS TABLE (42702)', () => {
  assert.doesNotMatch(fixSql, bareCteColumns);
  assert.match(fixSql, /select pg\.created_at, pg\.id from page pg order by pg\.created_at asc, pg\.id asc limit 1/);
  assert.match(fixSql, /select c\.\* from candidates c order by c\.created_at desc, c\.id desc limit bounded_limit/);
});

test('65b fix keeps everything else of 202610250003 byte for byte', () => {
  const normalize = (text) => fromCreate(text)
    .replace('select c.* from candidates c order by c.created_at desc, c.id desc', 'select * from candidates order by created_at desc, id desc')
    .replace('select pg.created_at, pg.id from page pg order by pg.created_at asc, pg.id asc', 'select created_at, id from page order by created_at asc, id asc');
  assert.equal(normalize(fixSql), fromCreate(sql));
});

test('65b rollback restores the 202610250003 definition inside one transaction', () => {
  const body = lf(rollbackSql);
  assert.match(body, /^begin;$/m);
  assert.match(body, /^commit;\s*$/m);
  assert.equal(fromCreate(body).replace(/\n+commit;\s*$/, '\n'), fromCreate(sql).replace(/\n*$/, '\n'));
});
