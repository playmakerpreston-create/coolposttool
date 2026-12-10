// Stripe calls this when a subscription starts, renews, fails, or is cancelled,
// so the database always knows who has paid. Every call is signature-checked.
import { json, env, updateProfileByCustomer } from "./_lib.js";
export const config = { runtime: "edge" };

async function verify(body, header, secret) {
  const parts = Object.fromEntries(
    (header || "").split(",").map((kv) => kv.split("=")).filter((p) => p.length === 2)
  );
  const sigs = (header || "").split(",").filter((kv) => kv.startsWith("v1=")).map((kv) => kv.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === hex.length && [...s].every((c, i) => c === hex[i]));
}

export default async function handler(req) {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = await req.text();
  if (!(await verify(body, req.headers.get("stripe-signature"), env("STRIPE_WEBHOOK_SECRET")))) {
    return json({ error: "Bad signature" }, 400);
  }
  const event = JSON.parse(body);
  try {
    if (event.type.startsWith("customer.subscription.")) {
      const sub = event.data.object;
      const end = sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end;
      await updateProfileByCustomer(sub.customer, {
        sub_status: event.type === "customer.subscription.deleted" ? "canceled" : sub.status,
        stripe_subscription_id: sub.id,
        current_period_end: end ? new Date(end * 1000).toISOString() : null,
      });
    }
    return json({ received: true });
  } catch (e) {
    return json({ error: e.message }, 500); // Stripe will retry
  }
}
