export type ReviewResult = 'correct' | 'incorrect' | null;
export type ReviewCard = {
  box: number;
  dueAt: number;
  lastReviewedAt: number;
  reviews: number;
  lapses: number;
  lastResult: ReviewResult;
};
export type SpacedReviewSchedule = { version: 1; cards: Record<string, ReviewCard> };
export type ReviewQueueItem = {
  key: string;
  category: string;
  box: number;
  dueAt: number;
  isNew: boolean;
  overdueMs: number;
  weaknessScore: number;
  loss: number;
};
export type ReviewPuzzleMeta = { key: string; category?: string; loss?: number };
export const REVIEW_INTERVALS_MS: readonly number[];
export function emptyReviewSchedule(): SpacedReviewSchedule;
export function normalizeReviewSchedule(value: unknown): SpacedReviewSchedule;
export function parseReviewSchedule(raw: unknown): SpacedReviewSchedule;
export function readReviewSchedule(): SpacedReviewSchedule;
export function recordReviewAttemptInSchedule(schedule: SpacedReviewSchedule, key: string, correct: boolean, now?: number): SpacedReviewSchedule;
export function recordReviewAttempt(key: string, correct: boolean, now?: number): SpacedReviewSchedule;
export function getDueReviewQueue(items: ReviewPuzzleMeta[], schedule: SpacedReviewSchedule, now?: number): ReviewQueueItem[];
export function getReviewScheduleSummary(items: ReviewPuzzleMeta[], schedule: SpacedReviewSchedule, now?: number): {
  total: number; due: number; newCards: number; scheduled: number; mastered: number;
  reviews: number; lapses: number; nextDueAt: number | null;
};
