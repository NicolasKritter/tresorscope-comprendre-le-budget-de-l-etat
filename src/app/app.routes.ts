import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'cockpit' },
  {
    path: 'cockpit',
    title: 'TrésorScope · Vue Cockpit',
    loadComponent: () => import('./features/cockpit/cockpit.page').then((m) => m.CockpitPage)
  },
  {
    path: 'explorer',
    title: 'TrésorScope · Recettes & Dépenses',
    loadComponent: () => import('./features/explorer/explorer.page').then((m) => m.ExplorerPage)
  },
  {
    path: 'challenges',
    title: 'TrésorScope · Défis & Simulateur',
    loadComponent: () => import('./features/challenges/challenges.page').then((m) => m.ChallengesPage)
  },
  {
    path: 'sources',
    title: 'TrésorScope · Sources CSV',
    loadComponent: () => import('./features/sources-import/sources-import.page').then((m) => m.SourcesImportPage)
  },
  { path: '**', redirectTo: 'cockpit' }
];
