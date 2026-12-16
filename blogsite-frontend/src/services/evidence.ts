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
    const open = indexedDB.open("ojt-evidence", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("images");
    open.onerror = () => reject(Error("Evidence storage could not be opened."));
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("images", mode);
      const req = run(tx.objectStore("images"));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onabort = () => {
        db.close();
        reject(Error("Evidence could not be saved or read."));
      };
    };
  });
}
export const evidenceStorage: EvidenceStorage = {
  async save(blob, reported, revision = 1) {
    if (blob.size > MAX_IMAGE || !allowedImages.includes(blob.type))
      throw Error("Invalid compressed evidence.");
    const key = crypto.randomUUID();
    const checksum = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
    await request("readwrite", (s) => s.add(blob, key));
    return {
      key,
      bytes: blob.size,
      mime: blob.type,
      checksum,
      reported,
      received: new Date().toISOString(),
      revision,
    };
  },
  get: (key) => request("readonly", (s) => s.get(key)),
  async remove(key) {
    await request("readwrite", (s) => s.delete(key));
  },
};
