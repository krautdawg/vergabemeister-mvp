import { type NextRequest } from "next/server";
import { requireAuthApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addChecklistItem, WorkflowError } from "@/lib/workflow-commands";

/**
 * GET /api/cases/[id]/checklist — List checklist items for a case.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  const items = await prisma.caseChecklistItem.findMany({
    where: { caseId },
    orderBy: { sortOrder: "asc" },
  });

  return Response.json(items);
}

/**
 * POST /api/cases/[id]/checklist — Add a checklist item to a case.
 * Body: { title: string, createdBy?: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { id: caseId } = await params;

  let payload: { title?: string; createdBy?: string };
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!payload.title || typeof payload.title !== "string" || !payload.title.trim()) {
    return Response.json({ error: "Field 'title' is required." }, { status: 400 });
  }

  try {
    const item = await addChecklistItem({
      caseId,
      title: payload.title,
      createdBy: payload.createdBy ?? "web-operator",
    });
    return Response.json(item, { status: 201 });
  } catch (err) {
    if (err instanceof WorkflowError && err.code === "NOT_FOUND") {
      return Response.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
