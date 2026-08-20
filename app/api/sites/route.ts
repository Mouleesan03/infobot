import { demoSites } from "../../../lib/demo-data";
import type { Site, SiteStatus } from "../../../lib/domain";
import { getSupabaseAdmin } from "../../../lib/supabase";
import { z } from "zod";

const createSiteSchema = z.object({
  clientId:z.string().min(1), clientName:z.string().min(2), name:z.string().min(2),
  url:z.string().url().refine((value)=>value.startsWith("https://"),"HTTPS is required"),
  domainRegistrar:z.string().min(2), domainExpiresAt:z.string().datetime(),
  hostingProvider:z.string().min(2), hostingUsername:z.string().min(2), hostingExpiresAt:z.string().datetime(),
});

function siteFromRow(row:Record<string,unknown>, clientName?:string):Site {
  return {
    id:String(row.id), clientId:String(row.client_id), clientName:clientName ?? String(row.client_name ?? "Client"), name:String(row.name), url:String(row.url), status:(row.status ?? "pending") as SiteStatus,
    responseTimeMs:typeof row.response_time_ms==="number"?row.response_time_ms:null, performanceScore:typeof row.performance_score==="number"?row.performance_score:0,
    sslValid:Boolean(row.ssl_valid), sslExpiresAt:typeof row.ssl_expires_at==="string"?row.ssl_expires_at:null, wordpressRestAvailable:Boolean(row.wordpress_rest_available),
    domainRegistrar:String(row.domain_registrar ?? "Not recorded"), domainExpiresAt:typeof row.domain_expires_at==="string"?row.domain_expires_at:null,
    hostingProvider:String(row.hosting_provider ?? "Not recorded"), hostingUsername:String(row.hosting_username ?? "Not recorded"), hostingExpiresAt:typeof row.hosting_expires_at==="string"?row.hosting_expires_at:null,
    lastCheckedAt:typeof row.last_checked_at==="string"?row.last_checked_at:null, issues:[],
  };
}

export async function GET() {
  const supabase = getSupabaseAdmin();
  if (!supabase) return Response.json({ mode:"demo", sites:demoSites });
  const { data,error } = await supabase.from("sites_with_latest_check").select("*").order("created_at",{ ascending:false });
  if (error) return Response.json({ error:"Unable to load websites." },{ status:500 });
  return Response.json({ mode:"supabase", sites:data.map((row)=>siteFromRow(row)) });
}

export async function POST(request:Request) {
  const parsed = createSiteSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error:parsed.error.issues[0]?.message ?? "Invalid website." },{ status:400 });
  const supabase = getSupabaseAdmin();
  const site = { id:crypto.randomUUID(), client_id:parsed.data.clientId, name:parsed.data.name, url:parsed.data.url, status:"pending", domain_registrar:parsed.data.domainRegistrar, domain_expires_at:parsed.data.domainExpiresAt, hosting_provider:parsed.data.hostingProvider, hosting_username:parsed.data.hostingUsername, hosting_expires_at:parsed.data.hostingExpiresAt };
  if (supabase) {
    const { data,error } = await supabase.from("sites").insert(site).select().single();
    if (error) return Response.json({ error:"Unable to save website." },{ status:500 });
    return Response.json({ site:siteFromRow(data,parsed.data.clientName) },{ status:201 });
  }
  return Response.json({ mode:"demo", site:{ id:site.id, clientId:parsed.data.clientId, clientName:parsed.data.clientName, name:parsed.data.name, url:parsed.data.url, status:"pending", domainRegistrar:parsed.data.domainRegistrar, domainExpiresAt:parsed.data.domainExpiresAt, hostingProvider:parsed.data.hostingProvider, hostingUsername:parsed.data.hostingUsername, hostingExpiresAt:parsed.data.hostingExpiresAt, responseTimeMs:null, performanceScore:0, sslValid:false, sslExpiresAt:null, wordpressRestAvailable:false, lastCheckedAt:null, issues:[] } },{ status:201 });
}
