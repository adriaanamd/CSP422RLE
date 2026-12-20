import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, Maximize, Upload } from "lucide-react";
import { Button, Modal, Notice, Photo } from "../../components/ui";
import { allowedImages, evidenceStorage } from "../../services/evidence";
import type { Day } from "../../types/domain";
import { encode } from "./compress";

type WorkerResponse = {
  progress?: number;
  blob?: Blob;
  error?: string;
};

type EvidencePickerProps = {
  value?: Blob;
  onChange: (blob?: Blob) => void;
  onBusy: (busy: boolean) => void;
};

function compressImage(file: File, progress: (value: number) => void): Promise<Blob> {
  if (!allowedImages.includes(file.type) || !file.size) {
    return Promise.reject(Error("Choose a JPEG, PNG, or WebP image."));
  }

  if (file.size > 40_000_000) {
    return Promise.reject(Error("Select an original smaller than 40 MB."));
  }

  const canUseWorker = typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined";

  if (!canUseWorker) {
    return encode(file, progress);
  }

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./image.worker.ts", import.meta.url), {
      type: "module",
    });

    const finish = (callback: () => void) => {
      worker.terminate();
      callback();
    };

    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if (data.progress !== undefined) {
        progress(data.progress);
      }

      if (data.blob) {
        finish(() => resolve(data.blob!));
      }

      if (data.error) {
        finish(() => reject(Error(data.error)));
      }
    };

    worker.onerror = () => {
      finish(() => {
        void encode(file, progress).then(resolve, reject);
      });
    };

    worker.postMessage(file);
  });
}

function kilobytes(bytes: number): string {
  return `${(bytes / 1000).toFixed(1)} KB`;
}

export function useBlobUrl(blob?: Blob): string {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : ""), [blob]);

  useEffect(() => {
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [url]);

  return url;
}

export function EvidencePicker({ value, onChange, onBusy }: EvidencePickerProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const run = useRef(0);

  const [progress, setProgress] = useState(0);
  const [original, setOriginal] = useState(0);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const previewUrl = useBlobUrl(value);

  async function selectFile(file?: File): Promise<void> {
    if (!file) {
      return;
    }

    const currentRun = ++run.current;

    setProgress(0);
    setError("");
    setOriginal(file.size);
    setProcessing(true);
    onChange(undefined);
    onBusy(true);

    try {
      const blob = await compressImage(file, (value) => {
        if (run.current === currentRun) {
          setProgress(value);
        }
      });

      if (run.current === currentRun) {
        onChange(blob);
      }
    } catch (cause) {
      if (run.current === currentRun) {
        const message = cause instanceof Error ? cause.message : "Image processing failed.";
        setError(message);
      }
    } finally {
      if (run.current === currentRun) {
        setProcessing(false);
        onBusy(false);
      }
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    void selectFile(event.target.files?.[0]);
    event.target.value = "";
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

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button
          className="px-2.5 text-xs whitespace-nowrap sm:px-4 sm:text-sm"
          onClick={() => fileInput.current?.click()}
        >
          <Upload size={16} className="shrink-0" />
          {value ? "Replace image" : "Select image"}
        </Button>
        <Button
          className="px-2.5 text-xs whitespace-nowrap sm:px-4 sm:text-sm"
          onClick={() => cameraInput.current?.click()}
        >
          <Camera size={16} className="shrink-0" /> Capture photo
        </Button>
      </div>

      <input
        className="sr-only"
        tabIndex={-1}
        aria-label="Evidence file"
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
      />
      <input
        className="sr-only"
        tabIndex={-1}
        aria-label="Camera evidence file"
        ref={cameraInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFileChange}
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
            src={previewUrl}
            alt="Selected clock evidence preview"
            className="h-40 w-full rounded-lg object-contain"
          />
          <p className="text-muted">
            Original: {kilobytes(original)} · Compressed: {kilobytes(value.size)} · Reduction:{" "}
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
    enabled: Boolean(key),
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
  const query = useEvidence(evidenceKey);
  const url = useBlobUrl(query.data ?? undefined);

  if (!evidenceKey) {
    return <span className="text-muted">—</span>;
  }

  return (
    <Button aria-label={label} onClick={onClick} className="p-0.5">
      {url ? (
        <Photo src={url} alt="" className="size-10 rounded object-cover" />
      ) : query.isPending ? (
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
  const [active, setActive] = useState(side);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const image = active === "in" ? day.inImage : day.outImage;
  const query = useEvidence(image?.key);
  const url = useBlobUrl(query.data ?? undefined);

  return (
    <Modal title="Clock evidence" open onOpenChange={(open) => !open && onClose()}>
      <div className="mb-3 flex flex-wrap gap-2" aria-label="Evidence type">
        {(["in", "out"] as const).map((value) => (
          <Button
            key={value}
            aria-pressed={active === value}
            onClick={() => {
              setActive(value);
              setZoom(1);
            }}
          >
            Clock {value}
          </Button>
        ))}
      </div>

      {image && query.isPending ? (
        <Notice>Loading evidence…</Notice>
      ) : !url ? (
        <Notice>
          {query.isError
            ? "Evidence storage is unavailable."
            : "No image is available for this event. Seeded attendance does not use fabricated clock evidence."}
        </Notice>
      ) : (
        <>
          <div
            className={`${fullscreen ? "fixed inset-0 z-50 h-auto rounded-none bg-surface p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:inset-2 sm:rounded-lg" : "max-h-72 rounded-lg p-2 sm:max-h-80"} overflow-auto border border-line`}
          >
            {fullscreen && (
              <Button className="sticky top-0 left-0 mb-2" onClick={() => setFullscreen(false)}>
                Exit fullscreen
              </Button>
            )}
            <img
              src={url}
              alt={`Clock ${active} evidence for ${day.date}`}
              style={{ width: `${zoom * 100}%`, maxWidth: "none" }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 sm:gap-3">
            <Button
              aria-label="Zoom out"
              className="size-11 px-0"
              disabled={zoom <= 1}
              onClick={() => setZoom(zoom - 0.5)}
            >
              −
            </Button>
            <span className="min-w-12 text-center text-sm font-medium">{zoom * 100}%</span>
            <Button
              aria-label="Zoom in"
              className="size-11 px-0"
              disabled={zoom >= 3}
              onClick={() => setZoom(zoom + 0.5)}
            >
              +
            </Button>
            <Button onClick={() => setFullscreen(!fullscreen)}>
              <Maximize size={16} /> Fullscreen
            </Button>
            <span className="w-full text-xs text-muted sm:w-auto sm:text-sm">
              {kilobytes(image?.bytes ?? 0)} · Revision {image?.revision}
            </span>
          </div>
        </>
      )}
    </Modal>
  );
}
