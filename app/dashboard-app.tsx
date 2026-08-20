"use client";
/* eslint-disable jsx-a11y/no-static-element-interactions, jsx-a11y/no-noninteractive-element-interactions -- modal backdrop clicks are supplementary to the accessible close button */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { Activity, AlertTriangle, BellRing, Bot, CalendarClock, CheckCircle2, Clock3, FileText, Gauge, Globe2, LayoutDashboard, LoaderCircle, Menu, MessageSquareText, Mic, MicOff, Plug, Plus, RefreshCw, Search, Send, Server, Settings, ShieldCheck, Sparkles, Trash2, Users, X } from "lucide-react";
import type { InfonitsAgentMessage } from "../lib/agent";
import type { ActivityEntry, Client, Site } from "../lib/domain";
import { daysUntil, formatRenewalDate, getRenewalAlerts, renewalIssuesForSite, renewalStatus, type RenewalAlert, type RenewalStatus } from "../lib/renewals";

type View = "overview" | "sites" | "agent" | "reports" | "clients" | "activity" | "settings";

const nav: { section:string; items:{ id:View; label:string; icon:ReactNode }[] }[] = [
  { section:"WORKSPACE", items:[{id:"overview",label:"Overview",icon:<LayoutDashboard size={16}/>},{id:"sites",label:"Client websites",icon:<Globe2 size={16}/>},{id:"agent",label:"Agent console",icon:<Bot size={16}/>},{id:"reports",label:"Checks & reports",icon:<FileText size={16}/>}] },
  { section:"MANAGE", items:[{id:"clients",label:"Clients",icon:<Users size={16}/>},{id:"activity",label:"Activity history",icon:<Activity size={16}/>},{id:"settings",label:"Settings",icon:<Settings size={16}/>} ] },
];
const chatTransport = new DefaultChatTransport({ api:"/api/chat" });

type VoiceRecognitionEvent = { resultIndex:number; results:ArrayLike<{ 0?:{ transcript:string } }> };
type VoiceRecognition = {
  lang:string;
  continuous:boolean;
  interimResults:boolean;
  onresult:((event:VoiceRecognitionEvent)=>void)|null;
  onend:(()=>void)|null;
  onerror:((event:{ error:string })=>void)|null;
  start:()=>void;
  stop:()=>void;
  abort:()=>void;
};
type VoiceRecognitionConstructor = new()=>VoiceRecognition;
declare global { interface Window { SpeechRecognition?:VoiceRecognitionConstructor; webkitSpeechRecognition?:VoiceRecognitionConstructor } }

export function DashboardApp({initialSites,initialClients,initialActivities,adminName,dataMode}:{initialSites:Site[];initialClients:Client[];initialActivities:ActivityEntry[];adminName:string;dataMode:"demo"|"supabase"}) {
  const [view,setView] = useState<View>("overview");
  const [sites,setSites] = useState<Site[]>(initialSites);
  const [clients,setClients] = useState<Client[]>(initialClients);
  const [activities,setActivities] = useState<ActivityEntry[]>(initialActivities);
  const [checking,setChecking] = useState(false);
  const [notice,setNotice] = useState<string | null>(null);
  const [addOpen,setAddOpen] = useState(false);
  const [query,setQuery] = useState("");
  const [mobileMoreOpen,setMobileMoreOpen] = useState(false);
  const [deleteClient,setDeleteClient] = useState<Client|null>(null);
  const title = nav.flatMap((group)=>group.items).find((item)=>item.id===view)?.label ?? "Overview";

  async function runChecks(siteIds = sites.map((site)=>site.id)) {
    setChecking(true); setNotice(null);
    try {
      const response = await fetch("/api/checks",{ method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({siteIds}) });
      if (!response.ok) throw new Error("Check failed");
      const data = await response.json() as { results:Site[]; mode:string };
      setSites((current)=>current.map((site)=>data.results.find((result)=>result.id===site.id) ?? site));
      setActivities((current)=>[{id:crypto.randomUUID(),kind:"check",title:"Website health check completed",detail:`${data.results.length} websites checked in ${data.mode} mode`,createdAt:new Date().toISOString()},...current]);
      setNotice(`${data.results.length} website${data.results.length===1?"":"s"} checked successfully.`);
    } catch { setNotice("The check could not be completed. Please try again."); }
    finally { setChecking(false); }
  }

  async function toggleConnector(site:Site){
    const enabled=!site.wordpressConnectorEnabled;setNotice(null);
    const response=await fetch(`/api/sites/${site.id}/connector`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled})});
    const data=await response.json() as {site?:Site;error?:string};
    if(!response.ok||!data.site){setNotice(data.error??"The WordPress connector could not be updated.");return}
    setSites((current)=>current.map((item)=>item.id===site.id?data.site!:item));
    setNotice(enabled?"WordPress connector enabled. Running a signed plugin check…":"WordPress connector disconnected.");
    if(enabled)await runChecks([site.id]);
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand brand-button" onClick={()=>setView("overview")} aria-label="Infonits AI operations overview"><Image className="brand-logo" src="/infonits-logo.png" alt="Infonits" width={150} height={40} priority/></button>
      <nav>{nav.map((group)=><div key={group.section}><div className="nav-label">{group.section}</div>{group.items.map((item)=><button key={item.id} className={`nav-button ${view===item.id?"active":""}`} onClick={()=>setView(item.id)}>{item.icon}<span>{item.label}</span></button>)}</div>)}</nav>
      <div className="sidebar-foot"><div className="avatar">CEO</div><div><strong>{adminName}</strong><small>CEO administrator · {dataMode}</small></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><Image className="mobile-logo" src="/infonits-logo.png" alt="Infonits" width={124} height={33} priority/><div className="topbar-title"><h1>{title}</h1><p>Infonits website operations workspace</p></div><div className="top-actions"><span className="status-dot"/><span className="live">Agent online</span><button className="icon-button" aria-label="Run portfolio check" onClick={()=>runChecks()} disabled={checking}>{checking?<LoaderCircle className="spin" size={18}/>:<RefreshCw size={18}/>}</button><button className="icon-button mobile-more-button" aria-label="More sections" aria-expanded={mobileMoreOpen} onClick={()=>setMobileMoreOpen((open)=>!open)}>{mobileMoreOpen?<X size={19}/>:<Menu size={19}/>}</button></div>{mobileMoreOpen&&<div className="mobile-more-menu" role="menu"><strong>Manage</strong>{nav[1].items.map((item)=><button role="menuitem" key={item.id} onClick={()=>{setView(item.id);setMobileMoreOpen(false)}}>{item.icon}<span>{item.label}</span></button>)}</div>}</header>
      {notice && <div className="toast" role="status"><CheckCircle2 size={15}/>{notice}<button onClick={()=>setNotice(null)} aria-label="Dismiss"><X size={13}/></button></div>}
      {view==="overview" && <Overview sites={sites} clients={clients} activities={activities} checking={checking} onRunChecks={()=>runChecks()} onNavigate={setView} onAdd={()=>setAddOpen(true)} adminName={adminName}/>}
      {view==="sites" && <SitesView sites={sites} query={query} setQuery={setQuery} checking={checking} runChecks={runChecks} onToggleConnector={toggleConnector} onAdd={()=>setAddOpen(true)}/>}
      {view==="agent" && <div className="content focus-content"><AgentConsole expanded/></div>}
      {view==="reports" && <ReportsView sites={sites} checking={checking} onRun={()=>runChecks()}/>}
      {view==="clients" && <ClientsView clients={clients} onDelete={setDeleteClient}/>}
      {view==="activity" && <ActivityView activities={activities}/>}
      {view==="settings" && <SettingsView dataMode={dataMode} adminName={adminName}/>}
    </main>
    {addOpen && <AddWebsiteModal clients={clients} onClose={()=>setAddOpen(false)} onAdded={(site)=>{setSites((current)=>[site,...current]);setClients((current)=>current.map((client)=>client.id===site.clientId?{...client,activeSites:client.activeSites+1}:client));setAddOpen(false);setNotice(`${site.name} was added. Run a check to establish its baseline.`)}}/>}
    {deleteClient&&<DeleteClientModal client={deleteClient} onClose={()=>setDeleteClient(null)} onDeleted={(siteIds)=>{setClients((current)=>current.filter((client)=>client.id!==deleteClient.id));setSites((current)=>current.filter((site)=>!siteIds.includes(site.id)));setDeleteClient(null);setNotice(`${deleteClient.name} was deleted.`)}}/>}
  </div>;
}

function Overview({sites,clients,activities,checking,onRunChecks,onNavigate,onAdd,adminName}:{sites:Site[];clients:Client[];activities:ActivityEntry[];checking:boolean;onRunChecks:()=>void;onNavigate:(view:View)=>void;onAdd:()=>void;adminName:string}) {
  const healthy=sites.filter((site)=>site.status==="healthy").length; const average=sites.length?Math.round(sites.reduce((sum,site)=>sum+site.performanceScore,0)/sites.length):0; const renewals=getRenewalAlerts(sites).filter((alert)=>alert.status!=="unknown");
  return <div className="content"><div className="hero-row"><div><h2>Good evening, {adminName}.</h2><p>Here’s the health of your client portfolio right now.</p></div><button className="primary-button" onClick={onAdd}><Plus size={14}/>Add website</button></div>
    <section className="metrics"><Metric icon={<Globe2 size={15}/>} label="Websites monitored" value={String(sites.length)} note={`${clients.length} active clients`}/><Metric icon={<CheckCircle2 size={15}/>} label="Healthy websites" value={String(healthy)} note={`${sites.length?Math.round(healthy/sites.length*100):0}% operational`} good/><Metric icon={<Gauge size={15}/>} label="Average performance" value={String(average)} note="Portfolio health score" good={average>=80}/><Metric icon={<BellRing size={15}/>} label="Renewals due" value={String(renewals.length)} note="Within the next 60 days"/></section>
    <div className="grid"><SiteTable sites={sites.slice(0,4)} onViewAll={()=>onNavigate("sites")}/><AgentConsole/></div>
    <section className="card activity"><div className="card-head"><div><h3>Recent activity</h3><span>Agent actions and system events</span></div><button className="ghost-button" onClick={()=>onNavigate("activity")}>Activity history</button></div><div className="activity-list">{activities.slice(0,3).map((entry)=><ActivityItem key={entry.id} entry={entry}/>)}</div></section>
    <div className="floating-check"><button className="primary-button" onClick={onRunChecks} disabled={checking}>{checking?<LoaderCircle className="spin" size={14}/>:<RefreshCw size={14}/>} {checking?"Checking…":"Run all checks"}</button></div>
  </div>;
}

function SitesView({sites,query,setQuery,checking,runChecks,onToggleConnector,onAdd}:{sites:Site[];query:string;setQuery:(value:string)=>void;checking:boolean;runChecks:(ids:string[])=>void;onToggleConnector:(site:Site)=>void;onAdd:()=>void}) {
  const filtered=sites.filter((site)=>`${site.name} ${site.url} ${site.clientName} ${site.domainRegistrar} ${site.hostingProvider} ${site.hostingUsername}`.toLowerCase().includes(query.toLowerCase()));
  const alerts=getRenewalAlerts(filtered);
  return <div className="content focus-content"><div className="page-heading"><div><h2>Client websites</h2><p>Monitor website health, domains, hosting accounts, and upcoming renewals.</p></div><button className="primary-button" onClick={onAdd}><Plus size={14}/>Add website</button></div><div className="toolbar"><label className="search-box"><Search size={14}/><input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder="Search websites, hosts, or usernames"/></label><button className="ghost-button" onClick={()=>runChecks(filtered.map((site)=>site.id))} disabled={checking||!filtered.length}>{checking?<LoaderCircle className="spin" size={14}/>:<RefreshCw size={14}/>} Check visible</button></div><RenewalSummary alerts={alerts}/><section className="site-grid">{filtered.map((site)=><OperationalSiteCard key={site.id} site={site} checking={checking} onRun={()=>runChecks([site.id])} onToggleConnector={()=>onToggleConnector(site)}/>)}</section></div>;
}

function OperationalSiteCard({site,checking,onRun,onToggleConnector}:{site:Site;checking:boolean;onRun:()=>void;onToggleConnector:()=>void}){const domainDays=daysUntil(site.domainExpiresAt);const hostingDays=daysUntil(site.hostingExpiresAt);const totalIssues=allSiteIssues(site).length;return <article className="site-card"><div className="site-card-top"><div className="site-icon large">{site.name[0]}</div><div><h3>{site.name}</h3><a href={site.url} target="_blank" rel="noreferrer">{site.url.replace("https://","")}</a></div><StatusPill status={site.status}/></div><div className="site-stats"><span><small>Response</small><strong>{site.responseTimeMs?`${site.responseTimeMs} ms`:"—"}</strong></span><span><small>Score</small><strong>{site.performanceScore}/100</strong></span><span><small>SSL</small><strong className={site.sslValid?"ok":"bad"}>{site.sslValid?"Valid":"Review"}</strong></span><span><small>WordPress</small><strong>{site.wordpressConnectorEnabled?"Plugin linked":site.wordpressRestAvailable?"REST available":"Unavailable"}</strong></span></div>{site.wordpressDetails&&<div className="wordpress-details"><strong>WordPress {site.wordpressDetails.coreVersion}</strong><span>PHP {site.wordpressDetails.phpVersion}</span><span>{site.wordpressDetails.pluginUpdates} plugin updates</span><span>{site.wordpressDetails.themeUpdates} theme updates</span></div>}<div className="infrastructure-panel"><InfrastructureRow icon={<Globe2 size={16}/>} label="Domain" provider={site.domainRegistrar} account="Registrar" expiresAt={site.domainExpiresAt} days={domainDays}/><InfrastructureRow icon={<Server size={16}/>} label="Hosting" provider={site.hostingProvider} account={`User: ${site.hostingUsername}`} expiresAt={site.hostingExpiresAt} days={hostingDays}/></div><div className="site-card-foot"><span>{totalIssues} open issue{totalIssues===1?"":"s"}</span><div><button className={site.wordpressConnectorEnabled?"connector-button connected":"connector-button"} onClick={onToggleConnector} disabled={checking}><Plug size={12}/>{site.wordpressConnectorEnabled?"Disconnect":"Connect plugin"}</button><button onClick={onRun} disabled={checking}>Run check</button></div></div></article>}

function ReportsView({sites,checking,onRun}:{sites:Site[];checking:boolean;onRun:()=>void}) {
  const rows=sites.flatMap((site)=>[...site.issues.filter((issue)=>issue.category!=="domain"&&issue.category!=="hosting"),...renewalIssuesForSite(site)].map((issue)=>({...issue,site}))).sort((a,b)=>["critical","high","medium","low"].indexOf(a.severity)-["critical","high","medium","low"].indexOf(b.severity));
  return <div className="content focus-content"><div className="page-heading"><div><h2>Maintenance report</h2><p>Prioritized website, domain, and hosting findings from the latest read-only checks.</p></div><button className="primary-button" onClick={onRun} disabled={checking}>{checking?<LoaderCircle className="spin" size={14}/>:<RefreshCw size={14}/>} Refresh report</button></div><div className="report-banner"><div><Sparkles size={18}/><span><strong>Agent summary</strong><small>Restore Nova Retail first and renew its hosting, then confirm the upcoming Ceylon Trails domain and hosting renewals.</small></span></div><span className="approval-label"><ShieldCheck size={13}/> External actions require approval</span></div><section className="card issue-list"><div className="card-head"><div><h3>Prioritized findings</h3><span>{rows.length} open issues across {sites.length} sites</span></div></div>{rows.map((row)=><div className="issue-row" key={`${row.site.id}-${row.id}`}><span className={`severity ${row.severity}`}>{row.severity}</span><div className="issue-main"><strong>{row.title}</strong><small>{row.site.name} · {row.detail}</small><p>{row.recommendation}</p></div><span className="issue-category">{row.category}</span></div>)}</section></div>;
}

function ClientsView({clients,onDelete}:{clients:Client[];onDelete:(client:Client)=>void}){return <div className="content focus-content"><div className="page-heading"><div><h2>Clients</h2><p>Agency accounts linked to monitored websites.</p></div></div><section className="client-grid">{clients.map((client)=><article className="card client-card" key={client.id}><div className="client-card-head"><div className="avatar large-avatar">{client.name.slice(0,2).toUpperCase()}</div><button className="delete-client-button" onClick={()=>onDelete(client)} aria-label={`Delete ${client.name}`}><Trash2 size={15}/></button></div><h3>{client.name}</h3><p>{client.contactName}</p><a href={`mailto:${client.contactEmail}`}>{client.contactEmail}</a><div>{client.activeSites} monitored website{client.activeSites===1?"":"s"}</div></article>)}</section></div>}

function DeleteClientModal({client,onClose,onDeleted}:{client:Client;onClose:()=>void;onDeleted:(siteIds:string[])=>void}){const [confirmation,setConfirmation]=useState("");const [deleting,setDeleting]=useState(false);const [error,setError]=useState("");async function submit(event:FormEvent){event.preventDefault();setDeleting(true);setError("");const response=await fetch(`/api/clients/${client.id}`,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirmation,deleteSites:true})});const data=await response.json() as {deleted?:{siteIds:string[]};error?:string};setDeleting(false);if(!response.ok||!data.deleted){setError(data.error??"Unable to delete client.");return}onDeleted(data.deleted.siteIds)}return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal delete-modal" onSubmit={submit} onMouseDown={(event)=>event.stopPropagation()}><div className="modal-head"><div><h3>Delete {client.name}?</h3><p>This permanently deletes the client, {client.activeSites} linked website{client.activeSites===1?"":"s"}, checks, and issues.</p></div><button type="button" onClick={onClose} aria-label="Close"><X size={16}/></button></div><div className="danger-note"><AlertTriangle size={18}/><span>This cannot be undone. Type <strong>{client.name}</strong> to confirm.</span></div><label>Client name<input value={confirmation} onChange={(event)=>setConfirmation(event.target.value)} autoComplete="off"/></label>{error&&<p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="ghost-button" onClick={onClose}>Cancel</button><button className="danger-button" disabled={deleting||confirmation!==client.name}>{deleting?<LoaderCircle className="spin" size={14}/>:<Trash2 size={14}/>} Delete client and websites</button></div></form></div>}

function ActivityView({activities}:{activities:ActivityEntry[]}){return <div className="content focus-content"><div className="page-heading"><div><h2>Activity history</h2><p>An audit trail of checks, reports, approvals, and website changes.</p></div></div><section className="card timeline">{activities.map((entry)=><div className="timeline-row" key={entry.id}><div className="activity-icon">{entry.kind==="approval"?<ShieldCheck size={14}/>:entry.kind==="report"?<FileText size={14}/>:<RefreshCw size={14}/>}</div><div><strong>{entry.title}</strong><p>{entry.detail}</p></div><time>{relativeTime(entry.createdAt)}</time></div>)}</section></div>}

function SettingsView({dataMode,adminName}:{dataMode:"demo"|"supabase";adminName:string}){return <div className="content focus-content"><div className="page-heading"><div><h2>Settings</h2><p>CEO access, environment readiness, and agent safety policy.</p></div></div><div className="settings-grid"><section className="card settings-card"><h3>Runtime connections</h3><Setting label="CEO administrator" value={`${adminName} · single-admin mode`} state="good"/><Setting label="Supabase database" value={dataMode==="supabase"?"Connected to live data":"Awaiting Supabase credentials"} state={dataMode==="supabase"?"good":"warn"}/><Setting label="AI Gateway" value="Uses deterministic responses until configured" state="neutral"/><Setting label="Scheduled monitoring" value="Protected endpoint ready for Supabase Scheduler" state="neutral"/></section><section className="card settings-card"><h3>Approval boundaries</h3><Setting label="Read-only website checks" value="Allowed automatically" state="good"/><Setting label="WordPress companion checks" value="Signed and read-only" state="good"/><Setting label="Reports and recommendations" value="Allowed automatically" state="good"/><Setting label="Email, publishing, billing, deletion" value="CEO approval required" state="warn"/></section></div></div>}

function AgentConsole({expanded=false}:{expanded?:boolean}) {
  const [input,setInput]=useState("");
  const [listening,setListening]=useState(false);
  const [voiceLanguage,setVoiceLanguage]=useState<"ta-IN"|"en-US">("ta-IN");
  const [voiceNotice,setVoiceNotice]=useState("");
  const recognitionRef=useRef<VoiceRecognition|null>(null);
  const { messages,sendMessage,status,error,addToolApprovalResponse }=useChat<InfonitsAgentMessage>({ transport:chatTransport, sendAutomaticallyWhen:lastAssistantMessageIsCompleteWithApprovalResponses });
  useEffect(()=>()=>recognitionRef.current?.abort(),[]);
  function submit(event?:FormEvent){event?.preventDefault();if(!input.trim()||status!=="ready")return;sendMessage({text:input.trim()});setInput("")}
  function quick(text:string){if(status==="ready")sendMessage({text})}
  function toggleVoice(){
    if(listening){recognitionRef.current?.stop();return}
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Recognition){setVoiceNotice("Voice input is not supported in this browser. Use Chrome or Safari.");return}
    const recognition=new Recognition();
    const startingText=input.trim();
    recognition.lang=voiceLanguage;
    recognition.continuous=false;
    recognition.interimResults=true;
    recognition.onresult=(event)=>{
      let transcript="";
      for(let index=event.resultIndex;index<event.results.length;index+=1)transcript+=event.results[index][0]?.transcript??"";
      setInput([startingText,transcript.trim()].filter(Boolean).join(" "));
    };
    recognition.onerror=(event)=>{setVoiceNotice(event.error==="not-allowed"?"Microphone permission is needed for voice mode.":"I could not hear clearly. Please try again.");setListening(false)};
    recognition.onend=()=>{setListening(false);setVoiceNotice("Voice captured. Review the text, then send it to INFO BOT.")};
    recognitionRef.current=recognition;
    setVoiceNotice(voiceLanguage==="ta-IN"?"கேட்கிறேன்… தமிழில் பேசுங்கள்.":"Listening… speak in English.");
    setListening(true);
    recognition.start();
  }
  // @ts-expect-error AI SDK tool parts are narrowed at runtime by their `tool-` prefix.
  return <section className={`card agent-card ${expanded?"expanded":""}`}><div className="agent-head"><div className="agent-symbol"><Bot size={17}/></div><div><strong>INFO BOT</strong><small>Infonits voice-enabled operations assistant</small></div><span className="agent-online"/></div><div className="chat-body"><div className="bubble agent">I’m INFO BOT. Speak or type to check uptime, SSL, HTTP, performance, WordPress REST, and domain or hosting renewals. Read-only checks run immediately; I’ll ask before any external change.</div>{messages.map((message)=><div className={`message-group ${message.role}`} key={message.id}>{message.parts.map((part,index)=>{if(part.type==="text")return <div className={`bubble ${message.role==="user"?"user":"agent"}`} key={index}>{part.text}</div>;if(part.type==="tool-externalAction"&&part.state==="approval-requested"&&!part.approval.isAutomatic)return <div className="approval-card" key={part.toolCallId}><strong>Approval required</strong><p>{part.input.summary}</p><div><button onClick={()=>addToolApprovalResponse({id:part.approval.id,approved:false})}>Deny</button><button className="approve" onClick={()=>addToolApprovalResponse({id:part.approval.id,approved:true})}>Approve</button></div></div>;if(part.type.startsWith("tool-"))return <div className="tool-chip" key={index}><LoaderCircle size={11}/>{part.state==="output-available"?"Tool completed":"Using monitoring tool…"}</div>;return null})}</div>)}{(status==="submitted"||status==="streaming")&&<div className="bubble agent typing"><span/><span/><span/></div>}{error&&<div className="chat-error">INFO BOT could not respond. Check the server configuration and try again.</div>}<div className="quick-actions"><button onClick={()=>quick("Run a portfolio health check")}>Run portfolio check</button><button onClick={()=>quick("Which domains or hosting plans expire soon?")}>Renewals expiring</button><button onClick={()=>quick("Generate a prioritized maintenance report")}>Maintenance report</button></div></div><div className="voice-controls"><button type="button" className="voice-language" onClick={()=>setVoiceLanguage((language)=>language==="ta-IN"?"en-US":"ta-IN")} disabled={listening} aria-label="Change voice language">{voiceLanguage==="ta-IN"?"தமிழ்":"English"}</button><span>Tap the microphone and speak</span></div><form className={`chat-input ${listening?"is-listening":""}`} onSubmit={submit}><MessageSquareText size={14}/><input aria-label="Ask INFO BOT" value={input} onChange={(event)=>setInput(event.target.value)} placeholder={listening?"Listening…":"Speak or type to INFO BOT…"}/><button type="button" className={`voice-button ${listening?"active":""}`} aria-label={listening?"Stop listening":"Start voice input"} aria-pressed={listening} onClick={toggleVoice}>{listening?<MicOff size={17}/>:<Mic size={17}/>}</button><button className="send" aria-label="Send message" disabled={status!=="ready"||!input.trim()}><Send size={13}/></button></form>{voiceNotice&&<p className="voice-notice" role="status">{voiceNotice}</p>}</section>
}

function AddWebsiteModal({clients,onClose,onAdded}:{clients:Client[];onClose:()=>void;onAdded:(site:Site)=>void}){const [saving,setSaving]=useState(false);const [error,setError]=useState("");async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setSaving(true);setError("");const form=new FormData(event.currentTarget);const client=clients.find((item)=>item.id===form.get("clientId"))!;const iso=(name:string)=>new Date(`${String(form.get(name))}T00:00:00Z`).toISOString();const response=await fetch("/api/sites",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({clientId:client.id,clientName:client.name,name:form.get("name"),url:form.get("url"),domainRegistrar:form.get("domainRegistrar"),domainExpiresAt:iso("domainExpiresAt"),hostingProvider:form.get("hostingProvider"),hostingUsername:form.get("hostingUsername"),hostingExpiresAt:iso("hostingExpiresAt")})});const data=await response.json();setSaving(false);if(!response.ok){setError(data.error??"Unable to add website.");return}onAdded(data.site)}return <div className="modal-backdrop" onMouseDown={onClose}><form className="modal large-modal" onSubmit={submit} onMouseDown={(event)=>event.stopPropagation()}><div className="modal-head"><div><h3>Add client website</h3><p>Add website, domain, and hosting renewal details. Never enter a password.</p></div><button type="button" onClick={onClose} aria-label="Close"><X size={16}/></button></div><div className="form-grid"><label>Website name<input name="name" required minLength={2} placeholder="Example Company"/></label><label>Client<select name="clientId" defaultValue={clients[0]?.id}>{clients.map((client)=><option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label className="full-field">HTTPS URL<input name="url" type="url" required pattern="https://.*" placeholder="https://example.com"/></label><label>Domain registrar<input name="domainRegistrar" required minLength={2} placeholder="Cloudflare Registrar"/></label><label>Domain expiry<input name="domainExpiresAt" type="date" required/></label><label>Hosting provider<input name="hostingProvider" required minLength={2} placeholder="Hostinger"/></label><label>Hosting account username<input name="hostingUsername" required minLength={2} autoComplete="off" placeholder="client-account"/></label><label>Hosting expiry<input name="hostingExpiresAt" type="date" required/></label></div><p className="credential-note"><ShieldCheck size={14}/> Store the account username only. Passwords and secret keys must stay in an approved password manager.</p>{error&&<p className="form-error">{error}</p>}<div className="modal-actions"><button type="button" className="ghost-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={saving||!clients.length}>{saving?<LoaderCircle className="spin" size={14}/>:<Plus size={14}/>} Add website</button></div></form></div>}

function SiteTable({sites,onViewAll}:{sites:Site[];onViewAll:()=>void}){return <section className="card"><div className="card-head"><div><h3>Website health</h3><span>Latest automated checks</span></div><button className="ghost-button" onClick={onViewAll}>View all</button></div><table className="sites-table"><thead><tr><th>Website</th><th>Status</th><th>Response</th><th>Score</th><th>Issues</th></tr></thead><tbody>{sites.map((site)=><tr key={site.id}><td><div className="site-name"><div className="site-icon">{site.name[0]}</div><div><strong>{site.name}</strong><small>{site.url.replace("https://","")}</small></div></div></td><td><StatusPill status={site.status}/></td><td>{site.responseTimeMs?`${site.responseTimeMs} ms`:"Timeout"}</td><td><span className="score">{site.performanceScore}</span>/100</td><td><IssueCounts site={site}/></td></tr>)}</tbody></table></section>}
function StatusPill({status}:{status:Site["status"]}){const labels={healthy:"Healthy",degraded:"Degraded",offline:"Offline",pending:"Pending"};return <span className={`pill ${status}`}><span className="dot"/>{labels[status]}</span>}
function IssueCounts({site}:{site:Site}){const issues=allSiteIssues(site);return <div className="issue-count"><span className="issue-badge high">{issues.filter((i)=>i.severity==="critical"||i.severity==="high").length}</span><span className="issue-badge med">{issues.filter((i)=>i.severity==="medium").length}</span><span className="issue-badge low">{issues.filter((i)=>i.severity==="low").length}</span></div>}
function RenewalSummary({alerts}:{alerts:RenewalAlert[]}){const actionable=alerts.filter((alert)=>alert.status!=="unknown");const row=(alert:RenewalAlert)=><div className="renewal-alert" key={alert.id}><div><strong>{alert.siteName} · {alert.kind==="domain"?"Domain":"Hosting"}</strong><small>{alert.provider}</small></div><RenewalPill status={alert.status} days={alert.daysRemaining}/></div>;return <section className="renewal-summary card"><div className="renewal-summary-head"><span className="renewal-icon"><BellRing size={18}/></span><div><h3>Renewal alerts</h3><p>{actionable.length?actionable.length+" domain or hosting renewal"+(actionable.length===1?"":"s")+" need attention":"No renewals are due in the next 60 days"}</p></div></div>{actionable.length>0&&<div><div className="renewal-alert-list">{actionable.slice(0,3).map(row)}</div>{actionable.length>3&&<details className="renewal-more"><summary>View {actionable.length-3} more alerts</summary><div className="renewal-alert-list renewal-alert-list-more">{actionable.slice(3).map(row)}</div></details>}</div>}</section>}
function InfrastructureRow({icon,label,provider,account,expiresAt,days}:{icon:ReactNode;label:string;provider:string;account:string;expiresAt:string|null;days:number|null}){return <div className="infrastructure-row"><span className="infrastructure-icon">{icon}</span><div className="infrastructure-main"><small>{label}</small><strong>{provider||"Not recorded"}</strong><span>{account}</span></div><div className="infrastructure-expiry"><span>{formatRenewalDate(expiresAt)}</span><RenewalPill status={renewalStatus(days)} days={days}/></div></div>}
function RenewalPill({status,days}:{status:RenewalStatus;days:number|null}){const label=status==="unknown"?"Date needed":status==="expired"?"Expired":days===0?"Today":`${days} days`;return <span className={`renewal-pill ${status}`}><CalendarClock size={12}/>{label}</span>}
function allSiteIssues(site:Site){return [...site.issues.filter((issue)=>issue.category!=="domain"&&issue.category!=="hosting"),...renewalIssuesForSite(site)]}
function Metric({icon,label,value,note,good}:{icon:ReactNode;label:string;value:string;note:string;good?:boolean}){return <div className="metric"><div className="metric-head"><span>{label}</span><span className="metric-icon">{icon}</span></div><strong>{value}</strong><small className={good?"good":""}>{note}</small></div>}
function ActivityItem({entry}:{entry:ActivityEntry}){return <div className="activity-item"><div className="activity-icon">{entry.kind==="approval"?<ShieldCheck size={14}/>:entry.kind==="report"?<FileText size={14}/>:<RefreshCw size={14}/>}</div><div><strong>{entry.title}</strong><p>{entry.detail} · {relativeTime(entry.createdAt)}</p></div></div>}
function Setting({label,value,state}:{label:string;value:string;state:"good"|"warn"|"neutral"}){return <div className="setting-row"><div><strong>{label}</strong><small>{value}</small></div><span className={`setting-state ${state}`}>{state==="good"?<CheckCircle2 size={14}/>:state==="warn"?<AlertTriangle size={14}/>:<Clock3 size={14}/>}</span></div>}
function relativeTime(value:string){const minutes=Math.max(1,Math.round((Date.now()-new Date(value).getTime())/60000));if(minutes<60)return `${minutes} min ago`;const hours=Math.round(minutes/60);if(hours<24)return `${hours} hr ago`;return `${Math.round(hours/24)} days ago`}
