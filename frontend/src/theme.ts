export const theme = {
  bg: "#09090b",
  surface: "#18181b",
  surfaceAlt: "#27272a",
  border: "#27272a",
  borderFocus: "#52525b",
  text: "#fafafa",
  textMuted: "#a1a1aa",
  textDim: "#71717a",
  // Status
  abierto: "#3b82f6",
  en_proceso: "#eab308",
  cerrado: "#22c55e",
  // Priority
  baja: "#3b82f6",
  media: "#eab308",
  alta: "#f97316",
  critica: "#ef4444",
};

export const statusLabel: Record<string, string> = {
  abierto: "Abierto",
  en_proceso: "En Proceso",
  cerrado: "Cerrado",
};

export const priorityLabel: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

export const roleLabel: Record<string, string> = {
  admin: "Administrador",
  manager: "Manager",
  supervisor: "Supervisor / Técnico",
  lider: "Líder",
};
