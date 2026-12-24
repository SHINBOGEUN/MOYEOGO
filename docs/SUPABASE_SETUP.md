# Supabase 계정 연결 설정

이 문서는 모여Go 앱의 이메일·Google·Kakao 로그인과 Supabase 기능을 설정하는 순서다. 로그인 완료만으로 데이터 동기화나 멤버 초대가 검증되는 것은 아니다. 원격 모임 스키마와 API는 적용했지만, 두 계정 간 초대·수락·탈퇴·삭제 흐름은 실제 기기에서 확인해야 한다.

Supabase 프로젝트는 앱에 연결되어 있다. 로컬 마이그레이션 파일은 프로젝트 DB에 자동 적용되지 않으므로, 아래 SQL을 대시보드에서 실행해야 프로필·친구 기능이 동작한다.

## 1. Supabase 프로젝트 만들기

1. Supabase에서 새 프로젝트를 만들고 데이터베이스 비밀번호를 안전한 비밀번호 관리 앱에 저장한다.
2. 프로젝트의 **Project URL**과 **Publishable key**를 확인한다. 과거 화면에 `anon` key로 표시되는 공개 키도 사용할 수 있다.
3. 앱의 로컬 `.env` 파일에 아래 두 값을 설정한다. `.env`는 Git에 포함되지 않는다.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

앱에 `service_role` 또는 `secret` 키를 넣지 않는다. 설정을 바꾼 다음 Expo 서버를 재시작한다. 예: `npx.cmd expo start --clear`.

## 2. 데이터베이스 스키마와 접근 정책 적용

Supabase Dashboard의 SQL Editor에서 아래 파일을 순서대로 열어 전체 실행한다. Supabase CLI 프로젝트를 사용한다면 migration으로 적용할 수 있다.

1. [`../supabase/migrations/202610100001_initial_schema.sql`](../supabase/migrations/202610100001_initial_schema.sql)
2. [`../supabase/migrations/202610120001_profiles_and_friends.sql`](../supabase/migrations/202610120001_profiles_and_friends.sql)
3. [`../supabase/migrations/202610120002_nickname_availability.sql`](../supabase/migrations/202610120002_nickname_availability.sql)
4. [`../supabase/migrations/202610130001_friend_management.sql`](../supabase/migrations/202610130001_friend_management.sql)
5. [`../supabase/migrations/202610140001_friend_notifications.sql`](../supabase/migrations/202610140001_friend_notifications.sql)
6. [`../supabase/migrations/202610140002_friend_push_token_conflict_fix.sql`](../supabase/migrations/202610140002_friend_push_token_conflict_fix.sql)
7. [`../supabase/migrations/202610160001_remote_group_snapshots_and_friend_invites.sql`](../supabase/migrations/202610160001_remote_group_snapshots_and_friend_invites.sql)
8. [`../supabase/migrations/202610170001_remote_group_lifecycle_and_notifications.sql`](../supabase/migrations/202610170001_remote_group_lifecycle_and_notifications.sql)
9. [`../supabase/migrations/202610170002_remote_group_invitation_notifications.sql`](../supabase/migrations/202610170002_remote_group_invitation_notifications.sql)
10. [`../supabase/migrations/202610180001_group_notification_read_state.sql`](../supabase/migrations/202610180001_group_notification_read_state.sql)
11. [`../supabase/migrations/202610190001_auto_start_group_trips.sql`](../supabase/migrations/202610190001_auto_start_group_trips.sql)
12. [`../supabase/migrations/202610220001_trip_start_prompt_flow.sql`](../supabase/migrations/202610220001_trip_start_prompt_flow.sql)
13. [`../supabase/migrations/202610220002_active_member_trip_creation_notifications.sql`](../supabase/migrations/202610220002_active_member_trip_creation_notifications.sql)
14. [`../supabase/migrations/202610220003_owner_delete_group_trip.sql`](../supabase/migrations/202610220003_owner_delete_group_trip.sql)
15. [`../supabase/migrations/202610220004_group_trip_delete_tombstones.sql`](../supabase/migrations/202610220004_group_trip_delete_tombstones.sql)
16. [`../supabase/migrations/202610220005_create_group_trip_variable_collision_fix.sql`](../supabase/migrations/202610220005_create_group_trip_variable_collision_fix.sql)
17. [`../supabase/migrations/202610240001_group_trip_sync_commands.sql`](../supabase/migrations/202610240001_group_trip_sync_commands.sql)
18. [`../supabase/migrations/202610240002_group_trip_photo_owner_update_policy.sql`](../supabase/migrations/202610240002_group_trip_photo_owner_update_policy.sql)
19. [`../supabase/migrations/202610240003_group_trip_photo_orphan_select_policy.sql`](../supabase/migrations/202610240003_group_trip_photo_orphan_select_policy.sql)
20. [`../supabase/migrations/202610240004_sync_tombstone_and_photo_path_policies.sql`](../supabase/migrations/202610240004_sync_tombstone_and_photo_path_policies.sql)
21. [`../supabase/migrations/202610240005_storage_photo_delete_requires_tombstone.sql`](../supabase/migrations/202610240005_storage_photo_delete_requires_tombstone.sql)
22. [`../supabase/migrations/202610250001_group_trip_change_audit.sql`](../supabase/migrations/202610250001_group_trip_change_audit.sql)
23. [`../supabase/migrations/202610250002_group_expense_audit_read_api.sql`](../supabase/migrations/202610250002_group_expense_audit_read_api.sql)
24. [`../supabase/migrations/202610250003_group_trip_activity_details.sql`](../supabase/migrations/202610250003_group_trip_activity_details.sql)
25. [`../supabase/migrations/202611260001_trip_settlement_requests.sql`](../supabase/migrations/202611260001_trip_settlement_requests.sql)
26. [`../supabase/migrations/202612020001_group_invitation_links.sql`](../supabase/migrations/202612020001_group_invitation_links.sql)
27. [`../supabase/migrations/202612020002_local_data_migration.sql`](../supabase/migrations/202612020002_local_data_migration.sql)
28. [`../supabase/migrations/202612020003_trip_photo_operations.sql`](../supabase/migrations/202612020003_trip_photo_operations.sql)
29. [`../supabase/migrations/202612020004_group_settlement_push_notifications.sql`](../supabase/migrations/202612020004_group_settlement_push_notifications.sql) — 선행 마이그레이션 적용을 확인한 뒤 [모임·정산 푸시](#모임정산-푸시)의 절차를 따릅니다.
30. [`../supabase/migrations/202612030001_historical_expense_members.sql`](../supabase/migrations/202612030001_historical_expense_members.sql) — [탈퇴자가 포함된 지출과 정산 적용](#탈퇴자가-포함된-지출과-정산-적용)의 절차를 따릅니다.
31. [`../supabase/migrations/202612030002_edit_group_trip_details.sql`](../supabase/migrations/202612030002_edit_group_trip_details.sql) — [공유 여행 기본 정보 수정 적용](#공유-여행-기본-정보-수정-적용)의 절차를 따릅니다.
32. [`../supabase/migrations/202612230001_trip_photo_notes.sql`](../supabase/migrations/202612230001_trip_photo_notes.sql) — **2026-12-23 운영 적용 완료.** 사진 한마디·찍은 날·날짜 고치기 권한. 운영 적용 전 [원격 적용 사전 확인](04_작업지시/261223_59_원격적용_사전확인.md)으로 26·28·30·31번 상태를 읽기 전용으로 확인하고, 사후 확인은 [`../supabase/checks/202612230001.sql`](../supabase/checks/202612230001.sql), 되돌리기는 [`../supabase/rollback/202612230001.sql`](../supabase/rollback/202612230001.sql)(표·트리거는 남김), 시험은 [사진 한마디 SQL 테스트](../supabase/tests/trip_photo_notes.sql)입니다.
33. [`../supabase/migrations/202612230002_trip_photo_upload_policy_fix.sql`](../supabase/migrations/202612230002_trip_photo_upload_policy_fix.sql) — **2026-12-23 운영 적용 완료.** 20번 사진 올리기 규칙 버그(맨 `name`이 모임 이름으로 묶여 모임장·멤버 새 사진 올리기 거부, 모임 이름을 경로 꼴로 지으면 남의 모임 폴더에 올릴 수 있음)를 고칩니다. 운영에 버그가 있는지 먼저 [`../supabase/checks/202612230002.sql`](../supabase/checks/202612230002.sql)(읽기 전용)으로 보고, 순서는 [원격 적용 사전 확인](04_작업지시/261223_59_원격적용_사전확인.md), 되돌리기는 [`../supabase/rollback/202612230002.sql`](../supabase/rollback/202612230002.sql)(버그도 되돌아옴), 시험은 [사진 올리기 규칙 SQL 테스트](../supabase/tests/trip_photo_upload_policy.sql)입니다. 32번을 되돌린 뒤 다시 켤 때는 [`../supabase/rollback/202612230001_reenable.sql`](../supabase/rollback/202612230001_reenable.sql)을 씁니다.
34. [`../supabase/migrations/202612240001_fix_group_trip_activity_ambiguous.sql`](../supabase/migrations/202612240001_fix_group_trip_activity_ambiguous.sql) — **2026-12-24 운영 적용 완료.** 여행 상세 활동 내역이 42702로 항상 실패하던 함수 하나를 고칩니다(기록 변경 없음). 본문 지문 적용 전 `5d2abbf7…`, 적용 후 `c76d5d0d…`로 기대값과 같고 [`../supabase/checks/202612240001.sql`](../supabase/checks/202612240001.sql) 결과도 모두 기대값입니다. CLI 이력에는 등록되지 않았습니다. 절차: [사전 확인](04_작업지시/261224_65b_원격적용_사전확인.md).

1~6번 마이그레이션은 계정·친구·친구 알림·푸시 토큰 기능을 준비한다. 7번은 계정별 원격 모임 스냅샷과 친구 초대·수락을 추가한다. 8번은 초대 상태 조회, 생성자 전용 원격 모임 삭제, 계정 멤버 탈퇴, 생성자용 앱 내 알림을 추가한다. 9번은 초대받은 계정에게 초대 알림을 저장하고, 수락하면 모임 생성자에게 수락 알림을 저장한다. 10번은 알림 읽음 상태를 저장한다. 11번은 여행 시작 시각을 서버가 보호하도록 하고 lifecycle RPC를 준비한다. 12번은 예정일의 자동 시작을 끄고 활성 계정 회원에게 시작 확인 알림을 만들며, 사용자가 확인한 경우에만 서버 RPC가 여행을 시작하게 한다. `pg_cron`의 15분 스케줄러는 앱 내 알림 행만 생성하며 OS 푸시를 보내지 않는다. 사진 파일은 기기별 경로를 서버에 보내지 않으며 사진 메타데이터만 스냅샷에 포함된다. 모임 초대·탈퇴·삭제 및 여행 시작의 실제 기기 흐름은 별도로 검증해야 한다.

현재 연결된 `myg` 프로젝트에는 2026-10-22 기준 1~16번 마이그레이션을 SQL Editor에서 적용했다. 10~12번은 알림 읽음 상태와 사용자가 확인하는 여행 시작 흐름을 추가한다. `pg_cron`을 활성화하고 `moyeogo-trip-start-prompts` 작업을 `*/15 * * * *`로 등록했다. 13번은 모임의 활성 계정 회원이 개별 여행을 원자적으로 생성하는 RPC, 다른 활성 계정 회원에게 보내는 인앱 알림, 앱 목록에 필요한 `groupDbId`, 알림 수신자 전용 RLS/Realtime 구독을 추가한다. 14·15번은 모임장 전용 여행 삭제, 정산·비용 보호, tombstone 및 오래된 스냅샷 필터를 추가한다. **14번만 따로 적용하면 안 된다.** 14번과 15번은 반드시 이 순서로 한 트랜잭션에 묶어 적용한다. 16번은 `create_group_trip`의 변수명과 컬럼명이 겹쳐 발생한 SQL 모호성 오류를 고친다. RPC 서명과 인증된 계정 전용 실행 권한은 유지했다. 적용 후 읽기 전용 점검에서 새 변수명, 수정된 멱등성 키 조회, 기존 응답·알림 계약 및 권한을 확인했다. 실제 여행은 만들지 않았다. SQL Editor 실행은 `supabase_migrations.schema_migrations`에 CLI 이력을 자동 등록하지 않는다. 이 프로젝트에서 향후 `supabase db push`를 쓰기 전에는 기존 SQL Editor 적용 이력과 CLI 마이그레이션 이력을 먼저 맞춰, 비멱등 migration을 중복 실행하지 않도록 확인한다. 새 Supabase 프로젝트에는 선행 migration을 확인한 뒤 14·15번은 한 트랜잭션으로, 16번은 그 뒤 적용한다. 마이그레이션 적용만으로 실제 기기 동작이 검증되지는 않으므로 앱에서 별도로 테스트한다.

2026-10-24에 17~21번 shared trip sync migration을 준비하고 정적·독립 검토를 마친 뒤 `myg` (`lucgrjuewvvpgmdzjeys`) SQL Editor에서 사용자가 실행했다. 읽기 전용 postflight에서 여섯 sync 테이블, 두 SECURITY DEFINER RPC의 authenticated 허용/anon 거부, 테이블 RLS와 클라이언트 쓰기 권한 차단, 비공개 20 MiB 사진 버킷, 사진 Storage 정책, `group_sync_events` Realtime publication, 여행 삭제 보호 trigger를 확인했다. 17번은 활성 모임원 전용 여행 동기화 데이터, 원자적 변경 RPC, 한 번의 DB 스냅샷으로 읽는 RPC, 비공개 사진 버킷과 Realtime 변경 이벤트를 만든다. 18~21번은 업로드 재시도, 고아 파일 재시도, tombstone 비노출과 사진 경로 제한, tombstone이 기록된 사진만 삭제 가능하게 하는 Storage 정책을 보강한다. 사진 삭제는 대표 사진 참조를 함께 해제한다. **다섯 migration은 적용됐으므로 다시 실행하지 않는다.** 실행용 묶음은 [`../supabase/manual_apply_trip_sync_20261024.sql`](../supabase/manual_apply_trip_sync_20261024.sql)이다. 앱 TypeScript와 48개 단위 테스트는 통과했고 독립 검토에서 차단 이슈가 없었다. 실제 갤럭시·에뮬레이터 간 여행·사진·지출·정산 동기화는 아직 테스트하지 않았다. SQL Editor 수동 적용은 CLI migration history를 자동 갱신하지 않으므로, `supabase db push` 전에 이력을 맞춘다.

2026-10-25에 `202610250001_group_trip_change_audit.sql`과 `202610250002_group_expense_audit_read_api.sql`을 `myg` (`lucgrjuewvvpgmdzjeys`) Supabase SQL Editor에서 순서대로 한 트랜잭션으로 적용했다. 읽기 전용 사후 점검에서 감사 테이블과 RLS, 세 audit trigger, `list_group_expense_audit`의 authenticated 허용·anon/public 거부, 내부 trigger 함수의 앱 역할 실행 거부, 인덱스, `group_sync_events` 직접 쓰기 권한 차단을 확인했다. 감사 테이블은 앱 역할이 직접 읽거나 쓸 수 없으며, 앱은 활성 모임 멤버의 해당 여행 이력만 조회 RPC로 읽는다. 지출 삭제 이력은 변경 전 상태만 반환한다. 앱의 여행 상세 “최근 변경 이력” 화면은 RPC에 연결되어 있으나 실제 데이터 표시·기기 흐름은 확인하지 않았다. 실행 묶음은 [`../supabase/manual_apply_trip_audit_20261025.sql`](../supabase/manual_apply_trip_audit_20261025.sql)이다. 테스트용 여행·지출은 만들지 않았다. SQL Editor 적용은 CLI migration history에 자동 등록되지 않으므로 `supabase db push` 전에 이력을 맞춘다.

2026-10-25에 `202610250003_group_trip_activity_details.sql`을 `myg` (`lucgrjuewvvpgmdzjeys`) SQL Editor에서 한 트랜잭션으로 적용했다. 사전 조회에서 RPC는 없었고, 선행 audit table은 존재했다. 독립 SQL·QA 검토에서 차단 이슈는 없었다. 읽기 전용 사후 점검에서 RPC 존재, `SECURITY DEFINER`/`STABLE`, authenticated 실행 허용과 anon/public 거부, 활성 멤버 및 현재 여행 확인, 최대 5행 cursor page, 감사 테이블 RLS, authenticated/anon 직접 감사 테이블 SELECT 거부를 확인했다. RPC는 `expense.create`에만 제목과 원화 금액을 노출하며 raw audit JSON을 반환하지 않는다. 실제 앱에서 여행 활동 및 지출 제목·금액 표시까지는 아직 기기 검증하지 않았다. SQL Editor 적용은 CLI migration history에 자동 등록되지 않으므로 `supabase db push` 전에 이력을 맞춘다.

프로필과 닉네임 기능에 필요한 첫 세 마이그레이션을 적용한 뒤 로그인하면 닉네임 등록 화면이 나타난다. 이미 로그인한 계정은 migration 적용 직후 앱에서 닉네임 중복 확인을 다시 시도하면 된다. DB 적용에 실패하면 중복 확인 RPC를 찾을 수 없다는 오류가 표시되므로 세 번째 migration 적용 여부와 PostgREST 스키마 캐시를 점검한다.

### 운영 DB 적용 기록 (2026-12-23)

SQL Editor에서 읽기 전용 조회로 26~31번의 주요 객체가 모두 있음을 확인했습니다(번호별 checks 상세 대조는 하지 않음). 32·33번을 차례로 적용했고 두 번호의 checks 결과가 모두 기대값입니다. 이 문서 아래의 '적용 여부 미확인·적용 대기' 문구보다 이 기록이 우선합니다. CLI 이력에는 등록되지 않았으므로 `supabase db push` 전에 이력을 맞춰야 합니다. 조회문: `docs/04_작업지시/261223_59_원격적용_사전확인.md`

### 26번·28번 운영 DB 확인 기록

2026-12-03 11:49 KST에 이 작업 환경에서 운영 대상 `myg` (`lucgrjuewvvpgmdzjeys`)에 접속을 시도했습니다. Supabase Dashboard와 관리 API는 HTTPS 연결에 실패했고, 프로젝트 REST 및 DB 호스트 이름은 해석되지 않았습니다. 로컬에서도 인증에 사용할 Supabase CLI 연결 정보, DB 접속 설정이나 자격 증명을 확인하지 못했습니다. 운영 이력과 객체를 조회하지 못해 **26번과 28번 모두 적용 여부 확인 못 함**으로 기록합니다.

1. 인증된 Dashboard에서 `myg`와 프로젝트 ref를 확인한 뒤 SQL Editor에서 읽기 전용으로 확인합니다. 기존 대시보드 적용 기록을 확인하고, `to_regclass('supabase_migrations.schema_migrations')` 결과가 있으면 `select version from supabase_migrations.schema_migrations where version in ('202612020001', '202612020003') order by version;`으로 CLI 버전을 조회합니다. SQL Editor 수동 실행은 CLI 이력에 자동 등록되지 않습니다.
2. 아래 항목에 따라 각 버전의 실제 객체 정의·권한·정책을 파일과 대조합니다. 모두 일치하면 적용 확인으로 기록합니다. 적용 기록이나 변경 흔적이 없고 기존 정의가 유지될 때 미적용 확인으로 기록합니다. 해당 버전의 변경이 일부만 반영됐거나 적용 이력과 객체가 충돌하면 차이를 남기고 원인을 확인할 때까지 전체 파일 실행을 보류합니다.
3. 미적용이 확인되고 선행 조건이 충족된 파일만 SQL Editor에서 한 번 실행한 뒤 같은 항목을 다시 읽기 전용으로 확인합니다. 적용 확인된 파일은 재실행하지 않습니다. 확인 시각, 버전, 객체·권한 확인 결과와 수동 적용 이력을 이 문서에 남기고 `supabase db push` 전에 확인된 적용분의 CLI 이력을 맞춥니다.

### 공유 여행 기본 정보 수정 적용

**31번 `202612030002` 운영 적용 및 사후 확인 대기.** 새 앱의 공유 여행 수정은 이 마이그레이션을 적용한 뒤 사용할 수 있습니다. 일회용 PostgreSQL 17에 1~31번을 적용하고 [공유 여행 수정 SQL 테스트](../supabase/tests/edit_group_trip_details.sql)를 실행했습니다.

1. 대상 프로젝트 `myg`와 30번까지의 적용 이력을 확인합니다. `to_regprocedure('public.edit_group_trip_details(uuid,text,jsonb,jsonb)')`로 새 함수의 존재 여부를 읽기 전용으로 조회합니다.
2. 미적용이 확인되면 SQL Editor에서 [31번 SQL](../supabase/migrations/202612030002_edit_group_trip_details.sql)을 한 번 실행합니다. 적용 후 `pg_get_functiondef`로 정의와 빈 `search_path`를 확인하고, `authenticated` 실행 허용과 `anon`·`PUBLIC` 실행 거부를 확인합니다. 확인된 수동 적용분의 CLI 이력은 `supabase db push` 전에 맞춥니다.
3. 실기기에서는 소유자가 여행 A의 수정 화면을 엽니다. 다른 활성 계정으로 같은 모임에 여행 B를 만든 뒤 소유자 계정에서 A를 수정 저장합니다. 양쪽 계정에서 모임을 다시 열어 A의 수정과 B의 유지 여부를 확인합니다.

### 탈퇴자가 포함된 지출과 정산 적용

**30번 `202612030001` 운영 적용 및 사후 확인 대기.** 기존 지출의 결제자·분담자와 모임 스냅샷 명단 순서를 서버 정산에 사용합니다. 두 RPC의 정의를 한 트랜잭션으로 교체합니다. 일회용 PostgreSQL 17에서 1~30번 SQL을 적용하고 기존 지출 수정, 송금 제한, 정산 요청 알림 생성과 완료 확인을 검증했습니다.

1. Dashboard에서 대상 프로젝트 `myg` (`lucgrjuewvvpgmdzjeys`)와 29번까지의 적용 이력을 확인합니다. `pg_get_functiondef`로 `public.apply_group_trip_sync_change(uuid,text,text,text,jsonb,bigint,uuid)`와 `public.request_group_trip_settlement(uuid,text,bigint,jsonb)` 정의를 17·25번 및 30번 SQL과 대조합니다. `pg_trigger`에서 지출 감사·정산 입력 버전 트리거와 29번의 `group_trip_settlement_request_notification` 활성 상태를 확인합니다.
2. 30번이 미적용이고 선행 조건이 충족되면 SQL Editor에서 [30번 SQL](../supabase/migrations/202612030001_historical_expense_members.sql)을 한 번 실행합니다. 사후 읽기 전용 확인에서 두 RPC의 새 정의, `SECURITY DEFINER`와 빈 `search_path`, `authenticated` 실행 허용 및 `anon`·`PUBLIC` 실행 거부를 확인합니다. 지출 감사·정산 입력 버전·알림 트리거의 활성 상태를 다시 확인하고, `supabase db push` 전에 확인된 수동 적용분의 CLI 이력을 맞춥니다.
3. 일회용 DB에서 [탈퇴자 지출 SQL 테스트](../supabase/tests/historical_expense_members.sql)와 [정산 알림 SQL 테스트](../supabase/tests/group_settlement_notifications.sql)를 실행합니다. 실기기에서는 지출 등록 → 참여자 탈퇴 → 잔액과 나머지 1원 확인 → 기존 지출 편집 → 새 지출의 기본 분담자 확인 → 정산 요청에서 송금 권한과 제한 확인 순서로 점검합니다.

### 모임 수정과 일회용 초대 링크 적용

**26번 `202612020001` 운영 DB 적용 여부 확인 못 함.** 원격 모임의 이름·명단 수정과 일회용 링크의 발급·미리보기·수락을 연결합니다. 로컬 PostgreSQL 17에서 전체 마이그레이션, 초대 회귀 SQL, 두 세션 동시 수락을 확인한 기록이 있습니다. [운영 DB 확인 기록과 공통 절차](#26번28번-운영-db-확인-기록)

1. 선행 객체로 `public.group_members`, `public.group_invitations`, `public.group_member_invitations`, `public.group_trip_sync_expenses`와 `public.save_group_snapshot(text,text,jsonb,jsonb)`, `public.create_group_invitation(uuid,timestamptz)`, `public.accept_group_invitation(text)`를 확인합니다. 26번의 적용에는 25번 정산 요청이 필요하지 않습니다.
2. `to_regprocedure`와 `pg_get_functiondef`로 발급 `create_group_invitation(uuid,timestamptz)`·`create_group_invitation(uuid,text,uuid)`, 미리보기 `preview_group_invitation(text,uuid)`, 수락 `accept_group_invitation(text)`·`accept_group_invitation(text,uuid)`, 명단 수정 `edit_group_roster(uuid,uuid,text,jsonb,text,jsonb,jsonb)`의 서명과 정의를 확인합니다. 같은 서명으로 교체된 `save_group_snapshot(text,text,jsonb,jsonb)`도 정의를 대조합니다. `has_function_privilege`로 발급·미리보기·수락·명단 수정의 `authenticated` 실행 허용과 `anon` 실행 거부, 내부 `get_usable_group_invitation(text)`의 두 역할 실행 거부를 확인합니다. 함수 ACL에서 이 초대·명단 함수들에 대한 `PUBLIC` 실행 거부도 확인합니다.
3. `pg_policies`에서 `public.group_members`의 `members_owner_update_unlinked`와 `members_owner_delete_unlinked`가 `client_member_id is null`로 제한되는지 확인합니다. `pg_class.relrowsecurity`와 `has_table_privilege`로 `public.group_invitations`의 RLS와 앱 역할 직접 접근 차단을, `pg_indexes`로 `group_invitations_member_idx`를 확인합니다. 미적용으로 확인해 [26번 SQL](../supabase/migrations/202612020001_group_invitation_links.sql)을 실행한 경우 같은 검사를 반복합니다.

### 휴대폰 기록 이전 적용

27번 마이그레이션은 정산 입력 버전, 지출 감사, 모임 초대·명단 수정과 비공개 사진 버킷을 사용합니다. 운영체제 임시 디렉터리의 PostgreSQL 17.2에서 서버 저장·검증, 두 세션의 중복 요청 처리, 초대 회귀를 확인했습니다. Storage 테스트는 객체 메타데이터 행을 삽입해 이전 계정의 지정 경로만 허용하는 RLS 정책을 확인했습니다. 원격 `myg`의 실제 객체 상태, 적용과 적용 후 확인, Storage API를 통한 사진 업로드는 확인 대기 중입니다. [Supabase Storage 접근 제어](https://supabase.com/docs/guides/storage/security/access-control)

1. Dashboard에서 대상 프로젝트 `myg` (`lucgrjuewvvpgmdzjeys`)를 확인합니다. 기존 대시보드 적용 이력과 `to_regclass`, `to_regprocedure`로 25·26번의 정산·명단 수정 객체, `public.group_sync_event_audit`, `public.load_group_trip_sync_snapshot(uuid,text)`, `storage.objects.metadata`를 확인합니다. `storage.buckets`에서 `moyeogo-trip-photos`가 비공개이며 크기 제한이 20 MiB인지 확인합니다. `public.local_data_migrations`와 새 RPC가 이미 있는지도 확인합니다. [Supabase Storage 객체 스키마](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/storage/schema/design.mdx)
2. 선행 객체가 모두 있고 27번이 미적용 상태라면 SQL Editor에서 27번 파일을 한 번 실행합니다. 25·26번이 빠져 있으면 각 항목의 적용 이력을 먼저 확인합니다. 적용한 파일을 재실행하지 않습니다.
3. 읽기 전용으로 `prepare_local_data_migration(uuid,uuid,jsonb,boolean,boolean)`, `get_local_data_migration(uuid,uuid)`, `finish_local_data_migration(uuid,uuid)`의 서명과 인증 역할 실행 권한, 익명 역할 실행 차단을 확인합니다. 세 이전 테이블의 RLS 및 앱 역할 직접 접근 거부, `storage.objects`의 `moyeogo_trip_photo_migration_insert` 정책과 비공개 버킷을 확인합니다. 적용 결과를 이 문서에 기록하고 `supabase db push` 전에 대시보드 이력과 CLI 이력을 맞춥니다.
4. 회귀 SQL은 테스트 전용 DB에서 실행합니다. [이전 회귀 SQL](../supabase/tests/local_data_migration.sql)

**폰에서 확인할 순서**

1. 기존 기기 기록이 있는 휴대폰에서 로그아웃한 뒤 로그인 화면에 기존 기기 기록 안내가 사라졌는지 확인합니다.
2. 이전할 계정으로 로그인해 **내 계정 → 이 휴대폰 기록 이전**에서 모임·여행·지출·사진과 완료 건수를 확인하고, 모임별 본인 항목과 사진·위치 범위를 선택합니다.
3. 이전을 시작하고 사진 업로드 중 연결을 끊거나 앱을 닫습니다. 연결을 복구해 같은 화면에서 재시도하고 진행과 완료가 표시되는지 확인합니다.
4. 모임의 멤버 순서·소유자, 여행 종료, 지출 결제자·분담자, 정산 완료, 대표 사진과 위치 선택 결과를 비교합니다. 다른 계정으로 로그인했을 때 초대 수락 전 이전 모임이 보이지 않는지 확인합니다.
5. 이전 계정으로 재로그인해 모임·여행·지출이 한 번씩만 표시되는지 확인합니다.

테스트 DB에서는 [초대 회귀 SQL](../supabase/tests/group_invitation_links.sql)로 권한, 계정 불일치, 친구 지정 대상 보호, 수락 전 RLS 차단, 재발급, 만료, 재사용과 명단 저장을 확인할 수 있습니다. 같은 링크를 두 계정이 동시에 수락할 때는 두 별도 세션에서 첫 트랜잭션의 커밋을 잠시 보류한 상태로 둘째 수락을 시작합니다. 커밋 후 첫 계정만 활성화되고 둘째는 `invitation_already_used`를 반환하는지 확인합니다.

실기기 확인 순서입니다. 생성자가 모임 수정에서 친구를 추가한 뒤 친구 계정의 받은 초대에서 수락합니다. 이어서 생성자가 `일회용 초대 링크`를 공유합니다. 아직 모임에 참여하지 않은 계정의 폰에서 앱을 종료한 상태로 링크를 열어 로그인하고 초대 내용을 확인합니다. 명시적으로 수락한 뒤 모임 목록을 확인하고 같은 링크를 다시 열어 사용 거절을 확인합니다. 메시지 앱에서 `moyeogo://` 주소가 열리지 않으면 모임 탭의 `초대 링크 입력`에서 붙여넣기를 확인합니다.

## 3. 이메일 인증번호와 확인 메일

Supabase Dashboard → **Authentication → URL Configuration**에서 Site URL과 Redirect URLs를 모두 `moyeogo://auth/callback`으로 설정합니다. Google·Kakao 로그인은 설치형 개발 빌드에서 이 주소로 앱에 돌아옵니다. 이전 갤럭시 점검에서는 개발 빌드로 Google 로그인과 앱 복귀를 확인했고, `myg` 프로젝트의 Redirect URLs에는 이 앱 링크만 남겼습니다. [당시 확인 기록](PRODUCT_HISTORY.md#69-갤럭시-로그인-복귀-주소-재설정)을 참고하세요.

설치된 개발 빌드가 LAN으로 접속할 Metro 서버를 따로 시작할 때는 `npx.cmd expo start --dev-client --lan --port 8083 --clear`를 실행하고 폰과 개발 PC를 같은 네트워크에 연결합니다.

Authentication 설정에서 이메일 가입과 **Confirm email**을 켠다. 이메일 제공자 설정에서 **Email OTP expiry**를 `180`초, **Email OTP length**를 `6`자리로 설정해야 앱의 3분 카운트다운과 여섯 자리 입력란이 서버 설정과 일치한다. 확인하지 않은 이메일도 인증 대기를 위해 Auth 사용자 목록에 임시 행으로 표시될 수 있지만, 확인 전에는 로그인 세션이 발급되지 않아 앱에 들어갈 수 없다. 중복 가입 응답은 Supabase가 계정 열거를 막기 위해 가릴 수 있으므로, 앱은 그 응답을 새 메일 발송 성공으로 표시하지 않고 로그인 화면으로 안내한다.

새 Free 프로젝트는 기본 Supabase SMTP를 사용하는 동안 인증 이메일 템플릿을 편집할 수 없다. 인증번호 메일을 쓰려면 먼저 **Authentication → SMTP Settings**에서 Custom SMTP를 켠다. 초기 테스트 발송 서비스는 Resend로 정했다. Resend의 현재 SMTP 값은 Host `smtp.resend.com`, Port `465`, Username `resend`, Password는 Resend API key이며, Sender email은 Resend에서 허용한 발신 주소를 사용한다. API key는 앱 코드나 저장소에 넣지 말고 Supabase SMTP Password에만 입력한다. Resend의 테스트 발신 주소는 제한될 수 있으므로 모든 사용자에게 보내려면 본인 도메인을 인증한다.

같은 Email 설정에서 비밀번호 최소 길이를 `8`자로 둔다. 앱 회원가입 폼은 여기에 영문 대문자와 지원 특수문자 포함 여부 및 비밀번호 확인을 검사한다. Supabase의 서버 측 문자군 정책을 더 강하게 켜면 소문자와 숫자도 함께 요구될 수 있으므로, 해당 설정을 바꿀 때는 앱의 표시 규칙도 함께 맞춘다.

이전 설정에서는 Resend의 Sending access API key를 Supabase SMTP Password에 저장했고, Username은 `resend`, Sender email은 `noreply@moyeogo.kr`로 설정했습니다. Resend에 `moyeogo.kr`을 추가했을 때는 DNS 검증 대기 상태였습니다. 현재 확인 결과와 남은 설정은 [인증 설정 확인 결과](#인증-설정-확인-결과)를 참고하세요.

Authentication → **Email Templates → Confirm signup**에서 일회용 번호를 보내도록 확인 메일 본문에 아래처럼 `{{ .Token }}`을 포함합니다.

```text
모여Go 이메일 인증번호: {{ .Token }}
인증번호는 3분 동안 유효합니다.
```

앱에서는 `{{ .Token }}`으로 받은 6자리 번호를 입력하고, Supabase `verifyOtp`로 가입을 확인한다. 재전송은 60초 대기 후 가능하며 새 번호를 보내면 앱의 3분 타이머가 다시 시작된다. 이 대기 시간은 UI 재전송 간격이고, 실제 메일 발송 한도는 Supabase의 Auth rate limit 및 SMTP 설정이 적용된다. 테스트용 기본 메일러에는 발송 제한이 있으므로 반복 테스트나 실제 배포 전에는 본인 도메인의 SMTP를 구성하고 발송/스팸함을 확인한다.

### 비밀번호 찾기 메일 (6자리 인증번호)

앱의 비밀번호 찾기는 링크가 아니라 메일 속 6자리 번호를 앱에 입력하는 방식이다(`resetPasswordForEmail` → `verifyOtp({ type: 'recovery' })` → `updateUser({ password })`). 앱 복귀 주소(딥링크)는 쓰지 않는다.

1. Authentication → **Email Templates → Reset Password** 본문에 `{{ .Token }}`을 넣는다. 기본 본문의 `{{ .ConfirmationURL }}` 링크는 지워도 된다(앱은 링크를 쓰지 않음).

```text
모여Go 비밀번호 찾기 인증번호: {{ .Token }}
인증번호는 3분 동안 유효합니다. 요청하지 않았다면 이 메일을 무시해 주세요.
```

2. **Email OTP expiry** `180`초, **Email OTP length** `6`자리를 확인한다(가입 인증과 같은 설정을 쓴다). 앱 타이머 3분, 재전송 60초와 맞는다.
3. **Custom SMTP**(Resend)가 켜져 있어야 메일이 나간다. 기본 메일러는 받는 사람·시간당 횟수가 매우 적어 테스트가 막힌다.
4. 가입 안 된 주소나 소셜 로그인 전용 계정으로 요청해도 앱은 똑같이 "인증번호 입력" 화면으로 넘어간다(계정 존재를 드러내지 않음). 이런 주소에는 메일이 가지 않는 것이 정상이다.
5. 번호 확인 후 새 비밀번호를 정하기 전에는 앱에 들어가지 않는다. 앱을 껐다 켜도 10분 안이면 새 비밀번호 화면으로 열리고, 10분이 지나면 로그아웃된 로그인 화면이 된다.

## 4. Google 로그인

1. Google Cloud Console에서 OAuth 동의 화면과 OAuth Web client를 만든다.
2. Supabase Dashboard → Authentication → Providers → Google에서 client ID와 client secret을 설정한다.
3. Supabase가 표시하는 Provider Callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`)을 Google OAuth client의 Authorized redirect URI로 등록한다.
4. Supabase Authentication URL Configuration에는 앱 복귀 주소 `moyeogo://auth/callback`을 허용합니다.

Google client secret은 Google/Supabase 설정 화면에만 입력하고 앱이나 저장소에 넣지 않는다.

## 5. Kakao 로그인

1. Kakao Developers에서 앱을 만들고 카카오 로그인을 활성화한다. REST API 키와 Client Secret을 만든다.
2. 동의 항목에서 필요한 프로필 닉네임과 이메일을 설정한다. 이메일은 Kakao 계정의 제공/동의 상태에 따라 없을 수 있으므로 앱은 이메일만으로 기존 모임 멤버를 자동 연결하지 않는다.
3. Supabase Dashboard → Authentication → Providers → Kakao에서 REST API key와 Client Secret을 설정한다.
4. Supabase가 표시하는 Provider Callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`)을 Kakao Developers의 Redirect URI로 등록한다.
5. Supabase Authentication URL Configuration에는 앱 복귀 주소 `moyeogo://auth/callback`을 허용합니다.

### 인증 설정 확인 결과

2026-12-02에 작업 PC에서 로컬 설정 유무와 DNS를 확인했습니다. 원격 설정은 미완료입니다. 이 환경에서는 Supabase 관리 API에 연결하지 못했고, Resend Domains는 로그인 화면으로 이동했습니다. Supabase, Resend, OAuth 및 도메인 관리에 사용할 인증된 접속 경로를 확보하지 못했습니다.

| 설정 | 이번 확인 결과 |
| --- | --- |
| 앱의 Supabase URL과 publishable key | 로컬 `.env` 계열 개발 파일과 셸 환경에서 두 값이 모두 확인되지 않았습니다. 저장소의 `.env.example`에는 예시 값만 있습니다. |
| 이메일 제공자와 OTP | 이전에 OTP를 180초·6자리로 저장한 기록이 있습니다. 현재 이메일 가입·Confirm email 활성화 및 OTP 값은 확인 못 함입니다. |
| Confirm signup 템플릿과 Custom SMTP | Resend SMTP 입력 이력은 있습니다. 현재 템플릿의 `{{ .Token }}`, SMTP 활성화·발신 주소와 키 유효성, 가입 메일 수신은 확인 못 함입니다. |
| Google·Kakao 제공자와 복귀 주소 | 두 제공자 활성화 및 Google 앱 복귀의 과거 기록이 있습니다. 현재 제공자 키와 각 제공자 콘솔의 Supabase callback, Supabase Site URL·Redirect URLs는 확인 못 함입니다. |
| Resend의 `moyeogo.kr` | 작업 PC의 DNS에서 도메인의 NS, `send.moyeogo.kr`의 MX·TXT, `resend._domainkey.moyeogo.kr`의 TXT가 모두 `NXDOMAIN`이었습니다. 별도 공개 DNS와 KISA RDAP에는 이 PC에서 연결하지 못했습니다. 도메인 등록 상태와 Resend Domains의 현재 검증 상태는 확인 못 함입니다. |

관리 콘솔에 접속할 수 있는 환경에서 아래 항목을 확인합니다. 이메일 발송은 도메인 검증부터 진행합니다. OAuth 제공자 설정과 앱 복귀는 이메일 발송 설정과 별도로 확인할 수 있습니다.

1. `myg` 프로젝트에서 Project URL과 Publishable key를 확인해 앱 실행 PC의 Git에서 제외된 `.env`에 입력하고 개발 서버를 다시 시작합니다. [Supabase `myg` 프로젝트](https://supabase.com/dashboard/project/lucgrjuewvvpgmdzjeys)
2. `moyeogo.kr`의 등록·만료 상태를 조회하고 등록업체에 설정된 네임서버를 확인합니다. 도메인 관리 화면에 접속할 수 있다면 Resend Domains에 표시된 발송용 MX·SPF·DKIM을 해당 네임서버의 DNS 관리 화면에 등록하고, Resend Domains에서 `Verified`를 확인합니다. 등록이 필요하면 도메인 소유자가 등록 절차를 진행합니다. [KISA WHOIS 조회](https://whois.kr/) · [KRNIC 등록 안내](https://www.krnic.or.kr/jsp/eng/domain/registration/registration.jsp) · [Resend 도메인 설정](https://resend.com/docs/dashboard/domains/introduction)
3. Supabase Email 제공자의 이메일 가입·Confirm email, OTP 만료 180초·길이 6자리, Confirm signup의 `{{ .Token }}`과 Custom SMTP 발신 설정을 확인합니다. 신규 테스트 주소로 가입한 뒤 Resend의 발송 기록과 실제 수신함의 6자리 번호까지 확인합니다. [Supabase Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Supabase 이메일 템플릿](https://supabase.com/docs/guides/auth/auth-email-templates)
4. Supabase의 Google·Kakao 제공자가 활성화되어 있고 각각의 키가 저장됐는지 확인합니다. 공급자 콘솔의 Redirect URI에는 Supabase가 표시한 HTTPS callback을, Supabase Site URL과 Redirect URLs에는 `moyeogo://auth/callback`을 확인합니다. 앱 복귀 검증은 다음 절 순서로 진행합니다.

## 6. 기기 테스트

설치형 개발 빌드에서 이메일 가입, 세션 복원 및 Google·Kakao 앱 복귀를 [Android 폰 테스트 체크리스트](tasks/ANDROID_PHONE_TEST_CHECKLIST.md#인증-왕복-검증) 순서대로 확인합니다. 이번 실기기 결과는 확인 못 함입니다.

Supabase URL 또는 publishable key가 없으면 앱은 인증 화면에 설정 안내를 표시하고 앱 페이지 진입을 막습니다. 기기의 기존 로컬 기록은 보존합니다. 앱 페이지를 열려면 로그인 세션이 필요하며, 세션에 이메일이 있으면 이메일 확인도 완료되어야 합니다.

## 7. 친구 알림과 푸시

친구 요청 INSERT와 대기 중 요청 수락은 각각 수신자 소유의 `friend_notifications` 행을 만든다. 모든 로그인 화면에서 알림함과 읽지 않은 수를 확인할 수 있다. 앱이 열려 있으면 Realtime으로 새 행을 반영한다. `user_devices`의 Expo 토큰은 직접 조회·수정 권한을 주지 않고 로그인 사용자용 등록·해제 RPC로만 관리한다. 알림 설정을 끄거나 로그아웃하면 해당 기기 토큰을 해제한다. OS 설정에서 알림 권한을 끈 뒤 앱이 다시 등록을 시도할 때도 토큰을 해제하고, OS가 기기 토큰을 바꾸면(`addPushTokenListener`) 새 토큰으로 다시 등록한다. Android 채널은 `friend-updates`(친구 알림)와 `group-updates`(모임·정산 알림)를 만든다.

현재 `myg` 프로젝트에는 [`../supabase/functions/friend-notification-push/index.ts`](../supabase/functions/friend-notification-push/index.ts) 함수를 `friend-notification-push`로 배포하고, 함수 전용 비밀 헤더를 Edge Function Secret `FRIEND_NOTIFICATIONS_WEBHOOK_SECRET`에 저장했다. Edge Function의 레거시 JWT 검증은 껐으며 함수 코드가 전용 비밀 헤더를 검증한다. Database Webhooks 통합(`pg_net`)을 설치하고 `public.friend_notifications`의 INSERT만 이 함수에 POST하는 `friend_notification_push` 웹훅을 만들었다. 비밀값은 저장소나 앱에 기록하지 않는다. 새 프로젝트에서도 같은 함수·비밀 헤더·웹훅을 별도로 배포해야 한다.

Android 원격 푸시를 위해 Firebase 프로젝트 `moyeogo-push-2026`에 Android 앱 `com.shinbogeun.moyeogo`를 등록했다. 루트의 `google-services.json`과 푸시 발송 전용 서비스 계정 키(`.secrets/`)는 Git에서 제외한다. 전용 계정에는 FCM 발송 역할만 부여하고, FCM V1 키를 Expo 계정 `shinbogeun`의 `moyeogo` Android `development` 자격 증명에 연결했다. `app.json`에는 EAS 프로젝트 ID와 Android Firebase 설정 경로가 있다. JDK 17로 새 개발 APK를 빌드해 에뮬레이터와 갤럭시에 설치했다. 알림 권한 허용 후 기기 토큰 등록을 DB에서 확인했고, Expo 테스트 푸시의 티켓·영수증이 모두 `ok`였다. 서로 다른 두 계정으로 에뮬레이터에서 갤럭시로 친구 요청을 보내 갤럭시 푸시 수신을 확인했고, 갤럭시에서 수락하자 에뮬레이터 OS 알림창에 수락 푸시가 표시됐다. 앱 안의 친구 목록·알림함도 갱신됐다. 알림 설정 OFF·로그아웃 후 미수신과 iOS는 아직 실기기 검증 전이다. Expo Go는 이 푸시 검증 대상이 아니다.

### 모임·정산 푸시

모임 알림 6종과 `settlement_requested` 푸시를 로컬에 준비했습니다. `myg`의 적용 이력, Edge Function 배포, 웹훅 설정은 확인 전입니다.

- 29번 마이그레이션은 `settlement_request_id`와 송금 항목 INSERT 트리거를 추가합니다. 앱 목록과 푸시 claim에서 현재 멤버십, 여행, 초대와 정산 상태를 확인합니다. 테이블 SELECT와 Realtime에도 정산 요청 수신자와 미확인 상태를 확인하는 RLS가 적용됩니다.
- `claim_group_notification_push(uuid)`는 알림당 발송 시도를 한 번으로 제한합니다. claim 뒤 Expo 요청이 실패하면 앱 알림함은 계속 사용할 수 있으며 기기 푸시는 유실될 수 있습니다. 두 푸시 함수는 Expo 티켓이 `DeviceNotRegistered`를 반환한 등록을 비활성화합니다. 이후 생성되는 Expo 영수증은 자동으로 조회하지 않습니다. [Expo 발송 티켓과 영수증](https://docs.expo.dev/push-notifications/sending-notifications/)

1. 읽기 전용 사전 확인으로 대상이 `myg`인지, 25번의 정산 테이블과 28번까지의 선행 마이그레이션이 적용됐는지 확인합니다. `group_notification_push_attempts`, `claim_group_notification_push(uuid)`, `settlement_request_id`의 존재 여부로 29번 적용 상태를 확인합니다. 이전 버전이 이미 적용됐다면 차이를 후속 마이그레이션으로 준비합니다.
2. 29번이 적용되기 전이라면 SQL Editor에서 파일 전체를 한 번 실행합니다.
3. 읽기 전용 사후 확인으로 알림 종류 7종과 송금 INSERT 트리거, `group_notifications_read_own`의 정산 필터를 점검합니다. 두 claim의 `service_role` 전용 실행 권한과 앱 역할의 트리거·내부 판정 함수 접근 차단도 확인합니다. 일회용 DB에서 SQL 회귀 테스트를 실행합니다. [정산 알림 SQL 테스트](../supabase/tests/group_settlement_notifications.sql)
4. 29번 확인 후 `group-notification-push`와 `friend-notification-push`를 JWT 검증을 끈 상태로 배포해 공통 Expo 발송 모듈을 반영합니다. 예를 들어 `supabase functions deploy group-notification-push --no-verify-jwt`를 사용합니다.
5. Edge Function Secret `GROUP_NOTIFICATIONS_WEBHOOK_SECRET`에 친구 웹훅과 별도의 임의 비밀값을 저장합니다. 저장소와 앱에 비밀값을 기록하지 않습니다.
6. Database Webhook `group_notification_push`에서 `public.group_notifications`의 INSERT만 `group-notification-push`로 POST합니다. `x-webhook-secret` 헤더에는 5번 값을 사용합니다.
7. SQL Editor 수동 적용 내역은 `supabase db push` 전에 CLI 마이그레이션 이력과 맞춥니다.

## 아직 연결하지 않은 서버 기능

- 모임/여행/지출의 최초 생성과 기기 간 동기화
- 현재 SQLite 데이터 백업과 중복 없는 서버 이전
- 비공개 사진 Storage bucket 생성/정책, 사진 업로드
- 서버 정산 요청 migration 적용 및 계정 간 송금 확인 흐름 검증 (`202611260001` 적용 대기)
- 알림 설정 OFF·로그아웃 후 미수신 검증; iOS 자격 증명과 실기기 검증
- 모임·정산 푸시: 29번 마이그레이션 적용, `group-notification-push` 배포, 웹훅·비밀값 설정과 실기기 수신 검증

사진 GPS와 오프라인 충돌 처리 기준은 [결정 기록](DECISIONS.md#여행-사진-저장공유삭제)에 있습니다. 프로젝트 리전과 백업 운영은 배포 전 확인합니다.

## 여행 사진 운영

### 적용과 확인

**28번 `202612020003` 운영 DB 적용 여부 확인 못 함.** 운영 이력과 실제 객체를 대조한 뒤 아래 순서로 진행합니다. [운영 DB 확인 기록과 공통 절차](#26번28번-운영-db-확인-기록)

1. 17~21번 사진 동기화와 27번 휴대폰 기록 이전의 적용 이력을 확인합니다. `public.group_trip_sync_photos`와 RLS, `public.local_data_migrations`, `public.local_data_migration_groups`, `public.local_data_migration_photos`, `storage.allow_only_operation(text)`를 확인합니다. 28번이 미적용이라면 파일에서 교체하는 기존 Storage 정책이 있는지 확인합니다. `storage.buckets`에서 `moyeogo-trip-photos`의 비공개 설정, 장당 20 MiB, 허용 MIME 5종(JPEG·PNG·WebP·HEIC·HEIF)을 조회합니다. 고유 인덱스 생성의 선행 조건으로 `group_trip_sync_photos.storage_key`의 중복 여부를 확인합니다.
2. `to_regprocedure`, `pg_get_functiondef`와 함수 ACL로 `list_group_trip_photo_cleanup_keys(uuid,text,text)`·`cancel_group_trip_photo_upload(uuid,text,text)`의 정의와 `authenticated` 실행 허용을 확인합니다. `claim_trip_photo_cleanup(text)`·`finish_trip_photo_cleanup(text)`는 `service_role`에 허용하고 `authenticated`에는 거부해야 합니다. 네 RPC 모두 `PUBLIC`·`anon` 실행을 거부해야 합니다. `moyeogo_photo_private`의 스키마 권한과 `cleanup_candidates` 뷰, `cleanup_claims`·`cancelled_uploads` 테이블의 앱 역할 직접 접근 차단도 확인합니다.
3. `pg_policies`에서 일반 다운로드·업로드 재시도·삭제 정리가 각각 `object.get_authenticated`, `object.upload`, `object.delete_many`로 제한되는지, 업로드 제한 정책이 `RESTRICTIVE`인지 확인합니다. `pg_trigger`와 `pg_get_triggerdef`로 `check_trip_photo_object`, `groups_strip_snapshot_photos`, `local_data_migration_strip_snapshot_photos`의 활성 상태와 정의를 대조하고 `pg_indexes`에서 `group_trip_sync_photos_storage_key`가 고유 인덱스인지 확인합니다. 삭제 표식 사진의 좌표와 `groups.client_snapshot`의 여행별 `photos`·`coverPhotoId`를 정리한 결과는 잔존 건수로 확인합니다. 미적용으로 확인해 [28번 SQL](../supabase/migrations/202612020003_trip_photo_operations.sql)을 실행한 경우 같은 검사를 반복합니다. [Storage 정책 함수](https://supabase.com/docs/guides/storage/schema/helper-functions)
4. 적용 확인 후 테스트 계정으로 등록 사진을 활성 멤버만 내려받을 수 있는지 확인합니다. 삭제 표식 뒤에는 다운로드와 서명 URL 발급이 거부되고 업로더와 모임장만 파일을 정리할 수 있어야 합니다. 취소된 키의 재등록 차단과 파일이 남아 있을 때 `finish_trip_photo_cleanup`이 `false`를 반환해 예약을 유지하는 흐름은 테스트 전용 DB에서 확인합니다. [사진 운영 회귀 SQL](../supabase/tests/trip_photo_operations.sql)

### 잔여 파일 정리

- 삭제가 확정된 파일은 업로더 또는 모임장이 여행에서 **다시 동기화**를 눌러 정리할 수 있습니다. 남은 파일은 권한 있는 운영자가 매일 점검합니다. 운영 대상은 삭제 표식이 있는 파일, 삭제된 여행·모임에 남은 파일, 제출을 취소한 파일, 마지막 업로드 후 24시간이 지난 미등록 파일입니다. 진행 중인 휴대폰 기록 이전에 예약된 파일은 해당 이전 절차에서 관리합니다.
- SQL Editor에서 `moyeogo_photo_private.cleanup_candidates`와 `moyeogo_photo_private.cleanup_claims`를 조회합니다. 새 후보는 정확한 키마다 `select public.claim_trip_photo_cleanup('<storage_key>');`를 실행하고 커밋합니다. `true`인 키만 정리합니다. 기존 예약 키는 같은 절차로 재시도할 수 있습니다.
- 운영용 Supabase Dashboard Storage 또는 신뢰된 서버의 Storage API `remove([key])`로 예약한 키의 파일을 삭제합니다. 그 뒤 `select public.finish_trip_photo_cleanup('<storage_key>');`가 `true`인지 확인합니다. 파일이 남으면 예약을 유지한 채 원인을 확인하고 재실행합니다. 파일과 DB 행을 함께 정리하려면 Storage API를 사용합니다. 개인 사진 경로나 운영 자격 증명은 공유 로그에 기록하지 않습니다. [Storage 파일 삭제](https://supabase.com/docs/guides/storage/management/delete-objects)

### 두 계정·두 휴대폰 확인 순서

1. 업로더가 위치 포함·제외 사진과 함께 여러 장을 추가합니다. 연결을 끊고 앱을 다시 열어 초안이 남는지 확인합니다. 연결을 복구한 후 공유하고 상대 계정이 실제 이미지와 선택한 위치 범위만 보는지 확인합니다.
2. 공유된 사진을 대표로 선택한 뒤 다른 폰에서 같은 대표를 확인합니다. 업로더·모임장이 대표 사진을 삭제했을 때 두 폰에서 참조가 해제되고, 일반 멤버는 남의 사진을 삭제할 수 없는지 확인합니다.
3. 다운로드·파일 삭제 중 연결을 끊었다가 복구한 후 **다시 동기화**를 누릅니다. 다운로드가 완료되고 삭제 사진은 다시 나타나지 않는지 확인합니다. 여행·모임 삭제 후 운영 조회에 남은 객체가 있으면 정리 절차를 확인합니다.
4. 다른 계정으로 전환하고 멤버의 탈퇴 또는 제외를 확인합니다. 다시 연결한 뒤 사진 목록, 다운로드, 업로드가 권한에 따라 차단되는지 확인합니다.

## 공식 참고

- [Supabase Expo React Native 빠른 시작](https://supabase.com/docs/guides/getting-started/quickstarts/expo-react-native)
- [Supabase 이메일·비밀번호 가입과 이메일 확인](https://supabase.com/docs/guides/auth/passwords)
- [Supabase 비밀번호 강도 설정과 허용 특수문자](https://supabase.com/docs/guides/auth/password-security)
- [Supabase JavaScript OTP 검증](https://supabase.com/docs/reference/javascript/auth-verifyotp)
- [Supabase 가입 인증 메일 재전송](https://supabase.com/docs/reference/javascript/auth-resend)
- [Supabase Auth 일반 설정](https://supabase.com/docs/guides/auth/general-configuration)
- [Supabase 이메일 템플릿의 OTP 변수](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Supabase Google 로그인](https://supabase.com/docs/guides/auth/social-login/auth-google)
- [Supabase Kakao 로그인](https://supabase.com/docs/guides/auth/social-login/auth-kakao)
- [Supabase 모바일 딥 링크](https://supabase.com/docs/guides/auth/native-mobile-deep-linking)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
