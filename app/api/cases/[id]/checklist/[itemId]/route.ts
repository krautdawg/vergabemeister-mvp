import { type NextRequest } from "next/server";
import { requireAuthApi } from "@/lib/auth";
import { toggleChecklistItem, WorkflowError } from "@/lib/workflow-commands";

/**
 * PATCH /api/cases/[id]/checklist/[itemId] — Toggle a checklist item.
 * Body: { completed: boolean, actorId?: string }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  const authErr = await requireAuthApi();
  if (authErr) return authErr;

  const { itemId } = await params;

  let payload: { completed?: boolean; actorId?: string };
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (typeof payload.completed !== "boolean") {
    return Response.json(
      { error: "Field 'completed' (boolean) is required." },
      { status: 400 },
    );
  }

  try {
    const item = await toggleChecklistItem({
      itemId,
      completed: payload.completed,
      actorId: payload.actorId ?? "web-operator",
    });
    return Response.json(item);
  } catch (err) {
    if (err instanceof WorkflowError && err.code === "NOT_FOUND") {
      return Response.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
}
