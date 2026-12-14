import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppAlert } from "@/components/ui/app-alert";
import { TabBar } from "@/components/tab-bar";
import { Colors, FontFamily, MobilePage } from "@/constants/theme";
import { useAuth } from "@/features/auth/auth-provider";
import { useSubmitGuard } from "@/hooks/use-submit-guard";

const links = [
  ["/cart", "장바구니"],
  ["/checklist", "장보기 체크리스트"],
  ["/forecast", "가공식품 예상가 검색"],
] as const;

export default function MyPage() {
  const showAlert = useAppAlert();
  const { user, signOut } = useAuth();
  const { top } = useSafeAreaInsets();
  const { submitting, run } = useSubmitGuard();
  const logout = () => run(async () => {
    try { await signOut(); }
    catch { showAlert("로그아웃하지 못했어요", "네트워크를 확인하고 다시 시도해 주세요."); }
  });
  return (
    <View style={[styles.root, { paddingTop: top }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>마이페이지</Text>
        <View style={styles.account}>
          <Text style={styles.label}>로그인 계정</Text>
          <Text selectable style={styles.email}>{user?.email ?? "연결된 계정"}</Text>
          {!!user?.created_at && <Text style={styles.meta}>가입일  {user.created_at.slice(0, 10)}</Text>}
        </View>
        <Text style={styles.section}>내 장보기</Text>
        {links.map(([path, label]) => (
          <Pressable key={path} style={styles.row} accessibilityRole="button" onPress={() => router.push(path)}>
            <Text style={styles.item}>{label}</Text>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        ))}
        <Pressable style={styles.row} accessibilityRole="button" disabled={submitting} onPress={logout}>
          <Text style={styles.logout}>{submitting ? "로그아웃 중…" : "로그아웃"}</Text>
        </Pressable>
      </ScrollView>
      <TabBar active="mypage" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: MobilePage,
  content: { padding: 22, paddingBottom: 44 },
  title: { fontFamily: FontFamily.semiBold, fontSize: 25, color: Colors.text, marginBottom: 24 },
  account: { backgroundColor: "#eef8f0", borderRadius: 18, padding: 20, gap: 8 },
  label: { fontSize: 13, color: "#246842", fontFamily: FontFamily.medium },
  email: { fontSize: 18, color: Colors.text, fontFamily: FontFamily.semiBold },
  meta: { fontSize: 13, color: "#57685c" },
  section: { fontFamily: FontFamily.semiBold, marginTop: 32, marginBottom: 8, color: "#246842" },
  row: { minHeight: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#ecf0ed" },
  item: { fontSize: 16, color: Colors.text, fontFamily: FontFamily.regular },
  arrow: { fontSize: 25, color: Colors.primary },
  logout: { fontSize: 15, color: Colors.error, fontFamily: FontFamily.medium },
});
