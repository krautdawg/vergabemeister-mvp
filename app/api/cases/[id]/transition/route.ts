import { type NextRequest } from "next/server";
import {
  transitionCase,
  WorkflowError,
  type TransitionCaseInput,
} from "@/lib/workflow-commands";
import { allowedTargets } from "@/lib/workflow-transitions";
import { Channel, WorkflowState } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { requireAuthApi } from "@/lib/auth";

const VALID_STATES = new Set(Object.values(WorkflowState));
const VALID_CHANNELS = new Set(Object.values(Channel));

/**
 * PATCH /api/cases/[id]/transition — Execute a guarded workflow transition.
 *
 * Body JSON:
 *   commandKey       string   (required) idempotency key
 *   targetState      string   (required) desired WorkflowState
 *   channel          "web" | "chat" | "system" (required)
 *   actorId          string   (required)
 *   payload          object   (optional, default {})
 *   expectedVersion  number   (optional) optimistic-lock guard
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // --- Validate required fields ---
  for (const field of ["commandKey", "targetState", "channel", "actorId"] as const) {
    if (!body[field]) {
      return Response.json(
        { error: `Missing required field: '${field}'.` },
        { status: 400 },
      );
    }
  }

  const targetState = body.targetState as string;
  if (!VALID_STATES.has(targetState as WorkflowState)) {
    return Response.json(
      { error: `Invalid targetState: '${targetState}'.` },
      { status: 400 },
    );
  }

  const channel = body.channel as string;
  if (!VALID_CHANNELS.has(channel as Channel)) {
    return Response.json(
      { error: `Invalid channel: '${channel}'.` },
      { status: 400 },
    );
  }

  const input: TransitionCaseInput = {
    commandKey: body.commandKey as string,
    caseId,
    targetState: targetState as WorkflowState,
    channel: channel as Channel,
    actorId: body.actorId as string,
    payload: (body.payload as Record<string, unknown>) ?? {},
    expectedVersion:
      body.expectedVersion != null
        ? Number(body.expectedVersion)
        : undefined,
  };

  try {
    const result = await transitionCase(input);
    return Response.json(result);
  } catch (err) {
    if (err instanceof WorkflowError) {
      const status =
        err.code === "NOT_FOUND" ? 404 :
        err.code === "VERSION_CONFLICT" ? 409 :
        err.code === "INVALID_TRANSITION" ? 422 :
        err.code === "GUARD_FAILED" ? 409 :
        400;
      return Response.json(
        { error: err.message, code: err.code },
        { status },
      );
    }
    throw err;
  }
}

/**
 * GET /api/cases/[id]/transition — Return allowed target states for the case.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  const existing = await prisma.case.findUnique({
    where: { id: caseId },
    select: { workflowState: true, version: true },
  });

  if (!existing) {
    return Response.json(
      { error: `Case '${caseId}' not found.` },
      { status: 404 },
    );
  }

  return Response.json({
    caseId,
    currentState: existing.workflowState,
    version: existing.version,
    allowedTargets: allowedTargets(existing.workflowState),
  });
}
