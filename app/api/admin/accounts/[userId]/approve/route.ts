import { auth } from "@/lib/auth/server";
import { adminData } from "@/lib/admin/store";
import { isUserId } from "@/lib/admin/validation";
import { jsonError } from "@/lib/chat/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  try {
    if (!await auth.getAdminUser()) return jsonError(403, "Administrator access is required.");
    if (request.headers.get("origin") !== new URL(request.url).origin)
      return jsonError(403, "Please approve accounts from the administration page.");
    const { userId } = await params;
    if (!isUserId(userId)) return jsonError(400, "Invalid account ID.");
    if (!await adminData.approveAccount(userId)) return jsonError(404, "Account not found.");
    return Response.json({ approved: true }, { headers: { "cache-control": "private, no-store" } });
  } catch { return jsonError(500, "Could not approve the account. Please try again."); }
}
