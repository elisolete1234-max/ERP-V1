"use client";
import { useMemo, useState } from "react";
import type { PublicStoreProduct } from "@/lib/public-site";
import { euros, net } from "@/lib/pricing";
import { ProductImagePreview } from "../components/product-images";
import { SampleLink } from "../components/material-profile";
import { SubmitButton } from "../components/form-ui";
import { submitPublicQuoteAction } from "../actions";

function Gallery({ product: p }: { product: PublicStoreProduct }) {
  const sources = [
    ...new Set(
      [p.imagenUrl, ...p.galeriaImagenes].filter((x): x is string => !!x),
    ),
  ];
  const [index, setIndex] = useState(0);
  return (
    <>
      <div className="aspect-[4/3] overflow-hidden rounded-lg">
        <ProductImagePreview src={sources[index]} alt={p.nombre} size="lg" />
      </div>
      {sources.length > 1 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {sources.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-pressed={i === index}
              className="rounded-lg aria-pressed:ring-2 ring-blue-600"
              onClick={() => setIndex(i)}
            >
              <ProductImagePreview
                src={src}
                alt={p.nombre + " foto " + (i + 1)}
              />
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function offers(product: PublicStoreProduct): Array<{
  id:string; productId:string; variantId?:string; nombre:string; dimensions:string; pvp:number; iva:number;
}> {
  const { id, variants, nombre, dimensions, pvp, iva } = product;
  return variants.length ? variants.map(v => ({
    id:v.id, productId:id, variantId:v.id, nombre, dimensions:v.size+" · "+v.color, pvp:v.price, iva,
  })) : [{id, productId:id, variantId:undefined, nombre, dimensions, pvp, iva}];
}

export default function Catalog({
  products,
}: {
  products: PublicStoreProduct[];
}) {
  const [sample, selectSample] = useState("");
  const [search, find] = useState("");
  const [category, choose] = useState("");
  const [counts, set] = useState<Record<string, number>>({});
  const [picked, pick] = useState<Record<string,string>>({});
  const stock = useMemo(() => products.flatMap(offers),[products]);
  const { lines, gross, base, units } = useMemo(() => {
    const lines = stock.filter((p) => counts[p.id] > 0);
    let cents = 0, base = 0, units = 0;
    for (const p of lines) {
      const quantity = counts[p.id];
      cents += Math.round(p.pvp * 100) * quantity;
      base += net(p.pvp * quantity, p.iva);
      units += quantity;
    }
    return { lines, gross: cents / 100, base, units };
  }, [stock, counts]);
  const categories = useMemo(
    () => [...new Set(products.map((p) => p.categoriaPublica))],
    [products],
  );
  const query = search.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!category && !query) return products;
    return products.filter((p) =>
      (!category || category === p.categoriaPublica) &&
      (!query || (p.nombre + " " + p.codigo + " " + p.descripcionPublica).toLowerCase().includes(query)),
    );
  }, [products, category, query]);
  function change(id: string, delta: number) {
    set((old) => ({
      ...old,
      [id]: Math.min(999, Math.max(0, (old[id] || 0) + delta)),
    }));
  }
  return (
    <section id="galeria" className="mx-auto max-w-7xl px-5 py-9 scroll-mt-20">
      <div className="flex gap-4 flex-wrap items-center justify-between mb-6">
        <h2 className="text-3xl font-bold">Catálogo</h2>
        {!!products.length && (
          <div className="flex flex-wrap gap-3">
            <input
              type="search"
              className="input sm:max-w-60"
              aria-label="Buscar producto"
              placeholder="Buscar pieza"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <select
              className="input sm:max-w-52"
              aria-label="Categoría"
              value={category}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Todas las categorías</option>
              {categories.map(
                (c) => (
                  <option key={c}>{c}</option>
                ),
              )}
            </select>
          </div>
        )}
        <a
          href="#cesta"
          className="font-semibold text-blue-700"
          aria-live="polite"
        >
          Cesta ({units}) · {euros(gross)}
        </a>
      </div>
      {!matches.length && (
        <p>
          {products.length
            ? "No hay coincidencias."
            : "Fabricamos bajo pedido. Envíanos las medidas y el acabado que necesitas."}
        </p>
      )}
      {!products.length && (
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          {["Jarrón en espiral", "Figura articulada", "Engranaje a medida"].map(
            (name, i) => (
              <article key={name}>
                <div
                  className="aspect-square rounded-lg bg-[url('/muestras.png')] bg-no-repeat"
                  style={{
                    backgroundSize: i === 0 ? "315% auto" : "435% auto",
                    backgroundPosition: [
                      "86% center",
                      "56% bottom",
                      "96% bottom",
                    ][i],
                  }}
                />
                <h3 className="mt-3 text-lg font-bold">{name}</h3>
                <p className="text-sm text-slate-600">
                  Ejemplo · Precio según medidas
                </p>
                <a
                  className="inline-block py-3 font-semibold text-blue-700"
                  href="#presupuesto"
                  onClick={() => {
                    selectSample(name);
                    const field = document.querySelector<HTMLInputElement>(
                      "#presupuesto input[name=muestra]",
                    );
                    if (field) field.value = name;
                  }}
                >
                  Solicitar presupuesto
                </a>
              </article>
            ),
          )}
        </div>
      )}
      {sample && (
        <p className="mt-3" role="status">
          Muestra seleccionada · {sample}
        </p>
      )}
      <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
        {matches.map((product) => {
          const options = product.variants;
          const choice = options.find(v=>v.id===picked[product.id]) ?? options[0];
          const p = choice ? {...product, id:choice.id, pvp:choice.price, dimensions:""} : product;
          const chooseVariant = (id:string) => pick(old=>({...old,[product.id]:id}));
          return (
          <article
            key={product.id}
            className="min-w-0 flex flex-col gap-2 [overflow-wrap:anywhere]"
          >
            <Gallery product={product} />
            <p className="text-sm text-teal-700 font-semibold">
              {p.categoriaPublica}
              {p.destacado ? " · Destacado" : ""}
            </p>
            <h3 className="text-xl font-bold">{p.nombre}</h3>
            {p.dimensions && <p className="text-sm font-medium">Medidas: {p.dimensions}</p>}
            <p className="text-slate-600 mb-2">{p.descripcionPublica}</p>
            {choice && <div className="grid grid-cols-2 gap-2 text-sm">
              <label className="min-w-0">Tamaño
                <select aria-label="Tamaño" className="input" value={choice.size} onChange={event=>{
                  const sameSize = options.filter(v=>v.size===event.target.value);
                  chooseVariant((sameSize.find(v=>v.color===choice.color) ?? sameSize[0]).id);
                }}>
                  {[...new Set(options.map(v=>v.size))].map(size=><option key={size}>{size}</option>)}
                </select>
              </label>
              <label className="min-w-0">Color
                <select aria-label="Color" className="input" value={choice.id} onChange={event=>chooseVariant(event.target.value)}>
                  {options.filter(v=>v.size===choice.size).map(v=><option key={v.id} value={v.id}>{v.color}</option>)}
                </select>
              </label>
            </div>}
            <SampleLink url={choice ? choice.sampleUrl : product.sampleUrl}/>
            {p.pvp > 0 ? (
              <div className="mt-auto">
                <strong className="text-xl" aria-live="polite">{euros(p.pvp)}</strong> IVA incluido
                <p className="text-sm mb-3">
                  {euros(net(p.pvp, p.iva))} sin IVA · IVA {p.iva}%
                </p>
                <button
                  className="button-primary disabled:opacity-50"
                  disabled={
                    counts[p.id] >= 999 || (!counts[p.id] && lines.length >= 3)
                  }
                  onClick={() => change(p.id, 1)}
                >
                  Añadir a la cesta
                  {counts[p.id] ? " (" + counts[p.id] + ")" : ""}
                </button>
              </div>
            ) : (
              <a className="font-semibold text-blue-700" href="#presupuesto">
                Pedir precio
              </a>
            )}
          </article>
        )})}
      </div>
      <div
        id="cesta"
        className="scroll-mt-20 border-t border-slate-200 mt-10 pt-5"
      >
        <h2 className="text-xl font-bold">Tu cesta</h2>
        {!lines.length ? (
          <p className="text-slate-600">Cesta vacía</p>
        ) : (
          <form action={submitPublicQuoteAction} className="grid gap-4 mt-4">
            {lines.length === 3 && (
              <p>Máximo de tres referencias por pedido.</p>
            )}
            {lines.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap gap-3 items-center border-b border-slate-200 pb-2"
              >
                <strong className="mr-auto">{p.nombre}{p.dimensions && " · " + p.dimensions}</strong>
                <button
                  type="button"
                  className="button-secondary"
                  aria-label={"Restar " + p.nombre}
                  onClick={() => change(p.id, -1)}
                >
                  −
                </button>
                {counts[p.id]}
                <button
                  type="button"
                  className="button-secondary"
                  aria-label={"Sumar " + p.nombre}
                  onClick={() => change(p.id, 1)}
                >
                  +
                </button>
                <span>{euros(p.pvp * counts[p.id])}</span>
                <button
                  type="button"
                  className="text-rose-700"
                  onClick={() => set({ ...counts, [p.id]: 0 })}
                >
                  Quitar
                </button>
              </div>
            ))}
            <input
              name="cart"
              type="hidden"
              value={JSON.stringify(
                lines.map((p) => ({
                  id: p.productId,
                  variantId: p.variantId,
                  dimensions: p.dimensions,
                  quantity: counts[p.id],
                  price: p.pvp,
                  iva: p.iva,
                })),
              )}
            />
            <p>
              Base {euros(base)} · IVA {euros(gross - base)} ·{" "}
              <strong>Total {euros(gross)}</strong>
            </p>
            <div className="grid sm:grid-cols-3 gap-3">
              <label>
                Nombre
                <input className="input" name="nombre" required />
              </label>
              <label>
                Email
                <input className="input" type="email" name="email" required />
              </label>
              <label>
                Teléfono
                <input className="input" name="telefono" />
              </label>
            </div>
            <label>
              Acabado, color o entrega
              <input className="input" name="mensaje" />
            </label>
            <p>
              Sin pago anticipado. El taller confirmará la disponibilidad, el
              envío y el plazo por correo.
            </p>
            <SubmitButton>Solicitar pedido</SubmitButton>
          </form>
        )}
      </div>
    </section>
  );
}
