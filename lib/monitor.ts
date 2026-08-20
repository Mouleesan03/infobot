import type { Issue, Site } from "./domain";
import { renewalIssuesForSite } from "./renewals";
import { checkWordPressConnector } from "./wordpress-connector";
import { detectHostingPlatform, inspectDomainRegistration } from "./domain-intelligence";

const MAX_CHECK_MS = 10_000;

function scoreFor(responseTimeMs: number, issues: Issue[]) {
  const severityPenalty = { critical: 40, high: 18, medium: 8, low: 3 };
  const issuePenalty = issues.reduce((total, issue) => total + severityPenalty[issue.severity], 0);
  const latencyPenalty = responseTimeMs > 2000 ? 20 : responseTimeMs > 1200 ? 12 : responseTimeMs > 600 ? 5 : 0;
  return Math.max(0, 100 - issuePenalty - latencyPenalty);
}

export async function checkWebsite(site:Site): Promise<Site> {
  if (process.env.LIVE_MONITORING_ENABLED !== "true") {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return { ...site, lastCheckedAt: new Date().toISOString(), issues:[...site.issues.filter((issue)=>issue.category!=="domain"&&issue.category!=="hosting"),...renewalIssuesForSite(site)] };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), MAX_CHECK_MS);
  const issues: Issue[] = [];
  try {
    const response = await fetch(site.url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "InfonitsMonitor/1.0" },
    });
    const responseTimeMs = Date.now() - startedAt;
    const domain=await inspectDomainRegistration(site.url);
    const monitoredSite={...site,domainRegistrar:domain?.registrar??site.domainRegistrar,domainExpiresAt:domain?.expiresAt??site.domainExpiresAt,detectedPlatform:detectHostingPlatform(response.headers)};
    if (!response.ok) issues.push({ id:"http-status", title:`HTTP ${response.status} response`, detail:`The homepage returned ${response.status}.`, severity:response.status >= 500 ? "high" : "medium", category:"http", recommendation:"Inspect the application and hosting logs for this response." });
    if (responseTimeMs > 1200) issues.push({ id:"slow-response", title:"Slow origin response", detail:`The homepage took ${responseTimeMs} ms to respond.`, severity:responseTimeMs > 2500 ? "high" : "medium", category:"performance", recommendation:"Review page caching, database work, and origin capacity." });
    if (!response.headers.get("content-security-policy")) issues.push({ id:"missing-csp", title:"Content Security Policy missing", detail:"No CSP header was found.", severity:"low", category:"http", recommendation:"Introduce a tested Content-Security-Policy header." });
    if (!response.headers.get("cache-control")) issues.push({ id:"missing-cache", title:"Caching header missing", detail:"The homepage did not return Cache-Control.", severity:"low", category:"performance", recommendation:"Add an appropriate page cache policy." });

    let wordpressRestAvailable = false;
    try {
      const wp = await fetch(new URL("/wp-json/", site.url), { signal:AbortSignal.timeout(5000), headers:{ "User-Agent":"InfonitsMonitor/1.0" } });
      wordpressRestAvailable = wp.ok && (wp.headers.get("content-type")?.includes("json") ?? false);
    } catch { wordpressRestAvailable = false; }

    const renewalIssues=renewalIssuesForSite(monitoredSite);
    const connector=await checkWordPressConnector(monitoredSite);
    const allIssues=[...issues,...renewalIssues,...connector.issues];
    return { ...monitoredSite, status:response.ok ? (allIssues.some((i)=>i.severity==="critical"||i.severity==="high") ? "degraded" : "healthy") : "degraded", responseTimeMs, performanceScore:scoreFor(responseTimeMs, issues), sslValid:site.url.startsWith("https://"), wordpressRestAvailable, wordpressDetails:connector.details, wordpressConnectorLastSeenAt:connector.details?new Date().toISOString():site.wordpressConnectorLastSeenAt, lastCheckedAt:new Date().toISOString(), issues:allIssues };
  } catch (error) {
    const detail = error instanceof Error && error.name === "AbortError" ? "The request timed out after 10 seconds." : "The secure request could not be completed.";
    return { ...site, status:"offline", responseTimeMs:null, performanceScore:0, sslValid:false, wordpressRestAvailable:false, lastCheckedAt:new Date().toISOString(), issues:[{ id:"unreachable", title:"Website is unreachable", detail, severity:"critical", category:"uptime", recommendation:"Check DNS, hosting status, and origin health immediately." },...renewalIssuesForSite(site)] };
  } finally { clearTimeout(timeout); }
}

export function createMaintenanceReport(sites: Site[]) {
  const issues = sites.flatMap((site) => [...site.issues.filter((issue)=>issue.category!=="domain"&&issue.category!=="hosting"),...renewalIssuesForSite(site)].map((issue) => ({ ...issue, siteId:site.id, siteName:site.name, url:site.url })));
  const order = { critical:0, high:1, medium:2, low:3 };
  return {
    generatedAt:new Date().toISOString(),
    summary:{ sitesChecked:sites.length, healthy:sites.filter((s)=>s.status==="healthy").length, offline:sites.filter((s)=>s.status==="offline").length, totalIssues:issues.length },
    priorities:issues.sort((a,b)=>order[a.severity]-order[b.severity]),
    approvalNotice:"This report is read-only. Sending it, changing a website, publishing content, or billing a client requires explicit administrator approval.",
  };
}
