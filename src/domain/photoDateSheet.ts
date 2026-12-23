// 사진 모두 보기 날짜별·날짜 바꾸기 시트·모임 날짜 권한 문구 (작업지시 261223_59d, 구성안 4·5·6절). RN 없음 — photo-date-sheet 테스트가 직접 읽는다.
import type { TripPhoto } from './models';
import { ordinalDay } from './bScreens.ts';
import { photoDateLabel, tripRangeDates } from './photoDate.ts';
import { effectivePhotoTakenOn } from './photoNote.ts';

/** 시트에서 고른 날짜. null = 날짜 모름. */
export type PhotoDateChoice = { takenOn: string | null };

/** 여행 기간 날짜 줄(첫째 날 · 10월 16일 금요일). */
export function photoDateRangeRows(dateRange: string): Array<{ takenOn: string; label: string; sub: string }> {
  return tripRangeDates(dateRange).map((takenOn, index) => ({ takenOn, label: ordinalDay(index + 1), sub: photoDateLabel(takenOn) }));
}

/** 토스트·충돌 줄에 쓰는 날 이름: 기간 안 = "둘째 날", 밖 = "10월 20일 화요일", 모름 = "날짜를 모르는 사진". */
export function photoDateChoiceName(dateRange: string, takenOn: string | null): string {
  if (!takenOn) return '날짜를 모르는 사진';
  const index = tripRangeDates(dateRange).indexOf(takenOn);
  return index >= 0 ? ordinalDay(index + 1) : photoDateLabel(takenOn);
}

/** 처음 체크: 모든 사진의 지금 날짜가 같으면 그 날(모두 모름 = 날짜 모름), 서로 다르면 없음. */
export function initialPhotoDateChoice(photos: readonly TripPhoto[]): PhotoDateChoice | undefined {
  if (!photos.length) return undefined;
  const first = effectivePhotoTakenOn(photos[0]) ?? null;
  return photos.every((photo) => (effectivePhotoTakenOn(photo) ?? null) === first) ? { takenOn: first } : undefined;
}

/** "이 날짜로 바꾸기"를 못 쓰는 때: 고른 것 없음, 또는 모든 사진이 이미 그 날짜. */
export function isSamePhotoDate(photos: readonly TripPhoto[], choice: PhotoDateChoice | undefined): boolean {
  if (!choice) return true;
  return photos.length > 0 && photos.every((photo) => (effectivePhotoTakenOn(photo) ?? null) === choice.takenOn);
}

export function photoDateSheetTitle(count: number): string {
  return count > 1 ? `사진 ${count}장의 날짜를 정해요` : '언제 찍은 사진인가요?';
}

/** 성공 토스트: "둘째 날로 옮겼어요" / "사진 6장을 둘째 날로 옮겼어요" / "날짜를 모르는 사진으로 옮겼어요". */
export function photoDateMovedToast(count: number, dateRange: string, takenOn: string | null): string {
  const name = photoDateChoiceName(dateRange, takenOn);
  const target = `${name}${takenOn ? '로' : '으로'}`;
  return count > 1 ? `사진 ${count}장을 ${target} 옮겼어요` : `${target} 옮겼어요`;
}

/** 시트 안 실패 띠: 일부만 됨 / 모두 실패. */
export function photoDateFailureBand(moved: number, failed: number): string {
  return moved > 0 ? `${moved}장은 옮겼고 ${failed}장은 옮기지 못했어요` : '날짜를 바꾸지 못했어요. 인터넷 연결을 확인해 주세요';
}

/** 충돌 제목: 이름을 모르면 "다른 멤버가". */
export function photoDateConflictTitle(name?: string): string {
  return `${name || '다른 멤버'}가 먼저 날짜를 바꿨어요`;
}

/** 충돌 "모임에 저장된 날짜": 고른 사진마다 다르면 "사진마다 달라요". */
export function photoDateServerName(dateRange: string, photos: readonly TripPhoto[]): string {
  const dates = new Set(photos.map((photo) => photo.takenOn ?? null));
  if (dates.size !== 1) return '사진마다 달라요';
  return photoDateChoiceName(dateRange, [...dates][0]);
}

/** 모두 보기 사진 칸 왼쪽 아래 글자. */
export function photoGridBadge(isCover: boolean, onlyMine: boolean): string | undefined {
  return [isCover ? '대표' : '', onlyMine ? '나만 보기' : ''].filter(Boolean).join(' · ') || undefined;
}

/** 여러 장 고르기 제목. */
export function photoSelectTitle(count: number): string {
  return count > 0 ? `${count}장 골랐어요` : '사진을 골라 주세요';
}

/** 모임 날짜 권한 토스트. */
export function photoDateEditorToast(name: string, enabled: boolean): string {
  return enabled ? `${name}에게 사진 날짜 고치기를 맡겼어요` : `${name}의 사진 날짜 고치기를 껐어요`;
}
