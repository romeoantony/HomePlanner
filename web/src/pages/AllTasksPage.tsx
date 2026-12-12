import { ListFilter, Search } from "lucide-react";
import { TaskCard } from "@/components/TaskCard";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { getLocalTodayIso } from "@/lib/dateUtils";
import type { Category, TaskItem, TaskPriority } from "@/types/planner";

export interface AllTasksFilters {
  search: string;
  categoryId: string;
  priority: "" | TaskPriority;
  kind: "all" | "routines" | "oneoff";
  status: "active" | "completed" | "all";
}

interface AllTasksPageProps {
  tasks: TaskItem[] | undefined;
  isLoading: boolean;
  todayIso?: string;
  categories: Category[];
  filters: AllTasksFilters;
  pendingTaskIds?: ReadonlySet<string>;
  onFiltersChange: (next: AllTasksFilters) => void;
  onComplete: (task: TaskItem) => void;
  onSkip: (task: TaskItem) => void;
  onReopen: (task: TaskItem) => void;
  onToggleSubtask?: (taskId: string, subtaskId: string) => void;
  onEdit: (task: TaskItem) => void;
}

export function AllTasksPage({
  tasks,
  isLoading,
  todayIso = getLocalTodayIso(),
  categories,
  filters,
  pendingTaskIds,
  onFiltersChange,
  onComplete,
  onSkip,
  onReopen,
  onToggleSubtask,
  onEdit,
}: AllTasksPageProps) {

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <ListFilter className="h-5 w-5 text-primary" />
        <div>
          <h2 className="text-xl font-bold">All Tasks &amp; Routines</h2>
          <p className="text-sm text-muted-foreground">
            Search and filter across every household task, chore, and completed item.
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search tasks or notes..."
              value={filters.search}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              className="pl-9"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <SelectField
              aria-label="Filter by category"
              value={filters.categoryId}
              onChange={(e) => onFiltersChange({ ...filters, categoryId: e.target.value })}
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </SelectField>

            <SelectField
              aria-label="Filter by priority"
              value={filters.priority}
              onChange={(e) =>
                onFiltersChange({ ...filters, priority: e.target.value as "" | TaskPriority })
              }
            >
              <option value="">Any Priority</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </SelectField>

            <SelectField
              aria-label="Filter by task type"
              value={filters.kind}
              onChange={(e) =>
                onFiltersChange({ ...filters, kind: e.target.value as AllTasksFilters["kind"] })
              }
            >
              <option value="all">All Types</option>
              <option value="routines">Routines Only</option>
              <option value="oneoff">One-off Only</option>
            </SelectField>

            <SelectField
              aria-label="Filter by status"
              value={filters.status}
              onChange={(e) =>
                onFiltersChange({ ...filters, status: e.target.value as AllTasksFilters["status"] })
              }
            >
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="all">All Statuses</option>
            </SelectField>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-2">
          <div className="h-20 rounded-xl bg-secondary animate-pulse" />
          <div className="h-20 rounded-xl bg-secondary animate-pulse" />
        </div>
      ) : !tasks || tasks.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No tasks match your current filters.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              todayIso={todayIso}
              isOverdue={!task.isCompleted && !!task.dueDate && task.dueDate < todayIso}
              isPending={pendingTaskIds?.has(task.id) ?? false}
              onComplete={onComplete}
              onSkip={onSkip}
              onReopen={onReopen}
              onToggleSubtask={onToggleSubtask}
              onEdit={onEdit}
            />
          ))}
        </div>
      )}
    </div>
  );
}
