// v2.6 Private vault: "Keep it open on this device".
//
// The open vault key is kept in this browser's IndexedDB, so reloading or
// restarting doesn't ask for the password again. IndexedDB can store a
// CryptoKey as it is: it stays non-extractable, so even code running on the
// page can use it but never read its bytes. It's kept per user, together with
// a tag of the vault it opens (its locked recovery copy), so another account,
// or a vault set up again, never picks up the wrong key.
// Lock and Sign out forget it. Where IndexedDB isn't available (private
// windows in some browsers, tests), nothing is kept and nothing breaks.

const DB_NAME = "linkwell-vault";
const STORE = "keys";

type Remembered = { tag: string; key: CryptoKey };

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const request = work(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  }).finally(() => db.close()) as Promise<T | null>;
}

export async function rememberKey(userId: string, tag: string, key: CryptoKey): Promise<void> {
  await run("readwrite", (store) => store.put({ tag, key } satisfies Remembered, userId));
}

/** The key kept for this user and this vault, or null. */
export async function rememberedKey(userId: string, tag: string): Promise<CryptoKey | null> {
  const found = (await run("readonly", (store) => store.get(userId))) as Remembered | undefined | null;
  return found && found.tag === tag && found.key instanceof CryptoKey ? found.key : null;
}

/** Forgets every kept key in this browser (Lock, Sign out). */
export async function forgetKeys(): Promise<void> {
  await run("readwrite", (store) => store.clear());
}
