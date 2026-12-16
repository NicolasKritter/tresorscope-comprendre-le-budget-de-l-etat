import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { QuizQuestion } from '../../shared/domain/models/gamification';
import { BudgetStore } from '../../shared/domain/budget.store';
import { BADGE_CATALOG, GamificationStore } from './gamification.store';
import { BudgetSimulator } from './ui/budget-simulator';

interface FeedbackState {
  isCorrect: boolean;
  submittedLabel: string;
}

@Component({
  selector: 'app-challenges-page',
  imports: [MatIconModule, BudgetSimulator],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './challenges.page.html'
})
export class ChallengesPage {
  readonly budget = inject(BudgetStore);
  readonly gamification = inject(GamificationStore);

  readonly activeTab = signal<'challenges' | 'simulator'>('challenges');

  readonly badges = BADGE_CATALOG;
  readonly questions = this.gamification.dynamicQuestions;

  readonly feedbackMap = signal<Record<string, FeedbackState>>({});
  readonly estimateDrafts = signal<Record<string, number>>({});

  readonly completedForYearCount = computed(() => {
    const correctIds = this.gamification.state().correctQuestionIds;
    return this.questions().filter((q) => correctIds.includes(q.id)).length;
  });

  isBadgeUnlocked(id: string): boolean {
    return this.gamification.state().unlockedBadgeIds.includes(id);
  }

  hasFeedback(qId: string): boolean {
    return Boolean(this.feedbackMap()[qId]);
  }

  feedbackFor(qId: string): FeedbackState | null {
    return this.feedbackMap()[qId] ?? null;
  }

  answerChoice(q: QuizQuestion, optionId: string): void {
    const isCorrect = optionId === q.correctOptionId;
    this.feedbackMap.update((prev) => ({
      ...prev,
      [q.id]: { isCorrect, submittedLabel: optionId }
    }));
    this.gamification.submitQuestionAnswer(q, isCorrect);
  }

  getEstimateValue(q: QuizQuestion): number {
    return this.estimateDrafts()[q.id] ?? 0;
  }

  setEstimateValue(qId: string, event: Event): void {
    const val = Number((event.target as HTMLInputElement).value);
    this.estimateDrafts.update((prev) => ({ ...prev, [qId]: val }));
  }

  submitEstimate(q: QuizQuestion): void {
    const guess = this.getEstimateValue(q);
    const target = q.correctEstimateValue ?? 0;
    const tol = q.estimateTolerance ?? 10;
    const isCorrect = Math.abs(guess - target) <= tol;
    this.feedbackMap.update((prev) => ({
      ...prev,
      [q.id]: { isCorrect, submittedLabel: `${guess}` }
    }));
    this.gamification.submitQuestionAnswer(q, isCorrect);
  }
}
