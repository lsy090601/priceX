import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text } from "react-native";
import { Screen } from "@/components/ui/screen";
import { FormMessage } from "@/components/ui/form-message";
import { PrimaryButton } from "@/components/ui/primary-button";
import { TextField } from "@/components/ui/text-field";
import { validateNewPassword, validatePasswordConfirm } from "@/features/auth/validation";
import { toAuthErrorMessage } from "@/features/auth/errors";
import { useAuth } from "@/features/auth/auth-provider";
import { useSubmitGuard } from "@/hooks/use-submit-guard";
import { requireSupabase } from "@/lib/supabase/client";

export default function PasswordReset() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { user } = useAuth();
  const [verified, setVerified] = useState<{ code: string; id: string } | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string>();
  const { run, submitting } = useSubmitGuard();
  const pending = useRef<{ code: string; exchange: Promise<string> } | null>(null);
  useEffect(() => {
    if (!code || typeof code !== "string") return;
    let active = true;
    if (pending.current?.code !== code) {
      const exchange = requireSupabase().auth.exchangeCodeForSession(code).then(({ data, error }) => {
        if (error || !data.session) throw new Error("Invalid link");
        return data.session.user.id;
      });
      pending.current = { code, exchange };
    }
    pending.current.exchange.then(
      id => { if (active) setVerified({ code, id }); },
      () => { if (active) setVerified({ code, id: "" }); },
    );
    return () => { active = false; };
  }, [code]);
  const change = () => run(async () => {
    if (!verified?.id || verified.code !== code || user?.id !== verified.id) return;
    const issue = validateNewPassword(password) ?? validatePasswordConfirm(password, confirm);
    setError(issue);
    if (issue) return;
    try {
      const result = await requireSupabase().auth.updateUser({ password });
      if (result.error) throw result.error;
      router.replace("/");
    } catch (e) { setError(toAuthErrorMessage(e)); }
  });
  return (
    <Screen contentStyle={{ justifyContent: "center", gap: 18 }}>
      <Text style={{ fontSize: 24, fontWeight: "600" }}>새 비밀번호 설정</Text>
      {typeof code === "string" && code && verified?.code !== code ? <ActivityIndicator /> :
        !verified?.id || verified.id !== user?.id ? <>
          <FormMessage tone="error" message="링크를 확인하지 못했어요. 메일을 요청한 기기에서 최신 링크를 열어 주세요." />
          <PrimaryButton title="돌아가기" onPress={() => router.replace(user ? "/" : "/login")} />
        </> : <>
          <TextField secureTextEntry autoComplete="new-password" placeholder="영문과 숫자 포함 8자 이상" value={password} onChangeText={setPassword} />
          <TextField secureTextEntry autoComplete="new-password" placeholder="비밀번호 확인" value={confirm} onChangeText={setConfirm} />
          <FormMessage tone="error" message={error} />
          <PrimaryButton title="변경하고 시작하기" loading={submitting} onPress={change} />
        </>}
    </Screen>
  );
}
