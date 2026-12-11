import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getLocalTodayIso } from "@/lib/dateUtils";
import { cn } from "@/lib/utils";
import type {
  Category,
  HouseholdMember,
  RecurrenceFrequency,
  RecurrenceMode,
  TaskItem,
  TaskPriority,
  TimeOfDaySlot,
  UpsertTaskPayload,
} from "@/types/planner";

interface TaskFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTask: TaskItem | null;
  members: HouseholdMember[];
  categories: Category[];
  defaultMemberId: string | null;
  onSave: (payload: UpsertTaskPayload, existingId?: string) => Promise<void>;
  onDelete?: (taskId: string) => Promise<void>;
}

const WEEKDAYS = [
  { label: "Su", value: 0 },
  { label: "Mo", value: 1 },
  { label: "Tu", value: 2 },
  { label: "We", value: 3 },
  { label: "Th", value: 4 },
  { label: "Fr", value: 5 },
  { label: "Sa", value: 6 },
];

export function TaskFormDialog({
  open,
  onOpenChange,
  editingTask,
  members,
  categories,
  defaultMemberId,
  onSave,
  onDelete,
}: TaskFormDialogProps) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState(getLocalTodayIso());
  const [dueTime, setDueTime] = useState("");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDaySlot>("Anytime");
  const [priority, setPriority] = useState<TaskPriority>("Medium");
  const [assignedMemberId, setAssignedMemberId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");

  const [recurrenceMode, setRecurrenceMode] = useState<RecurrenceMode>("None");
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceFrequency>("Daily");
  const [recurrenceInterval, setRecurrenceInterval] = useState("1");
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([]);
  const [recurrenceDayOfMonth, setRecurrenceDayOfMonth] = useState("1");
  const [saving, setSaving] = useState(false);
  const wasOpenRef = useRef(false);
  const lastTaskIdRef = useRef<string | null>(null);

  useEffect(() => {
    const taskId = editingTask?.id ?? null;
    const justOpened = open && !wasOpenRef.current;
    const taskChangedWhileOpen = open && taskId !== lastTaskIdRef.current;
    wasOpenRef.current = open;
    lastTaskIdRef.current = taskId;

    if (!justOpened && !taskChangedWhileOpen) return;

    if (editingTask) {
      setTitle(editingTask.title);
      setNotes(editingTask.notes ?? "");
      setDueDate(editingTask.dueDate ?? "");
      setDueTime(editingTask.dueTime ? editingTask.dueTime.slice(0, 5) : "");
      setTimeOfDay(editingTask.timeOfDay);
      setPriority(editingTask.priority);
      setAssignedMemberId(editingTask.assignedMemberId ?? "");
      setCategoryId(editingTask.categoryId ?? "");
      setRecurrenceMode(editingTask.recurrenceMode);
      setRecurrenceFrequency(editingTask.recurrenceFrequency);
      setRecurrenceInterval(String(editingTask.recurrenceInterval || 1));
      setRecurrenceDays(
        editingTask.recurrenceDays && editingTask.recurrenceDays.length > 0
          ? editingTask.recurrenceDays
          : [new Date().getDay()]
      );
      setRecurrenceDayOfMonth(String(editingTask.recurrenceDayOfMonth ?? 1));
    } else {
      setTitle("");
      setNotes("");
      setDueDate(getLocalTodayIso());
      setDueTime("");
      setTimeOfDay("Anytime");
      setPriority("Medium");
      setAssignedMemberId(defaultMemberId ?? "");
      setCategoryId(categories[0]?.id ?? "");
      setRecurrenceMode("None");
      setRecurrenceFrequency("Daily");
      setRecurrenceInterval("1");
      setRecurrenceDays([new Date().getDay()]);
      setRecurrenceDayOfMonth(String(new Date().getDate()));
    }
  }, [open, editingTask, defaultMemberId, categories]);

  const toggleWeekday = (day: number) => {
    setRecurrenceDays((prev) => {
      if (prev.includes(day)) {
        return prev.length <= 1 ? prev : prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          notes: notes.trim() ? notes.trim() : null,
          dueDate: dueDate || null,
          dueTime: dueTime ? (dueTime.length === 5 ? `${dueTime}:00` : dueTime) : null,
          timeOfDay,
          priority,
          recurrenceMode,
          recurrenceFrequency,
          recurrenceInterval: Math.min(365, Math.max(1, Number(recurrenceInterval) || 1)),
          recurrenceDays:
            recurrenceMode === "FixedSchedule" && recurrenceFrequency === "Weekly"
              ? recurrenceDays
              : null,
          recurrenceDayOfMonth:
            recurrenceMode === "FixedSchedule" && recurrenceFrequency === "Monthly"
              ? Math.min(31, Math.max(1, Number(recurrenceDayOfMonth) || 1))
              : null,
          assignedMemberId: assignedMemberId || null,
          categoryId: categoryId || null,
        },
        editingTask?.id
      );
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTask || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingTask.id);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editingTask ? "Edit Task or Routine" : "Add Task or Routine"}</DialogTitle>
          <DialogDescription>
            Schedule one-off tasks or repeating home chores for your household.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              placeholder="e.g., Empty dishwasher, Pay water bill, Water plants"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-notes">Notes (optional)</Label>
            <Textarea
              id="task-notes"
              placeholder="Helpful details, links, or checklist notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-due-date">Due Date</Label>
              <Input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-due-time">Time (optional)</Label>
              <Input
                id="task-due-time"
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-time-of-day">Time of Day</Label>
              <SelectField
                id="task-time-of-day"
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value as TimeOfDaySlot)}
              >
                <option value="Morning">Morning</option>
                <option value="Afternoon">Afternoon</option>
                <option value="Evening">Evening</option>
                <option value="Anytime">Anytime</option>
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <SelectField
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </SelectField>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-category">Category / Room</Label>
              <SelectField
                id="task-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-member">Assigned To</Label>
              <SelectField
                id="task-member"
                value={assignedMemberId}
                onChange={(e) => setAssignedMemberId(e.target.value)}
              >
                <option value="">Anyone</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.avatarEmoji} {m.name}
                  </option>
                ))}
              </SelectField>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-recurrence-mode">Repeat</Label>
              <SelectField
                id="task-recurrence-mode"
                value={recurrenceMode}
                onChange={(e) => setRecurrenceMode(e.target.value as RecurrenceMode)}
              >
                <option value="None">One-off (does not repeat)</option>
                <option value="FixedSchedule">Fixed schedule (e.g., Daily, Mon/Thu)</option>
                <option value="AfterCompletion">After completion (e.g., 7 days after done)</option>
              </SelectField>
            </div>

            {recurrenceMode !== "None" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="task-interval">Every</Label>
                    <Input
                      id="task-interval"
                      type="number"
                      min={1}
                      max={365}
                      value={recurrenceInterval}
                      onChange={(e) => setRecurrenceInterval(e.target.value)}
                      onBlur={() =>
                        setRecurrenceInterval(String(Math.min(365, Math.max(1, Number(recurrenceInterval) || 1))))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="task-frequency">Unit</Label>
                    <SelectField
                      id="task-frequency"
                      value={recurrenceFrequency}
                      onChange={(e) => setRecurrenceFrequency(e.target.value as RecurrenceFrequency)}
                    >
                      <option value="Daily">Day(s)</option>
                      <option value="Weekly">Week(s)</option>
                      <option value="Monthly">Month(s)</option>
                    </SelectField>
                  </div>
                </div>

                {recurrenceMode === "FixedSchedule" && recurrenceFrequency === "Weekly" && (
                  <div className="space-y-1.5">
                    <Label>On Days</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS.map((day) => {
                        const active = recurrenceDays.includes(day.value);
                        return (
                          <button
                            key={day.value}
                            type="button"
                            onClick={() => toggleWeekday(day.value)}
                            className={cn(
                              "h-8 w-9 rounded-lg text-xs font-medium border transition-colors cursor-pointer",
                              active
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-card text-foreground border-border hover:bg-secondary"
                            )}
                          >
                            {day.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {recurrenceMode === "FixedSchedule" && recurrenceFrequency === "Monthly" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="task-day-of-month">Day of Month (1–31)</Label>
                    <Input
                      id="task-day-of-month"
                      type="number"
                      min={1}
                      max={31}
                      value={recurrenceDayOfMonth}
                      onChange={(e) => setRecurrenceDayOfMonth(e.target.value)}
                      onBlur={() =>
                        setRecurrenceDayOfMonth(String(Math.min(31, Math.max(1, Number(recurrenceDayOfMonth) || 1))))
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            {editingTask && onDelete ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:bg-rose-50 hover:text-destructive"
                onClick={handleDelete}
                disabled={saving}
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !title.trim()}>
                {saving ? "Saving..." : editingTask ? "Save Changes" : "Create Task"}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
