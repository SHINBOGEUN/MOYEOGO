// 사진 한마디 화면 글자·칸 계산 (작업지시 261223_59c, 구성안 1·2·3절). 순수 함수만.
// React Native import 금지 — scripts/photo-note-view.test.mjs가 직접 읽는다.
import type { TripPhoto } from './models';
import { photoDateTimeLabel } from './photoDate.ts';
import { effectivePhotoCaption, effectivePhotoTakenOn, effectivePhotoTakenTime, PHOTO_CAPTION_MAX, photoNoteSaveState } from './photoNote.ts';
import { hasFinalConsonant } from './tripBet.ts';

function isDraft(photo: TripPhoto) {
  return photo.version === undefined && !photo.storageKey && Boolean(photo.uri);
}

/** "민지가" / "하린이" (받침에 맞춘 주격 조사) */
export function nameWithSubject(name: string): string {
  return `${name}${hasFinalConsonant(name) ? '이' : '가'}`;
}

export type CaptionView = {
  /** 보일 한마디(없으면 undefined) */
  text?: string;
  /** 쓴 사람 줄: 이름 · 나간 멤버. 기기 전용 모임이거나 이름을 모르면 undefined */
  author?: string;
  /** "아직 모임에 저장 안 됨" (쓴 사람 자리, warnText) */
  unsaved: boolean;
  /** 화면 읽어 주기용 이름(없으면 undefined) */
  speaker?: string;
};

/**
 * 사진 아래 한마디·쓴 사람 줄. groupShared=false(이 폰에만 있는 모임)는 이름 줄 없음.
 * 내가 저장 대기로 둔 글은 내 이름(myName), 저장된 글은 서버가 준 이름.
 */
export function captionView(photo: TripPhoto, groupShared: boolean, myName?: string): CaptionView {
  const text = effectivePhotoCaption(photo);
  if (!text) return { unsaved: false };
  if (!groupShared) return { text, unsaved: false };
  const pendingMine = Boolean(photo.pendingNote?.caption?.text);
  const unsaved = pendingMine && photoNoteSaveState(photo).caption === 'unsaved';
  const name = pendingMine ? myName : photo.note?.captionMemberName;
  const left = !pendingMine && photo.note?.captionMemberActive === false;
  return { text, unsaved, speaker: name || undefined, author: name ? left ? `${name} · 나간 멤버` : name : undefined };
}

/** 내가 쓴 글인가(지우기 확인 창 문구). 기기 전용 모임은 늘 내 글. */
export function isMyCaption(photo: TripPhoto, groupShared: boolean, myMemberId?: string): boolean {
  if (!groupShared) return true;
  if (photo.pendingNote?.caption?.text) return true;
  return Boolean(myMemberId && photo.note?.captionMemberId === myMemberId);
}

/** 한마디 지우기 확인 창 본문 (구성안 3-1) */
export function clearCaptionMessage(photo: TripPhoto, groupShared: boolean, myMemberId?: string): string {
  if (isMyCaption(photo, groupShared, myMemberId)) return '지우면 모임의 누구나 새로 쓸 수 있어요.';
  const name = photo.note?.captionMemberName;
  return name ? `${nameWithSubject(name)} 쓴 글이에요. 지우면 되돌릴 수 없어요.` : '다른 멤버가 쓴 글이에요. 지우면 되돌릴 수 없어요.';
}

/** 화면 읽어 주기: "첫째 날 사진, 민지의 한마디, {글}" / "…, 한마디 없음" */
export function photoAccessibilityLabel(dayTitle: string | undefined, view: CaptionView): string {
  const head = dayTitle ? `${dayTitle} 사진` : '사진';
  if (!view.text) return `${head}, 한마디 없음`;
  return view.speaker ? `${head}, ${view.speaker}의 한마디, ${view.text}` : `${head}, 한마디, ${view.text}`;
}

/** 크게 보기 상태 줄: "10월 16일 금요일 오후 5:09 · 나만 보기 · 위치 있음". 좌표 숫자는 쓰지 않는다. */
export function photoStatusText(photo: TripPhoto, groupShared: boolean): string {
  const parts = [photoDateTimeLabel(effectivePhotoTakenOn(photo), effectivePhotoTakenTime(photo))];
  if (groupShared && isDraft(photo)) parts.push('나만 보기');
  if (photo.latitude !== undefined && photo.longitude !== undefined) parts.push('위치 있음');
  return parts.join(' · ');
}

/** 쓰기 칸 글자 수: 40자부터 "48/60", 넘으면 "63/60 · 60자까지 쓸 수 있어요"(over). 40 미만은 표시 없음. */
export function captionCountLabel(length: number, from = 40): { text: string; over: boolean } | undefined {
  if (length > PHOTO_CAPTION_MAX) return { text: `${length}/${PHOTO_CAPTION_MAX} · ${PHOTO_CAPTION_MAX}자까지 쓸 수 있어요`, over: true };
  if (length >= from) return { text: `${length}/${PHOTO_CAPTION_MAX}`, over: false };
  return undefined;
}

/** "첫째 날 사진 14장 모두 보기", 좁으면 "14장 모두 보기" (구성안 9절). 날짜 모름 묶음은 "날짜 모르는 사진 n장 모두 보기" */
export function dayMoreLabel(sectionKind: string, title: string, count: number, short: boolean): string {
  if (short) return `${count}장 모두 보기`;
  if (sectionKind === 'unknown') return `날짜 모르는 사진 ${count}장 모두 보기`;
  return `${title} 사진 ${count}장 모두 보기`;
}

/**
 * 크게 보기 사진 칸 (구성안 0-7, 3-1): 폭 전체·원본 비율. 높이 = min(화면 66%, 남은 높이 − 글 높이), 최소 40%.
 * 원본이 그보다 낮으면(가로 사진) 원본 높이. 펼침(폭 넓음)은 높이에 맞춰 폭을 줄여 가운데.
 * ratio = 높이/폭(모르면 undefined → 최대 칸).
 */
export function viewerPhotoSize(args: {
  width: number; screenHeight: number; available: number; textHeight: number; ratio?: number;
  maxRatio?: number; minRatio?: number;
}): { width: number; height: number } {
  const maxH = args.screenHeight * (args.maxRatio ?? 0.66);
  const minH = args.screenHeight * (args.minRatio ?? 0.4);
  const box = Math.max(minH, Math.min(maxH, args.available - args.textHeight));
  if (!args.ratio || !(args.ratio > 0)) return { width: Math.round(args.width), height: Math.round(box) };
  const natural = args.width * args.ratio;
  if (natural <= box) return { width: Math.round(args.width), height: Math.round(natural) };
  return { width: Math.round(box / args.ratio), height: Math.round(box) };
}

/**
 * 쓰기 화면(키보드 위) 줄어든 사진 높이 (구성안 3-2): 남은 높이 − 위아래 틈. minHeight보다 작으면 0(사진 숨김).
 * 원본 비율보다 크게 늘리지 않는다.
 */
export function composePhotoHeight(args: { width: number; available: number; ratio?: number; pad?: number; minHeight?: number }): number {
  const room = args.available - (args.pad ?? 32);
  if (room < (args.minHeight ?? 120)) return 0;
  const natural = args.ratio && args.ratio > 0 ? args.width * args.ratio : room;
  return Math.round(Math.min(room, natural));
}

/**
 * 쓰기 화면 아래 버튼 줄이 키보드 위로 비워 둘 높이 (261223_60b-1).
 * 키보드 높이 대신 "화면 뿌리 아래 끝 − 키보드 위 끝"을 쓴다(내비게이션 줄 높이가 빠지는 문제, 창이 줄어든 경우 0).
 */
export function composeKeyboardPad(args: { keyboardTop?: number; rootTop: number; rootHeight: number }): number {
  if (args.keyboardTop === undefined || args.rootHeight <= 0) return 0;
  return Math.max(0, Math.round(args.rootTop + args.rootHeight - args.keyboardTop));
}
