export interface AdaptiveStudyPlan {
  tasks: [string, string][];
  sourceLabel: string;
  focusTitle: string;
  focusDescription: string;
  focusCategory: string | null;
  sampleCount: number;
}
export function buildAdaptiveStudyPlan(snapshot?: {
  games?: number; mistakes?: number; averageLoss?: number;
  categories?: Array<{id: string; label: string; description: string; count: number}>;
}): AdaptiveStudyPlan;
export function formatMistakeLearningReport(snapshot?: {
  games?: number; mistakes?: number; averageLoss?: number;
  categories?: Array<{id: string; label: string; description: string; count: number}>;
}): string;
