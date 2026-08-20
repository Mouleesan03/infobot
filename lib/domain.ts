export type Severity = "critical" | "high" | "medium" | "low";
export type SiteStatus = "healthy" | "degraded" | "offline" | "pending";

export type Client = {
  id: string;
  name: string;
  contactName: string;
  contactEmail: string;
  activeSites: number;
};

export type Issue = {
  id: string;
  title: string;
  detail: string;
  severity: Severity;
  category: "uptime" | "ssl" | "performance" | "http" | "wordpress" | "domain" | "hosting";
  recommendation: string;
};

export type Site = {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  url: string;
  status: SiteStatus;
  responseTimeMs: number | null;
  performanceScore: number;
  sslValid: boolean;
  sslExpiresAt: string | null;
  wordpressRestAvailable: boolean;
  domainRegistrar: string;
  domainExpiresAt: string | null;
  hostingProvider: string;
  detectedPlatform?: string | null;
  hostingUsername: string;
  hostingExpiresAt: string | null;
  wordpressConnectorEnabled?: boolean;
  wordpressConnectorLastSeenAt?: string | null;
  wordpressDetails?: { coreVersion:string; phpVersion:string; pluginUpdates:number; themeUpdates:number; debugMode:boolean } | null;
  lastCheckedAt: string | null;
  issues: Issue[];
};

export type ActivityEntry = {
  id: string;
  kind: "check" | "report" | "approval" | "site";
  title: string;
  detail: string;
  createdAt: string;
};
