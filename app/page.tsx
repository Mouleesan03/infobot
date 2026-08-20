import { DashboardApp } from "./dashboard-app";
import { getCurrentAdmin } from "../lib/admin";
import { dataMode, listOperationalActivity, listOperationalClients, listOperationalSites } from "../lib/repository";

export default async function Home() {
  const admin=await getCurrentAdmin();
  if(!admin)return <main className="access-screen"><section><h1>Infonits CEO access only</h1><p>This private operations workspace is available only to the configured CEO administrator.</p></section></main>;
  const [sites,clients,activities]=await Promise.all([listOperationalSites(),listOperationalClients(),listOperationalActivity()]);
  return <DashboardApp initialSites={sites} initialClients={clients} initialActivities={activities} adminName={admin.name} dataMode={dataMode()}/>;
}
