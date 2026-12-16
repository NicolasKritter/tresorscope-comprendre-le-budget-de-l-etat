/**
 * TrésorScope gamification — app-specific types (XP, ranks, badges, quiz).
 *
 * This is a feature of this app, not of the State budget domain: it must
 * never be imported by the app-agnostic modules in this folder.
 */

export interface CitizenRank {
  level: number;
  title: string;
  minXp: number;
  nextXp: number | null;
  description: string;
}

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
}

export interface QuizQuestion {
  id: string;
  type: 'choice' | 'estimate';
  category: string;
  prompt: string;
  hint: string;
  options?: { id: string; label: string; detail?: string }[];
  correctOptionId?: string;
  estimateMin?: number;
  estimateMax?: number;
  estimateStep?: number;
  estimateUnit?: string;
  correctEstimateValue?: number;
  estimateTolerance?: number;
  explanation: string;
  xpReward: number;
}

export interface GamificationState {
  xp: number;
  streak: number;
  bestStreak: number;
  answeredQuestionIds: string[];
  correctQuestionIds: string[];
  unlockedBadgeIds: string[];
  exploredViews: string[];
  drillCount: number;
  simulatorBalancedCount: number;
}
