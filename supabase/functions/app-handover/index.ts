// Carries a coach's website sign-in into the Touchline Tales app (supabase/51_app_handover_coach.sql).
//   POST {token, schema?}  ->  {token_hash}   which the app passes to supabase.auth.verifyOtp({token_hash, type: "magiclink"})
// The token comes from the website's "Get the app" button and works once, for 30 minutes, and only for an email still on
// that team's coaches list (checked by app_handover_coach, which only this function's service role key can run).
// generateLink makes a one-time sign-in without sending an email, so the app gets a sign-in of its own and the website
// stays signed in. Deploy with verify_jwt on (the sites call it with the public anon key).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const b = await req.json().catch(() => ({}));
  const token = String(b.token ?? ""), schema = String(b.schema ?? "public");
  if (!/^[0-9a-f]{24}$/.test(token) || !/^[a-z][a-z0-9_]{0,40}$/.test(schema)) return json({ error: "bad request" }, 400);
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, key, { db: { schema }, auth: { persistSession: false } });
  const { data: email, error } = await db.rpc("app_handover_coach", { p_token: token });
  if (error || !email) return json({ error: "used" }, 404);
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const { data, error: e2 } = await admin.auth.admin.generateLink({ type: "magiclink", email: String(email) });
  const hash = data?.properties?.hashed_token;
  if (e2 || !hash) return json({ error: "sign-in" }, 500);
  return json({ token_hash: hash });
});
