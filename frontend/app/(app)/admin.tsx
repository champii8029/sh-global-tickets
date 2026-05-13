import { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from "react-native";
import { useFocusEffect } from "expo-router";
import { api } from "../../src/api";
import { theme, roleLabel } from "../../src/theme";

const ROLES = ["admin", "manager", "supervisor", "lider"] as const;

export default function Admin() {
  const [users, setUsers] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [newDept, setNewDept] = useState("");
  const [tab, setTab] = useState<"users" | "departments">("users");

  const load = useCallback(async () => {
    const [u, d] = await Promise.all([api.get<any[]>("/users"), api.get<any[]>("/departments")]);
    setUsers(u); setDepartments(d);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const updateRole = async (uid: string, role: string) => {
    try { await api.put(`/users/${uid}`, { role }); load(); }
    catch (e: any) { Alert.alert("Error", e.message); }
  };

  const toggleActive = async (u: any) => {
    try { await api.put(`/users/${u.id}`, { is_active: !u.is_active }); load(); }
    catch (e: any) { Alert.alert("Error", e.message); }
  };

  const addDept = async () => {
    if (!newDept.trim()) return;
    try { await api.post("/departments", { name: newDept.trim() }); setNewDept(""); load(); }
    catch (e: any) { Alert.alert("Error", e.message); }
  };

  const delDept = async (id: string, name: string) => {
    Alert.alert("Eliminar", `¿Eliminar departamento "${name}"?`, [
      { text: "Cancelar" },
      { text: "Eliminar", style: "destructive", onPress: async () => { await api.del(`/departments/${id}`); load(); } },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ padding: 16 }}>
        <Text style={styles.h1}>Administración</Text>
        <View style={styles.tabs}>
          <TouchableOpacity onPress={() => setTab("users")} style={[styles.tab, tab === "users" && styles.tabActive]}>
            <Text style={[styles.tabText, tab === "users" && styles.tabTextActive]}>Usuarios ({users.length})</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setTab("departments")} style={[styles.tab, tab === "departments" && styles.tabActive]}>
            <Text style={[styles.tabText, tab === "departments" && styles.tabTextActive]}>Departamentos</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 120 }}>
        {tab === "users" && users.map((u) => (
          <View key={u.id} style={styles.card}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{u.full_name}</Text>
                <Text style={styles.email}>{u.email}</Text>
                <Text style={styles.dept}>{u.department || "Sin depto"} · {roleLabel[u.role]}</Text>
              </View>
              <TouchableOpacity onPress={() => toggleActive(u)} style={[styles.statusToggle, { borderColor: u.is_active ? theme.cerrado : theme.critica }]}>
                <Text style={{ color: u.is_active ? theme.cerrado : theme.critica, fontSize: 10, fontWeight: "700" }}>
                  {u.is_active ? "ACTIVO" : "INACTIVO"}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.roleRow}>
              {ROLES.map((r) => (
                <TouchableOpacity key={r} onPress={() => updateRole(u.id, r)} style={[styles.roleChip, u.role === r && styles.roleChipActive]}>
                  <Text style={[styles.roleChipText, u.role === r && { color: theme.bg }]}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}

        {tab === "departments" && (
          <>
            <View style={[styles.card, { flexDirection: "row", gap: 8, alignItems: "center" }]}>
              <TextInput
                value={newDept} onChangeText={setNewDept}
                placeholder="Nuevo departamento" placeholderTextColor={theme.textDim}
                style={[styles.input, { flex: 1 }]}
              />
              <TouchableOpacity onPress={addDept} style={styles.addBtn}>
                <Text style={{ color: theme.bg, fontWeight: "700" }}>+ Agregar</Text>
              </TouchableOpacity>
            </View>
            {departments.map((d) => (
              <View key={d.id} style={[styles.card, { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }]}>
                <Text style={styles.name}>{d.name}</Text>
                <TouchableOpacity onPress={() => delDept(d.id, d.name)}>
                  <Text style={{ color: theme.critica, fontSize: 12, fontWeight: "700" }}>ELIMINAR</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: theme.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  tabs: { flexDirection: "row", gap: 8, marginTop: 12 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.border },
  tabActive: { backgroundColor: theme.text, borderColor: theme.text },
  tabText: { color: theme.textMuted, fontSize: 12, fontWeight: "600" },
  tabTextActive: { color: theme.bg },
  card: { backgroundColor: theme.surface, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: theme.border, marginBottom: 10 },
  name: { color: theme.text, fontSize: 15, fontWeight: "700" },
  email: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  dept: { color: theme.textDim, fontSize: 11, marginTop: 4 },
  statusToggle: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, borderWidth: 1, alignSelf: "flex-start" },
  roleRow: { flexDirection: "row", gap: 6, marginTop: 12, flexWrap: "wrap" },
  roleChip: { paddingHorizontal: 10, paddingVertical: 5, backgroundColor: theme.bg, borderRadius: 4, borderWidth: 1, borderColor: theme.border },
  roleChipActive: { backgroundColor: theme.text, borderColor: theme.text },
  roleChipText: { color: theme.textMuted, fontSize: 11, fontWeight: "700" },
  input: { backgroundColor: theme.bg, borderWidth: 1, borderColor: theme.border, color: theme.text, padding: 10, borderRadius: 6 },
  addBtn: { backgroundColor: theme.text, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 6 },
});
