import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Camera,
  Check,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { memoryApi, type TravelMemory } from "../api/memoryApi";
import { EmptyState, ErrorState, LoadingRows } from "./amigo-ui";

type SelectedPreview = {
  id: string;
  file: File;
  previewUrl: string;
};

export function TravelMemoriesGallery({
  usernameOrId,
  isOwner,
  onCountChange,
}: {
  usernameOrId: string;
  isOwner: boolean;
  onCountChange?: (count: number) => void;
}) {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<SelectedPreview[]>([]);
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [uploadError, setUploadError] = useState("");

  const [lightboxMemory, setLightboxMemory] = useState<TravelMemory | null>(
    null,
  );
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionDraft, setCaptionDraft] = useState("");

  const queryKey = ["travel-memories", usernameOrId] as const;

  const memoriesQuery = useQuery({
    queryKey,
    enabled: Boolean(usernameOrId),
    retry: false,
    queryFn: () => memoryApi.getUserMemories(usernameOrId),
  });

  const memories = memoriesQuery.data ?? [];

  useEffect(() => {
    onCountChange?.(memories.length);
  }, [memories.length, onCountChange]);

  useEffect(() => {
    return () => {
      for (const item of selectedFiles) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [selectedFiles]);

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      nextCaption,
    }: {
      id: string | number;
      nextCaption: string;
    }) => memoryApi.updateMemory(id, { caption: nextCaption }),
    onSuccess: (updated) => {
      toast.success("Caption updated.");
      setLightboxMemory(updated);
      setEditingCaption(false);
      void qc.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Could not update caption.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string | number) => memoryApi.deleteMemory(id),
    onSuccess: () => {
      toast.success("Memory deleted.");
      setLightboxMemory(null);
      void qc.invalidateQueries({ queryKey });
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Could not delete memory.",
      );
    },
  });

  const handleFilesSelected = (files: FileList | null) => {
    if (!files?.length) return;
    const next: SelectedPreview[] = Array.from(files).map((file, idx) => ({
      id: `${file.name}-${file.size}-${Date.now()}-${idx}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setSelectedFiles((prev) => [...prev, ...next]);
    setUploadError("");
  };

  const removeSelectedFile = (id: string) => {
    setSelectedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (!selectedFiles.length) {
      setUploadError("Select at least one photo to upload.");
      return;
    }

    setUploadError("");
    setUploadProgress({ done: 0, total: selectedFiles.length });

    let successCount = 0;
    let lastError = "";

    for (let i = 0; i < selectedFiles.length; i += 1) {
      const item = selectedFiles[i];
      const formData = new FormData();
      formData.append("file", item.file);
      if (caption.trim()) formData.append("caption", caption.trim());
      if (location.trim()) formData.append("location", location.trim());
      if (eventName.trim()) formData.append("eventName", eventName.trim());
      if (eventDate.trim()) formData.append("eventDate", eventDate.trim());

      try {
        await memoryApi.uploadMemory(formData);
        successCount += 1;
      } catch (err) {
        lastError =
          err instanceof Error
            ? err.message
            : "Could not upload one or more photos.";
      }
      setUploadProgress({ done: i + 1, total: selectedFiles.length });
    }

    setUploadProgress(null);

    if (successCount > 0) {
      toast.success(
        successCount === 1
          ? "Travel memory uploaded!"
          : `${successCount} travel memories uploaded!`,
      );
      void qc.invalidateQueries({ queryKey });
    }

    if (lastError) {
      setUploadError(lastError);
      return;
    }

    for (const item of selectedFiles) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setSelectedFiles([]);
    setCaption("");
    setLocation("");
    setEventName("");
    setEventDate("");
    setUploadOpen(false);
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="eyebrow">TRAVEL MEMORIES</span>
          <h2 style={{ margin: "4px 0 0", fontSize: 22 }}>
            Photo Gallery ({memories.length})
          </h2>
        </div>

        {isOwner && (
          <button
            type="button"
            className="button button-dark"
            onClick={() => setUploadOpen((prev) => !prev)}
          >
            {uploadOpen ? <X size={16} /> : <Plus size={16} />}
            {uploadOpen ? "Close Upload" : "Add Travel Photos"}
          </button>
        )}
      </div>

      {/* Owner Upload Panel */}
      {isOwner && uploadOpen && (
        <form
          onSubmit={(e) => void handleUploadSubmit(e)}
          className="clan-card space-y-4 p-5"
          style={{ borderRadius: 20 }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            aria-label="Choose travel photos"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = "";
            }}
          />

          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#ddd3c7] bg-[#fbfaf8] p-6 text-center transition hover:border-[#ff6545]"
          >
            <Camera size={24} style={{ color: "#ff6545" }} />
            <strong style={{ fontSize: 15 }}>
              Click to select travel photos
            </strong>
            <span className="subtle" style={{ fontSize: 13 }}>
              Upload multiple JPG, PNG, or WebP photos
            </span>
          </div>

          {selectedFiles.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {selectedFiles.map((item) => (
                <div
                  key={item.id}
                  className="relative aspect-square overflow-hidden rounded-xl border border-[#e7dfd6]"
                >
                  <img
                    src={item.previewUrl}
                    alt="Selected preview"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Remove selected photo"
                    onClick={() => removeSelectedFile(item.id)}
                    style={{
                      position: "absolute",
                      top: 6,
                      right: 6,
                      width: 26,
                      height: 26,
                      borderRadius: "50%",
                      background: "rgba(24, 23, 21, 0.85)",
                      color: "#fff",
                      display: "grid",
                      placeItems: "center",
                      border: "none",
                      cursor: "pointer",
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Caption</span>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Sunset trek with new Amigos..."
                style={{
                  minHeight: 42,
                  border: "1px solid #ddd3c7",
                  borderRadius: 12,
                  padding: "0 12px",
                }}
              />
            </label>

            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Location</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Manali, Himachal Pradesh"
                style={{
                  minHeight: 42,
                  border: "1px solid #ddd3c7",
                  borderRadius: 12,
                  padding: "0 12px",
                }}
              />
            </label>

            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                Event / Trip Name
              </span>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="e.g. Weekend Mountain Meetup"
                style={{
                  minHeight: 42,
                  border: "1px solid #ddd3c7",
                  borderRadius: 12,
                  padding: "0 12px",
                }}
              />
            </label>

            <label style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                Event Date (optional)
              </span>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                style={{
                  minHeight: 42,
                  border: "1px solid #ddd3c7",
                  borderRadius: 12,
                  padding: "0 12px",
                }}
              />
            </label>
          </div>

          {uploadProgress && (
            <div
              role="status"
              className="flex items-center gap-2 text-sm text-[#36332e]"
            >
              <Loader2 size={15} className="animate-spin" />
              Uploading photo {uploadProgress.done} of {uploadProgress.total}…
            </div>
          )}

          {uploadError && (
            <p role="alert" style={{ margin: 0, fontSize: 13, color: "#9f1f1f" }}>
              {uploadError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="button button-light"
              onClick={() => setUploadOpen(false)}
              disabled={Boolean(uploadProgress)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button button-dark"
              disabled={Boolean(uploadProgress) || selectedFiles.length === 0}
            >
              <Upload size={15} />
              {uploadProgress
                ? "Uploading…"
                : `Upload ${selectedFiles.length || ""} ${selectedFiles.length === 1 ? "Photo" : "Photos"}`}
            </button>
          </div>
        </form>
      )}

      {/* Gallery Grid */}
      {memoriesQuery.isLoading ? (
        <LoadingRows count={3} />
      ) : memoriesQuery.isError ? (
        <div>
          <ErrorState retry={() => void memoriesQuery.refetch()} />
          {memoriesQuery.error instanceof Error && (
            <p className="subtle" style={{ textAlign: "center", marginTop: 8 }}>
              {memoriesQuery.error.message}
            </p>
          )}
        </div>
      ) : memories.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {memories.map((memory) => (
            <button
              key={String(memory.id)}
              type="button"
              onClick={() => {
                setLightboxMemory(memory);
                setEditingCaption(false);
                setCaptionDraft(memory.caption ?? "");
              }}
              className="group relative aspect-square w-full overflow-hidden rounded-2xl border border-[#e7dfd6] bg-[#f3efe7] p-0 text-left"
              style={{ cursor: "pointer" }}
            >
              <img
                src={memory.imageUrl}
                alt={memory.caption || memory.eventName || "Travel memory"}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-3.5 text-white opacity-95 transition sm:opacity-0 sm:group-hover:opacity-100">
                {memory.caption && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 13,
                      fontWeight: 600,
                      lineHeight: 1.3,
                    }}
                  >
                    {memory.caption}
                  </p>
                )}
                {(memory.location || memory.eventName) && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 11,
                      opacity: 0.9,
                      marginTop: 4,
                    }}
                  >
                    <MapPin size={12} />
                    {[memory.location, memory.eventName]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No travel memories yet"
          text={
            isOwner
              ? "Share photos from your events and trips to build your gallery."
              : "No public travel photos shared yet."
          }
        />
      )}

      {/* Lightbox Modal */}
      {lightboxMemory && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
          onClick={() => setLightboxMemory(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Travel memory"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-[780px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
          >
            <div className="relative bg-[#181715]">
              <img
                src={lightboxMemory.imageUrl}
                alt={lightboxMemory.caption || "Travel memory"}
                className="max-h-[60vh] w-full object-contain"
              />
              <button
                type="button"
                aria-label="Close photo"
                onClick={() => setLightboxMemory(null)}
                style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  width: 34,
                  height: 34,
                  borderRadius: "50%",
                  background: "rgba(24, 23, 21, 0.8)",
                  color: "#fff",
                  display: "grid",
                  placeItems: "center",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 p-5">
              {editingCaption && isOwner ? (
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={captionDraft}
                    onChange={(e) => setCaptionDraft(e.target.value)}
                    placeholder="Write a caption..."
                    className="flex-1 rounded-xl border border-[#ddd3c7] px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    className="button button-dark"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: lightboxMemory.id,
                        nextCaption: captionDraft.trim(),
                      })
                    }
                  >
                    <Check size={14} /> Save
                  </button>
                  <button
                    type="button"
                    className="button button-light"
                    onClick={() => setEditingCaption(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>
                  {lightboxMemory.caption || "No caption"}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#69738d]">
                {lightboxMemory.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={13} /> {lightboxMemory.location}
                  </span>
                )}
                {lightboxMemory.eventName && (
                  <span className="inline-flex items-center gap-1">
                    <Camera size={13} /> {lightboxMemory.eventName}
                  </span>
                )}
                {lightboxMemory.eventDate && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays size={13} /> {lightboxMemory.eventDate}
                  </span>
                )}
              </div>

              {isOwner && !editingCaption && (
                <div className="flex flex-wrap gap-2 border-t border-[#ece6de] pt-3">
                  <button
                    type="button"
                    className="button button-light"
                    onClick={() => {
                      setCaptionDraft(lightboxMemory.caption ?? "");
                      setEditingCaption(true);
                    }}
                  >
                    <Pencil size={14} /> Edit Caption
                  </button>
                  <button
                    type="button"
                    className="button button-light"
                    style={{ color: "#9f1f1f" }}
                    disabled={deleteMutation.isPending}
                    onClick={() => {
                      if (window.confirm("Delete this travel memory?")) {
                        deleteMutation.mutate(lightboxMemory.id);
                      }
                    }}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
