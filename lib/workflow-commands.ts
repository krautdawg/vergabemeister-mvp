import { createHash } from "node:crypto";
import { prisma } from "./db.ts";
import { deriveTenderIdentityKey, formatCaseNumber } from "./case-identity.ts";
import {
  evaluateTransitionGuard,
  TERMINAL_STATES,
} from "./workflow-transitions.ts";
import { evaluateBidDecisionGate } from "./bid-decision-gate.ts";
import { assertChecklistCaseMutable } from "./checklist-guards.ts";
import {
  WorkflowState,
  EventType,
  CommandType,
  CommandStatus,
  Channel,
} from "./generated/prisma/enums.ts";
import type { CaseNoteModel, CaseChecklistItemModel } from "./generated/prisma/models.ts";

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export class WorkflowError extends Error {
  public readonly code:
    | "INVALID_TRANSITION"
    | "GUARD_FAILED"
    | "VERSION_CONFLICT"
    | "DUPLICATE_CASE"
    | "NOT_FOUND";

  constructor(
    message: string,
    code:
      | "INVALID_TRANSITION"
      | "GUARD_FAILED"
      | "VERSION_CONFLICT"
      | "DUPLICATE_CASE"
      | "NOT_FOUND",
  ) {
    super(message);
    this.name = "WorkflowError";
    this.code = code;
  }
}

export interface CommandResult<T = unknown> {
  status: CommandStatus;
  commandKey: string;
  caseId: string;
  caseVersion: number;
  eventId?: string;
  data?: T;
}

// ---------------------------------------------------------------------------
// Idempotency helpers
// ---------------------------------------------------------------------------

function hashPayload(payload: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

/**
 * Check for an existing command receipt. If found and the request hash
 * matches, return the prior result (idempotent replay). If the hash
 * differs, throw — the caller is replaying with different data.
 */
async function checkIdempotency(
  commandKey: string,
  requestHash: string,
): Promise<CommandResult | null> {
  const existing = await prisma.workflowCommandReceipt.findUnique({
    where: { commandKey },
  });
  if (!existing) return null;

  if (existing.requestHash !== requestHash) {
    throw new WorkflowError(
      `Command key '${commandKey}' already used with different payload.`,
      "GUARD_FAILED",
    );
  }

  return {
    status: existing.status,
    commandKey: existing.commandKey,
    caseId: existing.caseId ?? "",
    caseVersion: existing.resultingCaseVersion ?? 0,
    eventId: existing.resultingEventId ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Command: create_or_open_case
// ---------------------------------------------------------------------------

export interface CreateCaseInput {
  commandKey: string;
  tenderReference: string;
  issuingAuthority: string;
  publicationDate: Date;
  submissionDeadline: Date;
  tenderNoticeUrl?: string;
  channel: Channel;
  actorId: string;
}

export async function createOrOpenCase(
  input: CreateCaseInput,
): Promise<CommandResult<{ caseNumber: string; isNew: boolean }>> {
  const requestHash = hashPayload(input);
  const prior = await checkIdempotency(input.commandKey, requestHash);
  if (prior) return prior as CommandResult<{ caseNumber: string; isNew: boolean }>;

  const tenderIdentityKey = deriveTenderIdentityKey(
    input.tenderReference,
    input.issuingAuthority,
    input.publicationDate,
  );

  // Check for existing case with this identity
  const existing = await prisma.case.findUnique({
    where: { tenderIdentityKey },
  });

  if (existing) {
    // Record receipt and return existing case (idempotent open)
    await prisma.workflowCommandReceipt.create({
      data: {
        commandKey: input.commandKey,
        caseId: existing.id,
        commandType: CommandType.create_or_open_case,
        status: CommandStatus.accepted,
        actorId: input.actorId,
        requestHash,
        resultingCaseVersion: existing.version,
      },
    });
    return {
      status: CommandStatus.accepted,
      commandKey: input.commandKey,
      caseId: existing.id,
      caseVersion: existing.version,
      data: { caseNumber: existing.caseNumber, isNew: false },
    };
  }

  // Allocate case number inside a transaction
  const now = new Date();
  const year = now.getFullYear();

  const result = await prisma.$transaction(async (tx) => {
    // Atomic sequence increment
    const seq = await tx.caseNumberSequence.upsert({
      where: { year },
      create: { year, lastNumber: 1 },
      update: { lastNumber: { increment: 1 } },
    });
    const caseNumber = formatCaseNumber(year, seq.lastNumber);

    const newCase = await tx.case.create({
      data: {
        caseNumber,
        tenderIdentityKey,
        tenderReference: input.tenderReference,
        issuingAuthority: input.issuingAuthority,
        publicationDate: input.publicationDate,
        submissionDeadline: input.submissionDeadline,
        tenderNoticeUrl: input.tenderNoticeUrl ?? null,
        workflowState: WorkflowState.intake_draft,
        version: 1,
        workflowStateChangedAt: now,
        lastInteractionChannel: input.channel,
      },
    });

    const event = await tx.caseEvent.create({
      data: {
        caseId: newCase.id,
        caseVersion: 1,
        type: EventType.case_created,
        occurredAt: now,
        actorId: input.actorId,
        originChannel: input.channel,
        fromState: null,
        toState: WorkflowState.intake_draft,
        payload: {
          tenderReference: input.tenderReference,
          issuingAuthority: input.issuingAuthority,
          publicationDate: input.publicationDate.toISOString(),
          submissionDeadline: input.submissionDeadline.toISOString(),
          tenderNoticeUrl: input.tenderNoticeUrl ?? null,
        },
      },
    });

    await tx.workflowCommandReceipt.create({
      data: {
        commandKey: input.commandKey,
        caseId: newCase.id,
        commandType: CommandType.create_or_open_case,
        status: CommandStatus.accepted,
        actorId: input.actorId,
        requestHash,
        resultingCaseVersion: 1,
        resultingEventId: event.id,
      },
    });

    return { newCase, event, caseNumber };
  });

  return {
    status: CommandStatus.accepted,
    commandKey: input.commandKey,
    caseId: result.newCase.id,
    caseVersion: 1,
    eventId: result.event.id,
    data: { caseNumber: result.caseNumber, isNew: true },
  };
}

// ---------------------------------------------------------------------------
// Command: transition_case
// ---------------------------------------------------------------------------

export interface TransitionCaseInput {
  commandKey: string;
  caseId: string;
  targetState: WorkflowState;
  channel: Channel;
  actorId: string;
  payload: Record<string, unknown>;
  expectedVersion?: number;
}

export async function transitionCase(
  input: TransitionCaseInput,
): Promise<CommandResult> {
  const requestHash = hashPayload(input);
  const prior = await checkIdempotency(input.commandKey, requestHash);
  if (prior) return prior;

  const existing = await prisma.case.findUnique({
    where: { id: input.caseId },
    include: {
      checklistItems: {
        select: {
          id: true,
          title: true,
          completed: true,
        },
      },
    },
  });
  if (!existing) {
    throw new WorkflowError(
      `Case '${input.caseId}' not found.`,
      "NOT_FOUND",
    );
  }

  // Optimistic concurrency check
  if (
    input.expectedVersion !== undefined &&
    input.expectedVersion !== existing.version
  ) {
    throw new WorkflowError(
      `Version conflict: expected ${input.expectedVersion}, actual ${existing.version}.`,
      "VERSION_CONFLICT",
    );
  }

  // Evaluate transition guard
  const guard = evaluateTransitionGuard(existing.workflowState, input.targetState);
  if (!guard.allowed) {
    // Record rejected receipt
    await prisma.workflowCommandReceipt.create({
      data: {
        commandKey: input.commandKey,
        caseId: input.caseId,
        commandType: CommandType.transition_case,
        status: CommandStatus.rejected,
        actorId: input.actorId,
        requestHash,
      },
    });
    throw new WorkflowError(guard.reason!, "INVALID_TRANSITION");
  }

  if (
    existing.workflowState === WorkflowState.bid_decision_pending &&
    input.targetState === WorkflowState.response_preparation
  ) {
    const bidDecisionGate = evaluateBidDecisionGate({
      workflowState: existing.workflowState,
      submissionDeadline: existing.submissionDeadline,
      checklistItems: existing.checklistItems,
    });

    if (bidDecisionGate && !bidDecisionGate.canProceed) {
      await prisma.workflowCommandReceipt.create({
        data: {
          commandKey: input.commandKey,
          caseId: input.caseId,
          commandType: CommandType.transition_case,
          status: CommandStatus.rejected,
          actorId: input.actorId,
          requestHash,
        },
      });

      throw new WorkflowError(
        bidDecisionGate.blockers.map((blocker) => blocker.message).join(' '),
        "GUARD_FAILED",
      );
    }
  }

  const now = new Date();
  const newVersion = existing.version + 1;
  const isClosed = TERMINAL_STATES.has(input.targetState);

  const result = await prisma.$transaction(async (tx) => {
    // Atomic version bump — uses the where clause as an optimistic lock
    const updated = await tx.case.update({
      where: { id: input.caseId, version: existing.version },
      data: {
        workflowState: input.targetState,
        version: newVersion,
        workflowStateChangedAt: now,
        lastInteractionChannel: input.channel,
        closedAt: isClosed ? now : undefined,
      },
    });

    const event = await tx.caseEvent.create({
      data: {
        caseId: input.caseId,
        caseVersion: newVersion,
        type: guard.transitionDef!.eventType,
        occurredAt: now,
        actorId: input.actorId,
        originChannel: input.channel,
        fromState: existing.workflowState,
        toState: input.targetState,
        payload: input.payload as object,
      },
    });

    await tx.workflowCommandReceipt.create({
      data: {
        commandKey: input.commandKey,
        caseId: input.caseId,
        commandType: CommandType.transition_case,
        status: CommandStatus.accepted,
        actorId: input.actorId,
        requestHash,
        resultingCaseVersion: newVersion,
        resultingEventId: event.id,
      },
    });

    return { updated, event };
  });

  return {
    status: CommandStatus.accepted,
    commandKey: input.commandKey,
    caseId: input.caseId,
    caseVersion: newVersion,
    eventId: result.event.id,
  };
}

// ---------------------------------------------------------------------------
// Command: save_intake_data
// ---------------------------------------------------------------------------

export interface SaveIntakeDataInput {
  commandKey: string;
  caseId: string;
  channel: Channel;
  actorId: string;
  fields: Record<string, unknown>;
}

export async function saveIntakeData(
  input: SaveIntakeDataInput,
): Promise<CommandResult> {
  const requestHash = hashPayload(input);
  const prior = await checkIdempotency(input.commandKey, requestHash);
  if (prior) return prior;

  const existing = await prisma.case.findUnique({
    where: { id: input.caseId },
  });
  if (!existing) {
    throw new WorkflowError(`Case '${input.caseId}' not found.`, "NOT_FOUND");
  }

  if (existing.workflowState !== WorkflowState.intake_draft) {
    throw new WorkflowError(
      `Intake data can only be saved in 'intake_draft' state, current: '${existing.workflowState}'.`,
      "GUARD_FAILED",
    );
  }

  const now = new Date();
  const newVersion = existing.version + 1;

  // Build the update payload — only allow known mutable intake fields
  const allowedFields: Record<string, string> = {
    submissionDeadline: "submissionDeadline",
    tenderNoticeUrl: "tenderNoticeUrl",
    qualificationAuthorityId: "qualificationAuthorityId",
  };
  const updateData: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input.fields)) {
    if (allowedFields[key]) {
      updateData[allowedFields[key]] = val;
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.case.update({
      where: { id: input.caseId, version: existing.version },
      data: {
        ...updateData,
        version: newVersion,
        lastInteractionChannel: input.channel,
      },
    });

    const event = await tx.caseEvent.create({
      data: {
        caseId: input.caseId,
        caseVersion: newVersion,
        type: EventType.case_intake_data_saved,
        occurredAt: now,
        actorId: input.actorId,
        originChannel: input.channel,
        payload: input.fields as object,
      },
    });

    await tx.workflowCommandReceipt.create({
      data: {
        commandKey: input.commandKey,
        caseId: input.caseId,
        commandType: CommandType.save_intake_data,
        status: CommandStatus.accepted,
        actorId: input.actorId,
        requestHash,
        resultingCaseVersion: newVersion,
        resultingEventId: event.id,
      },
    });

    return { event };
  });

  return {
    status: CommandStatus.accepted,
    commandKey: input.commandKey,
    caseId: input.caseId,
    caseVersion: newVersion,
    eventId: result.event.id,
  };
}

// ---------------------------------------------------------------------------
// Command: add_case_note
// ---------------------------------------------------------------------------

export interface AddCaseNoteInput {
  caseId: string;
  authorId: string;
  body: string;
}

export async function addCaseNote(
  input: AddCaseNoteInput,
): Promise<CaseNoteModel> {
  const existing = await prisma.case.findUnique({
    where: { id: input.caseId },
  });
  if (!existing) {
    throw new WorkflowError(`Case '${input.caseId}' not found.`, "NOT_FOUND");
  }

  return prisma.caseNote.create({
    data: {
      caseId: input.caseId,
      authorId: input.authorId,
      body: input.body,
    },
  });
}

// ---------------------------------------------------------------------------
// Command: add_checklist_item
// ---------------------------------------------------------------------------

export interface AddChecklistItemInput {
  caseId: string;
  title: string;
  createdBy: string;
}

export async function addChecklistItem(
  input: AddChecklistItemInput,
): Promise<CaseChecklistItemModel> {
  const existing = await prisma.case.findUnique({
    where: { id: input.caseId },
  });
  if (!existing) {
    throw new WorkflowError(`Case '${input.caseId}' not found.`, "NOT_FOUND");
  }

  try {
    assertChecklistCaseMutable(existing.workflowState);
  } catch (error) {
    if (error instanceof Error) {
      throw new WorkflowError(error.message, "GUARD_FAILED");
    }
    throw error;
  }

  // Place new item at end by counting existing items
  const count = await prisma.caseChecklistItem.count({
    where: { caseId: input.caseId },
  });

  return prisma.caseChecklistItem.create({
    data: {
      caseId: input.caseId,
      title: input.title.trim(),
      createdBy: input.createdBy,
      sortOrder: count,
    },
  });
}

// ---------------------------------------------------------------------------
// Command: toggle_checklist_item
// ---------------------------------------------------------------------------

export interface ToggleChecklistItemInput {
  itemId: string;
  completed: boolean;
  actorId: string;
}

export async function toggleChecklistItem(
  input: ToggleChecklistItemInput,
): Promise<CaseChecklistItemModel> {
  const item = await prisma.caseChecklistItem.findUnique({
    where: { id: input.itemId },
  });
  if (!item) {
    throw new WorkflowError(
      `Checklist item '${input.itemId}' not found.`,
      "NOT_FOUND",
    );
  }

  const existing = await prisma.case.findUnique({
    where: { id: item.caseId },
  });
  if (!existing) {
    throw new WorkflowError(`Case '${item.caseId}' not found.`, "NOT_FOUND");
  }

  try {
    assertChecklistCaseMutable(existing.workflowState);
  } catch (error) {
    if (error instanceof Error) {
      throw new WorkflowError(error.message, "GUARD_FAILED");
    }
    throw error;
  }

  return prisma.caseChecklistItem.update({
    where: { id: input.itemId },
    data: {
      completed: input.completed,
      completedAt: input.completed ? new Date() : null,
      completedBy: input.completed ? input.actorId : null,
    },
  });
}

// ---------------------------------------------------------------------------
// Command: assign_case
// ---------------------------------------------------------------------------

export interface AssignCaseInput {
  caseId: string;
  assignedTo: string | null;
  actorId: string;
}

export async function assignCase(
  input: AssignCaseInput,
): Promise<{ caseId: string; assignedTo: string | null }> {
  const existing = await prisma.case.findUnique({
    where: { id: input.caseId },
  });
  if (!existing) {
    throw new WorkflowError(`Case '${input.caseId}' not found.`, "NOT_FOUND");
  }

  if (TERMINAL_STATES.has(existing.workflowState)) {
    throw new WorkflowError(
      `Cannot assign a case in terminal state '${existing.workflowState}'.`,
      "GUARD_FAILED",
    );
  }

  await prisma.case.update({
    where: { id: input.caseId },
    data: { assignedTo: input.assignedTo },
  });

  return { caseId: input.caseId, assignedTo: input.assignedTo };
}
