import { InputAccessoryView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';

export function KeyboardActionAccessory({
  nativeID,
  label = '완료',
  onPress,
}: {
  nativeID: string;
  label?: string;
  onPress: () => void;
}) {
  const styles = useAccessoryStyles();
  if (Platform.OS !== 'ios') return null;

  return (
    <InputAccessoryView nativeID={nativeID}>
      <View style={styles.toolbar}>
        <Pressable onPress={onPress} style={styles.actionButton} accessibilityRole="button">
          <Text style={styles.actionText}>{label}</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const useAccessoryStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  toolbar: { minHeight: 44, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 14, backgroundColor: t.glassStrong, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
  actionButton: { minWidth: 56, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  actionText: { color: t.link, fontSize: 15, fontWeight: '700' },
}));
