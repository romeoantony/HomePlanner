using System.Net;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json.Serialization;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Auth;
using HomePlanner.Api.Infrastructure.Data;
using HomePlanner.Api.Infrastructure.Push;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting.WindowsServices;

var isWindowsService = WindowsServiceHelpers.IsWindowsService();
var standaloneFlag = args.Any(a => a.Equals("--standalone", StringComparison.OrdinalIgnoreCase));
var noHttpsFlag = args.Any(a => a.Equals("--no-https", StringComparison.OrdinalIgnoreCase));
var isStandalone = standaloneFlag || isWindowsService;
var filteredArgs = args
    .Where(a => !a.Equals("--standalone", StringComparison.OrdinalIgnoreCase)
             && !a.Equals("--no-https", StringComparison.OrdinalIgnoreCase))
    .ToArray();

var hasExplicitContentRoot = filteredArgs.Any(a =>
    a.Equals("--contentRoot", StringComparison.OrdinalIgnoreCase) ||
    a.StartsWith("--contentRoot=", StringComparison.OrdinalIgnoreCase));

string? fallbackContentRoot = null;
if (isWindowsService && !hasExplicitContentRoot)
{
    fallbackContentRoot = ResolveApiProjectRoot(AppContext.BaseDirectory) ?? AppContext.BaseDirectory;
    Directory.SetCurrentDirectory(fallbackContentRoot);
}

var builder = fallbackContentRoot is not null
    ? WebApplication.CreateBuilder(new WebApplicationOptions
    {
        Args = filteredArgs,
        ContentRootPath = fallbackContentRoot,
    })
    : WebApplication.CreateBuilder(filteredArgs);

builder.Services.AddWindowsService(options =>
{
    options.ServiceName = "HomePlanner";
});

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
                       ?? "Data Source=homeplanner.db";
connectionString = ResolveRelativeSqlitePath(connectionString, builder.Environment.ContentRootPath);

if (isStandalone)
{
    var certPath = noHttpsFlag ? null : ResolveRepoCandidate(builder.Environment.ContentRootPath, File.Exists, "certs", "homeplanner.pem");
    var keyPath = noHttpsFlag ? null : ResolveRepoCandidate(builder.Environment.ContentRootPath, File.Exists, "certs", "homeplanner-key.pem");
    var apiPort = builder.Configuration.GetValue("Standalone:ApiPort", 5000);
    var httpPort = builder.Configuration.GetValue("Standalone:HttpPort", 5173);
    var httpsPort = builder.Configuration.GetValue("Proxy:ListenPort", 8443);

    X509Certificate2? httpsCert = null;
    if (certPath is not null && keyPath is not null)
    {
        using var pemCert = X509Certificate2.CreateFromPemFile(certPath, keyPath);
        httpsCert = X509CertificateLoader.LoadPkcs12(pemCert.Export(X509ContentType.Pkcs12), null);
    }

    builder.WebHost.ConfigureKestrel(options =>
    {
        options.ListenAnyIP(apiPort);
        options.ListenAnyIP(httpPort);
        if (httpsCert is not null)
        {
            options.ListenAnyIP(httpsPort, listenOptions =>
            {
                listenOptions.UseHttps(httpsCert);
            });
        }
    });
}

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(connectionString));

builder.Services.AddSingleton<PinAuthService>();
builder.Services.AddSingleton<WebPushDispatcher>();
builder.Services.AddHostedService<NotificationSchedulerService>();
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

string? webDistDir = null;
if (isStandalone)
{
    webDistDir = ResolveRepoCandidate(app.Environment.ContentRootPath, Directory.Exists, "web", "dist");
    if (webDistDir is not null)
    {
        var webFileProvider = new PhysicalFileProvider(webDistDir);
        app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = webFileProvider });
        app.UseStaticFiles(new StaticFileOptions { FileProvider = webFileProvider });
    }
}

app.MapControllers();
app.MapHub<PlannerHub>("/hubs/planner");

if (webDistDir is not null)
{
    var indexHtmlPath = Path.Combine(webDistDir, "index.html");
    app.MapFallback(async context =>
    {
        if (context.Request.Path.StartsWithSegments("/api") ||
            context.Request.Path.StartsWithSegments("/hubs"))
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.SendFileAsync(indexHtmlPath);
    });
}

app.Run();

static string ResolveRelativeSqlitePath(string connectionString, string contentRootPath)
{
    var sqliteBuilder = new SqliteConnectionStringBuilder(connectionString);
    if (!string.IsNullOrWhiteSpace(sqliteBuilder.DataSource) &&
        !sqliteBuilder.DataSource.Equals(":memory:", StringComparison.OrdinalIgnoreCase) &&
        !sqliteBuilder.DataSource.StartsWith("file:", StringComparison.OrdinalIgnoreCase) &&
        !Path.IsPathRooted(sqliteBuilder.DataSource))
    {
        sqliteBuilder.DataSource = Path.GetFullPath(sqliteBuilder.DataSource, contentRootPath);
        return sqliteBuilder.ToString();
    }

    return connectionString;
}

static string? ResolveApiProjectRoot(string baseDir)
{
    var current = new DirectoryInfo(baseDir);
    while (current is not null)
    {
        if (File.Exists(Path.Combine(current.FullName, "HomePlanner.Api.csproj")))
        {
            return current.FullName;
        }

        current = current.Parent;
    }

    return null;
}

static string? ResolveRepoCandidate(string contentRootPath, Func<string, bool> exists, params string[] segments)
{
    var candidates = new[]
    {
        Path.Combine([contentRootPath, "..", "..", "..", .. segments]),
        Path.Combine([contentRootPath, .. segments]),
        Path.Combine([Directory.GetCurrentDirectory(), .. segments]),
    };

    return candidates.Select(Path.GetFullPath).FirstOrDefault(exists);
}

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
