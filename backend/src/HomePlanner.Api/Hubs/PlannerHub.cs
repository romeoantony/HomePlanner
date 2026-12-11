using Microsoft.AspNetCore.SignalR;

namespace HomePlanner.Api.Hubs;

public sealed class PlannerHub : Hub;

public sealed class PlannerSyncNotifier(IHubContext<PlannerHub> hubContext)
{
    public Task NotifyTasksChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("TasksChanged", cancellationToken);

    public Task NotifyMembersChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("MembersChanged", cancellationToken);

    public Task NotifyCategoriesChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("CategoriesChanged", cancellationToken);

    public Task NotifySettingsChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("SettingsChanged", cancellationToken);
}
