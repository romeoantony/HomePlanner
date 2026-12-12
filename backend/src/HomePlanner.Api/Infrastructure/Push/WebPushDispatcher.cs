using System.Net;
using System.Text.Json;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using WebPush;

namespace HomePlanner.Api.Infrastructure.Push;

public sealed class WebPushDispatcher(
    IServiceScopeFactory scopeFactory,
    ILogger<WebPushDispatcher> logger)
{
    public async Task<(int Sent, int Failed)> BroadcastAsync(
        string title,
        string body,
        string url = "/",
        Guid? targetMemberId = null,
        CancellationToken cancellationToken = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var settings = await db.HouseholdSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken);
        if (settings is null ||
            string.IsNullOrWhiteSpace(settings.VapidPublicKey) ||
            string.IsNullOrWhiteSpace(settings.VapidPrivateKey))
        {
            return (0, 0);
        }

        var query = db.PushSubscriptions.AsQueryable();
        if (targetMemberId.HasValue)
            query = query.Where(s => s.MemberId == null || s.MemberId == targetMemberId.Value);

        var subs = await query.ToListAsync(cancellationToken);
        if (subs.Count == 0)
            return (0, 0);

        var payload = JsonSerializer.Serialize(new { title, body, url });
        var vapidDetails = new VapidDetails("mailto:homeplanner@localhost", settings.VapidPublicKey, settings.VapidPrivateKey);
        var client = new WebPushClient();

        var sent = 0;
        var failed = 0;
        var stale = new List<Domain.Entities.PushSubscriptionRecord>();

        foreach (var sub in subs)
        {
            try
            {
                var pushSub = new PushSubscription(sub.Endpoint, sub.P256dh, sub.Auth);
                await client.SendNotificationAsync(pushSub, payload, vapidDetails, cancellationToken);
                sent++;
            }
            catch (WebPushException ex) when (ex.StatusCode is HttpStatusCode.Gone or HttpStatusCode.NotFound)
            {
                stale.Add(sub);
                failed++;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Failed sending Web Push notification to {Endpoint}", sub.Endpoint);
                failed++;
            }
        }

        if (stale.Count > 0)
        {
            db.PushSubscriptions.RemoveRange(stale);
            await db.SaveChangesAsync(cancellationToken);
        }

        return (sent, failed);
    }
}

public sealed class NotificationSchedulerService(
    IServiceScopeFactory scopeFactory,
    WebPushDispatcher dispatcher,
    ILogger<NotificationSchedulerService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(60));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await CheckDueRemindersAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "Notification scheduler tick failed.");
            }
        }
    }

    private async Task CheckDueRemindersAsync(CancellationToken cancellationToken)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        if (!await db.PushSubscriptions.AnyAsync(cancellationToken))
            return;

        var nowLocal = DateTime.Now;
        var today = DateOnly.FromDateTime(nowLocal);
        var nowTime = TimeOnly.FromDateTime(nowLocal);
        var windowStart = nowTime.AddMinutes(-5);

        // 1. Due-time task reminders
        var dueTasks = await db.Tasks
            .Where(t =>
                !t.IsCompleted &&
                t.DueDate == today &&
                t.DueTime != null &&
                t.DueTime <= nowTime &&
                t.DueTime >= windowStart &&
                (t.LastNotifiedDate != today || t.LastNotifiedTime != t.DueTime))
            .ToListAsync(cancellationToken);

        foreach (var task in dueTasks)
        {
            await dispatcher.BroadcastAsync(
                "Task Reminder",
                task.Title,
                "/",
                task.AssignedMemberId,
                cancellationToken);

            task.LastNotifiedDate = today;
            task.LastNotifiedTime = task.DueTime;
        }

        if (dueTasks.Count > 0)
            await db.SaveChangesAsync(cancellationToken);

        // 2. Daily morning digest
        var settings = await db.HouseholdSettings.FirstOrDefaultAsync(cancellationToken);
        if (settings?.MorningDigestHour is { } digestHour &&
            nowLocal.Hour == digestHour &&
            settings.LastMorningDigestDate != today)
        {
            var todayTaskCount = await db.Tasks.CountAsync(
                t => !t.IsCompleted && t.DueDate != null && t.DueDate <= today,
                cancellationToken);
            var dueBillCount = await db.BillReminders.CountAsync(
                b => !b.IsArchived && b.NextDueDate <= today,
                cancellationToken);

            if (todayTaskCount > 0 || dueBillCount > 0)
            {
                var summary = $"Today: {todayTaskCount} task(s)" +
                              (dueBillCount > 0 ? $" · {dueBillCount} bill(s) due" : "");
                await dispatcher.BroadcastAsync(
                    $"{settings.HouseholdName} — Morning Summary",
                    summary,
                    "/",
                    null,
                    cancellationToken);
            }

            settings.LastMorningDigestDate = today;
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
