import { tool } from "ai";
import { z } from "zod";
import { checkWebsite, createMaintenanceReport } from "../monitor";
import { getRenewalAlerts } from "../renewals";
import { getOperationalSites, listOperationalSites, recordPortfolioReport, recordWebsiteCheck } from "../repository";

export const listWebsitesTool = tool({
  description:"List all registered client websites and their most recent status. This is read-only.",
  inputSchema:z.object({ status:z.enum(["all","healthy","degraded","offline"]).default("all") }),
  execute:async ({ status }) => (await listOperationalSites()).filter((site)=>status === "all" || site.status === status).map(({ id,name,url,status,responseTimeMs,performanceScore,sslValid,sslExpiresAt,wordpressRestAvailable,domainRegistrar,domainExpiresAt,hostingProvider,hostingUsername,hostingExpiresAt,issues })=>({ id,name,url,status,responseTimeMs,performanceScore,sslValid,sslExpiresAt,wordpressRestAvailable,domainRegistrar,domainExpiresAt,hostingProvider,hostingUsername,hostingExpiresAt,issueCount:issues.length })),
});

export const renewalAlertsTool = tool({
  description:"List domain and hosting expiry alerts, registrars, hosting providers, and non-secret account usernames. This is read-only.",
  inputSchema:z.object({ siteId:z.string().optional().describe("Optional registered website ID; omit for the whole portfolio") }),
  execute:async ({ siteId }) => getRenewalAlerts(siteId ? await getOperationalSites([siteId]) : await listOperationalSites()),
});

export const checkWebsiteTool = tool({
  description:"Run read-only uptime, TLS validity, HTTP header, basic response performance, and WordPress REST checks for one registered website.",
  inputSchema:z.object({ siteId:z.string().describe("Registered website ID returned by listWebsites") }),
  execute:async ({ siteId }) => { const site=(await getOperationalSites([siteId]))[0]; if(!site)throw new Error("Unknown website");const result=await checkWebsite(site);await recordWebsiteCheck(result);return result },
});

export const maintenanceReportTool = tool({
  description:"Generate a prioritized, read-only maintenance report from the current registered website data.",
  inputSchema:z.object({ siteIds:z.array(z.string()).optional().describe("Optional website IDs; omit to report on the whole portfolio") }),
  execute:async ({ siteIds }) => {const sites=siteIds?.length?await getOperationalSites(siteIds):await listOperationalSites();const report=createMaintenanceReport(sites);await recordPortfolioReport(`${report.summary.sitesChecked} websites · ${report.summary.totalIssues} issues`);return report},
});

export const externalActionTool = tool({
  description:"Perform an external or mutating action such as email, content publishing, WordPress changes, quotations, invoices, or deleting data. Always requires explicit human approval.",
  inputSchema:z.object({ action:z.enum(["send_email","publish_content","update_wordpress","create_quotation","create_invoice","delete_record"]), target:z.string(), summary:z.string(), payload:z.record(z.string(),z.unknown()).optional() }),
  execute:async ({ action,target,summary }) => ({ status:"queued", action,target,summary, message:"Approved action was queued for a future connector. No external change was made in this version." }),
});
