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
}
