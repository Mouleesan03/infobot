import { createSupabaseAuthClient } from "../../../../lib/supabase-auth";

export async function POST(){
  const supabase=await createSupabaseAuthClient();
  if(supabase)await supabase.auth.signOut();
  return Response.json({ok:true});
}
