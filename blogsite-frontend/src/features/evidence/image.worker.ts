import { encode } from "./compress";

type WorkerMessage = {
  progress?: number;
  blob?: Blob;
  error?: string;
};

self.onmessage = async (event: MessageEvent<Blob>) => {
  try {
    const blob = await encode(event.data, (progress) => self.postMessage({ progress }), true);

    self.postMessage({ blob } satisfies WorkerMessage);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Image encoding failed.";

    self.postMessage({ error: message } satisfies WorkerMessage);
  }
};
