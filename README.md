# 모여Go

친구들과 국내 여행을 기록하고, 지출별 비용 나누기와 정산을 관리하는 Android·iOS 앱입니다. Expo, React Native, TypeScript로 개발합니다.

## 프로젝트 문서

- [사용자 매뉴얼](docs/USER_MANUAL.md)
- [페이지별 사용 흐름과 플로우 차트](docs/USER_FLOWS.md)
- [승인된 제품 목표](docs/PRODUCT_GOAL_V1.md)
- [현재 결정](docs/DECISIONS.md)
- [제품 변경 이력](docs/PRODUCT_HISTORY.md)
- [AI 협업 워크플로](docs/AI_WORKFLOW.md)
- [에이전트 역할 안내](docs/agents/roles/)
- [개발 계획과 현재 설정](docs/BUILD_PLAN.md)
- [Windows 설정 안내](docs/SETUP_WINDOWS.md): 새 PC에서 Android 폰으로 실행하는 도구, 환경 변수, 비공개 설정 파일, Supabase 마이그레이션 확인 및 개발 빌드 절차입니다.
- [Android 폰 테스트 체크리스트](docs/tasks/ANDROID_PHONE_TEST_CHECKLIST.md)

```powershell
npm run check
```

저장소 루트는 Obsidian vault입니다. 이 폴더를 Obsidian에서 열면 에이전트가 사용하는 동일한 문서를 확인할 수 있습니다.

`npm run check`는 TypeScript와 단위 테스트를 확인합니다. [AI 협업 워크플로](docs/AI_WORKFLOW.md)에는 역할별 에이전트가 실행되는 방식이 설명되어 있습니다.

## 앱 실행

Expo + React Native + TypeScript 앱입니다. Android 폰 테스트에는 Expo Go 대신 저장소의 네이티브 프로젝트로 개발 빌드를 설치합니다. 시작 절차는 [Windows 설정 안내](docs/SETUP_WINDOWS.md)를 참고하세요.
