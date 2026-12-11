import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { formatFriendlyDate, formatRecurrenceSummary } from "@/lib/dateUtils";
import { TodayPage } from "@/pages/TodayPage";
import type { TodayPlannerResponse } from "@/types/planner";

describe("dateUtils", () => {
  it("formats fixed weekly and after-completion recurrence summaries", () => {
    expect(
      formatRecurrenceSummary({
        recurrenceMode: "FixedSchedule",
        recurrenceFrequency: "Weekly",
        recurrenceInterval: 1,
        recurrenceDays: [1, 4],
        recurrenceDayOfMonth: null,
      })
    ).toBe("Every Mon, Thu");

    expect(
      formatRecurrenceSummary({
        recurrenceMode: "AfterCompletion",
        recurrenceFrequency: "Daily",
        recurrenceInterval: 7,
        recurrenceDays: [],
        recurrenceDayOfMonth: null,
      })
    ).toBe("7 days after done");
  });

  it("formats friendly relative dates", () => {
    expect(formatFriendlyDate("2026-12-11", "2026-12-11")).toBe("Today");
    expect(formatFriendlyDate("2026-12-12", "2026-12-11")).toBe("Tomorrow");
    expect(formatFriendlyDate("2026-12-10", "2026-12-11")).toBe("Yesterday");
  });
});

describe("TodayPage", () => {
  it("groups today tasks by time-of-day and renders overdue section", () => {
    const mockData: TodayPlannerResponse = {
      today: "2026-12-11",
      completedTodayCount: 1,
      overdue: [
        {
          id: "t1",
          title: "Pay water bill",
          notes: null,
          dueDate: "2026-12-10",
          dueTime: null,
          timeOfDay: "Anytime",
          priority: "High",
          recurrenceMode: "None",
          recurrenceFrequency: "Daily",
          recurrenceInterval: 1,
          recurrenceDays: [],
          recurrenceDayOfMonth: null,
          isCompleted: false,
          completedAtUtc: null,
          assignedMemberId: null,
          assignedMemberName: null,
          assignedMemberColorHex: null,
          assignedMemberEmoji: null,
          categoryId: null,
          categoryName: "Bills",
          categoryColorHex: "#7C3AED",
          categoryIcon: "receipt",
          createdAtUtc: "2026-12-10T10:00:00Z",
          updatedAtUtc: "2026-12-10T10:00:00Z",
        },
      ],
      todayTasks: [
        {
          id: "t2",
          title: "Make coffee",
          notes: null,
          dueDate: "2026-12-11",
          dueTime: "08:00:00",
          timeOfDay: "Morning",
          priority: "Medium",
          recurrenceMode: "FixedSchedule",
          recurrenceFrequency: "Daily",
          recurrenceInterval: 1,
          recurrenceDays: [],
          recurrenceDayOfMonth: null,
          isCompleted: false,
          completedAtUtc: null,
          assignedMemberId: null,
          assignedMemberName: null,
          assignedMemberColorHex: null,
          assignedMemberEmoji: null,
          categoryId: null,
          categoryName: "Kitchen",
          categoryColorHex: "#EA580C",
          categoryIcon: "utensils",
          createdAtUtc: "2026-12-11T07:00:00Z",
          updatedAtUtc: "2026-12-11T07:00:00Z",
        },
      ],
    };

    render(
      <TodayPage
        data={mockData}
        isLoading={false}
        onComplete={vi.fn()}
        onSkip={vi.fn()}
        onMoveToToday={vi.fn()}
        onEdit={vi.fn()}
        onQuickAdd={vi.fn()}
      />
    );

    expect(screen.getByText(/Overdue \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Morning \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText("Pay water bill")).toBeInTheDocument();
    expect(screen.getByText("Make coffee")).toBeInTheDocument();
  });
});
