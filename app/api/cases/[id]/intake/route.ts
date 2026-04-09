import { type NextRequest } from "next/server";
import {
  saveIntakeData,
  WorkflowError,
  type SaveIntakeDataInput,
} from "@/lib/workflow-commands";
import { Channel } from "@/lib/generated/prisma/enums";
import { requireAuthApi } from "@/lib/auth";

const VALID_CHANNELS = new Set(Object.values(Channel));

/**
 * PATCH /api/cases/[id]/intake — Persist intake field data.
 *
 * Body JSON:
 *   commandKey  string   (required) idempotency key
 *   channel     "web" | "chat" | "system" (required)
 *   actorId     string   (required)
 *   fields      object   (required) { submissionDeadline?, tenderNoticeUrl?, qualificationAuthorityId? }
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
  for (const field of ["commandKey", "channel", "actorId", "fields"] as const) {
    if (!body[field]) {
      return Response.json(
        { error: `Missing required field: '${field}'.` },
        { status: 400 },
      );
    }
  }

  const channel = body.channel as string;
  if (!VALID_CHANNELS.has(channel as Channel)) {
    return Response.json(
      { error: `Invalid channel: '${channel}'.` },
      { status: 400 },
    );
  }

  if (typeof body.fields !== "object" || body.fields === null || Array.isArray(body.fields)) {
    return Response.json(
      { error: "'fields' must be a non-null object." },
      { status: 400 },
    );
  }

  const input: SaveIntakeDataInput = {
    commandKey: body.commandKey as string,
    caseId,
    channel: channel as Channel,
    actorId: body.actorId as string,
    fields: body.fields as Record<string, unknown>,
  };

  try {
    const result = await saveIntakeData(input);
    return Response.json(result);
  } catch (err) {
    if (err instanceof WorkflowError) {
      const status =
        err.code === "NOT_FOUND" ? 404 :
        err.code === "GUARD_FAILED" ? 422 :
        400;
      return Response.json(
        { error: err.message, code: err.code },
        { status },
      );
    }
    throw err;
  }
}
