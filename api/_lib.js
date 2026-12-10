// Shared helpers for the account / paywall functions. Files in /api starting with _ are not endpoints.
// Settings come from Vercel environment variables (see SETUP.md).

const env = (k) => {
  const v = process.env[k];
  if (!v) throw new Error("Missing environment variable " + k);
  return v;
};
export const SUPABASE_URL = () => env("SUPABASE_URL").replace(/\/$/, "");

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function decodeJwt(token) {
  try {
    const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(p + "=".repeat((4 - (p.length % 4)) % 4)));
  } catch {
    return null;
  }
}

// Checks the sign-in token with Supabase. Returns { user, sessionId, token } or null.
// sessionId identifies this one sign-in (one browser/device); it is what the one-device rule locks to.
export async function getUser(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const r = await fetch(SUPABASE_URL() + "/auth/v1/user", {
    headers: { apikey: env("SUPABASE_ANON_KEY"), authorization: "Bearer " + token },
  });
  if (!r.ok) return null;
  const user = await r.json();
  const claims = decodeJwt(token);
  if (!user?.id || !claims?.session_id || claims.sub !== user.id) return null;
  return { user, sessionId: claims.session_id, token };
}

// --- database (the "profiles" table; only the server can read or write it) ---
function dbHeaders(extra = {}) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return { apikey: key, authorization: "Bearer " + key, "content-type": "application/json", ...extra };
}

export async function getProfile(userId) {
  const r = await fetch(
    SUPABASE_URL() + "/rest/v1/profiles?select=*&user_id=eq." + encodeURIComponent(userId),
    { headers: dbHeaders() }
  );
  if (!r.ok) throw new Error("DB read failed: " + (await r.text()));
  return (await r.json())[0] || null;
}

// Insert or update a profile row and return it.
export async function saveProfile(userId, fields) {
  const r = await fetch(SUPABASE_URL() + "/rest/v1/profiles?on_conflict=user_id", {
    method: "POST",
    headers: dbHeaders({ prefer: "resolution=merge-duplicates,return=representation" }),
    body: JSON.stringify({ user_id: userId, ...fields }),
  });
  if (!r.ok) throw new Error("DB write failed: " + (await r.text()));
  return (await r.json())[0];
}

export async function updateProfileByCustomer(customerId, fields) {
  const r = await fetch(
    SUPABASE_URL() + "/rest/v1/profiles?stripe_customer_id=eq." + encodeURIComponent(customerId),
    { method: "PATCH", headers: dbHeaders({ prefer: "return=minimal" }), body: JSON.stringify(fields) }
  );
  if (!r.ok) throw new Error("DB update failed: " + (await r.text()));
}

export const isSubscribed = (p) => !!p && (p.sub_status === "active" || p.sub_status === "trialing");

// The full access check used by every protected endpoint.
export async function access(req) {
  const auth = await getUser(req);
  if (!auth) return { auth: null, profile: null, signedIn: false, subscribed: false, thisDevice: false };
  const profile = await getProfile(auth.user.id);
  return {
    auth,
    profile,
    signedIn: true,
    subscribed: isSubscribed(profile),
    thisDevice: !!profile && profile.active_session === auth.sessionId,
    otherDevice: !!profile?.active_session && profile.active_session !== auth.sessionId,
  };
}

export function publicStatus(a) {
  return {
    signedIn: a.signedIn,
    email: a.auth?.user.email || null,
    subscribed: a.subscribed,
    thisDevice: a.thisDevice,
    otherDevice: !!a.otherDevice,
    renews: a.profile?.current_period_end || null,
    status: a.profile?.sub_status || null,
  };
}

// --- Stripe (plain HTTPS calls, no library needed) ---
function formEncode(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") formEncode(v, key, out);
    else out.push(encodeURIComponent(key) + "=" + encodeURIComponent(v));
  }
  return out.join("&");
}

export async function stripe(path, params) {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method: params ? "POST" : "GET",
    headers: {
      authorization: "Bearer " + env("STRIPE_SECRET_KEY"),
      "content-type": "application/x-www-form-urlencoded",
    },
    body: params ? formEncode(params) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw new Error("Stripe: " + (data?.error?.message || r.status));
  return data;
}

export function siteOrigin(req) {
  return process.env.SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
}

export { env };
