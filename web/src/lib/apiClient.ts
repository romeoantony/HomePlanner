import type {
  AuthStatus,
  Category,
  HistoryStats,
  HouseholdMember,
  TaskCompletionEntry,
  TaskItem,
  TaskPriority,
  TodayPlannerResponse,
  UnlockResponse,
  UpcomingDay,
  UpsertTaskPayload,
} from "@/types/planner";

const TOKEN_STORAGE_KEY = "homeplanner_pin_token";

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.replace(/\/+$/, "");
  }
  const rawHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const host = rawHost.includes(":") && !rawHost.startsWith("[") ? `[${rawHost}]` : rawHost;
  return `http://${host}:5000`;
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (!token) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getStoredToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  if (response.status === 401 && path !== "/api/auth/unlock") {
    unauthorizedHandler?.();
  }

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as {
        error?: string;
        title?: string;
        errors?: Record<string, string[]>;
      };
      const firstValidationError = data.errors
        ? Object.values(data.errors).flat().find((msg) => msg.trim().length > 0)
        : undefined;
      errorMessage = data.error ?? firstValidationError ?? data.title ?? errorMessage;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(response.status, errorMessage);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const api = {
  auth: {
    getStatus: () => apiFetch<AuthStatus>("/api/auth/status"),
    unlock: async (pin: string) => {
      const res = await apiFetch<UnlockResponse>("/api/auth/unlock", {
        method: "POST",
        body: JSON.stringify({ pin }),
      });
      setStoredToken(res.token || null);
      return res;
    },
    updateSettings: async (payload: {
      householdName?: string;
      enablePin?: boolean;
      newPin?: string;
      currentPin?: string;
    }) => {
      const res = await apiFetch<UnlockResponse>("/api/auth/settings", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setStoredToken(res.token || null);
      return res;
    },
  },
  members: {
    list: () => apiFetch<HouseholdMember[]>("/api/members"),
    create: (payload: { name: string; colorHex: string; avatarEmoji: string }) =>
      apiFetch<HouseholdMember>("/api/members", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: { name: string; colorHex: string; avatarEmoji: string; isArchived?: boolean }) =>
      apiFetch<HouseholdMember>(`/api/members/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    remove: (id: string) =>
      apiFetch<void>(`/api/members/${id}`, { method: "DELETE" }),
  },
  categories: {
    list: () => apiFetch<Category[]>("/api/categories"),
    create: (payload: { name: string; colorHex: string; icon: string }) =>
      apiFetch<Category>("/api/categories", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: { name: string; colorHex: string; icon: string }) =>
      apiFetch<Category>(`/api/categories/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    remove: (id: string) =>
      apiFetch<void>(`/api/categories/${id}`, { method: "DELETE" }),
  },
  tasks: {
    list: (params: {
      search?: string;
      memberId?: string | null;
      categoryId?: string | null;
      priority?: TaskPriority | null;
      recurringOnly?: boolean | null;
      status?: "active" | "completed" | "all";
    }) => {
      const qs = new URLSearchParams();
      if (params.search) qs.set("search", params.search);
      if (params.memberId) qs.set("memberId", params.memberId);
      if (params.categoryId) qs.set("categoryId", params.categoryId);
      if (params.priority) qs.set("priority", params.priority);
      if (params.recurringOnly !== null && params.recurringOnly !== undefined) {
        qs.set("recurringOnly", String(params.recurringOnly));
      }
      qs.set("status", params.status ?? "active");
      return apiFetch<TaskItem[]>(`/api/tasks?${qs.toString()}`);
    },
    today: (todayIso: string, memberId: string | null) => {
      const qs = new URLSearchParams({ today: todayIso });
      if (memberId) qs.set("memberId", memberId);
      return apiFetch<TodayPlannerResponse>(`/api/tasks/today?${qs.toString()}`);
    },
    upcoming: (todayIso: string, days: number, memberId: string | null) => {
      const qs = new URLSearchParams({ today: todayIso, days: String(days) });
      if (memberId) qs.set("memberId", memberId);
      return apiFetch<UpcomingDay[]>(`/api/tasks/upcoming?${qs.toString()}`);
    },
    create: (payload: UpsertTaskPayload) =>
      apiFetch<TaskItem>("/api/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: UpsertTaskPayload) =>
      apiFetch<TaskItem>(`/api/tasks/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    reschedule: (id: string, dueDate: string | null) =>
      apiFetch<TaskItem>(`/api/tasks/${id}/reschedule`, {
        method: "POST",
        body: JSON.stringify({ dueDate }),
      }),
    complete: (id: string, payload: { memberId: string | null; actionDate: string }) =>
      apiFetch<{ task: TaskItem; completionId: string | null }>(`/api/tasks/${id}/complete`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    skip: (id: string, payload: { memberId: string | null; actionDate: string }) =>
      apiFetch<{ task: TaskItem; completionId: string | null }>(`/api/tasks/${id}/skip`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    reopen: (id: string) =>
      apiFetch<TaskItem>(`/api/tasks/${id}/reopen`, { method: "POST" }),
    remove: (id: string) =>
      apiFetch<void>(`/api/tasks/${id}`, { method: "DELETE" }),
  },
  history: {
    list: (memberId?: string | null, limit = 50) => {
      const qs = new URLSearchParams({ limit: String(limit) });
      if (memberId) qs.set("memberId", memberId);
      return apiFetch<TaskCompletionEntry[]>(`/api/history?${qs.toString()}`);
    },
    stats: (todayIso: string) =>
      apiFetch<HistoryStats>(`/api/history/stats?today=${encodeURIComponent(todayIso)}`),
    undo: (completionId: string) =>
      apiFetch<void>(`/api/history/${completionId}`, { method: "DELETE" }),
  },
};
