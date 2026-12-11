using HomePlanner.Api.Contracts;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Auth;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class AuthController(
    AppDbContext db,
    PinAuthService pinAuth,
    PlannerSyncNotifier notifier) : ControllerBase
{
    [AllowWhenLocked]
    [HttpGet("status")]
    public async Task<ActionResult<AuthStatusDto>> GetStatus(CancellationToken cancellationToken)
    {
        var settings = await db.HouseholdSettings.AsNoTracking().FirstAsync(cancellationToken);
        var token = HouseholdPinAuthFilter.ExtractBearerToken(Request.Headers.Authorization);
        var isUnlocked = !settings.IsPinEnabled || pinAuth.ValidateToken(token, settings);

        return Ok(new AuthStatusDto(settings.HouseholdName, settings.IsPinEnabled, isUnlocked));
    }

    [AllowWhenLocked]
    [HttpPost("unlock")]
    public async Task<ActionResult<UnlockResponseDto>> Unlock(
        [FromBody] UnlockRequest request,
        CancellationToken cancellationToken)
    {
        var settings = await db.HouseholdSettings.AsNoTracking().FirstAsync(cancellationToken);
        if (!settings.IsPinEnabled)
        {
            return Ok(new UnlockResponseDto(
                string.Empty,
                new AuthStatusDto(settings.HouseholdName, false, true)));
        }

        if (!pinAuth.VerifyPin(request.Pin.Trim(), settings))
            return Unauthorized(new { error = "Incorrect PIN." });

        var token = pinAuth.IssueToken(settings);
        return Ok(new UnlockResponseDto(
            token,
            new AuthStatusDto(settings.HouseholdName, true, true)));
    }

    [HttpPut("settings")]
    public async Task<ActionResult<UnlockResponseDto>> UpdateSettings(
        [FromBody] UpdateHouseholdSettingsRequest request,
        CancellationToken cancellationToken)
    {
        var settings = await db.HouseholdSettings.FirstAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(request.HouseholdName))
            settings.HouseholdName = request.HouseholdName.Trim();

        if (request.EnablePin is true)
        {
            var isEnablingNewPin = !settings.IsPinEnabled;
            var isChangingPin = settings.IsPinEnabled && !string.IsNullOrWhiteSpace(request.NewPin);

            if (isChangingPin && !string.IsNullOrWhiteSpace(settings.PinHash))
            {
                if (string.IsNullOrWhiteSpace(request.CurrentPin) || !pinAuth.VerifyPin(request.CurrentPin.Trim(), settings))
                    return BadRequest(new { error = "Current PIN is required to change the PIN." });
            }

            if (isEnablingNewPin || isChangingPin)
            {
                if (string.IsNullOrWhiteSpace(request.NewPin) || request.NewPin.Trim().Length < 4)
                    return BadRequest(new { error = "New PIN must be at least 4 characters." });

                var (hash, salt) = pinAuth.HashPin(request.NewPin.Trim());
                settings.PinHash = hash;
                settings.PinSalt = salt;
                settings.IsPinEnabled = true;
                settings.SigningSecret = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
            }
        }
        else if (request.EnablePin is false)
        {
            if (settings.IsPinEnabled)
            {
                if (string.IsNullOrWhiteSpace(request.CurrentPin) || !pinAuth.VerifyPin(request.CurrentPin.Trim(), settings))
                    return BadRequest(new { error = "Current PIN is required to disable the PIN lock." });
            }

            settings.IsPinEnabled = false;
            settings.PinHash = null;
            settings.PinSalt = null;
            settings.SigningSecret = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        }

        settings.UpdatedAtUtc = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifySettingsChangedAsync(cancellationToken);

        var token = settings.IsPinEnabled ? pinAuth.IssueToken(settings) : string.Empty;
        return Ok(new UnlockResponseDto(
            token,
            new AuthStatusDto(settings.HouseholdName, settings.IsPinEnabled, true)));
    }
}
