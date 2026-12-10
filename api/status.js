// Who is signed in, have they paid, and is this the device they are allowed to use right now.
import { json, access, publicStatus } from "./_lib.js";
export const config = { runtime: "edge" };

export default async function handler(req) {
  try {
    return json(publicStatus(await access(req)));
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
