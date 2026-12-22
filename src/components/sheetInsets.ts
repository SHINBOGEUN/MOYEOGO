import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// 261223_55 (점검 1-3): 아래 시트 Modal은 상태바·내비게이션 막대 뒤까지 그린다(어두운 막이 상태바까지, 시트는 화면 맨 아래까지).
// 대신 안전 영역(아래 막대)은 시트 안쪽 아래 여백으로 넣는다. 안드로이드는 창이 키보드에 맞춰 줄지 않으므로 키보드 높이도 여백에 더한다.

export const SHEET_MODAL_PROPS = { statusBarTranslucent: true, navigationBarTranslucent: true } as const;

/** 시트 안쪽 아래에 더할 여백: 아래 안전 영역(키보드가 올라오면 안드로이드는 키보드 높이) */
export function useSheetBottomInset(): number {
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const show = Keyboard.addListener('keyboardDidShow', (event) => setKeyboard(event.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return Math.max(insets.bottom, keyboard);
}
