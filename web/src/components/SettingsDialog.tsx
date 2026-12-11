import { useEffect, useRef, useState } from "react";
import { Lock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/apiClient";
import type { AuthStatus, Category, HouseholdMember } from "@/types/planner";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authStatus: AuthStatus;
  members: HouseholdMember[];
  categories: Category[];
  onChanged: () => Promise<void>;
  onLockNow: () => void;
}

const PRESET_EMOJIS = ["🏠", "🧑", "👩", "👨", "🧒", "🐶", "🌿", "⭐"];
const PRESET_COLORS = ["#0F766E", "#2563EB", "#EA580C", "#7C3AED", "#DB2777", "#16A34A"];

export function SettingsDialog({
  open,
  onOpenChange,
  authStatus,
  members,
  categories,
  onChanged,
  onLockNow,
}: SettingsDialogProps) {
  const [householdName, setHouseholdName] = useState(authStatus.householdName);
  const [pinEnabled, setPinEnabled] = useState(authStatus.isPinEnabled);
  const [newPin, setNewPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");

  const [memberName, setMemberName] = useState("");
  const [memberEmoji, setMemberEmoji] = useState("🧑");
  const [memberColor, setMemberColor] = useState("#2563EB");

  const [categoryName, setCategoryName] = useState("");
  const [categoryColor, setCategoryColor] = useState("#0F766E");
  const [busy, setBusy] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    setHouseholdName(authStatus.householdName);
    setPinEnabled(authStatus.isPinEnabled);
    setNewPin("");
    setCurrentPin("");
  }, [open, authStatus]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    setBusy(true);
    try {
      await api.members.create({
        name: memberName.trim(),
        avatarEmoji: memberEmoji,
        colorHex: memberColor,
      });
      setMemberName("");
      await onChanged();
      toast.success("Member added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add member");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMember = async (id: string) => {
    setBusy(true);
    try {
      await api.members.remove(id);
      await onChanged();
      toast.success("Member removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove member");
    } finally {
      setBusy(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;
    setBusy(true);
    try {
      await api.categories.create({
        name: categoryName.trim(),
        colorHex: categoryColor,
        icon: "tag",
      });
      setCategoryName("");
      await onChanged();
      toast.success("Category added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add category");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setBusy(true);
    try {
      await api.categories.remove(id);
      await onChanged();
      toast.success("Category removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove category");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.auth.updateSettings({
        householdName: householdName.trim() || "Our Home",
        enablePin: pinEnabled,
        newPin: pinEnabled && newPin.trim() ? newPin.trim() : undefined,
        currentPin: currentPin.trim() || undefined,
      });
      setNewPin("");
      setCurrentPin("");
      await onChanged();
      toast.success("Household settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Household Settings</DialogTitle>
          <DialogDescription>
            Manage household members, rooms/categories, and optional Wi-Fi PIN protection.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="members">
          <TabsList className="w-full grid grid-cols-3">
            <TabsTrigger value="members">Members</TabsTrigger>
            <TabsTrigger value="categories">Categories</TabsTrigger>
            <TabsTrigger value="security">PIN &amp; Home</TabsTrigger>
          </TabsList>

          <TabsContent value="members" className="space-y-4">
            <form onSubmit={handleAddMember} className="space-y-3 rounded-xl border border-border p-3 bg-secondary/30">
              <div className="flex gap-2">
                <Input
                  placeholder="Member name (e.g., Alex)"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                />
                <Button type="submit" disabled={busy || !memberName.trim()}>
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {PRESET_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setMemberEmoji(emoji)}
                      className={`h-8 w-8 rounded-lg text-base border cursor-pointer ${
                        memberEmoji === emoji ? "border-primary bg-primary/10" : "border-transparent hover:bg-secondary"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {PRESET_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setMemberColor(hex)}
                      aria-label={`Color ${hex}`}
                      className={`h-5 w-5 rounded-full cursor-pointer ${
                        memberColor === hex ? "ring-2 ring-offset-2 ring-foreground" : ""
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </form>

            <div className="space-y-2">
              {members.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No household members added yet. Add members to assign tasks and track activity.
                </p>
              ) : (
                members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-xl border border-border px-3 py-2 bg-card"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-full text-sm"
                        style={{ backgroundColor: `${m.colorHex}20` }}
                      >
                        {m.avatarEmoji}
                      </span>
                      <span className="font-medium text-sm">{m.name}</span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      onClick={() => handleDeleteMember(m.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="categories" className="space-y-4">
            <form onSubmit={handleAddCategory} className="space-y-3 rounded-xl border border-border p-3 bg-secondary/30">
              <div className="flex gap-2">
                <Input
                  placeholder="Category or room (e.g., Garage, Groceries)"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                />
                <Button type="submit" disabled={busy || !categoryName.trim()}>
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>
              <div className="flex items-center gap-1.5">
                {PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setCategoryColor(hex)}
                    aria-label={`Category color ${hex}`}
                    className={`h-5 w-5 rounded-full cursor-pointer ${
                      categoryColor === hex ? "ring-2 ring-offset-2 ring-foreground" : ""
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </form>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl border border-border px-3 py-2 bg-card"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: cat.colorHex }} />
                    <span className="font-medium text-sm">{cat.name}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy}
                    onClick={() => handleDeleteCategory(cat.id)}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="security">
            <form onSubmit={handleSaveSecurity} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="household-name">Household Name</Label>
                <Input
                  id="household-name"
                  value={householdName}
                  onChange={(e) => setHouseholdName(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <p className="text-sm font-medium">Optional Household PIN Lock</p>
                  <p className="text-xs text-muted-foreground">
                    Require a PIN once per device on the home Wi-Fi.
                  </p>
                </div>
                <Switch checked={pinEnabled} onCheckedChange={setPinEnabled} />
              </div>

              {authStatus.isPinEnabled && (
                <div className="space-y-1.5">
                  <Label htmlFor="current-pin">Current PIN (required to change or disable)</Label>
                  <Input
                    id="current-pin"
                    type="password"
                    inputMode="numeric"
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value)}
                  />
                </div>
              )}

              {pinEnabled && (
                <div className="space-y-1.5">
                  <Label htmlFor="new-pin">
                    {authStatus.isPinEnabled ? "New PIN (leave blank to keep current)" : "Set 4+ Digit PIN"}
                  </Label>
                  <Input
                    id="new-pin"
                    type="password"
                    inputMode="numeric"
                    placeholder="e.g. 2468"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                {authStatus.isPinEnabled ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      onLockNow();
                      onOpenChange(false);
                    }}
                  >
                    <Lock className="h-4 w-4" />
                    Lock This Device
                  </Button>
                ) : (
                  <div />
                )}
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving..." : "Save Settings"}
                </Button>
              </div>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
