// Run inside a Sites-enabled cloud task. The adapter calls authenticated cloud
// connectors. No filesystem, user profile, shell, or desktop helper is used.
module.exports = async function cloudPublish({call, versionId, source, build, count = 1, resumeId}) {
  const project = 'appgprj_6b1724aa8e488191b1ca6149cef26d91';
  const repository = 'Silentbot-online/SilentBot-Ecosystem';
  const branch = 'site-publish-receipts';
  const versionArgs = {project_id:project, version_id:versionId};
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const requireValue = (ok, message) => { if (!ok) throw new Error(message); };
  requireValue(count === 1 || count === 2, 'Choose one or two publishes');
  requireValue(/^[a-f0-9]{40}$/.test(source) && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(build), 'Invalid source or build');
  const site = await call('sites_get_site', {project_id:project});
  requireValue(site.current_live_url?.replace(/\/$/,'') === 'https://ecosystem.silentbot.online', 'Unexpected live origin');
  const version = await call('sites_get_site_version', versionArgs);
  requireValue(version.project_id === project && version.id === versionId && version.source?.commit_sha === source, 'Saved version/source mismatch');
  const number = version.version_number;
  async function persist(stage, id, status) {
    const path = 'publish-receipts/' + stage + '/' + id + '.json';
    const content = JSON.stringify({project, version:number, version_id:versionId, source, build, deployment:id, status}, null, 2) + '\n';
    for (let attempt = 1; ; attempt++) {
      try {
        await call('github_create_file', {repository_full_name:repository, branch, path, content,
          message:'Site v' + number + ' · ' + id + ' · ' + stage});
        return;
      } catch (err) {
        // A retry may race another writer or follow a lost acknowledgement.
        let existing;
        try { existing = await call('github_fetch_file',{repository_full_name:repository,ref:branch,path}); } catch {}
        if (existing) {
          requireValue(existing.content === content, 'Conflicting receipt: ' + path);
          return;
        }
        if (attempt === 3) throw new Error('Could not persist ' + path + ': ' + err.message);
        await sleep(1000 * attempt);
      }
    }
  }
  async function confirm(id) {
    const deadline = Date.now() + 10 * 60_000;
    while (Date.now() < deadline) {
      const d = await call('sites_get_deployment_status', {project_id:project, deployment_id:id});
      requireValue(d.id === id && d.version_id === versionId && d.project_id === project && d.type === 'publish', 'Deployment receipt mismatch');
      if (d.status === 'succeeded') return;
      requireValue(['pending','building','publishing'].includes(d.status), 'Deployment ' + id + ': ' + d.status);
      await sleep(1500);
    }
    throw new Error('Resume verification for ' + id + '; publication status timed out');
  }
  const ids = [];
  for (let n = 0; n < (resumeId ? 1 : count); n++) {
    // Never retry publish on an ambiguous response. Resume by the captured ID.
    const d = resumeId ? await call('sites_get_deployment_status',{project_id:project,deployment_id:resumeId}) :
      await call('sites_deploy_site_version',versionArgs);
    requireValue(d.project_id === project && d.version_id === versionId && d.type === 'publish' &&
      /^appgdep_[a-f0-9]+$/.test(d.id) && !ids.includes(d.id), 'Invalid or duplicate publish receipt');
    ids.push(d.id);
    await persist('submitted', d.id, 'submitted');
    await confirm(d.id);
    await persist('succeeded', d.id, 'succeeded');
    // The cloud parity report runs independently while the next publish starts.
  }
  return {version:number, deployments:ids};
};
