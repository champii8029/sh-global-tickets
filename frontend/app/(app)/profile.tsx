import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert } from "react-native";
import { useRouter } from "expo-router";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { theme, roleLabel } from "../../src/theme";

export default function Profile() {
  const router = useRouter();
  const { user, logout, setUser } = useAuth();
  const [chatId, setChatId] = useState(user?.telegram_chat_id || "");
  const [busy, setBusy] = useState(false);

  const link = async () => {
    if (!chatId.trim()) { Alert.alert("Falta", "Ingresa tu Chat ID de Telegram"); return; }
    setBusy(true);
    try {
      const u = await api.put<any>("/auth/telegram", { telegram_chat_id: chatId.trim() });
      setUser(u);
      Alert.alert("✅ Vinculado", "Telegram conectado. Si configuraste un bot, recibirás una prueba.");
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setBusy(false); }
  };

  const onLogout = async () => {
    await logout();
    router.replace("/login");
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
      <Text style={styles.h1}>Perfil</Text>

      <View style={styles.card}>
        <Text style={styles.label}>NOMBRE</Text>
        <Text style={styles.value}>{user?.full_name}</Text>
        <Text style={styles.label}>EMAIL</Text>
        <Text style={styles.value}>{user?.email}</Text>
        <Text style={styles.label}>ROL</Text>
        <Text style={styles.value}>{roleLabel[user?.role || ""]}</Text>
        <Text style={styles.label}>DEPARTAMENTO</Text>
        <Text style={styles.value}>{user?.department || "—"}</Text>
      </View>

      <Text style={[styles.label, { marginTop: 24, paddingHorizontal: 0 }]}>NOTIFICACIONES TELEGRAM</Text>
      <View style={styles.card}>
        <Text style={styles.help}>
          Recibe notificaciones en Telegram. La forma más fácil:{" "}
          <Text style={{ color: theme.text, fontWeight: "700" }}>abre Telegram</Text>, busca el bot{" "}
          <Text style={{ color: "#10b981", fontWeight: "700" }}>@DLP_SHGLOBAL_Bot</Text> y envíale:
          {"\n\n"}
          <Text style={{ color: theme.text, fontFamily: "monospace" }}>/vincular {user?.email}</Text>
          {"\n\n"}
          Tu cuenta quedará vinculada automáticamente. También puedes pegar tu Chat ID manualmente abajo.
        </Text>
        <TextInput
          value={chatId} onChangeText={setChatId}
          style={styles.input} placeholder="Ej. 123456789" placeholderTextColor={theme.textDim}
          keyboardType="numeric" testID="telegram-chatid"
        />
        <TouchableOpacity style={styles.btn} onPress={link} disabled={busy} testID="link-telegram">
          <Text style={styles.btnText}>{user?.telegram_chat_id ? "ACTUALIZAR" : "VINCULAR"}</Text>
        </TouchableOpacity>
        {user?.telegram_chat_id && (
          <Text style={{ color: theme.cerrado, marginTop: 8, fontSize: 12 }}>✓ Vinculado: {user.telegram_chat_id}</Text>
        )}
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout} testID="logout-btn">
        <Text style={styles.logoutText}>CERRAR SESIÓN</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { color: theme.text, fontSize: 28, fontWeight: "800", marginBottom: 16, letterSpacing: -0.5 },
  card: { backgroundColor: theme.surface, padding: 16, borderRadius: 8, borderWidth: 1, borderColor: theme.border, marginTop: 6 },
  label: { color: theme.textDim, fontSize: 10, fontWeight: "700", letterSpacing: 2, marginTop: 10 },
  value: { color: theme.text, fontSize: 15, marginTop: 2 },
  help: { color: theme.textMuted, fontSize: 12, lineHeight: 18 },
  input: {
    backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, color: theme.text,
    paddingHorizontal: 14, paddingVertical: 12, borderRadius: 6, marginTop: 12, fontSize: 15,
  },
  btn: { backgroundColor: theme.text, paddingVertical: 12, borderRadius: 6, alignItems: "center", marginTop: 12 },
  btnText: { color: theme.bg, fontWeight: "800", letterSpacing: 1 },
  logoutBtn: { marginTop: 24, paddingVertical: 14, borderRadius: 6, alignItems: "center", borderWidth: 1, borderColor: theme.critica },
  logoutText: { color: theme.critica, fontWeight: "700", letterSpacing: 1 },
});
