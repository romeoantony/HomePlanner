using HomePlanner.Api.Domain;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Domain.Services;

namespace HomePlanner.Api.Tests;

public sealed class RecurrenceCalculatorTests
{
    [Fact]
    public void AfterCompletion_ComputesFromActionDate()
    {
        var task = new TaskItem
        {
            DueDate = new DateOnly(2026, 12, 1),
            RecurrenceMode = RecurrenceMode.AfterCompletion,
            RecurrenceFrequency = RecurrenceFrequency.Daily,
            RecurrenceInterval = 5
        };

        var next = RecurrenceCalculator.ComputeNextDueDate(task, new DateOnly(2026, 12, 11));

        Assert.Equal(new DateOnly(2026, 12, 16), next);
    }

    [Fact]
    public void FixedDaily_OverdueCatchUp_SkipsMissedDaysAndPreservesCadence()
    {
        var task = new TaskItem
        {
            DueDate = new DateOnly(2026, 12, 1),
            RecurrenceMode = RecurrenceMode.FixedSchedule,
            RecurrenceFrequency = RecurrenceFrequency.Daily,
            RecurrenceInterval = 3
        };

        // Original cadence: Dec 1, 4, 7, 10, 13...
        var next = RecurrenceCalculator.ComputeNextDueDate(task, new DateOnly(2026, 12, 11));

        Assert.Equal(new DateOnly(2026, 12, 13), next);
    }

    [Fact]
    public void FixedWeekly_SelectsNextMatchingWeekday()
    {
        // Dec 10, 2026 is Thursday
        var task = new TaskItem
        {
            DueDate = new DateOnly(2026, 12, 10),
            RecurrenceMode = RecurrenceMode.FixedSchedule,
            RecurrenceFrequency = RecurrenceFrequency.Weekly,
            RecurrenceInterval = 1,
            RecurrenceDaysCsv = "1,4" // Monday, Thursday
        };

        var next = RecurrenceCalculator.ComputeNextDueDate(task, new DateOnly(2026, 12, 10));

        // Next Monday is Dec 14, 2026
        Assert.Equal(new DateOnly(2026, 12, 14), next);
    }

    [Fact]
    public void FixedMonthly_ClampsDayToEndOfFebruary()
    {
        var task = new TaskItem
        {
            DueDate = new DateOnly(2026, 1, 31),
            RecurrenceMode = RecurrenceMode.FixedSchedule,
            RecurrenceFrequency = RecurrenceFrequency.Monthly,
            RecurrenceInterval = 1,
            RecurrenceDayOfMonth = 31
        };

        var next = RecurrenceCalculator.ComputeNextDueDate(task, new DateOnly(2026, 1, 31));

        Assert.Equal(new DateOnly(2026, 2, 28), next);
    }

    [Fact]
    public void ProjectedOccurrences_ListsWeeklyRoutinesAcrossSevenDays()
    {
        var task = new TaskItem
        {
            DueDate = new DateOnly(2026, 12, 10), // Thursday
            RecurrenceMode = RecurrenceMode.FixedSchedule,
            RecurrenceFrequency = RecurrenceFrequency.Weekly,
            RecurrenceInterval = 1,
            RecurrenceDaysCsv = "1,4" // Monday, Thursday
        };

        var occurrences = RecurrenceCalculator.GetProjectedOccurrences(
            task,
            new DateOnly(2026, 12, 12),
            new DateOnly(2026, 12, 18));

        Assert.Equal([new DateOnly(2026, 12, 14), new DateOnly(2026, 12, 17)], occurrences);
    }
}
