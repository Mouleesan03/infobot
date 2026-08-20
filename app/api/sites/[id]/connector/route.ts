import { z } from "zod";
import { requireAdminRequest } from "../../../../../lib/admin";
import { setWordPressConnector } from "../../../../../lib/repository";

const connectorSchema=z.object({enabled:z.boolean()});

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
  const access=await requireAdminRequest(request);if(access.response)return access.response;
  const parsed=connectorSchema.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Choose whether the connector should be enabled."},{status:400});
  const {id}=await params;
  try{return Response.json({site:await setWordPressConnector(id,parsed.data.enabled)})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to update connector."},{status:400})}
}
