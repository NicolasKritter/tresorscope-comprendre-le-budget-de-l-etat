import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { GamificationStore } from '../../features/challenges/gamification.store';

export type AppView = 'cockpit' | 'explorer' | 'challenges' | 'sources';

@Component({
  selector: 'app-top-bar',
  imports: [MatIconModule, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './top-bar.html'
})
export class TopBar {
  readonly gamification = inject(GamificationStore);

  readonly importClick = output<void>();

  readonly navItems: { id: AppView; label: string; icon: string }[] = [
    { id: 'cockpit', label: 'Vue Cockpit', icon: 'speed' },
    { id: 'explorer', label: 'Recettes & Dépenses', icon: 'table_chart' },
    { id: 'challenges', label: 'Défis & Simulateur', icon: 'sports_esports' },
    { id: 'sources', label: 'Sources CSV', icon: 'folder_open' }
  ];
}
