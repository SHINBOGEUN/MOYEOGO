// B안 글자·간격·배치 토큰 (작업지시 261222_53). 정본 docs/02_디자인/B안_규격.md §2(글자) §3(간격) §5(사진) §7(접음·펼침).
// 화면 코드는 크기를 직접 쓰지 않고 여기 이름만 쓴다. 색은 themes.ts.
// React Native import 금지 — node 단위 테스트에서 직접 읽는다.

export type TypeName = 'title' | 'section' | 'amountXL' | 'amountL' | 'body' | 'list' | 'meta' | 'metaStrong' | 'small' | 'button' | 'buttonSm' | 'tab';

type Weight = '300' | '400' | '500' | '600';
type TypeSpec = { size: number; line: number; track: number; night: Weight; light: Weight };

/** 규격 §2 표 그대로. night = 밤, light = 낮·노을(한 단계 굵게) */
export const TYPE: Record<TypeName, TypeSpec> = {
  title: { size: 30, line: 40, track: -0.9, night: '300', light: '400' },
  section: { size: 21, line: 30, track: -0.4, night: '300', light: '400' },
  amountXL: { size: 52, line: 62, track: -2.3, night: '300', light: '400' },
  amountL: { size: 46, line: 58, track: -1.8, night: '300', light: '400' },
  body: { size: 17, line: 27, track: 0, night: '400', light: '500' },
  list: { size: 18, line: 27, track: 0, night: '400', light: '500' },
  meta: { size: 15, line: 25, track: 0, night: '400', light: '400' },
  metaStrong: { size: 15, line: 25, track: 0, night: '500', light: '600' },
  small: { size: 14, line: 21, track: 0, night: '400', light: '400' },
  button: { size: 17, line: 24, track: 0, night: '600', light: '600' },
  buttonSm: { size: 15, line: 22, track: 0, night: '400', light: '500' },
  tab: { size: 12, line: 16, track: 0, night: '400', light: '400' },
};

/** 글자 스타일 (색 없음). isDark = 밤 */
export function typeStyle(name: TypeName, isDark: boolean): { fontSize: number; lineHeight: number; letterSpacing: number; fontWeight: Weight } {
  const spec = TYPE[name];
  return { fontSize: spec.size, lineHeight: spec.line, letterSpacing: spec.track, fontWeight: isDark ? spec.night : spec.light };
}

/** 금액이 좁을 때 줄이는 최소 크기 (규격 §2) */
export const AMOUNT_MIN_SIZE = 30;

/** 규격 §3 간격 */
export const SPACE = {
  side: 24,
  titleTop: 26,
  titleToDesc: 6,
  descToContent: 36,
  section: 56,
  scene: 44,
  listRowGap: 34,
  endWithTabs: 100,
  endWithBar: 120,
  smallGap: 8,
  sectionTitleBelow: 22,
  rowTextTop: 12,
} as const;

/** 규격 §3 모서리 (사진 0, 작은 사진 4, 알약 23, 알림 띠 14) */
export const B_RADIUS = { smallPhoto: 4, pill: 23, band: 14, padKey: 29 } as const;

/** 규격 §5 사진 비율·크기 */
export const PHOTO = {
  /** 홈 대표: 화면 높이의 59%, 250~520 */
  heroRatio: 0.59,
  heroMin: 250,
  heroMax: 520,
  /** 사진 없는 여행 하늘: 59%, 240~500 */
  skyMin: 240,
  skyMax: 500,
  /** 여행 상세 장면 1.85:1, 세로 사진 1:1 */
  sceneAspect: 1.85,
  /** 여행 줄·정산 위 2.2:1 */
  rowAspect: 2.2,
  /** 펼친 화면 정산 위 사진 최대 높이(화면 비율) */
  settleMaxRatio: 0.32,
  /** 사진 위 머리줄 그늘 (261223_56): 상태바 아래 머리줄 48까지 진하게 유지, 그 아래 72에 걸쳐 0 */
  shadeHold: 48,
  shadeFade: 72,
  /** 펼친 화면 아래 막대 위 흐림 높이 (피드백 5) */
  bottomFade: 40,
  /** 규격 8-3 사진 모아보기: 3칸(펼침 5칸), 사이 2, 1:1. 크게 보기는 원본 비율로 최대 높이 66% (261222_54b) */
  gridCols: 3,
  gridColsWide: 5,
  gridGap: 2,
  viewerMaxRatio: 0.66,
  /** "대표"·"나만 보기" 글자 뒤 아래쪽 그늘: 칸 높이의 40% (261223_55 점검 1-4) */
  badgeShade: '40%',
  /** 261223_59d 모두 보기 날 제목 줄(구성안 5-1): 위 34, 아래 12, 제목과 날짜 사이 8 */
  dayHeadTop: 34,
  dayHeadBelow: 12,
  dayHeadGap: 8,
  /** 여러 장 고르기 표시(5-2): 오른쪽 위 안쪽 8에 24 원, 테두리 1.5, 고른 사진 안쪽 테두리 3 */
  pickMark: 24,
  pickInset: 8,
  pickRing: 1.5,
  pickEdge: 3,
  /** 날짜 권한 스위치를 못 읽었을 때 자리(6절) 52×32 */
  switchWaitWidth: 52,
  switchWaitHeight: 32,
} as const;

/** 규격 §4-2·4-3·지출 입력 */
export const FORM = {
  pillHeight: 46,
  pillMinWidth: 58,
  pillPadX: 16,
  chipHeight: 44,
  whatHeight: 48,
  whatSize: 19,
  padKey: 58,
  padKeyWide: 64,
  padKeyShort: 44,
  padKeySize: 26,
  padKeySizeShort: 22,
  padIcon: 26,
  /** 이 높이보다 낮으면 금액 더하기 줄을 숨긴다 (규격 8-8) */
  quickAmountMinHeight: 760,
  /** 이 높이 이하 폰은 숫자판 44·금액 40 */
  shortPhoneHeight: 640,
  amountShort: 40,
  /** 1단계 캡처 피드백 1: 접힌 화면 지출 입력은 숫자판·저장 버튼까지 한 화면 — 줄 높이를 줄인 값 */
  fitGap: 12,
  fitLabelBelow: 6,
  fitHintTop: 4,
  fitWhatHeight: 44,
  fitChipHeight: 36,
  fitPillHeight: 40,
  fitQuickHeight: 34,
  fitPadKey: 50,
  /** 피드백 4: 펼친 화면 왼쪽 칸에서 멤버 5명이 한 줄에 들어가는 좁은 알약 */
  narrowPillPadX: 10,
  narrowPillMinWidth: 48,
  narrowPillGap: 4,
} as const;

/** 규격 §7 펼친 화면 */
export const LAYOUT = {
  /** 이 폭부터 홈·여행 상세·지출 입력은 두 칸 */
  twoColumnMinWidth: 680,
  leftRatio: 0.48,
  rightPadX: 32,
  /** 한 줄 화면 가운데 최대 폭(좌우 24 포함 전 내용 폭) */
  columnMax: 540,
  /** 긴 버튼 최대 폭 (두 칸 화면 아래 버튼 줄은 320) */
  longMax: 420,
  longMaxTwoColumn: 320,
  /** 아래 버튼 줄 패딩 12 8 22 */
  barTop: 12,
  barSide: 8,
  barBottom: 22,
  /** 폭 360 근처에서 긴 버튼이 잘리면 양옆 여백 16→10 */
  barNarrowWidth: 380,
  /** 여행 상세 펼침 작은 사진 3칸 사이 4 */
  thumbGap: 4,
  selectedEdge: 2,
  /** 머리줄 높이 (규격 4-5: 상태바 + 48) */
  headerBar: 48,
  /** 머리줄 뒤로 버튼(44) 왼쪽 끝 = 화면 왼쪽 12 (261223_55 점검 1-7) */
  backLeft: 12,
} as const;

/** 규격 §4-3·4-4·8-12~8-14 목록·고르기·사람 표시 (작업지시 261222_54a) */
export const ROW = {
  /** 목록 줄 최소 높이 64, 위아래 14 */
  min: 64,
  padY: 14,
  /** 하나만 고르는 목록 줄 높이 56, 체크 아이콘 24 */
  check: 56,
  checkIcon: 24,
  /** 사람 원 40, 내 계정 사진 96(첫 글자 30) */
  avatar: 40,
  avatarL: 96,
  avatarLText: 30,
  /** 아이콘 버튼(↻, ×) 44 */
  iconButton: 44,
  /** 읽지 않음 점 8 */
  dot: 8,
  /** 테마 하늘 견본 40×40 */
  swatch: 40,
  /** 알림 줄 사이 여백 8 */
  notificationGap: 8,
  /** 펼친 모임 목록의 고른 줄: 모서리 14, 좌우 12 */
  selectedRadius: 14,
  selectedInset: 12,
  /** 내 ID 글자 19, 자간 .5 */
  idSize: 19,
  idTrack: 0.5,
  /** 진행 막대 높이 4 */
  progress: 4,
  /** 입력칸 높이 48, 여러 줄 120, 칸 사이 24 */
  fieldHeight: 48,
  fieldMulti: 120,
  fieldGap: 24,
} as const;

/** 규격 8-11 내기 주변(로비·결과) (작업지시 261222_54b). 게임 그림·무대 안은 승인된 그대로라 여기 없음 */
// 261224_62 모임 상세 '가'·겹친 얼굴·모임 고르기 시트 (규격 4-4·5·8-7·8-7-1)
export const GROUP = {
  faceLarge: { circle: 36, text: 15, overlap: 5, ring: 2 },
  faceSmall: { circle: 26, text: 12, overlap: 4, ring: 1.5 },
  faceMaxFolded: 5,
  faceMaxWide: 4,
  faceMaxList: 4,
  faceMaxSheet: 3,
  faceRowMin: 44,
  faceRowRadius: 22,
  faceGap: 12,
  nameTop: 14,
  faceRowTop: 8,
  heroTop: 18,
  captionTop: 16,
  authorTop: 2,
  heroTitleTop: 16,
  metaTop: 4,
  thumbsTop: 20,
  thumbsTopWide: 20,
  thumbGap: 2,
  thumbHeight: 170,
  thumbHeightWide: 148,
  createTop: 36,
  createTopWide: 32,
  createTopSky: 32,
  restTop: 56,
  restTopWide: 48,
  rowsTop: 12,
  rowsTopWide: 16,
  rowPadY: 10,
  rowPhotoW: 132,
  rowPhotoH: 99,
  rowPhotoWLarge: 104,
  rowPhotoHLarge: 78,
  rowPhotoGap: 16,
  rowPhotoRadius: 4,
  wideRowPhotoH: 104,
  wideRowGap: 16,
  wideRowLineGap: 24,
  wideRowTextTop: 8,
  pickRowMin: 68,
  createRowMin: 56,
  listFaceGap: 6,
  listFaceGapWide: 4,
  /** 시트가 다 내려간 뒤 다음 시트·화면 (시트 .3초 + 여유) */
  sheetCloseMs: 320,
} as const;

export const BET = {
  /** 게임 카드 사이 10, 모서리 14, 고른 카드 테두리 2 */
  cardGap: 10,
  cardRadius: 14,
  cardEdge: 2,
  /** 몇 명이 사요: − / + 44 */
  stepButton: 44,
  stepGap: 24,
  countMinWidth: 64,
  /** 카드 안: 그림 높이·최소 높이·안쪽 여백은 예전 카드 그대로 */
  cardArt: 70,
  cardMinHeight: 150,
  cardPad: 12,
  cardTextGap: 4,
  checkIcon: 20,
  /** 261225_66c L3: 체크 뒤 불투명 원 지름(그림·밤 판과 겹쳐도 또렷) */
  checkBacking: 28,
  /** 진행 무대: 판은 없애고 좌우 안쪽만 남겨 게임 폭을 예전(바깥 22 + 판 16)과 같게 = 24 + 14 */
  stageInset: 14,
  /** 무대 가운데 빛 세기: 낮·노을 .55, 밤 .18 (규격 8-11) */
  stageLight: 0.55,
  stageLightNight: 0.18,
  /** 261223_55 (점검 1-5): 밤에는 카드 그림·사다리·제비 무대 뒤에 불투명 판(색 themes BET_PLATE) 모서리 12, 안쪽 6. 그림·움직임은 그대로 */
  plateRadius: 12,
  platePad: 6,
  /** 261225_66b 펼친 준비 화면: 좌우 32, 최대 폭 840(카드 4장이 한 줄, 달리기 그림 112가 카드 안에) */
  wideSide: 32,
  wideMax: 840,
  /** 준비 화면 한 줄(제목 + 고르기) 사이 */
  rowGap: 22,
} as const;

/** 261225_66a "누가 쏠까?" 한 줄 입구 (구성안 261225_내기입구_시안 1절 "가의 치수"). 색은 selected·ink·muted, 밤 그림 판은 BET_PLATE */
export const WHO_PAYS = {
  /** 여행 상세: 버튼 줄 아래 12 / 홈: 긴 버튼 아래 16, 작은 버튼 줄 아래 4 */
  tripTop: 12,
  homeTop: 16,
  homeTopAfterSmall: 4,
  minHeight: 72,
  radius: 14,
  padLeft: 14,
  padRight: 12,
  padY: 10,
  /** 준비 화면 카드 그림(BET.cardArt 70)을 66%로 */
  artScale: 0.66,
  gap: 14,
  chevron: 20,
} as const;

/** 규격 4-10·4-11·5·8-15·8-17 로그인·앱 전체 상태 (작업지시 261222_54c) */
export const STATE = {
  /** 토스트: 탭바·버튼 줄 위 16, 알약 모서리 26, 높이 48, 좌우 22, 2.6초 + 사라짐 .25초 */
  toastGap: 16,
  toastRadius: 26,
  toastHeight: 48,
  toastPadX: 22,
  toastMs: 2600,
  toastFadeMs: 250,
  /** 불러오는 중: 밝기 1↔.55 1.4초 반복, .3초 안에 끝나면 보이지 않음 */
  skeletonDim: 0.55,
  skeletonCycleMs: 1400,
  skeletonDelayMs: 300,
  /** 앱 시작·계정 확인 중: 1초 넘으면 아래 meta 문구 */
  gateMetaDelayMs: 1000,
  /** 로그인 사진: 폭 전체, 높이 화면의 40%, 아래 80을 바탕색으로. 키보드가 올라오면 16%로 줄임 */
  loginPhotoRatio: 0.4,
  loginPhotoKeyboardRatio: 0.16,
  loginPhotoFade: 80,
  /** 간편 로그인 버튼 높이 48, 모서리 24, 회사 표식 24 */
  socialHeight: 48,
  socialRadius: 24,
  socialMark: 24,
  /** 인증번호 칸: 글자 26, 자간 8 */
  otpSize: 26,
  otpTrack: 8,
  /** 비밀번호 조건 줄의 점·체크 칸 */
  reqMark: 16,
} as const;

/** 규격 8-5 날짜·지역 고르기 시트 (작업지시 261222_54c): 날짜 칸 46, 시작·끝 원·사이 띠 42, 오늘 점 4 */
export const PICKER = {
  dayCell: 46,
  dayMark: 42,
  todayDot: 4,
} as const;

/** 사진 한마디·날짜별 보기 (작업지시 261223_59c, 구성안 2·3절) */
export const NOTE = {
  /** 2-1 접은 여행 상세: 날 제목 위 44(첫 묶음)·88(다음 묶음), 제목 아래 30, 날짜 줄 위 4 */
  dayTitleFirstTop: 44,
  dayTitleTop: 88,
  dayTitleBelow: 30,
  dayDateTop: 4,
  /** 사진 아래 한마디 위 16·좌우 26, 쓴 사람 위 4, 다음 사진까지 44 */
  captionTop: 16,
  captionSide: 26,
  authorTop: 4,
  photoGap: 44,
  /** 그날 모두 보기 위 20, 맨 끝 모두 보기 위 44 */
  dayMoreTop: 20,
  allMoreTop: 44,
  /** 지출 내역으로: 지출 제목이 머리줄 아래 26에 오게 */
  jumpBelowHeader: 26,
  /** 2-3 펼침: 날 제목 위 56·아래 16, 왼쪽 글 자리 위 20·좌우 24·아래 20 */
  wideTitleTop: 56,
  wideTitleBelow: 16,
  wideTextPadY: 20,
  /** 사진·글이 함께 바뀌는 시간 .28초 */
  fadeMs: 280,
  /** 3-1 크게 보기: 사진 → 16 → 한마디 → 4 → 쓴 사람 → 12 → 상태 줄. 사진 최소 40% */
  viewerCaptionTop: 16,
  viewerStatusTop: 12,
  viewerMinRatio: 0.4,
  /** 3-2 쓰기: 사진 위아래 틈 32, 남은 높이 120보다 작으면 사진 숨김, 4줄까지 늘어남, 40자부터 글자 수 */
  composeGap: 16,
  composePhotoPad: 32,
  composeMinPhoto: 120,
  composeMaxLines: 4,
  countFrom: 40,
  /** 3-3·3-4: 제목 → 12 → 글 → 32 → 내 글. 고르는 줄 최소 64, 체크 24 */
  conflictGap: 12,
  conflictMineTop: 32,
  choiceMinHeight: 64,
  choiceCheck: 24,
} as const;

/** 261224_64 탭 첫 화면(앨범)·여행 상세 (규격 4-1 작은 채운 버튼 · 4-12 · 4-14 · 8-2 · 8-4 · 8-6 · 8-12) */
export const TAB = {
  /** 제목 줄: 최소 높이 44, 이름 ↔ 개수 6 / 둘째 줄 위 2 */
  titleMin: 44,
  countGap: 6,
  secondTop: 2,
  /** 앨범 위: 여행 8, 모임 16 / 받은 초대 위 12·아래 24 / 초대 링크 입력 위 18 */
  albumTopTrips: 8,
  albumTopGroups: 16,
  inviteTop: 12,
  inviteBelow: 24,
  pasteTop: 18,
  /** 앨범 칸: 사진 모서리 4, 눌림 투명도 .86, 얼굴 위 4·아래 3, 금액 ↔ 상태 6 */
  photoRadius: 4,
  pressedOpacity: 0.86,
  faceTop: 4,
  faceBelow: 3,
  statusGap: 6,
  /** 친구 얼굴 앨범: 원 글자 29, 원 → 이름 8, 요청 탭 위 4·높이 44·좌우 12·사이 4, 앨범 위 20, 점 8 */
  friendAvatarText: 29,
  friendNameTop: 8,
  friendTabsTop: 4,
  friendTabHeight: 44,
  friendTabPadX: 12,
  friendTabGap: 4,
  friendAlbumTop: 20,
  dot: 8,
  /** 빈 상태: 위 16 → 하늘 2.2:1 → 18 → 제목 → 4 → 글 → 24 → 긴 버튼 */
  emptyTop: 16,
  emptyTitleTop: 18,
  emptyBodyTop: 4,
  emptyButtonTop: 24,
  /** 이름 줄 오른쪽 끝 표시(4-12): 이름과 최소 12, 큰 이름 옆 21/30, 목록 이름 옆 15/27 */
  labelGap: 12,
  labelTitle: { size: 21, line: 30 },
  labelBody: { size: 15, line: 27 },
  /** 작은 채운 버튼(4-1): 높이 44·모서리 22·좌우 20, 머리줄 안 40·20·16, 글자 15/600 */
  filled: { height: 44, radius: 22, padX: 20, font: 15, line: 22 },
  filledHeader: { height: 40, radius: 20, padX: 16 },
  /** 여행 상세(8-2): 날짜 위 6, 얼굴 줄 위 8·얼굴↔글 10, 쓴 돈 위 20, 6번 줄 위 8·버튼 좌우 14, 잠김 안내 위 4, 초안 띠 위 16, 사진 위 30 */
  detailDateTop: 6,
  detailPeopleTop: 8,
  detailFaceGap: 10,
  detailSpendTop: 20,
  detailRowTop: 8,
  detailRowPadX: 14,
  detailLockTop: 4,
  detailDraftTop: 16,
  detailPhotosTop: 30,
  detailSkyNoteTop: 12,
  /** 쓴 돈 27/36(줄면 22까지), 꺾쇠 16, 눌림 모서리 14, 버튼이 다음 줄로 내려가면 위 12 */
  spendAmount: { size: 27, line: 36 },
  spendMin: 22,
  spendChevron: 16,
  spendRadius: 14,
  spendWrapTop: 12,
  /** 지출 내역 제목을 머리줄 아래 14에 */
  expensesBelowHeader: 14,
  /** 따라오는 버튼: 사라짐 차이 8, .2초, 이름 빼는 폭 360·글자 1.3배(isLargeFontScale), 펼침 이름 시작 오른쪽 칸 안 32 */
  followHysteresis: 8,
  followFadeMs: 200,
  followNameMinWidth: 360,
} as const;
