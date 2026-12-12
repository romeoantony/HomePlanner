using System.Globalization;
using HomePlanner.Api.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace HomePlanner.Api.Infrastructure.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<HouseholdSettings> HouseholdSettings => Set<HouseholdSettings>();
    public DbSet<HouseholdMember> Members => Set<HouseholdMember>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();
    public DbSet<TaskCompletion> TaskCompletions => Set<TaskCompletion>();
    public DbSet<ShoppingItem> ShoppingItems => Set<ShoppingItem>();
    public DbSet<HomeNote> HomeNotes => Set<HomeNote>();
    public DbSet<BillReminder> BillReminders => Set<BillReminder>();
    public DbSet<BillPayment> BillPayments => Set<BillPayment>();
    public DbSet<TaskSubtask> TaskSubtasks => Set<TaskSubtask>();
    public DbSet<PushSubscriptionRecord> PushSubscriptions => Set<PushSubscriptionRecord>();
    public DbSet<MealPlanEntry> MealPlans => Set<MealPlanEntry>();
    public DbSet<InventoryItem> InventoryItems => Set<InventoryItem>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Store DateTimeOffset as normalized UTC ISO-8601 strings so SQLite sorting and filtering work reliably.
        configurationBuilder
            .Properties<DateTimeOffset>()
            .HaveConversion<UtcDateTimeOffsetStringConverter>();

        configurationBuilder
            .Properties<DateTimeOffset?>()
            .HaveConversion<NullableUtcDateTimeOffsetStringConverter>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<HouseholdSettings>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.HouseholdName).HasMaxLength(80).IsRequired();
            entity.Property(x => x.PinHash).HasMaxLength(256);
            entity.Property(x => x.PinSalt).HasMaxLength(128);
            entity.Property(x => x.SigningSecret).HasMaxLength(256).IsRequired();
        });

        modelBuilder.Entity<HouseholdMember>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(60).IsRequired();
            entity.Property(x => x.ColorHex).HasMaxLength(16).IsRequired();
            entity.Property(x => x.AvatarEmoji).HasMaxLength(16).IsRequired();
            entity.HasIndex(x => x.SortOrder);
        });

        modelBuilder.Entity<Category>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(60).IsRequired();
            entity.Property(x => x.ColorHex).HasMaxLength(16).IsRequired();
            entity.Property(x => x.Icon).HasMaxLength(40).IsRequired();
            entity.HasIndex(x => x.SortOrder);
        });

        modelBuilder.Entity<TaskItem>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(2000);
            entity.Property(x => x.RecurrenceDaysCsv).HasMaxLength(64);
            entity.HasIndex(x => new { x.IsCompleted, x.DueDate });
            entity.HasIndex(x => x.AssignedMemberId);
            entity.HasIndex(x => x.CategoryId);

            entity.HasOne(x => x.AssignedMember)
                .WithMany(m => m.AssignedTasks)
                .HasForeignKey(x => x.AssignedMemberId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasOne(x => x.Category)
                .WithMany(c => c.Tasks)
                .HasForeignKey(x => x.CategoryId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<TaskCompletion>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Notes).HasMaxLength(500);
            entity.HasIndex(x => new { x.TaskItemId, x.CompletedAtUtc });
            entity.HasIndex(x => x.CompletedDate);

            entity.HasOne(x => x.TaskItem)
                .WithMany(t => t.Completions)
                .HasForeignKey(x => x.TaskItemId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(x => x.CompletedByMember)
                .WithMany(m => m.Completions)
                .HasForeignKey(x => x.CompletedByMemberId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ShoppingItem>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Quantity).HasMaxLength(40);
            entity.Property(x => x.AisleOrCategory).HasMaxLength(40).IsRequired();
            entity.HasIndex(x => new { x.IsChecked, x.AisleOrCategory });

            entity.HasOne(x => x.AddedByMember)
                .WithMany()
                .HasForeignKey(x => x.AddedByMemberId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<HomeNote>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Title).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Content).HasMaxLength(4000).IsRequired();
            entity.Property(x => x.BookmarkUrl).HasMaxLength(500);
            entity.Property(x => x.Tag).HasMaxLength(40);
            entity.HasIndex(x => new { x.IsPinned, x.UpdatedAtUtc });

            entity.HasOne(x => x.UpdatedByMember)
                .WithMany()
                .HasForeignKey(x => x.UpdatedByMemberId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<BillReminder>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Title).HasMaxLength(120).IsRequired();
            entity.Property(x => x.VendorOrNotes).HasMaxLength(500);
            entity.Property(x => x.Amount).HasPrecision(18, 2);
            entity.Property(x => x.CurrencySymbol).HasMaxLength(8).IsRequired();
            entity.HasIndex(x => new { x.IsArchived, x.NextDueDate });

            entity.HasOne(x => x.AssignedMember)
                .WithMany()
                .HasForeignKey(x => x.AssignedMemberId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<BillPayment>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PaidAmount).HasPrecision(18, 2);
            entity.Property(x => x.Notes).HasMaxLength(300);
            entity.HasIndex(x => new { x.BillReminderId, x.PaidAtUtc });

            entity.HasOne(x => x.BillReminder)
                .WithMany(b => b.Payments)
                .HasForeignKey(x => x.BillReminderId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(x => x.PaidByMember)
                .WithMany()
                .HasForeignKey(x => x.PaidByMemberId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<TaskSubtask>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Title).HasMaxLength(160).IsRequired();
            entity.HasIndex(x => new { x.TaskItemId, x.SortOrder });

            entity.HasOne(x => x.TaskItem)
                .WithMany(t => t.Subtasks)
                .HasForeignKey(x => x.TaskItemId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PushSubscriptionRecord>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Endpoint).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.P256dh).HasMaxLength(256).IsRequired();
            entity.Property(x => x.Auth).HasMaxLength(256).IsRequired();
            entity.Property(x => x.UserAgent).HasMaxLength(200);
            entity.HasIndex(x => x.Endpoint).IsUnique();

            entity.HasOne(x => x.Member)
                .WithMany()
                .HasForeignKey(x => x.MemberId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<MealPlanEntry>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Title).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Notes).HasMaxLength(500);
            entity.Property(x => x.IngredientsJson).HasMaxLength(4000);
            entity.HasIndex(x => new { x.Date, x.MealSlot }).IsUnique();

            entity.HasOne(x => x.AssignedMember)
                .WithMany()
                .HasForeignKey(x => x.AssignedMemberId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<InventoryItem>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(120).IsRequired();
            entity.Property(x => x.RoomOrLocation).HasMaxLength(60).IsRequired();
            entity.Property(x => x.BrandModel).HasMaxLength(120);
            entity.Property(x => x.SerialNumber).HasMaxLength(120);
            entity.Property(x => x.Notes).HasMaxLength(1000);
            entity.HasIndex(x => new { x.RoomOrLocation, x.Name });
        });
    }

    private sealed class UtcDateTimeOffsetStringConverter()
        : ValueConverter<DateTimeOffset, string>(
            v => v.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture),
            v => DateTimeOffset.Parse(v, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind));

    private sealed class NullableUtcDateTimeOffsetStringConverter()
        : ValueConverter<DateTimeOffset?, string?>(
            v => v.HasValue ? v.Value.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture) : null,
            v => v == null ? null : DateTimeOffset.Parse(v, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind));
}
