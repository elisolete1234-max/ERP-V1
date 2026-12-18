import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { run } from "@/lib/db";
import path from "node:path";
import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth";

export const runtime = "nodejs";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const allowedTypes = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);
const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export async function POST(request: Request) {
  try {
    await requirePermission("product:editTechnical");

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Selecciona una imagen valida." },
        { status: 400 },
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        { error: "La imagen esta vacia." },
        { status: 400 },
      );
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "La imagen supera el limite de 5 MB." },
        { status: 400 },
      );
    }

    const originalExtension = path.extname(file.name).toLowerCase();
    const mimeExtension = allowedTypes.get(file.type);

    if (!mimeExtension || !allowedExtensions.has(originalExtension)) {
      return NextResponse.json(
        { error: "Formato no permitido. Usa JPG, PNG o WEBP." },
        { status: 400 },
      );
    }

    const image = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 32000000,
    });
    const { format } = await image.metadata();
    if (!["png", "jpeg", "webp"].includes(format || "")) throw new Error();
    const bytes = await image
      .rotate()
      .resize(1400, 1400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const id = randomUUID();
    await run(
      "INSERT INTO workshop_files(id,name,mime,content,created_at) VALUES(?,?,?,?,?)",
      id,
      id + ".webp",
      "image/webp",
      bytes,
      new Date().toISOString(),
    );
    return NextResponse.json({ path: "/products/media/" + id });
  } catch {
    return NextResponse.json(
      {
        error:
          "No se pudo guardar la imagen. Revisa el formato y los permisos.",
      },
      { status: 400 },
    );
  }
}
