import { z } from "zod";
import type { Issue, Site } from "./domain";

const responseSchema=z.object({
  site_url:z.string().url(), core_version:z.string(), php_version:z.string(),
  plugin_updates:z.number().int().min(0), theme_updates:z.number().int().min(0),
  debug_mode:z.boolean(), checked_at:z.string(),
});

async function signature(secret:string,timestamp:string,hostname:string){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signed=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(`${timestamp}:${hostname}`));
  return Array.from(new Uint8Array(signed)).map((byte)=>byte.toString(16).padStart(2,"0")).join("");
}

export async function checkWordPressConnector(site:Site) {
  if(!site.wordpressConnectorEnabled)return {details:null,issues:[] as Issue[]};
  const secret=process.env.INFONITS_CONNECTOR_SECRET;
  if(!secret)return {details:null,issues:[{id:"wp-connector-secret",title:"WordPress connector is not configured",detail:"The central connector secret is missing.",severity:"medium",category:"wordpress",recommendation:"Configure INFONITS_CONNECTOR_SECRET in the private runtime and in the site plugin."} satisfies Issue]};
  const endpoint=new URL("/wp-json/infonits-agent/v1/status",site.url);
  const timestamp=String(Math.floor(Date.now()/1000));
  try{
    const response=await fetch(endpoint,{headers:{"User-Agent":"InfonitsMonitor/1.0","X-Infonits-Timestamp":timestamp,"X-Infonits-Signature":await signature(secret,timestamp,endpoint.hostname)},signal:AbortSignal.timeout(7000)});
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    const parsed=responseSchema.parse(await response.json());
    const issues:Issue[]=[];
    if(parsed.plugin_updates)issues.push({id:"wp-plugin-updates",title:`${parsed.plugin_updates} WordPress plugin update${parsed.plugin_updates===1?"":"s"} available`,detail:"The companion plugin found pending plugin updates.",severity:parsed.plugin_updates>=5?"high":"medium",category:"wordpress",recommendation:"Review backups and compatibility, then apply updates during a maintenance window."});
    if(parsed.theme_updates)issues.push({id:"wp-theme-updates",title:`${parsed.theme_updates} WordPress theme update${parsed.theme_updates===1?"":"s"} available`,detail:"The companion plugin found pending theme updates.",severity:"medium",category:"wordpress",recommendation:"Confirm the active theme and child-theme compatibility before updating."});
    if(parsed.debug_mode)issues.push({id:"wp-debug-enabled",title:"WordPress debug mode is enabled",detail:"WP_DEBUG is enabled on the production site.",severity:"medium",category:"wordpress",recommendation:"Disable production debug output after troubleshooting is complete."});
    return {details:{coreVersion:parsed.core_version,phpVersion:parsed.php_version,pluginUpdates:parsed.plugin_updates,themeUpdates:parsed.theme_updates,debugMode:parsed.debug_mode},issues};
  }catch{return {details:null,issues:[{id:"wp-connector-unreachable",title:"WordPress companion plugin is unavailable",detail:"The signed connector endpoint did not return a valid status response.",severity:"medium",category:"wordpress",recommendation:"Confirm the plugin is active and both sides use the same connector secret."} satisfies Issue]}}
}
