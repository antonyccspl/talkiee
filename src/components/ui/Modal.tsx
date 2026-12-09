import React, { useEffect, useState } from 'react';
import { Animated, Modal as RNModal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, shadow } from '@/theme';
import { AppText } from './Text';
import { useBreakpoint } from '@/hooks';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  maxWidth?: number;
  dismissable?: boolean;
  header?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Centered dialog on desktop, bottom sheet on mobile. */
export function Sheet({ visible, onClose, title, children, maxWidth = 480, dismissable = true, header, contentStyle }: SheetProps) {
  const { isMobile, height } = useBreakpoint();
  const anim = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [visible, anim]);

  return (
    <RNModal visible={visible} transparent animationType="none" onRequestClose={() => {
      if (dismissable) onClose();
    }}>
      <View style={[styles.root, isMobile ? { justifyContent: 'flex-end' } : { justifyContent: 'center', padding: 24 }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay, opacity: anim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => dismissable && onClose()} accessibilityLabel="Close dialog" />
        </Animated.View>
        <Animated.View
          style={[
            styles.panel,
            isMobile ? styles.panelMobile : { maxWidth, borderRadius: radius.xxl },
            { maxHeight: height * (isMobile ? 0.92 : 0.9) },
            {
              opacity: anim,
              transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [isMobile ? 60 : 16, 0] }) }],
            },
          ]}
        >
          {header}
          {title ? (
            <View style={styles.titleRow}>
              <AppText variant="h3" style={{ flex: 1 }}>
                {title}
              </AppText>
              {dismissable ? (
                <Pressable onPress={onClose} style={styles.close} accessibilityLabel="Close">
                  <Feather name="x" size={20} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <ScrollView contentContainerStyle={[{ padding: 24, paddingTop: title ? 8 : 24 }, contentStyle]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center' },
  panel: { width: '100%', backgroundColor: colors.surface, overflow: 'hidden', ...shadow(3) },
  panelMobile: { borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 22, gap: 12 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
});
