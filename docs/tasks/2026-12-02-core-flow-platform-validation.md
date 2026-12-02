# Android·iOS 핵심 사용자 흐름 검증

- 상태는 로컬 구현·검증 완료, 실기기 확인 대기입니다.
- 구현 역할은 `App.tsx`, `RegionPicker.tsx`, `PhotoMapMarker.tsx`, `TripPhotos.tsx`, `photoLocation.ts`, `scripts/travel.test.mjs`를 담당했습니다.
- 문서 역할은 이 작업 노트, `ANDROID_PHONE_TEST_CHECKLIST.md`, `PRODUCT_GOAL_V1.md`, `PRODUCT_HISTORY.md`를 담당했습니다.
- QA 역할은 변경과 R1~R3의 근거를 검토하며 파일을 수정하지 않습니다. 이 빌드 단계에서는 하위 에이전트 실행 도구가 없어 역할을 순차 수행합니다.
- 제품 기준은 [1차 목표 완료 기준](../PRODUCT_GOAL_V1.md#완료를-판단할-기준)과 [지도 제공자와 마커 결정](../DECISIONS.md#지도-제공자와-마커)을 따릅니다.

## 완료 조건

- R1. Android와 iOS의 코드 확인 결과를 기록하고 실기기에서 확인할 순서와 기대 결과를 제공합니다.
- R2. 플랫폼별로 코드에서 확인한 결함을 수정하고, 기기에서 검증할 항목을 기록합니다.
- R3. 제품 완료 기준 7개에 코드·테스트 근거와 플랫폼별 확인 상태를 연결합니다.

## 코드 검토에서 수정한 결함

| 플랫폼 | 코드 근거와 예상 재현 | 수정 및 관련 완료 기준 |
| --- | --- | --- |
| Android | 여행·지출 상세에서 Android 시스템 뒤로 가기를 눌러도 기존 화면 전환 함수가 호출되지 않았습니다. React Native의 `BackHandler.android.js`는 이벤트를 처리하는 구독이 없으면 기본 OS 동작을 호출합니다. | 화면 상단에 뒤로 버튼이 표시될 때 같은 화면 전환 함수에 시스템 뒤로 가기를 연결했습니다. 날짜·지역 모달은 기존 `onRequestClose` 경로를 사용합니다. 모임별 여행 분리와 지출 입력 흐름에 해당합니다. [앱 코드](../../App.tsx) |
| Android | Expo ImagePicker의 Android `ImageExporter.kt`는 EXIF 좌표를 부호가 적용된 숫자로 돌려주면서 방향 값도 유지합니다. 남위 또는 서경 사진을 선택하면 범위가 정상인 좌표도 원래 파서가 거부했습니다. | Android 선택기의 최상위 GPS 숫자는 음수와 축별 방향 값이 일치하면 보존합니다. 방향이 충돌하거나 축이 다른 값은 거부하며, 공유 시 위치 포함 여부는 기존 사용자 선택을 따릅니다. 위치 기반 사진 공유·지도 확인에 해당합니다. [좌표 파서](../../src/domain/photoLocation.ts) · [회귀 테스트](../../scripts/travel.test.mjs) |
| iOS | 여행 지역을 선택하면 300ms 타이머가 상세 주소 포커스를 시도했습니다. RN의 iOS `Modal`은 네이티브 닫기 애니메이션 종료까지 표시되므로 종료가 늦으면 포커스 요청이 먼저 실행될 수 있었습니다. | iOS에서는 지역을 선택했을 때만 `onDismiss`에서 상세 주소에 포커스를 줍니다. 모임별 여행 생성에 해당합니다. [지역 선택 코드](../../src/components/RegionPicker.tsx) |
| iOS | Apple Maps는 기존 `anchor`를 사용하지 않아 위치 좌표에 사진 마커 중앙이 놓입니다. 설치된 `react-native-maps`의 `MapMarker.tsx`와 iOS 네이티브 구현은 Apple Maps에 `centerOffset`을 사용합니다. | 실제 마커 높이를 읽어 Apple Maps의 마커 하단을 좌표에 맞춥니다. 위치 기반 지도 확인과 대표 사진 표현에 해당합니다. [마커 코드](../../src/components/PhotoMapMarker.tsx) |

## 확인 결과

- 추가한 Android 사진 좌표 테스트는 수정 전 실패했고, 수정 후 `npm run check`의 TypeScript 검사와 단위 테스트 123개가 통과했습니다.
- 수정 후 코드 검토에서 뒤로 가기 구독의 종료, 날짜·지역 모달 닫기, iOS 포커스 조건, 지도 제공자별 앵커, 사진 위치 동의와 정산 결과 표시 경로를 확인했습니다. 하위 에이전트가 없는 환경에서 구현과 검토를 순차 수행했습니다.
- Android·iOS 기기의 UI와 지도 표시, A·B·C 표현의 시각 품질·성능, 인증·사진·정산의 원격 동작은 확인 못 함입니다. 완료 기준별 결과 및 실기기 재현 순서는 [핵심 흐름 점검표](ANDROID_PHONE_TEST_CHECKLIST.md)에 있습니다.
