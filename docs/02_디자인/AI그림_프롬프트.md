상태: 승인 대기 (유료 — 생성 전에 pm이 남은 크레딧·예상 금액을 사용자에게 확인)
실행: pm이 BFL `generate_image` 호출 (design은 프롬프트·후처리만). 모델 `flux31_image`, `resolution: "1k"`, `mode: "quality"`, `grounding: "off"`, `output_format: "png"`(로고) / `"jpeg"`(표지).
관련: `이미지정리_v2_구성안.md`(지금 무료 스크립트판 — AI판으로 교체), `디자인가이드.md` 이미지 절

# AI 그림 프롬프트 — 로고 마크·여행 기본 표지 (261216)

## 0. 먼저 조사
**좋은 앱 마크 (친구 여행 + 정산, 리퀴드 글래스 화면)**
1. 단순함이 1순위: Apple WWDC 2026 아이콘 세션 — 가장 흔한 실수는 "지나친 복잡함". 유리 굴절은 도형 수·크기·겹침에 민감 → 큰 도형 2~3개. (https://developer.apple.com/videos/play/wwdc2026/8012/)
2. 층 구조: 배경 1층 + 전경 1~2층으로 나뉘는 그림이어야 유리 아이콘(Icon Composer)·적응형 아이콘에 옮기기 쉬움. 글자는 넣지 않음(워드마크 "모여Go"는 앱이 글꼴로 그림). (https://developer.apple.com/design/human-interface-guidelines/app-icons , https://developer.apple.com/documentation/xcode/creating-your-app-icon-using-icon-composer)
3. 48px에서 읽힘: 굵은 외곽, 가는 선·작은 장식 없음, 색 2~3개.
4. 의미 두 개를 한 모양에: "함께(친구)" + "떠남(경로·목적지)". 정산은 직접 그리면 금융앱처럼 보여 보조로만.
5. 세 테마 배경(물빛 C·밤 A·베이지 B) 위 모두 보이게: 진청록 + 산호 + 흰 하이라이트 — 밝은 배경엔 진청록 외곽, 어두운 배경엔 흰 하이라이트가 경계를 만들어 줌.
6. 지금 브랜드 이어가기: 청록·주황 점(목적지)·점선 경로 모티브 유지(DECISIONS 로고 결정의 계승).

**유리 뒤에 잘 앉는 표지 그림**
1. 매끈하고 부드러운 질감(거친 종이 질감 X), 밝고 공기감 있는 빛.
2. 가운데 1/3은 하늘·물처럼 차분(사진 위 글씨는 금지지만, 작은 썸네일에서도 한눈에 읽히게).
3. 색은 테마 중립(청록·하늘·민트 + 산호 노을 포인트) — 사진 취급이라 테마별로 바꾸지 않음(사진 위 요소 고정 규칙과 같음).
4. 국내 여행 풍경, 사람·얼굴·글자·간판 없음.
5. 화면 자르기: 홈 대표 카드 약 1.85:1, 목록 썸네일 4:3(72×54) → **16:9로 만들고 주제는 가운데 75% 안에**.

## 1. 로고 마크 — 4안 (1:1, 글자 없음)
공통 꼬리말(모든 안 끝에 붙임):
> Flat vector app symbol, centered, generous padding, bold rounded shapes, maximum three colors: deep teal #0E6F78, coral #E8603F and white highlights, subtle soft inner gradient suggesting glass but no photorealism, crisp clean edges, readable at 48 pixels, isolated on a pure flat white background, no shadow, no text, no letters, no numbers, no border, no mockup.

| 안 | 이름 | 프롬프트(앞부분) |
|---|---|---|
| L1 | 접힌 지도 + 경로 (지금 로고 계승) | `A rounded folded paper map with three panels seen straight on, a thick dashed travel route curving across it and ending in a round coral destination dot at the upper right.` |
| L2 | 모인 세 원 + 출발 | `Three overlapping rounded circles of different sizes clustered together like friends, forming a soft triangle, with a short bold curved arrow sweeping out from the cluster toward a small coral dot, meaning a group setting off together.` |
| L3 | 경로로 된 M | `An abstract letter-like M shape drawn as one continuous thick rounded travel route over two soft hills, the line ending in a coral map pin dot; it should read as a path first and a letter second.` |
| L4 | 핀 안의 나눔 | `A rounded map pin whose inner circle is split into two equal halves by a gentle curved line, one half teal and one half white, with a small coral dot at the tip, suggesting travel together and splitting costs fairly.` |
- 고르기 기준: 48px로 줄였을 때 모양이 남는지, 밤(A) 배경에 올렸을 때 경계가 보이는지 → 후처리 시안으로 비교(§4).

## 2. 여행 기본 표지 — 5종 (16:9)
공통 스타일(모든 표지 앞에 붙임):
> Soft painterly gouache and watercolor landscape illustration of South Korean domestic travel scenery, luminous airy morning or golden-hour light, smooth simplified shapes with gentle gradients and minimal texture, calm uncluttered central third (open sky or water), palette of sea teal, sky blue, mint green with warm coral and peach light accents, the main subject kept inside the central 75 percent of the frame so it survives a 4:3 crop, wide 16:9 composition, no people, no faces, no text, no letters, no signs, no logos, no frame, no border.

| 번호(기존 순서 유지) | 주제 | 주제 문장 |
|---|---|---|
| 1 | 지도·등고선 대신 **섬과 바다 위 경로**(위에서 본 풍경) | `A gentle top-down view of small green islands in a turquoise sea, a faint dotted ferry route connecting them.` |
| 2 | 해안 | `A basalt rock coastline with turquoise waves and a grassy coastal path, a distant lighthouse silhouette, wide open sky.` |
| 3 | 한옥 마을 (옛 "추억 조각" 대신 — 추상보다 여행지가 표지로 자연스러움) | `Curved hanok tiled rooftops of a quiet traditional village at golden hour, soft hills behind, warm lantern glow, open pale sky above.` |
| 4 | 강·산 계곡 | `A wide river winding through layered misty mountain ridges, a small stone bridge, autumn-tinted trees along the banks, light mist over the water.` |
| 5 | 숲길 | `A sunlit pine forest trail with soft light rays, a small wooden footbridge over a clear stream, moss and ferns.` |
- 테마별 판: **만들지 않음(5장)**. 표지는 사진 취급이라 테마 무관 고정, 앱 안 색 입히기(tint)도 하지 않음 — 그림 위에 색을 덮으면 탁해지고, 실제 사용자 사진과 같은 규칙이 됨. 필요하면 A(밤)에서만 카드 테두리·그림자로 정리.
- (비교용 선택지) 테마마다 다른 시간대(C 낮·A 저녁·B 노을)로 15장 = 10장 추가 비용. 권장 안 함.

## 3. 생성 묶음
| 묶음 | 내용 | 장수 |
|---|---|---|
| **시험** | 로고 L1~L4 각 1장 + 표지 2(해안)·5(숲) 각 1장 | **6** |
| 본 생성 | 고른 로고 안 다듬기 2장(같은 프롬프트 재생성 또는 이전 결과 편집 `input_medias`) + 표지 1·3·4 각 1장 | 5 |
| 예비 | 마음에 안 드는 표지 다시 뽑기 | 최대 3 |
| **합계** | | **11 (예비 포함 최대 14)** |
- 호출 예(시험 1회, 한 번에 6장): `generate_image(requests=[{prompt: "<L1 앞부분> <로고 꼬리말>", aspect_ratio: "1:1", resolution: "1k", output_format: "png", grounding: "off"}, …L2~L4…, {prompt: "<표지 공통> <표지 2 문장>", aspect_ratio: "16:9", resolution: "1k", output_format: "jpeg", grounding: "off"}, {…표지 5…}])`.
- 금액은 실행 전 `get_credits`로 확인해 사용자에게 알림.

## 4. 받은 뒤 처리 (design, 무료 스크립트)
- 로고: 흰 바탕을 투명으로 따내고(평평한 흰색만, 경계 부드럽게) 가운데 맞춤 → `brand-mark.png` 512·1024. 세 테마 배경 위 48px·34px 미리보기 시안 + 대비 확인(밝은 배경 위 외곽, 어두운 배경 위 하이라이트 3:1 이상). 앱 아이콘 = C 물빛 그라데이션 타일 + 마크 합성(1024), Android 적응형 아이콘 전경/배경 분리.
- 로고 한 장으로 세 테마 공용이 목표. A에서 경계가 약하면 흰 외곽선 2px 추가판을 스크립트로 만듦(재생성 없이).
- 표지: 1600×900으로 맞춰 자르고 JPG 품질 85(장당 300KB 미만), 4:3 가운데 자르기 미리보기로 주제 잘림 확인 → `assets/covers/cover-{1..5}.jpg`. 지금 테마별 15장 구조는 5장 공용으로 단순화(`TripFallbackCover`는 번호만).
- 비교 시안 PNG(지금 무료판 vs AI판) 만들어 사용자 확인 후 교체.

## 5. 기대한 것 중 빠진 것
- AI 그림은 매번 결과가 달라 "똑같은 그림 다시"가 어렵다(시드 고정 안 됨) — 마음에 드는 걸 고르는 방식. 로고는 AI 결과를 그대로 쓰기보다 고른 안을 기준으로 다듬는 단계가 필요할 수 있다.
