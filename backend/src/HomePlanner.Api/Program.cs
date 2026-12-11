using System.Net;
using System.Text.Json.Serialization;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Auth;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
                       ?? "Data Source=homeplanner.db";

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(connectionString));

builder.Services.AddSingleton<PinAuthService>();
builder.Services.AddScoped<PlannerSyncNotifier>();

builder.Services.AddControllers(options =>
{
    options.Filters.Add<HouseholdPinAuthFilter>();
}).AddJsonOptions(options =>
{
    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddSignalR(options =>
{
    options.AddFilter<PlannerHubPinFilter>();
});

var configuredOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>()?
    .Where(o => !string.IsNullOrWhiteSpace(o))
    .Select(o => o.Trim().TrimEnd('/'))
    .ToHashSet(StringComparer.OrdinalIgnoreCase) ?? [];

builder.Services.AddCors(options =>
{
    options.AddPolicy("LanCors", policy =>
    {
        policy
            .SetIsOriginAllowed(origin => IsAllowedLanOrigin(origin, configuredOrigins))
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials();
    });
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await DbInitializer.InitializeAsync(db);
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseForwardedHeaders(new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
});
app.UseCors("LanCors");
app.MapControllers();
app.MapHub<PlannerHub>("/hubs/planner");

app.Run();

static bool IsAllowedLanOrigin(string origin, IReadOnlySet<string> configuredOrigins)
{
    if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
        return false;

    if (uri.Scheme is not ("http" or "https"))
        return false;

    var normalizedOrigin = origin.TrimEnd('/');
    if (configuredOrigins.Contains(normalizedOrigin))
        return true;

    var host = uri.Host.Trim('[', ']');
    if (host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith(".local", StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith(".lan", StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith(".home", StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith(".arpa", StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith(".internal", StringComparison.OrdinalIgnoreCase))
    {
        return true;
    }

    if (IPAddress.TryParse(host, out var ip))
    {
        if (IPAddress.IsLoopback(ip))
            return true;

        if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetworkV6)
        {
            var v6 = ip.GetAddressBytes();
            var isUniqueLocal = (v6[0] & 0xFE) == 0xFC;
            return ip.IsIPv6LinkLocal || isUniqueLocal;
        }

        if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
        {
            var bytes = ip.GetAddressBytes();
            return bytes[0] == 10
                   || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31)
                   || (bytes[0] == 192 && bytes[1] == 168);
        }

        return false;
    }

    // Allow single-label LAN hostnames (e.g. http://homeplanner:5173 or http://desktop-pc:5173)
    return !host.Contains('.');
}

public partial class Program;
