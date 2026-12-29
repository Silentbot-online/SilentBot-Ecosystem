import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

const origin = new URL(process.argv[2]).origin;
const expectedBuild = process.env.EXPECTED_SITE_BUILD;
console.log('Comparing public search transports on', origin);
const name = 'search_public_services';
const debug = process.env.CHROME_DEBUG_ORIGIN ?? 'http://127.0.0.1:19482';
const tab = await (await fetch(new URL('/json/new?about:blank', debug), {method:'PUT'})).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
const messages = [];
let sequence = 0;
socket.onmessage = ({data}) => messages.push(JSON.parse(data));
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

async function receive(description, matches) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const index = messages.findIndex(matches);
    if (index >= 0) return messages.splice(index, 1)[0];
    await delay(50);
  }
  throw new Error('Timed out waiting for ' + description);
}

async function command(method, params = {}) {
  const id = ++sequence;
  socket.send(JSON.stringify({id, method, params}));
  const reply = await receive(method, message => message.id === id);
  assert.ok(!reply.error, JSON.stringify(reply.error));
  return reply.result;
}

async function rpc(method, params) {
  const response = await fetch(new URL('/public/mcp', origin), {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: {'Content-Type':'application/json', Accept:'application/json, text/event-stream'},
    body: JSON.stringify({jsonrpc:'2.0', id:1, method, params}),
  });
  assert.equal(response.status, 200);
  if (expectedBuild) assert.equal(response.headers.get('x-site-build'), expectedBuild, 'HTTP deployment changed');
  return response.json();
}

try {
  await command('WebMCP.enable');
  if (expectedBuild) await command('Network.enable');
  const {frameId} = await command('Page.navigate', {url:origin});
  if (expectedBuild) {
    const documentResponse = await receive('production document response', message =>
      message.method === 'Network.responseReceived' && message.params.type === 'Document' &&
      message.params.frameId === frameId && new URL(message.params.response.url).origin === origin);
    const header = Object.entries(documentResponse.params.response.headers)
      .find(([key]) => key.toLowerCase() === 'x-site-build');
    assert.equal(header?.[1], expectedBuild, 'Chrome loaded a different deployment');
    console.log('Chrome verified hosted build', expectedBuild);
  }
  const added = await receive('page-load directory search registration', message =>
    message.method === 'WebMCP.toolsAdded' && message.params.tools.some(tool => tool.name === name));
  const {frameTree} = await command('Page.getFrameTree');
  assert.equal(new URL(frameTree.frame.url).origin, origin, 'Browser must stay on the tested build');
  const browserTool = added.params.tools.find(tool => tool.name === name);
  const listing = await rpc('tools/list', {});
  const httpTool = listing.result.tools.find(tool => tool.name === name);
  assert.ok(httpTool, 'HTTP tools/list must advertise search_public_services');
  assert.deepEqual(httpTool.inputSchema, browserTool.inputSchema);

  for (const [label, input, expectedTitles] of [
    ['matching filters', {keyword:'rollback', category:'support'}, ['Production release guide']],
    ['empty results', {keyword:'no-such-service-7fe541', category:'support'}, []],
    ['unknown category', {category:'no-such-category'}, null],
    ['incorrect keyword type', {keyword:123}, null],
    ['unexpected filter', {unexpected:'field'}, null],
  ]) {
    const http = await rpc('tools/call', {name, arguments:input});
    const {invocationId} = await command('WebMCP.invokeTool', {frameId, toolId:browserTool.toolId, input});
    const {params:browser} = await receive(label, message =>
      message.method === 'WebMCP.toolResponded' && message.params.invocationId === invocationId);
    if (expectedTitles === null) {
      assert.equal(http.error?.code, -32602, label);
      assert.equal(browser.status, 'Error', label);
    } else {
      assert.equal(browser.status, 'Completed', label);
      const payload = typeof browser.output === 'string' ? JSON.parse(browser.output) : browser.output;
      const results = JSON.parse(payload.content[0].text);
      assert.deepEqual(JSON.parse(http.result.content[0].text), results, label);
      assert.equal(results.total, expectedTitles.length, label);
      assert.deepEqual(results.services.map(service => service.title), expectedTitles, label);
    }
    console.log('PASS', label);
  }
} catch (error) {
  if (error.message !== 'Timed out waiting for page-load directory search registration') throw error;
  console.error(error.message);
  process.exitCode = 75;
} finally {
  socket.close();
  await fetch(new URL('/json/close/' + tab.id, debug));
}
