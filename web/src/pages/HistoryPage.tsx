import { BarChart3, CheckCircle2, RotateCcw, SkipForward } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFriendlyDate } from "@/lib/dateUtils";
import type { HistoryStats, TaskCompletionEntry } from "@/types/planner";

interface HistoryPageProps {
  entries: TaskCompletionEntry[] | undefined;
  stats: HistoryStats | undefined;
  todayIso?: string;
  isLoading: boolean;
  onUndo: (completionId: string) => void;
}

export function HistoryPage({ entries, stats, todayIso, isLoading, onUndo }: HistoryPageProps) {
  if (isLoading || !stats) {
    return (
      <div className="space-y-3">
        <div className="h-24 rounded-xl bg-secondary animate-pulse" />
        <div className="h-44 rounded-xl bg-secondary animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-5 w-5 text-primary" />
        <div>
          <h2 className="text-xl font-bold">History &amp; Household Stats</h2>
          <p className="text-sm text-muted-foreground">
            Completion log, weekly momentum, and routine consistency.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Done (7 days)</p>
            <p className="text-2xl font-bold text-primary mt-1">{stats.completedThisWeek}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Tasks</p>
            <p className="text-2xl font-bold mt-1">{stats.activeTasksCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Overdue</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{stats.overdueCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Skipped (7 days)</p>
            <p className="text-2xl font-bold text-stone-600 mt-1">{stats.skippedThisWeek}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>This Week by Member</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {stats.memberBreakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground">No member activity logged this week yet.</p>
            ) : (
              stats.memberBreakdown.map((m) => (
                <div key={m.memberId ?? "anyone"} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span>{m.avatarEmoji}</span>
                    <span className="font-medium">{m.memberName}</span>
                  </div>
                  <Badge variant="secondary">{m.completedCount} done</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Routine Consistency</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {stats.routineBreakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground">Create a recurring routine to track completions here.</p>
            ) : (
              stats.routineBreakdown.slice(0, 6).map((r) => (
                <div key={r.taskId} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.lastCompletedDate
                        ? `Last done: ${formatFriendlyDate(r.lastCompletedDate, todayIso)}`
                        : "Not completed yet"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge variant="secondary">{r.completedCount}x</Badge>
                    {r.skippedCount > 0 && (
                      <Badge variant="outline" className="text-muted-foreground">
                        {r.skippedCount} skip
                      </Badge>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {!entries || entries.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No completed or skipped items yet.
            </p>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {entry.isSkipped ? (
                    <SkipForward className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {entry.taskTitle}{" "}
                      {entry.isSkipped && (
                        <span className="text-xs font-normal text-amber-700">(skipped)</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.completedByMemberName ? (
                        <span>
                          {entry.completedByAvatarEmoji} {entry.completedByMemberName} ·{" "}
                        </span>
                      ) : null}
                      {formatFriendlyDate(entry.completedDate, todayIso)} at{" "}
                      {new Date(entry.completedAtUtc).toLocaleTimeString(undefined, {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onUndo(entry.id)}
                  title="Undo this action"
                  className="shrink-0 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Undo
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
