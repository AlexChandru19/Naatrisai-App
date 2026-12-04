import { SITE_HOST } from "@/lib/site";

export const runtime = "nodejs";

/** Cloudflare Workers (free) build: the native HarfBuzz/Resvg renderer cannot run within the free CPU/size limits,
 *  so /og degrades to the static brand card. */
export async function GET(req: Request) {
  void SITE_HOST;
  return Response.redirect(new URL("/og.png", req.url), 302);
}
