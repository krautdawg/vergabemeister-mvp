import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuthApi } from "@/lib/auth";
import { allowedTargets } from "@/lib/workflow-transitions";
import { assignCase, WorkflowError } from "@/lib/workflow-commands";
import { computeDeadlineUrgency } from "@/lib/deadline-urgency";
import { evaluateBidDecisionGate } from "@/lib/bid-decision-gate";

/**
 * GET /api/cases/[id] — Return a single case with full detail for
 * timeline/detail rendering: current state, intake payload, audit/event
 * history, field provenance, and optimistic concurrency version.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  const caseRecord = await prisma.case.findUnique({
    where: { id: caseId },
    include: {
      events: {
        orderBy: { occurredAt: "asc" },
      },
      fieldProvenance: true,
      artifacts: {
        orderBy: { attachedAt: "desc" },
      },
      notes: {
        orderBy: { createdAt: "desc" },
      },
      checklistItems: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!caseRecord) {
    return Response.json(
      { error: `Case '${caseId}' not found.` },
      { status: 404 },
    );
  }

  return Response.json({
    ...caseRecord,
    allowedTargets: allowedTargets(caseRecord.workflowState),
    deadlineUrgency: computeDeadlineUrgency(caseRecord.submissionDeadline, caseRecord.workflowState),
    bidDecisionGate: evaluateBidDecisionGate({
      workflowState: caseRecord.workflowState,
      submissionDeadline: caseRecord.submissionDeadline,
      checklistItems: caseRecord.checklistItems.map((item) => ({
        id: item.id,
        title: item.title,
        completed: item.completed,
      })),
    }),
  });
}

/**
 * PATCH /api/cases/[id] — Update mutable case fields (currently: assignedTo).
 * Body: { assignedTo?: string | null, actorId?: string }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  let payload: { assignedTo?: string | null; actorId?: string };
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (payload.assignedTo === undefined) {
    return Response.json(
      { error: "No updatable fields provided. Supported: assignedTo." },
      { status: 400 },
    );
  }

  try {
    const result = await assignCase({
      caseId,
      assignedTo: payload.assignedTo ?? null,
      actorId: payload.actorId ?? "operator",
    });
    return Response.json(result);
  } catch (err) {
    if (err instanceof WorkflowError) {
      const status = err.code === "NOT_FOUND" ? 404 : 400;
      return Response.json({ error: err.message }, { status });
    }
    throw err;
  }
}
