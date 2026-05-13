import { useEffect, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert,
  KeyboardAvoidingView, Platform, Image, ActivityIndicator,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { api } from "../../src/api";
import { theme, priorityLabel } from "../../src/theme";

const PRIORITIES = ["baja", "media", "alta", "critica"] as const;

export default function CreateTicket() {
  const router = useRouter();
  const [departments, setDepartments] = useState<any[]>([]);
  const [lines, setLines] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [dept, setDept] = useState<string>("");
  const [line, setLine] = useState<string>("");
  const [priority, setPriority] = useState<string>("media");
  const [location, setLocation] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    api.get("/departments").then((d: any) => { setDepartments(d); if (d[0]) setDept(d[0].name); }).catch(() => {});
    api.get("/lines").then((d: any) => setLines(d)).catch(() => {});
  }, []);

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permiso requerido", "Necesitamos permiso para acceder a tus fotos."); return; }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.5, base64: true,
    });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setImage(`data:image/jpeg;base64,${a.base64}`);
    }
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert("Permiso requerido", "Necesitamos permiso para usar la cámara."); return; }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.5, base64: true });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setImage(`data:image/jpeg;base64,${a.base64}`);
    }
  };

  const submit = async () => {
    setErrMsg(null);
    if (!title.trim() || !desc.trim() || !dept) {
      setErrMsg("Título, descripción y departamento son obligatorios.");
      return;
    }
    setBusy(true);
    try {
      const t = await api.post<any>("/tickets", {
        title, description: desc, department: dept, priority,
        location: location || null, line: line || null, image_base64: image,
      });
      setTitle(""); setDesc(""); setLocation(""); setImage(null); setPriority("media");
      router.replace(`/ticket/${t.id}`);
    } catch (e: any) {
      setErrMsg(e?.message || "Error al crear ticket");
    } finally {
      setBusy(false);
    }
  };

  const pColors: any = { baja: theme.baja, media: theme.media, alta: theme.alta, critica: theme.critica };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.h1}>Crear Ticket</Text>
        <Text style={styles.sub}>Reporta una incidencia y será notificada al departamento.</Text>

        <Text style={styles.label}>TÍTULO</Text>
        <TextInput value={title} onChangeText={setTitle} style={styles.input} placeholder="Ej. Falla en motor línea 2" placeholderTextColor={theme.textDim} testID="ticket-title" />

        <Text style={styles.label}>DESCRIPCIÓN</Text>
        <TextInput
          value={desc} onChangeText={setDesc} style={[styles.input, { minHeight: 100, textAlignVertical: "top" }]}
          placeholder="Describe la incidencia con detalle..." placeholderTextColor={theme.textDim}
          multiline testID="ticket-desc"
        />

        <Text style={styles.label}>DEPARTAMENTO</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 8 }}>
          {departments.map((d) => (
            <TouchableOpacity key={d.id} style={[styles.pill, dept === d.name && styles.pillActive]} onPress={() => setDept(d.name)}>
              <Text style={[styles.pillText, dept === d.name && styles.pillTextActive]}>{d.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.label}>LÍNEA / ÁREA</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 8 }}>
          <TouchableOpacity style={[styles.pill, !line && styles.pillActive]} onPress={() => setLine("")}>
            <Text style={[styles.pillText, !line && styles.pillTextActive]}>—</Text>
          </TouchableOpacity>
          {lines.map((l) => (
            <TouchableOpacity key={l.id} style={[styles.pill, line === l.name && styles.pillActive]} onPress={() => setLine(l.name)}>
              <Text style={[styles.pillText, line === l.name && styles.pillTextActive]}>{l.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.label}>PRIORIDAD</Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
          {PRIORITIES.map((p) => (
            <TouchableOpacity
              key={p}
              style={[styles.priorityBtn, priority === p && { backgroundColor: pColors[p] + "33", borderColor: pColors[p] }]}
              onPress={() => setPriority(p)}
              testID={`priority-${p}`}
            >
              <View style={[styles.dot, { backgroundColor: pColors[p] }]} />
              <Text style={[styles.priorityText, priority === p && { color: theme.text }]}>{priorityLabel[p]}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>UBICACIÓN (opcional)</Text>
        <TextInput value={location} onChangeText={setLocation} style={styles.input} placeholder="Ej. Bodega norte, estante 3" placeholderTextColor={theme.textDim} />

        <Text style={styles.label}>FOTO / EVIDENCIA</Text>
        {image ? (
          <View style={{ marginTop: 8 }}>
            <Image source={{ uri: image }} style={styles.preview} />
            <TouchableOpacity onPress={() => setImage(null)} style={styles.removeImg}>
              <Text style={{ color: theme.text, fontSize: 12 }}>Quitar foto</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
            <TouchableOpacity onPress={takePhoto} style={styles.imgBtn}>
              <Text style={styles.imgBtnText}>📸 Cámara</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={pickImage} style={styles.imgBtn}>
              <Text style={styles.imgBtnText}>🖼️ Galería</Text>
            </TouchableOpacity>
          </View>
        )}

        {errMsg && (
          <View style={{ marginTop: 16, padding: 12, borderWidth: 1, borderColor: theme.critica, borderRadius: 6, backgroundColor: theme.critica + "22" }}>
            <Text style={{ color: theme.critica, fontSize: 13 }} testID="create-error">{errMsg}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.submit, (busy || !dept) && { opacity: 0.6 }]}
          onPress={submit}
          disabled={busy || !dept}
          testID="submit-ticket"
        >
          {busy ? <ActivityIndicator color={theme.bg} /> : <Text style={styles.submitText}>CREAR TICKET</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  h1: { color: theme.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  sub: { color: theme.textMuted, marginTop: 4, marginBottom: 16 },
  label: { color: theme.textDim, fontSize: 10, fontWeight: "700", letterSpacing: 2, marginTop: 16 },
  input: {
    backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, color: theme.text,
    paddingHorizontal: 14, paddingVertical: 12, borderRadius: 6, marginTop: 6, fontSize: 15,
  },
  pill: { paddingHorizontal: 14, paddingVertical: 9, backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.border },
  pillActive: { backgroundColor: theme.text, borderColor: theme.text },
  pillText: { color: theme.textMuted, fontSize: 12, fontWeight: "600" },
  pillTextActive: { color: theme.bg },
  priorityBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: theme.surface, borderRadius: 6, borderWidth: 1, borderColor: theme.border, paddingVertical: 12, gap: 6,
  },
  priorityText: { color: theme.textMuted, fontSize: 11, fontWeight: "700" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  preview: { width: "100%", height: 200, borderRadius: 8, backgroundColor: theme.surface },
  removeImg: { marginTop: 8, alignSelf: "flex-start", backgroundColor: theme.surface, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4, borderWidth: 1, borderColor: theme.border },
  imgBtn: { flex: 1, backgroundColor: theme.surface, padding: 16, borderRadius: 6, borderWidth: 1, borderColor: theme.border, alignItems: "center" },
  imgBtnText: { color: theme.text, fontSize: 13, fontWeight: "600" },
  submit: { backgroundColor: theme.text, paddingVertical: 16, borderRadius: 6, alignItems: "center", marginTop: 24 },
  submitText: { color: theme.bg, fontWeight: "800", letterSpacing: 1 },
});
