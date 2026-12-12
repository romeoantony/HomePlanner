import { CalendarClock, CheckCircle2, Clock, Pencil, Repeat, SkipForward } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatFriendlyDate, formatRecurrenceSummary, formatTimeShort } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import type { TaskItem } from "@/types/planner";

interface TaskCardProps {
  task: TaskItem;
  todayIso?: string;
  isOverdue?: boolean;
  isProjected?: boolean;
  hideDueDate?: boolean;
  isPending?: boolean;
  onComplete: (task: TaskItem) => void;
  onSkip?: (task: TaskItem) => void;
  onReopen?: (task: TaskItem) => void;
  onMoveToToday?: (task: TaskItem) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onEdit: (task: TaskItem) => void;
}

const PRIORITY_STYLES: Record<TaskItem["priority"], string> = {
  High: "bg-rose-100 text-rose-800 border-rose-200",
  Medium: "bg-amber-100 text-amber-800 border-amber-200",
  Low: "bg-stone-100 text-stone-700 border-stone-200",
};

export function TaskCard({
  task,
  todayIso,
  isOverdue = false,
  isProjected = false,
  hideDueDate = false,
  isPending = false,
  onComplete,
  onSkip,
  onReopen,
  onMoveToToday,
  onToggleSubtask,
  onEdit,
}: TaskCardProps) {
  const recurrenceLabel = formatRecurrenceSummary(task);
  const timeLabel = formatTimeShort(task.dueTime);
  const subtasks = task.subtasks ?? [];
  const doneSubtasks = subtasks.filter((s) => s.isDone).length;

  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-xl border bg-card p-3.5 shadow-xs transition-all hover:border-primary/40",
        isOverdue && "border-rose-200 bg-rose-50/40",
        task.isCompleted && "opacity-70 bg-secondary/40",
        isProjected && "border-dashed opacity-85"
      )}
    >
      <div className="pt-0.5">
        {task.isCompleted ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => onReopen?.(task)}
            title="Reopen task"
            className="text-primary hover:opacity-80 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-5 w-5" />
          </button>
        ) : (
          <Checkbox
            checked={false}
            disabled={isProjected || isPending}
            aria-label={`Complete ${task.title}`}
            onCheckedChange={() => onComplete(task)}
          />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "font-medium text-sm sm:text-base leading-snug",
              task.isCompleted && "line-through text-muted-foreground"
            )}
          >
            {task.title}
          </span>

          {task.priority !== "Medium" && (
            <Badge className={cn("text-[11px] px-2 py-0", PRIORITY_STYLES[task.priority])}>
              {task.priority}
            </Badge>
          )}

          {isProjected && (
            <Badge variant="outline" className="text-[11px] px-2 py-0 text-muted-foreground">
              Scheduled
            </Badge>
          )}
        </div>

        {task.notes && (
          <p className="text-xs text-muted-foreground line-clamp-2">{task.notes}</p>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {task.categoryName && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium"
              style={{
                backgroundColor: `${task.categoryColorHex ?? "#0D9488"}18`,
                color: task.categoryColorHex ?? "#0D9488",
              }}
            >
              {task.categoryName}
            </span>
          )}

          {task.assignedMemberName && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium"
              style={{
                backgroundColor: `${task.assignedMemberColorHex ?? "#2563EB"}18`,
                color: task.assignedMemberColorHex ?? "#2563EB",
              }}
            >
              <span>{task.assignedMemberEmoji}</span>
              <span>{task.assignedMemberName}</span>
            </span>
          )}

          {recurrenceLabel && (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-teal-800">
              <Repeat className="h-3 w-3" />
              <span>{recurrenceLabel}</span>
            </span>
          )}

          {timeLabel && (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5">
              <Clock className="h-3 w-3" />
              <span>{timeLabel}</span>
            </span>
          )}

          {!hideDueDate && task.dueDate && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5",
                isOverdue ? "bg-rose-100 text-rose-700 font-medium" : "bg-secondary"
              )}
            >
              {formatFriendlyDate(task.dueDate, todayIso)}
            </span>
          )}

          {subtasks.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium">
              {doneSubtasks}/{subtasks.length} steps
            </span>
          )}
        </div>

        {subtasks.length > 0 && (
          <div className="pt-1 space-y-1">
            {subtasks.map((sub) => (
              <label
                key={sub.id}
                className="flex items-center gap-2 text-xs text-foreground/90 cursor-pointer select-none"
              >
                <Checkbox
                  checked={sub.isDone}
                  disabled={isProjected || isPending || !onToggleSubtask}
                  onCheckedChange={() => onToggleSubtask?.(task.id, sub.id)}
                  className="h-4 w-4"
                />
                <span className={sub.isDone ? "line-through text-muted-foreground" : ""}>{sub.title}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {isOverdue && onMoveToToday && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => onMoveToToday(task)}
            title="Move due date to Today"
            className="h-8 px-2 text-xs"
          >
            <CalendarClock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Today</span>
          </Button>
        )}

        {!task.isCompleted && !isProjected && task.recurrenceMode !== "None" && onSkip && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isPending}
            onClick={() => onSkip(task)}
            title="Skip this occurrence"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
          >
            <SkipForward className="h-4 w-4" />
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onEdit(task)}
          title="Edit task"
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
