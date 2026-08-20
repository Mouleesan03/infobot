import { z } from "zod";
import { checkWebsite } from "../../../lib/monitor";

const inputSchema = z.object({ siteIds:z.array(z.string()).min(1).max(25) });

export async function POST(request:Request) {
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error:"Choose between 1 and 25 registered websites." },{ status:400 });
  try {
    const results = await Promise.all(parsed.data.siteIds.map((siteId)=>checkWebsite(siteId)));
    return Response.json({ results, checkedAt:new Date().toISOString(), mode:process.env.LIVE_MONITORING_ENABLED === "true" ? "live" : "demo" });
  } catch {
    return Response.json({ error:"Monitoring only runs against registered websites." },{ status:400 });
  }
}
