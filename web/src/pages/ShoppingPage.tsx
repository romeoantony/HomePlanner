import { useState } from "react";
import { Check, Pencil, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import type { ShoppingItem } from "@/types/planner";

interface ShoppingPageProps {
  items: ShoppingItem[] | undefined;
  isLoading: boolean;
  onAdd: (payload: { name: string; quantity: string | null; aisleOrCategory: string }) => Promise<void>;
  onUpdate: (
    id: string,
    payload: { name: string; quantity: string | null; aisleOrCategory: string }
  ) => Promise<void>;
  onToggle: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearChecked: () => Promise<void>;
}

const AISLES = ["Groceries", "Produce", "Dairy", "Pantry", "Household", "Pharmacy", "Other"];

export function ShoppingPage({
  items,
  isLoading,
  onAdd,
  onUpdate,
  onToggle,
  onDelete,
  onClearChecked,
}: ShoppingPageProps) {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [aisle, setAisle] = useState("Groceries");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editQty, setEditQty] = useState("");
  const [editAisle, setEditAisle] = useState("Groceries");
  const [savingEdit, setSavingEdit] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onAdd({
        name: name.trim(),
        quantity: quantity.trim() || null,
        aisleOrCategory: aisle,
      });
      setName("");
      setQuantity("");
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item: ShoppingItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditQty(item.quantity ?? "");
    setEditAisle(item.aisleOrCategory || "Groceries");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim()) return;
    setSavingEdit(true);
    try {
      await onUpdate(editingId, {
        name: editName.trim(),
        quantity: editQty.trim() || null,
        aisleOrCategory: editAisle,
      });
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-20 rounded-xl bg-secondary animate-pulse" />
        <div className="h-32 rounded-xl bg-secondary animate-pulse" />
      </div>
    );
  }

  const allItems = items ?? [];
  const unchecked = allItems.filter((i) => !i.isChecked);
  const checked = allItems.filter((i) => i.isChecked);

  const groupedUnchecked = unchecked.reduce<Record<string, ShoppingItem[]>>((acc, item) => {
    const key = item.aisleOrCategory || "Groceries";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Shopping List</h2>
            <p className="text-sm text-muted-foreground">
              {unchecked.length} {unchecked.length === 1 ? "item" : "items"} to buy
              {checked.length > 0 ? ` · ${checked.length} checked` : ""}
            </p>
          </div>
        </div>
        {checked.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => void onClearChecked()}>
            Clear checked ({checked.length})
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-4">
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <Input
              className="sm:col-span-5"
              placeholder="Add item (e.g., Bananas, Dish soap)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              className="sm:col-span-3"
              placeholder="Qty (e.g., 2x, 1 gal)"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <SelectField
              aria-label="Aisle or category"
              className="sm:col-span-2"
              value={aisle}
              onChange={(e) => setAisle(e.target.value)}
            >
              {AISLES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </SelectField>
            <Button type="submit" className="sm:col-span-2" disabled={submitting || !name.trim()}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </form>
        </CardContent>
      </Card>

      {allItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Your shopping list is empty. Add items above as you run low at home.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {Object.entries(groupedUnchecked).map(([group, groupItems]) => (
            <section key={group} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
                {group} ({groupItems.length})
              </h3>
              <div className="space-y-1.5">
                {groupItems.map((item) =>
                  editingId === item.id ? (
                    <form
                      key={item.id}
                      onSubmit={handleSaveEdit}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 rounded-xl border border-primary/40 bg-card p-2.5"
                    >
                      <Input
                        className="sm:col-span-5 h-8 text-sm"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        autoFocus
                      />
                      <Input
                        className="sm:col-span-3 h-8 text-sm"
                        placeholder="Qty"
                        value={editQty}
                        onChange={(e) => setEditQty(e.target.value)}
                      />
                      <SelectField
                        aria-label="Edit aisle"
                        className="sm:col-span-2 h-8 text-sm"
                        value={editAisle}
                        onChange={(e) => setEditAisle(e.target.value)}
                      >
                        {AISLES.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </SelectField>
                      <div className="sm:col-span-2 flex items-center justify-end gap-1">
                        <Button type="submit" size="icon" className="h-8 w-8" disabled={savingEdit || !editName.trim()}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="outline" size="icon" className="h-8 w-8" onClick={() => setEditingId(null)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Checkbox
                          checked={item.isChecked}
                          aria-label={`Check ${item.name}`}
                          onCheckedChange={() => void onToggle(item.id)}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium text-sm">{item.name}</span>
                            {item.quantity && <Badge variant="secondary">{item.quantity}</Badge>}
                          </div>
                          {item.addedByMemberName && (
                            <p className="text-[11px] text-muted-foreground">
                              Added by {item.addedByMemberEmoji} {item.addedByMemberName}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => startEdit(item)}
                          title="Edit item"
                        >
                          <Pencil className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => void onDelete(item.id)}
                          title="Remove item"
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    </div>
                  )
                )}
              </div>
            </section>
          ))}

          {checked.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
                In Cart / Checked ({checked.length})
              </h3>
              <div className="space-y-1.5">
                {checked.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 opacity-75"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Checkbox
                        checked={item.isChecked}
                        aria-label={`Uncheck ${item.name}`}
                        onCheckedChange={() => void onToggle(item.id)}
                      />
                      <span className="text-sm line-through text-muted-foreground truncate">
                        {item.name}
                        {item.quantity ? ` (${item.quantity})` : ""}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void onDelete(item.id)}
                      title="Remove item"
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
