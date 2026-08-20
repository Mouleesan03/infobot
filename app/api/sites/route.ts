import { requireAdminRequest } from "../../../lib/admin";
import { createOperationalSite, dataMode, listOperationalSites } from "../../../lib/repository";
import { z } from "zod";
import { isSafePublicHttpsUrl } from "../../../lib/url-safety";

const createSiteSchema = z.object({
  clientId:z.string().min(1), clientName:z.string().min(2), name:z.string().min(2),
  url:z.string().url().refine(isSafePublicHttpsUrl,"A public HTTPS website is required"),
  domainRegistrar:z.string().min(2), domainExpiresAt:z.string().datetime(),
  hostingProvider:z.string().min(2), hostingUsername:z.string().min(2), hostingExpiresAt:z.string().datetime(),
});

export async function GET(request:Request) {
  const access=await requireAdminRequest(request); if(access.response)return access.response;
  try{return Response.json({mode:dataMode(),sites:await listOperationalSites()})}catch{return Response.json({error:"Unable to load websites."},{status:500})}
}

export async function POST(request:Request) {
  const access=await requireAdminRequest(request); if(access.response)return access.response;
  const parsed = createSiteSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error:parsed.error.issues[0]?.message ?? "Invalid website." },{ status:400 });
  try{return Response.json({mode:dataMode(),site:await createOperationalSite(parsed.data)},{status:201})}catch{return Response.json({error:"Unable to save website."},{status:500})}
}
