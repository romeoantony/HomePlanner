using HomePlanner.Api.Contracts;
using HomePlanner.Api.Domain;
using HomePlanner.Api.Domain.Entities;
using HomePlanner.Api.Domain.Services;
using HomePlanner.Api.Hubs;
using HomePlanner.Api.Infrastructure.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomePlanner.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class BillsController(AppDbContext db, PlannerSyncNotifier notifier) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<BillsOverviewDto>> GetOverview(
        [FromQuery] bool includeArchived = false,
        CancellationToken cancellationToken = default)
    {
        var billsQuery = db.BillReminders
            .AsNoTracking()
            .Include(b => b.AssignedMember)
            .AsQueryable();

        if (!includeArchived)
            billsQuery = billsQuery.Where(b => !b.IsArchived);

        var bills = await billsQuery
            .OrderBy(b => b.IsArchived)
            .ThenBy(b => b.NextDueDate)
            .ThenBy(b => b.Title)
            .ToListAsync(cancellationToken);

        var payments = await db.BillPayments
            .AsNoTracking()
            .Include(p => p.BillReminder)
            .Include(p => p.PaidByMember)
            .OrderByDescending(p => p.PaidAtUtc)
            .Take(30)
            .ToListAsync(cancellationToken);

        return Ok(new BillsOverviewDto(
            bills.Select(b => b.ToDto()).ToList(),
            payments.Select(p => p.ToDto()).ToList()));
    }

    [HttpPost]
    public async Task<ActionResult<BillReminderDto>> Create(
        [FromBody] UpsertBillReminderRequest request,
        CancellationToken cancellationToken)
    {
        if (request.AssignedMemberId.HasValue &&
            !await db.Members.AnyAsync(m => m.Id == request.AssignedMemberId.Value, cancellationToken))
        {
            return BadRequest(new { error = "Selected household member was not found." });
        }

        var now = DateTimeOffset.UtcNow;
        var bill = new BillReminder
        {
            Title = request.Title.Trim(),
            VendorOrNotes = string.IsNullOrWhiteSpace(request.VendorOrNotes) ? null : request.VendorOrNotes.Trim(),
            Amount = request.Amount,
            CurrencySymbol = string.IsNullOrWhiteSpace(request.CurrencySymbol) ? "$" : request.CurrencySymbol.Trim(),
            Frequency = request.Frequency,
            Interval = Math.Max(1, request.Interval),
            NextDueDate = request.NextDueDate,
            AutoPay = request.AutoPay,
            AssignedMemberId = request.AssignedMemberId,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        db.BillReminders.Add(bill);
        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(bill).Reference(b => b.AssignedMember).LoadAsync(cancellationToken);
        await notifier.NotifyBillsChangedAsync(cancellationToken);

        return CreatedAtAction(nameof(GetOverview), new { id = bill.Id }, bill.ToDto());
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<BillReminderDto>> Update(
        Guid id,
        [FromBody] UpsertBillReminderRequest request,
        CancellationToken cancellationToken)
    {
        var bill = await db.BillReminders
            .Include(b => b.AssignedMember)
            .FirstOrDefaultAsync(b => b.Id == id, cancellationToken);

        if (bill is null)
            return NotFound();

        if (request.AssignedMemberId.HasValue &&
            !await db.Members.AnyAsync(m => m.Id == request.AssignedMemberId.Value, cancellationToken))
        {
            return BadRequest(new { error = "Selected household member was not found." });
        }

        bill.Title = request.Title.Trim();
        bill.VendorOrNotes = string.IsNullOrWhiteSpace(request.VendorOrNotes) ? null : request.VendorOrNotes.Trim();
        bill.Amount = request.Amount;
        bill.CurrencySymbol = string.IsNullOrWhiteSpace(request.CurrencySymbol) ? "$" : request.CurrencySymbol.Trim();
        bill.Frequency = request.Frequency;
        bill.Interval = Math.Max(1, request.Interval);
        bill.NextDueDate = request.NextDueDate;
        bill.AutoPay = request.AutoPay;
        bill.AssignedMemberId = request.AssignedMemberId;
        bill.UpdatedAtUtc = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(bill).Reference(b => b.AssignedMember).LoadAsync(cancellationToken);
        await notifier.NotifyBillsChangedAsync(cancellationToken);

        return Ok(bill.ToDto());
    }

    [HttpPost("{id:guid}/pay")]
    public async Task<ActionResult<PayBillResultDto>> Pay(
        Guid id,
        [FromBody] PayBillRequest? request,
        CancellationToken cancellationToken)
    {
        var bill = await db.BillReminders
            .Include(b => b.AssignedMember)
            .FirstOrDefaultAsync(b => b.Id == id, cancellationToken);

        if (bill is null)
            return NotFound();

        if (bill.IsArchived && bill.Frequency == BillFrequency.OneOff)
            return Conflict(new { error = "Bill has already been paid." });

        if (request?.MemberId is { } memberId &&
            !await db.Members.AnyAsync(m => m.Id == memberId, cancellationToken))
        {
            return BadRequest(new { error = "Selected household member was not found." });
        }

        var now = DateTimeOffset.UtcNow;
        var paidDate = request?.PaidDate ?? DateOnly.FromDateTime(DateTime.Now);
        var payment = new BillPayment
        {
            BillReminderId = bill.Id,
            PaidByMemberId = request?.MemberId ?? bill.AssignedMemberId,
            PaidAmount = request?.PaidAmount ?? bill.Amount,
            DueDateForCycle = bill.NextDueDate,
            PaidDate = paidDate,
            PaidAtUtc = now,
            Notes = string.IsNullOrWhiteSpace(request?.Notes) ? null : request!.Notes.Trim()
        };

        db.BillPayments.Add(payment);

        var nextDue = BillDateCalculator.ComputeNextBillDueDate(bill.NextDueDate, bill.Frequency, bill.Interval);
        if (nextDue.HasValue)
        {
            bill.NextDueDate = nextDue.Value;
        }
        else
        {
            bill.IsArchived = true;
        }

        bill.UpdatedAtUtc = now;
        await db.SaveChangesAsync(cancellationToken);
        await db.Entry(payment).Reference(p => p.PaidByMember).LoadAsync(cancellationToken);
        await notifier.NotifyBillsChangedAsync(cancellationToken);

        return Ok(new PayBillResultDto(bill.ToDto(), payment.ToDto()));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var bill = await db.BillReminders.FirstOrDefaultAsync(b => b.Id == id, cancellationToken);
        if (bill is null)
            return NotFound();

        db.BillReminders.Remove(bill);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyBillsChangedAsync(cancellationToken);

        return NoContent();
    }

    [HttpDelete("payments/{paymentId:guid}")]
    public async Task<IActionResult> UndoPayment(Guid paymentId, CancellationToken cancellationToken)
    {
        var payment = await db.BillPayments
            .Include(p => p.BillReminder)
            .FirstOrDefaultAsync(p => p.Id == paymentId, cancellationToken);

        if (payment is null)
            return NotFound();

        var latestPaymentId = await db.BillPayments
            .Where(p => p.BillReminderId == payment.BillReminderId)
            .OrderByDescending(p => p.PaidAtUtc)
            .ThenByDescending(p => p.Id)
            .Select(p => p.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (latestPaymentId == payment.Id)
        {
            payment.BillReminder.NextDueDate = payment.DueDateForCycle;
            payment.BillReminder.IsArchived = false;
            payment.BillReminder.UpdatedAtUtc = DateTimeOffset.UtcNow;
        }

        db.BillPayments.Remove(payment);
        await db.SaveChangesAsync(cancellationToken);
        await notifier.NotifyBillsChangedAsync(cancellationToken);

        return NoContent();
    }
}
