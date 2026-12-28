// A real team site the moment a coach signs up (3 Dec 2026). touchlinetales.club's "Try it now" (home page, /try/ and
// "Start a new team" in the app) posts here, through /assets/new-site.js in touchlinetales-sites:
//   POST {team, email, sport, lead?, ref?, website?}   ->   {ok, slug, url, invite?, existing?}
// It takes a spare team schema (public.tt_sites, touchlinetales-sites tools/new_sites_table.sql) with the coach on its
// list and Team setup waiting, then commits the team's folder /<slug>/ to touchlinetales-sites on GitHub. GitHub Pages
// puts it live about a minute later; the sign-up page waits for it, then opens <site>?invite=<code> so the coach
// signs in with an emailed code and lands on Team setup.
//
// The folder is a copy of a live team site in the same project (SOURCE: app.js, app.css... shared with every team, the
// same blobs, nothing uploaded) plus the team's own team.js, config.js, index.html and manifest, a plain starter badge
// and icons (assets/new-team/), and the team's code for the app added to app/codes.json.
//
// Secrets: GITHUB_SITES_TOKEN, a fine-grained GitHub token for seanlawless1989/touchlinetales-sites only, with
// Contents: read and write. Without it nothing is built and the page falls back to the old on-the-phone trial.
// Limits: 3 sites a day per network address, 3 per email, 20 a day in all. The same email and team again gets the
// existing site back (without an invite: they sign in with their email). Deploy with verify_jwt off.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const GH = (Deno.env.get("GITHUB_SITES_TOKEN") ?? "").trim();
const REPO = Deno.env.get("SITES_REPO") ?? "seanlawless1989/touchlinetales-sites";
const SOURCE = Deno.env.get("SITES_SOURCE") ?? "hilda-park-u9s-girls";   // a team site in this Supabase project, kept up to date
const ORIGIN = "https://touchlinetales.club";
const SUPA_URL = "https://elqwksyqwezhkekdqivn.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVscXdrc3lxd2V6aGtla2RxaXZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE3NDA4MzAsImV4cCI6MjEwNzMxNjgzMH0.7HFhSDvpQS5WHDgu4x5ABat-8hl5ZIpmeFlp2pV9wts";
const VAPID = "BLccA0UCmxDmbV7HnKdgbxhgBqHssQZHoRg8Y-sJZupmyfFjtvTtbNIrR1AW9DUu-UnRg8VtBMVps79_Hc5oVGc";
const COPY = ["app.js", "app.css", "gfx.js", "drills.js", "sw.js", "robots.txt", ".nojekyll"];
const STARTER = ["crest.png", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const randHex = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)).buffer).slice(0, n * 2);

// ---------- the team's starting settings: the same reading of the name as the old trial (touchlinetales-sites try/trial.js) ----------
// "Sample Town U10s Blues" -> name "Sample Town Blues", Under 10s.
function parse(team: string) {
  const s = team.replace(/\s+/g, " ").trim().slice(0, 60), m = /\b(?:u|under)[\s-]*(\d{1,2})s?\b/i.exec(s), n = m ? +m[1] : 0;
  const name = (m ? s.slice(0, m.index) + " " + s.slice(m.index + m[0].length) : s).replace(/\s+/g, " ").replace(/^[\s,.\-–]+|[\s,.\-–]+$/g, "").trim() || s;
  return { name, n, age: n ? `Under ${n}s` : "", short: n ? `U${n}s` : "" };
}
const initials = (s: string) => s.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0]).join("").toUpperCase().slice(0, 4) || "TEAM";
// a plain shield with the team's initials until the coach adds their own badge on Team setup
const crestSvg = (ab: string, c: string) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><path d="M120 10 214 40v72c0 60-40 98-94 118C66 210 26 172 26 112V40z" fill="${c}" stroke="#F2C230" stroke-width="10"/><text x="120" y="${ab.length > 3 ? 140 : 146}" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${ab.length > 3 ? 54 : ab.length > 2 ? 66 : 80}" text-anchor="middle" fill="#fff">${ab.replace(/[^A-Z]/g, "")}</text></svg>`);
function settings(team: string, sport: string) {
  const p = parse(team), ab = initials(p.name), rugby = sport !== "football";
  const format = rugby ? null : p.n && p.n <= 8 ? "5v5" : p.n && p.n <= 10 ? "7v7" : p.n && p.n <= 12 ? "9v9" : p.n ? "11v11" : "7v7";
  const young = p.n >= 7 && p.n <= (rugby ? 12 : 11), app = `${p.name} ${p.short}`.trim().slice(0, 30);
  const half = rugby ? 20 : !p.n ? 25 : p.n <= 8 ? 20 : p.n <= 10 ? 25 : p.n <= 12 ? 30 : p.n <= 14 ? 35 : p.n <= 16 ? 40 : 45;
  return { p, ab, s: {
    sport, name: p.name, shortName: p.name, fullName: p.name, abbr: ab, ageGroup: p.age, ageShort: p.short, players: "players", tagline: "",
    appName: app, league: "", format, halfLength: half, publicScores: !young, supportName: "Touchline Tales", hashtags: "", shortHashtags: "", cheer: "💚💛",
    colours: { club: "#13804A", clubDeep: "#0A5A2D", clubInk: "#FFFFFF", gold: "#F2C230", goldInk: "#1A1A1A", accent: "#BFE3CC", accentDeep: "#13804A" },
    kits: { home: { label: "Home", body: "#13804A", trim: "#F2C230", ink: "#FFFFFF", band: "#F2C230", bandInk: "#111111" } },
    crest: crestSvg(ab, "#13804A"), sponsor: null, kitSponsor: null, captain: "", potm: { sponsor: "", logo: "", icon: "🏆", ribbon: app.toUpperCase() },
  } };
}

function teamJs(s: ReturnType<typeof settings>["s"], slug: string, schema: string, team: string) {
  // team.js keeps the plain starter badge (crest.png): the phone's offline copy can't keep a data: address.
  // What the coach picks on Team setup (badge, colours, league...) is saved in the database and wins over this.
  const t = { ...s, crest: "crest.png", siteUrl: `${ORIGIN}/${slug}/`, poweredBy: true, assistsFrom: "", storageKey: slug };
  return `// ${team.replace(/[\r\n]/g, " ").slice(0, 80)}: made at sign-up on touchlinetales.club (${new Date().toISOString().slice(0, 10)}) by the tt-new-site function.\n` +
    `// Database: the shared project, schema ${schema}. The coach changes the name, badge, colours and league on Team setup.\n` +
    `self.TEAM = ${JSON.stringify(t, null, 2)};\n`;
}
const configJs = (schema: string) => `window.TEAM_CONFIG = {\n  supabaseUrl: "${SUPA_URL}",\n  supabaseAnonKey: "${ANON}",\n  schema: "${schema}",\n  vapidPublicKey: "${VAPID}"\n};\n`;
function indexHtml(src: string, s: ReturnType<typeof settings>["s"]) {
  const full = `${s.name} ${s.ageGroup}`.trim(), r = (re: RegExp, to: string) => { if (!re.test(src)) throw new Error("index.html has changed: " + re); src = src.replace(re, to); };
  r(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(full)} results and stats">`);
  r(/<title>[^<]*<\/title>/, `<title>${esc(full)}</title>`);
  r(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${s.colours.club}">`);
  r(/<meta name="apple-mobile-web-app-title" content="[^"]*">/, `<meta name="apple-mobile-web-app-title" content="${esc(s.appName)}">`);
  r(/<h1 id="teamTitle">.*?<\/h1>/, `<h1 id="teamTitle">${esc(s.name)}${s.ageGroup ? ` <em>${esc(s.ageGroup)}</em>` : ""}</h1>`);
  r(/<p id="teamTagline">.*?<\/p>/, `<p id="teamTagline"></p>`);
  return src;
}
function manifest(src: string, s: ReturnType<typeof settings>["s"]) {
  const m = JSON.parse(src);
  Object.assign(m, { name: `${s.name} ${s.ageGroup}`.trim(), short_name: s.appName, background_color: s.colours.club, theme_color: s.colours.club });
  return JSON.stringify(m, null, 2) + "\n";
}

// ---------- the app's team codes (touchlinetales-sites tools/app_codes.py does the same sums) ----------
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
async function codeEntry(code: string, path: string, name: string) {
  const look = await sha256("tt-app:" + code);
  const key = await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tt-key:" + code)), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({ path, name }))));
  return [look, { iv: b64(iv), ct: b64(ct) }] as const;
}

// ---------- GitHub ----------
async function gh(path: string, init: RequestInit = {}, raw = false) {
  const r = await fetch(`https://api.github.com/repos/${REPO}${path}`, { ...init, headers: {
    Authorization: `Bearer ${GH}`, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "touchlinetales-new-site",
    Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json", ...(init.body ? { "Content-Type": "application/json" } : {}) } });
  if (!r.ok) { const t = await r.text(); const e = new Error(`GitHub ${r.status} ${path}: ${t.slice(0, 200)}`) as Error & { status?: number }; e.status = r.status; throw e; }
  return raw ? r.text() : r.json();
}
const post = (path: string, body: unknown) => gh(path, { method: "POST", body: JSON.stringify(body) });

// the repository's top-level folders: a new slug must not be one of them
async function folders(head: string) {
  const c = await gh(`/git/commits/${head}`), t = await gh(`/git/trees/${c.tree.sha}`);
  return { tree: c.tree.sha as string, names: new Set<string>((t.tree as { path: string }[]).map((x) => x.path.toLowerCase())) };
}

async function commitSite(slug: string, schema: string, team: string, s: ReturnType<typeof settings>["s"], appName: string) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const head = (await gh("/git/ref/heads/main")).object.sha as string;
    const { tree, names } = await folders(head);
    if (names.has(slug) && attempt === 0) throw Object.assign(new Error("folder exists"), { status: 409 });
    const list = (p: string) => gh(`/contents/${p}?ref=${head}`) as Promise<{ name: string; sha: string; type: string }[]>;
    const src = await list(SOURCE), starter = await list("assets/new-team");
    const entries: { path: string; mode: string; type: string; sha?: string; content?: string }[] = [];
    for (const f of src) {
      if (f.type === "file" && COPY.includes(f.name)) entries.push({ path: `${slug}/${f.name}`, mode: "100644", type: "blob", sha: f.sha });
      if (f.type === "dir" && f.name === "badges") entries.push({ path: `${slug}/badges`, mode: "040000", type: "tree", sha: f.sha });
    }
    if (!entries.some((e) => e.path.endsWith("/app.js"))) throw new Error(`no app.js in ${SOURCE}`);
    for (const f of starter) if (STARTER.includes(f.name)) entries.push({ path: `${slug}/${f.name}`, mode: "100644", type: "blob", sha: f.sha });
    entries.push({ path: `${slug}/team.js`, mode: "100644", type: "blob", content: teamJs(s, slug, schema, team) });
    entries.push({ path: `${slug}/config.js`, mode: "100644", type: "blob", content: configJs(schema) });
    entries.push({ path: `${slug}/index.html`, mode: "100644", type: "blob", content: indexHtml(await gh(`/contents/${SOURCE}/index.html?ref=${head}`, {}, true), s) });
    entries.push({ path: `${slug}/manifest.webmanifest`, mode: "100644", type: "blob", content: manifest(await gh(`/contents/${SOURCE}/manifest.webmanifest?ref=${head}`, {}, true), s) });
    // the app's join code
    const codes = JSON.parse(await gh(`/contents/app/codes.json?ref=${head}`, {}, true));
    let code = "";
    for (let i = 0; i < 20 && !code; i++) {
      const c = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ALPHABET[b % ALPHABET.length]).join("");
      if (!codes[await sha256("tt-app:" + c)]) code = c;
    }
    const [look, enc] = await codeEntry(code, `/${slug}/`, appName);
    codes[look] = enc;
    // laid out exactly as tools/app_codes.py writes it (json.dumps indent=0, sort_keys), so its next run is a clean diff
    const body = Object.keys(codes).sort().map((k) => `${JSON.stringify(k)}: {\n"ct": ${JSON.stringify(codes[k].ct)},\n"iv": ${JSON.stringify(codes[k].iv)}\n}`).join(",\n");
    entries.push({ path: "app/codes.json", mode: "100644", type: "blob", content: `{\n${body}\n}\n` });
    const nt = await post("/git/trees", { base_tree: tree, tree: entries });
    const nc = await post("/git/commits", { message: `New team site: ${team.replace(/[\r\n]/g, " ").slice(0, 60)} (/${slug}/), made at sign-up`,
      tree: nt.sha, parents: [head], author: { name: "Touchline Tales", email: "hello@touchlinetales.club" } });
    try {
      await gh("/git/refs/heads/main", { method: "PATCH", body: JSON.stringify({ sha: nc.sha, force: false }) });
      return { code, commit: nc.sha as string };
    } catch (e) {
      if ((e as { status?: number }).status !== 422) throw e;   // someone else pushed first: start again from the new head
    }
  }
  throw new Error("main kept moving");
}

// "Cullercoats City U14" -> "cullercoats-city-u14s"
function slugFor(team: string) {
  return team.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ")
    .replace(/\b(?:u|under)[\s-]*(\d{1,2})s?\b/g, "u$1s").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "");
}
const RUDE = /\b(fuck|shit|cunt|wank|twat|bollock|nigg|paki|fag|rape|porn|sex|nazi|hitler)/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, reason: "post" }, 405);
  // deno-lint-ignore no-explicit-any
  let b: any; try { b = await req.json(); } catch { return json({ ok: false, reason: "bad" }, 400); }
  if (b.website) return json({ ok: false, reason: "bad" }, 400);   // the forms' hidden spam box
  const team = String(b.team ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  const sport = ["football", "rugby-union", "rugby-league"].includes(b.sport) ? b.sport : "football";
  if (team.length < 3 || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return json({ ok: false, reason: "bad" }, 400);
  if (!GH) return json({ ok: false, reason: "not-set-up" });
  if (RUDE.test(team)) return json({ ok: false, reason: "review" });

  // the same person and team again (a second tap, another phone): their site, no invite (they sign in with their email)
  const slugBase = slugFor(team);
  if (slugBase.length < 3) return json({ ok: false, reason: "bad" }, 400);
  const { data: mine } = await db.from("tt_sites").select("slug,schema,status,team").eq("email", email).in("status", ["building", "live"]);
  const same = (mine ?? []).find((x) => slugFor(x.team ?? "") === slugBase);
  if (same?.status === "live") return json({ ok: true, existing: true, slug: same.slug, url: `${ORIGIN}/${same.slug}/` });
  if (same) return json({ ok: false, reason: "busy" });   // being built right now

  // limits
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const ipHash = await sha256("tt-new-site|" + ip);
  const day = new Date(Date.now() - 864e5).toISOString();
  const [{ count: byIp }, { count: all }] = await Promise.all([
    db.from("tt_sites").select("schema", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", day),
    db.from("tt_sites").select("schema", { count: "exact", head: true }).gte("created_at", day)]);
  if ((mine ?? []).length >= 3 || (byIp ?? 0) >= 3 || (all ?? 0) >= 20) return json({ ok: false, reason: "limit" });

  // a free address: the team's name, or -2, -3... if that folder or site already exists
  const head = (await gh("/git/ref/heads/main")).object.sha as string;
  const { names } = await folders(head);
  const { data: taken } = await db.from("tt_sites").select("slug").like("slug", `${slugBase}%`);
  const used = new Set([...names, ...(taken ?? []).map((x) => x.slug as string)]);
  const reserved = /^(app|admin|assets|blog|try|start|demo|tools|guides|privacy|pricing|support|about|features|vs|dpa|welcome|customers|changelog)$/;
  let slug = slugBase;
  for (let i = 2; used.has(slug) || reserved.test(slug); i++) slug = `${slugBase}-${i}`;

  const { p, s } = settings(team, sport);
  const invite = randHex(10);
  let lead: number | null = Number.isInteger(b.lead) && b.lead > 0 ? b.lead : null;
  if (lead) {   // only link to a sign-up from the last few minutes with this email
    const { data } = await db.from("tt_leads").select("id,data,created_at").eq("id", lead).maybeSingle();
    if (!data || String(data.data?.Email ?? "").toLowerCase() !== email || Date.parse(data.created_at) < Date.now() - 15 * 60e3) lead = null;
  }
  const { data: schema, error } = await db.rpc("tt_claim_site", { p_slug: slug, p_team: team, p_email: email, p_sport: sport, p_lead: lead, p_ip: ipHash, p_settings: s, p_invite: invite });
  if (error) { console.error("claim", error.message); return json({ ok: false, reason: "error" }); }
  if (!schema) { console.error("no spare team schemas left"); return json({ ok: false, reason: "full" }); }

  const appName = `${p.name}${p.age ? " " + p.age : ""}`;
  try {
    const { code } = await commitSite(slug, schema, team, s, appName);
    await db.from("tt_sites").update({ status: "live", app_code: code, live_at: new Date().toISOString() }).eq("schema", schema);
    if (lead) {
      const { data } = await db.from("tt_leads").select("data").eq("id", lead).maybeSingle();
      await db.from("tt_leads").update({ data: { ...(data?.data ?? {}), "Site made": `${ORIGIN}/${slug}/`, "App code": code } }).eq("id", lead);
    }
    return json({ ok: true, slug, url: `${ORIGIN}/${slug}/`, invite, code });
  } catch (e) {
    const msg = (e as Error).message.slice(0, 500);
    console.error("commit", slug, msg);
    await db.from("tt_sites").update({ status: "failed", error: msg }).eq("schema", schema);
    return json({ ok: false, reason: "error" });
  }
});
