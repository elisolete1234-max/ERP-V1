"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Variant } from "@/lib/variants";
import { euros, net } from "@/lib/pricing";
import { SampleLink } from "../components/material-profile";

export function VariantEditor({ initial, vat, materials }: {
  initial: Variant[]; vat: number;
  materials: { id:string; nombre:string; color:string; sample_url:string|null; activo:number }[];
}) {
  const [items,setItems] = useState(() => initial.map(v => ({...v,price:String(v.price),cost:String(v.cost)})));
  const key = (v: {size:string;color:string}) => JSON.stringify([v.size.trim(),v.color.trim()]).normalize("NFC").toLowerCase();
  return <section className="space-y-3 min-w-0">
    <div className="flex flex-wrap gap-3 justify-between items-center">
      <h2>Tamaños y colores ({items.length})</h2>
      <button type="button" className="inline-flex items-center gap-2" disabled={items.length>=100}
        onClick={() => setItems([...items,{id:crypto.randomUUID(),size:"",color:"",price:"",cost:"",materialId:null}])}>
        <Plus size={17}/> Añadir combinación
      </button>
    </div>
    <input type="hidden" name="variants" value={JSON.stringify({version:JSON.stringify(initial.map(v=>v.id)),items})}/>
    {!items.length && <p>Se aplican las medidas y el PVP del producto base.</p>}
    {!!items.length && <p>Fabricación bajo pedido · Coste total por unidad · Margen sin IVA</p>}
    {items.map((v,i) => {
      const duplicate = items.slice(0,i).some(other => key(other) === key(v));
      const price = net(Number(v.price),vat);
      const filament = materials.find(m=>m.id===v.materialId);
      return <div key={v.id} className="grid gap-3 items-end sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto] border-t pt-3">
        {(["size","color","price","cost"] as const).map(field => {
          const amount = field === "price" || field === "cost";
          return <label key={field}>
            {{size:"Tamaño",color:"Color",price:"PVP con IVA (€)",cost:"Coste por unidad (€)"}[field]}
            <input required value={v[field]} type={amount?"number":"text"}
              ref={input => {
                if (field === "color") input?.setCustomValidity(duplicate ? "Ya existe esa combinación de tamaño y color." : "");
              }}
              min={field==="price"?0.01:0} max={9999999.99} step="0.01" maxLength={60}
              placeholder={amount?"0,00":field==="size"?"15 cm":"Azul"}
              onChange={e=>setItems(items.map(item=>item.id===v.id?{...v,[field]:e.target.value}:item))}/>
          </label>;
        })}
        <div className="text-sm">{v.price && v.cost && <>
          <div>{euros(price)} sin IVA</div>
          <strong className={price<Number(v.cost)?"text-rose-700":"text-teal-800"}>Margen {euros(price-Number(v.cost))}</strong>
        </>}</div>
        <button type="button" title="Quitar combinación" aria-label={"Quitar combinación "+(i+1)}
          onClick={()=>setItems(items.filter(item=>item.id!==v.id))}><Trash2 size={17}/></button>
        <label className="min-w-0 sm:col-span-2 lg:col-span-3">Filamento del taller
          <select value={v.materialId || ""} onChange={event=>{
            const material = materials.find(m=>m.id===event.target.value);
            setItems(items.map(item=>item.id===v.id ? {...v, materialId:material?.id ?? null,
              color:material && (!v.color || v.color===filament?.color) ? material.color : v.color} : item));
          }}>
            <option value="">Material base · sin muestra específica</option>
            {materials.filter(m=>m.activo || m.id===v.materialId).map(m=>
              <option key={m.id} value={m.id} disabled={!m.activo}>{m.nombre} · {m.color}{!m.activo && " · Archivado"}</option>)}
          </select>
        </label>
        {filament && <div className="sm:col-span-2 lg:col-span-3 text-sm">
          {!filament.activo ? <p className="text-rose-700">Material archivado · combinación oculta en tienda</p>
            : filament.sample_url ? <SampleLink url={filament.sample_url}/> : <a href="/?section=materiales" target="_blank" rel="noopener noreferrer">Añadir muestra en Materiales</a>}
        </div>}
        {duplicate && v.size && v.color && <p className="col-span-full text-rose-700" role="alert">Ya existe esa combinación de tamaño y color.</p>}
      </div>;
    })}
  </section>;
}
