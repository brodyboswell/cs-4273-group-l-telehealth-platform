import { auth } from "@/lib/auth/server";
import { adminData } from "@/lib/admin/store";
import { isUserId } from "@/lib/admin/validation";
import { isRecord } from "@/lib/chat/validation";
import { jsonError } from "@/lib/chat/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const administrator = await auth.getAdminUser();
    if (!administrator) return jsonError(403, "Administrator access is required.");
    if (request.headers.get("origin") !== new URL(request.url).origin)
      return jsonError(403, "Please update access from the administration page.");
    const { userId } = await params;
    if (!isUserId(userId)) return jsonError(400, "Invalid account ID.");
    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || typeof body.approved !== "boolean" || Object.keys(body).some(key => key !== "approved"))
      return jsonError(400, "Provide an approved value of true or false.");
    if (userId === administrator.id && !body.approved)
      return jsonError(409, "You cannot remove your own administrator approval.");
    if (!await adminData.setAccountApproval(userId, body.approved)) return jsonError(404, "Account not found.");
    return Response.json({ approved: body.approved }, { headers: { "cache-control": "private, no-store" } });
  } catch { return jsonError(500, "Could not update access. Please try again."); }
}
