import { useState } from "react";
import { ExternalLink, Pencil, Pin, Plus, Search, StickyNote, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { HomeNote } from "@/types/planner";

interface NotesPageProps {
  notes: HomeNote[] | undefined;
  isLoading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  onSave: (
    payload: {
      title: string;
      content: string;
      bookmarkUrl: string | null;
      tag: string | null;
      isPinned: boolean;
    },
    existingId?: string
  ) => Promise<void>;
  onTogglePin: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function NotesPage({
  notes,
  isLoading,
  search,
  onSearchChange,
  onSave,
  onTogglePin,
  onDelete,
}: NotesPageProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeNote | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [bookmarkUrl, setBookmarkUrl] = useState("");
  const [tag, setTag] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setContent("");
    setBookmarkUrl("");
    setTag("");
    setIsPinned(false);
    setModalOpen(true);
  };

  const openEdit = (note: HomeNote) => {
    setEditing(note);
    setTitle(note.title);
    setContent(note.content);
    setBookmarkUrl(note.bookmarkUrl ?? "");
    setTag(note.tag ?? "");
    setIsPinned(note.isPinned);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const rawUrl = bookmarkUrl.trim();
      const normalizedUrl = rawUrl
        ? /^https?:\/\//i.test(rawUrl)
          ? rawUrl
          : `https://${rawUrl}`
        : null;
      await onSave(
        {
          title: title.trim(),
          content: content.trim(),
          bookmarkUrl: normalizedUrl,
          tag: tag.trim() || null,
          isPinned,
        },
        editing?.id
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const allNotes = notes ?? [];
  const pinnedNotes = allNotes.filter((n) => n.isPinned);
  const regularNotes = allNotes.filter((n) => !n.isPinned);

  const renderNoteCard = (note: HomeNote) => (
    <Card key={note.id} className={note.isPinned ? "border-primary/40 bg-accent/30" : ""}>
      <CardHeader className="pb-2 flex-row items-start justify-between space-y-0 gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle className="text-base">{note.title}</CardTitle>
            {note.tag && <Badge variant="secondary">{note.tag}</Badge>}
          </div>
          {note.updatedByMemberName && (
            <p className="text-[11px] text-muted-foreground">
              Updated by {note.updatedByMemberEmoji} {note.updatedByMemberName}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void onTogglePin(note.id)}
            title={note.isPinned ? "Unpin note" : "Pin note"}
          >
            <Pin className={`h-4 w-4 ${note.isPinned ? "text-primary fill-primary" : "text-muted-foreground"}`} />
          </Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => openEdit(note)} title="Edit note">
            <Pencil className="h-4 w-4 text-muted-foreground" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void onDelete(note.id)}
            title="Delete note"
          >
            <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {note.content && (
          <p className="text-sm text-foreground/90 whitespace-pre-wrap break-words">{note.content}</p>
        )}
        {note.bookmarkUrl && (
          <a
            href={note.bookmarkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline break-all"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            {note.bookmarkUrl}
          </a>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <StickyNote className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Home Notes &amp; Bookmarks</h2>
            <p className="text-sm text-muted-foreground">
              Pin Wi-Fi info, utility portals, recipes, and household quick references.
            </p>
          </div>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New Note
        </Button>
      </div>

      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
        <Input
          placeholder="Search notes, tags, or details..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-9"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <div className="h-28 rounded-xl bg-secondary animate-pulse" />
          <div className="h-28 rounded-xl bg-secondary animate-pulse" />
        </div>
      ) : allNotes.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No notes yet. Save household info, emergency numbers, or pinned links here.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {pinnedNotes.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
                Pinned ({pinnedNotes.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{pinnedNotes.map(renderNoteCard)}</div>
            </section>
          )}
          {regularNotes.length > 0 && (
            <section className="space-y-2.5">
              {pinnedNotes.length > 0 && (
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
                  All Notes ({regularNotes.length})
                </h3>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{regularNotes.map(renderNoteCard)}</div>
            </section>
          )}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Note" : "New Home Note"}</DialogTitle>
            <DialogDescription>
              Keep shared notes or handy household bookmarks accessible on every Wi-Fi device.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="note-title">Title</Label>
              <Input
                id="note-title"
                placeholder="e.g., Guest Wi-Fi Password, Vet Contact"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="note-content">Notes</Label>
              <Textarea
                id="note-content"
                rows={4}
                placeholder="Details..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="note-tag">Tag (optional)</Label>
                <Input
                  id="note-tag"
                  placeholder="e.g., Wi-Fi, Utility, Recipe"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="note-url">Bookmark URL (optional)</Label>
                <Input
                  id="note-url"
                  type="text"
                  placeholder="https://... or router.local"
                  value={bookmarkUrl}
                  onChange={(e) => setBookmarkUrl(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-medium">Pin to top</p>
                <p className="text-xs text-muted-foreground">Highlight this note at the top of the Notes tab.</p>
              </div>
              <Switch checked={isPinned} onCheckedChange={setIsPinned} />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !title.trim()}>
                {saving ? "Saving..." : editing ? "Save Changes" : "Save Note"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
