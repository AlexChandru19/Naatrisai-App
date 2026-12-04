import { getCloudflareContext } from "@opennextjs/cloudflare";
import { runTask } from "@/lib/tasks";
import { netLog } from "@/lib/store";

export const dynamic = "force-dynamic";
/** Cron-only: the Worker entry calls this through its own service binding to refresh one data snapshot. */
export async function POST(req: Request) {
  let secret = "";
  try { secret = String((getCloudflareContext().env as unknown as Record<string, string>).TASK_SECRET ?? ""); } catch {}
  if (!secret || req.headers.get("x-nt-secret") !== secret) return new Response("Not found", { status: 404 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const log = netLog(); log.length = 0;
  try { const r = await runTask(id); return Response.json({ id, ...r, net: [...new Set(log)].slice(0, 5) }); } catch (e) { return Response.json({ id, ok: false, note: String(e).slice(0, 200) }, { status: 500 }); }
}
