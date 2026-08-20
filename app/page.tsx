import { DashboardApp } from "./dashboard-app";
import { getCurrentAdmin } from "../lib/admin";
import { dataMode, listOperationalActivity, listOperationalClients, listOperationalSites } from "../lib/repository";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Home() {
  const admin=await getCurrentAdmin();
  if(!admin)redirect("/login");
  const [sites,clients,activities]=await Promise.all([listOperationalSites(),listOperationalClients(),listOperationalActivity()]);
  return <DashboardApp initialSites={sites} initialClients={clients} initialActivities={activities} adminName={admin.name} dataMode={dataMode()}/>;
}
