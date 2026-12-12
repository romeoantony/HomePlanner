import { useState } from "react";
import { AlertCircle, CalendarCheck2, Moon, Plus, Sparkles, Sun, Sunrise } from "lucide-react";
import { TaskCard } from "@/components/TaskCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import type { TaskItem, TimeOfDaySlot, TodayPlannerResponse } from "@/types/planner";

interface TodayPageProps {
  data: TodayPlannerResponse | undefined;
  isLoading: boolean;
  pendingTaskIds?: ReadonlySet<string>;
  onComplete: (task: TaskItem) => void;
  onSkip: (task: TaskItem) => void;
  onMoveToToday: (task: TaskItem) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onQuickCreateToday?: (title: string, timeOfDay: TimeOfDaySlot) => Promise<void>;
  onEdit: (task: TaskItem) => void;
  onQuickAdd: () => void;
}

const TIME_SLOTS: { slot: TimeOfDaySlot; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { slot: "Morning", label: "Morning", icon: Sunrise },
  { slot: "Afternoon", label: "Afternoon", icon: Sun },
  { slot: "Evening", label: "Evening", icon: Moon },
  { slot: "Anytime", label: "Anytime", icon: Sparkles },
];

export function TodayPage({
  data,
  isLoading,
  pendingTaskIds,
  onComplete,
  onSkip,
  onMoveToToday,
  onToggleSubtask,
  onQuickCreateToday,
  onEdit,
  onQuickAdd,
}: TodayPageProps) {
  const [quickTitle, setQuickTitle] = useState("");
  const [quickSlot, setQuickSlot] = useState<TimeOfDaySlot>("Anytime");
  const [addingQuick, setAddingQuick] = useState(false);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !onQuickCreateToday) return;
    setAddingQuick(true);
    try {
      await onQuickCreateToday(quickTitle.trim(), quickSlot);
      setQuickTitle("");
    } finally {
      setAddingQuick(false);
    }
  };
  if (isLoading || !data) {
    return (
      <div className="space-y-3">
        <div className="h-20 rounded-xl bg-secondary animate-pulse" />
        <div className="h-28 rounded-xl bg-secondary animate-pulse" />
        <div className="h-28 rounded-xl bg-secondary animate-pulse" />
      </div>
    );
  }

  const totalForToday = data.todayTasks.length + data.completedTodayCount;
  const progressPct = totalForToday > 0 ? Math.round((data.completedTodayCount / totalForToday) * 100) : 0;

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-teal-700 to-teal-600 text-white border-0">
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-wider text-teal-100 font-medium">Today's Focus</p>
            <h2 className="text-2xl font-bold">
              {new Date(`${data.today}T00:00:00`).toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </h2>
            <p className="text-sm text-teal-50">
              {data.completedTodayCount} done today · {data.todayTasks.length} remaining
              {data.overdue.length > 0 ? ` · ${data.overdue.length} overdue` : ""}
            </p>
          </div>
          <div className="w-full sm:w-44 space-y-1.5">
            <div className="flex justify-between text-xs text-teal-50">
              <span>Daily progress</span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-white transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {onQuickCreateToday && (
        <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2">
          <Input
            placeholder="Quick-add a task for today..."
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            className="flex-1"
          />
          <div className="flex gap-2">
            <SelectField
              aria-label="Quick-add time of day"
              value={quickSlot}
              onChange={(e) => setQuickSlot(e.target.value as TimeOfDaySlot)}
              className="w-32"
            >
              <option value="Morning">Morning</option>
              <option value="Afternoon">Afternoon</option>
              <option value="Evening">Evening</option>
              <option value="Anytime">Anytime</option>
            </SelectField>
            <Button type="submit" disabled={addingQuick || !quickTitle.trim()}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
        </form>
      )}

      {data.overdue.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertCircle className="h-4 w-4" />
            <h3 className="text-sm font-semibold uppercase tracking-wide">
              Overdue ({data.overdue.length})
            </h3>
          </div>
          <div className="space-y-2">
            {data.overdue.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                todayIso={data.today}
                isOverdue
                isPending={pendingTaskIds?.has(task.id) ?? false}
                onComplete={onComplete}
                onSkip={onSkip}
                onMoveToToday={onMoveToToday}
                onToggleSubtask={onToggleSubtask}
                onEdit={onEdit}
              />
            ))}
          </div>
        </section>
      )}

      {data.todayTasks.length === 0 && data.overdue.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center space-y-2">
            <CalendarCheck2 className="h-10 w-10 mx-auto text-primary/70" />
            <h3 className="text-base font-semibold">You're all caught up for today</h3>
            <p className="text-sm text-muted-foreground">
              Add a task or daily routine to organize your household day.
            </p>
            <button
              type="button"
              onClick={onQuickAdd}
              className="mt-2 inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 cursor-pointer"
            >
              Add Task or Routine
            </button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {TIME_SLOTS.map(({ slot, label, icon: Icon }) => {
            const slotTasks = data.todayTasks.filter((t) => t.timeOfDay === slot);
            if (slotTasks.length === 0) return null;

            return (
              <section key={slot} className="space-y-2.5">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Icon className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-foreground">
                    {label} ({slotTasks.length})
                  </h3>
                </div>
                <div className="space-y-2">
                  {slotTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      todayIso={data.today}
                      isPending={pendingTaskIds?.has(task.id) ?? false}
                      onComplete={onComplete}
                      onSkip={onSkip}
                      onToggleSubtask={onToggleSubtask}
                      onEdit={onEdit}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
