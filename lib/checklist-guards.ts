import { WorkflowState } from './generated/prisma/enums.ts'
import { TERMINAL_STATES } from './workflow-transitions.ts'

export class ChecklistMutationGuardError extends Error {
  constructor(workflowState: WorkflowState) {
    super(`Cannot mutate checklist items for a case in terminal state '${workflowState}'.`)
    this.name = 'ChecklistMutationGuardError'
  }
}

export function assertChecklistCaseMutable(workflowState: WorkflowState): void {
  if (TERMINAL_STATES.has(workflowState)) {
    throw new ChecklistMutationGuardError(workflowState)
  }
}
