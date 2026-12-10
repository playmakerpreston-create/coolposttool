// Hands out the Posts / Reels tool only to a paying account on its one allowed device.
import { json, access } from "./_lib.js";
import { TOOLS } from "./_tools.js";
export const config = { runtime: "edge" };

export default async function handler(req) {
  try {
    const name = new URL(req.url).searchParams.get("name");
    if (!Object.hasOwn(TOOLS, name)) return json({ error: "Unknown tool" }, 404);
    const a = await access(req);
    if (!a.signedIn) return json({ error: "Not signed in" }, 401);
    if (!a.subscribed) return json({ error: "Subscription required" }, 402);
    if (!a.thisDevice) return json({ error: "Account in use on another device" }, 409);
    return new Response(TOOLS[name], {
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "private, no-store" },
    });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
