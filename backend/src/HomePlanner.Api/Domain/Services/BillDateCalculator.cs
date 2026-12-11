namespace HomePlanner.Api.Domain.Services;

public static class BillDateCalculator
{
    public static DateOnly? ComputeNextBillDueDate(DateOnly currentDueDate, BillFrequency frequency, int interval)
    {
        var safeInterval = Math.Max(1, interval);
        return frequency switch
        {
            BillFrequency.OneOff => null,
            BillFrequency.Weekly => currentDueDate.AddDays(safeInterval * 7),
            BillFrequency.Monthly => currentDueDate.AddMonths(safeInterval),
            BillFrequency.Quarterly => currentDueDate.AddMonths(safeInterval * 3),
            BillFrequency.Yearly => currentDueDate.AddYears(safeInterval),
            _ => currentDueDate.AddMonths(safeInterval)
        };
    }
}
