import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { TopBar } from './core/layout/top-bar';
import { ChallengesPage } from './features/challenges/challenges.page';
import { BudgetSimulator } from './features/challenges/ui/budget-simulator';
import { CockpitPage } from './features/cockpit/cockpit.page';
import { CockpitBalance } from './features/cockpit/ui/cockpit-balance';
import { CockpitConsolidated } from './features/cockpit/ui/cockpit-consolidated';
import { CockpitExpenses } from './features/cockpit/ui/cockpit-expenses';
import { CockpitFilterBar } from './features/cockpit/ui/cockpit-filter-bar';
import { CockpitKpis } from './features/cockpit/ui/cockpit-kpis';
import { CockpitMultiYear } from './features/cockpit/ui/cockpit-multi-year';
import { ExplorerPage } from './features/explorer/explorer.page';
import { parseCsv } from './features/sources-import/logic/csv-parser';
import { SourcesImportPage } from './features/sources-import/sources-import.page';
import { CsvImportModal } from './features/sources-import/ui/csv-import-modal';
import { BudgetStore } from './shared/domain/budget.store';

// Node typings are not installed; Node >= 22 exposes fs through process.getBuiltinModule.
declare const process: { getBuiltinModule(id: 'node:fs'): { readFileSync(path: string, enc: 'utf8'): string } };
const fs = process.getBuiltinModule('node:fs');
const read = (f: string) => fs.readFileSync('public/assets/aistudio/' + f, 'utf8');

/**
 * Renders every view against the real bundled CSVs, in several UI states, and checks that
 * nothing throws and that key content appears. This is the only coverage of the templates:
 * it catches a broken binding or a moved member after a refactor, not visual regressions.
 */
describe('views render with the bundled data', () => {
  let store: BudgetStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const rec = parseCsv(read('plf25-recettes-du-budget-general_576d7932.csv'));
    const dep = parseCsv(read('plf25-depenses-2025-selon-destination_4c2b21fe.csv'));
    const sp = parseCsv(read('comptes-protection-sociale_d0d2b1f1.csv'));
    store = TestBed.inject(BudgetStore);
    store.datasets.set(
      new Map([
        [
          2025,
          {
            year: 2025,
            sourceType: 'bundled',
            recettes: rec.recettes ?? [],
            depenses: dep.depenses ?? [],
            pibEur: 2.973e12
          }
        ]
      ])
    );
    store.socialProtectionByYear.set(
      new Map([[2025, { year: 2025, sourceType: 'bundled', fileName: 'x.csv', rows: sp.protectionSociale ?? [] }]])
    );
    store.pibByYear.set({ 2025: 2.973e12 });
    store.isLoading.set(false);
  });

  const text = (fx: ComponentFixture<unknown>): string => {
    fx.detectChanges();
    return (fx.nativeElement as HTMLElement).textContent ?? '';
  };

  it('top bar links to every view', () => {
    const fx = TestBed.createComponent(TopBar);
    expect(text(fx)).toContain('TrésorScope');
    for (const path of ['/cockpit', '/explorer', '/challenges', '/sources']) {
      expect(fx.nativeElement.querySelector(`a[href="${path}"]`), path).toBeTruthy();
    }
  });

  it('cockpit renders all six sections, in several filter states', () => {
    const fx = TestBed.createComponent(CockpitPage);
    expect(text(fx).length).toBeGreaterThan(1000);

    // Every section must be hosted by its child component and actually render content.
    for (const child of [CockpitFilterBar, CockpitKpis, CockpitConsolidated, CockpitBalance, CockpitExpenses, CockpitMultiYear]) {
      const host = fx.debugElement.query(By.directive(child));
      expect(host, child.name).toBeTruthy();
      expect((host.nativeElement as HTMLElement).children.length, child.name).toBeGreaterThan(0);
    }

    for (const [type, dim, metric] of [
      ['ALL', 'titre', 'ae'],
      ['CAS', 'ministere', 'cp'],
      ['BG', 'mission', 'cp']
    ] as const) {
      store.selectedBudgetType.set(type);
      store.groupByDimension.set(dim);
      store.activeMetric.set(metric);
      store.selectedFilterCode.set(store.groupedExpenses()[0]?.code ?? null);
      store.selectedReceiptCategory.set('fiscal');
      expect(text(fx).length).toBeGreaterThan(1000);
    }
    store.pibByYear.set({});
    store.excludeRemboursements.set(false);
    expect(text(fx).length).toBeGreaterThan(1000);
  });

  it('explorer renders each tab', () => {
    const fx = TestBed.createComponent(ExplorerPage);
    const c = fx.componentInstance;
    expect(text(fx).length).toBeGreaterThan(1000);
    for (const tab of ['recettes', 'protection_sociale', 'depenses'] as const) {
      c.setActiveTab(tab);
      expect(text(fx).length).toBeGreaterThan(500);
    }
    c.setActiveTab('protection_sociale');
    c.socialViewMode.set('regimes');
    expect(text(fx).length).toBeGreaterThan(500);
  });

  it('challenges view hosts the simulator, which renders every workbench tab', () => {
    const fx = TestBed.createComponent(ChallengesPage);
    expect(text(fx).length).toBeGreaterThan(500);
    fx.componentInstance.activeTab.set('simulator');
    fx.detectChanges();

    const sim = fx.debugElement.query(By.directive(BudgetSimulator)).componentInstance as BudgetSimulator;
    for (const tab of ['depenses', 'recettes', 'protection_sociale', 'changes'] as const) {
      sim.activeWorkbenchTab.set(tab);
      expect(text(fx).length).toBeGreaterThan(1000);
    }
    sim.activeWorkbenchTab.set('depenses');
    sim.onMissionSlider(sim.missionNodes()[0], { target: { value: '10' } } as unknown as Event);
    sim.expandAllVisibleMissions();
    expect(sim.simSummary().expensesDelta).toBeGreaterThan(0);
    expect(text(fx).length).toBeGreaterThan(1000);
    sim.resetAll();
    expect(sim.simSummary().expensesDelta).toBe(0);
  });

  it('sources view and import modal render', () => {
    expect(text(TestBed.createComponent(SourcesImportPage)).length).toBeGreaterThan(500);
    expect(text(TestBed.createComponent(CsvImportModal)).length).toBeGreaterThan(200);
  });
});
