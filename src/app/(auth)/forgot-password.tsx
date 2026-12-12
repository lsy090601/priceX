import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { Screen } from "@/components/ui/screen";
import { FormMessage } from "@/components/ui/form-message";
import { PrimaryButton } from "@/components/ui/primary-button";
import { TextField } from "@/components/ui/text-field";
import { validateEmail, normalizeEmail } from "@/features/auth/validation";
import { toAuthErrorMessage } from "@/features/auth/errors";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import { requireSupabase } from "@/lib/supabase/client";

export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === "string" ? params.email : "");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();
  const { run, submitting } = useSubmitGuard();
  const requestReset = () => run(async () => {
    const issue = validateEmail(email);
    setError(issue);
    if (issue) return;
    try {
      const result = await requireSupabase().auth.resetPasswordForEmail(normalizeEmail(email), {
        redirectTo: Linking.createURL("auth/reset"),
      });
      if (result.error) throw result.error;
      setSent(true);
    } catch (e) { setError(toAuthErrorMessage(e)); }
  });
  return (
    <Screen contentStyle={{ justifyContent: "center", gap: 18 }}>
      <Text style={{ fontSize: 24, fontWeight: "600" }}>비밀번호 찾기</Text>
      {sent ? (
        <FormMessage tone="success" message="가입된 주소라면 재설정 메일이 도착해요. 이 기기에서 메일 링크를 열어 주세요." />
      ) : <>
        <TextField label="이메일" variant="form" keyboardType="email-address" autoCapitalize="none"
          autoComplete="email" value={email} onChangeText={setEmail} editable={!submitting} />
        <FormMessage tone="error" message={error} />
        <PrimaryButton title="재설정 메일 받기" loading={submitting} onPress={requestReset} />
      </>}
      <Pressable onPress={() => router.replace("/login")} accessibilityRole="button" hitSlop={8}>
        <Text style={{ textAlign: "center" }}>로그인으로 돌아가기</Text>
      </Pressable>
    </Screen>
  );
}
