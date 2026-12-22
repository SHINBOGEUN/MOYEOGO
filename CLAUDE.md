# Claude Code project instructions

Follow the repository's `AGENTS.md` and approved product goal in `docs/PRODUCT_GOAL_V1.md`.

Use `docs/AI_WORKFLOW.md` to route non-trivial requests and load only the matching role brief under `docs/agents/roles/`. Load the relevant procedure from `.agents/skills/<skill>/SKILL.md` when it fits. Keep context narrow; do not read every project document by default.

Append meaningful user requests, rationale, and outcomes to `docs/PRODUCT_HISTORY.md`; update `docs/DECISIONS.md` only for current approved choices.

The user is the product owner. Use task files and Git diffs to exchange work with Codex. Do not modify files another agent is currently assigned to. Reviewer tasks should produce findings and leave implementation edits to the implementer.

---

# 공통 운영 체계 (2026-12-15부터, 위 내용보다 우선)

Codex는 더 이상 쓰지 않는다. 위의 Codex 관련 문장(작업 파일·diff로 Codex와 교환)은 무시한다.
공통 규칙과 에이전트(pm, planner, design, qa, pl, coder)는 `D:\work\AI-Agent\_common`에 있다. 아래는 이 프로젝트 지식만.

## 무엇
친구 모임 여행 정산 + 위치 기반 사진 추억 지도 앱 (Android·iOS). 목표 정본: `docs/PRODUCT_GOAL_V1.md`.
대상: 사용자 본인과 실제 친구들 (공개 모집 아님).

## 기술
Expo SDK 58 · React Native · TypeScript · Supabase(로그인·DB, `supabase/`) · expo-sqlite(기기 저장) · react-native-maps · EAS 빌드.

## 폴더
- `App.tsx` 앱 본체 / `src/components` 화면 조각 / `src/domain` 계산·규칙(정산 등) / `src/data` 저장·서버 연동 / `src/theme` 색
- `scripts/*.test.mjs` 단위 테스트, `scripts/harness-check.mjs` 검사 묶음
- `supabase/` DB 마이그레이션
- 기존 문서: `docs/DECISIONS.md`(현재 결정), `docs/PRODUCT_HISTORY.md`(요청·이유 이력) — 계속 쓴다. `docs/tasks/`는 옛 Codex 작업 기록(참고만)

## 명령
- 검사: `npm run check` (전체 테스트) ← 사용자가 요청할 때만 돌린다 (2026-12-17 사용자 결정). 평소엔 고친 부분 관련 테스트만
- 기능별 테스트: `npm run test:only -- <이름...>` (예: `-- settlement glass-surface`, scripts/*.test.mjs 이름 일부) ← 평소 기본
- 빠른 확인: `npm run typecheck` (TypeScript) / `npm run build:check` (안드로이드 번들 생성, 결과 `.expo-export-check/`는 무시 목록)
- 실행: `npm start` / `npm run android`

## 사용자가 정한 규칙 (qa가 하나씩 확인)
- 사용자에게는 한국어, 쉬운 말로
- 테스트는 바꾼 기능만. 전체 테스트(`npm run check`)는 사용자가 요청할 때만 (2026-12-17)
- 기존 파일은 지우거나 덮어쓰지 않는다 (사용자 확인 없이)
- 디자인: 감성 사진 기록 B안. 정본 시안 `docs/02_디자인/방향_시안4/`(B 낮·노을·밤). 사진과 글자 자리를 나누고 실제 사진·글자·여백·색으로만 꾸민다. 캐릭터 그림·소재 흉내 없음. 유리 필수 규칙은 폐지 (2026-12-22)
- 테마 3개: 낮·노을·밤. 기본은 휴대폰 모드 따라가기(밝은=낮, 어두운=밤), 노을은 직접 선택 (2026-12-22)
- 테스트 기기는 갤럭시 폴드8 하나 (저사양 고려 안 함)
- 지도 탭은 개발 전까지 비활성
- 유료 이미지 생성(BFL 등)은 사용 전 사용자 확인

## 꼭 지킬 규칙
- 1차 목표 범위 밖(해외여행, 공개 모집, 커뮤니티, AI 추천, 영수증 인식 등)은 만들지 않는다
- 정산 결과는 기록된 결제자·참여자에서 다시 계산해 설명할 수 있어야 한다. 송금 횟수는 최소로
- 비밀값·개인정보는 git 금지 (`.env`)
- 정산·로그인·개인정보·DB 마이그레이션 변경은 qa 점검 필수
- 저장소 루트가 Obsidian 볼트다. 문서 사본을 따로 만들지 않는다
