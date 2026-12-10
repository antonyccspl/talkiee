import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, TextInputInstance, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Chip, Field } from '@/components/ui/primitives';
import { Logo } from '@/components/ui/Logo';
import { StatePicker } from '@/components/chat/MatchSetup';
import { colors, fonts, gradients, radius, shadow } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { AuthError, MOCK_OTP, authService, isMockAuth, isValidIndianMobile, maskPhone } from '@/services/auth';
import { useAppStore } from '@/store/useAppStore';
import { Gender } from '@/services/types';
import { LANGUAGES } from '@/data/india';

type Step = 'phone' | 'otp' | 'profile';

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ next?: string }>();
  const nextHref = typeof params.next === 'string' && params.next.startsWith('/') ? params.next : '/account';
  const { isDesktop } = useBreakpoint();
  const signIn = useAppStore((s) => s.signIn);
  const existing = useAppStore((s) => s.user);
  const toast = useAppStore((s) => s.toast);

  const [step, setStep] = useState<Step>('phone');
  const [number, setNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [agree, setAgree] = useState(true);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const sendOtp = async () => {
    setError('');
    if (!isValidIndianMobile(number)) return setError('Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.');
    if (!agree) return setError('Please accept the Terms to continue.');
    setLoading(true);
    try {
      const res = await authService.sendOtp(number);
      setPhone(res.phone);
      setResendIn(res.resendAfterSec);
      setOtp('');
      setStep('otp');
      toast(`OTP sent to ${maskPhone(res.phone)}`, 'success');
    } catch (e) {
      setError(e instanceof AuthError ? e.message : 'Could not send OTP. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const verify = async (code = otp) => {
    if (code.length !== 6) return;
    setError('');
    setLoading(true);
    try {
      const user = await authService.verifyOtp(phone, code, existing);
      signIn(user);
      if (!user.displayName) setStep('profile');
      else {
        toast('Signed in', 'success');
        router.replace(nextHref as any);
      }
    } catch (e) {
      setError(e instanceof AuthError ? e.message : 'Verification failed.');
      setOtp('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
      {isDesktop ? <SidePanel /> : null}
      <ScrollView contentContainerStyle={styles.formWrap} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 420, gap: 22 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Logo />
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.close} accessibilityLabel="Close">
              <Feather name="x" size={20} color={colors.text} />
            </Pressable>
          </View>

          <StepDots step={step} />

          {step === 'phone' ? (
            <>
              <View style={{ gap: 8 }}>
                <AppText variant="h2">Sign in with your mobile</AppText>
                <AppText variant="body">We’ll send a 6-digit OTP by SMS. Your number is never shown to anyone you chat with.</AppText>
              </View>
              <View style={{ gap: 6 }}>
                <AppText weight="semibold" color={colors.ink} size={14}>
                  Mobile number
                </AppText>
                <View style={[styles.phoneRow, !!error && { borderColor: colors.danger }]}>
                  <View style={styles.cc}>
                    <AppText size={18}>🇮🇳</AppText>
                    <AppText weight="bold" color={colors.ink}>
                      +91
                    </AppText>
                  </View>
                  <TextInput
                    value={number}
                    onChangeText={(t) => {
                      setNumber(t.replace(/\D/g, '').slice(0, 10));
                      setError('');
                    }}
                    placeholder="98765 43210"
                    placeholderTextColor={colors.faint}
                    keyboardType="phone-pad"
                    autoComplete="tel-national"
                    textContentType="telephoneNumber"
                    autoFocus
                    onSubmitEditing={sendOtp}
                    maxLength={10}
                    style={[styles.phoneInput, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]}
                    accessibilityLabel="10 digit mobile number"
                  />
                  {isValidIndianMobile(number) ? <Feather name="check-circle" size={20} color={colors.successDot} style={{ marginRight: 14 }} /> : null}
                </View>
                {error ? (
                  <AppText variant="small" color={colors.danger}>
                    {error}
                  </AppText>
                ) : null}
              </View>
              <Pressable onPress={() => setAgree((a) => !a)} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <Feather name={agree ? 'check-square' : 'square'} size={18} color={agree ? colors.primary : colors.faint} style={{ marginTop: 1 }} />
                <AppText variant="small" style={{ flex: 1 }}>
                  I’m 18+ and agree to the{' '}
                  <AppText variant="small" weight="bold" color={colors.primary} onPress={() => router.push('/legal/terms')}>
                    Terms
                  </AppText>{' '}
                  and{' '}
                  <AppText variant="small" weight="bold" color={colors.primary} onPress={() => router.push('/legal/privacy')}>
                    Privacy Policy
                  </AppText>
                </AppText>
              </Pressable>
              <Button label="Send OTP" size="lg" full loading={loading} onPress={sendOtp} disabled={number.length !== 10} iconRight="arrow-right" />
              <View style={styles.note}>
                <Feather name="info" size={16} color={colors.primary} />
                <AppText variant="small" style={{ flex: 1 }}>
                  Free chat never needs sign-in. You only need an account to buy and keep <AppText variant="small" weight="bold" color={colors.ink}>Premium</AppText>.
                </AppText>
              </View>
            </>
          ) : null}

          {step === 'otp' ? (
            <>
              <View style={{ gap: 8 }}>
                <AppText variant="h2">Enter OTP</AppText>
                <AppText variant="body">
                  Sent to <AppText weight="bold" color={colors.ink}>{maskPhone(phone)}</AppText>{' '}
                  <AppText weight="bold" color={colors.primary} onPress={() => setStep('phone')}>
                    Change
                  </AppText>
                </AppText>
              </View>
              <OtpInput
                value={otp}
                onChange={(v) => {
                  setOtp(v);
                  setError('');
                  if (v.length === 6) verify(v);
                }}
                error={!!error}
              />
              {error ? (
                <AppText variant="small" color={colors.danger}>
                  {error}
                </AppText>
              ) : null}
              <Button label="Verify & continue" size="lg" full loading={loading} disabled={otp.length !== 6} onPress={() => verify()} />
              <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
                {resendIn > 0 ? (
                  <AppText variant="small">Resend OTP in 0:{String(resendIn).padStart(2, '0')}</AppText>
                ) : (
                  <AppText variant="small" weight="bold" color={colors.primary} onPress={sendOtp}>
                    Resend OTP
                  </AppText>
                )}
              </View>
              {isMockAuth ? (
                <View style={[styles.note, { backgroundColor: colors.accentSoft }]}>
                  <Feather name="terminal" size={16} color={colors.accent} />
                  <AppText variant="small" style={{ flex: 1 }}>
                    Demo mode: use OTP <AppText variant="small" weight="extrabold" color={colors.ink}>{MOCK_OTP}</AppText>
                  </AppText>
                </View>
              ) : null}
            </>
          ) : null}

          {step === 'profile' ? <ProfileStep onDone={() => router.replace(nextHref as any)} /> : null}
        </View>
      </ScrollView>
    </View>
  );
}

function StepDots({ step }: { step: Step }) {
  const idx = { phone: 0, otp: 1, profile: 2 }[step];
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ height: 4, flex: 1, borderRadius: 2, backgroundColor: i <= idx ? colors.primary : colors.border }} />
      ))}
    </View>
  );
}

export function OtpInput({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: boolean }) {
  const ref = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(true);
  return (
    <Pressable onPress={() => ref.current?.focus()} style={{ position: 'relative' }}>
      <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'space-between' }}>
        {Array.from({ length: 6 }).map((_, i) => {
          const active = focused && (i === value.length || (i === 5 && value.length === 6));
          return (
            <View key={i} style={[styles.otpBox, active && { borderColor: colors.primary, ...shadow(1) }, error && { borderColor: colors.danger }, !!value[i] && { backgroundColor: colors.primarySoft }]}>
              <AppText weight="extrabold" color={colors.ink} size={24}>
                {value[i] ?? ''}
              </AppText>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        autoFocus
        maxLength={6}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[StyleSheet.absoluteFill, { opacity: 0.01, color: 'transparent' }, Platform.OS === 'web' && ({ outlineStyle: 'none', caretColor: 'transparent' } as any)]}
        accessibilityLabel="6 digit OTP"
      />
    </Pressable>
  );
}

function ProfileStep({ onDone }: { onDone: () => void }) {
  const user = useAppStore((s) => s.user);
  const guest = useAppStore((s) => s.guest);
  const update = useAppStore((s) => s.updateProfile);
  const toast = useAppStore((s) => s.toast);
  const [name, setName] = useState(user?.displayName || guest.handle);
  const [gender, setGender] = useState<Gender | undefined>(user?.gender);
  const [state, setState] = useState<string | undefined>(user?.state);
  const [langs, setLangs] = useState<string[]>(user?.languages ?? ['English', 'Hindi']);
  const [picker, setPicker] = useState(false);

  const save = () => {
    update({ displayName: name.trim() || guest.handle, gender, state, languages: langs });
    toast('Profile saved. Welcome to Talkiee!', 'success');
    onDone();
  };

  return (
    <>
      <View style={{ gap: 8 }}>
        <AppText variant="h2">Set up your profile</AppText>
        <AppText variant="body">Optional, but it makes Premium filters work for others too. Only your chat name is ever shown.</AppText>
      </View>
      <Field label="Chat name" value={name} onChangeText={(t) => setName(t.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24))} hint="Letters, numbers and _ only" />
      <View style={{ gap: 8 }}>
        <AppText weight="semibold" color={colors.ink} size={14}>
          I am
        </AppText>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(
            [
              ['male', 'Male'],
              ['female', 'Female'],
              ['other', 'Other'],
            ] as const
          ).map(([g, l]) => (
            <Chip key={g} label={l} selected={gender === g} onPress={() => setGender(g)} style={{ flex: 1 }} />
          ))}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <AppText weight="semibold" color={colors.ink} size={14}>
          State (for Nearby matching)
        </AppText>
        <Pressable onPress={() => setPicker(true)} style={styles.select}>
          <Feather name="map-pin" size={16} color={colors.muted} />
          <AppText weight="medium" color={state ? colors.ink : colors.faint} style={{ flex: 1 }}>
            {state ?? 'Select your state'}
          </AppText>
          <Feather name="chevron-down" size={18} color={colors.muted} />
        </Pressable>
      </View>
      <View style={{ gap: 8 }}>
        <AppText weight="semibold" color={colors.ink} size={14}>
          Languages I speak
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LANGUAGES.map((l) => (
            <Chip key={l} label={l} size="sm" selected={langs.includes(l)} onPress={() => setLangs((p) => (p.includes(l) ? p.filter((x) => x !== l) : [...p, l]))} />
          ))}
        </View>
      </View>
      <Button label="Save & continue" size="lg" full onPress={save} />
      <Pressable onPress={onDone} style={{ alignSelf: 'center' }}>
        <AppText variant="small" weight="semibold">
          Skip for now
        </AppText>
      </Pressable>
      <StatePicker visible={picker} current={state} onClose={() => setPicker(false)} onPick={(s) => { setState(s); setPicker(false); }} />
    </>
  );
}

function SidePanel() {
  return (
    <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.side}>
      <Logo light />
      <View style={{ gap: 18 }}>
        <AppText variant="h1" color={colors.white}>
          Meet the people{'\n'}you actually want to meet.
        </AppText>
        {[
          ['users', 'Gender filter'],
          ['map-pin', 'Nearby & state matching'],
          ['globe', 'Match by language'],
          ['zap', 'Priority matching'],
        ].map(([i, t]) => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={styles.sideIcon}>
              <Feather name={i as any} size={16} color={colors.white} />
            </View>
            <AppText weight="semibold" color={colors.white} size={16}>
              {t}
            </AppText>
          </View>
        ))}
      </View>
      <AppText size={13} color="rgba(255,255,255,0.7)">
        🔒 Secured with OTP · Your number stays private
      </AppText>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  formWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', height: 60, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  cc: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, height: '100%', borderRightWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  phoneInput: { flex: 1, height: '100%', paddingHorizontal: 16, fontFamily: fonts.bold, fontSize: 20, letterSpacing: 1.5, color: colors.ink, minWidth: 0 },
  note: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center' },
  otpBox: { flex: 1, maxWidth: 58, aspectRatio: 0.85, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 14, backgroundColor: colors.surface },
  side: { width: '42%', maxWidth: 560, padding: 48, justifyContent: 'space-between' },
  sideIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
});
