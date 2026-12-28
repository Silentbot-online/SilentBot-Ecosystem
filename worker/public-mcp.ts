import { SITE, publicDoc } from '../lib/public-discovery';

import { directorySearch, searchPublicServices } from '../lib/directory-search';

// Only static public documents are available here. No bindings, session or remote fetch.
const endpoint = '/public/mcp';
const cardPath = '/.well-known/mcp/server-card.json';
const schemaPath = '/.well-known/mcp/server-card.schema.json';
const serverInfo = {
  name: 'online.silentbot.ecosystem/public',
  title: 'SilentBot Ecosystem Public Guide',
  version: '1.0.0',
};
const description = 'Read public information, support links and service guides for SilentBot Ecosystem.';
const legacyVersion = '2025-11-25';
const currentVersion = '2026-07-28';
const supportedVersions = [currentVersion, legacyVersion];
const capabilities = { tools: {} };
const guide = {
  name: 'get_public_guide',
  title: 'Read a SilentBot Ecosystem guide',
  description,
  inputSchema: {
    type: 'object',
    properties: { page: { type: 'string', enum: ['overview','about','services'], default: 'overview' } },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

const tools = [guide, directorySearch];

const card = {
  $schema: SITE + schemaPath, version: '1.0', protocolVersion: legacyVersion,
  serverInfo, name: serverInfo.name, description, documentationUrl: SITE + '/about',
  endpoint: SITE + endpoint, transport: { type: 'streamable-http', endpoint },
  capabilities, tools,
};

// The original proposal's example schema URL is unavailable. Publish the local profile.
const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema', $id: SITE + schemaPath,
  title: 'SilentBot Ecosystem MCP Server Card (SEP-1649 profile)', type: 'object',
  required: ['version','protocolVersion','serverInfo','transport','capabilities','name','endpoint'],
  properties: {
    version: { const: '1.0' }, protocolVersion: { type: 'string' },
    name: { type: 'string', minLength: 1 }, endpoint: { type: 'string', format: 'uri' },
    serverInfo: { type: 'object', required: ['name','version'] },
    transport: { type: 'object', required: ['type','endpoint'] },
    capabilities: { type: 'object', required: ['tools'] },
  },
};

const cardType = 'application/mcp-server-card+json';
const currentCardPath = '/public/mcp/server-card';
const discovery = new Map<string, [string, unknown]>([
  [cardPath, ['application/json', card]],
  [schemaPath, ['application/schema+json', schema]],
  ['/.well-known/ai-catalog.json', ['application/ai-catalog+json', {
    specVersion: '1.0',
    entries: [{ identifier: 'urn:air:ecosystem.silentbot.online:mcp:public', type: cardType, url: SITE + currentCardPath }],
  }]],
  [currentCardPath, [cardType, {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    ...serverInfo, description,
    remotes: [{ type: 'streamable-http', url: SITE + endpoint, supportedProtocolVersions: supportedVersions }],
  }]],
]);

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const limit = 32768;
async function readBody(request: Request) {
  if (Number(request.headers.get('Content-Length')) > limit) throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const buffer = new Uint8Array(limit);
  let used = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (used + value.byteLength > limit) {
      void reader.cancel();
      throw new RangeError();
    }
    buffer.set(value, used);
    used += value.byteLength;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, used))) as unknown;
}

async function rpc(request: Request) {
  const origin = request.headers.get('Origin');
  if (origin !== null && origin !== SITE && origin !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return new Response(null, { status: 415 });

  let id: string | number | null = null;
  const reply = (body: object, status = 200) => Response.json({ jsonrpc: '2.0', id, ...body },
    { status, headers: { 'Cache-Control': 'no-store' } });
  const error = (code: number, message: string, status = 200, data?: object) =>
    reply({ error: { code, message, data } }, status);
  let msg: unknown;
  try { msg = await readBody(request); }
  catch (err) {
    return err instanceof RangeError ? new Response(null, { status: 413 }) : error(-32700, 'Parse error', 400);
  }
  if (!isObject(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string')
    return error(-32600, 'Invalid request', 400);
  if (!('id' in msg)) return new Response(null, { status: 202 });
  if (typeof msg.id !== 'string' && (typeof msg.id !== 'number' || !Number.isSafeInteger(msg.id)))
    return error(-32600, 'Invalid request ID', 400);
  id = msg.id;
  const params = msg.params === undefined ? {} : msg.params;
  if (!isObject(params)) return error(-32602, 'Expected an object for params');
  const version = request.headers.get('MCP-Protocol-Version');
  const metaVersion = isObject(params._meta) ? params._meta['io.modelcontextprotocol/protocolVersion'] : undefined;
  if (version && !supportedVersions.includes(version))
    return error(-32022, 'Unsupported protocol version', 400, { supported: supportedVersions, requested: version });
  if (version === currentVersion || metaVersion !== undefined) {
    if (version !== metaVersion || request.headers.get('Mcp-Method') !== msg.method ||
        (msg.method === 'tools/call' && request.headers.get('Mcp-Name') !== params.name))
      return error(-32020, 'MCP headers do not match the request', 400);
  }
  switch (msg.method) {
    case 'server/discover':
      return reply({ result: { serverInfo, supportedVersions, capabilities } });
    case 'initialize':
      return reply({ result: { protocolVersion: legacyVersion, serverInfo, capabilities } });
    case 'ping':
      return reply({ result: {} });
    case 'tools/list':
      return reply({ result: { tools } });
    case 'tools/call': {
      const args = params.arguments === undefined ? {} : params.arguments;
      if (params.name === directorySearch.name) {
        try {
          return reply({ result: searchPublicServices(args, new URL(request.url).origin) });
        } catch (err) {
          return error(-32602, err instanceof Error ? err.message : 'Invalid search filters');
        }
      }
      if (params.name !== guide.name) return error(-32602, 'Unknown tool');
      if (!isObject(args) || Object.keys(args).some(key => key !== 'page'))
        return error(-32602, 'Expected only an optional page name');
      const page = args.page === undefined ? 'overview' : args.page;
      const path = page === 'overview' ? '/' : page === 'about' ? '/about' : page === 'services' ? '/services' : null;
      if (!path) return error(-32602, 'Choose overview, about or services');
      const text = publicDoc(path, new URLSearchParams());
      return reply({ result: { content: [{ type: 'text', text }] } });
    }
    default:
      return error(-32601, 'Method not found');
  }
}

export function publicMcp(request: Request, path: string) {
  // Sites handles sign-in on /mcp. The card links to the public guide only.
  if (path === endpoint || path === '/mcp') return rpc(request);
  const document = discovery.get(path);
  if (!document) return null;
  const headers = {
    'Content-Type': document[0], 'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'public, max-age=300',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD, OPTIONS' } });
  return new Response(request.method === 'GET' ? JSON.stringify(document[1]) : null, { headers });
}
