import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Database, Download, Lock, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
  categories,
  onChanged,
  onLockNow,
}: SettingsDialogProps) {
  const [householdName, setHouseholdName] = useState(authStatus.householdName);
  const [pinEnabled, setPinEnabled] = useState(authStatus.isPinEnabled);
  const [newPin, setNewPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberName, setMemberName] = useState("");
  const [memberEmoji, setMemberEmoji] = useState("🧑");
  const [memberColor, setMemberColor] = useState("#2563EB");

  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryColor, setCategoryColor] = useState("#0F766E");

  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<"json" | "sqlite" | null>(null);
  const wasOpenRef = useRef(false);

  const allMembersQuery = useQuery({
    queryKey: ["members", "all"],
    queryFn: () => api.members.list(true),
    enabled: open,
  });

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    setHouseholdName(authStatus.householdName);
    setPinEnabled(authStatus.isPinEnabled);
    setNewPin("");
    setCurrentPin("");
    setEditingMemberId(null);
    setMemberName("");
    setEditingCategoryId(null);
    setCategoryName("");
  }, [open, authStatus]);

  const resetMemberForm = () => {
    setEditingMemberId(null);
    setMemberName("");
    setMemberEmoji("🧑");
    setMemberColor("#2563EB");
  };

  const startEditMember = (m: HouseholdMember) => {
    setEditingMemberId(m.id);
    setMemberName(m.name);
    setMemberEmoji(m.avatarEmoji);
    setMemberColor(m.colorHex);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    setBusy(true);
    try {
      if (editingMemberId) {
        const existing = allMembersQuery.data?.find((m) => m.id === editingMemberId);
        await api.members.update(editingMemberId, {
          name: memberName.trim(),
          avatarEmoji: memberEmoji,
          colorHex: memberColor,
          isArchived: existing?.isArchived ?? false,
        });
        toast.success("Member updated");
      } else {
        await api.members.create({
          name: memberName.trim(),
          avatarEmoji: memberEmoji,
          colorHex: memberColor,
        });
        toast.success("Member added");
      }
      resetMemberForm();
      await allMembersQuery.refetch();
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save member");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleArchiveMember = async (m: HouseholdMember) => {
    setBusy(true);
    try {
      await api.members.update(m.id, {
        name: m.name,
        avatarEmoji: m.avatarEmoji,
        colorHex: m.colorHex,
        isArchived: !m.isArchived,
      });
      await allMembersQuery.refetch();
      await onChanged();
      toast.success(m.isArchived ? `Restored ${m.name}` : `Archived ${m.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update member");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMember = async (id: string) => {
    setBusy(true);
    try {
      await api.members.remove(id);
      if (editingMemberId === id) resetMemberForm();
      await allMembersQuery.refetch();
      await onChanged();
      toast.success("Member removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove member");
    } finally {
      setBusy(false);
    }
  };

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCategoryName("");
    setCategoryColor("#0F766E");
  };

  const startEditCategory = (cat: Category) => {
    setEditingCategoryId(cat.id);
    setCategoryName(cat.name);
    setCategoryColor(cat.colorHex);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;
    setBusy(true);
    try {
      if (editingCategoryId) {
        const existing = categories.find((c) => c.id === editingCategoryId);
        await api.categories.update(editingCategoryId, {
          name: categoryName.trim(),
          colorHex: categoryColor,
          icon: existing?.icon ?? "tag",
        });
        toast.success("Category updated");
      } else {
        await api.categories.create({
          name: categoryName.trim(),
          colorHex: categoryColor,
          icon: "tag",
        });
        toast.success("Category added");
      }
      resetCategoryForm();
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save category");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setBusy(true);
    try {
      await api.categories.remove(id);
      if (editingCategoryId === id) resetCategoryForm();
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

  const handleDownloadBackup = async (kind: "json" | "sqlite") => {
    setDownloading(kind);
    try {
      await api.backup.download(kind);
      toast.success(kind === "json" ? "JSON backup downloaded" : "SQLite database backup downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Backup download failed");
    } finally {
      setDownloading(null);
    }
  };

  const allMembers = allMembersQuery.data ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Household Settings</DialogTitle>
          <DialogDescription>
            Manage household members, rooms/categories, backups, and optional Wi-Fi PIN protection.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="members">
          <TabsList className="w-full grid grid-cols-3">
            <TabsTrigger value="members">Members</TabsTrigger>
            <TabsTrigger value="categories">Categories</TabsTrigger>
            <TabsTrigger value="security">Home &amp; Backup</TabsTrigger>
          </TabsList>

          <TabsContent value="members" className="space-y-4">
            <form onSubmit={handleSaveMember} className="space-y-3 rounded-xl border border-border p-3 bg-secondary/30">
              <div className="flex gap-2">
                <Input
                  placeholder="Member name (e.g., Alex)"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                />
                {editingMemberId && (
                  <Button type="button" variant="outline" size="icon" onClick={resetMemberForm} title="Cancel edit">
                    <X className="h-4 w-4" />
                  </Button>
                )}
                <Button type="submit" disabled={busy || !memberName.trim()}>
                  <Plus className="h-4 w-4" />
                  {editingMemberId ? "Save" : "Add"}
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
              {allMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No household members added yet. Add members to assign tasks and track activity.
                </p>
              ) : (
                allMembers.map((m) => (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between rounded-xl border border-border px-3 py-2 bg-card ${
                      m.isArchived ? "opacity-65" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-full text-sm shrink-0"
                        style={{ backgroundColor: `${m.colorHex}20` }}
                      >
                        {m.avatarEmoji}
                      </span>
                      <span className="font-medium text-sm truncate">{m.name}</span>
                      {m.isArchived && <Badge variant="outline">Archived</Badge>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        title="Edit member"
                        onClick={() => startEditMember(m)}
                      >
                        <Pencil className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        title={m.isArchived ? "Restore member" : "Archive member"}
                        onClick={() => handleToggleArchiveMember(m)}
                      >
                        {m.isArchived ? (
                          <ArchiveRestore className="h-4 w-4 text-primary" />
                        ) : (
                          <Archive className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        title="Delete member"
                        onClick={() => handleDeleteMember(m.id)}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="categories" className="space-y-4">
            <form onSubmit={handleSaveCategory} className="space-y-3 rounded-xl border border-border p-3 bg-secondary/30">
              <div className="flex gap-2">
                <Input
                  placeholder="Category or room (e.g., Garage, Groceries)"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                />
                {editingCategoryId && (
                  <Button type="button" variant="outline" size="icon" onClick={resetCategoryForm} title="Cancel edit">
                    <X className="h-4 w-4" />
                  </Button>
                )}
                <Button type="submit" disabled={busy || !categoryName.trim()}>
                  <Plus className="h-4 w-4" />
                  {editingCategoryId ? "Save" : "Add"}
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
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-3.5 w-3.5 rounded-full shrink-0" style={{ backgroundColor: cat.colorHex }} />
                    <span className="font-medium text-sm truncate">{cat.name}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      title="Edit category"
                      onClick={() => startEditCategory(cat)}
                    >
                      <Pencil className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      title="Delete category"
                      onClick={() => handleDeleteCategory(cat.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="security" className="space-y-5">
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

              <div className="flex items-center justify-between pt-1">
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

            <div className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-2.5">
              <div>
                <p className="text-sm font-medium">Backup &amp; Export</p>
                <p className="text-xs text-muted-foreground">
                  Download a complete JSON snapshot or a consistent SQLite database copy.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={downloading !== null}
                  onClick={() => handleDownloadBackup("json")}
                >
                  <Download className="h-4 w-4" />
                  {downloading === "json" ? "Exporting..." : "Export JSON"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={downloading !== null}
                  onClick={() => handleDownloadBackup("sqlite")}
                >
                  <Database className="h-4 w-4" />
                  {downloading === "sqlite" ? "Exporting..." : "Download SQLite (.db)"}
                </Button>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
