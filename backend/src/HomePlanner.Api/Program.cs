using System.Net;
using System.Text.Json.Serialization;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Auth;
using HomePlanner.Api.Infrastructure.Data;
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

builder.Services.AddCors(options =>
{
    options.AddPolicy("LanCors", policy =>
    {
        policy
            .SetIsOriginAllowed(IsAllowedLanOrigin)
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

app.UseCors("LanCors");
app.MapControllers();
app.MapHub<PlannerHub>("/hubs/planner");

app.Run();

static bool IsAllowedLanOrigin(string origin)
{
    if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
        return false;

    if (uri.Scheme is not ("http" or "https"))
        return false;

    var host = uri.Host;
    if (host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
        host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase) ||
        host.EndsWith(".local", StringComparison.OrdinalIgnoreCase))
    {
        return true;
    }

    if (!IPAddress.TryParse(host, out var ip) || ip.AddressFamily != System.Net.Sockets.AddressFamily.InterNetwork)
        return false;

    var bytes = ip.GetAddressBytes();
    return bytes[0] == 10
           || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31)
           || (bytes[0] == 192 && bytes[1] == 168);
}

public partial class Program;
