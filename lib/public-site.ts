import { randomUUID } from "node:crypto";
import { rows, run, transaction } from "./db";

export type StoreLine = {
  variantId?: string;
  dimensions?: string;
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  iva: number;
};
export type PublicStoreProduct = {
  sampleUrl: string | null;
  variants: {id:string;size:string;color:string;price:number;sampleUrl:string|null}[];
  dimensions: string;
  id: string;
  codigo: string;
  nombre: string;
  descripcionPublica: string;
  imagenUrl: string | null;
  iva: number;
  pvp: number;
  categoriaPublica: string;
  destacado: boolean;
  galeriaImagenes: string[];
};

function nowIso() {
  return new Date().toISOString();
}

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function ensureMax(value: string, max: number, label: string) {
  if (value.length > max) {
    throw new Error(`${label} supera el maximo permitido (${max}).`);
  }
}

export async function createPublicQuoteRequest(input: {
  nombre: string;
  email: string;
  telefono?: string;
  servicio?: string;
  material?: string;
  cantidad?: string;
  cart?: string;
  mensaje: string;
}) {
  const nombre = normalizeText(input.nombre);
  const email = normalizeText(input.email).toLowerCase();
  const telefono = normalizeText(input.telefono ?? "");
  const servicio = normalizeText(input.servicio ?? "");
  const material = normalizeText(input.material ?? "");
  const cantidad = normalizeText(input.cantidad ?? "");
  const mensaje = normalizeText(input.mensaje);

  if (!nombre || !email || !mensaje) {
    throw new Error(
      "Debes completar nombre, email y detalles para solicitar presupuesto.",
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("El email no tiene un formato valido.");
  }

  ensureMax(nombre, 120, "El nombre");
  ensureMax(email, 160, "El email");
  ensureMax(telefono, 40, "El telefono");
  ensureMax(servicio, 80, "El servicio");
  ensureMax(material, 80, "El material");
  ensureMax(cantidad, 30, "La cantidad");
  ensureMax(mensaje, 4000, "El mensaje");

  return transaction(async () => {
    const id = randomUUID();
    const items: StoreLine[] = [];
    if (input.cart) {
      if (input.cart.length > 2000) throw new Error("Carrito no válido.");
      const cart = JSON.parse(input.cart);
      if (!Array.isArray(cart) || !cart.length || cart.length > 3)
        throw new Error("Revisa el carrito.");
      const catalog = await getPublicStoreProducts();
      for (const line of cart) {
        const product = catalog.find((p) => p.id === line.id);
        const variant = product?.variants.find(v => v.id === line.variantId);
        const price = variant?.price ?? product?.pvp ?? 0;
        const dimensions = variant ? variant.size + " · " + variant.color : product?.dimensions;
        if (
          !product ||
          ((product.variants.length || line.variantId != null) && !variant) ||
          price <= 0 ||
          price !== line.price ||
          product.iva !== line.iva ||
          dimensions !== (line.dimensions ?? "") ||
          !Number.isInteger(line.quantity) ||
          line.quantity < 1 ||
          line.quantity > 999 ||
          items.some((i) => i.productId === line.id && i.variantId === variant?.id)
        )
          throw new Error("Revisa el carrito.");
        items.push({
          productId: product.id,
          variantId: variant?.id,
          dimensions,
          name: product.nombre,
          quantity: line.quantity,
          unitPrice: price,
          iva: product.iva,
        });
      }
    }
    await run(
      `INSERT INTO public_quote_requests
      (id, nombre, email, telefono, servicio, material, cantidad, mensaje, estado, creado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      nombre,
      email,
      telefono || null,
      items.length ? "Pedido web" : servicio || null,
      material || null,
      cantidad || null,
      mensaje,
      "NUEVA",
      nowIso(),
    );
    await run(
      "INSERT INTO store_requests(request_id, items) VALUES (?, ?)",
      id,
      JSON.stringify(items),
    );
    return id;
  });
}

export async function getPublicStoreProducts() {
  const products = await rows<{
    sample_url: string | null;
    base_active: number;
    dimensions: string | null;
    id: string;
    codigo: string;
    nombre: string;
    iva_porcentaje: number;
    descripcion_publica: string | null;
    imagen_url: string | null;
    galeria_imagenes: string | null;
    pvp: number;
    categoria_publica: string | null;
    destacado: number;
  }>(
    `SELECT p.id,p.codigo,p.nombre,p.iva_porcentaje,p.descripcion_publica,p.imagen_url,p.galeria_imagenes,
       p.pvp,p.categoria_publica,p.destacado,d.dimensions,m.sample_url,m.activo AS base_active
     FROM products p LEFT JOIN product_designs d ON d.product_id=p.id
     JOIN materials m ON m.id=p.material_id
     WHERE p.activo=1 AND p.visible_en_tienda=1
     ORDER BY p.destacado DESC,p.orden_tienda ASC,p.nombre ASC`,
  );

  const options = new Map<string,PublicStoreProduct["variants"]>();
  if (products.length) {
    const variants = await rows<{product_id:string;id:string;size:string;color:string;price:number;sampleUrl:string|null;available:number}>(
      `SELECT v.product_id,v.id,v.size,v.color,v.price,m.activo AS available,
        CASE WHEN v.material_id IS NOT NULL THEN m.sample_url END AS sampleUrl
       FROM product_variants v JOIN products p ON p.id=v.product_id
       LEFT JOIN materials m ON m.id=COALESCE(v.material_id,p.material_id)
       WHERE v.active=1 AND p.activo=1 AND p.visible_en_tienda=1 ORDER BY v.rowid`);
    for (const {product_id,available,...variant} of variants) {
      const group = options.get(product_id) ?? [];
      if (available) group.push(variant);
      options.set(product_id,group);
    }
  }
  // Never fall back to the base offer when all configured variants are archived.
  return products.filter(p => options.has(p.id) ? options.get(p.id)!.length > 0 : p.base_active).map((product) => ({
    sampleUrl: options.has(product.id) ? null : product.sample_url,
    variants: options.get(product.id) ?? [],
    id: product.id,
    codigo: product.codigo,
    dimensions: product.dimensions || "",
    nombre: product.nombre,
    descripcionPublica:
      product.descripcion_publica ||
      "Producto fabricado bajo pedido con acabado cuidado.",
    imagenUrl: product.imagen_url || null,
    galeriaImagenes: parseGalleryImages(product.galeria_imagenes),
    iva: Number(product.iva_porcentaje ?? 21),
    pvp: Number(product.pvp ?? 0),
    categoriaPublica: product.categoria_publica || "Impresion 3D",
    destacado: Boolean(product.destacado),
  })) satisfies PublicStoreProduct[];
}

function parseGalleryImages(value?: string | null) {
  const raw = value?.trim();
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is string =>
          typeof item === "string" && item.startsWith("/products/"),
      );
    }
  } catch {
    return raw
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter((item) => item.startsWith("/products/"));
  }

  return [];
}
