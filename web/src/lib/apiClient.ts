import type {
  AuthStatus,
  BillFrequency,
  BillPayment,
  BillReminder,
  BillsOverview,
  Category,
  HistoryStats,
  HomeNote,
  HouseholdMember,
  InventoryItem,
  LanInfo,
  MealIngredient,
  MealPlanEntry,
  MealSlot,
  PushStatus,
  SendToShoppingResult,
  ShoppingItem,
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
  if (typeof window !== "undefined" && window.location.protocol === "https:") {
    return "";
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
    list: (includeArchived = false) =>
      apiFetch<HouseholdMember[]>(`/api/members${includeArchived ? "?includeArchived=true" : ""}`),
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
    toggleSubtask: (taskId: string, subtaskId: string) =>
      apiFetch<TaskItem>(`/api/tasks/${taskId}/subtasks/${subtaskId}/toggle`, { method: "POST" }),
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
  shopping: {
    list: () => apiFetch<ShoppingItem[]>("/api/shopping"),
    create: (payload: {
      name: string;
      quantity: string | null;
      aisleOrCategory: string;
      addedByMemberId: string | null;
    }) =>
      apiFetch<ShoppingItem>("/api/shopping", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (
      id: string,
      payload: {
        name: string;
        quantity: string | null;
        aisleOrCategory: string;
        addedByMemberId: string | null;
      }
    ) =>
      apiFetch<ShoppingItem>(`/api/shopping/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    toggle: (id: string) =>
      apiFetch<ShoppingItem>(`/api/shopping/${id}/toggle`, { method: "POST" }),
    remove: (id: string) =>
      apiFetch<void>(`/api/shopping/${id}`, { method: "DELETE" }),
    clearChecked: () =>
      apiFetch<void>("/api/shopping/checked", { method: "DELETE" }),
  },
  notes: {
    list: (search?: string) => {
      const qs = new URLSearchParams();
      if (search?.trim()) qs.set("search", search.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return apiFetch<HomeNote[]>(`/api/notes${suffix}`);
    },
    create: (payload: {
      title: string;
      content: string;
      bookmarkUrl: string | null;
      tag: string | null;
      isPinned: boolean;
      updatedByMemberId: string | null;
    }) =>
      apiFetch<HomeNote>("/api/notes", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (
      id: string,
      payload: {
        title: string;
        content: string;
        bookmarkUrl: string | null;
        tag: string | null;
        isPinned: boolean;
        updatedByMemberId: string | null;
      }
    ) =>
      apiFetch<HomeNote>(`/api/notes/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    togglePin: (id: string) =>
      apiFetch<HomeNote>(`/api/notes/${id}/pin`, { method: "POST" }),
    remove: (id: string) =>
      apiFetch<void>(`/api/notes/${id}`, { method: "DELETE" }),
  },
  bills: {
    overview: (includeArchived = false) =>
      apiFetch<BillsOverview>(`/api/bills${includeArchived ? "?includeArchived=true" : ""}`),
    create: (payload: {
      title: string;
      vendorOrNotes: string | null;
      amount: number | null;
      currencySymbol: string;
      frequency: BillFrequency;
      interval: number;
      nextDueDate: string;
      autoPay: boolean;
      assignedMemberId: string | null;
    }) =>
      apiFetch<BillReminder>("/api/bills", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (
      id: string,
      payload: {
        title: string;
        vendorOrNotes: string | null;
        amount: number | null;
        currencySymbol: string;
        frequency: BillFrequency;
        interval: number;
        nextDueDate: string;
        autoPay: boolean;
        assignedMemberId: string | null;
      }
    ) =>
      apiFetch<BillReminder>(`/api/bills/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    pay: (
      id: string,
      payload: {
        memberId: string | null;
        paidDate: string;
        paidAmount: number | null;
      }
    ) =>
      apiFetch<{ bill: BillReminder; payment: BillPayment }>(`/api/bills/${id}/pay`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    remove: (id: string) =>
      apiFetch<void>(`/api/bills/${id}`, { method: "DELETE" }),
    undoPayment: (paymentId: string) =>
      apiFetch<void>(`/api/bills/payments/${paymentId}`, { method: "DELETE" }),
  },
  backup: {
    download: async (kind: "json" | "sqlite") => {
      const endpoint = kind === "json" ? "/api/backup/export" : "/api/backup/sqlite";
      const token = getStoredToken();
      const headers = new Headers();
      if (token) headers.set("Authorization", `Bearer ${token}`);

      const response = await fetch(`${getApiBaseUrl()}${endpoint}`, { headers });
      if (response.status === 401) {
        unauthorizedHandler?.();
      }
      if (!response.ok) {
        throw new ApiError(response.status, `Backup download failed (${response.status})`);
      }

      const disposition = response.headers.get("Content-Disposition") ?? "";
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const fallbackName =
        kind === "json"
          ? `homeplanner-backup-${new Date().toISOString().slice(0, 10)}.json`
          : `homeplanner-${new Date().toISOString().slice(0, 10)}.db`;
      const filename = match?.[1] ?? fallbackName;

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    },
    importJson: (backupPayload: unknown) =>
      apiFetch<{
        membersCount: number;
        categoriesCount: number;
        tasksCount: number;
        shoppingCount: number;
        notesCount: number;
        billsCount: number;
        mealsCount: number;
        inventoryCount: number;
      }>("/api/backup/import", {
        method: "POST",
        body: JSON.stringify(backupPayload),
      }),
  },
  system: {
    getLanInfo: () => apiFetch<LanInfo>("/api/system/lan-info"),
  },
  push: {
    status: () => apiFetch<PushStatus>("/api/push/status"),
    subscribe: (payload: { endpoint: string; p256dh: string; auth: string; memberId: string | null }) =>
      apiFetch<void>("/api/push/subscribe", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    unsubscribe: (endpoint: string) =>
      apiFetch<void>("/api/push/unsubscribe", {
        method: "POST",
        body: JSON.stringify({ endpoint }),
      }),
    updateSettings: (morningDigestHour: number | null) =>
      apiFetch<PushStatus>("/api/push/settings", {
        method: "PUT",
        body: JSON.stringify({ morningDigestHour }),
      }),
    sendTest: () =>
      apiFetch<{ sent: number; failed: number }>("/api/push/test", { method: "POST" }),
  },
  meals: {
    range: (startIso: string, days = 7) =>
      apiFetch<MealPlanEntry[]>(`/api/meals?start=${encodeURIComponent(startIso)}&days=${days}`),
    upsert: (payload: {
      date: string;
      mealSlot: MealSlot;
      title: string;
      notes: string | null;
      ingredients: MealIngredient[];
      assignedMemberId: string | null;
    }) =>
      apiFetch<MealPlanEntry>("/api/meals", {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    remove: (id: string) => apiFetch<void>(`/api/meals/${id}`, { method: "DELETE" }),
    sendToShopping: (id: string, memberId: string | null) => {
      const qs = memberId ? `?memberId=${encodeURIComponent(memberId)}` : "";
      return apiFetch<SendToShoppingResult>(`/api/meals/${id}/send-to-shopping${qs}`, { method: "POST" });
    },
    sendWeekToShopping: (startIso: string, days: number, memberId: string | null) => {
      const qs = new URLSearchParams({ start: startIso, days: String(days) });
      if (memberId) qs.set("memberId", memberId);
      return apiFetch<SendToShoppingResult>(`/api/meals/send-week-to-shopping?${qs.toString()}`, {
        method: "POST",
      });
    },
  },
  inventory: {
    list: (search?: string, room?: string) => {
      const qs = new URLSearchParams();
      if (search?.trim()) qs.set("search", search.trim());
      if (room?.trim()) qs.set("room", room.trim());
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      return apiFetch<InventoryItem[]>(`/api/inventory${suffix}`);
    },
    create: (payload: Omit<InventoryItem, "id" | "createdAtUtc" | "updatedAtUtc">) =>
      apiFetch<InventoryItem>("/api/inventory", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: Omit<InventoryItem, "id" | "createdAtUtc" | "updatedAtUtc">) =>
      apiFetch<InventoryItem>(`/api/inventory/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    remove: (id: string) => apiFetch<void>(`/api/inventory/${id}`, { method: "DELETE" }),
    createTask: (id: string, memberId: string | null) => {
      const qs = memberId ? `?memberId=${encodeURIComponent(memberId)}` : "";
      return apiFetch<TaskItem>(`/api/inventory/${id}/create-task${qs}`, { method: "POST" });
    },
  },
};
