const en = "en-US" as const;

export const formatDate = (date: string | Date): string => {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(en, { month: "short", day: "numeric", year: "numeric" });
};

export const formatLongDate = (date: string | Date): string => {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(en, { month: "long", day: "numeric", year: "numeric" });
};

export const formatMonthYear = (date: string | Date): string => {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(en, { month: "long", year: "numeric" });
};

export const formatShortMonthYear = (date: string | Date): string => {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(en, { month: "short", year: "numeric" });
};

export const formatDateTime = (date: string | Date): string => {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(en, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
};

export const formatMessageTime = (dateStr: string): string => {
  const date = new Date(dateStr);
  const now = new Date();
  if (date.toDateString() === now.toDateString())
    return date.toLocaleTimeString(en, { hour: "numeric", minute: "2-digit" });
  return date.toLocaleDateString(en, { month: "short", day: "numeric" });
};
