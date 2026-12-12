using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Infrastructure.Data;
using HomePlanner.Api.Infrastructure.Push;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class PushController(AppDbContext db, WebPushDispatcher dispatcher) : ControllerBase
{
    [HttpGet("status")]
    public async Task<ActionResult<PushStatusDto>> GetStatus(CancellationToken cancellationToken)
    {
        var settings = await db.HouseholdSettings.AsNoTracking().FirstAsync(cancellationToken);
        var count = await db.PushSubscriptions.CountAsync(cancellationToken);
        return Ok(new PushStatusDto(
            settings.VapidPublicKey ?? string.Empty,
            count,
            settings.MorningDigestHour));
    }

    [HttpPost("subscribe")]
    public async Task<IActionResult> Subscribe(
        [FromBody] PushSubscribeRequest request,
        CancellationToken cancellationToken)
    {
        var existing = await db.PushSubscriptions
            .FirstOrDefaultAsync(s => s.Endpoint == request.Endpoint, cancellationToken);

        if (existing is null)
        {
            db.PushSubscriptions.Add(new PushSubscriptionRecord
            {
                Endpoint = request.Endpoint,
                P256dh = request.P256dh,
                Auth = request.Auth,
                MemberId = request.MemberId,
                UserAgent = Request.Headers.UserAgent.ToString().Length > 200
                    ? Request.Headers.UserAgent.ToString()[..200]
                    : Request.Headers.UserAgent.ToString()
            });
        }
        else
        {
            existing.P256dh = request.P256dh;
            existing.Auth = request.Auth;
            existing.MemberId = request.MemberId;
        }

        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("unsubscribe")]
    public async Task<IActionResult> Unsubscribe(
        [FromBody] PushUnsubscribeRequest request,
        CancellationToken cancellationToken)
    {
        var existing = await db.PushSubscriptions
            .FirstOrDefaultAsync(s => s.Endpoint == request.Endpoint, cancellationToken);
        if (existing is not null)
        {
            db.PushSubscriptions.Remove(existing);
            await db.SaveChangesAsync(cancellationToken);
        }

        return NoContent();
    }

    [HttpPut("settings")]
    public async Task<ActionResult<PushStatusDto>> UpdateSettings(
        [FromBody] PushSettingsRequest request,
        CancellationToken cancellationToken)
    {
        var settings = await db.HouseholdSettings.FirstAsync(cancellationToken);
        settings.MorningDigestHour = request.MorningDigestHour;
        settings.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(cancellationToken);

        var count = await db.PushSubscriptions.CountAsync(cancellationToken);
        return Ok(new PushStatusDto(
            settings.VapidPublicKey ?? string.Empty,
            count,
            settings.MorningDigestHour));
    }

    [HttpPost("test")]
    public async Task<IActionResult> SendTest(CancellationToken cancellationToken)
    {
        var (sent, failed) = await dispatcher.BroadcastAsync(
            "Home Planner Test",
            "Push notifications are working on this device!",
            "/",
            null,
            cancellationToken);

        return Ok(new { sent, failed });
    }
}
