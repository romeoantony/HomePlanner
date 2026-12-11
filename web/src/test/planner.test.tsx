import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getApiBaseUrl } from "@/lib/apiClient";
import { formatFriendlyDate, formatRecurrenceSummary } from "@/lib/dateUtils";
import { BillsPage } from "@/pages/BillsPage";
import { ShoppingPage } from "@/pages/ShoppingPage";
import { TodayPage } from "@/pages/TodayPage";
import type { BillsOverview, ShoppingItem, TodayPlannerResponse } from "@/types/planner";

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

describe("ShoppingPage & BillsPage", () => {
  it("groups unchecked and checked shopping items", () => {
    const items: ShoppingItem[] = [
      {
        id: "s1",
        name: "Eggs",
        quantity: "12ct",
        aisleOrCategory: "Dairy",
        isChecked: false,
        addedByMemberId: null,
        addedByMemberName: null,
        addedByMemberEmoji: null,
        checkedAtUtc: null,
        createdAtUtc: "2026-12-11T08:00:00Z",
      },
      {
        id: "s2",
        name: "Sponge",
        quantity: null,
        aisleOrCategory: "Household",
        isChecked: true,
        addedByMemberId: null,
        addedByMemberName: null,
        addedByMemberEmoji: null,
        checkedAtUtc: "2026-12-11T08:05:00Z",
        createdAtUtc: "2026-12-11T07:00:00Z",
      },
    ];

    render(
      <ShoppingPage
        items={items}
        isLoading={false}
        onAdd={vi.fn()}
        onToggle={vi.fn()}
        onDelete={vi.fn()}
        onClearChecked={vi.fn()}
      />
    );

    expect(screen.getByText("Dairy (1)")).toBeInTheDocument();
    expect(screen.getByText("Eggs")).toBeInTheDocument();
    expect(screen.getByText("Clear checked (1)")).toBeInTheDocument();
  });

  it("renders active bills and overdue count", () => {
    const overview: BillsOverview = {
      bills: [
        {
          id: "b1",
          title: "Internet",
          vendorOrNotes: "Fiber ISP",
          amount: 65,
          currencySymbol: "$",
          frequency: "Monthly",
          interval: 1,
          nextDueDate: "2026-12-10",
          autoPay: true,
          isArchived: false,
          assignedMemberId: null,
          assignedMemberName: null,
          assignedMemberEmoji: null,
          createdAtUtc: "2026-12-01T00:00:00Z",
          updatedAtUtc: "2026-12-01T00:00:00Z",
        },
      ],
      recentPayments: [],
    };

    render(
      <BillsPage
        overview={overview}
        todayIso="2026-12-11"
        members={[]}
        defaultMemberId={null}
        isLoading={false}
        onSave={vi.fn()}
        onPay={vi.fn()}
        onDelete={vi.fn()}
        onUndoPayment={vi.fn()}
      />
    );

    expect(screen.getByText("Internet")).toBeInTheDocument();
    expect(screen.getByText("$65.00")).toBeInTheDocument();
    expect(screen.getByText("AutoPay")).toBeInTheDocument();
  });
});

describe("getApiBaseUrl", () => {
  it("uses same-origin empty base URL over HTTPS and :5000 over HTTP", () => {
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { protocol: "https:", hostname: "192.168.1.8" },
    });
    expect(getApiBaseUrl()).toBe("");

    Object.defineProperty(window, "location", {
      configurable: true,
      value: { protocol: "http:", hostname: "192.168.1.8" },
    });
    expect(getApiBaseUrl()).toBe("http://192.168.1.8:5000");

    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });
});
