# Windows에서 Android 폰으로 실행하기

이 안내는 저장소를 새 Windows PC에 복제해 실제 Android 폰에서 현재 앱을 실행하는 절차입니다. 현재 구성은 Expo SDK 57, React Native 0.86, TypeScript이며, `expo-dev-client`와 `expo run:android`를 사용합니다. 따라서 Android 네이티브 앱을 빌드할 수 있는 개발 환경이 필요합니다. 이 프로젝트의 폰 테스트에는 Expo Go가 아니라 개발 빌드를 설치합니다.

## 필요한 도구

- Git: 저장소 복제용입니다.
- Node.js와 npm: `package.json`에는 `engines` 버전이 선언되어 있지 않지만 잠금 파일의 의존성 요구를 함께 만족해야 합니다. `@supabase/supabase-js`는 Node.js `>=22.0.0`, React Native는 `^20.19.4 || ^22.13.0 || ^24.3.0 || >=25.0.0`을 요구하므로 두 의존성의 공통 범위에서 가장 낮은 버전은 Node.js `22.13.0`입니다. Node.js 20은 React Native 조건은 만족해도 Supabase 조건을 만족하지 않습니다. 설치 후 `node --version`, `npm --version`으로 확인하세요.
- Android Studio: 저장소에서 버전을 고정하지 않습니다. Android SDK와 SDK Platform-Tools를 설치하고, Android Studio의 Gradle JDK 설정에서 JDK 17을 선택하세요. 프로젝트 설정 안내에도 JDK 17 빌드 기록이 있습니다.
- JDK 17: Gradle Wrapper가 Java 실행 환경을 필요로 합니다. Android Studio에 포함된 JDK 17을 쓰고, Android Studio의 **Settings > Build, Execution, Deployment > Build Tools > Gradle > Gradle JDK**에서 해당 JDK를 선택하세요. 터미널에서 실행할 때는 Windows 환경 변수 `JAVA_HOME`을 같은 JDK 17 폴더로 설정하고 그 `bin` 폴더를 `PATH`에 둡니다. `java --version`으로 확인하세요.
- Android SDK: Android Studio의 **SDK Manager**에서 Android SDK와 **Android SDK Platform-Tools**를 설치하세요. Windows 환경 변수 `ANDROID_HOME`을 Android Studio SDK Manager에 표시된 SDK 경로로 설정하고, `%ANDROID_HOME%\\platform-tools`를 `PATH`에 추가합니다. 설치 후 `adb --version`으로 확인하세요. 저장소는 PC별 SDK 경로를 지정하지 않습니다.
- Android 폰: 개발자 옵션과 USB 디버깅을 켜고 PC 연결을 허용합니다. 데이터 전송을 지원하는 USB 케이블을 사용하세요.
- Expo: `package.json`은 `expo`를 `~57.0.27`, `expo-dev-client`를 `~57.0.19`로 지정합니다. 전역 Expo CLI 설치는 필요하지 않으며 프로젝트의 npm 명령을 사용합니다.

## 저장소 내려받기 및 의존성 설치

PowerShell에서 원하는 작업 폴더로 이동한 뒤 저장소 주소를 Git 호스팅 서비스에서 확인해 복제하고 설치합니다.

```powershell
git clone <저장소 주소>
cd MOYEOGO
npm install
```

저장소 주소는 Git 호스팅 서비스의 저장소 화면에서 가져오세요. 프로젝트 설정값이나 인증 정보를 명령 기록에 붙여 넣지 마세요.

## 로컬 환경 변수

저장소 루트에서 예시 파일을 복사해 `.env`를 만들고, 예시의 두 변수 이름에 본인이 접근 권한을 가진 Supabase 프로젝트 값을 입력합니다.

```powershell
Copy-Item .env.example .env
```

필요한 변수는 `EXPO_PUBLIC_SUPABASE_URL`과 `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`입니다. 값은 Supabase Dashboard의 프로젝트 API 설정에서 확인합니다. `.env.example`에는 형식 안내용 예시만 있으며, 실제 값은 공유하거나 커밋하지 마세요. 앱에 `service_role` 또는 secret 키를 넣지 않습니다. 상세한 Supabase 인증 설정은 [Supabase 설정 안내](SUPABASE_SETUP.md)를 참고하세요.

## Git에 포함되지 않는 파일

`google-services.json`은 `.gitignore` 대상입니다. Gradle 네이티브 프로젝트의 [`android/app/build.gradle`](../android/app/build.gradle)는 Google Services 플러그인을 `app` 모듈에 적용하고 파일을 `android/app/`에서 읽습니다. Firebase Console의 해당 Android 앱 설정에서 파일을 내려받아 보안 파일 전송으로 옮긴 다음, 저장소 루트에서 아래처럼 모듈 폴더에 복사하세요.

```powershell
Copy-Item google-services.json android/app/google-services.json
```

`app.json`도 루트의 `google-services.json`을 지정하므로, 나중에 네이티브 프로젝트를 새로 생성할 계획이라면 원본을 루트에도 보관할 수 있습니다. 현재 Git에 포함된 `android/` 프로젝트로 빌드할 때 필요한 위치는 `android/app/google-services.json`입니다. 이 파일에는 Firebase 프로젝트 설정이 포함되므로 비공개로 전달하고 커밋하지 마세요.

`android/app/debug.keystore`도 `.gitignore` 대상이며 Gradle debug 서명 설정에서 사용합니다. 기존 PC의 파일을 `android/app/debug.keystore` 경로에 안전하게 복사해 오세요. 같은 키를 유지하면 새 PC에서 만든 개발 빌드로 기존 설치본을 업데이트할 수 있습니다. 다른 키를 새로 만들면 Android는 기존 설치본 위에 덮어 설치하지 못하므로 기존 앱을 제거한 뒤 다시 설치해야 하며, 앱 로컬 데이터도 사라질 수 있습니다. 이 파일도 Git이나 공개 채널로 보내지 마세요.

`.env`도 `.gitignore` 대상입니다. 새 PC에서 필요한 각자의 Supabase 프로젝트 설정을 위 절차에 따라 입력합니다. 기존 PC의 `.env`를 복사해야 하는 경우에는 암호화된 개인 파일 전송 수단을 이용하고, 사용 후 전달본을 삭제하세요.

## Supabase 마이그레이션 확인

저장소의 `supabase/migrations/` SQL 파일은 원격 DB에 자동 적용되지 않습니다. 특히 서버 정산 요청 기능이 사용하는 [`202611260001_trip_settlement_requests.sql`](../supabase/migrations/202611260001_trip_settlement_requests.sql)은 코드와 migration 파일이 준비되어 있지만, 프로젝트 문서상 원격 적용은 대기 중입니다.

폰 테스트 전에 Supabase Dashboard에서 앱이 연결될 프로젝트를 열고 SQL Editor 및 기존 적용 기록을 확인하세요. 적용 여부는 대시보드의 DB 객체/함수와 migration 파일 내용을 대조해 확인하고, 이미 수동 적용된 SQL은 다시 실행하지 마세요. 기존 적용 현황과 수동 적용 이력은 [Supabase 설정 안내의 마이그레이션 기록](SUPABASE_SETUP.md#2-데이터베이스-스키마와-접근-정책-적용)을 확인하세요. 적용이 필요한 변경은 해당 문서의 순서와 주의사항에 따라 프로젝트 관리자가 SQL Editor에서 적용한 뒤 읽기 전용으로 사후 확인해야 합니다. SQL Editor 실행은 Supabase CLI 이력에 자동 등록되지 않으므로 이력을 확인하기 전 `supabase db push`를 실행하지 마세요.

## Android 폰에서 개발 빌드 실행

Expo Go만으로는 이 프로젝트의 폰 테스트를 진행할 수 없습니다. `expo-dev-client`가 설치되어 있고 `npm run android`가 `expo run:android`를 실행하므로, Android Studio/SDK로 네이티브 개발 앱을 빌드해 폰에 설치해야 합니다. 이 빌드 구성은 Google Services 파일도 참조합니다.

1. `JAVA_HOME`, `ANDROID_HOME`, `PATH` 설정을 마친 후 새 PowerShell 창을 엽니다.
2. 폰에서 개발자 옵션과 USB 디버깅을 켜고 USB로 PC에 연결한 뒤, 폰 화면의 디버깅 허용을 승인합니다. `adb devices`를 실행해 기기가 `device` 상태로 표시되는지 확인합니다. `unauthorized`로 나오면 폰에서 PC 연결 허용 창을 승인하세요.
3. `google-services.json`과 기존 `debug.keystore`를 앞 절의 경로에 준비합니다.
4. 저장소 루트에서 다음 명령을 실행합니다. 연결된 Android 기기에 앱을 빌드하고 설치한 다음 개발 서버를 시작합니다.

```powershell
npm run android
```

5. 설치된 모여Go 개발 앱에서 실행을 확인합니다. 이후 JS 코드 변경 테스트는 개발 서버를 유지하고 앱을 다시 열어 확인하세요.

저장소에는 `android/` 네이티브 프로젝트가 이미 포함되어 있습니다. 따라서 `npm run android`는 이 디렉터리를 그대로 빌드하며 `app.json`의 네이티브 설정을 자동으로 다시 생성하지 않습니다. 네이티브 의존성이나 Expo 네이티브 설정을 바꾸면 해당 설정이 Android 프로젝트에 반영됐는지 확인하고, 필요하면 네이티브 프로젝트 변경을 직접 반영한 뒤 diff를 검토하세요. 앱 설정 하나만 바꾸고 `npm run android`를 다시 실행하는 것으로는 네이티브 프로젝트가 갱신되지 않습니다.

## 코드와 단위 테스트 확인

```powershell
npm run check
```

명령은 `package.json`에 정의되어 있으며 TypeScript와 프로젝트의 단위 테스트를 검사합니다. 폰에서 확인할 시나리오는 [Android 폰 테스트 체크리스트](tasks/ANDROID_PHONE_TEST_CHECKLIST.md)에 기록합니다.
