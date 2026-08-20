import assert from "node:assert/strict";
import test from "node:test";

process.env.ADMIN_EMAIL = "ceo@infonits.test";
process.env.MONITORING_CRON_SECRET = "test-monitoring-secret";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
const { default: worker } = await import(workerUrl.href);

function request(path, init) {
  const headers=new Headers(init?.headers);
  headers.set("oai-authenticated-user-email",process.env.ADMIN_EMAIL);
  headers.set("oai-authenticated-user-id","ceo-test");
  return worker.fetch(new Request(`http://localhost${path}`, {...init,headers}), {
    ASSETS: { fetch: async () => new Response("Not found", { status:404 }) },
  }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the Infonits operations dashboard", async () => {
  const response = await request("/", { headers:{ accept:"text/html" } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>Infonits AI Agent<\/title>/i);
  assert.match(html, /Infonits website operations workspace/);
  assert.match(html, /Website health/);
  assert.match(html, /Renewals due/);
  assert.match(html, /INFO BOT/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});

test("returns seeded websites in credential-free demo mode", async () => {
  const response = await request("/api/sites");
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.mode, "demo");
  assert.equal(data.sites.length, 4);
  assert.equal(data.sites[0].name, "Infonits");
  assert.equal(data.sites[1].hostingProvider, "Hostinger");
  assert.equal(data.sites[1].hostingUsername, "ceylontrails");
  assert.match(data.sites[1].domainExpiresAt, /^2026-09-03/);
});

test("rejects API access from anyone except the configured CEO", async () => {
  const response=await worker.fetch(new Request("http://localhost/api/sites"),{ASSETS:{fetch:async()=>new Response("Not found",{status:404})}},{waitUntil(){},passThroughOnException(){}});
  assert.equal(response.status,403);
});

test("stores domain and hosting renewal details for a new website", async () => {
  const response = await request("/api/sites", { method:"POST", headers:{ "content-type":"application/json" }, body:JSON.stringify({
    clientId:"client-infonits", clientName:"Infonits", name:"Renewal Test", url:"https://renewal.example.com",
    domainRegistrar:"Cloudflare Registrar", domainExpiresAt:"2027-03-10T00:00:00.000Z",
    hostingProvider:"Hostinger", hostingUsername:"renewal-test", hostingExpiresAt:"2027-02-01T00:00:00.000Z",
  }) });
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.site.hostingProvider, "Hostinger");
  assert.equal(data.site.hostingUsername, "renewal-test");
  assert.match(data.site.hostingExpiresAt, /^2027-02-01/);
});

test("runs bounded checks only for registered sites", async () => {
  const response = await request("/api/checks", { method:"POST", headers:{ "content-type":"application/json" }, body:JSON.stringify({ siteIds:["site-infonits","site-nova"] }) });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.mode, "demo");
  assert.deepEqual(data.results.map((site)=>site.status), ["healthy","offline"]);
  assert.ok(data.results[1].issues.some((issue)=>issue.category === "hosting"));

  const rejected = await request("/api/checks", { method:"POST", headers:{ "content-type":"application/json" }, body:JSON.stringify({ siteIds:["unknown-site"] }) });
  assert.equal(rejected.status, 400);
});

test("requires explicit client-name confirmation before deletion",async()=>{
  const rejected=await request("/api/clients/client-infonits",{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({confirmation:"wrong",deleteSites:true})});
  assert.equal(rejected.status,400);
  const accepted=await request("/api/clients/client-infonits",{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({confirmation:"Infonits",deleteSites:true})});
  assert.equal(accepted.status,200);
  const data=await accepted.json();
  assert.deepEqual(data.deleted.siteIds,["site-infonits"]);
});

test("creates a client before websites are added",async()=>{
  const response=await request("/api/clients",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:"New Client",contactName:"Tamil Admin",contactEmail:"admin@example.com"})});
  assert.equal(response.status,201);
  const data=await response.json();
  assert.equal(data.client.name,"New Client");
  assert.equal(data.client.contactEmail,"admin@example.com");
  assert.equal(data.client.activeSites,0);
});

test("enables the signed WordPress connector for a registered site",async()=>{
  const response=await request("/api/sites/site-infonits/connector",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({enabled:true})});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.site.wordpressConnectorEnabled,true);
});

test("streams a deterministic maintenance report without AI credentials", async () => {
  const response = await request("/api/chat", { method:"POST", headers:{ "content-type":"application/json" }, body:JSON.stringify({ messages:[{ id:"user-1",role:"user",parts:[{type:"text",text:"Generate an urgent report"}] }] }) });
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.match(body, /Priority report ready/);
  assert.match(body, /Nova Retail/);
  assert.match(body, /\[DONE\]/);
});

test("answers domain and hosting renewal questions in demo mode", async () => {
  const response=await request("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({messages:[{id:"user-renewal",role:"user",parts:[{type:"text",text:"Which domains and hosting plans expire soon?"}]}]})});
  assert.equal(response.status,200);
  const body=await response.text();
  assert.match(body,/Nova Retail hosting expires in 3 days/);
  assert.match(body,/Ceylon Trails domain expires in 14 days/);
});

test("runs the protected scheduled monitoring endpoint",async()=>{
  const response=await request("/api/monitor/scheduled",{headers:{authorization:"Bearer test-monitoring-secret"}});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.sitesChecked,4);
  assert.equal(data.renewalAlerts,5);
});
