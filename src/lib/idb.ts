/** Petit stockage clé-valeur dans le navigateur (IndexedDB). */
const STORES = ['months', 'analyses', 'evals', 'progress', 'misc'] as const;
export type StoreName = typeof STORES[number];

const wrap = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => {
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

export class BrowserDb {
  private db: Promise<IDBDatabase> | null = null;
  constructor(private readonly name: string) {}

  private async tx(store: StoreName, mode: IDBTransactionMode): Promise<IDBTransaction> {
    this.db ??= new Promise((ok, no) => {
      const r = indexedDB.open(this.name, 1);
      r.onupgradeneeded = () => { for (const s of STORES) r.result.createObjectStore(s); };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(new Error('Ton navigateur refuse d’enregistrer des données. Quitte la navigation privée et réessaie.'));
    });
    return (await this.db).transaction(store, mode);
  }

  async get<T>(store: StoreName, key: string): Promise<T | undefined> {
    return wrap((await this.tx(store, 'readonly')).objectStore(store).get(key)) as Promise<T | undefined>;
  }
  async getMany<T>(store: StoreName, keys: string[]): Promise<(T | undefined)[]> {
    const s = (await this.tx(store, 'readonly')).objectStore(store);
    return Promise.all(keys.map((k) => wrap(s.get(k)) as Promise<T | undefined>));
  }
  async entries<T>(store: StoreName): Promise<[string, T][]> {
    const s = (await this.tx(store, 'readonly')).objectStore(store);
    const [keys, values] = await Promise.all([wrap(s.getAllKeys()), wrap(s.getAll())]);
    return keys.map((k, i) => [String(k), values[i] as T]);
  }
  async put(store: StoreName, entries: [string, unknown][]): Promise<void> {
    const tx = await this.tx(store, 'readwrite');
    for (const [k, v] of entries) tx.objectStore(store).put(v, k);
    await new Promise<void>((ok, no) => {
      tx.oncomplete = () => ok();
      tx.onabort = tx.onerror = () => no(new Error("Il n'y a plus de place pour enregistrer sur cet appareil."));
    });
  }
}
