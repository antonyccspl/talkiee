import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, shadow } from '@/theme';
import { AppText } from './Text';

export function Toaster() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);
  if (!toasts.length) return null;
  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      {toasts.map((t) => (
        <Pressable key={t.id} onPress={() => dismiss(t.id)} style={styles.toast}>
          <Feather
            name={t.tone === 'success' ? 'check-circle' : t.tone === 'error' ? 'alert-circle' : 'info'}
            size={18}
            color={t.tone === 'success' ? colors.successDot : t.tone === 'error' ? '#FB7185' : '#C4B5FD'}
          />
          <AppText weight="semibold" color={colors.white} size={14} style={{ flexShrink: 1 }}>
            {t.text}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 16, left: 0, right: 0, alignItems: 'center', gap: 8, zIndex: 9999, paddingHorizontal: 16 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.lg,
    maxWidth: 480,
    ...shadow(3),
  },
});
