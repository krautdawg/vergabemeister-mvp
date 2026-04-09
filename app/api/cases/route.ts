import { type NextRequest } from "next/server";
import {
  createOrOpenCase,
  WorkflowError,
  type CreateCaseInput,
} from "@/lib/workflow-commands";
import { Channel } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/db";
import { requireAuthApi } from "@/lib/auth";
import { computeDeadlineUrgency } from "@/lib/deadline-urgency";

/**
 * POST /api/cases — Create or idempotently open a tender case.
 *
 * Body JSON:
 *   commandKey        string   (required) idempotency key
 *   tenderReference   string   (required)
 *   issuingAuthority  string   (required)
 *   publicationDate   string   (required) ISO-8601 date
 *   submissionDeadline string  (required) ISO-8601 date
 *   tenderNoticeUrl   string   (optional)
 *   channel           "web" | "chat" | "system" (required)
 *   actorId           string   (required)
 */
export async function POST(request: NextRequest) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // --- Validate required fields ---
  const required = [
    "commandKey",
    "tenderReference",
    "issuingAuthority",
    "publicationDate",
    "submissionDeadline",
    "channel",
    "actorId",
  ] as const;

  for (const field of required) {
    if (!body[field]) {
      return Response.json(
        { error: `Missing required field: '${field}'.` },
        { status: 400 },
      );
    }
  }

  const channel = body.channel as string;
  if (!["web", "chat", "system"].includes(channel)) {
    return Response.json(
      { error: `Invalid channel: '${channel}'. Must be web, chat, or system.` },
      { status: 400 },
    );
  }

  const publicationDate = new Date(body.publicationDate as string);
  const submissionDeadline = new Date(body.submissionDeadline as string);
  if (isNaN(publicationDate.getTime()) || isNaN(submissionDeadline.getTime())) {
    return Response.json(
      { error: "Invalid date format for publicationDate or submissionDeadline." },
      { status: 400 },
    );
  }

  const input: CreateCaseInput = {
    commandKey: body.commandKey as string,
    tenderReference: body.tenderReference as string,
    issuingAuthority: body.issuingAuthority as string,
    publicationDate,
    submissionDeadline,
    tenderNoticeUrl: (body.tenderNoticeUrl as string) || undefined,
    channel: channel as Channel,
    actorId: body.actorId as string,
  };

  try {
    const result = await createOrOpenCase(input);
    return Response.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof WorkflowError) {
      const status =
        err.code === "DUPLICATE_CASE" ? 409 :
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
 * GET /api/cases — List cases (basic read surface).
 */
export async function GET(request: NextRequest) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const limit = Math.min(
    Number(request.nextUrl.searchParams.get("limit") ?? 50),
    200,
  );
  const offset = Number(request.nextUrl.searchParams.get("offset") ?? 0);

  const cases = await prisma.case.findMany({
    take: limit,
    skip: offset,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      caseNumber: true,
      tenderReference: true,
      issuingAuthority: true,
      publicationDate: true,
      submissionDeadline: true,
      workflowState: true,
      version: true,
      lastInteractionChannel: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const enriched = cases.map((c) => ({
    ...c,
    deadlineUrgency: computeDeadlineUrgency(c.submissionDeadline, c.workflowState),
  }));

  return Response.json({ cases: enriched, limit, offset });
}
