import type { Session, User } from '@supabase/supabase-js';

import { requireSupabase } from '@/lib/supabase/client';

import { getAuthRedirectUrl, getResetRedirectUrl } from './redirect';
import { normalizeEmail } from './validation';

/**
 * Supabase Auth 호출을 모아둔 곳. 화면에서는 이 함수들만 사용합니다.
 * 비밀번호는 Supabase Auth 가 해시해서 auth.users 에 보관하며, 앱 DB 에는 저장하지 않습니다.
 */

// ───────────────────────── 이메일 / 비밀번호 ─────────────────────────

export async function signInWithEmail(email: string, password: string): Promise<Session> {
  const { data, error } = await requireSupabase().auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });
  if (error) throw error;
  return data.session;
}

export async function requestPasswordReset(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: getResetRedirectUrl(),
  });
  if (error) throw error;
}

export async function verifyResetCode(code: string) {
  if (!code.trim()) throw new Error('재설정 링크를 확인해 주세요.');
  const { data, error } = await requireSupabase().auth.exchangeCodeForSession(code);
  if (error || !data.session?.user.id) throw new Error('재설정 링크를 확인해 주세요.');
  return data.session.user.id;
}

export async function updateResetPassword(verifiedId: string, password: string) {
  const auth = requireSupabase().auth;
  const { data, error } = await auth.getUser();
  if (error || !verifiedId || data.user?.id !== verifiedId) {
    throw new Error('계정이 변경됐어요. 재설정 메일을 다시 요청해 주세요.');
  }
  const result = await auth.updateUser({ password });
  if (result.error) throw result.error;
}

export type SignUpResult =
  /** 이메일 인증이 꺼져 있어 바로 로그인됨 */
  | { kind: 'signedIn'; session: Session }
  /** 이메일 인증 필요 — 세션 없음 */
  | { kind: 'confirmationRequired'; email: string }
  /** 이미 가입된 이메일 (Supabase 는 보안상 오류 대신 빈 identities 를 돌려줌) */
  | { kind: 'alreadyRegistered'; email: string };

export async function signUpWithEmail(
  email: string,
  password: string,
  profile: { displayName?: string; region?: string } = {},
): Promise<SignUpResult> {
  const normalized = normalizeEmail(email);
  const metadata = {
    ...(profile.displayName?.trim() ? { display_name: profile.displayName.trim() } : {}),
    ...(profile.region ? { region: profile.region } : {}),
  };
  const { data, error } = await requireSupabase().auth.signUp({
    email: normalized,
    password,
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
      ...(Object.keys(metadata).length ? { data: metadata } : {}),
    },
  });
  if (error) throw error;

  if (data.session) return { kind: 'signedIn', session: data.session };
  if (data.user && data.user.identities?.length === 0) {
    return { kind: 'alreadyRegistered', email: normalized };
  }
  return { kind: 'confirmationRequired', email: normalized };
}

export async function resendSignupEmail(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.resend({
    type: 'signup',
    email: normalizeEmail(email),
    options: { emailRedirectTo: getAuthRedirectUrl() },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  // 네트워크가 끊겨 서버 로그아웃이 실패해도 기기의 세션은 지워지도록 local scope 사용
  const { error } = await requireSupabase().auth.signOut({ scope: 'local' });
  if (error) throw error;
}

/** 서버에 다시 확인한 최신 사용자 정보 (세션에 저장된 값보다 신뢰도가 높음) */
export async function fetchCurrentUser(): Promise<User | null> {
  const { data, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  return data.user;
}
