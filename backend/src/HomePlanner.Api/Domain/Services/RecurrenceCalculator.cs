using HomePlanner.Api.Domain.Entities;

namespace HomePlanner.Api.Domain.Services;

public static class RecurrenceCalculator
{
    public static IReadOnlyList<DayOfWeek> ParseDaysCsv(string? csv)
    {
        if (string.IsNullOrWhiteSpace(csv))
            return [];

        var days = new SortedSet<DayOfWeek>();
        foreach (var token in csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (int.TryParse(token, out var dayNum) && Enum.IsDefined(typeof(DayOfWeek), dayNum))
            {
                days.Add((DayOfWeek)dayNum);
            }
            else if (Enum.TryParse<DayOfWeek>(token, ignoreCase: true, out var parsed))
            {
                days.Add(parsed);
            }
        }

        return days.ToList();
    }

    public static string? FormatDaysCsv(IEnumerable<int>? days)
    {
        if (days is null)
            return null;

        var valid = days
            .Where(d => Enum.IsDefined(typeof(DayOfWeek), d))
            .Distinct()
            .OrderBy(d => d)
            .ToList();

        return valid.Count == 0 ? null : string.Join(',', valid);
    }

    public static DateOnly? ComputeNextDueDate(TaskItem task, DateOnly actionDate)
    {
        if (task.RecurrenceMode == RecurrenceMode.None)
            return null;

        var interval = Math.Max(1, task.RecurrenceInterval);

        if (task.RecurrenceMode == RecurrenceMode.AfterCompletion)
        {
            return task.RecurrenceFrequency switch
            {
                RecurrenceFrequency.Daily => actionDate.AddDays(interval),
                RecurrenceFrequency.Weekly => actionDate.AddDays(interval * 7),
                RecurrenceFrequency.Monthly => actionDate.AddMonths(interval),
                _ => actionDate.AddDays(interval)
            };
        }

        return task.RecurrenceFrequency switch
        {
            RecurrenceFrequency.Daily => NextDailyFixed(task.DueDate, actionDate, interval),
            RecurrenceFrequency.Weekly => NextWeeklyFixed(task.DueDate, actionDate, interval, ParseDaysCsv(task.RecurrenceDaysCsv)),
            RecurrenceFrequency.Monthly => NextMonthlyFixed(task.DueDate, task.RecurrenceDayOfMonth, actionDate, interval),
            _ => actionDate.AddDays(1)
        };
    }

    public static IReadOnlyList<DateOnly> GetProjectedOccurrences(TaskItem task, DateOnly rangeStart, DateOnly rangeEnd)
    {
        if (task.IsCompleted || rangeEnd < rangeStart)
            return [];

        if (task.RecurrenceMode == RecurrenceMode.None || task.RecurrenceMode == RecurrenceMode.AfterCompletion)
        {
            return task.DueDate is { } due && due >= rangeStart && due <= rangeEnd
                ? [due]
                : [];
        }

        var results = new List<DateOnly>();
        var cursor = task.DueDate ?? rangeStart;

        if (cursor >= rangeStart && cursor <= rangeEnd)
            results.Add(cursor);

        // If overdue (cursor < rangeStart), fast-forward along the fixed schedule from rangeStart - 1.
        var stepAnchor = cursor < rangeStart ? rangeStart.AddDays(-1) : cursor;

        for (var i = 0; i < 64; i++)
        {
            var probe = new TaskItem
            {
                DueDate = cursor,
                RecurrenceMode = task.RecurrenceMode,
                RecurrenceFrequency = task.RecurrenceFrequency,
                RecurrenceInterval = task.RecurrenceInterval,
                RecurrenceDaysCsv = task.RecurrenceDaysCsv,
                RecurrenceDayOfMonth = task.RecurrenceDayOfMonth
            };

            var next = ComputeNextDueDate(probe, stepAnchor);
            if (next is null || next.Value > rangeEnd)
                break;

            if (next.Value >= rangeStart && (results.Count == 0 || results[^1] != next.Value))
                results.Add(next.Value);

            cursor = next.Value;
            stepAnchor = next.Value;
        }

        return results;
    }

    private static DateOnly NextDailyFixed(DateOnly? currentDue, DateOnly actionDate, int interval)
    {
        var anchor = currentDue is { } due && due > actionDate ? due : actionDate;
        if (currentDue is null || interval == 1)
            return anchor.AddDays(interval);

        var candidate = currentDue.Value;
        while (candidate <= anchor)
            candidate = candidate.AddDays(interval);

        return candidate;
    }

    private static DateOnly NextWeeklyFixed(
        DateOnly? currentDue,
        DateOnly actionDate,
        int interval,
        IReadOnlyList<DayOfWeek> days)
    {
        var anchor = currentDue is { } due && due > actionDate ? due : actionDate;
        var origin = currentDue ?? actionDate;
        var activeDays = days.Count > 0 ? days : [origin.DayOfWeek];

        var originWeekStart = StartOfWeekSunday(origin);
        var candidate = anchor.AddDays(1);
        var maxDaysToScan = (interval + 2) * 7;

        for (var i = 0; i < maxDaysToScan; i++)
        {
            if (activeDays.Contains(candidate.DayOfWeek))
            {
                if (interval == 1)
                    return candidate;

                var candidateWeekStart = StartOfWeekSunday(candidate);
                var weekDelta = (candidateWeekStart.DayNumber - originWeekStart.DayNumber) / 7;
                if (weekDelta >= 0 && weekDelta % interval == 0)
                    return candidate;
            }

            candidate = candidate.AddDays(1);
        }

        return anchor.AddDays(interval * 7);
    }

    private static DateOnly NextMonthlyFixed(DateOnly? currentDue, int? dayOfMonth, DateOnly actionDate, int interval)
    {
        var anchor = currentDue is { } due && due > actionDate ? due : actionDate;
        var origin = currentDue ?? actionDate;
        var targetDay = Math.Clamp(dayOfMonth ?? origin.Day, 1, 31);

        var monthCursor = new DateOnly(origin.Year, origin.Month, 1);
        for (var i = 0; i < 240; i++)
        {
            var candidate = ClampToMonth(monthCursor.Year, monthCursor.Month, targetDay);
            if (candidate > anchor)
                return candidate;

            monthCursor = monthCursor.AddMonths(interval);
        }

        return ClampToMonth(anchor.Year, anchor.Month, targetDay).AddMonths(interval);
    }

    private static DateOnly StartOfWeekSunday(DateOnly date) =>
        date.AddDays(-(int)date.DayOfWeek);

    private static DateOnly ClampToMonth(int year, int month, int day)
    {
        var daysInMonth = DateTime.DaysInMonth(year, month);
        return new DateOnly(year, month, Math.Min(day, daysInMonth));
    }
}
