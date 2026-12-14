import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FormMessage } from '@/components/ui/form-message';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Screen } from '@/components/ui/screen';
import { TextField, type TextInputRef } from '@/components/ui/text-field';
import { Colors, FontFamily, FontSize, Radius } from '@/constants/theme';
import { signUpWithEmail } from '@/features/auth/auth-service';
import { toAuthErrorMessage } from '@/features/auth/errors';
import {
  PASSWORD_MIN_LENGTH,
  validateEmail,
  validateNewPassword,
  validatePasswordConfirm,
} from '@/features/auth/validation';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

type FieldErrors = { email?: string; password?: string; confirm?: string };

const regions = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];

// Figma 359:285 → 359:306. 비밀번호는 이 화면의 메모리에만 두고 두 번째 단계에서 한 번만 가입한다.
export default function SignupScreen() {
  const { top } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [isProfile, setIsProfile] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [region, setRegion] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const passwordRef = useRef<TextInputRef>(null);
  const confirmRef = useRef<TextInputRef>(null);
  const { submitting, run } = useSubmitGuard();

  const handleSubmit = () =>
    run(async () => {
      setFormError(null);
      setAlreadyRegistered(false);
      const next: FieldErrors = {
        email: validateEmail(email),
        password: validateNewPassword(password),
        confirm: validatePasswordConfirm(password, confirm),
      };
      setErrors(next);
      if (next.email || next.password || next.confirm) {
        setIsProfile(false);
        return;
      }
      if (!isProfile) {
        setIsProfile(true);
        return;
      }

      try {
        const result = await signUpWithEmail(email, password, { displayName, region });
        switch (result.kind) {
          case 'confirmationRequired':
            router.replace({ pathname: '/verify-email', params: { email: result.email } });
            break;
          case 'alreadyRegistered':
            setAlreadyRegistered(true);
            setFormError('이미 가입된 이메일이에요. 로그인해 주세요.');
            break;
          case 'signedIn':
            // 이메일 인증이 꺼진 프로젝트: AuthProvider 가 홈으로 이동시킵니다.
            break;
        }
      } catch (error) {
        setFormError(toAuthErrorMessage(error));
      }
    });

  return (
    <Screen key={isProfile ? 'profile' : 'account'}>
      <View style={[styles.header, { marginTop: Math.max(24, Math.min(120, height - 580) - top) }]}>
        <Text style={styles.title} accessibilityRole="header">
          안녕하세요!
        </Text>
        <Text style={styles.subtitle} lineBreakStrategyIOS="hangul-word">{isProfile ? '이름과 지역은 선택 사항이에요. 비워 두고 시작할 수 있어요.' : '로그인에 사용할 이메일과 비밀번호를 입력해 주세요.'}</Text>
      </View>

      {isProfile ? (
        <View style={styles.fields}>
          <TextField variant="form" label="이름" placeholder="사용할 이름을 작성해 주세요"
            value={displayName} onChangeText={setDisplayName} maxLength={30} editable={!submitting} />
          <Text style={styles.label}>지역</Text>
          <Pressable style={styles.select} disabled={submitting} accessibilityRole="button"
            accessibilityLabel={region ? '선택한 지역 ' + region : '지역 선택'}
            onPress={() => setPickerOpen(true)}>
            <Text style={[styles.selected, !region && styles.placeholder]}>{region || '사는 지역을 찾아주세요'}</Text>
            <Image source={require('../../../assets/images/final/region.svg')} style={styles.arrow} />
          </Pressable>
          <Modal animationType="fade" transparent visible={pickerOpen} onRequestClose={() => setPickerOpen(false)}>
            <Pressable style={styles.overlay} onPress={() => setPickerOpen(false)} accessibilityLabel="지역 선택 닫기">
              <View style={styles.sheet} accessibilityViewIsModal>
                <Text style={styles.sheetTitle}>지역 선택</Text>
                <ScrollView keyboardShouldPersistTaps="handled">
                  {['', ...regions].map((value) => (
                    <Pressable key={value} style={styles.choice} accessibilityRole="radio"
                      accessibilityState={{ checked: value === region }}
                      onPress={() => { setRegion(value); setPickerOpen(false); }}>
                      <Text style={[styles.selected, value === region && styles.active]}>{value || '선택 안 함'}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </Modal>
        </View>
      ) : (
        <View style={styles.fields}>
          <TextField
            variant="form"
            label="이메일"
            placeholder="이메일을 적어주세요"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!submitting}
          />
          <TextField
            ref={passwordRef}
            variant="form"
            label="비밀번호"
            placeholder="비밀번호를 적어주세요"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
            editable={!submitting}
          />
          {!errors.password ? (
            <Text style={styles.hint}>영문과 숫자를 포함해 {PASSWORD_MIN_LENGTH}자 이상</Text>
          ) : null}
          <TextField
            ref={confirmRef}
            variant="form"
            label="비밀번호 확인"
            placeholder="비밀번호를 한번 더 적어주세요"
            value={confirm}
            onChangeText={setConfirm}
            error={errors.confirm}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
            editable={!submitting}
          />
        </View>
      )}

      <View style={styles.messages}>
        <FormMessage tone="error" message={formError} />
        {alreadyRegistered ? (
          <Pressable accessibilityRole="button" onPress={() => router.replace('/login')}>
            <Text style={styles.inlineAction}>로그인하러 가기</Text>
          </Pressable>
        ) : null}
      </View>

      <PrimaryButton title={isProfile ? '시작하기' : '다음'} loading={submitting} onPress={handleSubmit} />

      {isProfile ? (
        <Pressable style={styles.footer} accessibilityRole="button" disabled={submitting}
          onPress={() => { setIsProfile(false); setFormError(null); setAlreadyRegistered(false); }}>
          <Text style={styles.footerLink}>이전 단계로 돌아가기</Text>
        </Pressable>
      ) : (
        <View style={styles.footer}>
          <Text style={styles.footerText}>이미 계정이 있나요?</Text>
          <Link href="/login" replace asChild>
            <Pressable accessibilityRole="link" hitSlop={8} disabled={submitting}>
              <Text style={styles.footerLink}>로그인</Text>
            </Pressable>
          </Link>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    maxWidth: 302,
    gap: 10,
  },
  title: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.title,
    fontWeight: '600',
    color: Colors.black,
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.body,
    lineHeight: FontSize.body * 1.4,
    color: Colors.black,
    maxWidth: 285,
  },
  label: { fontSize: FontSize.label, fontFamily: FontFamily.regular, color: Colors.textSubtle },
  select: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, minHeight: 59, borderColor: Colors.borderLight, borderWidth: 1,
    borderRadius: Radius.inputSmall,
  },
  selected: { fontSize: FontSize.body, fontFamily: FontFamily.medium, color: Colors.text },
  placeholder: { color: Colors.textSubtle },
  arrow: { width: 14, height: 14 },
  overlay: { flex: 1, backgroundColor: '#0006', justifyContent: 'center', alignItems: 'center' },
  sheet: { backgroundColor: Colors.white, width: '82%', maxWidth: 380, maxHeight: '70%', padding: 20, borderRadius: 14 },
  sheetTitle: { fontSize: 20, fontFamily: FontFamily.semiBold, marginBottom: 12 },
  active: { color: Colors.primary, fontFamily: FontFamily.semiBold },
  choice: { paddingVertical: 13, borderTopWidth: 1, borderColor: Colors.divider },
  fields: {
    marginTop: 20,
    gap: 10,
  },
  hint: {
    marginTop: -4,
    fontSize: FontSize.caption,
    color: Colors.textSubtle,
  },
  messages: {
    marginTop: 20,
    marginBottom: 20,
    gap: 8,
  },
  inlineAction: {
    fontSize: FontSize.label,
    color: Colors.primary,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  footer: {
    marginTop: 18,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: FontSize.caption,
    color: Colors.textMuted,
  },
  footerLink: {
    fontSize: FontSize.caption,
    color: Colors.primary,
    fontWeight: '600',
  },
});
