import type { StatusCategory } from './defaults.js';

/**
 * Workflow settings configurable per workspace. Resolving a task and completing it
 * are distinct steps: a resolution can require review and approval before the task
 * may move into a `done` status.
 */
export interface WorkflowSettings {
  requireResolutionNotes: boolean;
  requireTestingEvidence: boolean;
  requireReviewerApproval: boolean;
  requireReopenReason: boolean;
}

export const DEFAULT_WORKFLOW_SETTINGS: WorkflowSettings = {
  requireResolutionNotes: true,
  requireTestingEvidence: false,
  requireReviewerApproval: false,
  requireReopenReason: true,
};

export type ResolutionState = 'none' | 'submitted' | 'approved' | 'changes_requested';

export interface CompletionCheckInput {
  settings: WorkflowSettings;
  resolutionState: ResolutionState;
  hasResolutionSummary: boolean;
  hasTestingEvidence: boolean;
}

export type CompletionBlocker =
  'resolution_notes_required' | 'testing_evidence_required' | 'reviewer_approval_required';

export function completionBlockers(input: CompletionCheckInput): CompletionBlocker[] {
  const blockers: CompletionBlocker[] = [];
  if (input.settings.requireResolutionNotes && !input.hasResolutionSummary) {
    blockers.push('resolution_notes_required');
  }
  if (input.settings.requireTestingEvidence && !input.hasTestingEvidence) {
    blockers.push('testing_evidence_required');
  }
  if (input.settings.requireReviewerApproval && input.resolutionState !== 'approved') {
    blockers.push('reviewer_approval_required');
  }
  return blockers;
}

export interface Transition {
  from: string;
  to: string;
}

/**
 * When a workspace defines explicit transitions, only those are allowed. With no
 * transitions configured, every move is allowed (simple Kanban behaviour).
 */
export function isTransitionAllowed(
  transitions: readonly Transition[],
  from: string,
  to: string,
): boolean {
  if (from === to) return true;
  if (transitions.length === 0) return true;
  return transitions.some((t) => t.from === from && t.to === to);
}

export function isDoneCategory(category: StatusCategory): boolean {
  return category === 'done';
}
