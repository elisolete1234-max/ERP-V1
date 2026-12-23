"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { supplyStates, type MaterialProfile } from "@/lib/material-profile";
import { euros } from "@/lib/pricing";
import { ProductImagePreview } from "./product-images";

export function SampleLink({ url }: { url?: string | null }) {
  if (!url) return null;
  return <a href={url} target="_blank" rel="noopener noreferrer"
    className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
    {url.startsWith("/products/media/") && <ProductImagePreview src={url} alt="Muestra del filamento" size="sm" />}
    Ver muestra de filamento <ExternalLink size={15} aria-hidden="true" />
  </a>;
}

export function MaterialProfileFields({ formId, data }: { formId?: string; data?: MaterialProfile }) {
  const [sample, setSample] = useState(data?.sample_url ?? "");
  const [uploading, setUploading] = useState(false);
  const [error,setError] = useState("");

  async function upload(file: File) {
    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file",file);
      const response = await fetch("/api/uploads/product-images",{method:"POST",body});
      const result = await response.json();
      if (!response.ok || !result.path) throw new Error();
      setSample(result.path);
    } catch {
      setError("No se pudo subir la foto. Usa JPG, PNG o WebP de menos de 4 MB.");
    } finally { setUploading(false); }
  }

  return <fieldset className="grid min-w-0 gap-3 border-t pt-3">
    <legend className="font-semibold">Ficha técnica y compra</legend>
    <div className={formId ? "grid gap-3" : "grid gap-3 md:grid-cols-2"}>
      <label className="form-field">Referencia oficial / SKU
        <input form={formId} name="official_sku" maxLength={100} className="input" defaultValue={data?.official_sku ?? ""}/>
      </label>
      <label className="form-field">Código de color
        <input form={formId} name="color_hex" pattern="#[a-fA-F0-9]{6}" className="input" placeholder="#RRGGBB" defaultValue={data?.color_hex ?? ""}/>
      </label>
      {([["official_url","Página oficial"],["datasheet_url","Ficha técnica"],["purchase_url","Enlace de compra"]] as const)
        .map(([name,label]) => <label key={name} className="form-field min-w-0">{label}
          <input form={formId} name={name} className="input" type="url" maxLength={2048} placeholder="https://" defaultValue={data?.[name] ?? ""} />
        </label>)}
      <label className="form-field">Precio de compra por bobina o envase (€)
        <input form={formId} className="input" type="number" step="0.01" min="0" max="9999999" name="purchase_price" defaultValue={data?.purchase_price ?? ""}/>
      </label>
      <label className="form-field">Disponibilidad en el proveedor
        <select form={formId} className="input" name="supply_status" defaultValue={data?.supply_status ?? supplyStates[0]}>
          {supplyStates.map(state => <option key={state}>{state}</option>)}
        </select>
      </label>
      <label className="form-field min-w-0">Enlace público a la muestra
        <input form={formId} className="input" name="sample_url" maxLength={2048} placeholder="https://" value={sample}
          ref={el=>{el?.setCustomValidity(uploading ? "Espera a que termine la subida." : "");}}
          onInput={event=>setSample(event.currentTarget.value)} onChange={event=>setSample(event.target.value)} />
      </label>
    </div>
    <label className="form-field min-w-0">{uploading ? "Subiendo…" : "Subir foto pública de la muestra"}
      <input className="input min-w-0 max-w-full" type="file" accept=".jpg,.jpeg,.png,.webp" disabled={uploading}
        onChange={e=>{const file=e.target.files?.[0]; if(file) void upload(file); e.target.value="";}}/>
    </label>
    {error && <p role="alert">{error}</p>}
    {(/^https?:\/\//i.test(sample) || /^\/products\/media\/[a-f0-9-]{36}$/.test(sample)) && <SampleLink url={sample}/>}
  </fieldset>;
}

export function MaterialDetails({ material:m, financial }: { material:MaterialProfile & {
  diametro_mm:number|null; peso_spool_g:number|null; temp_extrusor:number|null; temp_cama:number|null; notas:string|null;
}; financial:boolean }) {
  return <details className="mt-2 text-sm whitespace-normal [overflow-wrap:anywhere]">
    <summary className="cursor-pointer font-semibold text-blue-700">Ficha del material</summary>
    <div className="grid gap-2 pt-2">
      {m.official_sku && <span>Ref. oficial: {m.official_sku}</span>}
      {m.color_hex && <span className="flex items-center gap-2"><span className="h-5 w-5 border rounded" style={{backgroundColor:m.color_hex}}/>{m.color_hex}</span>}
      {m.diametro_mm != null && <span>Diámetro: {m.diametro_mm} mm</span>}
      {m.peso_spool_g != null && <span>Peso: {m.peso_spool_g} g</span>}
      {m.temp_extrusor != null && <span>Extrusor: {m.temp_extrusor} °C</span>}
      {m.temp_cama != null && <span>Cama: {m.temp_cama} °C</span>}
      {m.notas && <p>{m.notas}</p>}
      {m.official_url && <a className="odoo-link" target="_blank" rel="noopener noreferrer" href={m.official_url}>Página oficial</a>}
      {m.datasheet_url && <a className="odoo-link" target="_blank" rel="noopener noreferrer" href={m.datasheet_url}>Ficha técnica</a>}
      <SampleLink url={m.sample_url}/>
      {financial && <>
        <span>Proveedor: {m.supply_status}</span>
        {m.purchase_price != null && <strong>{euros(m.purchase_price)} / envase</strong>}
        {m.purchase_url && <a className="odoo-link" target="_blank" rel="noopener noreferrer" href={m.purchase_url}>Ver oferta de compra</a>}
      </>}
    </div>
  </details>;
}
