import { z } from "zod";
import type { Connection, Environment, Plan, Project, ProjectConfig } from "./control-model";

export class ControlError extends Error {
  code: string; status: number; details?: unknown;
  constructor(code: string, message: string, status = 400, details?: unknown) { super(message); this.code=code; this.status=status; this.details=details; }
}

const text = (max: number) => z.string().max(max).regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f]*$/, "Control characters are not allowed");
export const identifier = z.string().min(1).max(96).regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const revision = z.number().int().min(0).max(1_000_000_000);
const environment = z.enum(["development", "staging", "production"]);
const optionalUrl = text(2048).refine(v => { if (!v) return true; try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password && !u.hash; } catch { return false; } }, "Use an HTTPS URL without credentials or fragments");
const secretReference = text(300).refine(v => !v || /^(?:[A-Z][A-Z0-9_]{2,127}|(?:env|vault|secret|op|aws-sm|azure-kv):\/\/[a-zA-Z0-9_.:/-]+)$/.test(v), "Use a secret reference, such as env://GITHUB_TOKEN or vault://project/key; never paste a credential");
const repository = text(500).refine(v => !v || /^[\w.-]+\/[\w.-]+$/.test(v) || (() => { try {const u = new URL(v);return u.protocol === "https:" && !u.username && !u.password && !u.search && !u.hash;} catch{return false;} })(), "Use owner/repository or an HTTPS repository URL without credentials");
const config = z.object({
  repository, branch: text(200), runtime: text(100), installCommand: text(1000), buildCommand: text(1000),
  outputDirectory: text(500), target: text(500), documentRoot: text(500),
  healthPath: text(500).refine(v => v.startsWith("/") && !v.startsWith("//") && !v.includes("\\"), "Health path must be same-origin"),
  connectionId: z.union([identifier, z.literal("")]), databaseEngine: text(100), databaseName: text(200), databaseHost: text(300),
  secretRefs: z.array(secretReference).max(100), environmentKeys: z.array(z.string().max(128).regex(/^[A-Za-z_][A-Za-z0-9_]*$/)).max(100),
  approvalRequired: z.boolean(), backupRequired: z.boolean(), retentionDays: z.number().int().min(1).max(3650),
}).strict();

export const projectSchema = z.object({
  id: identifier, name: text(100).min(1), category: text(100), group: z.enum(["Silent Bot", "Bangali", "Other"]),
  description: text(2000), url: optionalUrl, aliases: z.array(optionalUrl).max(20), icon: text(60), color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  lifecycle: z.enum(["active", "planned", "discovery", "archived"]), favorite: z.boolean(), notes: text(8000),
  configs: z.object({development: config, staging: config, production: config}).strict(), revision, updatedAt: text(50), provenance: text(1000),
}).strict();

export const connectionSchema = z.object({
  id: identifier, name: text(100).min(1), provider: text(60).min(1), category: text(100), projectId: z.union([identifier, z.literal("")]),
  environment, endpoint: optionalUrl, accountLabel: text(100), credentialRef: secretReference,
  capabilities: z.array(text(100)).max(30), notes: text(4000), status: z.enum(["configured", "unverified"]), revision, updatedAt: text(50),
}).strict();

export const settingsSchema = z.object({
  organization: text(100).min(1), timezone: text(100).refine(v => {try {new Intl.DateTimeFormat("en",{timeZone:v}); return true;} catch{return false;}}, "Unknown timezone"),
  defaultEnvironment: environment, approvalRequired: z.boolean(), backupRequired: z.boolean(), auditRequired: z.boolean(),
  retentionDays: z.number().int().min(1).max(3650), notificationEmail: z.union([z.string().email().max(254), z.literal("")]),
  compactMode: z.boolean(), revision, updatedAt: text(50),
}).strict();

export const taskSchema = z.object({
  id: identifier, title: text(200).min(1), description: text(4000), phase: text(100), projectId: z.union([identifier, z.literal("")]),
  priority: z.enum(["high","medium","low"]), status: z.enum(["backlog","in_progress","done"]), revision, updatedAt: text(50),
}).strict();
export const manifestSchema = z.object({ id: identifier, projectId: identifier, document: text(32000), revision, updatedAt: text(50) }).strict();

export const actionSchema = z.discriminatedUnion("action", [
  z.object({action:z.literal("initialize"),data:z.object({}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("save_project"),data:z.object({project:projectSchema,expectedRevision:revision}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("save_connection"),data:z.object({connection:connectionSchema,expectedRevision:revision}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("save_settings"),data:z.object({settings:settingsSchema,expectedRevision:revision}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("save_task"),data:z.object({task:taskSchema,expectedRevision:revision}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("save_manifest"),data:z.object({manifest:manifestSchema,expectedRevision:revision}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("create_plan"),data:z.object({projectId:identifier,environment,title:text(200).min(1),commit:text(64),artifactDigest:text(80),rollbackRef:text(500),notes:text(4000)}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("review_plan"),data:z.object({id:identifier,expectedRevision:revision,reviewNote:text(4000)}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("archive_plan"),data:z.object({id:identifier,expectedRevision:revision}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("check_project"),data:z.object({projectId:identifier}).strict(),requestId:identifier}).strict(),
  z.object({action:z.literal("execute_plan"),data:z.object({id:identifier,expectedRevision:revision}).strict(),requestId:identifier}).strict(),
]);
export type ControlAction = z.infer<typeof actionSchema>;

/** Metadata-only inputs are never a substitute for an encrypted credential store. */
export function assertNoSecrets(value: unknown, depth = 0): void {
  if (depth > 24) throw new ControlError("invalid_input", "Configuration is nested too deeply");
  if (typeof value === "string") {
    const patterns = [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i, /\b(?:ghp_|gho_|ghu_|ghs_|github_pat_)[A-Za-z0-9_]{15,}/, /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/, /\bAKIA[A-Z0-9]{16}\b/, /\bBearer\s+[A-Za-z0-9._~+\/-]{12,}/i, /(?:password|api[_-]?key|access[_-]?token|secret)\s*[=:]\s*["']?(?!\/\/|\{\{|\$\{|env:|vault:)[A-Za-z0-9+/_.!@#$%^&*()-]{8,}/i];
    if (patterns.some(p => p.test(value))) throw new ControlError("secret_not_allowed", "This form stores configuration metadata only. Remove credentials and use secret references instead.");
    if (/https?:\/\/[^\s/]+:[^\s/]+@/i.test(value)) throw new ControlError("secret_not_allowed", "URLs must not contain usernames or passwords");
  } else if (Array.isArray(value)) {
    if (value.length > 200) throw new ControlError("invalid_input", "Too many entries");
    for (const child of value) assertNoSecrets(child, depth + 1);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (["__proto__","prototype","constructor"].includes(key)) throw new ControlError("invalid_input", "Invalid property name");
      if (/^(?:password|passwd|accessToken|refreshToken|apiKey|api_key|privateKey|clientSecret|authorization)$/i.test(key)) throw new ControlError("secret_not_allowed", "Raw credential fields are not supported; use secret references");
      assertNoSecrets(child, depth + 1);
    }
  }
}

export function validateAction(value: unknown): ControlAction {
  assertNoSecrets(value);
  const parsed = actionSchema.safeParse(value);
  if (!parsed.success) throw new ControlError("invalid_input", parsed.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).slice(0,5).join("; "));
  return parsed.data;
}

export function approvedHealthUrl(projectUrl: string, healthPath = "/"): string {
  let parsed: URL;
  try {parsed = new URL(projectUrl);} catch {throw new ControlError("monitoring_not_available", "Add an HTTPS project URL before checking availability");}
  const hostname = parsed.hostname.toLowerCase();
  const roots = ["silentbot.online", "silentbotai.com", "bangalienterprise.com"];
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || (parsed.port && parsed.port !== "443") || parsed.hash || parsed.search || !roots.some(root => hostname === root || hostname.endsWith(`.${root}`))) {
    throw new ControlError("monitoring_not_available", "Availability checks are limited to the registered Silent Bot and Bangali HTTPS domains without credentials or query strings");
  }
  if (!healthPath.startsWith("/") || healthPath.startsWith("//") || healthPath.includes("\\") || healthPath.includes("?") || healthPath.includes("#")) throw new ControlError("invalid_input", "Health path must stay on the project's HTTPS origin without parameters");
  const result = new URL(healthPath, parsed.origin);
  if (result.origin !== parsed.origin) throw new ControlError("invalid_input", "Health path must use the project origin");
  return result.href;
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("Origin");
  const own = new URL(request.url).origin;
  if (!origin || origin === "null" || origin !== own) throw new ControlError("origin_rejected", "This action must be submitted from the Control Center", 403);
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") throw new ControlError("origin_rejected", "Cross-site actions are not accepted", 403);
}

export async function readAction(request: Request): Promise<ControlAction> {
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) throw new ControlError("invalid_content_type", "Send a JSON request", 415);
  const max = 65_536;
  const declared = request.headers.get("Content-Length");
  if (declared && Number(declared) > max) throw new ControlError("payload_too_large", "Request exceeds 64 KB", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new ControlError("invalid_input", "A request body is required");
  let bytes = 0;
  const parts: Uint8Array[] = [];
  while (true) {
    const {done,value} = await reader.read(); if (done) break;
    bytes += value.byteLength;
    if (bytes > max) {await reader.cancel(); throw new ControlError("payload_too_large", "Request exceeds 64 KB", 413);}
    parts.push(value);
  }
  const body = new Uint8Array(bytes); let pos = 0;
  for (const part of parts) {body.set(part,pos);pos += part.byteLength;}
  let decoded: unknown;
  try {decoded=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(body));} catch {throw new ControlError("invalid_json", "Request must contain valid JSON");}
  return validateAction(decoded);
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") return `{${Object.keys(value).sort().map(k=>`${JSON.stringify(k)}:${canonicalJson((value as Record<string,unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

export async function digest(value: unknown): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson(value)));
  return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,"0")).join("");
}

export function planManifest(projectId: string, environment: Environment, configRevision: number, snapshot: ProjectConfig, commit: string, artifactDigest: string, rollbackRef: string, connection?: Connection) {
  return {projectId,environment,configRevision,snapshot,commit,artifactDigest,rollbackRef,
    connection: connection ? {id:connection.id,revision:connection.revision,provider:connection.provider,projectId:connection.projectId,environment:connection.environment,endpoint:connection.endpoint,credentialRef:connection.credentialRef,capabilities:connection.capabilities,status:connection.status} : null};
}

export function planBlockers(project: Project, environment: Environment, commit: string, artifactDigest: string, rollbackRef: string, connection?: Connection): string[] {
  const c = project.configs[environment]; const blockers: string[] = [];
  if (project.lifecycle === "archived") blockers.push("Project is archived.");
  if (!c.repository) blockers.push("Repository is not configured for this environment.");
  if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i.test(commit)) blockers.push("Pin a full 40- or 64-character commit SHA.");
  if (!/^(?:sha256:)?[a-f0-9]{64}$/i.test(artifactDigest)) blockers.push("Record the SHA-256 digest of the built artifact.");
  if (!c.runtime) blockers.push("Application runtime is not configured.");
  if (!c.target) blockers.push("Deployment target is not configured.");
  if (!rollbackRef) blockers.push("Record a verified rollback or backup reference.");
  if (!connection) blockers.push("Bind a connection profile to this project and environment.");
  else if (connection.environment !== environment || (connection.projectId && connection.projectId !== project.id)) blockers.push("Connection profile does not match this project and environment.");
  else blockers.push("Provider authentication and actual permissions have not been verified.");
  blockers.push("Build, test and backup evidence have not been supplied by a trusted runner.");
  blockers.push("No deployment runner is connected. Execution is unavailable.");
  return blockers;
}

export function planIsCurrent(plan: Plan, project: Project): boolean {
  return plan.projectId === project.id && plan.configRevision === project.revision && canonicalJson(plan.snapshot) === canonicalJson(project.configs[plan.environment]);
}
