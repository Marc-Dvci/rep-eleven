/** What stays on this device: IndexedDB for the log, because years of workouts outgrow localStorage. */
const NAME = "rep-eleven";
const WHO = "rep-eleven.who";

const open = (): Promise<IDBDatabase> =>
  new Promise((done, fail) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kept");
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });

/** Without room or permission to store, the answer is nothing and the history is read again next time. */
async function use<T>(mode: IDBTransactionMode, act: (box: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await open();
    try {
      return await new Promise<T>((done, fail) => {
        const work = db.transaction("kept", mode);
        const asked = act(work.objectStore("kept"));
        work.oncomplete = () => done(asked.result);
        work.onerror = work.onabort = () => fail(work.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return undefined;
  }
}

export const readLog = <T>(): Promise<T | undefined> => use("readonly", (box) => box.get("log"));
export async function keepLog(username: string, log: object): Promise<void> {
  await use("readwrite", (box) => box.put(log, "log"));
  set(WHO, username);
}

const get = (key: string): string | undefined => {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
};
const set = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // It is asked again next time.
  }
};

/** Who used this device last, so that their page doesn't open on the example. */
export const lastUser = (): string | undefined => get(WHO);

export async function forget(): Promise<void> {
  await use("readwrite", (box) => box.clear());
  localStorage.removeItem(WHO);
}
