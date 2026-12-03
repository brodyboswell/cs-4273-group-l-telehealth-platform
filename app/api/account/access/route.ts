import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const isAdmin = Boolean(await auth.getAdminUser());
    return Response.json({ isAdmin }, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return Response.json({ isAdmin: false }, { status: 503, headers: { "cache-control": "private, no-store" } });
  }
}
