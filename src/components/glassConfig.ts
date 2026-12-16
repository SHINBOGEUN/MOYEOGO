// 유리 효과 개발 스위치 (한 파일에 모음, 구성안 §3b). 문제가 생기면 여기 값 하나로 앱 전체를 끈다.
/** 흐림(expo-blur) 전체. 끄면 흐림 → 그림 */
export const GLASS_BLUR_ENABLED = true;
/** 렌즈(Skia 굴절) 전체. 끄면 렌즈 → 흐림 */
export const GLASS_LENS_ENABLED = true;
/** 목록 카드 흐림. 긴 목록에서 끊기면 false → 그 목록 카드만 그림 방식 */
export const GLASS_CARD_BLUR = true;
/** 로그인·회원가입·비밀번호 찾기 카드 렌즈. false면 흐림(배경 대상) */
export const GLASS_LENS_LOGIN = true;
