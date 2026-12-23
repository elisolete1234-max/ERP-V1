"use client";

import { useRef, useState } from "react";
import { Download, ExternalLink, RefreshCw, X } from "lucide-react";

const labels:Record<string,string> = {
  nombre:"Nombre",marca:"Marca",official_sku:"Referencia oficial",nombreComercial:"Nombre comercial",
  tipo:"Material",color:"Color",color_hex:"Código de color",efecto:"Acabado",tipoColor:"Tipo de color",colorBase:"Color base",
  diametroMm:"Diámetro (mm)",pesoSpoolG:"Peso (g)",tempExtrusor:"Extrusor (°C)",tempCama:"Cama (°C)",
  notas:"Notas técnicas",purchase_price:"Precio de compra (€)",precioKg:"Precio (€/kg)",supply_status:"Disponibilidad",
  official_url:"Página oficial",purchase_url:"Enlace de compra",datasheet_url:"Ficha técnica",sample_url:"Foto pública",
};
type Choice = {label:string;fields:Record<string,string>;foreign:string;duplicate?:string;selected:boolean};
const economic = ["purchase_price","precioKg","supply_status"];

export function FilamentImport({formId,url="",id=""}:{formId?:string;url?:string;id?:string}) {
  const root=useRef<HTMLDivElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const [address,setAddress]=useState(url);
  const [paste,setPaste]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [choices,setChoices]=useState<Choice[]>([]);
  const [index,setIndex]=useState(-1);
  const [checked,setChecked]=useState<string[]>([]);
  const [current,setCurrent]=useState<Record<string,string>>({});
  const choice=choices[index];
  const mismatch=!!(id && current.official_sku && choice?.fields.official_sku &&
    current.official_sku.toLowerCase()!==choice.fields.official_sku.toLowerCase());
  function field(key:string) {
    const form=formId?document.getElementById(formId):root.current?.closest("form");
    const el=form instanceof HTMLFormElement ? form.elements.namedItem(key) : null;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ? el : null;
  }
  function select(options:Choice[], i:number) {
    setIndex(i);
    const values=Object.fromEntries(Object.keys(labels).map(k=>[k,field(k)?.value || ""]));
    setCurrent(values);
    setChecked(Object.keys(options[i]?.fields || {}).filter(k=>!values[k] || values[k]==="Sin comprobar"));
  }
  async function read(text="") {
    if (!address.trim() || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response=await fetch("/api/materials/import",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({url:address.trim(),text,id})});
      const result=await response.json();
      if (!response.ok) return setMessage(result.error);
      const options:Choice[]=result.choices;
      setChoices(options);
      const sku=field("official_sku")?.value.trim().toLowerCase();
      const selected=options.findIndex(item=>item.selected);
      select(options,options.length===1 ? 0 : selected>=0 ? selected :
        options.findIndex(item=>!!sku && item.fields.official_sku?.toLowerCase()===sku));
      dialog.current?.showModal();
    } catch { setMessage("No se pudo consultar la ficha. Puedes continuar manualmente."); }
    finally { setBusy(false); }
  }
  function apply() {
    if (!choice || mismatch || choice.duplicate) return;
    let count=0;
    for (const key of checked) {
      const el=field(key);
      if (!el || el.value!==current[key] || !choice.fields[key]) continue;
      el.value=choice.fields[key];
      el.dispatchEvent(new Event("input",{bubbles:true}));
      count++;
    }
    dialog.current?.close();
    setMessage(count+" campos rellenados. Revisa la ficha antes de guardar.");
  }

  return <div ref={root} className="min-w-0 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 whitespace-normal">
    <label className="form-field">Importar desde el fabricante
      <input type="text" inputMode="url" maxLength={2048} className="input" placeholder="https://…" value={address}
        disabled={busy} onChange={e=>{setAddress(e.target.value);setMessage("");}}
        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void read();}}}/>
    </label>
    <div className="flex flex-wrap gap-2 items-center">
      <button className="button-primary inline-flex items-center gap-2" type="button" disabled={busy || !address.trim()} onClick={()=>read()}>
        {id?<RefreshCw size={17}/>:<Download size={17}/>}
        {busy?"Consultando…":id?"Consultar cambios":"Importar datos"}
      </button>
      <span className="text-xs">Polymaker · Bambu Lab · SUNLU · eSUN · ELEGOO · Prusament</span>
    </div>
    {message && <p role="status">{message}</p>}
    <details>
      <summary className="cursor-pointer text-blue-700">Pegar texto de la ficha</summary>
      <textarea className="input my-2" maxLength={15000} rows={5} value={paste} onChange={e=>setPaste(e.target.value)}
        placeholder="Nombre en la primera línea, seguido de las especificaciones"/>
      <button type="button" className="button-secondary" disabled={!paste.trim() || !address.trim() || busy} onClick={()=>read(paste)}>Analizar texto</button>
    </details>
    <dialog ref={dialog} aria-label="Revisar datos del fabricante" className="m-auto w-[min(94vw,720px)] max-h-[90dvh] rounded-lg border border-slate-200 p-0 text-left shadow-xl backdrop:bg-black/40">
      <div className="flex max-h-[88dvh] flex-col bg-white text-slate-900 text-sm whitespace-normal">
        <header className="flex items-center justify-between p-4 border-b">
          <h3 className="font-semibold text-lg">Revisar datos del fabricante</h3>
          <button type="button" title="Cerrar" aria-label="Cerrar" onClick={()=>dialog.current?.close()}><X size={20}/></button>
        </header>
        <div className="overflow-auto p-4 space-y-3">
          {choices.length>1 && <label className="form-field">Variante ({choices.length})
            <select className="input" value={index} onChange={e=>select(choices,Number(e.target.value))}>
              <option value={-1}>Selecciona color, formato y peso</option>
              {choices.map((c,i)=><option value={i} key={i}>{c.label}</option>)}
            </select>
          </label>}
          {choice && <>
            {choice.duplicate && <p role="alert" className="text-rose-700">Referencia registrada en {choice.duplicate}. Abre su ficha para actualizarla.</p>}
            {mismatch && <p role="alert" className="text-rose-700">Esta variante no corresponde a la referencia {current.official_sku}. Selecciona la misma referencia o crea otro material.</p>}
            {choice.foreign && <p>Precio publicado: {choice.foreign}. Sin conversión a euros.</p>}
            <p className="text-xs text-slate-600">Sin datos: {["official_sku","color","pesoSpoolG","diametroMm","purchase_price","datasheet_url"].filter(k=>!choice.fields[k]).map(k=>labels[k]).join(", ") || "ninguno de los campos principales"}.</p>
            <div className="flex flex-wrap gap-3 text-blue-700 font-semibold">
              <button type="button" onClick={()=>setChecked(Object.keys(choice.fields))}>Marcar todo</button>
              <button type="button" onClick={()=>setChecked([])}>Desmarcar</button>
              {economic.some(k=>choice.fields[k]) && <button type="button" onClick={()=>setChecked(economic.filter(k=>choice.fields[k]))}>Solo precios y disponibilidad</button>}
            </div>
            {Object.entries(labels).map(([k,label])=>choice.fields[k] && <div key={k} className="border-t py-2 grid grid-cols-[auto_1fr] gap-3 [overflow-wrap:anywhere]">
              <input id={"pick-"+(id||"new")+k} type="checkbox" className="mt-1 h-4 w-4" checked={checked.includes(k)}
                onChange={e=>setChecked(e.target.checked?[...checked,k]:checked.filter(v=>v!==k))}/>
              <div className="min-w-0">
                <label className="cursor-pointer block font-semibold" htmlFor={"pick-"+(id||"new")+k}>{label}</label>
                {current[k] && current[k]!==choice.fields[k] && <p className="text-xs text-slate-500">Actual: {current[k]}</p>}
                {k.endsWith("_url")?<a target="_blank" rel="noopener noreferrer" className="text-blue-700" href={choice.fields[k]}>{choice.fields[k]} <ExternalLink size={14} className="inline"/></a>:choice.fields[k]}
              </div>
            </div>)}
          </>}
        </div>
        <footer className="flex flex-wrap gap-3 justify-end border-t p-3">
          <button type="button" className="button-secondary" onClick={()=>dialog.current?.close()}>Cancelar</button>
          <button type="button" className="button-primary" disabled={!choice || mismatch || !!choice.duplicate || !checked.length} onClick={apply}>Rellenar ficha ({checked.length})</button>
        </footer>
      </div>
    </dialog>
  </div>;
}
