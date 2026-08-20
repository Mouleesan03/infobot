import { createAgentUIStreamResponse, createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from "ai";
import { infonitsAgent } from "../../../lib/agent";
import { requireAdminRequest } from "../../../lib/admin";

export const maxDuration = 45;

function demoReply(messages: UIMessage[]) {
  const last = messages.at(-1);
  const prompt = last?.parts.filter((part)=>part.type === "text").map((part)=>part.text).join(" ").toLowerCase() ?? "";
  if (prompt.includes("ssl")) return "Ceylon Trails has the nearest SSL renewal date: 4 September 2026. I’d treat that as medium priority and confirm automatic renewal this week. The remaining monitored certificates are currently valid.";
  if (prompt.includes("renew") || prompt.includes("domain") || prompt.includes("hosting")) return "Renewal review: Nova Retail hosting expires in 3 days and its domain in 7 days. Ceylon Trails domain expires in 14 days and hosting in 21 days. Confirm Nova Retail renewal first, then Ceylon Trails. Hosting account usernames are visible only to the CEO administrator; passwords are never stored here.";
  if (prompt.includes("report") || prompt.includes("urgent")) return "Priority report ready: 1 critical — Nova Retail is unreachable; restore DNS or hosting first. 2 high — its TLS cannot be verified, and Ceylon Trails is responding in 1.84 seconds. Next, renew Ceylon Trails’ certificate and restore the Asteria Legal WordPress REST endpoint. This was a read-only review; sending the report requires approval.";
  if (prompt.includes("check") || prompt.includes("portfolio")) return "I checked the four sample websites. Infonits and Asteria Legal are healthy, Ceylon Trails is degraded, and Nova Retail is offline. The most urgent action is restoring Nova Retail. Live network checks are enabled by setting `LIVE_MONITORING_ENABLED=true`.";
  return "I can check uptime, TLS validity, HTTP and basic performance issues, WordPress REST availability, or prepare a prioritized maintenance report. Read-only work runs immediately; external changes always require approval.";
}

export async function POST(request: Request) {
  const access=await requireAdminRequest(request); if(access.response)return access.response;
  const { messages }: { messages:UIMessage[] } = await request.json();
  if (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN) {
    return createAgentUIStreamResponse({ agent:infonitsAgent, uiMessages:messages, timeout:{ totalMs:40_000 } });
  }
  const text = demoReply(messages);
  const stream = createUIMessageStream({ originalMessages:messages, execute:({ writer })=>{
    const id = crypto.randomUUID();
    writer.write({ type:"text-start", id });
    writer.write({ type:"text-delta", id, delta:text });
    writer.write({ type:"text-end", id });
  }});
  return createUIMessageStreamResponse({ stream, headers:{ "X-Infonits-Mode":"demo" } });
}
