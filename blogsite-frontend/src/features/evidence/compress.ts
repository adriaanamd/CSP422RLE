import { MAX_IMAGE } from "../../services/evidence";

const MAX_ATTEMPTS = 8;
const MAX_DIMENSION = 2400;
const START_PROGRESS = 12;
const ATTEMPT_PROGRESS = 30;
const PROGRESS_STEP = 8;

type Progress = (value: number) => void;
type ImageCanvas = HTMLCanvasElement | OffscreenCanvas;
type ImageContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function createCanvas(width: number, height: number, useWorker: boolean): ImageCanvas {
  if (useWorker) {
    return new OffscreenCanvas(width, height);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function getImageContext(canvas: ImageCanvas): ImageContext {
  const context = canvas.getContext("2d") as ImageContext | null;

  if (!context) {
    throw Error("Image processing is not supported in this browser.");
  }

  return context;
}

function drawImage(image: ImageBitmap, canvas: ImageCanvas, width: number, height: number) {
  const context = getImageContext(canvas);

  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
}

function encodeCanvas(canvas: ImageCanvas, quality: number): Promise<Blob> {
  if ("convertToBlob" in canvas) {
    return canvas.convertToBlob({ type: "image/jpeg", quality });
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(Error("Image encoding failed."));
          return;
        }

        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

async function decodeImage(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    throw Error("This image cannot be decoded. Choose a readable JPEG, PNG, or WebP.");
  }
}

async function verifyImage(blob: Blob): Promise<void> {
  const image = await createImageBitmap(blob);
  image.close();
}

export async function encode(file: Blob, progress: Progress, useWorker = false): Promise<Blob> {
  progress(START_PROGRESS);

  const image = await decodeImage(file);

  try {
    if (!image.width || !image.height) {
      throw Error("This image has no readable pixels.");
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(image.width, image.height));

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const ratio = scale * 0.85 ** Math.max(0, attempt - 2);
      const width = Math.max(1, Math.round(image.width * ratio));
      const height = Math.max(1, Math.round(image.height * ratio));
      const quality = Math.max(0.62, 0.92 - attempt * 0.07);
      const canvas = createCanvas(width, height, useWorker);

      drawImage(image, canvas, width, height);

      const blob = await encodeCanvas(canvas, quality);
      progress(ATTEMPT_PROGRESS + attempt * PROGRESS_STEP);

      if (blob.size > MAX_IMAGE) {
        continue;
      }

      await verifyImage(blob);
      progress(100);
      return blob;
    }

    throw Error("The image could not be compressed below 2 MB.");
  } finally {
    image.close();
  }
}
