import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fragment, createContext, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  Image,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  Share,
  ScrollView,
  StyleSheet,
  StatusBar as NativeStatusBar,
  Text as RNText,
  TextInput,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type ImageStyle,
  type ImageSourcePropType,
  type StyleProp,
  type TextInputInstance,
  type TextStyle,
  type ViewStyle,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  calculateBalances,
  calculateMinimumTransfers,
  type Expense,
  type Member,
} from './src/domain/settlement';
import type { Group, Trip, TripExpenseDraft, TripPhoto } from './src/domain/models';
import { createAccountGroupStore, loadLegacyMigrationSnapshot, loadLocalMigrationJob, saveLocalMigrationJob } from './src/data/groupStore';
import { createLocalMigrationJob, runLocalMigration } from './src/data/localDataMigration';
import { localMigrationPhotos, migrationPhotoMimeType, prepareMigrationPhotoBytes, previewLocalMigration, type LocalMigrationJob, type OwnerChoice } from './src/domain/localDataMigration';
import { DateRangePicker, formatDateRange } from './src/components/DateRangePicker';
import { KeyboardActionAccessory } from './src/components/KeyboardActionAccessory';
import { PaymentPasteSheet } from './src/components/PaymentPasteSheet';
import { RegionPicker } from './src/components/RegionPicker';
import { TripPhotos, type TripPhotosControl, type TripPhotosFocus } from './src/components/TripPhotos';
import { TripPhotoDays, TripPhotoDaysWide, TripWidePhoto, type DateHint } from './src/components/TripPhotoDays';
import type { PhotoNoteHandlers, PhotoNoteSendOutcome } from './src/components/PhotoViewer';
import type { PhotoDateSave } from './src/components/PhotoDateSheet';
import { PhotoDateEditorSheet, usePhotoDateEditors } from './src/components/PhotoDateEditorSheet';
import { photoDateEditorToast } from './src/domain/photoDateSheet';
import { BErrorState, BLoadingGate, BSkeleton, BottomFade, ExpenseDetailSheet, InlineBand, NumberPad, PhotoOrSky, Pill, SkyBand, TopShade, applyPadKey, topShadeHeight, useInputFont, useKeyboardShown } from './src/components/BParts';
import { BAvatar, BCheckRow, BEmpty, BIconButton, BListRow, BSectionHead, BSheet, BSwitchRow } from './src/components/BForm';
import { expenseSplitLine, homeHeadline, memberPaidUsed, perPersonLine, remainderLine, settledOnLine, settlementNoteLine, transferProgressLine, tripPeopleLine, withSubject, tripCountLine, tripStatusWord, migrationProgress, statusBarStyleFor, type PhotoUnderStatusBar } from './src/domain/bScreens';
import { AMOUNT_MIN_SIZE, B_RADIUS, FORM, GROUP, LAYOUT, NOTE, PHOTO, ROW, SPACE, STATE, TAB, WHO_PAYS, typeStyle } from './src/theme/typography';
import { FaceStack, FadePhoto, GroupPickSheet, MemberSheet, type FacePerson } from './src/components/GroupParts';
import { captionView } from './src/domain/photoNoteView';
import { EMPTY_GROUP_HERO, faceRowLabel, groupTripRow, heroAccessibilityLabel, heroPhotoHeight, heroView, isPhotoReadable, orderGroupTrips } from './src/domain/groupDetailView';
import { PhotoMapMarker } from './src/components/PhotoMapMarker';
import { MapMemoryPoc } from './src/components/MapMemoryPoc';
import { getMapPhotoRegion, getTripMapRepresentatives, hasMapCoordinates } from './src/domain/photoLocation';
import { Toast } from './src/components/Toast';
import { GLASS_SHEET_RADIUS, GlassSurface } from './src/components/GlassSurface';
import { GlassBackgroundProvider, PLAIN_BACKGROUND, photoBackground, useGlassBackground } from './src/components/GlassBackground';
import { chooseGlassBackgroundPhotoUri } from './src/domain/glassBackgroundChoice';
import { GlassText } from './src/components/GlassText';
import { GlassButton, GlassPill, GlassToggle, useGlassButtonTextColor, useReduceMotion } from './src/components/GlassButton';
import { GlassHeaderBand, useHeaderBandScroll } from './src/components/GlassHeaderBand';
import { MoreButton, MoreSheet, PrimaryAction, QuickActionRow, SmallAction, useWideColumnInset, type MoreSheetItem, type QuickAction } from './src/components/ScreenActions';
import { ACTION } from './src/components/actionTokens';
import { WHO_PAYS_A11Y, WHO_PAYS_NAME, groupDetailActions, groupsListActions, headerButtons, homeActions, homeWhoPaysText, settlementBarActions, tripDetailActions, tripDetailRow, whoPaysDescription, type HeaderButtonId, type HomeTripState } from './src/domain/screenActions';
import { WhoPaysEntry } from './src/components/WhoPaysEntry';
import { GlassPrefsProvider, useGlassPrefs } from './src/theme/GlassPrefs';
import { getTripCoverPhoto } from './src/domain/tripCoverPhoto';
import { parseTripDateRange, type EditableTripDetails } from './src/domain/tripEditing';
import { getExpenseMemberChoices, removeTripExpense, replaceTripExpense } from './src/domain/expenseEditing';
import { createExpense, nextExpenseFormAfterSave } from './src/domain/expenseCreation';
import { createSingleFlight } from './src/domain/singleFlight';
import { getExpenseCreatorName } from './src/domain/expenseAttribution';
import { makeStyleHook, ThemeOverride, ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { photoCardThemes, photoChromeTheme, SOCIAL_BRAND, THEME_MODE_LABEL, THEME_MODE_ORDER, themes, type Theme, type ThemeId, type ThemeMode } from './src/theme/themes';
import { AppFontsProvider } from './src/theme/AppFonts';
import { getTripPhase } from './src/domain/tripLifecycle';
import { isTripInProgressOn, msUntilNextLocalDay, tripDisplayPhase } from './src/domain/tripInProgress';
import { tripNameA11y, tripTimeLabel } from './src/domain/tripTimeLabel';
import { tripAlbumDateLine, tripAlbumPlaceLine, tripDateLine, tripPlaceLine } from './src/domain/tripDateLines';
import { friendTogetherLine } from './src/domain/friendTogether';
import { groupAlbumCover } from './src/domain/tabAlbum';
import { isLargeFontScale } from './src/domain/fontScale';
import { displayActiveMemberIds, settlementTableMemberIds, splitBaseMembers, tripAverageLine } from './src/domain/tripSharers';
import { AlbumGrid, AlbumPhoto, ChevronDown, FriendAlbum, SmallFilledButton, TabEmpty, TabSecondRow, TabTitleRow, TimedName } from './src/components/TabParts';
import { pickHomeTripIndex } from './src/domain/homeTripPick';
import { DEFAULT_EXPENSE_REMINDER_SETTINGS, EXPENSE_REMINDER_KIND, expenseReminderDay, planExpenseReminders, shouldOfferReminderPrompt, type ExpenseReminderSettings } from './src/domain/expenseReminder';
import { ensureExpenseReminderPermission, getExpenseReminderPermissionState, loadExpenseReminderSettings, resetExpenseReminderSync, saveExpenseReminderSettings, syncExpenseReminders } from './src/data/expenseReminder';
import { ExpenseReminderSettings as ExpenseReminderSettingsRows } from './src/components/ExpenseReminderSettings';
import { TripBetScreen, TripBetStartBar, type TripBetStartBarState } from './src/components/tripBet/TripBetScreen';
import { getBetCandidates } from './src/domain/tripBet';
import { ExpenseReminderPromptSheet } from './src/components/ExpenseReminderPromptSheet';
import { EveningExpenseCheckBand } from './src/components/EveningExpenseCheckBand';
import { formatTripDday, getMillisecondsUntilNextSeoulDay, getTripDday } from './src/domain/tripDday';
import { getSignupPasswordError, getSignupPasswordRequirements } from './src/domain/passwordPolicy';
import { hasVerifiedEmailForApp, isDuplicateSignupResponse } from './src/domain/authSignup';
import {
  completeRestoredSocialAuth,
  createAuthCallbackHandler,
  createPendingSocialAuthStore,
  parseAuthCallback,
  restoredSocialAuthMessage,
  waitForSocialAuthReturn,
} from './src/domain/authCallback';
import { AUTH_BROWSER_TIMEOUT_MS, AuthAttempt, AuthDiagnostics, AuthTimeoutError, authFailureStatus, type AuthDiagnostic } from './src/domain/authFlow';
import {
  PASSWORD_RESET_MESSAGES,
  PasswordRecoveryExpiredError,
  createPendingRecoveryStore,
  formatResetCountdown,
  passwordResetErrorMessage,
  requestOutcome,
  sanitizeOtpInput,
  type PasswordResetStep,
} from './src/domain/passwordReset';
import { buildGroupMemberNames, buildRemoteFriendInvites, mergeSelectedFriendNames } from './src/domain/groupCreation';
import { buildDevMapPocPhotos } from './src/domain/devMapPocSamples';
import { buildDevDummyFriends, DEV_DUMMY_FRIENDS_STORAGE_KEY, isDevDummyFriendId, mergeDevDummyFriends, parseDevDummyFriends, withoutDevDummyAccounts, withoutDevDummyInvites } from './src/domain/devDummyFriends';
import { CreationRequest } from './src/domain/creationRequest';
import { applyGroupEdits, buildGroupEditFriendAdditions, buildGroupEditFriendInvites, getMemberRemovalError, shouldIgnoreGroupEditBack } from './src/domain/groupEditing';
import { formatGroupInvitationLink, GroupInvitationLinkSession, parseGroupInvitationLink, type GroupInvitationLink } from './src/domain/groupInvitationLink';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';
import { exchangeAuthCode, isSupabaseConfigured, supabase } from './src/data/supabase';
import type { User } from '@supabase/supabase-js';
import { getNicknameError, normalizeFriendCode, normalizeNickname } from './src/domain/nickname';
import { cancelFriendRequest, isNicknameAvailable, loadSocialData, removeFriend, respondFriendRequest, saveProfile, searchFriend, sendFriendRequest, type FriendEntry, type SocialData, type SocialProfile } from './src/data/social';
import { loadFriendNotifications, markFriendNotificationRead, type FriendNotification } from './src/data/friendNotifications';
import { clearStalePushToken, registerPushToken, subscribePushTokenChanges, unregisterPushToken } from './src/data/pushNotifications';
import { acceptRemoteGroupInvitation, createRemoteGroupTrip, deleteRemoteGroup, deleteRemoteGroupTrip, editRemoteGroupTripDetails, leaveRemoteGroup, loadGroupNotifications, loadMyGroupInvitations, loadRemoteGroups, markGroupNotificationRead, saveRemoteGroup, startRemoteGroupTrip, subscribeGroupNotifications, subscribeRemoteGroups, RemoteGroupApiError, type RemoteGroup, type RemoteGroupInvitation, type RemoteGroupNotification } from './src/data/remoteGroups';
import { acceptGroupInvitationLink, issueGroupInvitationLink, previewGroupInvitationLink, type GroupInvitationLinkPreview } from './src/data/remoteGroups';
import { isMemberActiveForDisplay, isRemoteMemberActive, mergeRemoteGroupSnapshot, RemoteGroupRefreshGeneration } from './src/domain/remoteGroupRefresh';
import { isSameSharedPhoto, isTripPhotoDraft, preserveLocalGroupPhotoUris, submitTripPhotoBatch } from './src/data/localGroupPhotos';
import { getGroupActivityRpcDiagnostic, listGroupActivity, type GroupActivityEvent } from './src/data/remoteGroupActivity';
import { appendGroupActivityPage } from './src/domain/groupActivityPagination';
import {
  cancelRemoteTripPhotoUpload, completeRemoteSettlement, createIdempotencyKey, createRemoteExpense, deleteRemoteExpense, deleteRemoteTripPhoto,
  completeRemoteSettlementTransfer, downloadRemoteTripPhoto, loadRemoteSettlementRequest, loadRemoteTripSync,
  MAX_PHOTO_BYTES, RemoteTripSyncError, reopenRemoteSettlement, requestRemoteSettlement, retryTripPhotoCleanup, setRemoteTripCover,
  subscribeRemoteSettlementRequest, subscribeRemoteTripSync, uploadRemoteTripPhoto, updateRemoteExpense,
  type RemotePhotoInput, type RemoteSettlementRequest, type RemoteTripSyncSnapshot,
} from './src/data/remoteTripSync';
import {
  isKnownSharedGroup, mergeRemoteTripSyncSnapshot, mergeTripExpenses, preserveTripSyncEntities,
  separateCachedSharedGroupExpenses, setTripExpenseDraft,
} from './src/domain/tripSyncMapping';
import { canManagePhotoDateEditor, hasPendingPhotoNote, resolvePhotoNoteConflict, attachMigratedPhotoNotes, withPhotoTakenOn, withSharedPhotoEntity } from './src/domain/photoNote';
import { sendPendingPhotoNote, sendPendingPhotoNotes, type PhotoNoteSendResult } from './src/data/photoNoteSync';
import { backfillPhotoTakenDates } from './src/data/photoFileDate';
import { groupTripPhotosByDate } from './src/domain/photoDate';
import { settlementStatusToastMessage, tripSyncFailureMessage } from './src/domain/tripSyncMessage';
import {
  rollbackExpenseOperation, rollbackSettlementOperation,
  tripSyncCommandStatusFromError,
} from './src/domain/tripSyncRecovery';
import {
  classifySettlementDrafts, isSettlementCompleteApplied, isSettlementRequestApplied, resolveSettlementRpcFailure, runSettlementPrecheckFlow,
  settlementPrecheckNoticeMessage, settleWithin, unconfirmedDraftsConfirmMessage, type SettlementPrecheckBaseline,
} from './src/domain/settlementPrecheckFlow';
import {
  draftInactiveMembers, draftInactiveMembersMessage, expenseDraftDeleteConfirm, expenseDraftRowActions,
  settlementCompleteConfirmBody, settlementDraftBlockMessage, settlementDraftBlockTarget,
} from './src/domain/expenseDraftActions';
import { TripSyncStatusGeneration } from './src/domain/tripSyncStatusGeneration';
import * as Notifications from 'expo-notifications';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import Storage from 'expo-sqlite/kv-store';

WebBrowser.maybeCompleteAuthSession();

// 지도 탭·3D 지도 실험 화면은 개발할 때 켠다 (승인2: 지금은 비활성)
const ENABLE_MAP_TAB = false;
const ENABLE_MAP_POC = false;

// 하단 탭 막대 (261222_52 B안 .nav): 화면 폭 전체, 높이 64 + 아래 여백 20(제스처 막대 자리, 막대 바탕이 채움), 위 1px 선
const BOTTOM_NAV_SIDE = 0;
const BOTTOM_NAV_GAP = 20;
const BOTTOM_NAV_HEIGHT = 64;
/** 본문 글자 행간(알림 읽지 않음 점 세로 맞춤용, 규격 §2 body 27) */
const TYPE_BODY_LINE = 27;
// 목록 끝 여백 = 탭 높이 + 아래 여백 + 16 (마지막 항목도 탭 위에서 끝까지 보임)
const BOTTOM_NAV_CONTENT_PADDING = BOTTOM_NAV_HEIGHT + BOTTOM_NAV_GAP + 16;
// 내기 시작 막대(높이 약 74 + 아래 14) 뒤로 내용이 숨지 않게
// 내용 판 모서리 (v3 radiusSurface)
// 떠 있는 헤더(2단계 화면): 위 8 · 원 44. 콘텐츠 위 여백 = 8 + 44 + 16 (구성안 108은 상태바 포함 시안 기준, 여기 몸통은 상태바 아래에서 시작)
const FLOATING_HEADER_SIZE = 44;
// 머리줄 (v3 구성안 §4): 사진 없는 화면은 처음부터 chrome 머리줄, 사진 있는 화면은 스크롤 > 사진 높이 − 96이면 나타남
const HEADER_BAR_HEIGHT = 56;
const HEADER_BAR_CONTENT_TOP = HEADER_BAR_HEIGHT + 14;
// 머리줄 흐림 띠가 상태바까지 덮도록 위로 늘리는 높이. Android = 상태바 높이(safeArea 위 여백과 같음), iOS = 노치·다이내믹 아일랜드 근사
const HEADER_STATUS_TOP = Platform.OS === 'android' ? (NativeStatusBar.currentHeight ?? 0) : 59;

const authRedirectUrl = () => ExpoLinking.createURL('auth/callback');

const pendingSocialAuth = createPendingSocialAuthStore(globalThis.localStorage);
const pendingPasswordRecovery = createPendingRecoveryStore(globalThis.localStorage);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SOCIAL_AUTH_MESSAGES = {
  url: ['로그인 주소를 만들지 못했어요.', '로그인 주소를 만드는 시간이 초과됐어요.'],
  browser: ['브라우저에서 앱으로 돌아오지 못했어요.', '계정 선택과 앱 복귀를 기다리는 시간이 초과됐어요.'],
  exchange: ['인증 코드를 확인하지 못했어요.', '인증 코드를 확인하는 시간이 초과됐어요.'],
} as const;

function invitationLinkErrorMessage(error: unknown) {
  switch (error instanceof Error ? error.message : '') {
    case 'invitation_invalid': return { message: '유효하지 않은 초대 링크예요. 모임을 만든 사람에게 새 링크를 요청해 주세요.', retry: false };
    case 'invitation_expired': return { message: '초대 링크의 유효기간이 지났어요. 새 링크를 요청해 주세요.', retry: false };
    case 'invitation_already_used': return { message: '이미 사용한 초대 링크예요. 참여한 모임은 모임 목록에서 확인해 주세요.', retry: false };
    case 'invitation_account_already_in_group': return { message: '이 계정은 이미 모임에 참여 중이거나 받은 초대가 있어요. 모임 목록과 받은 초대를 확인해 주세요.', retry: false };
    default: return { message: '초대 링크를 확인하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.', retry: true };
  }
}

type InvitationLinkPreviewState = { link: GroupInvitationLink; userId: string } & (
  | { details: GroupInvitationLinkPreview }
  | { error: ReturnType<typeof invitationLinkErrorMessage> }
);

type Screen =
  | 'home'
  | 'local-migration'
  | 'groups'
  | 'trips'
  | 'map'
  | 'settlements'
  | 'group'
  | 'trip'
  | 'edit-trip'
  | 'edit-expense'
  | 'settlement'
  | 'account'
  | 'friends'
  | 'notifications'
  | 'nickname-setup'
  | 'create-group'
  | 'edit-group'
  | 'create-trip'
  | 'add-expense'
  | 'trip-bet';

type PrimaryTab = 'groups' | 'trips' | 'home' | 'map' | 'friends';

// Group notification types delivered by the group-notification-push Edge Function.
const groupPushKinds = new Set<string>(['member_left', 'group_invitation', 'invitation_accepted', 'trip_start_prompt', 'trip_started', 'trip_created', 'settlement_requested']);

const groupActivityLabels: Record<GroupActivityEvent['type'], string> = {
  photo_added: '사진을 추가했어요',
  photo_cover_changed: '대표 사진을 변경했어요',
  photo_removed: '사진을 삭제했어요',
  expense_added: '지출을 기록했어요',
  expense_updated: '지출을 수정했어요',
  expense_removed: '지출을 삭제했어요',
  settlement_completed: '정산을 완료했어요',
  settlement_reopened: '정산을 다시 열었어요',
};

type GroupActivityUiState = {
  key: string;
  status: 'loading' | 'ready' | 'error';
  events: GroupActivityEvent[];
  nextCursor: string | null;
  loadingMore: boolean;
  moreError: boolean;
};

const primaryTabs: { id: PrimaryTab; label: string }[] = [
  { id: 'groups', label: '모임' },
  { id: 'trips', label: '여행' },
  { id: 'home', label: '홈' },
  { id: 'map', label: '지도' },
  { id: 'friends', label: '친구' },
];

const navigationIconSources: Record<PrimaryTab, number> = {
  groups: require('./assets/navigation/route-groups.png'),
  trips: require('./assets/navigation/route-trips.png'),
  home: require('./assets/navigation/route-home.png'),
  map: require('./assets/navigation/route-map.png'),
  friends: require('./assets/navigation/route-friends.png'),
};

function getTripStartTime(dateRange: string) {
  const match = dateRange.match(/^(\d{4})\.\s*(\d{2})\.\s*(\d{2})\./);
  if (!match) return 0;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function getTripDateParts(dateRange: string) {
  const dates = [...dateRange.matchAll(/(\d{4})\.\s*(\d{2})\.\s*(\d{2})\./g)];
  if (dates.length < 2) return null;
  return dates.slice(0, 2).map((match) => ({
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    timestamp: Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  }));
}

function formatJournalDate(dateRange: string) {
  const dates = getTripDateParts(dateRange);
  if (!dates) return dateRange;
  const [start, end] = dates;
  return `${start.year}. ${String(start.month).padStart(2, '0')}. ${String(start.day).padStart(2, '0')} — ${String(end.month).padStart(2, '0')}. ${String(end.day).padStart(2, '0')}`;
}

// 261223_57: '여행 중'은 isTripInProgressOn 한 곳에서 (휴대폰 오늘 날짜, 표시만)
function getJournalTripStatus(trip: Trip, today: Date = new Date()) {
  if (trip.settledAt) return '정산완료';
  if (trip.endedAt) return '여행 종료';
  if (isTripInProgressOn(trip, today)) return '진행중';
  if (!getTripDateParts(trip.dateRange)) return '정산대기';
  return tripDisplayPhase(trip, today) === 'planned' ? '여행 예정' : '정산대기';
}

function currentMemberIdForTrip(groupId: string, accounts: Record<string, Record<string, string>>, userId: string): string | undefined {
  return Object.entries(accounts[groupId] ?? {}).find(([, accountId]) => accountId === userId)?.[0];
}

function getTripRecords(groups: Group[]) {
  return groups
    .flatMap((group) => group.trips.map((trip) => ({ group, trip })))
    .sort((left, right) => getTripStartTime(right.trip.dateRange) - getTripStartTime(left.trip.dateRange));
}

const money = (amount: number) => `${new Intl.NumberFormat('ko-KR').format(amount)}원`;
const makeId = () => Math.random().toString(36).slice(2, 10);
const commonExpenseTitles = ['점심 식사', '저녁 식사', '숙소비', '교통비', '카페·간식'];
const profilePhotoStorageKey = (userId: string) => `moyeogo:profile-photo:user:${encodeURIComponent(userId)}:v1`;
const tripPhotoPublicationKey = (userId: string, groupId: string, tripId: string, photoId: string) =>
  `moyeogo:photo-publication:v1:${userId}:${groupId}:${tripId}:${photoId}`;
const friendIntroStorageKey = (userId: string) => `moyeogo:friend-intro:user:${encodeURIComponent(userId)}:v1`;
const getAccountNickname = (user: User | null) => {
  if (!user) return '';
  const metadata = user.user_metadata ?? {};
  const nickname = [metadata.nickname, metadata.display_name, metadata.full_name, metadata.name, metadata.given_name]
    .find((value): value is string => typeof value === 'string' && value.trim().length > 0);
  return nickname?.trim() || user.email?.split('@')[0] || '나';
};

function AppContent() {
  const appStyles = useAppStyles();
  const { theme: appTheme, themeId } = useTheme();
  const [groups, setGroups] = useState<Group[]>([]);
  const latestPhotoGroups = useRef(groups);
  latestPhotoGroups.current = groups;
  const [deletedGroupIds, setDeletedGroupIds] = useState<string[]>([]);
  const [storageState, setStorageState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [storageError, setStorageError] = useState<string | null>(null);
  const [mapPocOpen, setMapPocOpen] = useState(false);
  // 개발용 지도 3D 비교(261221_32): 친구 화면 더미 버튼 옆에서 MapMemoryPoc를 모달로 연다. 지도 탭·ENABLE_MAP_POC와 별개
  const [devMapPocOpen, setDevMapPocOpen] = useState(false);
  const [storageLoadAttempt, setStorageLoadAttempt] = useState(0);
  const [storageUserId, setStorageUserId] = useState<string | null>(null);
  const [legacyMigration, setLegacyMigration] = useState<{ groups: Group[]; job: LocalMigrationJob | null } | 'error' | null>(null);
  const legacyMigrationRef = useRef(legacyMigration);
  legacyMigrationRef.current = legacyMigration;
  // 60b-5: 이전 뒤 남은 한마디·날짜를 새 사진에 옮긴 뒤 다시 보내기 신호
  const [migratedNotesTick, setMigratedNotesTick] = useState(0);
  const [migrationLoadAttempt, setMigrationLoadAttempt] = useState(0);
  const [migrationUser, setMigrationUser] = useState<string | null>(null);
  const [migrationChoices, setMigrationChoices] = useState<ReadonlyMap<string, OwnerChoice>>(new Map());
  const [migrationPhotos, setMigrationPhotos] = useState(false);
  const [migrationLocation, setMigrationLocation] = useState(false);
  const [migrationError, setMigrationError] = useState('');
  const [migrationBusy, setMigrationBusy] = useState(false);
  const migrationOperation = useRef(false);
  const [screen, setScreen] = useState<Screen>('home');
  const [activeTab, setActiveTab] = useState<PrimaryTab>('home');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  const [groupName, setGroupName] = useState('');
  const [memberNames, setMemberNames] = useState<string[]>([]);
  const [memberNameDraft, setMemberNameDraft] = useState('');
  const [selectedGroupFriendIds, setSelectedGroupFriendIds] = useState<string[]>([]);
  const [groupMemberAccounts, setGroupMemberAccounts] = useState<Record<string, string>>({});
  const [remoteMemberStatuses, setRemoteMemberStatuses] = useState<Record<string, Record<string, 'pending' | 'active' | 'removed'>>>({});
  const [remoteGroupSnapshotState, setRemoteGroupSnapshotState] = useState<'loading' | 'ready' | 'error'>('loading');
  const remoteGroupListUser = useRef<string | null>(null);
  const [remoteGroupDbIds, setRemoteGroupDbIds] = useState<Record<string, string>>({});
  const [groupActivityUi, setGroupActivityUi] = useState<GroupActivityUiState | null>(null);
  const [groupActivityReload, setGroupActivityReload] = useState(0);
  const groupActivityMoreBusy = useRef(false);
  const groupActivityGeneration = useRef(0);
  const [remoteMemberAccounts, setRemoteMemberAccounts] = useState<Record<string, Record<string, string>>>({});
  const [groupInvitations, setGroupInvitations] = useState<RemoteGroupInvitation[]>([]);
  const [groupInvitationState, setGroupInvitationState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [acceptingInvitationId, setAcceptingInvitationId] = useState<string | null>(null);
  const friendInvitationAcceptOperation = useRef(false);
  const [linkSession] = useState(() => new GroupInvitationLinkSession());
  const [invitationLink, setInvitationLink] = useState<GroupInvitationLink | null>(null);
  const [invitationLinkPreview, setInvitationLinkPreview] = useState<InvitationLinkPreviewState | null>(null);
  const [invitationPreviewAttempt, setInvitationPreviewAttempt] = useState(0);
  const [invitationLinkAccepting, setInvitationLinkAccepting] = useState(false);
  const [invitationPasteDraft, setInvitationPasteDraft] = useState<string | null>(null);
  const [invitationIssueDraft, setInvitationIssueDraft] = useState<{ groupId: string; name: string } | null>(null);
  const [invitationIssuing, setInvitationIssuing] = useState(false);
  const invitationIssueOperation = useRef(false);
  const [groupCreating, setGroupCreating] = useState(false);
  const [groupCreation] = useState(() => new CreationRequest<{
    group: Group; friendInvites: ReturnType<typeof buildRemoteFriendInvites>;
  }>());
  const [tripCreation] = useState(() => new CreationRequest<Trip>());
  const [editGroupName, setEditGroupName] = useState('');
  const [editMembers, setEditMembers] = useState<Member[]>([]);
  const [editMemberDraft, setEditMemberDraft] = useState('');
  const [selectedEditFriendIds, setSelectedEditFriendIds] = useState<string[]>([]);
  const [editFriendAccounts, setEditFriendAccounts] = useState<Record<string, string>>({});
  const [groupEditSaving, setGroupEditSaving] = useState(false);
  const groupEditOperation = useRef(false);
  const editGroupBase = useRef<{ userId: string; groupDbId?: string; original: Group } | null>(null);
  const editTripBase = useRef<{
    userId: string;
    groupDbId: string;
    tripId: string;
    original: EditableTripDetails;
    savedDetails?: EditableTripDetails;
    saving: boolean;
  } | null>(null);
  const [tripName, setTripName] = useState('');
  const [destination, setDestination] = useState('');
  const [detailAddress, setDetailAddress] = useState('');
  const [tripStartDate, setTripStartDate] = useState<Date | null>(null);
  const [tripEndDate, setTripEndDate] = useState<Date | null>(null);
  const [treasurerId, setTreasurerId] = useState('');
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseAmountFocused, setExpenseAmountFocused] = useState(false);
  // 261222_53: 내역을 쓰는 동안은 시스템 키보드, 숫자판은 숨김 (규격 8-8)
  const [expenseTitleFocused, setExpenseTitleFocused] = useState(false);
  const [paymentPasteOpen, setPaymentPasteOpen] = useState(false);
  // 결제 문자에서 채운 금액(칩 '문자에서 읽음'). 금액을 손으로 바꾸면 사라짐
  const [expenseAmountFromMessage, setExpenseAmountFromMessage] = useState<string | null>(null);
  const [payerId, setPayerId] = useState('');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editingExpenseDraftId, setEditingExpenseDraftId] = useState<string | null>(null);
  const [expenseDraftBusy, setExpenseDraftBusy] = useState(false);
  // 지출 저장 중복 실행 방지(같은 프레임 두 번 탭 포함). 해제는 다음 프레임에 — 그 사이 화면 상태가 갱신된다
  const expenseSaveFlight = useRef<ReturnType<typeof createSingleFlight> | null>(null);
  if (!expenseSaveFlight.current) expenseSaveFlight.current = createSingleFlight((release) => requestAnimationFrame(() => {
    release();
    setExpenseSaving(false);
  }));
  const [expenseSaving, setExpenseSaving] = useState(false);
  const expenseDraftAction = useRef<symbol | null>(null);
  // 261222_50: 지출 초안 저장·제출 중인 여행(`groupId:tripId`). expenseDraftAction이 있을 때만 의미 있음
  const expenseDraftActionTripKey = useRef<string | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authStatus, setAuthStatus] = useState<'checking' | 'unconfigured' | 'signed-out' | 'signed-in'>('checking');
  // 로그인·가입·비밀번호 찾기(로그아웃 상태)는 표지 사진 위 사진 유리 카드로 그린다 → 흰 글자·흰 입력칸 테마 (구성안 §5)
  const onAuthPhoto = authStatus === 'signed-out' || authStatus === 'unconfigured';
  // 아래 버튼 줄(정산·지출 저장) 높이 → 내용 끝 여백
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  // 261222_45: 머리줄 ⋯ 시트, 홈 "어느 모임의 여행인가요?" 시트, 홈에서 고른 모임으로 여행 만들기(모임 선택이 반영된 뒤 기존 startCreateTrip)
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [homeGroupPickOpen, setHomeGroupPickOpen] = useState(false);
  // 261224_62 규격 8-7-1: 홈·여행 탭에서 시작한 새 모임 → 새 여행 흐름의 기억. 뒤로·흐름 밖·로그아웃이면 지움
  // stage: 모임 만들기 중 → 저장됨(여행 화면 준비) → 이어진 여행 만들기 → 새 모임 상세(뒤로 = 시작한 탭)
  const newGroupFlow = useRef<{ from: 'home' | 'trips'; stage: 'create-group' | 'saved' | 'create-trip' | 'group'; groupId?: string } | null>(null);
  // 261222_46 원칙 12: 폴드 펼침(폭 600 이상)이면 머리줄·내용·아래 버튼 줄을 최대 540 가운데로(아래 탭·배경은 전체 폭)
  const wideInset = useWideColumnInset();
  // 261222_53 B안 5화면: 창 크기(접음·펼침 배치, 사진 높이), 사진이 머리줄 밑을 지났는지, 여행 상세 펼침에서 고른 사진, 정산 표 펼침, 지출 상세 시트, 활동 내역 더 보기
  const windowSize = useWindowDimensions();
  // 261222_54c 규격 8-15: 키보드가 올라오면 로그인 사진을 줄인다
  const keyboardShown = useKeyboardShown();
  // 1단계 캡처 피드백: 아래 안전 영역(제스처 막대·3버튼 막대) 높이. 탭 막대·아래 버튼 줄이 그만큼 위로
  const safeInsets = useSafeAreaInsets();
  const navGap = Math.max(BOTTOM_NAV_GAP, safeInsets.bottom);
  // 재점검 A2: 탭 막대 실제 높이(64 + 아래 안전 영역). 탭 막대 위에 붙는 칸·여백은 이 값 하나만 쓴다
  const tabBarHeight = BOTTOM_NAV_HEIGHT + navGap;
  const barSafeExtra = Math.max(0, safeInsets.bottom + SPACE.smallGap - LAYOUT.barBottom);
  const [pastTopPhoto, setPastTopPhoto] = useState(false);
  const pastTopPhotoRef = useRef(false);
  const [tripWidePhotoId, setTripWidePhotoId] = useState<string | null>(null);
  const [tripPhotosOpen, setTripPhotosOpen] = useState(false);
  /** 261223_59d: 모두 보기를 특정 날로 열기(여행 상세 "첫째 날 사진 N장 모두 보기"·"날짜 정하기"가 setTripPhotosFocus 후 setTripPhotosOpen(true)) */
  const [tripPhotosFocus, setTripPhotosFocus] = useState<TripPhotosFocus | null>(null);
  // 261223_59c: 여행 상세에서 사진을 눌러 그 사진 크게 보기로 열기(뒤로 = 여행 상세)
  const [tripPhotoTarget, setTripPhotoTarget] = useState<{ photoId: string } | null>(null);
  const tripExpensesY = useRef(0);
  const photoNoteInFlight = useRef(new Set<string>());
  const photoNoteResend = useRef<() => void>(() => undefined);
  const reduceMotion = useReduceMotion();
  // 261224_64 규격 6·8-2: 여행 상세 따라오는 버튼. 쓴 돈 옆 채운 버튼의 아래 끝이 머리줄 아래 끝보다 위로 가면 머리줄에 나타나고,
  // 8 이상 다시 내려오면 사라진다(경계 깜빡임 방지). 자리는 배치가 끝난 뒤 잰 값(onLayout)으로, 스크롤할 만큼 길지 않으면 안 나타남
  const tripSpendRowY = useRef(0);
  const tripFilledBox = useRef<{ y: number; height: number } | null>(null);
  const tripFollowBottom = useRef<number | null>(null);
  const tripScrollY = useRef(0);
  const tripFollowShownRef = useRef(false);
  const [tripFollowShown, setTripFollowShown] = useState(false);
  const tripFollowOpacity = useRef(new Animated.Value(0)).current;
  const setTripFollow = (show: boolean, instant = false) => {
    if (show === tripFollowShownRef.current && !instant) return;
    tripFollowShownRef.current = show;
    setTripFollowShown(show);
    tripFollowOpacity.stopAnimation();
    if (instant || reduceMotion) tripFollowOpacity.setValue(show ? 1 : 0);
    else Animated.timing(tripFollowOpacity, { toValue: show ? 1 : 0, duration: TAB.followFadeMs, useNativeDriver: true }).start();
  };
  const updateTripFollow = (offsetY: number) => {
    tripScrollY.current = offsetY;
    const bottom = tripFollowBottom.current;
    if (bottom === null) { setTripFollow(false); return; }
    const visibleBottom = bottom - offsetY;
    setTripFollow(tripFollowShownRef.current ? visibleBottom < HEADER_BAR_HEIGHT + TAB.followHysteresis : visibleBottom < HEADER_BAR_HEIGHT);
  };
  const measureTripFollow = () => {
    const box = tripFilledBox.current;
    tripFollowBottom.current = box ? tripSpendRowY.current + box.y + box.height : null;
    updateTripFollow(tripScrollY.current);
  };
  const [memberTableOpen, setMemberTableOpen] = useState(false);
  const [expenseDetailId, setExpenseDetailId] = useState<string | null>(null);
  const [activityExpanded, setActivityExpanded] = useState(false);
  const tripPhotosControl = useRef<TripPhotosControl>(null);
  // 홈 "사진 넣기"(261223 §10-1): 여행 상세를 연 뒤 그 화면의 "사진"과 같은 addPhotos를 한 번 부른다
  const homePhotoAddPending = useRef(false);
  const tripDraftsY = useRef(0);
  const inputFont = useInputFont();
  const amountFont = useInputFont('amountXL');
  useEffect(() => {
    if (screen !== 'group') groupsPaneBand.scrollY.value = 0;
    pastTopPhotoRef.current = false;
    setPastTopPhoto(false);
    setTripPhotosOpen(false);
    setTripPhotoTarget(null);
    setTripPhotosFocus(null);
    setMemberTableOpen(false);
    setActivityExpanded(false);
    setExpenseDetailId(null);
    setTripWidePhotoId(null);
    // 261224_64 규격 8-2: 화면이 바뀌면 늘 맨 위에서 연다(여행 상세의 스크롤 위치가 다음 화면에 남지 않게). 따라오는 버튼도 처음 상태로
    contentScroll.current?.scrollTo({ y: 0, animated: false });
    headerBand.scrollY.value = 0;
    tripScrollY.current = 0;
    tripFilledBox.current = null;
    tripFollowBottom.current = null;
    setTripFollow(false, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);
  const [pendingCreateTripGroupId, setPendingCreateTripGroupId] = useState<string | null>(null);
  const theme = onAuthPhoto ? photoCardThemes[themeId] : appTheme;
  const styles = onAuthPhoto ? appStylesFor(theme) : appStyles;
  const [authInitAttempt, setAuthInitAttempt] = useState(0);
  const [authInitError, setAuthInitError] = useState('');
  const authLinkAttempt = useRef<AuthAttempt | null>(null);
  const lastAuthLinkSource = useRef<'email' | 'social'>('email');
  const socialAuthAttempt = useRef<{
    attempt: AuthAttempt;
    receiveUrl: ((url: string) => void) | null;
  } | null>(null);
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authEmailLocal, setAuthEmailLocal] = useState('');
  const [authEmailDomain, setAuthEmailDomain] = useState('gmail.com');
  const [authEmailCustomDomain, setAuthEmailCustomDomain] = useState('');
  const [showEmailDomainOptions, setShowEmailDomainOptions] = useState(false);
  // 261222_54c 규격 4-2: 가입 이메일 칸(아이디 + 도메인) 입력 중 아래 선 2px accent
  const [emailComposerFocused, setEmailComposerFocused] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [authPasswordConfirmation, setAuthPasswordConfirmation] = useState('');
  const [authPasswordVisible, setAuthPasswordVisible] = useState(false);
  const [authPasswordConfirmationVisible, setAuthPasswordConfirmationVisible] = useState(false);
  const [authVerificationEmail, setAuthVerificationEmail] = useState('');
  const [authVerificationPending, setAuthVerificationPending] = useState(false);
  const [authOtp, setAuthOtp] = useState('');
  const [authOtpExpiresAt, setAuthOtpExpiresAt] = useState<number | null>(null);
  const [authResendAvailableAt, setAuthResendAvailableAt] = useState<number | null>(null);
  const [authOtpSecondsRemaining, setAuthOtpSecondsRemaining] = useState(0);
  const [authResendSecondsRemaining, setAuthResendSecondsRemaining] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  // 비밀번호 찾기 (null = 일반 로그인 화면)
  const [passwordResetStep, setPasswordResetStep] = useState<PasswordResetStep | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetRequestedEmail, setResetRequestedEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetNewPasswordConfirmation, setResetNewPasswordConfirmation] = useState('');
  const [resetNewPasswordVisible, setResetNewPasswordVisible] = useState(false);
  const [resetConfirmationVisible, setResetConfirmationVisible] = useState(false);
  const [resetCodeExpiresAt, setResetCodeExpiresAt] = useState<number | null>(null);
  const [resetResendAvailableAt, setResetResendAvailableAt] = useState<number | null>(null);
  const [resetCodeSecondsRemaining, setResetCodeSecondsRemaining] = useState(0);
  const [resetResendSecondsRemaining, setResetResendSecondsRemaining] = useState(0);
  const [resetBusy, setResetBusy] = useState<'send' | 'verify' | 'update' | null>(null);
  const resetBusyRef = useRef(false);
  const [resetError, setResetError] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  // verifyOtp가 끝나기 전에 복구 세션 이벤트가 먼저 올 수 있어 그동안도 홈 진입을 막는다
  const passwordRecoveryVerifying = useRef(false);
  const [authDiagnostic,setAuthDiagnostic] = useState<AuthDiagnostic | null>(null);
  const [authDiagnostics] = useState(() => new AuthDiagnostics((diagnostic) => {
    setAuthDiagnostic(diagnostic);
    if (__DEV__ && diagnostic) {
      const { stage, status, elapsedMs, browserResult, callbackSource } = diagnostic;
      console.log('[auth] Login diagnostic', { stage, status, elapsedMs, browserResult, callbackSource });
    }
  }));
  const [cancelSocialReturn, setCancelSocialReturn] = useState<(() => void) | null>(null);
  const [socialState, setSocialState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [socialError, setSocialError] = useState('');
  const [profileLoadAttempt, setProfileLoadAttempt] = useState(0);
  const [socialProfile, setSocialProfile] = useState<SocialProfile | null>(null);
  const [socialData, setSocialData] = useState<SocialData | null>(null);
  // 개발용 더미 친구(261217_26): __DEV__에서만, 기기 kv에만. 화면 친구 목록 = 서버 친구 + 더미(병합은 visibleFriends 한 곳)
  const [devDummyFriends, setDevDummyFriends] = useState<FriendEntry[]>([]);
  const visibleFriends = useMemo(
    () => mergeDevDummyFriends(socialData?.friends ?? [], devDummyFriends, __DEV__),
    [socialData, devDummyFriends],
  );
  useEffect(() => {
    if (!__DEV__) return;
    void Storage.getItem(DEV_DUMMY_FRIENDS_STORAGE_KEY).then((raw) => setDevDummyFriends(parseDevDummyFriends(raw))).catch(() => undefined);
  }, []);
  const setDevDummyFriendsFilled = (filled: boolean) => {
    if (!__DEV__) return;
    const next = filled ? buildDevDummyFriends() : [];
    setDevDummyFriends(next);
    void (filled
      ? Storage.setItem(DEV_DUMMY_FRIENDS_STORAGE_KEY, JSON.stringify(next))
      : Storage.removeItem(DEV_DUMMY_FRIENDS_STORAGE_KEY)).catch(() => undefined);
  };
  const [profilePhotoUri, setProfilePhotoUri] = useState<string | null>(null);
  const [profilePhotoBusy, setProfilePhotoBusy] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [nicknameMessage, setNicknameMessage] = useState('');
  const [nicknameCheckState, setNicknameCheckState] = useState<'idle' | 'checking' | 'available' | 'taken' | 'error'>('idle');
  const [nicknameCheckedValue, setNicknameCheckedValue] = useState('');
  const nicknameCheckSequence = useRef(0);
  const [friendCodeDraft, setFriendCodeDraft] = useState('');
  const [friendSearchResult, setFriendSearchResult] = useState<FriendEntry | null>(null);
  const [friendMessage, setFriendMessage] = useState('');
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendIntroVisible, setFriendIntroVisible] = useState(false);
  const [friendSection, setFriendSection] = useState<'friends' | 'received' | 'sent'>('friends');
  const [friendSearchVisible, setFriendSearchVisible] = useState(false);
  const [friendNotifications, setFriendNotifications] = useState<FriendNotification[]>([]);
  const [notificationState, setNotificationState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [notificationMessage, setNotificationMessage] = useState('');
  const [groupNotifications, setGroupNotifications] = useState<RemoteGroupNotification[]>([]);
  const [groupNotificationState, setGroupNotificationState] = useState<'loading' | 'ready' | 'error'>('loading');
  const readNotificationIdsByUser = useRef(new Map<string, Set<string>>());
  const optimisticGroupReadAtByUser = useRef(new Map<string, Map<string, string>>());
  const groupReadRequests = useRef(new Map<string, Promise<void>>());
  const groupReadRequestSequence = useRef(0);
  const [groupActionBusy, setGroupActionBusy] = useState(false);
  const [tripDeleteBusy, setTripDeleteBusy] = useState(false);
  const [tripSaving, setTripSaving] = useState(false);
  const [tripStartBusy, setTripStartBusy] = useState(false);
  const [tripSyncMessage, setTripSyncMessageState] = useState('');
  const [tripSyncMessageTripKey, setTripSyncMessageTripKey] = useState<string | null>(null);
  const [tripSyncLoading, setTripSyncLoading] = useState(false);
  const [tripSyncLoadingTripKey, setTripSyncLoadingTripKey] = useState<string | null>(null);
  const [tripSyncOutcome, setTripSyncOutcome] = useState<'local' | 'local-save-failed' | 'applied' | 'rejected' | 'unknown' | null>(null);
  const [tripSyncOutcomeTripKey, setTripSyncOutcomeTripKey] = useState<string | null>(null);
  const [tripSyncOutcomeCommandId, setTripSyncOutcomeCommandId] = useState<string | null>(null);
  const [settlementRequest, setSettlementRequest] = useState<RemoteSettlementRequest | null>(null);
  const [settlementRequestBusy, setSettlementRequestBusy] = useState(false);
  // 261222_49: 정산 직전 확인 중인 버튼(그 버튼에만 "확인 중…", 다른 버튼은 그대로 보임)
  const [settlementChecking, setSettlementChecking] = useState<null | 'sendRequest' | 'markComplete'>(null);
  const [settlementRequestLoading, setSettlementRequestLoading] = useState(false);
  const [settlementRequestLoadFailed, setSettlementRequestLoadFailed] = useState(false);
  const settlementRequestSync = useRef<{
    isCurrent: () => boolean;
    beginMutation: ReturnType<typeof subscribeRemoteSettlementRequest>['beginMutation'];
  } | null>(null);
  const tripSyncRevisions = useRef(new Map<string, number>());
  const photoAccountEpoch = useRef(0);
  const photoAccountEpochAtRender = photoAccountEpoch.current;
  const photoGroupAccess = useRef(new Set<string>());
  const observedTripPhotos = useRef(new Map<string, Map<string, number>>());
  const photoDownloads = useRef(new Set<string>());
  // 261224_63: 이 기기에서 읽지 못한 사진 주소(화면 표시용, 저장 안 함). 다시 시도하면 그 여행 것만 지움
  const [failedPhotoUris, setFailedPhotoUris] = useState<ReadonlySet<string>>(() => new Set());
  const [photoRetryTick, setPhotoRetryTick] = useState(0);
  const markPhotoFailed = (uri: string) => setFailedPhotoUris((current) => current.has(uri) ? current : new Set(current).add(uri));
  const photoActions = useRef(new Set<string>());
  const tripSyncVersions = useRef(new Map<string, { coverVersion: number; settlementVersion: number; inputVersion?: number }>());
  const tripSyncOperations = useRef(new Map<string, number>());
  // 261222_48: 정산 요청·완료 직전 재조회 중(두 번 눌림 막기), 앞으로 올 때 재조회해도 되는지(매 렌더 갱신)
  const settlementPrecheckInFlight = useRef(false);
  const canRefetchTripOnForeground = useRef<(groupId: string, tripId: string) => boolean>(() => false);
  const tripSyncOperationSequence = useRef(0);
  const tripSyncStatusGenerations = useRef(new TripSyncStatusGeneration());
  const [tripDateNow, setTripDateNow] = useState(() => new Date());
  const [notificationReturnScreen, setNotificationReturnScreen] = useState<Screen>('home');
  const [pushMessage, setPushMessage] = useState('');
  const [pushRefreshIndex, setPushRefreshIndex] = useState(0);
  const rotatedPushToken = useRef<Notifications.DevicePushToken | undefined>(undefined);
  const lastOpenedPush = useRef<string | null>(null);
  const notificationPreferenceVersion = useRef(0);
  const signingOut = useRef(false);
  const activeNotificationUser = useRef<string | null>(null);
  activeNotificationUser.current = authStatus === 'signed-in' ? authUser?.id ?? null : null;
  const remoteGroupRefreshGeneration = useRef(new RemoteGroupRefreshGeneration());
  remoteGroupRefreshGeneration.current.setActiveUser(activeNotificationUser.current);
  useEffect(() => {
    const request = new AuthAttempt();
    let active = true;
    void request.wait(() => Promise.all([loadLegacyMigrationSnapshot(), loadLocalMigrationJob()]))
      .then(([groups, job]) => { if (active) setLegacyMigration({ groups, job }); })
      .catch(() => { if (active) setLegacyMigration('error'); });
    return () => { active = false; request.cancel(); };
  }, [migrationLoadAttempt]);
  useEffect(() => {
    if (migrationUser && activeNotificationUser.current !== migrationUser) {
      setMigrationUser(null);
      setScreen((current) => current === 'local-migration' ? 'account' : current);
    }
  }, [authStatus, authUser?.id, migrationUser]);
  const [settlementReturnScreen, setSettlementReturnScreen] = useState<'trip' | 'settlements' | 'home'>('trip');
  // 261223_56 (기능 재점검): 홈에서 연 지출 입력·내기는 뒤로/취소 때 홈으로 (startCreateTrip('home')과 같은 방식)
  const expenseReturnScreen = useRef<'trip' | 'home'>('trip');
  const tripBetReturnScreen = useRef<'trip' | 'home'>('trip');
  // 여행 내기(261222_33): 머리줄 제목은 내기 화면 단계별, 뒤로는 내기 화면이 먼저 처리(진행·결과 → 준비)
  const [tripBetTitle, setTripBetTitle] = useState(WHO_PAYS_NAME);
  const tripBetBack = useRef<(() => boolean) | null>(null);
  const registerTripBetBack = useCallback((handler: (() => boolean) | null) => { tripBetBack.current = handler; }, []);
  // 내기 준비 화면의 시작 막대(아래 고정, 구성안 여행내기 v2 §2). 스크롤 밖에 띄운다
  const [tripBetStartBar, setTripBetStartBar] = useState<TripBetStartBarState | null>(null);
  const [accountReturnScreen, setAccountReturnScreen] = useState<Screen>('home');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  // 여행 중 저녁 결제 확인 알림(261217_24): 기기 설정, 알림으로 열 여행, 지출 화면 띠
  const [expenseReminderSettings, setExpenseReminderSettings] = useState<ExpenseReminderSettings>(DEFAULT_EXPENSE_REMINDER_SETTINGS);
  const [pendingExpenseReminder, setPendingExpenseReminder] = useState<{ groupId?: string; tripId: string } | null>(null);
  const [expenseReminderSettingsLoaded, setExpenseReminderSettingsLoaded] = useState(false);
  const [expenseReminderPromptOpen, setExpenseReminderPromptOpen] = useState(false);
  // 권한 확인 중이거나 OS가 이미 거부한 세션에서는 다시 보지 않음
  const expenseReminderPromptBusy = useRef(false);
  const [eveningCheck, setEveningCheck] = useState<{ tripId: string; stage: 'opening' | 'shown'; recordCount: number } | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [authCallbackUrl] = useState(authRedirectUrl);
  const [handleAuthCallback] = useState(() => createAuthCallbackHandler(authCallbackUrl,
    (code, { attempt, flowId }: { attempt: AuthAttempt; flowId?: string }) => attempt.wait(async (signal, deadline) => {
      const { data, error } = await exchangeAuthCode(code, signal, deadline, flowId);
      if (error) throw error;
      if (data.session && !hasVerifiedEmailForApp(data.session.user)) throw new Error('Unverified auth link session');
      return data.session;
    })));
  const contentScroll = useRef<ScrollViewInstance>(null);
  const attachContentScroll = useCallback((node: ScrollViewInstance | null) => {
    contentScroll.current = node;
  }, []);
  // v4d H3: 내용 스크롤 값 → 머리줄 흐림 띠 투명도 (리렌더 없음)
  const headerBand = useHeaderBandScroll();
  // 60b-3: 펼친 모임의 왼쪽 목록은 따로 스크롤 → 왼쪽 띠는 이 값을 본다
  const groupsPaneBand = useHeaderBandScroll();
  const authNameInput = useRef<TextInputInstance>(null);
  const authEmailInput = useRef<TextInputInstance>(null);
  const authEmailDomainInput = useRef<TextInputInstance>(null);
  const authPasswordInput = useRef<TextInputInstance>(null);
  const authPasswordConfirmationInput = useRef<TextInputInstance>(null);
  const authOtpInput = useRef<TextInputInstance>(null);
  const resetEmailInput = useRef<TextInputInstance>(null);
  const resetCodeInput = useRef<TextInputInstance>(null);
  const resetPasswordInput = useRef<TextInputInstance>(null);
  const resetConfirmationInput = useRef<TextInputInstance>(null);
  const groupNameInput = useRef<TextInputInstance>(null);
  const memberNameInput = useRef<TextInputInstance>(null);
  const editGroupNameInput = useRef<TextInputInstance>(null);
  const editMemberNameInput = useRef<TextInputInstance>(null);
  const editMemberInputs = useRef<Record<string, TextInputInstance | null>>({});
  const expenseAmountInput = useRef<TextInputInstance>(null);
  const expenseTitleInput = useRef<TextInputInstance>(null);
  const friendCodeInput = useRef<TextInputInstance>(null);

  const applyAuthUser = useCallback((sessionUser: User | null) => {
    let verifiedUser = hasVerifiedEmailForApp(sessionUser) ? sessionUser : null;
    // 비밀번호 찾기 복구 세션은 새 비밀번호를 정하기 전까지 앱(홈)에 들어가지 못한다. 앱을 다시 켜도 같다.
    if (!sessionUser) {
      if (!passwordRecoveryVerifying.current) pendingPasswordRecovery.clear();
      setPasswordResetStep((step) => step === 'new-password' ? null : step);
    } else {
      const recovery = passwordRecoveryVerifying.current ? 'active' : pendingPasswordRecovery.status();
      if (recovery !== 'none') {
        verifiedUser = null;
        if (recovery === 'active') {
          setPasswordResetStep('new-password');
        } else {
          // 10분이 지난 복구 세션은 버린다. 로그아웃 이벤트(user=null)가 표시를 지운다.
          setPasswordResetStep(null);
          setAuthMessage(PASSWORD_RESET_MESSAGES.restart);
          void supabase?.auth.signOut({ scope: 'local' }).catch(() => undefined)
            .finally(() => pendingPasswordRecovery.clear());
        }
      }
    }
    const nextUserId = verifiedUser?.id ?? null;
    if (activeNotificationUser.current !== nextUserId) {
      groupCreation.reset();
      tripCreation.reset();
      photoAccountEpoch.current += 1;
      photoGroupAccess.current.clear();
      observedTripPhotos.current.clear();
      tripSyncRevisions.current.clear();
      tripSyncVersions.current.clear();
    }
    if (activeNotificationUser.current !== null && activeNotificationUser.current !== nextUserId) {
      authDiagnostics.clear();
      setInvitationLinkPreview(null);
      setInvitationPasteDraft(null);
      setInvitationIssueDraft(null);
      editGroupBase.current = null;
      editTripBase.current = null;
      remoteGroupListUser.current = null;
    }
    activeNotificationUser.current = nextUserId;
    remoteGroupRefreshGeneration.current.setActiveUser(nextUserId);
    setInvitationLink(linkSession.setUser(nextUserId));
    setAuthUser(verifiedUser);
    setAuthStatus(verifiedUser ? 'signed-in' : 'signed-out');
  }, [authDiagnostics, groupCreation, linkSession, tripCreation]);

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setAuthStatus('unconfigured');
      return;
    }
    const request = new AuthAttempt();
    let active = true;
    let initialized = false;
    let latestUser: User | null | undefined;
    const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
      // verifyOtp(recovery)는 결과를 돌려주기 전에 이 이벤트를 먼저 보낸다. 표시를 먼저 남겨 홈으로 새지 않게 한다.
      if (event === 'PASSWORD_RECOVERY' && session) pendingPasswordRecovery.save();
      // Social sign-in applies the session returned by its own code exchange.
      if (!active || event === 'INITIAL_SESSION' || socialAuthAttempt.current) return;
      latestUser = session?.user ?? null;
      if (initialized) applyAuthUser(latestUser);
    });
    void request.wait(() => client.auth.getSession()).then(({ data, error }) => {
      if (!active) return;
      if (error) throw error;
      initialized = true;
      applyAuthUser(latestUser === undefined ? data.session?.user ?? null : latestUser);
    }).catch((error) => {
      if (!active) return;
      active = false;
      authListener.subscription.unsubscribe();
      setAuthInitError(error instanceof AuthTimeoutError
        ? '저장된 로그인 상태를 확인하는 시간이 초과됐어요.'
        : '저장된 로그인 상태를 확인하지 못했어요.');
    });
    return () => {
      active = false;
      request.cancel();
      authListener.subscription.unsubscribe();
    };
  }, [applyAuthUser, authInitAttempt]);

  useEffect(() => {
    let active = true;
    let receivedLiveInvitation = false;
    const handleIncomingUrl = async (url: string | null, live: boolean) => {
      if (!active || !url) return;
      const link = parseGroupInvitationLink(url);
      if (link) {
        if (live || !receivedLiveInvitation) {
          receivedLiveInvitation = live;
          setInvitationLink(linkSession.receive(link));
        }
        return;
      }
      let request: AuthAttempt | null = null;
      try {
        const callback = parseAuthCallback(authCallbackUrl, url);
        if (!callback) return;
        const social = socialAuthAttempt.current;
        if (social) {
          if (live && social.receiveUrl && (callback.code || callback.error)) {
            social.receiveUrl(url);
          }
          return;
        }
        if (authLinkAttempt.current || (callback.code && handleAuthCallback.hasExchange(callback.code))) return;
        // The app process may have restarted while the user was in the browser or KakaoTalk.
        const pending = pendingSocialAuth.take();
        if (pending) {
          const restore = new AuthAttempt();
          request = restore;
          authLinkAttempt.current = restore;
          setAuthBusy(true);
          setAuthMessage(`${pending.provider === 'google' ? 'Google' : '카카오'} 로그인을 마무리하고 있어요.`);
          const outcome = await completeRestoredSocialAuth(authCallbackUrl, url,
            (callbackUrl) => handleAuthCallback(callbackUrl, { attempt: restore, flowId: pending.flowId }));
          if (active && authLinkAttempt.current === restore) {
            setAuthMessage(restoredSocialAuthMessage(pending.provider, outcome));
            setAuthBusy(false);
          }
          return;
        }
        // The SDK's unscoped PKCE verifier may still belong to a cancelled social login.
        if (!callback.code || callback.error || lastAuthLinkSource.current === 'social') return;
        request = new AuthAttempt();
        authLinkAttempt.current = request;
        await handleAuthCallback(url, { attempt: request });
      } catch (error) {
        if (active && request && authLinkAttempt.current === request) setAuthMessage(error instanceof AuthTimeoutError
          ? '인증 링크 확인 시간이 초과됐어요. 로그인 화면에서 다시 시도해 주세요.'
          : '인증 링크를 확인하지 못했어요. 로그인 화면에서 다시 시도해 주세요.');
      } finally {
        if (request && authLinkAttempt.current === request) authLinkAttempt.current = null;
      }
    };
    void Linking.getInitialURL().then((url) => handleIncomingUrl(url ?? null, false)).catch(() => undefined);
    const linkListener = Linking.addEventListener('url', ({ url }) => { void handleIncomingUrl(url, true); });
    return () => {
      active = false;
      linkListener.remove();
      authLinkAttempt.current?.cancel();
      authLinkAttempt.current = null;
      socialAuthAttempt.current?.attempt.cancel();
      socialAuthAttempt.current = null;
    };
  }, [authCallbackUrl, handleAuthCallback, linkSession]);

  useEffect(() => {
    const userId = authStatus === 'signed-in' ? authUser?.id : null;
    const link = invitationLink;
    if (!supabase || !userId || link?.kind !== 'valid' || !linkSession.isCurrent(link, userId)) return;
    let active = true;
    setInvitationLinkPreview(null);
    void previewGroupInvitationLink(supabase, link.token, userId).then((details) => {
      if (active && linkSession.isCurrent(link, userId)) setInvitationLinkPreview({ link, userId, details });
    }).catch((error: unknown) => {
      if (active && linkSession.isCurrent(link, userId)) setInvitationLinkPreview({ link, userId, error: invitationLinkErrorMessage(error) });
    });
    return () => { active = false; };
  }, [authStatus, authUser?.id, invitationLink, invitationPreviewAttempt, linkSession]);

  const refreshSocialData = async () => {
    if (!supabase || !authUser) return;
    const requestedUserId = authUser.id;
    const data = await loadSocialData(supabase);
    if (activeNotificationUser.current !== requestedUserId) return;
    setSocialData(data);
    setSocialProfile(data.profile);
    setNicknameDraft(data.profile.nickname ?? getAccountNickname(authUser));
    setNotificationsEnabled(data.profile.notifications_enabled);
  };

  const refreshRemoteGroupData = async (requestedUserId: string) => {
    if (!supabase) return { groupsLoaded: false, invitationsLoaded: false, remoteGroups: null as RemoteGroup[] | null };
    const generation = remoteGroupRefreshGeneration.current.begin(requestedUserId);
    if (!generation) return { groupsLoaded: false, invitationsLoaded: false, remoteGroups: null as RemoteGroup[] | null };
    const client = supabase;
    setRemoteGroupSnapshotState('loading');
    setGroupInvitationState('loading');
    const [remoteResult, invitationResult] = await Promise.allSettled([
      loadRemoteGroups(client),
      loadMyGroupInvitations(client),
    ]);
    if (activeNotificationUser.current !== requestedUserId || !remoteGroupRefreshGeneration.current.isCurrent(requestedUserId, generation)) {
      return { groupsLoaded: false, invitationsLoaded: false, remoteGroups: null as RemoteGroup[] | null };
    }
    if (remoteResult.status === 'fulfilled') {
      remoteGroupListUser.current = requestedUserId;
      setRemoteGroupSnapshotState('ready');
      setRemoteMemberStatuses(Object.fromEntries(remoteResult.value.map((item) => [item.group.id, item.memberStatuses])));
      setRemoteMemberAccounts(Object.fromEntries(remoteResult.value.map((item) => [item.group.id, item.memberAccounts])));
      setRemoteGroupDbIds(Object.fromEntries(remoteResult.value.map((item) => [item.group.id, item.groupDbId ?? ''])));
      const latestRemoteGroups = [...new Map(remoteResult.value.map((item) => [item.group.id, item.group])).values()];
      const nextPhotoAccess = new Set(remoteResult.value.filter((item) => Object.entries(item.memberAccounts)
        .some(([memberId, userId]) => userId === requestedUserId && item.memberStatuses[memberId] === 'active'))
        .map((item) => item.groupDbId));
      for (const dbId of photoGroupAccess.current) {
        if (!nextPhotoAccess.has(dbId)) {
          try {
            const cache = new Directory(Paths.cache, 'moyeogo-trip-photos', 'accounts', requestedUserId, dbId);
            if (cache.exists) cache.delete();
          } catch { /* The account-scoped cache can no longer be reached through the group. */ }
        }
      }
      photoGroupAccess.current = nextPhotoAccess;
      setGroups((current) => {
        const deletedIds = new Set(deletedGroupIds);
        const withLocalPhotoUris = preserveLocalGroupPhotoUris(latestRemoteGroups, current);
        const withSyncedTripEntities = preserveTripSyncEntities(withLocalPhotoUris, current);
        return mergeRemoteGroupSnapshot(
          withSyncedTripEntities.filter((item) => !deletedIds.has(item.id)),
          current,
          new Set([...Object.keys(remoteGroupDbIds), ...current.filter(isKnownSharedGroup).map((item) => item.id)]),
        ).filter((item) => !deletedIds.has(item.id));
      });
    } else {
      setRemoteGroupSnapshotState('error');
    }
    if (invitationResult.status === 'fulfilled') {
      setGroupInvitations(invitationResult.value);
      setGroupInvitationState('ready');
    } else {
      setGroupInvitationState('error');
    }
    return {
      groupsLoaded: remoteResult.status === 'fulfilled',
      invitationsLoaded: invitationResult.status === 'fulfilled',
      remoteGroups: remoteResult.status === 'fulfilled' ? remoteResult.value : null,
    };
  };

  const refreshFriendNotifications = async () => {
    if (!supabase || !authUser?.id) return;
    const requestedUserId = authUser.id;
    try {
      const rows = await loadFriendNotifications(supabase);
      if (activeNotificationUser.current !== requestedUserId) return;
      const locallyRead = readNotificationIdsByUser.current.get(requestedUserId);
      setFriendNotifications(rows.map((row) => locallyRead?.has(`friend:${row.id}`) && !row.read_at ? { ...row, read_at: new Date().toISOString() } : row));
      setNotificationState('ready');
      setNotificationMessage('');
    } catch {
      if (activeNotificationUser.current !== requestedUserId) return;
      setNotificationState('error');
      setNotificationMessage('알림을 불러오지 못했어요. 다시 시도해 주세요.');
    }
  };

  const refreshGroupNotifications = async () => {
    if (!supabase || !authUser?.id) return;
    const requestedUserId = authUser.id;
    setGroupNotificationState('loading');
    try {
      const rows = await loadGroupNotifications(supabase);
      if (activeNotificationUser.current !== requestedUserId) return;
      const locallyRead = readNotificationIdsByUser.current.get(requestedUserId);
      const optimisticReadAt = optimisticGroupReadAtByUser.current.get(requestedUserId);
      setGroupNotifications(rows.map((row) => locallyRead?.has(`group:${row.id}`) && !row.readAt
        ? { ...row, readAt: optimisticReadAt?.get(row.id) ?? new Date().toISOString() }
        : row));
      setGroupNotificationState('ready');
      return rows;
    } catch {
      if (activeNotificationUser.current !== requestedUserId) return;
      setGroupNotificationState('error');
    }
  };

  const confirmStartTrip = (groupDbId: string, groupId: string, tripId: string) => {
    if (!authUser || !supabase || !isActiveRemoteMember(groupId, authUser.id) || tripStartBusy) return;
    Alert.alert('여행을 시작할까요?', '여행이 시작되면 시작 상태가 모임에 반영돼요. 정말 시작할까요?', [
      { text: '취소', style: 'cancel' },
      { text: '여행 시작', onPress: () => { void (async () => {
        if (!supabase || !authUser || !isActiveRemoteMember(groupId, authUser.id)) return;
        setTripStartBusy(true);
        try {
          await startRemoteGroupTrip(supabase, groupDbId, tripId);
          await refreshRemoteGroupData(authUser.id);
          await refreshGroupNotifications();
        } catch (error) {
          const message = error instanceof RemoteGroupApiError && error.code === 'authentication_required'
            ? '로그인이 필요해요. 다시 로그인한 뒤 시도해 주세요.'
            : error instanceof RemoteGroupApiError && error.code === 'group_trip_not_found_or_not_member'
              ? '이 모임의 활성 회원만 여행을 시작할 수 있어요.'
              : error instanceof RemoteGroupApiError && error.code === 'trip_not_startable'
                ? '이 여행은 지금 시작할 수 없어요. 최신 상태를 다시 확인해 주세요.'
                : '여행을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.';
          Alert.alert('여행 시작 실패', message);
        } finally {
          setTripStartBusy(false);
        }
      })(); } },
    ]);
  };

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser || !supabase) {
      setSocialState('loading');
      setSocialError('');
      setSocialProfile(null);
      setSocialData(null);
      return;
    }
    const client = supabase;
    const userId = authUser.id;
    const request = new AuthAttempt();
    let active = true;
    const reportProfile = authDiagnostics.start('profile');
    setSocialState('loading');
    setSocialError('');
    void request.wait(() => loadSocialData(client)).then((data) => {
      if (!active || activeNotificationUser.current !== userId) return;
      if (data.profile.user_id !== userId) throw new Error('Unexpected account profile');
      setSocialData(data);
      setSocialProfile(data.profile);
      setNicknameDraft(data.profile.nickname ?? getAccountNickname(authUser));
      setNotificationsEnabled(data.profile.notifications_enabled);
      setSocialState('ready');
      reportProfile({ type: 'settled', status: 'success' });
      authDiagnostics.clear();
    }).catch((error) => {
      if (!active || activeNotificationUser.current !== userId) return;
      reportProfile({ type: 'settled', status: authFailureStatus(error) });
      setSocialError(error instanceof AuthTimeoutError
        ? '프로필을 불러오는 시간이 초과됐어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
        : '계정 프로필을 읽지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
      setSocialState('error');
    });
    return () => { active = false; request.cancel(); };
  }, [authDiagnostics, authStatus, authUser?.id, profileLoadAttempt]);

  useEffect(() => {
    let active = true;
    if (authStatus !== 'signed-in' || !authUser?.id || !socialProfile?.nickname) {
      setFriendIntroVisible(false);
      return () => { active = false; };
    }
    Storage.getItem(friendIntroStorageKey(authUser.id)).then((value) => {
      if (active) setFriendIntroVisible(value === 'pending');
    }).catch(() => undefined);
    return () => { active = false; };
  }, [authStatus, authUser?.id, socialProfile?.nickname]);

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser?.id || !supabase) return;
    const client = supabase;
    const requestedUserId = authUser.id;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const preferenceVersion = notificationPreferenceVersion.current;
        void loadSocialData(client).then((data) => {
          if (activeNotificationUser.current !== requestedUserId || data.profile.user_id !== requestedUserId ||
            notificationPreferenceVersion.current !== preferenceVersion) return;
          setSocialData(data);
          setSocialProfile((current) => current?.user_id === requestedUserId
            ? { ...current, notifications_enabled: data.profile.notifications_enabled } : current);
          setNotificationsEnabled(data.profile.notifications_enabled);
        }).catch(() => undefined);
        void refreshFriendNotifications();
        setPushRefreshIndex((value) => value + 1);
      }
    });
    return () => subscription.remove();
  }, [authStatus, authUser?.id]);

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser?.id || !supabase) {
      setFriendNotifications([]);
      setNotificationState('loading');
      return;
    }
    const client = supabase;
    const userId = authUser.id;
    void refreshFriendNotifications();
    const channel = client.channel(`friend-notifications:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_notifications', filter: `recipient_user_id=eq.${userId}` }, () => {
        void refreshFriendNotifications();
        void loadSocialData(client).then((data) => {
          if (activeNotificationUser.current === userId) setSocialData(data);
        }).catch(() => undefined);
      })
      .subscribe();
    const poll = setInterval(() => {
      if (AppState.currentState === 'active') void refreshFriendNotifications();
    }, 30000);
    const received = Notifications.addNotificationReceivedListener(() => { void refreshFriendNotifications(); });
    return () => {
      clearInterval(poll);
      received.remove();
      void client.removeChannel(channel);
    };
  }, [authStatus, authUser?.id]);

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser?.id || !supabase) {
      setGroupNotifications([]);
      setGroupNotificationState('loading');
      return;
    }
    const client = supabase;
    const userId = authUser.id;
    const unsubscribe = subscribeGroupNotifications(client, userId, (rows) => {
      if (activeNotificationUser.current !== userId) return;
      const locallyRead = readNotificationIdsByUser.current.get(userId);
      const optimisticReadAt = optimisticGroupReadAtByUser.current.get(userId);
      setGroupNotifications(rows.map((row) => locallyRead?.has(`group:${row.id}`) && !row.readAt
        ? { ...row, readAt: optimisticReadAt?.get(row.id) ?? new Date().toISOString() }
        : row));
      setGroupNotificationState('ready');
    }, () => {
      if (activeNotificationUser.current === userId) setGroupNotificationState('error');
    });
    return unsubscribe;
  }, [authStatus, authUser?.id]);

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser?.id || !supabase) return;
    const client = supabase;
    const userId = authUser.id;
    let active = true;
    const isCurrent = () => active && !signingOut.current && activeNotificationUser.current === userId;
    void clearStalePushToken(client, userId, isCurrent).catch(() => {
      if (isCurrent()) setPushMessage('이전 계정의 기기 알림을 해제하지 못했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.');
    });
    return () => { active = false; };
  }, [authStatus, authUser?.id, pushRefreshIndex]);

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser?.id || socialProfile?.user_id !== authUser.id || !socialProfile.nickname || !supabase) return;
    const client = supabase;
    const userId = authUser.id;
    const enabled = socialProfile.notifications_enabled;
    let active = true;
    const isCurrent = () => active && !signingOut.current && activeNotificationUser.current === userId;
    void (async () => {
      try {
        if (enabled) {
          const nativeToken = rotatedPushToken.current;
          rotatedPushToken.current = undefined;
          const result = await registerPushToken(client, userId, isCurrent, nativeToken);
          if (!isCurrent() || result === 'cancelled') return;
          // Unsupported runtimes have no device permission to enable.
          setPushMessage(result === 'permission-denied'
            ? '기기 알림 권한이 꺼져 있어요. 기기 설정에서 허용할 수 있어요.'
            : '');
        } else {
          await unregisterPushToken(client, userId, isCurrent);
          if (isCurrent()) setPushMessage('');
        }
      } catch {
        if (isCurrent()) setPushMessage(enabled ? '기기 푸시 알림을 연결하지 못했어요. 앱을 다시 열면 재시도해요.' : '기기 알림 해제를 완료하지 못했어요. 앱을 다시 열면 재시도해요.');
      }
    })();
    return () => { active = false; };
  }, [authStatus, authUser?.id, socialProfile?.user_id, socialProfile?.nickname, socialProfile?.notifications_enabled, pushRefreshIndex]);

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser?.id || socialProfile?.user_id !== authUser.id || !socialProfile.notifications_enabled) return;
    const unsubscribe = subscribePushTokenChanges((token) => {
      rotatedPushToken.current = token;
      setPushRefreshIndex((current) => current + 1);
    });
    return () => {
      unsubscribe();
      rotatedPushToken.current = undefined;
    };
  }, [authStatus, authUser?.id, socialProfile?.user_id, socialProfile?.notifications_enabled]);

  useEffect(() => {
    if (screen === 'friends' && authStatus === 'signed-in' && authUser?.id && supabase) {
      const requestedUserId = authUser.id;
      void loadSocialData(supabase).then((data) => {
        if (activeNotificationUser.current === requestedUserId) setSocialData(data);
      }).catch(() => {
        if (activeNotificationUser.current === requestedUserId) setFriendMessage('친구 목록을 새로고침하지 못했어요.');
      });
    }
  }, [screen, authStatus, authUser?.id]);

  useEffect(() => {
    if (screen !== 'friends' || !friendSearchVisible) return;
    const timer = setTimeout(() => friendCodeInput.current?.focus(), 120);
    return () => clearTimeout(timer);
  }, [screen, friendSearchVisible]);

  useEffect(() => {
    let active = true;
    const userId = authStatus === 'signed-in' ? authUser?.id : null;
    setProfilePhotoUri(null);
    if (!userId) return () => { active = false; };
    Storage.getItem(profilePhotoStorageKey(userId)).then((uri) => {
      if (active) setProfilePhotoUri(uri);
    }).catch(() => {
      if (active) setProfilePhotoUri(null);
    });
    return () => { active = false; };
  }, [authStatus, authUser?.id]);

  useEffect(() => {
    const userId = authStatus === 'signed-in' ? authUser?.id ?? null : null;

    setGroups([]);
    expenseDraftAction.current = null;
    setExpenseDraftBusy(false);
    setEditingExpenseDraftId(null);
    setRemoteMemberStatuses({});
    setRemoteMemberAccounts({});
    setRemoteGroupDbIds({});
    setRemoteGroupSnapshotState('loading');
    setDeletedGroupIds([]);
    setStorageError(null);
    setStorageUserId(null);
    setStorageState('loading');

    if (!userId) return;

    const request = new AuthAttempt();
    let active = true;
    const store = createAccountGroupStore(userId);
    void request.wait(() => Promise.all([store.loadAll(), store.loadDeletedGroupIds()]))
      .then(([savedGroups, savedDeletedGroupIds]) => {
        if (!active || activeNotificationUser.current !== userId) return;
        setDeletedGroupIds(savedDeletedGroupIds);
        const deletedIds = new Set(savedDeletedGroupIds);
        const legacyCache = new Directory(Paths.cache, 'moyeogo-trip-photos').uri;
        const accountCache = new Directory(Paths.cache, 'moyeogo-trip-photos', 'accounts', userId).uri;
        setGroups(savedGroups.filter((item) => !deletedIds.has(item.id)).map(separateCachedSharedGroupExpenses).map((item) => ({
          ...item,
          trips: item.trips.map((candidate) => ({
            ...candidate,
            photos: candidate.photos?.map((photo) => photo.uri.startsWith(legacyCache) &&
              (!photo.uri.startsWith(accountCache) || !new File(photo.uri).exists) ? { ...photo, uri: '' } : photo),
          })),
        })));
        setStorageUserId(userId);
        setStorageState('ready');
      })
      .catch((error) => {
        if (!active || activeNotificationUser.current !== userId) return;
        setStorageError(error instanceof AuthTimeoutError
          ? '이 기기에 저장된 여행 기록을 읽는 시간이 초과됐어요. 다시 시도해 주세요.'
          : '이 기기에 저장된 여행 기록을 읽지 못했어요. 다시 시도해 주세요.');
        setStorageState('error');
      });
    return () => { active = false; request.cancel(); };
  }, [authStatus, authUser?.id, storageLoadAttempt]);

  useEffect(() => {
    const userId = authStatus === 'signed-in' ? authUser?.id ?? null : null;
    if (!userId || !supabase || storageState !== 'ready' || storageUserId !== userId) {
      setGroupInvitations([]);
      setGroupInvitationState('loading');
      return;
    }
    void refreshRemoteGroupData(userId);
    const unsubscribe = subscribeRemoteGroups(supabase, () => {
      if (activeNotificationUser.current !== userId) return;
      void refreshRemoteGroupData(userId);
      void refreshGroupNotifications();
    }, () => setRemoteGroupSnapshotState('error'));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshRemoteGroupData(userId);
        void refreshGroupNotifications();
      }
    });
    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, [authStatus, authUser?.id, storageState, storageUserId]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const scheduleNextSeoulDay = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setTripDateNow(new Date());
        scheduleNextSeoulDay();
      }, Math.min(msUntilNextLocalDay(new Date()), getMillisecondsUntilNextSeoulDay(new Date())) + 25);
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setTripDateNow(new Date());
        scheduleNextSeoulDay();
      }
    });
    scheduleNextSeoulDay();
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const userId = authStatus === 'signed-in' ? authUser?.id ?? null : null;
    if (storageState !== 'ready' || !userId || storageUserId !== userId) return;
    let active = true;
    createAccountGroupStore(userId).saveAll(groups)
      .then(() => { if (active) setStorageError(null); })
      .catch(() => {
        if (active) setStorageError('기기에 저장하지 못했어요. 앱을 닫기 전에 저장 상태를 확인해 주세요.');
      });
    return () => { active = false; };
  }, [authStatus, authUser?.id, groups, storageState, storageUserId]);

  useEffect(() => {
    const userId = authStatus === 'signed-in' ? authUser?.id ?? null : null;
    if (!userId || storageState !== 'ready' || storageUserId !== userId) return;
    createAccountGroupStore(userId).saveDeletedGroupIds(deletedGroupIds).catch(() => {
      setStorageError('삭제한 모임 목록을 저장하지 못했어요. 다시 시도해 주세요.');
    });
  }, [authStatus, authUser?.id, deletedGroupIds, storageState, storageUserId]);

  useEffect(() => {
    if (!authVerificationPending || authOtpExpiresAt === null) return;
    const updateCountdowns = () => {
      setAuthOtpSecondsRemaining(Math.max(0, Math.ceil((authOtpExpiresAt - Date.now()) / 1000)));
      setAuthResendSecondsRemaining(authResendAvailableAt === null
        ? 0
        : Math.max(0, Math.ceil((authResendAvailableAt - Date.now()) / 1000)));
    };
    updateCountdowns();
    const timer = setInterval(updateCountdowns, 1000);
    return () => clearInterval(timer);
  }, [authVerificationPending, authOtpExpiresAt, authResendAvailableAt]);

  useEffect(() => {
    if (passwordResetStep === null || passwordResetStep === 'new-password' || resetCodeExpiresAt === null) return;
    const updateCountdowns = () => {
      setResetCodeSecondsRemaining(Math.max(0, Math.ceil((resetCodeExpiresAt - Date.now()) / 1000)));
      setResetResendSecondsRemaining(resetResendAvailableAt === null
        ? 0
        : Math.max(0, Math.ceil((resetResendAvailableAt - Date.now()) / 1000)));
    };
    updateCountdowns();
    const timer = setInterval(updateCountdowns, 1000);
    return () => clearInterval(timer);
  }, [passwordResetStep, resetCodeExpiresAt, resetResendAvailableAt]);

  const scrollFocusedInputIntoView = (input: TextInputInstance | null) => {
    if (!input) return;
    setTimeout(() => {
      contentScroll.current?.scrollResponderScrollNativeHandleToKeyboard(input, 112, true);
    }, 120);
  };

  const retryStorageLoad = () => {
    setStorageError(null);
    setStorageState('loading');
    setStorageLoadAttempt((attempt) => attempt + 1);
  };

  const group = groups.find((item) => item.id === selectedGroupId);
  const trip = group?.trips.find((item) => item.id === selectedTripId);

  const sendSettlementRequest = async (transfers: Array<{ fromMemberId: string; toMemberId: string; amount: number }>, baseline: SettlementPrecheckBaseline) => {
    if (!group || !trip || !supabase || !remoteGroupDbIds[group.id]) return;
    const sync = settlementRequestSync.current;
    const finish = sync?.isCurrent() ? sync.beginMutation() : null;
    if (!sync || !finish) return;
    if (settlementPrecheckInFlight.current) { finish(); return; }
    settlementPrecheckInFlight.current = true;
    setSettlementChecking('sendRequest');
    let precheckDone = false;
    let sentInputVersion: number | undefined;
    try {
      const outcome = await runSettlementPrecheck(group.id, trip.id, remoteGroupDbIds[group.id], baseline, sync.isCurrent);
      settlementPrecheckInFlight.current = false;
      setSettlementChecking(null);
      precheckDone = true;
      if (outcome?.status !== 'proceed' || !sync.isCurrent()) return;
      setSettlementRequestBusy(true);
      // 261222_49: 방금 서버에서 확인한 입력 버전을 쓴다(첫 시도가 옛 버전으로 실패하지 않게)
      const inputVersion = outcome.snapshot.inputVersion;
      sentInputVersion = inputVersion;
      const request = await requestRemoteSettlement(supabase, remoteGroupDbIds[group.id], trip.id, inputVersion, transfers);
      if (!sync.isCurrent()) return;
      setSettlementRequest(request);
      setSettlementRequestLoadFailed(false);
      Alert.alert('정산 요청을 보냈어요', '송금해야 하는 멤버가 각 송금을 완료로 확인하면 정산이 완료됩니다.');
    } catch (error) {
      if (!sync.isCurrent()) return;
      // 261222_50: 응답만 끊겼을 수 있으면(연결 오류) 다시 불러와 요청이 서버에 있는지 확인. 자동 재요청 없음
      const client = supabase;
      const reload = async () => {
        const [existingRequest, snapshot] = await Promise.all([
          loadRemoteSettlementRequest(client, remoteGroupDbIds[group.id], trip.id),
          loadRemoteTripSync(client, remoteGroupDbIds[group.id], trip.id),
        ]);
        if (!sync.isCurrent()) return existingRequest;
        await applyTripSyncSnapshot(snapshot, group.id, trip.id, remoteGroupDbIds[group.id]);
        if (sync.isCurrent() && authUser?.id) void refreshRemoteGroupData(authUser.id);
        return existingRequest;
      };
      const resolution = sentInputVersion === undefined
        // 261222_51: 이 다시 불러오기에도 시간 제한(넘으면 불러오지 못한 것과 같게)
        ? await settleWithin(reload()).then((settled) => ({ status: 'failed' as const, reloaded: settled.status === 'done' ? settled.value : undefined }))
        : await resolveSettlementRpcFailure({
          error, reload, isCurrent: sync.isCurrent,
          isApplied: (existingRequest) => isSettlementRequestApplied(existingRequest, sentInputVersion!),
        });
      if (!sync.isCurrent() || resolution.status === 'stale') return;
      if (resolution.status === 'applied') {
        setSettlementRequest(resolution.reloaded);
        setSettlementRequestLoadFailed(false);
        Alert.alert('정산 요청을 보냈어요', '송금해야 하는 멤버가 각 송금을 완료로 확인하면 정산이 완료됩니다.');
        return;
      }
      if (resolution.status === 'unconfirmed') {
        const { title, body } = settlementPrecheckNoticeMessage({ kind: 'unconfirmed' });
        Alert.alert(title, body);
        return;
      }
      if (resolution.reloaded) {
        setSettlementRequest(resolution.reloaded);
        setSettlementRequestLoadFailed(false);
        Alert.alert('기존 정산 요청을 불러왔어요', '이미 진행 중인 정산 요청과 확인 상태를 이어서 표시합니다.');
        return;
      }
      Alert.alert('정산 요청 실패', tripSyncFailureMessage(error, '서버에 정산 요청을 저장하지 못했습니다.'));
    } finally {
      if (!precheckDone) { settlementPrecheckInFlight.current = false; setSettlementChecking(null); }
      if (sync.isCurrent()) setSettlementRequestBusy(false);
      finish();
    }
  };

  const confirmSettlementTransfer = async (index: number) => {
    if (!group || !trip || !supabase || !remoteGroupDbIds[group.id]) return;
    const sync = settlementRequestSync.current;
    const finish = sync?.isCurrent() ? sync.beginMutation() : null;
    if (!sync || !finish) return;
    setSettlementRequestBusy(true);
    try {
      if (!settlementRequest) throw new Error('진행 중인 정산 요청이 없습니다.');
      const request = await completeRemoteSettlementTransfer(supabase, remoteGroupDbIds[group.id], trip.id, index, settlementRequest.inputVersion);
      if (sync.isCurrent()) {
        setSettlementRequest(request);
        setSettlementRequestLoadFailed(false);
      }
    } catch (error) {
      if (!sync.isCurrent()) return;
      try {
        const [request, snapshot] = await Promise.all([
          loadRemoteSettlementRequest(supabase, remoteGroupDbIds[group.id], trip.id),
          loadRemoteTripSync(supabase, remoteGroupDbIds[group.id], trip.id),
        ]);
        if (!sync.isCurrent()) return;
        setSettlementRequest(request);
        setSettlementRequestLoadFailed(false);
        await applyTripSyncSnapshot(snapshot, group.id, trip.id, remoteGroupDbIds[group.id]);
      } catch {
        if (sync.isCurrent()) {
          setSettlementRequest(null);
          setSettlementRequestLoadFailed(true);
        }
      }
      if (sync.isCurrent()) Alert.alert('송금 확인 실패', tripSyncFailureMessage(error, '송금 완료 상태를 저장하지 못했습니다.'));
      return;
    } finally {
      if (sync.isCurrent()) setSettlementRequestBusy(false);
      finish();
    }
    if (!sync.isCurrent()) return;
    try {
      const snapshot = await loadRemoteTripSync(supabase, remoteGroupDbIds[group.id], trip.id);
      if (sync.isCurrent()) await applyTripSyncSnapshot(snapshot, group.id, trip.id, remoteGroupDbIds[group.id]);
    } catch {
      if (sync.isCurrent()) Alert.alert('정산 상태 새로고침 실패', '송금 확인은 서버에 저장됐지만 여행 완료 상태를 새로고침하지 못했습니다. 잠시 후 자동으로 다시 확인합니다.');
    }
  };
  const setTripSyncOutcomeFor = (groupId: string, tripId: string, outcome: typeof tripSyncOutcome, commandId?: string) => {
    setTripSyncOutcomeTripKey(`${groupId}:${tripId}`);
    setTripSyncOutcome(outcome);
    setTripSyncOutcomeCommandId(commandId ?? null);
  };
  const setTripSyncMessage = (message: string) => {
    setTripSyncMessageTripKey(group && trip ? `${group.id}:${trip.id}` : null);
    setTripSyncMessageState(message);
  };
  const setTripSyncLoadingFor = (groupId: string, tripId: string, loading: boolean) => {
    setTripSyncLoadingTripKey(`${groupId}:${tripId}`);
    setTripSyncLoading(loading);
  };
  const persistTripCommandSnapshot = async (update: (current: Group[]) => Group[]) => {
    const userId = authStatus === 'signed-in' ? authUser?.id : undefined;
    if (!userId || storageState !== 'ready' || storageUserId !== userId) {
      throw new Error('Local trip data is not ready to save.');
    }
    await createAccountGroupStore(userId).saveAll(update(latestPhotoGroups.current));
    if (activeNotificationUser.current !== userId || photoAccountEpoch.current !== photoAccountEpochAtRender) {
      throw new Error('The signed-in account changed while saving trip data.');
    }
    setGroups(update);
  };
  useEffect(() => {
    setTripSyncMessage('');
    setTripSyncMessageTripKey(null);
    setTripSyncLoading(false);
    setTripSyncLoadingTripKey(null);
    setTripSyncOutcome(null);
    setTripSyncOutcomeTripKey(null);
    setTripSyncOutcomeCommandId(null);
  }, [screen, selectedGroupId, selectedTripId]);
  const tripTotal = trip?.expenses.reduce((sum, expense) => sum + expense.amount, 0) ?? 0;
  const treasurer = group?.members.find((member) => member.id === trip?.treasurerId);
  const ownerNickname = socialProfile?.nickname ?? getAccountNickname(authUser);
  const currentMemberId = group && authUser?.id
    ? Object.entries(remoteMemberAccounts[group.id] ?? {}).find(([, userId]) => userId === authUser.id)?.[0]
    : undefined;
  const ownerMemberId = group?.ownerMemberId ?? group?.members[0]?.id;
  const isGroupOwner = Boolean(group && ownerMemberId && authUser?.id && remoteMemberAccounts[group.id]?.[ownerMemberId] === authUser.id);
  const editableMembers = editMembers.filter(({ id }) => id !== ownerMemberId);
  const isAccountMember = Boolean(currentMemberId && remoteMemberStatuses[group?.id ?? '']?.[currentMemberId] === 'active');
  const selectedGroupDbId = group ? remoteGroupDbIds[group.id] : undefined;
  const isSharedExpenseGroup = Boolean(group && (selectedGroupDbId !== undefined || isKnownSharedGroup(group)));
  // 261223_59d 구성안 6절: 모임 상세 날짜 권한 — 공유 모임 + 내가 모임장일 때만 읽는다(옛 서버면 'unsupported' → 숨김)
  const photoDateEditors = usePhotoDateEditors(supabase, selectedGroupDbId,
    Boolean(screen === 'group' && authUser && selectedGroupDbId && isGroupOwner), `${authUser?.id ?? ''}:${selectedGroupDbId ?? ''}`);
  const [photoDateEditorMemberId, setPhotoDateEditorMemberId] = useState<string | null>(null);
  // 261224_62 규격 8-7: 모임 상세 얼굴 줄을 누르면 여는 멤버 시트
  const [memberSheetOpen, setMemberSheetOpen] = useState(false);
  const creationUserId = authStatus === 'signed-in' ? authUser?.id : undefined;
  const groupCreationScope = screen === 'create-group' && creationUserId
    ? JSON.stringify([creationUserId, groupName, ownerNickname, memberNames, memberNames.map((name) =>
      Object.hasOwn(groupMemberAccounts, name) ? groupMemberAccounts[name] : null)]) : null;
  const tripCreationScope = screen === 'create-trip' && creationUserId && selectedGroupDbId
    ? JSON.stringify([creationUserId, selectedGroupId, selectedGroupDbId, tripName, destination, detailAddress,
      tripStartDate, tripEndDate, treasurerId]) : null;
  useLayoutEffect(() => {
    groupCreation.setScope(groupCreationScope);
    return () => groupCreation.setScope(null);
  }, [groupCreation, groupCreationScope]);
  useLayoutEffect(() => {
    tripCreation.setScope(tripCreationScope);
    return () => tripCreation.setScope(null);
  }, [tripCreation, tripCreationScope]);
  const canEditGroup = selectedGroupDbId === undefined
    ? Boolean(authUser && remoteGroupListUser.current === authUser.id) : Boolean(selectedGroupDbId && isGroupOwner);
  const editingExpense = screen === 'edit-expense' ? trip?.expenses.find((expense) => expense.id === editingExpenseId) : undefined;
  // 261222_51: 초안 검토 중이면 초안에 든 사람(모임에서 나갔어도)의 칩을 보여 해제할 수 있게 한다
  const editingDraftExpense = screen === 'add-expense' && editingExpenseDraftId
    ? trip?.expenseDrafts?.find(({ expense }) => expense.id === editingExpenseDraftId)?.expense : undefined;
  const expenseMemberChoices = getExpenseMemberChoices(group?.members ?? [], remoteMemberStatuses[group?.id ?? ''], editingExpense ?? editingDraftExpense);
  const expenseInactiveSelected = group && editingDraftExpense
    ? draftInactiveMembers({ payerId, participantIds }, group.members, remoteMemberStatuses[group.id]) : [];
  const groupActivityKey = group && trip && selectedGroupDbId && authUser?.id
    ? `${group.id}:${selectedGroupDbId}:${trip.id}:${authUser.id}`
    : null;
  useEffect(() => {
    const generation = ++groupActivityGeneration.current;
    let active = true;
    if (screen !== 'trip' || authStatus !== 'signed-in' || !authUser?.id || !supabase || !group || !trip ||
        !selectedGroupDbId || !isAccountMember || remoteGroupSnapshotState !== 'ready') {
      setGroupActivityUi(null);
      return () => { active = false; };
    }
    const requestKey = `${group.id}:${selectedGroupDbId}:${trip.id}:${authUser.id}`;
    setGroupActivityUi({ key: requestKey, status: 'loading', events: [], nextCursor: null, loadingMore: false, moreError: false });
    void listGroupActivity(selectedGroupDbId, { tripId: trip.id, limit: 5 }, supabase).then((page) => {
      if (!active || generation !== groupActivityGeneration.current) return;
      setGroupActivityUi({ key: requestKey, status: 'ready', events: appendGroupActivityPage([], page.events), nextCursor: page.nextCursor, loadingMore: false, moreError: false });
    }).catch((error) => {
      const diagnostic = getGroupActivityRpcDiagnostic(error);
      if (__DEV__ && diagnostic) console.warn('Group activity RPC failed', diagnostic);
      if (!active || generation !== groupActivityGeneration.current) return;
      setGroupActivityUi({ key: requestKey, status: 'error', events: [], nextCursor: null, loadingMore: false, moreError: false });
    });
    return () => { active = false; if (groupActivityGeneration.current === generation) groupActivityGeneration.current += 1; };
  }, [screen, authStatus, authUser?.id, group?.id, trip?.id, selectedGroupDbId, isAccountMember, remoteGroupSnapshotState, groupActivityReload]);
  const loadMoreGroupActivity = async () => {
    const current = groupActivityUi;
    if (!current?.nextCursor || current.status !== 'ready' || current.loadingMore || groupActivityMoreBusy.current ||
        current.key !== groupActivityKey || !group || !trip || !selectedGroupDbId || !supabase ||
        authStatus !== 'signed-in' || !authUser?.id || !isAccountMember || remoteGroupSnapshotState !== 'ready') return;
    const generation = groupActivityGeneration.current; const requestKey = current.key;
    groupActivityMoreBusy.current = true;
    setGroupActivityUi({ ...current, loadingMore: true, moreError: false });
    try {
      const page = await listGroupActivity(selectedGroupDbId, { tripId: trip.id, cursor: current.nextCursor, limit: 5 }, supabase);
      if (generation !== groupActivityGeneration.current) return;
      setGroupActivityUi((latest) => latest?.key !== requestKey ? latest : { ...latest, events: appendGroupActivityPage(latest.events, page.events), nextCursor: page.nextCursor, loadingMore: false, moreError: false });
    } catch (error) {
      const diagnostic = getGroupActivityRpcDiagnostic(error);
      if (__DEV__ && diagnostic) console.warn('Group activity RPC failed', diagnostic);
      if (generation !== groupActivityGeneration.current) return;
      setGroupActivityUi((latest) => latest?.key !== requestKey ? latest : { ...latest, loadingMore: false, moreError: true });
    } finally { groupActivityMoreBusy.current = false; }
  };
  const isActiveRemoteMember = (groupId: string, userId: string) => {
    const memberId = Object.entries(remoteMemberAccounts[groupId] ?? {}).find(([, accountId]) => accountId === userId)?.[0];
    return isRemoteMemberActive(memberId, memberId ? remoteMemberStatuses[groupId]?.[memberId] : undefined);
  };
  const tripStartPrompt = group && trip ? groupNotifications.find((item): item is Extract<RemoteGroupNotification, { type: 'trip_start_prompt' }> => item.type === 'trip_start_prompt' && item.groupId === group.id && item.tripId === trip.id) : undefined;

  const startTripSyncOperation = (key: string) => {
    const operationId = ++tripSyncOperationSequence.current;
    tripSyncOperations.current.set(key, operationId);
    return operationId;
  };

  const finishTripSyncOperation = (key: string, operationId: number) => {
    if (tripSyncOperations.current.get(key) === operationId) tripSyncOperations.current.delete(key);
  };

  // 261222_50: 다시 불러와 반영한 서버 상태를 돌려준다(못 불러왔거나 반영하지 않았으면 undefined). 결과 확인용
  const recoverFailedTripSyncEntity = async (args:
    | { kind: 'expense'; groupId: string; tripId: string; dbId: string; expenseId: string; previous?: Expense; optimistic?: Expense; operationKey: string; operationId: number; revisionAtStart: number }
    | { kind: 'settlement'; groupId: string; tripId: string; dbId: string; previous?: string; optimistic?: string; operationKey: string; operationId: number; revisionAtStart: number },
  ): Promise<RemoteTripSyncSnapshot | undefined> => {
    if (tripSyncOperations.current.get(args.operationKey) !== args.operationId || !supabase) return undefined;
    try {
      const snapshot = await loadRemoteTripSync(supabase, args.dbId, args.tripId);
      const latestRevision = tripSyncRevisions.current.get(`${args.groupId}:${args.tripId}`) ?? -1;
      if (tripSyncOperations.current.get(args.operationKey) !== args.operationId || snapshot.groupRevision < latestRevision) return undefined;
      const tripKey = `${args.groupId}:${args.tripId}`;
      tripSyncRevisions.current.set(tripKey, snapshot.groupRevision);
      await applyTripSyncSnapshot(snapshot, args.groupId, args.tripId, args.dbId);
      return snapshot;
    } catch {
      const tripKey = `${args.groupId}:${args.tripId}`;
      const revisionUnchanged = (tripSyncRevisions.current.get(tripKey) ?? -1) === args.revisionAtStart;
      if (tripSyncOperations.current.get(args.operationKey) !== args.operationId
        || (!revisionUnchanged && (args.kind === 'settlement' || args.optimistic === undefined))) return;
      setGroups((current) => current.map((item) => item.id !== args.groupId ? item : {
        ...item,
        trips: item.trips.map((existingTrip) => existingTrip.id !== args.tripId ? existingTrip : args.kind === 'expense'
          ? rollbackExpenseOperation(existingTrip, args.expenseId, args.previous, args.optimistic)
          : rollbackSettlementOperation(existingTrip, args.previous, args.optimistic)),
      }));
    }
  };

  const applyTripSyncSnapshot = async (snapshot: RemoteTripSyncSnapshot, groupId: string, tripId: string, dbId: string) => {
    const userId = authUser?.id;
    const isCurrent = () => Boolean(userId && activeNotificationUser.current === userId &&
      photoAccountEpoch.current === photoAccountEpochAtRender && photoGroupAccess.current.has(dbId));
    if (!userId || !isCurrent()) return;
    const key = `${groupId}:${tripId}`;
    if (snapshot.groupRevision < (tripSyncRevisions.current.get(key) ?? -1)) return;
    tripSyncRevisions.current.set(key, snapshot.groupRevision);
    tripSyncVersions.current.set(key, { coverVersion: snapshot.coverVersion, settlementVersion: snapshot.settlementVersion, inputVersion: snapshot.inputVersion });
    const livePhotos = new Map(snapshot.photos.map((photo) => [photo.id, photo.version]));
    observedTripPhotos.current.set(key, livePhotos);
    const previous = latestPhotoGroups.current.find((item) => item.id === groupId)?.trips.find((item) => item.id === tripId);
    const cache = new Directory(Paths.cache, 'moyeogo-trip-photos', 'accounts', userId, dbId, tripId);
    const documents = new Directory(Paths.document, 'moyeogo-trip-photos', 'accounts', userId, groupId, tripId);
    const validUris = new Map<string, string>();
    for (const photo of previous?.photos ?? []) {
      if (!photo.storageKey || !photo.uri) continue;
      const file = new File(photo.uri);
      const current = snapshot.photos.find((item) => item.id === photo.id);
      if (current && isSameSharedPhoto(photo, current) && file.exists) validUris.set(photo.id, photo.uri);
      else if (file.exists && (photo.uri.startsWith(cache.uri) || photo.uri.startsWith(documents.uri))) {
        try { file.delete(); } catch { /* The snapshot still removes the obsolete reference. */ }
      }
    }
    // 261223_60b-5: 기록 이전 뒤 못 보낸 한마디·날짜 중 이 여행 것 → 새 사진의 저장 대기로 옮기고 이전 작업에서 뺀다
    const migration = legacyMigrationRef.current;
    const migrationJob = migration && migration !== 'error' && migration.job?.userId === userId ? migration.job : null;
    const snapshotPhotoIds = new Set(snapshot.photos.map((photo) => photo.id));
    const migratedNotes = (migrationJob?.unsentPhotoNotes ?? []).filter((entry) => entry.groupDbId === dbId && entry.tripId === tripId && snapshotPhotoIds.has(entry.photoId));
    // 사진에 이미 다른 저장 대기가 있어 겹치는 칸은 옮기지 않고 이전 작업에 남긴다(그 대기가 끝난 뒤 다음 스냅샷 때 옮김)
    const migratedPlan = migratedNotes.length && previous
      ? attachMigratedPhotoNotes(mergeRemoteTripSyncSnapshot(previous, snapshot).photos ?? [], migratedNotes, dbId, tripId)
      : null;
    setGroups((current) => current.map((item) => item.id !== groupId ? item : {
      ...item,
      trips: item.trips.map((existingTrip) => existingTrip.id !== tripId
        ? existingTrip
        : (() => {
          const merged = mergeRemoteTripSyncSnapshot(existingTrip, snapshot);
          const photos = merged.photos?.map((photo) => photo.storageKey
            ? { ...photo, uri: validUris.get(photo.id) ?? (photo.uri && new File(photo.uri).exists ? photo.uri : '') }
            : photo);
          return { ...merged, photos: photos && migratedPlan?.attached ? attachMigratedPhotoNotes(photos, migratedNotes, dbId, tripId).photos : photos };
        })()),
    }));
    if (migrationJob && migratedPlan?.attached && migration && migration !== 'error') {
      const rest = [...(migrationJob.unsentPhotoNotes ?? []).filter((entry) => !migratedNotes.includes(entry)), ...migratedPlan.rest];
      const nextJob: LocalMigrationJob = { ...migrationJob, unsentPhotoNotes: rest.length ? rest : undefined };
      setLegacyMigration({ groups: migration.groups, job: nextJob });
      legacyMigrationRef.current = { groups: migration.groups, job: nextJob };
      void saveLocalMigrationJob(nextJob).catch(() => undefined);
      setMigratedNotesTick((tick) => tick + 1);
    }
    setTripSyncMessage('');

    const client = supabase;
    if (!client) return;
    let failed = false;
    for (const photo of snapshot.photos) {
      if (validUris.has(photo.id) || !isCurrent()) continue;
      const requestKey = `${photoAccountEpochAtRender}:${photo.storageKey}:${photo.version}`;
      if (photoDownloads.current.has(requestKey)) continue;
      photoDownloads.current.add(requestKey);
      try {
        const extension = photo.mimeType === 'image/png' ? 'png' : photo.mimeType === 'image/webp' ? 'webp'
          : photo.mimeType === 'image/heic' ? 'heic' : photo.mimeType === 'image/heif' ? 'heif' : 'jpg';
        const file = new File(cache, `${photo.id}-${photo.version}.${extension}`);
        if (!file.exists) {
          const bytes = await downloadRemoteTripPhoto(client, photo.storageKey);
          if (!isCurrent() || observedTripPhotos.current.get(key)?.get(photo.id) !== photo.version) continue;
          cache.create({ intermediates: true, idempotent: true });
          try { file.writeSync(bytes); } catch (error) {
            if (file.exists) file.delete();
            throw error;
          }
        }
        setGroups((current) => current.map((item) => item.id !== groupId ? item : {
          ...item,
          trips: item.trips.map((existingTrip) => existingTrip.id !== tripId ? existingTrip : {
            ...existingTrip,
            photos: (existingTrip.photos ?? []).map((existingPhoto) => existingPhoto.id === photo.id
              && existingPhoto.version === photo.version && !existingPhoto.uri ? { ...existingPhoto, uri: file.uri } : existingPhoto),
          }),
        }));
      } catch {
        failed = true;
      } finally {
        photoDownloads.current.delete(requestKey);
      }
    }
    if (failed && isCurrent() && observedTripPhotos.current.get(key) === livePhotos) {
      setTripSyncMessage('공유 사진을 이 기기에 내려받지 못했어요. 다시 동기화를 눌러 주세요.');
    }
  };

  // 261222_48→49: 공유 여행 정산 요청·완료 직전 서버 재조회. 순서·비교·시간 제한은 runSettlementPrecheckFlow
  // (src/domain/settlementPrecheckFlow.ts). 기준 = 누른 순간 화면. 다르면 금액만 바로 반영(사진은 뒤에서) + 안내 후 멈춤. 서버 쓰기 없음.
  const runSettlementPrecheck = async (groupId: string, tripId: string, dbId: string, baseline: SettlementPrecheckBaseline, isCurrent: () => boolean) => {
    const client = supabase;
    if (!client) return null;
    const tripPrefix = `${groupId}:${tripId}:`;
    const currentTripDrafts = () => latestPhotoGroups.current.find(({ id }) => id === groupId)?.trips.find(({ id }) => id === tripId)?.expenseDrafts;
    return runSettlementPrecheckFlow({
      baseline,
      // 261222_50: 저장 중 → 새 지출 초안 저장·제출 중 → 못 보낸 초안 순. 초안은 정산 합계에서 빠지므로 멈춘다
      hasPendingOps: () => {
        if ([...tripSyncOperations.current.keys()].some((key) => key.startsWith(tripPrefix))) return 'saving';
        if (expenseDraftAction.current && expenseDraftActionTripKey.current === `${groupId}:${tripId}`) return 'expense-busy';
        return classifySettlementDrafts(currentTripDrafts()).status === 'block' ? 'drafts' : null;
      },
      // 261222_50 (나): "서버 반영 미확인" 초안은 막지 않고 개수 알린 뒤 취소/계속
      unconfirmedDraftCount: () => {
        const check = classifySettlementDrafts(currentTripDrafts());
        return check.status === 'warn' ? check.count : 0;
      },
      confirmUnconfirmedDrafts: (count) => new Promise<boolean>((resolve) => {
        const { title, body } = unconfirmedDraftsConfirmMessage(count);
        Alert.alert(title, body, [
          { text: '취소', style: 'cancel', onPress: () => resolve(false) },
          { text: '계속', onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) });
      }),
      load: () => loadRemoteTripSync(client, dbId, tripId),
      isCurrent,
      apply: (snapshot) => applyTripSyncSnapshot(snapshot, groupId, tripId, dbId),
      notify: (notice) => {
        // 261222_51: 초안 때문에 막히면 그 초안 이름과 바로 가는 버튼(초안 검토 / 다시 제출)
        const target = notice.kind === 'pending' && notice.pending === 'drafts' ? settlementDraftBlockTarget(currentTripDrafts()) : null;
        if (target) {
          const { title, body, actionLabel } = settlementDraftBlockMessage(target);
          Alert.alert(title, body, [
            { text: '닫기', style: 'cancel' },
            { text: actionLabel, onPress: () => openSettlementBlockingDraft(groupId, tripId, target.expenseId, target.action) },
          ]);
          return;
        }
        const { title, body } = settlementPrecheckNoticeMessage(notice);
        Alert.alert(title, body);
      },
    });
  };

  useLayoutEffect(() => {
    const client = supabase;
    const userId = authStatus === 'signed-in' ? authUser?.id : undefined;
    const groupId = group?.id;
    const tripId = trip?.id;
    const dbId = selectedGroupDbId;
    const shouldSubscribe = screen === 'settlement' && Boolean(client && userId && groupId && tripId && dbId && isAccountMember);
    setSettlementRequest(null);
    setSettlementRequestBusy(false);
    setSettlementRequestLoading(shouldSubscribe);
    setSettlementRequestLoadFailed(false);
    if (!shouldSubscribe || !client || !userId || !groupId || !tripId || !dbId) return;

    let active = true;
    let foreground = AppState.currentState == null || AppState.currentState === 'active';
    let checkingTrip = false;
    const isCurrent = () => active && activeNotificationUser.current === userId && photoAccountEpoch.current === photoAccountEpochAtRender;
    const canRefresh = () => isCurrent() && foreground;
    const sync = subscribeRemoteSettlementRequest(client, dbId, tripId, userId, (request) => {
      setSettlementRequest(request);
      setSettlementRequestLoading(false);
      setSettlementRequestLoadFailed(false);

      // The pending-request RPC returns null after the final confirmation. Check
      // the trip as well so the completed badge can recover from a missed event.
      const currentTrip = latestPhotoGroups.current.find((item) => item.id === groupId)?.trips.find((item) => item.id === tripId);
      if (checkingTrip || !currentTrip) return;
      const tripKey = `${groupId}:${tripId}`;
      const knownInputVersion = tripSyncVersions.current.get(tripKey)?.inputVersion;
      const shouldCheckTrip = request
        ? Boolean(currentTrip.settledAt) || request.inputVersion !== knownInputVersion
        : !currentTrip.settledAt;
      if (!shouldCheckTrip) return;
      checkingTrip = true;
      void loadRemoteTripSync(client, dbId, tripId)
        .then((snapshot) => {
          const revision = tripSyncRevisions.current.get(tripKey) ?? -1;
          const inputVersion = tripSyncVersions.current.get(tripKey)?.inputVersion ?? -1;
          if (canRefresh() && (snapshot.groupRevision > revision ||
            (snapshot.groupRevision === revision && snapshot.inputVersion > inputVersion))) {
            return applyTripSyncSnapshot(snapshot, groupId, tripId, dbId);
          }
        })
        .catch(() => { /* The next refresh can retry the trip snapshot. */ })
        .finally(() => { checkingTrip = false; });
    }, (error) => {
      if (error instanceof RemoteTripSyncError && error.code === 'trip_not_found_or_forbidden') setSettlementRequest(null);
      setSettlementRequestLoading(false);
      setSettlementRequestLoadFailed(true);
    }, canRefresh);
    settlementRequestSync.current = { isCurrent, beginMutation: sync.beginMutation };
    const appState = AppState.addEventListener('change', (state) => {
      foreground = state === 'active';
      if (foreground) void sync.refresh();
    });
    return () => {
      active = false;
      settlementRequestSync.current = null;
      appState.remove();
      sync.unsubscribe();
    };
  }, [screen, authStatus, authUser?.id, group?.id, trip?.id, selectedGroupDbId, isAccountMember, photoAccountEpochAtRender]);

  useEffect(() => {
    const client = supabase;
    const groupId = group?.id;
    const tripId = trip?.id;
    const dbId = groupId ? remoteGroupDbIds[groupId] : undefined;
    if (authStatus !== 'signed-in' || !authUser?.id || !client || !groupId || !tripId || !dbId || !isAccountMember) {
      setTripSyncLoading(false);
      setTripSyncLoadingTripKey(null);
      setTripSyncMessage('');
      return;
    }
    let active = true;
    setTripSyncLoadingFor(groupId, tripId, true);
    setTripSyncMessage('공유 여행 정보를 불러오는 중…');
    const onSnapshot = (snapshot: RemoteTripSyncSnapshot) => {
      if (!active) return;
      setTripSyncLoadingFor(groupId, tripId, false);
      void applyTripSyncSnapshot(snapshot, groupId, tripId, dbId);
    };
    const unsubscribe = subscribeRemoteTripSync(client, dbId, tripId, onSnapshot, (error) => {
      if (!active) return;
      setTripSyncLoadingFor(groupId, tripId, false);
      setTripSyncMessage(tripSyncFailureMessage(error, '다른 기기와 동기화하지 못했어요.'));
      if (error instanceof RemoteTripSyncError && error.code === 'trip_not_found_or_forbidden') {
        void refreshRemoteGroupData(authUser.id);
      }
    });
    // 261222_48: 앱이 앞으로 오면 열린 공유 여행을 다시 불러온다. 입력 중·서버로 보내는 중이면 건너뜀(불러온 뒤에도 다시 확인)
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !active || !canRefetchTripOnForeground.current(groupId, tripId)) return;
      void loadRemoteTripSync(client, dbId, tripId)
        .then((snapshot) => {
          if (active && canRefetchTripOnForeground.current(groupId, tripId)) return applyTripSyncSnapshot(snapshot, groupId, tripId, dbId);
        })
        .catch(() => { /* 다음 동기화 이벤트·다시 동기화에서 다시 시도 */ });
    });
    return () => { active = false; appState.remove(); unsubscribe(); };
  }, [authStatus, authUser?.id, group?.id, trip?.id, remoteGroupDbIds[group?.id ?? ''], isAccountMember]);
  // 261222_48: 앞으로 올 때 재조회 조건 = 여행·정산 화면을 보고만 있음(지출·여행 입력 화면 아님), 저장 중 아님,
  // 이 여행의 임시 지출(서버 미전송) 없음, 서버로 보내는 중인 지출·정산·사진 작업 없음
  canRefetchTripOnForeground.current = (groupId, tripId) => {
    if (screen !== 'trip' && screen !== 'settlement') return false;
    if (expenseSaving || expenseDraftBusy || tripSaving || settlementRequestBusy || settlementPrecheckInFlight.current) return false;
    if (photoActions.current.size > 0) return false;
    const tripPrefix = `${groupId}:${tripId}:`;
    if ([...tripSyncOperations.current.keys()].some((key) => key.startsWith(tripPrefix))) return false;
    const currentTrip = latestPhotoGroups.current.find((item) => item.id === groupId)?.trips.find((item) => item.id === tripId);
    return Boolean(currentTrip && !currentTrip.expenseDrafts?.length);
  };
  const tripRecords = getTripRecords(groups);
  // 261223 사용자 결정(B안 규격 §10-1): 여행 중인 여행이 있으면 홈 큰 여행 = 그 여행(순서상 첫째). 없으면 지금처럼 첫째
  // 261223_57: 홈의 '여행 중'은 날짜 판정(표시용). 지출 추가 자체의 조건은 여행 상세와 같음(저장 상태와 무관하게 정산 전이면 가능)
  const homeTripStates: HomeTripState[] = tripRecords.map(({ trip: item }) => ({ phase: tripDisplayPhase(item, tripDateNow), settled: Boolean(item.settledAt), expenseCount: item.expenses.length }));
  // 261224 사용자 결정(규격 8-1): 홈 큰 여행 = pickHomeTripIndex(여행 중 → 가장 가까운 예정 → 가장 늦게 끝난 지난 여행 → 날짜 모름).
  // 큰 버튼 규칙은 그대로: homeActions에는 고른 여행 하나만 넘겨, 그 여행이 여행 중일 때만 "지출 추가"가 된다
  const homeTripIndex = pickHomeTripIndex(tripRecords.map(({ trip: item }) => item), tripDateNow);
  const homeTripRecord = homeTripIndex >= 0 ? tripRecords[homeTripIndex] : undefined;
  // 내 여행 목록 = 큰 자리의 여행을 뺀 나머지(목록 순서 그대로) → 같은 여행이 두 번 나오거나 빠지지 않음
  const homeListRecords = tripRecords.filter((_, index) => index !== homeTripIndex);
  const homeTripCoverPhoto = homeTripRecord ? getTripCoverPhoto(homeTripRecord.trip.photos, homeTripRecord.trip.coverPhotoId) : undefined;
  // 화면 전체 배경 사진 (261217_22): 로그인 전 = 없음, 여행 안(여행 상세·정산) = 그 여행 표지, 그 밖 = 홈과 같은 첫 여행 표지.
  // 사진이 없으면 테마 바탕색만 (기본 그림 배경 안 씀)
  const backgroundPhotoUri = chooseGlassBackgroundPhotoUri({
    signedIn: authStatus === 'signed-in',
    insideTrip: screen === 'trip' || screen === 'settlement' || screen === 'trip-bet',
    currentTrip: trip,
    tripsInHomeOrder: tripRecords.map(({ trip: recordTrip }) => recordTrip),
  });
  useGlassBackground(backgroundPhotoUri ? photoBackground(backgroundPhotoUri) : PLAIN_BACKGROUND);
  const geotaggedPhotos = tripRecords.flatMap(({ group: photoGroup, trip: photoTrip }) =>
    (photoTrip.photos ?? [])
      .filter(hasMapCoordinates)
      .map((photo) => ({ group: photoGroup, trip: photoTrip, photo })),
  );
  const mapRegion = getMapPhotoRegion(geotaggedPhotos.map(({ photo }) => photo));
  const tripMapRepresentatives = getTripMapRepresentatives(tripRecords);
  const allExpenseTotal = tripRecords.reduce(
    (sum, record) => sum + record.trip.expenses.reduce((tripSum, expense) => tripSum + expense.amount, 0),
    0,
  );
  const settlementRecords = tripRecords.filter(({ trip: item }) => item.expenses.length > 0);
  const isPrimaryTab = primaryTabs.some((tab) => tab.id === screen);
  // 261222_54a 규격 §7: 폭 680부터 모임 탭 = 왼쪽 모임 목록 + 오른쪽 고른 모임 상세(처음엔 첫 모임). 뒤로 버튼은 숨김
  const [removedMembersOpen, setRemovedMembersOpen] = useState(false);
  const [friendSheet, setFriendSheet] = useState<FriendEntry | null>(null);
  const groupsTwoColumn = windowSize.width >= LAYOUT.twoColumnMinWidth && (screen === 'groups' || screen === 'group') && groups.length > 0;
  useEffect(() => {
    if (!groupsTwoColumn || screen !== 'groups') return;
    const target = groups.some((item) => item.id === selectedGroupId) ? selectedGroupId : groups[0]?.id;
    if (!target) return;
    setSelectedGroupId(target);
    setSelectedTripId(null);
    setScreen('group');
  }, [groupsTwoColumn, screen, groups, selectedGroupId]);
  // 261222_53 B안: 여행 상세는 탭바 대신 아래 버튼 줄(시안 trip .foot) → 탭바 숨김
  // 261224_64 규격 4-6·8-2: 여행 상세에서도 탭바를 보인다(아래 버튼 줄 없음). 숨기는 곳은 만들기·수정·지출 입력·정산 결과·내기뿐
  const shouldShowBottomNavigation = !['create-group', 'edit-group', 'create-trip', 'edit-trip', 'add-expense', 'edit-expense', 'settlement', 'trip-bet'].includes(screen);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // 정산 완료 결과 토스트. 저장이 확정된 뒤(로컬 전용: 기기 저장, 공유: 서버 성공)에만, 실패로 되돌아가면 실패 문구
  const showSettlementStatusToast = (completed: boolean, outcome: 'saved' | 'failed') => {
    const message = settlementStatusToastMessage(completed, outcome);
    if (message) setToastMessage(message);
  };

  const goBack = () => {
    if (shouldIgnoreGroupEditBack(screen, groupEditOperation.current)) return;
    // 261224_62 규격 8-7-1: 홈·여행 탭에서 시작한 새 모임 흐름의 뒤로(휴대폰 뒤로도 같음)
    const flow = newGroupFlow.current;
    if (flow && screen === 'create-group') { newGroupFlow.current = null; setScreen(flow.from); return; }
    if (flow?.stage === 'create-trip' && screen === 'create-trip') {
      flow.stage = 'group';
      setScreen('group');
      setToastMessage('모임은 만들어졌어요. 여행은 나중에 만들어도 돼요');
      return;
    }
    if (flow?.stage === 'group' && screen === 'group') { newGroupFlow.current = null; setScreen(flow.from); return; }
    if (screen === 'group' || screen === 'create-group') setScreen(activeTab);
    else if (screen === 'edit-group') setScreen('group');
    else if (screen === 'create-trip') setScreen(createTripReturnScreen.current);
    else if (screen === 'trip') setScreen('group');
    else if (screen === 'edit-trip') {
      if (editTripBase.current?.saving) return;
      editTripBase.current = null;
      setScreen(trip ? 'trip' : 'group');
    }
    else if (screen === 'settlement') setScreen(settlementReturnScreen);
    else if (screen === 'trip-bet') {
      if (tripBetBack.current?.()) return;
      setScreen(tripBetReturnScreen.current);
    }
    else if (screen === 'settlements') setScreen('trips');
    else if (screen === 'add-expense') setScreen(expenseReturnScreen.current);
    else if (screen === 'edit-expense') setScreen('trip');
    else if (screen === 'local-migration') setScreen('account');
    else if (screen === 'account') setScreen(accountReturnScreen);
    else if (screen === 'notifications') setScreen(notificationReturnScreen);
  };

  const openAccount = () => {
    if (screen === 'account' || (screen === 'edit-trip' && editTripBase.current?.saving)) return;
    Keyboard.dismiss();
    if (screen !== 'local-migration') setAccountReturnScreen(screen);
    setScreen('account');
  };

  const getSignupEmail = () => {
    const local = authEmailLocal.trim().replace(/[@\s]/g, '');
    const domain = (authEmailDomain === 'custom' ? authEmailCustomDomain : authEmailDomain)
      .trim()
      .replace(/^@+/, '')
      .replace(/\s/g, '')
      .toLocaleLowerCase();
    return `${local}@${domain}`;
  };

  const startEmailOtpWindow = () => {
    const now = Date.now();
    setAuthOtpExpiresAt(now + 3 * 60 * 1000);
    setAuthResendAvailableAt(now + 60 * 1000);
    setAuthOtpSecondsRemaining(3 * 60);
    setAuthResendSecondsRemaining(60);
  };

  const formatAuthCountdown = (seconds: number) =>
    `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  const submitEmailAuth = async () => {
    if (!supabase || authBusy || socialAuthAttempt.current) return;
    const email = authMode === 'sign-up' ? getSignupEmail() : authEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('이메일을 확인해 주세요', '이메일 아이디와 도메인을 확인해 주세요.');
      return;
    }
    if (authMode === 'sign-up') {
      const passwordError = getSignupPasswordError(authPassword, authPasswordConfirmation);
      if (passwordError) {
        setAuthMessage(passwordError);
        return;
      }
    } else if (!authPassword) {
      Alert.alert('비밀번호를 입력해 주세요', '계정 비밀번호를 입력해 주세요.');
      return;
    }
    authDiagnostics.clear();
    setAuthBusy(true);
    setAuthMessage('');
    try {
      if (authMode === 'sign-up') {
        lastAuthLinkSource.current = 'email';
        const { data, error } = await supabase.auth.signUp({
          email,
          password: authPassword,
          options: {
            data: { display_name: authName.trim() || email.split('@')[0] },
            emailRedirectTo: authRedirectUrl(),
          },
        });
        if (error) throw error;
        if (isDuplicateSignupResponse(data.user)) {
          setAuthPassword('');
          setAuthPasswordConfirmation('');
          setAuthMode('sign-in');
          setAuthVerificationPending(false);
          setAuthVerificationEmail('');
          setAuthMessage('이미 가입했거나 가입이 진행된 이메일이에요. 로그인 화면으로 전환했어요.');
          return;
        }
        setAuthPassword('');
        setAuthPasswordConfirmation('');
        if (data.session) {
          if (!hasVerifiedEmailForApp(data.session.user)) throw new Error('이메일 인증을 완료한 뒤 로그인해 주세요.');
          setAuthMessage('계정이 만들어졌어요.');
        } else {
          setAuthVerificationEmail(email);
          setAuthVerificationPending(true);
          setAuthOtp('');
          startEmailOtpWindow();
          setAuthMessage('인증번호를 보냈어요. 이메일에서 6자리 번호를 확인해 주세요.');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: authPassword });
        if (error) throw error;
        if (!hasVerifiedEmailForApp(data.session?.user)) throw new Error('이메일 인증을 완료한 뒤 로그인해 주세요.');
        setAuthMessage('로그인되었습니다.');
      }
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : '계정 요청을 처리하지 못했어요.');
    } finally {
      setAuthBusy(false);
    }
  };

  const verifySignupOtp = async () => {
    if (!supabase || !authVerificationEmail) return;
    if (authOtpSecondsRemaining <= 0) {
      setAuthMessage('인증번호가 만료됐어요. 새 인증번호를 받아 주세요.');
      return;
    }
    if (!/^\d{6}$/.test(authOtp)) {
      setAuthMessage('이메일로 받은 6자리 인증번호를 입력해 주세요.');
      return;
    }
    setAuthBusy(true);
    setAuthMessage('');
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: authVerificationEmail,
        token: authOtp,
        type: 'email',
      });
      if (error) throw error;
      if (data.session && !hasVerifiedEmailForApp(data.session.user)) throw new Error('이메일 인증 상태를 확인하지 못했어요.');
      setAuthVerificationPending(false);
      setAuthVerificationEmail('');
      setAuthOtp('');
      setAuthMessage(data.session ? '이메일 인증이 완료됐어요.' : '이메일 인증이 완료됐어요. 이제 로그인해 주세요.');
      if (!data.session) setAuthMode('sign-in');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setAuthMessage(/expired|invalid|token/i.test(message)
        ? '인증번호가 올바르지 않거나 만료됐어요. 번호를 다시 확인하거나 새로 받아 주세요.'
        : message || '인증번호를 확인하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setAuthBusy(false);
    }
  };

  const resendSignupOtp = async () => {
    if (!supabase || !authVerificationEmail || authResendSecondsRemaining > 0 || authBusy) return;
    setAuthBusy(true);
    setAuthMessage('');
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: authVerificationEmail,
        options: { emailRedirectTo: authRedirectUrl() },
      });
      if (error) throw error;
      setAuthOtp('');
      startEmailOtpWindow();
      setAuthMessage('새 인증번호를 보냈어요. 이전 번호 대신 새 번호를 입력해 주세요.');
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : '인증번호를 다시 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setAuthBusy(false);
    }
  };

  const returnToSignupForm = () => {
    setAuthVerificationPending(false);
    setAuthVerificationEmail('');
    setAuthOtp('');
    setAuthOtpExpiresAt(null);
    setAuthResendAvailableAt(null);
    setAuthMessage('');
  };

  // ---- 비밀번호 찾기 (메일 6자리 인증번호) ----
  const startResetWindow = () => {
    const now = Date.now();
    setResetCodeExpiresAt(now + 3 * 60 * 1000);
    setResetResendAvailableAt(now + 60 * 1000);
    setResetCodeSecondsRemaining(3 * 60);
    setResetResendSecondsRemaining(60);
  };

  const runPasswordResetRequest = async <T,>(kind: 'send' | 'verify' | 'update', run: () => PromiseLike<T>) => {
    resetBusyRef.current = true;
    setResetBusy(kind);
    const attempt = new AuthAttempt();
    try {
      return await attempt.wait(run);
    } finally {
      attempt.cancel();
      resetBusyRef.current = false;
      setResetBusy(null);
    }
  };

  const clearResetPasswords = () => {
    setResetNewPassword('');
    setResetNewPasswordConfirmation('');
    setResetNewPasswordVisible(false);
    setResetConfirmationVisible(false);
  };

  const openPasswordReset = () => {
    if (authBusy) return;
    Keyboard.dismiss();
    authDiagnostics.clear();
    setResetEmail(authEmail.trim());
    setResetCode('');
    setResetError('');
    setResetNotice('');
    setAuthMessage('');
    setPasswordResetStep('request');
  };

  const leavePasswordReset = () => {
    if (resetBusyRef.current) return;
    Keyboard.dismiss();
    if (resetEmail.trim()) setAuthEmail(resetEmail.trim());
    setResetCode('');
    setResetError('');
    setResetNotice('');
    setPasswordResetStep(null);
  };

  const backToResetRequest = () => {
    if (resetBusyRef.current) return;
    setResetCode('');
    setResetError('');
    setResetNotice('');
    setPasswordResetStep('request');
  };

  const sendPasswordResetCode = async (email: string) => {
    if (!supabase) return 'failed' as const;
    const client = supabase;
    let error: unknown = null;
    try {
      ({ error } = await runPasswordResetRequest('send', () => client.auth.resetPasswordForEmail(email)));
    } catch (requestError) {
      error = requestError;
    }
    const outcome = requestOutcome(error);
    if (__DEV__) {
      const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
      console.log('[auth] Password reset request', { outcome, code, status });
    }
    if (outcome === 'failed') setResetError(PASSWORD_RESET_MESSAGES.sendFailed);
    else if (outcome === 'rate-limited') setResetError(PASSWORD_RESET_MESSAGES.rateLimited);
    return outcome;
  };

  const requestPasswordReset = async () => {
    if (!supabase || resetBusyRef.current) return;
    const email = resetEmail.trim();
    setResetError('');
    if (!EMAIL_PATTERN.test(email)) {
      setResetError(PASSWORD_RESET_MESSAGES.invalidEmail);
      return;
    }
    Keyboard.dismiss();
    // 같은 주소로 60초 안에 다시 요청하면 새로 보내지 않고 이미 보낸 번호 입력으로 돌아간다(재전송 잠금 유지).
    if (email === resetRequestedEmail && resetResendAvailableAt !== null && Date.now() < resetResendAvailableAt) {
      setResetCode('');
      setResetNotice('');
      setPasswordResetStep('code');
      return;
    }
    const outcome = await sendPasswordResetCode(email);
    if (outcome !== 'sent') return;
    // 가입 안 된 주소·소셜 전용 계정도 같은 화면으로 넘어간다(계정 존재를 드러내지 않음).
    setResetRequestedEmail(email);
    setResetCode('');
    setResetNotice('');
    startResetWindow();
    setPasswordResetStep('code');
  };

  const resendPasswordResetCode = async () => {
    if (!supabase || resetBusyRef.current || !resetRequestedEmail || resetResendSecondsRemaining > 0) return;
    setResetError('');
    setResetNotice('');
    const outcome = await sendPasswordResetCode(resetRequestedEmail);
    // 발송 한도에 걸리면 다시 60초를 기다리게 한다.
    if (outcome === 'rate-limited') setResetResendAvailableAt(Date.now() + 60 * 1000);
    if (outcome !== 'sent') return;
    setResetCode('');
    startResetWindow();
    setResetNotice(PASSWORD_RESET_MESSAGES.resent);
  };

  const verifyPasswordResetCode = async (code: string) => {
    if (!supabase || resetBusyRef.current || !resetRequestedEmail) return;
    const client = supabase;
    if (!/^\d{6}$/.test(code)) return;
    if (resetCodeSecondsRemaining <= 0) {
      setResetError(PASSWORD_RESET_MESSAGES.invalidCode);
      return;
    }
    Keyboard.dismiss();
    setResetError('');
    passwordRecoveryVerifying.current = true;
    try {
      const { data, error } = await runPasswordResetRequest('verify', () => client.auth.verifyOtp({
        email: resetRequestedEmail,
        token: code,
        type: 'recovery',
      }));
      if (error) throw error;
      if (!data.session) throw new Error('Missing recovery session');
      pendingPasswordRecovery.save();
      setResetCode('');
      setResetNotice('');
      clearResetPasswords();
      setPasswordResetStep('new-password');
    } catch (error) {
      setResetError(passwordResetErrorMessage(error).message);
    } finally {
      passwordRecoveryVerifying.current = false;
    }
  };

  /** 복구 세션을 버리고 로그인 화면(또는 1단계)으로. 로그아웃이 끝난 뒤에 표시를 지운다. */
  const discardPasswordRecovery = async (next: 'login' | 'request', message = '') => {
    clearResetPasswords();
    try {
      await supabase?.auth.signOut({ scope: 'local' });
    } catch { /* 로컬 세션은 오류가 나도 지워진다. */ }
    pendingPasswordRecovery.clear();
    setResetCode('');
    setResetNotice('');
    setResetError(next === 'request' ? message : '');
    setPasswordResetStep(next === 'request' ? 'request' : null);
  };

  const confirmLeavePasswordRecovery = () => {
    if (resetBusyRef.current) return;
    Keyboard.dismiss();
    Alert.alert('비밀번호를 바꾸지 않고 나갈까요?', '다시 하려면 인증번호를 새로 받아야 해요.', [
      { text: '계속 바꾸기', style: 'cancel' },
      { text: '나가기', style: 'destructive', onPress: () => { void discardPasswordRecovery('login'); } },
    ]);
  };

  const submitNewPassword = async () => {
    if (!supabase || resetBusyRef.current) return;
    const client = supabase;
    if (getSignupPasswordError(resetNewPassword, resetNewPasswordConfirmation)) return;
    Keyboard.dismiss();
    setResetError('');
    try {
      if (pendingPasswordRecovery.status() !== 'active') throw new PasswordRecoveryExpiredError();
      const { data, error } = await runPasswordResetRequest('update', () => client.auth.updateUser({ password: resetNewPassword }));
      if (error) throw error;
      if (!data.user) throw new Error('Missing user');
      pendingPasswordRecovery.clear();
      clearResetPasswords();
      setResetRequestedEmail('');
      setResetCodeExpiresAt(null);
      setResetResendAvailableAt(null);
      setPasswordResetStep(null);
      setAuthMessage('');
      setToastMessage('✓ 비밀번호를 바꿨어요');
      applyAuthUser(data.user);
    } catch (error) {
      const { message, restart } = passwordResetErrorMessage(error);
      if (restart) await discardPasswordRecovery('request', message);
      else setResetError(message);
    }
  };

  const signInWithSocial = async (provider: 'google' | 'kakao') => {
    const client = supabase;
    if (!client || authBusy || socialAuthAttempt.current) return;
    const providerName = provider === 'google' ? 'Google' : '카카오';
    authLinkAttempt.current?.cancel();
    authLinkAttempt.current = null;
    const attempt = new AuthAttempt();
    const social = {
      attempt,
      receiveUrl: null as ((url: string) => void) | null,
    };
    socialAuthAttempt.current = social;
    let stage: keyof typeof SOCIAL_AUTH_MESSAGES = 'url';
    let flowId: string | null = null;
    let report = authDiagnostics.start(stage);
    setAuthBusy(true);
    setAuthMessage(`${providerName} 로그인 주소를 준비하고 있어요.`);
    try {
      const redirectTo = authCallbackUrl;
      lastAuthLinkSource.current = 'social';
      const { data, error } = await attempt.wait(() => client.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          // Only Google needs the account chooser; Kakao keeps its default login screen.
          ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : {}),
        },
      }));
      if (socialAuthAttempt.current !== social) return;
      if (error) throw error;
      const loginUrl = data.url;
      if (!loginUrl) throw new Error('Missing OAuth URL');
      flowId = data.flowId ?? null;
      if (flowId) pendingSocialAuth.save(provider, flowId);

      report({ type: 'settled', status: 'success' });
      stage = 'browser';
      const reportBrowser = authDiagnostics.start(stage);
      report = reportBrowser;
      setAuthMessage(`${providerName}에서 계정을 선택하면 앱으로 자동으로 돌아와요.`);
      const result = await attempt.wait((signal) => waitForSocialAuthReturn({
        openBrowser: () => WebBrowser.openAuthSessionAsync(loginUrl, redirectTo),
        dismissBrowser: () => {
          try { WebBrowser.dismissAuthSession(); } catch { /* Android requires closing the tab in the browser. */ }
        },
        subscribeToCallback: (receive) => {
          social.receiveUrl = receive;
          return () => { social.receiveUrl = null; };
        },
        redirectUrl: redirectTo,
        hasExchange: handleAuthCallback.hasExchange,
        signal,
        android: Platform.OS === 'android',
        onReturnEvent: reportBrowser,
        onWaitingForCallback: (cancel) => {
          if (socialAuthAttempt.current !== social) return;
          setCancelSocialReturn(() => cancel);
          setAuthMessage(`${providerName} 로그인 결과를 기다리고 있어요. 그만 기다리려면 로그인 취소를 눌러 주세요.`);
        },
      }), AUTH_BROWSER_TIMEOUT_MS);
      if (socialAuthAttempt.current !== social || !result) return;
      setCancelSocialReturn(null);
      if (result.type === 'cancel' || result.type === 'dismiss') {
        report({ type: 'settled', status: 'cancelled' });
        setAuthMessage(`${providerName} 로그인을 취소했어요. 로그인 버튼을 눌러 다시 시도해 주세요.`);
        return;
      }
      if (result.type !== 'success') throw new Error('Browser did not return a callback');
      if (parseAuthCallback(redirectTo, result.url)?.error) {
        report({ type: 'settled', status: 'failed' });
        setAuthMessage(`${providerName}에서 로그인을 완료하지 못했어요. 로그인 버튼을 눌러 다시 시도해 주세요.`);
        return;
      }
      stage = 'exchange';
      const exchange = handleAuthCallback(result.url, { attempt, flowId: flowId ?? undefined }, (status) => {
        if (socialAuthAttempt.current !== social) return;
        if (status === 'pending') {
          reportBrowser({ type: 'settled', status: 'success' });
          report = authDiagnostics.start('exchange');
          setAuthMessage('인증 코드를 확인하고 있어요.');
        } else {
          report({ type: 'settled', status });
        }
      });
      if (!exchange) throw new Error('Missing OAuth code');
      const user = (await exchange)?.user;
      if (socialAuthAttempt.current !== social) return;

      if (!user || !hasVerifiedEmailForApp(user)) {
        setAuthMessage(`${providerName} 로그인에 문제가 생겼어요. 앱에서 사용할 로그인 세션을 받지 못했어요. 로그인 버튼을 눌러 다시 시도해 주세요.`);
        return;
      }
      applyAuthUser(user);
      setAuthMessage('');
    } catch (error) {
      if (socialAuthAttempt.current !== social) return;
      const status = authFailureStatus(error);
      report({ type: 'settled', status });
      const message = SOCIAL_AUTH_MESSAGES[stage][status === 'timeout' ? 1 : 0];
      const closeBrowser = stage === 'browser' && Platform.OS === 'android' ? ' 열려 있는 브라우저 탭을 닫아 주세요.' : '';
      setAuthMessage(`${providerName} 로그인에 문제가 생겼어요. ${message}${closeBrowser} 로그인 버튼을 눌러 다시 시도해 주세요.`);
    } finally {
      attempt.cancel();
      if (flowId) pendingSocialAuth.clear(flowId);
      if (socialAuthAttempt.current === social) {
        socialAuthAttempt.current = null;
        setCancelSocialReturn(null);
        setAuthBusy(false);
      }
    }
  };

  const signOut = async () => {
    if (!supabase || signingOut.current) return;
    signingOut.current = true;
    newGroupFlow.current = null;
    setAuthBusy(true);
    try {
      try {
        if (authUser?.id) await unregisterPushToken(supabase, authUser.id);
      } catch {
        Alert.alert(
          '로그아웃하지 못했어요',
          '기기 알림 연결을 해제하지 못해 로그인 상태가 유지됐어요. 인터넷 연결을 확인한 뒤 이 화면에서 로그아웃 버튼을 다시 눌러 주세요.',
        );
        return;
      }
      const { error } = await supabase.auth.signOut();
      if (error) setPushRefreshIndex((current) => current + 1);
      setAuthMessage(error ? error.message : '로그아웃되었습니다.');
    } finally {
      setAuthBusy(false);
      signingOut.current = false;
    }
  };

  const submitProfile = async (nicknameValue = nicknameDraft, notificationValue = notificationsEnabled) => {
    if (!supabase) return false;
    const nickname = normalizeNickname(nicknameValue);
    const validationError = getNicknameError(nickname);
    if (validationError) {
      setNicknameMessage(validationError);
      return false;
    }
    const currentNickname = normalizeNickname(socialProfile?.nickname ?? '');
    if (nickname !== currentNickname) {
      const available = nicknameCheckedValue === nickname && nicknameCheckState === 'available'
        ? true
        : await checkNicknameAvailability(nickname);
      if (!available) return false;
    }
    setProfileBusy(true);
    setNicknameMessage('');
    try {
      const profile = await saveProfile(supabase, nickname, notificationValue);
      if (!socialProfile?.nickname && authUser?.id) {
        await Storage.setItem(friendIntroStorageKey(authUser.id), 'pending').catch(() => undefined);
        setFriendIntroVisible(true);
      }
      setSocialProfile(profile);
      setNicknameDraft(profile.nickname ?? nickname);
      setNicknameCheckState('idle');
      setNicknameCheckedValue('');
      setNotificationsEnabled(profile.notifications_enabled);
      setSocialState('ready');
      await refreshSocialData();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setNicknameMessage(message.includes('nickname_taken')
        ? '이미 사용 중인 닉네임이에요. 다른 이름을 입력해 주세요.'
        : message.includes('invalid_nickname')
          ? '닉네임은 한글, 영문, 숫자, 밑줄로 2~16자 입력해 주세요.'
          : '닉네임을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      return false;
    } finally {
      setProfileBusy(false);
    }
  };

  const toggleNotifications = async () => {
    if (!supabase || !authUser?.id || !socialProfile?.nickname || profileBusy) return;
    const requestedUserId = authUser.id;
    const savedNickname = socialProfile.nickname;
    const nextEnabled = !socialProfile.notifications_enabled;
    setProfileBusy(true);
    try {
      const profile = await saveProfile(supabase, savedNickname, nextEnabled);
      if (activeNotificationUser.current !== requestedUserId) return;
      notificationPreferenceVersion.current += 1;
      setSocialProfile(profile);
      setSocialData((current) => current?.profile.user_id === requestedUserId ? { ...current, profile } : current);
      setNotificationsEnabled(profile.notifications_enabled);
      setPushMessage('');
    } catch {
      if (activeNotificationUser.current === requestedUserId) setPushMessage('알림 설정을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setProfileBusy(false);
    }
  };

  const checkNicknameAvailability = async (value = nicknameDraft): Promise<boolean> => {
    if (!supabase) return false;
    const nickname = normalizeNickname(value);
    const validationError = getNicknameError(nickname);
    if (validationError) {
      setNicknameMessage(validationError);
      setNicknameCheckState('idle');
      setNicknameCheckedValue('');
      return false;
    }
    setNicknameMessage('');
    setNicknameCheckState('checking');
    setNicknameMessage('닉네임 사용 여부를 확인하고 있어요…');
    setNicknameCheckedValue(nickname);
    const sequence = ++nicknameCheckSequence.current;
    try {
      const available = await isNicknameAvailable(supabase, nickname);
      if (sequence !== nicknameCheckSequence.current) return false;
      setNicknameCheckState(available ? 'available' : 'taken');
      setNicknameMessage(available ? '사용할 수 있는 닉네임이에요.' : '이미 사용 중인 닉네임이에요. 다른 이름을 입력해 주세요.');
      return available;
    } catch (error) {
      if (sequence !== nicknameCheckSequence.current) return false;
      setNicknameCheckState('error');
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      setNicknameMessage(message.includes('check_nickname_available') || message.includes('schema cache')
        ? '서버에 중복 확인 기능이 아직 적용되지 않았어요. 서버 업데이트 후 다시 시도해 주세요.'
        : '중복 확인에 실패했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
      return false;
    }
  };

  const chooseProfilePhoto = async () => {
    const userId = authStatus === 'signed-in' ? authUser?.id : null;
    if (!userId || profilePhotoBusy) return;
    setProfilePhotoBusy(true);
    let copiedFile: File | null = null;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      const candidateExtension = asset.fileName?.match(/\.([a-zA-Z0-9]+)$/)?.[1]
        ?? asset.uri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1]
        ?? 'jpg';
      const extension = /^(jpe?g|png|webp|heic)$/i.test(candidateExtension) ? candidateExtension.toLowerCase() : 'jpg';
      const directory = new Directory(Paths.document, 'moyeogo-profile-photos', userId);
      directory.create({ intermediates: true, idempotent: true });
      const destination = new File(directory, `avatar-${Date.now()}.${extension}`);
      copiedFile = destination;
      await new File(asset.uri).copy(destination);
      await Storage.setItem(profilePhotoStorageKey(userId), destination.uri);

      const previousUri = profilePhotoUri;
      setProfilePhotoUri(destination.uri);
      if (previousUri && previousUri !== destination.uri && previousUri.startsWith(Paths.document.uri)) {
        try { new File(previousUri).delete(); } catch { /* Keep the newly saved photo even if old-file cleanup fails. */ }
      }
    } catch {
      try { copiedFile?.delete(); } catch { /* Ignore cleanup errors after a failed copy or save. */ }
      Alert.alert('사진을 저장하지 못했어요', '사진을 다시 선택해 주세요.');
    } finally {
      setProfilePhotoBusy(false);
    }
  };

  const removeProfilePhoto = () => {
    if (!profilePhotoUri || profilePhotoBusy || !authUser?.id) return;
    Alert.alert('프로필 사진을 삭제할까요?', '이 기기에 저장된 프로필 사진을 삭제합니다.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setProfilePhotoBusy(true);
            try {
              await Storage.removeItem(profilePhotoStorageKey(authUser.id));
              if (profilePhotoUri.startsWith(Paths.document.uri)) new File(profilePhotoUri).delete();
              setProfilePhotoUri(null);
            } catch {
              Alert.alert('사진을 삭제하지 못했어요', '잠시 후 다시 시도해 주세요.');
            } finally {
              setProfilePhotoBusy(false);
            }
          })();
        },
      },
    ]);
  };

  const updateNicknameDraft = (value: string) => {
    nicknameCheckSequence.current += 1;
    setNicknameDraft(value);
    setNicknameMessage('');
    setNicknameCheckState('idle');
    setNicknameCheckedValue('');
  };

  useEffect(() => {
    const nickname = normalizeNickname(nicknameDraft);
    const currentNickname = normalizeNickname(socialProfile?.nickname ?? '');
    if (!nickname) {
      nicknameCheckSequence.current += 1;
      setNicknameMessage('');
      setNicknameCheckState('idle');
      setNicknameCheckedValue('');
      return;
    }
    if (currentNickname && nickname === currentNickname) {
      nicknameCheckSequence.current += 1;
      setNicknameCheckState('available');
      setNicknameCheckedValue(nickname);
      setNicknameMessage('현재 사용 중인 닉네임이에요.');
      return;
    }
    if (nickname.length < 2) {
      nicknameCheckSequence.current += 1;
      setNicknameMessage('');
      setNicknameCheckState('idle');
      setNicknameCheckedValue('');
      return;
    }

    const timeout = setTimeout(() => { void checkNicknameAvailability(nickname); }, 500);
    return () => clearTimeout(timeout);
  }, [nicknameDraft, socialProfile?.nickname]);

  const findFriend = async () => {
    if (!supabase) return;
    setFriendBusy(true);
    setFriendMessage('');
    setFriendSearchResult(null);
    try {
      const result = await searchFriend(supabase, normalizeFriendCode(friendCodeDraft));
      if (!result) setFriendMessage('친구 ID를 찾을 수 없어요. 다시 확인해 주세요.');
      else if (!result.nickname) setFriendMessage('상대가 아직 닉네임 설정을 마치지 않았어요.');
      else setFriendSearchResult(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setFriendMessage(message.includes('cannot_add_self') ? '내 친구 ID예요.' : '친구를 찾지 못했어요. ID를 확인해 주세요.');
    } finally {
      setFriendBusy(false);
    }
  };

  const requestFriend = async (friendCode: string) => {
    if (!supabase) return;
    setFriendBusy(true);
    setFriendMessage('');
    try {
      await sendFriendRequest(supabase, friendCode);
      setFriendMessage('친구 요청을 보냈어요. 상대가 수락하면 친구 목록에 표시돼요.');
      setFriendSearchResult(null);
      await refreshSocialData();
      setFriendSection('sent');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const readable = message.includes('already_friends') ? '이미 친구예요.'
        : message.includes('incoming_request_exists') ? '상대가 보낸 친구 요청을 아래 요청 목록에서 확인해 주세요.'
          : message.includes('friend_request_exists') ? '이미 친구 요청을 보냈어요.'
            : message.includes('friend_not_found') ? '친구 ID를 찾을 수 없어요.' : '친구 요청을 보내지 못했어요.';
      setFriendMessage(readable);
      await refreshSocialData().catch(() => undefined);
    } finally {
      setFriendBusy(false);
    }
  };

  const handleFriendRequest = async (requestId: string, accept: boolean, notificationId?: string) => {
    if (!supabase) return;
    setFriendBusy(true);
    setFriendMessage('');
    try {
      await respondFriendRequest(supabase, requestId, accept);
      setFriendMessage(accept ? '친구 요청을 수락했어요.' : '친구 요청을 거절했어요.');
      setFriendSearchResult(null);
      await refreshSocialData();
      if (notificationId) {
        void markFriendNotificationAsRead(notificationId);
        setNotificationMessage(accept ? '친구 요청을 수락했어요.' : '친구 요청을 거절했어요.');
      }
      if (accept) setFriendSection('friends');
    } catch {
      setFriendMessage('친구 요청을 처리하지 못했어요. 새로고침 후 다시 시도해 주세요.');
      if (notificationId) setNotificationMessage('친구 요청을 처리하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setFriendBusy(false);
    }
  };

  const handleCancelFriendRequest = async (requestId: string) => {
    if (!supabase) return;
    setFriendBusy(true);
    setFriendMessage('');
    try {
      await cancelFriendRequest(supabase, requestId);
      setFriendSearchResult(null);
      await refreshSocialData();
      setFriendMessage('보낸 친구 요청을 취소했어요.');
    } catch {
      setFriendMessage('요청을 취소하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setFriendBusy(false);
    }
  };

  const handleRemoveFriend = (friend: FriendEntry) => {
    Alert.alert('친구 삭제', `${friend.nickname}님을 친구 목록에서 삭제할까요? 다시 친구가 되려면 요청을 보내야 해요.`, [
      { text: '유지', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: () => {
        if (!supabase || isDevDummyFriendId(friend.user_id)) return;
        setFriendBusy(true);
        setFriendMessage('');
        void removeFriend(supabase, friend.user_id).then(() => { setFriendSearchResult(null); return refreshSocialData(); }).then(() => {
          setFriendMessage(`${friend.nickname}님을 친구 목록에서 삭제했어요.`);
        }).catch(() => {
          setFriendMessage('친구를 삭제하지 못했어요. 다시 시도해 주세요.');
        }).finally(() => setFriendBusy(false));
      } },
    ]);
  };

  const shareMyFriendId = () => {
    if (socialProfile?.friend_code) void Share.share({ message: `모여Go에서 친구로 연결해요. 내 ID는 ${socialProfile.friend_code}예요.` });
  };

  const openFriends = (section: 'friends' | 'received' | 'sent' = 'friends', search = false) => {
    setFriendSection(section);
    setFriendSearchVisible(search);
    setFriendMessage('');
    setFriendCodeDraft('');
    setFriendSearchResult(null);
    setActiveTab('friends');
    setScreen('friends');
  };

  const openNotifications = () => {
    if (screen === 'edit-trip' && editTripBase.current?.saving) return;
    Keyboard.dismiss();
    if (screen !== 'notifications') setNotificationReturnScreen(screen);
    setScreen('notifications');
    void refreshFriendNotifications();
    void refreshGroupNotifications();
  };

  const rememberReadNotification = (type: 'friend' | 'group', notificationId: string) => {
    if (!authUser?.id) return;
    const userReadIds = readNotificationIdsByUser.current.get(authUser.id) ?? new Set<string>();
    userReadIds.add(`${type}:${notificationId}`);
    readNotificationIdsByUser.current.set(authUser.id, userReadIds);
  };

  const markFriendNotificationAsRead = async (notificationId: string) => {
    if (!supabase || !authUser?.id) return;
    rememberReadNotification('friend', notificationId);
    setFriendNotifications((current) => current.map((item) => item.id === notificationId ? { ...item, read_at: item.read_at ?? new Date().toISOString() } : item));
    try {
      await markFriendNotificationRead(supabase, notificationId);
    } catch {
      readNotificationIdsByUser.current.get(authUser.id)?.delete(`friend:${notificationId}`);
      void refreshFriendNotifications();
    }
  };

  const markGroupNotificationAsRead = (notificationId: string) => {
    if (!supabase || !authUser?.id) return Promise.resolve();
    const requestedUserId = authUser.id;
    const requestKey = `${requestedUserId}:group:${notificationId}`;
    const existingRequest = groupReadRequests.current.get(requestKey);
    if (existingRequest) return existingRequest;

    const previousReadAt = groupNotifications.find((item) => item.id === notificationId)?.readAt ?? null;
    const locallyReadIds = readNotificationIdsByUser.current.get(requestedUserId);
    const wasLocallyRead = locallyReadIds?.has(`group:${notificationId}`) ?? false;
    const optimisticReadAt = `optimistic:${requestedUserId}:${notificationId}:${++groupReadRequestSequence.current}`;
    const optimisticReadAtById = optimisticGroupReadAtByUser.current.get(requestedUserId) ?? new Map<string, string>();
    optimisticReadAtById.set(notificationId, optimisticReadAt);
    optimisticGroupReadAtByUser.current.set(requestedUserId, optimisticReadAtById);
    const request = (async () => {
      rememberReadNotification('group', notificationId);
      setGroupNotifications((current) => current.map((item) => item.id === notificationId ? { ...item, readAt: item.readAt ?? optimisticReadAt } : item));
      try {
        await markGroupNotificationRead(notificationId);
      } catch {
        const userReadIds = readNotificationIdsByUser.current.get(requestedUserId);
        if (wasLocallyRead) userReadIds?.add(`group:${notificationId}`);
        else userReadIds?.delete(`group:${notificationId}`);
        const userOptimisticReadAt = optimisticGroupReadAtByUser.current.get(requestedUserId);
        if (userOptimisticReadAt?.get(notificationId) === optimisticReadAt) userOptimisticReadAt.delete(notificationId);
        if (activeNotificationUser.current === requestedUserId) {
          setGroupNotifications((current) => current.map((item) => item.id === notificationId && item.readAt === optimisticReadAt
            ? { ...item, readAt: previousReadAt }
            : item));
          void refreshGroupNotifications();
        }
      } finally {
        groupReadRequests.current.delete(requestKey);
      }
    })();
    groupReadRequests.current.set(requestKey, request);
    return request;
  };

  const unreadNotificationCount = friendNotifications.filter((notification) => !notification.read_at).length + groupNotifications.filter((notification) => !notification.readAt).length;
  const renderBellButton = (atIntro = false, st: AppStyles = styles) => <Pressable onPress={openNotifications} style={[st.headerBellButton, atIntro && st.introBellButton]} accessibilityRole="button" accessibilityLabel={`알림${unreadNotificationCount ? `, 읽지 않은 알림 ${unreadNotificationCount}개` : ''}`} accessibilityState={{ selected: screen === 'notifications' }}>
    <View style={st.bellIcon}><View style={st.bellBody} /><View style={st.bellClapper} /></View>
    {unreadNotificationCount ? <View style={st.headerBellBadge} /> : null}
  </Pressable>;

  const openFriendNotification = (notification: FriendNotification) => {
    if (!notification.read_at) void markFriendNotificationAsRead(notification.id);
    openFriends(notification.kind === 'friend_request' ? 'received' : 'friends');
  };

  const openGroupNotification = async (notification: RemoteGroupNotification) => {
    const userId = authUser?.id;
    const isCurrent = () => !signingOut.current && activeNotificationUser.current === userId;
    if (!userId || !isCurrent()) return;
    const rows = await refreshGroupNotifications();
    if (!isCurrent()) return;
    const latest = rows?.find((row) => row.id === notification.id);
    if (!latest) return;
    const { remoteGroups: freshGroups, invitationsLoaded } = await refreshRemoteGroupData(userId);
    if (!isCurrent()) return;
    if (latest.type === 'group_invitation') {
      if (!invitationsLoaded) return;
      if (!latest.readAt) void markGroupNotificationAsRead(latest.id);
      setActiveTab('groups');
      setScreen('groups');
      return;
    }
    const target = freshGroups?.find(({ groupDbId }) => groupDbId === latest.groupDbId);
    const memberId = target && Object.keys(target.memberAccounts).find((id) => target.memberAccounts[id] === userId);
    if (!target || !memberId || target.memberStatuses[memberId] !== 'active') return;
    const tripId = 'tripId' in latest ? latest.tripId : null;
    if (tripId && !target.group.trips.some((item) => item.id === tripId)) return;
    if (!latest.readAt) void markGroupNotificationAsRead(latest.id);
    if (tripId) openTrip(target.group.id, tripId, latest.type === 'settlement_requested' ? 'settlement' : 'trip');
    else openGroup(target.group.id);
  };

  const openFromPush = useEffectEvent((response: Notifications.NotificationResponse) => {
    const kind = response.notification.request.content.data?.kind;
    if (kind === EXPENSE_REMINDER_KIND) {
      const { tripId, groupId } = response.notification.request.content.data ?? {};
      if (lastOpenedPush.current === response.notification.request.identifier) return;
      lastOpenedPush.current = response.notification.request.identifier;
      setPendingExpenseReminder(typeof tripId === 'string' ? { tripId, groupId: typeof groupId === 'string' ? groupId : undefined } : { tripId: '' });
      return;
    }
    if (typeof kind !== 'string' || (kind !== 'friend_request' && kind !== 'friend_accepted' && !groupPushKinds.has(kind))) return;
    const requestId = response.notification.request.identifier;
    if (lastOpenedPush.current === requestId) return;
    lastOpenedPush.current = requestId;
    openNotifications();
    if (groupPushKinds.has(kind) && authUser?.id) void refreshRemoteGroupData(authUser.id);
  });

  useEffect(() => {
    if (authStatus !== 'signed-in' || !authUser?.id) return;
    const userId = authUser.id;
    let active = true;
    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response || !active || signingOut.current || activeNotificationUser.current !== userId) return;
      openFromPush(response);
      void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    };
    const responseSubscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    void Notifications.getLastNotificationResponseAsync().then(handleResponse).catch(() => undefined);
    return () => {
      active = false;
      responseSubscription.remove();
    };
  }, [authStatus, authUser?.id]);

  useEffect(() => {
    void loadExpenseReminderSettings().then(setExpenseReminderSettings).catch(() => undefined)
      .finally(() => setExpenseReminderSettingsLoaded(true));
  }, []);

  const changeExpenseReminderSettings = (next: ExpenseReminderSettings) => {
    setExpenseReminderSettings(next);
    void saveExpenseReminderSettings(next).catch(() => undefined);
  };

  // 권한 먼저 묻기는 기기당 한 번: 결과와 상관없이 promptedAt을 남김
  const markExpenseReminderPrompted = () => {
    setExpenseReminderSettings((current) => {
      const next = { ...current, promptedAt: new Date().toISOString() };
      void saveExpenseReminderSettings(next).catch(() => undefined);
      return next;
    });
  };

  const acceptExpenseReminderPrompt = async () => {
    expenseReminderPromptBusy.current = true; // OS 권한 창이 떠 있는 동안 시트를 다시 띄우지 않음
    setExpenseReminderPromptOpen(false);
    const granted = await ensureExpenseReminderPermission().catch(() => false);
    // 허용이면 설정 변경(promptedAt)으로 아래 예약 effect가 다시 돌며 실제로 예약됨
    if (granted) resetExpenseReminderSync();
    markExpenseReminderPrompted();
    expenseReminderPromptBusy.current = false;
  };

  const laterExpenseReminderPrompt = () => {
    setExpenseReminderPromptOpen(false);
    markExpenseReminderPrompted();
  };

  // 날짜 있는 진행 중 여행 화면에서 본인이 총무일 때(열었을 때·총무가 됐을 때) 저녁 알림 권한을 먼저 물음
  useEffect(() => {
    if (!expenseReminderSettingsLoaded || expenseReminderPromptOpen || expenseReminderPromptBusy.current) return;
    const userId = authUser?.id;
    if (screen !== 'trip' || !group || !trip || authStatus !== 'signed-in' || !userId) return;
    const shared = Boolean(remoteMemberAccounts[group.id]);
    const isTreasurer = shared ? currentMemberIdForTrip(group.id, remoteMemberAccounts, userId) === trip.treasurerId : true;
    if (!shouldOfferReminderPrompt({
      trip: { groupId: group.id, id: trip.id, name: trip.name, dateRange: trip.dateRange, startedAt: trip.startedAt, endedAt: trip.endedAt, settledAt: trip.settledAt, isTreasurer },
      settings: expenseReminderSettings,
      notificationsEnabled,
      now: new Date(),
    })) return;
    expenseReminderPromptBusy.current = true;
    void getExpenseReminderPermissionState().then((state) => {
      if (state === 'denied') return; // 이번 세션은 더 보지 않음(busy 유지)
      expenseReminderPromptBusy.current = false;
      if (state === 'granted') {
        resetExpenseReminderSync();
        markExpenseReminderPrompted();
      } else {
        setExpenseReminderPromptOpen(true);
      }
    }).catch(() => { expenseReminderPromptBusy.current = false; });
  }, [expenseReminderSettingsLoaded, expenseReminderPromptOpen, screen, group?.id, trip?.id, trip?.dateRange, trip?.treasurerId, trip?.endedAt, trip?.settledAt, authStatus, authUser?.id, remoteMemberAccounts, expenseReminderSettings, notificationsEnabled]);

  // 저녁 확인 예약을 여행·설정과 맞춤. 로그아웃이면 모두 취소, 불러오는 중이면 그대로 둠
  useEffect(() => {
    if (authStatus === 'signed-out') {
      void syncExpenseReminders([]);
      return;
    }
    const userId = authUser?.id;
    if (authStatus !== 'signed-in' || !userId || storageState !== 'ready' || remoteGroupSnapshotState === 'loading' || !socialProfile) return;
    const trips = groups.flatMap((item) => {
      const shared = Boolean(remoteMemberAccounts[item.id]);
      const memberId = shared ? currentMemberIdForTrip(item.id, remoteMemberAccounts, userId) : undefined;
      return item.trips.map((candidate) => ({
        groupId: item.id,
        id: candidate.id,
        name: candidate.name,
        dateRange: candidate.dateRange,
        startedAt: candidate.startedAt,
        endedAt: candidate.endedAt,
        settledAt: candidate.settledAt,
        // 이 기기 전용 모임은 기록하는 본인이 총무 역할
        isTreasurer: shared ? memberId === candidate.treasurerId : true,
      }));
    });
    void syncExpenseReminders(planExpenseReminders({ trips, settings: expenseReminderSettings, notificationsEnabled, now: new Date() }));
  }, [authStatus, authUser?.id, storageState, remoteGroupSnapshotState, socialProfile, groups, remoteMemberAccounts, expenseReminderSettings, notificationsEnabled]);

  // 저녁 확인 알림을 눌렀을 때: 기기 기록이 준비되면 그 여행을 열고 지출 추가 화면으로
  useEffect(() => {
    const pending = pendingExpenseReminder;
    if (!pending || storageState !== 'ready') return;
    setPendingExpenseReminder(null);
    const target = groups.find((item) => (!pending.groupId || item.id === pending.groupId) && item.trips.some(({ id }) => id === pending.tripId))
      ?? groups.find((item) => item.trips.some(({ id }) => id === pending.tripId));
    const targetTrip = target?.trips.find(({ id }) => id === pending.tripId);
    if (!target || !targetTrip) {
      setActiveTab('home');
      setScreen('home');
      setToastMessage('이 여행을 열 수 없어요');
      return;
    }
    openTrip(target.id, targetTrip.id);
    setEveningCheck(targetTrip.settledAt ? null : { tripId: targetTrip.id, stage: 'opening', recordCount: 0 });
  }, [pendingExpenseReminder, storageState, groups]);

  useEffect(() => {
    if (!eveningCheck) return;
    const recordCount = trip ? trip.expenses.length + (trip.expenseDrafts?.length ?? 0) : 0;
    if (eveningCheck.stage === 'opening') {
      if (screen !== 'trip' || trip?.id !== eveningCheck.tripId) return;
      startAddExpense();
      setEveningCheck({ ...eveningCheck, stage: 'shown', recordCount });
      return;
    }
    // 지출 하나 저장하거나 화면을 떠나면 띠는 사라짐
    if (screen !== 'add-expense' || trip?.id !== eveningCheck.tripId || recordCount !== eveningCheck.recordCount) setEveningCheck(null);
  }, [eveningCheck, screen, trip]);

  const finishFriendIntro = async (action: 'home' | 'find' | 'share') => {
    if (authUser?.id) await Storage.setItem(friendIntroStorageKey(authUser.id), 'done').catch(() => undefined);
    setFriendIntroVisible(false);
    if (action === 'find') openFriends('friends', true);
    else {
      setActiveTab('home');
      setScreen('home');
      if (action === 'share') shareMyFriendId();
    }
  };

  // 261222_54a B안 규격 8-12 첫 안내: 하늘 40% → 제목 → 설명 → 긴 버튼 "친구 ID로 찾기" → 작은 글자 버튼 "내 ID 공유", "나중에 할게요"
  const renderFriendIntro = () => (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.bIntroContent}>
        <SkyBand style={{ height: Math.round(windowSize.height * 0.4) }} />
        <View style={[styles.bCol, styles.bLeadAfterSky]}>
          <Text style={styles.bTitle} accessibilityRole="header">친구와 함께 시작해요</Text>
          <Text style={styles.bMetaCenter}>친구를 연결해 두면 모임을 만들 때 목록에서 여러 명을 쉽게 고를 수 있어요.</Text>
          <PrimaryAction label="친구 ID로 찾기" onPress={() => { void finishFriendIntro('find'); }} style={styles.bLong} />
          <SmallAction label="내 ID 공유" floating={false} onPress={() => { void finishFriendIntro('share'); }} />
          <SmallAction label="나중에 할게요" floating={false} onPress={() => { void finishFriendIntro('home'); }} />
          <Text style={styles.bSmallCenter}>언제든 하단 친구 탭과 내 계정에서 친구를 관리할 수 있어요.</Text>
        </View>
      </ScrollView>
      <View style={[styles.headerBar, styles.headerBarPrimary, { top: 0 }]} pointerEvents="box-none">
        <ThemeOverride theme={photoChromeTheme(theme)}><BrandLogo editorial /></ThemeOverride>
        <View style={styles.headerActions}><ThemeOverride theme={photoChromeTheme(theme)}><WithAppStyles render={(hs) => renderBellButton(false, hs)} /></ThemeOverride></View>
      </View>
    </SafeAreaView>
  );

  // 261222_54c B안 규격 8-15 닉네임 정하기: title → meta → 입력칸 → 긴 버튼 → 작은 글자 버튼 "로그아웃". 머리줄은 로고·종(바탕 없음)
  const renderNicknameSetup = () => (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.headerBar, styles.headerBarPrimary, styles.bAuthHeader]}>
        <BrandLogo editorial />
        <View style={styles.headerActions}>{renderBellButton(false)}</View>
      </View>
      <ScrollView contentContainerStyle={[styles.bAuthContent, styles.bAuthContentPlain]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.bCol}>
          {renderAuthLead('어떤 이름으로 불러드릴까요?', '모임과 친구 목록에 표시할 닉네임을 정해 주세요. 닉네임은 다른 계정과 겹칠 수 없어요.')}
          <View style={styles.bAuthForm}>
            <Field flat label="사용할 닉네임" value={nicknameDraft} onChangeText={updateNicknameDraft} placeholder="예: 여행하는모여" autoCapitalize="none" />
            {nicknameMessage ? <Text style={[styles.bRowSmall, styles.bAuthMatch, nicknameCheckState === 'available' ? styles.bSuccessText : nicknameCheckState === 'checking' ? null : styles.bDangerText]}>{nicknameMessage}</Text> : null}
            <PrimaryAction label={profileBusy ? '저장 중…' : '닉네임 저장하고 시작하기'} onPress={() => { void submitProfile(); }} busy={profileBusy} />
            <SmallAction label={authBusy ? '로그아웃 중…' : '로그아웃'} floating={false} onPress={() => { void signOut(); }} disabled={authBusy} style={styles.bAuthSmall} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );

  const retryLegacyMigrationLoad = () => {
    setLegacyMigration(null);
    setMigrationLoadAttempt((attempt) => attempt + 1);
  };

  const openLocalMigration = () => {
    if (!authUser) return;
    if (migrationUser !== authUser.id) {
      setMigrationChoices(new Map());
      setMigrationPhotos(false);
      setMigrationLocation(false);
      setMigrationError('');
    }
    setMigrationUser(authUser.id);
    setScreen('local-migration');
  };

  const startLocalMigration = async () => {
    const userId = authUser?.id;
    if (!supabase || !userId || migrationOperation.current || migrationUser !== userId
      || !legacyMigration || legacyMigration === 'error' || storageUserId !== userId) return;
    if (legacyMigration.job?.complete || (legacyMigration.job && legacyMigration.job.userId !== userId)) return;
    const isActive = () => activeNotificationUser.current === userId && !signingOut.current;
    migrationOperation.current = true;
    setMigrationBusy(true);
    setMigrationError('');
    try {
      const job = legacyMigration.job ?? await createLocalMigrationJob(
        userId, legacyMigration.groups, migrationChoices, migrationPhotos, migrationLocation,
      );
      const { unsentPhotoNotes } = await runLocalMigration(supabase, job, legacyMigration.groups, isActive, (updated) => {
        setLegacyMigration({ groups: legacyMigration.groups, job: updated });
      }, async () => isActive() && (await refreshRemoteGroupData(userId)).groupsLoaded && isActive());
      // 261223_60b-5: 못 보낸 한마디·날짜는 이전 작업에 남아 있다 → 여행을 열면 새 사진의 저장 대기로 옮겨 다시 보낸다. 안내만
      if (unsentPhotoNotes.length && isActive()) {
        Alert.alert('사진 한마디·날짜를 아직 못 보냈어요', `${unsentPhotoNotes.length}장은 이 휴대폰에 남겨 두었어요. 여행을 열면 다시 보내요.`, [{ text: '확인' }]);
      }
    } catch (error) {
      if (isActive()) setMigrationError(error instanceof Error ? error.message : '이전을 마치지 못했습니다. 다시 시도해 주세요.');
      // A job may have been written just as the account changed.
      if (!isActive()) {
        setMigrationLoadAttempt((attempt) => attempt + 1);
      }
    } finally {
      migrationOperation.current = false;
      setMigrationBusy(false);
    }
  };

  // 261222_54a B안 규격 8-14 이 휴대폰 기록 이전: 제목 → 상태 → 본인 항목(하나만 고르는 목록) → 스위치 줄 → 안내 → 긴 버튼. 진행 중 막대
  const renderLegacyPreview = () => {
    if (legacyMigration === 'error') return <View style={[styles.bCol, styles.bBandTop]}>
      <InlineBand tone="danger" text="이 기기의 기존 기록 또는 이전 상태를 읽지 못했습니다." action={<SmallAction label="다시 읽기" accent floating={false} onPress={retryLegacyMigrationLoad} />} />
    </View>;
    if (!legacyMigration?.groups.length) return null;
    const preview = previewLocalMigration(legacyMigration.groups);
    return <View style={[styles.bCol, styles.bSection]}>
      <BSectionHead title="이 휴대폰에 보관된 기록" />
      <Text style={styles.bMetaCenter}>모임 {preview.groups}개 · 여행 {preview.trips}건 · 지출 {preview.expenses}건 · 사진 {preview.photos}장</Text>
      <Text style={styles.bMetaCenter}>여행 종료 {preview.ended}건 · 정산 완료 {preview.settled}건</Text>
      {legacyMigration.groups.map((item) => <Text key={item.id} style={styles.bSmallCenter}>{item.name} · 여행 {item.trips.length}건</Text>)}
    </View>;
  };

  const renderLocalMigration = () => {
    if (migrationUser !== authUser?.id) return null;
    const lead = (meta?: string) => (
      <View style={[styles.bCol, styles.bPageLead]}>
        <Text style={styles.bTitle} accessibilityRole="header">휴대폰 기록 이전</Text>
        {meta ? <Text style={styles.bMetaCenter}>{meta}</Text> : null}
      </View>
    );
    if (!legacyMigration) return <>{lead()}<View style={[styles.bCol, styles.bBandTop]}><BSkeleton accessibilityLabel="기록 확인 중" /></View></>;
    if (legacyMigration === 'error') return <>{lead()}{renderLegacyPreview()}</>;
    const { groups: originals, job } = legacyMigration;
    if (job && job.userId !== authUser?.id) {
      return lead('다른 계정으로 시작한 이전입니다. 해당 계정으로 로그인하면 진행 상태를 확인할 수 있습니다.');
    }
    if (!originals.length) return lead('이전할 기존 기록이 없습니다.');
    if (job?.complete) return <>
      {lead()}
      <View style={[styles.bCol, styles.bBandTop]}>
        <InlineBand tone="success" text="이전을 완료했습니다. 서버에서 기록을 확인했습니다. 기존 기록과 사진 원본은 이 휴대폰에 보관됩니다." />
        <PrimaryAction label="내 모임 열기" onPress={() => setScreen('groups')} style={styles.bLong} />
      </View>
    </>;

    const photoCount = previewLocalMigration(originals).photos;
    const chosen = (groupId: string, choice: OwnerChoice) => {
      setMigrationChoices((current) => new Map(current).set(groupId, choice));
    };
    const progress = job ? Object.values(job.photoProgress) : [];
    const uploaded = progress.filter(({ status }) => status === 'uploaded').length;
    const failed = progress.filter(({ status }) => status === 'failed').length;
    const bar = job?.includePhotos ? migrationProgress(uploaded, localMigrationPhotos(job).length) : null;
    return <>
      {lead(`받을 계정은 ${authUser?.email ?? ownerNickname}입니다. 옮긴 모임의 소유자는 이 계정이며, 기존 멤버는 초대를 수락한 뒤 계정이 연결됩니다.`)}
      {renderLegacyPreview()}
      {job ? <View style={[styles.bCol, styles.bSection]}>
        <BSectionHead title="선택한 이전 범위" />
        <Text style={styles.bMetaCenter}>
          {job.includePhotos ? `사진 ${localMigrationPhotos(job).length}장 · 위치 ${job.includeLocation ? '포함' : '제외'}` : '사진은 이 휴대폰에 보관'}
        </Text>
        {bar ? <>
          <Text style={styles.bMetaCenter} accessibilityLiveRegion="polite">{bar.line}{failed ? ` · 실패 ${failed}장` : ''}</Text>
          <View style={styles.bProgressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(bar.ratio * 100) }}>
            <View style={[styles.bProgressFill, { width: `${Math.round(bar.ratio * 100)}%` }]} />
          </View>
        </> : null}
        {job.groups.map((item) => <Text key={item.id} style={styles.bSmallCenter}>
          {item.name} · 소유자 {item.members.find(({ id }) => id === item.ownerMemberId)?.name}
        </Text>)}
      </View> : <>
        {originals.map((item) => {
          const choice = migrationChoices.get(item.id);
          return <View key={item.id} style={styles.bSection}>
            <View style={styles.bCol}><BSectionHead title={item.name} /></View>
            <Text style={[styles.bPickLabel, styles.bCol]}>소유자로 연결할 본인 항목</Text>
            <View accessibilityRole="radiogroup">
              {item.members.map((member, index) => (
                <BCheckRow key={member.id} disabled={migrationBusy} label={`${index + 1}. ${member.name}`}
                  checked={Boolean(choice && 'memberId' in choice && choice.memberId === member.id)}
                  onPress={() => chosen(item.id, { memberId: member.id })} />
              ))}
              <BCheckRow disabled={migrationBusy} label="새 본인 항목 추가" checked={Boolean(choice && 'newName' in choice)} onPress={() => chosen(item.id, { newName: '' })} />
            </View>
            {choice && 'newName' in choice ? <View style={styles.bCol}><Field flat label="추가할 본인 이름" placeholder="이름 입력" editable={!migrationBusy}
              value={choice.newName} onChangeText={(newName) => chosen(item.id, { newName })} /></View> : null}
          </View>;
        })}
        {photoCount > 0 ? <View style={styles.bSection}>
          <BSwitchRow label={`사진 ${photoCount}장을 비공개 서버에 저장`} checked={migrationPhotos} disabled={migrationBusy}
            onPress={() => { setMigrationPhotos(!migrationPhotos); setMigrationLocation(false); }} />
          {migrationPhotos ? <>
            <BSwitchRow label="사진에 포함된 위치 정보도 저장" checked={migrationLocation} disabled={migrationBusy} onPress={() => setMigrationLocation(!migrationLocation)} />
            <Text style={[styles.bSmallCenter, styles.bCol]}>위치를 제외하면 JPEG·PNG·WebP 복사본에서 위치 메타데이터를 제거합니다. HEIC·HEIF 원본을 올리려면 위치 포함을 선택해야 합니다.</Text>
          </> : null}
        </View> : null}
      </>}
      <View style={[styles.bCol, styles.bSection]}>
        <Text style={styles.bSmallCenter}>이전 중이나 완료 후에도 기존 기록과 원본 사진은 이 휴대폰에 보관됩니다.</Text>
        {migrationError ? <View style={styles.bBandGap}><InlineBand tone="danger" text={migrationError} /></View> : null}
        <PrimaryAction label={migrationBusy ? '이전 및 서버 확인 중…' : job ? '이전 다시 시도' : '이 계정으로 이전 시작'}
          busy={migrationBusy}
          disabled={!job && originals.some((item) => !migrationChoices.has(item.id))}
          onPress={() => { Keyboard.dismiss(); void startLocalMigration(); }} style={styles.bLong} />
      </View>
    </>;
  };

  // 261222_54a B안 규격 8-14 내 계정·설정: 사진 원 96 → 닉네임 → 이메일 → 사진 버튼 → 프로필 → 내 ID → 화면 테마 → 알림 → 기록 이전 → 로그아웃
  const renderAccountPanel = () => {
    const nicknameUnchanged = nicknameDraft.trim() === (socialProfile?.nickname ?? '').trim();
    return (
    <>
      <View style={[styles.bCol, styles.bPageLead]}>
        <Pressable onPress={() => { void chooseProfilePhoto(); }} disabled={profilePhotoBusy} style={styles.bAvatarPress} accessibilityRole="button" accessibilityLabel={profilePhotoUri ? '프로필 사진 변경' : '프로필 사진 추가'}>
          <BAvatar name={socialProfile?.nickname ?? '모'} uri={profilePhotoUri} size={ROW.avatarL} textSize={ROW.avatarLText} />
        </Pressable>
        <Text style={[styles.bTitle, styles.bTitleAfterAvatar]} accessibilityRole="header">{socialProfile?.nickname ?? '내 프로필'}</Text>
        <Text style={styles.bSmallCenterTight}>{authUser?.email ?? '이메일 정보 없음'}</Text>
        <View style={styles.bSmallRow}>
          <SmallAction label={profilePhotoBusy ? '사진 저장 중…' : profilePhotoUri ? '사진 변경' : '사진 추가'} floating={false} disabled={profilePhotoBusy} onPress={() => { void chooseProfilePhoto(); }} />
          {profilePhotoUri ? <SmallAction label="삭제" accessibilityLabel="프로필 사진 삭제" danger floating={false} disabled={profilePhotoBusy} onPress={removeProfilePhoto} /> : null}
        </View>
        <Text style={styles.bSmallCenterTight}>사진은 이 기기에 저장돼요.</Text>
      </View>

      <View style={[styles.bCol, styles.bSection]}>
        <BSectionHead title="프로필" />
        <View style={styles.bEntryRow}>
          <View style={styles.bEntryField}><Field flat label="닉네임" value={nicknameDraft} onChangeText={updateNicknameDraft} placeholder="닉네임" /></View>
          <SmallAction label={profileBusy ? '저장 중…' : '저장'} accessibilityLabel="닉네임 저장" floating={false} disabled={profileBusy || nicknameUnchanged} onPress={() => { void submitProfile(); }} style={styles.bEntryAction} />
        </View>
        {nicknameMessage ? <Text style={[styles.bRowSmall, nicknameCheckState === 'available' ? styles.bSuccessText : nicknameCheckState === 'checking' ? null : styles.bDangerText]} accessibilityLiveRegion="polite">{nicknameMessage}</Text> : null}
      </View>

      <View style={styles.bSection}>
        <View style={styles.bCol}>
          <BSectionHead title="내 ID" />
          <Text style={styles.bIdText} selectable>{socialProfile?.friend_code ?? '불러오는 중…'}</Text>
          <Text style={styles.bSmallCenterTight}>친구가 이 ID로 나를 찾아 친구 요청을 보낼 수 있어요.</Text>
          <SmallAction label="공유" accessibilityLabel="내 ID 공유" floating={false} onPress={shareMyFriendId} />
        </View>
        <BListRow style={styles.bRowCol} title="친구 관리" sub="친구 찾기와 요청 확인" chevron onPress={() => openFriends()} />
      </View>

      <View style={styles.bSection}>
        <View style={styles.bCol}><BSectionHead title="화면 테마" /></View>
        <ThemePickerCard />
      </View>

      <View style={styles.bSection}>
        <View style={styles.bCol}><BSectionHead title="알림" /></View>
        <BSwitchRow label="알림 받기" sub="친구, 모임, 정산 기기 알림 설정" checked={notificationsEnabled} disabled={profileBusy} onPress={() => { void toggleNotifications(); }} />
        <ExpenseReminderSettingsRows settings={expenseReminderSettings} notificationsEnabled={notificationsEnabled} onChange={changeExpenseReminderSettings} />
        {pushMessage ? <Text style={[styles.bSmallCenter, styles.bCol]} accessibilityLiveRegion="polite">{pushMessage}</Text> : null}
      </View>

      <View style={styles.bSection}>
        {legacyMigration === 'error' || legacyMigration?.groups.length ? (
          <BListRow style={styles.bRowCol} title="이 휴대폰 기록 이전" chevron onPress={openLocalMigration} />
        ) : null}
        <SmallAction label={authBusy ? '로그아웃 중…' : '로그아웃'} floating={false} disabled={authBusy} onPress={() => { void signOut(); }} />
        <Text style={[styles.bSmallCenter, styles.bCol]}>여행 기록은 현재 이 기기에 저장돼요.</Text>
      </View>
    </>
    );
  };

  // 261222_54a B안 규격 8-13 알림: 제목 → 모임 알림(↻) → 친구 알림. 줄 사이 8, 선 없음. 읽지 않음 = 왼쪽 8 점 accent + 제목 굵게
  const renderNotificationsPanel = () => {
    const allEmpty = groupNotificationState === 'ready' && groupNotifications.length === 0 && notificationState === 'ready' && friendNotifications.length === 0;
    const row = (key: string, opts: { title: string; body: string; date: string; read: boolean; onPress: () => void; label: string; actions?: ReactNode }) => (
      <View key={key} style={styles.bNoticeRow}>
        <Pressable onPress={opts.onPress} style={({ pressed }) => [styles.bNoticeMain, pressed && styles.bPressed]} accessibilityRole="button" accessibilityLabel={opts.label}>
          <View style={styles.bNoticeDotSlot}>{opts.read ? null : <View style={styles.bNoticeDot} />}</View>
          <View style={styles.bListMain}>
            <Text style={[styles.bRowName, !opts.read && styles.bNoticeUnread]}>{opts.title}</Text>
            <Text style={styles.bRowMeta}>{opts.body}</Text>
            <Text style={styles.bRowSmall}>{opts.date}</Text>
          </View>
        </Pressable>
        {opts.actions ? <View style={styles.bNoticeActions}>{opts.actions}</View> : null}
      </View>
    );
    return (
    <>
      <View style={[styles.bCol, styles.bPageLead]}>
        <Text style={styles.bTitle} accessibilityRole="header">알림</Text>
      </View>
      {/* 261223_55 (점검 2): 제목 아래 36 */}
      {allEmpty ? <View style={styles.bAfterTitle}><BEmpty title="아직 알림이 없어요" meta="친구 요청이나 모임 소식이 오면 여기에 표시돼요." /></View> : <>
      <View style={styles.bSection}>
        <View style={styles.bCol}><BSectionHead title="모임 알림" count={groupNotifications.length ? `${groupNotifications.length}개` : undefined} onRefresh={() => { void refreshGroupNotifications(); }} /></View>
        {groupNotificationState === 'loading' ? <View style={styles.bCol}><BSkeleton accessibilityLabel="모임 알림 불러오는 중" /></View> : null}
        {groupNotificationState === 'error' ? <View style={styles.bCol}><InlineBand tone="danger" text="모임 알림을 불러오지 못했어요." action={<SmallAction label="다시 시도" accent floating={false} onPress={() => { void refreshGroupNotifications(); }} />} /></View> : null}
        {groupNotificationState === 'ready' && groupNotifications.length === 0 ? <Text style={[styles.bMetaCenter, styles.bCol]}>새 모임 알림이 없어요.</Text> : null}
        {groupNotificationState === 'ready' && groupNotifications.map((notification) => {
          const isInvitation = notification.type === 'group_invitation';
          const isAccepted = notification.type === 'invitation_accepted';
          const isTripStarted = notification.type === 'trip_started';
          const isTripCreated = notification.type === 'trip_created';
          const isTripStartPrompt = notification.type === 'trip_start_prompt';
          const isSettlementRequested = notification.type === 'settlement_requested';
          const promptGroup = isTripStartPrompt ? groups.find((item) => item.id === notification.groupId) : undefined;
          const promptMemberId = promptGroup && authUser?.id
            ? Object.entries(remoteMemberAccounts[promptGroup.id] ?? {}).find(([, userId]) => userId === authUser.id)?.[0]
            : undefined;
          const canStartPromptTrip = Boolean(authUser && promptMemberId && remoteGroupSnapshotState === 'ready' && remoteMemberStatuses[notification.groupId]?.[promptMemberId] === 'active');
          if (isTripStartPrompt && !canStartPromptTrip) return null;
          const title = isSettlementRequested ? '정산 요청' : isTripStartPrompt ? '여행 시작할까요?' : isTripCreated ? '새 여행이 추가됐어요' : isTripStarted ? '여행 시작' : isInvitation ? '모임 초대' : isAccepted ? '초대 수락' : '모임 탈퇴';
          const body = isSettlementRequested
            ? `${notification.memberName}님이 ${notification.groupName} 모임의 ${notification.tripName} 정산을 요청했어요. 보낼 금액을 확인해 주세요.`
            : isTripCreated
            ? `${notification.groupName} 모임에 ${notification.tripName} 여행이 추가됐어요. 여행 상세를 확인해 보세요.`
            : isTripStarted
            ? `${notification.tripName} 여행이 시작됐어요.`
            : isTripStartPrompt
              ? `${notification.tripName} 여행 예정일이에요. 시작하려면 아래 버튼을 눌러 주세요.`
            : isInvitation
              ? notification.groupName + ' 모임에 ' + notification.memberName + ' 이름으로 초대됐어요. 모임 탭에서 내용을 확인하고 수락할 수 있어요.'
              : isAccepted
                ? notification.groupName + ' 모임 초대를 ' + notification.memberName + '님이 수락했어요.'
                : notification.groupName + '에서 ' + notification.memberName + '님이 탈퇴했어요.';
          const isRead = Boolean(notification.readAt);
          const open = () => { void openGroupNotification(notification); };
          return row(notification.id, {
            title, body, read: isRead, onPress: open,
            date: new Date(notification.createdAt).toLocaleString('ko-KR'),
            label: title + ': ' + body + (isRead ? ', 읽음' : ', 읽지 않음'),
            actions: isTripStartPrompt
              ? <SmallAction label={tripStartBusy ? '여행 시작 중…' : '여행 시작'} accent floating={false} disabled={tripStartBusy} onPress={() => { void markGroupNotificationAsRead(notification.id); confirmStartTrip(notification.groupDbId, notification.groupId, notification.tripId); }} />
              : isInvitation ? <SmallAction label="초대 확인" accent floating={false} onPress={open} />
                : isSettlementRequested ? <SmallAction label="정산 확인" accent floating={false} onPress={open} /> : undefined,
          });
        })}
      </View>
      <View style={styles.bSection}>
        <View style={styles.bCol}><BSectionHead title="친구 알림" count={friendNotifications.length ? `${friendNotifications.length}개` : undefined} /></View>
        {notificationState === 'loading' ? <View style={styles.bCol}><BSkeleton accessibilityLabel="친구 알림 불러오는 중" /></View> : null}
        {notificationState === 'error' ? <View style={styles.bCol}><InlineBand tone="danger" text={notificationMessage || '알림을 불러오지 못했어요.'} action={<SmallAction label="다시 시도" accent floating={false} onPress={() => { void refreshFriendNotifications(); }} />} /></View> : null}
        {notificationState === 'ready' && friendNotifications.length === 0 ? <Text style={[styles.bMetaCenter, styles.bCol]}>친구 요청이 오거나 수락되면 여기에 표시돼요.</Text> : null}
        {notificationState === 'ready' && friendNotifications.map((notification) => {
          const pendingRequest = notification.kind === 'friend_request'
            ? socialData?.requests.find((request) => request.id === notification.source_request_id && request.direction === 'incoming')
            : null;
          const isFriend = (socialData?.friends ?? []).some((friend) => friend.user_id === notification.actor_user_id);
          return row(notification.id, {
            title: notification.kind === 'friend_request' ? '친구 요청' : '친구 요청 수락',
            body: notification.kind === 'friend_request'
              ? `${notification.actor_nickname}님이 친구 요청을 보냈어요.`
              : `${notification.actor_nickname}님이 친구 요청을 수락했어요.`,
            date: new Date(notification.created_at).toLocaleString('ko-KR'),
            read: Boolean(notification.read_at),
            onPress: () => openFriendNotification(notification),
            label: `${notification.actor_nickname}님의 ${notification.kind === 'friend_request' ? '친구 요청' : '친구 수락'} 알림${notification.read_at ? '' : ', 읽지 않음'}`,
            actions: pendingRequest ? <>
              <SmallAction label="수락" accent floating={false} disabled={friendBusy} onPress={() => { void handleFriendRequest(pendingRequest.id, true, notification.id); }} />
              <SmallAction label="거절" floating={false} disabled={friendBusy} onPress={() => { void handleFriendRequest(pendingRequest.id, false, notification.id); }} />
            </> : notification.kind === 'friend_request' ? <Text style={styles.bRowSmall}>{isFriend ? '이미 친구가 되었어요.' : '요청을 처리했거나 취소했어요.'}</Text> : undefined,
          });
        })}
      </View>
      </>}
      {notificationState === 'ready' && notificationMessage ? <Text style={[styles.bSmallCenter, styles.bCol]} accessibilityLiveRegion="polite">{notificationMessage}</Text> : null}
    </>
    );
  };

  // 261222_54a B안 규격 8-12 친구: 제목 → 내 ID + 공유 → 긴 버튼 "친구 추가"(시트) → 알약 세 개 → 목록 줄. 삭제는 줄을 누르면 열리는 시트
  const renderFriendsPanel = () => {
    const requests = socialData?.requests ?? [];
    const friends = visibleFriends;
    const incoming = requests.filter((request) => request.direction === 'incoming');
    const outgoing = requests.filter((request) => request.direction === 'outgoing');
    const tabs = [
      ['friends', `친구 ${friends.length}`, `친구 ${friends.length}명`],
      ['received', `받은 요청 ${incoming.length}`, incoming.length > 0 ? `받은 요청 ${incoming.length}개, 확인 필요` : '받은 요청 0개'],
      ['sent', `보낸 요청 ${outgoing.length}`, `보낸 요청 ${outgoing.length}개`],
    ] as const;
    // 261224_64 규격 8-12: 제목 줄("친구 8명", 오른쪽 "친구 추가") → 둘째 줄(내 ID + 공유) → 글자 탭 → 얼굴 앨범 / 요청 줄
    return <>
      <View style={[styles.bCol, styles.bTabLead]}>
        <TabTitleRow title="친구" count={friends.length > 0 ? `${friends.length}명` : undefined} stacked={isLargeFontScale(windowSize.fontScale)}
          right={friends.length > 0 ? <SmallFilledButton label="친구 추가" onPress={() => setFriendSearchVisible(true)} /> : null} />
        <TabSecondRow text={`내 ID ${socialProfile?.friend_code ?? '불러오는 중…'}`} actionLabel="공유" actionA11y={`내 ID ${socialProfile?.friend_code ?? ''} 공유`} onAction={shareMyFriendId} />
        <View style={styles.bFriendTabs} accessibilityRole="tablist">
          {tabs.map(([section, label, a11y]) => {
            const selected = friendSection === section;
            const alert = section === 'received' && incoming.length > 0;
            return (
              <Pressable key={section} onPress={() => setFriendSection(section)} style={({ pressed }) => [styles.bFriendTab, pressed && styles.bPressed]}
                accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={a11y}>
                <Text style={[styles.bFriendTabText, selected && styles.bFriendTabSelected, alert && styles.bAccentText]}>{label}</Text>
                {alert ? <View style={styles.bFriendTabDot} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
      {friendMessage ? <Text style={[styles.bSmallCenter, styles.bCol]} accessibilityLiveRegion="polite">{friendMessage}</Text> : null}
      {friendSection === 'friends' ? (friends.length === 0 ? (
        <TabEmpty title="아직 연결된 친구가 없어요" body="친구 ID로 찾거나 내 ID를 보내 보세요." columnStyle={styles.bCol}>
          <PrimaryAction label="친구 추가" onPress={() => setFriendSearchVisible(true)} style={styles.bLong} />
        </TabEmpty>
      ) : (
        <View style={styles.bFriendAlbum}>
          <FriendAlbum
            width={windowSize.width}
            fontScale={windowSize.fontScale}
            friends={friends.map((friend) => {
              const dummy = isDevDummyFriendId(friend.user_id);
              // "함께 N번": 기기에 있는 모임 정보로만(참여 중 계정·떠난 여행). 멤버 확인 중·실패면 비움
              const together = dummy ? null : friendTogetherLine({
                friendUserId: friend.user_id, groups, memberAccounts: remoteMemberAccounts, memberStatuses: remoteMemberStatuses,
                membersReady: remoteGroupSnapshotState === 'ready', now: tripDateNow,
              });
              return {
                id: friend.user_id,
                name: friend.nickname,
                line: together?.text,
                tag: dummy ? '더미' : undefined,
                a11y: dummy ? `${friend.nickname}, 더미` : together ? `${friend.nickname}, ${together.a11y}` : friend.nickname,
                onPress: dummy ? undefined : () => setFriendSheet(friend),
              };
            })}
          />
        </View>
      )) : null}
      <View style={styles.bListTop}>
        {friendSection === 'received' ? <>
          {incoming.length === 0 ? <Text style={[styles.bInkLine, styles.bCol]}>새로 받은 친구 요청이 없어요.</Text> : null}
          {incoming.map((request) => (
            <BListRow key={request.id} style={styles.bRowCol} leading={<BAvatar name={request.nickname} />} title={request.nickname} sub={request.friend_code}
              right={<SmallAction label="수락" accessibilityLabel={`${request.nickname} 친구 요청 수락`} accent floating={false} disabled={friendBusy} onPress={() => { void handleFriendRequest(request.id, true); }} />}
              below={<View style={styles.bInlineActions}><SmallAction label="거절" accessibilityLabel={`${request.nickname} 친구 요청 거절`} floating={false} disabled={friendBusy} onPress={() => { void handleFriendRequest(request.id, false); }} /></View>} />
          ))}
        </> : null}
        {friendSection === 'sent' ? <>
          {outgoing.length === 0 ? <Text style={[styles.bInkLine, styles.bCol]}>기다리는 친구 요청이 없어요.</Text> : null}
          {outgoing.map((request) => (
            <BListRow key={request.id} style={styles.bRowCol} leading={<BAvatar name={request.nickname} />} title={request.nickname} sub={`${request.friend_code} · 수락 대기 중`}
              right={<SmallAction label="요청 취소" accessibilityLabel={`${request.nickname} 친구 요청 취소`} floating={false} disabled={friendBusy} onPress={() => { void handleCancelFriendRequest(request.id); }} />} />
          ))}
        </> : null}
      </View>
      {__DEV__ ? <View style={[styles.bCol, styles.bSection]}>
        <SmallAction
          label={devDummyFriends.length > 0 ? '더미 친구 지우기 (개발용)' : '더미 친구 채우기 (개발용)'}
          floating={false}
          onPress={() => setDevDummyFriendsFilled(devDummyFriends.length === 0)}
        />
        <SmallAction label="지도 3D 비교 (개발용)" floating={false} onPress={() => setDevMapPocOpen(true)} />
      </View> : null}
      {__DEV__ && devMapPocOpen ? <Modal visible animationType="slide" onRequestClose={() => setDevMapPocOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: appTheme.bg }}>
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <MapMemoryPoc
              photos={buildDevMapPocPhotos(
                tripMapRepresentatives.map(({ group: photoGroup, trip: photoTrip, photo, geotaggedCount }) => ({
                  key: `${photoGroup.id}-${photoTrip.id}-${photo.id}`,
                  uri: photo.uri,
                  latitude: photo.latitude,
                  longitude: photo.longitude,
                  title: photoTrip.name,
                  description: `${photoGroup.name} · ${photoTrip.destination}`,
                  count: geotaggedCount,
                })),
                tripRecords.flatMap(({ trip: photoTrip }) => (photoTrip.photos ?? []).map((photo) => photo.uri)).slice(0, 4),
                Image.resolveAssetSource(brandMark)?.uri,
              )}
              onClose={() => setDevMapPocOpen(false)}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal> : null}
      {/* 친구 찾기 시트: 제목 → 입력칸 → 긴 버튼 → 찾은 사람 줄 */}
      <BSheet visible={friendSearchVisible && screen === 'friends'} title="친구 ID로 찾기" onClose={() => setFriendSearchVisible(false)}>
        <Field flat label="친구 ID" value={friendCodeDraft} onChangeText={(value) => { setFriendCodeDraft(value); setFriendSearchResult(null); setFriendMessage(''); }} placeholder="예: MG-A1B2C3D4" autoCapitalize="characters" inputRef={friendCodeInput} returnKeyType="search" onSubmitEditing={() => { void findFriend(); }} />
        <PrimaryAction label={friendBusy ? '확인 중…' : '친구 찾기'} busy={friendBusy} onPress={() => { void findFriend(); }} />
        {friendMessage ? <Text style={styles.bSmallCenter} accessibilityLiveRegion="polite">{friendMessage}</Text> : null}
        {friendSearchResult ? (
          <BListRow style={styles.bSheetRow} leading={<BAvatar name={friendSearchResult.nickname} />} title={friendSearchResult.nickname} sub={friendSearchResult.friend_code}
            right={friendSearchResult.relation_status === 'accepted' ? <Text style={styles.bRowSmall}>친구</Text>
              : friendSearchResult.relation_status === 'pending' ? <SmallAction label="요청 확인" floating={false} onPress={() => { setFriendSearchVisible(false); setFriendSection(requests.some((request) => request.user_id === friendSearchResult.user_id && request.direction === 'incoming') ? 'received' : 'sent'); }} />
                : <SmallAction label="요청 보내기" accent floating={false} disabled={friendBusy} onPress={() => { void requestFriend(friendSearchResult.friend_code); }} />} />
        ) : null}
      </BSheet>
      {/* 친구 줄을 누르면: 친구 삭제는 시트의 danger 글자 버튼(기존 확인 창) */}
      <BSheet visible={Boolean(friendSheet) && screen === 'friends'} title={friendSheet?.nickname ?? ''} onClose={() => setFriendSheet(null)}>
        <Text style={styles.bMetaCenter}>{friendSheet?.friend_code}</Text>
        <SmallAction label="친구 삭제" accessibilityLabel={`${friendSheet?.nickname ?? ''} 친구 삭제`} danger floating={false} disabled={friendBusy} onPress={() => {
          const target = friendSheet;
          setFriendSheet(null);
          if (target) setTimeout(() => handleRemoveFriend(target), Platform.OS === 'ios' ? 350 : 0);
        }} />
      </BSheet>
    </>;
  };

  // 261222_54c B안 규격 8-15: 비밀번호 조건 목록 small (충족 = successText 체크, 아니면 muted 점)
  const renderPasswordRequirements = (password: string, doneSuffix: boolean) => (
    <View style={styles.bReqList}>
      {getSignupPasswordRequirements(password).map((requirement) => (
        <View
          key={requirement.id}
          style={styles.bReqRow}
          accessible
          accessibilityLabel={requirement.met ? `${requirement.label} 완료` : requirement.label}
        >
          <Text style={[styles.bReqMark, requirement.met && styles.bSuccessText]}>{requirement.met ? '✓' : '·'}</Text>
          <Text style={[styles.bRowSmall, requirement.met && styles.bSuccessText]}>
            {requirement.met && doneSuffix ? `${requirement.label} 완료` : requirement.label}
          </Text>
        </View>
      ))}
    </View>
  );

  // 261222_54c 규격 8-15: 제목 title → 설명 meta (가운데)
  const renderAuthLead = (title: string, description?: ReactNode, withMark = false) => (
    <View style={styles.bAuthLead}>
      {/* 261224_62 규격 8-15: 로그인만 로고 그림 56 → 10 → 제목. 키보드가 올라오거나 창 높이 760 미만이면 숨김. 그림은 읽지 않음 */}
      {withMark && !keyboardShown && windowSize.height >= 760 ? <View style={styles.bAuthMark}><BrandEmblem size={56} /></View> : null}
      <Text style={styles.bTitle} accessibilityRole="header">{title}</Text>
      {description ? <Text style={styles.bMetaCenter}>{description}</Text> : null}
    </View>
  );

  const renderPasswordReset = (step: PasswordResetStep) => {
    // 규격 8-15: 탭바·머리줄 없음, 뒤로는 왼쪽 위
    const header = (
      <View style={styles.bAuthBackRow}>
        <ScreenBackButton
          onPress={step === 'new-password' ? confirmLeavePasswordRecovery : step === 'code' ? backToResetRequest : leavePasswordReset}
          disabled={resetBusy !== null}
        />
      </View>
    );
    if (step === 'request') {
      const emailFormatError = resetError === PASSWORD_RESET_MESSAGES.invalidEmail;
      return (
        <>
          {header}
          {renderAuthLead('비밀번호 찾기', '가입한 이메일을 적어 주세요. 새 비밀번호를 정할 수 있는 6자리 인증번호를 보내 드려요.')}
          <View style={styles.bAuthForm}>
            <Field
              flat
              label="이메일"
              value={resetEmail}
              onChangeText={(value) => {
                setResetEmail(value);
                if (resetError) setResetError('');
              }}
              placeholder="이메일 주소"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              editable={resetBusy === null}
              inputRef={resetEmailInput}
              returnKeyType="send"
              onSubmitEditing={() => { void requestPasswordReset(); }}
              onFocus={() => scrollFocusedInputIntoView(resetEmailInput.current)}
              error={emailFormatError ? resetError : undefined}
            />
            {resetError && !emailFormatError ? <View style={styles.bAuthBand}><InlineBand tone="danger" text={resetError} /></View> : null}
            <PrimaryAction
              label={resetBusy === 'send' ? '보내는 중…' : '인증번호 받기'}
              onPress={() => { void requestPasswordReset(); }}
              busy={resetBusy === 'send'}
              disabled={resetBusy !== null}
            />
            <SmallAction label="로그인으로 돌아가기" floating={false} onPress={leavePasswordReset} disabled={resetBusy !== null} style={styles.bAuthSmall} />
          </View>
        </>
      );
    }
    if (step === 'code') {
      const codeExpired = resetCodeSecondsRemaining <= 0;
      const resendLocked = resetResendSecondsRemaining > 0;
      return (
        <>
          {header}
          {renderAuthLead('인증번호 입력', <>입력한 주소로 가입된 계정이 있으면 6자리 인증번호를 보냈어요. 메일함과 스팸함을 확인해 주세요.{'\n'}<Text style={styles.bMetaStrong}>{resetRequestedEmail}</Text></>)}
          {resetNotice ? <Text style={[styles.bSmallCenter, styles.bSuccessText]} accessibilityLiveRegion="polite">{resetNotice}</Text> : null}
          <View style={styles.bAuthForm}>
            <Field
              flat
              label="인증번호"
              value={resetCode}
              onChangeText={(value) => {
                const code = sanitizeOtpInput(value);
                setResetCode(code);
                if (resetError) setResetError('');
                if (code.length === 6 && !codeExpired) void verifyPasswordResetCode(code);
              }}
              placeholder="6자리 숫자"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              inputStyle={styles.bOtpInput}
              editable={resetBusy !== 'verify'}
              inputRef={resetCodeInput}
              onSubmitEditing={() => { void verifyPasswordResetCode(resetCode); }}
              onFocus={() => scrollFocusedInputIntoView(resetCodeInput.current)}
              error={resetError === PASSWORD_RESET_MESSAGES.invalidCode ? resetError : undefined}
            />
            {codeExpired ? (
              <Text style={[styles.bMetaCenter, styles.bDangerText, styles.bAuthTimer]} accessibilityRole="alert">시간이 끝났어요</Text>
            ) : (
              <Text style={[styles.bMetaCenter, styles.bAuthTimer]}>남은 시간 {formatResetCountdown(resetCodeSecondsRemaining)}</Text>
            )}
            {resetError && resetError !== PASSWORD_RESET_MESSAGES.invalidCode ? <View style={styles.bAuthBand}><InlineBand tone="danger" text={resetError} /></View> : null}
            <PrimaryAction
              label={resetBusy === 'verify' ? '확인 중…' : '확인'}
              onPress={() => { void verifyPasswordResetCode(resetCode); }}
              busy={resetBusy === 'verify'}
              disabled={resetBusy !== null || codeExpired || resetCode.length !== 6}
            />
            <SmallAction
              label={resetBusy === 'send' ? '보내는 중…' : resendLocked
                ? `인증번호 다시 받기 ${formatResetCountdown(resetResendSecondsRemaining)}`
                : '인증번호 다시 받기'}
              floating={false}
              onPress={() => { void resendPasswordResetCode(); }}
              disabled={resetBusy !== null || resendLocked}
              style={styles.bAuthSmall}
            />
            <View style={styles.bAuthSwitch}>
              <Text style={styles.bMetaCenter}>이메일을 잘못 입력했나요?</Text>
              <SmallAction label="수정하기" accent floating={false} onPress={backToResetRequest} disabled={resetBusy !== null} />
            </View>
            <SmallAction label="로그인으로 돌아가기" floating={false} onPress={leavePasswordReset} disabled={resetBusy !== null} style={styles.bAuthSmallTight} />
          </View>
        </>
      );
    }
    const mismatch = resetNewPasswordConfirmation.length > 0 && resetNewPassword !== resetNewPasswordConfirmation;
    const canSubmit = getSignupPasswordError(resetNewPassword, resetNewPasswordConfirmation) === null;
    return (
      <>
        {header}
        {renderAuthLead('새 비밀번호', '앞으로 로그인할 때 쓸 비밀번호를 정해 주세요.')}
        <View style={styles.bAuthForm}>
          <Field
            flat
            label="새 비밀번호"
            value={resetNewPassword}
            onChangeText={(value) => {
              setResetNewPassword(value);
              if (resetError) setResetError('');
            }}
            placeholder="새 비밀번호"
            secureTextEntry={!resetNewPasswordVisible}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            editable={resetBusy === null}
            inputRef={resetPasswordInput}
            returnKeyType="next"
            trailingActionLabel={resetNewPasswordVisible ? '숨기기' : '보기'}
            onTrailingActionPress={() => setResetNewPasswordVisible((visible) => !visible)}
            onSubmitEditing={() => resetConfirmationInput.current?.focus()}
            onFocus={() => scrollFocusedInputIntoView(resetPasswordInput.current)}
          />
          {renderPasswordRequirements(resetNewPassword, true)}
          <Field
            flat
            label="비밀번호 확인"
            value={resetNewPasswordConfirmation}
            onChangeText={(value) => {
              setResetNewPasswordConfirmation(value);
              if (resetError) setResetError('');
            }}
            placeholder="비밀번호를 한 번 더 입력해 주세요"
            secureTextEntry={!resetConfirmationVisible}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            editable={resetBusy === null}
            inputRef={resetConfirmationInput}
            returnKeyType="done"
            trailingActionLabel={resetConfirmationVisible ? '숨기기' : '보기'}
            onTrailingActionPress={() => setResetConfirmationVisible((visible) => !visible)}
            onSubmitEditing={() => { void submitNewPassword(); }}
            onFocus={() => scrollFocusedInputIntoView(resetConfirmationInput.current)}
            error={mismatch ? '비밀번호 확인이 일치하지 않아요.' : undefined}
          />
          {resetError ? <View style={styles.bAuthBand}><InlineBand tone="danger" text={resetError} /></View> : null}
          <PrimaryAction
            label={resetBusy === 'update' ? '바꾸는 중…' : '비밀번호 바꾸기'}
            onPress={() => { void submitNewPassword(); }}
            busy={resetBusy === 'update'}
            disabled={resetBusy !== null || !canSubmit}
          />
          <SmallAction label="그만두고 로그인으로" floating={false} onPress={confirmLeavePasswordRecovery} disabled={resetBusy !== null} style={styles.bAuthSmall} />
        </View>
      </>
    );
  };

  const EMAIL_DOMAINS = ['gmail.com', 'naver.com', 'daum.net', 'hanmail.net', 'outlook.com', 'custom'];
  const pickEmailDomain = (domain: string) => {
    setAuthEmailDomain(domain);
    setShowEmailDomainOptions(false);
    // Let the selected domain render first, then continue to the
    // next field and keep it visible above the keyboard.
    setTimeout(() => {
      const nextInput = domain === 'custom'
        ? authEmailDomainInput.current
        : authPasswordInput.current;
      nextInput?.focus();
      scrollFocusedInputIntoView(nextInput);
    }, 160);
  };

  const renderAuthPanel = () => (
    <>
      {authUser ? renderAuthLead('내 계정', '이 계정의 모임과 여행은 이 기기에 따로 저장됩니다.')
        : passwordResetStep || authVerificationPending ? null
        : authMode === 'sign-up' ? renderAuthLead('회원가입')
        // 규격 8-15 로그인: title "모여Go" → meta
        : renderAuthLead('모여Go', '로그인하고 함께한 순간을 기록해 보세요.', true)}
      {!isSupabaseConfigured ? (
        <View style={styles.bAuthForm}>
          <InlineBand tone="warn" text="Supabase 프로젝트 설정이 필요해요. 프로젝트 URL과 publishable key를 로컬 .env에 설정한 뒤 앱을 다시 실행해 주세요." />
        </View>
      ) : authUser ? (
        <View style={styles.bAuthForm}>
          <Text style={styles.bSmallCenterTight}>로그인된 계정</Text>
          <Text style={[styles.bMetaCenter, styles.bInkText]}>{authUser.email ?? '이메일 정보 없음'}</Text>
          <PrimaryAction label={authBusy ? '로그아웃 중…' : '로그아웃'} onPress={() => { void signOut(); }} busy={authBusy} style={styles.bLong} />
        </View>
      ) : passwordResetStep ? renderPasswordReset(passwordResetStep) : (
        authVerificationPending ? (
          <>
            {renderAuthLead('이메일 인증', `${authVerificationEmail}로 보낸 6자리 인증번호를 입력해 주세요.`)}
            <View style={styles.bAuthForm}>
              <Field
                flat
                label="인증번호"
                value={authOtp}
                onChangeText={(value) => setAuthOtp(value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6자리 숫자"
                keyboardType="number-pad"
                inputRef={authOtpInput}
                inputStyle={styles.bOtpInput}
                onFocus={() => scrollFocusedInputIntoView(authOtpInput.current)}
              />
              {authOtpSecondsRemaining > 0 ? (
                <Text style={[styles.bMetaCenter, styles.bAuthTimer]}>남은 시간 {formatAuthCountdown(authOtpSecondsRemaining)}</Text>
              ) : (
                <Text style={[styles.bMetaCenter, styles.bDangerText, styles.bAuthTimer]}>시간이 끝났어요</Text>
              )}
              <PrimaryAction
                label={authBusy ? '확인 중…' : '이메일 인증하기'}
                onPress={() => { void verifySignupOtp(); }}
              />
              <SmallAction
                label={authBusy ? '전송 중…' : authResendSecondsRemaining > 0
                  ? `인증번호 다시 받기 ${formatAuthCountdown(authResendSecondsRemaining)}`
                  : '인증번호 다시 받기'}
                accessibilityLabel="인증번호 다시 보내기"
                floating={false}
                onPress={() => { void resendSignupOtp(); }}
                disabled={authBusy || authResendSecondsRemaining > 0}
                style={styles.bAuthSmall}
              />
              <View style={styles.bAuthSwitch}>
                <Text style={styles.bMetaCenter}>이메일을 잘못 입력했나요?</Text>
                <SmallAction label="수정하기" accent floating={false} onPress={returnToSignupForm} />
              </View>
              <Text style={styles.bSmallCenter}>번호가 오지 않으면 스팸함을 확인하고, 시간이 끝난 뒤 새 번호를 요청해 주세요.</Text>
              <Text style={styles.bSmallCenter}>이메일 인증을 완료해야 앱에 로그인할 수 있어요.</Text>
            </View>
          </>
        ) : (
          <View style={styles.bAuthForm}>
            {authMode === 'sign-up' ? (
              <Field
                flat
                label="이름 (선택)"
                value={authName}
                onChangeText={setAuthName}
                placeholder="앱에서 사용할 이름"
                inputRef={authNameInput}
                returnKeyType="next"
                onSubmitEditing={() => authEmailInput.current?.focus()}
                onFocus={() => scrollFocusedInputIntoView(authNameInput.current)}
              />
            ) : null}
            {authMode === 'sign-up' ? (
              // 규격 8-15 가입: 이메일 아이디 + 도메인(누르는 칸, 시트로 고르기). 칸 모양은 4-2 입력칸(아래 선)
              <View style={styles.bField}>
                <Text style={styles.bFieldLabel}>이메일</Text>
                <View style={[styles.bEmailRow, emailComposerFocused && styles.bFieldFocused]}>
                  <TextInput
                    ref={authEmailInput}
                    value={authEmailLocal}
                    onChangeText={(value) => setAuthEmailLocal(value.replace(/[@\s]/g, ''))}
                    placeholder="이메일 아이디"
                    placeholderTextColor={theme.placeholder} selectionColor={theme.focusEdge} cursorColor={theme.focusEdge} keyboardAppearance={theme.keyboardAppearance}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => authEmailDomain === 'custom'
                      ? authEmailDomainInput.current?.focus()
                      : authPasswordInput.current?.focus()}
                    onFocus={() => { setEmailComposerFocused(true); scrollFocusedInputIntoView(authEmailInput.current); }}
                    onBlur={() => setEmailComposerFocused(false)}
                    style={[styles.bEmailLocal, inputFont]}
                    accessibilityLabel="이메일 아이디"
                  />
                  <Text style={styles.bEmailAt}>@</Text>
                  {authEmailDomain === 'custom' ? (
                    <>
                      <TextInput
                        ref={authEmailDomainInput}
                        value={authEmailCustomDomain}
                        onChangeText={(value) => setAuthEmailCustomDomain(value.replace(/[@\s]/g, ''))}
                        placeholder="직접 입력"
                        placeholderTextColor={theme.placeholder} selectionColor={theme.focusEdge} cursorColor={theme.focusEdge} keyboardAppearance={theme.keyboardAppearance}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        returnKeyType="next"
                        onSubmitEditing={() => authPasswordInput.current?.focus()}
                        onFocus={() => { setEmailComposerFocused(true); scrollFocusedInputIntoView(authEmailDomainInput.current); }}
                        onBlur={() => setEmailComposerFocused(false)}
                        style={[styles.bEmailCustom, inputFont]}
                        accessibilityLabel="이메일 도메인 직접 입력"
                      />
                      <Pressable
                        onPress={() => { Keyboard.dismiss(); setShowEmailDomainOptions((open) => !open); }}
                        style={({ pressed }) => [styles.bIconButton, pressed && styles.bPressedRound]}
                        accessibilityRole="button"
                        accessibilityLabel="이메일 도메인 목록 열기"
                      >
                        <Text style={styles.bEmailChevron}>⌄</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable
                      onPress={() => { Keyboard.dismiss(); setShowEmailDomainOptions((open) => !open); }}
                      style={({ pressed }) => [styles.bEmailDomain, pressed && styles.bPressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`이메일 도메인 ${authEmailDomain}, 변경하기`}
                    >
                      <Text style={styles.bRowName}>{authEmailDomain}</Text>
                      <Text style={styles.bEmailChevron}>⌄</Text>
                    </Pressable>
                  )}
                </View>
                <BSheet visible={showEmailDomainOptions} title="이메일 도메인" onClose={() => setShowEmailDomainOptions(false)}>
                  {EMAIL_DOMAINS.map((domain) => (
                    <BCheckRow
                      key={domain}
                      label={domain === 'custom' ? '직접 입력' : `@${domain}`}
                      checked={authEmailDomain === domain}
                      onPress={() => pickEmailDomain(domain)}
                    />
                  ))}
                </BSheet>
              </View>
            ) : (
              <Field
                flat
                label="이메일"
                value={authEmail}
                onChangeText={setAuthEmail}
                placeholder="이메일 주소"
                keyboardType="email-address"
                inputRef={authEmailInput}
                returnKeyType="next"
                onSubmitEditing={() => authPasswordInput.current?.focus()}
                onFocus={() => scrollFocusedInputIntoView(authEmailInput.current)}
              />
            )}
            <Field
              flat
              label="비밀번호"
              value={authPassword}
              onChangeText={setAuthPassword}
              placeholder="비밀번호"
              secureTextEntry={!authPasswordVisible}
              inputRef={authPasswordInput}
              returnKeyType={authMode === 'sign-up' ? 'next' : 'done'}
              trailingActionLabel={authPasswordVisible ? '숨기기' : '보기'}
              onTrailingActionPress={() => setAuthPasswordVisible((visible) => !visible)}
              onSubmitEditing={() => authMode === 'sign-up'
                ? authPasswordConfirmationInput.current?.focus()
                : Keyboard.dismiss()}
              onFocus={() => scrollFocusedInputIntoView(authPasswordInput.current)}
            />
            {authMode === 'sign-in' ? (
              // 규격 8-15: 오른쪽 정렬 이어지는 글자 버튼
              <SmallAction label="비밀번호를 잊으셨나요?" accent floating={false} onPress={openPasswordReset} disabled={authBusy} style={styles.bAuthForgot} />
            ) : null}
            {authMode === 'sign-up' ? (
              <>
                {renderPasswordRequirements(authPassword, false)}
                <Field
                  flat
                  label="비밀번호 확인"
                  value={authPasswordConfirmation}
                  onChangeText={setAuthPasswordConfirmation}
                  placeholder="비밀번호를 한 번 더 입력해 주세요"
                  secureTextEntry={!authPasswordConfirmationVisible}
                  inputRef={authPasswordConfirmationInput}
                  returnKeyType="done"
                  trailingActionLabel={authPasswordConfirmationVisible ? '숨기기' : '보기'}
                  onTrailingActionPress={() => setAuthPasswordConfirmationVisible((visible) => !visible)}
                  onSubmitEditing={() => { void submitEmailAuth(); }}
                  onFocus={() => scrollFocusedInputIntoView(authPasswordConfirmationInput.current)}
                />
                {authPasswordConfirmation.length > 0 ? (
                  <Text style={[styles.bRowSmall, styles.bAuthMatch, authPassword === authPasswordConfirmation ? styles.bSuccessText : styles.bDangerText]}>
                    {authPassword === authPasswordConfirmation ? '비밀번호가 일치해요.' : '비밀번호가 서로 달라요.'}
                  </Text>
                ) : null}
              </>
            ) : null}
            <PrimaryAction
              label={authBusy ? '처리 중…' : authMode === 'sign-up' ? '회원가입' : '로그인'}
              onPress={() => { void submitEmailAuth(); }}
              busy={authBusy}
            />
            <View style={styles.bAuthSwitch}>
              <Text style={styles.bMetaCenter}>{authMode === 'sign-up' ? '이미 계정이 있나요?' : '처음 오셨나요?'}</Text>
              <SmallAction
                label={authMode === 'sign-up' ? '로그인' : '회원가입'}
                accent
                floating={false}
                disabled={authBusy}
                onPress={() => {
                  setAuthMode((mode) => mode === 'sign-in' ? 'sign-up' : 'sign-in');
                  authDiagnostics.clear();
                  setShowEmailDomainOptions(false);
                  setAuthPassword('');
                  setAuthPasswordConfirmation('');
                  setAuthMessage('');
                }}
              />
            </View>
            <Text style={[styles.bSmallCenter, styles.bAuthSocialHead]}>간편 로그인</Text>
            <View style={styles.bSocialStack}>
              <Pressable
                onPress={() => { void signInWithSocial('kakao'); }}
                disabled={authBusy}
                style={({ pressed }) => [styles.bSocialButton, styles.bKakaoButton, (authBusy || pressed) && styles.bSocialDim]}
                accessibilityRole="button"
                accessibilityLabel="카카오로 로그인"
                accessibilityState={{ disabled: authBusy }}
              >
                <View style={styles.bSocialMark}><RNText style={styles.bKakaoMarkText}>K</RNText></View>
                <RNText style={[styles.bSocialText, styles.bKakaoText]}>카카오로 시작하기</RNText>
              </Pressable>
              <Pressable
                onPress={() => { void signInWithSocial('google'); }}
                disabled={authBusy}
                style={({ pressed }) => [styles.bSocialButton, styles.bGoogleButton, (authBusy || pressed) && styles.bSocialDim]}
                accessibilityRole="button"
                accessibilityLabel="Google로 로그인"
                accessibilityState={{ disabled: authBusy }}
              >
                <View style={styles.bSocialMark}><RNText style={styles.bGoogleMarkText}>G</RNText></View>
                <RNText style={[styles.bSocialText, styles.bGoogleText]}>Google로 시작하기</RNText>
              </Pressable>
            </View>
          </View>
        )
      )}
      {authMessage && !authDiagnostic ? <Text style={[styles.bMetaCenter, styles.bAuthMessage]} accessibilityRole="alert">{authMessage}</Text> : null}
    </>
  );

  const openTab = (tab: PrimaryTab) => {
    Keyboard.dismiss();
    if (tab === 'friends') setFriendSection('friends');
    // 261224_64 규격 8-2: 지금 켜진 탭을 다시 눌러도 그 탭 첫 화면이 맨 위에서
    if (screen === tab) {
      contentScroll.current?.scrollTo({ y: 0, animated: !reduceMotion });
      headerBand.scrollY.value = 0;
    }
    setActiveTab(tab);
    setScreen(tab);
  };

  const startCreateGroup = () => {
    groupCreation.reset();
    setGroupName('');
    setMemberNames([]);
    setMemberNameDraft('');
    setSelectedGroupFriendIds([]);
    setGroupMemberAccounts({});
    setScreen('create-group');
  };

  const addMember = () => {
    const name = memberNameDraft.trim();
    if (!name) return;
    const normalizedName = name.toLocaleLowerCase();
    if (normalizedName === ownerNickname.trim().toLocaleLowerCase()
      || memberNames.some((memberName) => memberName.trim().toLocaleLowerCase() === normalizedName)) {
      Alert.alert('이미 추가한 멤버예요.');
      return;
    }
    setMemberNames((current) => [...current, name]);
    setMemberNameDraft('');
  };

  const toggleGroupFriendSelection = (friendId: string) => {
    Keyboard.dismiss();
    setSelectedGroupFriendIds((current) => current.includes(friendId)
      ? current.filter((id) => id !== friendId)
      : [...current, friendId]);
  };

  const addSelectedGroupFriends = () => {
    const selectedFriends = visibleFriends.filter((friend) => selectedGroupFriendIds.includes(friend.user_id));
    if (selectedFriends.length === 0) return;
    const { added, skipped } = mergeSelectedFriendNames(ownerNickname, memberNames, selectedFriends.map((friend) => friend.nickname));
    if (added.length > 0) setMemberNames((current) => [...current, ...added]);
    if (added.length > 0) {
      const addedNames = new Set(added.map((name) => name.toLocaleLowerCase()));
      setGroupMemberAccounts((current) => ({
        ...current,
        ...Object.fromEntries(selectedFriends
          // 더미 친구는 손님 이름으로만 들어간다(계정 연결·초대 없음)
          .filter((friend) => !isDevDummyFriendId(friend.user_id) && addedNames.has(friend.nickname.trim().toLocaleLowerCase()))
          .map((friend) => [friend.nickname.trim(), friend.user_id])),
      }));
    }
    setSelectedGroupFriendIds([]);
    if (skipped.length > 0) Alert.alert('이미 추가한 친구는 건너뛰었어요.', `${skipped.length}명은 모임에 이미 있어요.`);
  };

  const createGroup = async () => {
    Keyboard.dismiss();
    if (!groupName.trim()) return Alert.alert('모임 이름을 입력해 주세요.');
    let groupMemberNames: string[];
    try {
      groupMemberNames = buildGroupMemberNames(ownerNickname, memberNames);
    } catch (error) {
      return Alert.alert(error instanceof Error ? error.message : '멤버 이름을 확인해 주세요.');
    }

    const client = supabase;
    const userId = creationUserId;
    if (!client || !userId || !groupCreationScope || activeNotificationUser.current !== userId || signingOut.current) {
      Alert.alert('모임을 저장하지 못했어요', '로그인 연결을 확인한 뒤 다시 시도해 주세요.');
      return;
    }
    const attempt = groupCreation.begin(groupCreationScope, () => {
      const group: Group = {
        id: makeId(),
        name: groupName.trim(),
        members: groupMemberNames.map((name) => ({ id: makeId(), name })),
        trips: [],
      };
      return { group, friendInvites: withoutDevDummyInvites(buildRemoteFriendInvites(group.members, withoutDevDummyAccounts(groupMemberAccounts))) };
    });
    if (!attempt) return;
    setGroupCreating(true);
    try {
      const savedGroup = await attempt.saveAndConfirm(
        ({ group, friendInvites }) => saveRemoteGroup(client, group, friendInvites),
        async ({ group }) => {
          const refreshed = await refreshRemoteGroupData(userId);
          if (!refreshed.remoteGroups) return undefined;
          return refreshed.remoteGroups.find((item) => item.group.id === group.id)?.group ?? null;
        },
        // save_group_snapshot also updates existing data. Check for the saved ID before replaying it.
        { checkBeforeResend: true },
      );
      if (!attempt.isCurrent()) return;
      if (!savedGroup) {
        Alert.alert('모임 저장 결과를 확인하지 못했어요', '연결을 확인한 뒤 이 화면에서 모임 만들기를 다시 눌러 주세요.');
        return;
      }
      setSelectedGroupId(savedGroup.id);
      const flow = newGroupFlow.current;
      if (flow?.stage === 'create-group') {
        // 홈·여행 탭에서 시작: 새 모임이 화면에 반영되면 그 모임의 새 여행 만들기로(위 pendingCreateTripGroupId 효과)
        flow.stage = 'saved';
        flow.groupId = savedGroup.id;
        pendingCreateTripReturn.current = flow.from;
        setSelectedTripId(null);
        setPendingCreateTripGroupId(savedGroup.id);
        return;
      }
      setScreen('group');
    } catch (error) {
      if (attempt.isCurrent() && !signingOut.current) {
        Alert.alert('모임을 저장하지 못했어요', error instanceof Error ? error.message : '네트워크 연결을 확인한 뒤 다시 시도해 주세요.');
      }
    } finally {
      attempt.finish();
      setGroupCreating(false);
    }
  };

  const acceptGroupInvitation = async (invitation: RemoteGroupInvitation) => {
    const userId = authUser?.id;
    if (!supabase || !userId || invitation.friendUserId !== userId || friendInvitationAcceptOperation.current) return;
    friendInvitationAcceptOperation.current = true;
    setAcceptingInvitationId(invitation.invitationId);
    try {
      const accepted = await acceptRemoteGroupInvitation(supabase, invitation.invitationId);
      if (activeNotificationUser.current !== userId) return;
      if (accepted.status !== 'accepted') throw new Error('초대를 수락하지 못했어요. 다시 시도해 주세요.');
      const invitationNotification = groupNotifications.find((notification) =>
        notification.type === 'group_invitation' && notification.invitationId === accepted.invitationId,
      );
      if (invitationNotification && !invitationNotification.readAt) {
        await markGroupNotificationAsRead(invitationNotification.id);
      }
      const refreshResult = await refreshRemoteGroupData(userId);
      if (activeNotificationUser.current !== userId) return;
      await refreshGroupNotifications();
      if (activeNotificationUser.current === userId && !refreshResult.groupsLoaded) {
        Alert.alert('초대를 수락했어요', '모임 목록을 새로고침하지 못했어요. 모임 화면에서 다시 시도해 주세요.');
      }
    } catch (error) {
      if (activeNotificationUser.current === userId) Alert.alert('초대를 수락하지 못했어요', error instanceof Error ? error.message : '네트워크 연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      friendInvitationAcceptOperation.current = false;
      setAcceptingInvitationId(null);
    }
  };

  const openGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    setSelectedTripId(null);
    setScreen('group');
  };

  const closeInvitationLink = () => {
    linkSession.clear();
    setInvitationLink(null);
    setInvitationLinkPreview(null);
  };

  const submitPastedInvitation = () => {
    Keyboard.dismiss();
    setInvitationLink(linkSession.receive(parseGroupInvitationLink(invitationPasteDraft ?? '') ?? { kind: 'invalid' }));
    setInvitationPasteDraft(null);
  };

  const confirmInvitationLink = async () => {
    const link = invitationLink;
    const userId = authUser?.id;
    if (!supabase || !userId || link?.kind !== 'valid' || !linkSession.beginAcceptance(link, userId)) return;
    setInvitationLinkAccepting(true);
    try {
      const accepted = await acceptGroupInvitationLink(supabase, link.token, userId);
      if (activeNotificationUser.current !== userId) return;
      const refreshed = await refreshRemoteGroupData(userId);
      if (!linkSession.isCurrent(link, userId)) return;
      closeInvitationLink();
      setActiveTab('groups');
      setFriendIntroVisible(false);
      if (refreshed.remoteGroups?.some((item) => item.group.id === accepted.groupId)) {
        openGroup(accepted.groupId);
      } else {
        setScreen('groups');
        Alert.alert('초대를 수락했어요', '모임 목록의 새로고침을 눌러 참여한 모임을 확인해 주세요.');
      }
    } catch (error) {
      if (!linkSession.isCurrent(link, userId)) return;
      const failure = invitationLinkErrorMessage(error);
      if (failure.retry) {
        Alert.alert('초대 수락 결과를 확인하지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요. 수락이 이미 처리됐다면 모임 목록에서 확인할 수 있어요.');
      } else {
        setInvitationLinkPreview({ link, userId, error: failure });
        if (error instanceof Error && error.message === 'invitation_already_used') void refreshRemoteGroupData(userId);
      }
    } finally {
      linkSession.finishAcceptance(link);
      setInvitationLinkAccepting(false);
    }
  };

  const shareInvitationLink = async () => {
    const userId = authUser?.id;
    const draft = invitationIssueDraft;
    if (!supabase || !userId || !group || !selectedGroupDbId || !isGroupOwner || draft?.groupId !== group.id
      || invitationIssueOperation.current) return;
    const memberName = draft.name.trim();
    if (!memberName || memberName.length > 120) return Alert.alert('초대할 멤버 이름을 1~120자로 입력해 주세요.');
    Keyboard.dismiss();
    invitationIssueOperation.current = true;
    setInvitationIssuing(true);
    try {
      const issued = await issueGroupInvitationLink(supabase, selectedGroupDbId, memberName, userId);
      if (activeNotificationUser.current !== userId) return;
      void refreshRemoteGroupData(userId);
      const link = formatGroupInvitationLink(issued.token);
      const message = '모여Go에서 모임에 초대했어요. 링크가 열리지 않으면 앱의 모임 탭에서 ‘초대 링크 입력’을 눌러 주소를 붙여넣어 주세요.';
      const result = await Share.share(Platform.OS === 'ios' ? { message, url: link } : { message: `${message}\n${link}` });
      if (activeNotificationUser.current === userId && result.action === Share.sharedAction) {
        setInvitationIssueDraft((current) => current === draft ? null : current);
      }
    } catch (error) {
      if (activeNotificationUser.current !== userId) return;
      const code = error instanceof Error ? error.message : '';
      const message = code === 'duplicate_group_member' || code === 'not_allowed_or_invalid_member'
        ? '이미 등록된 멤버 이름이에요. 링크로 초대할 새 멤버의 이름을 입력해 주세요.'
        : '인터넷 연결과 공유 앱을 확인한 뒤 다시 시도해 주세요.';
      Alert.alert('초대 링크를 공유하지 못했어요', message);
    } finally {
      invitationIssueOperation.current = false;
      setInvitationIssuing(false);
    }
  };

  const deleteGroup = async () => {
    if (!supabase || !group || groupActionBusy) return;
    setGroupActionBusy(true);
    try {
      await deleteRemoteGroup(supabase, group.id);
      setGroups((current) => current.filter((item) => item.id !== group.id));
      setRemoteMemberStatuses((current) => { const next = { ...current }; delete next[group.id]; return next; });
      setSelectedGroupId(null);
      setScreen('groups');
      Alert.alert('모임을 삭제했어요.');
    } catch (error) {
      const code = (error as { code?: string })?.code;
      Alert.alert('모임을 삭제하지 못했어요.', code === 'group_not_found_or_not_owner' ? '삭제 권한이 없거나 이미 삭제된 모임이에요.' : '네트워크를 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setGroupActionBusy(false);
    }
  };

  const requestDeleteTrip = () => {
    if (!group || !trip) return;
    if (!supabase || !authUser?.id || remoteGroupSnapshotState !== 'ready' || !remoteGroupDbIds[group.id] || !isGroupOwner || !isAccountMember) {
      Alert.alert('여행을 삭제할 수 없어요', '최신 모임 권한을 확인하지 못했어요. 모임 정보를 새로고침한 뒤 다시 시도해 주세요.');
      return;
    }
    if (trip.settledAt) {
      Alert.alert('정산이 완료된 여행은 삭제할 수 없어요', '정산 기록을 보존하기 위해 이 여행을 삭제할 수 없어요.');
      return;
    }
    if (trip.expenses.length > 0) {
      Alert.alert('지출이 있는 여행은 삭제할 수 없어요', '기존 지출 기록을 잃지 않도록 지출이 남아 있는 여행은 삭제할 수 없어요.');
      return;
    }

    const targetGroupId = group.id;
    const targetGroupDbId = remoteGroupDbIds[group.id];
    const targetTripId = trip.id;
    Alert.alert('이 여행을 삭제할까요?', '현재 여행 하나만 삭제돼요. 모임과 다른 여행은 삭제되지 않아요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '여행 삭제',
        style: 'destructive',
        onPress: () => { void confirmDeleteTrip(targetGroupId, targetGroupDbId, targetTripId); },
      },
    ]);
  };

  const confirmDeleteTrip = async (groupId: string, groupDbId: string, tripId: string) => {
    if (!supabase || !authUser?.id || tripDeleteBusy || remoteGroupSnapshotState !== 'ready' || !isGroupOwner || !isAccountMember || remoteGroupDbIds[groupId] !== groupDbId) {
      Alert.alert('여행을 삭제할 수 없어요', '모임장 권한이나 최신 모임 정보를 확인하지 못했어요.');
      return;
    }
    setTripDeleteBusy(true);
    try {
      await deleteRemoteGroupTrip(supabase, groupDbId, tripId);
    } catch (error) {
      const code = error instanceof RemoteGroupApiError ? error.code : '';
      const message = code === 'group_trip_has_expenses'
        ? '지출 기록이 남아 있어 여행을 삭제하지 않았어요. 기존 지출을 보존하기 위해 삭제가 차단됐어요.'
        : code === 'group_trip_already_settled'
          ? '정산이 완료된 여행은 기록을 보존하기 위해 삭제할 수 없어요.'
          : code === 'group_trip_expenses_unverifiable'
            ? '서버에서 지출 기록을 확인하지 못해 여행을 삭제하지 않았어요. 잠시 후 다시 시도해 주세요.'
            : code === 'group_trip_not_found_or_forbidden'
              ? '여행을 찾을 수 없거나 모임장 권한이 확인되지 않아 삭제하지 않았어요.'
              : '서버가 여행 삭제를 확인하지 않았어요. 서버 오류나 필요한 DB 업데이트 상태를 확인한 뒤 다시 시도해 주세요.';
      Alert.alert('여행을 삭제하지 못했어요', message);
      setTripDeleteBusy(false);
      return;
    }

    try {
      const snapshot = await loadRemoteGroups(supabase);
      if (activeNotificationUser.current !== authUser.id) {
        Alert.alert('최신 여행 정보를 확인할 수 없어요', '계정 상태가 바뀌어 새 모임 정보를 적용하지 못했어요. 모임 목록에서 다시 확인해 주세요.');
        return;
      }
      setRemoteGroupSnapshotState('ready');
      setRemoteMemberStatuses(Object.fromEntries(snapshot.map((item) => [item.group.id, item.memberStatuses])));
      setRemoteMemberAccounts(Object.fromEntries(snapshot.map((item) => [item.group.id, item.memberAccounts])));
      setRemoteGroupDbIds(Object.fromEntries(snapshot.map((item) => [item.group.id, item.groupDbId ?? ''])));
      const latestGroups = [...new Map(snapshot.map((item) => [item.group.id, item.group])).values()];
      const remoteIds = new Set(latestGroups.map((item) => item.id));
      const deletedIds = new Set(deletedGroupIds);
      setGroups((current) => [
        ...preserveTripSyncEntities(preserveLocalGroupPhotoUris(latestGroups, current), current)
          .filter((item) => !deletedIds.has(item.id)),
        ...current.filter((item) => !remoteIds.has(item.id) && !deletedIds.has(item.id) && item.id !== groupId),
      ]);

      const canonicalGroup = latestGroups.find((item) => item.id === groupId);
      if (!canonicalGroup || canonicalGroup.trips.some((item) => item.id === tripId)) {
        if (!canonicalGroup) {
          setSelectedTripId(null);
          setSelectedGroupId(null);
          setScreen('groups');
        }
        Alert.alert('여행 삭제 상태를 확인하지 못했어요', '서버 snapshot에서 해당 모임과 여행 삭제를 확인하지 못했어요. 모임 목록을 새로고침한 뒤 상태를 다시 확인해 주세요.');
        return;
      }
      setSelectedTripId(null);
      if (canonicalGroup) {
        setScreen('group');
      } else {
        setSelectedGroupId(null);
        setScreen('groups');
      }
    } catch {
      setRemoteGroupSnapshotState('error');
      Alert.alert('최신 여행 정보를 불러오지 못했어요', '삭제 요청 뒤 서버 응답은 받았지만 최신 모임 snapshot을 확인하지 못했어요. 새 여행을 만들거나 삭제를 다시 요청하기 전에 모임 목록을 새로고침해 주세요.');
    } finally {
      setTripDeleteBusy(false);
    }
  };

  const leaveGroup = async () => {
    if (!supabase || !group || groupActionBusy) return;
    setGroupActionBusy(true);
    try {
      await leaveRemoteGroup(supabase, group.id);
      setGroups((current) => current.filter((item) => item.id !== group.id));
      setSelectedGroupId(null);
      setScreen('groups');
      Alert.alert('모임에서 나왔어요.');
    } catch (error) {
      const code = (error as { code?: string })?.code;
      Alert.alert('모임에서 나가지 못했어요.', code === 'active_group_member_not_found' ? '이미 모임에서 나갔거나 멤버가 아니에요.' : '네트워크를 확인한 뒤 다시 시도해 주세요.');
    } finally {
      setGroupActionBusy(false);
    }
  };

  const startEditGroup = () => {
    if (!group || !authUser?.id || !canEditGroup) return;
    Keyboard.dismiss();
    editGroupBase.current = { userId: authUser.id, groupDbId: selectedGroupDbId, original: group };
    setEditGroupName(group.name);
    setEditMembers(group.members.map((member) => ({ ...member })));
    setEditMemberDraft('');
    setSelectedEditFriendIds([]);
    setEditFriendAccounts({});
    setScreen('edit-group');
  };

  const addEditMember = () => {
    if (groupEditOperation.current) return;
    const name = editMemberDraft.trim();
    if (!name) return;
    if (editMembers.some((member) => member.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
      Alert.alert('이미 추가한 멤버예요.');
      return;
    }
    setEditMembers((current) => [...current, { id: makeId(), name }]);
    setEditMemberDraft('');
  };

  const addSelectedEditFriends = () => {
    if (!group || groupEditOperation.current) return;
    const selectedFriends = visibleFriends.filter((friend) => selectedEditFriendIds.includes(friend.user_id));
    const { added, skipped } = buildGroupEditFriendAdditions(
      editMembers, selectedFriends,
      [...Object.values(remoteMemberAccounts[group.id] ?? {}), ...Object.values(editFriendAccounts)], makeId,
    );
    setEditMembers((current) => [...current, ...added.map(({ member }) => member)]);
    if (editGroupBase.current?.groupDbId) {
      setEditFriendAccounts((current) => ({
        ...current,
        ...Object.fromEntries(added
          .filter(({ friendUserId }) => !isDevDummyFriendId(friendUserId))
          .map(({ member, friendUserId }) => [member.id, friendUserId])),
      }));
    }
    setSelectedEditFriendIds([]);
    if (skipped > 0) Alert.alert('이미 추가한 친구는 건너뛰었어요.', `${skipped}명은 모임에 이미 있어요.`);
  };

  const isProtectedEditMember = (memberId: string) => Boolean(group && selectedGroupDbId && (
    remoteMemberAccounts[group.id]?.[memberId] || remoteMemberStatuses[group.id]?.[memberId] === 'pending'
      || remoteMemberStatuses[group.id]?.[memberId] === 'removed'
  ));

  const removeEditMember = (memberId: string) => {
    if (!group || groupEditOperation.current || isProtectedEditMember(memberId)) return;
    const error = getMemberRemovalError(group, memberId);
    if (error) return Alert.alert('멤버를 삭제할 수 없어요', error);
    setEditMembers((current) => current.filter((member) => member.id !== memberId));
    setEditFriendAccounts((current) => {
      const next = { ...current };
      delete next[memberId];
      return next;
    });
  };

  const saveGroupEdits = async () => {
    const base = editGroupBase.current;
    const userId = authUser?.id;
    if (!group || !base || !userId || base.userId !== userId || base.original.id !== group.id || groupEditOperation.current) return;
    Keyboard.dismiss();
    let updated: Group;
    try {
      updated = applyGroupEdits({ ...base.original, trips: group.trips }, editGroupName, editMembers);
    } catch (error) {
      return Alert.alert(error instanceof Error ? error.message : '모임 정보를 확인해 주세요.');
    }
    if (base.groupDbId === undefined && selectedGroupDbId === undefined) {
      setGroups((current) => current.map((item) => item.id === updated.id ? updated : item));
      setScreen('group');
      return;
    }
    if (!supabase || !base.groupDbId || base.groupDbId !== selectedGroupDbId || !isGroupOwner) {
      return Alert.alert('모임 정보를 다시 확인해 주세요', '모임 화면으로 돌아가 최신 명단을 불러온 뒤 수정해 주세요.');
    }
    groupEditOperation.current = true;
    setGroupEditSaving(true);
    try {
      await saveRemoteGroup(supabase, updated, withoutDevDummyInvites(buildGroupEditFriendInvites(updated.members, withoutDevDummyAccounts(editFriendAccounts))), {
        groupDbId: base.groupDbId, userId, original: base.original,
      });
      if (activeNotificationUser.current !== userId) return;
      const refreshed = await refreshRemoteGroupData(userId);
      if (activeNotificationUser.current !== userId) return;
      setScreen('group');
      if (!refreshed.remoteGroups?.some((item) => item.group.id === group.id)) {
        Alert.alert('모임을 저장했어요', '최신 명단을 불러오지 못했어요. 모임 화면에서 다시 시도해 주세요.');
      }
    } catch (error) {
      if (activeNotificationUser.current !== userId) return;
      const code = error instanceof Error ? error.message : '';
      const messages: Record<string, string> = {
        group_roster_changed: '다른 기기에서 명단이 변경됐어요. 모임 화면으로 돌아가 최신 명단을 확인한 뒤 다시 수정해 주세요.',
        invitation_account_already_in_group: '선택한 친구가 이미 참여 중이거나 수락을 기다리고 있어요.',
        invitee_must_be_an_accepted_friend: '친구 관계가 변경됐어요. 친구 목록을 확인한 뒤 다시 선택해 주세요.',
        cannot_remove_referenced_group_member: '여행 또는 지출에 기록된 멤버는 삭제할 수 없어요.',
        cannot_remove_linked_group_member: '참여 중이거나 초대를 기다리는 계정 멤버는 삭제할 수 없어요.',
      };
      if (code === 'group_roster_changed') void refreshRemoteGroupData(userId);
      Alert.alert('모임을 저장하지 못했어요', messages[code] ?? '인터넷 연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      groupEditOperation.current = false;
      setGroupEditSaving(false);
    }
  };

  const confirmDeleteGroup = () => {
    if (!group || !authUser?.id) return;
    const target = group;
    Alert.alert(
      '모임을 삭제할까요?',
      `‘${target.name}’ 모임과 이 기기에 저장된 여행·지출·사진·정산 기록을 삭제합니다. 이 작업은 되돌릴 수 없어요. 다른 기기나 참여자의 데이터는 삭제되지 않습니다.`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '모임 삭제',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                const nextDeletedIds = [...new Set([...deletedGroupIds, target.id])];
                await createAccountGroupStore(authUser.id).saveDeletedGroupIds(nextDeletedIds);
                setDeletedGroupIds(nextDeletedIds);
                setGroups((current) => current.filter((item) => item.id !== target.id));
                setSelectedGroupId(null);
                setSelectedTripId(null);
                setScreen('groups');
              } catch {
                Alert.alert('모임을 삭제하지 못했어요', '저장 공간을 확인한 뒤 다시 시도해 주세요. 모임은 삭제되지 않았습니다.');
              }
            })();
          },
        },
      ],
    );
  };

  const openTrip = (groupId: string, tripId: string, destination: 'trip' | 'settlement' = 'trip') => {
    setSelectedGroupId(groupId);
    setSelectedTripId(tripId);
    if (destination === 'settlement') setSettlementReturnScreen('settlements');
    setScreen(destination);
  };

  const saveTripPhase = (phase: 'end' | 'reopen') => {
    if (!group || !trip) return;
    const now = new Date().toISOString();
    setGroups((current) => current.map((item) => item.id !== group.id ? item : {
      ...item,
      trips: item.trips.map((existingTrip) => existingTrip.id !== trip.id ? existingTrip : {
        ...existingTrip,
        ...(phase === 'end' ? { endedAt: now } : {}),
        ...(phase === 'reopen' ? { endedAt: undefined } : {}),
      }),
    }));
  };

  const changeTripPhase = () => {
    if (!trip) return;
    const phase = getTripPhase(trip);
    // 261223_58: 시작 전 저장이어도 날짜로 여행 중이면 종료 확인 (tripDetailActions endTrip 조건과 같음)
    if (phase === 'planned' && !isTripInProgressOn(trip, tripDateNow)) return;
    const action = phase === 'ended' ? 'reopen' : 'end';
    const title = action === 'end' ? '여행을 종료할까요?' : '여행을 다시 열까요?';
    const message = action === 'end'
      ? '여행을 종료해도 지출과 사진은 계속 확인할 수 있어요. 정산은 별도로 완료 처리해 주세요.'
      : action === 'reopen' ? '종료 표시를 해제하고 여행 중 상태로 바꿉니다.' : '시작 시각을 기록하고 여행 중으로 표시합니다.';
    Alert.alert(title, message, [
      { text: '취소', style: 'cancel' },
      { text: action === 'end' ? '여행 종료' : '다시 열기', onPress: () => saveTripPhase(action) },
    ]);
  };

  const saveTripPhotos = (updatePhotos: (current: TripPhoto[]) => TripPhoto[]) => {
    if (!group || !trip || !authUser || activeNotificationUser.current !== authUser.id ||
      photoAccountEpoch.current !== photoAccountEpochAtRender ||
      !latestPhotoGroups.current.some((item) => item.id === group.id && item.trips.some((candidate) => candidate.id === trip.id))) return false;
    setGroups((current) => current.map((item) => item.id !== group.id ? item : {
      ...item,
      trips: item.trips.map((existingTrip) => {
        if (existingTrip.id !== trip.id) return existingTrip;
        const photos = updatePhotos(existingTrip.photos ?? []);
        return { ...existingTrip, photos, coverPhotoId: photos.some((photo) => photo.id === existingTrip.coverPhotoId)
          ? existingTrip.coverPhotoId : undefined };
      }),
    }));
    return true;
  };

  const canSyncSelectedTrip = () => Boolean(
    supabase && authStatus === 'signed-in' && authUser?.id && group && trip
      && isAccountMember && remoteGroupDbIds[group.id],
  );

  const retryTripSync = async () => {
    if (!supabase || !group || !trip || !authUser || !selectedGroupDbId) return;
    const owner = authUser.id;
    const current = () => activeNotificationUser.current === owner && photoAccountEpoch.current === photoAccountEpochAtRender;
    setTripSyncLoadingFor(group.id, trip.id, true);
    try {
      const snapshot = await loadRemoteTripSync(supabase, selectedGroupDbId, trip.id);
      if (!current()) return;
      await applyTripSyncSnapshot(snapshot, group.id, trip.id, selectedGroupDbId);
      if (!current()) return;
      try {
        await retryTripPhotoCleanup(supabase, selectedGroupDbId, trip.id);
      } catch {
        // 동기화 결과는 유지하고 서버 파일 정리 실패만 따로 알립니다.
        if (current()) setTripSyncMessage('서버 파일 정리를 완료하지 못했어요. 다시 동기화로 재시도해 주세요.');
      }
    } catch (error) {
      if (!current()) return;
      setTripSyncMessage(tripSyncFailureMessage(error, '다른 기기와 동기화하지 못했어요.'));
      if (error instanceof RemoteTripSyncError && error.code === 'trip_not_found_or_forbidden') {
        await refreshRemoteGroupData(owner);
      }
    } finally {
      if (current()) setTripSyncLoadingFor(group.id, trip.id, false);
    }
  };

  const photoActionScope = () => {
    const client = supabase;
    const dbId = selectedGroupDbId;
    const userId = authUser?.id;
    if (!client || !dbId || !userId || !group || !trip || !canSyncSelectedTrip()) return undefined;
    const key = `${group.id}:${trip.id}`;
    const actionKey = `${photoAccountEpochAtRender}:${key}`;
    const active = () => activeNotificationUser.current === userId && photoAccountEpoch.current === photoAccountEpochAtRender &&
      photoGroupAccess.current.has(dbId);
    return { client, dbId, key, actionKey, active, userId, groupId: group.id, tripId: trip.id };
  };

  const handleTripPhotosAdded = async (photos: TripPhoto[]) => {
    const scope = photoActionScope();
    if (!scope || !scope.active()) {
      Alert.alert('사진을 공유하지 못했어요', '사진은 이 기기에 남아 있어요. 계정과 모임 연결을 확인한 뒤 다시 공유해 주세요.');
      return;
    }
    if (photoActions.current.has(scope.actionKey)) return;
    photoActions.current.add(scope.actionKey);
    try {
      const { shared, failures } = await submitTripPhotoBatch(photos, async (photo) => {
        if (!scope.active()) throw new Error('photo_session_changed');
        const file = new File(photo.uri);
        if (!file.exists || file.size < 1) throw new Error('photo_file_missing');
        if (file.size > MAX_PHOTO_BYTES) throw new Error('photo_too_large');
        const original = await file.bytes();
        const mime = migrationPhotoMimeType(original);
        if (!mime || (!photo.shareLocation && (mime === 'image/heic' || mime === 'image/heif'))) {
          throw new Error('photo_format_not_shareable');
        }
        const { bytes, mimeType } = prepareMigrationPhotoBytes(original, photo.shareLocation === true);
        if (!scope.active()) throw new Error('photo_session_changed');
        const metadata: RemotePhotoInput & { bytes: Uint8Array } = {
          id: photo.id, addedAt: photo.addedAt, storageKey: `${scope.dbId}/${scope.tripId}/${photo.id}`,
          mimeType, sizeBytes: bytes.byteLength, bytes,
          ...(photo.shareLocation ? { latitude: photo.latitude, longitude: photo.longitude } : {}),
        };
        const { entity, groupRevision } = await uploadRemoteTripPhoto(scope.client, scope.dbId, scope.tripId, metadata,
          scope.active, () => Storage.setItem(tripPhotoPublicationKey(scope.userId, scope.groupId, scope.tripId, photo.id), '1'));
        // 등록이 확인된 사진은 더 이상 초안이 아니므로 결과 미확인 표식을 지웁니다.
        await Storage.removeItem(tripPhotoPublicationKey(scope.userId, scope.groupId, scope.tripId, photo.id)).catch(() => undefined);
        if (!scope.active()) return;
        if (groupRevision >= (tripSyncRevisions.current.get(scope.key) ?? -1)) {
          tripSyncRevisions.current.set(scope.key, groupRevision);
          // 261223_59b: 공유 직후 덮어쓰기에서 찍은 날·한마디 대기를 남기고, 사진은 다시 올리지 않고 따로 보낸다.
          const sharedPhoto = withSharedPhotoEntity(photo, entity, photo.uri);
          saveTripPhotos((current) => current.map((item) => item.id === entity.id ? sharedPhoto : item));
          if (hasPendingPhotoNote(sharedPhoto)) {
            const { photo: sent } = await sendPendingPhotoNote(scope.client, scope.dbId, scope.tripId, sharedPhoto)
              .catch(() => ({ photo: sharedPhoto }));
            if (scope.active() && sent !== sharedPhoto) {
              saveTripPhotos((current) => current.map((item) => item.id === sent.id && item.pendingNote === sharedPhoto.pendingNote
                ? { ...sent, uri: item.uri } : item));
            }
          }
        }
      });
      if (!scope.active()) return;
      if (shared > 0) {
        const snapshot = await loadRemoteTripSync(scope.client, scope.dbId, scope.tripId).catch(() => undefined);
        if (snapshot) void applyTripSyncSnapshot(snapshot, scope.groupId, scope.tripId, scope.dbId);
      }
      if (!scope.active()) return;
      if (failures.length) {
        const restriction = failures.some((error) => error instanceof Error &&
          ['photo_too_large', 'photo_format_not_shareable', 'photo_file_missing'].includes(error.message))
          ? ' 파일과 형식을 확인해 주세요. 공유할 사진은 20 MiB 이하여야 해요. HEIC·HEIF는 위치를 포함해야 공유할 수 있어요.'
          : ' 연결을 확인한 뒤 미공유 사진을 다시 공유해 주세요.';
        Alert.alert('사진 공유 결과', `${shared}장을 공유했어요. ${failures.length}장은 공유를 확인하지 못해 이 기기에 남겼어요.${restriction}`);
      }
    } finally {
      photoActions.current.delete(scope.actionKey);
    }
  };

  // 261223_59d 날짜 바꾸기 시트 저장: 기기에 먼저 반영(공유 모임은 저장 대기) → 공유된 사진만 date.set. 사진은 다시 올리지 않는다.
  const handleTripPhotoDates: PhotoDateSave = async (photoIds, takenOn) => {
    const none = { moved: [] as string[], failed: photoIds, conflicts: [] as string[], forbidden: false };
    if (!group || !trip) return none;
    const groupShared = Boolean(selectedGroupDbId || trip.syncRevision !== undefined || trip.photos?.some((photo) => photo.storageKey));
    const base = latestPhotoGroups.current.find((item) => item.id === group.id)?.trips.find((item) => item.id === trip.id)?.photos ?? [];
    const prepared = new Map(base.filter((photo) => photoIds.includes(photo.id)).map((photo) => [photo.id, withPhotoTakenOn(photo, takenOn, groupShared)]));
    const scope = groupShared ? photoActionScope() : undefined;
    if (scope && photoActions.current.has(scope.actionKey)) return none;
    if (!saveTripPhotos((current) => current.map((photo) => prepared.get(photo.id) ?? photo))) return none;
    const missing = photoIds.filter((id) => !prepared.has(id));
    const toSend = [...prepared.values()].filter((photo) => photo.storageKey && photo.version !== undefined && photo.pendingNote?.date);
    const result = { moved: [...prepared.keys()].filter((id) => !toSend.some((photo) => photo.id === id)), failed: missing, conflicts: [] as string[], forbidden: false };
    if (!toSend.length) return result;
    if (!scope || !scope.active()) return { ...result, failed: [...result.failed, ...toSend.map((photo) => photo.id)] };
    photoActions.current.add(scope.actionKey);
    let reload = false;
    try {
      for (const [index, photo] of toSend.entries()) {
        const sent = await sendPendingPhotoNote(scope.client, scope.dbId, scope.tripId, photo)
          .catch((): PhotoNoteSendResult => ({ photo, issues: ['stopped'], stoppedBy: 'network' }));
        if (!scope.active()) return { ...result, failed: [...result.failed, ...toSend.slice(index).map((item) => item.id)] };
        if (sent.photo !== photo) {
          saveTripPhotos((current) => current.map((item) => item.id === photo.id && item.pendingNote === photo.pendingNote ? { ...sent.photo, uri: item.uri } : item));
        }
        if (sent.issues.includes('dateForbidden')) { result.forbidden = true; reload = true; }
        else if (sent.issues.includes('conflict')) { result.conflicts.push(photo.id); reload = true; }
        else if (sent.issues.length) result.failed.push(photo.id);
        else result.moved.push(photo.id);
        if (sent.stoppedBy) {
          result.failed.push(...toSend.slice(index + 1).map((item) => item.id));
          break;
        }
      }
    } finally {
      photoActions.current.delete(scope.actionKey);
    }
    // 동시 수정·권한 없어짐: 서버 값을 다시 읽어 "모임에 저장된 날짜"를 보여 준다
    if (reload && scope.active()) {
      const snapshot = await loadRemoteTripSync(scope.client, scope.dbId, scope.tripId).catch(() => undefined);
      if (snapshot && scope.active()) await applyTripSyncSnapshot(snapshot, scope.groupId, scope.tripId, scope.dbId);
    }
    return result;
  };

  /** 동시 수정 화면을 저장 없이 닫음: 내 대기 날짜를 버리고 모임에 저장된 날짜로. */
  const keepServerPhotoDates = (photoIds: string[]) => {
    saveTripPhotos((current) => current.map((photo) => photoIds.includes(photo.id) && photo.pendingNote?.date
      ? resolvePhotoNoteConflict(photo, 'date', 'server') : photo));
  };

  const handleTripPhotoRemoved = async (photo: TripPhoto) => {
    if (!authUser || !group || !trip || activeNotificationUser.current !== authUser.id ||
      photoAccountEpoch.current !== photoAccountEpochAtRender) return false;
    const actionKey = `${photoAccountEpochAtRender}:${group.id}:${trip.id}`;
    const pendingKey = tripPhotoPublicationKey(authUser.id, group.id, trip.id, photo.id);
    const draft = isTripPhotoDraft(photo);
    if (photoActions.current.has(actionKey)) return false;
    const attempted = draft && await Storage.getItem(pendingKey);
    if (photoActions.current.has(actionKey)) return false;
    if (draft && !attempted) return true;
    const scope = photoActionScope();
    if (!scope || !scope.active()) {
      Alert.alert('공유 사진을 삭제하지 못했어요', '연결과 모임 권한을 확인한 뒤 다시 시도해 주세요.');
      return false;
    }
    photoActions.current.add(scope.actionKey);
    try {
      const version = draft ? await cancelRemoteTripPhotoUpload(scope.client, scope.dbId, scope.tripId, photo.id) : photo.version;
      if (!scope.active()) return false;
      if (version === null) {
        await Storage.removeItem(pendingKey).catch(() => undefined);
        return true;
      }
      if (version === undefined) return false;
      const result = await deleteRemoteTripPhoto(scope.client, scope.dbId, scope.tripId, photo.id, version);
      if (!scope.active()) return false;
      if (result.groupRevision >= (tripSyncRevisions.current.get(scope.key) ?? -1)) {
        tripSyncRevisions.current.set(scope.key, result.groupRevision);
        const versions = tripSyncVersions.current.get(scope.key);
        if (versions && result.coverVersion !== undefined) {
          tripSyncVersions.current.set(scope.key, { ...versions, coverVersion: result.coverVersion });
        }
      }
      if (!result.storageObjectDeleted) {
        Alert.alert('사진을 모임에서 삭제했어요', '서버 파일 정리가 남아 있어요. 다시 동기화에서 정리를 재시도할 수 있어요.');
      }
      await Storage.removeItem(pendingKey).catch(() => undefined);
      return true;
    } catch (error) {
      if (scope.active()) Alert.alert('사진 삭제를 확인하지 못했어요',
        tripSyncFailureMessage(error, '연결을 확인하고 다시 동기화한 뒤 시도해 주세요.'));
      return false;
    } finally {
      photoActions.current.delete(scope.actionKey);
    }
  };

  // ── 261223_59c: 사진 한마디·날짜 저장 대기 보내기 (사진은 다시 올리지 않음) ──
  const tripPhotosShared = Boolean(trip && (selectedGroupDbId || trip.syncRevision !== undefined || trip.photos?.some((photo) => photo.storageKey)));
  const photoNotesGroupShared = tripPhotosShared || isSharedExpenseGroup;
  const isSendablePhotoNote = (photo: TripPhoto) => Boolean(photo.storageKey) && photo.version !== undefined && hasPendingPhotoNote(photo);

  /** 막힘(먼저 씀·권한·사진 없음)은 스냅샷을 다시 읽어 고르는 화면·서버 값으로 맞춘다 */
  const finishPhotoNoteSend = async (scope: NonNullable<ReturnType<typeof photoActionScope>>, issues: PhotoNoteSendResult['issues'], stoppedBy?: string): Promise<PhotoNoteSendOutcome> => {
    if (issues.some((issue) => issue === 'conflict' || issue === 'captionForbidden' || issue === 'dateForbidden' || issue === 'notFound')) {
      const snapshot = await loadRemoteTripSync(scope.client, scope.dbId, scope.tripId).catch(() => undefined);
      if (snapshot && scope.active()) await applyTripSyncSnapshot(snapshot, scope.groupId, scope.tripId, scope.dbId);
    }
    if (issues.includes('dateForbidden') && scope.active()) Alert.alert('날짜를 고칠 권한이 없어졌어요', '모임에 저장된 날짜로 되돌렸어요', [{ text: '확인' }]);
    if (issues.includes('notFound')) return 'notFound';
    if (issues.includes('conflict') || issues.includes('captionForbidden')) return 'conflict';
    return stoppedBy ? 'unsaved' : 'saved';
  };

  /** 보낸 결과를 덮는다: 그사이 다시 고친 사진(pendingNote가 바뀜)은 건드리지 않는다 */
  const applySentPhotoNotes = (sent: Map<string, TripPhoto>, originals: Map<string, TripPhoto>) => saveTripPhotos((current) => current.map((item) => {
    const next = sent.get(item.id);
    return next && item.pendingNote === originals.get(item.id)?.pendingNote ? { ...next, uri: item.uri } : item;
  }));

  /** 크게 보기에서 저장·다시 저장·지우기 한 사진 한 장 */
  const sendTripPhotoNote = async (photo: TripPhoto): Promise<PhotoNoteSendOutcome> => {
    const scope = photoActionScope();
    if (!scope || !scope.active() || !photo.storageKey || photo.version === undefined) return 'unsaved';
    const flightKey = `${scope.actionKey}:${photo.id}`;
    if (photoNoteInFlight.current.has(flightKey)) return 'unsaved';
    photoNoteInFlight.current.add(flightKey);
    try {
      const result = await sendPendingPhotoNote(scope.client, scope.dbId, scope.tripId, photo).catch(() => undefined);
      if (!result || !scope.active()) return 'unsaved';
      applySentPhotoNotes(new Map([[photo.id, result.photo]]), new Map([[photo.id, photo]]));
      return await finishPhotoNoteSend(scope, result.issues, result.stoppedBy);
    } finally {
      photoNoteInFlight.current.delete(flightKey);
    }
  };

  /** 여행을 열 때·앱이 다시 앞으로 올 때: 이 여행의 못 보낸 한마디·날짜(동시 수정으로 막힌 것은 빼고)를 다시 보낸다 */
  const resendTripPhotoNotes = async (source?: TripPhoto[]) => {
    const scope = photoActionScope();
    if (!scope || !scope.active() || photoActions.current.has(scope.actionKey)) return;
    const photos = (source ?? latestPhotoGroups.current.find(({ id }) => id === scope.groupId)?.trips.find(({ id }) => id === scope.tripId)?.photos ?? [])
      .filter((photo) => isSendablePhotoNote(photo) && !photo.pendingNote?.caption?.conflict && !photo.pendingNote?.date?.conflict
        && !photoNoteInFlight.current.has(`${scope.actionKey}:${photo.id}`));
    if (!photos.length) return;
    const keys = photos.map((photo) => `${scope.actionKey}:${photo.id}`);
    keys.forEach((key) => photoNoteInFlight.current.add(key));
    try {
      const result = await sendPendingPhotoNotes(scope.client, scope.dbId, scope.tripId, photos).catch(() => undefined);
      if (!result || !scope.active()) return;
      applySentPhotoNotes(result.photos, new Map(photos.map((photo) => [photo.id, photo])));
      await finishPhotoNoteSend(scope, result.issues, result.stoppedBy);
    } finally {
      keys.forEach((key) => photoNoteInFlight.current.delete(key));
    }
  };
  photoNoteResend.current = () => { if (screen === 'trip') void resendTripPhotoNotes(); };

  // 4단계: 여행을 열면 이 폰에 파일이 있는 사진의 찍은 날을 다시 읽는다(한 번에 50장, 읽은 사진은 표시). 공유 사진은 date.file 대기 → 바로 보냄
  const photoOpenKey = screen === 'trip' && group && trip ? `${authUser?.id}:${group.id}:${trip.id}` : null;
  useEffect(() => {
    if (!photoOpenKey || !trip) return;
    const photos = trip.photos ?? [];
    const next = backfillPhotoTakenDates(photos, tripPhotosShared);
    if (next !== photos) {
      const read = new Map(next.filter((photo, index) => photo !== photos[index]).map((photo) => [photo.id, { read: photo, original: photos.find(({ id }) => id === photo.id) }]));
      saveTripPhotos((current) => current.map((item) => {
        const entry = read.get(item.id);
        return entry && entry.original === item ? entry.read : item;
      }));
    }
    void resendTripPhotoNotes(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoOpenKey]);
  useEffect(() => { if (migratedNotesTick) photoNoteResend.current(); }, [migratedNotesTick]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') photoNoteResend.current(); });
    return () => subscription.remove();
  }, []);

  const myPhotoName = group?.members.find(({ id }) => id === currentMemberId)?.name ?? ownerNickname;
  const openTripPhoto = (photoId: string) => { setTripPhotosFocus(null); setTripPhotoTarget({ photoId }); setTripPhotosOpen(true); };
  const openTripPhotosAt = (dayKey?: string) => { setTripPhotoTarget(null); setTripPhotosFocus(dayKey ? { sectionKey: dayKey } : null); setTripPhotosOpen(true); };

  const saveTripCoverPhoto = async (coverPhotoId?: string) => {
    if (!group || !trip || !coverPhotoId || !authUser || activeNotificationUser.current !== authUser.id ||
      photoAccountEpoch.current !== photoAccountEpochAtRender) return;
    const scope = photoActionScope();
    if (!selectedGroupDbId && trip.syncRevision === undefined && remoteGroupListUser.current === authUser.id) {
      setGroups((current) => current.map((item) => item.id !== group.id ? item : {
        ...item,
        trips: item.trips.map((existingTrip) => existingTrip.id !== trip.id ? existingTrip : { ...existingTrip, coverPhotoId }),
      }));
      return;
    }
    const photo = trip.photos?.find((item) => item.id === coverPhotoId);
    const versions = scope && tripSyncVersions.current.get(scope.key);
    if (!scope || !scope.active() || !versions || !photo?.storageKey || photo.version === undefined) {
      Alert.alert('대표 사진을 설정하지 못했어요', '공유된 사진과 최신 여행 정보를 확인한 뒤 다시 시도해 주세요.');
      return;
    }
    if (photoActions.current.has(scope.actionKey)) return;
    photoActions.current.add(scope.actionKey);
    try {
      const result = await setRemoteTripCover(scope.client, scope.dbId, scope.tripId,
        photo as import('./src/data/remoteTripSync').RemotePhoto, versions.coverVersion);
      if (!scope.active() || result.groupRevision < (tripSyncRevisions.current.get(scope.key) ?? -1)) return;
      tripSyncRevisions.current.set(scope.key, result.groupRevision);
      tripSyncVersions.current.set(scope.key, { ...versions, coverVersion: result.coverVersion ?? result.entityVersion });
      setGroups((current) => current.map((item) => item.id !== group.id ? item : {
        ...item,
        trips: item.trips.map((existingTrip) => existingTrip.id !== trip.id ? existingTrip : { ...existingTrip, coverPhotoId }),
      }));
    } catch (error) {
      if (!scope.active()) return;
      const snapshot = await loadRemoteTripSync(scope.client, scope.dbId, scope.tripId).catch(() => undefined);
      if (!scope.active()) return;
      if (snapshot) void applyTripSyncSnapshot(snapshot, scope.groupId, scope.tripId, scope.dbId);
      if (snapshot?.coverPhotoId !== coverPhotoId) Alert.alert('대표 사진 변경을 확인하지 못했어요',
        tripSyncFailureMessage(error, '다시 동기화한 뒤 대표 사진을 선택해 주세요.'));
    } finally {
      photoActions.current.delete(scope.actionKey);
    }
  };

  // 261222_46: 홈에서 모임을 골라 들어온 새 여행 만들기는 뒤로 가면 홈으로
  const createTripReturnScreen = useRef<'group' | 'home' | 'trips'>('group');
  // 261223_56: 모임 고르기를 거쳐 여는 여행 만들기가 어디서 시작했는지(홈 / 여행 탭)
  const pendingCreateTripReturn = useRef<'home' | 'trips'>('home');
  /** quiet = 새 모임 흐름: 준비가 안 됐으면 경고 창 없이 false (부르는 쪽이 새 모임 상세로) */
  const startCreateTrip = (returnTo: 'group' | 'home' | 'trips' = 'group', quiet = false): boolean => {
    if (!group) return false;
    if (authStatus !== 'signed-in' || !authUser?.id || !supabase) {
      if (!quiet) Alert.alert('계정 연결이 필요해요', '다른 계정의 모임에 여행을 공유하고 앱 알림을 보내려면 먼저 로그인해 주세요. 로그인하지 않은 상태에서는 이 모임과 계정 간 동기화를 할 수 없어요.');
      return false;
    }
    if (remoteGroupSnapshotState !== 'ready') {
      if (!quiet) Alert.alert('모임 회원 정보를 확인할 수 없어요', '연결 상태를 확인한 뒤 다시 시도해 주세요. 아직 계정 간 여행 공유가 확인되지 않았어요.');
      return false;
    }
    if (!isAccountMember) {
      if (quiet) return false;
      const memberStatus = currentMemberId ? remoteMemberStatuses[group.id]?.[currentMemberId] : undefined;
      Alert.alert(
        memberStatus === 'pending' || memberStatus === 'removed' ? '활성 모임 계정이 아니에요' : '계정에 연결된 모임 회원이 아니에요',
        memberStatus === 'pending' || memberStatus === 'removed'
          ? '초대를 수락해 활성 회원이 된 뒤 여행을 만들 수 있어요.'
          : '이름만 등록된 게스트는 다른 계정과 여행을 동기화하거나 알림을 받을 수 없어요. 이 계정으로 모임 초대를 수락해 활성 회원이 되어 주세요.',
      );
      return false;
    }
    if (!remoteGroupDbIds[group.id]) {
      if (!quiet) Alert.alert('모임 정보를 새로 확인해 주세요', '여행 공유에 필요한 서버 모임 정보를 아직 받지 못했어요. 최신 앱과 서버 연결을 확인한 뒤 다시 시도해 주세요.');
      return false;
    }
    tripCreation.reset();
    setTripName('');
    setDestination('');
    setDetailAddress('');
    setTripStartDate(null);
    setTripEndDate(null);
    setTreasurerId(group.members[0]?.id ?? '');
    createTripReturnScreen.current = returnTo;
    setScreen('create-trip');
    return true;
  };

  // 261222_45 홈 주 버튼 "새 여행 만들기": 모임을 고른 뒤 그 모임 기준으로 기존 startCreateTrip(권한 확인 그대로)
  useEffect(() => {
    if (!pendingCreateTripGroupId || group?.id !== pendingCreateTripGroupId) return;
    setPendingCreateTripGroupId(null);
    // 261224_62 규격 8-7-1: 새 모임 저장 직후 이어지는 여행 만들기. 준비가 안 됐으면 경고 창 대신 새 모임 상세(+상세의 기존 안내)
    const flow = newGroupFlow.current?.stage === 'saved' && newGroupFlow.current.groupId === pendingCreateTripGroupId ? newGroupFlow.current : null;
    const started = startCreateTrip(pendingCreateTripReturn.current, Boolean(flow));
    if (flow) {
      flow.stage = started ? 'create-trip' : 'group';
      if (!started) setScreen('group');
    }
  });
  // 흐름 밖으로 나가면(다른 화면·다른 모임) 시작한 곳의 기억을 지운다
  useEffect(() => {
    const flow = newGroupFlow.current;
    if (!flow) return;
    // 모임 만들기 화면은 저장 직후 다음 화면으로 넘어가기 전 한 번 더 그려지므로 어느 단계든 유지
    const inFlow = screen === 'create-group'
      || (screen === 'create-trip' && flow.stage === 'create-trip')
      || (screen === 'group' && flow.stage !== 'create-group' && selectedGroupId === flow.groupId);
    if (!inFlow) newGroupFlow.current = null;
  }, [screen, selectedGroupId]);
  // 화면이 바뀌면 ⋯ 시트 상태를 닫아 둔다(다음 화면에서 저절로 열리지 않게)
  useEffect(() => { setMoreSheetOpen(false); setHomeGroupPickOpen(false); setMemberSheetOpen(false); }, [screen, selectedTripId, selectedGroupId]);
  useEffect(() => {
    if (!homePhotoAddPending.current || screen !== 'trip') return;
    homePhotoAddPending.current = false;
    tripPhotosControl.current?.addPhotos();
  }, [screen, selectedTripId]);
  /** 261224_62 규격 8-7-1: 홈·여행 탭에서 "새 모임 만들기"·"첫 모임 만들기" → 저장 뒤 그 모임의 새 여행으로 이어짐 */
  const startCreateGroupFlow = (from: 'home' | 'trips') => {
    startCreateGroup();
    newGroupFlow.current = { from, stage: 'create-group' };
  };
  const startCreateTripFor = (groupId: string) => {
    pendingCreateTripReturn.current = screen === 'trips' ? 'trips' : 'home';
    setSelectedGroupId(groupId);
    setSelectedTripId(null);
    setPendingCreateTripGroupId(groupId);
  };

  const startEditTrip = () => {
    if (!group || !trip) return;
    if (!isGroupOwner || !selectedGroupDbId || !creationUserId) {
      Alert.alert('모임 소유자만 여행을 수정할 수 있어요', '현재 서버 권한에서는 여행 기록 수정을 모임 소유자에게 요청해야 해요.');
      return;
    }
    const dates = parseTripDateRange(trip.dateRange);
    if (!dates) {
      Alert.alert('여행 날짜를 불러오지 못했어요.', '날짜 형식을 확인한 뒤 다시 시도해 주세요.');
      return;
    }
    editTripBase.current = {
      userId: creationUserId, groupDbId: selectedGroupDbId, tripId: trip.id, original: trip, saving: false,
    };
    setTripName(trip.name);
    setDestination(trip.destination);
    setDetailAddress(trip.detailAddress ?? '');
    setTripStartDate(dates.startDate);
    setTripEndDate(dates.endDate);
    setTreasurerId(trip.treasurerId);
    setScreen('edit-trip');
  };

  const alertTripSaveError = (error: unknown) => {
    const code = error instanceof RemoteGroupApiError ? error.code : '';
    const editErrors: Record<string, string> = {
      group_trip_details_conflict: '다른 기기에서 여행 정보가 바뀌었어요. 최신 정보를 확인한 뒤 여행 수정 화면을 다시 열어 주세요.',
      group_trip_not_found_or_forbidden: '여행을 찾을 수 없거나 모임 소유자 권한을 확인할 수 없어요.',
      invalid_group_trip_treasurer: '모임 명단에서 총무를 다시 선택해 주세요.',
    };
    const message = editErrors[code] ?? (code === 'authentication_required'
      ? '로그인 세션을 확인할 수 없어요. 다시 로그인해 주세요.'
      : code === 'group_trip_not_found_or_not_member'
        ? '이 모임의 활성 계정 회원만 여행을 만들 수 있어요. 초대를 수락했는지 확인해 주세요.'
        : code === 'group_trip_id_conflict'
          ? '여행 요청 ID가 이미 사용 중이에요. 화면을 새로고침한 뒤 다시 시도해 주세요.'
          : error instanceof Error ? error.message : '네트워크 연결을 확인하고 다시 시도해 주세요.');
    Alert.alert('여행을 저장하지 못했어요', message);
  };

  const createTrip = async (groupId: string, details: EditableTripDetails) => {
    const client = supabase;
    const userId = creationUserId;
    if (!client || !userId || activeNotificationUser.current !== userId || signingOut.current) {
      Alert.alert('계정 연결이 필요해요', '다른 계정의 모임에 여행을 공유하고 앱 알림을 보내려면 먼저 로그인해 주세요. 로그인하지 않은 상태에서는 이 모임과 계정 간 동기화를 할 수 없어요.');
      return;
    }
    const groupDbId = selectedGroupDbId;
    if (!groupDbId || !tripCreationScope) {
      Alert.alert('모임 정보를 새로 확인해 주세요', '여행 공유에 필요한 서버 모임 정보를 아직 받지 못했어요. 최신 앱과 서버 연결을 확인한 뒤 다시 시도해 주세요.');
      return;
    }
    if (!isAccountMember || (remoteGroupSnapshotState !== 'ready' && !tripCreation.hasDraft(tripCreationScope))) {
      Alert.alert('활성 모임 계정이 필요해요', '모임의 활성 회원 정보가 확인되지 않았어요. 초대를 수락한 계정으로 로그인한 뒤 다시 시도해 주세요. 이름만 등록된 게스트는 계정 간 동기화 대상이 아니에요.');
      return;
    }
    const attempt = tripCreation.begin(tripCreationScope, () => ({ id: makeId(), ...details, expenses: [] }));
    if (!attempt) return;
    setTripSaving(true);
    try {
      const savedTrip = await attempt.saveAndConfirm(
        (trip) => createRemoteGroupTrip(client, groupDbId, trip),
        async (trip) => {
          const refreshed = await refreshRemoteGroupData(userId);
          if (!refreshed.remoteGroups) return undefined;
          const canonicalGroup = refreshed.remoteGroups.find((item) => item.group.id === groupId)?.group;
          return canonicalGroup?.trips.find((item) => item.id === trip.id) ?? null;
        },
      );
      if (!attempt.isCurrent()) return;
      if (!savedTrip) {
        Alert.alert('여행 저장 결과를 확인하지 못했어요', '연결을 확인한 뒤 이 화면에서 여행 만들기를 다시 눌러 주세요.');
        return;
      }
      setSelectedTripId(savedTrip.id);
      setScreen('trip');
    } catch (error) {
      if (attempt.isCurrent() && !signingOut.current) alertTripSaveError(error);
    } finally {
      attempt.finish();
      setTripSaving(false);
    }
  };

  const saveTrip = async () => {
    Keyboard.dismiss();
    if (!group) return;
    if (!tripName.trim() || !destination.trim() || !tripStartDate || !tripEndDate || !treasurerId) {
      return Alert.alert('여행 이름, 장소, 날짜, 회계를 모두 입력해 주세요.');
    }
    if (tripStartDate > tripEndDate) return Alert.alert('여행 종료일은 시작일보다 빠를 수 없어요.');
    const details = {
      name: tripName.trim(),
      destination: destination.trim(),
      detailAddress: detailAddress.trim(),
      dateRange: formatDateRange(tripStartDate, tripEndDate),
      treasurerId,
    };

    if (screen === 'create-trip') return createTrip(group.id, details);
    const base = editTripBase.current;
    if (!isGroupOwner || !supabase || !base || base.groupDbId !== selectedGroupDbId
      || activeNotificationUser.current !== base.userId || signingOut.current) {
      Alert.alert('여행을 수정할 수 없어요', '여행 수정은 모임 소유자 계정에서 할 수 있어요.');
      return;
    }
    if (base.saving) return;
    if (!trip || trip.id !== base.tripId) return Alert.alert('여행 정보를 찾을 수 없어요.');
    const isCurrent = () => editTripBase.current === base
      && activeNotificationUser.current === base.userId && !signingOut.current;
    base.saving = true;
    setTripSaving(true);
    let refreshing = false;
    try {
      if (JSON.stringify(details) !== JSON.stringify(base.savedDetails)) {
        await editRemoteGroupTripDetails(supabase, base.groupDbId, base.tripId, base.savedDetails ?? base.original, details);
        base.savedDetails = details;
      }
      if (!isCurrent()) return;
      refreshing = true;
      const refreshed = await refreshRemoteGroupData(base.userId);
      if (!isCurrent()) return;
      if (!refreshed.remoteGroups) throw new Error('Remote group refresh failed');
      const latestGroup = refreshed.remoteGroups.find((item) => item.groupDbId === base.groupDbId)?.group;
      const latestTrip = latestGroup?.trips.find((item) => item.id === base.tripId);
      editTripBase.current = null;
      setSelectedGroupId(latestGroup?.id ?? null);
      setSelectedTripId(latestTrip?.id ?? null);
      setScreen(latestTrip ? 'trip' : latestGroup ? 'group' : 'groups');
    } catch (error) {
      if (!isCurrent()) return;
      if (refreshing) {
        Alert.alert('최신 여행 정보를 불러오지 못했어요', '여행 정보는 저장했어요. 연결을 확인한 뒤 수정 완료를 다시 눌러 주세요.');
      } else {
        alertTripSaveError(error);
      }
    } finally {
      base.saving = false;
      setTripSaving(false);
    }
  };

  const startAddExpense = (draft?: TripExpenseDraft) => {
    if (!group) return;
    startAddExpenseIn(group, trip, draft);
  };
  // 홈 "지출 추가"(261223 §10-1)도 같은 함수: 그 여행을 고른 뒤 같은 입력 화면
  const startAddExpenseIn = (targetGroup: Group, targetTrip: Trip | null | undefined, draft?: TripExpenseDraft, returnTo: 'trip' | 'home' = 'trip') => {
    const group = targetGroup;
    const trip = targetTrip;
    if (trip && (selectedGroupId !== group.id || selectedTripId !== trip.id)) { setSelectedGroupId(group.id); setSelectedTripId(trip.id); }
    if (trip?.settledAt) {
      Alert.alert('정산이 완료된 여행이에요.', '지출을 추가하려면 정산 결과에서 다시 열어 주세요.');
      return;
    }
    const choices = getExpenseMemberChoices(group.members, remoteMemberStatuses[group.id]);
    setExpenseTitle(draft?.expense.title ?? '');
    setExpenseAmount(draft ? String(draft.expense.amount) : '');
    setPayerId(draft?.expense.payerId ?? choices.payers[0]?.id ?? '');
    setParticipantIds(draft?.expense.participantIds ?? choices.participants.map(({ id }) => id));
    setEditingExpenseId(null);
    setEditingExpenseDraftId(draft?.expense.id ?? null);
    expenseReturnScreen.current = returnTo;
    setScreen('add-expense');
  };

  // 261222_51: 정산 막힘 안내에서 그 초안으로 바로 이동(저장 전 → 초안 검토 화면, 다시 보낼 수 있음 → 여행 화면에서 다시 제출)
  const openSettlementBlockingDraft = (groupId: string, tripId: string, expenseId: string, action: 'review' | 'resend') => {
    if (selectedGroupId !== groupId || selectedTripId !== tripId) return;
    const draft = latestPhotoGroups.current.find(({ id }) => id === groupId)?.trips.find(({ id }) => id === tripId)
      ?.expenseDrafts?.find(({ expense }) => expense.id === expenseId);
    if (!draft) return;
    if (action === 'review') { startAddExpense(draft); return; }
    setScreen('trip');
    void runExpenseDraftAction(draft, 'resend');
  };

  // 261222_51: 초안 지우기 = 이 폰의 초안만 지우고 기기에 저장. 서버 지출은 절대 지우지 않는다. 보내는 중이면 불가
  const deleteExpenseDraft = (draft: TripExpenseDraft) => {
    const userId = authUser?.id;
    if (!group || !trip || !userId || storageUserId !== userId || storageState !== 'ready' || expenseDraftAction.current) return;
    const { id: groupId } = group;
    const { id: tripId } = trip;
    const expenseId = draft.expense.id;
    const { title, body } = expenseDraftDeleteConfirm(draft, money(draft.expense.amount));
    Alert.alert(title, body, [
      { text: '취소', style: 'cancel' },
      { text: '지우기', style: 'destructive', onPress: () => { void (async () => {
        if (expenseDraftAction.current || activeNotificationUser.current !== userId || signingOut.current
          || photoAccountEpoch.current !== photoAccountEpochAtRender) return;
        const currentGroups = latestPhotoGroups.current;
        const previous = currentGroups.find(({ id }) => id === groupId)?.trips.find(({ id }) => id === tripId)
          ?.expenseDrafts?.find(({ expense }) => expense.id === expenseId);
        if (!previous) return;
        const action = Symbol();
        expenseDraftAction.current = action;
        expenseDraftActionTripKey.current = `${groupId}:${tripId}`;
        setExpenseDraftBusy(true);
        const updateTrip = (current: Group[], update: (target: Trip) => Trip) => current.map((item) => item.id !== groupId
          ? item : { ...item, trips: item.trips.map((target) => target.id !== tripId ? target : update(target)) });
        const remove = (target: Trip) => setTripExpenseDraft(target, expenseId, undefined);
        try {
          const write = createAccountGroupStore(userId).saveAll(updateTrip(currentGroups, remove));
          setGroups((current) => updateTrip(current, remove));
          try {
            await write;
          } catch {
            if (activeNotificationUser.current === userId) {
              setGroups((current) => updateTrip(current, (target) =>
                target.expenseDrafts?.some(({ expense }) => expense.id === expenseId) ? target : setTripExpenseDraft(target, expenseId, previous)));
              Alert.alert('초안을 지우지 못했어요', '다시 시도해 주세요.');
            }
            return;
          }
          setToastMessage('초안을 지웠어요');
        } finally {
          if (expenseDraftAction.current === action) {
            expenseDraftAction.current = null;
            setExpenseDraftBusy(false);
          }
        }
      })(); } },
    ]);
  };

  const startEditExpense = (expense: Expense) => {
    if (trip?.settledAt) {
      Alert.alert('정산 완료된 여행이에요.', '지출을 수정하려면 정산 결과에서 다시 열어 주세요.');
      return;
    }
    setEditingExpenseId(expense.id);
    setEditingExpenseDraftId(null);
    setExpenseTitle(expense.title);
    setExpenseAmount(String(expense.amount));
    setPayerId(expense.payerId);
    setParticipantIds([...expense.participantIds]);
    setScreen('edit-expense');
  };

  const runExpenseDraftAction = async (draft: TripExpenseDraft, actionType: 'save' | 'submit' | 'resend', continueAdding = false) => {
    const userId = authUser?.id;
    if (!group || !trip || !userId || storageUserId !== userId || storageState !== 'ready' || expenseDraftAction.current) return;
    const { id: groupId } = group;
    const { id: tripId } = trip;
    const expenseId = draft.expense.id;
    const action = Symbol();
    const isCurrent = () => activeNotificationUser.current === userId && !signingOut.current
      && photoAccountEpoch.current === photoAccountEpochAtRender && expenseDraftAction.current === action;
    const updateDraft = async (next?: TripExpenseDraft) => {
      const currentGroups = latestPhotoGroups.current;
      const currentTrip = currentGroups.find(({ id }) => id === groupId)?.trips.find(({ id }) => id === tripId);
      if (!isCurrent() || !currentTrip) throw new Error('이 계정의 여행 정보를 다시 확인해 주세요.');
      const previous = currentTrip.expenseDrafts?.find(({ expense }) => expense.id === expenseId);
      const updateTrip = (current: Group[], update: (target: Trip) => Trip) => current.map((item) => item.id !== groupId
        ? item : { ...item, trips: item.trips.map((target) => target.id !== tripId ? target : update(target)) });
      const update = (target: Trip) => setTripExpenseDraft(target, expenseId, next);
      const write = createAccountGroupStore(userId).saveAll(updateTrip(currentGroups, update));
      setGroups((current) => updateTrip(current, update));
      try {
        await write;
      } catch {
        if (isCurrent()) setGroups((current) => updateTrip(current, (target) =>
          target.expenseDrafts?.find(({ expense }) => expense.id === expenseId) === next
            ? setTripExpenseDraft(target, expenseId, previous) : target));
        throw new Error('초안을 기기에 저장하지 못했어요. 다시 시도해 주세요.');
      }
    };

    expenseDraftAction.current = action;
    expenseDraftActionTripKey.current = `${groupId}:${tripId}`;
    setExpenseDraftBusy(true);
    try {
      if (actionType !== 'resend') {
        await updateDraft(draft);
        if (!isCurrent()) return;
        if (continueAdding) continueAddingExpense();
        else setScreen((current) => current === 'add-expense' ? 'trip' : current);
      }
      if (actionType === 'save') return;
      if (draft.submission && !draft.submission.safeToResend) return;
      const client = supabase;
      if (!client) throw new Error('연결을 확인한 뒤 여행에서 초안을 제출해 주세요.');
      const { data: { user }, error: authError } = await client.auth.getUser();
      if (!isCurrent()) return;
      if (authError || user?.id !== userId) throw new Error('로그인과 연결을 확인한 뒤 여행에서 초안을 제출해 주세요.');
      const refreshed = await refreshRemoteGroupData(userId);
      if (!isCurrent()) return;
      const remoteGroup = refreshed.remoteGroups?.find((item) => item.group.id === groupId);
      const remoteTrip = remoteGroup?.group.trips.find(({ id }) => id === tripId);
      const dbId = remoteGroup?.groupDbId;
      if (!remoteGroup || !remoteTrip || !dbId || !photoGroupAccess.current.has(dbId)
        || ((selectedGroupDbId || group.sharedDbId) && dbId !== (selectedGroupDbId || group.sharedDbId))) {
        throw new Error('활성 모임 멤버십과 최신 여행 정보를 확인한 뒤 초안을 제출해 주세요.');
      }
      const snapshot = await loadRemoteTripSync(client, dbId, tripId);
      if (!isCurrent() || !photoGroupAccess.current.has(dbId)) return;
      if (snapshot.groupRevision < (tripSyncRevisions.current.get(`${groupId}:${tripId}`) ?? -1)) {
        throw new Error('여행 정보가 갱신됐어요. 최신 내용을 확인한 뒤 초안을 제출해 주세요.');
      }
      void applyTripSyncSnapshot(snapshot, groupId, tripId, dbId);
      if (snapshot.expenses.some(({ id }) => id === expenseId) ||
        (draft.legacy && remoteTrip.expenses.some(({ id }) => id === expenseId))) return;
      if (!draft.submission) {
        if (snapshot.settledAt) throw new Error('정산이 완료된 여행이에요. 정산을 다시 연 뒤 초안을 제출해 주세요.');
        const { payerId, participantIds } = draft.expense;
        if ([payerId, ...participantIds].some((id) => remoteGroup.memberStatuses[id] !== 'active')) {
          // 261222_51: 누가 모임에 없는지 이름으로 알림(초안 검토에서 그 사람 칩이 보여 해제 가능)
          throw new Error(draftInactiveMembersMessage(draftInactiveMembers(draft.expense, group.members, remoteGroup.memberStatuses).map(({ name }) => name)));
        }
      }
      const submission = draft.submission ?? { commandId: createIdempotencyKey(), safeToResend: true };
      const submittedDraft = { expense: draft.expense, submission };
      if (!draft.submission) await updateDraft(submittedDraft);
      if (!isCurrent() || !photoGroupAccess.current.has(dbId)) return;

      try {
        await createRemoteExpense(client, dbId, tripId, draft.expense, submission.commandId);
      } catch (error) {
        if (!isCurrent()) return;
        const status = tripSyncCommandStatusFromError(error, true);
        if (status.remoteState === 'rejected' && !draft.submission) {
          await updateDraft(draft);
        } else if (status.remoteState === 'unknown' && !status.safeToResend) {
          await updateDraft({ ...submittedDraft, submission: { ...submission, safeToResend: false } });
        }
        // 261222_51: 응답 끊긴 뒤 다시 불러오기에도 시간 제한(기존 상수)
        const settled = await settleWithin(loadRemoteTripSync(client, dbId, tripId));
        const latest = settled.status === 'done' ? settled.value : undefined;
        if (!isCurrent()) return;
        if (latest) void applyTripSyncSnapshot(latest, groupId, tripId, dbId);
        if (!latest?.expenses.some(({ id }) => id === expenseId)) {
          Alert.alert('지출 반영을 확인하지 못했어요', tripSyncFailureMessage(error, '연결 후 다시 동기화해 주세요.'));
        }
        return;
      }
      // Read the current record even after a successful replay. The original
      // command result may describe an expense that was edited or deleted later.
      const latest = await loadRemoteTripSync(client, dbId, tripId);
      if (!isCurrent()) return;
      if (!latest.expenses.some(({ id }) => id === expenseId)) await updateDraft();
      if (isCurrent()) void applyTripSyncSnapshot(latest, groupId, tripId, dbId);
    } catch (error) {
      if (isCurrent()) Alert.alert(actionType === 'save' ? '초안을 저장하지 못했어요' : '지출을 제출하지 못했어요',
        error instanceof RemoteTripSyncError ? tripSyncFailureMessage(error, '연결 후 다시 동기화해 주세요.')
          : error instanceof Error ? error.message : '다시 시도해 주세요.');
    } finally {
      if (expenseDraftAction.current === action) {
        expenseDraftAction.current = null;
        setExpenseDraftBusy(false);
      }
    }
  };

  // 저장은 그대로 끝난 뒤, 폼을 닫지 않고 내역·금액만 비워 다음 지출을 바로 입력하게 한다
  const continueAddingExpense = () => {
    const next = nextExpenseFormAfterSave({ title: expenseTitle, amount: expenseAmount, payerId, participantIds });
    setExpenseTitle(next.title);
    setExpenseAmount(next.amount);
    setPayerId(next.payerId);
    setParticipantIds(next.participantIds);
    setEditingExpenseDraftId(null);
    setToastMessage('저장했어요 · 다음 지출을 입력하세요');
    setTimeout(() => expenseTitleInput.current?.focus(), 0);
  };

  const saveExpense = (continueAdding = false) => expenseSaveFlight.current!.run(() => {
    setExpenseSaving(true);
    return saveExpenseOnce(continueAdding);
  });

  const saveExpenseOnce = async (continueAdding: boolean) => {
    Keyboard.dismiss();
    if (!group || !trip) return;
    if (trip.settledAt) {
      Alert.alert('정산이 완료된 여행이에요.', '지출을 수정하려면 정산 결과에서 다시 열어 주세요.');
      return;
    }
    const amount = Number(expenseAmount);
    if (!expenseTitle.trim() || !Number.isSafeInteger(amount) || amount <= 0) {
      return Alert.alert('내역과 1원 이상의 금액을 입력해 주세요.');
    }
    if (!payerId || participantIds.length === 0) {
      return Alert.alert('결제자와 비용을 나눌 멤버를 선택해 주세요.');
    }

    if (screen === 'edit-expense' && !editingExpenseId) {
      Alert.alert('수정할 지출을 찾지 못했어요.');
      return;
    }
    const expenseDetails = {
      id: screen === 'edit-expense' ? editingExpenseId! : editingExpenseDraftId ?? (isSharedExpenseGroup ? createIdempotencyKey() : makeId()),
      title: expenseTitle.trim(),
      amount,
      payerId,
      participantIds: [...participantIds],
    };
    const expense: Expense = screen === 'edit-expense'
      ? {
        ...expenseDetails,
        createdByUserId: trip.expenses.find((item) => item.id === editingExpenseId)?.createdByUserId,
        version: trip.expenses.find((item) => item.id === editingExpenseId)?.version,
      }
      : createExpense(expenseDetails, authUser?.id);
    if (screen === 'add-expense' && (isSharedExpenseGroup || editingExpenseDraftId)) {
      const existingDraft = trip.expenseDrafts?.find((item) => item.expense.id === editingExpenseDraftId);
      if (editingExpenseDraftId && (!existingDraft || existingDraft.submission)) {
        return Alert.alert('초안 상태가 바뀌었어요', '여행 화면에서 지출을 다시 확인해 주세요.');
      }
      await runExpenseDraftAction({ ...existingDraft, expense }, existingDraft ? 'submit' : 'save', continueAdding && !existingDraft);
      return;
    }
    const nextGroups = groups.map((item) => item.id !== group.id ? item : {
      ...item,
      trips: item.trips.map((existingTrip) => existingTrip.id !== trip.id ? existingTrip : {
        ...(screen === 'edit-expense'
          ? replaceTripExpense(existingTrip, expense)
          : { ...existingTrip, expenses: [expense, ...existingTrip.expenses] }),
      }),
    });
    if (!isSharedExpenseGroup) {
      setGroups(nextGroups);
      if (continueAdding && screen === 'add-expense') continueAddingExpense();
      else setScreen('trip');
      return;
    }
    if (!canSyncSelectedTrip() || !supabase || expense.version === undefined) {
      return Alert.alert('지출을 수정하지 못했어요', '연결과 최신 여행 정보를 확인한 뒤 다시 시도해 주세요.');
    }
    const tripKey = `${group.id}:${trip.id}`;
    const operationKey = `${tripKey}:expense:${expense.id}`;
    const operationId = startTripSyncOperation(operationKey);
    const statusGeneration = tripSyncStatusGenerations.current.begin(tripKey);
    const dbId = remoteGroupDbIds[group.id];
    const userId = authUser?.id;
    try {
      const saved = await updateRemoteExpense(supabase, dbId, trip.id, expense, expense.version);
      if (activeNotificationUser.current !== userId || photoAccountEpoch.current !== photoAccountEpochAtRender) return;
      const latestRevision = tripSyncRevisions.current.get(tripKey) ?? -1;
      const savedExpense = saved.entity;
      if (savedExpense && tripSyncOperations.current.get(operationKey) === operationId && saved.groupRevision >= latestRevision) {
        tripSyncRevisions.current.set(tripKey, saved.groupRevision);
        setGroups((current) => current.map((item) => item.id !== group.id ? item : {
          ...item,
          trips: item.trips.map((existingTrip) => existingTrip.id !== trip.id
            || !existingTrip.expenses.some((itemExpense) => itemExpense.id === savedExpense.id)
            ? existingTrip
            : { ...existingTrip, expenses: mergeTripExpenses(existingTrip.expenses, [savedExpense]) }),
        }));
      }
      const ownsSyncStatus = tripSyncOperations.current.get(operationKey) === operationId;
      finishTripSyncOperation(operationKey, operationId);
      if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(tripKey, statusGeneration)) {
        setTripSyncMessage('');
        setTripSyncOutcomeFor(group.id, trip.id, 'applied', saved.commandId);
      }
      setScreen((current) => current === 'edit-expense' ? 'trip' : current);
    } catch (error) {
      if (activeNotificationUser.current !== userId || photoAccountEpoch.current !== photoAccountEpochAtRender) return;
      const snapshot = await loadRemoteTripSync(supabase, dbId, trip.id).catch(() => undefined);
      if (snapshot) void applyTripSyncSnapshot(snapshot, group.id, trip.id, dbId);
      if (activeNotificationUser.current === userId && photoAccountEpoch.current === photoAccountEpochAtRender) {
        Alert.alert('지출 수정 반영을 확인하지 못했어요', tripSyncFailureMessage(error, '다시 동기화해 최신 지출을 확인해 주세요.'));
      }
    } finally {
      finishTripSyncOperation(operationKey, operationId);
    }
  };

  const deleteExpense = (expense: Expense) => {
    if (!group || !trip) return;
    if (trip.settledAt) {
      Alert.alert('정산 완료된 여행이에요.', '지출을 삭제하려면 정산 결과에서 다시 열어 주세요.');
      return;
    }
    Alert.alert(
      '지출 내역을 삭제할까요?',
      `${expense.title} · ${money(expense.amount)}을 삭제하면 정산 결과가 다시 계산돼요.`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () => { void (async () => {
            const tripKey = `${group.id}:${trip.id}`;
            const operationKey = `${tripKey}:expense:${expense.id}`;
            const operationId = startTripSyncOperation(operationKey);
            const statusGeneration = tripSyncStatusGenerations.current.begin(tripKey);
            const revisionAtStart = tripSyncRevisions.current.get(tripKey) ?? -1;
            const previousExpense = trip.expenses.find((item) => item.id === expense.id);
            const update = (current: Group[]) => current.map((item) => item.id !== group.id ? item : {
              ...item,
              trips: item.trips.map((existingTrip) => existingTrip.id !== trip.id
                ? existingTrip
                : removeTripExpense(existingTrip, expense.id)),
            });
            if (!canSyncSelectedTrip() || !supabase) {
              if (isSharedExpenseGroup) Alert.alert('지출을 삭제하지 못했어요', '연결과 최신 여행 정보를 확인한 뒤 다시 시도해 주세요.');
              else setGroups(update);
              finishTripSyncOperation(operationKey, operationId);
              return;
            }
            let localSaved = false;
            try {
              await persistTripCommandSnapshot(update);
              localSaved = true;
              if (expense.version === undefined) throw new Error('이 지출은 공유 서버에 등록된 기록이 아니에요.');
              const result = await deleteRemoteExpense(supabase, remoteGroupDbIds[group.id], trip.id, expense.id, expense.version);
              const latestRevision = tripSyncRevisions.current.get(tripKey) ?? -1;
              if (tripSyncOperations.current.get(operationKey) === operationId && result.groupRevision >= latestRevision) {
                tripSyncRevisions.current.set(tripKey, result.groupRevision);
              }
              const ownsSyncStatus = tripSyncOperations.current.get(operationKey) === operationId;
              finishTripSyncOperation(operationKey, operationId);
              if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(tripKey, statusGeneration)) {
                setTripSyncMessage('');
                setTripSyncOutcomeFor(group.id, trip.id, 'applied', result.commandId);
              }
            } catch (error) {
              if (localSaved) await recoverFailedTripSyncEntity({ kind: 'expense', groupId: group.id, tripId: trip.id, dbId: remoteGroupDbIds[group.id], expenseId: expense.id, previous: previousExpense, operationKey, operationId, revisionAtStart });
              const ownsSyncStatus = tripSyncOperations.current.get(operationKey) === operationId;
              finishTripSyncOperation(operationKey, operationId);
              const status = tripSyncCommandStatusFromError(error, localSaved);
              if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(tripKey, statusGeneration)) setTripSyncOutcomeFor(group.id, trip.id, status.failureStage === 'local_save' ? 'local-save-failed' : status.remoteState === 'rejected' ? 'rejected' : 'unknown', status.commandId);
              if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(tripKey, statusGeneration)) setTripSyncMessage(tripSyncFailureMessage(error, '지출 삭제를 다른 기기와 동기화하지 못했어요.'));
              // 261222_46: 실패하면 서버 기록을 다시 받거나 되살리므로(recoverFailedTripSyncEntity) "이 기기에서는 삭제했지만"은 틀린 말
              Alert.alert('지출 삭제를 확인하지 못했어요', '모임 서버에 삭제가 반영됐는지 확인하지 못했어요. 지출 내역을 확인한 뒤 필요하면 다시 삭제해 주세요.');
            }
          })(); } },
      ],
    );
  };

  const updateSettlementStatus = (completed: boolean) => {
    if (!group || !trip) return;
    if (completed && settlementPrecheckInFlight.current) return;
    // 261222_49: 비교 기준 = 확인창을 띄운 순간 화면에 보인 지출. "완료 표시" 뒤 서버와 비교, 그 사이 바뀌었으면 멈추고 새 금액
    const baseline: SettlementPrecheckBaseline = { members: group.members, expenses: trip.expenses };
    Alert.alert(
      completed ? '정산을 완료할까요?' : '정산을 다시 열까요?',
      completed
        ? settlementCompleteConfirmBody(isSharedExpenseGroup)
        : '정산을 다시 열면 지출을 추가할 수 있고, 정산 결과도 새 지출 기준으로 계산됩니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: completed ? '완료 표시' : '다시 열기',
          onPress: () => { void (async () => {
            // 261222_48: 공유 여행 정산 완료는 먼저 서버 재조회 → 같을 때만 진행. 기기 전용·다시 열기는 그대로
            let checkedInputVersion: number | undefined;
            if (completed && canSyncSelectedTrip() && supabase && remoteGroupDbIds[group.id]) {
              if (settlementPrecheckInFlight.current) return;
              settlementPrecheckInFlight.current = true;
              setSettlementChecking('markComplete');
              const sync = settlementRequestSync.current;
              const isCurrent = () => (sync ? sync.isCurrent() : true);
              let outcome: Awaited<ReturnType<typeof runSettlementPrecheck>> = null;
              try {
                outcome = await runSettlementPrecheck(group.id, trip.id, remoteGroupDbIds[group.id], baseline, isCurrent);
              } finally {
                settlementPrecheckInFlight.current = false;
                setSettlementChecking(null);
              }
              if (outcome?.status !== 'proceed' || !isCurrent()) return;
              checkedInputVersion = outcome.snapshot.inputVersion;
            }
            const key = `${group.id}:${trip.id}`;
            const operationKey = `${key}:settlement`;
            const operationId = startTripSyncOperation(operationKey);
            const statusGeneration = tripSyncStatusGenerations.current.begin(key);
            const revisionAtStart = tripSyncRevisions.current.get(key) ?? -1;
            const previousSettledAt = trip.settledAt;
            const optimisticSettledAt = completed ? new Date().toISOString() : undefined;
            const update = (current: Group[]) => current.map((item) => item.id !== group.id ? item : {
              ...item,
              trips: item.trips.map((existingTrip) => existingTrip.id !== trip.id ? existingTrip : {
                ...existingTrip,
                settledAt: optimisticSettledAt,
              }),
            });
            if (!canSyncSelectedTrip() || !supabase) {
              setGroups(update);
              finishTripSyncOperation(operationKey, operationId);
              showSettlementStatusToast(completed, 'saved');
              return;
            }
            let localSaved = false;
            let completeSent: { inputVersion: number; expectedVersion: number } | undefined;
            try {
              await persistTripCommandSnapshot(update);
              localSaved = true;
              const expectedVersion = tripSyncVersions.current.get(key)?.settlementVersion ?? 0;
              const inputVersion = checkedInputVersion ?? tripSyncVersions.current.get(key)?.inputVersion;
              if (completed && inputVersion === undefined) throw new Error('최신 정산 입력 버전을 확인하지 못했습니다. 여행 정보를 새로고침해 주세요.');
              if (completed) completeSent = { inputVersion: inputVersion!, expectedVersion };
              const result = completed
                ? await completeRemoteSettlement(supabase, remoteGroupDbIds[group.id], trip.id,
                    inputVersion!, expectedVersion)
                : await reopenRemoteSettlement(supabase, remoteGroupDbIds[group.id], trip.id, expectedVersion);
              const latestRevision = tripSyncRevisions.current.get(key) ?? -1;
              if (tripSyncOperations.current.get(operationKey) === operationId && result.groupRevision >= latestRevision) {
                tripSyncRevisions.current.set(key, result.groupRevision);
                tripSyncVersions.current.set(key, {
                  coverVersion: tripSyncVersions.current.get(key)?.coverVersion ?? 0,
                  settlementVersion: result.entityVersion,
                  inputVersion: tripSyncVersions.current.get(key)?.inputVersion,
                });
                setGroups((current) => current.map((item) => item.id !== group.id ? item : {
                  ...item,
                  trips: item.trips.map((existingTrip) => existingTrip.id === trip.id ? {
                    ...existingTrip, settledAt: result.entity?.settledAt ?? undefined,
                    syncRevision: Math.max(existingTrip.syncRevision ?? -1, result.groupRevision),
                  } : existingTrip),
                }));
              }
              const ownsSyncStatus = tripSyncOperations.current.get(operationKey) === operationId;
              finishTripSyncOperation(operationKey, operationId);
              if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(key, statusGeneration)) {
                setTripSyncMessage('');
                setTripSyncOutcomeFor(group.id, trip.id, 'applied', result.commandId);
              }
              if (ownsSyncStatus) showSettlementStatusToast(completed, 'saved');
            } catch (error) {
              // 261222_51: 다시 불러오기가 시간 제한에 걸려도 작업 번호를 바로 풀지 않고 한 번 더(같은 상수) 기다려,
              // 늦게 온 결과(완료 여부·되돌림)가 버려지지 않게 한다. 그 사이 이 여행 정산은 '저장 중'으로 멈춘다.
              let recovering: Promise<unknown> | undefined;
              const recover = () => {
                const work = recoverFailedTripSyncEntity({ kind: 'settlement', groupId: group.id, tripId: trip.id, dbId: remoteGroupDbIds[group.id], previous: previousSettledAt, optimistic: optimisticSettledAt, operationKey, operationId, revisionAtStart });
                recovering = work;
                return work;
              };
              // 261222_50: 완료 RPC 응답만 끊겼을 수 있으면(연결 오류) 다시 불러와 서버에 완료됐는지 확인. 자동 재요청 없음
              let resolution: 'applied' | 'unconfirmed' | 'failed' = 'failed';
              if (localSaved && completeSent) {
                const sent = completeSent;
                const outcome = await resolveSettlementRpcFailure({
                  error,
                  reload: async () => {
                    const snapshot = await recover();
                    if (!snapshot) throw new Error('settlement_reload_failed');
                    return snapshot;
                  },
                  isApplied: (snapshot) => isSettlementCompleteApplied(snapshot, sent.inputVersion, sent.expectedVersion),
                  isCurrent: () => true,
                });
                if (outcome.status === 'applied' || outcome.status === 'unconfirmed') resolution = outcome.status;
              } else if (localSaved) await settleWithin(recover());
              const ownsSyncStatus = tripSyncOperations.current.get(operationKey) === operationId;
              const pendingRecover = recovering as Promise<unknown> | undefined;
              if (pendingRecover) void settleWithin(pendingRecover).then(() => finishTripSyncOperation(operationKey, operationId));
              else finishTripSyncOperation(operationKey, operationId);
              if (resolution === 'applied') {
                if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(key, statusGeneration)) {
                  setTripSyncMessage('');
                  setTripSyncOutcomeFor(group.id, trip.id, 'applied');
                }
                if (ownsSyncStatus) showSettlementStatusToast(completed, 'saved');
                return;
              }
              if (resolution === 'unconfirmed') {
                if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(key, statusGeneration)) setTripSyncOutcomeFor(group.id, trip.id, 'unknown');
                const { title, body } = settlementPrecheckNoticeMessage({ kind: 'unconfirmed' });
                Alert.alert(title, body);
                return;
              }
              const status = tripSyncCommandStatusFromError(error, localSaved);
              if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(key, statusGeneration)) setTripSyncOutcomeFor(group.id, trip.id, status.failureStage === 'local_save' ? 'local-save-failed' : status.remoteState === 'rejected' ? 'rejected' : 'unknown', status.commandId);
              if (ownsSyncStatus && tripSyncStatusGenerations.current.isCurrent(key, statusGeneration)) setTripSyncMessage(tripSyncFailureMessage(error, '정산 상태를 다른 기기와 동기화하지 못했어요.'));
              if (ownsSyncStatus) showSettlementStatusToast(completed, 'failed');
              Alert.alert('정산 동기화 실패', '이 기기에서는 상태를 바꿨지만 모임 서버에 반영하지 못했습니다.');
            }
          })(); } },
      ],
    );
  };

  const addQuickExpenseAmount = (increment: number) => {
    setExpenseAmount((current) => {
      const currentAmount = Number(current) || 0;
      const nextAmount = currentAmount + increment;
      return Number.isSafeInteger(nextAmount) ? String(nextAmount) : current;
    });
  };

  const toggleParticipant = (memberId: string) => {
    setParticipantIds((current) => current.includes(memberId)
      ? current.filter((id) => id !== memberId)
      : [...current, memberId],
    );
  };

  const headerContext = screen === 'home'
    ? '친구들과 함께'
    : screen === 'local-migration'
      ? '휴대폰 기록 이전'
    : screen === 'groups'
      ? '내 모임'
      : screen === 'trips'
        ? '여행 기록'
        : screen === 'map'
          ? '추억 지도'
          : screen === 'settlements'
            ? '여행 정산'
    : screen === 'account'
      ? '내 계정'
    : screen === 'friends'
      ? '친구 관리'
    : screen === 'notifications'
      ? '알림'
    : screen === 'create-group'
      ? '친구 모임 만들기'
      : screen === 'edit-group'
        ? '모임 수정'
      : screen === 'trip-bet'
        ? tripBetTitle
      // 261222_42: 머리줄 알약은 바로 아래 판 제목과 같은 말 금지 — 모임 상세 "모임", 여행 상세는 모임 이름
      : screen === 'group'
        ? '모임'
      : screen === 'create-trip'
        ? group?.name
      : screen === 'trip'
        ? group?.name ?? trip?.name
        : trip?.name;

  // 261222_54c B안 규격 8-17: 앱 시작·계정 확인 중 = 바탕 그라데이션 + 가운데 로고 title(1초 넘으면 meta), 실패 = 오류 화면
  if (authStatus === 'checking') {
    return (
      <SafeAreaView style={styles.safeArea}>
        {authInitError ? (
          <BErrorState title={authInitError} reason="인터넷 연결을 확인한 뒤 다시 시도해 주세요." onRetry={() => {
            setAuthInitError('');
            setAuthInitAttempt((current) => current + 1);
          }} />
        ) : <BLoadingGate meta="로그인 상태를 확인하고 있어요" />}
      </SafeAreaView>
    );
  }

  if (authStatus !== 'signed-in') {
    // 261222_54c B안 규격 8-15: 탭바·머리줄 없음. 로그인만 앱에 넣은 여행 사진(폭 전체, 높이 40%, 아래 80은 바탕색으로) — 키보드가 올라오면 줄임
    const loginPhoto = !authUser && !passwordResetStep && !authVerificationPending && authMode === 'sign-in' && isSupabaseConfigured;
    const loginPhotoHeight = Math.round(windowSize.height * (keyboardShown ? STATE.loginPhotoKeyboardRatio : STATE.loginPhotoRatio));
    return (
      <SafeAreaView style={styles.safeArea}>
        {/* 261223_58: 로그인 사진은 위 그늘 없음(사진 위 글자 없음) → 상태바는 테마 색(낮·노을 어두운 글자, 밤 밝은 글자). 'full' 보고 안 함 */}
        {/* 261223_56 (재점검 2): 사진을 화면 맨 위(상태바 밑)까지. ScrollView가 안쪽 음수 여백을 잘라서 ScrollView째 올린다 */}
        <ScrollView
          ref={attachContentScroll}
          style={loginPhoto ? { marginTop: -HEADER_STATUS_TOP } : undefined}
          contentContainerStyle={[styles.bAuthContent, !loginPhoto && styles.bAuthContentPlain]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        >
          {loginPhoto ? (
            <View style={[styles.bLoginPhoto, { height: loginPhotoHeight + HEADER_STATUS_TOP }]} accessible={false}>
              <Image source={LOGIN_PHOTOS[themeId]} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />
              <BottomFade style={styles.bLoginPhotoFade} />
            </View>
          ) : null}
          <View style={styles.bCol}>
            {renderAuthPanel()}
            {invitationLink?.kind === 'valid' ? <Text style={styles.bSmallCenter}>로그인하면 받은 모임 초대를 확인할 수 있어요.</Text> : null}
            {legacyMigration === null ? <BSkeleton style={styles.bBandTop} accessibilityLabel="기록 확인 중" /> : null}
            {/* 규격 8-15: 로그인 진행 상세(진단)는 간편 로그인 아래 small muted */}
            {authDiagnostic ? (
              <View style={styles.bAuthDiag}>
                <AuthDiagnosticDetails diagnostic={authDiagnostic} />
                {authMessage ? <Text style={[styles.bMetaCenter, styles.bAuthMessage]} accessibilityRole="alert">{authMessage}</Text> : null}
                {cancelSocialReturn ? <SmallAction label="로그인 취소" floating={false} onPress={cancelSocialReturn} /> : null}
              </View>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (socialState === 'loading') {
    return <SafeAreaView style={styles.safeArea}>
      <BLoadingGate meta="계정 프로필을 확인하고 있어요">
        {authDiagnostic?.stage === 'profile' ? <AuthDiagnosticDetails diagnostic={authDiagnostic} /> : null}
      </BLoadingGate>
    </SafeAreaView>;
  }

  if (socialState === 'error') {
    return <SafeAreaView style={styles.safeArea}>
      <BErrorState title="계정 프로필을 불러오지 못했어요" reason={socialError} onRetry={() => {
        setSocialState('loading');
        setProfileLoadAttempt((current) => current + 1);
      }}>
        {authDiagnostic?.stage === 'profile' ? <AuthDiagnosticDetails diagnostic={authDiagnostic} /> : null}
        <SmallAction label={authBusy ? '로그아웃 중…' : '로그아웃'} floating={false} onPress={() => { void signOut(); }} disabled={authBusy} />
      </BErrorState>
    </SafeAreaView>;
  }

  if (!socialProfile?.nickname && screen !== 'notifications') return renderNicknameSetup();

  if (storageState === 'error') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <BErrorState title="여행 기록을 열지 못했어요" reason={storageError ?? undefined} onRetry={retryStorageLoad} />
      </SafeAreaView>
    );
  }

  if (storageState === 'loading' || storageUserId !== authUser?.id) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <BLoadingGate meta="이 계정의 여행 기록을 불러오고 있어요" />
      </SafeAreaView>
    );
  }

  if (invitationLink && authUser?.id && linkSession.isCurrent(invitationLink, authUser.id)) {
    const preview = invitationLinkPreview?.link === invitationLink && invitationLinkPreview.userId === authUser.id
      ? invitationLinkPreview : null;
    const details = preview && 'details' in preview ? preview.details : null;
    const failure = invitationLink.kind === 'invalid' ? invitationLinkErrorMessage(new Error('invitation_invalid'))
      : preview && 'error' in preview ? preview.error : null;
    // 261222_54c B안: 판 없이 제목 title → 모임 이름 section → 안내 meta → 긴 버튼 하나 → 작은 글자 버튼 "닫기"
    return (
      <SafeAreaView style={styles.safeArea}>
        {/* 261224_62 규격 4-5: 초대 화면 머리줄 왼쪽 로고(닉네임 정하기와 같음) */}
        <View style={[styles.headerBar, styles.headerBarPrimary, styles.bAuthHeader]}>
          <BrandLogo editorial />
        </View>
        <ScrollView contentContainerStyle={styles.bAuthContent}>
          <View style={styles.bCol}>
            {renderAuthLead('모임 초대')}
            {failure ? <Text style={styles.bMetaCenter} accessibilityLiveRegion="polite">{failure.message}</Text> : null}
            {!details && !failure ? <BSkeleton style={styles.bBandTop} accessibilityLabel="초대 확인 중" /> : null}
            {details ? <>
              <Text style={[styles.bSectionTitle, styles.bAuthInviteName]}>{details.groupName}</Text>
              <Text style={styles.bMetaCenter}>{details.memberName} 이름으로 초대받았어요. 수락하면 이 계정으로 모임에 참여해요.</Text>
            </> : null}
            <View style={styles.bAuthForm}>
              {details ? <PrimaryAction label={invitationLinkAccepting ? '수락 중…' : '초대 수락'} onPress={() => { void confirmInvitationLink(); }} busy={invitationLinkAccepting} /> : null}
              {failure?.retry ? <PrimaryAction label="다시 시도" onPress={() => setInvitationPreviewAttempt((attempt) => attempt + 1)} /> : null}
              <SmallAction label="닫기" floating={false} onPress={closeInvitationLink} disabled={invitationLinkAccepting} style={styles.bAuthSmall} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (friendIntroVisible && screen !== 'notifications') return renderFriendIntro();


  const renderAccountAvatarButton = (floating: boolean, st: AppStyles = styles) => (
    <Pressable
      onPress={openAccount}
      style={floating ? st.floatingHeaderCirclePress : st.headerAccountButton}
      accessibilityRole="button"
      accessibilityLabel="내 계정"
      accessibilityState={{ selected: screen === 'account' }}
    >
      <View style={st.headerAvatar}>
        {profilePhotoUri
          ? <Image source={{ uri: profilePhotoUri }} style={st.headerAvatarImage} />
          // 261224_65 L3: 원 바탕(selected)은 사진 위 머리줄에서도 그대로라 글자도 원래 테마 ink(사진 위 흰 글자로 바꾸지 않음)
          : <Text style={[st.headerAvatarText, { color: theme.ink }]}>{socialProfile?.nickname?.slice(0, 1) ?? '모'}</Text>}
      </View>
    </Pressable>
  );
  // 폼 화면(탭 숨김)은 헤더 2개(뒤로·제목)만, 그 외 2단계 화면은 오른쪽 원(내 계정)까지 3개 — 구성안 §3c
  const floatingHeaderHasTrailing = shouldShowBottomNavigation;
  const contentBottomPadding = BOTTOM_NAV_CONTENT_PADDING;
  // 유리 위 칩 글자: C·B는 칩 바탕만으로 읽혀 후광 없음, A는 후광 (v4c §10)
  const chipHalo = theme.isDark ? 'light' as const : 'none' as const;
  // 화면 끝에서 하는 동작은 아래 버튼 줄(chrome) 안 (구성안 §4 주 버튼). 버튼·조건·동작은 그대로 옮겼다
  // 261222_45: 정산 결과 아래 버튼 줄 = 단계 × 총무 여부(settlementBarActions). 조건·동작은 지금 코드 그대로, 자리만 옮김
  // ── 261222_53 B안 5화면 배치 (규격 §5 사진 · §7 접음·펼침) ──
  const isExpenseScreen = screen === 'add-expense' || screen === 'edit-expense';
  // 261222_54a: 나머지 화면(모임·여행 목록·만들기·친구·알림·설정)도 B안 배치(판 없음, 가운데 한 줄 최대 540)
  const bRestScreen = (['groups', 'group', 'create-group', 'edit-group', 'trips', 'settlements', 'create-trip', 'edit-trip', 'friends', 'notifications', 'account', 'local-migration'] as Screen[]).includes(screen);
  // 261222_54b: 내기(준비·진행·결과)도 B안 머리줄(뒤로만)·판 없는 본문
  const bScreen = screen === 'home' || screen === 'trip' || isExpenseScreen || screen === 'settlement' || screen === 'trip-bet' || bRestScreen;
  // 폭 680부터 홈·여행 상세·지출 입력은 두 칸(왼쪽 48% 고정, 오른쪽 52%)
  const twoColumn = windowSize.width >= LAYOUT.twoColumnMinWidth && (screen === 'home' || (screen === 'trip' && Boolean(group && trip)) || (isExpenseScreen && Boolean(group && trip)));
  const leftPaneWidth = twoColumn ? Math.round(windowSize.width * LAYOUT.leftRatio) : 0;
  const clampRound = (value: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, value)));
  const tripPhotoList = trip?.photos ?? [];
  const tripCover = trip ? getTripCoverPhoto(trip.photos, trip.coverPhotoId) : undefined;
  // 화면 맨 위(상태바 뒤)부터 시작하는 사진·하늘 높이. 0이면 머리줄 아래에서 시작
  const photoTopHeight = twoColumn ? 0
    : screen === 'home' ? clampRound(windowSize.height * PHOTO.heroRatio, PHOTO.heroMin, PHOTO.heroMax)
      : screen === 'settlement' && trip ? Math.round(Math.min(windowSize.width / PHOTO.rowAspect, windowSize.width >= ACTION.wideMinWidth ? windowSize.height * PHOTO.settleMaxRatio : Number.POSITIVE_INFINITY))
        : 0;
  const photoFadeStart = Math.max(0, photoTopHeight - HEADER_STATUS_TOP - HEADER_BAR_HEIGHT);
  const headerOnPhoto = photoTopHeight > 0 && !pastTopPhoto;
  const onContentScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    headerBand.onScroll(event);
    if (screen === 'trip') updateTripFollow(event.nativeEvent.contentOffset.y);
    if (photoTopHeight <= 0) return;
    const past = event.nativeEvent.contentOffset.y > photoFadeStart;
    if (past !== pastTopPhotoRef.current) {
      pastTopPhotoRef.current = past;
      setPastTopPhoto(past);
    }
  };
  const groupsPaneWidth = groupsTwoColumn ? Math.round(windowSize.width * LAYOUT.leftRatio) : 0;
  // 261223_56: 펼친 왼쪽 사진이 상태바 밑까지 가는가 (밤만. 낮·노을은 상태바 글자가 어두워 사진 위에서 안 보임)
  const leftPaneStatusTop = theme.statusBar === 'light' ? HEADER_STATUS_TOP : 0;
  const bColumn = [styles.bCol, (twoColumn || (groupsTwoColumn && screen === 'group')) && styles.bColRight];
  const settlementTransfersForBar = screen === 'settlement' && group && trip
    ? settlementRequest?.transfers ?? calculateMinimumTransfers(group.members, calculateBalances(group.members, trip.expenses))
    : [];
  const settlementBar = screen === 'settlement' && group && trip ? settlementBarActions({
    loading: settlementRequestLoading,
    loadFailed: settlementRequestLoadFailed,
    busy: settlementRequestBusy,
    statusSyncOk: !isSharedExpenseGroup || canSyncSelectedTrip(),
    canSync: canSyncSelectedTrip(),
    hasRequest: Boolean(settlementRequest),
    settled: Boolean(trip.settledAt),
    isTreasurer: Boolean(authUser && currentMemberIdForTrip(group.id, remoteMemberAccounts, authUser.id) === trip.treasurerId),
    transferCount: settlementTransfersForBar.length,
  }) : null;
  const settlementBarAction = group && trip && settlementBar && (settlementBar.primary || settlementBar.small || settlementBar.statusHiddenReason) ? <View style={styles.bottomBarStack}>
    {/* 261223_55 (기능 점검 낮음 1): 완료·다시 열기가 서버 연결 때문에 숨으면 그 자리에 이유 한 줄(조건·동작은 그대로) */}
    {settlementBar.statusHiddenReason ? (
      <Text style={[styles.bSmallCenter, styles.bBarReason]} accessibilityLiveRegion="polite">
        {trip.settledAt ? '서버에 연결되지 않아 지금은 정산을 다시 열 수 없어요' : '서버에 연결되지 않아 지금은 정산 완료 처리를 할 수 없어요'}
      </Text>
    ) : null}
    {settlementBar.small ? (
      <SmallAction
        label={settlementBar.small === 'reopen' ? '정산 다시 열기' : settlementChecking === 'markComplete' ? '확인 중…' : '정산 완료 처리'}
        floating={false}
        onPress={() => updateSettlementStatus(!trip.settledAt)}
      />
    ) : null}
    {settlementBar.primary?.id === 'sendRequest' ? (
      <PrimaryAction
        label={settlementChecking === 'sendRequest' ? '확인 중…' : settlementRequestBusy ? '요청 중…' : '송금 요청 보내기'}
        style={[styles.bBarLong, twoColumn && styles.bBarLongTwoColumn]}
        busy={settlementRequestBusy || settlementChecking === 'sendRequest'}
        disabled={settlementBar.primary.disabled}
        onPress={() => { void sendSettlementRequest(settlementTransfersForBar.map(({ fromMemberId, toMemberId, amount }) => ({ fromMemberId, toMemberId, amount })), { members: group.members, expenses: trip.expenses }); }}
      />
    ) : settlementBar.primary?.id === 'markComplete' ? (
      <PrimaryAction label={settlementChecking === 'markComplete' ? '확인 중…' : '정산 완료 처리'} tone="success" busy={settlementChecking === 'markComplete'} onPress={() => updateSettlementStatus(!trip.settledAt)} style={[styles.bBarLong, twoColumn && styles.bBarLongTwoColumn]} />
    ) : null}
  </View> : null;
  // 261224_62 멤버 수(참여 중인 사람만). 확인 중·불가면 수 없이 (261225_66a: 홈 입구도 씀 → homeButtons 위로)
  const memberCountKnown = !authUser || remoteGroupSnapshotState === 'ready';
  const activeMembersOf = (item: Group) => item.members.filter((member) => isMemberActiveForDisplay(member.id, remoteMemberStatuses[item.id]?.[member.id], Boolean(authUser)));
  // 261225_66c M1: 홈 입구 보일지·수는 준비 화면 참가자(getBetCandidates)와 같은 기준(초대 대기 포함, 기기에만 있는 모임 포함)
  const homeBetCandidateCount = homeTripRecord ? getBetCandidates(homeTripRecord.group.members, remoteMemberStatuses[homeTripRecord.group.id]).length : 0;
  // 261222_45: 홈·모임 상세·여행 상세의 주 버튼·빠른 메뉴·⋯ 시트. 보일지 규칙은 src/domain/screenActions.ts, 동작·확인창은 기존 함수 그대로
  const homeButtons = homeActions({ groupCount: groups.length, hasHomeTrip: Boolean(homeTripRecord), hasCover: Boolean(homeTripCoverPhoto), createTripBlocked: tripSaving || (Boolean(authUser) && remoteGroupSnapshotState !== 'ready'),
    trips: homeTripIndex >= 0 ? [homeTripStates[homeTripIndex]] : [], addExpenseBlocked: expenseDraftBusy,
    homeBetCandidateCount: homeBetCandidateCount });
  const groupButtons = screen === 'group' && group ? groupDetailActions({
    canEditGroup,
    isGroupOwner,
    isServerGroup: Boolean(selectedGroupDbId),
    isAccountMember,
    inviteOpen: invitationIssueDraft?.groupId === group.id,
  }) : null;
  // 261224_62: "초대 링크"는 얼굴 줄 오른쪽 끝(조건 groupButtons.faceRowInvite = 모임장 + 서버 모임, 동작 그대로)
  const openGroupInvite = () => { if (group && invitationIssueDraft?.groupId !== group.id) setInvitationIssueDraft({ groupId: group.id, name: '' }); };
  const tripButtons = screen === 'trip' && group && trip ? tripDetailActions({
    phase: getTripPhase(trip),
    settled: Boolean(trip.settledAt),
    expenseCount: trip.expenses.length,
    canConfirmStart: Boolean(authUser && isAccountMember && tripStartPrompt),
    canDeleteTrip: Boolean(remoteGroupSnapshotState === 'ready' && isGroupOwner && isAccountMember && group && remoteGroupDbIds[group.id] && supabase),
    dateInProgress: isTripInProgressOn(trip, tripDateNow),
  }) : null;
  const settlementLockedHint = '지출을 먼저 기록하면 볼 수 있어요';
  const openSettlementFromTrip = () => {
    // 지출 0개면 진짜 비활성: 눌러도 아무 일 없음(disabled + 핸들러 가드, 261218_28)
    if (!trip || trip.expenses.length === 0) return;
    setSettlementReturnScreen('trip');
    setScreen('settlement');
  };
  const openTripBet = (returnTo: 'trip' | 'home' = 'trip') => { tripBetReturnScreen.current = returnTo; setTripBetTitle(WHO_PAYS_NAME); setScreen('trip-bet'); };
  // 261224_64 규격 8-2: 6번 줄(작은 글자 버튼) = tripDetailRow(조건은 tripDetailActions 그대로, 자리만 바꿈)
  const tripRowItems: QuickAction[] = (tripButtons ? tripDetailRow(tripButtons) : []).map((item): QuickAction => {
    switch (item.id) {
      case 'addExpense': return { key: item.id, label: '지출 추가', icon: 'plus', onPress: () => startAddExpense(), disabled: expenseDraftBusy };
      case 'openSettlement': return { key: item.id, label: '정산 보기', icon: 'calc', onPress: openSettlementFromTrip, disabled: item.disabled, disabledHint: settlementLockedHint };
      case 'addPhotos': return { key: item.id, label: '사진 넣기', icon: 'photo', onPress: () => tripPhotosControl.current?.addPhotos() };
      case 'endTrip': return { key: item.id, label: '여행 종료', icon: 'flag', onPress: changeTripPhase };
      default: return { key: item.id, label: WHO_PAYS_NAME, icon: 'dice', onPress: () => openTripBet() };
    }
  });
  const tripRowA11y: Record<string, string> = { addPhotos: '사진 추가', bet: WHO_PAYS_A11Y };
  // 261225_66a: 예정·시작 대기·여행 중이면 버튼 줄 아래 설명 있는 한 줄(보일지는 quick의 'bet' 그대로)
  const showTripWhoPaysRow = Boolean(tripButtons && tripButtons.betEntry === 'row' && tripButtons.quick.some((item) => item.id === 'bet'));
  // 쓴 돈 옆 채운 버튼과 따라오는 버튼(머리줄)은 이 함수 하나 → 같은 글자·상태·동작
  const renderTripPrimary = (primary: NonNullable<typeof tripButtons>['primary'], inHeader = false) => {
    if (!group || !trip) return null;
    if (primary.id === 'startTrip' && tripStartPrompt) {
      return <SmallFilledButton inHeader={inHeader} label={tripStartBusy ? '여행 시작 중…' : '여행 시작'} busy={tripStartBusy} disabled={remoteGroupSnapshotState !== 'ready'}
        onPress={() => confirmStartTrip(tripStartPrompt.groupDbId, group.id, trip.id)} />;
    }
    if (primary.id === 'openSettlement') {
      return <SmallFilledButton inHeader={inHeader} label={trip.settledAt ? '정산 결과' : '정산 보기'} accessibilityLabel={trip.settledAt ? '정산 결과 보기' : '정산 보기'}
        disabled={primary.disabled} accessibilityHint={settlementLockedHint} onPress={openSettlementFromTrip} />;
    }
    return <SmallFilledButton inHeader={inHeader} label="지출 추가" disabled={expenseDraftBusy} onPress={() => startAddExpense()} />;
  };
  // 머리줄 ⋯ 시트 항목: 위험 항목은 구분선 아래, 누르면 시트를 먼저 닫고 기존 확인창. 처리 중이면 항목 대신 화면 판에 "삭제 중…"
  const moreSheetItems: MoreSheetItem[] = screen === 'trip' && tripButtons ? tripButtons.sheet
    .filter((item) => !(item.id === 'deleteTrip' && tripDeleteBusy))
    .map((item): MoreSheetItem => item.id === 'editTrip' ? { key: item.id, label: '여행 수정', icon: 'edit', onPress: startEditTrip }
      : item.id === 'reopenTrip' ? { key: item.id, label: '여행 다시 진행', icon: 'replay', onPress: changeTripPhase }
        : { key: item.id, label: '여행 삭제…', icon: 'trash', danger: true, onPress: requestDeleteTrip })
    // 261224_62 규격 8-7: ⋯ 맨 위 "모임 수정"(canEditGroup 그대로), 선 아래 삭제·탈퇴(조건·확인 창 그대로)
    : screen === 'group' && groupButtons && !groupActionBusy ? groupButtons.sheet.map((item): MoreSheetItem => item.id === 'editGroup'
      ? { key: item.id, label: '모임 수정', icon: 'edit', onPress: startEditGroup }
      : item.id === 'deleteGroup'
      ? { key: item.id, label: '모임 삭제…', icon: 'trash', danger: true, onPress: () => Alert.alert('모임을 삭제할까요?', '모임과 여행 기록이 영구 삭제돼요.', [{ text: '취소', style: 'cancel' }, { text: '삭제', style: 'destructive', onPress: () => { void deleteGroup(); } }]) }
      : { key: item.id, label: '모임 탈퇴…', icon: 'leave', danger: true, onPress: () => Alert.alert('모임에서 나갈까요?', '모임에서 나가면 목록에서 사라져요.', [{ text: '취소', style: 'cancel' }, { text: '탈퇴', style: 'destructive', onPress: () => { void leaveGroup(); } }]) })
    // 261222_54a 규격 8-7: 수정 화면의 "모임 삭제"(이 기기 모임만, 조건·확인 창 그대로)는 ⋯ 안으로
    : screen === 'edit-group' && group && !editGroupBase.current?.groupDbId && !groupEditSaving ? [{ key: 'deleteLocalGroup', label: '모임 삭제…', icon: 'trash', danger: true, onPress: confirmDeleteGroup }]
    : [];
  // 261223_55 (기능 점검 높음 1): 접음·펼침 머리줄 버튼을 한 목록에서(펼친 모임에도 ⋯)
  const headerPlan = headerButtons({
    primaryTab: isPrimaryTab,
    groupsWide: groupsTwoColumn,
    bScreen,
    hasMore: moreSheetItems.length > 0,
    readPayment: screen === 'add-expense' && Boolean(group && trip),
    accountTrailing: floatingHeaderHasTrailing,
  });
  const renderHeaderButton = (id: HeaderButtonId, hs: AppStyles) => {
    switch (id) {
      // 규격 8-8: 결제 문자 붙여넣기 = 머리줄 오른쪽 작은 글자 버튼 (지출 추가만)
      case 'readPayment': return <SmallAction key={id} label="문자에서 읽기" accessibilityLabel="결제 문자 붙여넣기" floating={false} onPress={() => setPaymentPasteOpen(true)} />;
      // 261222_45 원칙 9: ⋯ = 여행 수정·삭제, 모임 삭제·탈퇴 등
      case 'more': return <MoreButton key={id} onPress={() => setMoreSheetOpen(true)} />;
      case 'bell': return bScreen ? <Fragment key={id}>{renderBellButton(false, hs)}</Fragment> : <GlassPill key={id} shape="circle" style={hs.headerGlassCircle}>{renderBellButton(false, hs)}</GlassPill>;
      default: return bScreen ? <Fragment key={id}>{renderAccountAvatarButton(true, hs)}</Fragment> : <GlassPill key={id} shape="circle" style={hs.headerGlassCircle}>{renderAccountAvatarButton(!headerPlan.root, hs)}</GlassPill>;
    }
  };
  // 261224_62 규격 4-4·8-1·8-4·8-6: 멤버 수(참여 중인 사람만)·겹친 얼굴. 확인 중·불가면 수와 얼굴 없이
  const myMemberIdIn = (item: Group) => authUser ? currentMemberIdForTrip(item.id, remoteMemberAccounts, authUser.id) : item.ownerMemberId ?? item.members[0]?.id;
  const facePeopleOf = (item: Group): FacePerson[] => {
    const mine = myMemberIdIn(item);
    return activeMembersOf(item).map((member) => ({ id: member.id, name: member.name, uri: member.id === mine ? profilePhotoUri ?? undefined : undefined }));
  };
  const groupWithMembers = (item: Group) => memberCountKnown ? `${item.name} · 멤버 ${activeMembersOf(item).length}명` : item.name;
  // 모임 고르기 시트: 모임 → 그 모임의 여행 만들기 / "새 모임 만들기" → 시트가 내려간 뒤 모임 만들기(저장 뒤 새 여행으로 이어짐)
  const pickGroupForTrip = (groupId: string) => { setHomeGroupPickOpen(false); startCreateTripFor(groupId); };
  const pickNewGroupForTrip = () => {
    const from = screen === 'trips' ? 'trips' as const : 'home' as const;
    setHomeGroupPickOpen(false);
    setTimeout(() => startCreateGroupFlow(from), GROUP.sheetCloseMs);
  };
  const expenseBarAction = (screen === 'add-expense' || screen === 'edit-expense') && group && trip ? <View style={styles.bottomBarStack}>
    {screen === 'add-expense' && !editingExpenseDraftId && !trip.settledAt ? (
      <SmallAction label="저장하고 계속 추가" floating={false} onPress={() => { void saveExpense(true); }} disabled={expenseDraftBusy || expenseSaving} />
    ) : null}
    <PrimaryAction label={screen === 'edit-expense' ? '수정 완료' : editingExpenseDraftId ? '초안 저장 및 제출' : isSharedExpenseGroup ? '초안 저장' : '지출 저장'}
      onPress={() => { void saveExpense(); }} disabled={expenseDraftBusy || expenseSaving} style={[styles.bBarLong, twoColumn && styles.bBarLongTwoColumn]} />
  </View> : null;
  // 261222_53 규격 8-8: 금액(숫자판으로 입력, 물리 키보드 숫자도 받음) · 한 사람 몫 · 금액 더하기 · 숫자판. 펼침이면 오른쪽 고정 칸
  const expenseShortPhone = windowSize.height <= FORM.shortPhoneHeight;
  // 1단계 캡처 피드백 1: 한 줄(접힌) 화면은 숫자판·저장 버튼까지 스크롤 없이 한 화면 — 줄 사이·높이를 줄인다(기능 그대로)
  const expenseFit = !twoColumn;
  const expenseAmountText = expenseAmount ? new Intl.NumberFormat('ko-KR').format(Number(expenseAmount)) : '';
  const amountBase = typeStyle('amountXL', theme.isDark);
  const amountBaseSize = expenseShortPhone ? FORM.amountShort : amountBase.fontSize;
  const amountRoom = (twoColumn ? windowSize.width - leftPaneWidth - LAYOUT.rightPadX * 2 : Math.min(windowSize.width, LAYOUT.columnMax) - SPACE.side * 2);
  const amountSize = Math.max(AMOUNT_MIN_SIZE, Math.min(amountBaseSize, Math.floor(amountRoom / (((expenseAmountText || '0').length + 1) * 0.62))));
  const amountSizeStyle = { fontSize: amountSize, lineHeight: Math.round(amountSize * (amountBase.lineHeight / amountBase.fontSize)), letterSpacing: amountBase.letterSpacing * (amountSize / amountBase.fontSize) };
  const expensePerPerson = perPersonLine(Number(expenseAmount) || 0, participantIds.length);
  const expenseAmountHead = isExpenseScreen && group && trip ? (
    <View style={[styles.bCol, styles.bAmountBlock, expenseFit && styles.bAmountBlockFit]}>
      <Pressable onPress={() => expenseAmountInput.current?.focus()} style={styles.bAmountRow} accessible={false}>
        <TextInput
          ref={expenseAmountInput}
          value={expenseAmountText}
          onChangeText={(value) => {
            setExpenseAmount(value.replace(/[^0-9]/g, ''));
            setExpenseAmountFromMessage(null);
          }}
          // 화면 숫자판으로 넣는다. 칸을 눌러도 시스템 키보드는 올라오지 않고, 물리 키보드 숫자는 그대로 받는다
          showSoftInputOnFocus={false}
          placeholder="0"
          placeholderTextColor={theme.faint} selectionColor={theme.focusEdge} cursorColor={theme.focusEdge}
          keyboardType="number-pad"
          onFocus={() => setExpenseAmountFocused(true)}
          onBlur={() => setExpenseAmountFocused(false)}
          style={[styles.bAmountInput, amountFont, amountSizeStyle]}
          accessibilityLabel="결제 금액, 원 단위"
        />
        <Text style={[styles.bAmountUnit, amountSizeStyle]}>원</Text>
      </Pressable>
      {screen === 'add-expense' && expenseAmountFromMessage !== null && expenseAmountFromMessage === expenseAmount ? (
        <Text style={[styles.bSmallCenter, styles.bAccentText]}>문자에서 읽음</Text>
      ) : null}
      {expensePerPerson ? <Text style={styles.bMetaCenter}>{expensePerPerson}</Text> : null}
    </View>
  ) : null;
  const expenseKeypad = isExpenseScreen && group && trip && !expenseTitleFocused ? (
    <View style={[styles.bCol, styles.bKeypad, expenseFit && styles.bKeypadFit]}>
      {windowSize.height >= FORM.quickAmountMinHeight ? (
        <View style={styles.bQuickAmounts}>
          {[1_000, 5_000, 10_000, 100_000, 200_000].map((amount) => (
            <Pressable key={amount} onPress={() => addQuickExpenseAmount(amount)}
              style={({ pressed }) => [styles.bQuickAmount, expenseFit && styles.bQuickAmountFit, pressed && styles.bPressed]}
              accessibilityRole="button" accessibilityLabel={`${new Intl.NumberFormat('ko-KR').format(amount)}원 추가`}>
              <Text style={styles.bQuickAmountText}>+{amount >= 10_000 ? `${amount / 10_000}만원` : `${new Intl.NumberFormat('ko-KR').format(amount)}원`}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <NumberPad
        keyHeight={expenseShortPhone ? FORM.padKeyShort : twoColumn ? FORM.padKeyWide : FORM.fitPadKey}
        compact={expenseShortPhone}
        onKey={(key) => {
          setExpenseAmount((current) => applyPadKey(current, key));
          setExpenseAmountFromMessage(null);
        }}
      />
    </View>
  ) : null;
  // ── 261222_54a B안 나머지 화면 (규격 8-4~8-7). 조건·동작은 기존 함수 그대로, 자리와 모양만 ──
  const refreshGroupsData = () => { if (authUser?.id) void refreshRemoteGroupData(authUser.id); };
  const groupStatsLine = (item: Group, separator: ' · ' | ', ') => authUser && remoteGroupSnapshotState === 'loading'
    ? `멤버 수 확인 중${separator}여행 ${item.trips.length}개`
    : authUser && remoteGroupSnapshotState === 'error'
      ? `멤버 수 확인 불가${separator}여행 ${item.trips.length}개`
      : `멤버 ${item.members.filter((member) => isMemberActiveForDisplay(member.id, remoteMemberStatuses[item.id]?.[member.id], Boolean(authUser))).length}명${separator}여행 ${item.trips.length}개`;
  // 모임 줄·상세 위 사진 = 그 모임의 가장 최근 여행 대표 사진(없으면 하늘)
  const latestGroupCoverUri = (item: Group) => {
    const latest = getTripRecords([item])[0]?.trip;
    // 261224_63: 대표 사진을 읽을 수 없으면 그 여행의 읽을 수 있는 다른 사진(없으면 하늘)
    return latest ? getTripCoverPhoto(latest.photos?.filter((photo) => isPhotoReadable(photo, failedPhotoUris)), latest.coverPhotoId)?.uri : undefined;
  };
  // 홈과 같은 조건·동작: 모임 0개 → 첫 모임 만들기(저장 뒤 새 여행으로 이어짐), 1개 이상 → 모임 고르기 시트 (261224_62)
  const renderCreateTripLong = () => homeButtons.primary === 'createFirstGroup'
    ? <PrimaryAction label="첫 모임 만들기" onPress={() => startCreateGroupFlow(screen === 'trips' ? 'trips' : 'home')} style={styles.bLong} />
    : <PrimaryAction label="새 여행 만들기" disabled={homeButtons.createTripDisabled} style={styles.bLong} onPress={() => setHomeGroupPickOpen(true)} />;
  const groupsColumn = groupsTwoColumn ? [styles.bCol, styles.bColPane] : [styles.bCol];
  const albumLarge = isLargeFontScale(windowSize.fontScale);
  // 261224_64 규격 4-12: 이름 줄 오른쪽 끝 표시 + 읽어 주기("여행 6일 남음")
  const groupHeroLabel = (item: Group) => {
    const hero = orderGroupTrips(item.trips, tripDateNow).hero;
    return hero ? tripTimeLabel(hero, tripDateNow, { album: true }) : null;
  };
  const tripWord = (label: { a11y: string } | null) => label ? (label.a11y.startsWith('여행') ? label.a11y : `여행 ${label.a11y}`) : null;
  const renderGroupsList = (selectedId?: string) => {
    // 261224_64 규격 8-6: 제목 줄("모임 3개" + ↻, 오른쪽 "새 모임") → 받은 초대 → 앨범 → "초대 링크 입력". 펼침 왼쪽은 한 줄 목록 그대로
    // 펼침에서는 오른쪽 칸에 채운 버튼이 있으므로 "새 모임"은 바탕 없는 accent 글자 버튼(채운 버튼은 화면에 하나)
    const createButton = groups.length === 0 ? null : groupsTwoColumn
      ? <SmallAction label="새 모임" accessibilityLabel="새 모임 만들기" accent floating={false} onPress={startCreateGroup} />
      : <SmallFilledButton label="새 모임" accessibilityLabel="새 모임 만들기" onPress={startCreateGroup} />;
    const pasteButton = <SmallAction label="초대 링크 입력" floating={false} onPress={() => setInvitationPasteDraft('')} />;
    return (
      <>
        <View style={[groupsColumn, styles.bTabLead]}>
          <TabTitleRow
            title="모임"
            count={groups.length > 0 ? `${groups.length}개` : undefined}
            stacked={albumLarge}
            beside={authUser && groups.length > 0 ? <BIconButton icon="replay" label="모임 새로고침" onPress={refreshGroupsData} /> : null}
            right={createButton}
          />
        </View>
        {groupInvitationState === 'error' ? (
          <View style={[groupsColumn, styles.bBandTop]}>
            <InlineBand tone="danger" text="초대함을 불러오지 못했어요." action={<SmallAction label="다시 시도" accent floating={false} onPress={refreshGroupsData} />} />
          </View>
        ) : null}
        {groupInvitationState === 'ready' && groupInvitations.length > 0 ? (
          <View style={styles.bTabInvites}>
            <View style={groupsColumn}><Text style={styles.bSectionTitleLeft} accessibilityRole="header">받은 모임 초대 <Text style={styles.bSectionCount}>{groupInvitations.length}개</Text></Text></View>
            {groupInvitations.map((invitation) => (
              <BListRow
                key={invitation.invitationId}
                style={styles.bRowCol}
                title={invitation.groupName}
                sub={`${invitation.memberName} 이름으로 초대했어요`}
                accessibilityLabel={`${invitation.groupName} 모임 초대, ${invitation.memberName} 이름으로 초대됨, 대기 중`}
                right={acceptingInvitationId === invitation.invitationId
                  ? <Text style={[styles.bRowSmall, styles.bAccentText]}>수락 중…</Text>
                  : <SmallAction label="수락" accent floating={false} disabled={acceptingInvitationId !== null} accessibilityLabel={`${invitation.groupName} 모임 초대 수락`} onPress={() => { void acceptGroupInvitation(invitation); }} />}
              />
            ))}
          </View>
        ) : null}
        {groups.length === 0 ? (
          <TabEmpty title="첫 모임을 만들어 볼까요?" body="친구 이름만 넣어도 시작할 수 있어요." columnStyle={groupsColumn}>
            <PrimaryAction label="첫 모임 만들기" onPress={startCreateGroup} style={styles.bLong} />
            {pasteButton}
          </TabEmpty>
        ) : (
          <View style={styles.bTabAlbumGroups}>
            {authUser && remoteGroupSnapshotState === 'error' ? (
              <View style={[groupsColumn, styles.bBandGap]}>
                <InlineBand tone="danger" text="모임 멤버 정보를 불러오지 못했어요. 인원수를 확인할 수 없습니다." action={<SmallAction label="다시 시도" accent floating={false} onPress={refreshGroupsData} />} />
              </View>
            ) : null}
            {groupsTwoColumn ? groups.map((item) => {
              const selected = item.id === selectedId;
              const line = groupStatsLine(item, ', ');
              const label = groupHeroLabel(item);
              const faces = memberCountKnown ? <FaceStack people={facePeopleOf(item)} size="small" max={GROUP.faceMaxList} on={selected ? 'selected' : 'screen'} /> : null;
              // 펼침(두 칸의 왼쪽): 사진 84×84 → 14 → 이름 + 4-12 → 얼굴 → small, 왼쪽 정렬
              return (
                <Pressable
                  key={item.id}
                  onPress={() => openGroup(item.id)}
                  style={({ pressed }) => [styles.bGroupWideRow, selected && styles.bGroupWideSelected, pressed && styles.bPressed]}
                  accessibilityRole="button"
                  accessibilityState={selectedId ? { selected } : undefined}
                  accessibilityLabel={[item.name, tripWord(label), line, selected ? '선택됨' : null].filter(Boolean).join(', ')}
                >
                  <PhotoOrSky uri={groupAlbumCover(item.trips, failedPhotoUris)?.uri} style={styles.bGroupWidePhoto} />
                  <View style={styles.bGroupWideText}>
                    <TimedName name={item.name} label={label} size="body" />
                    {faces ? <View style={styles.bGroupWideFaces}>{faces}</View> : null}
                    <Text style={[styles.bRowSmall, styles.bGroupWideLine]}>{line}</Text>
                  </View>
                </Pressable>
              );
            }) : (
              <AlbumGrid
                items={groups}
                width={windowSize.width}
                fontScale={windowSize.fontScale}
                keyOf={(item) => item.id}
                hasPhoto={(item) => Boolean(groupAlbumCover(item.trips, failedPhotoUris))}
                renderCell={(item, cell) => {
                  const label = groupHeroLabel(item);
                  const line = groupStatsLine(item, ', ');
                  const cover = groupAlbumCover(item.trips, failedPhotoUris);
                  const text = (
                    <View style={cell.layout.list ? styles.bAlbumListText : { paddingTop: cell.layout.photoTextGap }}>
                      <TimedName name={item.name} label={label} size="body" />
                      {memberCountKnown ? <FaceStack people={facePeopleOf(item)} size="small" max={GROUP.faceMaxList} style={styles.bAlbumFaces} /> : null}
                      <Text style={styles.bRowSmall}>{line}</Text>
                    </View>
                  );
                  return (
                    <Pressable onPress={() => openGroup(item.id)} style={cell.layout.list ? styles.bAlbumListCell : null}
                      accessibilityRole="button" accessibilityLabel={[item.name, tripWord(label), line].filter(Boolean).join(', ')}>
                      {({ pressed }) => (
                        <>
                          <AlbumPhoto uri={cover?.uri} height={cell.photoHeight} width={cell.layout.photoWidth} skyIndex={cell.skyIndex} pressed={pressed} onError={markPhotoFailed} />
                          {text}
                        </>
                      )}
                    </Pressable>
                  );
                }}
              />
            )}
            <View style={[groupsColumn, styles.bTabPaste]}>{pasteButton}</View>
          </View>
        )}
      </>
    );
  };
  const renderGroupDetail = (current: Group) => {
    const statusOf = (memberId: string) => remoteMemberStatuses[current.id]?.[memberId];
    const activeMembers = current.members.filter((member) => isMemberActiveForDisplay(member.id, statusOf(member.id), Boolean(authUser)));
    const pendingMembers = current.members.filter((member) => statusOf(member.id) === 'pending');
    const removedMembers = current.members.filter((member) => statusOf(member.id) === 'removed');
    const myMemberId = authUser ? currentMemberIdForTrip(current.id, remoteMemberAccounts, authUser.id) ?? (selectedGroupDbId ? undefined : ownerMemberId) : ownerMemberId;
    const memberType = (member: Member, status: 'pending' | 'active' | 'removed') => status === 'pending' ? '회원 초대' : status === 'removed' ? '이전 구성원' : remoteMemberAccounts[current.id]?.[member.id] ? '회원' : '비회원';
    // 261223_59d 구성안 6절: 모임장만, 참여 중인 계정 멤버(나 제외)만 눌러 날짜 권한 시트. 기기 전용 모임·옛 서버는 숨김
    const dateEditorUserOf = (member: Member, status: 'pending' | 'active' | 'removed') => {
      const userId = remoteMemberAccounts[current.id]?.[member.id];
      return userId && canManagePhotoDateEditor({
        groupShared: Boolean(remoteGroupDbIds[current.id]), serverSupported: photoDateEditors.status !== 'off' && photoDateEditors.status !== 'unsupported',
        isOwner: isGroupOwner, targetIsAccountMember: status === 'active', targetIsSelf: member.id === myMemberId,
      }) ? userId : undefined;
    };
    const dateEditorTargets = current.members.filter((member) => dateEditorUserOf(member, statusOf(member.id) === 'active' ? 'active' : 'pending'));
    const memberRow = (member: Member, status: 'pending' | 'active' | 'removed') => {
      const owner = member.id === ownerMemberId;
      const mine = member.id === myMemberId;
      const tag = [owner ? '모임장' : '', mine ? '나' : ''].filter(Boolean).join(' · ');
      const type = memberType(member, status);
      const editorUser = dateEditorUserOf(member, status);
      const canEditDates = Boolean(editorUser && photoDateEditors.status === 'ready' && photoDateEditors.userIds.has(editorUser));
      return (
        <BListRow
          key={member.id}
          leading={<BAvatar name={member.name} uri={mine ? profilePhotoUri : undefined} />}
          title={member.name}
          muted={status !== 'active'}
          sub={status === 'pending' ? '초대 수락 대기' : status === 'removed' ? '탈퇴 또는 제외' : type === '비회원' ? '비회원' : canEditDates ? '사진 날짜를 고칠 수 있어요' : undefined}
          right={tag ? <Text style={styles.bRowSmall}>{tag}</Text> : undefined}
          // 261224_62 규격 6·8-7: 멤버 시트가 다 내려간 뒤 권한 시트(겹침 금지). 조건(canManagePhotoDateEditor)은 그대로
          onPress={editorUser ? () => { setMemberSheetOpen(false); setTimeout(() => setPhotoDateEditorMemberId(member.id), GROUP.sheetCloseMs); } : undefined}
          accessibilityLabel={`${member.name}, ${owner ? '모임장, ' : ''}${type}, ${status === 'pending' ? '수락 대기' : status === 'removed' ? '탈퇴/제외' : '활성'}${canEditDates ? ', 사진 날짜를 고칠 수 있어요' : ''}`}
        />
      );
    };
    const dateEditorMember = photoDateEditorMemberId ? current.members.find((member) => member.id === photoDateEditorMemberId) : undefined;
    const dateEditorUser = dateEditorMember ? dateEditorUserOf(dateEditorMember, 'active') : undefined;
    const createTripLabel = current.trips.length === 0 ? '첫 여행 만들기' : '새 여행 만들기';
    const createTripDisabled = tripSaving || (Boolean(authUser) && remoteGroupSnapshotState !== 'ready');
    // ── 261224_62 규격 8-7 '가. 이번 여행 먼저': 왼쪽 정렬. 이름 → 얼굴 줄 → 큰 여행(사진·한마디·제목·설명·작은 사진) → 새 여행 만들기 → 지난/다른 여행 ──
    const wide = groupsTwoColumn;
    const column = wide ? [styles.bCol, styles.bColRight] : [styles.bCol];
    const largeText = isLargeFontScale(windowSize.fontScale);
    const membersReady = !authUser || remoteGroupSnapshotState === 'ready';
    const membersLoading = Boolean(authUser) && remoteGroupSnapshotState === 'loading';
    const paneWidth = wide ? windowSize.width - groupsPaneWidth : windowSize.width;
    const { hero, rest, restTitle } = orderGroupTrips(current.trips, tripDateNow);
    const view = hero ? heroView(hero, tripDateNow, failedPhotoUris) : null;
    const groupShared = Boolean(remoteGroupDbIds[current.id]);
    // 261224_63: 사진은 있지만 읽을 수 있는 게 없음 → 낮은 하늘 + 띠 "다시 시도"(실패 표시를 지우고, 공유 여행이면 서버에서 다시 읽어 내려받기)
    const retryHeroPhotos = () => {
      if (!hero) return;
      const uris = new Set((hero.photos ?? []).map((photo) => photo.uri));
      setFailedPhotoUris((existing) => new Set([...existing].filter((uri) => !uris.has(uri))));
      setPhotoRetryTick((tick) => tick + 1);
      const dbId = remoteGroupDbIds[current.id];
      const owner = authUser?.id;
      if (!supabase || !dbId || !owner) return;
      const epoch = photoAccountEpochAtRender;
      const stillCurrent = () => activeNotificationUser.current === owner && photoAccountEpoch.current === epoch;
      void loadRemoteTripSync(supabase, dbId, hero.id)
        .then((snapshot) => stillCurrent() ? applyTripSyncSnapshot(snapshot, current.id, hero.id, dbId) : undefined)
        .catch(() => { /* 띠가 그대로 남아 다시 누를 수 있음 */ });
    };
    const myName = current.members.find((member) => member.id === myMemberId)?.name ?? ownerNickname;
    const caption = view?.cover ? captionView(view.cover, groupShared, myName) : undefined;
    const openGroupTrip = (tripId: string) => { setSelectedTripId(tripId); setScreen('trip'); };
    const skyHeight = Math.round(paneWidth / PHOTO.rowAspect);
    const photoHeight = heroPhotoHeight(windowSize.height, wide, windowSize.fontScale);
    const thumbHeight = wide ? GROUP.thumbHeightWide : GROUP.thumbHeight;
    const rowPhoto = largeText ? { width: GROUP.rowPhotoWLarge, height: GROUP.rowPhotoHLarge } : { width: GROUP.rowPhotoW, height: GROUP.rowPhotoH };
    const wideCell = Math.floor((paneWidth - LAYOUT.rightPadX * 2 - GROUP.wideRowGap) / 2);
    const createTop = !view?.cover ? GROUP.createTopSky : wide ? GROUP.createTopWide : GROUP.createTop;
    const facePeople = activeMembers.map((member) => ({ id: member.id, name: member.name, uri: member.id === myMemberId ? profilePhotoUri ?? undefined : undefined }));
    const toneStyle = (tone: 'success' | 'accent' | 'muted') => tone === 'success' ? styles.bSuccessText : tone === 'accent' ? styles.bAccentText : null;
    const renderRestRow = (item: Trip) => {
      const cover = getTripCoverPhoto(item.photos?.filter((photo) => isPhotoReadable(photo, failedPhotoUris)), item.coverPhotoId);
      const row = groupTripRow(item, tripDateNow, wide);
      const label = [item.name, row.date, row.status, row.amount].filter(Boolean).join(', ');
      if (wide) {
        return (
          <Pressable key={item.id} onPress={() => openGroupTrip(item.id)} style={({ pressed }) => [styles.gWideCell, { width: wideCell }, pressed && styles.gPressedOpacity]} accessibilityRole="button" accessibilityLabel={label}>
            <FadePhoto key={`${cover?.uri}:${photoRetryTick}`} uri={cover?.uri} style={styles.gWideCellPhoto} onError={markPhotoFailed} />
            <Text style={[styles.bRowName, styles.gWideCellName]} numberOfLines={2}>{item.name}</Text>
            <Text style={styles.bRowSmall}>{row.date}</Text>
            {row.amount ? <Text style={styles.gRowAmount}>{row.amount}</Text> : null}
            <Text style={[styles.bRowSmall, toneStyle(row.tone)]}>{row.status}</Text>
          </Pressable>
        );
      }
      return (
        <Pressable key={item.id} onPress={() => openGroupTrip(item.id)} style={({ pressed }) => [styles.gRow, pressed && styles.bPressed]} accessibilityRole="button" accessibilityLabel={label}>
          <FadePhoto key={`${cover?.uri}:${photoRetryTick}`} uri={cover?.uri} style={[styles.gRowPhoto, rowPhoto]} onError={markPhotoFailed} />
          <View style={styles.gRowText}>
            <Text style={styles.bRowName} numberOfLines={2}>{item.name}</Text>
            <Text style={styles.bRowSmall}>{row.date}</Text>
            {row.amount ? <Text style={styles.gRowAmount}>{row.amount}</Text> : null}
            <Text style={[styles.bRowSmall, toneStyle(row.tone)]}>{row.status}</Text>
          </View>
        </Pressable>
      );
    };
    return (
      <>
        <View style={column}>
          <Text style={styles.gTitle} numberOfLines={2} accessibilityRole="header" accessibilityLabel={current.name}>{current.name}</Text>
          {/* 2 얼굴 줄: 겹친 얼굴 → 12 → "멤버 N명"(참여 중만) → 오른쪽 끝 "초대 링크"(모임장 + 서버 모임). 누르면 멤버 시트 */}
          <View style={[styles.gFaceRow, largeText && styles.gFaceRowWrap]}>
            <Pressable
              onPress={membersReady ? () => setMemberSheetOpen(true) : undefined}
              disabled={!membersReady}
              style={({ pressed }) => [styles.gFaceButton, pressed && styles.bPressed]}
              accessibilityRole={membersReady ? 'button' : undefined}
              accessibilityLabel={membersReady ? faceRowLabel(activeMembers.length, pendingMembers.length) : membersLoading ? '멤버 수 확인 중' : '멤버 수 확인 불가'}
            >
              {membersReady
                ? <FaceStack people={facePeople} size="large" max={wide ? GROUP.faceMaxWide : GROUP.faceMaxFolded} />
                : membersLoading ? (
                  <View style={styles.gFaceSkeletons} accessible={false}>
                    {[0, 1, 2].map((index) => <BSkeleton key={index} style={[styles.gFaceSkeleton, index > 0 && { marginLeft: -GROUP.faceLarge.overlap }]} />)}
                  </View>
                ) : null}
              <Text style={styles.gFaceCount} numberOfLines={1}>{membersReady ? `멤버 ${activeMembers.length}명` : membersLoading ? '멤버 수 확인 중' : '멤버 수 확인 불가'}</Text>
            </Pressable>
            {groupButtons?.faceRowInvite ? <SmallAction label="초대 링크" accent floating={false} onPress={openGroupInvite} style={largeText ? styles.gInviteWrapped : undefined} /> : null}
          </View>
          {authUser && remoteGroupSnapshotState === 'error' ? (
            <View style={styles.gBand}>
              <InlineBand tone="danger" text="멤버 상태를 확인하지 못했어요. 수락 대기 여부와 인원수를 표시할 수 없습니다." action={<SmallAction label="다시 시도" accent floating={false} onPress={refreshGroupsData} />} />
            </View>
          ) : null}
          {groupActionBusy ? <Text style={styles.gBusy} accessibilityLiveRegion="polite">{isGroupOwner ? '삭제 중…' : '처리 중…'}</Text> : null}
        </View>
        {/* 3~7 큰 여행: 하나로 묶어 읽고, 누르면 그 여행 상세 */}
        {view && hero ? (
          <Pressable onPress={() => openGroupTrip(hero.id)} accessibilityRole="button" accessibilityLabel={heroAccessibilityLabel(view, caption)} style={styles.gHeroTop}>
            {({ pressed }) => (
              <>
                {view.cover
                  ? <FadePhoto key={`${view.cover.uri}:${photoRetryTick}`} uri={view.cover.uri} style={[{ height: photoHeight }, pressed && styles.gPressedOpacity]} onError={markPhotoFailed} />
                  : <FadePhoto style={[{ height: skyHeight }, pressed && styles.gPressedOpacity]} />}
                <View style={column}>
                  {view.cover && caption?.text ? (
                    <>
                      <Text style={styles.gCaption} numberOfLines={3}>{caption.text}</Text>
                      {caption.author ? <Text style={styles.gAuthor}>{caption.author}</Text> : null}
                    </>
                  ) : null}
                  {/* 261224_64 규격 4-12: 이름 + 오른쪽 끝 "D-6"·"여행 중" (이름 옆에 붙이지 않음) */}
                  <TimedName name={hero.name} label={tripTimeLabel(hero, tripDateNow)} size="title" style={{ marginTop: view.cover && caption?.text ? GROUP.heroTitleTop : GROUP.heroTop }} />
                  <Text style={styles.gMeta}>{view.lead}{view.amount ? <Text style={styles.gMetaAmount}>{view.amount}</Text> : null}</Text>
                  {view.dateLine ? <Text style={styles.gDateLine}>{view.dateLine}</Text> : null}
                </View>
              </>
            )}
          </Pressable>
        ) : (
          <View style={styles.gHeroTop}>
            <FadePhoto style={{ height: skyHeight }} />
            <View style={column}>
              <Text style={[styles.gHeroTitle, styles.gHeroTitleFirst]}>{EMPTY_GROUP_HERO.title}</Text>
              <Text style={styles.gMeta}>{EMPTY_GROUP_HERO.lead}</Text>
            </View>
          </View>
        )}
        {/* 8 작은 사진 3칸(사진 3장이면 2칸): 누르면 큰 여행과 같은 여행 상세. 읽지 않음 */}
        {view && hero && view.cover && view.thumbs.length > 0 ? (
          <View style={styles.gThumbs} accessible={false} importantForAccessibility="no-hide-descendants">
            {view.thumbs.map((photo) => (
              <Pressable key={photo.id} onPress={() => openGroupTrip(hero.id)} style={({ pressed }) => [styles.gThumb, pressed && styles.gPressedOpacity]}>
                <FadePhoto key={`${photo.uri}:${photoRetryTick}`} uri={photo.uri} style={{ height: thumbHeight }} onError={markPhotoFailed} />
              </Pressable>
            ))}
          </View>
        ) : null}
        {view?.photosUnreadable ? (
          <View style={column}>
            <View style={styles.gBand}>
              <InlineBand tone="warn" text={groupShared ? '공유 사진을 이 기기에 내려받지 못했어요.' : '사진을 불러오지 못했어요'} action={<SmallAction label="다시 시도" accent floating={false} onPress={retryHeroPhotos} />} />
            </View>
          </View>
        ) : null}
        <View style={column}>
          {/* 9 긴 버튼 하나. 261222_45 조건 그대로: 초대 시트가 열려 있으면 그 안 "링크 발급 및 공유"가 주, 새 여행 만들기는 작은 버튼 */}
          {groupButtons?.createTripSmall
            ? <SmallAction label={createTripLabel} floating={false} onPress={() => startCreateTrip()} disabled={createTripDisabled} style={{ marginTop: createTop }} />
            : <PrimaryAction label={createTripLabel} onPress={() => startCreateTrip()} disabled={createTripDisabled} style={{ marginTop: createTop }} />}
        </View>
        {rest.length > 0 ? (
          <View style={{ marginTop: wide ? GROUP.restTopWide : GROUP.restTop }}>
            <View style={column}>
              <Text style={styles.gSectionTitle} accessibilityRole="header" accessibilityLabel={`${restTitle} ${rest.length}개`}>
                {restTitle}<Text style={styles.gSectionCount}> {rest.length}개</Text>
              </Text>
            </View>
            {wide
              ? <View style={[column, styles.gWideGrid]}>{rest.map(renderRestRow)}</View>
              : <View style={styles.gRowsTop}>{rest.map(renderRestRow)}</View>}
          </View>
        ) : null}
        {/* 멤버 시트 (규격 8-7): 멤버 목록·수락 대기·탈퇴/제외(접힘). 줄을 누르면 시트가 다 내려간 뒤 사진 날짜 맡기기 시트 */}
        <MemberSheet
          visible={memberSheetOpen && membersReady}
          count={`${activeMembers.length}명`}
          intro={authUser && remoteGroupSnapshotState === 'ready' && dateEditorTargets.length > 0 ? '멤버를 누르면 사진 날짜 고치기를 맡길 수 있어요' : undefined}
          onClose={() => setMemberSheetOpen(false)}
        >
          <View accessibilityLabel="모임 구성원 상태">
            {activeMembers.map((member) => memberRow(member, 'active'))}
            {pendingMembers.map((member) => memberRow(member, 'pending'))}
            {removedMembers.length > 0 ? (
              <>
                <BListRow
                  title={`탈퇴 또는 제외 ${removedMembers.length}명`}
                  muted
                  onPress={() => setRemovedMembersOpen((open) => !open)}
                  right={<Text style={styles.bRowSmall}>{removedMembersOpen ? '접기' : '펼치기'}</Text>}
                  accessibilityLabel={`탈퇴 또는 제외 ${removedMembers.length}명, ${removedMembersOpen ? '접기' : '펼치기'}`}
                />
                {removedMembersOpen ? removedMembers.map((member) => memberRow(member, 'removed')) : null}
              </>
            ) : null}
          </View>
        </MemberSheet>
        <PhotoDateEditorSheet
          memberName={dateEditorUser ? dateEditorMember?.name : undefined}
          status={photoDateEditors.status}
          enabled={Boolean(dateEditorUser && photoDateEditors.userIds.has(dateEditorUser))}
          onRetry={() => { void photoDateEditors.reload(); }}
          onClose={() => setPhotoDateEditorMemberId(null)}
          onToggle={async (next) => {
            if (!dateEditorUser || !dateEditorMember) return false;
            const ok = await photoDateEditors.setEditor(dateEditorUser, next);
            if (ok) {
              setPhotoDateEditorMemberId(null);
              setToastMessage(photoDateEditorToast(dateEditorMember.name, next));
            }
            return ok;
          }}
        />
      </>
    );
  };
  // 아래 버튼 줄 (규격 4-7): 모임 만들기·수정, 여행 만들기·수정
  const formBarAction = screen === 'create-group' ? <View style={styles.bottomBarStack}>
    <PrimaryAction label={groupCreating ? '저장 중…' : '모임 만들기'} busy={groupCreating} onPress={() => { void createGroup(); }} style={styles.bBarLong} />
  </View>
    : screen === 'edit-group' && group ? <View style={[styles.bBarRow, windowSize.width < LAYOUT.barNarrowWidth && styles.bBarRowNarrow]}>
      <SmallAction label="취소" floating={false} disabled={groupEditSaving} onPress={() => { Keyboard.dismiss(); setScreen('group'); }} style={styles.bBarSide} />
      <PrimaryAction label={groupEditSaving ? '저장 중…' : '수정 완료'} busy={groupEditSaving} onPress={() => { void saveGroupEdits(); }} style={[styles.bBarLong, styles.bBarLongInRow]} />
      <View style={styles.bBarSideEmpty} />
    </View>
      : (screen === 'create-trip' || screen === 'edit-trip') && group ? <View style={styles.bottomBarStack}>
        <PrimaryAction label={tripSaving ? '저장 중…' : screen === 'edit-trip' ? '수정 완료' : '여행 만들기'} busy={tripSaving} onPress={() => { void saveTrip(); }} style={styles.bBarLong} />
      </View>
        : null;
  // 261222_54b 규격 8-11: 내기 준비의 시작 줄(요약 small + 긴 버튼 "시작")도 같은 아래 버튼 줄
  const tripBetBarAction = screen === 'trip-bet' && tripBetStartBar ? <View style={styles.bottomBarStack}><TripBetStartBar {...tripBetStartBar} /></View> : null;
  const bottomBarAction = settlementBarAction ?? expenseBarAction ?? formBarAction ?? tripBetBarAction;
  // B안 규격 4-11 (261222_54c): 토스트는 탭바·아래 버튼 줄 위 16
  const toastBottom = bottomBarAction
    ? bottomBarHeight + STATE.toastGap
    : !shouldShowBottomNavigation
    ? SPACE.side
    : tabBarHeight + STATE.toastGap;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.screenBody}>
      {/* Android 흐림 대상은 루트 배경 사진(GlassBackgroundProvider). 콘텐츠·떠 있는 유리 모두 그 배경을 흐린다 */}
      {/* 261222_53 B안: 펼침 두 칸의 왼쪽 고정 사진(홈 대표 / 여행 상세 고른 사진). 상태바부터 탭바(버튼 줄) 위까지 */}
      {/* 261223_56 (재점검 1): 낮·노을은 시계가 어두운 색이라 왼쪽 사진을 상태바 아래에서 시작한다. 밤은 그대로 상태바부터 */}
      {twoColumn && (screen === 'home' || screen === 'trip') ? (
        <View style={[styles.bLeftPane, { top: leftPaneStatusTop > 0 ? -leftPaneStatusTop : 0, width: leftPaneWidth, bottom: tabBarHeight }]}>
          {screen === 'trip' ? (
            // 261223_59c 구성안 2-3: 고른 사진 + 한마디가 있으면 아래 글 자리. 누르면 크게 보기
            <TripWidePhoto
              photo={tripPhotoList.find((photo) => photo.id === tripWidePhotoId) ?? tripCover}
              groupShared={photoNotesGroupShared}
              myName={myPhotoName}
              statusTop={leftPaneStatusTop}
              bottomInset={0}
              onOpen={openTripPhoto}
            />
          ) : (
            <>
              <PhotoOrSky
                uri={homeTripCoverPhoto?.uri}
                style={StyleSheet.absoluteFill}
                onPress={homeTripRecord ? () => openTrip(homeTripRecord.group.id, homeTripRecord.trip.id) : undefined}
                accessibilityLabel={homeTripRecord ? `${homeTripRecord.trip.name} 여행 열기` : undefined}
              />
              <TopShade statusTop={leftPaneStatusTop} />
            </>
          )}
        </View>
      ) : null}
      {/* 261222_54a 규격 §7: 펼친 모임 = 왼쪽 모임 목록(따로 스크롤) */}
      {groupsTwoColumn && screen === 'group' ? (
        <View style={[styles.bLeftPane, { top: 0, bottom: 0, width: groupsPaneWidth }]}>
          <ScrollView contentContainerStyle={{ paddingTop: HEADER_BAR_CONTENT_TOP, paddingBottom: tabBarHeight + SPACE.endWithTabs }} keyboardShouldPersistTaps="handled" onScroll={groupsPaneBand.onScroll} scrollEventThrottle={16}>
            {renderGroupsList(group?.id)}
          </ScrollView>
        </View>
      ) : null}
      <View style={[StyleSheet.absoluteFill, photoTopHeight > 0 && { top: -HEADER_STATUS_TOP }, twoColumn && (screen === 'home' || screen === 'trip') && { left: leftPaneWidth }, groupsTwoColumn && screen === 'group' && { left: groupsPaneWidth }]}>
      <ScrollView
        ref={attachContentScroll}
        style={styles.screenScroll}
        contentContainerStyle={[
          bScreen ? styles.bContent : styles.content,
          { paddingTop: photoTopHeight > 0 ? 0 : HEADER_BAR_CONTENT_TOP },
          wideInset > 0 && !bScreen ? styles.wideColumn : null,
          shouldShowBottomNavigation && { paddingBottom: (bScreen ? BOTTOM_NAV_HEIGHT + SPACE.endWithTabs : contentBottomPadding) + navGap - BOTTOM_NAV_GAP },
          bottomBarAction ? { paddingBottom: bottomBarHeight + (bScreen ? SPACE.side : ACTION.bottomBarContentGap) } : null,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        onScroll={onContentScroll}
        scrollEventThrottle={16}
      >
        {storageError ? (
          <View style={styles.storageWarning}>
            <Text style={styles.storageWarningText}>{storageError}</Text>
          </View>
        ) : null}
        {screen === 'account' && renderAccountPanel()}
        {screen === 'local-migration' && renderLocalMigration()}
        {screen === 'notifications' && renderNotificationsPanel()}
        {screen === 'friends' && renderFriendsPanel()}
        {screen === 'home' && (() => {
          // 261222_53 B안 규격 8-1: 대표 사진(없으면 하늘) → 제목 → 설명 → 긴 버튼 → 작은 글자 버튼 → 내 여행 → 모든 여행 보기 → 안내
          const homeTrip = homeTripRecord?.trip;
          const headline = homeTrip
            ? homeHeadline(homeTrip, (homeTrip.photos ?? []).length, homeTrip.expenses.reduce((sum, expense) => sum + expense.amount, 0), tripDateNow)
            : {
              title: '첫 여행을 만들어 볼까요?',
              meta: groups.length === 0 ? '친구들과 모임을 만들고 다녀온 곳을 기록해 보세요.' : '모임에서 여행을 만들면 이곳에서 최근 기록을 볼 수 있어요.',
            };
          const openHomeTrip = homeTripRecord ? () => openTrip(homeTripRecord.group.id, homeTripRecord.trip.id) : undefined;
          return (
            <>
              {twoColumn ? null : (
                <PhotoOrSky
                  uri={homeTripCoverPhoto?.uri}
                  style={{ height: photoTopHeight }}
                  onPress={openHomeTrip}
                  accessibilityLabel={homeTrip ? `${homeTrip.name} 여행 열기` : undefined}
                />
              )}
              <View style={[bColumn, styles.homeLead, styles.bLeadLeft, twoColumn && { minHeight: windowSize.height - HEADER_STATUS_TOP - HEADER_BAR_CONTENT_TOP - BOTTOM_NAV_CONTENT_PADDING }]}>
                {/* 261224_64 규격 8-1·4-12: 이름 + 오른쪽 끝 표시, 아래 글은 왼쪽 정렬. 예정이면 4-13 날짜, 여행 중·끝이면 "사진 N장, 금액" */}
                {homeTrip
                  ? <TimedName name={homeTrip.name} label={tripTimeLabel(homeTrip, tripDateNow)} size="title" header style={styles.bHomeName} />
                  : <Text style={[styles.bTitle, styles.bTextLeft]} numberOfLines={2} accessibilityRole="header">{headline.title}</Text>}
                {homeTrip && tripDisplayPhase(homeTrip, tripDateNow) === 'planned'
                  ? <Text style={styles.bHomeDate}>{tripDateLine(homeTrip.dateRange, tripDateNow)}</Text>
                  : <Text style={homeTrip ? styles.bHomeDate : [styles.bMetaCenter, styles.bTextLeft]}>{headline.meta}</Text>}
                {/* 261224_62 규격 8-1-3: "{모임 이름} · 멤버 N명"(확인 중·불가면 모임 이름만). 내 여행 줄에는 넣지 않음 */}
                {homeTripRecord ? <Text style={[styles.bHomeGroupLine, styles.bTextLeft]} numberOfLines={2}>{groupWithMembers(homeTripRecord.group)}</Text> : null}
                {/* 261222_45 조건 그대로: 모임 0개 → 첫 모임 만들기, 1개 → 그 모임으로 여행 만들기, 2개 이상 → 모임 고르기 시트 */}
                {/* 261223 §10-1: 여행 중이면 그 여행의 "지출 추가"(입력 화면 바로) + 정산·사진 넣기. 조건은 여행 상세와 같음(homeActions) */}
                {homeButtons.primary === 'addExpense' && homeTripRecord
                  ? <PrimaryAction label="지출 추가" disabled={homeButtons.addExpenseDisabled} style={styles.bLong} onPress={() => startAddExpenseIn(homeTripRecord.group, homeTripRecord.trip, undefined, 'home')} />
                  : homeButtons.primary === 'createFirstGroup'
                    ? <PrimaryAction label="첫 모임 만들기" onPress={() => startCreateGroupFlow('home')} style={styles.bLong} />
                    // 261224_62: 모임이 1개여도 늘 모임 고르기 시트(맨 아래 "새 모임 만들기")
                    : <PrimaryAction label="새 여행 만들기" disabled={homeButtons.createTripDisabled} style={styles.bLong} onPress={() => setHomeGroupPickOpen(true)} />}
                {homeButtons.small.length > 0 && homeTripRecord ? (
                  // 261224_65 L2: 첫 글자를 왼쪽 여백 24에 맞춘다(버튼 안쪽 여백만큼 당김, 누름 영역 그대로)
                  <View style={[styles.bSmallRow, styles.bSmallRowFlush]}>
                    {homeButtons.small.map((item) => item.id === 'openSettlement'
                      ? <SmallAction key={item.id} label="정산" accessibilityLabel="정산 보기" accessibilityHint={settlementLockedHint} disabled={item.disabled} floating={false}
                        onPress={() => { if (homeTripRecord.trip.expenses.length === 0) return; openTrip(homeTripRecord.group.id, homeTripRecord.trip.id); setSettlementReturnScreen('home'); setScreen('settlement'); }} />
                      : <SmallAction key={item.id} label="사진 넣기" accessibilityLabel="사진 추가" floating={false}
                        onPress={() => { homePhotoAddPending.current = true; openTrip(homeTripRecord.group.id, homeTripRecord.trip.id); }} />)}
                  </View>
                ) : null}
                {/* 261225_66a: "누가 쏠까?" 한 줄 — 큰 여행 + 참여 중 2명 이상이면 여행 전·중·뒤 같은 자리. 뒤로 = 홈(openTripBet('home')) */}
                {homeButtons.whoPays && homeTripRecord ? (() => {
                  // 261225_66c M1·L5: 위 줄 "멤버 N명"과 수가 다르면 수 없이 "<모임>에서 …", 읽어 주기도 같은 글
                  const whoPaysText = homeWhoPaysText({ groupName: homeTripRecord.group.name, candidateCount: homeBetCandidateCount, shownMemberCount: memberCountKnown ? activeMembersOf(homeTripRecord.group).length : null });
                  return <WhoPaysEntry
                    description={whoPaysText.description}
                    accessibilityLabel={whoPaysText.accessibilityLabel}
                    style={homeButtons.whoPays === 'afterSmall' ? styles.whoPaysHomeAfterSmall : styles.whoPaysHome}
                    onPress={() => { openTrip(homeTripRecord.group.id, homeTripRecord.trip.id); openTripBet('home'); }}
                  />;
                })() : null}
                {homeButtons.showCoverAdd && homeTripRecord ? (
                  // 261225_66c L4: 작은 버튼 줄과 같은 자리 규칙(위 8, 첫 글자를 왼쪽 여백 24에)
                  <View style={[styles.bSmallRow, styles.bSmallRowFlush]}>
                    <SmallAction label="표지 사진 추가" floating={false} onPress={() => openTrip(homeTripRecord.group.id, homeTripRecord.trip.id)} />
                  </View>
                ) : null}
              </View>
              {/* 261224 사용자 결정: 큰 자리의 여행은 목록에서 뺀다(두 번 나오지 않음, 나머지는 순서 그대로 최대 5개) */}
              {homeListRecords.length > 0 ? (
                <View style={styles.bSection}>
                  <Text style={[styles.bSectionTitleLeft, bColumn]} accessibilityRole="header">내 여행</Text>
                  {homeListRecords.slice(0, 5).map(({ group: recordGroup, trip: recordTrip }) => {
                    const cover = getTripCoverPhoto(recordTrip.photos, recordTrip.coverPhotoId);
                    const label = tripTimeLabel(recordTrip, tripDateNow);
                    // 끝난 여행만 날짜 뒤에 " · 정산 완료"처럼 상태
                    const status = tripDisplayPhase(recordTrip, tripDateNow) === 'ended' ? tripStatusWord(getJournalTripStatus(recordTrip, tripDateNow)) : null;
                    const dateText = [formatJournalDate(recordTrip.dateRange), status].filter(Boolean).join(' · ');
                    return (
                      <Pressable
                        key={`${recordGroup.id}-${recordTrip.id}`}
                        onPress={() => openTrip(recordGroup.id, recordTrip.id)}
                        style={({ pressed }) => [styles.bTripRow, pressed && styles.bPressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`${tripNameA11y(recordTrip.name, label)}, ${dateText}`}
                      >
                        <PhotoOrSky uri={cover?.uri} style={styles.bRowPhoto} />
                        <View style={[bColumn, styles.bRowText]}>
                          <TimedName name={recordTrip.name} label={label} size="body" />
                          <Text style={styles.bRowSmall}>{dateText}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <View style={[bColumn, styles.bLeadLeft]}><SmallAction label="모든 여행 보기" floating={false} onPress={() => openTab('trips')} /></View>
                </View>
              ) : null}
              <Text style={[styles.bSmallNote, styles.bTextLeft, bColumn]}>여행 기록은 이 기기에 저장돼요. 다른 기기와 공유는 아직 지원하지 않아요.</Text>
            </>
          );
        })()}

        {screen === 'groups' && !groupsTwoColumn && renderGroupsList()}

        {screen === 'trips' && (
          // 261224_64 규격 8-4: 제목 줄("여행 4번", 오른쪽 "새 여행") → 둘째 줄("모두 …원" + "정산 기록 N개") → 앨범(순서 그대로)
          <>
            <View style={[bColumn, styles.bTabLead]}>
              <TabTitleRow
                title="여행"
                count={tripRecords.length > 0 ? `${tripRecords.length}번` : undefined}
                stacked={albumLarge}
                right={tripRecords.length === 0 ? null : homeButtons.primary === 'createFirstGroup'
                  ? <SmallFilledButton label="새 여행" accessibilityLabel="첫 모임 만들기" onPress={() => startCreateGroupFlow('trips')} />
                  : <SmallFilledButton label="새 여행" accessibilityLabel="새 여행 만들기" disabled={homeButtons.createTripDisabled} onPress={() => setHomeGroupPickOpen(true)} />}
              />
              {tripRecords.length > 0 ? (
                <TabSecondRow text={`모두 ${money(allExpenseTotal)}`} actionLabel={`정산 기록 ${settlementRecords.length}개`} actionA11y={`정산 기록 ${settlementRecords.length}개 보기`} onAction={() => setScreen('settlements')} />
              ) : null}
            </View>
            {tripRecords.length === 0 ? (
              <TabEmpty title="아직 다녀온 여행이 없어요" body={groups.length === 0 ? '모임을 먼저 만들고 첫 여행을 준비해 보세요.' : '날짜와 총무를 정하면 첫 여행이 여기에 걸려요.'} columnStyle={bColumn}>
                {renderCreateTripLong()}
              </TabEmpty>
            ) : (
              <View style={styles.bTabAlbumTrips}>
                <AlbumGrid
                  items={tripRecords}
                  width={windowSize.width}
                  fontScale={windowSize.fontScale}
                  keyOf={({ group: recordGroup, trip: recordTrip }) => `${recordGroup.id}-${recordTrip.id}`}
                  hasPhoto={({ trip: recordTrip }) => Boolean(getTripCoverPhoto(recordTrip.photos, recordTrip.coverPhotoId))}
                  renderCell={({ group: recordGroup, trip: recordTrip }, cell) => {
                    const cover = getTripCoverPhoto(recordTrip.photos, recordTrip.coverPhotoId);
                    const label = tripTimeLabel(recordTrip, tripDateNow);
                    const total = recordTrip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
                    const ended = tripDisplayPhase(recordTrip, tripDateNow) === 'ended';
                    const status = ended ? tripStatusWord(getJournalTripStatus(recordTrip, tripDateNow)) : null;
                    const date = tripAlbumDateLine(recordTrip.dateRange, tripDateNow);
                    const place = tripAlbumPlaceLine(recordTrip.destination);
                    // 261224_62 규격 8-4-3: "모임 이름 · 5명"(멤버 수를 모르면 모임 이름만)
                    const groupLine = memberCountKnown ? `${recordGroup.name} · ${activeMembersOf(recordGroup).length}명` : recordGroup.name;
                    const a11y = [tripNameA11y(recordTrip.name, label), tripDateLine(recordTrip.dateRange, tripDateNow), place,
                      memberCountKnown ? `${recordGroup.name}, 멤버 ${activeMembersOf(recordGroup).length}명` : recordGroup.name,
                      total > 0 ? money(total) : null, status].filter(Boolean).join(', ');
                    return (
                      <Pressable onPress={() => openTrip(recordGroup.id, recordTrip.id)} style={cell.layout.list ? styles.bAlbumListCell : null} accessibilityRole="button" accessibilityLabel={a11y}>
                        {({ pressed }) => (
                          <>
                            <AlbumPhoto uri={cover?.uri} height={cell.photoHeight} width={cell.layout.photoWidth} skyIndex={cell.skyIndex} pressed={pressed} />
                            <View style={cell.layout.list ? styles.bAlbumListText : { paddingTop: cell.layout.photoTextGap }}>
                              <TimedName name={recordTrip.name} label={label} size="body" />
                              <Text style={styles.bAlbumSmallInk}>{date}</Text>
                              {place ? <Text style={styles.bRowSmall} numberOfLines={1}>{place}</Text> : null}
                              <Text style={styles.bRowSmall} numberOfLines={1}>{groupLine}</Text>
                              {total > 0 || status ? (
                                <View style={styles.bAlbumMoneyRow}>
                                  {total > 0 ? <Text style={styles.bAlbumMoney}>{money(total)}</Text> : null}
                                  {status ? <Text style={[styles.bRowSmall, recordTrip.settledAt ? styles.bSuccessText : null]}>{status}</Text> : null}
                                </View>
                              ) : null}
                            </View>
                          </>
                        )}
                      </Pressable>
                    );
                  }}
                />
              </View>
            )}
          </>
        )}

        {screen === 'map' && (
          <>
            {/* 261222_54c 규격 8-16: 지도 탭은 비활성(화면을 새로 만들지 않음). 남은 코드는 B 부품·토큰만 맞춤 */}
            <Text style={[styles.bMetaCenter, styles.bBandGap]}>사진에 기록된 위치를 여행별로 모아봐요.</Text>
            <View style={styles.mapCanvas}>
              <MapView
                style={styles.mapView}
                provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
                initialRegion={mapRegion}
                accessibilityLabel="여행 사진 위치 지도"
              >
                {tripMapRepresentatives.map(({ group: photoGroup, trip: photoTrip, photo, geotaggedCount }) => (
                  <PhotoMapMarker
                    key={`${photoGroup.id}-${photoTrip.id}-${photo.id}`}
                    coordinate={{ latitude: photo.latitude, longitude: photo.longitude }}
                    uri={photo.uri}
                    title={photoTrip.name}
                    description={`${photoGroup.name} · ${photoTrip.destination}${geotaggedCount > 1 ? ` · 사진 ${geotaggedCount}장` : ''}`}
                    onCalloutPress={() => openTrip(photoGroup.id, photoTrip.id)}
                    variant="stack"
                    count={geotaggedCount}
                  />
                ))}
              </MapView>
              {geotaggedPhotos.length === 0 ? (
                <View pointerEvents="none" style={styles.mapEmptyOverlay}>
                  <Text style={styles.mapEmptyOverlayTitle}>사진의 위치가 여기에 쌓여요</Text>
                  <Text style={styles.mapEmptyOverlayText}>여행 상세에서 위치 정보가 있는 사진을 추가해 보세요.</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.mapPrivacyNote}>여행마다 대표 사진 하나로 위치를 표시해요. 위치 정보가 있는 사진만 표시하고, 위치가 없는 사진은 여행 사진에 남고 지도에는 나오지 않습니다.</Text>
            {__DEV__ && ENABLE_MAP_POC ? (
              mapPocOpen ? (
                <MapMemoryPoc
                  photos={tripMapRepresentatives.map(({ group: photoGroup, trip: photoTrip, photo, geotaggedCount }) => ({
                    key: `${photoGroup.id}-${photoTrip.id}-${photo.id}`,
                    uri: photo.uri,
                    latitude: photo.latitude,
                    longitude: photo.longitude,
                    title: photoTrip.name,
                    description: `${photoGroup.name} · ${photoTrip.destination}`,
                    count: geotaggedCount,
                  }))}
                  onClose={() => setMapPocOpen(false)}
                />
              ) : (
                <SmallAction label="PoC: 지도 추억 표현 비교" floating={false} onPress={() => setMapPocOpen(true)} />
              )
            ) : null}
            <BSectionHead title="지도에 표시된 사진" count={`${geotaggedPhotos.length}장`} style={styles.bBandTop} />
            {geotaggedPhotos.length === 0 ? (
              <BEmpty sky={false} title="아직 지도에 표시할 사진이 없어요" meta="사진 추가 시 원본의 위치 정보가 있으면 이곳에 표시됩니다." />
            ) : geotaggedPhotos.map(({ group: photoGroup, trip: photoTrip, photo }) => (
              <Pressable
                key={`${photoTrip.id}-${photo.id}`}
                style={styles.destinationRow}
                onPress={() => openTrip(photoGroup.id, photoTrip.id)}
                accessibilityRole="button"
              >
                <Image source={{ uri: photo.uri }} style={styles.mapPhotoThumb} />
                <View style={styles.cardMain}>
                  <Text style={styles.cardTitle}>{photoTrip.name}</Text>
                  <Text style={[styles.cardDescription, styles.onBareInk]}>{photoGroup.name} · {photoTrip.destination}</Text>
                  <Text style={styles.mapPhotoCoordinates}>{photo.latitude?.toFixed(5)}, {photo.longitude?.toFixed(5)}</Text>
                </View>
                <Text style={[styles.chevron, styles.onBareInk]}>›</Text>
              </Pressable>
            ))}
          </>
        )}

        {screen === 'settlements' && (
          // 261222_54a B안 규격 8-10 정산 기록: 제목 → 줄(여행 이름, 모임·날짜·지출 건수, 오른쪽 금액, 그 아래 완료/미완료)
          <>
            <View style={[bColumn, styles.bPageLead]}>
              <Text style={styles.bTitle} accessibilityRole="header">정산 기록</Text>
              <Text style={styles.bMetaCenter}>진행 중인 정산과 완료된 정산을 확인해요.</Text>
            </View>
            {settlementRecords.length === 0 ? (
              <BEmpty title="정산할 여행이 아직 없어요" meta="여행에서 지출을 기록하면 멤버별 정산을 확인할 수 있어요." />
            ) : (
              <View style={styles.bListTop}>
                {settlementRecords.map(({ group: recordGroup, trip: recordTrip }) => {
                  const total = recordTrip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
                  const done = Boolean(recordTrip.settledAt);
                  return (
                    <BListRow
                      key={`${recordGroup.id}-${recordTrip.id}`}
                      title={recordTrip.name}
                      subNode={<>
                        <Text style={styles.bRowSmall}>{recordGroup.name} · {formatJournalDate(recordTrip.dateRange)} · 지출 {recordTrip.expenses.length}건</Text>
                        <Text style={[styles.bRowSmall, done ? styles.bSuccessText : styles.bWarnText]}>{done ? '정산 완료' : '정산 미완료'}</Text>
                      </>}
                      right={<Text style={styles.bRowAmount}>{money(total)}</Text>}
                      onPress={() => openTrip(recordGroup.id, recordTrip.id, 'settlement')}
                      accessibilityLabel={`${recordTrip.name}, ${recordGroup.name}, 지출 ${recordTrip.expenses.length}건, ${money(total)}, ${done ? '정산 완료' : '정산 미완료'}`}
                      style={styles.bRowCol}
                    />
                  );
                })}
              </View>
            )}
          </>
        )}

        {screen === 'create-group' && (
          // 261222_54a B안 규격 8-7 만들기: 제목 → 안내 → 모임 이름 → 함께할 사람(나·추가한 사람·입력칸+추가·앱 친구) → 아래 버튼 줄 "모임 만들기"
          <>
            <View style={[bColumn, styles.bPageLead]}>
              <Text style={styles.bTitle} accessibilityRole="header">친구 모임 만들기</Text>
              <Text style={styles.bMetaCenter}>내 닉네임은 자동으로 멤버에 들어가요. 이름을 직접 쓰거나 연결된 친구를 여러 명 선택해 주세요.</Text>
            </View>
            <View style={[bColumn, styles.bFormTop]}>
              <Field
                flat
                label="모임 이름"
                value={groupName}
                onChangeText={setGroupName}
                placeholder="예: 대학 친구들"
                inputRef={groupNameInput}
                returnKeyType="next"
                onSubmitEditing={() => memberNameInput.current?.focus()}
                onFocus={() => scrollFocusedInputIntoView(groupNameInput.current)}
                inputAccessoryViewID="group-name-keyboard-action"
                accessoryLabel="다음"
                onAccessoryPress={() => memberNameInput.current?.focus()}
              />
            </View>
            <View style={styles.bSection}>
              <View style={bColumn}><BSectionHead title="함께할 사람" count={`${memberNames.length + 1}명`} /></View>
              <BListRow style={styles.bRowCol} leading={<BAvatar name={ownerNickname || '나'} uri={profilePhotoUri} />} title={ownerNickname || '내 계정 닉네임'} right={<Text style={styles.bRowSmall}>자동 포함</Text>} />
              {memberNames.map((name, index) => (
                <BListRow
                  key={`${name}-${index}`}
                  style={styles.bRowCol}
                  leading={<BAvatar name={name} />}
                  title={name}
                  right={<Pressable
                    onPress={() => {
                      setMemberNames((current) => current.filter((_, memberIndex) => memberIndex !== index));
                      setGroupMemberAccounts((current) => {
                        const next = { ...current };
                        delete next[name];
                        return next;
                      });
                    }}
                    style={({ pressed }) => [styles.bIconButton, pressed && styles.bPressedRound]}
                    accessibilityRole="button"
                    accessibilityLabel={`${name} 삭제`}
                  ><Text style={styles.bIconText} accessible={false}>×</Text></Pressable>}
                />
              ))}
              <View style={[bColumn, styles.bEntryRow]}>
                <View style={styles.bEntryField}>
                  <Field
                    flat
                    label="친구 닉네임 또는 이름"
                    value={memberNameDraft}
                    onChangeText={setMemberNameDraft}
                    placeholder="친구 닉네임 또는 이름"
                    inputRef={memberNameInput}
                    returnKeyType="send"
                    onSubmitEditing={() => {
                      addMember();
                      requestAnimationFrame(() => memberNameInput.current?.focus());
                    }}
                    onFocus={() => scrollFocusedInputIntoView(memberNameInput.current)}
                    inputAccessoryViewID="member-name-keyboard-action"
                    accessoryLabel="멤버 추가"
                    onAccessoryPress={() => {
                      addMember();
                      requestAnimationFrame(() => memberNameInput.current?.focus());
                    }}
                  />
                </View>
                <SmallAction label="추가" accessibilityLabel="멤버 추가" floating={false} onPress={addMember} style={styles.bEntryAction} />
              </View>
              {memberNames.length === 0 ? <Text style={[styles.bSmallCenter, bColumn]}>앱에 등록되지 않은 친구도 이름으로 추가할 수 있어요. 모임에는 나와 친구 한 명 이상이 필요해요.</Text> : null}
              <Text style={[styles.bPickLabel, bColumn]}>앱 친구에서 선택</Text>
              {visibleFriends.length > 0 ? (
                <>
                  {visibleFriends.map((friend) => {
                    const selected = selectedGroupFriendIds.includes(friend.user_id);
                    const alreadyAdded = [ownerNickname, ...memberNames].some((name) => name.trim().toLocaleLowerCase() === friend.nickname.trim().toLocaleLowerCase());
                    return (
                      <BCheckRow key={friend.user_id} multi leading={<BAvatar name={friend.nickname} />} label={friend.nickname} checked={selected}
                        trailingText={alreadyAdded ? '추가됨' : undefined} onPress={() => toggleGroupFriendSelection(friend.user_id)} />
                    );
                  })}
                  {selectedGroupFriendIds.length > 0 ? <SmallAction label={`선택한 친구 ${selectedGroupFriendIds.length}명 추가`} accent floating={false} onPress={addSelectedGroupFriends} /> : null}
                </>
              ) : <Text style={[styles.bSmallCenter, bColumn]}>연결된 앱 친구가 없어요. 이름을 직접 입력해 추가할 수 있어요.</Text>}
              <Text style={[styles.bSmallCenter, bColumn]}>수락된 친구는 모임을 만들면 초대돼요. 초대 수락 전에는 상대 모임 목록에 나타나지 않아요. 직접 입력한 사람은 이름만 게스트로 저장돼요.</Text>
            </View>
          </>
        )}

        {screen === 'group' && group && renderGroupDetail(group)}

        {screen === 'edit-group' && group && (
          // 261222_54a B안 규격 8-7 수정: 만들기와 같은 순서. 멤버 이름은 줄마다 입력칸, 삭제 못 하는 사람은 × 대신 small 이유. 모임 삭제는 ⋯ 안
          <>
            <View style={[bColumn, styles.bPageLead]}>
              <Text style={styles.bTitle} accessibilityRole="header">모임 수정</Text>
              <Text style={styles.bMetaCenter}>모임 이름과 멤버 명단을 수정해요. 여행과 정산 기록은 그대로 유지돼요.</Text>
            </View>
            <View style={[bColumn, styles.bFormTop]}>
              <Field
                flat
                label="모임 이름"
                value={editGroupName}
                editable={!groupEditSaving}
                onChangeText={setEditGroupName}
                placeholder="모임 이름"
                inputRef={editGroupNameInput}
                returnKeyType="next"
                onSubmitEditing={() => (editableMembers[0] ? editMemberInputs.current[editableMembers[0].id] : editMemberNameInput.current)?.focus()}
                onFocus={() => scrollFocusedInputIntoView(editGroupNameInput.current)}
                inputAccessoryViewID="edit-group-name-keyboard-action"
                accessoryLabel="다음"
                onAccessoryPress={() => (editableMembers[0] ? editMemberInputs.current[editableMembers[0].id] : editMemberNameInput.current)?.focus()}
              />
            </View>
            <View style={styles.bSection}>
              <View style={bColumn}><BSectionHead title="함께할 사람" count={`${editMembers.length}명`} /></View>
              <BListRow style={styles.bRowCol} leading={<BAvatar name={editMembers.find(({ id }) => id === ownerMemberId)?.name ?? '나'} />} title={editMembers.find(({ id }) => id === ownerMemberId)?.name ?? ''} right={<Text style={styles.bRowSmall}>모임 만든 사람 · 삭제 불가</Text>} />
              {editableMembers.map((member, index) => (
                <View key={member.id} style={[bColumn, styles.bEntryRow]}>
                  <View style={styles.bEntryField}>
                    <Field
                      flat
                      label={`${index + 2}번째 멤버 이름`}
                      value={member.name}
                      editable={!groupEditSaving}
                      onChangeText={(name) => setEditMembers((current) => current.map((item) => item.id === member.id ? { ...item, name } : item))}
                      placeholder="멤버 이름"
                      inputRef={(input) => { editMemberInputs.current[member.id] = input; }}
                      onFocus={() => scrollFocusedInputIntoView(editMemberInputs.current[member.id])}
                      returnKeyType="done"
                    />
                  </View>
                  {!isProtectedEditMember(member.id) ? <Pressable
                    onPress={() => removeEditMember(member.id)}
                    disabled={groupEditSaving}
                    style={({ pressed }) => [styles.bIconButton, styles.bEntryAction, pressed && styles.bPressedRound]}
                    accessibilityRole="button"
                    accessibilityLabel={`${member.name || '멤버'} 삭제`}
                  ><Text style={styles.bIconText} accessible={false}>×</Text></Pressable> : <Text style={[styles.bRowSmall, styles.bEntryAction]}>기록 있음</Text>}
                </View>
              ))}
              <Text style={[styles.bSmallCenter, bColumn]}>여행의 총무·결제자·지출 참여자는 기록 보호를 위해 삭제할 수 없어요.</Text>
              <View style={[bColumn, styles.bEntryRow]}>
                <View style={styles.bEntryField}>
                  <Field
                    flat
                    label="친구 닉네임 또는 이름"
                    value={editMemberDraft}
                    editable={!groupEditSaving}
                    onChangeText={setEditMemberDraft}
                    placeholder="친구 닉네임 또는 이름"
                    inputRef={editMemberNameInput}
                    returnKeyType="send"
                    onSubmitEditing={() => {
                      addEditMember();
                      requestAnimationFrame(() => editMemberNameInput.current?.focus());
                    }}
                    onFocus={() => scrollFocusedInputIntoView(editMemberNameInput.current)}
                    inputAccessoryViewID="edit-member-name-keyboard-action"
                    accessoryLabel="멤버 추가"
                    onAccessoryPress={() => {
                      addEditMember();
                      requestAnimationFrame(() => editMemberNameInput.current?.focus());
                    }}
                  />
                </View>
                <SmallAction label="추가" accessibilityLabel="멤버 추가" floating={false} onPress={addEditMember} style={styles.bEntryAction} />
              </View>
              <Text style={[styles.bPickLabel, bColumn]}>앱 친구에서 선택</Text>
              <Text style={[styles.bSmallCenter, bColumn]}>{editGroupBase.current?.groupDbId
                ? '저장하면 선택한 친구에게 모임 초대가 전송돼요. 친구가 수락하면 모임에 참여해요.'
                : '선택한 친구의 이름을 이 기기의 모임 명단에 추가해요.'}</Text>
              {visibleFriends.length > 0 ? (
                <>
                  {visibleFriends.map((friend) => {
                    const selected = selectedEditFriendIds.includes(friend.user_id);
                    const alreadyAdded = editMembers.some((member) => member.name.trim().toLocaleLowerCase() === friend.nickname.trim().toLocaleLowerCase()
                      || editFriendAccounts[member.id] === friend.user_id || remoteMemberAccounts[group.id]?.[member.id] === friend.user_id);
                    return (
                      <BCheckRow key={friend.user_id} multi leading={<BAvatar name={friend.nickname} />} label={friend.nickname} checked={selected}
                        disabled={groupEditSaving || alreadyAdded} trailingText={alreadyAdded ? '추가됨' : undefined}
                        onPress={() => {
                          Keyboard.dismiss();
                          setSelectedEditFriendIds((current) => current.includes(friend.user_id)
                            ? current.filter((id) => id !== friend.user_id)
                            : [...current, friend.user_id]);
                        }} />
                    );
                  })}
                  {selectedEditFriendIds.length > 0 ? <SmallAction label={`선택한 친구 ${selectedEditFriendIds.length}명 추가`} accent floating={false} onPress={addSelectedEditFriends} /> : null}
                </>
              ) : <Text style={[styles.bSmallCenter, bColumn]}>연결된 앱 친구가 없어요. 이름을 직접 입력해 추가할 수 있어요.</Text>}
            </View>
          </>
        )}

        {(screen === 'create-trip' || screen === 'edit-trip') && group && (
          // 261222_54a B안 규격 8-5: 제목 → 안내 → 여행 이름 → 지역 → 상세 주소 → 날짜 → 총무 알약 → 아래 버튼 줄
          <>
            <View style={[bColumn, styles.bPageLead]}>
              <Text style={styles.bTitle} accessibilityRole="header">{screen === 'edit-trip' ? '여행 정보를 수정해요' : '여행을 준비해요'}</Text>
              {/* 261224_62 규격 8-7-1: 새 모임에서 이어진 여행 만들기는 meta 자리만 바꿈 */}
              <Text style={styles.bMetaCenter}>{screen === 'create-trip' && newGroupFlow.current?.stage === 'create-trip' && newGroupFlow.current.groupId === group.id
                ? `${group.name} 모임이 만들어졌어요. 첫 여행을 준비해 보세요.` : '국내 여행의 기본 정보를 입력해 주세요.'}</Text>
            </View>
            <View style={[bColumn, styles.bFormTop]}>
              <Field
                flat
                label="여행 이름"
                value={tripName}
                onChangeText={setTripName}
                placeholder="예: 강릉 바다 여행"
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
                inputAccessoryViewID="trip-name-keyboard-action"
                accessoryLabel="완료"
                onAccessoryPress={Keyboard.dismiss}
              />
              <RegionPicker
                value={destination}
                onChange={setDestination}
                detailAddress={detailAddress}
                onDetailAddressChange={setDetailAddress}
                onInputFocus={scrollFocusedInputIntoView}
              />
              <DateRangePicker
                startDate={tripStartDate}
                endDate={tripEndDate}
                onStartDateChange={(date) => {
                  setTripStartDate(date);
                  if (tripEndDate && date > tripEndDate) setTripEndDate(null);
                }}
                onEndDateChange={setTripEndDate}
              />
              <Text style={styles.bPickLabel}>총무</Text>
              <View style={styles.bPillWrap} accessibilityRole="radiogroup">
                {group.members.filter((member) => remoteMemberStatuses[group.id]?.[member.id] !== 'pending'
                  || (screen === 'edit-trip' && trip?.treasurerId === member.id)).map((member) => (
                  <Pill key={member.id} label={member.name} selected={treasurerId === member.id} onPress={() => setTreasurerId(member.id)} />
                ))}
              </View>
            </View>
          </>
        )}

        {screen === 'trip-bet' && group && trip && (
          // 여행 내기(261222_33): 멤버 ID·이름만 넘긴다(지출·저장 함수 없음). 배경은 이 여행 표지 유지
          <TripBetScreen
            members={getBetCandidates(group.members, remoteMemberStatuses[group.id])}
            registerBack={registerTripBetBack}
            onTitleChange={setTripBetTitle}
            onStartBarChange={setTripBetStartBar}
            onExit={() => setScreen(tripBetReturnScreen.current)}
          />
        )}

        {screen === 'trip' && group && trip && (() => {
          // 261222_53 B안 규격 8-2: 판 없이 글자만. 사진 없는 여행은 하늘을 맨 위로, 사진이 있으면 장면(대표 + 최근 2장)
          // 261223_57: '여행 중' 표시는 날짜 판정(표시만). 버튼(tripButtons)은 저장 상태 getTripPhase 그대로
          const phase = tripDisplayPhase(trip, tripDateNow);
          // 261224_65 M1: 평균은 지출 참여자를 합친 서로 다른 사람 수로, 줄 둘째 줄 기준은 참여 중 멤버 + 그 지출에 든 사람(표시만)
          // 재점검 A1: 멤버 상태를 모르면(불러오는 중·실패·서버에 없는 모임) 모두 참여 중으로 본다
          const activeMemberIds = displayActiveMemberIds(group.members, remoteMemberStatuses[group.id], Boolean(authUser));
          const splitNames = (participantIds: string[]) => splitBaseMembers(group.members, activeMemberIds, participantIds).map((member) => member.name);
          const scenePhotos = tripCover
            ? [tripCover, ...tripPhotoList.filter((photo) => photo.id !== tripCover.id).slice(-2).reverse()]
            : [];
          // 261224_64 규격 8-2 쓴 돈 묶음 아래 small: 전·중 "한 사람 평균" / 종료 "여행 종료, …"(날짜만 지남 "여행 일정 끝, …") / 정산 완료 "M월 D일 정산 완료" + 다음 줄 평균
          const averageLine = tripAverageLine(trip.expenses, money);
          const spendSub = trip.settledAt ? averageLine : phase === 'ended' ? `${trip.endedAt ? '여행 종료' : '여행 일정 끝'}, ${averageLine}` : averageLine;
          const settledLine = trip.settledAt ? settledOnLine(trip.settledAt).replace('정산을 마쳤어요', '정산 완료') : null;
          const timeLabel = tripTimeLabel(trip, tripDateNow);
          const placeLine = tripPlaceLine(trip.destination, trip.detailAddress);
          const activeCount = memberCountKnown ? activeMembersOf(group).length : null;
          const peopleText = `${group.name}${activeCount !== null ? ` ${activeCount}명` : ''}${treasurer ? `, 총무 ${treasurer.name}` : ''}`;
          const peopleA11y = [group.name, activeCount !== null ? `멤버 ${activeCount}명 ${activeMembersOf(group).map((member) => member.name).join(' ')}` : null, treasurer ? `총무 ${treasurer.name}` : null, '모임 열기'].filter(Boolean).join(', ');
          const spendA11y = [`쓴 돈 ${money(tripTotal)}`, settledLine, trip.expenses.length > 0 ? spendSub : '아직 지출이 없어요', trip.expenses.length > 0 ? `지출 ${trip.expenses.length}건 보기` : null].filter(Boolean).join(', ');
          const tripLarge = isLargeFontScale(windowSize.fontScale);
          const jumpToExpenses = () => contentScroll.current?.scrollTo({ y: Math.max(0, tripExpensesY.current - HEADER_BAR_HEIGHT - TAB.expensesBelowHeader), animated: !reduceMotion });
          const draftCount = trip.expenseDrafts?.length ?? 0;
          const tripThumbSize = Math.floor((windowSize.width - leftPaneWidth - LAYOUT.rightPadX * 2 - LAYOUT.thumbGap * 2) / 3);
          const showSync = Boolean(authUser && isAccountMember && remoteGroupDbIds[group.id]);
          const syncKey = `${group.id}:${trip.id}`;
          const syncBusy = tripSyncLoadingTripKey === syncKey && tripSyncLoading;
          const syncFailed = tripSyncOutcomeTripKey === syncKey && (tripSyncOutcome === 'local-save-failed' || tripSyncOutcome === 'rejected');
          const detailExpense = expenseDetailId ? trip.expenses.find((expense) => expense.id === expenseDetailId) : undefined;
          // 261223_59c: 사진 날짜별 묶음·한마디 권한(계산은 photoDate·photoNote, 서버가 옛것이면 쓰기·날짜 버튼 숨김)
          const photoGroups = groupTripPhotosByDate(trip.dateRange, tripPhotoList);
          const photoDayTitles = new Map(photoGroups.hideTitles ? [] : photoGroups.sections.flatMap((section) => section.photos.map((photo) => [photo.id, section.title] as const)));
          const dateHint: DateHint = !photoNotesGroupShared ? 'button' : trip.photoNotesSupported ? trip.canEditPhotoDates ? 'button' : 'text' : 'none';
          const photoDayProps = {
            photos: tripPhotoList, dateRange: trip.dateRange, coverPhotoId: tripCover?.id, groupShared: photoNotesGroupShared, myName: myPhotoName, dateHint,
            onOpenAll: openTripPhotosAt,
            onSetDates: () => { setTripPhotoTarget(null); setTripPhotosFocus({ sectionKey: 'unknown', select: true }); setTripPhotosOpen(true); },
          };
          const photoNotes: PhotoNoteHandlers = {
            context: { groupShared: photoNotesGroupShared, trip: { photoNotesSupported: trip.photoNotesSupported, canEditPhotoDates: trip.canEditPhotoDates } },
            myMemberId: currentMemberId,
            myName: myPhotoName,
            send: sendTripPhotoNote,
            dayTitleOf: (photo) => photoDayTitles.get(photo.id),
          };
          return (
            <>
              {/* 261224_64 규격 8-2: 왼쪽 정렬. 이름 + 오른쪽 끝 4-12 → 날짜 → 장소 → 얼굴 줄 → 쓴 돈 + 채운 버튼 → 작은 글자 버튼 줄 */}
              <View style={[bColumn, styles.bTripLead]}>
                <TimedName name={trip.name} label={timeLabel} size="title" header />
                <Text style={[styles.bTripDate]}>{tripDateLine(trip.dateRange, tripDateNow)}</Text>
                {placeLine ? <Text style={styles.bTripPlace} numberOfLines={2}>{placeLine}</Text> : null}
                <Pressable onPress={() => setScreen('group')} style={({ pressed }) => [styles.bTripPeople, pressed && styles.bTripPeoplePressed]} accessibilityRole="button" accessibilityLabel={peopleA11y}>
                  {activeCount !== null ? <FaceStack people={facePeopleOf(group)} size="small" max={GROUP.faceMaxFolded} /> : null}
                  <Text style={styles.bTripPeopleText} numberOfLines={2}>{peopleText}</Text>
                </Pressable>
              </View>
              <View
                style={[bColumn, styles.bTripSpendRow, tripLarge && styles.bTripSpendRowStacked]}
                onLayout={(event) => { tripSpendRowY.current = event.nativeEvent.layout.y; measureTripFollow(); }}
              >
                <Pressable
                  onPress={trip.expenses.length > 0 ? jumpToExpenses : undefined}
                  disabled={trip.expenses.length === 0}
                  style={({ pressed }) => [styles.bTripSpend, pressed && styles.bTripSpendPressed]}
                  accessibilityRole={trip.expenses.length > 0 ? 'button' : 'text'}
                  accessibilityLabel={spendA11y}
                >
                  <Text style={styles.bTripAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={TAB.spendMin / TAB.spendAmount.size}>{money(tripTotal)}</Text>
                  {settledLine ? <Text style={[styles.bRowSmall, styles.bSuccessText]}>{settledLine}</Text> : null}
                  <Text style={styles.bRowSmall}>{trip.expenses.length > 0 ? spendSub : '아직 지출이 없어요'}</Text>
                  {trip.expenses.length > 0 ? (
                    <View style={styles.bTripJump}>
                      <Text style={[styles.bRowSmall, styles.bAccentText]}>지출 {trip.expenses.length}건 보기</Text>
                      <ChevronDown color={theme.accent} />
                    </View>
                  ) : null}
                </Pressable>
                {tripButtons ? (
                  <View style={tripLarge ? styles.bTripFilledStacked : null} onLayout={(event) => { tripFilledBox.current = event.nativeEvent.layout; measureTripFollow(); }}>
                    {renderTripPrimary(tripButtons.primary)}
                  </View>
                ) : null}
              </View>
              {tripRowItems.length > 0 ? (
                <View style={[bColumn, styles.bTripRowWrap]}>
                  <View style={styles.bTripRow6}>
                    {tripRowItems.map((item) => (
                      <SmallAction key={item.key} label={item.label} accessibilityLabel={tripRowA11y[item.key]} floating={false} disabled={item.disabled} accessibilityHint={item.disabledHint} onPress={item.onPress} style={styles.bTripRowButton} />
                    ))}
                  </View>
                </View>
              ) : null}
              {showTripWhoPaysRow ? (
                <View style={[bColumn, styles.whoPaysTrip]}>
                  <WhoPaysEntry description={whoPaysDescription({ place: 'trip', wide: twoColumn })} onPress={() => openTripBet()} />
                </View>
              ) : null}
              {trip.settledAt ? <Text style={[styles.bRowSmall, styles.bTripLock, bColumn]}>정산이 끝나 지출은 잠겼어요. 고치려면 정산 결과에서 '정산 다시 열기'</Text> : null}
              {tripDeleteBusy ? <View style={[styles.bBusyRow, bColumn, styles.bLeadLeft]} accessibilityLiveRegion="polite"><ActivityIndicator color={theme.accent} /><Text style={styles.bRowSmall}>여행 삭제 중…</Text></View> : null}
              {draftCount > 0 ? (
                <View style={[bColumn, styles.bTripDraftBand]}>
                  <InlineBand tone="warn" text={`저장 안 된 초안 ${draftCount}건, 정산에 빠져 있어요`}
                    action={<SmallAction label="보기" accessibilityLabel="초안 보기" floating={false} onPress={() => contentScroll.current?.scrollTo({ y: Math.max(0, tripDraftsY.current - HEADER_BAR_CONTENT_TOP), animated: true })} />} />
                </View>
              ) : null}
              {/* 261223_59c 구성안 2-1·2-3: 날 제목 → 하루 3장 → 한마디·쓴 사람 → 그날 모두 보기 … 날짜 모름 → 맨 끝 모두 보기. 사진이 없으면 하늘 2.2:1 + 안내 */}
              {tripPhotoList.length === 0 ? (
                <View style={styles.bTripPhotosTop}>
                  {twoColumn ? null : <SkyBand style={styles.bRowPhoto} />}
                  <Text style={[styles.bInkLine, bColumn, !twoColumn && styles.bTripSkyNote]}>첫 사진이 들어오면 이 하늘 자리에 걸려요</Text>
                </View>
              ) : null}
              {tripPhotoList.length > 0 ? (
                twoColumn ? (
                  <View style={bColumn}>
                    <TripPhotoDaysWide {...photoDayProps} thumbSize={tripThumbSize} selectedId={tripWidePhotoId ?? tripCover?.id}
                      onSelect={setTripWidePhotoId} onOpenPhoto={openTripPhoto} />
                  </View>
                ) : (
                  <TripPhotoDays {...photoDayProps} width={windowSize.width} onOpenPhoto={openTripPhoto} />
                )
              ) : null}
              {/* 사진 추가·대표·삭제·공유는 TripPhotos 그대로. 접혀 있어도 아래 버튼 줄 "사진"이 controlRef로 추가를 부른다. 모두 보기 = TripPhotos 안 전체 화면(261222_54b 규격 8-3) */}
              <View style={bColumn}>
                <TripPhotos
                  key={`${authUser?.id}:${group.id}:${trip.id}`}
                  controlRef={tripPhotosControl}
                  collapsed={!tripPhotosOpen}
                  inlineShare
                  onClose={() => { setTripPhotosOpen(false); setTripPhotoTarget(null); setTripPhotosFocus(null); }}
                  openPhotoId={tripPhotoTarget?.photoId ?? null}
                  notes={photoNotes}
                  accountId={authUser!.id}
                  groupId={group.id}
                  tripId={trip.id}
                  photos={trip.photos ?? []}
                  coverPhotoId={trip.coverPhotoId}
                  shared={Boolean(selectedGroupDbId || trip.syncRevision !== undefined || trip.photos?.some((photo) => photo.storageKey))}
                  onChange={saveTripPhotos}
                  onCoverPhotoChange={saveTripCoverPhoto}
                  onSharePhotos={handleTripPhotosAdded}
                  onRemovePhoto={handleTripPhotoRemoved}
                  dateRange={trip.dateRange}
                  photoNoteTrip={{ photoNotesSupported: trip.photoNotesSupported, canEditPhotoDates: trip.canEditPhotoDates }}
                  onSetPhotoDates={handleTripPhotoDates}
                  onKeepServerDates={keepServerPhotoDates}
                  focus={tripPhotosFocus ?? undefined}
                />
              </View>
              {draftCount > 0 ? (
                <View style={[styles.bSection, bColumn]} onLayout={(event) => { tripDraftsY.current = event.nativeEvent.layout.y; }}>
                  <Text style={styles.bSectionTitleLeft} accessibilityRole="header">공유 지출 초안 <Text style={styles.bSectionCount}>{draftCount}건</Text></Text>
                  {trip.expenseDrafts!.map((draft) => {
                    // 261222_51: 모임에 없는 사람이 든 초안은 이유를 쉬운 말로(저장 전 초안만 — 서버가 거절하는 경우)
                    const inactive = draft.submission ? [] : draftInactiveMembers(draft.expense, group.members, remoteMemberStatuses[group.id]);
                    const payerName = group.members.find(({ id }) => id === draft.expense.payerId)?.name ?? '알 수 없음';
                    const participantNames = group.members.filter(({ id }) => draft.expense.participantIds.includes(id)).map(({ name }) => name);
                    return (
                      <View key={draft.expense.id} style={styles.bListRow}>
                        <View style={styles.bListMain}>
                          <Text style={styles.bRowName}>{draft.expense.title}</Text>
                          <Text style={styles.bRowMeta}>{expenseSplitLine(payerName, participantNames, splitNames(draft.expense.participantIds))}</Text>
                          <Text style={[styles.bRowSmall, styles.bWarnText]}>{draft.submission ? '서버 반영 미확인' : draft.legacy ? '이전 기기 기록 · 공유 여부 미확인' : '미전송'} · 정산 합계 제외</Text>
                          {inactive.length ? <Text style={[styles.bRowSmall, styles.bDangerText]}>{draftInactiveMembersMessage(inactive.map(({ name }) => name))}</Text> : null}
                          <View style={styles.bInlineActions}>
                            {expenseDraftRowActions(draft, { busy: expenseDraftBusy, settled: Boolean(trip.settledAt) }).map((action) => (
                              <SmallAction key={action.key} label={action.label} floating={false} danger={action.key === 'delete'} disabled={action.disabled}
                                onPress={() => {
                                  if (action.key === 'review') startAddExpense(draft);
                                  else if (action.key === 'resend') void runExpenseDraftAction(draft, 'resend');
                                  else deleteExpenseDraft(draft);
                                }} />
                            ))}
                          </View>
                        </View>
                        {/* 규격 8-9: 초안 금액은 ink (정산 합계에 안 들어감) */}
                        <Text style={[styles.bRowAmount, styles.bInkText]}>{money(draft.expense.amount)}</Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}
              <View style={[styles.bSection, bColumn]} onLayout={(event) => { tripExpensesY.current = event.nativeEvent.layout.y; }}>
                {/* 261224_64: 목록 제목 아래 지출 추가는 없앰(6번 줄과 겹침). 구역 제목은 이 화면에서 모두 왼쪽 */}
                <Text style={styles.bSectionTitleLeft} accessibilityRole="header">지출 내역 <Text style={styles.bSectionCount}>{trip.expenses.length}건</Text></Text>
                {trip.expenses.length === 0 ? <Text style={[styles.bMetaCenter, styles.bTextLeft]}>아직 지출이 없어요</Text> : trip.expenses.map((expense) => {
                  const payerName = group.members.find((member) => member.id === expense.payerId)?.name ?? '알 수 없음';
                  const participantNames = group.members.filter((member) => expense.participantIds.includes(member.id)).map((member) => member.name);
                  return (
                    // 수정·삭제는 줄에서 빼고, 누르면 지출 상세 시트(규격 8-8)
                    <Pressable key={expense.id} onPress={() => setExpenseDetailId(expense.id)} style={({ pressed }) => [styles.bListRow, pressed && styles.bPressed]}
                      accessibilityRole="button" accessibilityLabel={`${expense.title}, ${money(expense.amount)}, 자세히 보기`}>
                      <View style={styles.bListMain}>
                        <Text style={styles.bRowName}>{expense.title}</Text>
                        <Text style={styles.bRowMeta}>{expenseSplitLine(payerName, participantNames, splitNames(expense.participantIds))}</Text>
                      </View>
                      <Text style={styles.bRowAmount}>{money(expense.amount)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {authUser && isAccountMember && remoteGroupSnapshotState === 'ready' && selectedGroupDbId && supabase ? (
                <View style={[styles.bSection, bColumn]}>
                  <Text style={styles.bSectionTitleLeft} accessibilityRole="header">활동 내역</Text>
                  {groupActivityUi?.key !== groupActivityKey || groupActivityUi.status === 'loading' ? (
                    <BSkeleton accessibilityLabel="활동 내역을 불러오고 있어요." />
                  ) : groupActivityUi.status === 'error' ? (
                    <InlineBand tone="danger" text="활동 내역을 불러오지 못했어요. 잠시 후 다시 시도해 주세요." action={<SmallAction label="다시 시도" floating={false} onPress={() => setGroupActivityReload((value) => value + 1)} />} />
                  ) : groupActivityUi.events.length === 0 ? (
                    <Text style={[styles.bMetaCenter, styles.bTextLeft]}>아직 표시할 활동 내역이 없어요.</Text>
                  ) : (
                    <>
                      {(activityExpanded ? groupActivityUi.events : groupActivityUi.events.slice(0, 5)).map((event) => {
                        const eventDate = new Date(event.occurredAt);
                        const occurredLabel = Number.isNaN(eventDate.getTime()) ? '' : eventDate.toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
                        const label = event.type === 'expense_added' && event.expense ? `${event.expense.title} ${money(event.expense.amountKrw)} 기록` : groupActivityLabels[event.type];
                        return (
                          <View key={event.id} style={styles.bActivityRow}>
                            <Text style={styles.bRowName} numberOfLines={2}>{label}</Text>
                            <Text style={styles.bRowSmall}>{event.actor?.displayName ?? '현재 멤버 정보 없음'} · {occurredLabel}</Text>
                          </View>
                        );
                      })}
                      {groupActivityUi.moreError ? <Text style={[styles.bSmallCenter, styles.bTextLeft, styles.bDangerText]}>이전 활동 내역을 불러오지 못했어요.</Text> : null}
                      {/* 처음 5개 → "더 보기"는 먼저 받은 것을 다 펼치고, 그다음부터 서버에서 더 불러온다(loadMoreGroupActivity 그대로) */}
                      {!activityExpanded && groupActivityUi.events.length > 5 ? (
                        <SmallAction label="더 보기" accessibilityLabel="활동 내역 더 보기" floating={false} onPress={() => setActivityExpanded(true)} />
                      ) : groupActivityUi.nextCursor ? (
                        groupActivityUi.loadingMore ? <BSkeleton accessibilityLabel="이전 활동 내역을 불러오는 중" /> : (
                          <SmallAction label={groupActivityUi.moreError ? '다시 시도' : '더 보기'} accessibilityLabel={groupActivityUi.moreError ? '이전 활동 내역 다시 시도' : '활동 내역 더 보기'}
                            floating={false} onPress={() => { setActivityExpanded(true); void loadMoreGroupActivity(); }} />
                        )
                      ) : null}
                    </>
                  )}
                </View>
              ) : null}
              {showSync ? (
                <View style={[styles.bSection, bColumn]} accessibilityLiveRegion="polite">
                  {tripSyncOutcomeTripKey === syncKey && tripSyncOutcome ? (
                    syncFailed
                      ? <InlineBand tone="danger" text={tripSyncOutcome === 'local-save-failed' ? '이 기기 저장 실패' : '서버가 변경을 거절함 · 이 기기에는 저장됨'} />
                      : <Text accessibilityLabel={tripSyncOutcomeCommandId ? '동기화 요청 결과' : '기기 저장 상태'} style={[styles.bSmallCenter, styles.bTextLeft]}>{tripSyncOutcome === 'applied' ? '서버 반영 확인됨' : '서버 반영 여부 불명확 · 이 기기에는 저장됨'}</Text>
                  ) : null}
                  <Text style={[styles.bSmallCenter, styles.bTextLeft]}>{(tripSyncMessageTripKey === syncKey ? tripSyncMessage : '') || (syncBusy ? '공유 여행 정보를 동기화하는 중…' : '모임 멤버의 지출·정산·사진과 연결됨')}</Text>
                  <SmallAction label="다시 동기화" floating={false} onPress={() => { void retryTripSync(); }} disabled={syncBusy} style={styles.bSmallActionLeft} />
                </View>
              ) : null}
              {/* 261222_45: 여행 삭제는 머리줄 ⋯ 시트(같은 조건일 때만 항목, 누르면 시트 닫고 requestDeleteTrip) */}
              {detailExpense ? (() => {
                const payerName = group.members.find((member) => member.id === detailExpense.payerId)?.name ?? '알 수 없음';
                const participantNames = group.members.filter((member) => detailExpense.participantIds.includes(member.id)).map((member) => member.name);
                return (
                  <ExpenseDetailSheet
                    visible
                    title={detailExpense.title}
                    amount={money(detailExpense.amount)}
                    rows={[
                      { label: '낸 사람', value: payerName },
                      { label: '나눈 사람', value: participantNames.join(', ') },
                      { label: '한 사람 몫', value: (perPersonLine(detailExpense.amount, detailExpense.participantIds.length) ?? '').replace(/^한 사람 /, '') },
                      { label: '기록한 사람', value: getExpenseCreatorName(detailExpense.createdByUserId, group.members, remoteMemberAccounts[group.id] ?? {}) },
                    ]}
                    note={remainderLine(detailExpense.amount, detailExpense.participantIds, group.members)}
                    // 261222_46: 정산 완료면 수정·삭제 숨김(startEditExpense·deleteExpense·서버의 막는 코드는 그대로)
                    canEdit={tripButtons?.showExpenseRowActions !== false}
                    lockedText="정산이 끝나 이 지출은 잠겼어요"
                    onEdit={() => startEditExpense(detailExpense)}
                    onDelete={() => deleteExpense(detailExpense)}
                    onClose={() => setExpenseDetailId(null)}
                  />
                );
              })() : null}
            </>
          );
        })()}

        {(screen === 'add-expense' || screen === 'edit-expense') && group && trip && (
          <View style={twoColumn ? { width: leftPaneWidth } : null}>
            {/* 261222_53 B안 규격 8-8: 판·영문 제목 없이 확정 시안 순서. 결제 문자 붙여넣기는 머리줄 오른쪽 "문자에서 읽기" */}
            {screen === 'add-expense' && eveningCheck?.stage === 'shown' && eveningCheck.tripId === trip.id ? (
              <EveningExpenseCheckBand dayNumber={expenseReminderDay(trip.dateRange, new Date())?.dayNumber ?? null} onDone={() => { setEveningCheck(null); setScreen('trip'); }} />
            ) : null}
            {screen === 'add-expense' ? (
              <PaymentPasteSheet
                visible={paymentPasteOpen}
                currentAmount={Number(expenseAmount) || 0}
                onClose={() => setPaymentPasteOpen(false)}
                onApply={(amount) => {
                  setPaymentPasteOpen(false);
                  setExpenseAmount(String(amount));
                  setExpenseAmountFromMessage(String(amount));
                  setTimeout(() => expenseTitleInput.current?.focus(), 300);
                }}
                onManualEntry={() => {
                  setPaymentPasteOpen(false);
                  setTimeout(() => expenseAmountInput.current?.focus(), 300);
                }}
              />
            ) : null}
            <View style={[styles.bCol, twoColumn && styles.bColLeftPane]}>
              <TextInput
                ref={expenseTitleInput}
                value={expenseTitle}
                onChangeText={setExpenseTitle}
                placeholder="무엇에 썼나요"
                placeholderTextColor={theme.placeholder} selectionColor={theme.focusEdge} cursorColor={theme.focusEdge} keyboardAppearance={theme.keyboardAppearance}
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
                onFocus={() => setExpenseTitleFocused(true)}
                onBlur={() => setExpenseTitleFocused(false)}
                style={[styles.bWhatInput, expenseFit && styles.bWhatFit, inputFont, expenseTitleFocused && styles.bWhatInputFocused]}
                accessibilityLabel="무엇을 결제했나요?"
              />
            </View>
            {/* 자주 쓰는 내역: 알약 한 줄 가로 스크롤(높이 44, meta) */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.bChipScroll, expenseFit && styles.bChipScrollFit]} accessibilityLabel="자주 쓰는 내역">
              {commonExpenseTitles.map((title) => (
                <Pill key={title} label={title} meta height={expenseFit ? FORM.fitChipHeight : FORM.chipHeight} selected={expenseTitle === title} onPress={() => setExpenseTitle(title)} />
              ))}
            </ScrollView>
            {twoColumn ? null : expenseAmountHead}
            <View style={[styles.bCol, twoColumn && styles.bColLeftPane]}>
              <Text style={[styles.bPickLabel, expenseFit && styles.bPickLabelFit]}>낸 사람</Text>
              <View style={[styles.bPillWrap, twoColumn && styles.bPillWrapNarrow]} accessibilityRole="radiogroup">
                {expenseMemberChoices.payers.map((member) => (
                  <Pill key={member.id} label={member.name} narrow={twoColumn} height={expenseFit ? FORM.fitPillHeight : undefined} selected={payerId === member.id} onPress={() => { Keyboard.dismiss(); setPayerId(member.id); }} />
                ))}
              </View>
              <Text style={[styles.bPickLabel, expenseFit && styles.bPickLabelFit]}>나눌 사람</Text>
              <View style={[styles.bPillWrap, twoColumn && styles.bPillWrapNarrow]}>
                {expenseMemberChoices.participants.map((member) => (
                  <Pill key={member.id} label={member.name} multi narrow={twoColumn} height={expenseFit ? FORM.fitPillHeight : undefined} selected={participantIds.includes(member.id)} onPress={() => { Keyboard.dismiss(); toggleParticipant(member.id); }} />
                ))}
              </View>
              {expenseInactiveSelected.length ? (
                <Text style={[styles.bSmallCenter, styles.bDangerText]}>{draftInactiveMembersMessage(expenseInactiveSelected.map(({ name }) => name))}</Text>
              ) : null}
              {/* 261223_55 (점검 2): 안내는 짧게, 남는 돈 설명은 나누어떨어지지 않을 때만(계산은 그대로 calculateExpenseShares) */}
              <Text style={[styles.bSmallCenter, expenseFit && styles.bHintFit]}>{['똑같이 나눠요', Number(expenseAmount) > 0 ? remainderLine(Number(expenseAmount), participantIds, group.members) : null].filter(Boolean).join('\n')}</Text>
            </View>
            {twoColumn ? null : expenseKeypad}
            {/* 저장 버튼은 아래 버튼 줄(chrome) 안 — expenseBarAction */}
          </View>
        )}

        {screen === 'settlement' && group && trip && (() => {
          // 261222_53 B안 규격 8-10: 대표 사진 2.2:1(없으면 하늘) → 내 금액 → 송금 목록 → 안내 → 멤버별 정산 표. 계산·조건은 그대로
          // Historical expense references and rounding both use the full saved roster.
          const balances = calculateBalances(group.members, trip.expenses);
          const localTransfers = calculateMinimumTransfers(group.members, balances);
          const serverTransfers = settlementRequest?.transfers ?? null;
          const serverPlanMatches = !serverTransfers || (serverTransfers.length === localTransfers.length && serverTransfers.every((transfer, index) => {
            const localTransfer = localTransfers[index];
            return localTransfer?.fromMemberId === transfer.fromMemberId && localTransfer.toMemberId === transfer.toMemberId && localTransfer.amount === transfer.amount;
          }));
          const transfers = serverTransfers ?? localTransfers;
          // "나" 표시용(계산 아님): 기존 currentMemberIdForTrip로 찾고, 못 찾으면 "여행 총 지출"
          const myMemberId = authUser ? currentMemberIdForTrip(group.id, remoteMemberAccounts, authUser.id) : undefined;
          const me = myMemberId ? group.members.find((member) => member.id === myMemberId) : undefined;
          const sending = me ? transfers.reduce((sum, item) => sum + (item.fromMemberId === me.id ? item.amount : 0), 0) : 0;
          const receiving = me ? transfers.reduce((sum, item) => sum + (item.toMemberId === me.id ? item.amount : 0), 0) : 0;
          const confirmedCount = settlementRequest ? settlementRequest.transfers.filter((item) => item.completedAt).length : 0;
          // 261224_65 M1: 지출에 한 번도 안 나온 대기·나간 사람 0원 줄은 표에서만 뺀다(계산은 그대로)
          const tableIds = settlementTableMemberIds(group.members, displayActiveMemberIds(group.members, remoteMemberStatuses[group.id], Boolean(authUser)), trip.expenses);
          const table = memberPaidUsed(group.members, trip.expenses).filter((row) => tableIds.has(row.id));
          const signed = (value: number) => (value > 0 ? `+${money(value)}` : value < 0 ? `−${money(-value)}` : money(0));
          return (
            <>
              <PhotoOrSky uri={tripCover?.uri} style={{ height: photoTopHeight }} />
              <View style={[bColumn, styles.bLeadAfterPhoto]}>
                {trip.settledAt ? (
                  <>
                    <Text style={[styles.bMetaCenter, styles.bSuccessText]} accessibilityRole="header">{settledOnLine(trip.settledAt)}</Text>
                    <Text style={styles.bAmountL} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={AMOUNT_MIN_SIZE / typeStyle('amountL', theme.isDark).fontSize}>{money(tripTotal)}</Text>
                  </>
                ) : !me ? (
                  <>
                    <Text style={styles.bMetaCenter} accessibilityRole="header">여행 총 지출</Text>
                    <Text style={styles.bAmountL} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={AMOUNT_MIN_SIZE / typeStyle('amountL', theme.isDark).fontSize}>{money(tripTotal)}</Text>
                  </>
                ) : sending === 0 && receiving === 0 ? (
                  <Text style={styles.bTitle} accessibilityRole="header">주고받을 돈이 없어요</Text>
                ) : (
                  <>
                    <Text style={styles.bMetaCenter} accessibilityRole="header">{me.name} 님이 {receiving > sending ? '받을 돈' : '보낼 돈'}</Text>
                    <Text style={styles.bAmountL} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={AMOUNT_MIN_SIZE / typeStyle('amountL', theme.isDark).fontSize}>{money(receiving > sending ? receiving : sending)}</Text>
                    {sending > 0 && receiving > 0 ? <Text style={styles.bMetaCenter}>{money(sending)} 보내고 {money(receiving)} 받아요</Text> : null}
                  </>
                )}
              </View>
              <View style={[bColumn, styles.bRoll]}>
                {transfers.map((transfer, index) => {
                  const from = group.members.find((member) => member.id === transfer.fromMemberId);
                  const to = group.members.find((member) => member.id === transfer.toMemberId);
                  const transferState = serverTransfers?.[index];
                  const currentMemberId = authUser?.id
                    ? Object.entries(remoteMemberAccounts[group.id] ?? {}).find(([, userId]) => userId === authUser.id)?.[0]
                    : undefined;
                  const canConfirmTransfer = currentMemberId === transfer.fromMemberId && serverPlanMatches;
                  const mineRole = !me ? null : transfer.fromMemberId === me.id ? 'send' : transfer.toMemberId === me.id ? 'receive' : null;
                  const done = Boolean(transferState?.completedAt);
                  return (
                    <View key={`${transfer.fromMemberId}-${transfer.toMemberId}-${index}`} style={styles.bRollItem}>
                      <View
                        style={styles.bRollRow}
                        accessible
                        accessibilityLabel={`${mineRole === 'send' ? '내가 보낼 돈, ' : mineRole === 'receive' ? '내가 받을 돈, ' : ''}${from?.name}님이 ${to?.name}님에게 ${money(transfer.amount)}${settlementRequest ? (done ? ', 보냈어요' : ', 보내기 전') : ''}`}
                      >
                        <Text style={[styles.bRollText, mineRole && styles.bAccentText]} numberOfLines={2}>{withSubject(from?.name ?? '')} {to?.name}에게</Text>
                        <Text style={[styles.bRollAmount, mineRole && styles.bAccentText]}>{money(transfer.amount)}</Text>
                      </View>
                      {settlementRequest ? (
                        done ? <Text style={[styles.bRollState, styles.bSuccessText]}>✓ 보냈어요</Text>
                          : canConfirmTransfer ? (
                            <SmallAction label="송금 완료" accent floating={false} accessibilityLabel={`${index + 1}번 송금 완료`}
                              disabled={settlementRequestBusy || settlementRequestLoadFailed || Boolean(trip.settledAt)}
                              onPress={() => { void confirmSettlementTransfer(index); }} style={styles.bRollAction} />
                          ) : <Text style={styles.bRollState}>보내기 전</Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
              <View style={[bColumn, styles.bNotes]}>
                {settlementRequest && !serverPlanMatches ? (
                  <InlineBand tone="warn" text="서버에 요청된 송금 계획이 현재 기기의 정산 결과와 다릅니다. 최신 여행 정보를 동기화한 뒤 확인해 주세요." />
                ) : null}
                {settlementRequest && !trip.settledAt ? <Text style={styles.bMetaCenter}>{transferProgressLine(confirmedCount, settlementRequest.transfers.length)}</Text> : null}
                {settlementRequestLoading ? <Text style={styles.bSmallCenter}>서버 정산 요청을 불러오는 중입니다.</Text> : null}
                {settlementRequestLoadFailed ? <InlineBand tone="danger" text="서버 정산 요청을 확인하지 못했습니다. 잠시 후 자동으로 다시 확인합니다." /> : null}
                {trip.settledAt
                  ? <Text style={styles.bMetaCenter}>지출을 수정하려면 정산을 다시 열어 주세요.</Text>
                  : transfers.length > 0
                    ? <Text style={styles.bMetaCenter}>{settlementNoteLine(transfers.length, trip.name, tripTotal)}</Text>
                    // 261223_55 (기능 점검 낮음 2): 0건 안내 되살림(예전 문구 그대로)
                    : <Text style={styles.bMetaCenter}>서로 주고받을 금액이 없습니다.</Text>}
                {/* 261223_56: 주고받을 돈이 없으면 송금 안내를 뺀다 */}
                {trip.settledAt || transfers.length === 0 ? null : <Text style={styles.bSmallCenter}>송금을 모두 마친 뒤 정산 완료로 표시해 주세요.</Text>}
              </View>
              <View style={bColumn}>
                <Pressable onPress={() => setMemberTableOpen((open) => !open)} style={({ pressed }) => [styles.bExpandRow, pressed && styles.bPressed]}
                  accessibilityRole="button" accessibilityState={{ expanded: memberTableOpen }} accessibilityLabel="멤버별 정산">
                  <Text style={styles.bRowName}>멤버별 정산</Text>
                  <Text style={styles.bRowMeta}>{memberTableOpen ? '접기' : '펼치기'}</Text>
                </Pressable>
                {memberTableOpen ? (
                  <View accessibilityRole="list">
                    <View style={styles.bTableRow}>
                      <Text style={[styles.bTableName, styles.bTableHead]}>이름</Text>
                      <Text style={[styles.bTableCell, styles.bTableHead]}>낸 돈</Text>
                      <Text style={[styles.bTableCell, styles.bTableHead]}>쓴 돈</Text>
                      <Text style={[styles.bTableCell, styles.bTableHead]}>차이</Text>
                    </View>
                    {table.map((row) => (
                      <View key={row.id} style={styles.bTableRow} accessible
                        accessibilityLabel={`${row.name}, 낸 돈 ${money(row.paid)}, 쓴 돈 ${money(row.used)}, ${row.diff > 0 ? `받을 돈 ${money(row.diff)}` : row.diff < 0 ? `보낼 돈 ${money(-row.diff)}` : '주고받을 돈 없음'}`}>
                        <Text style={styles.bTableName} numberOfLines={1}>{row.name}</Text>
                        <Text style={styles.bTableCell}>{money(row.paid)}</Text>
                        <Text style={styles.bTableCell}>{money(row.used)}</Text>
                        <Text style={styles.bTableCell}>{signed(row.diff)}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
              {/* 송금 요청 보내기 · 정산 완료 처리 / 다시 열기 버튼은 아래 버튼 줄(chrome) 안 — settlementBarAction */}
            </>
          );
        })()}
      </ScrollView>
      </View>
      {/* 261222_53: 펼친 지출 입력의 오른쪽 고정 칸(금액 → 한 사람 몫 → 숫자판, 아래로 붙임). 저장 버튼 줄은 그 아래 */}
      {twoColumn && isExpenseScreen ? (
        <View style={[styles.bRightPane, { left: leftPaneWidth, top: HEADER_BAR_CONTENT_TOP, bottom: bottomBarHeight }]}>
          {expenseAmountHead}
          {expenseKeypad}
        </View>
      ) : null}
      {/* 머리줄 H3 (v4d §11-2): 폭 전체 판 없음. 사진 위에서 시작하는 화면은 사진이 지나간 뒤 띠가 나타난다(규격 4-5) */}
      {headerOnPhoto ? (
        <View pointerEvents="none" style={[styles.bHeaderShade, { top: -HEADER_STATUS_TOP, height: topShadeHeight(HEADER_STATUS_TOP) }]}><TopShade statusTop={HEADER_STATUS_TOP} /></View>
      ) : null}
      {/* 사진·하늘 위에서는 상태바 글자도 밝게(머리줄과 같음). 사진이 지나가면 루트 상태바(테마)로 돌아간다 */}
      <StatusBarPhotoSync under={headerOnPhoto ? 'full' : twoColumn && (screen === 'home' || screen === 'trip') ? 'left' : 'none'} />
      {groupsTwoColumn && screen === 'group' ? (
        <>
          {/* 60b-3: 펼친 모임은 띠를 좌우로 나눈다(왼쪽 목록·오른쪽 상세가 따로 스크롤) */}
          <GlassHeaderBand scrollY={groupsPaneBand.scrollY} topInset={HEADER_STATUS_TOP} left={0} width={groupsPaneWidth} />
          <GlassHeaderBand scrollY={headerBand.scrollY} topInset={HEADER_STATUS_TOP} fadeStart={photoFadeStart} left={groupsPaneWidth} />
        </>
      ) : (
        <GlassHeaderBand scrollY={headerBand.scrollY} topInset={HEADER_STATUS_TOP} fadeStart={photoFadeStart} left={twoColumn && (screen === 'home' || screen === 'trip') ? leftPaneWidth : 0} />
      )}
      <ThemeOverride theme={headerOnPhoto ? photoChromeTheme(theme) : theme}>
      <WithAppStyles render={(hs) => (
      <View style={[hs.headerBar, (isPrimaryTab || groupsTwoColumn) && hs.headerBarPrimary, wideInset > 0 && !bScreen && { left: wideInset, right: wideInset }]}>
            {isPrimaryTab || groupsTwoColumn ? (
              <>
                {screen === 'home' || !headerContext || bScreen ? (
                  // 펼친 홈: 로고는 왼쪽 사진 위 → 사진 글자색
                  <ThemeOverride theme={twoColumn && screen === 'home' ? photoChromeTheme(theme) : headerOnPhoto ? photoChromeTheme(theme) : theme}>
                    <BrandLogo editorial />
                  </ThemeOverride>
                ) : (
                  // v4d §11-5: 홈 외 메인 탭은 로고 자리에 떠 있는 제목 알약(누를 수 없음, 화면 읽기용 header)
                  <GlassPill style={[hs.headerTitlePill, hs.headerTitlePillPrimary]}>
                    <Text style={hs.headerBarTitle} numberOfLines={1} ellipsizeMode="tail" accessibilityRole="header" maxFontSizeMultiplier={1.3}>{headerContext}</Text>
                  </GlassPill>
                )}
                {/* 261224_63 규격 8-7-1: 펼친 모임엔 뒤로 버튼이 없으므로, 이어진 흐름의 새 모임 상세에서만 휴대폰 뒤로 → 시작한 탭 */}
                {groupsTwoColumn && screen === 'group' && newGroupFlow.current?.stage === 'group' ? <AndroidBackHandler onBack={goBack} /> : null}
                <View style={hs.headerActions}>
                  {/* B안 규격 4-5: 종·내 계정은 바탕 없는 44 버튼. 화면 동작(⋯)은 접음과 같은 목록(headerButtons) */}
                  {headerPlan.trailing.map((id) => renderHeaderButton(id, hs))}
                </View>
              </>
            ) : (
              <>
                <ThemeOverride theme={(twoColumn && screen === 'trip') || headerOnPhoto ? photoChromeTheme(theme) : theme}>
                  <ScreenBackButton bare onPress={goBack} disabled={(screen === 'edit-group' && groupEditSaving) || (screen === 'edit-trip' && tripSaving)} />
                </ThemeOverride>
                {/* B안 규격 4-5: 5화면은 가운데 글자 없음(제목은 본문 title) */}
                {headerContext && !bScreen ? (
                  <GlassPill style={hs.headerTitlePill}>
                    <Text style={hs.headerBarTitle} numberOfLines={1} ellipsizeMode="tail" accessibilityRole="header" maxFontSizeMultiplier={1.3}>{headerContext}</Text>
                  </GlassPill>
                ) : null}
                {/* 261224_64 규격 4-5·6: 여행 상세 따라오는 버튼 = 뒤로 / 여행 이름 / 작은 채운 버튼 / ⋯. 보이지 않는 동안은 누를 수도 읽을 수도 없음.
                    펼친 화면은 왼쪽이 사진이라 이름 없이 버튼만 */}
                {screen === 'trip' && group && trip && tripButtons ? (
                  <Animated.View
                    pointerEvents={tripFollowShown ? 'box-none' : 'none'}
                    accessibilityElementsHidden={!tripFollowShown}
                    importantForAccessibility={tripFollowShown ? 'auto' : 'no-hide-descendants'}
                    style={[hs.headerFollow, { opacity: tripFollowOpacity }]}
                  >
                    {!twoColumn && windowSize.width > TAB.followNameMinWidth && !isLargeFontScale(windowSize.fontScale)
                      ? <Text style={hs.headerFollowName} numberOfLines={1} accessible={false} importantForAccessibility="no">{trip.name}</Text>
                      : <View style={hs.headerFlexSpacer} />}
                    {renderTripPrimary(tripButtons.primary, true)}
                  </Animated.View>
                ) : <View style={hs.headerFlexSpacer} />}
                {/* 오른쪽 = [문자에서 읽기][⋯][내 정보] (headerButtons). B안 규격 4-5: 2단계 화면 머리줄 = 뒤로 / ⋯ 만 */}
                {headerPlan.trailing.map((id) => renderHeaderButton(id, hs))}
                {/* 60b-4: 빈 칸은 옛 유리 머리줄의 가운데 제목 균형용 → B안 화면(가운데 글자 없음)에서는 그리지 않아 ⋯가 오른쪽 끝에 온다 */}
                {headerPlan.trailing.includes('account') || screen === 'add-expense' || bScreen ? null : <View style={hs.floatingHeaderSpacer} />}
              </>
            )}
      </View>
      )} />
      </ThemeOverride>
      {twoColumn && (screen === 'home' || screen === 'trip') ? (
        <BottomFade style={{ left: leftPaneWidth, bottom: bottomBarAction ? bottomBarHeight : shouldShowBottomNavigation ? tabBarHeight : 0 }} />
      ) : null}
      {bottomBarAction ? (
        <View
          style={[styles.bottomActionBar, { paddingBottom: barSafeExtra }, twoColumn ? { left: leftPaneWidth } : wideInset > 0 && !bScreen && { left: wideInset, right: wideInset }]}
          onLayout={(event) => {
            const height = Math.round(event.nativeEvent.layout.height);
            if (height !== bottomBarHeight) setBottomBarHeight(height);
          }}
        >
          {bottomBarAction}
        </View>
      ) : null}
      {/* 261222_54a 규격 8-6: 초대 링크 입력 시트(시트 안 긴 버튼 = 주 버튼, groupsListActions 조건 그대로) */}
      <BSheet
        visible={invitationPasteDraft !== null && (screen === 'groups' || screen === 'group')}
        title="초대 링크 입력"
        onClose={() => setInvitationPasteDraft(null)}
        footer={<PrimaryAction label="초대 확인" onPress={submitPastedInvitation} disabled={!invitationPasteDraft?.trim()} />}
      >
        <Field flat label="초대 링크" value={invitationPasteDraft ?? ''} onChangeText={setInvitationPasteDraft} placeholder="받은 초대 링크 붙여넣기" autoCapitalize="none" onSubmitEditing={submitPastedInvitation} />
      </BSheet>
      {/* 261222_54a 규격 8-7 초대: 시트(초대할 멤버 이름 → 7일 안내 → 링크 발급 및 공유) */}
      <BSheet
        visible={screen === 'group' && Boolean(group && groupButtons?.primary === 'issueInvite' && invitationIssueDraft?.groupId === group.id)}
        title="초대 링크"
        onClose={() => setInvitationIssueDraft(null)}
        closeDisabled={invitationIssuing}
        footer={<PrimaryAction label={invitationIssuing ? '링크 준비 중…' : '링크 발급 및 공유'} icon="share" onPress={() => { void shareInvitationLink(); }}
          busy={invitationIssuing} disabled={!invitationIssueDraft?.name.trim()} />}
      >
        <Field flat label="초대할 멤버 이름" value={invitationIssueDraft?.name ?? ''}
          onChangeText={(name) => { if (group) setInvitationIssueDraft({ groupId: group.id, name }); }}
          placeholder="새 멤버의 이름" editable={!invitationIssuing} onSubmitEditing={() => { void shareInvitationLink(); }} />
        <Text style={styles.bSmallCenter}>링크는 7일 동안 한 번 사용할 수 있어요. 링크 초대가 수락되기 전에 같은 이름으로 다시 발급하면 이전 링크는 사용할 수 없어요.</Text>
      </BSheet>
      <MoreSheet visible={moreSheetOpen && moreSheetItems.length > 0} items={moreSheetItems} onClose={() => setMoreSheetOpen(false)} />
      <GroupPickSheet
        visible={homeGroupPickOpen && (screen === 'home' || screen === 'trips')}
        rows={groups.map((item) => ({ id: item.id, name: item.name, line: groupStatsLine(item, ' · '), faces: memberCountKnown ? facePeopleOf(item) : undefined }))}
        onPick={pickGroupForTrip}
        onCreateGroup={pickNewGroupForTrip}
        onClose={() => setHomeGroupPickOpen(false)}
      />
      {shouldShowBottomNavigation ? (
        <View style={[styles.bottomNavigation, { height: tabBarHeight, paddingBottom: navGap }]}>
          {/* B안 규격 §6: 바탕은 폭 전체, 다섯 칸은 가운데 최대 520 */}
          <View style={styles.bottomNavigationRow} accessibilityRole="tablist">
          {primaryTabs.map((tab) => {
            // 261224_64 규격 8-7-1: 칸 강조는 지금 보이는 화면 기준(탭 첫 화면이면 그 탭, 모임 상세면 모임). 그 밖은 마지막으로 누른 탭
            const shownTab: PrimaryTab = primaryTabs.some(({ id }) => id === screen) ? screen as PrimaryTab : screen === 'group' ? 'groups' : activeTab;
            const selected = shownTab === tab.id;
            // 지도 탭은 개발 전까지 보이되 이동하지 않는다 (ENABLE_MAP_TAB). 누르면 토스트, 접근성 상태는 disabled
            const tabDisabled = tab.id === 'map' && !ENABLE_MAP_TAB;
            const showCapsule = selected && !tabDisabled;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  if (tabDisabled) {
                    setToastMessage('지도는 준비 중이에요');
                    return;
                  }
                  openTab(tab.id);
                }}
                style={styles.tabItem}
                accessibilityRole="tab"
                accessibilityLabel={tabDisabled ? `${tab.label}, 준비 중` : tab.label}
                accessibilityState={tabDisabled ? { selected: false, disabled: true } : { selected }}
              >
                <View style={[styles.tabIconWrap, tabDisabled && styles.tabIconDisabled]}>
                  <NavigationIcon tab={tab.id} active={showCapsule} />
                  {tab.id === 'friends' && (socialData?.requests ?? []).some((request) => request.direction === 'incoming') ? <View style={styles.navFriendBadge} /> : null}
                </View>
                <Text
                  style={[styles.tabLabel, showCapsule && styles.activeTabLabel, tabDisabled && styles.tabLabelDisabled]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
          </View>
        </View>
      ) : null}
      <ExpenseReminderPromptSheet
        visible={expenseReminderPromptOpen}
        hour={expenseReminderSettings.hour}
        onAccept={() => { void acceptExpenseReminderPrompt(); }}
        onLater={laterExpenseReminderPrompt}
      />
      {toastMessage ? (
        <Toast
          key={toastMessage}
          message={toastMessage}
          onHide={() => setToastMessage(null)}
          style={{ bottom: toastBottom }}
        />
      ) : null}
      </View>
    </SafeAreaView>
  );
}

const AUTH_STAGE_LABELS: Record<AuthDiagnostic['stage'], string> = {
  url: '로그인 주소 준비',
  browser: '브라우저 복귀 대기',
  exchange: '인증 코드 교환',
  profile: '프로필 조회',
};
const AUTH_STATUS_LABELS: Record<AuthDiagnostic['status'], string> = {
  pending: '진행 중',
  success: '완료',
  cancelled: '취소',
  failed: '실패',
  timeout: '시간 초과',
};
const AUTH_BROWSER_RESULT_LABELS: Record<NonNullable<AuthDiagnostic['browserResult']>, string> = {
  success: '복귀 응답',
  cancel: '취소',
  dismiss: '닫힘',
  opened: '열림',
  locked: '사용 중',
  other: '기타',
};

function AuthDiagnosticDetails({ diagnostic }: { diagnostic: AuthDiagnostic }) {
  const styles = useAppStyles();
  const { stage, status, startedAt, elapsedMs, browserResult, callbackSource } = diagnostic;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (status !== 'pending') return;
    const interval = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, [status, startedAt]);
  const elapsedSeconds = Math.floor((status === 'pending' ? Math.max(elapsedMs, now - startedAt) : elapsedMs) / 1_000);
  const showReturn = stage === 'browser' || stage === 'exchange' || browserResult !== null || callbackSource !== null;
  const browserLabel = browserResult ? AUTH_BROWSER_RESULT_LABELS[browserResult] : '미수신';
  const callbackLabel = callbackSource === 'browser' ? '수신 (브라우저)' : callbackSource === 'linking' ? '수신 (앱 링크)' : '미수신';
  return (
    // 261222_54c 규격 8-15: 로그인 진행 상세는 small muted (상자 없음)
    <View style={styles.bAuthDiagBody}>
      <Text style={styles.bSmallCenterTight} accessibilityLiveRegion="polite">{AUTH_STAGE_LABELS[stage]} · {AUTH_STATUS_LABELS[status]}</Text>
      <Text style={styles.bSmallCenterTight}>{elapsedSeconds}초 경과</Text>
      {showReturn ? <Text style={styles.bSmallCenterTight}>브라우저 결과 {browserLabel} · 복귀 링크 {callbackLabel}</Text> : null}
    </View>
  );
}

// 화면에 뒤로 버튼이 없을 때 휴대폰 뒤로만 받는다(ScreenBackButton과 같은 처리)
function AndroidBackHandler({ onBack }: { onBack: () => void }) {
  const back = useEffectEvent(onBack);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => subscription.remove();
  }, []);
  return null;
}

// bare = 떠 있는 머리줄의 유리 원(GlassButton 보조 원). Android 뒤로 키 처리는 두 모양 모두 같다
function ScreenBackButton({ onPress, disabled = false, bare = false }: { onPress: () => void; disabled?: boolean; bare?: boolean }) {
  const styles = useAppStyles();
  const goBack = useEffectEvent(onPress);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  if (bare) {
    // 261223_55 (점검 1-7): 머리줄 뒤로도 사진·비밀번호 화면과 같은 44 아이콘 버튼(아이콘 24, 선 1.5). 머리줄 좌우 16 → 버튼 왼쪽 12
    return <View style={styles.backButtonBare}><BIconButton icon="back" label="뒤로" onPress={onPress} disabled={disabled} /></View>;
  }
  // 261222_54c B안 규격 4-1: 로그인·비밀번호 찾기의 왼쪽 위 뒤로 = 44 아이콘 버튼(바탕 없음)
  return <BIconButton icon="back" label="뒤로" onPress={onPress} disabled={disabled} />;
}

// 로고 마크 = L1 접힌 지도 1장 (이미지 v3, 세 테마 공용)
const brandMark = require('./assets/brand/brand-mark.png');
// 261222_54c B안 규격 8-15: 로그인 사진(CC0, assets/login/LICENSE.txt). 시안과 같이 테마마다 색을 고친 사본
const LOGIN_PHOTOS: Record<ThemeId, ImageSourcePropType> = {
  day: require('./assets/login/pinksea-day.jpg'),
  dusk: require('./assets/login/pinksea-dusk.jpg'),
  night: require('./assets/login/pinksea-night.jpg'),
};

function BrandMark({ style }: { style: StyleProp<ImageStyle> }) {
  return <Image source={brandMark} style={style} resizeMode="contain" />;
}

// 261224_62 규격 4-5: brand-mark.png 바깥 여백(1024 중 31)을 덜어 1.064배로 키우고 모서리(크기×0.2375)로 잘라 냄 + 안쪽 1px 흰 선 28%
const BRAND_EMBLEM_SCALE = 1.064;
const BRAND_EMBLEM_RIM = 'rgba(255,255,255,0.28)'; // 사진·밤 바탕 위 고정색(세 테마 같음)
function BrandEmblem({ size }: { size: number }) {
  const radius = size * 0.2375;
  const inner = size * BRAND_EMBLEM_SCALE;
  const offset = (size - inner) / 2;
  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Image source={brandMark} style={{ position: 'absolute', width: inner, height: inner, left: offset, top: offset }} resizeMode="contain" />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: BRAND_EMBLEM_RIM }]} />
    </View>
  );
}

/** 261222_53: 머리줄을 사진 위 글자색(photoChromeTheme)으로 다시 그릴 때, App 바깥 스타일 대신 지금 테마의 스타일을 쓴다 */
type AppStyles = ReturnType<typeof useAppStyles>;
function WithAppStyles({ render }: { render: (styles: AppStyles) => ReactNode }) {
  const styles = useAppStyles();
  return <>{render(styles)}</>;
}

function BrandLogo({ editorial = false }: { editorial?: boolean }) {
  const styles = useAppStyles();
  if (editorial) {
    return (
      // B안 규격 4-5 (261224_62): 로고 = 그림 32 + 7 + 글자 20/28 500 "모여Go". 묶어서 한 번만 읽음
      <View style={styles.editorialBrandLockup} accessible accessibilityLabel="모여Go" accessibilityRole="header">
        <BrandEmblem size={32} />
        <Text style={styles.editorialBrand} maxFontSizeMultiplier={1.2} numberOfLines={1}>모여Go</Text>
      </View>
    );
  }
  return (
    <View style={styles.brandLockup} accessibilityLabel="모여Go 여행 기록">
      <BrandMark style={styles.brandMarkImage} />
      <View>
        <Text style={styles.headerBrand}><Text>모여</Text><Text style={styles.wordmarkAccent}>Go</Text></Text>
        <Text style={styles.brandTagline}>TRAVEL TOGETHER</Text>
      </View>
    </View>
  );
}

function NavigationIcon({ tab, active }: { tab: PrimaryTab; active: boolean }) {
  const styles = useAppStyles();
  return <Image source={navigationIconSources[tab]} style={[styles.navIcon, active && styles.activeNavIcon]} resizeMode="contain" accessible={false} />;
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  inputRef,
  returnKeyType = 'done',
  onSubmitEditing,
  onFocus,
  inputAccessoryViewID,
  accessoryLabel = '완료',
  onAccessoryPress,
  secureTextEntry = false,
  trailingActionLabel,
  onTrailingActionPress,
  autoCapitalize = 'sentences',
  editable = true,
  error,
  autoComplete,
  textContentType,
  inputStyle,
  maxLength,
  flat = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'number-pad' | 'email-address';
  inputRef?: React.Ref<TextInputInstance>;
  returnKeyType?: 'default' | 'done' | 'next' | 'send' | 'search';
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  inputAccessoryViewID?: string;
  accessoryLabel?: string;
  onAccessoryPress?: () => void;
  secureTextEntry?: boolean;
  trailingActionLabel?: string;
  onTrailingActionPress?: () => void;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  editable?: boolean;
  /** 입력칸 아래 오류 문구. 테두리 2px + "!" 표시 (색만으로 구분하지 않음) */
  error?: string;
  autoComplete?: React.ComponentProps<typeof TextInput>['autoComplete'];
  textContentType?: React.ComponentProps<typeof TextInput>['textContentType'];
  inputStyle?: StyleProp<TextStyle>;
  maxLength?: number;
  /** 261222_54a B안 규격 4-2: 상자 없음, 이름 small muted, 글자 body, 아래 선 1px fieldEdge(입력 중 2px accent, 오류 2px danger) */
  flat?: boolean;
}) {
  const styles = useAppStyles();
  const { theme } = useTheme();
  // B안 규격 4-2 (261222_53): 입력칸 글자도 본문 글꼴(IBM Plex Sans KR)
  const inputFont = useInputFont();
  const [focused, setFocused] = useState(false);
  return (
    <View style={flat ? styles.bField : styles.field}>
      <Text style={flat ? styles.bFieldLabel : styles.fieldLabel}>{label}</Text>
      <GlassSurface kind="field" style={flat
        ? [styles.bFieldShell, focused && styles.bFieldFocused, error ? styles.bFieldError : null, trailingActionLabel ? styles.inputWithAction : null]
        : [styles.inputShell, focused && styles.inputFocused, error ? styles.inputError : null, trailingActionLabel ? styles.inputWithAction : null]}>
        <TextInput
          ref={inputRef}
          value={value}
          editable={editable}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.placeholder} selectionColor={theme.focusEdge} cursorColor={theme.focusEdge} keyboardAppearance={theme.keyboardAppearance}
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing ?? Keyboard.dismiss}
          inputAccessoryViewID={inputAccessoryViewID}
          onFocus={() => { setFocused(true); onFocus?.(); }}
          onBlur={() => setFocused(false)}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          autoComplete={autoComplete}
          textContentType={textContentType}
          maxLength={maxLength}
          style={[flat ? styles.bFieldInput : styles.input, inputFont, multiline && (flat ? styles.bFieldMulti : styles.multilineInput), trailingActionLabel && styles.inputWithActionInput, inputStyle]}
          accessibilityLabel={label}
          accessibilityHint={error}
        />
        {trailingActionLabel ? (
          <Pressable
            onPress={onTrailingActionPress}
            style={styles.inputTrailingAction}
            accessibilityRole="button"
            accessibilityLabel={trailingActionLabel === '보기' ? '비밀번호 표시' : '비밀번호 숨기기'}
            hitSlop={8}
          >
            <View style={styles.passwordEyeIcon}>
              <View style={styles.passwordEyePupil} />
              {trailingActionLabel === '보기' ? <View style={styles.passwordEyeSlash} /> : null}
            </View>
          </Pressable>
        ) : null}
      </GlassSurface>
      {error ? <Text style={flat ? styles.bFieldErrorText : styles.fieldErrorText} accessibilityRole="alert">! {error}</Text> : null}
      {inputAccessoryViewID ? (
        <KeyboardActionAccessory
          nativeID={inputAccessoryViewID}
          label={accessoryLabel}
          onPress={onAccessoryPress ?? Keyboard.dismiss}
        />
      ) : null}
    </View>
  );
}

// 이 파일의 Text = GlassText 별칭(유리 버튼 안 글자색·굵기를 받기 위해). v4d(§11-3): 읽힘은 판 받침이 맡아 후광 기본 없음.
// 사진 위 맨 글자(로고, 머리줄 제목)만 variant="light"(약한 후광). 유리 효과 줄이기면 GlassText가 그냥 글자로 그린다.
function Text(props: ComponentProps<typeof GlassText>) {
  return <GlassText {...props} />;
}

/** 유리 위 칩 글자 후광: C·B는 칩 바탕만으로 읽혀 없음, A는 후광 (v4c §10) */
function useChipHalo(): 'light' | 'none' {
  const { theme } = useTheme();
  return theme.isDark ? 'light' : 'none';
}

// 진행 중(문구가 '…'로 끝남)이면 바탕은 그대로 두고 버튼 안에 스피너를 보인다. 폭은 유지.
function PrimaryButton({ title, onPress, compact = false, accountCompact = false, disabled = false }: { title: string; onPress: () => void; compact?: boolean; accountCompact?: boolean; disabled?: boolean }) {
  const styles = useAppStyles();
  const labelColor = useGlassButtonTextColor('primary');
  const busy = title.endsWith('…');
  const showDisabled = disabled && !busy;
  return (
    <GlassButton
      tone="primary"
      onPress={onPress}
      disabled={disabled}
      showDisabled={showDisabled}
      style={[styles.primaryButton, compact && styles.compactButton, accountCompact && styles.accountCompactButton]}
      accessibilityState={{ disabled, busy }}
    >
      <View style={styles.buttonContent}>
        {busy ? <ActivityIndicator size="small" color={labelColor} /> : null}
        <GlassText style={[styles.primaryButtonText, showDisabled && styles.disabledButtonText]}>{title}</GlassText>
      </View>
    </GlassButton>
  );
}

function SecondaryButton({
  title,
  onPress,
  disabled = false,
  compact = false,
  accountCompact = false,
  danger = false,
  floating = false,
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
  accountCompact?: boolean;
  /** 위험 동작(삭제·탈퇴): 보조 모양 + dangerText 글자 + "!" 표시. 채움은 확인창에서만 */
  danger?: boolean;
  /** 261222_42: 사진 위에 바로 놓인 버튼 → 흐림 30 + photoSecondaryGlass 받침, 위험 글자 dangerOnGlass. 판 안 버튼은 false(기본) */
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useAppStyles();
  const { theme } = useTheme();
  const dangerColor = floating ? theme.dangerOnGlass : theme.dangerText;
  return (
    <GlassButton
      tone="secondary"
      onPress={onPress}
      disabled={disabled}
      floating={floating}
      style={[styles.secondaryButton, compact && styles.compactButton, accountCompact && styles.accountCompactButton, style]}
    >
      <View style={styles.buttonContent}>
        {danger && !disabled ? <View style={[styles.dangerIcon, floating && styles.dangerIconOnGlass]} accessible={false}><RNText style={[styles.dangerIconText, floating && styles.dangerOnGlassText]}>!</RNText></View> : null}
        <GlassText
          style={[styles.secondaryButtonText, danger && styles.dangerButtonText, danger && floating && styles.dangerOnGlassText, disabled && styles.disabledButtonText]}
          color={disabled ? theme.disabledText : danger ? dangerColor : undefined}
        >
          {title}
        </GlassText>
      </View>
    </GlassButton>
  );
}

function ChoiceChip({
  label,
  selected,
  onPress,
  checkable = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  checkable?: boolean;
}) {
  const styles = useAppStyles();
  const chipHalo = useChipHalo();
  return (
    <Pressable onPress={onPress} hitSlop={4} style={[styles.chip, selected && styles.selectedChip]} accessibilityRole="button" accessibilityState={{ selected }}>
      <Text variant={chipHalo} style={[styles.chipText, selected && styles.selectedChipText]}>
        {checkable && selected ? '✓ ' : ''}{label}
      </Text>
    </Pressable>
  );
}

function GroupMemberChip({
  member,
  status,
  owner,
  registered,
}: {
  member: Member;
  status: 'pending' | 'active' | 'removed';
  owner: boolean;
  registered: boolean;
}) {
  const styles = useAppStyles();
  const memberType = status === 'pending' ? '회원 초대' : status === 'removed' ? '이전 구성원' : registered ? '회원' : '비회원';
  const memberState = status === 'pending' ? '수락 대기' : status === 'removed' ? '탈퇴/제외' : '활성';
  const description = member.name + ', ' + (owner ? '모임장, ' : '') + memberType + ', ' + memberState;
  // 261222_42: 상태 글자(활성·수락 대기·탈퇴/제외)는 묶음 제목과 같은 말이라 화면에서 빼고 accessibilityLabel에만 둔다
  return <View style={[styles.memberChip, status === 'pending' && styles.memberChipPending, status === 'removed' && styles.memberChipRemoved]} accessibilityRole="text" accessibilityLabel={description}>
    <Text style={styles.memberChipName} numberOfLines={1}>{member.name}</Text>
    {owner ? <Text style={styles.memberChipBadge}>모임장</Text> : null}
    <Text style={styles.memberChipMeta}>{memberType}</Text>
  </View>;
}

// 261221_30: 사진 위 소제목은 작은 유리 알약. 숫자는 알약 안, 새로고침은 옆 작은 유리 원.
// 261222_42: 알약·원은 floating(흐림 30 + photoSecondaryGlass 받침). 화면당 흐림 12 넘으면 blurOff로 소제목 흐림부터 끈다(받침 유지).
// 이미 유리 판 안이면 inPanel로 알약 없이 맨 글자.
function SectionTitle({ title, trailing, onRefresh, inPanel = false, action, blurOff = false }: { title: string; trailing?: string; onRefresh?: () => void; inPanel?: boolean; action?: ReactNode; blurOff?: boolean }) {
  const styles = useAppStyles();
  const label = <>
    <GlassText style={styles.sectionTitle} accessibilityRole="header" numberOfLines={1}>{title}</GlassText>
    {trailing ? <Text style={styles.sectionTrailing}>{trailing}</Text> : null}
  </>;
  return (
    <View style={[styles.sectionTitleRow, inPanel && styles.sectionTitleRowInPanel]}>
      {inPanel ? label : <GlassPill blurOff={blurOff} style={styles.sectionTitlePill}>{label}</GlassPill>}
      {onRefresh ? (
        <GlassPill shape="circle" blurOff={blurOff} style={styles.sectionRefreshCircle}>
          <Pressable onPress={onRefresh} style={styles.groupInvitationRefreshButton} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${title} 새로고침`}><Text style={styles.groupInvitationRefreshIcon} accessible={false}>↻</Text></Pressable>
        </GlassPill>
      ) : null}
      {action ? <View style={styles.sectionTitleAction}>{action}</View> : null}
    </View>
  );
}

/** 261221_30: 판 밖 소제목(accountSectionHeading·journalSectionTitle 등)을 SectionTitle과 같은 작은 유리 알약에 얹는다. */
function SectionHeadingPill({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useAppStyles();
  // 261222_42: 사진 위 받침(photoSecondaryGlass) 적용. 쓰는 곳(내 정보 4개·홈)은 판이 많아 흐림 12 규칙에 따라 소제목 흐림은 끔
  return <GlassPill blurOff style={[styles.sectionTitlePill, style]}>{children}</GlassPill>;
}

function EmptyCard({ title, description, icon = 'trips', children }: { title: string; description: string; icon?: PrimaryTab; children?: ReactNode }) {
  const styles = useAppStyles();
  return (
    <GlassCard style={styles.emptyCard}>
      <Image source={navigationIconSources[icon]} style={styles.emptyIcon} resizeMode="contain" accessible={false} />
      <GlassText style={styles.emptyTitle}>{title}</GlassText>
      <Text style={styles.emptyDescription}>{description}</Text>
      {children ? <View style={styles.emptyAction}>{children}</View> : null}
    </GlassCard>
  );
}

function DashboardStat({ label, value, unit, compact = false }: { label: string; value: string; unit?: string; compact?: boolean }) {
  const styles = useAppStyles();
  return (
    <GlassSurface kind="panel" style={styles.dashboardStat}>
      <Text style={styles.dashboardStatLabel}>{label}</Text>
      <Text style={[styles.dashboardStatValue, compact && styles.dashboardStatValueCompact]} numberOfLines={1} adjustsFontSizeToFit>
        {value}{unit ? <Text style={styles.dashboardStatUnit}> {unit}</Text> : null}
      </Text>
    </GlassSurface>
  );
}

function TripRecordCard({ group, trip, onPress }: { group: Group; trip: Trip; onPress: () => void }) {
  const styles = useAppStyles();
  const total = trip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  return (
    <Pressable style={styles.tripRecordCard} onPress={onPress} accessibilityRole="button">
      <RowGlass />
      <View style={styles.tripRecordTop}>
        <View style={styles.tripRecordGroupIcon}><Text style={styles.tripRecordGroupIconText}>{group.name.slice(0, 1)}</Text></View>
        <View style={styles.cardMain}>
          <Text style={styles.tripRecordGroupName}>{group.name}</Text>
          <Text style={styles.tripRecordMemberCount}>멤버 {group.members.length}명</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>
      <Text style={styles.tripRecordName}>{trip.name}</Text>
      <Text style={styles.cardDescription}>
        {trip.destination}{trip.detailAddress ? ` · ${trip.detailAddress}` : ''}
      </Text>
      <Text style={styles.tripRecordDate}>{trip.dateRange}</Text>
      <View style={styles.tripRecordFooter}>
        <Text style={styles.tripRecordExpenseCount}>지출 {trip.expenses.length}건</Text>
        <SettlementStatusBadge completed={Boolean(trip.settledAt)} />
        <Text style={styles.tripRecordTotal}>{money(total)}</Text>
      </View>
    </Pressable>
  );
}

function JournalTripRow({ group, trip, onPress }: { group: Group; trip: Trip; onPress: () => void }) {
  const styles = useAppStyles();
  const total = trip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const status = getJournalTripStatus(trip);
  const coverPhoto = getTripCoverPhoto(trip.photos, trip.coverPhotoId);
  const statusStyle = status === '정산완료' ? styles.journalStatusSettled : status === '진행중' ? styles.journalStatusInProgress : status === '여행 종료' ? styles.journalStatusEnded : styles.journalStatusPending;
  return (
    <Pressable style={styles.journalTripRow} onPress={onPress} accessibilityRole="button">
      <RowGlass />
      <View style={styles.journalTimeline}>
        <View style={styles.journalTimelineRail} />
        <View style={styles.journalTimelineDot} />
        {coverPhoto ? (
          <Image source={{ uri: coverPhoto.uri }} style={styles.journalTripThumbnail} resizeMode="cover" />
        ) : (
          <View style={[styles.journalTripThumbnail, styles.journalTripThumbnailPlaceholder]} accessible={false}>
            <Text style={styles.journalTripThumbnailInitial} maxFontSizeMultiplier={1.2}>{trip.name.slice(0, 1)}</Text>
          </View>
        )}
      </View>
      <View style={styles.journalTripCopy}>
        <View style={styles.journalTripTopline}>
          <Text style={styles.journalTripDate} numberOfLines={1}>{formatJournalDate(trip.dateRange)}</Text>
          <Text style={[styles.journalTripStatus, statusStyle]}>{status}</Text>
        </View>
        <View style={styles.journalTripMainline}>
          <View style={styles.journalTripTitleBlock}>
            <Text style={styles.journalTripName} numberOfLines={1}>{trip.name}</Text>
            <Text style={styles.journalTripNote} numberOfLines={1}>
              {trip.destination}{trip.detailAddress ? ` · ${trip.detailAddress}` : ''}{group.members.length ? ` · ${group.members.length}명` : ''}
            </Text>
          </View>
          <View style={styles.journalTripAmountBlock}>
            <Text style={styles.journalTripAmount}>{money(total)}</Text>
            <Text style={styles.journalTripPeople}>{group.members.length}명</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

// 카드·판 (v4c §1): 유리 판(panel, 흐림 1개 — 안의 행 수와 무관). row = 판 밖에 홀로 놓인 행 카드(흐림 없음, 행 유리)
function GlassCard({ row = false, children, ...surfaceProps }: Omit<ComponentProps<typeof GlassSurface>, 'kind' | 'radius'> & {
  row?: boolean;
}) {
  return (
    <GlassSurface {...surfaceProps} kind={row ? 'row' : 'panel'}>
      {children}
    </GlassSurface>
  );
}

// 판 안 목록 행 바탕 (v4c §1): 행마다 떠 보이는 작은 유리 타일(흐림 없음). 행 View·Pressable의 첫 자식으로 둔다
function RowGlass() {
  return <GlassSurface kind="row" pointerEvents="none" style={StyleSheet.absoluteFill} />;
}

// 홈 표지 위 사진 유리 요약 카드: 지금 홈 대표 카드의 정보(이름·날짜·지역·인원·총액·상태)만. 누르면 여행 상세
function HomeTripCard({ group, trip, onPress }: { group: Group; trip: Trip; onPress: () => void }) {
  const styles = useAppStyles();
  const chipHalo = useChipHalo();
  const total = trip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const status = getJournalTripStatus(trip);
  const region = `${trip.destination}${trip.detailAddress ? ` · ${trip.detailAddress}` : ''}${group.members.length ? ` · ${group.members.length}명` : ''}`;
  return (
    <Pressable
      style={({ pressed }) => [styles.homeTripCardPress, pressed && styles.homeTripCardPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${trip.name}, ${region}, ${money(total)}, ${status}. 여행 상세 보기`}
    >
      <GlassSurface kind="panel" style={[styles.heroCard, styles.heroCardFlush]}>
        <View style={styles.heroStatsRow}>
          <View style={styles.heroCardCopy}>
            <GlassText style={styles.heroCardEyebrow} numberOfLines={1}>{formatJournalDate(trip.dateRange)}</GlassText>
            <GlassText style={styles.heroCardTitle} numberOfLines={1}>{trip.name}</GlassText>
            <GlassText style={styles.heroCardMeta} numberOfLines={1}>{region} · {money(total)}</GlassText>
          </View>
          <View style={styles.photoPill}><Text variant={chipHalo} style={styles.photoPillText} numberOfLines={1}>{status}</Text></View>
        </View>
      </GlassSurface>
    </Pressable>
  );
}

function JournalStatusChip({ status }: { status: ReturnType<typeof getJournalTripStatus> }) {
  const styles = useAppStyles();
  const [chipStyle, textStyle] = status === '정산완료'
    ? [styles.completedBadge, styles.completedBadgeText]
    : status === '진행중'
      ? [styles.tripPhaseActive, styles.journalStatusInProgress]
      : status === '정산대기'
        ? [styles.openBadge, styles.openBadgeText]
        : [styles.neutralChip, styles.neutralChipText];
  const chipHalo = useChipHalo();
  return <View style={[styles.statusChip, chipStyle]}><Text variant={chipHalo} style={[styles.statusChipText, textStyle]} numberOfLines={1}>{status}</Text></View>;
}

function SettlementStatusBadge({ completed, dateLabel }: { completed: boolean; dateLabel?: string }) {
  const styles = useAppStyles();
  const chipHalo = useChipHalo();
  return (
    <View style={[styles.settlementStatusBadge, completed ? styles.completedBadge : styles.openBadge]}>
      <View style={[styles.settlementStatusDot, completed ? styles.completedDot : styles.openDot]} />
      <Text variant={chipHalo} style={[styles.settlementStatusBadgeText, completed ? styles.completedBadgeText : styles.openBadgeText]}>
        {completed ? (dateLabel ? `정산 완료 ${dateLabel}` : '정산 완료') : '정산 미완료'}
      </Text>
    </View>
  );
}

function TripPhaseBadge({ phase, inPanel = false }: { phase: 'planned' | 'inProgress' | 'ended'; inPanel?: boolean }) {
  const styles = useAppStyles();
  const label = phase === 'planned' ? '여행 예정' : phase === 'inProgress' ? '여행 중' : '여행 종료';
  const phaseStyle = phase === 'planned' ? styles.tripPhasePlanned : phase === 'inProgress' ? styles.tripPhaseActive : styles.tripPhaseEnded;
  const chipHalo = useChipHalo();
  return <View style={[styles.tripPhaseBadge, inPanel && styles.tripPhaseBadgeInPanel, phaseStyle]}><Text variant={chipHalo} style={[styles.tripPhaseBadgeText, inPanel && styles.tripPhaseBadgeTextInPanel]}>{label}</Text></View>;
}

// 설정 > 화면 테마 (261222_52 B안): 휴대폰 따라가기(기본)·낮·노을·밤. 미리보기는 현재 테마와 무관하게 각 테마 자기 토큰으로 그린다.
function ThemePickerCard() {
  // 261222_54a B안 규격 8-14 ④: 하나만 고르는 목록 4줄. 낮·노을·밤 줄 왼쪽에 그 테마 하늘(1-3) 견본 40×40 모서리 4. 누르면 바로 바뀜
  const styles = useAppStyles();
  const { themeMode, setThemeMode } = useTheme();
  return (
    <View accessibilityRole="radiogroup">
      {THEME_MODE_ORDER.map((mode: ThemeMode) => (
        <BCheckRow
          key={mode}
          label={THEME_MODE_LABEL[mode]}
          sub={mode === 'system' ? '밝은 모드는 낮, 어두운 모드는 밤' : undefined}
          checked={mode === themeMode}
          onPress={() => setThemeMode(mode)}
          accessibilityLabel={`화면 테마 ${THEME_MODE_LABEL[mode]}${mode === 'system' ? ', 밝은 모드는 낮, 어두운 모드는 밤' : ''}`}
          leading={mode === 'system' ? <View style={styles.bSwatchEmpty} /> : <SkyBand skyOf={mode} style={styles.bSwatch} />}
        />
      ))}
    </View>
  );
}

// 설정 > 화면 테마 아래 "유리 효과 줄이기" (구성안 §3b-2). iOS 투명도 줄이기가 켜져 있으면 켜진 채 잠김.
function GlassReduceToggleCard() {
  const styles = useAppStyles();
  const { reduced, systemReduced, appReduced, setReduced } = useGlassPrefs();
  const checked = systemReduced || appReduced;
  return (
    <GlassCard style={styles.accountSettingsCard}>
      <Pressable
        style={styles.accountToggleRow}
        onPress={() => setReduced(!appReduced)}
        disabled={systemReduced}
        accessibilityRole="switch"
        accessibilityLabel="유리 효과 줄이기"
        accessibilityState={{ checked: reduced, disabled: systemReduced }}
      >
        <View style={styles.accountToggleCopy}>
          <Text style={styles.accountRowTitle}>유리 효과 줄이기</Text>
          <Text style={styles.accountRowDescription}>흐림을 끄고 진한 바탕으로 보여요. 글씨가 잘 안 보이거나 폰이 느릴 때 켜 주세요.</Text>
          {systemReduced ? <Text style={styles.accountRowDescription}>휴대폰 설정에서 켜져 있어요</Text> : null}
        </View>
        <GlassToggle checked={checked} disabled={systemReduced} />
      </Pressable>
    </GlassCard>
  );
}

// 루트에 배경 사진 1장(GlassBackgroundProvider: 표지 사진 + veil, 화면이 고른 사진으로 교차 페이드, Android 흐림 대상) + 상태바 1개.
// 화면 바탕(safeArea)은 투명이라 배경이 비친다. 사진 없음·유리 효과 줄이기 → 테마 바탕색만. 상태바: C·B dark, A light.
// 1단계 캡처 피드백 3: 상태바는 여기 하나만. 화면이 "사진이 상태바 밑에 있나"를 알려 주면 statusBarStyleFor로 고른다
// (화면 안에 StatusBar를 하나 더 두면 Android에서 루트 것이 이겨 어두운 사진 위에 어두운 글자가 나왔다)
const StatusBarPhotoContext = createContext<(under: PhotoUnderStatusBar) => void>(() => undefined);
function StatusBarPhotoSync({ under }: { under: PhotoUnderStatusBar }) {
  const report = useContext(StatusBarPhotoContext);
  useEffect(() => { report(under); }, [report, under]);
  useEffect(() => () => report('none'), [report]);
  return null;
}

function ThemedRoot() {
  const { theme } = useTheme();
  const [photoUnder, setPhotoUnder] = useState<PhotoUnderStatusBar>('none');
  return (
    <GlassBackgroundProvider>
      <StatusBar style={statusBarStyleFor(theme.statusBar, photoUnder)} />
      <StatusBarPhotoContext.Provider value={setPhotoUnder}>
        <AppContent />
      </StatusBarPhotoContext.Provider>
    </GlassBackgroundProvider>
  );
}

export default function App() {
  // B안 글꼴(IBM Plex Sans KR)을 읽은 뒤 그린다. 실패·2.5초 초과 → 시스템 글꼴로 연다
  return (
    <SafeAreaProvider>
    <ThemeProvider>
      <GlassPrefsProvider>
        <AppFontsProvider>
          <ThemedRoot />
        </AppFontsProvider>
      </GlassPrefsProvider>
    </ThemeProvider>
    </SafeAreaProvider>
  );
}

// 유리 위 칩 (v4c §9): 반투명 tonal + 위 1px 빛 + 아래 1px + 0.5px 둘레 + 작은 그림자. 흐림 없음
// 261222_42: 판 안 칩 = chipInPanel 채움 + 1px chipInPanelLine, 그림자 없음 (사진 위가 아니라 판 위라 받침·흐림 불필요)
const chipInPanel = (t: Theme): ViewStyle => ({
  backgroundColor: t.chipInPanel,
  borderWidth: 1,
  borderColor: t.chipInPanelLine,
});

const glassChip = (t: Theme, fill: string): ViewStyle => ({
  backgroundColor: fill,
  borderWidth: 0.5,
  borderColor: t.rimB,
  borderTopWidth: 1,
  borderTopColor: t.rimA,
  borderBottomWidth: 1,
  borderBottomColor: t.rimEnd,
  boxShadow: `0px 2px 6px ${t.glassShadow}`,
});

const createAppStyles = (t: Theme) => StyleSheet.create({
  themeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  themeOption: { flexBasis: '46%', flexGrow: 1, borderRadius: 16, borderWidth: 2, borderColor: t.line, padding: 4, paddingBottom: 10 },
  themeOptionSelected: { borderColor: t.amount },
  themePreview: { height: 72, borderRadius: 12, overflow: 'hidden', padding: 10, justifyContent: 'center', alignItems: 'center', gap: 6 },
  themePreviewSplit: { flexDirection: 'row', borderRadius: 12, overflow: 'hidden' },
  themePreviewHalf: { flex: 1 },
  themePreviewTitleBar: { width: '60%', height: 6, borderRadius: 3 },
  themePreviewTextBar: { width: '40%', height: 4, borderRadius: 2, opacity: 0.8 },
  themePreviewButton: { width: '80%', height: 12, borderRadius: 6 },
  themeOptionName: { color: t.ink, fontSize: 15, fontWeight: '500', marginTop: 8, marginHorizontal: 4 },
  themeOptionNote: { color: t.glassMuted, fontSize: 12, marginTop: 2, marginHorizontal: 4 },
  themeOptionCheck: { position: 'absolute', top: -8, right: -8, width: 24, height: 24, borderRadius: 12, backgroundColor: t.amount, alignItems: 'center', justifyContent: 'center' },
  themeOptionCheckMark: { color: t.bg, fontSize: 13, fontWeight: '600' },
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
    paddingTop: Platform.OS === 'android' ? (NativeStatusBar.currentHeight ?? 0) : 0,
  },
  headerActions: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12 },
  // 헤더 아래 화면 몸통: 스크롤 콘텐츠(흐림 대상) + 떠 있는 헤더·탭·+ 원·토스트(형제)
  screenBody: { flex: 1 },
  screenScroll: { flex: 1 },
  headerBar: { position: 'absolute', top: 0, left: 0, right: 0, height: HEADER_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  headerBarPrimary: { gap: 0, paddingHorizontal: 18 },
  // v4d H3: 제목 알약 40(16/800, 최대 폭 55%, 넘치면 말줄임), 수정 알약 40, 원 44
  headerTitlePill: { height: 40, maxWidth: '55%', flexShrink: 1, paddingHorizontal: 16, borderRadius: 20 },
  headerTitlePillPrimary: { maxWidth: '60%' },
  headerBarTitle: { minWidth: 0, flexShrink: 1, color: t.ink, fontSize: 16, fontWeight: '800' },
  headerFlexSpacer: { flex: 1 },
  headerFollow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', columnGap: TAB.labelGap, paddingRight: TAB.labelGap },
  headerFollowName: { ...typeStyle('body', t.isDark), color: t.ink, flex: 1, minWidth: 0 },
  headerGlassCircle: { width: FLOATING_HEADER_SIZE, height: FLOATING_HEADER_SIZE, borderRadius: FLOATING_HEADER_SIZE / 2 },
  // B안 규격 4-7: bg 바탕, 위 12 좌우 8 (아래 22 + 안전 영역은 기존 계산 유지)
  bottomActionBar: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0, backgroundColor: t.bg, paddingHorizontal: LAYOUT.barSide, paddingTop: 12 },
  floatingHeaderCirclePress: { width: FLOATING_HEADER_SIZE, height: FLOATING_HEADER_SIZE, borderRadius: FLOATING_HEADER_SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  floatingHeaderSpacer: { width: FLOATING_HEADER_SIZE, height: FLOATING_HEADER_SIZE },
  authGateHeader: { height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 26 },
  authGateDiagnostic: { paddingHorizontal: 26 },
  authGateContent: { flexGrow: 1, paddingHorizontal: 26, paddingTop: 26, paddingBottom: 30, justifyContent: 'center' },
  friendIntroContent: { flex: 1, justifyContent: 'center', paddingHorizontal: 26, paddingBottom: 60, gap: 10 },
  friendIntroHint: { color: t.ink, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 16 },
  authHeadline: { color: t.ink, fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 4 },
  authDescription: { color: t.ink, fontSize: 13, lineHeight: 19, textAlign: 'center', marginBottom: 22 },
  authHero: { alignItems: 'center', marginBottom: 14 },
  authLogoTile: { width: 84, height: 84, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  authLogoImage: { width: 48, height: 48 },
  authWordmark: { color: t.ink, fontFamily: Platform.select({ ios: 'AvenirNext-DemiBold', android: 'sans-serif-condensed', default: 'sans-serif' }), fontSize: 32, lineHeight: 40, fontWeight: '800', letterSpacing: -1 },
  authCard: { padding: 18, paddingBottom: 0, marginBottom: 6 },
  authPhotoRoot: { flex: 1 },
  // 261222_52 B안: 로그인도 바탕 그라데이션 위 보통 글자라 어둡게 덮지 않는다(veil = 투명)
  authPhotoScrim: { ...StyleSheet.absoluteFill, backgroundColor: t.veil },
  headerAccountButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerBellButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  introBellButton: { marginLeft: 'auto' },
  // B안 규격 4-5: 읽지 않은 알림 = 종 오른쪽 위 8 점 accent (숫자는 읽어 주는 이름에만)
  headerBellBadge: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent },
  headerBellBadgeText: { color: t.onDanger, fontSize: 10, fontWeight: '800' },
  // B안 규격 4-4: 사진 없으면 selected 바탕 원에 이름 첫 글자
  headerAvatar: { width: 36, height: 36, borderRadius: 18, overflow: 'hidden', backgroundColor: t.selected, alignItems: 'center', justifyContent: 'center' },
  headerAvatarImage: { width: 36, height: 36 },
  headerAvatarText: { color: t.ink, fontSize: 15, fontWeight: '500' },
  bellIcon: { width: 20, height: 25, alignItems: 'center', justifyContent: 'center' },
  bellBody: { width: 14, height: 15, borderWidth: 1.5, borderColor: t.ink, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  bellClapper: { position: 'absolute', width: 4, height: 3, borderRadius: 2, bottom: 2, backgroundColor: t.ink },
  notificationCard: { paddingHorizontal: 16, paddingVertical: 12, marginTop: 10 },
  notificationEntry: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 10 },
  notificationCopy: { flex: 1, gap: 4 },
  notificationTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  notificationTitle: { color: t.ink, fontSize: 14, fontWeight: '800' },
  notificationTitleRead: { fontWeight: '500' },
  notificationUnreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: t.accentRust },
  notificationBody: { color: t.ink, fontSize: 13, lineHeight: 20 },
  notificationDate: { color: t.glassMuted, fontWeight: '700', fontSize: 11 },
  notificationActions: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 9 },
  notificationStatus: { color: t.glassMuted, fontWeight: '700', fontSize: 12, paddingTop: 6 },
  // 261224_62 규격 4-5: 왼쪽 끝 24(머리줄 18 + 6), 그림 32 → 7 → 글자 20/28 500
  editorialBrandLockup: { flexDirection: 'row', alignItems: 'center', gap: 7, marginLeft: 6, flexShrink: 1 },
  editorialBrand: { color: t.ink, fontSize: 20, lineHeight: 28, fontWeight: '500', letterSpacing: -0.2, flexShrink: 1 },
  editorialBrandEmblem: { width: 33, height: 33 },
  wordmarkAccent: { color: t.accentTeal, fontWeight: '800', letterSpacing: -0.8 },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandMarkImage: { width: 34, height: 34 },
  headerBrand: { color: t.ink, fontFamily: Platform.select({ ios: 'AvenirNext-DemiBold', android: 'sans-serif-condensed', default: 'sans-serif' }), fontSize: 20, lineHeight: 24, fontWeight: '800', letterSpacing: -0.8 },
  brandTagline: { color: t.glassMuted, fontSize: 8, lineHeight: 12, fontWeight: '700', letterSpacing: 1.05 },
  headerContext: { color: t.ink, fontSize: 14, fontWeight: '700', marginLeft: 10, maxWidth: '55%' },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: t.secondaryBg },
  backButtonBare: { marginLeft: LAYOUT.backLeft - 16 },
  backButtonDisabled: { opacity: 0.45 },
  // ---- 위쪽 유리 요약 판 (v4c 시안: 배경 사진이 비치는 빈 공간 + 유리 판) ----
  photoGap: { height: 18 },
  photoGapSmall: { height: 6 },
  headerPill: { height: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  headerPillText: { color: t.ink, fontSize: 14, fontWeight: '800' },
  heroTitle: { color: t.ink, fontSize: 24, lineHeight: 30, fontWeight: '800' },
  heroSubtitle: { color: t.glassMuted, fontSize: 13, lineHeight: 18, fontWeight: '700', marginTop: 2, marginBottom: 10 },
  heroCard: { paddingHorizontal: 18, paddingVertical: 16, marginBottom: 16 },
  // 폼 전체를 담는 유리 판(모임 만들기). 마지막 안내 글의 아래 여백이 판 안 여백을 겸한다
  formPanel: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 2, marginBottom: 16 },
  homeTripCardPress: { marginBottom: 16 },
  heroCardFlush: { marginBottom: 0 },
  // 261222_42: 여행 요약 판 → 다음 버튼 간격 12 (버튼 marginTop 4 포함)
  tripHeroCard: { marginBottom: 8 },
  heroEmptyCard: { paddingTop: 18, paddingBottom: 4 },
  heroStatsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroStat: { flex: 1, minWidth: 0 },
  heroStatLabel: { color: t.glassMuted, fontSize: 12, fontWeight: '700' },
  heroStatValue: { color: t.amount, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 2 },
  heroCardCopy: { flex: 1, minWidth: 0 },
  heroCardEyebrow: { color: t.glassMuted, fontSize: 12, fontWeight: '700' },
  heroCardTitle: { color: t.ink, fontSize: 22, lineHeight: 28, fontWeight: '800', marginTop: 2 },
  heroEmptyTitle: { marginBottom: 12 },
  heroCardMeta: { color: t.glassMuted, fontSize: 12, fontWeight: '700', marginTop: 3 },
  photoPill: { minHeight: 32, flexShrink: 0, justifyContent: 'center', borderRadius: 16, paddingHorizontal: 12, ...glassChip(t, t.glassChipProgress) },
  photoPillText: { color: t.glassChipProgressText, fontSize: 13, fontWeight: '800' },
  backText: { color: t.ink, fontSize: 28, lineHeight: 30, marginTop: -3 },
  content: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 32 },
  wideColumn: { width: '100%', maxWidth: ACTION.wideMaxWidth, alignSelf: 'center' },
  screenTitle: { color: t.ink, fontFamily: t.headingFamily, fontWeight: t.headingWeight, fontSize: 25, lineHeight: 33, marginBottom: 9 },
  screenDescription: { color: t.ink, fontSize: 13, lineHeight: 20, marginBottom: 22 },
  tripSettlementShortcutPress: { marginBottom: 18 },
  // 목록 행을 한 장의 유리 카드로 묶음(흐림 1개 = 행 수와 무관)
  listCard: { paddingHorizontal: 8, paddingVertical: 6, marginBottom: 16 },
  // 판 안 행 = 떠 보이는 유리 타일(RowGlass가 바탕). 줄 나눔 선 대신 간격
  rowTile: { borderBottomWidth: 0, borderRadius: 16, paddingHorizontal: 12, marginVertical: 4 },
  tripSettlementShortcut: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 9 },
  tripSettlementShortcutTitle: { color: t.ink, fontSize: 15, fontWeight: '700' },
  tripSettlementShortcutDescription: { color: t.glassMuted, fontWeight: '700', fontSize: 11, lineHeight: 17, marginTop: 3 },
  accountProfileCard: { minHeight: 96, flexDirection: 'row', alignItems: 'center', gap: 13, padding: 16, marginBottom: 20 },
  accountAvatar: { width: 58, height: 58, borderRadius: 29, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: t.primaryPale },
  accountAvatarImage: { width: 58, height: 58 },
  accountAvatarEditBadge: { position: 'absolute', right: 0, bottom: 0, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primary, borderWidth: 1.5, borderColor: t.surface },
  accountAvatarEditText: { color: t.onPrimary, fontSize: 14, lineHeight: 16, fontWeight: '700', marginTop: -1 },
  accountAvatarText: { color: t.primaryPaleText, fontFamily: t.headingFamily, fontSize: 25, fontWeight: t.headingWeight },
  accountIdentity: { flex: 1, minWidth: 0 },
  accountProfileName: { color: t.ink, fontSize: 19, fontWeight: '700', marginBottom: 4 },
  accountEmail: { color: t.glassMuted, fontWeight: '700', fontSize: 12 },
  accountPhotoActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 5 },
  accountPhotoAction: { minHeight: 48, justifyContent: 'center' },
  accountPhotoActionText: { color: t.link, fontSize: 11, fontWeight: '700' },
  accountPhotoRemoveText: { color: t.glassMuted, fontWeight: '700', fontSize: 11 },
  accountPhotoHint: { color: t.glassMuted, fontWeight: '700', fontSize: 10, marginTop: 2 },
  accountSectionHeading: { color: t.ink, fontSize: 14, fontWeight: '800' },
  accountSectionHeadingPill: { marginBottom: 8 },
  accountSettingsCard: { padding: 16, marginBottom: 18 },
  accountRowTitle: { color: t.ink, fontSize: 14, fontWeight: '700' },
  accountRowDescription: { color: t.glassMuted, fontWeight: '700', fontSize: 12, lineHeight: 18, marginTop: 4 },
  friendCodeShareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 12 },
  friendCodeValue: { backgroundColor: t.neutralPale, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6 },
  accountDivider: { height: StyleSheet.hairlineWidth, backgroundColor: t.line, marginTop: 15, marginBottom: 2 },
  accountNavigationRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  accountChevron: { color: t.glassMuted, fontWeight: '700', fontSize: 24, marginRight: 5 },
  accountToggleRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  accountToggleCopy: { flex: 1 },
  logoutButton: { minHeight: 48, marginTop: 1 },
  logoutButtonText: { color: t.secondaryText, fontSize: 15, fontWeight: '700' },
  accountCard: { padding: 16, marginBottom: 14 },
  friendCodeText: { color: t.link, fontSize: 13, fontWeight: '700', letterSpacing: 0.55 },
  helperText: { color: t.glassMuted, fontWeight: '700', fontSize: 12, lineHeight: 18, marginTop: 5, marginBottom: 10 },
  formError: { color: t.dangerText, fontSize: 12, lineHeight: 18, marginTop: -7, marginBottom: 12 },
  formSuccess: { color: t.successText, fontSize: 12, lineHeight: 18, marginTop: 2, marginBottom: 12 },
  nicknameCheckPending: { color: t.glassMuted, fontWeight: '700', fontSize: 12, lineHeight: 18, marginTop: 2, marginBottom: 12 },
  nicknameCheckError: { color: t.dangerText, fontSize: 12, lineHeight: 18, marginTop: 7, marginBottom: 12 },
  friendResultCard: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line, paddingVertical: 8 },
  friendConnectPanel: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4, marginBottom: 12 },
  friendAddAction: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: t.primaryPale, marginBottom: 6 },
  friendAddActionText: { color: t.primaryPaleText, fontSize: 14, fontWeight: '700' },
  friendMyIdRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  friendMyIdMain: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  friendMyIdText: { color: t.ink, fontSize: 13, fontWeight: '700' },
  friendMyIdShare: { color: t.ink, fontSize: 13, fontWeight: '700' },
  friendTabs: { flexDirection: 'row', gap: 5, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 13 },
  friendTab: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: t.line },
  friendTabSelected: { borderBottomColor: t.primary },
  friendTabText: { color: t.ink, fontSize: 12, fontWeight: '600' },
  friendTabTextSelected: { color: t.ink, fontWeight: '800' },
  friendEmptyTitle: { color: t.ink, fontSize: 16, fontWeight: '700', marginBottom: 6 },
  friendName: { color: t.ink, fontSize: 15, fontWeight: '700' },
  requestStatus: { color: t.glassMuted, fontWeight: '700', fontSize: 11 },
  rejectAction: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  rejectActionText: { color: t.glassMuted, fontWeight: '700', fontSize: 12 },
  resetHeader: { flexDirection: 'row', marginBottom: 16 },
  resetNotice: { color: t.ink, fontSize: 13, lineHeight: 19, marginTop: -12, marginBottom: 12 },
  resetMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 },
  resetEmailChip: { flexShrink: 1 },
  resetTimer: { color: t.glassMuted, fontWeight: '700', fontSize: 13, flexShrink: 0 },
  resetTimerValue: { color: t.ink, fontWeight: '700' },
  resetTimerExpired: { color: t.dangerText, fontSize: 13, fontWeight: '700', flexShrink: 0 },
  resetCodeInput: { fontSize: 24, fontWeight: '700', textAlign: 'center', letterSpacing: 8 },
  resetCardMessage: { marginTop: -4, marginBottom: 12, fontWeight: '700' },
  resetRequirements: { gap: 0, marginTop: -6, marginBottom: 12 },
  resetRequirementRow: { minHeight: 26, flexDirection: 'row', alignItems: 'center', gap: 8 },
  resetRequirementMark: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: t.glassMuted, alignItems: 'center', justifyContent: 'center' },
  resetRequirementMarkMet: { borderColor: t.successPale, backgroundColor: t.successPale },
  resetRequirementCheck: { color: t.successText, fontSize: 11, fontWeight: '800', lineHeight: 14 },
  resetRequirementText: { flexShrink: 1, color: t.glassMuted, fontSize: 13, fontWeight: '700' },
  resetRequirementTextMet: { color: t.successText },
  resetLinkDisabled: { color: t.ink, fontWeight: '400' }, // 맨 배경 위: 굵기만 낮춰 비활성 표시(대비 3:1 이상 유지)
  forgotPasswordLink: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', marginTop: -8, marginBottom: 4 },
  forgotPasswordLinkText: { color: t.link, fontSize: 14, fontWeight: '700' },
  authModeSwitch: { minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 2 },
  authModeSwitchLabel: { color: t.ink, fontSize: 13 },
  authModeSwitchAction: { color: t.ink, fontSize: 13, fontWeight: '700' },
  disabledText: { opacity: 0.45 },
  emailComposer: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderRadius: t.radius.field, borderWidth: 1, borderColor: t.fieldEdge, backgroundColor: t.fieldBg, paddingHorizontal: 15 },
  emailLocalInput: { minWidth: 40, flex: 1, height: 50, color: t.fieldText ?? t.ink, fontSize: 16, paddingVertical: 0 },
  emailAtSign: { color: t.glassMuted, fontWeight: '700', fontSize: 15, marginHorizontal: 6 },
  emailDomainButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 4 },
  emailDomainText: { color: t.fieldText ?? t.ink, fontSize: 13 },
  emailDomainChevron: { color: t.fieldText ?? t.glassMuted, fontSize: 16 },
  emailCustomDomainInput: { width: 112, height: 48, color: t.fieldText ?? t.ink, fontSize: 14, paddingVertical: 0 },
  emailDomainOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 9 },
  emailDomainOption: { minHeight: 48, justifyContent: 'center', borderRadius: 24, paddingHorizontal: 11, backgroundColor: t.secondaryBg },
  emailDomainOptionSelected: { backgroundColor: t.primaryPale, borderColor: t.primary },
  emailDomainOptionText: { color: t.glassMuted, fontWeight: '700', fontSize: 12 },
  emailDomainOptionTextSelected: { color: t.primaryPaleText, fontWeight: '700' },
  passwordRequirements: { gap: 6, marginTop: -6, marginBottom: 14 },
  compactPasswordRequirements: { gap: 4, marginTop: -5, marginBottom: 10 },
  passwordRequirementRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  passwordRequirementMark: { width: 16, color: t.glassMuted, fontWeight: '700', fontSize: 13, textAlign: 'center' },
  passwordRequirementText: { color: t.glassMuted, fontWeight: '700', fontSize: 12 },
  passwordRequirementMet: { color: t.link, fontWeight: '700' },
  passwordMatchHint: { color: t.dangerText, fontSize: 12, marginTop: -7, marginBottom: 12 },
  authOtpHint: { color: t.ink, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 3, marginBottom: 14 },
  socialButtonRow: { flexDirection: 'column', gap: 10 },
  socialButton: { width: '100%', minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.line, borderRadius: 8, paddingHorizontal: 16 },
  kakaoButton: { backgroundColor: '#FEE500', borderColor: '#FEE500' },
  googleButton: { backgroundColor: '#FFFFFF', borderColor: '#DADCE0' },
  googleButtonText: { color: '#1F1F1F' },
  socialMark: { position: 'absolute', left: 18, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  kakaoMark: { backgroundColor: 'rgba(57, 32, 32, 0.10)' },
  kakaoButtonText: { color: '#392020' },
  kakaoMarkText: { color: '#392020', fontSize: 15, fontWeight: '900' },
  googleMark: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DADCE0' },
  googleMarkText: { color: '#4285F4', fontSize: 16, fontWeight: '800' },
  socialButtonText: { color: t.ink, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  disabledSocialButton: { opacity: 0.55 },
  authDivider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, marginBottom: 14 },
  authDividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: t.line },
  authDividerLabel: { color: t.ink, fontSize: 12 },
  authSpinner: { marginTop: 12, marginBottom: 14 },
  authMessage: { color: t.ink, fontSize: 13, lineHeight: 19, marginTop: 10, marginBottom: 15 },
  authDiagnostic: { alignSelf: 'stretch', padding: 12, borderWidth: 1, borderColor: t.line, borderRadius: 10, marginVertical: 8 },
  authDiagnosticTitle: { color: t.ink, fontSize: 14, fontWeight: '700', lineHeight: 21 },
  authDiagnosticText: { color: t.ink, fontSize: 13, lineHeight: 19 },
  accountFootnote: { color: t.glassMuted, fontWeight: '700', fontSize: 11, textAlign: 'center', marginTop: 8 },
  journalContent: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 28 },
  // 홈 대표 카드 = 내용 판(solid, 모서리 20). 표지 히어로 개편은 261216_16
  homeTripCardPressed: { transform: [{ scale: 0.98 }] },
  neutralChip: { minHeight: 26, justifyContent: 'center', borderRadius: 13, paddingHorizontal: 10, ...glassChip(t, t.secondaryGlass) },
  neutralChipText: { color: t.neutralText, fontSize: 12, fontWeight: '700' },
  statusChip: { minHeight: 26, justifyContent: 'center', borderRadius: 13, paddingHorizontal: 10 },
  statusChipText: { fontSize: 12, fontWeight: '700' },
  journalSectionHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1, marginBottom: 2 },
  journalSectionTitle: { color: t.ink, fontFamily: t.headingFamily, fontWeight: t.headingWeight, fontSize: 17 },
  journalSeeAll: { color: t.ink, fontSize: 13, fontWeight: '700' },
  journalSeeAllButton: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 14 },
  journalSeeAllPill: { borderRadius: 17 },
  journalTripRow: { minHeight: 66, flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingHorizontal: 12, marginVertical: 4, paddingVertical: 6 },
  journalTimeline: { width: 92, minHeight: 54, justifyContent: 'center', paddingLeft: 18, marginRight: 9 },
  journalTimelineRail: { position: 'absolute', left: 5, top: 0, bottom: 0, width: 1, backgroundColor: t.accentRust },
  journalTimelineDot: { position: 'absolute', left: 2, top: 23, width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: t.accentRust, backgroundColor: t.bg, zIndex: 1 },
  journalTripThumbnail: { width: 72, height: 54, borderRadius: 10, overflow: 'hidden', position: 'relative' },
  journalTripThumbnailPlaceholder: { backgroundColor: t.primaryPale, alignItems: 'center', justifyContent: 'center' },
  journalTripThumbnailInitial: { color: t.primaryPaleText, fontFamily: t.headingFamily, fontSize: 20, fontWeight: t.headingWeight },
  journalTripCopy: { flex: 1, minWidth: 0, paddingVertical: 3 },
  journalTripTopline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 5 },
  journalTripDate: { color: t.glassMuted, fontWeight: '700', fontSize: 9, flex: 1 },
  journalTripStatus: { fontSize: 9, fontWeight: '700' },
  journalStatusSettled: { color: t.successText },
  journalStatusInProgress: { color: t.primaryPaleText },
  journalStatusEnded: { color: t.glassMuted, fontWeight: '700' },
  journalStatusPending: { color: t.warnText },
  journalTripMainline: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 3 },
  journalTripTitleBlock: { flex: 1, minWidth: 0, marginRight: 8 },
  journalTripName: { color: t.ink, fontFamily: t.headingFamily, fontWeight: '800', fontSize: 18, lineHeight: 22 },
  journalTripNote: { color: t.glassMuted, fontWeight: '700', fontSize: 10, marginTop: 1 },
  journalTripAmountBlock: { alignItems: 'flex-end' },
  journalTripAmount: { color: t.ink, fontFamily: t.headingFamily, fontSize: 12, fontWeight: '800' },
  journalTripPeople: { color: t.glassMuted, fontWeight: '700', fontSize: 10, marginTop: 2 },
  bottomNavigation: { position: 'absolute', left: BOTTOM_NAV_SIDE, right: BOTTOM_NAV_SIDE, bottom: 0, height: BOTTOM_NAV_HEIGHT + BOTTOM_NAV_GAP, paddingBottom: BOTTOM_NAV_GAP, alignItems: 'center', paddingHorizontal: 6, backgroundColor: t.chrome, borderTopWidth: t.isDark ? 0 : 1, borderTopColor: t.chromeHair },
  bottomNavigationRow: { flex: 1, width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center' },
  tabItem: { flex: 1, minWidth: 0, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  // 고른 탭 = 글자·아이콘 색만 tabIconOn(낮·노을 금액색, 밤 등불색) + 600 (B안 .nav [aria-current], 캡슐 없음)
  tabIconWrap: { width: 26, height: 24, alignItems: 'center', justifyContent: 'center' },
  tabIconDisabled: { opacity: 0.5 },
  navIcon: { width: 24, height: 24, tintColor: t.tabIcon },
  activeNavIcon: { tintColor: t.tabIconOn },
  navFriendBadge: { position: 'absolute', width: 8, height: 8, borderRadius: 4, top: -1, right: -1, backgroundColor: t.navSelectedDot, borderWidth: 1, borderColor: t.surface },
  tabLabel: { color: t.tabIcon, fontSize: 12, fontWeight: '400', marginTop: 3, paddingHorizontal: 2 },
  activeTabLabel: { color: t.glassTabOn, fontWeight: '600' },
  tabLabelDisabled: { color: t.disabledText },
  // 맨 배경(유리 밖) 위 작은 글자: ink만 (디자인가이드, 261216_11). 유리 위에서도 쓰는 스타일에 덧씌움
  onBareInk: { color: t.ink },
  eyebrow: { color: t.ink, fontSize: 10, fontWeight: '700', letterSpacing: 1.8, marginBottom: 10 },
  pageTitle: { color: t.ink, fontFamily: t.headingFamily, fontSize: 29, lineHeight: 38, fontWeight: '800', letterSpacing: -0.3 },
  pageDescription: { color: t.glassMuted, fontWeight: '700', fontSize: 14, lineHeight: 21, marginTop: 9, marginBottom: 22 },
  // 사진 위 화면 제목·안내를 받치는 유리 판(261221_29)
  pageIntroPanel: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 2, marginBottom: 16 },
  pageIntroDescription: { marginBottom: 14 },
  // 버튼 바탕·모서리(알약)·눌림은 GlassButton(src/components/GlassButton.tsx). 여기는 크기·여백만
  primaryButton: { minHeight: 52, marginTop: 4, marginBottom: 20, paddingHorizontal: 18 },
  primaryButtonText: { color: t.onPrimary, fontSize: 17, fontWeight: '700' },
  buttonContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryButton: { minHeight: 48, marginTop: 4, marginBottom: 20, paddingHorizontal: 18 },
  secondaryButtonText: { color: t.secondaryText, fontSize: 15, fontWeight: '700' },
  dangerButtonText: { color: t.dangerText },
  dangerIcon: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: t.dangerText, alignItems: 'center', justifyContent: 'center' },
  dangerIconText: { color: t.dangerText, fontSize: 11, lineHeight: 13, fontWeight: '800' },
  // 261222_42: 사진 위(floating) 위험 버튼 글자·! 아이콘
  dangerIconOnGlass: { borderColor: t.dangerOnGlass },
  dangerOnGlassText: { color: t.dangerOnGlass },
  compactButton: { flex: 1, marginBottom: 0 },
  accountCompactButton: { flex: 0, marginTop: 0, marginBottom: 0 },
  disabledButton: { borderColor: t.disabledBg, backgroundColor: t.disabledBg, boxShadow: 'none' },
  disabledButtonText: { color: t.disabledText },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 12 },
  sectionTitleRowInPanel: { paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
  sectionTitlePill: { flexDirection: 'row', alignSelf: 'flex-start', maxWidth: '100%', minHeight: 34, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 17 },
  sectionRefreshCircle: { width: 40, height: 40, borderRadius: 20, marginLeft: 8 },
  // 제목 줄 오른쪽 동작(여행 지출 내역의 `지출 추가`, 작업지시 41)
  sectionTitleAction: { marginLeft: 'auto', paddingLeft: 8 },
  sectionTitleActionButton: { minHeight: 44, marginTop: 0, marginBottom: 0, paddingHorizontal: 16 },
  sectionTitle: { flexShrink: 1, color: t.ink, fontFamily: t.headingFamily, fontSize: 16, fontWeight: '800' },
  sectionTrailing: { color: t.ink, fontSize: 12, fontWeight: '700', marginLeft: 8 },
  groupCard: { minHeight: 56, flexDirection: 'row', alignItems: 'center', backgroundColor: 'transparent', borderRadius: 16, paddingHorizontal: 12, marginVertical: 4, paddingVertical: 13 },
  // 제목 바로 옆(오른쪽 끝 아님): 오른쪽 위 끝은 개발 빌드의 Expo 도구 버튼(톱니)이 떠 있는 자리라 겹쳐 보였다(261217)
  groupInvitationRefreshButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  groupInvitationRefreshIcon: { color: t.ink, fontSize: 21, lineHeight: 26 },
  /** 로딩·오류 줄 유리 판(261218_28) */
  statusPanel: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 12 },
  statusPanelText: { flex: 1 },
  groupInvitationCard: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line, paddingVertical: 12 },
  groupActivityStatus: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  groupActivityEmpty: { color: t.ink, fontSize: 13, paddingVertical: 13 },
  groupActivityRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 12, borderRadius: 16, paddingHorizontal: 12, marginVertical: 4 },
  groupActivityDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: t.primary },
  groupActivityContent: { flex: 1 },
  groupActivityLabel: { color: t.ink, fontSize: 13, fontWeight: '600' },
  groupActivityExpense: { color: t.ink, fontSize: 13, lineHeight: 19, marginTop: 4 },
  groupActivityMeta: { color: t.glassMuted, fontWeight: '700', fontSize: 11, marginTop: 5 },
  groupActivityMore: { minHeight: 46, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  groupActivityMoreText: { color: t.link, fontSize: 13, fontWeight: '700' },
  groupInvitationAccept: { minWidth: 72, minHeight: 44, borderWidth: 1, borderColor: t.primary, borderRadius: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  groupInvitationAcceptText: { color: t.link, fontSize: 13, fontWeight: '700' },
  // 261222_42: 멤버 판(묶음 사이 14) + 판 안 칩(chipInPanel, 높이 36, 둥글기 18, 좌우 10, 간격 8, 그림자 없음)
  memberPanel: { paddingHorizontal: 16, paddingVertical: 14, marginBottom: 12, gap: 14 },
  groupActionGap: { marginBottom: 6 },
  memberChipFlow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  memberChip: { maxWidth: '100%', minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, ...chipInPanel(t), paddingHorizontal: 10, paddingVertical: 6 },
  memberChipPending: { borderColor: t.primary, backgroundColor: t.primaryPale },
  memberChipRemoved: { borderColor: t.line, backgroundColor: t.neutralPale },
  memberChipName: { maxWidth: 150, color: t.ink, fontSize: 13, fontWeight: '700', flexShrink: 1 },
  memberChipBadge: { color: t.chipOwnerText, fontSize: 11, fontWeight: '800' },
  memberChipMeta: { color: t.glassMuted, fontSize: 11, fontWeight: '700' },
  dashboardStatsRow: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  dashboardStat: { flex: 1, minWidth: 0, minHeight: 80, paddingHorizontal: 14, paddingVertical: 13, justifyContent: 'center' },
  dashboardStatLabel: { color: t.glassMuted, fontSize: 11, fontWeight: '700' },
  dashboardStatValue: { color: t.ink, fontSize: 19, fontWeight: '800', marginTop: 8 },
  dashboardStatValueCompact: { fontSize: 15 },
  dashboardStatUnit: { color: t.glassMuted, fontSize: 11, fontWeight: '700' },
  groupIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: t.primaryPale, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  groupIconText: { color: t.primaryPaleText, fontFamily: t.headingFamily, fontSize: 19, fontWeight: t.headingWeight },
  cardMain: { flex: 1 },
  cardTitle: { color: t.ink, fontFamily: t.headingFamily, fontSize: 17, fontWeight: '800' },
  cardDescription: { color: t.glassMuted, fontWeight: '700', fontSize: 12, lineHeight: 18, marginTop: 5 },
  chevron: { color: t.glassMuted, fontWeight: '700', fontSize: 24, marginLeft: 10 },
  tripCard: { backgroundColor: 'transparent', borderRadius: 16, paddingHorizontal: 12, marginVertical: 4, paddingVertical: 14 },
  tripRecordCard: { backgroundColor: 'transparent', borderRadius: 16, paddingHorizontal: 12, marginVertical: 4, paddingVertical: 14 },
  tripRecordTop: { flexDirection: 'row', alignItems: 'center' },
  tripRecordGroupIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: t.primaryPale, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  tripRecordGroupIconText: { color: t.primaryPaleText, fontFamily: t.headingFamily, fontSize: 14, fontWeight: t.headingWeight },
  tripRecordGroupName: { color: t.ink, fontSize: 12, fontWeight: '700' },
  tripRecordMemberCount: { color: t.glassMuted, fontWeight: '700', fontSize: 10, marginTop: 2 },
  tripRecordName: { color: t.ink, fontFamily: t.headingFamily, fontSize: 20, fontWeight: t.headingWeight, marginTop: 14 },
  tripRecordDate: { color: t.glassMuted, fontWeight: '700', fontSize: 11, marginTop: 5 },
  tripRecordFooter: { minHeight: 38, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: t.line, marginTop: 13, paddingTop: 10 },
  tripRecordExpenseCount: { color: t.glassMuted, fontSize: 11, fontWeight: '700' },
  tripRecordTotal: { color: t.ink, fontFamily: t.headingFamily, fontSize: 14, fontWeight: '400' },
  settlementStatusBadge: { minHeight: 26, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: 13, paddingHorizontal: 10, gap: 5 },
  completedBadge: glassChip(t, t.glassChipDone),
  openBadge: glassChip(t, t.glassChipWait),
  settlementStatusDot: { width: 6, height: 6, borderRadius: 3 },
  completedDot: { backgroundColor: t.success },
  openDot: { backgroundColor: t.warnText },
  settlementStatusBadgeText: { fontSize: 12, fontWeight: '700' },
  completedBadgeText: { color: t.glassChipDoneText },
  openBadgeText: { color: t.glassChipWaitText },
  tripRecordTrailing: { flexDirection: 'row', alignItems: 'center' },
  settlementTripTitle: { flex: 1, marginRight: 8 },
  tripCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tripDday: { alignSelf: 'flex-start', color: t.link, fontSize: 11, fontWeight: '700', marginTop: 6 },
  tripDdayChipText: { color: t.link, fontSize: 10, fontWeight: '700' },
  // 여행 상세의 상태 안내(활동 내역 없음·동기화 상태)를 담는 유리 판 — 사진 위 맨 글자 금지(261218_27)
  tripInfoCard: { paddingHorizontal: 14, paddingVertical: 4, marginBottom: 16 },
  tripInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  tripInfoText: { flex: 1 },
  tripDraftRow: { paddingHorizontal: 10 },
  tripDraftActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tripAmount: { color: t.link, fontSize: 12, fontWeight: '700', marginTop: 13 },
  mapCanvas: { height: 290, overflow: 'hidden', borderRadius: 10, backgroundColor: t.skeleton, marginBottom: 10, position: 'relative' },
  mapView: { flex: 1 },
  mapEmptyOverlay: { position: 'absolute', alignSelf: 'center', top: '42%', maxWidth: '78%', paddingHorizontal: 15, paddingVertical: 11, borderRadius: 10, backgroundColor: t.surface, alignItems: 'center' },
  mapEmptyOverlayTitle: { color: t.ink, fontSize: 12, fontWeight: '700' },
  mapEmptyOverlayText: { color: t.muted, fontWeight: '700', fontSize: 10, textAlign: 'center', marginTop: 3 },
  mapPrivacyNote: { color: t.ink, fontSize: 10, lineHeight: 15, marginBottom: 12 },
  mapPhotoThumb: { width: 46, height: 46, borderRadius: 6, backgroundColor: t.skeleton, marginRight: 10 },
  mapPhotoCoordinates: { color: t.ink, fontSize: 10, marginTop: 3 },
  destinationRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', backgroundColor: 'transparent', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line, paddingHorizontal: 3, paddingVertical: 11, marginBottom: 2 },
  settlementRecordCard: { backgroundColor: 'transparent', borderRadius: 16, paddingHorizontal: 12, marginVertical: 4, paddingVertical: 14 },
  settlementRecordSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 3 },
  emptyCard: { paddingVertical: 24, paddingHorizontal: 18, alignItems: 'center', marginBottom: 16 },
  emptyIcon: { width: 40, height: 40, tintColor: t.tabIcon, marginBottom: 10 },
  emptyTitle: { color: t.ink, fontFamily: t.headingFamily, fontSize: 17, fontWeight: t.headingWeight, textAlign: 'center' },
  emptyDescription: { color: t.glassMuted, fontWeight: '700', fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 7 },
  // PrimaryButton 아래 여백(20)을 판 안에서는 상쇄
  emptyAction: { alignSelf: 'stretch', marginTop: 14, marginBottom: -20 },
  field: { marginBottom: 14 },
  fieldLabel: { color: t.ink, fontSize: 13, fontWeight: '700', marginBottom: 6, marginTop: 2 },
  fieldHint: { color: t.ink, fontSize: 12, lineHeight: 18, marginTop: -3, marginBottom: 10 },
  // 입력칸 = GlassSurface field(오목한 유리, 흐림 없음)가 바탕·테두리, TextInput은 글자만
  inputShell: { borderRadius: t.radius.field },
  input: { minHeight: 52, paddingHorizontal: 15, color: t.fieldText ?? t.ink, fontSize: 16 },
  inputFocused: { borderWidth: 2, borderColor: t.focusEdge },
  inputError: { borderWidth: 2, borderColor: t.dangerText },
  fieldErrorText: { color: t.dangerText, fontSize: 13, lineHeight: 19, marginTop: 6 },
  inputWithAction: { position: 'relative', justifyContent: 'center' },
  inputWithActionInput: { paddingRight: ROW.iconButton + SPACE.smallGap },
  // 261222_54c 규격 4-2: 비밀번호 보기 버튼은 오른쪽 44 아이콘
  inputTrailingAction: { position: 'absolute', right: 0, top: 0, bottom: 0, width: ROW.iconButton, alignItems: 'center', justifyContent: 'center' },
  passwordEyeIcon: { width: 20, height: 14, borderWidth: 1.5, borderColor: t.ink, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  passwordEyePupil: { width: 5, height: 5, borderRadius: 3, backgroundColor: t.ink },
  passwordEyeSlash: { position: 'absolute', width: 24, height: 1.5, backgroundColor: t.ink, transform: [{ rotate: '45deg' }] },
  paymentPasteEntry: { marginBottom: 14 },
  paymentPasteButton: { minHeight: 48 },
  paymentPasteButtonText: { color: t.secondaryText, fontSize: 14, fontWeight: '800' },
  paymentPasteHint: { color: t.glassMuted, fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  amountLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amountSourceChip: { minHeight: 0, paddingVertical: 3, paddingHorizontal: 9, marginBottom: 4 },
  amountSourceChipText: { fontSize: 12 },
  amountInputRow: { minHeight: 52, borderRadius: t.radius.field, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center' },
  amountInput: { flex: 1, minHeight: 48, paddingVertical: 0, color: t.ink, fontSize: 17, fontWeight: '700' },
  amountCurrency: { color: t.ink, fontSize: 15, fontWeight: '700', marginLeft: 8 },
  inlineKeyboardDone: { minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' },
  inlineKeyboardDoneText: { color: t.link, fontSize: 13, fontWeight: '700' },
  quickAmountWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  quickAmountButton: { minWidth: '30%', minHeight: 48, flexGrow: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: t.secondaryBg, paddingHorizontal: 9 },
  quickAmountText: { color: t.link, fontSize: 12, fontWeight: '700' },
  multilineInput: { minHeight: 100, paddingTop: 14 },
  memberEntryRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 15 },
  groupFriendPicker: { backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.line, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 5, marginBottom: 16 },
  groupFriendChoiceRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
  groupFriendChoiceRowSelected: { backgroundColor: t.primaryPale },
  groupFriendCheckbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: t.fieldEdge, alignItems: 'center', justifyContent: 'center', backgroundColor: t.fieldBg },
  groupFriendCheckboxSelected: { backgroundColor: t.primary, borderColor: t.primary },
  groupFriendCheckboxMark: { color: t.onPrimary, fontSize: 13, lineHeight: 16, fontWeight: '800' },
  groupFriendChoiceName: { flex: 1, color: t.ink, fontSize: 13, fontWeight: '600' },
  groupFriendAddedLabel: { color: t.link, fontSize: 11, fontWeight: '700' },
  groupFriendPickerHint: { color: t.ink, fontSize: 10, lineHeight: 15, marginTop: 8, marginBottom: 8 },
  groupFriendAddButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primaryPale, borderRadius: 7, marginBottom: 6, paddingHorizontal: 12 },
  groupFriendAddButtonText: { color: t.primaryPaleText, fontSize: 14, fontWeight: '700' },
  groupOwnerMemberPreview: { minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginTop: -4, marginBottom: 20, borderRadius: 12, backgroundColor: t.primaryPale },
  groupOwnerBadge: { width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginRight: 10, backgroundColor: t.primary },
  groupOwnerBadgeText: { color: t.onPrimary, fontSize: 11, fontWeight: '800' },
  groupOwnerMemberName: { flex: 1, color: t.ink, fontSize: 14, fontWeight: '700' },
  groupOwnerMemberHint: { color: t.primaryPaleText, fontSize: 11, fontWeight: '700' },
  groupTitleText: { flex: 1 },
  memberEntryInput: { flex: 1 },
  editMemberInput: { flex: 1, marginVertical: 4, minWidth: 0 },
  memberAddButton: { minWidth: 56, minHeight: 48, borderRadius: 7, backgroundColor: t.primaryPale, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  memberAddButtonText: { color: t.primaryPaleText, fontSize: 14, fontWeight: '800' },
  memberList: { backgroundColor: 'transparent', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line, borderRadius: 0, paddingHorizontal: 4, marginBottom: 19 },
  memberListItem: { minHeight: 54, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
  memberListNumber: { width: 27, height: 27, borderRadius: 14, backgroundColor: t.primaryPale, alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  memberListNumberText: { color: t.primaryPaleText, fontSize: 11, fontWeight: '800' },
  memberListName: { flex: 1, color: t.ink, fontSize: 14, fontWeight: '700' },
  memberRemoveButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  memberRemoveText: { color: t.ink, fontSize: 23, lineHeight: 26 },
  memberHint: { color: t.ink, fontSize: 12, lineHeight: 18, marginTop: -3, marginBottom: 19 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  chip: { minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, paddingHorizontal: 15, ...glassChip(t, t.secondaryGlass) },
  // 고르는 칩의 선택 = primary 단색 + onPrimary (v3 구성안 §4)
  selectedChip: { backgroundColor: t.glassChipProgress, borderColor: t.glassTabOn },
  chipText: { color: t.ink, fontSize: 13, fontWeight: '700' },
  selectedChipText: { color: t.glassChipProgressText, fontWeight: '800' },
  settledNotePanel: { alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, marginBottom: 12 },
  expenseLockedNote: { color: t.ink, fontSize: 13, textAlign: 'center', marginBottom: 8 },
  dangerZone: { marginTop: 24 },
  editTripButton: { minWidth: 52, minHeight: 48, marginTop: 2, paddingHorizontal: 12, borderRadius: 24, backgroundColor: t.secondaryBg, alignItems: 'center', justifyContent: 'center' },
  editTripButtonText: { color: t.link, fontSize: 12, fontWeight: '700' },
  deleteGroupAction: { minHeight: 48, marginTop: 10, alignItems: 'center', justifyContent: 'center' },
  deleteGroupActionText: { color: t.dangerText, fontSize: 13, fontWeight: '700' },
  summaryLabel: { color: t.glassMuted, fontWeight: '700', fontSize: 13 },
  tripStatusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 6, flexWrap: 'wrap' },
  tripPhaseBadge: { minHeight: 24, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 12 },
  tripPhasePlanned: chipInPanel(t),
  // 261222_42: 여행 상세 요약 판 안 상태 칩 — 높이 26, 글자 12/700
  tripPhaseBadgeInPanel: { minHeight: 26, borderRadius: 13, paddingHorizontal: 10 },
  tripPhaseBadgeTextInPanel: { fontSize: 12, fontWeight: '700' },
  tripPhaseActive: glassChip(t, t.glassChipProgress),
  tripPhaseEnded: glassChip(t, t.secondaryGlass),
  tripPhaseBadgeText: { color: t.ink, fontSize: 10, fontWeight: '700' },
  settledDate: { color: t.glassMuted, fontWeight: '700', fontSize: 11 },
  expenseCard: { backgroundColor: 'transparent', borderRadius: 16, paddingHorizontal: 12, marginVertical: 4, paddingVertical: 13 },
  expenseTop: { flexDirection: 'row', alignItems: 'center' },
  expenseActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  expenseActionButton: { minWidth: 48, minHeight: 48, paddingHorizontal: 10, borderRadius: 24, backgroundColor: t.secondaryBg, alignItems: 'center', justifyContent: 'center' },
  expenseActionText: { color: t.link, fontSize: 11, fontWeight: '700' },
  expenseDeleteText: { color: t.warnText, fontSize: 11, fontWeight: '700' },
  expenseAmount: { color: t.ink, fontSize: 14, fontWeight: '800', marginLeft: 10 },
  settlementTotal: { padding: 18, marginTop: 14, marginBottom: 20 },
  settlementTotalMeta: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  settlementTotalAmount: { color: t.amount, fontSize: 32, lineHeight: 40, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 2 },
  formCard: { padding: 16, marginTop: 6, marginBottom: 16 },
  settlementStatusCard: { padding: 16, marginTop: 4, marginBottom: 20 },
  settlementStatusCardDone: { borderWidth: 1, borderColor: t.success },
  settlementStatusCopy: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  settlementStatusDescription: { flex: 1, color: t.glassMuted, fontWeight: '700', fontSize: 12, lineHeight: 18 },
  settlementStatusAction: { width: '100%', minHeight: 54, marginTop: 4, marginBottom: 20, paddingHorizontal: 18 },
  settlementDoneText: { flex: 1, color: t.successText, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  settlementStatusActionText: { color: t.onSuccess, fontSize: 17, fontWeight: '700' },
  balanceCard: { paddingHorizontal: 8, paddingVertical: 6, marginBottom: 21 },
  balanceRow: { minHeight: 55, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, paddingHorizontal: 12, marginVertical: 4 },
  lastRow: { borderBottomWidth: 0 },
  balanceName: { color: t.ink, fontSize: 14, fontWeight: '800' },
  balanceAmount: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  receive: { color: t.successText },
  pay: { color: t.warnText },
  even: { color: t.ink },
  transferCard: { paddingHorizontal: 8, paddingVertical: 6, marginBottom: 14 },
  transferRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderRadius: 16, paddingHorizontal: 12, marginVertical: 4 },
  transferRowMine: { backgroundColor: t.glassChipProgress },
  transferCopy: { flex: 1, minWidth: 0, gap: 3 },
  transferMineChip: { alignSelf: 'flex-start', minHeight: 24, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: t.primary, paddingHorizontal: 8 },
  transferMineChipText: { color: t.ink, fontSize: 12, fontWeight: '700' },
  transferArrow: { color: t.ink },
  mySettlementSummary: { color: t.ink, fontSize: 15, fontWeight: '700', lineHeight: 22, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: t.line },
  mySettlementAmount: { fontWeight: '800' },
  transferNumber: { width: 25, height: 25, borderRadius: 13, backgroundColor: t.primaryPale, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  transferNumberText: { color: t.primaryPaleText, fontSize: 11, fontWeight: '800' },
  transferText: { color: t.ink, fontSize: 13 },
  transferName: { color: t.ink, fontWeight: '800' },
  transferAmount: { color: t.amount, fontSize: 15, fontWeight: '800', marginLeft: 6, fontVariant: ['tabular-nums'] },
  transferAmountMine: { fontSize: 17 },
  transferConfirm: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10, borderWidth: 1, borderColor: t.success, borderRadius: 5, marginLeft: 8 },
  transferConfirmed: glassChip(t, t.glassChipDone),
  transferConfirmText: { color: t.successText, fontSize: 11, fontWeight: '700' },
  emptyTransfer: { color: t.ink, fontSize: 13, textAlign: 'center', paddingVertical: 20 },
  // 261222_45: 안내 줄은 안내 판 안 13/600, 줄 높이 19, 왼쪽 정렬
  settlementNote: { color: t.ink, fontSize: 13, fontWeight: '600', lineHeight: 19, textAlign: 'left' },
  settlementNotePanel: { paddingHorizontal: 16, paddingVertical: 12, gap: 6, marginBottom: 14 },
  // B안 규격 4-7·8-8·8-10: 작은 글자 버튼은 긴 버튼 위 가운데(간격 8), 아래 22
  // 1단계 캡처 피드백 2: 긴 버튼 좌우 24(규격 4-6) = 바 안쪽 8 + 여기 16
  bottomBarStack: { alignItems: 'center', gap: SPACE.smallGap, paddingBottom: LAYOUT.barBottom, paddingHorizontal: SPACE.side - LAYOUT.barSide },
  // ── 261222_53 B안 5화면 (홈·여행 상세·지출 입력·정산·사진 없는 여행). 수치는 src/theme/typography.ts ──
  bContent: { paddingBottom: SPACE.endWithBar },
  bCol: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side },
  bColRight: { maxWidth: undefined, paddingHorizontal: LAYOUT.rightPadX },
  bColLeftPane: { maxWidth: undefined },
  bLeftPane: { position: 'absolute', left: 0, overflow: 'hidden' },
  bRightPane: { position: 'absolute', right: 0, justifyContent: 'flex-end', paddingHorizontal: LAYOUT.rightPadX - SPACE.side },
  bHeaderShade: { position: 'absolute', left: 0, right: 0 },
  homeLead: { paddingTop: SPACE.titleTop, alignItems: 'center', justifyContent: 'center' },
  bLeadUnderHeader: { paddingTop: SPACE.titleTop - 14, alignItems: 'center' },
  bLeadAfterSky: { paddingTop: SPACE.titleTop, alignItems: 'center' },
  bLeadAfterPhoto: { paddingTop: SPACE.titleTop, alignItems: 'center' },
  bSkyNote: { marginTop: SPACE.smallGap },
  bTitle: { ...typeStyle('title', t.isDark), color: t.ink, textAlign: 'center', marginBottom: SPACE.titleToDesc },
  bMetaCenter: { ...typeStyle('meta', t.isDark), color: t.muted, textAlign: 'center' },
  bMetaStrong: { ...typeStyle('metaStrong', t.isDark), color: t.ink },
  bAmountLine: { marginTop: SPACE.smallGap },
  bSmallCenter: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.smallGap },
  bSmallNote: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.section },
  bStatusMuted: { color: t.muted },
  bStatusAccent: { color: t.accent },
  bStatusSuccess: { color: t.successText },
  bAccentText: { color: t.accent },
  bSuccessText: { color: t.successText },
  bDangerText: { color: t.danger },
  bInkText: { color: t.ink },
  bLong: { marginTop: SPACE.descToContent - SPACE.smallGap * 2 },
  bSmallRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.smallGap, marginTop: SPACE.smallGap },
  bSmallRowFlush: { justifyContent: 'flex-start', marginLeft: -ACTION.smallPadX },
  bBusyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.smallGap, marginTop: SPACE.smallGap },
  bSection: { marginTop: SPACE.section },
  bSectionTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', marginBottom: SPACE.sectionTitleBelow },
  bSectionCount: { ...typeStyle('meta', t.isDark), color: t.muted },
  bPressed: { backgroundColor: t.surfaceAlt },
  bTripRow: { marginBottom: SPACE.listRowGap },
  bRowPhoto: { width: '100%', aspectRatio: PHOTO.rowAspect },
  bRowName: { ...typeStyle('body', t.isDark), color: t.ink },
  bRowMeta: { ...typeStyle('meta', t.isDark), color: t.muted },
  bRowSmall: { ...typeStyle('small', t.isDark), color: t.muted },
  bRowAmount: { ...typeStyle('metaStrong', t.isDark), color: t.accent, fontVariant: ['tabular-nums'], textAlign: 'right' },
  bListRow: { minHeight: 64, paddingVertical: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  bListMain: { flex: 1, minWidth: 0 },
  bInlineActions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.smallGap, marginTop: 4, marginLeft: -16 },
  bActivityRow: { paddingVertical: SPACE.smallGap },
  bScenes: { marginTop: SPACE.section, gap: SPACE.scene },
  bThumbGrid: { marginTop: SPACE.section, flexDirection: 'row', flexWrap: 'wrap', gap: LAYOUT.thumbGap },
  bThumb: { borderRadius: B_RADIUS.smallPhoto, overflow: 'hidden', borderWidth: LAYOUT.selectedEdge, borderColor: 'transparent' },
  bThumbSelected: { borderColor: t.accent },
  bThumbImage: { width: '100%', height: '100%' },
  // 지출 입력 (규격 8-8)
  bWhatInput: { minHeight: FORM.whatHeight, paddingVertical: 8, fontSize: FORM.whatSize, lineHeight: 28, color: t.ink, textAlign: 'center', borderBottomWidth: 1, borderBottomColor: t.fieldEdge, marginTop: SPACE.smallGap },
  bWhatInputFocused: { borderBottomWidth: 2, borderBottomColor: t.accent },
  bChipScroll: { paddingHorizontal: SPACE.side, gap: SPACE.smallGap, marginTop: SPACE.sectionTitleBelow - SPACE.smallGap },
  bAmountBlock: { alignItems: 'center', marginTop: SPACE.titleTop },
  bAmountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
  bAmountInput: { color: t.ink, padding: 0, textAlign: 'right', minWidth: 30, fontVariant: ['tabular-nums'] },
  bAmountUnit: { ...typeStyle('amountXL', t.isDark), color: t.ink },
  bPickLabel: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.titleTop, marginBottom: SPACE.smallGap },
  bPillWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.smallGap },
  bKeypad: { marginTop: SPACE.titleTop },
  bWhatFit: { minHeight: FORM.fitWhatHeight, marginTop: 0, paddingVertical: 4 },
  bChipScrollFit: { marginTop: SPACE.smallGap },
  bAmountBlockFit: { marginTop: FORM.fitGap },
  bPickLabelFit: { marginTop: FORM.fitGap, marginBottom: FORM.fitLabelBelow },
  bPillWrapNarrow: { gap: FORM.narrowPillGap },
  bHintFit: { marginTop: FORM.fitHintTop },
  bKeypadFit: { marginTop: FORM.fitGap },
  bQuickAmountFit: { height: FORM.fitQuickHeight },
  // 261223_56: 글자 1.3배에서 "+20만원"이 잘리지 않게 넘치면 다음 줄로
  bQuickAmounts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: SPACE.smallGap, marginBottom: SPACE.smallGap },
  bQuickAmount: { height: FORM.chipHeight, paddingHorizontal: 4, borderRadius: FORM.chipHeight / 2, justifyContent: 'center' },
  bQuickAmountText: { ...typeStyle('meta', t.isDark), color: t.ink },
  // 정산 (규격 8-10)
  bAmountL: { ...typeStyle('amountL', t.isDark), color: t.ink, textAlign: 'center', fontVariant: ['tabular-nums'], marginTop: 4 },
  bRoll: { marginTop: SPACE.descToContent },
  bRollItem: { paddingVertical: SPACE.smallGap },
  bRollRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  bRollText: { ...typeStyle('list', t.isDark), color: t.ink, flex: 1, minWidth: 0 },
  bRollAmount: { ...typeStyle('list', t.isDark), color: t.ink, fontVariant: ['tabular-nums'] },
  bRollState: { ...typeStyle('small', t.isDark), color: t.muted },
  bRollAction: { alignSelf: 'flex-start', marginLeft: -16 },
  // 재점검 A3: 왼쪽 정렬 글 아래 작은 버튼은 글자 시작선에 맞춰 왼쪽
  bSmallActionLeft: { alignSelf: 'flex-start', marginLeft: -ACTION.smallPadX },
  bNotes: { marginTop: SPACE.titleTop, gap: SPACE.smallGap },
  bExpandRow: { minHeight: 56, marginTop: SPACE.section, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bTableRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: SPACE.smallGap },
  bTableName: { ...typeStyle('meta', t.isDark), color: t.ink, flex: 1.1, minWidth: 0 },
  bTableCell: { ...typeStyle('meta', t.isDark), color: t.ink, flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  bTableHead: { color: t.muted },
  // 아래 버튼 줄 (규격 4-7·8-2): [작은][긴][작은], 펼침이면 오른쪽 칸 안 긴 버튼 최대 320
  bBarLong: { maxWidth: LAYOUT.longMax },
  bBarLongInRow: { flex: 1, width: undefined },
  bBarLongTwoColumn: { maxWidth: LAYOUT.longMaxTwoColumn },
  bBarRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.smallGap, paddingHorizontal: 16 - LAYOUT.barSide, paddingBottom: LAYOUT.barBottom },
  bBarRowNarrow: { paddingHorizontal: 10 - LAYOUT.barSide, gap: 4 },
  bBarSide: { flexShrink: 0 },
  bBarSideEmpty: { width: FORM.pillMinWidth },
  // ── 261222_54a B안 나머지 화면 (규격 4-2·4-4·8-4~8-14) ──
  bPageLead: { paddingTop: SPACE.titleTop - 14, alignItems: 'center' },
  bFormTop: { marginTop: SPACE.descToContent - SPACE.smallGap * 2 },
  bListTop: { marginTop: SPACE.descToContent },
  bBandTop: { marginTop: SPACE.titleTop },
  bBandGap: { marginVertical: SPACE.smallGap },
  bColPane: { maxWidth: undefined },
  bRowCol: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center' },
  bRowText: { paddingTop: SPACE.rowTextTop },
  // 261223_55 (점검 2): 모임·여행 목록 사진 아래 글자 가운데(규격). 상태·금액 줄도 가운데로 모아 사이 16
  bRowTextCenter: { alignItems: 'center' },
  bAfterTitle: { marginTop: SPACE.descToContent },
  bBarReason: { paddingHorizontal: SPACE.side, paddingVertical: SPACE.smallGap },
  bTextCenter: { textAlign: 'center' },
  bRowLineCenter: { justifyContent: 'center', gap: SPACE.smallGap * 2 },
  bRowLine: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.smallGap },
  bScenePhoto: { width: '100%', aspectRatio: PHOTO.sceneAspect },
  // 261224_62 규격 8-7 모임 상세 '가' (왼쪽 정렬, 수치는 typography GROUP)
  gTitle: { ...typeStyle('title', t.isDark), color: t.ink },
  gFaceRow: { flexDirection: 'row', alignItems: 'center', marginTop: GROUP.faceRowTop, minHeight: GROUP.faceRowMin, gap: SPACE.smallGap },
  gFaceRowWrap: { flexDirection: 'column', alignItems: 'flex-start', gap: 0 },
  gFaceButton: { flexDirection: 'row', alignItems: 'center', gap: GROUP.faceGap, minHeight: GROUP.faceRowMin, borderRadius: GROUP.faceRowRadius, paddingRight: 8, flexShrink: 1, marginRight: 'auto' },
  gFaceSkeletons: { flexDirection: 'row' },
  gFaceSkeleton: { width: GROUP.faceLarge.circle + GROUP.faceLarge.ring * 2, height: GROUP.faceLarge.circle + GROUP.faceLarge.ring * 2, borderRadius: GROUP.faceLarge.circle, minHeight: 0 },
  gFaceCount: { ...typeStyle('body', t.isDark), color: t.ink, flexShrink: 0 },
  gInviteWrapped: { alignSelf: 'flex-start', marginLeft: -12 },
  gBand: { marginTop: 12 },
  gBusy: { ...typeStyle('small', t.isDark), color: t.muted, marginTop: SPACE.smallGap },
  gHeroTop: { marginTop: GROUP.heroTop },
  gPressedOpacity: { opacity: 0.86 },
  gCaption: { ...typeStyle('body', t.isDark), color: t.ink, marginTop: GROUP.captionTop },
  gAuthor: { ...typeStyle('small', t.isDark), color: t.muted, marginTop: GROUP.authorTop },
  gHeroTitle: { ...typeStyle('title', t.isDark), color: t.ink, marginTop: GROUP.heroTitleTop },
  gHeroTitleFirst: { marginTop: GROUP.heroTop },
  gMeta: { ...typeStyle('meta', t.isDark), color: t.muted, marginTop: GROUP.metaTop },
  gMetaAmount: { ...typeStyle('metaStrong', t.isDark), color: t.accent },
  gDateLine: { ...typeStyle('small', t.isDark), color: t.muted, marginTop: 2 },
  gThumbs: { flexDirection: 'row', gap: GROUP.thumbGap, marginTop: GROUP.thumbsTop },
  gThumb: { flex: 1 },
  gSectionTitle: { ...typeStyle('section', t.isDark), color: t.ink },
  gSectionCount: { ...typeStyle('meta', t.isDark), color: t.muted },
  gRowsTop: { marginTop: GROUP.rowsTop },
  gRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.side, paddingVertical: GROUP.rowPadY, width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center' },
  gRowPhoto: { borderRadius: GROUP.rowPhotoRadius, flexShrink: 0 },
  gRowText: { flex: 1, minWidth: 0, marginLeft: GROUP.rowPhotoGap },
  gRowAmount: { ...typeStyle('metaStrong', t.isDark), color: t.accent, fontVariant: ['tabular-nums'] },
  gWideGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GROUP.wideRowGap, rowGap: GROUP.wideRowLineGap, marginTop: GROUP.rowsTopWide },
  gWideCell: {},
  gWideCellPhoto: { height: GROUP.wideRowPhotoH, borderRadius: GROUP.rowPhotoRadius },
  gWideCellName: { marginTop: GROUP.wideRowTextTop },
  // 261224_62 규격 8-6·8-1: 모임 목록 얼굴 줄, 홈 "모임 · 멤버 N명"
  bGroupListFaces: { marginTop: GROUP.listFaceGap, alignItems: 'center' },
  bGroupListLine: { marginTop: GROUP.listFaceGap },
  bGroupWideRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: ROW.selectedInset, padding: 12, borderRadius: ROW.selectedRadius, marginBottom: 4 },
  bGroupWideSelected: { backgroundColor: t.selected },
  bGroupWidePhoto: { width: 84, height: 84, borderRadius: GROUP.rowPhotoRadius, overflow: 'hidden' },
  bGroupWideText: { flex: 1, minWidth: 0, marginLeft: 14 },
  bGroupWideFaces: { marginTop: GROUP.listFaceGapWide, alignItems: 'flex-start' },
  bGroupWideLine: { marginTop: GROUP.listFaceGapWide },
  // 261224_64 탭 첫 화면(앨범)·여행 상세 (규격 4-12~4-14, 8-1, 8-2, 8-4, 8-6, 8-12)
  bTabLead: { paddingTop: SPACE.titleTop - 14 },
  bTabInvites: { marginTop: TAB.inviteTop, marginBottom: TAB.inviteBelow - TAB.albumTopGroups },
  bTabAlbumGroups: { marginTop: TAB.albumTopGroups },
  bTabAlbumTrips: { marginTop: TAB.albumTopTrips },
  bTabPaste: { marginTop: TAB.pasteTop, alignItems: 'flex-start' },
  bSectionTitleLeft: { ...typeStyle('section', t.isDark), color: t.ink, marginBottom: SPACE.sectionTitleBelow },
  bAlbumListCell: { flexDirection: 'row', alignItems: 'flex-start', columnGap: GROUP.rowPhotoGap },
  bAlbumListText: { flex: 1, minWidth: 0 },
  bAlbumFaces: { marginTop: TAB.faceTop, marginBottom: TAB.faceBelow },
  bFriendTabs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: TAB.friendTabGap, marginTop: TAB.friendTabsTop, marginLeft: -TAB.friendTabPadX },
  bFriendTab: { minHeight: TAB.friendTabHeight, paddingHorizontal: TAB.friendTabPadX, justifyContent: 'center', borderRadius: TAB.friendTabHeight / 2 },
  bFriendTabText: { ...typeStyle('buttonSm', t.isDark), color: t.muted },
  bFriendTabSelected: { color: t.ink, fontWeight: t.isDark ? '500' : '600' },
  bFriendTabDot: { position: 'absolute', top: 8, right: 4, width: TAB.dot, height: TAB.dot, borderRadius: TAB.dot / 2, backgroundColor: t.accent },
  bFriendAlbum: { marginTop: TAB.friendAlbumTop },
  bInkLine: { ...typeStyle('meta', t.isDark), color: t.ink },
  bTextLeft: { textAlign: 'left' },
  bLeadLeft: { alignItems: 'flex-start' },
  bHomeName: { alignSelf: 'stretch', marginBottom: SPACE.titleToDesc },
  bHomeDate: { ...typeStyle('meta', t.isDark), color: t.ink },
  bTripLead: { paddingTop: SPACE.titleTop - 14 },
  bTripDate: { ...typeStyle('body', t.isDark), color: t.ink, marginTop: TAB.detailDateTop },
  bTripPlace: { ...typeStyle('meta', t.isDark), color: t.ink },
  bTripPeople: { flexDirection: 'row', alignItems: 'center', columnGap: TAB.detailFaceGap, minHeight: ACTION.smallHeight, marginTop: TAB.detailPeopleTop, alignSelf: 'flex-start', maxWidth: '100%' },
  bTripPeoplePressed: { opacity: TAB.pressedOpacity },
  bTripPeopleText: { ...typeStyle('meta', t.isDark), color: t.ink, flexShrink: 1 },
  bTripSpendRow: { flexDirection: 'row', alignItems: 'center', columnGap: SPACE.smallGap * 2, marginTop: TAB.detailSpendTop },
  bTripSpendRowStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  bTripSpend: { flex: 1, minWidth: 0, minHeight: TAB.filled.height, justifyContent: 'center', borderRadius: TAB.spendRadius },
  bTripSpendPressed: { backgroundColor: t.surfaceAlt },
  bTripAmount: { fontSize: TAB.spendAmount.size, lineHeight: TAB.spendAmount.line, fontWeight: t.isDark ? '400' : '500', color: t.ink, fontVariant: ['tabular-nums'] },
  bTripJump: { flexDirection: 'row', alignItems: 'center', columnGap: 2 },
  bTripFilledStacked: { marginTop: TAB.spendWrapTop },
  bTripRowWrap: { marginTop: TAB.detailRowTop },
  // 261225_66a "누가 쏠까?" 한 줄 자리 (WHO_PAYS)
  whoPaysTrip: { marginTop: WHO_PAYS.tripTop },
  whoPaysHome: { marginTop: WHO_PAYS.homeTop },
  whoPaysHomeAfterSmall: { marginTop: WHO_PAYS.homeTopAfterSmall },
  bTripRow6: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -TAB.detailRowPadX },
  bTripRowButton: { paddingHorizontal: TAB.detailRowPadX },
  bTripLock: { marginTop: TAB.detailLockTop },
  bTripDraftBand: { marginTop: TAB.detailDraftTop },
  bTripPhotosTop: { marginTop: TAB.detailPhotosTop },
  bTripSkyNote: { marginTop: TAB.detailSkyNoteTop },
  bAlbumSmallInk: { ...typeStyle('small', t.isDark), color: t.ink },
  bAlbumMoneyRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: TAB.statusGap },
  bAlbumMoney: { ...typeStyle('metaStrong', t.isDark), color: t.ink, fontVariant: ['tabular-nums'] },
  bHomeGroupLine: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: 4 },
  bGroupSelected: { backgroundColor: t.selected, borderRadius: ROW.selectedRadius, marginHorizontal: ROW.selectedInset, overflow: 'hidden', paddingBottom: 16 },
  bCreateBlock: { marginTop: SPACE.descToContent - SPACE.listRowGap, alignItems: 'center', paddingHorizontal: SPACE.side },
  bSkeletonRow: { height: ROW.min, borderRadius: B_RADIUS.band, backgroundColor: t.skeleton },
  bWarnText: { color: t.warnText },
  bIconButton: { width: ROW.iconButton, height: ROW.iconButton, alignItems: 'center', justifyContent: 'center' },
  bPressedRound: { backgroundColor: t.surfaceAlt, borderRadius: ROW.iconButton / 2 },
  bIconText: { ...typeStyle('section', t.isDark), color: t.ink },
  bEntryRow: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.smallGap },
  bEntryField: { flex: 1, minWidth: 0 },
  bEntryAction: { marginBottom: ROW.fieldGap },
  bField: { marginBottom: ROW.fieldGap },
  bFieldLabel: { ...typeStyle('small', t.isDark), color: t.muted },
  bFieldShell: { borderRadius: 0, backgroundColor: 'transparent', borderBottomWidth: 1, borderColor: t.fieldEdge },
  bFieldFocused: { borderBottomWidth: 2, borderColor: t.accent },
  bFieldError: { borderBottomWidth: 2, borderColor: t.danger },
  bFieldInput: { ...typeStyle('body', t.isDark), minHeight: ROW.fieldHeight, paddingHorizontal: 0, paddingVertical: 0, color: t.ink },
  bFieldMulti: { minHeight: ROW.fieldMulti, paddingTop: SPACE.smallGap },
  bFieldErrorText: { ...typeStyle('small', t.isDark), color: t.danger, marginTop: 4 },
  bAvatarPress: { alignSelf: 'center', borderRadius: ROW.avatarL / 2 },
  bTitleAfterAvatar: { marginTop: SPACE.titleTop - SPACE.smallGap * 2 },
  bSmallCenterTight: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
  bIdText: { ...typeStyle('body', t.isDark), fontSize: ROW.idSize, letterSpacing: ROW.idTrack, color: t.ink, textAlign: 'center', fontVariant: ['tabular-nums'] },
  bSwatch: { width: ROW.swatch, height: ROW.swatch, borderRadius: B_RADIUS.smallPhoto, overflow: 'hidden' },
  bSwatchEmpty: { width: ROW.swatch, height: ROW.swatch },
  bNoticeRow: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', marginBottom: ROW.notificationGap },
  bNoticeMain: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: SPACE.side - ROW.dot - SPACE.smallGap, paddingVertical: SPACE.smallGap, gap: SPACE.smallGap },
  bNoticeDotSlot: { width: ROW.dot, paddingTop: (TYPE_BODY_LINE - ROW.dot) / 2 },
  bNoticeDot: { width: ROW.dot, height: ROW.dot, borderRadius: ROW.dot / 2, backgroundColor: t.accent },
  bNoticeUnread: { fontWeight: t.isDark ? '500' : '600' },
  bNoticeActions: { flexDirection: 'row', flexWrap: 'wrap', paddingLeft: SPACE.side - 16, gap: 4 },
  bSheetRow: { paddingHorizontal: 0 },
  bProgressTrack: { height: ROW.progress, borderRadius: ROW.progress / 2, backgroundColor: t.line, overflow: 'hidden', marginVertical: SPACE.smallGap },
  bProgressFill: { height: '100%', backgroundColor: t.accent },
  bIntroContent: { paddingBottom: SPACE.endWithBar },
  // ── 261222_54c 로그인·가입·비밀번호·앱 전체 상태 (규격 8-15·8-17) ──
  bAuthContent: { flexGrow: 1, paddingBottom: SPACE.endWithBar },
  bAuthContentPlain: { paddingTop: LAYOUT.headerBar },
  bAuthHeader: { position: 'relative', height: LAYOUT.headerBar + SPACE.smallGap },
  bLoginPhoto: { width: '100%', overflow: 'hidden', backgroundColor: t.skeleton },
  bLoginPhotoFade: { bottom: 0, height: STATE.loginPhotoFade },
  bAuthLead: { paddingTop: SPACE.titleTop, alignItems: 'center' },
  bAuthMark: { marginBottom: 10 },
  bAuthBackRow: { flexDirection: 'row', marginLeft: -(ROW.iconButton - ROW.checkIcon) / 2 },
  bAuthForm: { marginTop: SPACE.descToContent - SPACE.smallGap * 2 },
  bAuthBand: { marginBottom: SPACE.smallGap * 2 },
  bAuthTimer: { marginTop: -ROW.fieldGap + SPACE.smallGap, marginBottom: SPACE.smallGap * 2 },
  bAuthSmall: { alignSelf: 'center', marginTop: SPACE.smallGap },
  bAuthSmallTight: { alignSelf: 'center' },
  bAuthSwitch: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: SPACE.smallGap },
  bAuthForgot: { alignSelf: 'flex-end', marginRight: -16, marginTop: -ROW.fieldGap + 4, marginBottom: SPACE.smallGap * 2 },
  bAuthMatch: { marginTop: -ROW.fieldGap + 4, marginBottom: SPACE.smallGap * 2 },
  bAuthMessage: { marginTop: SPACE.smallGap * 2 },
  bAuthSocialHead: { marginTop: SPACE.titleTop, marginBottom: SPACE.smallGap },
  bAuthDiag: { marginTop: SPACE.smallGap * 2, alignItems: 'center' },
  bAuthDiagBody: { marginTop: SPACE.smallGap, alignItems: 'center' },
  bAuthInviteName: { marginTop: SPACE.descToContent - SPACE.smallGap * 2, marginBottom: SPACE.titleToDesc },
  bOtpInput: { fontSize: STATE.otpSize, lineHeight: Math.round(STATE.otpSize * 1.35), letterSpacing: STATE.otpTrack, textAlign: 'center' },
  bReqList: { marginTop: -ROW.fieldGap + SPACE.smallGap, marginBottom: ROW.fieldGap },
  bReqRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.smallGap },
  bReqMark: { ...typeStyle('small', t.isDark), width: STATE.reqMark, color: t.muted, textAlign: 'center' },
  bEmailRow: { minHeight: ROW.fieldHeight, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: t.fieldEdge },
  bEmailLocal: { ...typeStyle('body', t.isDark), flex: 1, minWidth: 40, minHeight: ROW.fieldHeight, color: t.ink, paddingHorizontal: 0, paddingVertical: 0 },
  bEmailCustom: { ...typeStyle('body', t.isDark), flex: 1, minWidth: 0, minHeight: ROW.fieldHeight, color: t.ink, paddingHorizontal: 0, paddingVertical: 0 },
  bEmailAt: { ...typeStyle('body', t.isDark), color: t.muted, marginHorizontal: 4 },
  bEmailDomain: { minHeight: ROW.iconButton, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 4, borderRadius: ROW.iconButton / 2 },
  bEmailChevron: { ...typeStyle('body', t.isDark), color: t.ink, width: ROW.checkIcon, textAlign: 'center' },
  bSocialStack: { gap: SPACE.smallGap + 4, width: '100%', maxWidth: LAYOUT.longMax, alignSelf: 'center' },
  bSocialButton: { width: '100%', minHeight: STATE.socialHeight, borderRadius: STATE.socialRadius, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.side },
  bKakaoButton: { backgroundColor: SOCIAL_BRAND.kakao.bg },
  bGoogleButton: { backgroundColor: SOCIAL_BRAND.google.bg, borderWidth: 1, borderColor: SOCIAL_BRAND.google.edge },
  bSocialDim: { opacity: 0.6 },
  bSocialMark: { position: 'absolute', left: SPACE.side - 4, width: STATE.socialMark, height: STATE.socialMark, alignItems: 'center', justifyContent: 'center' },
  bKakaoMarkText: { color: SOCIAL_BRAND.kakao.mark, fontSize: 17, fontWeight: '700' },
  bGoogleMarkText: { color: SOCIAL_BRAND.google.mark, fontSize: 18, fontWeight: '700' },
  bSocialText: { ...typeStyle('buttonSm', t.isDark), fontWeight: '600' },
  bKakaoText: { color: SOCIAL_BRAND.kakao.text },
  bGoogleText: { color: SOCIAL_BRAND.google.text },
  homeCoverAdd: { marginBottom: ACTION.quickGapBelow },
  groupsCreateSmall: { marginBottom: ACTION.quickGapBelow },
  settledLockLine: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: t.successPale },
  settledLockText: { color: t.successText, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  storageGate: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28 },
  storageGateTitle: { color: t.ink, fontSize: 17, fontWeight: '800', textAlign: 'center', marginTop: 16 },
  storageGateDescription: { color: t.ink, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 10, marginBottom: 12 },
  storageWarning: { backgroundColor: t.warnPale, borderRadius: 12, padding: 12, marginBottom: 14 },
  storageWarningText: { color: t.ink, fontSize: 12, lineHeight: 18 },
});

const useAppStyles = makeStyleHook(createAppStyles);
// 훅 밖(AppContent의 로그인 사진 화면)에서 고정 테마 객체로 스타일을 얻을 때. 테마 객체별 1회 생성
const appStylesCache = new WeakMap<Theme, ReturnType<typeof createAppStyles>>();
function appStylesFor(t: Theme) {
  let cached = appStylesCache.get(t);
  if (!cached) {
    cached = createAppStyles(t);
    appStylesCache.set(t, cached);
  }
  return cached;
}





