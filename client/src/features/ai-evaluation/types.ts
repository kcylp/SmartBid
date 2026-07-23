export interface AiEvaluationItem {
  name: string;
  score: number;
  reason: string;
  highlights: string[];
  gaps: string[];
}

export type AiEvaluationSeverity = 'high' | 'medium' | 'low';

export interface AiEvaluationRiskItem {
  title: string;
  severity: AiEvaluationSeverity;
  reason: string;
  suggestion: string;
}

export interface AiEvaluationResult {
  totalScore: number;
  level: string;
  summary: string;
  items: AiEvaluationItem[];
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  riskItems: AiEvaluationRiskItem[];
  evaluatedAt: string;
}

export interface AiEvaluationPickResult {
  success: boolean;
  message?: string;
  fileName?: string;
  markdown?: string;
  characterCount?: number;
}

export interface AiEvaluationRequest {
  bidMarkdown: string;
  tenderMarkdown?: string;
  criteria?: string[];
}
