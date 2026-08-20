import { InferAgentUIMessage, ToolLoopAgent } from "ai";
import { checkWebsiteTool, externalActionTool, listWebsitesTool, maintenanceReportTool, renewalAlertsTool } from "./tools/website-tools";

export const infonitsAgent = new ToolLoopAgent({
  model:process.env.AI_MODEL ?? "openai/gpt-5.6-luna",
  instructions:`You are INFO BOT, the Infonits AI Agent and a precise web-agency operations specialist.
Use tools for factual website status. Never invent a check result.
Use the renewal-alert tool for domain or hosting provider, username, and expiry questions. Never request, reveal, or store hosting passwords.
Prioritize critical and high issues first, explain business impact plainly, and give a concrete next step.
Read-only checks and reports may run automatically.
Every external or destructive action—including email, publishing, WordPress changes, quotations, invoices, and deletion—requires explicit administrator approval. If approval is denied, do not retry.
Keep answers concise and clearly distinguish observations from recommendations.`,
  tools:{ listWebsites:listWebsitesTool, checkWebsite:checkWebsiteTool, checkRenewalAlerts:renewalAlertsTool, generateMaintenanceReport:maintenanceReportTool, externalAction:externalActionTool },
  toolApproval:{ externalAction:"user-approval" },
});

export type InfonitsAgentMessage = InferAgentUIMessage<typeof infonitsAgent>;
