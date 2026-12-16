import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import type { YearBudgetDataset } from '../../shared/domain/models/dataset';
import { StorageNotices } from './storage-notices';

const DB_NAME = 'tresorscope_budget_db';
const DB_VERSION = 1;
const STORE_NAME = 'year_datasets';

/**
 * Best-effort persistence: every operation degrades to a fallback value
 * (no-op / empty list) when IndexedDB is unavailable or fails, so the app
 * keeps working in memory. Failures in the browser are reported to the user
 * through `StorageNotices`.
 */
@Injectable({
  providedIn: 'root'
})
export class BudgetStorage {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly notices = inject(StorageNotices);

  private openDb(): Promise<IDBDatabase | null> {
    if (!this.isBrowser || typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'year' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  /**
   * Runs one transaction on the datasets store and always closes the
   * connection afterwards. `start` issues the request(s) and returns a getter
   * for the result, read once the transaction has committed. Resolves to
   * `fallback` on any error or abort (after reporting `failureMessage`), so
   * the returned promise never hangs. Server-side it is a silent no-op.
   */
  private async run<T>(
    mode: IDBTransactionMode,
    fallback: T,
    failureMessage: string,
    start: (store: IDBObjectStore) => () => T
  ): Promise<T> {
    if (!this.isBrowser) return fallback;

    const fail = (): T => {
      this.notices.report(failureMessage);
      return fallback;
    };

    const db = await this.openDb();
    if (!db) return fail();

    return new Promise<T>((resolve) => {
      const finish = (value: T) => {
        db.close();
        resolve(value);
      };
      try {
        const tx = db.transaction(STORE_NAME, mode);
        const readResult = start(tx.objectStore(STORE_NAME));
        tx.oncomplete = () => finish(readResult());
        tx.onerror = () => finish(fail());
        tx.onabort = () => finish(fail());
      } catch {
        finish(fail());
      }
    });
  }

  loadUploadedDatasets(): Promise<YearBudgetDataset[]> {
    return this.run<YearBudgetDataset[]>(
      'readonly',
      [],
      'Impossible de relire vos fichiers importés depuis le stockage du navigateur.',
      (store) => {
        const req = store.getAll();
        return () => (req.result as YearBudgetDataset[] | undefined) ?? [];
      }
    );
  }

  saveDataset(dataset: YearBudgetDataset): Promise<void> {
    return this.run<void>(
      'readwrite',
      undefined,
      'Import non enregistré : le stockage du navigateur est plein ou indisponible. Les données restent visibles jusqu’à la fermeture de la page.',
      (store) => {
        store.put(dataset);
        return () => undefined;
      }
    );
  }

  deleteDataset(year: number): Promise<void> {
    return this.run<void>(
      'readwrite',
      undefined,
      'Suppression non enregistrée : le stockage du navigateur est indisponible.',
      (store) => {
        store.delete(year);
        return () => undefined;
      }
    );
  }
}
