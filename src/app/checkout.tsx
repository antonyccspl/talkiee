import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Card, Divider, Field } from '@/components/ui/primitives';
import { Logo } from '@/components/ui/Logo';
import { Sheet } from '@/components/ui/Modal';
import { PulseOrb } from '@/components/chat/Searching';
import { colors, gradients, radius } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { PLANS, PREMIUM_FEATURES, formatINR } from '@/data/plans';
import { livePlanById as planById, usePlans } from '@/services/plans';
import { OrderStatus, PayMethod, PaymentError, describeMethod, payWithCashfree, paymentService, realPayments, verifyOrder } from '@/services/payment';
import { billingService } from '@/services/billing';
import { PlanId } from '@/services/types';
import { maskPhone } from '@/services/auth';
import { useAppStore, useIsPremium } from '@/store/useAppStore';

type Tab = 'upi' | 'card' | 'netbanking';
const UPI_APPS = [
  { id: 'gpay', label: 'Google Pay', color: '#1A73E8', letter: 'G' },
  { id: 'phonepe', label: 'PhonePe', color: '#5F259F', letter: 'Pe' },
  { id: 'paytm', label: 'Paytm', color: '#00BAF2', letter: 'P' },
  { id: 'bhim', label: 'BHIM', color: '#F37021', letter: 'B' },
] as const;
const BANKS = ['SBI', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak', 'Bank of Baroda', 'PNB', 'Canara Bank'];

export default function CheckoutScreen() {
  const router = useRouter();
  const { plan: planParam, order_id: returnOrderId } = useLocalSearchParams<{ plan?: string; order_id?: string }>();
  const { isDesktop } = useBreakpoint();
  const user = useAppStore((s) => s.user);
  const premium = useIsPremium();
  const subscription = useAppStore((s) => s.subscription);
  const activate = useAppStore((s) => s.activateSubscription);
  const setBilling = useAppStore((s) => s.setBilling);
  const plans = usePlans(); // live prices: what's shown is what create-order charges

  const [planId, setPlanId] = useState<PlanId>(PLANS.some((p) => p.id === planParam) ? (planParam as PlanId) : 'weekly');
  const [tab, setTab] = useState<Tab>('upi');
  const [upiApp, setUpiApp] = useState<(typeof UPI_APPS)[number]['id'] | null>('gpay');
  const [vpa, setVpa] = useState('');
  const [card, setCard] = useState({ number: '', exp: '', cvv: '', name: '' });
  const [bank, setBank] = useState<string | null>(null);
  const [error, setError] = useState('');
  // 'paying' = Cashfree's popup is open; 'processing' = confirming with the server.
  const [phase, setPhase] = useState<'form' | 'paying' | 'processing' | 'success'>(() => (realPayments && returnOrderId ? 'processing' : 'form'));
  const [countdown, setCountdown] = useState(300);

  useEffect(() => {
    if (phase !== 'processing') return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // ----- Real payments (Cashfree) -----
  const settle = (status: OrderStatus | 'closed') => {
    if (status === 'paid') {
      const u = useAppStore.getState().user;
      (u ? billingService.load(u.id).then((b) => setBilling(b.subscription, b.payments)) : Promise.resolve())
        .catch(() => {})
        .finally(() => setPhase('success'));
      return;
    }
    setPhase('form');
    if (status === 'pending') setError('We’re still confirming your payment. If money was debited, Premium turns on automatically within a few minutes. Check Account.');
    else if (status === 'expired') setError('The payment wasn’t completed and no money was taken. Please try again.');
  };

  // Back from Cashfree's redirect (/checkout?order_id=...): ask the server whether it was paid.
  useEffect(() => {
    if (!realPayments || !returnOrderId) return;
    verifyOrder(returnOrderId).then(settle, (e) => {
      setPhase('form');
      setError(e instanceof PaymentError ? e.message : 'Could not check the payment. Please try again.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnOrderId]);

  const payReal = async () => {
    if (Platform.OS !== 'web') return setError('Payments are available on the Talkiee website for now.');
    setError('');
    setPhase('paying');
    try {
      const { orderId, outcome } = await payWithCashfree(planId);
      if (outcome === 'redirecting') return; // Cashfree returns to /checkout?order_id=...
      setPhase('processing');
      const status = await verifyOrder(orderId, outcome === 'closed' ? 1 : 5);
      settle(outcome === 'closed' && status === 'pending' ? 'closed' : status);
    } catch (e) {
      setPhase('form');
      setError(e instanceof PaymentError ? e.message : 'Payment failed. Please try again.');
    }
  };

  if (!user) return <Redirect href={`/login?next=${encodeURIComponent(`/checkout?plan=${planId}`)}` as any} />;

  const plan = planById(planId);
  const gstBase = Math.round((plan.price / 1.18) * 100) / 100;
  const gst = Math.round((plan.price - gstBase) * 100) / 100;

  const method = (): PayMethod | string => {
    if (tab === 'upi') {
      if (vpa.trim()) return /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(vpa.trim()) ? { type: 'upi_id', vpa: vpa.trim() } : 'Enter a valid UPI ID, e.g. name@okaxis';
      if (upiApp) return { type: 'upi_app', app: upiApp };
      return 'Choose a UPI app or enter your UPI ID';
    }
    if (tab === 'card') {
      const digits = card.number.replace(/\D/g, '');
      if (digits.length < 15) return 'Enter a valid card number';
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(card.exp)) return 'Expiry must be MM/YY';
      if (!/^\d{3,4}$/.test(card.cvv)) return 'Enter the 3-digit CVV';
      return { type: 'card', last4: digits.slice(-4) };
    }
    if (!bank) return 'Choose your bank';
    return { type: 'netbanking', bank };
  };

  const pay = async () => {
    if (realPayments) return payReal();
    const m = method();
    if (typeof m === 'string') return setError(m);
    setError('');
    setCountdown(300);
    setPhase('processing');
    try {
      const order = await paymentService.createOrder(planId);
      const { payment, subscription: sub } = await paymentService.pay(order, m);
      activate(sub, payment);
      setPhase('success');
    } catch (e) {
      setPhase('form');
      setError(e instanceof PaymentError ? e.message : 'Payment failed. Please try again.');
    }
  };

  const m = method();
  const payingWith = typeof m === 'string' ? '' : describeMethod(m);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgTint }}>
      <View style={styles.top}>
        <Logo size={30} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name="lock" size={14} color={colors.success} />
          <AppText variant="small" weight="semibold" color={colors.success}>
            Secure checkout
          </AppText>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <View style={[styles.grid, { flexDirection: isDesktop ? 'row' : 'column' }]}>
          {/* Payment methods */}
          <View style={{ flex: 1.3, gap: 16 }}>
            <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Feather name="arrow-left" size={16} color={colors.text} />
              <AppText weight="semibold" size={14}>
                Back
              </AppText>
            </Pressable>
            <AppText variant="h2">Complete your payment</AppText>
            {premium && subscription ? (
              <View style={styles.warn}>
                <Feather name="info" size={16} color={colors.gold} />
                <AppText variant="small" color={colors.gold} style={{ flex: 1 }}>
                  {realPayments
                    ? `You already have Premium until ${new Date(subscription.renewsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. This adds ${plan.days} more days after that.`
                    : `You already have an active ${planById(subscription.planId).name} plan. Buying again will start a new plan from today.`}
                </AppText>
              </View>
            ) : null}

            {realPayments ? (
              <Card style={{ gap: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={[styles.upiLogo, { backgroundColor: colors.primarySoft }]}>
                    <Feather name="shield" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText weight="bold" color={colors.ink}>
                      Pay securely with Cashfree
                    </AppText>
                    <AppText variant="small">UPI (GPay, PhonePe, Paytm, BHIM), cards, net banking and wallets</AppText>
                  </View>
                </View>
                <AppText variant="small">You’ll choose how to pay on Cashfree’s secure page. Talkiee never sees your card or UPI PIN.</AppText>
                {error ? (
                  <View style={[styles.warn, { backgroundColor: colors.dangerSoft }]}>
                    <Feather name="alert-circle" size={16} color={colors.danger} />
                    <AppText variant="small" color={colors.danger} style={{ flex: 1 }}>
                      {error}
                    </AppText>
                  </View>
                ) : null}
                <Button label={`Pay ${formatINR(plan.price)}`} size="lg" full icon="lock" loading={phase === 'paying'} onPress={pay} />
                <AppText variant="tiny" align="center" weight="medium">
                  One-time payment for {plan.days} days of Premium. No auto-renew: buy again any time to extend. Payments are processed by Cashfree.
                </AppText>
              </Card>
            ) : (
            <Card padded={false}>
              <View style={styles.tabs}>
                {(
                  [
                    ['upi', 'UPI', 'smartphone'],
                    ['card', 'Card', 'credit-card'],
                    ['netbanking', 'Net banking', 'home'],
                  ] as const
                ).map(([id, label, icon]) => (
                  <Pressable key={id} onPress={() => { setTab(id); setError(''); }} style={[styles.tab, tab === id && styles.tabActive]}>
                    <Feather name={icon} size={16} color={tab === id ? colors.primary : colors.muted} />
                    <AppText weight="bold" size={14} color={tab === id ? colors.primary : colors.muted}>
                      {label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <View style={{ padding: 20, gap: 16 }}>
                {tab === 'upi' ? (
                  <>
                    <AppText weight="semibold" color={colors.ink}>
                      Pay with a UPI app
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      {UPI_APPS.map((a) => {
                        const active = upiApp === a.id && !vpa;
                        return (
                          <Pressable key={a.id} onPress={() => { setUpiApp(a.id); setVpa(''); setError(''); }} style={[styles.upi, active && styles.upiActive]}>
                            <View style={[styles.upiLogo, { backgroundColor: a.color }]}>
                              <AppText weight="extrabold" color={colors.white} size={13}>
                                {a.letter}
                              </AppText>
                            </View>
                            <AppText weight="semibold" size={13} color={colors.ink}>
                              {a.label}
                            </AppText>
                            {active ? <Feather name="check-circle" size={16} color={colors.primary} style={{ position: 'absolute', top: 6, right: 6 }} /> : null}
                          </Pressable>
                        );
                      })}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Divider style={{ flex: 1, alignSelf: 'center' }} />
                      <AppText variant="small">or enter UPI ID</AppText>
                      <Divider style={{ flex: 1, alignSelf: 'center' }} />
                    </View>
                    <Field placeholder="yourname@okhdfcbank" value={vpa} onChangeText={(t) => { setVpa(t); setError(''); }} autoCapitalize="none" hint="Demo tip: a UPI ID containing “fail” simulates a declined payment." />
                  </>
                ) : null}
                {tab === 'card' ? (
                  <>
                    <Field
                      label="Card number"
                      placeholder="4111 1111 1111 1111"
                      keyboardType="number-pad"
                      value={card.number}
                      onChangeText={(t) => setCard((c) => ({ ...c, number: t.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ') }))}
                      left={<Feather name="credit-card" size={18} color={colors.muted} />}
                    />
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Expiry"
                          placeholder="MM/YY"
                          keyboardType="number-pad"
                          value={card.exp}
                          onChangeText={(t) => {
                            const d = t.replace(/\D/g, '').slice(0, 4);
                            setCard((c) => ({ ...c, exp: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }));
                          }}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="CVV" placeholder="•••" secureTextEntry keyboardType="number-pad" value={card.cvv} onChangeText={(t) => setCard((c) => ({ ...c, cvv: t.replace(/\D/g, '').slice(0, 4) }))} />
                      </View>
                    </View>
                    <Field label="Name on card" placeholder="As printed on card" value={card.name} onChangeText={(t) => setCard((c) => ({ ...c, name: t }))} />
                    <AppText variant="small">Visa, Mastercard, RuPay & Amex accepted. Cards are tokenised as per RBI guidelines.</AppText>
                  </>
                ) : null}
                {tab === 'netbanking' ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {BANKS.map((b) => (
                      <Pressable key={b} onPress={() => { setBank(b); setError(''); }} style={[styles.bank, bank === b && styles.upiActive]}>
                        <Feather name="home" size={15} color={bank === b ? colors.primary : colors.muted} />
                        <AppText weight="semibold" size={14} color={colors.ink}>
                          {b}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {error ? (
                  <View style={[styles.warn, { backgroundColor: colors.dangerSoft }]}>
                    <Feather name="alert-circle" size={16} color={colors.danger} />
                    <AppText variant="small" color={colors.danger} style={{ flex: 1 }}>
                      {error}
                    </AppText>
                  </View>
                ) : null}
                <Button label={`Pay ${formatINR(plan.price)}`} size="lg" full icon="lock" onPress={pay} />
                <AppText variant="tiny" align="center" weight="medium">
                  One-time payment for {plan.days} days of Premium (demo mode, no real money). No auto-renew.
                </AppText>
              </View>
            </Card>
            )}
          </View>

          {/* Order summary */}
          <View style={{ flex: 1, gap: 16 }}>
            <Card>
              <AppText variant="label" style={{ marginBottom: 12 }}>
                Choose plan
              </AppText>
              <View style={{ gap: 10 }}>
                {plans.map((p) => (
                  <Pressable key={p.id} onPress={() => setPlanId(p.id)} style={[styles.planRow, p.id === planId && styles.upiActive]}>
                    <Feather name={p.id === planId ? 'check-circle' : 'circle'} size={18} color={p.id === planId ? colors.primary : colors.borderStrong} />
                    <View style={{ flex: 1 }}>
                      <AppText weight="bold" color={colors.ink}>
                        {p.name} {p.save ? <AppText variant="tiny" color={colors.success}>· {p.save}</AppText> : null}
                      </AppText>
                      <AppText variant="small">{p.perDay}</AppText>
                    </View>
                    <AppText weight="extrabold" color={colors.ink}>
                      {formatINR(p.price)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
              <Divider style={{ marginVertical: 16 }} />
              <Row k={`Talkiee Premium · ${plan.name}`} v={formatINR(gstBase)} />
              <Row k="GST (18%)" v={formatINR(gst)} />
              <Divider style={{ marginVertical: 12 }} />
              <Row k="Total" v={formatINR(plan.price)} bold />
              <View style={{ marginTop: 16, gap: 4 }}>
                <AppText variant="small">
                  Account: <AppText variant="small" weight="bold" color={colors.ink}>{maskPhone(user.phone)}</AppText>
                </AppText>
              </View>
            </Card>
            <Card>
              <AppText variant="label" style={{ marginBottom: 12 }}>
                What you get
              </AppText>
              <View style={{ gap: 10 }}>
                {PREMIUM_FEATURES.slice(0, 6).map((f) => (
                  <View key={f.title} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <Feather name="check" size={16} color={colors.success} />
                    <AppText size={14} weight="medium" color={colors.ink}>
                      {f.title}
                    </AppText>
                  </View>
                ))}
              </View>
            </Card>
          </View>
        </View>
      </ScrollView>

      {/* Processing */}
      <Sheet visible={phase === 'processing'} onClose={() => {}} dismissable={false} maxWidth={420}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <PulseOrb icon={!realPayments && tab === 'upi' ? 'smartphone' : 'loader'} spinning={realPayments || tab !== 'upi'} size={90} />
          <AppText variant="h3" align="center">
            {realPayments ? 'Confirming your payment…' : tab === 'upi' ? 'Approve in your UPI app' : 'Processing payment…'}
          </AppText>
          <AppText variant="body" align="center">
            {realPayments ? 'Please don’t close or refresh this page.' : tab === 'upi' ? `Open ${payingWith} and approve the ${formatINR(plan.price)} request from Talkiee.` : 'Please don’t close or refresh this page.'}
          </AppText>
          {!realPayments && tab === 'upi' ? (
            <AppText weight="bold" color={colors.primary}>
              Expires in {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}
            </AppText>
          ) : null}
        </View>
      </Sheet>

      {/* Success */}
      <Sheet visible={phase === 'success'} onClose={() => router.replace('/account')} maxWidth={460}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <LinearGradient colors={gradients.brand} style={styles.successIcon}>
            <Feather name="check" size={40} color={colors.white} />
          </LinearGradient>
          <AppText variant="h2" align="center">
            You’re Premium! 🎉
          </AppText>
          <AppText variant="body" align="center">
            {plan.name} plan is active. Gender, state, language & interest filters are now unlocked.
          </AppText>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 10 }}>
            <Button label="Start video chat" icon="video" size="lg" full onPress={() => router.replace('/video')} />
            <Button label="Start text chat" icon="message-circle" variant="secondary" size="lg" full onPress={() => router.replace('/text')} />
            <Button label="View my account" variant="ghost" full onPress={() => router.replace('/account')} />
          </View>
        </View>
      </Sheet>
    </View>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 3 }}>
      <AppText size={bold ? 16 : 14} weight={bold ? 'extrabold' : 'medium'} color={bold ? colors.ink : colors.text}>
        {k}
      </AppText>
      <AppText size={bold ? 18 : 14} weight={bold ? 'extrabold' : 'semibold'} color={colors.ink}>
        {v}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border },
  grid: { gap: 24, maxWidth: 1080, width: '100%', alignSelf: 'center' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16, borderBottomWidth: 2, borderColor: 'transparent' },
  tabActive: { borderColor: colors.primary },
  upi: { width: 120, flexGrow: 1, alignItems: 'center', gap: 8, padding: 14, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  upiActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  upiLogo: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bank: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, width: '47%', flexGrow: 1 },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border },
  warn: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: radius.md, backgroundColor: colors.goldSoft },
  successIcon: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
});
