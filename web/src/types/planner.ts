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

export interface TaskSubtask {
  id: string;
  title: string;
  isDone: boolean;
  sortOrder: number;
}

export interface UpsertSubtask {
  id?: string | null;
  title: string;
  isDone: boolean;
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
  subtasks?: TaskSubtask[];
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
  subtasks?: UpsertSubtask[];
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

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string | null;
  aisleOrCategory: string;
  isChecked: boolean;
  addedByMemberId: string | null;
  addedByMemberName: string | null;
  addedByMemberEmoji: string | null;
  checkedAtUtc: string | null;
  createdAtUtc: string;
}

export interface HomeNote {
  id: string;
  title: string;
  content: string;
  bookmarkUrl: string | null;
  tag: string | null;
  isPinned: boolean;
  updatedByMemberId: string | null;
  updatedByMemberName: string | null;
  updatedByMemberEmoji: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export type BillFrequency = "OneOff" | "Weekly" | "Monthly" | "Quarterly" | "Yearly";

export interface BillReminder {
  id: string;
  title: string;
  vendorOrNotes: string | null;
  amount: number | null;
  currencySymbol: string;
  frequency: BillFrequency;
  interval: number;
  nextDueDate: string;
  autoPay: boolean;
  isArchived: boolean;
  assignedMemberId: string | null;
  assignedMemberName: string | null;
  assignedMemberEmoji: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface BillPayment {
  id: string;
  billReminderId: string;
  billTitle: string;
  currencySymbol: string;
  paidAmount: number | null;
  dueDateForCycle: string;
  paidDate: string;
  paidAtUtc: string;
  paidByMemberId: string | null;
  paidByMemberName: string | null;
  paidByMemberEmoji: string | null;
  notes: string | null;
}

export interface BillsOverview {
  bills: BillReminder[];
  recentPayments: BillPayment[];
}

export interface LanInfo {
  primaryLanIp: string | null;
  recommendedUrl: string;
  httpUrl: string | null;
  httpsUrl: string | null;
  hasRootCa: boolean;
  rootCaUrl: string | null;
}

export interface PushStatus {
  publicKey: string;
  subscriptionCount: number;
  morningDigestHour: number | null;
}

export type MealSlot = "Breakfast" | "Lunch" | "Dinner" | "Snack";

export interface MealIngredient {
  name: string;
  quantity: string | null;
  aisleOrCategory: string | null;
}

export interface MealPlanEntry {
  id: string;
  date: string;
  mealSlot: MealSlot;
  title: string;
  notes: string | null;
  ingredients: MealIngredient[];
  assignedMemberId: string | null;
  assignedMemberName: string | null;
  assignedMemberEmoji: string | null;
  updatedAtUtc: string;
  sentToShoppingAtUtc: string | null;
}

export interface SendToShoppingResult {
  addedCount: number;
  updatedCount: number;
  totalUncheckedShoppingCount: number;
  items: ShoppingItem[];
}

export interface InventoryItem {
  id: string;
  name: string;
  roomOrLocation: string;
  brandModel: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  warrantyExpiresOn: string | null;
  nextMaintenanceDate: string | null;
  maintenanceIntervalMonths: number | null;
  notes: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}
