using System.Globalization;
using System.Text.RegularExpressions;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Domain.Services;

public static partial class ShoppingMergeHelper
{
    public sealed record UpsertResult(ShoppingItem Item, bool WasUpdated);

    [GeneratedRegex(@"^\s*(\d+(?:\.\d+)?)\s*(.*)$", RegexOptions.Compiled)]
    private static partial Regex LeadingNumberRegex();

    public static async Task<UpsertResult> AddOrMergeUncheckedAsync(
        AppDbContext db,
        string name,
        string? quantity,
        string? aisleOrCategory,
        Guid? addedByMemberId,
        CancellationToken cancellationToken = default)
    {
        var trimmedName = name.Trim();
        var normalizedLower = trimmedName.ToLowerInvariant();
        var cleanQty = string.IsNullOrWhiteSpace(quantity) ? null : quantity.Trim();
        var cleanAisle = string.IsNullOrWhiteSpace(aisleOrCategory) ? "Groceries" : aisleOrCategory.Trim();

        // Check tracked local entities first (handles duplicates within the same batch), then DB.
        var existing = db.ShoppingItems.Local.FirstOrDefault(x =>
                           !x.IsChecked && x.Name.Trim().ToLowerInvariant() == normalizedLower)
                       ?? await db.ShoppingItems
                           .Include(x => x.AddedByMember)
                           .FirstOrDefaultAsync(
                               x => !x.IsChecked && x.Name.ToLower() == normalizedLower,
                               cancellationToken);

        if (existing is not null)
        {
            existing.Quantity = MergeQuantities(existing.Quantity, cleanQty);
            if (!string.IsNullOrWhiteSpace(aisleOrCategory) && existing.AisleOrCategory == "Groceries")
                existing.AisleOrCategory = cleanAisle;

            return new UpsertResult(existing, WasUpdated: true);
        }

        var created = new ShoppingItem
        {
            Name = trimmedName,
            Quantity = cleanQty,
            AisleOrCategory = cleanAisle,
            AddedByMemberId = addedByMemberId,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        db.ShoppingItems.Add(created);
        return new UpsertResult(created, WasUpdated: false);
    }

    public static string? MergeQuantities(string? existingQty, string? incomingQty)
    {
        if (string.IsNullOrWhiteSpace(incomingQty))
            return string.IsNullOrWhiteSpace(existingQty) ? null : existingQty.Trim();

        var incoming = incomingQty.Trim();
        if (string.IsNullOrWhiteSpace(existingQty))
            return incoming;

        var existing = existingQty.Trim();

        var m1 = LeadingNumberRegex().Match(existing);
        var m2 = LeadingNumberRegex().Match(incoming);
        if (m1.Success && m2.Success)
        {
            var unit1 = m1.Groups[2].Value.Trim();
            var unit2 = m2.Groups[2].Value.Trim();
            if (string.Equals(unit1, unit2, StringComparison.OrdinalIgnoreCase) &&
                decimal.TryParse(m1.Groups[1].Value, NumberStyles.Number, CultureInfo.InvariantCulture, out var n1) &&
                decimal.TryParse(m2.Groups[1].Value, NumberStyles.Number, CultureInfo.InvariantCulture, out var n2))
            {
                var sum = (n1 + n2).ToString("0.##", CultureInfo.InvariantCulture);
                return string.IsNullOrEmpty(unit1) ? sum : $"{sum} {unit1}";
            }
        }

        if (string.Equals(existing, incoming, StringComparison.OrdinalIgnoreCase))
            return existing;

        return $"{existing} + {incoming}";
    }
}
