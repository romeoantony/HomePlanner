using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Infrastructure.Auth;

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class AllowWhenLockedAttribute : Attribute;

public sealed class HouseholdPinAuthFilter(AppDbContext db, PinAuthService pinAuth) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var allowWhenLocked = context.ActionDescriptor.EndpointMetadata
            .OfType<AllowWhenLockedAttribute>()
            .Any();

        if (allowWhenLocked)
        {
            await next();
            return;
        }

        var settings = await db.HouseholdSettings.AsNoTracking().FirstOrDefaultAsync();
        if (settings is null || !settings.IsPinEnabled)
        {
            await next();
            return;
        }

        var token = ExtractBearerToken(context.HttpContext.Request.Headers.Authorization);
        if (!pinAuth.ValidateToken(token, settings))
        {
            context.Result = new UnauthorizedObjectResult(new { error = "Household PIN required." });
            return;
        }

        await next();
    }

    public static string? ExtractBearerToken(string? authorizationHeader)
    {
        if (string.IsNullOrWhiteSpace(authorizationHeader))
            return null;

        const string prefix = "Bearer ";
        return authorizationHeader.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)
            ? authorizationHeader[prefix.Length..].Trim()
            : null;
    }
}

public sealed class PlannerHubPinFilter(IServiceScopeFactory scopeFactory, PinAuthService pinAuth) : IHubFilter
{
    public async ValueTask OnConnectedAsync(HubLifetimeContext context, Func<HubLifetimeContext, ValueTask> next)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var settings = await db.HouseholdSettings.AsNoTracking().FirstOrDefaultAsync();

        if (settings is { IsPinEnabled: true })
        {
            var httpContext = context.Context.GetHttpContext();
            var token = httpContext?.Request.Query["access_token"].FirstOrDefault()
                        ?? HouseholdPinAuthFilter.ExtractBearerToken(httpContext?.Request.Headers.Authorization);

            if (!pinAuth.ValidateToken(token, settings))
                throw new HubException("Unauthorized: Household PIN required.");
        }

        await next(context);
    }
}
