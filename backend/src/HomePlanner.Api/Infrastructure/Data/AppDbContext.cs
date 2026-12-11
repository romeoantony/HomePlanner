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
