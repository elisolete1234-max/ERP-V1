import { randomUUID } from "node:crypto";
import {
  canPerformAction,
  requireCurrentUser,
  requirePermission,
  logAuditEvent,
  type AppPermission,
} from "./auth";
import { row, run, transaction } from "./db";
import { createOrderRecord } from "./erp-service";
import type { StoreLine } from "./public-site";

export const tabs = {
  taller: ["Taller", "edit_manufacturing"],
  pedidos: ["Pedidos web", "create_order"],
  costes: ["Costes y sueldos", "view_costs"],
  agenda: ["Agenda y averías", "maintain_printer"],
  modelos: ["Modelos 3D", "product:editTechnical"],
  proveedores: ["Proveedores", "restock_material"],
} as const satisfies Record<string, readonly [string, AppPermission]>;

export async function convertRequest(
  id: string,
  customer: string,
  custom?: { productId: string; quantity: number; unitPrice: number },
) {
  const actor = await requirePermission("create_order");
  return transaction(async () => {
    const quote = await row<{
      items: string | null;
      mensaje: string;
      email: string;
      nombre: string;
      telefono: string;
    }>(
      `SELECT q.*,s.items FROM public_quote_requests q LEFT JOIN store_requests s ON q.id=s.request_id
       WHERE q.id=? AND q.estado IN ('NUEVA','EN_REVISION')`,
      id,
    );
    if (!quote) throw new Error("Solicitud cerrada.");
    const lines: StoreLine[] = JSON.parse(quote.items || "[]");
    for (const line of lines) {
      const product = await row<{ iva_porcentaje: number }>(
        "SELECT iva_porcentaje FROM products WHERE id=?",
        line.productId,
      );
      if (!product || product.iva_porcentaje !== line.iva)
        throw new Error("Ha cambiado el IVA. Revisa la oferta.");
    }
    if (
      !lines.length &&
      (!custom ||
        !Number.isInteger(custom.quantity) ||
        custom.quantity < 1 ||
        custom.quantity > 999 ||
        !Number.isFinite(custom.unitPrice) ||
        custom.unitPrice <= 0)
    )
      throw new Error("Faltan datos de la oferta.");
    if (customer === "new") {
      if (!canPerformAction(actor, "create_customer"))
        throw new Error("Sin permiso.");
      customer = randomUUID();
      await run(
        `INSERT INTO customers(id,codigo,nombre,email,telefono,activo,fecha_creacion)
        SELECT ?,printf('CLI-%03d',COALESCE(MAX(CAST(substr(codigo,5) AS INTEGER)),0)+1),?,?,?,1,? FROM customers`,
        customer,
        quote.nombre,
        quote.email,
        quote.telefono,
        new Date().toISOString(),
      );
    }
    const orderId = await createOrderRecord({
      clienteId: customer,
      lines: lines.length ? lines : [custom!],
      observaciones: quote.mensaje,
    });
    await run(
      "UPDATE public_quote_requests SET estado='CONVERTIDA' WHERE id=?",
      id,
    );
    await run(
      "INSERT INTO store_requests(request_id,items,order_id) VALUES(?,?,?) ON CONFLICT(request_id) DO UPDATE SET order_id=excluded.order_id",
      id,
      quote.items || "[]",
      orderId,
    );
    await logAuditEvent({
      userId: actor.id,
      userEmail: actor.email,
      action: "web_order",
      entityType: "order",
      entityId: orderId,
      summary: "Pedido desde solicitud " + id,
    });
    return orderId;
  });
}

export function labor(
  gross: number,
  extra: number,
  hours: number,
  minutes: number,
) {
  if (
    ![gross, extra, hours, minutes].every(
      (v) => Number.isFinite(v) && v >= 0,
    ) ||
    hours === 0 ||
    hours > 744
  )
    throw new Error("Revisa las horas y los importes.");
  return Number(((((gross + extra) / hours) * minutes) / 60).toFixed(2));
}

export async function schedule(
  printer: string,
  kind: string,
  start: string,
  end: string,
  description: string,
  production: string,
) {
  const actor = await requireCurrentUser();
  if (
    !canPerformAction(actor, "maintain_printer") &&
    !canPerformAction(actor, "edit_manufacturing")
  )
    throw new Error("Sin permiso.");
  if (
    !["Producción", "Avería", "Mantenimiento"].includes(kind) ||
    !description ||
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end)) ||
    end <= start
  )
    throw new Error("Revisa la fecha.");
  if (kind === "Producción") await requirePermission("edit_manufacturing");
  else await requirePermission("maintain_printer");
  return transaction(async () => {
    if (
      !(await row("SELECT id FROM printers WHERE id=? AND activo=1", printer))
    )
      throw new Error("Impresora inactiva.");
    if (
      kind === "Producción" &&
      !(await row(
        "SELECT id FROM manufacturing_orders WHERE id=? AND estado!='COMPLETADA' AND (impresora_id IS NULL OR impresora_id=?)",
        production,
        printer,
      ))
    )
      throw new Error("Revisa la orden.");
    if (
      await row(
        "SELECT id FROM workshop_events WHERE (printer_id=? OR production_id=?) AND start_at<? AND end_at>? AND closed_at IS NULL",
        printer,
        kind === "Producción" ? production : null,
        end,
        start,
      )
    )
      throw new Error("Horario ocupado. Revisa la impresora y la orden de fabricación.");
    await run(
      "INSERT INTO workshop_events(id,printer_id,kind,start_at,end_at,description,production_id) VALUES(?,?,?,?,?,?,?)",
      randomUUID(),
      printer,
      kind,
      start,
      end,
      description,
      kind === "Producción" ? production : null,
    );
  });
}
