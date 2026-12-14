import { useFonts } from 'expo-font';
import { Image } from 'expo-image';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useLayoutEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BrandFonts, Colors, FontSize } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { supabaseEnv } from '@/lib/supabase/client';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        {process.env.EXPO_OS === 'web' && <WebNavigationFocus />}
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

// 웹에서 스택 뒤에 남은 화면의 버튼만 초점을 해제한다. 새 화면의 자동 초점은 유지한다.
function WebNavigationFocus() {
  const pathname = usePathname();
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest('[aria-hidden="true"]')) active.blur();
  }, [pathname]);
  return null;
}

function RootNavigator() {
  const { status } = useAuth();
  const [fontsLoaded, fontError] = useFonts(BrandFonts);
  const ready = status !== 'loading' && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (status === 'misconfigured') return <ConfigErrorScreen />;
  if (!ready) return <LoadingScreen />;

  const signedIn = status === 'signedIn';

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.white } }}>
      {/* 로그인한 사용자만 */}
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>

      {/* 로그인하지 않은 사용자만 */}
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      {/* 이메일 인증과 비밀번호 재설정 링크는 로그인 상태와 관계없이 열려야 함 */}
      <Stack.Screen name="auth/callback" />
      <Stack.Screen name="auth/reset" />
    </Stack>
  );
}

function LoadingScreen() {
  return (
    <View style={styles.center} accessibilityLabel="로그인 상태 확인 중">
      <Image source={require('../../assets/images/final/launch-bold.png')} style={styles.logo} contentFit="contain" accessibilityLabel="PRICEX" />
    </View>
  );
}

function ConfigErrorScreen() {
  const problems = supabaseEnv.ok ? [] : supabaseEnv.problems;
  return (
    <View style={[styles.center, { paddingHorizontal: 32 }]}>
      <Text style={styles.errorTitle}>Supabase 설정이 필요해요</Text>
      {problems.map((p) => (
        <Text key={p} style={styles.errorText}>
          • {p}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
  },
  logo: { width: 140, height: 39 },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 16,
  },
  errorText: {
    alignSelf: 'stretch',
    fontSize: FontSize.label,
    lineHeight: 22,
    color: Colors.error,
  },
});
