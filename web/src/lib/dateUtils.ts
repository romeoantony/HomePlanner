import type { TaskItem } from "@/types/planner";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function getLocalTodayIso(reference = new Date()): string {
  const y = reference.getFullYear();
  const m = String(reference.getMonth() + 1).padStart(2, "0");
  const d = String(reference.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function formatFriendlyDate(isoDate: string, todayIso = getLocalTodayIso()): string {
  if (isoDate === todayIso) return "Today";

  const [ty, tm, td] = todayIso.split("-").map(Number);
  const [y, m, d] = isoDate.split("-").map(Number);
  const diffDays = Math.round(
    (Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000
  );

  if (diffDays === 1) return "Tomorrow";
  if (diffDays === -1) return "Yesterday";

  const target = parseIsoDate(isoDate);
  return target.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatTimeShort(dueTime: string | null): string | null {
  if (!dueTime) return null;
  const [hoursStr, minsStr] = dueTime.split(":");
  const h = Number(hoursStr);
  const m = Number(minsStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const dt = new Date(2026, 0, 1, h, m);
  return dt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function formatRecurrenceSummary(
  task: Pick<
    TaskItem,
    | "recurrenceMode"
    | "recurrenceFrequency"
    | "recurrenceInterval"
    | "recurrenceDays"
    | "recurrenceDayOfMonth"
  >
): string | null {
  if (task.recurrenceMode === "None") return null;

  const interval = Math.max(1, task.recurrenceInterval);
  const unitLabel =
    task.recurrenceFrequency === "Daily"
      ? interval === 1
        ? "day"
        : "days"
      : task.recurrenceFrequency === "Weekly"
        ? interval === 1
          ? "week"
          : "weeks"
        : interval === 1
          ? "month"
          : "months";

  if (task.recurrenceMode === "AfterCompletion") {
    return interval === 1
      ? `1 ${unitLabel} after done`
      : `${interval} ${unitLabel} after done`;
  }

  if (task.recurrenceFrequency === "Weekly" && task.recurrenceDays.length > 0) {
    const names = task.recurrenceDays.map((d) => DAY_NAMES[d] ?? "").filter(Boolean).join(", ");
    return interval === 1 ? `Every ${names}` : `Every ${interval} wks (${names})`;
  }

  if (task.recurrenceFrequency === "Monthly" && task.recurrenceDayOfMonth) {
    return interval === 1
      ? `Monthly on day ${task.recurrenceDayOfMonth}`
      : `Every ${interval} mos (day ${task.recurrenceDayOfMonth})`;
  }

  return interval === 1 ? `Every ${unitLabel}` : `Every ${interval} ${unitLabel}`;
}
