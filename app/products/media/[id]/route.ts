import { row } from "@/lib/db";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const image = await row<{ content: ArrayBuffer }>(
    "SELECT content FROM workshop_files WHERE id=? AND product_id IS NULL AND mime='image/webp'",
    (await params).id,
  );
  return image
    ? new Response(image.content, {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "public,max-age=86400",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : new Response(null, { status: 404 });
}
