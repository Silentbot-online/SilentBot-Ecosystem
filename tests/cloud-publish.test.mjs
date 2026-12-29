import assert from 'node:assert/strict';
import test from 'node:test';
import publish from '../scripts/cloud-site-publish.cjs';

test('two cloud publishes keep separate IDs even when the saved version lists a stale attempt', async () => {
  const project_id = 'appgprj_6b1724aa8e488191b1ca6149cef26d91';
  const options = {versionId:project_id + '~appgver_ab', source:'a'.repeat(40), build:'12345678-1234-1234-1234-123456789abc', count:2};
  const trace = [];
  let sequence = 0;
  const call = async (method, args) => {
    const receipt = {project_id, version_id:options.versionId, type:'publish'};
    switch (method) {
      case 'sites_get_site': return {current_live_url:'https://ecosystem.silentbot.online/'};
      case 'sites_get_site_version': return {id:options.versionId,project_id,source:{commit_sha:options.source},version_number:16,deployment_id:'old'};
      case 'sites_deploy_site_version': return {...receipt,status:'pending',id:'appgdep_' + ++sequence};
      case 'sites_get_deployment_status': return {...receipt,status:'succeeded',id:args.deployment_id};
      case 'github_create_file': trace.push(args.path); return {commit_sha:'test'};
      default: throw new Error(method);
    }
  };
  const result = await publish({...options,call});
  assert.deepEqual(result.deployments,['appgdep_1','appgdep_2']);
  assert.deepEqual(trace, [
    'publish-receipts/submitted/appgdep_1.json','publish-receipts/succeeded/appgdep_1.json',
    'publish-receipts/submitted/appgdep_2.json','publish-receipts/succeeded/appgdep_2.json',
  ]);
  await assert.rejects(publish({...options,call,source:'b'.repeat(40)}), /source mismatch/);
  assert.equal(sequence,2);
});
