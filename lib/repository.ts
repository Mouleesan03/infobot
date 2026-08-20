import { demoActivity, demoClients, demoSites } from "./demo-data";
import type { ActivityEntry, Client, Issue, Site, SiteStatus } from "./domain";
import { getSupabaseAdmin } from "./supabase";

const DEFAULT_ORGANIZATION_ID="00000000-0000-4000-8000-000000000001";

export function dataMode(){return getSupabaseAdmin()?"supabase":"demo" as const}
function organizationId(){return process.env.INFONITS_ORGANIZATION_ID ?? DEFAULT_ORGANIZATION_ID}

function issueFromRow(row:Record<string,unknown>):Issue {
  return { id:String(row.id), title:String(row.title), detail:String(row.detail), severity:row.severity as Issue["severity"], category:row.category as Issue["category"], recommendation:String(row.recommendation) };
}

function siteFromRow(row:Record<string,unknown>, issues:Issue[]=[]):Site {
  return {
    id:String(row.id), clientId:String(row.client_id), clientName:String(row.client_name ?? "Client"), name:String(row.name), url:String(row.url), status:(row.status ?? "pending") as SiteStatus,
    responseTimeMs:typeof row.response_time_ms==="number"?row.response_time_ms:null, performanceScore:typeof row.performance_score==="number"?row.performance_score:0,
    sslValid:Boolean(row.ssl_valid), sslExpiresAt:typeof row.ssl_expires_at==="string"?row.ssl_expires_at:null, wordpressRestAvailable:Boolean(row.wordpress_rest_available),
    domainRegistrar:String(row.domain_registrar ?? "Not recorded"), domainExpiresAt:typeof row.domain_expires_at==="string"?row.domain_expires_at:null,
    hostingProvider:String(row.hosting_provider ?? "Not recorded"), hostingUsername:String(row.hosting_username ?? "Not recorded"), hostingExpiresAt:typeof row.hosting_expires_at==="string"?row.hosting_expires_at:null,
    detectedPlatform:typeof row.detected_platform==="string"?row.detected_platform:null,
    wordpressConnectorEnabled:Boolean(row.wordpress_connector_enabled), wordpressConnectorLastSeenAt:typeof row.wordpress_connector_last_seen_at==="string"?row.wordpress_connector_last_seen_at:null,
    lastCheckedAt:typeof row.last_checked_at==="string"?row.last_checked_at:null, issues,
  };
}

export async function listOperationalSites():Promise<Site[]> {
  const supabase=getSupabaseAdmin();
  if (!supabase) return demoSites;
  const { data,error }=await supabase.from("sites_with_latest_check").select("*").eq("organization_id",organizationId()).order("created_at",{ascending:false});
  if (error) throw new Error("Unable to load websites.");
  const ids=data.map((row)=>String(row.id));
  const issueMap=new Map<string,Issue[]>();
  if (ids.length) {
    const result=await supabase.from("issues").select("*").in("site_id",ids).is("resolved_at",null);
    if (result.error) throw new Error("Unable to load website issues.");
    for (const row of result.data) {
      const key=String(row.site_id); issueMap.set(key,[...(issueMap.get(key)??[]),issueFromRow(row)]);
    }
  }
  return data.map((row)=>siteFromRow(row,issueMap.get(String(row.id))??[]));
}

export async function getOperationalSites(siteIds:string[]) {
  const allowed=new Set(siteIds);
  return (await listOperationalSites()).filter((site)=>allowed.has(site.id));
}

export async function listOperationalClients():Promise<Client[]> {
  const supabase=getSupabaseAdmin();
  if (!supabase) return demoClients;
  const { data,error }=await supabase.from("clients").select("id,name,contact_name,contact_email").eq("organization_id",organizationId()).order("name");
  if (error) throw new Error("Unable to load clients.");
  const sites=await listOperationalSites();
  return data.map((row)=>({ id:String(row.id), name:String(row.name), contactName:String(row.contact_name??""), contactEmail:String(row.contact_email??""), activeSites:sites.filter((site)=>site.clientId===String(row.id)).length }));
}

export type CreateClientInput={name:string;contactName:string;contactEmail:string};

export async function createOperationalClient(input:CreateClientInput):Promise<Client> {
  const supabase=getSupabaseAdmin();
  if(!supabase)return {id:crypto.randomUUID(),name:input.name,contactName:input.contactName,contactEmail:input.contactEmail,activeSites:0};
  const {data,error}=await supabase.from("clients").insert({organization_id:organizationId(),name:input.name,contact_name:input.contactName,contact_email:input.contactEmail}).select("id,name,contact_name,contact_email").single();
  if(error||!data)throw new Error("Unable to save client.");
  await supabase.from("activity_log").insert({organization_id:organizationId(),kind:"site",title:"Client added",detail:`${input.name} was added to the client portfolio.`,metadata:{client_id:data.id}});
  return {id:String(data.id),name:String(data.name),contactName:String(data.contact_name??""),contactEmail:String(data.contact_email??""),activeSites:0};
}

export async function listOperationalActivity():Promise<ActivityEntry[]> {
  const supabase=getSupabaseAdmin();
  if (!supabase) return demoActivity;
  const { data,error }=await supabase.from("activity_log").select("id,kind,title,detail,created_at").eq("organization_id",organizationId()).order("created_at",{ascending:false}).limit(50);
  if (error) throw new Error("Unable to load activity.");
  return data.map((row)=>({ id:String(row.id), kind:(row.kind==="approval"||row.kind==="report"||row.kind==="site"?row.kind:"check") as ActivityEntry["kind"], title:String(row.title), detail:String(row.detail), createdAt:String(row.created_at) }));
}

export async function setWordPressConnector(siteId:string,enabled:boolean):Promise<Site> {
  const supabase=getSupabaseAdmin();
  if(!supabase){const site=demoSites.find((item)=>item.id===siteId);if(!site)throw new Error("Website not found.");return {...site,wordpressConnectorEnabled:enabled}}
  const {data,error}=await supabase.from("sites").update({wordpress_site:true,wordpress_connector_enabled:enabled,updated_at:new Date().toISOString()}).eq("id",siteId).eq("organization_id",organizationId()).select("id").single();
  if(error||!data)throw new Error("Unable to update the WordPress connector.");
  await supabase.from("activity_log").insert({organization_id:organizationId(),kind:"site",title:enabled?"WordPress connector enabled":"WordPress connector disabled",detail:`Connector monitoring was ${enabled?"enabled":"disabled"} for website ${siteId}.`,metadata:{site_id:siteId}});
  const site=(await listOperationalSites()).find((item)=>item.id===siteId);if(!site)throw new Error("Website not found after update.");return site;
}

export async function deleteOperationalClient(clientId:string,confirmation:string,deleteSites:boolean) {
  const supabase=getSupabaseAdmin();
  if(!supabase){const client=demoClients.find((item)=>item.id===clientId);if(!client)throw new Error("Client not found.");if(!deleteSites||confirmation!==client.name)throw new Error("Client name confirmation did not match.");return {id:client.id,name:client.name,siteIds:demoSites.filter((site)=>site.clientId===client.id).map((site)=>site.id)}}
  const {data:client,error}=await supabase.from("clients").select("id,name").eq("id",clientId).eq("organization_id",organizationId()).single();
  if(error||!client)throw new Error("Client not found.");
  if(!deleteSites||confirmation.trim()!==client.name)throw new Error("Client name confirmation did not match.");
  const sites=await supabase.from("sites").select("id").eq("client_id",clientId).eq("organization_id",organizationId());if(sites.error)throw new Error("Unable to review linked websites.");
  const removed=await supabase.from("clients").delete().eq("id",clientId).eq("organization_id",organizationId());if(removed.error)throw new Error("Unable to delete client.");
  await supabase.from("activity_log").insert({organization_id:organizationId(),kind:"site",title:"Client deleted",detail:`${client.name} and ${sites.data.length} linked website${sites.data.length===1?"":"s"} were deleted.`,metadata:{client_id:clientId,deleted_site_ids:sites.data.map((site)=>site.id)}});
  return {id:String(client.id),name:String(client.name),siteIds:sites.data.map((site)=>String(site.id))};
}

export type CreateSiteInput={clientId:string;clientName:string;name:string;url:string;domainRegistrar:string;domainExpiresAt:string;hostingProvider:string;hostingUsername:string;hostingExpiresAt:string};

export async function createOperationalSite(input:CreateSiteInput):Promise<Site> {
  const supabase=getSupabaseAdmin();
  if (!supabase) return { id:crypto.randomUUID(), clientId:input.clientId, clientName:input.clientName, name:input.name, url:input.url, status:"pending", domainRegistrar:input.domainRegistrar, domainExpiresAt:input.domainExpiresAt, hostingProvider:input.hostingProvider, hostingUsername:input.hostingUsername, hostingExpiresAt:input.hostingExpiresAt, responseTimeMs:null, performanceScore:0, sslValid:false, sslExpiresAt:null, wordpressRestAvailable:false, lastCheckedAt:null, issues:[] };
  const row={ organization_id:organizationId(), client_id:input.clientId, name:input.name, url:input.url, status:"pending", domain_registrar:input.domainRegistrar, domain_expires_at:input.domainExpiresAt, hosting_provider:input.hostingProvider, hosting_username:input.hostingUsername, hosting_expires_at:input.hostingExpiresAt };
  const { data,error }=await supabase.from("sites").insert(row).select().single();
  if (error) throw new Error("Unable to save website.");
  await supabase.from("activity_log").insert({ organization_id:organizationId(), kind:"site", title:"Website added", detail:`${input.name} was added for monitoring.` });
  return siteFromRow({...data,client_name:input.clientName});
}

export async function recordWebsiteCheck(site:Site) {
  const supabase=getSupabaseAdmin();
  if (!supabase) return;
  const { data:check,error }=await supabase.from("website_checks").insert({ organization_id:organizationId(), site_id:site.id, status:site.status, response_time_ms:site.responseTimeMs, performance_score:site.performanceScore, ssl_valid:site.sslValid, ssl_expires_at:site.sslExpiresAt, wordpress_rest_available:site.wordpressRestAvailable, checked_at:site.lastCheckedAt??new Date().toISOString() }).select("id").single();
  if (error) throw new Error("Unable to save website check.");
  await supabase.from("issues").update({resolved_at:new Date().toISOString()}).eq("site_id",site.id).is("resolved_at",null);
  if (site.issues.length) await supabase.from("issues").insert(site.issues.map((issue)=>({ organization_id:organizationId(), site_id:site.id, check_id:check.id, title:issue.title, detail:issue.detail, category:issue.category, severity:issue.severity, recommendation:issue.recommendation })));
  await Promise.all([
    supabase.from("sites").update({status:site.status,domain_registrar:site.domainRegistrar,domain_expires_at:site.domainExpiresAt,detected_platform:site.detectedPlatform??null,wordpress_connector_last_seen_at:site.wordpressConnectorLastSeenAt??null,updated_at:new Date().toISOString()}).eq("id",site.id),
    supabase.from("activity_log").insert({ organization_id:organizationId(), kind:"check", title:"Website health check completed", detail:`${site.name}: ${site.status} · ${site.issues.length} open issues`, metadata:{site_id:site.id} }),
  ]);
}

export async function recordPortfolioReport(detail:string) {
  const supabase=getSupabaseAdmin(); if(!supabase)return;
  await supabase.from("activity_log").insert({organization_id:organizationId(),kind:"report",title:"Maintenance report generated",detail});
}

export async function refreshStoredRenewalAlerts(){const supabase=getSupabaseAdmin();if(!supabase)return 0;const {data,error}=await supabase.rpc("refresh_renewal_alerts");if(error)throw new Error("Unable to refresh renewal alerts.");return typeof data==="number"?data:0}
