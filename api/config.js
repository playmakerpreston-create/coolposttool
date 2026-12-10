// Gives the page the public Supabase settings so they live in Vercel env vars, not in the code.
// (The anon key is meant to be public; the table it could reach is locked down — see SETUP.md.)
import { json } from "./_lib.js";
export const config = { runtime: "edge" };

export default function handler() {
  return json({
    supabaseUrl: process.env.SUPABASE_URL || null,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || null,
    price: process.env.PRICE_LABEL || null,
  });
}
