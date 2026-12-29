import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

// The publisher (or reconciliation watcher) supplies the two Sites API receipts.
const project = 'appgprj_6b1724aa8e488191b1ca6149cef26d91';
const repo = 'Silentbot-online/SilentBot-Ecosystem';
const checkout = process.argv[2];
assert.ok(checkout, 'Pass the path to the authoritative Sites checkout');
let input = '';
for await (const chunk of process.stdin) input += chunk;
const {version, deployment} = JSON.parse(input);
assert.equal(version.project_id, project);
assert.equal(deployment.project_id, project);
assert.equal(deployment.type, 'publish');
assert.equal(deployment.status, 'succeeded');
assert.equal(deployment.version_id, version.id);
assert.equal(deployment.id, version.deployment_id);
assert.match(deployment.id, /^appgdep_[a-f0-9]+$/);
assert.ok(Number.isSafeInteger(version.version_number) && version.version_number > 0);
const source = version.source.commit_sha;
assert.match(source, /^[a-f0-9]{40}$/);
const git = (args, options = {}) => execFileSync('git', args, {encoding:'utf8', ...options});
const marker = 'lib/site-build.json';
const hasMarker = git(['-C', checkout, 'ls-tree', '--name-only', source, '--', marker]).trim() === marker;
const build = hasMarker ? JSON.parse(git(['-C', checkout, 'show', source + ':' + marker])).build : 'legacy';
assert.ok(build === 'legacy' || /^[a-f0-9-]{36}$/.test(build));
const title = 'Site v' + version.version_number + ' · ' + deployment.id;
const credential = process.env.GH_TOKEN || git(['credential','fill'], {
  input:'protocol=https\nhost=github.com\npath=' + repo + '.git\n\n',
  env:{...process.env, GIT_TERMINAL_PROMPT:'0'},
}).match(/^password=(.+)$/m)?.[1].trim();
assert.ok(credential, 'GitHub authentication required');

async function api(path, body) {
  const response = await fetch('https://api.github.com/repos/' + repo + '/' + path, {
    method:body ? 'POST' : 'GET', redirect:'error', signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer ' + credential, Accept:'application/vnd.github+json', 'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error('GitHub ' + path.split('?')[0] + ' returned ' + response.status);
  return response.status === 204 ? null : response.json();
}

async function findRun() {
  for (let page = 1; ; page++) {
    const {workflow_runs:runs} = await api('actions/workflows/hosted-deployment-parity.yml/runs?event=repository_dispatch&per_page=100&page=' + page);
    const match = runs.find(run => run.display_title === title);
    if (match || runs.length < 100) return match;
  }
}

let run = await findRun();
if (process.argv.includes('--if-new') && run) {
  console.log(title, run.conclusion ?? run.status, run.html_url);
} else {
  if (!run) await api('dispatches', {
    event_type:'hosted-site-published',
    client_payload:{version:version.version_number, version_id:version.id, deployment:deployment.id, source, build},
  });
  const deadline = Date.now() + 12 * 60_000;
  while (run?.status !== 'completed' && Date.now() < deadline) {
    await delay(5000);
    run = run ? await api('actions/runs/' + run.id) : await findRun();
  }
  console.log(title, run?.conclusion ?? 'unverified', run?.html_url ?? '');
  if (run?.conclusion !== 'success') process.exitCode = 1;
}
