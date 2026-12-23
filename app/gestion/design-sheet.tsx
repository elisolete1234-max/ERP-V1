import Link from "next/link";
import { row, rows } from "@/lib/db";
import { designSources } from "@/lib/workshop";
import { euros, net } from "@/lib/pricing";
import { ProductImageFields } from "../components/product-images";
import { save } from "./actions";
import { listVariants } from "@/lib/variants";
import { VariantEditor } from "./variant-editor";

type Sheet = {
  nombre: string;
  enlace_modelo: string | null;
  descripcion_publica: string | null;
  categoria_publica: string | null;
  imagen_url: string | null;
  galeria_imagenes: string | null;
  visible_en_tienda: number;
  pvp: number;
  iva_porcentaje: number;
  source: string | null;
  website: string | null;
  author: string | null;
  license: string | null;
  dimensions: string | null;
};

async function ProductPicker({ id }: { id?: string }) {
  const products = await rows<{ id:string; nombre:string; codigo:string; visible_en_tienda:number }>(
    "SELECT id,nombre,codigo,visible_en_tienda FROM products WHERE activo=1 ORDER BY nombre");
  if (!products.length) return <Link href="/?section=productos">Crear producto en Productos</Link>;
  return <form action="/gestion">
    <input type="hidden" name="tab" value="ficha" />
    <label>Producto del taller
      <select name="product" defaultValue={id || ""} required>
        <option value="">Seleccionar producto</option>
        {products.map(p => <option key={p.id} value={p.id}>
          {p.codigo} · {p.nombre} · {p.visible_en_tienda ? "Publicado" : "Oculto"}
        </option>)}
      </select>
    </label>
    <button type="submit">Abrir ficha</button>
  </form>;
}

export async function DesignSheet({ id, financial }: { id?: string; financial:boolean }) {
  if (!id) return <ProductPicker />;
  const [materials, variants, p, files] = await Promise.all([
    financial ? rows<{id:string; nombre:string; color:string; sample_url:string|null; activo:number}>(
      "SELECT id,codigo || ' · ' || marca || ' · ' || nombre AS nombre,color,sample_url,activo FROM materials ORDER BY nombre") : [],
    financial ? listVariants(id) : [],
    row<Sheet>(`SELECT p.nombre,p.enlace_modelo,p.descripcion_publica,p.categoria_publica,
      p.imagen_url,p.galeria_imagenes,p.visible_en_tienda,p.pvp,p.iva_porcentaje,
      d.source,d.website,d.author,d.license,d.dimensions
      FROM products p LEFT JOIN product_designs d ON d.product_id=p.id
      WHERE p.id=? AND p.activo=1`, id),
    rows<{id:string; name:string; created_at:string}>(
      "SELECT id,name,created_at FROM workshop_files WHERE product_id=? ORDER BY created_at DESC",id),
  ]);
  if (!p) return <><p>Producto archivado o no disponible.</p><ProductPicker /></>;
  const published = !!p.visible_en_tienda;
  return <div key={id} className="design-sheet space-y-5">
    <ProductPicker id={id} />
    <div className="flex items-center flex-wrap gap-3">
      <h2>{p.nombre}</h2>
      <strong className={published ? "text-teal-800" : "text-slate-600"}>
        {published ? "Publicado en tienda" : "Oculto en tienda"}
      </strong>
    </div>
    <form action={save} className="sheet-editor">
      <input type="hidden" name="tab" value="ficha" />
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <section className="grid gap-4 min-w-0">
          <h2>Origen del diseño · privado</h2>
          <label>Procedencia
            <select name="source" defaultValue={p.source || designSources[0]}>
              {designSources.map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Web o plataforma<input name="website" maxLength={120} defaultValue={p.website || ""} /></label>
          <label>Enlace al diseño original<input name="link" type="url" maxLength={2048} placeholder="https://" defaultValue={p.enlace_modelo || ""} /></label>
          <label>Autor del diseño<input name="author" maxLength={120} defaultValue={p.author || ""} /></label>
          <label>Licencia y condiciones de venta<input name="license" maxLength={250} defaultValue={p.license || ""} /></label>
          <label>Archivo privado · STL o 3MF hasta 3 MB
            <input key={files[0]?.id || "new"} type="file" name="file" accept=".stl,.3mf" />
          </label>
          {files.length > 0 && <h3 className="font-semibold">Versiones guardadas</h3>}
          {files.map(f => <p key={f.id}>{f.created_at.slice(0,10)} · <a href={"/gestion/archivo/"+f.id}>{f.name}</a></p>)}
        </section>
        <section className="grid gap-4 min-w-0">
          <h2>Ficha pública</h2>
          <label>Categoría<input name="category" maxLength={100} defaultValue={p.categoria_publica || ""} /></label>
          <label>Medidas de la pieza terminada<input name="dimensions" maxLength={100} placeholder="12 × 8 × 4 cm" defaultValue={p.dimensions || ""} /></label>
          <label>Descripción pública<textarea name="description" rows={3} maxLength={2000} className="input" defaultValue={p.descripcion_publica || ""} /></label>
          {financial && <>
            <label>PVP compartido con Productos · IVA incluido (€)
              <input name="pvp" type="number" step="0.01" min="0" max="9999999.99" required defaultValue={p.pvp} />
            </label>
            <p>Precio guardado: {euros(net(p.pvp,p.iva_porcentaje))} sin IVA · IVA {p.iva_porcentaje}% · {euros(p.pvp)} con IVA</p>
          </>}
          <ProductImageFields imagenUrl={p.imagen_url} galeriaImagenes={p.galeria_imagenes} productName={p.nombre} />
        </section>
      </div>
      {financial && <VariantEditor key={JSON.stringify(variants.map(v=>v.id))} initial={variants} materials={materials} vat={p.iva_porcentaje}/>}
      <div className="flex gap-3 flex-wrap border-t pt-4">
        {published ? <>
          <button name="intent" value="publish">Actualizar ficha publicada</button>
          <button name="intent" value="hide">Guardar y retirar de tienda</button>
        </> : <>
          <button name="intent" value="save">Guardar sin publicar</button>
          <button name="intent" value="publish">Publicar en tienda</button>
        </>}
      </div>
    </form>
  </div>;
}
