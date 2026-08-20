import { requireCronRequest } from "../../../../lib/admin";
import { checkWebsite } from "../../../../lib/monitor";
import { getRenewalAlerts } from "../../../../lib/renewals";
import { listOperationalSites, recordPortfolioReport, recordWebsiteCheck, refreshStoredRenewalAlerts } from "../../../../lib/repository";

export const maxDuration=300;

export async function GET(request:Request){
  if(!requireCronRequest(request))return Response.json({error:"Unauthorized monitoring request."},{status:401});
  const sites=await listOperationalSites();
  const results=[];
  for(const site of sites){const result=await checkWebsite(site);await recordWebsiteCheck(result);results.push(result)}
  const alerts=getRenewalAlerts(results).filter((alert)=>alert.status!=="unknown");
  await refreshStoredRenewalAlerts();
  await recordPortfolioReport(`Scheduled monitoring completed for ${results.length} websites · ${alerts.length} renewal alerts`);
  return Response.json({ok:true,checkedAt:new Date().toISOString(),sitesChecked:results.length,renewalAlerts:alerts.length,criticalIssues:results.flatMap((site)=>site.issues).filter((issue)=>issue.severity==="critical").length});
}
