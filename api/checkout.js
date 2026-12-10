// Starts a Stripe Checkout for the monthly plan and returns the page to send the user to.
import { json, access, saveProfile, stripe, siteOrigin, env } from "./_lib.js";
export const config = { runtime: "edge" };

export default async function handler(req) {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const a = await access(req);
    if (!a.signedIn) return json({ error: "Not signed in" }, 401);
    if (a.subscribed) return json({ error: "Already subscribed" }, 400);
    const { user } = a.auth;
    let customer = a.profile?.stripe_customer_id;
    if (!customer) {
      customer = (await stripe("customers", { email: user.email, metadata: { user_id: user.id } })).id;
      await saveProfile(user.id, { email: user.email, stripe_customer_id: customer });
    }
    const origin = siteOrigin(req);
    const session = await stripe("checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: { 0: { price: env("STRIPE_PRICE_ID"), quantity: 1 } },
      subscription_data: { metadata: { user_id: user.id } },
      allow_promotion_codes: "true",
      success_url: origin + "/?paid=1",
      cancel_url: origin + "/",
    });
    return json({ url: session.url });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
