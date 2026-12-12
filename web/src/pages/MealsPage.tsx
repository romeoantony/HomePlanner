import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Plus, RotateCw, ShoppingCart, Trash2, UtensilsCrossed, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select";
import { formatFriendlyDate, getLocalTodayIso, parseIsoDate } from "@/lib/dateUtils";
import type { HouseholdMember, MealIngredient, MealPlanEntry, MealSlot } from "@/types/planner";

interface MealsPageProps {
  weekStartIso: string;
  onWeekStartChange: (nextStartIso: string) => void;
  meals: MealPlanEntry[] | undefined;
  members: HouseholdMember[];
  defaultMemberId: string | null;
  todayIso: string;
  shoppingCount?: number;
  isLoading: boolean;
  onSaveMeal: (payload: {
    date: string;
    mealSlot: MealSlot;
    title: string;
    notes: string | null;
    ingredients: MealIngredient[];
    assignedMemberId: string | null;
  }) => Promise<void>;
  onDeleteMeal: (id: string) => Promise<void>;
  onSendToShopping: (mealId: string) => Promise<void>;
  onSendWeekToShopping: () => Promise<void>;
}

const MEAL_SLOTS: MealSlot[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
const AISLES = ["Groceries", "Produce", "Dairy", "Pantry", "Household", "Other"];

export function getMondayIso(referenceIso: string): string {
  const dt = parseIsoDate(referenceIso);
  const day = dt.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return getLocalTodayIso(dt);
}

export function addDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoDate(isoDate);
  dt.setDate(dt.getDate() + days);
  return getLocalTodayIso(dt);
}

export function MealsPage({
  weekStartIso,
  onWeekStartChange,
  meals,
  members,
  defaultMemberId,
  todayIso,
  shoppingCount = 0,
  isLoading,
  onSaveMeal,
  onDeleteMeal,
  onSendToShopping,
  onSendWeekToShopping,
}: MealsPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso);
  const [slot, setSlot] = useState<MealSlot>("Dinner");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [assignedMemberId, setAssignedMemberId] = useState("");
  const [ingredients, setIngredients] = useState<MealIngredient[]>([]);
  const [ingName, setIngName] = useState("");
  const [ingQty, setIngQty] = useState("");
  const [ingAisle, setIngAisle] = useState("Groceries");
  const [saving, setSaving] = useState(false);
  const [sendingIds, setSendingIds] = useState<Set<string>>(() => new Set());
  const [hidePastDays, setHidePastDays] = useState(false);

  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysIso(weekStartIso, i));
  const visibleDates = hidePastDays ? weekDates.filter((d) => d >= todayIso) : weekDates;

  const openSlotModal = (targetDate: string, targetSlot: MealSlot, existing?: MealPlanEntry) => {
    setEditingId(existing?.id ?? null);
    setDate(targetDate);
    setSlot(targetSlot);
    setTitle(existing?.title ?? "");
    setNotes(existing?.notes ?? "");
    setAssignedMemberId(existing?.assignedMemberId ?? defaultMemberId ?? "");
    setIngredients(existing?.ingredients ? [...existing.ingredients] : []);
    setIngName("");
    setIngQty("");
    setIngAisle("Groceries");
    setModalOpen(true);
  };

  const addIngredient = () => {
    if (!ingName.trim()) return;
    setIngredients((prev) => [
      ...prev,
      { name: ingName.trim(), quantity: ingQty.trim() || null, aisleOrCategory: ingAisle },
    ]);
    setIngName("");
    setIngQty("");
  };

  const handleIngredientKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addIngredient();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const finalIngredients = ingName.trim()
      ? [
          ...ingredients,
          { name: ingName.trim(), quantity: ingQty.trim() || null, aisleOrCategory: ingAisle },
        ]
      : ingredients;

    setSaving(true);
    try {
      await onSaveMeal({
        date,
        mealSlot: slot,
        title: title.trim(),
        notes: notes.trim() || null,
        ingredients: finalIngredients,
        assignedMemberId: assignedMemberId || null,
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSendMeal = async (mealId: string) => {
    if (sendingIds.has(mealId)) return;
    setSendingIds((prev) => {
      const next = new Set(prev);
      next.add(mealId);
      return next;
    });
    try {
      await onSendToShopping(mealId);
    } finally {
      setSendingIds((prev) => {
        const next = new Set(prev);
        next.delete(mealId);
        return next;
      });
    }
  };

  const mealLookup = new Map<string, MealPlanEntry>();
  for (const m of meals ?? []) {
    mealLookup.set(`${m.date}|${m.mealSlot}`, m);
  }

  const unsentMealsCount = (meals ?? []).filter(
    (m) => m.ingredients.length > 0 && !m.sentToShoppingAtUtc
  ).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Weekly Meal Planner</h2>
            <p className="text-sm text-muted-foreground">
              Plan meals and merge ingredients cleanly into your Shopping List ({shoppingCount} to buy).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {unsentMealsCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void onSendWeekToShopping()}
              title="Send all unsent meal ingredients for this week to Shopping"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Send Week ({unsentMealsCount})
            </Button>
          )}
          <Button
            variant={hidePastDays ? "default" : "outline"}
            size="sm"
            onClick={() => setHidePastDays((v) => !v)}
          >
            {hidePastDays ? "Showing Upcoming" : "Hide Past"}
          </Button>
          <Button variant="outline" size="icon" onClick={() => onWeekStartChange(addDaysIso(weekStartIso, -7))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => onWeekStartChange(getMondayIso(todayIso))}>
            This Week
          </Button>
          <Button variant="outline" size="icon" onClick={() => onWeekStartChange(addDaysIso(weekStartIso, 7))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <div className="h-28 rounded-xl bg-secondary animate-pulse" />
          <div className="h-28 rounded-xl bg-secondary animate-pulse" />
        </div>
      ) : visibleDates.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            All days in this week are in the past. Click &ldquo;This Week&rdquo; or turn off &ldquo;Hide Past&rdquo;.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {visibleDates.map((d) => {
            const isToday = d === todayIso;
            const isPast = d < todayIso;
            return (
              <Card key={d} className={isToday ? "border-primary/50" : isPast ? "opacity-80" : ""}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm">{formatFriendlyDate(d, todayIso)}</h3>
                      <span className="text-xs text-muted-foreground">{d}</span>
                    </div>
                    {isToday && <Badge>Today</Badge>}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {MEAL_SLOTS.map((mealSlot) => {
                      const entry = mealLookup.get(`${d}|${mealSlot}`);
                      if (!entry) {
                        return (
                          <button
                            key={mealSlot}
                            type="button"
                            onClick={() => openSlotModal(d, mealSlot)}
                            className="rounded-xl border border-dashed border-border p-3 text-left hover:border-primary/50 hover:bg-secondary/30 transition-colors cursor-pointer"
                          >
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {mealSlot}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                              <Plus className="h-3.5 w-3.5" />
                              Plan meal
                            </p>
                          </button>
                        );
                      }

                      const ingCount = entry.ingredients.length;
                      const ingLabel = `${ingCount} ${ingCount === 1 ? "ingredient" : "ingredients"}`;
                      const isSending = sendingIds.has(entry.id);

                      return (
                        <div
                          key={mealSlot}
                          className="rounded-xl border border-border bg-secondary/20 p-3 flex flex-col justify-between gap-2"
                        >
                          <div
                            className="cursor-pointer space-y-1"
                            onClick={() => openSlotModal(d, mealSlot, entry)}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                                {mealSlot}
                              </span>
                              {entry.assignedMemberEmoji && (
                                <span className="text-xs" title={entry.assignedMemberName ?? ""}>
                                  {entry.assignedMemberEmoji}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-semibold leading-snug">{entry.title}</p>
                            {ingCount > 0 && (
                              <p className="text-[11px] text-muted-foreground">{ingLabel}</p>
                            )}
                          </div>

                          {ingCount > 0 && (
                            entry.sentToShoppingAtUtc ? (
                              <div className="flex items-center gap-1">
                                <span className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-teal-50 text-teal-800 h-7 px-2 text-[11px] font-medium">
                                  <Check className="h-3 w-3" />
                                  Sent ({ingCount})
                                </span>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 shrink-0"
                                  disabled={isSending}
                                  title="Send ingredients again (merges quantities)"
                                  onClick={() => void handleSendMeal(entry.id)}
                                >
                                  <RotateCw className="h-3 w-3" />
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] w-full"
                                disabled={isSending}
                                onClick={() => void handleSendMeal(entry.id)}
                              >
                                <ShoppingCart className="h-3 w-3" />
                                {isSending ? "Sending..." : `To Shopping (${ingCount})`}
                              </Button>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {slot} — {formatFriendlyDate(date, todayIso)}
            </DialogTitle>
            <DialogDescription>Plan this meal and list ingredients to send to Shopping.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="meal-title">Meal Name</Label>
              <Input
                id="meal-title"
                placeholder="e.g., Tacos, Grilled Salmon, Oatmeal"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="meal-notes">Notes (optional)</Label>
                <Input
                  id="meal-notes"
                  placeholder="Prep notes or recipe link..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="meal-cook">Cook / Assigned To</Label>
                <SelectField
                  id="meal-cook"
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

            <div className="rounded-xl border border-border bg-secondary/30 p-3 space-y-2.5">
              <Label>Ingredients (optional)</Label>
              <div className="grid grid-cols-12 gap-2">
                <Input
                  className="col-span-5"
                  placeholder="Ingredient"
                  value={ingName}
                  onChange={(e) => setIngName(e.target.value)}
                  onKeyDown={handleIngredientKeyDown}
                />
                <Input
                  className="col-span-3"
                  placeholder="Qty"
                  value={ingQty}
                  onChange={(e) => setIngQty(e.target.value)}
                  onKeyDown={handleIngredientKeyDown}
                />
                <SelectField
                  aria-label="Ingredient aisle"
                  className="col-span-2 px-1.5 text-xs"
                  value={ingAisle}
                  onChange={(e) => setIngAisle(e.target.value)}
                >
                  {AISLES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </SelectField>
                <Button type="button" variant="outline" className="col-span-2" onClick={addIngredient} disabled={!ingName.trim()}>
                  Add
                </Button>
              </div>

              {ingredients.length > 0 && (
                <div className="space-y-1 pt-1">
                  {ingredients.map((ing, idx) => (
                    <div
                      key={`${ing.name}-${idx}`}
                      className="flex items-center justify-between text-xs bg-card border border-border rounded-lg px-2.5 py-1.5"
                    >
                      <span>
                        <strong>{ing.name}</strong>
                        {ing.quantity ? ` (${ing.quantity})` : ""} · {ing.aisleOrCategory}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              {editingId ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:bg-rose-50 hover:text-destructive"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onDeleteMeal(editingId);
                      setModalOpen(false);
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                  Clear Slot
                </Button>
              ) : (
                <div />
              )}

              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving || !title.trim()}>
                  {saving ? "Saving..." : "Save Meal"}
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
