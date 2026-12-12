import { useState } from "react";
import { Package, Pencil, Plus, Search, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatFriendlyDate } from "@/lib/dateUtils";
import type { InventoryItem } from "@/types/planner";

interface InventoryPageProps {
  items: InventoryItem[] | undefined;
  todayIso: string;
  search: string;
  roomFilter: string;
  isLoading: boolean;
  onSearchChange: (val: string) => void;
  onRoomFilterChange: (room: string) => void;
  onSave: (
    payload: Omit<InventoryItem, "id" | "createdAtUtc" | "updatedAtUtc">,
    existingId?: string
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onCreateMaintenanceTask: (id: string) => Promise<void>;
}

const ROOMS = ["Kitchen", "Living Room", "Bedroom", "Bathroom", "Laundry", "Basement", "Garage", "Exterior", "Other"];

export function InventoryPage({
  items,
  todayIso,
  search,
  roomFilter,
  isLoading,
  onSearchChange,
  onRoomFilterChange,
  onSave,
  onDelete,
  onCreateMaintenanceTask,
}: InventoryPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [name, setName] = useState("");
  const [room, setRoom] = useState("Kitchen");
  const [brandModel, setBrandModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [warrantyExpiresOn, setWarrantyExpiresOn] = useState("");
  const [nextMaintenanceDate, setNextMaintenanceDate] = useState("");
  const [maintenanceIntervalMonths, setMaintenanceIntervalMonths] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setRoom("Kitchen");
    setBrandModel("");
    setSerialNumber("");
    setPurchaseDate("");
    setWarrantyExpiresOn("");
    setNextMaintenanceDate("");
    setMaintenanceIntervalMonths("");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditing(item);
    setName(item.name);
    setRoom(item.roomOrLocation);
    setBrandModel(item.brandModel ?? "");
    setSerialNumber(item.serialNumber ?? "");
    setPurchaseDate(item.purchaseDate ?? "");
    setWarrantyExpiresOn(item.warrantyExpiresOn ?? "");
    setNextMaintenanceDate(item.nextMaintenanceDate ?? "");
    setMaintenanceIntervalMonths(item.maintenanceIntervalMonths ? String(item.maintenanceIntervalMonths) : "");
    setNotes(item.notes ?? "");
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const intervalNum = maintenanceIntervalMonths.trim()
        ? Math.min(120, Math.max(1, Number(maintenanceIntervalMonths) || 1))
        : null;

      await onSave(
        {
          name: name.trim(),
          roomOrLocation: room,
          brandModel: brandModel.trim() || null,
          serialNumber: serialNumber.trim() || null,
          purchaseDate: purchaseDate || null,
          warrantyExpiresOn: warrantyExpiresOn || null,
          nextMaintenanceDate: nextMaintenanceDate || null,
          maintenanceIntervalMonths: intervalNum,
          notes: notes.trim() || null,
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const allItems = items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Home Inventory &amp; Warranties</h2>
            <p className="text-sm text-muted-foreground">
              Track appliances, serial numbers, warranty expirations, and maintenance intervals.
            </p>
          </div>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Item
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
          <Input
            placeholder="Search appliances, model, or serial..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9"
          />
        </div>
        <SelectField
          aria-label="Filter by room"
          value={roomFilter}
          onChange={(e) => onRoomFilterChange(e.target.value)}
        >
          <option value="">All Rooms</option>
          {ROOMS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </SelectField>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-xl bg-secondary animate-pulse" />
          <div className="h-24 rounded-xl bg-secondary animate-pulse" />
        </div>
      ) : allItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No inventory items recorded yet. Add HVAC units, appliances, or electronics to track warranties.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {allItems.map((item) => {
            const warrantyExpired = item.warrantyExpiresOn ? item.warrantyExpiresOn < todayIso : false;
            return (
              <Card key={item.id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-base">{item.name}</span>
                      <Badge variant="secondary">{item.roomOrLocation}</Badge>
                      {item.warrantyExpiresOn && (
                        <Badge
                          className={
                            warrantyExpired
                              ? "bg-stone-100 text-stone-600 border-0"
                              : "bg-emerald-100 text-emerald-800 border-0"
                          }
                        >
                          <ShieldCheck className="h-3 w-3" />
                          {warrantyExpired
                            ? `Warranty ended ${item.warrantyExpiresOn}`
                            : `Warranty until ${item.warrantyExpiresOn}`}
                        </Badge>
                      )}
                    </div>

                    {(item.brandModel || item.serialNumber) && (
                      <p className="text-xs text-muted-foreground">
                        {[item.brandModel, item.serialNumber ? `S/N: ${item.serialNumber}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}

                    {item.notes && <p className="text-xs text-foreground/85">{item.notes}</p>}

                    {(item.nextMaintenanceDate || item.maintenanceIntervalMonths) && (
                      <p className="text-xs text-primary font-medium">
                        {item.nextMaintenanceDate
                          ? `Next service: ${formatFriendlyDate(item.nextMaintenanceDate, todayIso)}`
                          : "Maintenance tracked"}
                        {item.maintenanceIntervalMonths ? ` (every ${item.maintenanceIntervalMonths} mo)` : ""}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void onCreateMaintenanceTask(item.id)}
                      title="Create a maintenance task in Planner"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Schedule Service
                    </Button>
                    <Button type="button" variant="ghost" size="icon" onClick={() => openEdit(item)} title="Edit item">
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void onDelete(item.id)}
                      title="Delete item"
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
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
            <DialogTitle>{editing ? "Edit Inventory Item" : "Add Inventory Item"}</DialogTitle>
            <DialogDescription>
              Store model/serial details, warranty dates, and service schedules.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="inv-name">Item / Appliance</Label>
                <Input
                  id="inv-name"
                  placeholder="e.g., Refrigerator, HVAC Unit"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-room">Room / Location</Label>
                <SelectField id="inv-room" value={room} onChange={(e) => setRoom(e.target.value)}>
                  {ROOMS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </SelectField>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="inv-model">Brand &amp; Model</Label>
                <Input
                  id="inv-model"
                  placeholder="e.g., Bosch 800 Series"
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-serial">Serial Number</Label>
                <Input
                  id="inv-serial"
                  placeholder="Optional"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="inv-purchase">Purchase Date</Label>
                <Input
                  id="inv-purchase"
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-warranty">Warranty Expires</Label>
                <Input
                  id="inv-warranty"
                  type="date"
                  value={warrantyExpiresOn}
                  onChange={(e) => setWarrantyExpiresOn(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="inv-next-maint">Next Service Date</Label>
                <Input
                  id="inv-next-maint"
                  type="date"
                  value={nextMaintenanceDate}
                  onChange={(e) => setNextMaintenanceDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-interval">Service Every (months)</Label>
                <Input
                  id="inv-interval"
                  type="number"
                  min={1}
                  max={120}
                  placeholder="e.g., 6"
                  value={maintenanceIntervalMonths}
                  onChange={(e) => setMaintenanceIntervalMonths(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="inv-notes">Notes (filter sizes, manuals, etc.)</Label>
              <Textarea
                id="inv-notes"
                placeholder="e.g., Uses 16x25x1 MERV 11 air filter"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !name.trim()}>
                {saving ? "Saving..." : editing ? "Save Item" : "Add Item"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
