import { requirePermission } from "@/lib/auth";
import { row } from "@/lib/db";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requirePermission("product:editTechnical");
  } catch {
    return new Response(null, { status: 403 });
  }
  const file = await row<{ name: string; content: ArrayBuffer }>(
    "SELECT name,content FROM workshop_files WHERE id=? AND product_id IS NOT NULL",
    (await params).id,
  );
  return file
    ? new Response(file.content, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition":
            "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404 });
}
