import { z } from "zod";
import { createSupabaseAuthClient } from "../../../../lib/supabase-auth";

const loginSchema=z.object({email:z.string().email(),password:z.string().min(8)});

export async function POST(request:Request){
  const parsed=loginSchema.safeParse(await request.json());
  if(!parsed.success)return Response.json({error:"Enter a valid email and password."},{status:400});
  const allowed=process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if(!allowed||parsed.data.email.trim().toLowerCase()!==allowed)return Response.json({error:"This account is not the configured CEO administrator."},{status:403});
  const supabase=await createSupabaseAuthClient();
  if(!supabase)return Response.json({error:"Supabase authentication is not configured."},{status:503});
  const { data,error }=await supabase.auth.signInWithPassword(parsed.data);
  if(error||!data.user||data.user.email?.toLowerCase()!==allowed){await supabase.auth.signOut();return Response.json({error:"The email or password is incorrect."},{status:401})}
  return Response.json({ok:true});
}
