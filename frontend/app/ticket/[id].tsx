import { useCallback, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, Image, Alert, ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { theme, statusLabel, priorityLabel } from "../../src/theme";

const STATUSES = ["abierto", "en_proceso", "cerrado"] as const;

export default function TicketDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [t, setT] = useState<any>(null);
  const [comment, setComment] = useState("");
  const [users, setUsers] = useState<any[]>([]);
  const [showAssign, setShowAssign] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const data = await api.get(`/tickets/${id}`);
    setT(data);
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const canModify = user && user.role !== "lider";

  const setStatus = async (status: string) => {
    try { const u = await api.put(`/tickets/${id}`, { status }); setT(u); }
    catch (e: any) { Alert.alert("Error", e.message); }
  };

  const loadUsers = async () => {
    if (users.length === 0) {
      try { const u = await api.get<any[]>("/users"); setUsers(u.filter((x) => x.is_active && x.role !== "lider")); }
      catch (e: any) { Alert.alert("Error", "No tienes permiso para asignar."); return; }
    }
    setShowAssign(!showAssign);
  };

  const assign = async (uid: string) => {
    try { const u = await api.put(`/tickets/${id}`, { assigned_to: uid }); setT(u); setShowAssign(false); }
    catch (e: any) { Alert.alert("Error", e.message); }
  };

  const addComment = async () => {
    if (!comment.trim()) return;
    try { await api.post(`/tickets/${id}/comments`, { text: comment.trim() }); setComment(""); load(); }
    catch (e: any) { Alert.alert("Error", e.message); }
  };

  if (!t) return <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={theme.text} /></View>;

  const sColors: any = { abierto: theme.abierto, en_proceso: theme.en_proceso, cerrado: theme.cerrado };
  const pColors: any = { baja: theme.baja, media: theme.media, alta: theme.alta, critica: theme.critica };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
      <Text style={styles.mono}>{t.short_id}</Text>
      <Text style={styles.title}>{t.title}</Text>

      <View style={styles.row}>
        <View style={[styles.badge, { borderColor: sColors[t.status], backgroundColor: sColors[t.status] + "22" }]}>
          <Text style={[styles.badgeText, { color: sColors[t.status] }]}>{statusLabel[t.status]}</Text>
        </View>
        <View style={[styles.badge, { borderColor: pColors[t.priority], backgroundColor: pColors[t.priority] + "22" }]}>
          <Text style={[styles.badgeText, { color: pColors[t.priority] }]}>{priorityLabel[t.priority]}</Text>
        </View>
      </View>

      {t.image_base64 && <Image source={{ uri: t.image_base64 }} style={styles.image} />}

      <View style={styles.metaCard}>
        <MetaRow label="DEPARTAMENTO" value={t.department} />
        <MetaRow label="LÍNEA" value={t.line || "—"} />
        <MetaRow label="UBICACIÓN" value={t.location || "—"} />
        <MetaRow label="CREADO POR" value={t.created_by?.full_name} />
        <MetaRow label="ASIGNADO" value={t.assigned_to?.full_name || "Sin asignar"} />
      </View>

      <Text style={styles.section}>DESCRIPCIÓN</Text>
      <View style={styles.descCard}><Text style={styles.descText}>{t.description}</Text></View>

      {canModify && (
        <>
          <Text style={styles.section}>CAMBIAR ESTADO</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            {STATUSES.map((s) => (
              <TouchableOpacity
                key={s}
                onPress={() => setStatus(s)}
                style={[styles.statusBtn, t.status === s && { backgroundColor: sColors[s] + "33", borderColor: sColors[s] }]}
              >
                <Text style={[styles.statusBtnText, t.status === s && { color: sColors[s] }]}>{statusLabel[s]}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity onPress={loadUsers} style={styles.assignBtn}>
            <Text style={{ color: theme.text, fontWeight: "600" }}>
              {showAssign ? "Cerrar asignación" : t.assigned_to ? "Reasignar técnico" : "Asignar técnico"}
            </Text>
          </TouchableOpacity>
          {showAssign && (
            <View style={{ marginTop: 8, gap: 6 }}>
              {users.map((u) => (
                <TouchableOpacity key={u.id} onPress={() => assign(u.id)} style={styles.userOpt}>
                  <Text style={{ color: theme.text, fontWeight: "600" }}>{u.full_name}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11 }}>{u.role} · {u.department}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </>
      )}

      <Text style={styles.section}>COMENTARIOS ({t.comments?.length || 0})</Text>
      {t.comments?.map((c: any) => (
        <View key={c.id} style={styles.commentCard}>
          <Text style={styles.commentAuthor}>{c.by.full_name}</Text>
          <Text style={styles.commentText}>{c.text}</Text>
        </View>
      ))}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
        <TextInput
          value={comment} onChangeText={setComment}
          placeholder="Escribe un comentario..." placeholderTextColor={theme.textDim}
          style={[styles.commentInput, { flex: 1 }]} multiline
        />
        <TouchableOpacity onPress={addComment} style={styles.sendBtn}>
          <Text style={{ color: theme.bg, fontWeight: "700" }}>Enviar</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.section}>HISTORIAL</Text>
      {t.history?.map((h: any, i: number) => (
        <Text key={i} style={styles.histText}>· {h.action} — {h.by}</Text>
      ))}
    </ScrollView>
  );
}

function MetaRow({ label, value }: any) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      <Text style={{ color: theme.textDim, fontSize: 10, letterSpacing: 1, fontWeight: "700" }}>{label}</Text>
      <Text style={{ color: theme.text, fontSize: 13, fontWeight: "600", maxWidth: "60%", textAlign: "right" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mono: { color: theme.textDim, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  title: { color: theme.text, fontSize: 24, fontWeight: "800", marginTop: 4, letterSpacing: -0.5 },
  row: { flexDirection: "row", gap: 8, marginTop: 10 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4, borderWidth: 1 },
  badgeText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5 },
  image: { width: "100%", height: 220, borderRadius: 8, marginTop: 16, backgroundColor: theme.surface },
  metaCard: { backgroundColor: theme.surface, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: theme.border, marginTop: 16 },
  section: { color: theme.textDim, fontSize: 10, letterSpacing: 2, fontWeight: "700", marginTop: 20, marginBottom: 6 },
  descCard: { backgroundColor: theme.surface, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: theme.border },
  descText: { color: theme.text, fontSize: 14, lineHeight: 20 },
  statusBtn: { flex: 1, padding: 12, backgroundColor: theme.surface, borderRadius: 6, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
  statusBtnText: { color: theme.textMuted, fontSize: 12, fontWeight: "700" },
  assignBtn: { marginTop: 10, padding: 12, backgroundColor: theme.surface, borderRadius: 6, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
  userOpt: { padding: 12, backgroundColor: theme.surface, borderRadius: 6, borderWidth: 1, borderColor: theme.border },
  commentCard: { backgroundColor: theme.surface, padding: 12, borderRadius: 6, borderWidth: 1, borderColor: theme.border, marginTop: 6 },
  commentAuthor: { color: theme.textMuted, fontSize: 11, fontWeight: "700" },
  commentText: { color: theme.text, fontSize: 13, marginTop: 4 },
  commentInput: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, color: theme.text, padding: 10, borderRadius: 6, minHeight: 44 },
  sendBtn: { backgroundColor: theme.text, paddingHorizontal: 14, borderRadius: 6, justifyContent: "center" },
  histText: { color: theme.textMuted, fontSize: 12, marginTop: 4 },
});
