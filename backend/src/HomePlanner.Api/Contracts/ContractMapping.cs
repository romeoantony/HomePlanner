using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Domain.Services;

namespace HomePlanner.Api.Contracts;

public static class ContractMapping
{
    public static MemberDto ToDto(this HouseholdMember member) =>
        new(
            member.Id,
            member.Name,
            member.ColorHex,
            member.AvatarEmoji,
            member.SortOrder,
            member.IsArchived);

    public static CategoryDto ToDto(this Category category) =>
        new(
            category.Id,
            category.Name,
            category.ColorHex,
            category.Icon,
            category.SortOrder);

    public static TaskDto ToDto(this TaskItem task) =>
        new(
            task.Id,
            task.Title,
            task.Notes,
            task.DueDate,
            task.DueTime,
            task.TimeOfDay,
            task.Priority,
            task.RecurrenceMode,
            task.RecurrenceFrequency,
            task.RecurrenceInterval,
            RecurrenceCalculator.ParseDaysCsv(task.RecurrenceDaysCsv).Select(d => (int)d).ToList(),
            task.RecurrenceDayOfMonth,
            task.IsCompleted,
            task.CompletedAtUtc,
            task.AssignedMemberId,
            task.AssignedMember?.Name,
            task.AssignedMember?.ColorHex,
            task.AssignedMember?.AvatarEmoji,
            task.CategoryId,
            task.Category?.Name,
            task.Category?.ColorHex,
            task.Category?.Icon,
            task.CreatedAtUtc,
            task.UpdatedAtUtc);

    public static ShoppingItemDto ToDto(this ShoppingItem item) =>
        new(
            item.Id,
            item.Name,
            item.Quantity,
            item.AisleOrCategory,
            item.IsChecked,
            item.AddedByMemberId,
            item.AddedByMember?.Name,
            item.AddedByMember?.AvatarEmoji,
            item.CheckedAtUtc,
            item.CreatedAtUtc);

    public static HomeNoteDto ToDto(this HomeNote note) =>
        new(
            note.Id,
            note.Title,
            note.Content,
            note.BookmarkUrl,
            note.Tag,
            note.IsPinned,
            note.UpdatedByMemberId,
            note.UpdatedByMember?.Name,
            note.UpdatedByMember?.AvatarEmoji,
            note.CreatedAtUtc,
            note.UpdatedAtUtc);

    public static BillReminderDto ToDto(this BillReminder bill) =>
        new(
            bill.Id,
            bill.Title,
            bill.VendorOrNotes,
            bill.Amount,
            bill.CurrencySymbol,
            bill.Frequency,
            bill.Interval,
            bill.NextDueDate,
            bill.AutoPay,
            bill.IsArchived,
            bill.AssignedMemberId,
            bill.AssignedMember?.Name,
            bill.AssignedMember?.AvatarEmoji,
            bill.CreatedAtUtc,
            bill.UpdatedAtUtc);

    public static BillPaymentDto ToDto(this BillPayment payment) =>
        new(
            payment.Id,
            payment.BillReminderId,
            payment.BillReminder.Title,
            payment.BillReminder.CurrencySymbol,
            payment.PaidAmount,
            payment.DueDateForCycle,
            payment.PaidDate,
            payment.PaidAtUtc,
            payment.PaidByMemberId,
            payment.PaidByMember?.Name,
            payment.PaidByMember?.AvatarEmoji,
            payment.Notes);
}
