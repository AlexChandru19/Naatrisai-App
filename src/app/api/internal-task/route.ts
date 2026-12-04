import { getCloudflareContext } from "@opennextjs/cloudflare";
import { runTask } from "@/lib/tasks";

export const dynamic = "force-dynamic";
/** Cron-only: the Worker entry calls this through its own service binding to refresh one data snapshot. */
export async function POST(req: Request) {
  let secret = "";
  try { secret = String((getCloudflareContext().env as unknown as Record<string, string>).TASK_SECRET ?? ""); } catch {}
  if (!secret || req.headers.get("x-nt-secret") !== secret) return new Response("Not found", { status: 404 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  try { return Response.json({ id, ...(await runTask(id)) }); } catch (e) { return Response.json({ id, ok: false, note: String(e).slice(0, 200) }, { status: 500 }); }
}
