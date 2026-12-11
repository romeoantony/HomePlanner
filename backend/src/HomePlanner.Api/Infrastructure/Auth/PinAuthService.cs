using System.Security.Cryptography;
using System.Text;
using HomePlanner.Api.Domain.Entities;

namespace HomePlanner.Api.Infrastructure.Auth;

public sealed class PinAuthService
{
    private const int Pbkdf2Iterations = 100_000;
    private static readonly TimeSpan TokenLifetime = TimeSpan.FromDays(30);

    public (string Hash, string Salt) HashPin(string pin)
    {
        var saltBytes = RandomNumberGenerator.GetBytes(16);
        var hashBytes = Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(pin),
            saltBytes,
            Pbkdf2Iterations,
            HashAlgorithmName.SHA256,
            32);

        return (Convert.ToBase64String(hashBytes), Convert.ToBase64String(saltBytes));
    }

    public bool VerifyPin(string pin, HouseholdSettings settings)
    {
        if (string.IsNullOrEmpty(settings.PinHash) || string.IsNullOrEmpty(settings.PinSalt))
            return false;

        byte[] saltBytes;
        byte[] expectedBytes;
        try
        {
            saltBytes = Convert.FromBase64String(settings.PinSalt);
            expectedBytes = Convert.FromBase64String(settings.PinHash);
        }
        catch (FormatException)
        {
            return false;
        }

        var actualBytes = Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(pin),
            saltBytes,
            Pbkdf2Iterations,
            HashAlgorithmName.SHA256,
            32);

        return CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes);
    }

    public string IssueToken(HouseholdSettings settings)
    {
        var expiresAt = DateTimeOffset.UtcNow.Add(TokenLifetime).ToUnixTimeSeconds();
        var payload = $"{expiresAt}.{Convert.ToHexString(RandomNumberGenerator.GetBytes(8))}";
        var sig = ComputeSignature(payload, settings.SigningSecret);
        return $"{payload}.{sig}";
    }

    public bool ValidateToken(string? token, HouseholdSettings settings)
    {
        if (string.IsNullOrWhiteSpace(token))
            return false;

        var parts = token.Split('.');
        if (parts.Length != 3)
            return false;

        if (!long.TryParse(parts[0], out var expiresAtUnix))
            return false;

        if (DateTimeOffset.FromUnixTimeSeconds(expiresAtUnix) <= DateTimeOffset.UtcNow)
            return false;

        var payload = $"{parts[0]}.{parts[1]}";
        var expectedSig = ComputeSignature(payload, settings.SigningSecret);

        var actualBytes = Encoding.UTF8.GetBytes(parts[2]);
        var expectedBytes = Encoding.UTF8.GetBytes(expectedSig);
        return actualBytes.Length == expectedBytes.Length &&
               CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes);
    }

    private static string ComputeSignature(string payload, string signingSecret)
    {
        var key = Encoding.UTF8.GetBytes(signingSecret);
        using var hmac = new HMACSHA256(key);
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(payload));
        return Convert.ToBase64String(hash)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }
}
