import { headers } from "next/headers";
import { createSupabaseAuthClient } from "./supabase-auth";

export type AdminIdentity = { id:string; email:string; name:string };

const ADMIN_EMAIL_HEADER = "oai-authenticated-user-email";
const ADMIN_ID_HEADER = "oai-authenticated-user-id";
const ADMIN_NAME_HEADER = "oai-authenticated-user-full-name";

function configuredEmail() {
  return process.env.ADMIN_EMAIL?.trim().toLowerCase() || null;
}

function localAdmin():AdminIdentity|null {
  if (process.env.NODE_ENV === "production" || process.env.DEV_ADMIN_BYPASS === "false") return null;
  return { id:"local-ceo", email:configuredEmail() ?? "ceo@infonits.local", name:process.env.ADMIN_NAME ?? "Infonits CEO" };
}

function identityFromHeaders(source:Headers):AdminIdentity|null {
  const email=source.get(ADMIN_EMAIL_HEADER)?.trim().toLowerCase();
  const allowed=configuredEmail();
  if (!email || !allowed || email!==allowed) return localAdmin();
  const encodedName=source.get(ADMIN_NAME_HEADER);
  let name=process.env.ADMIN_NAME ?? "Infonits CEO";
  if (encodedName) {
    try { name=decodeURIComponent(encodedName); } catch { /* keep the configured display name */ }
  }
  return { id:source.get(ADMIN_ID_HEADER) ?? email, email, name };
}

export async function getCurrentAdmin() {
  const headerIdentity=identityFromHeaders(await headers());
  if(headerIdentity)return headerIdentity;
  const supabase=await createSupabaseAuthClient();
  if(!supabase)return null;
  const { data:{ user } }=await supabase.auth.getUser();
  const email=user?.email?.trim().toLowerCase();
  const allowed=configuredEmail();
  if(!user||!email||!allowed||email!==allowed)return null;
  return { id:user.id,email,name:process.env.ADMIN_NAME ?? user.user_metadata?.full_name ?? "Infonits CEO" };
}

export async function requireAdminRequest(request:Request) {
  const admin=identityFromHeaders(request.headers) ?? await getCurrentAdmin();
  return admin ? { admin, response:null } : { admin:null, response:Response.json({ error:"Only the configured Infonits CEO administrator may use this service." },{ status:403 }) };
}

export function requireCronRequest(request:Request) {
  const secret=process.env.MONITORING_CRON_SECRET;
  return Boolean(secret && request.headers.get("authorization")===`Bearer ${secret}`);
}
