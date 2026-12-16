import {Injectable, signal} from '@angular/core';

/**
 * Surfaces persistence failures (quota, blocked or disabled storage) to the
 * user. Storage stays best-effort and never throws; this is how it says so.
 */
@Injectable({
  providedIn: 'root'
})
export class StorageNotices {
  readonly message = signal<string | null>(null);

  report(message: string): void {
    this.message.set(message);
  }

  dismiss(): void {
    this.message.set(null);
  }
}
