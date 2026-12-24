// 모임 상세 '가'·겹친 얼굴·모임 고르기 시트의 보이는 값 (작업지시 261224_62, 규격 B안_규격.md 4-4·8-7·8-7-1).
// 표시만 한다: 저장된 여행 상태·순서를 바꾸지 않는다. 홈·여행 탭 순서에는 쓰지 않는다(모임 상세 전용).
// React Native import 금지 — scripts/group-detail-view.test.mjs가 직접 읽는다.
import type { Trip, TripPhoto } from './models';
import { parseTripDays, tripPlanLine } from './bScreens.ts';
import { tripDisplayPhase, type TripDisplayPhase } from './tripInProgress.ts';
import { tripNameA11y, tripTimeLabel } from './tripTimeLabel.ts';
import { getTripCoverPhoto } from './tripCoverPhoto.ts';
import { isLargeFontScale } from './fontScale.ts';

const won = (amount: number) => `${new Intl.NumberFormat('ko-KR').format(amount)}원`;

// ── 겹친 얼굴 (4-4) ──
export type FaceItem<T> = { kind: 'face'; member: T } | { kind: 'more'; count: number };

/** 참여 중인 멤버를 명단 순서대로. 최대를 넘으면 마지막 원을 "+N"으로 (8명·최대 5 → 얼굴 4 + "+4") */
export function faceStack<T>(members: readonly T[], max: number): FaceItem<T>[] {
  if (max <= 0) return [];
  if (members.length <= max) return members.map((member) => ({ kind: 'face', member }));
  const shown = members.slice(0, max - 1).map((member): FaceItem<T> => ({ kind: 'face', member }));
  return [...shown, { kind: 'more', count: members.length - (max - 1) }];
}

/** 얼굴 줄 읽어 주는 이름: "멤버 5명 보기" / "멤버 5명, 수락 대기 1명 보기" */
export function faceRowLabel(activeCount: number, pendingCount: number): string {
  return pendingCount > 0 ? `멤버 ${activeCount}명, 수락 대기 ${pendingCount}명 보기` : `멤버 ${activeCount}명 보기`;
}

// ── 큰 여행 고르기 (8-7) ──
const PHASE_RANK: Record<TripDisplayPhase, number> = { inProgress: 0, planned: 1, ended: 2 };

function startUtc(trip: Pick<Trip, 'dateRange'>): number | null {
  return parseTripDays(trip.dateRange)?.start.utc ?? null;
}

/**
 * 모임 상세 여행 순서: 여행 중(시작일 늦은 것 먼저) → 예정(가까운 것 먼저, 날짜 못 읽으면 맨 뒤) → 끝난 것(최근 먼저).
 * 같으면 지금 목록 순서. 첫째가 큰 여행, 나머지가 아래 목록.
 */
export function orderGroupTrips<T extends Pick<Trip, 'dateRange' | 'startedAt' | 'endedAt' | 'settledAt'>>(trips: readonly T[], now: Date): { hero: T | null; rest: T[]; restTitle: '지난 여행' | '다른 여행' } {
  const rows = trips.map((trip, index) => ({ trip, index, phase: tripDisplayPhase(trip, now), start: startUtc(trip) }));
  rows.sort((a, b) => {
    const rank = PHASE_RANK[a.phase] - PHASE_RANK[b.phase];
    if (rank !== 0) return rank;
    if (a.start === null || b.start === null) {
      if (a.start !== b.start) return a.start === null ? 1 : -1;
      return a.index - b.index;
    }
    const diff = a.phase === 'planned' ? a.start - b.start : b.start - a.start;
    return diff !== 0 ? diff : a.index - b.index;
  });
  const [first, ...others] = rows;
  return {
    hero: first?.trip ?? null,
    rest: others.map((row) => row.trip),
    restTitle: others.every((row) => row.phase === 'ended') ? '지난 여행' : '다른 여행',
  };
}

/** "2026. 10. 16 — 10. 18" (하루면 시작일만, 해가 다르면 끝에도 연도) */
export function compactDateRange(dateRange: string): string {
  const days = parseTripDays(dateRange);
  if (!days) return dateRange;
  const two = (n: number) => String(n).padStart(2, '0');
  const start = `${days.start.year}. ${two(days.start.month)}. ${two(days.start.day)}`;
  if (days.end.utc === days.start.utc) return start;
  const end = days.end.year !== days.start.year ? `${days.end.year}. ${two(days.end.month)}. ${two(days.end.day)}` : `${two(days.end.month)}. ${two(days.end.day)}`;
  return `${start} — ${end}`;
}

export type HeroView = {
  phase: TripDisplayPhase;
  /** 6 제목 */
  title: string;
  /** 7 설명: lead + amount(metaStrong accent). amount 없으면 lead만 */
  lead: string;
  amount?: string;
  /** 지난 것만: 7 아래 small 날짜 */
  dateLine?: string;
  /** 큰 사진 (없으면 하늘) */
  cover?: TripPhoto;
  /** 8 작은 사진: 대표를 뺀 최근 3장(사진 3장이면 2장). 1·2장이면 빈 목록 */
  thumbs: TripPhoto[];
  /** 사진은 있지만 이 기기에서 읽을 수 있는 것이 없음(파일 없음·읽기 실패) → 낮은 하늘 + 안내 (261224_63) */
  photosUnreadable: boolean;
};

/** 이 기기에서 보여 줄 수 있는 사진: 파일 주소가 있고 읽기에 실패하지 않은 것 */
export function isPhotoReadable(photo: Pick<TripPhoto, 'uri'>, failedUris?: ReadonlySet<string>): boolean {
  return Boolean(photo.uri) && !failedUris?.has(photo.uri);
}

/** 규격 8-7 상태별 모습 (제목은 홈 8-1과 같은 규칙) */
export function heroView(trip: Pick<Trip, 'name' | 'dateRange' | 'destination' | 'detailAddress' | 'startedAt' | 'endedAt' | 'settledAt' | 'expenses' | 'photos' | 'coverPhotoId'>, now: Date, failedUris?: ReadonlySet<string>): HeroView {
  const photos = trip.photos ?? [];
  // 대표 사진을 읽을 수 없으면 읽을 수 있는 다른 사진을 대표로(저장된 대표는 바꾸지 않음, 보이는 것만)
  const readable = photos.filter((photo) => isPhotoReadable(photo, failedUris));
  const photosUnreadable = photos.length > 0 && readable.length === 0;
  const total = trip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const phase = tripDisplayPhase(trip, now);
  // 261224_64 규격 4-12: 이름 + 오른쪽 끝 표시와 같은 말(읽어 주기용). 화면 제목은 TimedName이 그린다
  const title = tripNameA11y(trip.name, tripTimeLabel(trip, now));
  const cover = getTripCoverPhoto(readable, trip.coverPhotoId);
  const others = cover ? readable.filter((photo) => photo.id !== cover.id) : [];
  const thumbs = readable.length >= 3 ? others.slice(-3).reverse() : [];
  if (phase === 'planned') {
    const where = [trip.destination, trip.detailAddress].filter(Boolean).join(' ');
    const plan = tripPlanLine(trip.dateRange) ?? trip.dateRange;
    return { phase, title, lead: where ? `${plan} · ${where}` : plan, cover, thumbs, photosUnreadable };
  }
  const dateLine = phase === 'ended' ? compactDateRange(trip.dateRange) : undefined;
  if (photos.length === 0) {
    return total === 0
      ? { phase, title, lead: '아직 사진과 지출이 없어요', dateLine, cover, thumbs, photosUnreadable }
      : { phase, title, lead: '', amount: won(total), dateLine, cover, thumbs, photosUnreadable };
  }
  return { phase, title, lead: `사진 ${photos.length}장, `, amount: won(total), dateLine, cover, thumbs, photosUnreadable };
}

/** 여행 0개 (8-7 상태별 모습) */
export const EMPTY_GROUP_HERO = { title: '첫 여행을 떠나 볼까요?', lead: '날짜와 총무를 정해 첫 여행을 만들어 보세요.' } as const;

/** 큰 여행 읽어 주는 이름: "강릉 바다, 둘째 날, 사진 14장, 1,301,600원, 여행 열기" + 한마디 */
export function heroAccessibilityLabel(view: Pick<HeroView, 'title' | 'lead' | 'amount' | 'dateLine'>, caption?: { speaker?: string; text?: string }): string {
  const meta = `${view.lead}${view.amount ?? ''}`.replace(/,\s*$/, '');
  const parts = [view.title, meta, view.dateLine, '여행 열기'].filter(Boolean);
  const head = parts.join(', ');
  if (!caption?.text) return head;
  return `${head}. ${caption.speaker ? `${caption.speaker}의 한마디` : '한마디'}, ${caption.text}`;
}

export type GroupTripRowView = { date: string; amount?: string; status: string; tone: 'success' | 'accent' | 'muted' };

/** 지난 여행 줄: 날짜 / 금액(예정 0원이면 없음) / 상태(정산 완료 success, 여행 중 accent, 예정 "D-7" = tripTimeLabel) */
export function groupTripRow(trip: Pick<Trip, 'dateRange' | 'startedAt' | 'endedAt' | 'settledAt' | 'expenses'>, now: Date, startOnly = false): GroupTripRowView {
  const phase = tripDisplayPhase(trip, now);
  const total = trip.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const days = parseTripDays(trip.dateRange);
  const date = startOnly && days ? compactDateRange(trip.dateRange).split(' — ')[0] : compactDateRange(trip.dateRange);
  if (trip.settledAt) return { date, amount: won(total), status: '정산 완료', tone: 'success' };
  if (phase === 'inProgress') return { date, amount: won(total), status: '여행 중', tone: 'accent' };
  if (phase === 'planned') {
    // 261224_64 규격 4-12: 표시는 모든 화면이 tripTimeLabel 하나로(휴대폰 날짜 기준 "D-7", 날짜 못 읽으면 "예정")
    return { date, amount: total > 0 ? won(total) : undefined, status: tripTimeLabel(trip, now)?.text ?? '여행 예정', tone: 'muted' };
  }
  return { date, amount: won(total), status: trip.endedAt ? '여행 종료' : '정산 대기', tone: 'muted' };
}

// ── 큰 사진 높이 (8-7) ──
/** 접음 47%(240~430), 펼침 39%(240~330). 글자 1.3배 이상이면 접음 40%·펼침 34% */
export function heroPhotoHeight(windowHeight: number, wide: boolean, fontScale: number): number {
  const large = isLargeFontScale(fontScale);
  const ratio = wide ? (large ? 0.34 : 0.39) : (large ? 0.4 : 0.47);
  const max = wide ? 330 : 430;
  return Math.round(Math.min(max, Math.max(240, windowHeight * ratio)));
}
