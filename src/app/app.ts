import { ChangeDetectionStrategy, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ImportModalStore } from './core/layout/import-modal.store';
import { TopBar } from './core/layout/top-bar';
import { StorageNotices } from './core/storage/storage-notices';
import { GamificationStore } from './features/challenges/gamification.store';
import { CsvImportModal } from './features/sources-import/ui/csv-import-modal';
import { BudgetStore } from './shared/domain/budget.store';

@Component({
  selector: 'app-root',
  imports: [
    MatIconModule,
    RouterOutlet,
    TopBar,
    CsvImportModal
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class App {
  readonly budget = inject(BudgetStore);
  readonly gamification = inject(GamificationStore);
  readonly storageNotices = inject(StorageNotices);
  readonly importModal = inject(ImportModalStore);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => {
        const view = event.urlAfterRedirects.split(/[?#]/)[0].split('/')[1];
        if (view) this.gamification.recordViewVisit(view);
      });
  }
}
