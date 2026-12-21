import { env } from "cloudflare:workers";
import { getChatGPTUser, type ChatGPTUser } from "@/app/chatgpt-auth";
import { DEFAULT_SETTINGS, PROVIDERS, SEED_PROJECTS, SEED_TASKS, type AuditEvent, type Bootstrap, type Connection, type HealthCheck, type Manifest, type Plan, type Project, type Settings, type Task } from "./control-model";
import { ControlError, approvedHealthUrl, assertNoSecrets, assertSameOrigin, digest, planBlockers, planIsCurrent, planManifest, readAction, type ControlAction } from "./control-validation";

type Stored = {owner_id:string;kind:string;id:string;project_id:string|null;revision:number;body:string;created_at:string;updated_at:string};
type AuditRow = {id:string;request_id:string;action:string;project_id:string|null;resource_id:string|null;summary:string;result:string;request_digest:string;created_at:string};
const responseHeaders = {"Cache-Control":"private, no-store, max-age=0", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"same-origin"};

export function controlJson(value: unknown, status = 200): Response {
  return Response.json(value,{status,headers:responseHeaders});
}

function database(): D1Database {
  if (!env.DB) throw new ControlError("database_unavailable", "The Control Center database is not available. Please try again shortly.",503);
  return env.DB;
}

function unpack<T>(row: Stored): T {
  return {...JSON.parse(row.body),revision:row.revision,updatedAt:row.updated_at} as T;
}

async function readRow(db: D1Database, ownerId: string, kind: string, id: string): Promise<Stored|null> {
  return db.prepare("SELECT * FROM cc_records WHERE owner_id = ? AND kind = ? AND id = ?").bind(ownerId,kind,id).first<Stored>();
}

async function projectById(db: D1Database, ownerId: string, id: string): Promise<Project> {
  const row = await readRow(db,ownerId,"project",id);
  if (row) return unpack<Project>(row);
  const seed = SEED_PROJECTS.find(p=>p.id===id);
  if (seed) return structuredClone(seed);
  throw new ControlError("not_found","Project was not found in your workspace",404);
}

async function connectionById(db: D1Database, ownerId: string, id: string): Promise<Connection|undefined> {
  if (!id) return undefined;
  const row=await readRow(db,ownerId,"connection",id);
  return row ? unpack<Connection>(row) : undefined;
}

async function planCurrent(db: D1Database, ownerId: string, plan: Plan, project: Project): Promise<boolean> {
  if (!planIsCurrent(plan,project)) return false;
  const conn=await connectionById(db,ownerId,plan.snapshot.connectionId);
  return (await digest(planManifest(plan.projectId,plan.environment,plan.configRevision,plan.snapshot,plan.commit,plan.artifactDigest,plan.rollbackRef,conn)))===plan.manifestHash;
}

function mergeSeeds<T extends {id:string}>(seeds: T[], overrides: T[]): T[] {
  const result = new Map(seeds.map(x=>[x.id,structuredClone(x)]));
  for (const x of overrides) result.set(x.id,x);
  return [...result.values()];
}

export async function bootstrap(db: D1Database, user: ChatGPTUser): Promise<Bootstrap> {
  const [recordsResult,auditResult] = await Promise.all([
    db.prepare("SELECT * FROM cc_records WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 2000").bind(user.userId).all<Stored>(),
    db.prepare("SELECT id,request_id,action,project_id,resource_id,summary,created_at FROM cc_audit WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT 100").bind(user.userId).all<AuditRow>(),
  ]);
  const records=recordsResult.results??[];
  const get=<T>(kind:string)=>records.filter(x=>x.kind===kind).map(x=>unpack<T>(x));
  const projects=mergeSeeds(SEED_PROJECTS,get<Project>("project"));
  const connections=get<Connection>("connection");
  const plans=await Promise.all(get<Plan>("plan").map(async p=>{
    if (p.status==="cancelled") return p;
    const project=projects.find(x=>x.id===p.projectId);
    const conn=connections.find(x=>x.id===p.snapshot.connectionId);
    const fresh=project && planIsCurrent(p,project) && await digest(planManifest(p.projectId,p.environment,p.configRevision,p.snapshot,p.commit,p.artifactDigest,p.rollbackRef,conn))===p.manifestHash;
    if (!fresh) return {...p,status:"stale" as const,blockers:["Project settings or connection profile changed after this plan was created. Create a new plan.",...p.blockers]};
    return p;
  }));
  const audit:AuditEvent[]=(auditResult.results??[]).map(a=>({id:a.id,requestId:a.request_id,action:a.action,projectId:a.project_id,entityId:a.resource_id??"",summary:a.summary,createdAt:a.created_at,actor:user.displayName}));
  return {projects,connections,plans,roadmap:mergeSeeds(SEED_TASKS,get<Task>("task")),settings:get<Settings>("settings")[0]??structuredClone(DEFAULT_SETTINGS),audit,
    checks:get<HealthCheck>("check"),manifests:get<Manifest>("manifest"),user:{displayName:user.displayName,email:user.email,userId:user.userId},
    capabilities:{runner:false,monitoring:true,providerAuth:false}};
}

async function previousResult(db: D1Database, ownerId: string, requestId: string, requestDigest: string): Promise<unknown|undefined> {
  const previous=await db.prepare("SELECT result, request_digest FROM cc_audit WHERE owner_id = ? AND request_id = ?").bind(ownerId,requestId).first<AuditRow>();
  if (!previous) return undefined;
  if (previous.request_digest!==requestDigest) throw new ControlError("idempotency_conflict","This request ID was already used for a different action. Refresh and try again.",409);
  return JSON.parse(previous.result);
}

function auditStatement(db: D1Database, ownerId: string, request: ControlAction, requestDigest: string, result: unknown, now: string, projectId: string|null, entityId: string, summary: string, conditional = false) {
  const sql=conditional ? "INSERT INTO cc_audit (owner_id,id,request_id,action,project_id,resource_id,summary,result,request_digest,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE changes() = 1" : "INSERT INTO cc_audit (owner_id,id,request_id,action,project_id,resource_id,summary,result,request_digest,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)";
  return db.prepare(sql).bind(ownerId,crypto.randomUUID(),request.requestId,request.action,projectId,entityId,summary,JSON.stringify(result),requestDigest,now);
}

async function saveRecord(db: D1Database, ownerId: string, request: ControlAction, requestDigest: string, kind: string, id: string, projectId: string|null, input: object, expectedRevision: number, summary: string): Promise<unknown> {
  const now=new Date().toISOString();
  const existing=await readRow(db,ownerId,kind,id);
  if ((existing?.revision??0)!==expectedRevision) throw new ControlError("revision_conflict","This record changed in another session. Refresh before saving.",409);
  const next={...input,revision:expectedRevision+1,updatedAt:now};
  const result={ok:true,result:next};
  const mutation=existing
    ? db.prepare("UPDATE cc_records SET body = ?, revision = ?, updated_at = ?, project_id = ? WHERE owner_id = ? AND kind = ? AND id = ? AND revision = ?").bind(JSON.stringify(next),expectedRevision+1,now,projectId,ownerId,kind,id,expectedRevision)
    : db.prepare("INSERT INTO cc_records (owner_id,kind,id,project_id,revision,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)").bind(ownerId,kind,id,projectId,1,JSON.stringify(next),now,now);
  try {
    const results=await db.batch([mutation,auditStatement(db,ownerId,request,requestDigest,result,now,projectId,id,summary,true)]);
    if (results[0].meta.changes!==1 || results[1].meta.changes!==1) throw new ControlError("revision_conflict","This record changed in another session. Refresh before saving.",409);
  } catch (error) {
    const prior=await previousResult(db,ownerId,request.requestId,requestDigest);
    if (prior!==undefined) return prior;
    if (error instanceof ControlError) throw error;
    if (/unique|constraint/i.test(String(error))) throw new ControlError("revision_conflict","A concurrent update was saved. Refresh before trying again.",409);
    throw error;
  }
  return result;
}

async function validateProjectReferences(db:D1Database,ownerId:string,project:Project):Promise<void> {
  for (const [environment,config] of Object.entries(project.configs)) {
    if (!config.connectionId) continue;
    const connection=await connectionById(db,ownerId,config.connectionId);
    if (!connection) throw new ControlError("connection_not_found",`The ${environment} connection profile was not found in your workspace`);
    if ((connection.projectId && connection.projectId!==project.id) || connection.environment!==environment) throw new ControlError("connection_scope_mismatch",`The ${environment} connection profile belongs to a different project or environment`);
  }
}

async function initialize(db:D1Database,user:ChatGPTUser,request:ControlAction,requestDigest:string) {
  const now=new Date().toISOString();
  const entries=[...SEED_PROJECTS.map(x=>({kind:"project",id:x.id,projectId:x.id,body:x})),...SEED_TASKS.map(x=>({kind:"task",id:x.id,projectId:null,body:x})),{kind:"settings",id:"global",projectId:null,body:DEFAULT_SETTINGS}];
  const inserts=entries.map(x=>db.prepare("INSERT INTO cc_records (owner_id,kind,id,project_id,revision,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (owner_id,kind,id) DO NOTHING").bind(user.userId,x.kind,x.id,x.projectId,1,JSON.stringify({...x.body,revision:1,updatedAt:now}),now,now));
  const result={ok:true,result:{initialized:true}};
  try {await db.batch([...inserts,auditStatement(db,user.userId,request,requestDigest,result,now,null,"workspace","Initialized project registry and workspace defaults")]);}
  catch(error){const prior=await previousResult(db,user.userId,request.requestId,requestDigest);if(prior!==undefined)return prior;throw error;}
  return result;
}

async function checkProject(db:D1Database,user:ChatGPTUser,request:Extract<ControlAction,{action:"check_project"}>,requestDigest:string) {
  const project=await projectById(db,user.userId,request.data.projectId);
  const existing=await readRow(db,user.userId,"check",project.id);
  if (existing && Date.now()-Date.parse(existing.updated_at)<10_000) throw new ControlError("check_rate_limited","Please wait 10 seconds before checking this project again",429);
  const now=new Date().toISOString();
  const check:HealthCheck={id:project.id,projectId:project.id,url:project.url,status:"blocked",httpStatus:null,latencyMs:null,checkedAt:now,message:""};
  try {check.url=approvedHealthUrl(project.url,project.configs.production.healthPath||"/");}
  catch(error){if(!(error instanceof ControlError))throw error;check.message=error.message;return saveRecord(db,user.userId,request,requestDigest,"check",project.id,project.id,check,existing?.revision??0,`Availability check unavailable for ${project.name}`);}
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),8_000);const start=Date.now();
  try {
    const response=await fetch(check.url,{method:"GET",redirect:"manual",signal:controller.signal,headers:{"Accept":"text/html, application/json;q=0.8","User-Agent":"SilentBotControlCenter/1.0 availability-check"}});
    check.latencyMs=Date.now()-start;check.httpStatus=response.status;
    check.status=response.status>=200&&response.status<300?"reachable":"attention";
    check.message=response.status>=200&&response.status<300?"HTTPS endpoint responded successfully. This check does not verify application workflows or deployment readiness.":response.status>=300&&response.status<400?"Endpoint returned a redirect. Redirects are not followed; verify the destination in project settings.":response.status===401||response.status===403?"Endpoint responded but requires authorization or denied the request.":`Endpoint returned HTTP ${response.status}. Review the application response and logs.`;
    await response.body?.cancel();
  } catch {check.latencyMs=Date.now()-start;check.status="failed";check.message=controller.signal.aborted?"HTTPS request exceeded the 8-second timeout.":"HTTPS request could not be completed. Check domain, certificate and network availability.";}
  finally {clearTimeout(timeout);}
  return saveRecord(db,user.userId,request,requestDigest,"check",project.id,project.id,check,existing?.revision??0,`Checked HTTPS availability for ${project.name}: ${check.httpStatus??check.status}`);
}

export async function applyAction(db:D1Database,user:ChatGPTUser,request:ControlAction):Promise<unknown> {
  const requestDigest=await digest({action:request.action,data:request.data});
  const previous=await previousResult(db,user.userId,request.requestId,requestDigest);
  if (previous!==undefined) return previous;
  switch(request.action) {
    case "initialize":return initialize(db,user,request,requestDigest);
    case "save_project": {
      const {project,expectedRevision}=request.data;
      await validateProjectReferences(db,user.userId,project);
      const prior=await readRow(db,user.userId,"project",project.id);
      const known=prior ? unpack<Project>(prior) : SEED_PROJECTS.find(p=>p.id===project.id);
      const next={...project,provenance:known?.provenance??"Added by the workspace owner. Operational details have not been independently verified."};
      return saveRecord(db,user.userId,request,requestDigest,"project",project.id,project.id,next,expectedRevision,`Saved settings for ${project.name}`);
    }
    case "save_connection": {
      const {connection,expectedRevision}=request.data;
      if (connection.projectId) await projectById(db,user.userId,connection.projectId);
      const provider=PROVIDERS.find(p=>p.id===connection.provider);
      if(!provider)throw new ControlError("unknown_provider","Select a supported provider profile type");
      if(connection.capabilities.some(c=>!provider.capabilities.includes(c)))throw new ControlError("invalid_capability","Select only capabilities listed for this provider type");
      const next={...connection,category:provider.category,status:"unverified" as const};
      return saveRecord(db,user.userId,request,requestDigest,"connection",connection.id,connection.projectId||null,next,expectedRevision,`Saved ${provider.name} connection profile; authentication remains unverified`);
    }
    case "save_settings": {
      const {settings,expectedRevision}=request.data;
      const next={...settings,auditRequired:true};
      return saveRecord(db,user.userId,request,requestDigest,"settings","global",null,next,expectedRevision,"Saved global workspace preferences; project configurations remain independent");
    }
    case "save_task": {
      const {task,expectedRevision}=request.data;
      if(task.projectId)await projectById(db,user.userId,task.projectId);
      return saveRecord(db,user.userId,request,requestDigest,"task",task.id,task.projectId||null,task,expectedRevision,`Updated roadmap task: ${task.title}`);
    }
    case "save_manifest": {
      const {manifest,expectedRevision}=request.data;
      await projectById(db,user.userId,manifest.projectId);
      let parsed:Record<string,unknown>;
      try {parsed=JSON.parse(manifest.document);} catch {throw new ControlError("invalid_manifest","Manifest must be valid JSON");}
      assertNoSecrets(parsed);
      if(!parsed||Array.isArray(parsed)||typeof parsed!=="object"||parsed.apiVersion!=="silentbot.control/v1"||parsed.kind!=="ApplicationManagementManifest")throw new ControlError("invalid_manifest","Use apiVersion silentbot.control/v1 and kind ApplicationManagementManifest");
      const meta=parsed.metadata as Record<string,unknown>|undefined;
      if(!meta||meta.projectId!==manifest.projectId)throw new ControlError("manifest_scope_mismatch","Manifest metadata.projectId must match the selected project");
      if(!Array.isArray(parsed.resources)||!Array.isArray(parsed.operations)||parsed.resources.length>50||parsed.operations.length>50)throw new ControlError("invalid_manifest","Manifest resources and operations must be arrays of at most 50 declarations");
      const existing=await readRow(db,user.userId,"manifest",manifest.id);
      if(existing&&unpack<Manifest>(existing).projectId!==manifest.projectId)throw new ControlError("manifest_scope_mismatch","A manifest cannot be moved to another project");
      return saveRecord(db,user.userId,request,requestDigest,"manifest",manifest.id,manifest.projectId,{...manifest,document:JSON.stringify(parsed,null,2)},expectedRevision,"Saved application management manifest; operations are declarations only");
    }
    case "create_plan": {
      const d=request.data;const project=await projectById(db,user.userId,d.projectId);
      const snapshot=structuredClone(project.configs[d.environment]);
      const connection=await connectionById(db,user.userId,snapshot.connectionId);
      const blockers=planBlockers(project,d.environment,d.commit,d.artifactDigest,d.rollbackRef,connection);
      const now=new Date().toISOString();
      const plan:Plan={id:crypto.randomUUID(),projectId:project.id,projectName:project.name,environment:d.environment,title:d.title,commit:d.commit,artifactDigest:d.artifactDigest,rollbackRef:d.rollbackRef,notes:d.notes,
        configRevision:project.revision,snapshot,manifestHash:await digest(planManifest(project.id,d.environment,project.revision,snapshot,d.commit,d.artifactDigest,d.rollbackRef,connection)),
        status:blockers.length?"blocked":"draft",blockers,reviewNote:"",reviewedAt:null,createdAt:now,updatedAt:now,revision:0};
      return saveRecord(db,user.userId,request,requestDigest,"plan",plan.id,plan.projectId,plan,0,`Created ${d.environment} deployment plan for ${project.name}; execution is blocked`);
    }
    case "review_plan": {
      const {id,expectedRevision,reviewNote}=request.data;
      const row=await readRow(db,user.userId,"plan",id);if(!row)throw new ControlError("not_found","Deployment plan not found",404);
      const plan=unpack<Plan>(row);
      if(plan.status==="cancelled")throw new ControlError("invalid_transition","An archived plan cannot be reviewed",409);
      const project=await projectById(db,user.userId,plan.projectId);
      if(!await planCurrent(db,user.userId,plan,project))throw new ControlError("stale_plan","Project settings or connection changed. Create a fresh plan before reviewing.",409);
      const next={...plan,status:"reviewed" as const,reviewNote,reviewedAt:new Date().toISOString()};
      return saveRecord(db,user.userId,request,requestDigest,"plan",id,plan.projectId,next,expectedRevision,`Recorded a planning review for ${plan.projectName}; execution blockers remain`);
    }
    case "archive_plan": {
      const {id,expectedRevision}=request.data;
      const row=await readRow(db,user.userId,"plan",id);if(!row)throw new ControlError("not_found","Deployment plan not found",404);
      const plan=unpack<Plan>(row);
      if(plan.status==="cancelled")throw new ControlError("invalid_transition","This plan is already archived",409);
      return saveRecord(db,user.userId,request,requestDigest,"plan",id,plan.projectId,{...plan,status:"cancelled" as const},expectedRevision,`Archived deployment plan for ${plan.projectName}`);
    }
    case "check_project":return checkProject(db,user,request,requestDigest);
    case "execute_plan": {
      const row=await readRow(db,user.userId,"plan",request.data.id);if(!row)throw new ControlError("not_found","Deployment plan not found",404);
      throw new ControlError("runner_unavailable","No authenticated deployment runner is connected. Saving or reviewing a plan does not execute a deployment.",409);
    }
  }
}

export async function handleControl(request:Request,path:string[]):Promise<Response> {
  try {
    const user=await getChatGPTUser();
    if(!user)throw new ControlError("authentication_required","Sign in with ChatGPT to open your Control Center",401);
    if(request.method==="GET"&&path.join("/")==="bootstrap")return controlJson(await bootstrap(database(),user));
    if(request.method==="POST"&&path.join("/")==="action") {
      assertSameOrigin(request);const action=await readAction(request);
      return controlJson(await applyAction(database(),user,action));
    }
    throw new ControlError("not_found","Control Center endpoint not found",404);
  } catch(error) {
    if(error instanceof ControlError)return controlJson({ok:false,error:{code:error.code,message:error.message,...(error.details?{details:error.details}:{})}},error.status);
    // Do not return SQL, connection configuration, stack traces or submitted values.
    console.error("Control Center request failed",error instanceof Error?error.name:"UnknownError");
    return controlJson({ok:false,error:{code:"internal_error",message:"The request could not be confirmed. Refresh the current state before trying again."}},500);
  }
}
