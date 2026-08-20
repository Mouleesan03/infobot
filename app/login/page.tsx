import { redirect } from "next/navigation";
import { getCurrentAdmin } from "../../lib/admin";
import { LoginForm } from "./login-form";

export const dynamic="force-dynamic";

export default async function LoginPage(){
  if(await getCurrentAdmin())redirect("/");
  return <LoginForm/>;
}
