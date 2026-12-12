import { useState } from "react";
import { Check, Pencil, Plus, Receipt, RotateCcw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatFriendlyDate } from "@/lib/dateUtils";
import type { BillFrequency, BillReminder, BillsOverview, HouseholdMember } from "@/types/planner";

interface BillsPageProps {
  overview: BillsOverview | undefined;
  todayIso: string;
  members: HouseholdMember[];
  defaultMemberId: string | null;
  isLoading: boolean;
  onSave: (
    payload: {
      title: string;
      vendorOrNotes: string | null;
      amount: number | null;
      currencySymbol: string;
      frequency: BillFrequency;
      interval: number;
      nextDueDate: string;
      autoPay: boolean;
      assignedMemberId: string | null;
    },
    existingId?: string
  ) => Promise<void>;
  onPay: (bill: BillReminder) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onUndoPayment: (paymentId: string) => Promise<void>;
}

const FREQUENCY_LABEL: Record<BillFrequency, string> = {
  OneOff: "One-off",
  Weekly: "Weekly",
  Monthly: "Monthly",
  Quarterly: "Quarterly",
  Yearly: "Yearly",
};

export function BillsPage({
  overview,
  todayIso,
  members,
  defaultMemberId,
  isLoading,
  onSave,
  onPay,
  onDelete,
  onUndoPayment,
}: BillsPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BillReminder | null>(null);
  const [title, setTitle] = useState("");
  const [vendorOrNotes, setVendorOrNotes] = useState("");
  const [amount, setAmount] = useState("");
  const [currencySymbol, setCurrencySymbol] = useState("$");
  const [frequency, setFrequency] = useState<BillFrequency>("Monthly");
  const [interval, setInterval] = useState("1");
  const [nextDueDate, setNextDueDate] = useState(todayIso);
  const [autoPay, setAutoPay] = useState(false);
  const [assignedMemberId, setAssignedMemberId] = useState("");
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setVendorOrNotes("");
    setAmount("");
    setCurrencySymbol(overview?.bills[0]?.currencySymbol ?? "$");
    setFrequency("Monthly");
    setInterval("1");
    setNextDueDate(todayIso);
    setAutoPay(false);
    setAssignedMemberId(defaultMemberId ?? "");
    setModalOpen(true);
  };

  const openEdit = (bill: BillReminder) => {
    setEditing(bill);
    setTitle(bill.title);
    setVendorOrNotes(bill.vendorOrNotes ?? "");
    setAmount(bill.amount !== null ? String(bill.amount) : "");
    setCurrencySymbol(bill.currencySymbol || "$");
    setFrequency(bill.frequency);
    setInterval(String(bill.interval || 1));
    setNextDueDate(bill.nextDueDate);
    setAutoPay(bill.autoPay);
    setAssignedMemberId(bill.assignedMemberId ?? "");
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const parsedAmount = amount.trim() ? Number(amount) : null;
      await onSave(
        {
          title: title.trim(),
          vendorOrNotes: vendorOrNotes.trim() || null,
          amount: parsedAmount !== null && !Number.isNaN(parsedAmount) ? parsedAmount : null,
          currencySymbol: currencySymbol.trim() || "$",
          frequency,
          interval: frequency === "OneOff" ? 1 : Math.min(120, Math.max(1, Number(interval) || 1)),
          nextDueDate,
          autoPay,
          assignedMemberId: assignedMemberId || null,
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || !overview) {
    return (
      <div className="space-y-3">
        <div className="h-24 rounded-xl bg-secondary animate-pulse" />
        <div className="h-32 rounded-xl bg-secondary animate-pulse" />
      </div>
    );
  }

  const overdueCount = overview.bills.filter((b) => b.nextDueDate < todayIso).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Receipt className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Bills &amp; Maintenance</h2>
            <p className="text-sm text-muted-foreground">
              Track recurring utility bills, subscriptions, and periodic home upkeep costs.
            </p>
          </div>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Bill
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Bills</p>
            <p className="text-2xl font-bold mt-1">{overview.bills.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Overdue</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{overdueCount}</p>
          </CardContent>
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Recent Payments</p>
            <p className="text-2xl font-bold text-primary mt-1">{overview.recentPayments.length}</p>
          </CardContent>
        </Card>
      </div>

      {overview.bills.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No bill or maintenance reminders yet. Add rent, utilities, or annual inspections.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {overview.bills.map((bill) => {
            const isOverdue = bill.nextDueDate < todayIso;
            return (
              <div
                key={bill.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border bg-card p-3.5 ${
                  isOverdue ? "border-rose-200 bg-rose-50/40" : "border-border"
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm sm:text-base">{bill.title}</span>
                    {bill.amount !== null && (
                      <Badge variant="secondary">
                        {bill.currencySymbol}
                        {bill.amount.toFixed(2)}
                      </Badge>
                    )}
                    <Badge variant="outline">
                      {bill.interval > 1 ? `Every ${bill.interval} ` : ""}
                      {FREQUENCY_LABEL[bill.frequency]}
                    </Badge>
                    {bill.autoPay && <Badge className="bg-teal-100 text-teal-800 border-0">AutoPay</Badge>}
                  </div>
                  {bill.vendorOrNotes && (
                    <p className="text-xs text-muted-foreground">{bill.vendorOrNotes}</p>
                  )}
                  <p className={`text-xs ${isOverdue ? "text-rose-700 font-medium" : "text-muted-foreground"}`}>
                    Due {formatFriendlyDate(bill.nextDueDate, todayIso)} ({bill.nextDueDate})
                    {bill.assignedMemberName ? ` · ${bill.assignedMemberEmoji} ${bill.assignedMemberName}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" onClick={() => void onPay(bill)}>
                    <Check className="h-3.5 w-3.5" />
                    Mark Paid
                  </Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => openEdit(bill)} title="Edit bill">
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => void onDelete(bill.id)}
                    title="Delete bill"
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {overview.recentPayments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Payments</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.recentPayments.map((payment) => (
              <div
                key={payment.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">
                    {payment.billTitle}
                    {payment.paidAmount !== null
                      ? ` — ${payment.currencySymbol}${payment.paidAmount.toFixed(2)}`
                      : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {payment.paidByMemberName
                      ? `${payment.paidByMemberEmoji} ${payment.paidByMemberName} · `
                      : ""}
                    Paid {formatFriendlyDate(payment.paidDate, todayIso)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void onUndoPayment(payment.id)}
                  className="text-xs shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Undo
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Bill Reminder" : "Add Bill Reminder"}</DialogTitle>
            <DialogDescription>
              Schedule recurring bills or maintenance renewals and log payments.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bill-title">Title</Label>
              <Input
                id="bill-title"
                placeholder="e.g., Internet, Electric Bill, HVAC Filter"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bill-notes">Vendor / Account Notes (optional)</Label>
              <Input
                id="bill-notes"
                placeholder="e.g., Fiber ISP, account #..."
                value={vendorOrNotes}
                onChange={(e) => setVendorOrNotes(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bill-currency">Currency</Label>
                <Input
                  id="bill-currency"
                  value={currencySymbol}
                  onChange={(e) => setCurrencySymbol(e.target.value)}
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="bill-amount">Amount (optional)</Label>
                <Input
                  id="bill-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bill-frequency">Frequency</Label>
                <SelectField
                  id="bill-frequency"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as BillFrequency)}
                >
                  <option value="OneOff">One-off</option>
                  <option value="Weekly">Weekly</option>
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Yearly">Yearly</option>
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bill-interval">Interval</Label>
                <Input
                  id="bill-interval"
                  type="number"
                  min={1}
                  max={120}
                  value={interval}
                  disabled={frequency === "OneOff"}
                  onChange={(e) => setInterval(e.target.value)}
                  onBlur={() => setInterval(String(Math.min(120, Math.max(1, Number(interval) || 1))))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="bill-due">Next Due Date</Label>
                <Input
                  id="bill-due"
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bill-member">Assigned To</Label>
                <SelectField
                  id="bill-member"
                  value={assignedMemberId}
                  onChange={(e) => setAssignedMemberId(e.target.value)}
                >
                  <option value="">Anyone</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.avatarEmoji} {m.name}
                    </option>
                  ))}
                </SelectField>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">AutoPay Enabled</p>
                <p className="text-xs text-muted-foreground">Marks whether this bill pays automatically.</p>
              </div>
              <Switch checked={autoPay} onCheckedChange={setAutoPay} />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !title.trim()}>
                {saving ? "Saving..." : editing ? "Save Bill" : "Add Bill"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
