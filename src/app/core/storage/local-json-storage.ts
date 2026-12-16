import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { StorageNotices } from './storage-notices';

/**
 * Best-effort JSON persistence in localStorage.
 *
 * Safe under SSR (no-op), against missing/corrupt/unreadable data (returns the
 * fallback) and against quota or privacy-mode errors (write returns false and
 * a notice is raised).
 * Callers own their key; bump its version suffix when the stored shape changes.
 */
@Injectable({
  providedIn: 'root'
})
export class LocalJsonStorage {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly notices = inject(StorageNotices);

  /** `parse` receives the raw JSON value and returns the typed value (or throws to use `fallback`). */
  read<T>(key: string, parse: (raw: unknown) => T, fallback: () => T): T {
    if (!this.isBrowser) return fallback();
    try {
      const text = localStorage.getItem(key);
      if (text === null) return fallback();
      return parse(JSON.parse(text));
    } catch {
      return fallback();
    }
  }

  /** Returns false (and notifies the user) when the value could not be saved. */
  write(key: string, value: unknown): boolean {
    if (!this.isBrowser) return true;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      this.notices.report(
        'Impossible d’enregistrer vos données dans le navigateur (stockage plein ou désactivé). Votre progression ne sera pas conservée après fermeture.'
      );
      return false;
    }
  }
}
