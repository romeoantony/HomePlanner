using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class MembersController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<MemberDto>>> GetAll(
        [FromQuery] bool includeArchived = false,
        CancellationToken cancellationToken = default)
    {
        var query = db.Members.AsNoTracking();
        if (!includeArchived)
            query = query.Where(m => !m.IsArchived);

        var members = await query
            .OrderBy(m => m.SortOrder)
            .ThenBy(m => m.Name)
            .Select(m => m.ToDto())
            .ToListAsync(cancellationToken);

        return Ok(members);
    }

    [HttpPost]
    public async Task<ActionResult<MemberDto>> Create(
        [FromBody] UpsertMemberRequest request,
        CancellationToken cancellationToken)
    {
        var maxOrder = await db.Members.MaxAsync(m => (int?)m.SortOrder, cancellationToken) ?? 0;
        var member = new HouseholdMember
        {
            Name = request.Name.Trim(),
            ColorHex = string.IsNullOrWhiteSpace(request.ColorHex) ? "#2563EB" : request.ColorHex.Trim(),
            AvatarEmoji = string.IsNullOrWhiteSpace(request.AvatarEmoji) ? "🏠" : request.AvatarEmoji.Trim(),
            SortOrder = request.SortOrder ?? (maxOrder + 1),
            IsArchived = request.IsArchived ?? false
        };

        db.Members.Add(member);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyMembersChangedAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { id = member.Id }, member.ToDto());
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<MemberDto>> Update(
        Guid id,
        [FromBody] UpsertMemberRequest request,
        CancellationToken cancellationToken)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
        if (member is null)
            return NotFound();

        member.Name = request.Name.Trim();
        if (!string.IsNullOrWhiteSpace(request.ColorHex))
            member.ColorHex = request.ColorHex.Trim();
        if (!string.IsNullOrWhiteSpace(request.AvatarEmoji))
            member.AvatarEmoji = request.AvatarEmoji.Trim();
        if (request.SortOrder.HasValue)
            member.SortOrder = request.SortOrder.Value;
        if (request.IsArchived.HasValue)
            member.IsArchived = request.IsArchived.Value;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyMembersChangedAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return Ok(member.ToDto());
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
        if (member is null)
            return NotFound();

        db.Members.Remove(member);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyMembersChangedAsync(cancellationToken);
        await notifier.NotifyTasksChangedAsync(cancellationToken);

        return NoContent();
    }
}
