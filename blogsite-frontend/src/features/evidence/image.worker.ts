import { encode } from "./compress";
self.onmessage = async (e: MessageEvent<Blob>) => {
  try {
    const blob = await encode(e.data, (progress) => self.postMessage({ progress }), true);
    self.postMessage({ blob });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
