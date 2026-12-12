import { CalendarDays } from "lucide-react";
import { TaskCard } from "@/components/TaskCard";
import { Card, CardContent } from "@/components/ui/card";
import { formatFriendlyDate } from "@/lib/dateUtils";
import type { TaskItem, UpcomingDay } from "@/types/planner";

interface UpcomingPageProps {
  days: UpcomingDay[] | undefined;
  todayIso?: string;
  isLoading: boolean;
  pendingTaskIds?: ReadonlySet<string>;
  onComplete: (task: TaskItem) => void;
  onSkip: (task: TaskItem) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onEdit: (task: TaskItem) => void;
}

export function UpcomingPage({
  days,
  todayIso,
  isLoading,
  pendingTaskIds,
  onComplete,
  onSkip,
  onToggleSubtask,
  onEdit,
}: UpcomingPageProps) {
  if (isLoading || !days) {
    return (
      <div className="space-y-3">
        <div className="h-24 rounded-xl bg-secondary animate-pulse" />
        <div className="h-24 rounded-xl bg-secondary animate-pulse" />
        <div className="h-24 rounded-xl bg-secondary animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <CalendarDays className="h-5 w-5 text-primary" />
        <div>
          <h2 className="text-xl font-bold">Upcoming 7-Day Agenda</h2>
          <p className="text-sm text-muted-foreground">
            Scheduled tasks and projected fixed-schedule routines for the week ahead.
          </p>
        </div>
      </div>

      <div className="space-y-5">
        {days.map((day) => (
          <section key={day.date} className="space-y-2">
            <div className="flex items-baseline justify-between border-b border-border pb-1.5">
              <h3 className="text-sm font-semibold">{formatFriendlyDate(day.date, todayIso)}</h3>
              <span className="text-xs text-muted-foreground">{day.date}</span>
            </div>

            {day.items.length === 0 ? (
              <Card className="border-dashed bg-secondary/20">
                <CardContent className="py-3 px-4 text-xs text-muted-foreground">
                  Nothing scheduled
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {day.items.map((item) => (
                  <TaskCard
                    key={`${day.date}-${item.task.id}`}
                    task={item.task}
                    isProjected={item.isProjectedOccurrence}
                    hideDueDate
                    isPending={pendingTaskIds?.has(item.task.id) ?? false}
                    onComplete={onComplete}
                    onSkip={onSkip}
                    onToggleSubtask={onToggleSubtask}
                    onEdit={onEdit}
                  />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
