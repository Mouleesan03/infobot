import { z } from "zod";
import { requireAdminRequest } from "../../../../lib/admin";
import { deleteOperationalClient } from "../../../../lib/repository";

const deleteSchema=z.object({confirmation:z.string().min(1),deleteSites:z.literal(true)});

export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){
  const access=await requireAdminRequest(request);if(access.response)return access.response;
  const parsed=deleteSchema.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Explicit client and website deletion confirmation is required."},{status:400});
  const {id}=await params;
  try{return Response.json({deleted:await deleteOperationalClient(id,parsed.data.confirmation,parsed.data.deleteSites)})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to delete client."},{status:400})}
}
