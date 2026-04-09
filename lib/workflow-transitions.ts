import {
  WorkflowState,
  EventType,
} from "./generated/prisma/enums.ts";

// ---------------------------------------------------------------------------
// Transition map — derived from canonical-workflow-state-model.json
// ---------------------------------------------------------------------------

export interface TransitionDef {
  from: WorkflowState;
  to: WorkflowState;
  eventType: EventType;
}

/**
 * Every allowed transition in the canonical workflow.
 * No-bid and cancel transitions are allowed from multiple source states;
 * each (from, to) pair is listed explicitly.
 */
const TRANSITIONS: readonly TransitionDef[] = [
  // Happy path
  { from: WorkflowState.intake_draft, to: WorkflowState.intake_complete, eventType: EventType.case_intake_submitted },
  { from: WorkflowState.intake_complete, to: WorkflowState.qualification_review, eventType: EventType.case_qualification_started },
  { from: WorkflowState.qualification_review, to: WorkflowState.bid_decision_pending, eventType: EventType.case_qualification_completed },
  { from: WorkflowState.bid_decision_pending, to: WorkflowState.response_preparation, eventType: EventType.case_bid_decision_go },
  { from: WorkflowState.response_preparation, to: WorkflowState.submission_ready, eventType: EventType.case_submission_ready },
  { from: WorkflowState.submission_ready, to: WorkflowState.submitted, eventType: EventType.case_submitted },
  { from: WorkflowState.submitted, to: WorkflowState.closed_won, eventType: EventType.case_closed_won },
  { from: WorkflowState.submitted, to: WorkflowState.closed_lost, eventType: EventType.case_closed_lost },

  // No-bid from any pre-submission non-terminal state
  { from: WorkflowState.intake_draft, to: WorkflowState.closed_no_bid, eventType: EventType.case_bid_decision_no_bid },
  { from: WorkflowState.intake_complete, to: WorkflowState.closed_no_bid, eventType: EventType.case_bid_decision_no_bid },
  { from: WorkflowState.qualification_review, to: WorkflowState.closed_no_bid, eventType: EventType.case_bid_decision_no_bid },
  { from: WorkflowState.bid_decision_pending, to: WorkflowState.closed_no_bid, eventType: EventType.case_bid_decision_no_bid },
  { from: WorkflowState.response_preparation, to: WorkflowState.closed_no_bid, eventType: EventType.case_bid_decision_no_bid },
  { from: WorkflowState.submission_ready, to: WorkflowState.closed_no_bid, eventType: EventType.case_bid_decision_no_bid },

  // Cancelled from any non-terminal state
  { from: WorkflowState.intake_draft, to: WorkflowState.closed_cancelled, eventType: EventType.case_closed_cancelled },
  { from: WorkflowState.intake_complete, to: WorkflowState.closed_cancelled, eventType: EventType.case_closed_cancelled },
  { from: WorkflowState.qualification_review, to: WorkflowState.closed_cancelled, eventType: EventType.case_closed_cancelled },
  { from: WorkflowState.bid_decision_pending, to: WorkflowState.closed_cancelled, eventType: EventType.case_closed_cancelled },
  { from: WorkflowState.response_preparation, to: WorkflowState.closed_cancelled, eventType: EventType.case_closed_cancelled },
  { from: WorkflowState.submission_ready, to: WorkflowState.closed_cancelled, eventType: EventType.case_closed_cancelled },
  { from: WorkflowState.submitted, to: WorkflowState.closed_cancelled, eventType: EventType.case_closed_cancelled },
] as const;

// Lookup index: "from|to" → TransitionDef
const transitionIndex = new Map<string, TransitionDef>(
  TRANSITIONS.map((t) => [`${t.from}|${t.to}`, t]),
);

export const TERMINAL_STATES: ReadonlySet<WorkflowState> = new Set([
  WorkflowState.closed_won,
  WorkflowState.closed_lost,
  WorkflowState.closed_no_bid,
  WorkflowState.closed_cancelled,
]);

// ---------------------------------------------------------------------------
// Guard evaluation
// ---------------------------------------------------------------------------

export interface TransitionGuardResult {
  allowed: boolean;
  transitionDef?: TransitionDef;
  reason?: string;
}

/**
 * Evaluate whether a transition from `currentState` to `targetState` is allowed.
 *
 * This checks structural validity only (is this edge in the graph?).
 * Domain-specific preconditions (e.g. "mandatory fields present") are checked
 * by the command handler before calling this.
 */
export function evaluateTransitionGuard(
  currentState: WorkflowState,
  targetState: WorkflowState,
): TransitionGuardResult {
  if (TERMINAL_STATES.has(currentState)) {
    return {
      allowed: false,
      reason: `Case is in terminal state '${currentState}' and cannot transition further.`,
    };
  }

  if (currentState === targetState) {
    return {
      allowed: false,
      reason: `Case is already in state '${currentState}'.`,
    };
  }

  const def = transitionIndex.get(`${currentState}|${targetState}`);
  if (!def) {
    return {
      allowed: false,
      reason: `No transition defined from '${currentState}' to '${targetState}'.`,
    };
  }

  return { allowed: true, transitionDef: def };
}

/**
 * Return all states reachable from the given state.
 */
export function allowedTargets(currentState: WorkflowState): WorkflowState[] {
  return TRANSITIONS.filter((t) => t.from === currentState).map((t) => t.to);
}
