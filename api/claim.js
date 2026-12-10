// "Use on this device": makes this sign-in the only one allowed for the account.
// Every other device is signed out (its sign-in is revoked in Supabase) and is locked out
// at its next check, which happens within about 30 seconds.
import { json, access, saveProfile, publicStatus, SUPABASE_URL, env } from "./_lib.js";
export const config = { runtime: "edge" };

export default async function handler(req) {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const a = await access(req);
    if (!a.signedIn) return json({ error: "Not signed in" }, 401);
    a.profile = await saveProfile(a.auth.user.id, {
      email: a.auth.user.email,
      active_session: a.auth.sessionId,
      session_claimed_at: new Date().toISOString(),
    });
    // revoke every other sign-in of this account
    await fetch(SUPABASE_URL() + "/auth/v1/logout?scope=others", {
      method: "POST",
      headers: { apikey: env("SUPABASE_ANON_KEY"), authorization: "Bearer " + a.auth.token },
    }).catch(() => {});
    a.thisDevice = true;
    a.otherDevice = false;
    return json(publicStatus(a));
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
