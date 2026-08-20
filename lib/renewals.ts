import type { Issue, Site } from "./domain";

export type RenewalStatus = "expired" | "urgent" | "soon" | "watch" | "ok" | "unknown";

export type RenewalAlert = {
  id: string;
  siteId: string;
  siteName: string;
  kind: "domain" | "hosting";
  provider: string;
  expiresAt: string | null;
  daysRemaining: number | null;
  status: RenewalStatus;
};

export function daysUntil(value: string | null, now = new Date()) {
  if (!value) return null;
  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - now.getTime()) / 86_400_000);
}

export function renewalStatus(daysRemaining: number | null): RenewalStatus {
  if (daysRemaining === null) return "unknown";
  if (daysRemaining < 0) return "expired";
  if (daysRemaining <= 14) return "urgent";
  if (daysRemaining <= 30) return "soon";
  if (daysRemaining <= 60) return "watch";
  return "ok";
}

export function getRenewalAlerts(sites: Site[], now = new Date()) {
  return sites.flatMap((site): RenewalAlert[] => {
    const domainDays = daysUntil(site.domainExpiresAt, now);
    const hostingDays = daysUntil(site.hostingExpiresAt, now);
    return [
      { id:`${site.id}-domain`, siteId:site.id, siteName:site.name, kind:"domain", provider:site.domainRegistrar, expiresAt:site.domainExpiresAt, daysRemaining:domainDays, status:renewalStatus(domainDays) },
      { id:`${site.id}-hosting`, siteId:site.id, siteName:site.name, kind:"hosting", provider:site.hostingProvider, expiresAt:site.hostingExpiresAt, daysRemaining:hostingDays, status:renewalStatus(hostingDays) },
    ];
  }).filter((alert) => alert.status !== "ok").sort((a,b) => (a.daysRemaining ?? Number.MAX_SAFE_INTEGER) - (b.daysRemaining ?? Number.MAX_SAFE_INTEGER));
}

export function renewalIssuesForSite(site: Site, now = new Date()): Issue[] {
  return getRenewalAlerts([site], now).filter((alert) => alert.status !== "unknown").map((alert) => {
    const item = alert.kind === "domain" ? "Domain" : "Hosting plan";
    const severity = alert.status === "expired" ? "critical" : alert.status === "urgent" ? "high" : alert.status === "soon" ? "medium" : "low";
    const timing = alert.daysRemaining === 0 ? "expires today" : alert.daysRemaining! < 0 ? `expired ${Math.abs(alert.daysRemaining!)} days ago` : `expires in ${alert.daysRemaining} days`;
    return {
      id:`renewal-${alert.kind}`,
      title:`${item} ${alert.status === "expired" ? "has expired" : "renewal is approaching"}`,
      detail:`${item} ${timing}${alert.provider ? ` with ${alert.provider}` : ""}.`,
      severity,
      category:alert.kind,
      recommendation:`Confirm renewal and billing with ${alert.provider || "the provider"} before service is interrupted.`,
    };
  });
}

export function formatRenewalDate(value: string | null) {
  if (!value) return "Not recorded";
  return new Intl.DateTimeFormat("en", { day:"numeric", month:"short", year:"numeric" }).format(new Date(value));
}
