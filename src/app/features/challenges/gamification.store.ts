import { Injectable, computed, inject, signal } from '@angular/core';
import { formatEurCompact, formatPct } from '../../shared/ui/formatters';
import { TITRE_CATALOG } from '../../shared/domain/models/expenses';
import type {
  BadgeDefinition,
  CitizenRank,
  GamificationState,
  QuizQuestion
} from '../../shared/domain/models/gamification';
import { BudgetStore } from '../../shared/domain/budget.store';
import { LocalJsonStorage } from '../../core/storage/local-json-storage';

const STORAGE_KEY = 'tresorscope_gamification_v1';

export const CITIZEN_RANKS: CitizenRank[] = [
  {
    level: 1,
    title: 'Observateur Citoyen',
    minXp: 0,
    nextXp: 150,
    description: 'Découverte des grands équilibres recettes / dépenses.'
  },
  {
    level: 2,
    title: 'Analyste Budgétaire',
    minXp: 150,
    nextXp: 350,
    description: 'Maîtrise des missions ministérielles et des prélèvements.'
  },
  {
    level: 3,
    title: 'Rapporteur Spécial',
    minXp: 350,
    nextXp: 650,
    description: 'Lecture fine des Titres 1 à 7 et des autorisations (AE/CP).'
  },
  {
    level: 4,
    title: 'Commissaire aux Comptes',
    minXp: 650,
    nextXp: 1000,
    description: 'Expertise pluriannuelle et pilotage de l’équilibre public.'
  },
  {
    level: 5,
    title: 'Architecte de Bercy',
    minXp: 1000,
    nextXp: null,
    description: 'Maîtrise complète de la nomenclature budgétaire de l’État.'
  }
];

export const BADGE_CATALOG: BadgeDefinition[] = [
  {
    id: 'first_drill',
    title: 'Œil de Lynx',
    description: 'Filtrer une mission, un ministère ou un titre depuis un graphique.',
    icon: 'manage_search',
    xpReward: 50
  },
  {
    id: 'explorer_all',
    title: 'Cartographe Public',
    description: 'Visiter les vues Cockpit, Recettes & Dépenses et Défis.',
    icon: 'explore',
    xpReward: 60
  },
  {
    id: 'titre_master',
    title: 'Expert des 7 Titres',
    description: 'Analyser la ventilation des dépenses par Titre comptable.',
    icon: 'category',
    xpReward: 50
  },
  {
    id: 'quiz_streak_3',
    title: 'Série Sans Faute',
    description: 'Réussir 3 défis budgétaires consécutifs.',
    icon: 'local_fire_department',
    xpReward: 90
  },
  {
    id: 'budget_balanced',
    title: 'Équilibre Retrouvé',
    description: 'Atteindre l’équilibre budgétaire dans le simulateur interactif.',
    icon: 'balance',
    xpReward: 120
  },
  {
    id: 'multi_year',
    title: 'Vision Pluriannuelle',
    description: 'Importer un fichier CSV pour enrichir ou ajouter un exercice.',
    icon: 'library_add',
    xpReward: 150
  }
];

const DEFAULT_STATE: GamificationState = {
  xp: 0,
  streak: 0,
  bestStreak: 0,
  answeredQuestionIds: [],
  correctQuestionIds: [],
  unlockedBadgeIds: [],
  exploredViews: ['cockpit'],
  drillCount: 0,
  simulatorBalancedCount: 0
};

@Injectable({
  providedIn: 'root'
})
export class GamificationStore {
  private readonly storage = inject(LocalJsonStorage);
  private readonly budget = inject(BudgetStore);

  readonly state = signal<GamificationState>(this.loadState());
  readonly toastNotification = signal<{ title: string; detail: string; xp: number } | null>(null);
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly currentRank = computed<CitizenRank>(() => {
    const xp = this.state().xp;
    let current = CITIZEN_RANKS[0];
    for (const rank of CITIZEN_RANKS) {
      if (xp >= rank.minXp) {
        current = rank;
      }
    }
    return current;
  });

  readonly rankProgressPct = computed<number>(() => {
    const rank = this.currentRank();
    if (rank.nextXp === null) return 100;
    const span = rank.nextXp - rank.minXp;
    const progress = this.state().xp - rank.minXp;
    return Math.min(100, Math.max(0, (progress / span) * 100));
  });

  readonly unlockedBadgesCount = computed(() => this.state().unlockedBadgeIds.length);
  readonly totalBadgesCount = BADGE_CATALOG.length;

  readonly dynamicQuestions = computed<QuizQuestion[]>(() => {
    const ds = this.budget.activeDataset();
    if (!ds) return [];
    const year = ds.year;

    const questions: QuizQuestion[] = [];

    // 1. Top fiscal receipt line
    const fiscalLines = ds.recettes
      .filter((r) => r.category === 'fiscal' && r.amount > 0)
      .sort((a, b) => b.amount - a.amount);

    if (fiscalLines.length >= 4) {
      const top = fiscalLines[0];
      const candidates = [fiscalLines[2], fiscalLines[0], fiscalLines[1], fiscalLines[3]];
      const totalFiscal = fiscalLines.reduce((acc, r) => acc + r.amount, 0);
      questions.push({
        id: `${year}-top-fiscal`,
        type: 'choice',
        category: `Recettes ${year}`,
        prompt: `En ${year}, quelle est la première source de recettes fiscales brutes de l’État ?`,
        hint: 'Indice : regardez l’impôt assis sur la consommation ou les revenus.',
        options: candidates.map((c) => ({
          id: c.code || c.label,
          label: c.label,
          detail: `Code ${c.code}`
        })),
        correctOptionId: top.code || top.label,
        explanation: `${top.label} arrive en tête avec ${formatEurCompact(top.amount)}, soit ${formatPct((top.amount / (totalFiscal || 1)) * 100)} des recettes fiscales brutes.`,
        xpReward: 70
      });
    }

    // 2. Top BG mission excluding RD
    const missionTotals = new Map<string, { code: string; label: string; cp: number }>();
    for (const d of ds.depenses) {
      if (d.typeBudget !== 'BG' || d.missionCode === 'RD') continue;
      const ex = missionTotals.get(d.missionCode);
      if (ex) ex.cp += d.cp;
      else missionTotals.set(d.missionCode, { code: d.missionCode, label: d.missionLabel, cp: d.cp });
    }
    const sortedMissions = Array.from(missionTotals.values()).sort((a, b) => b.cp - a.cp);

    if (sortedMissions.length >= 4) {
      const topM = sortedMissions[0];
      const mChoices = [sortedMissions[1], sortedMissions[3], sortedMissions[0], sortedMissions[2]];
      questions.push({
        id: `${year}-top-mission`,
        type: 'choice',
        category: `Dépenses ${year}`,
        prompt: `Hors remboursements et dégrèvements, quelle est la 1re mission du Budget Général en ${year} ?`,
        hint: 'Indice : elle finance la majorité des emplois publics de l’État.',
        options: mChoices.map((m) => ({
          id: m.code,
          label: m.label,
          detail: `Mission ${m.code}`
        })),
        correctOptionId: topM.code,
        explanation: `La mission "${topM.label}" mobilise ${formatEurCompact(topM.cp)} en crédits de paiement (CP).`,
        xpReward: 70
      });

      // 3. Estimate slider on Defense or #3 mission
      const targetMission =
        sortedMissions.find((m) => m.code === 'DA') ?? sortedMissions[2];
      const targetBn = Math.round(targetMission.cp / 1_000_000_000);
      const maxSlider = Math.max(120, Math.ceil(targetBn * 1.8));
      questions.push({
        id: `${year}-est-mission-${targetMission.code}`,
        type: 'estimate',
        category: `Estimation ${year}`,
        prompt: `À combien estimez-vous les crédits de paiement (CP) de la mission "${targetMission.label}" en ${year} ?`,
        hint: 'Ajustez le curseur à ±8 Md€ près pour valider le défi.',
        estimateMin: 0,
        estimateMax: maxSlider,
        estimateStep: 1,
        estimateUnit: 'Md€',
        correctEstimateValue: targetBn,
        estimateTolerance: 8,
        explanation: `Le montant exact inscrit dans le fichier CSV est de ${formatEurCompact(targetMission.cp)} (environ ${targetBn} Md€).`,
        xpReward: 90
      });
    }

    // 4. PSR Question
    const recSummary = this.budget.receiptsSummary();
    if (recSummary.totalPsr > 0) {
      const psrBn = Math.round(recSummary.totalPsr / 1_000_000_000);
      questions.push({
        id: `${year}-est-psr`,
        type: 'estimate',
        category: `Transferts ${year}`,
        prompt: `Combien de milliards d’euros sont prélevés sur les recettes de l’État au profit des collectivités locales et de l’UE en ${year} ?`,
        hint: 'Additionnez PSR Collectivités territoriales et PSR Union européenne.',
        estimateMin: 0,
        estimateMax: Math.max(120, psrBn + 50),
        estimateStep: 1,
        estimateUnit: 'Md€',
        correctEstimateValue: psrBn,
        estimateTolerance: 10,
        explanation: `Les prélèvements sur recettes atteignent ${formatEurCompact(recSummary.totalPsr)} (${formatEurCompact(recSummary.psrCollectivites)} pour les collectivités + ${formatEurCompact(recSummary.psrEurope)} pour l’UE).`,
        xpReward: 85
      });
    }

    // 5. Titre breakdown question
    const titreTotals = new Map<number, number>();
    for (const d of ds.depenses) {
      if (d.typeBudget !== 'BG' || d.missionCode === 'RD') continue;
      titreTotals.set(d.titre, (titreTotals.get(d.titre) ?? 0) + d.cp);
    }
    const sortedTitres = Array.from(titreTotals.entries()).sort((a, b) => b[1] - a[1]);
    if (sortedTitres.length >= 4) {
      const topT = sortedTitres[0];
      const optionsTitres = [sortedTitres[2][0], sortedTitres[0][0], sortedTitres[1][0], sortedTitres[3][0]];
      questions.push({
        id: `${year}-top-titre`,
        type: 'choice',
        category: `Nomenclature ${year}`,
        prompt: `Dans le Budget Général (hors RD), quel Titre comptable représente le premier poste de dépenses en ${year} ?`,
        hint: 'Les dépenses sont classées en 7 Titres : personnel, fonctionnement, dette, investissement, intervention...',
        options: optionsTitres.map((t) => ({
          id: String(t),
          label: TITRE_CATALOG[t]?.label ?? `Titre ${t}`,
          detail: TITRE_CATALOG[t]?.description
        })),
        correctOptionId: String(topT[0]),
        explanation: `${TITRE_CATALOG[topT[0]]?.label ?? `Titre ${topT[0]}`} pèse ${formatEurCompact(topT[1])}, juste devant le poste suivant (${formatEurCompact(sortedTitres[1][1])}).`,
        xpReward: 75
      });
    }

    // 6. Deficit estimation
    const bal = this.budget.budgetBalance();
    if (bal.comparableBgExpenses > 0) {
      const deficitAbsBn = Math.max(0, Math.round(Math.abs(bal.balance) / 1_000_000_000));
      const pibNote =
        bal.balancePctPib !== null
          ? `, soit ${formatPct(Math.abs(bal.balancePctPib), 2)} du PIB`
          : '';
      questions.push({
        id: `${year}-est-deficit`,
        type: 'estimate',
        category: `Équilibre ${year}`,
        prompt: `En ${year}, quel est l’ordre de grandeur du déficit du Budget Général (écart entre recettes nettes et dépenses) ?`,
        hint: 'Comparez les recettes nettes du Budget Général aux crédits de paiement votés.',
        estimateMin: 0,
        estimateMax: Math.max(250, deficitAbsBn + 80),
        estimateStep: 2,
        estimateUnit: 'Md€',
        correctEstimateValue: deficitAbsBn,
        estimateTolerance: 15,
        explanation: `L’écart calculé sur le périmètre Budget Général s’élève à ${formatEurCompact(Math.abs(bal.balance))}${pibNote} (taux de couverture des dépenses : ${formatPct(bal.coveragePct)}).`,
        xpReward: 100
      });
    }

    // 7. Social protection top risk question
    const sp = this.budget.socialProtectionSummary();
    if (sp.hasData && sp.risks.length >= 4) {
      const topRisk = sp.risks[0];
      const riskChoices = [sp.risks[1], sp.risks[0], sp.risks[2], sp.risks[3]];
      questions.push({
        id: `${year}-social-top-risk-${sp.referenceYear}`,
        type: 'choice',
        category: `Protection sociale ${sp.referenceYear}`,
        prompt: `Hors budget PLF de l’État, quel risque représente le 1er poste de prestations de la protection sociale (${formatEurCompact(sp.totalAllRegimes)} au total) ?`,
        hint: 'Indice : ce poste inclut les pensions de retraite et pensions de réversion tous régimes.',
        options: riskChoices.map((r) => ({
          id: r.code,
          label: r.label,
          detail: `${formatEurCompact(r.amount)} (${formatPct(r.sharePct)})`
        })),
        correctOptionId: topRisk.code,
        explanation: `Le risque "${topRisk.label}" atteint ${formatEurCompact(topRisk.amount)}, soit ${formatPct(topRisk.sharePct)} des prestations sociales tous régimes (devant ${sp.risks[1].label} à ${formatEurCompact(sp.risks[1].amount)}).`,
        xpReward: 75
      });

      // 8. Consolidated Budget Total estimation (PLF + Protection sociale - S13111)
      const cons = this.budget.consolidatedBudgetSummary();
      if (cons.consolidatedTotal > 0) {
        const consBn = Math.round(cons.consolidatedTotal / 1_000_000_000);
        questions.push({
          id: `${year}-est-consolidated-${sp.referenceYear}`,
          type: 'estimate',
          category: `Budget consolidé`,
          prompt: `En combinant le PLF ${year} (État) et la protection sociale ${sp.referenceYear} (après neutralisation du doublon État S13111 de ${formatEurCompact(cons.etatOverlapS13111)}), quel est le Budget Total Consolidé ?`,
          hint: `Additionnez le PLF (${formatEurCompact(cons.plfExpenses)}) et la protection sociale hors part État (${formatEurCompact(cons.socialNetExclEtat)}).`,
          estimateMin: 600,
          estimateMax: Math.max(1800, consBn + 300),
          estimateStep: 10,
          estimateUnit: 'Md€',
          correctEstimateValue: consBn,
          estimateTolerance: 60,
          explanation: `Le Budget Total Consolidé atteint ${formatEurCompact(cons.consolidatedTotal)} : ${formatEurCompact(cons.plfExpenses)} (PLF État) + ${formatEurCompact(cons.socialTotal)} (Protection sociale) − ${formatEurCompact(cons.etatOverlapS13111)} (part État S13111 déjà comptée dans le PLF/CAS).`,
          xpReward: 100
        });
      }
    }

    return questions;
  });

  recordViewVisit(view: string): void {
    const s = this.state();
    if (!s.exploredViews.includes(view)) {
      const nextViews = [...s.exploredViews, view];
      this.updateState({ ...s, exploredViews: nextViews });
      if (
        nextViews.includes('cockpit') &&
        nextViews.includes('explorer') &&
        nextViews.includes('challenges')
      ) {
        this.unlockBadge('explorer_all');
      }
    }
  }

  recordChartDrill(): void {
    const s = this.state();
    const nextDrill = s.drillCount + 1;
    this.updateState({ ...s, drillCount: nextDrill });
    this.unlockBadge('first_drill');
  }

  recordTitreInspection(): void {
    this.unlockBadge('titre_master');
  }

  recordCsvImport(): void {
    this.unlockBadge('multi_year');
  }

  recordSimulatorBalanced(): void {
    const s = this.state();
    this.updateState({
      ...s,
      simulatorBalancedCount: s.simulatorBalancedCount + 1
    });
    this.unlockBadge('budget_balanced');
  }

  submitQuestionAnswer(question: QuizQuestion, isCorrect: boolean): void {
    const s = this.state();
    const alreadyCorrect = s.correctQuestionIds.includes(question.id);
    const alreadyAnswered = s.answeredQuestionIds.includes(question.id);

    const nextAnswered = alreadyAnswered
      ? s.answeredQuestionIds
      : [...s.answeredQuestionIds, question.id];
    const nextCorrect =
      isCorrect && !alreadyCorrect
        ? [...s.correctQuestionIds, question.id]
        : s.correctQuestionIds;

    const nextStreak = isCorrect ? s.streak + 1 : 0;
    const nextBestStreak = Math.max(s.bestStreak, nextStreak);
    const gainedXp = isCorrect && !alreadyCorrect ? question.xpReward : isCorrect ? 10 : 15;

    this.updateState({
      ...s,
      xp: s.xp + gainedXp,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      answeredQuestionIds: nextAnswered,
      correctQuestionIds: nextCorrect
    });

    if (isCorrect && !alreadyCorrect) {
      this.showToast('Défi validé', question.category, gainedXp);
    }

    if (nextStreak >= 3) {
      this.unlockBadge('quiz_streak_3');
    }
  }

  unlockBadge(badgeId: string): void {
    const s = this.state();
    if (s.unlockedBadgeIds.includes(badgeId)) return;
    const def = BADGE_CATALOG.find((b) => b.id === badgeId);
    if (!def) return;

    this.updateState({
      ...s,
      xp: s.xp + def.xpReward,
      unlockedBadgeIds: [...s.unlockedBadgeIds, badgeId]
    });
    this.showToast(`Badge débloqué : ${def.title}`, def.description, def.xpReward);
  }

  resetProgress(): void {
    this.updateState({ ...DEFAULT_STATE });
  }

  dismissToast(): void {
    this.toastNotification.set(null);
  }

  private showToast(title: string, detail: string, xp: number): void {
    this.toastNotification.set({ title, detail, xp });
    if (this.toastTimeout) {
      clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = setTimeout(() => {
      this.toastNotification.set(null);
    }, 4500);
  }

  private updateState(next: GamificationState): void {
    this.state.set(next);
    this.storage.write(STORAGE_KEY, next);
  }

  private loadState(): GamificationState {
    return this.storage.read(
      STORAGE_KEY,
      (raw) => sanitizeGamificationState(raw),
      () => ({ ...DEFAULT_STATE })
    );
  }
}

function sanitizeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function sanitizeStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Rebuilds a valid state from untrusted localStorage content (wrong types fall back to defaults). */
function sanitizeGamificationState(raw: unknown): GamificationState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_STATE };
  }
  const obj = raw as Record<string, unknown>;
  return {
    xp: sanitizeCount(obj['xp']),
    streak: sanitizeCount(obj['streak']),
    bestStreak: sanitizeCount(obj['bestStreak']),
    answeredQuestionIds: sanitizeStringList(obj['answeredQuestionIds']),
    correctQuestionIds: sanitizeStringList(obj['correctQuestionIds']),
    unlockedBadgeIds: sanitizeStringList(obj['unlockedBadgeIds']),
    exploredViews: sanitizeStringList(obj['exploredViews']),
    drillCount: sanitizeCount(obj['drillCount']),
    simulatorBalancedCount: sanitizeCount(obj['simulatorBalancedCount'])
  };
}
