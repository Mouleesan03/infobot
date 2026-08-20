import { z } from "zod";
import { checkWebsite } from "../../../lib/monitor";
import { requireAdminRequest } from "../../../lib/admin";
import { dataMode, getOperationalSites, recordWebsiteCheck } from "../../../lib/repository";

const inputSchema = z.object({ siteIds:z.array(z.string()).min(1).max(25) });

export async function POST(request:Request) {
  const access=await requireAdminRequest(request); if(access.response)return access.response;
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error:"Choose between 1 and 25 registered websites." },{ status:400 });
  try {
    const sites=await getOperationalSites(parsed.data.siteIds);
    if(sites.length!==new Set(parsed.data.siteIds).size) throw new Error("Unknown website");
    const results = await Promise.all(sites.map((site)=>checkWebsite(site)));
    await Promise.all(results.map(recordWebsiteCheck));
    return Response.json({ results, checkedAt:new Date().toISOString(), mode:process.env.LIVE_MONITORING_ENABLED === "true" ? "live" : dataMode() });
  } catch {
    return Response.json({ error:"Monitoring only runs against registered websites." },{ status:400 });
  }
}
