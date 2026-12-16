import type { Evidence } from "../types/domain";

export const MAX_IMAGE = 2_000_000;
export const allowedImages = ["image/jpeg", "image/png", "image/webp"];

export interface EvidenceStorage {
  save(blob: Blob, reported: string, revision?: number): Promise<Evidence>;
  get(key: string): Promise<Blob | undefined>;
  remove(key: string): Promise<void>;
}

function request<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const openRequest = indexedDB.open("ojt-evidence", 1);

    openRequest.onupgradeneeded = () => {
      openRequest.result.createObjectStore("images");
    };

    openRequest.onerror = () => {
      reject(Error("Evidence storage could not be opened."));
    };

    openRequest.onsuccess = () => {
      const database = openRequest.result;
      const transaction = database.transaction("images", mode);
      const request = run(transaction.objectStore("images"));

      transaction.oncomplete = () => {
        database.close();
        resolve(request.result);
      };

      transaction.onabort = () => {
        database.close();
        reject(Error("Evidence could not be saved or read."));
      };
    };
  });
}

async function checksum(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);

  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join(
    "",
  );
}

export const evidenceStorage: EvidenceStorage = {
  async save(blob, reported, revision = 1) {
    if (blob.size > MAX_IMAGE || !allowedImages.includes(blob.type)) {
      throw Error("Invalid compressed evidence.");
    }

    const key = crypto.randomUUID();
    const hash = await checksum(blob);

    await request("readwrite", (store) => store.add(blob, key));

    return {
      key,
      bytes: blob.size,
      mime: blob.type,
      checksum: hash,
      reported,
      received: new Date().toISOString(),
      revision,
    };
  },

  get(key) {
    return request("readonly", (store) => store.get(key));
  },

  async remove(key) {
    await request("readwrite", (store) => store.delete(key));
  },
};
