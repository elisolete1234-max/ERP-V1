"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Variant } from "@/lib/variants";
import { euros, net } from "@/lib/pricing";

export function VariantEditor({ initial, vat }: { initial: Variant[]; vat: number }) {
  const [items,setItems] = useState(() => initial.map(v => ({...v,price:String(v.price),cost:String(v.cost)})));
  const key = (v: {size:string;color:string}) => JSON.stringify([v.size.trim(),v.color.trim()]).normalize("NFC").toLowerCase();
  return <section className="space-y-3 min-w-0">
    <div className="flex flex-wrap gap-3 justify-between items-center">
      <h2>Tamaños y colores ({items.length})</h2>
      <button type="button" className="inline-flex items-center gap-2" disabled={items.length>=100}
        onClick={() => setItems([...items,{id:crypto.randomUUID(),size:"",color:"",price:"",cost:""}])}>
        <Plus size={17}/> Añadir combinación
      </button>
    </div>
    <input type="hidden" name="variants" value={JSON.stringify({version:JSON.stringify(initial.map(v=>v.id)),items})}/>
    {!items.length && <p>Se aplican las medidas y el PVP del producto base.</p>}
    {!!items.length && <p>Fabricación bajo pedido · Coste total por unidad · Margen sin IVA</p>}
    {items.map((v,i) => {
      const duplicate = items.slice(0,i).some(other => key(other) === key(v));
      const price = net(Number(v.price),vat);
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
        {duplicate && v.size && v.color && <p className="col-span-full text-rose-700" role="alert">Ya existe esa combinación de tamaño y color.</p>}
      </div>;
    })}
  </section>;
}
