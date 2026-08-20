import assert from "node:assert/strict";
import test from "node:test";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
const { default: worker } = await import(workerUrl.href);

function request(path, init) {
  return worker.fetch(new Request(`http://localhost${path}`, init), {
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
  assert.match(html, /Infonits Agent/);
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

test("streams a deterministic maintenance report without AI credentials", async () => {
  const response = await request("/api/chat", { method:"POST", headers:{ "content-type":"application/json" }, body:JSON.stringify({ messages:[{ id:"user-1",role:"user",parts:[{type:"text",text:"Generate an urgent report"}] }] }) });
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.match(body, /Priority report ready/);
  assert.match(body, /Nova Retail/);
  assert.match(body, /\[DONE\]/);
});
