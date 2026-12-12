import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Database,
  Download,
  Lock,
  Pencil,
  Plus,
  QrCode,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/apiClient";
import {
  getActivePushEndpoint,
  isPushSupported,
  subscribeDevicePush,
  unsubscribeDevicePush,
} from "@/lib/pushClient";
import type { AuthStatus, Category, HouseholdMember } from "@/types/planner";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authStatus: AuthStatus;
  categories: Category[];
  activeMemberId: string | null;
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
  activeMemberId,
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
  const [importing, setImporting] = useState(false);
  const [appQrDataUrl, setAppQrDataUrl] = useState<string | null>(null);
  const [caQrDataUrl, setCaQrDataUrl] = useState<string | null>(null);
  const [devicePushActive, setDevicePushActive] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  const allMembersQuery = useQuery({
    queryKey: ["members", "all"],
    queryFn: () => api.members.list(true),
    enabled: open,
  });

  const lanInfoQuery = useQuery({
    queryKey: ["system", "lan-info"],
    queryFn: api.system.getLanInfo,
    enabled: open,
  });

  const pushStatusQuery = useQuery({
    queryKey: ["push", "status"],
    queryFn: api.push.status,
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
    void getActivePushEndpoint().then((ep) => setDevicePushActive(!!ep));
  }, [open, authStatus]);

  useEffect(() => {
    if (!open || !lanInfoQuery.data) return;
    let cancelled = false;
    void QRCode.toDataURL(lanInfoQuery.data.recommendedUrl, { width: 168, margin: 1 })
      .then((url) => {
        if (!cancelled) setAppQrDataUrl(url);
      })
      .catch(() => undefined);

    if (lanInfoQuery.data.rootCaUrl) {
      void QRCode.toDataURL(lanInfoQuery.data.rootCaUrl, { width: 168, margin: 1 })
        .then((url) => {
          if (!cancelled) setCaQrDataUrl(url);
        })
        .catch(() => undefined);
    } else {
      setCaQrDataUrl(null);
    }

    return () => {
      cancelled = true;
    };
  }, [open, lanInfoQuery.data]);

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

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!window.confirm("Restore this JSON backup? Current household tasks, shopping items, notes, bills, meals, and inventory will be replaced.")) {
      return;
    }

    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const summary = await api.backup.importJson(parsed);
      await allMembersQuery.refetch();
      await onChanged();
      toast.success(
        `Restored ${summary.tasksCount} tasks, ${summary.shoppingCount} shopping items, ${summary.notesCount} notes, ${summary.billsCount} bills.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to import JSON backup");
    } finally {
      setImporting(false);
    }
  };

  const handleTogglePush = async () => {
    if (!pushStatusQuery.data?.publicKey) return;
    setPushBusy(true);
    try {
      if (devicePushActive) {
        await unsubscribeDevicePush();
        setDevicePushActive(false);
        toast.success("Push notifications disabled on this device");
      } else {
        await subscribeDevicePush(pushStatusQuery.data.publicKey, activeMemberId);
        setDevicePushActive(true);
        toast.success("Push notifications enabled on this device");
      }
      await pushStatusQuery.refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update push subscription");
    } finally {
      setPushBusy(false);
    }
  };

  const handleDigestHourChange = async (val: string) => {
    setPushBusy(true);
    try {
      const hour = val === "" ? null : Number(val);
      await api.push.updateSettings(hour);
      await pushStatusQuery.refetch();
      toast.success(hour === null ? "Morning summary disabled" : `Morning summary set to ${hour}:00`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update morning summary");
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushBusy(true);
    try {
      const res = await api.push.sendTest();
      if (res.sent > 0) {
        toast.success(`Sent test notification to ${res.sent} device(s)`);
      } else {
        toast.error("No active push subscriptions received the test notification.");
      }
      await pushStatusQuery.refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to send test notification");
    } finally {
      setPushBusy(false);
    }
  };

  const allMembers = allMembersQuery.data ?? [];
  const pushSupported = isPushSupported();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Household Settings</DialogTitle>
          <DialogDescription>
            Manage household members, categories, phone onboarding, notifications, and backups.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="members">
          <TabsList className="w-full grid grid-cols-2 sm:grid-cols-4 h-auto gap-1">
            <TabsTrigger value="members">Members</TabsTrigger>
            <TabsTrigger value="categories">Categories</TabsTrigger>
            <TabsTrigger value="security">Home &amp; Backup</TabsTrigger>
            <TabsTrigger value="phone">Phone &amp; Push</TabsTrigger>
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
                <p className="text-sm font-medium">Backup &amp; Restore</p>
                <p className="text-xs text-muted-foreground">
                  Export your household data or restore a previously exported JSON backup.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={downloading !== null || importing}
                  onClick={() => handleDownloadBackup("json")}
                >
                  <Download className="h-4 w-4" />
                  {downloading === "json" ? "Exporting..." : "Export JSON"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={downloading !== null || importing}
                  onClick={() => handleDownloadBackup("sqlite")}
                >
                  <Database className="h-4 w-4" />
                  {downloading === "sqlite" ? "Exporting..." : "Download SQLite (.db)"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleImportFile}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={downloading !== null || importing}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" />
                  {importing ? "Restoring..." : "Restore JSON"}
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="phone" className="space-y-4">
            <div className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-primary" />
                <div>
                  <p className="text-sm font-medium">Phone Setup (Scan QR)</p>
                  <p className="text-xs text-muted-foreground">
                    Scan with your phone camera on the same Wi-Fi to open or trust HTTPS.
                  </p>
                </div>
              </div>

              {lanInfoQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">Detecting LAN address...</p>
              ) : lanInfoQuery.data ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-border bg-card p-3 flex flex-col items-center text-center gap-2">
                      <span className="text-xs font-semibold">1. Open Home Planner</span>
                      {appQrDataUrl && (
                        <img src={appQrDataUrl} alt="App URL QR code" className="h-36 w-36 rounded-lg" />
                      )}
                      <code className="text-[11px] text-primary break-all">
                        {lanInfoQuery.data.recommendedUrl}
                      </code>
                    </div>

                    {lanInfoQuery.data.rootCaUrl && (
                      <div className="rounded-xl border border-border bg-card p-3 flex flex-col items-center text-center gap-2">
                        <span className="text-xs font-semibold">2. Install HTTPS Root CA</span>
                        {caQrDataUrl && (
                          <img src={caQrDataUrl} alt="Root CA QR code" className="h-36 w-36 rounded-lg" />
                        )}
                        <a
                          href={lanInfoQuery.data.rootCaUrl}
                          className="text-[11px] text-primary hover:underline break-all"
                        >
                          Download rootCA.crt
                        </a>
                      </div>
                    )}
                  </div>

                  {lanInfoQuery.data.rootCaUrl && (
                    <div className="rounded-lg border border-border bg-card/70 p-2.5 text-[11px] text-muted-foreground space-y-1">
                      <p className="font-semibold text-foreground">How to install the downloaded CA file:</p>
                      <p>
                        <strong>Android (11+):</strong> Don&apos;t tap the file in Downloads. Open{" "}
                        <strong>Settings</strong>, search <strong>CA certificate</strong> (or{" "}
                        <strong>Install a certificate</strong>), tap <strong>Install anyway</strong>,
                        and pick <code>homeplanner-rootCA.crt</code> from Downloads.
                      </p>
                      <p>
                        <strong>iPhone / iPad:</strong> Download in Safari, install under{" "}
                        <strong>Settings → General → VPN &amp; Device Management</strong>, then enable it in{" "}
                        <strong>Settings → General → About → Certificate Trust Settings</strong>.
                      </p>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-primary" />
                  <div>
                    <p className="text-sm font-medium">Web Push Reminders</p>
                    <p className="text-xs text-muted-foreground">
                      Due-time task alerts and morning summaries ({pushStatusQuery.data?.subscriptionCount ?? 0} device(s)).
                    </p>
                  </div>
                </div>
              </div>

              {!pushSupported ? (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                  Web Push requires opening Home Planner over trusted <strong>HTTPS</strong> (e.g.,{" "}
                  <code>{lanInfoQuery.data?.httpsUrl ?? "https://<LAN-IP>:8443"}</code>).
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={devicePushActive ? "outline" : "default"}
                      disabled={pushBusy || !pushStatusQuery.data?.publicKey}
                      onClick={() => void handleTogglePush()}
                    >
                      {devicePushActive ? (
                        <>
                          <BellOff className="h-4 w-4" />
                          Disable on This Device
                        </>
                      ) : (
                        <>
                          <Bell className="h-4 w-4" />
                          Enable on This Device
                        </>
                      )}
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pushBusy || (pushStatusQuery.data?.subscriptionCount ?? 0) === 0}
                      onClick={() => void handleSendTestPush()}
                    >
                      <Send className="h-4 w-4" />
                      Send Test
                    </Button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="digest-hour" className="text-xs">
                      Daily Morning Summary
                    </Label>
                    <SelectField
                      id="digest-hour"
                      className="w-36 h-8 text-xs"
                      disabled={pushBusy}
                      value={
                        pushStatusQuery.data?.morningDigestHour === null ||
                        pushStatusQuery.data?.morningDigestHour === undefined
                          ? ""
                          : String(pushStatusQuery.data.morningDigestHour)
                      }
                      onChange={(e) => void handleDigestHourChange(e.target.value)}
                    >
                      <option value="">Disabled</option>
                      <option value="6">6:00 AM</option>
                      <option value="7">7:00 AM</option>
                      <option value="8">8:00 AM</option>
                      <option value="9">9:00 AM</option>
                      <option value="10">10:00 AM</option>
                    </SelectField>
                  </div>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
