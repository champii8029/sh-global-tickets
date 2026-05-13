import { useCallback, useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Alert,
} from "react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { theme } from "../../src/theme";

export default function ChatScreen() {
  const { user } = useAuth();
  const [departments, setDepartments] = useState<any[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [notifyTg, setNotifyTg] = useState(false);
  const pollRef = useRef<any>(null);
  const listRef = useRef<FlatList>(null);

  useEffect(() => {
    api.get<any[]>("/departments").then((d) => {
      setDepartments(d);
      if (user?.role === "admin" && d[0]) setSelected(d[0].name);
      else if (user?.department) setSelected(user.department);
    });
  }, [user]);

  const fetchMessages = useCallback(async (dept: string, after?: string) => {
    if (!dept) return;
    try {
      const url = after ? `/chat/${encodeURIComponent(dept)}/messages?after=${encodeURIComponent(after)}` : `/chat/${encodeURIComponent(dept)}/messages`;
      const data = await api.get<any[]>(url);
      if (data.length > 0) {
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const merged = [...prev, ...data.filter((m) => !seen.has(m.id))];
          return merged;
        });
        setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
      }
    } catch (e: any) {
      // dept might not be allowed
    }
  }, []);

  useEffect(() => {
    setMessages([]);
    if (!selected) return;
    fetchMessages(selected);
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(() => {
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        const after = last ? last.created_at : undefined;
        fetchMessages(selected, after);
        return prev;
      });
    }, 3000);
    return () => clearInterval(pollRef.current);
  }, [selected, fetchMessages]);

  const send = async () => {
    if (!text.trim() || !selected) return;
    try {
      const msg = await api.post(`/chat/${encodeURIComponent(selected)}/messages`, {
        text: text.trim(), notify_telegram: notifyTg,
      });
      setMessages((prev) => [...prev, msg]);
      setText("");
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };

  const accessibleDepts = user?.role === "admin" ? departments : departments.filter((d) => d.name === user?.department);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={styles.header}>
        <Text style={styles.title}>Chat</Text>
        <Text style={styles.sub}>{accessibleDepts.length === 1 ? `Sala: ${selected}` : "Selecciona un departamento"}</Text>
      </View>

      {user?.role === "admin" && (
        <View style={{ maxHeight: 50 }}>
          <FlatList
            horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
            data={accessibleDepts} keyExtractor={(d) => d.id}
            renderItem={({ item }) => (
              <TouchableOpacity onPress={() => setSelected(item.name)} style={[styles.chip, selected === item.name && styles.chipActive]}>
                <Text style={[styles.chipText, selected === item.name && styles.chipTextActive]}>{item.name}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListEmptyComponent={
          <View style={styles.empty}><Text style={styles.emptyText}>Sin mensajes aún. ¡Inicia la conversación!</Text></View>
        }
        renderItem={({ item }) => {
          const mine = item.author?.id === user?.id;
          return (
            <View style={[styles.msg, mine ? styles.msgMine : styles.msgOther]}>
              {!mine && <Text style={styles.msgAuthor}>{item.author?.full_name} · {item.author?.role}</Text>}
              <Text style={styles.msgText}>{item.text}</Text>
              <Text style={styles.msgTime}>{new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
            </View>
          );
        }}
      />

      <View style={styles.inputBar}>
        <TouchableOpacity onPress={() => setNotifyTg(!notifyTg)} style={[styles.tgToggle, notifyTg && styles.tgToggleOn]}>
          <Text style={[styles.tgText, notifyTg && { color: theme.bg }]}>TG</Text>
        </TouchableOpacity>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={selected ? `Mensaje a ${selected}...` : "Selecciona un depto"}
          placeholderTextColor={theme.textDim}
          style={styles.input}
          multiline
          editable={!!selected}
          onSubmitEditing={send}
          testID="chat-input"
        />
        <TouchableOpacity onPress={send} style={styles.sendBtn} disabled={!selected || !text.trim()} testID="chat-send">
          <Text style={{ color: theme.bg, fontWeight: "800" }}>→</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { padding: 16, paddingBottom: 4 },
  title: { color: theme.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  sub: { color: theme.textMuted, fontSize: 13, marginTop: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.border, alignSelf: "flex-start" },
  chipActive: { backgroundColor: theme.text, borderColor: theme.text },
  chipText: { color: theme.textMuted, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: theme.bg },
  empty: { padding: 30, alignItems: "center" },
  emptyText: { color: theme.textMuted },
  msg: { padding: 10, borderRadius: 10, maxWidth: "80%" },
  msgMine: { backgroundColor: "#0ea5e9", alignSelf: "flex-end" },
  msgOther: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, alignSelf: "flex-start" },
  msgAuthor: { color: theme.textMuted, fontSize: 10, fontWeight: "700", marginBottom: 2 },
  msgText: { color: theme.text, fontSize: 14 },
  msgTime: { color: theme.textDim, fontSize: 9, marginTop: 4, alignSelf: "flex-end" },
  inputBar: { flexDirection: "row", padding: 10, gap: 8, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.surface, alignItems: "flex-end" },
  tgToggle: { paddingHorizontal: 10, paddingVertical: 10, borderRadius: 6, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.bg },
  tgToggleOn: { backgroundColor: "#10b981", borderColor: "#10b981" },
  tgText: { color: theme.textMuted, fontSize: 10, fontWeight: "800" },
  input: { flex: 1, backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, color: theme.text, padding: 10, borderRadius: 6, maxHeight: 100 },
  sendBtn: { backgroundColor: theme.text, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 6, justifyContent: "center" },
});
