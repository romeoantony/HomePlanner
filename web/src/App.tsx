import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  Home,
  ListTodo,
  Menu,
  Package,
  Plus,
  Receipt,
  Settings,
  ShoppingCart,
  StickyNote,
  UtensilsCrossed,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { PinLockScreen } from "@/components/PinLockScreen";
import { SettingsDialog } from "@/components/SettingsDialog";
import { TaskFormDialog } from "@/components/TaskFormDialog";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select";
import { MemberFilterProvider, useMemberFilter } from "@/context/MemberFilterContext";
import { usePlannerHub } from "@/hooks/usePlannerHub";
import { api, setStoredToken, setUnauthorizedHandler } from "@/lib/apiClient";
import { getLocalTodayIso } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import { AllTasksPage, type AllTasksFilters } from "@/pages/AllTasksPage";
import { BillsPage } from "@/pages/BillsPage";
import { HistoryPage } from "@/pages/HistoryPage";
import { InventoryPage } from "@/pages/InventoryPage";
import { MealsPage, getMondayIso } from "@/pages/MealsPage";
import { NotesPage } from "@/pages/NotesPage";
import { ShoppingPage } from "@/pages/ShoppingPage";
import { TodayPage } from "@/pages/TodayPage";
import { UpcomingPage } from "@/pages/UpcomingPage";
import type { BillFrequency, BillReminder, TaskItem, TimeOfDaySlot, UpsertTaskPayload } from "@/types/planner";

type NavTab = "today" | "upcoming" | "all" | "history" | "shopping" | "notes" | "bills" | "meals" | "inventory";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
});

function PlannerShell() {
  const qc = useQueryClient();
  const { activeMemberId, setActiveMemberId } = useMemberFilter();
  const [tab, setTab] = useState<NavTab>("today");
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<string>>(() => new Set());
  const [notesSearch, setNotesSearch] = useState("");
  const [invSearch, setInvSearch] = useState("");
  const [invRoom, setInvRoom] = useState("");
  const [allFilters, setAllFilters] = useState<AllTasksFilters>({
    search: "",
    categoryId: "",
    priority: "",
    kind: "all",
    status: "active",
  });

  const [todayIso, setTodayIso] = useState(() => getLocalTodayIso());
  const [mealWeekStartIso, setMealWeekStartIso] = useState(() => getMondayIso(getLocalTodayIso()));

  useEffect(() => {
    const refreshToday = () => {
      const latest = getLocalTodayIso();
      setTodayIso((prev) => (prev === latest ? prev : latest));
    };

    const timer = window.setInterval(refreshToday, 60_000);
    window.addEventListener("focus", refreshToday);
    document.addEventListener("visibilitychange", refreshToday);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshToday);
      document.removeEventListener("visibilitychange", refreshToday);
    };
  }, []);

  const authQuery = useQuery({
    queryKey: ["auth-status"],
    queryFn: api.auth.getStatus,
  });

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setStoredToken(null);
      void qc.invalidateQueries({ queryKey: ["auth-status"] });
    });
    return () => setUnauthorizedHandler(null);
  }, [qc]);

  const isUnlocked = authQuery.data?.isUnlocked ?? false;
  const syncState = usePlannerHub(isUnlocked);

  const membersQuery = useQuery({
    queryKey: ["members"],
    queryFn: () => api.members.list(false),
    enabled: isUnlocked,
  });

  useEffect(() => {
    if (!membersQuery.isSuccess || !activeMemberId) return;
    if (!membersQuery.data.some((m) => m.id === activeMemberId)) {
      setActiveMemberId(null);
    }
  }, [membersQuery.isSuccess, membersQuery.data, activeMemberId, setActiveMemberId]);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: api.categories.list,
    enabled: isUnlocked,
  });

  const todayQuery = useQuery({
    queryKey: ["tasks", "today", todayIso, activeMemberId],
    queryFn: () => api.tasks.today(todayIso, activeMemberId),
    enabled: isUnlocked,
  });

  const upcomingQuery = useQuery({
    queryKey: ["tasks", "upcoming", todayIso, activeMemberId],
    queryFn: () => api.tasks.upcoming(todayIso, 7, activeMemberId),
    enabled: isUnlocked && tab === "upcoming",
  });

  const allTasksQuery = useQuery({
    queryKey: ["tasks", "all", activeMemberId, allFilters],
    queryFn: () =>
      api.tasks.list({
        search: allFilters.search || undefined,
        memberId: activeMemberId,
        categoryId: allFilters.categoryId || null,
        priority: allFilters.priority || null,
        recurringOnly:
          allFilters.kind === "routines" ? true : allFilters.kind === "oneoff" ? false : null,
        status: allFilters.status,
      }),
    enabled: isUnlocked && tab === "all",
    placeholderData: keepPreviousData,
  });

  const historyQuery = useQuery({
    queryKey: ["history", "entries", activeMemberId],
    queryFn: () => api.history.list(activeMemberId, 50),
    enabled: isUnlocked && tab === "history",
  });

  const statsQuery = useQuery({
    queryKey: ["history", "stats", todayIso],
    queryFn: () => api.history.stats(todayIso),
    enabled: isUnlocked && tab === "history",
  });

  const shoppingQuery = useQuery({
    queryKey: ["shopping"],
    queryFn: api.shopping.list,
    enabled: isUnlocked,
  });

  const notesQuery = useQuery({
    queryKey: ["notes", notesSearch],
    queryFn: () => api.notes.list(notesSearch),
    enabled: isUnlocked && tab === "notes",
    placeholderData: keepPreviousData,
  });

  const billsQuery = useQuery({
    queryKey: ["bills"],
    queryFn: () => api.bills.overview(false),
    enabled: isUnlocked,
  });

  const mealsQuery = useQuery({
    queryKey: ["meals", mealWeekStartIso],
    queryFn: () => api.meals.range(mealWeekStartIso, 7),
    enabled: isUnlocked && tab === "meals",
  });

  const inventoryQuery = useQuery({
    queryKey: ["inventory", invSearch, invRoom],
    queryFn: () => api.inventory.list(invSearch, invRoom),
    enabled: isUnlocked && tab === "inventory",
    placeholderData: keepPreviousData,
  });

  const invalidateAllPlannerData = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["tasks"] }),
      qc.invalidateQueries({ queryKey: ["history"] }),
      qc.invalidateQueries({ queryKey: ["members"] }),
      qc.invalidateQueries({ queryKey: ["categories"] }),
      qc.invalidateQueries({ queryKey: ["auth-status"] }),
      qc.invalidateQueries({ queryKey: ["shopping"] }),
      qc.invalidateQueries({ queryKey: ["notes"] }),
      qc.invalidateQueries({ queryKey: ["bills"] }),
      qc.invalidateQueries({ queryKey: ["meals"] }),
      qc.invalidateQueries({ queryKey: ["inventory"] }),
    ]);
  };

  if (authQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        Connecting to Home Planner...
      </div>
    );
  }

  if (authQuery.isError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-3">
        <p className="text-base font-semibold">Could not reach the Home Planner API</p>
        <p className="text-sm text-muted-foreground max-w-md">
          Make sure the .NET backend server is running on port 5000 and accessible on your network.
        </p>
        <Button onClick={() => void authQuery.refetch()}>Retry</Button>
      </div>
    );
  }

  const authStatus = authQuery.data!;
  if (authStatus.isPinEnabled && !authStatus.isUnlocked) {
    return (
      <PinLockScreen
        householdName={authStatus.householdName}
        onUnlock={async (pin) => {
          await api.auth.unlock(pin);
          await invalidateAllPlannerData();
        }}
      />
    );
  }

  const members = membersQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];

  const handleSaveTask = async (payload: UpsertTaskPayload, existingId?: string) => {
    try {
      if (existingId) {
        await api.tasks.update(existingId, payload);
        toast.success("Task updated");
      } else {
        await api.tasks.create(payload);
        toast.success("Task added");
      }
      await invalidateAllPlannerData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save task");
      throw err;
    }
  };

  const handleQuickCreateToday = async (title: string, timeOfDay: TimeOfDaySlot) => {
    await handleSaveTask({
      title,
      notes: null,
      dueDate: todayIso,
      dueTime: null,
      timeOfDay,
      priority: "Medium",
      recurrenceMode: "None",
      recurrenceFrequency: "Daily",
      recurrenceInterval: 1,
      recurrenceDays: null,
      recurrenceDayOfMonth: null,
      assignedMemberId: activeMemberId,
      categoryId: categories[0]?.id ?? null,
    });
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await api.tasks.remove(taskId);
      toast.success("Task deleted");
      await invalidateAllPlannerData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete task");
      throw err;
    }
  };

  const runTaskMutation = async (taskId: string, action: () => Promise<void>) => {
    setPendingTaskIds((prev) => {
      const next = new Set(prev);
      next.add(taskId);
      return next;
    });
    try {
      await action();
    } finally {
      setPendingTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(taskId);
        return next;
      });
    }
  };

  const handleComplete = async (task: TaskItem) => {
    if (pendingTaskIds.has(task.id)) return;
    await runTaskMutation(task.id, async () => {
      try {
        const res = await api.tasks.complete(task.id, {
          memberId: activeMemberId,
          actionDate: todayIso,
        });
        await invalidateAllPlannerData();
        toast.success(`Completed "${task.title}"`, {
          action: res.completionId
            ? {
                label: "Undo",
                onClick: () => {
                  void api.history
                    .undo(res.completionId!)
                    .then(invalidateAllPlannerData)
                    .catch((err) => {
                      toast.error(err instanceof Error ? err.message : "Could not undo completion");
                    });
                },
              }
            : undefined,
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not complete task");
      }
    });
  };

  const handleSkip = async (task: TaskItem) => {
    if (pendingTaskIds.has(task.id)) return;
    await runTaskMutation(task.id, async () => {
      try {
        const res = await api.tasks.skip(task.id, {
          memberId: activeMemberId,
          actionDate: todayIso,
        });
        await invalidateAllPlannerData();
        toast(`Skipped "${task.title}"`, {
          action: res.completionId
            ? {
                label: "Undo",
                onClick: () => {
                  void api.history
                    .undo(res.completionId!)
                    .then(invalidateAllPlannerData)
                    .catch((err) => {
                      toast.error(err instanceof Error ? err.message : "Could not undo skip");
                    });
                },
              }
            : undefined,
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not skip task");
      }
    });
  };

  const handleReopen = async (task: TaskItem) => {
    if (pendingTaskIds.has(task.id)) return;
    await runTaskMutation(task.id, async () => {
      try {
        await api.tasks.reopen(task.id);
        await invalidateAllPlannerData();
        toast.success(`Reopened "${task.title}"`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not reopen task");
      }
    });
  };

  const handleMoveToToday = async (task: TaskItem) => {
    if (pendingTaskIds.has(task.id)) return;
    await runTaskMutation(task.id, async () => {
      try {
        await api.tasks.reschedule(task.id, todayIso);
        await invalidateAllPlannerData();
        toast.success(`Moved "${task.title}" to Today`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not move task to Today");
      }
    });
  };

  const handleToggleSubtask = async (taskId: string, subtaskId: string) => {
    if (pendingTaskIds.has(taskId)) return;
    await runTaskMutation(taskId, async () => {
      try {
        await api.tasks.toggleSubtask(taskId, subtaskId);
        await qc.invalidateQueries({ queryKey: ["tasks"] });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update checklist step");
      }
    });
  };

  const handleUndoHistory = async (completionId: string) => {
    try {
      await api.history.undo(completionId);
      await invalidateAllPlannerData();
      toast.success("Completion undone");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not undo completion");
    }
  };

  const openNewTaskModal = () => {
    setEditingTask(null);
    setTaskModalOpen(true);
  };

  const openEditTaskModal = (task: TaskItem) => {
    setEditingTask(task);
    setTaskModalOpen(true);
  };

  const selectTab = (next: NavTab) => {
    setTab(next);
    setMobileMoreOpen(false);
  };

  const todayBadgeCount =
    (todayQuery.data?.overdue.length ?? 0) +
    (todayQuery.data?.todayTasks.filter((t) => !t.isCompleted).length ?? 0);
  const shoppingBadgeCount = (shoppingQuery.data ?? []).filter((item) => !item.isChecked).length;
  const billsDueBadgeCount = (billsQuery.data?.bills ?? []).filter(
    (bill) => !bill.isArchived && bill.nextDueDate <= todayIso
  ).length;

  const navBadgeCount = (id: NavTab): number => {
    if (id === "today") return todayBadgeCount;
    if (id === "shopping") return shoppingBadgeCount;
    if (id === "bills") return billsDueBadgeCount;
    return 0;
  };

  const plannerNav: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "today", label: "Today", icon: CheckSquare },
    { id: "upcoming", label: "Upcoming", icon: CalendarDays },
    { id: "all", label: "All Tasks", icon: ListTodo },
    { id: "history", label: "History", icon: BarChart3 },
  ];

  const hubNav: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "shopping", label: "Shopping", icon: ShoppingCart },
    { id: "meals", label: "Meal Plan", icon: UtensilsCrossed },
    { id: "notes", label: "Notes", icon: StickyNote },
    { id: "bills", label: "Bills", icon: Receipt },
    { id: "inventory", label: "Inventory", icon: Package },
  ];

  const isMoreTabActive =
    tab === "upcoming" || tab === "all" || tab === "history" || tab === "meals" || tab === "inventory";

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-border md:bg-card md:p-4 md:justify-between shrink-0">
        <div className="space-y-5">
          <div className="flex items-center gap-2.5 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Home className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base truncate">{authStatus.householdName}</h1>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                {syncState === "connected" ? (
                  <>
                    <Wifi className="h-3 w-3 text-emerald-600" />
                    <span>Live Wi-Fi sync</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3 text-amber-600" />
                    <span>{syncState === "reconnecting" ? "Reconnecting..." : "Offline"}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <Button onClick={openNewTaskModal} className="w-full justify-center">
            <Plus className="h-4 w-4" />
            New Task / Routine
          </Button>

          <div className="space-y-4">
            <div className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Planner
              </p>
              <nav className="space-y-1">
                {plannerNav.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const badge = navBadgeCount(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors cursor-pointer",
                        active
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="flex-1 text-left">{item.label}</span>
                      {badge > 0 && (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-foreground"
                          )}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-1">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Home Hub
              </p>
              <nav className="space-y-1">
                {hubNav.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  const badge = navBadgeCount(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors cursor-pointer",
                        active
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="flex-1 text-left">{item.label}</span>
                      {badge > 0 && (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none",
                            active
                              ? "bg-primary text-primary-foreground"
                              : item.id === "bills"
                                ? "bg-amber-500/15 text-amber-700"
                                : "bg-secondary text-foreground"
                          )}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground px-1">Active Profile</span>
            <SelectField
              aria-label="Active household member"
              value={activeMemberId ?? ""}
              onChange={(e) => setActiveMemberId(e.target.value || null)}
            >
              <option value="">🏠 Everyone</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.avatarEmoji} {m.name}
                </option>
              ))}
            </SelectField>
          </div>

          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings className="h-4 w-4" />
            Household Settings
          </Button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-card/95 backdrop-blur px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shrink-0">
            <Home className="h-4 w-4" />
          </div>
          <span className="font-bold text-sm truncate">{authStatus.householdName}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <SelectField
            aria-label="Active household member mobile"
            value={activeMemberId ?? ""}
            onChange={(e) => setActiveMemberId(e.target.value || null)}
            className="h-8 text-xs w-32"
          >
            <option value="">🏠 Everyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.avatarEmoji} {m.name}
              </option>
            ))}
          </SelectField>

          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => setSettingsOpen(true)}>
            <Settings className="h-4 w-4" />
          </Button>
          <Button size="icon" className="h-8 w-8" onClick={openNewTaskModal}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 py-5 pb-24 md:pb-8 md:px-8 max-w-4xl w-full mx-auto">
        {tab === "today" && (
          <TodayPage
            data={todayQuery.data}
            isLoading={todayQuery.isLoading}
            pendingTaskIds={pendingTaskIds}
            onComplete={handleComplete}
            onSkip={handleSkip}
            onMoveToToday={handleMoveToToday}
            onToggleSubtask={handleToggleSubtask}
            onQuickCreateToday={handleQuickCreateToday}
            onEdit={openEditTaskModal}
            onQuickAdd={openNewTaskModal}
          />
        )}

        {tab === "upcoming" && (
          <UpcomingPage
            days={upcomingQuery.data}
            todayIso={todayIso}
            isLoading={upcomingQuery.isLoading}
            pendingTaskIds={pendingTaskIds}
            onComplete={handleComplete}
            onSkip={handleSkip}
            onToggleSubtask={handleToggleSubtask}
            onEdit={openEditTaskModal}
          />
        )}

        {tab === "all" && (
          <AllTasksPage
            tasks={allTasksQuery.data}
            isLoading={allTasksQuery.isLoading}
            todayIso={todayIso}
            categories={categories}
            filters={allFilters}
            pendingTaskIds={pendingTaskIds}
            onFiltersChange={setAllFilters}
            onComplete={handleComplete}
            onSkip={handleSkip}
            onReopen={handleReopen}
            onToggleSubtask={handleToggleSubtask}
            onEdit={openEditTaskModal}
          />
        )}

        {tab === "history" && (
          <HistoryPage
            entries={historyQuery.data}
            stats={statsQuery.data}
            todayIso={todayIso}
            isLoading={historyQuery.isLoading || statsQuery.isLoading}
            onUndo={handleUndoHistory}
          />
        )}

        {tab === "shopping" && (
          <ShoppingPage
            items={shoppingQuery.data}
            isLoading={shoppingQuery.isLoading}
            onAdd={async (payload) => {
              try {
                await api.shopping.create({ ...payload, addedByMemberId: activeMemberId });
                await qc.invalidateQueries({ queryKey: ["shopping"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not add item");
              }
            }}
            onUpdate={async (id, payload) => {
              try {
                await api.shopping.update(id, { ...payload, addedByMemberId: activeMemberId });
                await qc.invalidateQueries({ queryKey: ["shopping"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not update item");
                throw err;
              }
            }}
            onToggle={async (id) => {
              try {
                await api.shopping.toggle(id);
                await qc.invalidateQueries({ queryKey: ["shopping"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not update item");
              }
            }}
            onDelete={async (id) => {
              try {
                await api.shopping.remove(id);
                await qc.invalidateQueries({ queryKey: ["shopping"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not remove item");
              }
            }}
            onClearChecked={async () => {
              try {
                await api.shopping.clearChecked();
                await qc.invalidateQueries({ queryKey: ["shopping"] });
                toast.success("Cleared checked items");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not clear checked items");
              }
            }}
          />
        )}

        {tab === "meals" && (
          <MealsPage
            weekStartIso={mealWeekStartIso}
            onWeekStartChange={setMealWeekStartIso}
            meals={mealsQuery.data}
            members={members}
            defaultMemberId={activeMemberId}
            todayIso={todayIso}
            shoppingCount={shoppingBadgeCount}
            isLoading={mealsQuery.isLoading}
            onSaveMeal={async (payload) => {
              try {
                await api.meals.upsert(payload);
                await qc.invalidateQueries({ queryKey: ["meals"] });
                toast.success("Meal saved");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not save meal");
                throw err;
              }
            }}
            onDeleteMeal={async (id) => {
              try {
                await api.meals.remove(id);
                await qc.invalidateQueries({ queryKey: ["meals"] });
                toast.success("Meal cleared");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not delete meal");
              }
            }}
            onSendToShopping={async (mealId) => {
              try {
                const result = await api.meals.sendToShopping(mealId, activeMemberId);
                await Promise.all([
                  qc.invalidateQueries({ queryKey: ["shopping"] }),
                  qc.invalidateQueries({ queryKey: ["meals"] }),
                ]);
                const summaryParts: string[] = [];
                if (result.addedCount > 0) summaryParts.push(`added ${result.addedCount}`);
                if (result.updatedCount > 0) summaryParts.push(`updated ${result.updatedCount}`);
                const actionSummary =
                  summaryParts.length > 0 ? summaryParts.join(", ") : "synced ingredients";
                toast.success(
                  `Shopping list: ${actionSummary} (${result.totalUncheckedShoppingCount} unchecked)`
                );
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not send ingredients");
              }
            }}
            onSendWeekToShopping={async () => {
              try {
                const result = await api.meals.sendWeekToShopping(
                  mealWeekStartIso,
                  7,
                  activeMemberId
                );
                await Promise.all([
                  qc.invalidateQueries({ queryKey: ["shopping"] }),
                  qc.invalidateQueries({ queryKey: ["meals"] }),
                ]);
                const summaryParts: string[] = [];
                if (result.addedCount > 0) summaryParts.push(`added ${result.addedCount}`);
                if (result.updatedCount > 0) summaryParts.push(`updated ${result.updatedCount}`);
                const actionSummary =
                  summaryParts.length > 0
                    ? summaryParts.join(", ")
                    : "all ingredients already synced";
                toast.success(
                  `Week sent to Shopping: ${actionSummary} (${result.totalUncheckedShoppingCount} unchecked)`
                );
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not send week ingredients");
              }
            }}
          />
        )}

        {tab === "notes" && (
          <NotesPage
            notes={notesQuery.data}
            isLoading={notesQuery.isLoading}
            search={notesSearch}
            onSearchChange={setNotesSearch}
            onSave={async (payload, existingId) => {
              try {
                if (existingId) {
                  await api.notes.update(existingId, { ...payload, updatedByMemberId: activeMemberId });
                  toast.success("Note updated");
                } else {
                  await api.notes.create({ ...payload, updatedByMemberId: activeMemberId });
                  toast.success("Note saved");
                }
                await qc.invalidateQueries({ queryKey: ["notes"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not save note");
                throw err;
              }
            }}
            onTogglePin={async (id) => {
              try {
                await api.notes.togglePin(id);
                await qc.invalidateQueries({ queryKey: ["notes"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not pin note");
              }
            }}
            onDelete={async (id) => {
              try {
                await api.notes.remove(id);
                await qc.invalidateQueries({ queryKey: ["notes"] });
                toast.success("Note deleted");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not delete note");
              }
            }}
          />
        )}

        {tab === "bills" && (
          <BillsPage
            overview={billsQuery.data}
            todayIso={todayIso}
            members={members}
            defaultMemberId={activeMemberId}
            isLoading={billsQuery.isLoading}
            onSave={async (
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
              },
              existingId?: string
            ) => {
              try {
                if (existingId) {
                  await api.bills.update(existingId, payload);
                  toast.success("Bill updated");
                } else {
                  await api.bills.create(payload);
                  toast.success("Bill added");
                }
                await qc.invalidateQueries({ queryKey: ["bills"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not save bill");
                throw err;
              }
            }}
            onPay={async (bill: BillReminder) => {
              try {
                const res = await api.bills.pay(bill.id, {
                  memberId: activeMemberId,
                  paidDate: todayIso,
                  paidAmount: bill.amount,
                });
                await qc.invalidateQueries({ queryKey: ["bills"] });
                toast.success(`Paid "${bill.title}"`, {
                  action: {
                    label: "Undo",
                    onClick: () => {
                      void api.bills
                        .undoPayment(res.payment.id)
                        .then(() => qc.invalidateQueries({ queryKey: ["bills"] }))
                        .catch((err) => {
                          toast.error(err instanceof Error ? err.message : "Could not undo payment");
                        });
                    },
                  },
                });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not record payment");
              }
            }}
            onDelete={async (id) => {
              try {
                await api.bills.remove(id);
                await qc.invalidateQueries({ queryKey: ["bills"] });
                toast.success("Bill deleted");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not delete bill");
              }
            }}
            onUndoPayment={async (paymentId) => {
              try {
                await api.bills.undoPayment(paymentId);
                await qc.invalidateQueries({ queryKey: ["bills"] });
                toast.success("Payment undone");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not undo payment");
              }
            }}
          />
        )}

        {tab === "inventory" && (
          <InventoryPage
            items={inventoryQuery.data}
            todayIso={todayIso}
            search={invSearch}
            roomFilter={invRoom}
            isLoading={inventoryQuery.isLoading}
            onSearchChange={setInvSearch}
            onRoomFilterChange={setInvRoom}
            onSave={async (payload, existingId) => {
              try {
                if (existingId) {
                  await api.inventory.update(existingId, payload);
                  toast.success("Inventory item updated");
                } else {
                  await api.inventory.create(payload);
                  toast.success("Inventory item added");
                }
                await qc.invalidateQueries({ queryKey: ["inventory"] });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not save item");
                throw err;
              }
            }}
            onDelete={async (id) => {
              try {
                await api.inventory.remove(id);
                await qc.invalidateQueries({ queryKey: ["inventory"] });
                toast.success("Inventory item removed");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not remove item");
              }
            }}
            onCreateMaintenanceTask={async (id) => {
              try {
                const created = await api.inventory.createTask(id, activeMemberId);
                await qc.invalidateQueries({ queryKey: ["tasks"] });
                toast.success(`Scheduled "${created.title}" in Planner`);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not create maintenance task");
              }
            }}
          />
        )}
      </main>

      {/* Mobile More Popover */}
      {mobileMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/25"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="absolute bottom-14 right-3 w-56 rounded-2xl border border-border bg-card p-2 shadow-xl space-y-1"
            onClick={(e) => e.stopPropagation()}
          >
            {[
              { id: "upcoming" as const, label: "Upcoming 7 Days", icon: CalendarDays },
              { id: "all" as const, label: "All Tasks & Filters", icon: ListTodo },
              { id: "history" as const, label: "History & Stats", icon: BarChart3 },
              { id: "meals" as const, label: "Weekly Meal Plan", icon: UtensilsCrossed },
              { id: "inventory" as const, label: "Home Inventory", icon: Package },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium cursor-pointer",
                    tab === item.id ? "bg-primary/10 text-primary" : "hover:bg-secondary"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setSettingsOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium hover:bg-secondary cursor-pointer border-t border-border pt-2.5 mt-1"
            >
              <Settings className="h-4 w-4" />
              <span>Household Settings</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-border bg-card/95 backdrop-blur">
        {[
          { id: "today" as const, label: "Today", icon: CheckSquare },
          { id: "shopping" as const, label: "Shopping", icon: ShoppingCart },
          { id: "notes" as const, label: "Notes", icon: StickyNote },
          { id: "bills" as const, label: "Bills", icon: Receipt },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          const badge = navBadgeCount(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={cn(
                "flex flex-col items-center justify-center py-2 text-[11px] font-medium cursor-pointer",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <div className="relative">
                <Icon className="h-4 w-4 mb-0.5" />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground flex items-center justify-center leading-none tabular-nums">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={cn(
            "flex flex-col items-center justify-center py-2 text-[11px] font-medium cursor-pointer",
            isMoreTabActive || mobileMoreOpen ? "text-primary" : "text-muted-foreground"
          )}
        >
          <Menu className="h-4 w-4 mb-0.5" />
          <span>More</span>
        </button>
      </nav>

      <TaskFormDialog
        open={taskModalOpen}
        onOpenChange={setTaskModalOpen}
        editingTask={editingTask}
        members={members}
        categories={categories}
        defaultMemberId={activeMemberId}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
      />

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        authStatus={authStatus}
        categories={categories}
        activeMemberId={activeMemberId}
        onChanged={invalidateAllPlannerData}
        onLockNow={() => {
          setStoredToken(null);
          void qc.invalidateQueries({ queryKey: ["auth-status"] });
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MemberFilterProvider>
        <PlannerShell />
        <Toaster position="top-right" richColors />
      </MemberFilterProvider>
    </QueryClientProvider>
  );
}
