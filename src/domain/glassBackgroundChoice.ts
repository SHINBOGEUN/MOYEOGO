import type { Trip } from './models';
import { getTripCoverPhoto } from './tripCoverPhoto.ts';

// 화면 전체 배경 사진 고르기 (261217_22). 기본 그림은 쓰지 않는다: 사진이 없으면 undefined = 테마 바탕색만.
// - 로그인 전: 사진 없음
// - 여행 안(trip·settlement 및 그 안의 시트·폼): 그 여행의 표지 사진, 없으면 사진 없음(다른 여행 사진으로 대체 안 함)
// - 그 밖 모든 화면: 홈과 같은 사진 = 첫 여행 기록(다가오는/최근 여행)의 표지 사진, 없으면 사진 없음

type CoverTrip = Pick<Trip, 'id' | 'photos' | 'coverPhotoId'>;

export type GlassBackgroundChoiceInput = {
  signedIn: boolean;
  /** 지금 화면이 여행 안(trip·settlement)인가 */
  insideTrip: boolean;
  /** 열린 여행 (여행 안일 때) */
  currentTrip?: CoverTrip;
  /** 홈 순서의 여행 목록. [0] = 홈 배경 여행 */
  tripsInHomeOrder: CoverTrip[];
};

/** 배경으로 깔 사진 uri. 없으면 undefined(테마 바탕색만) */
export function chooseGlassBackgroundPhotoUri({ signedIn, insideTrip, currentTrip, tripsInHomeOrder }: GlassBackgroundChoiceInput): string | undefined {
  if (!signedIn) return undefined;
  const sourceTrip = insideTrip && currentTrip ? currentTrip : tripsInHomeOrder[0];
  if (!sourceTrip) return undefined;
  return getTripCoverPhoto(sourceTrip.photos, sourceTrip.coverPhotoId)?.uri;
}
