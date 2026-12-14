import { createContext, useContext, useState, type PropsWithChildren } from "react";
import { Alert, Modal, Pressable, StyleSheet, Text, View, type AlertButton } from "react-native";

import { Colors, FontFamily, FontSize, Radius, Spacing } from "@/constants/theme";

type ShowAlert = (title: string, message: string, buttons?: AlertButton[]) => void;
const Context = createContext<ShowAlert>(Alert.alert);

export const useAppAlert = () => useContext(Context);

// React Native Web의 Alert.alert는 아무 동작도 하지 않는다. 앱에서는 OS 대화상자를 유지한다.
export function AppAlertProvider({ children }: PropsWithChildren) {
  const [dialog, setDialog] = useState<{ title: string; message: string; buttons: AlertButton[] } | null>(null);
  if (process.env.EXPO_OS !== "web") return children;

  const show: ShowAlert = (title, message, buttons = [{ text: "확인" }]) => {
    setDialog({ title, message, buttons });
  };
  const dismiss = () => setDialog(null);
  return (
    <Context.Provider value={show}>
      {children}
      {dialog && (
        <Modal transparent animationType="fade" onRequestClose={dismiss}>
          <View style={s.overlay}>
            <View style={s.card} accessibilityViewIsModal>
              <Text style={s.title} accessibilityRole="header">{dialog.title}</Text>
              <Text style={s.body} accessibilityRole="alert">{dialog.message}</Text>
              <View style={s.actions}>
                {dialog.buttons.map(({ text, style, onPress }) => (
                  <Pressable key={text} accessibilityRole="button"
                    style={({ pressed }) => [s.button, style === "destructive" && s.danger,
                      style === "cancel" && s.cancel, pressed && s.pressed]}
                    onPress={() => { dismiss(); onPress?.(); }}>
                    <Text style={[s.label, style === "cancel" && s.cancelLabel]}>{text}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </Modal>
      )}
    </Context.Provider>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: Spacing.lg, backgroundColor: "rgba(0,0,0,0.35)" },
  card: { width: "100%", maxWidth: 329, padding: Spacing.lg, backgroundColor: Colors.white, borderRadius: Radius.input, gap: 12 },
  title: { fontFamily: FontFamily.semiBold, color: Colors.text, fontSize: 18 },
  body: { fontFamily: FontFamily.regular, color: Colors.optionText, fontSize: FontSize.body, lineHeight: 23 },
  actions: { flexDirection: "row", marginTop: Spacing.sm, gap: 10 },
  button: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 48, backgroundColor: Colors.primary, borderRadius: Radius.button },
  label: { fontFamily: FontFamily.medium, color: Colors.white, fontSize: FontSize.body },
  danger: { backgroundColor: Colors.error },
  cancel: { backgroundColor: Colors.optionInactive },
  cancelLabel: { color: Colors.optionText },
  pressed: { opacity: 0.75 },
});
