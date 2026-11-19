"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { ImagePlus, Link2, Loader2, Lock, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { RefImage } from "@/ui/ref-image";
import { uploadDrawingAction } from "./actions";

const ACCEPT = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

interface Props {
  reference: { id: string; title: string; thumbnailUrl: string; url: string } | null;
}

/** Drag-and-drop upload with an instant preview, side by side with the reference it was drawn from. */
export function UploadForm({ reference }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const accept = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!ACCEPT.includes(file.type)) return setError("Use a PNG, JPEG or WebP image.");
    if (file.size > MAX_BYTES) return setError("That file is over 10 MB.");
    setPreview(URL.createObjectURL(file));
    setFileName(file.name);
  };

  const clear = () => {
    if (inputRef.current) inputRef.current.value = "";
    setPreview(null);
    setFileName("");
  };

  return (
    <form action={uploadDrawingAction} className="dd-rise space-y-6" style={{ ["--d" as string]: 1 }}>
      {reference ? <input type="hidden" name="referenceId" value={reference.id} /> : null}

      <div className={cn("grid gap-4", reference && "sm:grid-cols-2")}>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files[0];
            if (file && inputRef.current) {
              const dt = new DataTransfer();
              dt.items.add(file);
              inputRef.current.files = dt.files;
            }
            accept(file);
          }}
          className={cn(
            "relative flex aspect-[4/5] cursor-pointer flex-col items-center justify-center gap-3 overflow-hidden rounded-[2rem] border-2 border-dashed text-center transition-all",
            dragging ? "scale-[1.01] border-primary bg-accent" : "border-border bg-card hover:border-foreground/40",
          )}
        >
          <input
            ref={inputRef}
            name="file"
            type="file"
            accept={ACCEPT.join(",")}
            required
            className="sr-only"
            onChange={(e) => accept(e.target.files?.[0])}
          />
          {preview ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Your drawing" className="absolute inset-0 h-full w-full object-contain p-3" />
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  clear();
                }}
                aria-label="Remove file"
                className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur"
              >
                <X className="h-4 w-4" />
              </button>
              <span className="absolute inset-x-3 bottom-3 truncate rounded-full bg-black/60 px-3 py-1 text-xs text-white backdrop-blur">
                {fileName}
              </span>
            </>
          ) : (
            <>
              <span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground">
                <ImagePlus className="h-6 w-6" />
              </span>
              <span className="font-serif text-2xl">Drop your drawing</span>
              <span className="text-sm text-muted-foreground">or click to choose a file</span>
            </>
          )}
        </label>

        {reference ? (
          <div className="relative overflow-hidden rounded-[2rem] bg-muted">
            <RefImage src={reference.thumbnailUrl} fallbackSrc={reference.url} alt={reference.title} eager className="h-full w-full object-cover" />
            <span className="absolute inset-x-3 bottom-3 flex items-center gap-1.5 truncate rounded-full bg-black/60 px-3 py-1 text-xs text-white backdrop-blur">
              <Link2 className="h-3 w-3 shrink-0" /> Drawn from {reference.title}
            </span>
          </div>
        ) : null}
      </div>

      {error ? <p className="rounded-2xl bg-accent px-4 py-2.5 text-sm">{error}</p> : null}

      <label className="block space-y-2">
        <span className="text-sm font-semibold">Title</span>
        <Input name="title" placeholder="Gesture study, 2 min" />
      </label>

      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-3xl border border-border bg-card p-4">
        <span className="flex items-center gap-3">
          <Lock className="h-4 w-4 text-muted-foreground" />
          <span>
            <span className="block text-sm font-semibold">Public</span>
            <span className="block text-xs text-muted-foreground">Others can see, like and comment on it.</span>
          </span>
        </span>
        <input type="checkbox" name="isPublic" defaultChecked className="peer sr-only" />
        <span className="relative h-7 w-12 shrink-0 rounded-full bg-muted transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-card after:shadow after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-accent" />
      </label>

      <Submit disabled={!preview} />
    </form>
  );
}

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={disabled || pending}>
      {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
      {pending ? "Uploading…" : "Pin it to my sketchbook"}
    </Button>
  );
}
