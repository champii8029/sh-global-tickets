import { useCallback, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, RefreshControl, TouchableOpacity, FlatList,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { api } from "../../src/api";
import { theme, statusLabel, priorityLabel } from "../../src/theme";

const STATUSES = ["abierto", "en_proceso", "cerrado"] as const;

export default function TicketsList() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);
  const [showMine, setShowMine] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const params: any = {};
      if (filter) params.status_f = filter;
      if (showMine) params.assigned_to_me = "true";
      const qs = Object.entries(params).map(([k, v]) => `${k}=${v}`).join("&");
      const data = await api.get<any[]>(`/tickets${qs ? "?" + qs : ""}`);
      setItems(data);
    } finally {
      setRefreshing(false);
    }
  }, [filter, showMine]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const sColors: any = { abierto: theme.abierto, en_proceso: theme.en_proceso, cerrado: theme.cerrado };
  const pColors: any = { baja: theme.baja, media: theme.media, alta: theme.alta, critica: theme.critica };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={styles.header}>
        <Text style={styles.title}>Tickets</Text>
        <Text style={styles.count}>{items.length}</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        <Chip label="Todos" active={filter === null && !showMine} onPress={() => { setFilter(null); setShowMine(false); }} />
        {STATUSES.map((s) => (
          <Chip key={s} label={statusLabel[s]} active={filter === s} onPress={() => { setFilter(s); setShowMine(false); }} dot={sColors[s]} />
        ))}
        <Chip label="Asignados a mí" active={showMine} onPress={() => { setShowMine(true); setFilter(null); }} />
      </ScrollView>

      <FlatList
        data={items}
        keyExtractor={(t) => t.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.text} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 100, gap: 10 }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Sin tickets para mostrar.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.row, { borderLeftColor: pColors[item.priority] }]}
            onPress={() => router.push(`/ticket/${item.id}`)}
            testID={`ticket-row-${item.short_id}`}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.mono}>{item.short_id} · {item.department}{item.line ? ` · ${item.line}` : ""}</Text>
              <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>
              <View style={{ flexDirection: "row", gap: 6, marginTop: 8 }}>
                <Badge color={sColors[item.status]} text={statusLabel[item.status]} />
                <Badge color={pColors[item.priority]} text={priorityLabel[item.priority]} />
                {item.assigned_to && (
                  <Badge color={theme.textMuted} text={`→ ${item.assigned_to.full_name}`} />
                )}
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

function Chip({ label, active, onPress, dot }: any) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      {dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot, marginRight: 6 }} />}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Badge({ color, text }: any) {
  return (
    <View style={[styles.badge, { borderColor: color, backgroundColor: color + "22" }]}>
      <Text style={[styles.badgeText, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, flexDirection: "row", alignItems: "baseline", gap: 10 },
  title: { color: theme.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  count: { color: theme.textDim, fontSize: 14 },
  filters: { maxHeight: 50, marginBottom: 4 },
  chip: {
    flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: theme.surface, borderRadius: 20, borderWidth: 1, borderColor: theme.border,
  },
  chipActive: { backgroundColor: theme.text, borderColor: theme.text },
  chipText: { color: theme.textMuted, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: theme.bg },
  row: {
    backgroundColor: theme.surface, padding: 14, borderRadius: 8,
    borderWidth: 1, borderColor: theme.border, borderLeftWidth: 4,
  },
  mono: { color: theme.textDim, fontSize: 11, letterSpacing: 1, fontWeight: "700" },
  rowTitle: { color: theme.text, fontSize: 15, fontWeight: "700", marginTop: 4 },
  desc: { color: theme.textMuted, fontSize: 12, marginTop: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  empty: { padding: 30, alignItems: "center" },
  emptyText: { color: theme.textMuted },
});
