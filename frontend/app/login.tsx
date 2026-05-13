import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../src/auth";
import { theme } from "../src/theme";

export default function Login() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState("admin@dk.local");
  const [password, setPassword] = useState("Admin123!");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = async () => {
    setErr(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      router.replace("/(app)");
    } catch (e: any) {
      setErr(e?.message || "Credenciales inválidas");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.bg}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoWrap}>
            <Image source={require("../assets/images/sh-logo.png")} style={styles.logo} resizeMode="contain" />
          </View>

          <View style={styles.brandBox}>
            <Text style={styles.brandMono}>SH GLOBAL · INCIDENT RESPONSE</Text>
            <Text style={styles.brandTitle}>Control de Tickets</Text>
            <Text style={styles.brandSub}>
              Reporta, asigna y resuelve incidencias en planta.
            </Text>
          </View>

          <View style={styles.card} testID="login-card">
            <Text style={styles.label}>EMAIL</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              style={styles.input}
              placeholder="tucorreo@empresa.com"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              testID="login-email"
            />
            <Text style={[styles.label, { marginTop: 16 }]}>CONTRASEÑA</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              testID="login-password"
            />

            {err && (
              <Text style={styles.err} testID="login-error">
                {err}
              </Text>
            )}

            <TouchableOpacity
              style={[styles.btn, busy && { opacity: 0.6 }]}
              onPress={onSubmit}
              disabled={busy}
              testID="login-submit"
            >
              {busy ? (
                <ActivityIndicator color="#09090b" />
              ) : (
                <Text style={styles.btnText}>INICIAR SESIÓN</Text>
              )}
            </TouchableOpacity>

            <View style={styles.demoBox}>
              <Text style={styles.demoTitle}>CUENTAS DEMO</Text>
              <Text style={styles.demoText}>admin@dk.local · Admin123!</Text>
              <Text style={styles.demoText}>manager@dk.local · Manager123!</Text>
              <Text style={styles.demoText}>tecnico@dk.local · Tecnico123!</Text>
              <Text style={styles.demoText}>lider@dk.local · Lider123!</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: theme.bg },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 20 },
  logoWrap: { alignItems: "center", marginBottom: 4 },
  logo: { width: 160, height: 90, backgroundColor: "#ffffff", borderRadius: 12, padding: 8 },
  brandBox: { alignItems: "flex-start" },
  brandMono: {
    color: "#10b981",
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "700",
    marginBottom: 8,
  },
  brandTitle: { color: theme.text, fontSize: 32, fontWeight: "800", letterSpacing: -0.5 },
  brandSub: { color: theme.textMuted, fontSize: 14, marginTop: 6 },
  card: {
    backgroundColor: theme.surface,
    borderRadius: 8,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.border,
  },
  label: { color: theme.textMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1.5 },
  input: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    color: theme.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 6,
    marginTop: 6,
    fontSize: 15,
  },
  btn: {
    backgroundColor: theme.text,
    paddingVertical: 14,
    borderRadius: 6,
    alignItems: "center",
    marginTop: 20,
  },
  btnText: { color: theme.bg, fontWeight: "800", letterSpacing: 1 },
  err: { color: theme.critica, marginTop: 12, fontSize: 13 },
  demoBox: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  demoTitle: { color: theme.textMuted, fontSize: 10, letterSpacing: 1.5, marginBottom: 8 },
  demoText: { color: theme.textMuted, fontSize: 12, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", marginTop: 2 },
});
