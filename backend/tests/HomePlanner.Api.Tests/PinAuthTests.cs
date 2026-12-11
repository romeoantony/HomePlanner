using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using HomePlanner.Api.Contracts;

namespace HomePlanner.Api.Tests;

public sealed class PinAuthTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task EnablingPin_ProtectsEndpointsAndUnlocksWithValidPin()
    {
        using var factory = new TestAppFactory();
        using var client = factory.CreateClient();

        // Initially unlocked
        var initialStatus = await client.GetFromJsonAsync<AuthStatusDto>("/api/auth/status", JsonOptions);
        Assert.NotNull(initialStatus);
        Assert.False(initialStatus.IsPinEnabled);
        Assert.True(initialStatus.IsUnlocked);

        // Enable PIN
        var enableRes = await client.PutAsJsonAsync("/api/auth/settings", new UpdateHouseholdSettingsRequest(
            "Home Sweet Home",
            true,
            "1234",
            null));
        enableRes.EnsureSuccessStatusCode();

        // Unauthenticated requests to protected endpoints now fail with 401
        var lockedRes = await client.GetAsync("/api/tasks");
        Assert.Equal(HttpStatusCode.Unauthorized, lockedRes.StatusCode);

        // Wrong PIN fails with 401
        var badUnlock = await client.PostAsJsonAsync("/api/auth/unlock", new UnlockRequest("9999"));
        Assert.Equal(HttpStatusCode.Unauthorized, badUnlock.StatusCode);

        // Correct PIN returns bearer token
        var goodUnlock = await client.PostAsJsonAsync("/api/auth/unlock", new UnlockRequest("1234"));
        goodUnlock.EnsureSuccessStatusCode();
        var unlockPayload = await goodUnlock.Content.ReadFromJsonAsync<UnlockResponseDto>(JsonOptions);
        Assert.NotNull(unlockPayload);
        Assert.False(string.IsNullOrWhiteSpace(unlockPayload.Token));

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", unlockPayload.Token);

        var unlockedTasks = await client.GetAsync("/api/tasks");
        Assert.Equal(HttpStatusCode.OK, unlockedTasks.StatusCode);

        // Renaming household while PIN remains enabled should succeed without re-entering PIN
        var renameRes = await client.PutAsJsonAsync("/api/auth/settings", new UpdateHouseholdSettingsRequest(
            "Updated Home Name",
            true,
            null,
            null));
        renameRes.EnsureSuccessStatusCode();
        var renamePayload = await renameRes.Content.ReadFromJsonAsync<UnlockResponseDto>(JsonOptions);
        Assert.NotNull(renamePayload);
        Assert.Equal("Updated Home Name", renamePayload.Status.HouseholdName);
        Assert.True(renamePayload.Status.IsPinEnabled);

        // Disable PIN using current PIN
        var disableRes = await client.PutAsJsonAsync("/api/auth/settings", new UpdateHouseholdSettingsRequest(
            null,
            false,
            null,
            "1234"));
        disableRes.EnsureSuccessStatusCode();

        client.DefaultRequestHeaders.Authorization = null;
        var afterDisable = await client.GetAsync("/api/tasks");
        Assert.Equal(HttpStatusCode.OK, afterDisable.StatusCode);
    }
}
