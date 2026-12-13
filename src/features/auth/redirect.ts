import * as Linking from 'expo-linking';

/**
 * 가입 인증 메일에서 앱으로 돌아올 주소.
 * - 개발 빌드/스토어 앱: pricex://auth/callback
 * - Expo Go: exp://<내 PC IP>:8081/--/auth/callback
 * 이 주소들을 Supabase > Authentication > URL Configuration > Redirect URLs 에 등록해야 합니다.
 */
export function getAuthRedirectUrl(): string {
  return Linking.createURL('auth/callback');
}

export function getResetRedirectUrl(): string {
  return Linking.createURL('auth/reset');
}
