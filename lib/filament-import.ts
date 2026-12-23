import { load } from "cheerio";

const hosts = new Map<string,string>();
for (const [brand,domains] of Object.entries({
  "Bambu Lab":["bambulab.com","www.bambulab.com","store.bambulab.com",...["eu","us","uk","ca","au","jp","global"].map(r=>r+".store.bambulab.com")],
  SUNLU:["sunlu.com","www.sunlu.com","eu.sunlu.com","store.sunlu.com","es.sunlu.com"],
  eSUN:["esun3d.com","www.esun3d.com","esun3dstore.com","www.esun3dstore.com","store.esun3d.com"],
  ELEGOO:["elegoo.com","www.elegoo.com","eu.elegoo.com","es.elegoo.com","us.elegoo.com","uk.elegoo.com"],
  Prusament:["prusament.com","www.prusament.com","www.prusa3d.com","prusa3d.com"],
  Polymaker:["eu-wholesale.polymaker.com","polymaker.com","www.polymaker.com","eu.polymaker.com","us.polymaker.com","shop.polymaker.com"],
})) for (const host of domains) hosts.set(host,brand);

export function officialPage(raw:string) {
  const url = new URL(raw);
  if (raw.length>2048 || !hosts.has(url.hostname) || url.protocol!=="https:" || url.port ||
      url.username || url.password || url.pathname==="/" || /\\|%2f|%5c/i.test(url.pathname))
    throw new Error("Enlace no admitido");
  const clean = new URL(url.origin+url.pathname);
  for (const key of ["variant","id","sku","language_url_market","language_url_store_code"]) {
    const value = url.searchParams.get(key);
    if (value && /^[\w.-]{1,100}$/.test(value)) clean.searchParams.set(key,value);
  }
  return clean;
}

export async function fetchOfficial(raw:string) {
  let url = officialPage(raw);
  const signal = AbortSignal.timeout(11000);
  for (let i=0;i<4;i++) {
    const response = await fetch(url,{signal,redirect:"manual",cache:"no-store",credentials:"omit",
      headers:{Accept:"text/html","Accept-Language":"es,en;q=0.8"}});
    if (response.status>=300 && response.status<400) {
      await response.body?.cancel();
      const next = response.headers.get("location");
      if (!next) break;
      url = officialPage(new URL(next,url).href);
      continue;
    }
    const reader = response.body?.getReader();
    if (!reader || !response.ok || !response.headers.get("content-type")?.includes("text/html")) {
      await reader?.cancel();
      break;
    }
    const chunks:Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const {value,done} = await reader.read();
      if (done) return parseOfficial(url,Buffer.concat(chunks).toString("utf8"));
      size += value.byteLength;
      if (size>5_000_000) {
        await reader.cancel();
        throw new Error("Página demasiado extensa");
      }
      chunks.push(value);
    }
  }
  throw new Error("Ficha no disponible");
}

type Data = Record<string,unknown>;
function object(value:unknown):Data {
  return value && typeof value==="object" && !Array.isArray(value) ? value as Data : {};
}
function array(value:unknown):Data[] {
  return (Array.isArray(value) ? value : value ? [value] : []).map(object);
}
function text(value:unknown) {
  return typeof value==="string" || typeof value==="number" ? String(value).replace(/\s+/g," ").trim().slice(0,200) : "";
}
function link(value:unknown,base:URL) {
  if (typeof value!=="string" || !value || value.length>2048 || !URL.canParse(value,base)) return "";
  const url=new URL(value,base);
  return url.protocol==="https:" && !url.username && !url.password ? url.href : "";
}
function weight(input:string) {
  const match=input.match(/(?:^|[\s/(,-])(\d+(?:[.,]\d+)?)\s*(kg|g|gramos|grams)\b/i);
  if (!match) return "";
  const grams=Number(match[1].replace(",","."))*(match[2].toLowerCase()==="kg"?1000:1);
  return grams>0 && grams<=50000 ? String(Math.round(grams)) : "";
}
function temperature(body:string, pattern:RegExp) {
  const start=body.match(pattern);
  if (!start) return "";
  const range=body.slice((start.index??0)+start[0].length).match(/^[^\d]{0,28}(\d{2,3})(?:\s*(±|[-–~]|to|a)\s*(\d{1,3}))?\s*(?:°\s*C|℃)/i);
  if (!range) return "";
  return range[3] && range[2]!=="±" ? range[1]+"–"+range[3]+" °C" : range[1]+(range[3]?" ± "+range[3]+" °C":"");
}
function attributes(name:string, body:string) {
  const kind=name.match(/\b(?:PLA\+|PLA|PETG|PET|ASA|ABS|TPU|PVA|HIPS|PA6|PA12|PC|PCTG|NYLON)(?:-(?:CF|GF))?(?![a-z])/i)?.[0];
  const finish=name.match(/\b(?:silk|seda|matte|mate|glossy|brillante|metallic|metálico|marble|mármol|sparkle|wood|madera|transparent|transparente|satin|satinado)\b/i)?.[0];
  const diameter=body.match(/\b(1[.,]75|2[.,]85|3[.,]00)\s*(?:±\s*0[.,]\d+)?\s*mm\b/i)?.[1];
  const hot=temperature(body,/(?:nozzle|extruder)\s*temp(?:erature)?|temperatura (?:de |del )?(?:extrusor|boquilla)/i) ||
    temperature(body,/print(?:ing)?\s*temperature|temperatura de impresión/i);
  const bed=temperature(body,/(?:heated )?bed\s*temp(?:erature)?|temperatura (?:de |del )?(?:la )?cama/i);
  return {
    tipo:kind?.toUpperCase() ?? "", efecto:finish ?? "", diametroMm:diameter?.replace(",",".") ?? "",
    tempExtrusor:/^\d+$/.test(hot)?hot:"", tempCama:/^\d+$/.test(bed)?bed:"",
    notas:[hot.includes("°")?"Extrusor: "+hot:"",bed.includes("°")?"Cama: "+bed:""].filter(Boolean).join(" · "),
  };
}

export function parseOfficial(url:URL,html:string,manual=false) {
  const brand=hosts.get(officialPage(url.href).hostname)!;
  const $=load(manual?"":html);
  const nodes:Data[]=[];
  let shop:Data[]=[];
  $("script").each((_,el)=>{
    const type=$(el).attr("type");
    if (type!=="application/ld+json" && type!=="application/json") return;
    try {
      const data=JSON.parse($(el).text());
      if (type==="application/ld+json") {
        for (const item of array(data)) nodes.push(item,...array(item["@graph"]));
      } else {
        const options=array(Array.isArray(data)?data:object(data).variants ?? object(object(data).product).variants);
        if (!shop.length && options[0]?.id && options[0]?.sku && options[0]?.title) shop=options;
      }
    } catch { /* A broken widget must not invalidate the other metadata. */ }
  });
  const product=nodes.find(x=>x["@type"]==="ProductGroup") ?? nodes.find(x=>x["@type"]==="Product") ?? {};
  const meta=(key:string)=>$('meta[property="'+key+'"]').first().attr("content") ?? "";
  const title=text(product.name || (manual?html.trim().split(/\r?\n/)[0]:$("h1").first().text() || meta("og:title")));
  if (!title || /access denied|captcha|just a moment|page not found|^404/i.test(title)) throw new Error("Sin producto");
  const pdf=$("a[href]").toArray().find(a=>/\.pdf\b/i.test($(a).attr("href")||"") &&
    /technical.data|ficha.t[eé]cnica|\bTDS\b|_TDS/i.test($(a).text()+" "+$(a).attr("href")));
  const datasheet=link(pdf && $(pdf).attr("href"),url);
  $("script,style,noscript,nav,footer,header").remove();
  const body=(manual?html:($("main").text() || $("body").text())).replace(/\s+/g," ").slice(0,80000);
  const offers=array(product.offers);
  const variants=array(product.hasVariant);
  const pick=url.searchParams.get("id") || url.searchParams.get("variant") || url.searchParams.get("sku");
  let candidates=variants.length ? variants : offers.length>1 ? offers : [product];
  // Shopify can emit only the selected offer in JSON-LD, with all other prices in minor units.
  if (!variants.length && shop.length>offers.length && offers.length && product.name) {
    const first=offers[0];
    const ref=link(first.url,url);
    const anchor=shop.find(x=>ref && String(x.id)===new URL(ref).searchParams.get("variant"));
    const verified=anchor && Number(anchor.price)>0 && Number(anchor.price)===Math.round(Number(first.price)*100);
    candidates=shop.map(item=>{
      const target=new URL(url);
      target.searchParams.set("variant",text(item.id));
      const known=offers.find(o=>link(o.url,url) && new URL(String(o.url),url).searchParams.get("variant")===text(item.id));
      return {name:item.name || item.title, sku:item.sku, offers:known ?? {
        url:target.href, price:verified && typeof item.price==="number" ? item.price/100 : undefined,
        priceCurrency:first.priceCurrency,
        availability:item.available===true ? "InStock" : item.available===false ? "OutOfStock" : "",
      }};
    });
  }
  if (brand==="SUNLU" && !variants.length && !offers.length) {
    const colors:Data[]=[];
    $("tr").each((_,tr)=>{
      const cells=$(tr).find("td");
      const hex=cells.eq(1).text().trim();
      const color=cells.eq(0).text().trim();
      if (color && /^#[0-9a-f]{6}$/i.test(hex))
        colors.push({name:title+" - "+color,color,hex,image:cells.find("img").attr("src")});
    });
    if (colors.length) candidates=colors;
  }
  const baseImage=Array.isArray(product.image)?product.image[0]:product.image;
  const base=attributes(title,title+" "+url.pathname.replace(/-/g," ")+" "+body);
  const entries=candidates.slice(0,200).map(candidate=>{
    const offer=candidate["@type"]==="Offer"? candidate : array(candidate.offers)[0] ?? {};
    const page=link(offer.url ?? candidate.url,url);
    const params=page ? new URL(page).searchParams : null;
    const id=params?.get("variant") || params?.get("id");
    const detail=shop.find(x=>id && String(x.id)===id) ?? {};
    const optionTitle=text(detail.title);
    const name=text(detail.name || candidate.name || (optionTitle ? title+" - "+optionTitle : title));
    const parts=text(detail.title || name.slice(name.startsWith(title)?title.length:0).replace(/^\s*[-–:]\s*/,"")).split(/\s*\/\s*/);
    const rawColor=parts.find(v=>v && !weight(v) && !/refill|spool|bobina|rfid|^\d|^pla\b|^petg\b/i.test(v));
    const literal=manual ? html.match(/(?:color|colour)\s*:\s*([^\n;]+)/i)?.[1] : "";
    const color=text(candidate.color || literal || rawColor || name.match(/\b(?:black|white|blue|red|green|yellow|orange|purple|grey|gray|pink|gold|silver|negro|blanco|azul|rojo|verde|gris|rosa)\b/i)?.[0]);
    const sku=text(detail.sku || candidate.sku || (candidates.length===1?product.sku:"") ||
      (manual?html.match(/(?:SKU|referencia|ref\.)\s*[:#]?\s*([\w.-]+)/i)?.[1]:""));
    const hex=text(candidate.hex) || (color+" "+name+" "+(manual?body:"")).match(/#[a-f\d]{6}\b/i)?.[0] || "";
    const grams=weight(name) || weight(text(detail.title)) || weight(url.pathname) ||
      weight(text(object(candidate.weight).value)+" "+text(object(candidate.weight).unitText)) ||
      weight(body.match(/(?:net weight|peso neto|filament weight|peso)\s*[:：]?\s*\d+(?:[.,]\d+)?\s*(?:kg|g)\b/i)?.[0] ?? "");
    const amount=text(offer.price ?? (candidates.length===1 ? meta("product:price:amount") : ""));
    const currency=text(offer.priceCurrency || meta("product:price:currency")).toUpperCase();
    const price=currency==="EUR" && /^\d+([.,]\d{1,2})?$/.test(amount) ? amount.replace(",",".") :
      manual ? html.match(/(\d+(?:[.,]\d{1,2})?)\s*€/i)?.[1].replace(",",".") || "" : "";
    const availability=text(offer.availability).split("/").pop();
    const supply=availability==="InStock"?"Disponible":availability==="OutOfStock"?"Agotado":availability==="Discontinued"?"Dado de baja":"";
    const image=object(detail.featured_image).src || object(detail.featured_media).src || (candidate!==product?candidate.image:null) || (candidates.length===1?(object(baseImage).url || baseImage || meta("og:image")):null);
    const cleanColor=color.replace(/#[a-f\d]{6}\b/i,"").trim() || color;
    const diameter=optionTitle.match(/\b(1[.,]75|2[.,]85|3[.,]00)\s*mm\b/i)?.[1]?.replace(",",".");
    const purchase=page && hosts.get(new URL(page).hostname)===brand ? page : url.href;
    const fields: Record<string,string> = {
      ...base, diametroMm:diameter || base.diametroMm, nombre:name, nombreComercial:name, marca:brand, official_sku:sku, color:cleanColor.slice(0,80),
      color_hex:hex, colorBase:cleanColor.replace(/\s*\(\d+\)$/,""), pesoSpoolG:grams, datasheet_url:datasheet, sample_url:link(image,url),
      official_url:purchase, purchase_url:price || offer.url ? purchase:"", purchase_price:price, supply_status:supply,
      precioKg:price && Number(grams)>0?(Number(price)*1000/Number(grams)).toFixed(2):"",
    };
    return { label:[name,sku || id].filter(Boolean).join(" · "), selected:!!pick && (pick===sku || pick===id),
      fields:Object.fromEntries(Object.entries(fields).filter(([,v])=>v)), foreign:amount && currency && currency!=="EUR"?amount+" "+currency:"" };
  });
  return entries;
}
