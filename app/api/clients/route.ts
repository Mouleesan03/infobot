import { z } from "zod";
import { requireAdminRequest } from "../../../lib/admin";
import { createOperationalClient, dataMode, listOperationalClients } from "../../../lib/repository";

const createClientSchema=z.object({
  name:z.string().trim().min(2,"Client name is required.").max(120),
  contactName:z.string().trim().min(2,"Contact person is required.").max(120),
  contactEmail:z.string().trim().email("Enter a valid contact email.").max(254),
});

export async function GET(request:Request){
  const access=await requireAdminRequest(request);if(access.response)return access.response;
  try{return Response.json({mode:dataMode(),clients:await listOperationalClients()})}catch{return Response.json({error:"Unable to load clients."},{status:500})}
}

export async function POST(request:Request){
  const access=await requireAdminRequest(request);if(access.response)return access.response;
  const parsed=createClientSchema.safeParse(await request.json());
  if(!parsed.success)return Response.json({error:parsed.error.issues[0]?.message??"Invalid client."},{status:400});
  try{return Response.json({mode:dataMode(),client:await createOperationalClient(parsed.data)},{status:201})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to save client."},{status:500})}
}
