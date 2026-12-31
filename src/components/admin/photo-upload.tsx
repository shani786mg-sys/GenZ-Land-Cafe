"use client";

import { ImageUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { button } from "@/components/ui/button";
import { adminApi, failure, notify } from "@/lib/admin/client";
import { namedAfterAnother, shrinkPhoto } from "@/lib/admin/photo";

/**
 * Pick, look, then save. Shown the way customers will see it: whole photo, never
 * cropped, on the same background.
 */
export function PhotoUpload<T>({
  path,
  slug,
  name,
  current,
  others = [],
  onSaved,
  onPick,
  removable = false,
  withoutPhoto = "Customers will see an illustration instead.",
}: {
  /** Where the photo goes, e.g. /products/plain-fries/image */
  path: string;
  slug: string;
  name: string;
  current: string | null;
  others?: string[];
  onSaved?: (data: T) => void;
  /** For an item that isn't saved yet: hands over the photo instead of sending it */
  onPick?: (photo: Blob | null) => void;
  removable?: boolean;
  /** What removing the photo means for customers */
  withoutPhoto?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ blob: Blob; url: string; warning: boolean } | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const url = picked?.url;
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  const choose = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    setError(undefined);
    setBusy(true);
    const blob = await shrinkPhoto(file);
    setBusy(false);
    if (!blob) return setError("This file can't be read as a photo. Use a JPG, PNG or WebP.");
    setPicked({ blob, url: URL.createObjectURL(blob), warning: namedAfterAnother(file.name, slug, others) });
    onPick?.(blob);
  };

  const send = async (options: { method: "PUT" | "DELETE"; file?: Blob }, done: string) => {
    setBusy(true);
    setError(undefined);
    const result = await adminApi<T>(path, {
      ...options,
      headers: options.file ? { "Content-Type": options.file.type } : undefined,
    });
    setBusy(false);
    if (!result.ok) return setError(failure(result));
    setPicked(null);
    notify(done);
    onSaved?.(result.data);
  };

  const shown = picked?.url ?? current;
  return (
    // Positioned, so the hidden file field can't push the panel around it out of place
    <div className="relative">
      <div className="relative flex aspect-5/4 items-center justify-center overflow-hidden rounded-sm border border-border bg-background">
        {shown ? (
          // A local preview or one of our own files, so there is nothing to optimize.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={`${picked ? "New photo" : "Photo"} for ${name}`} className="absolute inset-0 size-full object-contain" />
        ) : (
          <span className="text-sm text-muted">No photo yet</span>
        )}
      </div>
      {picked?.warning && (
        <p className="mt-2 text-sm font-semibold text-primary">
          This file is named after a different item. Check it really shows {name}.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        aria-label={`Photo file for ${name}`}
        tabIndex={-1}
        className="sr-only"
        onChange={(e) => void choose(e.target.files?.[0])}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {picked ? (
          <>
            {!onPick && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void send({ method: "PUT", file: picked.blob }, `Photo saved for ${name}.`)}
                className={button("primary", "sm", "flex-1")}
              >
                {busy ? "Saving…" : "Save photo"}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPicked(null);
                onPick?.(null);
              }}
              className={button("outline", "sm")}
            >
              Discard
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              aria-label={`${current ? "Replace" : "Choose"} the photo for ${name}`}
              onClick={() => input.current?.click()}
              className={button("outline", "sm", "flex-1")}
            >
              <ImageUp size={18} aria-hidden />
              {busy ? "Reading…" : current ? "Replace photo" : "Choose photo"}
            </button>
            {removable && current && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Remove the photo of ${name}? ${withoutPhoto}`))
                    void send({ method: "DELETE" }, `Photo removed from ${name}.`);
                }}
                className={button("dangerQuiet", "sm")}
              >
                Remove
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
