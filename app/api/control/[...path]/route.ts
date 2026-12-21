import { handleControl } from "@/lib/control-server";

export const dynamic = "force-dynamic";
type Context = {params:Promise<{path:string[]}>};

export async function GET(request:Request,context:Context) {
  const {path}=await context.params;return handleControl(request,path);
}
export async function POST(request:Request,context:Context) {
  const {path}=await context.params;return handleControl(request,path);
}
