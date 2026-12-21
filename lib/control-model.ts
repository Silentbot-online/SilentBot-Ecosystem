export const APP_VERSION = '1.0.0';
export const SPEC_VERSION = '1.3.0';
export type Environment = 'development' | 'staging' | 'production';
export const ENVIRONMENTS: Environment[] = ['development', 'staging', 'production'];
export type ProjectConfig = {
  repository: string; branch: string; runtime: string; installCommand: string;
  buildCommand: string; outputDirectory: string; target: string; documentRoot: string;
  healthPath: string; connectionId: string; databaseEngine: string; databaseName: string;
  databaseHost: string; secretRefs: string[]; environmentKeys: string[];
  approvalRequired: boolean; backupRequired: boolean; retentionDays: number;
};
export type Project = {
  id: string; name: string; category: string; group: 'Silent Bot' | 'Bangali' | 'Other';
  description: string; url: string; aliases: string[]; icon: string; color: string;
  lifecycle: 'active' | 'planned' | 'discovery' | 'archived'; favorite: boolean;
  notes: string; configs: Record<Environment, ProjectConfig>; revision: number;
  updatedAt: string; provenance: string;
};
export type Connection = {
  id: string; name: string; provider: string; category: string; projectId: string;
  environment: Environment; endpoint: string; accountLabel: string;
  credentialRef: string; capabilities: string[]; notes: string;
  status: 'configured' | 'unverified'; revision: number; updatedAt: string;
};
export type Plan = {
  id: string; projectId: string; projectName: string; environment: Environment;
  title: string; commit: string; artifactDigest: string; rollbackRef: string;
  notes: string; configRevision: number; manifestHash: string; snapshot: ProjectConfig;
  status: 'draft' | 'blocked' | 'reviewed' | 'stale' | 'cancelled';
  blockers: string[]; reviewNote: string; reviewedAt: string | null;
  createdAt: string; updatedAt: string; revision: number;
};
export type Task = {
  id: string; title: string; description: string; phase: string; projectId: string;
  priority: 'high' | 'medium' | 'low'; status: 'backlog' | 'in_progress' | 'done';
  revision: number; updatedAt: string;
};
export type Settings = {
  organization: string; timezone: string; defaultEnvironment: Environment;
  approvalRequired: boolean; backupRequired: boolean; auditRequired: boolean;
  retentionDays: number; notificationEmail: string; compactMode: boolean;
  revision: number; updatedAt: string;
};
export type HealthCheck = {
  id: string; projectId: string; url: string; status: 'reachable' | 'attention' | 'failed' | 'blocked';
  httpStatus: number | null; latencyMs: number | null; checkedAt: string; message: string;
};
export type AuditEvent = {
  id: string; action: string; projectId: string | null; entityId: string;
  actor: string; summary: string; createdAt: string; requestId: string;
};
export type Manifest = { id: string; projectId: string; document: string; revision: number; updatedAt: string };
export type Bootstrap = {
  projects: Project[]; connections: Connection[]; plans: Plan[]; roadmap: Task[];
  settings: Settings; audit: AuditEvent[]; checks: HealthCheck[]; manifests: Manifest[];
  user: { displayName: string; email: string; userId: string };
  capabilities: { runner: boolean; monitoring: boolean; providerAuth: boolean };
};
export const emptyConfig = (): ProjectConfig => ({
  repository: '', branch: 'main', runtime: '', installCommand: '', buildCommand: '',
  outputDirectory: '', target: '', documentRoot: '', healthPath: '/', connectionId: '',
  databaseEngine: '', databaseName: '', databaseHost: '', secretRefs: [], environmentKeys: [],
  approvalRequired: true, backupRequired: true, retentionDays: 30,
});
export const DEFAULT_SETTINGS: Settings = {
  organization: 'Silent Bot ecosystem', timezone: 'Asia/Dhaka', defaultEnvironment: 'staging',
  approvalRequired: true, backupRequired: true, auditRequired: true, retentionDays: 30,
  notificationEmail: '', compactMode: false, revision: 0, updatedAt: '',
};
const seeds = [
  ['silent-bot','Silent Bot','Corporate website','Silent Bot','https://silentbot.online/','Globe','#9b8afb','Main website of the Silent Bot ecosystem.'],
  ['silentbot-ai','SilentBot AI','AI platform','Silent Bot','https://silentbotai.com/','Sparkles','#a989ff','AI platform; kept separate from the corporate website.'],
  ['silent-browser','Silent Browser','Browser & desktop','Silent Bot','https://silentbrowser.silentbot.online/','Globe2','#58c7e8','Browser product, website and release distribution.'],
  ['silent-chatbox','Silent ChatBox','Communication','Silent Bot','https://silentchatbox.silentbot.online/','MessagesSquare','#71c8a8','ChatBox project. Technical inventory awaiting verification.'],
  ['silent-multiprofile','Silent MultiProfile','Profile management','Silent Bot','https://multiprofile.silentbot.online/','Layers3','#e5ae6b','Multi-profile application.'],
  ['silent-cli','Silent CLI','Developer tools','Silent Bot','https://silentcli.silentbot.online/','Terminal','#b5bdd0','Command-line project.'],
  ['silent-vpn','Silent VPN','Network security','Silent Bot','https://silentvpn.silentbot.online/','Shield','#64b6ee','VPN project.'],
  ['silent-antivirus','Silent Antivirus','Endpoint security','Silent Bot','https://antivirus.silentbot.online/','ShieldCheck','#ed8d92','Antivirus application and product website.'],
  ['silent-mailbox','Silent MailBox','Email','Silent Bot','https://mail.silentbot.online/','Mail','#e6b567','MailBox application.'],
  ['silent-workspace','Silent Workspace','Productivity','Silent Bot','https://workspace.silentbot.online/','PanelsTopLeft','#b1a4f6','Workspace application.'],
  ['silent-crm','Silent CRM','Customer management','Silent Bot','https://crm.silentbot.online/','Contact','#e99bba','Customer relationship management project.'],
  ['sms-agent','SMS Agent','Automation','Silent Bot','https://smsagent.silentbot.online/','Smartphone','#89c6a0','SMS application and website.'],
  ['cracking','Cracking','Awaiting classification','Silent Bot','https://cracking.silentbot.online/','Code2','#9ca7b8','Project name and purpose await confirmation.'],
  ['bangali-enterprise','Bangali Enterprise','Business management','Bangali','https://bangalienterprise.com/','Building2','#d4aa73','Bangali Enterprise business website.'],
  ['bangali-business','Bangali Business','Business application','Bangali','https://app.bangalienterprise.com/','BriefcaseBusiness','#b9c97b','Business operations application.'],
  ['bangali-bazzer','Bangali Bazzer','Marketplace','Bangali','','ShoppingBag','#db9f79','Planned marketplace. Domain not supplied.'],
  ['jiliasia-09','JILIASIA 09','Website design','Other','','Palette','#b396df','Visual website project. Domain not supplied.'],
  ['zero2hero','Zero2hero','Website project','Other','','Zap','#d1c56b','Independent website project. Domain not supplied.'],
];
export const SEED_PROJECTS: Project[] = seeds.map(([id,name,category,group,url,icon,color,description]) => ({
  id,name,category,group: group as Project['group'],url,icon,color,description,
  aliases: id==='silentbot-ai' ? ['https://silentbot.online/SilentBot-AI/','https://silentbot.online/silent-bot'] : id==='silent-browser' ? ['https://browser.silentbot.online/'] : [],
  lifecycle: id==='bangali-bazzer' ? 'planned' : 'discovery', favorite: ['silent-browser','silentbot-ai','silent-antivirus','bangali-enterprise'].includes(id),
  notes: '', configs: { development: emptyConfig(), staging: emptyConfig(), production: emptyConfig() },
  revision: 0, updatedAt: '', provenance: 'Registered project inventory from your conversation. Operational status and infrastructure are unverified.',
}));
export const SEED_TASKS: Task[] = [
  ['connect-repositories','Connect project repositories','Bind each project to its repository and confirm the production branch.','Connections','high'],
  ['verify-hosting','Verify hosting and deployment targets','Confirm hosting plans, document roots and environment boundaries for each project.','Connections','high'],
  ['inventory-databases','Map databases and backups','Record engines and safe secret references; verify a restore before migrations.','Connections','high'],
  ['configure-runner','Connect a deployment runner','Use a scoped CI runner with signed job callbacks, immutable artifacts and project permissions.','Automation','high'],
  ['staging-release','Validate the first staging release','Build from a pinned commit and collect actual build, test, backup and health evidence.','Automation','high'],
  ['production-release','Promote a verified release','Approve the exact artifact and target, execute deployment and verify health.','Release','high'],
  ['scheduled-observability','Enable ongoing monitoring','Add scheduled checks, certificate monitoring and a verified alert channel.','Reliability','medium'],
  ['multi-tenant-access','Introduce team roles','Add workspace membership and granular project roles before expanding access.','Scale','medium'],
  ['dynamic-admin-runtime','Connect application manifests','Bind declared app resources and operations to independently authorized adapters.','Scale','medium'],
].map(([id,title,description,phase,priority])=>({id,title,description,phase,priority:priority as Task['priority'],projectId:'',status:'backlog',revision:0,updatedAt:''}));
export const PROVIDERS = [
  {id:'github',name:'GitHub',category:'Source control',icon:'Github',description:'Repositories, branches and CI workflows',capabilities:['repository:read','workflow:dispatch','release:read']},
  {id:'hostinger',name:'Hostinger',category:'Hosting',icon:'Server',description:'Web hosting, domains and VPS resources',capabilities:['website:read','deployment:write','dns:read']},
  {id:'easypanel',name:'Easypanel',category:'Containers',icon:'Container',description:'Self-hosted applications and container services',capabilities:['application:read','deployment:write','logs:read']},
  {id:'cloudflare',name:'Cloudflare',category:'DNS & edge',icon:'Cloud',description:'DNS records, edge services and certificates',capabilities:['dns:read','dns:write','analytics:read']},
  {id:'database',name:'Database',category:'Data',icon:'Database',description:'MySQL, PostgreSQL and managed database bindings',capabilities:['health:read','backup:read']},
  {id:'ssh',name:'SSH / SFTP',category:'Servers',icon:'Terminal',description:'Scoped deployment targets and remote workers',capabilities:['target:read','deployment:write']},
  {id:'ai',name:'AI & MCP',category:'AI services',icon:'Sparkles',description:'Model endpoints, MCP servers and agent services',capabilities:['models:read','inference:invoke']},
  {id:'storage',name:'Object storage',category:'Storage',icon:'HardDrive',description:'Artifacts, snapshots and object storage',capabilities:['object:read','object:write']},
  {id:'mail',name:'Email provider',category:'Communication',icon:'Mail',description:'Transactional email and delivery providers',capabilities:['delivery:read','notification:send']},
  {id:'custom',name:'Custom connector',category:'Custom',icon:'Blocks',description:'A connection profile for an additional provider',capabilities:['custom:read']},
];
export function projectReadiness(p: Project) {
  const c=p.configs.production;
  const checks=[!!c.repository,!!c.runtime,!!c.target,!!c.connectionId,!!c.documentRoot,!!c.buildCommand];
  return Math.round(checks.filter(Boolean).length/checks.length*100);
}
export function makeManifest(p: Project, environment: Environment = 'staging') {
  return JSON.stringify({apiVersion:'silentbot.control/v1',kind:'ApplicationManagementManifest',metadata:{projectId:p.id,name:p.name,environment,configRevision:p.revision},source:{repository:p.configs[environment].repository,branch:p.configs[environment].branch},deployment:{runtime:p.configs[environment].runtime,target:p.configs[environment].target,buildCommand:p.configs[environment].buildCommand,outputDirectory:p.configs[environment].outputDirectory},policy:{approvalRequired:p.configs[environment].approvalRequired,backupRequired:p.configs[environment].backupRequired},secretReferences:p.configs[environment].secretRefs,resources:[],operations:[]},null,2);
}
