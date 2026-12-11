using System.Security.Cryptography;
using HomePlanner.Api.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Infrastructure.Data;

public static class DbInitializer
{
    public static async Task InitializeAsync(AppDbContext db, CancellationToken cancellationToken = default)
    {
        await db.Database.MigrateAsync(cancellationToken);

        // Enable WAL mode for safe concurrent reads/writes across household Wi-Fi devices.
        await db.Database.ExecuteSqlRawAsync("PRAGMA journal_mode=WAL;", cancellationToken);

        if (!await db.HouseholdSettings.AnyAsync(cancellationToken))
        {
            db.HouseholdSettings.Add(new HouseholdSettings
            {
                Id = 1,
                HouseholdName = "Our Home",
                IsPinEnabled = false,
                SigningSecret = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),
                UpdatedAtUtc = DateTimeOffset.UtcNow
            });
            await db.SaveChangesAsync(cancellationToken);
        }

        if (!await db.Categories.AnyAsync(cancellationToken))
        {
            db.Categories.AddRange(
                new Category { Name = "Home", ColorHex = "#0D9488", Icon = "home", SortOrder = 1 },
                new Category { Name = "Kitchen", ColorHex = "#EA580C", Icon = "utensils", SortOrder = 2 },
                new Category { Name = "Errands", ColorHex = "#2563EB", Icon = "shopping-bag", SortOrder = 3 },
                new Category { Name = "Bills", ColorHex = "#7C3AED", Icon = "receipt", SortOrder = 4 },
                new Category { Name = "Yard", ColorHex = "#16A34A", Icon = "trees", SortOrder = 5 }
            );
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
