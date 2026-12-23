export const supplyStates = ["Sin comprobar", "Disponible", "Agotado", "Dado de baja"] as const;

export type MaterialProfile = {
  official_sku: string | null;
  color_hex: string | null;
  official_url: string | null;
  datasheet_url: string | null;
  purchase_url: string | null;
  purchase_price: number | null;
  supply_status: string;
  sample_url: string | null;
};

function link(value: string | null | undefined, image = false) {
  const raw = value?.trim();
  if (!raw) return null;
  if (image && /^\/products\/media\/[a-f0-9-]{36}$/.test(raw)) return raw;
  if (raw.length <= 2048 && /^https?:\/\//i.test(raw) && URL.canParse(raw)) {
    const url = new URL(raw);
    if (!url.username && !url.password) return url.href;
  }
  throw new Error("Usa enlaces web completos con https:// y sin credenciales.");
}

export function materialProfile(input: Partial<MaterialProfile>): MaterialProfile {
  const price = input.purchase_price ?? null;
  const sku = input.official_sku?.trim() || null;
  const hex = input.color_hex?.trim().toUpperCase() || null;
  if ((sku && sku.length > 100) || (hex && !/^#[A-F0-9]{6}$/.test(hex)))
    throw new Error("Revisa la referencia y el color (formato #RRGGBB).");
  const status = supplyStates.find(s => s === (input.supply_status ?? supplyStates[0]));
  if (!status || (price !== null && (!Number.isFinite(price) || price < 0 || price > 9999999)))
    throw new Error("Revisa el estado y el precio de compra.");
  return {
    official_sku: sku,
    color_hex: hex,
    official_url: link(input.official_url),
    datasheet_url: link(input.datasheet_url),
    purchase_url: link(input.purchase_url),
    purchase_price: price === null ? null : Number(price.toFixed(2)),
    supply_status: status,
    sample_url: link(input.sample_url, true),
  };
}
