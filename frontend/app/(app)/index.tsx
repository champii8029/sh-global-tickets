import { useCallback, useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, Image } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { theme, statusLabel, priorityLabel } from "../../src/theme";

type Stats = {
  total: number;
  by_status: Record<string, number>;
  by_priority: Record<string, number>;
};

export default function Dashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [s, t] = await Promise.all([
        api.get<Stats>("/tickets/stats"),
        api.get<any[]>("/tickets"),
      ]);
      setStats(s);
      setRecent(t.slice(0, 5));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const sColors: Record<string, string> = {
    abierto: theme.abierto, en_proceso: theme.en_proceso, cerrado: theme.cerrado,
  };
  const pColors: Record<string, string> = {
    baja: theme.baja, media: theme.media, alta: theme.alta, critica: theme.critica,
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.text} />}
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.mono}>HOLA, {user?.full_name.toUpperCase()}</Text>
          <Text style={styles.h1}>Panel de Control</Text>
          <Text style={styles.sub}>{user?.department ? `Depto: ${user.department} · ` : ""}Rol: {user?.role}</Text>
        </View>
        <Image source={require("../../assets/images/sh-logo.png")} style={styles.headerLogo} resizeMode="contain" />
      </View>

      {/* Stats cards */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { flex: 2 }]} testID="stat-total">
          <Text style={styles.statLabel}>TOTAL TICKETS</Text>
          <Text style={styles.statBig}>{stats?.total ?? 0}</Text>
        </View>
      </View>

      <Text style={styles.section}>POR ESTADO</Text>
      <View style={styles.grid}>
        {(["abierto", "en_proceso", "cerrado"] as const).map((s) => (
          <View key={s} style={styles.miniCard}>
            <View style={[styles.dot, { backgroundColor: sColors[s] }]} />
            <Text style={styles.statNum}>{stats?.by_status?.[s] ?? 0}</Text>
            <Text style={styles.statLabel2}>{statusLabel[s]}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.section}>POR PRIORIDAD</Text>
      <View style={styles.grid}>
        {(["critica", "alta", "media", "baja"] as const).map((p) => (
          <View key={p} style={[styles.miniCard, { borderLeftWidth: 3, borderLeftColor: pColors[p] }]}>
            <Text style={styles.statNum}>{stats?.by_priority?.[p] ?? 0}</Text>
            <Text style={styles.statLabel2}>{priorityLabel[p]}</Text>
          </View>
        ))}
      </View>

      <View style={styles.recentHeader}>
        <Text style={styles.section}>RECIENTES</Text>
        <TouchableOpacity onPress={() => router.push("/(app)/tickets")}>
          <Text style={styles.linkText}>Ver todos →</Text>
        </TouchableOpacity>
      </View>

      {recent.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No hay tickets aún. Crea uno desde la pestaña Crear.</Text>
        </View>
      )}
      {recent.map((t) => (
        <TouchableOpacity
          key={t.id}
          style={[styles.ticketRow, { borderLeftColor: pColors[t.priority] }]}
          onPress={() => router.push(`/ticket/${t.id}`)}
          testID={`dashboard-ticket-${t.short_id}`}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.tMono}>{t.short_id} · {t.department}</Text>
            <Text style={styles.tTitle} numberOfLines={1}>{t.title}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: sColors[t.status] + "22", borderColor: sColors[t.status] }]}>
            <Text style={[styles.badgeText, { color: sColors[t.status] }]}>{statusLabel[t.status]}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  mono: { color: theme.textDim, fontSize: 10, letterSpacing: 2, fontWeight: "700" },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  headerLogo: { width: 64, height: 48, backgroundColor: "#ffffff", borderRadius: 6 },
  h1: { color: theme.text, fontSize: 28, fontWeight: "800", marginTop: 4, letterSpacing: -0.5 },
  sub: { color: theme.textMuted, marginTop: 4, fontSize: 13 },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 4 },
  statCard: { backgroundColor: theme.surface, padding: 18, borderRadius: 8, borderWidth: 1, borderColor: theme.border },
  statLabel: { color: theme.textDim, fontSize: 10, letterSpacing: 2, fontWeight: "700" },
  statBig: { color: theme.text, fontSize: 44, fontWeight: "800", marginTop: 4 },
  section: { color: theme.textDim, fontSize: 10, letterSpacing: 2, fontWeight: "700", marginTop: 24, marginBottom: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  miniCard: {
    flexGrow: 1, minWidth: "30%", backgroundColor: theme.surface, padding: 14,
    borderRadius: 8, borderWidth: 1, borderColor: theme.border,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  statNum: { color: theme.text, fontSize: 24, fontWeight: "800" },
  statLabel2: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  recentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 24, marginBottom: 10 },
  linkText: { color: theme.text, fontSize: 12, fontWeight: "600" },
  ticketRow: {
    flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.surface,
    padding: 14, borderRadius: 8, borderWidth: 1, borderColor: theme.border, borderLeftWidth: 3, marginTop: 8,
  },
  tMono: { color: theme.textDim, fontSize: 11, letterSpacing: 1, fontWeight: "600" },
  tTitle: { color: theme.text, fontSize: 14, fontWeight: "600", marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  empty: { backgroundColor: theme.surface, padding: 20, borderRadius: 8, borderWidth: 1, borderColor: theme.border, alignItems: "center", marginTop: 6 },
  emptyText: { color: theme.textMuted, fontSize: 13, textAlign: "center" },
});
