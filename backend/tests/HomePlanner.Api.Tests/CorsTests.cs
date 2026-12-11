namespace HomePlanner.Api.Tests;

public sealed class CorsTests
{
    [Theory]
    [InlineData("http://localhost:5173", true)]
    [InlineData("http://192.168.1.8:5173", true)]
    [InlineData("http://[::1]:5173", true)]
    [InlineData("http://homeplanner:5173", true)]
    [InlineData("http://homeplanner.lan:5173", true)]
    [InlineData("http://my-home.local:5173", true)]
    [InlineData("https://evil.example.com", false)]
    public async Task CorsPolicy_AllowsLanAndCustomHostnamesOnly(string origin, bool expectedAllowed)
    {
        using var factory = new TestAppFactory();
        using var client = factory.CreateClient();

        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/auth/status");
        request.Headers.Add("Origin", origin);

        var response = await client.SendAsync(request);
        response.EnsureSuccessStatusCode();

        var hasCorsHeader = response.Headers.TryGetValues("Access-Control-Allow-Origin", out var values);
        if (expectedAllowed)
        {
            Assert.True(hasCorsHeader);
            Assert.Contains(origin, values!);
        }
        else
        {
            Assert.False(hasCorsHeader);
        }
    }
}
