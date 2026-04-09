import { type NextRequest } from "next/server";
import { requireAuthApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addCaseNote, WorkflowError } from "@/lib/workflow-commands";

/**
 * GET /api/cases/[id]/notes — List notes for a case, newest first.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  const notes = await prisma.caseNote.findMany({
    where: { caseId },
    orderBy: { createdAt: "desc" },
  });

  return Response.json(notes);
}

/**
 * POST /api/cases/[id]/notes — Add a work note to a case.
 * Body: { authorId: string, body: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  let payload: { authorId?: string; body?: string };
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!payload.body || typeof payload.body !== "string" || !payload.body.trim()) {
    return Response.json({ error: "Field 'body' is required." }, { status: 400 });
  }

  const authorId = payload.authorId ?? "operator";

  try {
    const note = await addCaseNote({
      caseId,
      authorId,
      body: payload.body.trim(),
    });
    return Response.json(note, { status: 201 });
  } catch (err) {
    if (err instanceof WorkflowError && err.code === "NOT_FOUND") {
      return Response.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
