import { publicMcp } from './public-mcp';
import handler from "vinext/server/fetch-handler";
import { publicDoc,prefersMarkdown } from "../lib/public-discovery";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    const url=new URL(request.url);
    const publicPage=['/','/about','/services'].includes(url.pathname)&&(request.method==='GET'||request.method==='HEAD');
    const markdown=publicPage&&prefersMarkdown(request.headers.get('Accept'))?publicDoc(url.pathname,url.searchParams):null;
    const discovery = publicMcp(request, url.pathname);
    const response = discovery ? await discovery : markdown!==null ? new Response(request.method==='HEAD'?null:markdown,{headers:{'Content-Type':'text/markdown; charset=utf-8','Cache-Control':'private, no-store','Content-Signal':'search=yes, ai-train=no'}}) : await runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
    const secured = new Response(response.body, response);
    secured.headers.set("X-Content-Type-Options", "nosniff");
    secured.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    secured.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    if(publicPage){
      if (url.pathname === '/') {
        secured.headers.append('Link', '</.well-known/mcp/server-card.json>; rel="describedby"; type="application/json"');
        secured.headers.append('Link', '</>; rel="alternate"; type="text/markdown"');
      }
      const vary=(secured.headers.get('Vary')??'').split(',').map(s=>s.trim()).filter(Boolean);
      if(!vary.some(x=>x.toLowerCase()==='accept'||x==='*')) vary.push('Accept');
      secured.headers.set('Vary',vary.join(', '));
      secured.headers.set('Content-Signal','search=yes, ai-train=no');
    }
    if (secured.headers.get("Content-Type")?.includes("text/html")) {
      secured.headers.set("Cache-Control", "private, no-store");
      secured.headers.set("Content-Security-Policy", "base-uri 'self'; object-src 'none'; form-action 'self'");
    }
    return secured;
  },
};

export default worker;
