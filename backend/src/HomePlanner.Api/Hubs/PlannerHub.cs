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

    public Task NotifyShoppingChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("ShoppingChanged", cancellationToken);

    public Task NotifyNotesChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("NotesChanged", cancellationToken);

    public Task NotifyBillsChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("BillsChanged", cancellationToken);

    public Task NotifyMealsChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("MealsChanged", cancellationToken);

    public Task NotifyInventoryChangedAsync(CancellationToken cancellationToken = default) =>
        hubContext.Clients.All.SendAsync("InventoryChanged", cancellationToken);
}
