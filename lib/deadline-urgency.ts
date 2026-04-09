/**
 * Computed deadline urgency for tender submission deadlines.
 *
 * Urgency is derived from the time remaining until submissionDeadline,
 * evaluated at call-time. No schema changes — pure computation.
 */

export type UrgencyLevel = "overdue" | "critical" | "warning" | "approaching" | "normal";

export interface DeadlineUrgency {
  level: UrgencyLevel;
  daysRemaining: number;
  label: string;
}

const THRESHOLDS = {
  critical: 3,
  warning: 7,
  approaching: 14,
} as const;

/**
 * Compute urgency from a submission deadline.
 * Returns null for terminal (closed) cases where urgency is irrelevant.
 */
export function computeDeadlineUrgency(
  submissionDeadline: Date | string,
  workflowState: string,
  now: Date = new Date(),
): DeadlineUrgency | null {
  if (workflowState.startsWith("closed_") || workflowState === "submitted") {
    return null;
  }

  const deadline = new Date(submissionDeadline);

  // Strip time component — compare calendar days only
  const deadlineDay = Date.UTC(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
  const todayDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysRemaining = Math.floor((deadlineDay - todayDay) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return {
      level: "overdue",
      daysRemaining,
      label: daysRemaining === -1 ? "1 day overdue" : `${Math.abs(daysRemaining)} days overdue`,
    };
  }

  if (daysRemaining <= THRESHOLDS.critical) {
    return {
      level: "critical",
      daysRemaining,
      label: daysRemaining === 0 ? "Due today" : daysRemaining === 1 ? "1 day left" : `${daysRemaining} days left`,
    };
  }

  if (daysRemaining <= THRESHOLDS.warning) {
    return {
      level: "warning",
      daysRemaining,
      label: `${daysRemaining} days left`,
    };
  }

  if (daysRemaining <= THRESHOLDS.approaching) {
    return {
      level: "approaching",
      daysRemaining,
      label: `${daysRemaining} days left`,
    };
  }

  return {
    level: "normal",
    daysRemaining,
    label: `${daysRemaining} days left`,
  };
}

/** CSS classes for urgency level badges (Tailwind, dark UI) */
export const URGENCY_STYLES: Record<UrgencyLevel, { cls: string; icon: string }> = {
  overdue:     { cls: "text-red-400 bg-red-950 border border-red-800/50", icon: "!!" },
  critical:    { cls: "text-red-400 bg-red-950/60 border border-red-800/40", icon: "!" },
  warning:     { cls: "text-amber-400 bg-amber-950/60 border border-amber-800/40", icon: "⚠" },
  approaching: { cls: "text-yellow-400/70 bg-yellow-950/30 border border-yellow-900/30", icon: "" },
  normal:      { cls: "text-gray-400", icon: "" },
};
