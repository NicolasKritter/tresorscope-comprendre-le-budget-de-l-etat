import { Injectable, signal } from '@angular/core';

/** App-level CSV import modal visibility, shared by the top bar and the routed pages. */
@Injectable({
  providedIn: 'root'
})
export class ImportModalStore {
  readonly isOpen = signal(false);

  open(): void {
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }
}
