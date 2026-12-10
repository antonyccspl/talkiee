import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Sheet } from '@/components/ui/Modal';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/primitives';
import { colors, radius } from '@/theme';
import { REPORT_REASONS, moderationService } from '@/services/moderation';
import { ChatMode, ReportReason, Stranger } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

export function ReportSheet({ visible, onClose, stranger, mode, onDone }: { visible: boolean; onClose: () => void; stranger: Pick<Stranger, 'id' | 'handle'> | null; mode: ChatMode; onDone?: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState(true);
  const [loading, setLoading] = useState(false);
  const toast = useAppStore((s) => s.toast);
  const blockHandle = useAppStore((s) => s.block);

  // Reset the form each time the sheet opens (adjusting state during render, not in an effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setReason(null);
      setDetails('');
      setBlock(true);
    }
  }

  const submit = async () => {
    if (!stranger || !reason) return;
    setLoading(true);
    let ticket: string;
    try {
      const guestId = useAppStore.getState().guest.id;
      ({ ticket } = await moderationService.report({ strangerId: stranger.id, strangerHandle: stranger.handle, mode, reason, details, reporterGuestId: guestId }));
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send your report.', 'error');
      return;
    } finally {
      setLoading(false);
    }
    if (block) {
      blockHandle(stranger.handle);
      moderationService.blockPeer(stranger.id);
    }
    toast(`Report sent (${ticket}). Thanks for keeping Talkiee safe.`, 'success');
    onClose();
    onDone?.();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`Report @${stranger?.handle ?? ''}`} maxWidth={480}>
      <AppText variant="small" style={{ marginBottom: 14 }}>
        Reports are anonymous. Our moderation team reviews every report, usually within minutes.
      </AppText>
      <View style={{ gap: 8 }}>
        {REPORT_REASONS.map((r) => {
          const active = r.id === reason;
          return (
            <Pressable key={r.id} onPress={() => setReason(r.id)} style={[styles.reason, active && styles.reasonActive]}>
              <Feather name={r.icon as any} size={17} color={active ? colors.danger : colors.text} />
              <AppText weight="semibold" color={colors.ink} size={14} style={{ flex: 1 }}>
                {r.label}
              </AppText>
              <Feather name={active ? 'check-circle' : 'circle'} size={18} color={active ? colors.danger : colors.borderStrong} />
            </Pressable>
          );
        })}
      </View>
      {reason ? (
        <View style={{ marginTop: 14 }}>
          <Field placeholder="Add details (optional)" value={details} onChangeText={setDetails} multiline maxLength={300} style={{ minHeight: 70, textAlignVertical: 'top' }} />
        </View>
      ) : null}
      <Pressable onPress={() => setBlock((b) => !b)} style={styles.blockRow}>
        <Feather name={block ? 'check-square' : 'square'} size={18} color={block ? colors.primary : colors.faint} />
        <AppText size={14} weight="semibold" color={colors.ink}>
          Also block this person so we never match you again
        </AppText>
      </Pressable>
      <Button label="Submit report & skip" variant="danger" size="lg" full disabled={!reason} loading={loading} onPress={submit} icon="flag" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  reason: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border },
  reasonActive: { borderColor: colors.danger, backgroundColor: colors.dangerSoft },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 16 },
});
