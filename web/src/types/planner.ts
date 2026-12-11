export type TimeOfDaySlot = "Anytime" | "Morning" | "Afternoon" | "Evening";
export type TaskPriority = "Low" | "Medium" | "High";
export type RecurrenceMode = "None" | "FixedSchedule" | "AfterCompletion";
export type RecurrenceFrequency = "Daily" | "Weekly" | "Monthly";

export interface AuthStatus {
  householdName: string;
  isPinEnabled: boolean;
  isUnlocked: boolean;
}

export interface UnlockResponse {
  token: string;
  status: AuthStatus;
}

export interface HouseholdMember {
  id: string;
  name: string;
  colorHex: string;
  avatarEmoji: string;
  sortOrder: number;
  isArchived: boolean;
}

export interface Category {
  id: string;
  name: string;
  colorHex: string;
  icon: string;
  sortOrder: number;
}

export interface TaskItem {
  id: string;
  title: string;
  notes: string | null;
  dueDate: string | null;
  dueTime: string | null;
  timeOfDay: TimeOfDaySlot;
  priority: TaskPriority;
  recurrenceMode: RecurrenceMode;
  recurrenceFrequency: RecurrenceFrequency;
  recurrenceInterval: number;
  recurrenceDays: number[];
  recurrenceDayOfMonth: number | null;
  isCompleted: boolean;
  completedAtUtc: string | null;
  assignedMemberId: string | null;
  assignedMemberName: string | null;
  assignedMemberColorHex: string | null;
  assignedMemberEmoji: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryColorHex: string | null;
  categoryIcon: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface UpsertTaskPayload {
  title: string;
  notes: string | null;
  dueDate: string | null;
  dueTime: string | null;
  timeOfDay: TimeOfDaySlot;
  priority: TaskPriority;
  recurrenceMode: RecurrenceMode;
  recurrenceFrequency: RecurrenceFrequency;
  recurrenceInterval: number;
  recurrenceDays: number[] | null;
  recurrenceDayOfMonth: number | null;
  assignedMemberId: string | null;
  categoryId: string | null;
}

export interface TodayPlannerResponse {
  today: string;
  overdue: TaskItem[];
  todayTasks: TaskItem[];
  completedTodayCount: number;
}

export interface UpcomingItem {
  task: TaskItem;
  occurrenceDate: string;
  isProjectedOccurrence: boolean;
}

export interface UpcomingDay {
  date: string;
  items: UpcomingItem[];
}

export interface TaskCompletionEntry {
  id: string;
  taskItemId: string;
  taskTitle: string;
  categoryName: string | null;
  categoryColorHex: string | null;
  completedByMemberId: string | null;
  completedByMemberName: string | null;
  completedByAvatarEmoji: string | null;
  scheduledDate: string | null;
  completedDate: string;
  completedAtUtc: string;
  isSkipped: boolean;
  notes: string | null;
}

export interface MemberStat {
  memberId: string | null;
  memberName: string;
  avatarEmoji: string;
  colorHex: string;
  completedCount: number;
}

export interface RoutineStat {
  taskId: string;
  title: string;
  completedCount: number;
  skippedCount: number;
  lastCompletedDate: string | null;
}

export interface HistoryStats {
  completedThisWeek: number;
  skippedThisWeek: number;
  activeTasksCount: number;
  overdueCount: number;
  memberBreakdown: MemberStat[];
  routineBreakdown: RoutineStat[];
}
