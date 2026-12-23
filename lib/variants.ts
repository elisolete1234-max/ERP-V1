import { randomUUID } from "node:crypto";
import { requirePermission } from "./auth";
import { rows, run } from "./db";

export type Variant = { id: string; size: string; color: string; price: number; cost: number };

export async function listVariants(product: string) {
  await requirePermission("product:editFinancial");
  return rows<Variant>("SELECT id,size,color,price,cost FROM product_variants WHERE product_id=? AND active=1 ORDER BY rowid",product);
}

// Called inside the design transaction. Retired rows remain immutable for existing orders.
export async function saveVariants(product: string, raw: string) {
  const previous = await listVariants(product);
  const data = JSON.parse(raw);
  if (!Array.isArray(data.items) || data.items.length > 100 ||
      data.version !== JSON.stringify(previous.map(v => v.id))) throw new Error("Revisa las variantes.");
  const seen = new Set<string>();
  const keep = new Set<string>();
  for (const item of data.items) {
    const size = String(item.size ?? "").trim();
    const color = String(item.color ?? "").trim();
    const key = JSON.stringify([size,color]).normalize("NFC").toLowerCase();
    if (!size || !color || size.length > 60 || color.length > 60 || seen.has(key) ||
        ![item.price,item.cost].every(v => /^\d{1,7}(\.\d{1,2})?$/.test(String(v))) || Number(item.price) <= 0)
      throw new Error("Combinación no válida.");
    seen.add(key);
    const price = Number(item.price), cost = Number(item.cost);
    const old = previous.find(v => v.size === size && v.color === color && v.price === price && v.cost === cost);
    if (old) keep.add(old.id);
    else await run("INSERT INTO product_variants(id,product_id,size,color,price,cost) VALUES(?,?,?,?,?,?)",
      randomUUID(),product,size,color,price,cost);
  }
  for (const v of previous) {
    if (!keep.has(v.id)) await run("UPDATE product_variants SET active=0 WHERE id=?", v.id);
  }
}
