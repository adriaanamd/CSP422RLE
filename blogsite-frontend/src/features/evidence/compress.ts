import { MAX_IMAGE } from "../../services/evidence";
export async function encode(file: Blob, progress: (n: number) => void, worker = false) {
  progress(12);
  const image = await createImageBitmap(file).catch(() => {
    throw Error("This image cannot be decoded. Choose a readable JPEG, PNG, or WebP.");
  });
  try {
    if (!image.width || !image.height) throw Error("This image has no readable pixels.");
    const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
    for (let i = 0; i < 8; i++) {
      const ratio = scale * Math.pow(0.85, Math.max(0, i - 2));
      const width = Math.max(1, Math.round(image.width * ratio)),
        height = Math.max(1, Math.round(image.height * ratio));
      const canvas = worker
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement("canvas"), { width, height });
      const ctx = canvas.getContext("2d") as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
      if (!ctx) throw Error("Image processing is not supported in this browser.");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);
      const quality = Math.max(0.62, 0.92 - i * 0.07);
      const blob =
        "convertToBlob" in canvas
          ? await canvas.convertToBlob({ type: "image/jpeg", quality })
          : await new Promise<Blob>((resolve, reject) =>
              canvas.toBlob(
                (b) => (b ? resolve(b) : reject(Error("Image encoding failed."))),
                "image/jpeg",
                quality,
              ),
            );
      progress(30 + i * 8);
      if (blob.size <= MAX_IMAGE) {
        const test = await createImageBitmap(blob);
        test.close();
        progress(100);
        return blob;
      }
    }
    throw Error("The image could not be compressed below 2 MB.");
  } finally {
    image.close();
  }
}
