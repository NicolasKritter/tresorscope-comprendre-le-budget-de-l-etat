import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { withDonutSlices } from '../../../shared/ui/chart-geometry/donut';
import {
  formatEurCompact,
  formatEurFull,
  formatEurSignedCompact,
  formatPct
} from '../../../shared/ui/formatters';
import { BudgetStore } from '../../../shared/domain/budget.store';
import { SocialFinancingPanel } from '../../../shared/ui/social-financing-panel';
import { GenericDonutArc } from './donut-arc';

@Component({
  selector: 'section[app-cockpit-consolidated]',
  imports: [MatIconModule, RouterLink, SocialFinancingPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cockpit-consolidated.html'
})
export class CockpitConsolidated {
  readonly budget = inject(BudgetStore);

  openSocialExplorer(): void {
    this.budget.preferredExplorerTab.set('protection_sociale');
  }

  readonly socialBreakdownDimension = signal<'risk' | 'sector'>('risk');
  readonly socialChartMode = signal<'bars' | 'donut'>('bars');
  readonly hoveredSegment = signal<string | null>(null);

  readonly segments = computed(() => {
    const c = this.budget.consolidatedBudgetSummary();
    return [
      { id: 'plf', label: 'État hors social', barClass: 'bg-blue-400', amount: c.plfNonSocialShare, pct: c.plfNonSocialSharePct },
      { id: 's13111', label: 'Part sociale de l’État (S13111)', barClass: 'bg-slate-300', amount: c.etatOverlapS13111, pct: c.etatOverlapSharePct },
      { id: 'social', label: 'Protection sociale hors État', barClass: 'bg-blue-300', amount: c.socialNetExclEtat, pct: c.socialNetSharePct }
    ];
  });

  readonly hoveredSocialArcCode = signal<string | null>(null);

  readonly socialDonutArcs = computed<GenericDonutArc[]>(() => {
    const sp = this.budget.socialProtectionSummary();
    if (!sp.hasData || sp.totalAllRegimes <= 0) return [];
    const items =
      this.socialBreakdownDimension() === 'risk'
        ? sp.risks.map((r) => ({ code: r.code, label: r.shortLabel, amount: r.amount, color: r.color }))
        : sp.sectors.map((s) => ({ code: s.code, label: s.shortLabel, amount: s.amount, color: s.color }));
    return withDonutSlices(
      items.map((it) => ({ ...it, amount: Math.max(0, it.amount), isClickable: false })),
      { radius: 74, gap: 2 }
    );
  });

  readonly hoveredSocialArc = computed(() => {
    const code = this.hoveredSocialArcCode();
    if (!code) return null;
    return this.socialDonutArcs().find((a) => a.code === code) ?? null;
  });

  fmtCompact = formatEurCompact;
  fmtFull = formatEurFull;
  fmtPct = formatPct;
  fmtSigned = formatEurSignedCompact;
}
