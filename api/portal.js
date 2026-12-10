// Opens Stripe's billing page where the user can update their card or cancel.
import { json, access, stripe, siteOrigin } from "./_lib.js";
export const config = { runtime: "edge" };

export default async function handler(req) {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const a = await access(req);
    if (!a.signedIn) return json({ error: "Not signed in" }, 401);
    if (!a.profile?.stripe_customer_id) return json({ error: "No billing account yet" }, 400);
    const s = await stripe("billing_portal/sessions", {
      customer: a.profile.stripe_customer_id,
      return_url: siteOrigin(req) + "/",
    });
    return json({ url: s.url });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
