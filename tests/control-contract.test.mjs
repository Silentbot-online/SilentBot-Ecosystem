/**
 * Run with Node 24 (uses its in-memory SQLite and module import hooks):
 *   node --experimental-strip-types --test tests/control-contract.test.mjs
 * Tests import the real validation and registry modules. No provider is called.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import {
  ControlError, assertNoSecrets, assertSameOrigin, approvedHealthUrl,
  canonicalJson, digest, readAction, validateAction, planBlockers, planIsCurrent,
  planManifest,
} from '../lib/control-validation.ts';
import {
  SEED_PROJECTS, DEFAULT_SETTINGS, emptyConfig, makeManifest,
} from '../lib/control-model.ts';

const clone = (value) => structuredClone(value);
const project = () => clone(SEED_PROJECTS.find(p => p.id === 'silent-browser'));
const action = (name, data) => ({ action: name, data, requestId: 'test-request-001' });
const expectControlError = (code, status) => (error) => {
  assert.ok(error instanceof ControlError);
  assert.equal(error.code, code);
  if (status !== undefined) assert.equal(error.status, status);
  return true;
};
const connection = () => ({
  id: 'github-browser', name: 'Browser repository profile', provider: 'github',
  category: 'Source control', projectId: 'silent-browser', environment: 'staging',
  endpoint: 'https://api.github.com/', accountLabel: 'Silent Bot',
  credentialRef: 'env://BROWSER_GITHUB_TOKEN', capabilities: ['repository:read'],
  notes: '', status: 'unverified', revision: 0, updatedAt: '',
});
const post = (body, headers = {}) => new Request('https://control.example/api/control/actions', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

// Only platform identity/env imports are stubbed. The server implementation,
// SQL queries, migrations, validation, hashes and state transitions are real.
const platformEnv = {DB: undefined};
globalThis[Symbol.for('silentbot.test.env')] = platformEnv;
globalThis[Symbol.for('silentbot.test.user')] = null;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'cloudflare:workers') return {
      url: 'data:text/javascript,' + encodeURIComponent('export const env = globalThis[Symbol.for("silentbot.test.env")];'),
      shortCircuit: true,
    };
    if (specifier === '@/app/chatgpt-auth') return {
      url: 'data:text/javascript,' + encodeURIComponent('export async function getChatGPTUser() { return globalThis[Symbol.for("silentbot.test.user")]; }'),
      shortCircuit: true,
    };
    if (context.parentURL?.endsWith('/lib/control-server.ts') && /^\.\/control-(model|validation)$/.test(specifier)) {
      return nextResolve(new URL(specifier + '.ts', context.parentURL).href, context);
    }
    return nextResolve(specifier, context);
  },
});
const { applyAction, bootstrap, handleControl } = await import('../lib/control-server.ts');
hooks.deregister();

class SqliteStatement {
  constructor(database, sql, values = []) { this.database = database; this.sql = sql; this.values = values; }
  bind(...values) { return new SqliteStatement(this.database, this.sql, values); }
  async first(column) {
    const row = this.database.sqlite.prepare(this.sql).get(...this.values);
    return row ? (column ? row[column] : row) : null;
  }
  async all() { return {success: true, results: this.database.sqlite.prepare(this.sql).all(...this.values), meta: {}}; }
  execute() {
    const result = this.database.sqlite.prepare(this.sql).run(...this.values);
    return {success: true, results: [], meta: {changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid)}};
  }
  async run() { return this.execute(); }
}

class SqliteD1 {
  constructor() {
    this.sqlite = new DatabaseSync(':memory:');
    const directory = new URL('../drizzle/', import.meta.url);
    for (const filename of readdirSync(directory).filter(name => name.endsWith('.sql')).sort()) {
      this.sqlite.exec(readFileSync(new URL(filename, directory), 'utf8'));
    }
  }
  prepare(sql) { return new SqliteStatement(this, sql); }
  async batch(statements) {
    this.sqlite.exec('BEGIN TRANSACTION');
    try {
      const results = statements.map(statement => statement.execute());
      this.sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  count(table, ownerId) { return Number(this.sqlite.prepare(`SELECT count(*) AS n FROM ${table} WHERE owner_id = ?`).get(ownerId).n); }
  close() { this.sqlite.close(); }
}
const userA = {userId: 'user-a', displayName: 'Owner A', email: 'a@example.test', fullName: null};
const userB = {userId: 'user-b', displayName: 'Owner B', email: 'b@example.test', fullName: null};
let sequence = 0;
const serverAction = (name, data, requestId) => validateAction({...action(name, data), requestId: requestId ?? `server-request-${++sequence}`});
const persistProject = (db, user, p, expectedRevision = p.revision, requestId) => applyAction(db, user, serverAction('save_project', {project: p, expectedRevision}, requestId));
const persistConnection = (db, user, c, expectedRevision = c.revision, requestId) => applyAction(db, user, serverAction('save_connection', {connection: c, expectedRevision}, requestId));
const createPlan = (db, user, projectId = 'silent-browser', requestId) => applyAction(db, user, serverAction('create_plan', {
  projectId, environment: 'staging', title: 'Staging candidate', commit: 'a'.repeat(40),
  artifactDigest: 'b'.repeat(64), rollbackRef: 'previous-release-reference', notes: '',
}, requestId));

test('registry preserves all 18 independent products and corrected official names', () => {
  assert.equal(SEED_PROJECTS.length, 18);
  assert.equal(new Set(SEED_PROJECTS.map(p => p.id)).size, 18);
  assert.equal(SEED_PROJECTS.find(p => p.id === 'silent-bot').name, 'Silent Bot');
  assert.equal(SEED_PROJECTS.find(p => p.id === 'silentbot-ai').name, 'SilentBot AI');
  assert.equal(SEED_PROJECTS.find(p => p.id === 'silent-workspace').name, 'Silent Workspace');
  for (const item of SEED_PROJECTS) {
    assert.notStrictEqual(item.configs.production, item.configs.staging);
    assert.notStrictEqual(item.configs.staging, item.configs.development);
  }
  const first = emptyConfig(); const second = emptyConfig();
  first.secretRefs.push('env://ONE_PROJECT_ONLY');
  assert.deepEqual(second.secretRefs, []);
  assert.equal(SEED_PROJECTS.find(p => p.id === 'cracking').category, 'Awaiting classification');
});

test('a complete valid project round-trips without merging environments or accepting ownership fields', () => {
  const p = project();
  p.configs.staging.target = 'staging-target';
  p.configs.production.target = 'production-target';
  const parsed = validateAction(action('save_project', {project: p, expectedRevision: 0}));
  assert.equal(parsed.data.project.configs.staging.target, 'staging-target');
  assert.equal(parsed.data.project.configs.production.target, 'production-target');
  assert.throws(() => validateAction(action('save_project', {
    project: {...p, ownerId: 'another-user'}, expectedRevision: 0,
  })), expectControlError('invalid_input'));
});

test('mutations require an exact non-null same origin and reject contradictory fetch metadata', () => {
  assert.doesNotThrow(() => assertSameOrigin(post({}, {
    Origin: 'https://control.example', 'Sec-Fetch-Site': 'same-origin',
  })));
  for (const origin of ['', 'null', 'https://evil.example', 'http://control.example', 'https://control.example.evil.test']) {
    const headers = origin ? {Origin: origin} : {};
    assert.throws(() => assertSameOrigin(post({}, headers)), expectControlError('origin_rejected', 403));
  }
  assert.throws(() => assertSameOrigin(post({}, {
    Origin: 'https://control.example', 'Sec-Fetch-Site': 'cross-site',
  })), expectControlError('origin_rejected', 403));
});

test('request parsing accepts bounded JSON and rejects invalid media type, syntax and oversized bodies', async () => {
  const valid = action('initialize', {});
  assert.deepEqual(await readAction(post(valid)), valid);
  await assert.rejects(readAction(post(valid, {'Content-Type': 'text/plain'})), expectControlError('invalid_content_type', 415));
  await assert.rejects(readAction(post('{')), expectControlError('invalid_json'));
  await assert.rejects(readAction(post(valid, {'Content-Length': '65537'})), expectControlError('payload_too_large', 413));
  // No Content-Length header: the server must count streamed bytes itself.
  await assert.rejects(readAction(post('x'.repeat(65537))), expectControlError('payload_too_large', 413));
  // Byte count, not UTF-16 character count: Bengali letters take multiple UTF-8 bytes.
  await assert.rejects(readAction(post('অ'.repeat(23000))), expectControlError('payload_too_large', 413));
});

test('raw credential fields and recognizable credentials are rejected before persistence', () => {
  const syntheticInputs = [
    {nested: {password: 'synthetic-password'}},
    {apiKey: 'synthetic-key'},
    {note: 'ghp_' + 'x'.repeat(30)},
    {note: 'github_pat_' + 'x'.repeat(30)},
    {note: 'Bearer ' + 'a'.repeat(30)},
    {note: '-----BEGIN PRIVATE KEY-----\nsynthetic\n-----END PRIVATE KEY-----'},
    {url: 'https://user:synthetic-pass@example.com'},
    {note: 'password=synthetic-password'},
  ];
  for (const value of syntheticInputs) {
    assert.throws(() => assertNoSecrets(value), expectControlError('secret_not_allowed'));
  }
  assert.doesNotThrow(() => assertNoSecrets({secretRefs: ['env://BROWSER_GITHUB_TOKEN', 'vault://silent-browser/database']}));
  const c = connection(); c.credentialRef = 'unstructured-raw-password';
  assert.throws(() => validateAction(action('save_connection', {connection: c, expectedRevision: 0})), expectControlError('invalid_input'));
});

test('saved connection profiles cannot claim verified connectivity or use an invented environment', () => {
  assert.equal(validateAction(action('save_connection', {connection: connection(), expectedRevision: 0})).data.connection.status, 'unverified');
  for (const status of ['connected', 'verified', 'healthy', 'succeeded']) {
    assert.throws(() => validateAction(action('save_connection', {
      connection: {...connection(), status}, expectedRevision: 0,
    })), expectControlError('invalid_input'));
  }
  assert.throws(() => validateAction(action('save_connection', {
    connection: {...connection(), environment: 'all'}, expectedRevision: 0,
  })), expectControlError('invalid_input'));
});

test('clients cannot fabricate deployment status, approval actor, execution evidence, or arbitrary actions', () => {
  const data = {
    projectId: 'silent-browser', environment: 'staging', title: 'Candidate release',
    commit: 'a'.repeat(40), artifactDigest: 'b'.repeat(64), rollbackRef: 'release-v0.9', notes: '',
  };
  assert.equal(validateAction(action('create_plan', data)).action, 'create_plan');
  for (const extra of [{status: 'succeeded'}, {approvedBy: 'owner'}, {testsPassed: true}, {buildLog: 'passed'}]) {
    assert.throws(() => validateAction(action('create_plan', {...data, ...extra})), expectControlError('invalid_input'));
  }
  assert.throws(() => validateAction(action('mark_deployed', {id: 'plan-1'})), expectControlError('invalid_input'));
  assert.throws(() => validateAction(action('execute_plan', {id: 'plan-1', expectedRevision: 1, bypassApproval: true})), expectControlError('invalid_input'));
});

test('health checks accept only registered HTTPS roots and reject private addresses, credentials and lookalikes', () => {
  assert.equal(approvedHealthUrl('https://silentbrowser.silentbot.online/', '/health'), 'https://silentbrowser.silentbot.online/health');
  assert.equal(approvedHealthUrl('https://silentbotai.com/', '/'), 'https://silentbotai.com/');
  assert.equal(approvedHealthUrl('https://app.bangalienterprise.com/', '/health'), 'https://app.bangalienterprise.com/health');
  const bad = [
    'http://silentbot.online/', 'https://127.0.0.1/', 'https://localhost/',
    'https://[::1]/', 'https://169.254.169.254/latest/meta-data/',
    'https://silentbot.online.evil.test/', 'https://evil-silentbot.online/',
    'https://silentbot.online:8443/', 'https://user:pass@silentbot.online/',
    'https://silentbot.online/?secret=value', 'https://silentbot.online/#fragment',
    'file:///etc/passwd', 'javascript:alert(1)', '',
  ];
  for (const url of bad) assert.throws(() => approvedHealthUrl(url), expectControlError('monitoring_not_available'));
});

test('health paths cannot change origin or introduce credential-bearing query parameters', () => {
  for (const path of ['//evil.test/', '/\\evil.test/', '\\evil.test', 'https://evil.test/', '/health?token=synthetic', '/health#section']) {
    assert.throws(() => approvedHealthUrl('https://silentbot.online/', path), expectControlError('invalid_input'));
  }
});

test('hostile structural keys, deep structures and unbounded lists are rejected', () => {
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    assert.throws(() => assertNoSecrets(JSON.parse(`{"${key}":{"admin":true}}`)), expectControlError('invalid_input'));
  }
  let nested = {value: 'safe'};
  for (let i = 0; i < 26; i++) nested = {nested};
  assert.throws(() => assertNoSecrets(nested), expectControlError('invalid_input'));
  assert.throws(() => assertNoSecrets(Array.from({length: 201}, () => 'x')), expectControlError('invalid_input'));
});

test('manifest digests are stable for key order and change for operational inputs', async () => {
  const baseline = {projectId: 'silent-browser', environment: 'staging', revision: 1, commit: 'a'.repeat(40), target: 'staging'};
  const reordered = {target: 'staging', commit: 'a'.repeat(40), revision: 1, environment: 'staging', projectId: 'silent-browser'};
  assert.equal(canonicalJson(baseline), canonicalJson(reordered));
  assert.equal(await digest(baseline), await digest(reordered));
  const baselineDigest = await digest(baseline);
  assert.match(baselineDigest, /^[a-f0-9]{64}$/);
  for (const changed of [
    {...baseline, environment: 'production'}, {...baseline, revision: 2},
    {...baseline, commit: 'b'.repeat(40)}, {...baseline, target: 'production'},
    {...baseline, projectId: 'silent-mailbox'},
  ]) assert.notEqual(await digest(changed), baselineDigest);
  const p = project(); p.configs.staging.secretRefs = ['env://DATABASE_URL'];
  const manifest = JSON.parse(makeManifest(p, 'staging'));
  assert.deepEqual(manifest.secretReferences, ['env://DATABASE_URL']);
  assert.equal(manifest.metadata.projectId, p.id);
  assert.equal(manifest.metadata.environment, 'staging');
});

test('settings require real timezones, bounded retention and nonnegative concurrency revisions', () => {
  const valid = action('save_settings', {settings: clone(DEFAULT_SETTINGS), expectedRevision: 0});
  assert.equal(validateAction(valid).data.settings.timezone, 'Asia/Dhaka');
  for (const change of [{timezone: 'not-a-timezone'}, {retentionDays: 0}, {retentionDays: 4000}, {revision: -1}]) {
    assert.throws(() => validateAction(action('save_settings', {
      settings: {...clone(DEFAULT_SETTINGS), ...change}, expectedRevision: 0,
    })), expectControlError('invalid_input'));
  }
  assert.throws(() => validateAction(action('save_settings', {
    settings: clone(DEFAULT_SETTINGS), expectedRevision: -1,
  })), expectControlError('invalid_input'));
});

test('API rejects missing platform identity even when the request supplies identity-looking headers', async (t) => {
  const db = new SqliteD1(); platformEnv.DB = db;
  globalThis[Symbol.for('silentbot.test.user')] = null;
  t.after(() => { db.close(); platformEnv.DB = undefined; });
  const get = await handleControl(new Request('https://control.example/api/control/bootstrap'), ['bootstrap']);
  assert.equal(get.status, 401);
  const mutation = post(action('initialize', {}), {
    Origin: 'https://control.example',
    'oai-authenticated-user-id': 'forged-owner',
    'oai-authenticated-user-email': 'forged@example.test',
  });
  const denied = await handleControl(mutation, ['action']);
  assert.equal(denied.status, 401);
  assert.equal((await denied.json()).error.code, 'authentication_required');
  assert.match(denied.headers.get('Cache-Control'), /no-store/);
  assert.equal(db.count('cc_records', 'forged-owner'), 0);
  assert.equal(db.count('cc_audit', 'forged-owner'), 0);
});

test('actual server queries isolate saved project settings, plans, connections and audit history by owner', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const p = project(); p.notes = 'Owner A private project note';
  await persistProject(db, userA, p);
  await persistConnection(db, userA, connection());
  const created = await createPlan(db, userA);
  const viewB = await bootstrap(db, userB);
  assert.equal(viewB.projects.find(item => item.id === p.id).notes, '');
  assert.deepEqual(viewB.plans, []);
  assert.deepEqual(viewB.connections, []);
  assert.deepEqual(viewB.audit, []);
  await assert.rejects(applyAction(db, userB, serverAction('review_plan', {
    id: created.result.id, expectedRevision: created.result.revision, reviewNote: 'Cross-user attempt',
  })), expectControlError('not_found', 404));
  const foreignBinding = project(); foreignBinding.configs.staging.connectionId = connection().id;
  await assert.rejects(persistProject(db, userB, foreignBinding), expectControlError('connection_not_found'));
  assert.equal(db.count('cc_records', userB.userId), 0);
  assert.equal(db.count('cc_audit', userB.userId), 0);
});

test('concurrent updates preserve one winner and append only its audit event', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const first = await persistProject(db, userA, project());
  const left = {...clone(first.result), notes: 'Left session update'};
  const right = {...clone(first.result), notes: 'Right session update'};
  const results = await Promise.allSettled([
    persistProject(db, userA, left, 1), persistProject(db, userA, right, 1),
  ]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const rejected = results.find(r => r.status === 'rejected');
  assert.equal(rejected.reason.code, 'revision_conflict');
  assert.equal(rejected.reason.status, 409);
  const current = (await bootstrap(db, userA)).projects.find(p => p.id === 'silent-browser');
  assert.equal(current.revision, 2);
  assert.ok(['Left session update', 'Right session update'].includes(current.notes));
  assert.equal(db.count('cc_audit', userA.userId), 2);
});

test('same-request retries produce one mutation and conflicting key reuse never changes data', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const p = project(); p.notes = 'Original request payload';
  const requestId = 'idempotent-save-001';
  const responses = await Promise.all([
    persistProject(db, userA, p, 0, requestId), persistProject(db, userA, p, 0, requestId),
  ]);
  assert.deepEqual(responses[0], responses[1]);
  assert.equal(responses[0].result.revision, 1);
  assert.equal(db.count('cc_records', userA.userId), 1);
  assert.equal(db.count('cc_audit', userA.userId), 1);
  await assert.rejects(persistProject(db, userA, {...p, notes: 'Different request payload'}, 0, requestId), expectControlError('idempotency_conflict', 409));
  assert.equal((await bootstrap(db, userA)).projects.find(item => item.id === p.id).notes, 'Original request payload');
});

test('connection capabilities and project/environment bindings are enforced by the actual server', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const c = connection(); c.status = 'configured';
  const saved = await persistConnection(db, userA, c);
  assert.equal(saved.result.status, 'unverified');
  const browser = project(); browser.configs.production.connectionId = c.id;
  await assert.rejects(persistProject(db, userA, browser), expectControlError('connection_scope_mismatch'));
  const other = clone(SEED_PROJECTS.find(p => p.id === 'silent-mailbox'));
  other.configs.staging.connectionId = c.id;
  await assert.rejects(persistProject(db, userA, other), expectControlError('connection_scope_mismatch'));
  await assert.rejects(persistConnection(db, userA, {...saved.result, capabilities: ['arbitrary:admin']}), expectControlError('invalid_capability'));
  assert.equal(db.count('cc_audit', userA.userId), 1);
});

test('complete metadata and a recorded review never substitute for trusted build evidence or a runner', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const savedConnection = await persistConnection(db, userA, connection());
  const p = project();
  Object.assign(p.configs.staging, {
    repository: 'SilentBotOnline/Silent-Browser', runtime: 'PHP', target: 'staging',
    connectionId: savedConnection.result.id, buildCommand: 'documented-build-command',
    documentRoot: '/example/staging',
  });
  const savedProject = await persistProject(db, userA, p);
  const blockers = planBlockers(savedProject.result, 'staging', 'a'.repeat(40), 'b'.repeat(64), 'backup-ref', savedConnection.result);
  assert.ok(blockers.some(value => /trusted runner/i.test(value)));
  assert.ok(blockers.some(value => /No deployment runner/i.test(value)));
  const created = await createPlan(db, userA);
  assert.equal(created.result.status, 'blocked');
  const review = await applyAction(db, userA, serverAction('review_plan', {
    id: created.result.id, expectedRevision: created.result.revision, reviewNote: 'Configuration reviewed; external evidence still required.',
  }));
  assert.equal(review.result.status, 'reviewed');
  assert.deepEqual(review.result.blockers, created.result.blockers);
  const auditsBeforeExecute = db.count('cc_audit', userA.userId);
  await assert.rejects(applyAction(db, userA, serverAction('execute_plan', {
    id: review.result.id, expectedRevision: review.result.revision,
  })), expectControlError('runner_unavailable', 409));
  const view = await bootstrap(db, userA);
  assert.equal(view.capabilities.runner, false);
  assert.equal(view.plans[0].status, 'reviewed');
  assert.equal(db.count('cc_audit', userA.userId), auditsBeforeExecute);
});

test('plan review becomes stale after a project revision and cannot be reused', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const savedProject = await persistProject(db, userA, project());
  const created = await createPlan(db, userA);
  assert.equal(planIsCurrent(created.result, savedProject.result), true);
  const changedProject = clone(savedProject.result);
  changedProject.configs.staging.target = 'new-staging-target';
  const changed = await persistProject(db, userA, changedProject);
  assert.equal(planIsCurrent(created.result, changed.result), false);
  const view = await bootstrap(db, userA);
  assert.equal(view.plans[0].status, 'stale');
  await assert.rejects(applyAction(db, userA, serverAction('review_plan', {
    id: created.result.id, expectedRevision: created.result.revision, reviewNote: 'Old review attempt',
  })), expectControlError('stale_plan', 409));
});

test('changing a bound connection invalidates the plan even when its project revision is unchanged', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const savedConnection = await persistConnection(db, userA, connection());
  const p = project(); p.configs.staging.connectionId = savedConnection.result.id;
  const savedProject = await persistProject(db, userA, p);
  const created = await createPlan(db, userA);
  const changedConnection = {...savedConnection.result, endpoint: 'https://github.com/'};
  await persistConnection(db, userA, changedConnection);
  const view = await bootstrap(db, userA);
  assert.equal(view.projects.find(item => item.id === p.id).revision, savedProject.result.revision);
  assert.equal(view.plans[0].status, 'stale');
  await assert.rejects(applyAction(db, userA, serverAction('review_plan', {
    id: created.result.id, expectedRevision: created.result.revision, reviewNote: 'Old connection review attempt',
  })), expectControlError('stale_plan', 409));
  const oldDigest = await digest(planManifest(p.id, 'staging', savedProject.result.revision, p.configs.staging, 'a'.repeat(40), 'b'.repeat(64), 'backup-ref', savedConnection.result));
  const newDigest = await digest(planManifest(p.id, 'staging', savedProject.result.revision, p.configs.staging, 'a'.repeat(40), 'b'.repeat(64), 'backup-ref', changedConnection));
  assert.notEqual(oldDigest, newDigest);
});

test('archived plans cannot be reviewed or archived again', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const created = await createPlan(db, userA);
  const archived = await applyAction(db, userA, serverAction('archive_plan', {
    id: created.result.id, expectedRevision: created.result.revision,
  }));
  assert.equal(archived.result.status, 'cancelled');
  await assert.rejects(applyAction(db, userA, serverAction('review_plan', {
    id: archived.result.id, expectedRevision: archived.result.revision, reviewNote: 'Reopen',
  })), expectControlError('invalid_transition', 409));
  await assert.rejects(applyAction(db, userA, serverAction('archive_plan', {
    id: archived.result.id, expectedRevision: archived.result.revision,
  })), expectControlError('invalid_transition', 409));
});

test('manifest project binding is immutable and declarations never execute', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const p = project();
  const manifest = {id: 'manifest-browser', projectId: p.id, document: makeManifest(p), revision: 0, updatedAt: ''};
  const saved = await applyAction(db, userA, serverAction('save_manifest', {manifest, expectedRevision: 0}));
  const foreignDocument = JSON.parse(manifest.document); foreignDocument.metadata.projectId = 'silent-mailbox';
  await assert.rejects(applyAction(db, userA, serverAction('save_manifest', {
    manifest: {...saved.result, projectId: 'silent-mailbox', document: JSON.stringify(foreignDocument)},
    expectedRevision: saved.result.revision,
  })), expectControlError('manifest_scope_mismatch'));
  const credentialDocument = JSON.parse(manifest.document); credentialDocument.resources = [{password: 'synthetic-password'}];
  await assert.rejects(applyAction(db, userA, serverAction('save_manifest', {
    manifest: {...saved.result, document: JSON.stringify(credentialDocument)}, expectedRevision: saved.result.revision,
  })), expectControlError('secret_not_allowed'));
  assert.equal(db.count('cc_audit', userA.userId), 1);
});

test('actual availability checks stop at redirects and record observed response instead of deployment success', async (t) => {
  const db = new SqliteD1(); t.after(() => db.close());
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({url, options});
    return new Response(null, {status: 302, headers: {Location: 'http://169.254.169.254/latest/meta-data/'}});
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const checked = await applyAction(db, userA, serverAction('check_project', {projectId: 'silent-browser'}));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.redirect, 'manual');
  assert.equal(checked.result.httpStatus, 302);
  assert.equal(checked.result.status, 'attention');
  assert.match(checked.result.message, /Redirects are not followed/);
  const blocked = await applyAction(db, userA, serverAction('check_project', {projectId: 'zero2hero'}));
  assert.equal(blocked.result.status, 'blocked');
  assert.equal(calls.length, 1);
});
