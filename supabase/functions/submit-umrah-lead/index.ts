import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "https://fbwszuedxnvqshexsaee.supabase.co";
const FALLBACK_PUBLISHABLE_KEY = "sb_publishable_9Ia9agky8gf_qSh_tq0_XA_V-ujzZu_";
const SITE_ORIGIN = "https://aqwyaqwy1-boop.github.io";

function publishableKeys(): string[] {
  const keys = new Set([FALLBACK_PUBLISHABLE_KEY]);
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (raw) try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      for (const value of Object.values(parsed)) if (typeof value === "string" && value.startsWith("sb_publishable_")) keys.add(value);
  } catch { console.error("lead_publishable_key_configuration_invalid"); }
  const single = Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (single?.startsWith("sb_publishable_")) keys.add(single);
  return [...keys];
}
function serviceCredentials(): { apiKey: string; authorization: string | null } | null {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const values = parsed as Record<string, unknown>;
      const key = typeof values.default === "string" ? values.default : Object.values(values).find((v): v is string => typeof v === "string" && v.startsWith("sb_secret_"));
      if (typeof key === "string" && key.startsWith("sb_secret_")) return { apiKey: key, authorization: null };
    }
  } catch { console.error("lead_secret_key_configuration_invalid"); }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return legacy ? { apiKey: legacy, authorization: `Bearer ${legacy}` } : null;
}
const allowedKeys = publishableKeys();
const cors = {"Access-Control-Allow-Origin":SITE_ORIGIN,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"apikey, content-type","Access-Control-Max-Age":"86400","Vary":"Origin"};
function reply(body: unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}})}
function cleanText(value:unknown,max:number):string|null{if(typeof value!=="string")return null;const s=value.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,max);return s||null}
function cleanPhone(value:unknown):string|null{if(typeof value!=="string")return null;const translated=value.replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));let digits=translated.replace(/\D/g,"");if(digits.startsWith("00"))digits=digits.slice(2);if(/^01[0125]\d{8}$/.test(digits))digits="20"+digits.slice(1);return /^\d{10,15}$/.test(digits)&&!digits.startsWith("0")?"+"+digits:null}
Deno.serve(async(req:Request)=>{
const origin=req.headers.get("origin")??"";
if(req.method==="OPTIONS")return origin===SITE_ORIGIN?new Response(null,{status:204,headers:cors}):new Response("forbidden",{status:403});
if(req.method!=="POST")return reply({ok:false,error:"method_not_allowed"},405);
if(origin!==SITE_ORIGIN)return reply({ok:false,error:"origin_not_allowed"},403);
if(!allowedKeys.includes(req.headers.get("apikey")?.trim()??""))return reply({ok:false,error:"publishable_key_not_allowed"},403);
if(!req.headers.get("content-type")?.toLowerCase().includes("application/json"))return reply({ok:false,error:"content_type_must_be_application_json"},415);
let input:unknown;try{const raw=await req.text();if(raw.length>12000)return reply({ok:false,error:"payload_too_large"},413);input=JSON.parse(raw)}catch{return reply({ok:false,error:"invalid_json"},400)}
if(!input||typeof input!=="object"||Array.isArray(input))return reply({ok:false,error:"invalid_payload"},400);
const body=input as Record<string,unknown>;
if(typeof body.website==="string"&&body.website.trim())return reply({ok:true});
const name=cleanText(body.name,70),phone=cleanPhone(body.phone);
if(!name||name.length<2)return reply({ok:false,error:"invalid_name"},400);
if(!phone)return reply({ok:false,error:"invalid_phone"},400);
const credentials=serviceCredentials();if(!credentials){console.error("lead_configuration_error");return reply({ok:false,error:"service_unavailable"},503)}
const headers:Record<string,string>={apikey:credentials.apiKey,"Content-Type":"application/json",Prefer:"return=minimal"};if(credentials.authorization)headers.Authorization=credentials.authorization;
const row={name,phone,source:"umrah_inquiry_page",utm_source:cleanText(body.utm_source,160),utm_medium:cleanText(body.utm_medium,160),utm_campaign:cleanText(body.utm_campaign,160),utm_content:cleanText(body.utm_content,160)};
try{const response=await fetch(`${PROJECT_URL}/rest/v1/umrah_leads`,{method:"POST",headers,body:JSON.stringify(row),signal:AbortSignal.timeout(7000)});if(!response.ok){console.error("lead_database_insert_failed",{status:response.status});return reply({ok:false,error:"save_failed"},502)}}catch(error){console.error("lead_database_request_failed",{message:error instanceof Error?error.message:"unknown_error"});return reply({ok:false,error:"database_unreachable"},502)}
console.info("umrah_lead_saved",{source:row.source,has_utm_campaign:Boolean(row.utm_campaign)});return reply({ok:true});
});