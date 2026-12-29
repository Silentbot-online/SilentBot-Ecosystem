// Entry point for the Sites tool runner. Pass its tools object, the saved version
// ID, and the two local checkout paths. Returns the GitHub result of this publish.
module.exports = async function publish({tools, versionId, mirror, hosted}) {
  const project = {project_id:'appgprj_6b1724aa8e488191b1ca6149cef26d91'};
  const args = {...project, version_id:versionId};
  const unwrap = result => {
    if (result.isError || !result.structuredContent) throw new Error('Sites operation failed');
    return result.structuredContent;
  };
  const site = unwrap(await tools.mcp__codex_apps__sites_get_site(project));
  if (site.current_live_url?.replace(/\/$/, '') !== 'https://ecosystem.silentbot.online') throw new Error('Unexpected Site');
  const version = unwrap(await tools.mcp__codex_apps__sites_get_site_version(args));
  let deployment = unwrap(await tools.mcp__codex_apps__sites_deploy_site_version(args));
  const deadline = Date.now() + 10 * 60_000;
  while (['pending','publishing','building'].includes(deployment.status) && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 3000));
    deployment = unwrap(await tools.mcp__codex_apps__sites_get_deployment_status({...project,deployment_id:deployment.id}));
  }
  if (deployment.status !== 'succeeded' || deployment.version_id !== version.id) {
    throw new Error('Site v' + version.version_number + ' deployment ' + deployment.id + ': ' + deployment.status);
  }
  const published = unwrap(await tools.mcp__codex_apps__sites_get_site_version(args));
  const quoted = value => "'" + value.replaceAll("'", "''") + "'";
  const receipt = quoted(JSON.stringify({version:published,deployment}));
  let result = await tools.exec_command({workdir:mirror,
    cmd:receipt + ' | node scripts/report-site-deployment.mjs ' + quoted(hosted), yield_time_ms:1000});
  let output = result.output;
  while (result.session_id != null && result.exit_code == null) {
    result = await tools.write_stdin({session_id:result.session_id,chars:'',yield_time_ms:10000});
    output += result.output;
  }
  if (result.exit_code !== 0) throw new Error('Published Site v' + version.version_number + '; parity verification failed. ' + output);
  return {site_version:version.version_number, version_id:version.id, deployment_id:deployment.id, result:output.trim()};
};
