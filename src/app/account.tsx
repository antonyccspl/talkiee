import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Card, Chip, Container, Divider, Field, Pill } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/Modal';
import { StatePicker } from '@/components/chat/MatchSetup';
import { colors, gradients, radius } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { authService, maskPhone } from '@/services/auth';
import { formatINR } from '@/data/plans';
import { livePlanById as planById, useCheapestPlan } from '@/services/plans';
import { LANGUAGES } from '@/data/india';
import { Gender } from '@/services/types';
import { useAppStore, useIsPremium } from '@/store/useAppStore';

const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function AccountScreen() {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  const s = useAppStore();
  const cheapest = useCheapestPlan();
  const premium = useIsPremium();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);

  if (!s.user) {
    return (
      <PageShell>
        <Container narrow style={{ paddingVertical: 80, alignItems: 'center', gap: 16 }}>
          <View style={styles.bigIcon}>
            <Feather name="user" size={30} color={colors.primary} />
          </View>
          <AppText variant="h2" align="center">
            You’re chatting as a guest
          </AppText>
          <AppText variant="body" align="center" style={{ maxWidth: 440 }}>
            Your guest name is <AppText weight="bold" color={colors.ink}>@{s.guest.handle}</AppText>. Sign in with your mobile number only if you want Premium.
          </AppText>
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Button label="Sign in with mobile" icon="smartphone" onPress={() => router.push('/login')} />
            <Button label="Regenerate guest name" variant="outline" icon="refresh-cw" onPress={() => { s.regenerateGuest(); s.toast('New guest name generated'); }} />
          </View>
        </Container>
      </PageShell>
    );
  }

  const user = s.user;
  const sub = s.subscription;
  const plan = sub ? planById(sub.planId) : null;

  return (
    <PageShell tint>
      <Container style={{ paddingVertical: 36, gap: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <View>
            <AppText variant="h2">My account</AppText>
            <AppText variant="body">Signed in as {maskPhone(user.phone)}</AppText>
          </View>
          <Button
            label="Sign out"
            variant="outline"
            icon="log-out"
            size="sm"
            onPress={async () => {
              await authService.signOut();
              s.signOut();
              s.toast('Signed out');
              router.replace('/');
            }}
          />
        </View>

        <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 20, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.2, gap: 20, width: '100%' }}>
            {/* Subscription */}
            {premium && sub && plan ? (
              <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.subCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Feather name="award" size={18} color="#FCD34D" />
                      <AppText variant="label" color="rgba(255,255,255,0.85)">
                        Talkiee Premium
                      </AppText>
                    </View>
                    <AppText variant="h2" color={colors.white}>
                      {sub.method === 'referral' || sub.method === 'admin' ? 'Premium' : `${plan.name} plan`}
                    </AppText>
                  </View>
                  <View style={styles.statusPill}>
                    <AppText variant="tiny" weight="extrabold" color={premium ? colors.success : colors.gold}>
                      {premium ? 'ACTIVE' : 'ENDED'}
                    </AppText>
                  </View>
                </View>
                <AppText color="rgba(255,255,255,0.9)" size={15}>
                  {sub.autoRenew
                    ? `Renews on ${fmtDate(sub.renewsAt)} for ${formatINR(plan.price)} · ${sub.method}`
                    : `Premium is active until ${fmtDate(sub.renewsAt)}. No auto-renew, so you won’t be charged again.`}
                </AppText>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
                  {/* Payments are one-time (no auto-renew), so the only action is buying more time. */}
                  {sub.autoRenew ? (
                    <Button label="Cancel auto-renew" variant="outlineWhite" size="sm" onPress={() => setCancelOpen(true)} />
                  ) : null}
                  <Button label="Extend Premium" variant="white" size="sm" icon="plus" onPress={() => router.push(`/checkout?plan=${plan.id}` as any)} />
                </View>
              </LinearGradient>
            ) : (
              <Card style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Feather name="award" size={20} color={colors.gold} />
                  <AppText variant="h3">You’re on the free plan</AppText>
                </View>
                <AppText variant="body">Unlock gender, state, language & interest filters, photo & voice messages and priority matching.</AppText>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button label={cheapest ? `Get Premium — from ${formatINR(cheapest.price)}` : 'Get Premium'} icon="award" onPress={() => s.openPremium('general')} />
                </View>
              </Card>
            )}

            {/* Invite friends */}
            <Card style={styles.inviteCard}>
              <View style={styles.inviteIcon}>
                <Feather name="gift" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
                <AppText variant="title">Invite friends, get Premium free</AppText>
                <AppText variant="small">1 free day of Premium for every friend who has their first chat.</AppText>
              </View>
              <Button label="Get my link" icon="share-2" size="sm" variant="outline" onPress={() => router.push('/invite')} />
            </Card>

            {/* Profile */}
            <Card style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <AppText variant="h3">Profile</AppText>
                <Button label={editing ? 'Done' : 'Edit'} variant="secondary" size="sm" icon={editing ? 'check' : 'edit-2'} onPress={() => setEditing((e) => !e)} />
              </View>
              {editing ? <ProfileEditor /> : (
                <View style={{ gap: 12 }}>
                  <InfoRow icon="at-sign" k="Chat name" v={user.displayName || s.guest.handle} />
                  <InfoRow icon="smartphone" k="Mobile" v={maskPhone(user.phone)} />
                  <InfoRow icon="user" k="Gender" v={user.gender ? user.gender[0].toUpperCase() + user.gender.slice(1) : 'Not set'} />
                  <InfoRow icon="map-pin" k="State" v={user.state ?? 'Not set'} />
                  <InfoRow icon="globe" k="Languages" v={user.languages.join(', ') || 'Not set'} />
                </View>
              )}
              <AppText variant="small">Only your chat name is visible to strangers. Premium users can see your gender and state.</AppText>
            </Card>

            {/* Payments */}
            <Card style={{ gap: 12 }}>
              <AppText variant="h3">Payment history</AppText>
              {s.payments.length === 0 ? (
                <AppText variant="body">No payments yet.</AppText>
              ) : (
                s.payments.map((p, i) => (
                  <View key={p.id}>
                    {i > 0 ? <Divider style={{ marginBottom: 12 }} /> : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={styles.payIcon}>
                        <Feather name="file-text" size={16} color={colors.primary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText weight="bold" color={colors.ink}>
                          Premium {planById(p.planId).name}
                        </AppText>
                        <AppText variant="small">
                          {fmtDate(p.createdAt)} · {p.method}
                        </AppText>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 4 }}>
                        <AppText weight="extrabold" color={colors.ink}>
                          {formatINR(p.amount)}
                        </AppText>
                        <Pill text="Paid" tone="success" />
                      </View>
                    </View>
                  </View>
                ))
              )}
            </Card>
          </View>

          <View style={{ flex: 0.8, gap: 20, width: '100%' }}>
            <Card style={{ gap: 14 }}>
              <AppText variant="h3">Your activity</AppText>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Stat v={String(s.stats.chats)} l="chats" />
                <Stat v={String(s.stats.minutes)} l="minutes" />
                <Stat v={String(s.blockedHandles.length)} l="blocked" />
              </View>
              {s.blockedHandles.length ? (
                <Pressable onPress={() => { useAppStore.setState({ blockedHandles: [] }); s.toast('Block list cleared'); }}>
                  <AppText variant="small" weight="bold" color={colors.primary}>
                    Clear block list
                  </AppText>
                </Pressable>
              ) : null}
            </Card>
            <Card style={{ gap: 10 }}>
              <AppText variant="h3">Quick links</AppText>
              {[
                { icon: 'help-circle', label: 'Help & FAQ', href: '/help' },
                { icon: 'message-square', label: 'Send feedback', href: '/feedback' },
                { icon: 'file-text', label: 'Refund policy', href: '/legal/refund' },
                { icon: 'shield', label: 'Community guidelines', href: '/legal/guidelines' },
              ].map((l) => (
                <Pressable key={l.href} onPress={() => router.push(l.href as any)} style={styles.link}>
                  <Feather name={l.icon as any} size={17} color={colors.text} />
                  <AppText weight="semibold" color={colors.ink} style={{ flex: 1 }}>
                    {l.label}
                  </AppText>
                  <Feather name="chevron-right" size={18} color={colors.faint} />
                </Pressable>
              ))}
            </Card>
            <Card style={{ gap: 10, borderColor: colors.dangerSoft }}>
              <AppText variant="h3" color={colors.danger}>
                Danger zone
              </AppText>
              <AppText variant="small">Deleting your account removes your number, profile and payment history. Active Premium will be lost without refund.</AppText>
              <Button label="Delete account" variant="outline" size="sm" icon="trash-2" onPress={() => setDeleteOpen(true)} style={{ alignSelf: 'flex-start' }} />
            </Card>
          </View>
        </View>
      </Container>

      <Sheet visible={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel auto-renew?" maxWidth={440}>
        <AppText variant="body" style={{ marginBottom: 18 }}>
          You’ll keep Premium until {sub ? fmtDate(sub.renewsAt) : ''}. After that you’ll go back to the free plan and lose filters.
        </AppText>
        <View style={{ gap: 10 }}>
          <Button label="Keep Premium" full onPress={() => setCancelOpen(false)} />
          <Button
            label="Yes, cancel auto-renew"
            variant="outline"
            full
            onPress={async () => {
              setCancelOpen(false);
              if (await s.setAutoRenew(false)) s.toast('Auto-renew cancelled');
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete account?" maxWidth={440}>
        <AppText variant="body" style={{ marginBottom: 18 }}>
          This permanently deletes your account linked to {maskPhone(user.phone)}. This can’t be undone.
        </AppText>
        <Button
          label="Delete permanently"
          variant="danger"
          full
          loading={deleting}
          onPress={async () => {
            setDeleting(true);
            try {
              await authService.deleteAccount();
            } catch (e) {
              s.toast(e instanceof Error ? e.message : 'Could not delete your account.', 'error');
              return;
            } finally {
              setDeleting(false);
            }
            s.deleteAccount();
            setDeleteOpen(false);
            s.toast('Account deleted');
            router.replace('/');
          }}
        />
      </Sheet>
    </PageShell>
  );
}

function ProfileEditor() {
  const user = useAppStore((s) => s.user)!;
  const update = useAppStore((s) => s.updateProfile);
  const [picker, setPicker] = useState(false);
  return (
    <View style={{ gap: 14 }}>
      <Field label="Chat name" value={user.displayName} onChangeText={(t) => update({ displayName: t.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24) })} />
      <View style={{ gap: 8 }}>
        <AppText weight="semibold" color={colors.ink} size={14}>
          Gender
        </AppText>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['male', 'female', 'other'] as Gender[]).map((g) => (
            <Chip key={g} label={g[0].toUpperCase() + g.slice(1)} selected={user.gender === g} onPress={() => update({ gender: g })} style={{ flex: 1 }} size="sm" />
          ))}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <AppText weight="semibold" color={colors.ink} size={14}>
          State
        </AppText>
        <Chip label={user.state ?? 'Select state'} icon="map-pin" onPress={() => setPicker(true)} style={{ alignSelf: 'flex-start' }} size="sm" />
      </View>
      <View style={{ gap: 8 }}>
        <AppText weight="semibold" color={colors.ink} size={14}>
          Languages
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LANGUAGES.map((l) => (
            <Chip
              key={l}
              label={l}
              size="sm"
              selected={user.languages.includes(l)}
              onPress={() => update({ languages: user.languages.includes(l) ? user.languages.filter((x) => x !== l) : [...user.languages, l] })}
            />
          ))}
        </View>
      </View>
      <StatePicker visible={picker} current={user.state} onClose={() => setPicker(false)} onPick={(st) => { update({ state: st }); setPicker(false); }} />
    </View>
  );
}

function InfoRow({ icon, k, v }: { icon: string; k: string; v: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Feather name={icon as any} size={16} color={colors.muted} />
      <AppText size={14} style={{ width: 100 }}>
        {k}
      </AppText>
      <AppText weight="semibold" color={colors.ink} size={14} style={{ flex: 1 }}>
        {v}
      </AppText>
    </View>
  );
}

function Stat({ v, l }: { v: string; l: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTint, borderRadius: radius.lg, padding: 14, alignItems: 'center' }}>
      <AppText variant="h3" color={colors.primary}>
        {v}
      </AppText>
      <AppText variant="small">{l}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  inviteCard: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' },
  inviteIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  bigIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  subCard: { borderRadius: radius.xl, padding: 24, gap: 10 },
  statusPill: { backgroundColor: colors.white, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  payIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
});
