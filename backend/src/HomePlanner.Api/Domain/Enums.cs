namespace HomePlanner.Api.Domain;

public enum TimeOfDaySlot
{
    Anytime = 0,
    Morning = 1,
    Afternoon = 2,
    Evening = 3
}

public enum TaskPriority
{
    Low = 0,
    Medium = 1,
    High = 2
}

public enum RecurrenceMode
{
    None = 0,
    FixedSchedule = 1,
    AfterCompletion = 2
}

public enum RecurrenceFrequency
{
    Daily = 0,
    Weekly = 1,
    Monthly = 2
}

public enum BillFrequency
{
    OneOff = 0,
    Weekly = 1,
    Monthly = 2,
    Quarterly = 3,
    Yearly = 4
}

public enum MealSlot
{
    Breakfast = 0,
    Lunch = 1,
    Dinner = 2,
    Snack = 3
}
