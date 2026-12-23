import { canPerformAction, getCurrentUser } from "@/lib/auth";
import { rows } from "@/lib/db";
import { fetchOfficial, officialPage, parseOfficial } from "@/lib/filament-import";

export const runtime = "nodejs";
const calls = new Map<string,number[]>();

export async function POST(request:Request) {
  const fail=(error:string,status:number)=>Response.json({error},{status});
  if (!request.headers.get("content-type")?.startsWith("application/json") ||
      request.headers.get("sec-fetch-site")==="cross-site") return fail("Solicitud no válida.",400);
  const user=await getCurrentUser();
  if (!user || !(canPerformAction(user,"create_material") || canPerformAction(user,"edit_material")))
    return fail("Inicia sesión con permiso para gestionar materiales.",403);
  const now=Date.now();
  const recent=(calls.get(user.id) ?? []).filter(date=>now-date<60000);
  if (recent.length>=15) return fail("Espera un minuto antes de volver a consultar.",429);
  calls.set(user.id,[...recent,now]);
  if (Number(request.headers.get("content-length"))>64000) return fail("Texto demasiado largo.",413);
  const input=await request.json().catch(()=>null);
  if (typeof input?.url!=="string" || typeof input.text!=="string" || input.text.length>15000)
    return fail("Revisa el enlace y el texto.",400);
  let page:URL;
  try { page=officialPage(input.url); }
  catch { return fail("Usa el enlace HTTPS de una ficha oficial de Polymaker, Bambu Lab, SUNLU, eSUN, ELEGOO o Prusament.",400); }
  try {
    const choices=input.text.trim() ? parseOfficial(page,input.text,true) : await fetchOfficial(page.href);
    const existing = await rows<{official_sku:string;codigo:string;marca:string;id:string}>(
      "SELECT id,official_sku,codigo,marca FROM materials WHERE official_sku IS NOT NULL AND id<>?",
      typeof input.id==="string"?input.id:"");
    const refs = new Map(existing.map(m=>[(m.marca+"|"+m.official_sku).toLowerCase(),m.codigo]));
    return Response.json({choices:choices.map(c=>({...c,duplicate:c.fields.official_sku?
      refs.get((c.fields.marca+"|"+c.fields.official_sku).toLowerCase()):undefined}))},
      {headers:{"Cache-Control":"no-store"}});
  } catch {
    return fail("No se pudo leer esta ficha. Comprueba el enlace o pega el texto del fabricante.",422);
  }
}
