import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Maximize, Upload } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button, Modal, Notice, Photo } from "../../components/ui";
import { allowedImages, evidenceStorage } from "../../services/evidence";
import type { Day } from "../../types/domain";
import { encode } from "./compress";
function compressImage(file: File, progress: (n: number) => void): Promise<Blob> {
  if (!allowedImages.includes(file.type) || !file.size)
    return Promise.reject(Error("Choose a JPEG, PNG, or WebP image."));
  if (file.size > 40_000_000)
    return Promise.reject(Error("Select an original smaller than 40 MB."));
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined")
    return encode(file, progress);
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./image.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data }: MessageEvent<{ progress?: number; blob?: Blob; error?: string }>) => {
      if (data.progress !== undefined) progress(data.progress);
      if (data.blob) {
        w.terminate();
        resolve(data.blob);
      }
      if (data.error) {
        w.terminate();
        reject(Error(data.error));
      }
    };
    w.onerror = () => {
      w.terminate();
      void encode(file, progress).then(resolve, reject);
    };
    w.postMessage(file);
  });
}
const kb = (n: number) => `${(n / 1000).toFixed(1)} KB`;
export function useBlobUrl(blob?: Blob) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : ""), [blob]);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  return url;
}
export function EvidencePicker({
  value,
  onChange,
  onBusy,
}: {
  value?: Blob;
  onChange: (b?: Blob) => void;
  onBusy: (b: boolean) => void;
}) {
  const file = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null),
    run = useRef(0);
  const [progress, setProgress] = useState(0),
    [original, setOriginal] = useState(0),
    [error, setError] = useState(""),
    [processing, setProcessing] = useState(false);
  const url = useBlobUrl(value);
  async function select(f?: File) {
    if (!f) return;
    const current = ++run.current;
    setProgress(0);
    setError("");
    setOriginal(f.size);
    onChange(undefined);
    setProcessing(true);
    onBusy(true);
    try {
      const blob = await compressImage(f, (p) => {
        if (run.current === current) setProgress(p);
      });
      if (run.current === current) onChange(blob);
    } catch (e) {
      if (run.current === current) setError((e as Error).message);
    } finally {
      if (run.current === current) {
        setProcessing(false);
        onBusy(false);
      }
    }
  }
  return (
    <div className="grid gap-3 rounded-lg border border-dashed border-line p-3">
      <div>
        <p className="font-bold">
          Clock evidence <span className="text-accent">*</span>
        </p>
        <p className="mt-1 text-muted">
          JPEG, PNG, or WebP. Make sure the clock is readable, and avoid confidential information.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => file.current?.click()}>
          <Upload size={16} />
          {value ? "Replace image" : "Select image"}
        </Button>
        <Button onClick={() => camera.current?.click()}>
          <Camera size={16} /> Capture photo
        </Button>
      </div>
      <input
        className="sr-only"
        tabIndex={-1}
        aria-label="Evidence file"
        ref={file}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          void select(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        className="sr-only"
        tabIndex={-1}
        aria-label="Camera evidence file"
        ref={camera}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={(e) => {
          void select(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {processing && (
        <div>
          <p>Compressing evidence: {progress}%</p>
          <progress className="w-full" value={progress} max={100} />
        </div>
      )}
      {error && <Notice>{error}</Notice>}
      {value && (
        <>
          <Photo
            src={url}
            alt="Selected clock evidence preview"
            className="h-40 w-full rounded-lg object-contain"
          />
          <p className="text-muted">
            Original: {kb(original)} · Compressed: {kb(value.size)} · Reduction:{" "}
            {(((original - value.size) / original) * 100).toFixed(1)}%
          </p>
        </>
      )}
    </div>
  );
}
function useEvidence(key?: string) {
  return useQuery({
    queryKey: ["evidence", key],
    queryFn: async () => (await evidenceStorage.get(key!)) ?? null,
    enabled: !!key,
  });
}
export function EvidenceThumb({
  evidenceKey,
  onClick,
  label,
}: {
  evidenceKey?: string;
  onClick: () => void;
  label: string;
}) {
  const q = useEvidence(evidenceKey),
    url = useBlobUrl(q.data ?? undefined);
  return !evidenceKey ? (
    <span className="text-muted">—</span>
  ) : (
    <Button aria-label={label} onClick={onClick} className="p-0.5">
      {url ? (
        <Photo src={url} alt="" className="size-10 rounded object-cover" />
      ) : q.isPending ? (
        "Loading…"
      ) : (
        "View"
      )}
    </Button>
  );
}
export function EvidenceViewer({
  day,
  side,
  onClose,
}: {
  day: Day;
  side: "in" | "out";
  onClose: () => void;
}) {
  const [active, setActive] = useState(side),
    [zoom, setZoom] = useState(1),
    [fullscreen, setFullscreen] = useState(false);
  const image = active === "in" ? day.inImage : day.outImage;
  const q = useEvidence(image?.key),
    url = useBlobUrl(q.data ?? undefined);
  return (
    <Modal title="Clock evidence" open onOpenChange={(v) => !v && onClose()}>
      <div className="mb-3 flex flex-wrap gap-2" aria-label="Evidence type">
        {(["in", "out"] as const).map((v) => (
          <Button
            key={v}
            aria-pressed={active === v}
            onClick={() => {
              setActive(v);
              setZoom(1);
            }}
          >
            Clock {v}
          </Button>
        ))}
      </div>
      {image && q.isPending ? (
        <Notice>Loading evidence…</Notice>
      ) : !url ? (
        <Notice>
          {q.isError
            ? "Evidence storage is unavailable."
            : "No image is available for this event. Seeded attendance does not use fabricated clock evidence."}
        </Notice>
      ) : (
        <>
          <div
            className={`${fullscreen ? "fixed inset-2 z-50 h-auto bg-surface" : "max-h-80"} overflow-auto rounded-lg border border-line p-2`}
          >
            {fullscreen && <Button onClick={() => setFullscreen(false)}>Exit fullscreen</Button>}
            <img
              src={url}
              alt={`Clock ${active} evidence for ${day.date}`}
              style={{ width: `${zoom * 100}%`, maxWidth: "none" }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>
              −
            </Button>
            <span>{zoom * 100}%</span>
            <Button aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>
              +
            </Button>
            <Button onClick={() => setFullscreen(!fullscreen)}>
              <Maximize size={16} /> Fullscreen
            </Button>
            <span className="text-muted">
              {kb(image?.bytes ?? 0)} · Revision {image?.revision}
            </span>
          </div>
        </>
      )}
    </Modal>
  );
}
