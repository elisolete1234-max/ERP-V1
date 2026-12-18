import Link from "next/link";
import { BrandLogo } from "../components/brand-logo";
import { submitPublicQuoteAction } from "../actions";
import { getPublicStoreProducts } from "@/lib/public-site";
import Catalog from "./catalog";

const services = [
  "Impresión 3D personalizada",
  "Prototipos",
  "Figuras decorativas",
  "Piezas funcionales",
  "Regalos personalizados",
  "Producción bajo pedido",
];

const materials = ["PLA", "PETG", "ABS", "TPU", "Acabado seda", "Mate"];

export default async function TiendaPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const contactStatusRaw = params.contact;
  const contactStatus = Array.isArray(contactStatusRaw)
    ? contactStatusRaw[0]
    : contactStatusRaw;
  const errorRaw = params.error;
  const contactError = errorRaw
    ? "Revisa tus datos y la disponibilidad de los productos."
    : "No se pudo enviar la solicitud.";
  const storeProducts = await getPublicStoreProducts();
  return (
    <main className="min-h-screen bg-white text-slate-950">
      <header className="bg-white">
        <nav className="mx-auto flex flex-wrap items-center gap-5 max-w-7xl py-3 px-5 font-semibold text-sm">
          <BrandLogo className="mr-auto" imageClassName="w-24" priority />
          <a href="#galeria">Catálogo</a>
          <a href="#presupuesto">A medida</a>
          <a href="#cesta">Cesta</a>
        </nav>
      </header>
      <section className="bg-[#add9f4] bg-[url('/muestras.png')] bg-no-repeat bg-right-bottom bg-[length:165%_auto] pb-[57%] sm:bg-cover sm:pb-0 sm:bg-center">
        <div className="mx-auto max-w-7xl px-5 py-8 lg:py-20">
          <div className="sm:max-w-[42%]">
            <h1 className="text-4xl lg:text-6xl font-bold">Eli Print 3D</h1>
            <p className="text-lg my-5">
              Impresión 3D a medida en Barcelona. Piezas funcionales, decoración
              y prototipos.
            </p>
            <a className="button-primary inline-flex" href="#presupuesto">
              Pedir presupuesto
            </a>
          </div>
        </div>
      </section>
      <Catalog key={contactStatus || "catalog"} products={storeProducts} />
      <section id="presupuesto" className="bg-slate-950 text-white">
        <div className="mx-auto grid w-full max-w-7xl gap-7 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-cyan-200">
              Presupuesto
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-normal">
              Cuéntanos qué necesitas fabricar
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-slate-300">
              Indica dimensiones, cantidad y acabado. Te responderemos por
              email.
            </p>
          </div>

          <form
            action={submitPublicQuoteAction}
            className="grid gap-4 rounded-xl border border-white/12 bg-white p-5 text-slate-950"
          >
            {contactStatus === "ok" ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                Solicitud enviada. Te contactaremos pronto.
              </p>
            ) : null}
            {contactStatus === "error" && contactError ? (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {contactError}
              </p>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-semibold">
                <span>Nombre</span>
                <input className="input" name="nombre" required />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                <span>Email</span>
                <input className="input" name="email" type="email" required />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-semibold">
                <span>Teléfono</span>
                <input className="input" name="telefono" />
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                <span>Cantidad</span>
                <input className="input" name="cantidad" />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm font-semibold">
                <span>Servicio</span>
                <select className="input" name="servicio" defaultValue="">
                  <option value="">Selecciona</option>
                  {services.map((service) => (
                    <option key={service} value={service}>
                      {service}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                <span>Material</span>
                <select className="input" name="material" defaultValue="">
                  <option value="">Sin decidir</option>
                  {materials.map((material) => (
                    <option key={material} value={material}>
                      {material}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="grid gap-1 text-sm font-semibold">
              Pieza de referencia
              <input name="muestra" className="input" maxLength={100} />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              <span>Detalles</span>
              <textarea name="mensaje" className="input min-h-28" required />
            </label>

            <button
              type="submit"
              className="h-10 rounded-lg bg-cyan-500 px-4 text-sm font-bold text-white transition hover:bg-cyan-600"
            >
              Enviar solicitud
            </button>
          </form>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-slate-950 px-4 py-7 text-sm text-slate-400 sm:px-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3">
          <span>Eli Print 3D</span>
          <span>
            <Link href="/">Acceso al taller</Link>
          </span>
        </div>
      </footer>
    </main>
  );
}
