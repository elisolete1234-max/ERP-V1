import Link from "next/link";
import { redirect } from "next/navigation";
import { canPerformAction, getCurrentUser, getRoleLabel } from "@/lib/auth";
import { row, rows } from "@/lib/db";
import { getAppSnapshot } from "@/lib/erp-service";
import { labor, tabs } from "@/lib/workshop";
import { euros, net } from "@/lib/pricing";
import type { StoreLine } from "@/lib/public-site";
import { SubmitButton } from "../components/form-ui";
import { save } from "./actions";
import { DesignSheet } from "./design-sheet";
import "./workshop.css";

type Tab = keyof typeof tabs;
function Fields({ tab, id, month }: { tab: Tab; id?: string; month?: string }) {
  return (
    <>
      <input type="hidden" name="tab" value={tab} />
      <input type="hidden" name="id" value={id || ""} />
      <input type="hidden" name="month" value={month || ""} />
    </>
  );
}
async function productSelect() {
  const products = await rows<{ id: string; nombre: string; codigo: string }>(
    "SELECT id,nombre,codigo FROM products WHERE activo=1 ORDER BY nombre",
  );
  return (
    <label>
      Producto
      <select name="product" required>
        <option value="">Seleccionar</option>
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {p.codigo} · {p.nombre}
          </option>
        ))}
      </select>
    </label>
  );
}
async function WorkshopBoard({ canEdit }: { canEdit: boolean }) {
  const [machines, jobs, events] = await Promise.all([
    rows<{nombre:string; estado:string; id:string}>(
      "SELECT id,nombre,estado FROM printers WHERE activo=1 ORDER BY nombre"),
    rows<{codigo:string; estado:string; cantidad:number; nombre:string; impresora:string|null; producto_id:string}>(
      `SELECT m.codigo,m.estado,m.cantidad,m.producto_id,p.nombre || COALESCE(' · ' || v.size || ' · ' || v.color,'') AS nombre,pr.nombre AS impresora
       FROM manufacturing_orders m JOIN products p ON p.id=m.producto_id
       LEFT JOIN order_lines l ON l.id=m.linea_pedido_id LEFT JOIN product_variants v ON v.id=l.variant_id
       LEFT JOIN printers pr ON pr.id=m.impresora_id
       WHERE m.estado NOT IN ('COMPLETADA','CANCELADA') ORDER BY m.codigo`),
    rows<{id:string; nombre:string; kind:string; start_at:string}>(
      `SELECT e.id,p.nombre,e.kind,e.start_at FROM workshop_events e
       JOIN printers p ON e.printer_id=p.id WHERE e.closed_at IS NULL ORDER BY e.start_at`),
  ]);
  return <div className="grid gap-6 lg:grid-cols-2">
    <section className="space-y-3">
      <h2>En producción y pendientes ({jobs.length})</h2>
      <Link href="/?section=fabricacion">Gestionar fabricación</Link>
      {!jobs.length && <p>No hay órdenes abiertas.</p>}
      {jobs.map(j => <article key={j.codigo}>
        <strong>{j.codigo} · {j.nombre} × {j.cantidad}</strong>
        <p>{j.impresora || "Sin asignar"} · {j.estado.replaceAll("_"," ")}</p>
        {canEdit && <Link href={"/gestion?tab=ficha&product="+encodeURIComponent(j.producto_id)}>Diseño y tienda</Link>}
      </article>)}
    </section>
    <section className="space-y-3">
      <h2>Impresoras activas ({machines.length})</h2>
      <Link href="/?section=impresoras">Gestionar impresoras</Link>
      {machines.map(m => <article key={m.id}><strong>{m.nombre}</strong> · {m.estado.replaceAll("_"," ")}</article>)}
      <h2>Agenda abierta ({events.length})</h2>
      <Link href="/gestion?tab=agenda">Planificar turnos y averías</Link>
      {events.map(e => <article key={e.id}><strong>{e.nombre} · {e.kind}</strong>
        <p>{e.start_at.slice(0,16).replace("T"," ")}</p></article>)}
    </section>
  </div>;
}

async function Inbox() {
  const requests = await rows<{
    id: string;
    nombre: string;
    email: string;
    telefono: string;
    servicio: string;
    material: string;
    cantidad: string;
    mensaje: string;
    estado: string;
    creado_en: string;
    items: string;
    codigo: string;
  }>(
    "SELECT q.*,s.items,o.codigo FROM public_quote_requests q LEFT JOIN store_requests s ON s.request_id=q.id LEFT JOIN orders o ON o.id=s.order_id ORDER BY q.estado='NUEVA' DESC,q.creado_en DESC",
  );
  const customers = await rows<{ id: string; nombre: string; codigo: string }>(
    "SELECT id,nombre,codigo FROM customers WHERE activo=1 ORDER BY nombre",
  );
  const products = await productSelect();
  return (
    <>
      {!requests.length && <p>No hay solicitudes de la tienda.</p>}
      {requests.map((q) => {
        const lines: StoreLine[] = JSON.parse(q.items || "[]");
        return (
          <article key={q.id}>
            <div className="flex flex-wrap gap-3 justify-between">
              <h2>
                {q.nombre} · {q.servicio || "Presupuesto"}
              </h2>
              <strong>
                {q.estado.replace("_", " ")} · {q.creado_en.slice(0, 10)}
              </strong>
            </div>
            <a href={"mailto:" + encodeURIComponent(q.email)}>{q.email}</a>{" "}
            {q.telefono}
            <p>
              {[q.cantidad, q.material, q.mensaje].filter(Boolean).join(" · ")}
            </p>
            {lines.map((l) => (
              <p key={l.variantId || l.productId}>
                {l.quantity} × {l.name} · {euros(l.unitPrice)} / ud · IVA{" "}
                {l.iva}%
                {l.dimensions && " · " + l.dimensions}
              </p>
            ))}
            {!!lines.length && (
              <strong>
                Total con IVA{" "}
                {euros(
                  lines.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0),
                )}
              </strong>
            )}
            {q.codigo ? (
              <Link href={"/?section=pedidos&pedidoId=" + q.codigo}>
                Abrir {q.codigo}
              </Link>
            ) : (
              <>
                <form action={save}>
                  <Fields tab="pedidos" id={q.id} />
                  {q.estado === "NUEVA" && (
                    <button name="command" value="EN_REVISION">
                      Revisar
                    </button>
                  )}
                  {q.estado === "DESCARTADA" ? (
                    <button name="command" value="NUEVA">
                      Reabrir
                    </button>
                  ) : (
                    <button name="command" value="DESCARTADA">
                      Descartar
                    </button>
                  )}
                </form>
                {q.estado !== "DESCARTADA" && (
                  <details>
                    <summary>Preparar pedido</summary>
                    <form action={save}>
                      <Fields tab="pedidos" id={q.id} />
                      <input type="hidden" name="command" value="convert" />
                      <label>
                        Cliente
                        <select name="customer" required>
                          <option value="">Seleccionar cliente</option>
                          <option value="new">
                            Crear cliente con estos datos
                          </option>
                          {customers.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.codigo} · {c.nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!lines.length && (
                        <>
                          {products}
                          <label>
                            Unidades
                            <input
                              name="quantity"
                              type="number"
                              min="1"
                              max="999"
                              defaultValue="1"
                              required
                            />
                          </label>
                          <label>
                            Precio unitario con IVA (€)
                            <input
                              name="price"
                              type="number"
                              min=".01"
                              step=".01"
                              required
                            />
                          </label>
                        </>
                      )}
                      <SubmitButton>Crear borrador</SubmitButton>
                    </form>
                  </details>
                )}
              </>
            )}
          </article>
        );
      })}
    </>
  );
}

async function Costs({ month }: { month: string }) {
  const [staff, { products }, totals] = await Promise.all([
    rows<{ employee: string; gross: number; extra: number; hours: number }>(
      "SELECT employee,gross,extra,hours FROM staff_costs WHERE month=? ORDER BY employee",
      month,
    ),
    getAppSnapshot("productos"),
    row<{ sales: number; cost: number }>(
      `SELECT COALESCE(SUM(i.total-i.iva),0) sales,COALESCE(SUM(o.coste_total_pedido),0) cost FROM invoices i JOIN orders o ON o.id=i.pedido_id WHERE substr(i.fecha,1,7)=?`,
      month,
    ),
  ]);
  const activeProducts = products.filter((p) => p.activo);
  const salaries = staff.reduce((n, r) => n + r.gross + r.extra, 0);
  return (
    <>
      <form>
        <input type="hidden" name="tab" value="costes" />
        <label>
          Mes
          <input name="month" type="month" defaultValue={month} required />
        </label>
        <button>Consultar</button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Facturado sin IVA", totals.sales],
          ["Producción facturada", totals.cost],
          ["Margen estimado", totals.sales - totals.cost],
          ["Coste de personal", salaries],
        ].map(([k, v]) => (
          <div key={k} className="border-l-4 border-teal-600 pl-3">
            {k}
            <strong className="block text-xl">{euros(Number(v))}</strong>
          </div>
        ))}
      </div>
      <p>
        El margen descuenta el coste de los pedidos facturados, incluida su mano
        de obra. El gasto de personal se muestra por separado.
      </p>
      <h2>Sueldos mensuales</h2>
      <form action={save}>
        <Fields tab="costes" month={month} />
        <label>
          Empleado o referencia
          <input name="employee" required maxLength={100} />
        </label>
        <label>
          Bruto (€)
          <input name="gross" type="number" min="0" step=".01" required />
        </label>
        <label>
          Extras de empresa (€)
          <input
            name="extra"
            type="number"
            min="0"
            step=".01"
            defaultValue="0"
            required
          />
        </label>
        <label>
          Horas productivas
          <input
            name="hours"
            type="number"
            min=".01"
            max="744"
            step=".01"
            required
          />
        </label>
        <SubmitButton>Guardar o actualizar</SubmitButton>
      </form>
      {staff.map((r) => (
        <article key={r.employee}>
          <strong>
            {r.employee} · {euros(labor(r.gross, r.extra, r.hours, 60))}/h
          </strong>
          <p>
            {euros(r.gross)} bruto + {euros(r.extra)} adicionales · {r.hours} h
          </p>
          <details>
            <summary>Asignar mano de obra a un producto</summary>
            <form action={save}>
              <Fields tab="costes" id={r.employee} month={month} />
              <label>
                Producto
                <select name="product" required>
                  <option value="">Seleccionar</option>
                  {activeProducts.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.nombre} · actual {euros(p.coste_mano_obra)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Minutos por unidad
                <input
                  name="minutes"
                  type="number"
                  step=".01"
                  min="0"
                  required
                />
              </label>
              <SubmitButton>Reemplazar coste unitario</SubmitButton>
            </form>
          </details>
        </article>
      ))}
      <h2>Rentabilidad por unidad</h2>
      {!products.length && (
        <Link href="/?section=productos">Crear producto</Link>
      )}
      {products.map((p) => (
        <article key={p.id}>
          <Link href={"/?section=productos&productoId=" + p.codigo}>
            {p.codigo} · {p.nombre}
          </Link>
          <p>
            Sin IVA {euros(net(p.pvp, p.iva_porcentaje))} · Con IVA (
            {p.iva_porcentaje}%) {euros(p.pvp)} · Producción{" "}
            {euros(p.coste_total_producto)} · Mano de obra incluida{" "}
            {euros(p.coste_mano_obra)}
          </p>
          <strong>
            Margen estimado{" "}
            {euros(net(p.pvp, p.iva_porcentaje) - p.coste_total_producto)}
          </strong>
        </article>
      ))}
    </>
  );
}

async function Agenda({
  production,
  maintenance,
}: {
  production: boolean;
  maintenance: boolean;
}) {
  const machines = await rows<{ id: string; nombre: string }>(
    "SELECT id,nombre FROM printers WHERE activo=1 ORDER BY nombre",
  );
  const orders = production
    ? await rows<{ id: string; codigo: string }>(
        "SELECT id,codigo FROM manufacturing_orders WHERE estado!='COMPLETADA' ORDER BY codigo DESC",
      )
    : [];
  const events = await rows<{
    id: string;
    nombre: string;
    kind: string;
    start_at: string;
    end_at: string;
    description: string;
    closed_at: string;
    codigo: string;
  }>(
    `SELECT e.id,p.nombre,e.kind,e.start_at,e.end_at,e.description,e.closed_at,m.codigo FROM workshop_events e JOIN printers p ON e.printer_id=p.id LEFT JOIN manufacturing_orders m ON m.id=e.production_id ORDER BY e.closed_at IS NOT NULL,e.start_at`,
  );
  return (
    <>
      <Link href="/?section=impresoras">Estado de las impresoras</Link>
      <p>
        Planificación del taller en hora local. Las reservas no cambian el
        estado de la máquina.
      </p>
      <form action={save}>
        <Fields tab="agenda" />
        <label>
          Impresora
          <select name="printer" required>
            {machines.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo
          <select name="kind">
            {maintenance && (
              <>
                <option>Mantenimiento</option>
                <option>Avería</option>
              </>
            )}
            {production && <option>Producción</option>}
          </select>
        </label>
        {production && (
          <label>
            Orden de producción
            <select name="production">
              <option value="">Sin orden</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.codigo}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Inicio
          <input name="start" type="datetime-local" required />
        </label>
        <label>
          Fin
          <input name="end" type="datetime-local" required />
        </label>
        <label>
          Trabajo o incidencia
          <input name="description" maxLength={500} required />
        </label>
        <SubmitButton>Reservar</SubmitButton>
      </form>
      {events.map((e) => (
        <article key={e.id}>
          <strong>
            {e.start_at.replace("T", " ")} – {e.end_at.replace("T", " ")} ·{" "}
            {e.nombre}
          </strong>
          <p>
            {e.kind} {e.codigo} · {e.description}
          </p>
          {e.closed_at
            ? "Cerrada"
            : (e.kind === "Producción" ? production : maintenance) && (
                <form action={save}>
                  <Fields tab="agenda" id={e.id} />
                  <SubmitButton>Marcar como cerrada</SubmitButton>
                </form>
              )}
        </article>
      ))}
    </>
  );
}

async function Models() {
  const files = await rows<{
    id: string;
    name: string;
    nombre: string;
    created_at: string;
  }>(
    "SELECT f.id,f.name,p.nombre,f.created_at FROM workshop_files f JOIN products p ON f.product_id=p.id ORDER BY f.created_at DESC",
  );
  return (
    <>
      <form action={save}>
        <Fields tab="modelos" />
        {await productSelect()}
        <label>
          STL o 3MF · máximo 3 MB
          <input name="file" type="file" accept=".stl,.3mf" required />
        </label>
        <SubmitButton>Subir versión</SubmitButton>
      </form>
      {files.map((f) => (
        <article key={f.id}>
          {f.nombre} · {f.created_at.slice(0, 10)} ·{" "}
          <a href={"/gestion/archivo/" + f.id}>{f.name}</a>
        </article>
      ))}
    </>
  );
}
async function Suppliers() {
  const suppliers = await rows<{
    id: string;
    name: string;
    contact: string;
    notes: string;
  }>("SELECT id,name,contact,notes FROM suppliers ORDER BY name");
  return (
    <>
      <Link href="/?section=solicitudes-compra">Solicitudes de compra</Link>
      <form action={save}>
        <Fields tab="proveedores" />
        <label>
          Proveedor
          <input name="name" required />
        </label>
        <label>
          Contacto
          <input name="contact" required />
        </label>
        <label>
          Condiciones
          <input name="notes" />
        </label>
        <SubmitButton>Guardar o actualizar</SubmitButton>
      </form>
      {suppliers.map((s) => (
        <article key={s.id}>
          <strong>{s.name}</strong>
          <p>
            {s.contact} · {s.notes}
          </p>
        </article>
      ))}
    </>
  );
}

export default async function Workshop({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; month?: string; status?: string; product?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  const { tab, month, status, product } = await searchParams;
  const available = (Object.keys(tabs) as Tab[]).filter(
    (key) =>
      canPerformAction(user, tabs[key][1]) ||
      (key === "agenda" && canPerformAction(user, "edit_manufacturing")),
  );
  const active = available.find((k) => k === tab) ?? available[0];
  if (!active) redirect("/");
  return (
    <main className="office mx-auto max-w-7xl p-5 space-y-6">
      <header className="flex flex-wrap gap-4 justify-between">
        <Link href="/">← Eli Print 3D · ERP</Link>
        <span>{getRoleLabel(user.role)}</span>
        <Link href="/tienda">Ver tienda</Link>
      </header>
      <nav className="flex gap-4 flex-wrap border-b border-slate-300">
        {available.map((k) => (
          <Link
            className={k === active ? "border-b-2 border-blue-600 pb-2" : ""}
            key={k}
            href={"/gestion?tab=" + k}
          >
            {tabs[k][0]}
          </Link>
        ))}
      </nav>
      <h1 className="text-2xl font-bold">{tabs[active][0]}</h1>
      {status && (
        <p
          role="status"
          className={status === "ok" ? "text-teal-800" : "text-rose-700"}
        >
          {status === "ok"
            ? "Cambios guardados."
            : active === "ficha"
            ? "No se guardó la ficha. Revisa las combinaciones, los importes, el enlace y el archivo (STL o 3MF hasta 3 MB). Si la ficha cambió, vuelve a abrirla."
            : "No se pudo guardar. Revisa los datos, el estado o los horarios coincidentes."}
        </p>
      )}
      {active === "taller" && <WorkshopBoard canEdit={available.includes("ficha")} />}
      {active === "ficha" && <DesignSheet id={product} financial={canPerformAction(user,"product:editFinancial")} />}
      {active === "pedidos" && <Inbox />}
      {active === "agenda" && (
        <Agenda
          maintenance={canPerformAction(user, "maintain_printer")}
          production={canPerformAction(user, "edit_manufacturing")}
        />
      )}
      {active === "costes" && (
        <Costs
          month={
            month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
              ? month
              : new Date().toISOString().slice(0, 7)
          }
        />
      )}
      {active === "modelos" && <Models />}
      {active === "proveedores" && <Suppliers />}
    </main>
  );
}
