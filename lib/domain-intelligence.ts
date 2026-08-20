type Bootstrap={services:[string[],string[]][]};
type RdapEntity={roles?:string[];vcardArray?:[string,unknown[][]]};
type RdapResponse={events?:{eventAction:string;eventDate:string}[];entities?:RdapEntity[]};

let bootstrapCache:{value:Bootstrap;expiresAt:number}|null=null;

async function bootstrap(){
  if(bootstrapCache&&bootstrapCache.expiresAt>Date.now())return bootstrapCache.value;
  const response=await fetch("https://data.iana.org/rdap/dns.json",{signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error("RDAP bootstrap unavailable");
  const value=await response.json() as Bootstrap;bootstrapCache={value,expiresAt:Date.now()+86_400_000};return value;
}

function registrarName(entities:RdapEntity[]|undefined){
  const registrar=entities?.find((entity)=>entity.roles?.includes("registrar"));
  const entries=registrar?.vcardArray?.[1]??[];
  const candidate=entries.find((entry)=>entry[0]==="fn")??entries.find((entry)=>entry[0]==="org");
  return typeof candidate?.[3]==="string"?candidate[3]:null;
}

export async function inspectDomainRegistration(url:string){
  try{
    const hostname=new URL(url).hostname.toLowerCase().replace(/^www\./,"");
    const tld=hostname.split(".").at(-1);if(!tld)return null;
    const registry=(await bootstrap()).services.find(([tlds])=>tlds.includes(tld));
    const base=registry?.[1]?.[0];if(!base)return null;
    const labels=hostname.split(".");
    for(let index=0;index<Math.max(1,labels.length-1);index++){
      const domain=labels.slice(index).join(".");
      const response=await fetch(new URL(`domain/${encodeURIComponent(domain)}`,base),{headers:{Accept:"application/rdap+json"},signal:AbortSignal.timeout(7000),redirect:"follow"});
      if(response.status===404)continue;if(!response.ok)break;
      const data=await response.json() as RdapResponse;
      const expiry=data.events?.find((event)=>event.eventAction.toLowerCase()==="expiration")?.eventDate??null;
      return {domain,expiresAt:expiry,registrar:registrarName(data.entities)};
    }
  }catch{/* retain the manually verified domain record */}
  return null;
}

export function detectHostingPlatform(headers:Headers){
  if(headers.has("cf-ray"))return "Cloudflare";
  if(headers.has("x-vercel-id"))return "Vercel";
  if(headers.has("x-nf-request-id"))return "Netlify";
  const server=headers.get("server")?.toLowerCase()??"";
  if(server.includes("litespeed"))return "LiteSpeed";
  if(server.includes("cloudflare"))return "Cloudflare";
  if(server.includes("nginx"))return "Nginx";
  if(server.includes("apache"))return "Apache";
  return null;
}
