"use server";
import { randomUUID } from "node:crypto";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { row, run, transaction } from "@/lib/db";
import { convertRequest, labor, schedule, saveDesign } from "@/lib/workshop";

async function saveVersion(product: string, file: File) {
  await requirePermission("product:editTechnical");
  if (!file.size || file.size > 3000000 || !/[.](stl|3mf)$/i.test(file.name) ||
      !(await row("SELECT id FROM products WHERE id=? AND activo=1", product)))
    throw new Error("Archivo no válido.");
  await run(
    "INSERT INTO workshop_files(id,name,product_id,mime,content,created_at) VALUES(?,?,?,?,?,?)",
    randomUUID(), file.name, product, "application/octet-stream",
    Buffer.from(await file.arrayBuffer()), new Date().toISOString(),
  );
}

export async function save(form: FormData) {
  const val = (k: string) => String(form.get(k) ?? "").trim();
  const num = (k: string) => {
    const n = Number(val(k));
    if (!val(k) || !Number.isFinite(n) || n < 0 || n > 10000000)
      throw new Error();
    return n;
  };
  const id = val("id");
  const month = val("month");
  const tab = val("tab");
  const path =
    "/gestion?tab=" +
    encodeURIComponent(tab) +
    "&month=" +
    encodeURIComponent(month) +
    (tab === "ficha" ? "&product=" + encodeURIComponent(id) : "");
  try {
    switch (tab) {
      case "ficha": {
        const file = form.get("file");
        await transaction(async () => {
          await saveDesign(id, form);
          if (file instanceof File && file.size > 0) await saveVersion(id, file);
        });
        revalidatePath("/tienda");
        revalidatePath("/");
        break;
      }
      case "pedidos": {
        await requirePermission("create_order");
        if (val("command") === "convert") {
          const order = await convertRequest(
            id,
            val("customer"),
            val("product")
              ? {
                  productId: val("product"),
                  quantity: num("quantity"),
                  unitPrice: num("price"),
                }
              : undefined,
          );
          redirect("/?section=pedidos&pedidoId=" + encodeURIComponent(order));
        }
        const state = val("command");
        if (!["EN_REVISION", "DESCARTADA", "NUEVA"].includes(state))
          throw new Error();
        await run(
          "UPDATE public_quote_requests SET estado=? WHERE id=? AND estado!='CONVERTIDA'",
          state,
          id,
        );
        break;
      }
      case "costes": {
        await requirePermission("product:editFinancial");
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error();
        if (val("product")) {
          const person = await row<{
            gross: number;
            extra: number;
            hours: number;
          }>(
            "SELECT gross,extra,hours FROM staff_costs WHERE employee=? AND month=?",
            id,
            month,
          );
          if (!person) throw new Error();
          const cost = labor(
            person.gross,
            person.extra,
            person.hours,
            num("minutes"),
          );
          await run(
            "UPDATE products SET coste_mano_obra=? WHERE id=? AND activo=1",
            cost,
            val("product"),
          );
        } else {
          const gross = num("gross"),
            extra = num("extra"),
            hours = num("hours");
          labor(gross, extra, hours, 60);
          if (!val("employee")) throw new Error();
          await run(
            "INSERT INTO staff_costs(employee,month,gross,extra,hours) VALUES(?,?,?,?,?) ON CONFLICT(employee,month) DO UPDATE SET gross=excluded.gross,extra=excluded.extra,hours=excluded.hours",
            val("employee"),
            month,
            gross,
            extra,
            hours,
          );
        }
        break;
      }
      case "agenda": {
        if (id) {
          const event = await row<{ kind: string }>(
            "SELECT kind FROM workshop_events WHERE id=?",
            id,
          );
          await requirePermission(
            event?.kind === "Producción"
              ? "edit_manufacturing"
              : "maintain_printer",
          );
          await run(
            "UPDATE workshop_events SET closed_at=? WHERE id=? AND closed_at IS NULL",
            new Date().toISOString(),
            id,
          );
        } else
          await schedule(
            val("printer"),
            val("kind"),
            val("start"),
            val("end"),
            val("description"),
            val("production"),
          );
        break;
      }
      case "proveedores": {
        await requirePermission("restock_material");
        if (!val("name") || !val("contact")) throw new Error();
        await run(
          "INSERT INTO suppliers(id,name,contact,notes) VALUES(?,?,?,?) ON CONFLICT(name) DO UPDATE SET contact=excluded.contact,notes=excluded.notes",
          randomUUID(),
          val("name"),
          val("contact"),
          val("notes"),
        );
        break;
      }
      case "modelos": {
        const file = form.get("file");
        if (!(file instanceof File)) throw new Error();
        await saveVersion(val("product"), file);
        break;
      }
      default:
        throw new Error();
    }
    revalidatePath("/gestion");
  } catch (error) {
    unstable_rethrow(error);
    redirect(path + "&status=error");
  }
  redirect(path + "&status=ok");
}
