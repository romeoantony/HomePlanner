using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class NotesController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<HomeNoteDto>>> GetAll(
        [FromQuery] string? search,
        [FromQuery] bool pinnedOnly = false,
        CancellationToken cancellationToken = default)
    {
        var query = db.HomeNotes
            .AsNoTracking()
            .Include(n => n.UpdatedByMember)
            .AsQueryable();

        if (pinnedOnly)
            query = query.Where(n => n.IsPinned);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(n =>
                n.Title.ToLower().Contains(term) ||
                n.Content.ToLower().Contains(term) ||
                (n.Tag != null && n.Tag.ToLower().Contains(term)));
        }

        var notes = await query
            .OrderByDescending(n => n.IsPinned)
            .ThenByDescending(n => n.UpdatedAtUtc)
            .ToListAsync(cancellationToken);

        return Ok(notes.Select(n => n.ToDto()).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<HomeNoteDto>> Create(
        [FromBody] UpsertHomeNoteRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryNormalizeBookmarkUrl(request.BookmarkUrl, out var normalizedUrl))
            return BadRequest(new { error = "Bookmark URL must start with http:// or https://." });

        if (request.UpdatedByMemberId.HasValue &&
            !await db.Members.AnyAsync(m => m.Id == request.UpdatedByMemberId.Value, cancellationToken))
        {
            return BadRequest(new { error = "Selected household member was not found." });
        }

        var now = DateTimeOffset.UtcNow;
        var note = new HomeNote
        {
            Title = request.Title.Trim(),
            Content = request.Content.Trim(),
            BookmarkUrl = normalizedUrl,
            Tag = string.IsNullOrWhiteSpace(request.Tag) ? null : request.Tag.Trim(),
            IsPinned = request.IsPinned,
            UpdatedByMemberId = request.UpdatedByMemberId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        db.HomeNotes.Add(note);
        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(note).Reference(n => n.UpdatedByMember).LoadAsync(cancellationToken);
        await notifier.NotifyNotesChangedAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { id = note.Id }, note.ToDto());
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<HomeNoteDto>> Update(
        Guid id,
        [FromBody] UpsertHomeNoteRequest request,
        CancellationToken cancellationToken)
    {
        var note = await db.HomeNotes
            .Include(n => n.UpdatedByMember)
            .FirstOrDefaultAsync(n => n.Id == id, cancellationToken);

        if (note is null)
            return NotFound();

        if (!TryNormalizeBookmarkUrl(request.BookmarkUrl, out var normalizedUrl))
            return BadRequest(new { error = "Bookmark URL must start with http:// or https://." });

        if (request.UpdatedByMemberId.HasValue &&
            !await db.Members.AnyAsync(m => m.Id == request.UpdatedByMemberId.Value, cancellationToken))
        {
            return BadRequest(new { error = "Selected household member was not found." });
        }

        note.Title = request.Title.Trim();
        note.Content = request.Content.Trim();
        note.BookmarkUrl = normalizedUrl;
        note.Tag = string.IsNullOrWhiteSpace(request.Tag) ? null : request.Tag.Trim();
        note.IsPinned = request.IsPinned;
        note.UpdatedByMemberId = request.UpdatedByMemberId;
        note.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(note).Reference(n => n.UpdatedByMember).LoadAsync(cancellationToken);
        await notifier.NotifyNotesChangedAsync(cancellationToken);

        return Ok(note.ToDto());
    }

    [HttpPost("{id:guid}/pin")]
    public async Task<ActionResult<HomeNoteDto>> TogglePin(Guid id, CancellationToken cancellationToken)
    {
        var note = await db.HomeNotes
            .Include(n => n.UpdatedByMember)
            .FirstOrDefaultAsync(n => n.Id == id, cancellationToken);

        if (note is null)
            return NotFound();

        note.IsPinned = !note.IsPinned;
        note.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyNotesChangedAsync(cancellationToken);

        return Ok(note.ToDto());
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var note = await db.HomeNotes.FirstOrDefaultAsync(n => n.Id == id, cancellationToken);
        if (note is null)
            return NotFound();

        db.HomeNotes.Remove(note);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyNotesChangedAsync(cancellationToken);

        return NoContent();
    }

    private static bool TryNormalizeBookmarkUrl(string? raw, out string? normalized)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            normalized = null;
            return true;
        }

        var trimmed = raw.Trim();
        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
        {
            normalized = null;
            return false;
        }

        normalized = uri.AbsoluteUri;
        return true;
    }
}
