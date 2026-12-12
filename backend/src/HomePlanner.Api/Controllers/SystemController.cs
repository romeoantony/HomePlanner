using System.Net.NetworkInformation;
using System.Net.Sockets;
using HomePlanner.Api.Contracts;
using HomePlanner.Api.Infrastructure.Auth;
using Microsoft.AspNetCore.Mvc;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class SystemController(IWebHostEnvironment env) : ControllerBase
{
    [HttpGet("lan-info")]
    public ActionResult<LanInfoDto> GetLanInfo()
    {
        var lanIp = ResolvePrimaryLanIp();
        var rootCaPath = ResolveRepoFile("certs", "rootCA.crt");
        var serverCertPath = ResolveRepoFile("certs", "homeplanner.pem");
        var hasHttpsCert = serverCertPath is not null;
        var hasRootCa = rootCaPath is not null;

        var host = lanIp ?? "localhost";
        var httpUrl = $"http://{host}:5173";
        var httpsUrl = hasHttpsCert ? $"https://{host}:8443" : null;
        var recommendedUrl = httpsUrl ?? httpUrl;
        var rootCaUrl = hasRootCa ? $"http://{host}:5000/api/system/root-ca" : null;

        return Ok(new LanInfoDto(lanIp, recommendedUrl, httpUrl, httpsUrl, hasRootCa, rootCaUrl));
    }

    [AllowWhenLocked]
    [HttpGet("root-ca")]
    public IActionResult DownloadRootCa()
    {
        var rootCaPath = ResolveRepoFile("certs", "rootCA.crt");
        if (rootCaPath is null)
            return NotFound(new { error = "rootCA.crt has not been generated yet. Run setup-https-certs.ps1." });

        var bytes = System.IO.File.ReadAllBytes(rootCaPath);
        return File(bytes, "application/x-x509-ca-cert", "homeplanner-rootCA.crt");
    }

    private string? ResolveRepoFile(params string[] segments)
    {
        var candidates = new[]
        {
            Path.Combine(new[] { env.ContentRootPath, "..", "..", ".." }.Concat(segments).ToArray()),
            Path.Combine(new[] { env.ContentRootPath }.Concat(segments).ToArray()),
            Path.Combine(new[] { Directory.GetCurrentDirectory() }.Concat(segments).ToArray()),
        };

        return candidates.Select(Path.GetFullPath).FirstOrDefault(System.IO.File.Exists);
    }

    private static string? ResolvePrimaryLanIp()
    {
        try
        {
            var interfaces = NetworkInterface.GetAllNetworkInterfaces()
                .Where(n =>
                    n.OperationalStatus == OperationalStatus.Up &&
                    n.NetworkInterfaceType is not NetworkInterfaceType.Loopback and not NetworkInterfaceType.Tunnel &&
                    !n.Description.Contains("VirtualBox", StringComparison.OrdinalIgnoreCase) &&
                    !n.Description.Contains("VMware", StringComparison.OrdinalIgnoreCase) &&
                    !n.Description.Contains("Hyper-V", StringComparison.OrdinalIgnoreCase))
                .ToList();

            foreach (var iface in interfaces)
            {
                var props = iface.GetIPProperties();
                if (props.GatewayAddresses.Count == 0)
                    continue;

                var ip = props.UnicastAddresses
                    .FirstOrDefault(a =>
                        a.Address.AddressFamily == AddressFamily.InterNetwork &&
                        !System.Net.IPAddress.IsLoopback(a.Address) &&
                        !a.Address.ToString().StartsWith("169.254.", StringComparison.Ordinal));

                if (ip is not null)
                    return ip.Address.ToString();
            }

            foreach (var iface in interfaces)
            {
                var ip = iface.GetIPProperties().UnicastAddresses
                    .FirstOrDefault(a =>
                        a.Address.AddressFamily == AddressFamily.InterNetwork &&
                        !System.Net.IPAddress.IsLoopback(a.Address) &&
                        !a.Address.ToString().StartsWith("169.254.", StringComparison.Ordinal));

                if (ip is not null)
                    return ip.Address.ToString();
            }
        }
        catch
        {
            // Ignore network interface enumeration issues in restricted environments
        }

        return null;
    }
}
