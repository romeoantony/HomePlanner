using System.Security.Cryptography.X509Certificates;

var builder = WebApplication.CreateBuilder(args);

var listenPort = builder.Configuration.GetValue("Proxy:ListenPort", 8443);
var rawCertPath = builder.Configuration["Proxy:CertPath"] ?? "../../../certs/homeplanner.pem";
var rawKeyPath = builder.Configuration["Proxy:KeyPath"] ?? "../../../certs/homeplanner-key.pem";

var certPath = Path.GetFullPath(rawCertPath, builder.Environment.ContentRootPath);
var keyPath = Path.GetFullPath(rawKeyPath, builder.Environment.ContentRootPath);

if (!File.Exists(certPath) || !File.Exists(keyPath))
{
    Console.Error.WriteLine($"TLS certificate not found at '{certPath}' / '{keyPath}'.");
    Console.Error.WriteLine("Run '.\\scripts\\setup-https-certs.ps1' first to generate mkcert certificates.");
    Environment.ExitCode = 1;
    return;
}

using var pemCert = X509Certificate2.CreateFromPemFile(certPath, keyPath);
// Re-wrap PEM key in PKCS12 so Windows SChannel handles TLS handshakes reliably.
var serverCert = X509CertificateLoader.LoadPkcs12(pemCert.Export(X509ContentType.Pkcs12), null);

builder.WebHost.ConfigureKestrel(options =>
{
    options.ListenAnyIP(listenPort, listenOptions =>
    {
        listenOptions.UseHttps(serverCert);
    });
});

builder.Services
    .AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));

var app = builder.Build();
app.MapReverseProxy();
app.Run();

public partial class ProxyProgram;
