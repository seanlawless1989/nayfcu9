// Drafts a match preview or match report with Claude for a coach to edit before saving.
//   POST {match: "<id>"}                  "Suggest a preview" on an upcoming game's match page
//   POST {match: "<id>", kind: "report"}  "Suggest a report" on a played game: uses the result, awards and the Live-mode timeline
//   POST {match: "<id>", kind: "report", notes: "..."}  the Quick match report: the same, plus a few words from the coach
//   POST {kind: "session", ask: {focus, mins, age, squad}, drills: [{id, title, focus, minutes}]}  "Suggest a session" on a
//        coach's session plan: picks from the site's own drills library and returns {blocks: [{id, mins, note}], note}
//   POST {kind: "drills", ask: {text}, drills: [...]}          Coaching assistant "Find drills": picks drills from the library for what the coach describes
//   POST {kind: "matchday", match: "<id>", ask: {text, focus}}  Coaching assistant "Matchday plan": timings, warm-up, team focus, talks (never who plays)
//   POST {kind: "debrief", match: "<id>", ask: {text}, focuses} Coaching assistant private coaches' debrief: went well / to work on / next session idea
// All come from a signed-in coach's phone. Returns {text}. Nothing is saved here: the coach reads the draft, changes it and saves it themselves.
// Needs the ANTHROPIC_API_KEY secret; without it this returns {error: "no_key"} and the site writes a simpler draft from the stats.
// Only facts already on the site go to Claude: opponents, dates, venues, results and the first names the site shows.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const service = (schema = "public") => createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { db: { schema }, auth: { persistSession: false } });
const HOME = service();
let db = HOME;
const KEY = Deno.env.get("ANTHROPIC_API_KEY");
// The site sends its own team.js name, age group and score setting with each request, so every club's copy
// works without extra secrets. Team setup answers (team_settings) win over both; see loadTeam().
let US = Deno.env.get("TEAM_NAME") ?? "our team";
let AGE = Deno.env.get("AGE_GROUP") ?? "";
let SCORES = Deno.env.get("PUBLIC_SCORES") !== "false";
// "football" (the default), "rugby-union" or "rugby-league": from the site (TEAM.sport), Team setup or the SPORT secret
let SPORT = Deno.env.get("SPORT") ?? "football";
const rugby = () => SPORT.startsWith("rugby");
const sportName = () => rugby() ? SPORT.replace("-", " ") : "football";
const KICKS: Record<string, string> = { con: "conversion", pen: "penalty goal", drop: "drop goal", pt: "penalty try" };
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

type M = { id: string; date: string; opp: string; ha: string; venue: string; comp: string; ko: string; us: number | null; them: number | null;
  played: Record<string, number> | null; postponed: boolean; stage: string; squad: string[] | null;
  assists: Record<string, number> | null; potm: string | null; keepers: Record<string, number> | null; halves: Record<string, number> | null;
  live: { events?: Ev[] } | null; report: string | null; kicks?: Record<string, Record<string, number>> | null };
type Ev = { k: string; t?: string; m?: string; n?: string; a?: string; s?: string; on?: string; off?: string; form?: string; line?: string[] };
const res = (m: M) => m.us == null || m.them == null ? null : m.us > m.them ? "W" : m.us === m.them ? "D" : "L";
// same as oppKey() in docs/app.js, so head-to-heads match the site's
const key = (n: string) => String(n || "").toLowerCase().replace(/\bcls\b/g, "chester le street").replace(/[^a-z0-9 ]+/g, " ")
  .replace(/\b(a?fc|jfc|youth|juniors?|girls|the|c ?a|football club|club)\b/g, " ").replace(/\s+/g, " ").trim();
const seasonOf = (d: string) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); const s = m >= 7 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };

// FA youth rule: no scores, results, scorers or league tables published for under-7s to under-11s.
// The drafts follow it for those age groups even when the site itself shows scores.
// An unknown age group counts as covered, so a draft never shows scores by mistake.
// Rugby has no such fixed rule here: the drafts follow the club's own scores choice.
const faAge = () => { const n = +((AGE.match(/\d+/) || [])[0] || 0); return !n || (n >= 7 && n <= 11); };
const noScoreText = () => !SCORES || (!rugby() && faAge());
const noScoreRule = () => rugby() ? "The club doesn't publish scores for this age group" : "FA youth rules";

async function loadTeam() {
  const { data } = await db.from("team_settings").select("settings").eq("id", 1).maybeSingle();
  const t = data?.settings;
  if (!t) return;
  if (t.name) US = t.name;
  if (t.ageGroup) AGE = t.ageGroup;
  if (t.sport) SPORT = t.sport;
  SCORES = SCORES && t.publicScores !== false;
}

function facts(m: M, all: M[]) {
  const done = all.filter((x) => res(x) && x.stage !== "placeholder" && x.date < m.date).sort((a, b) => a.date.localeCompare(b.date));
  const hide = noScoreText();
  const word = { W: "won", D: "drew", L: "lost" } as const;
  const lines = [
    `Team: ${`${US} ${AGE}`.trim()} (grassroots ${sportName()})`,
    `Next game: ${m.ha === "A" ? "away at" : m.ha === "H" ? "at home to" : "against"} ${m.opp}, ${new Date(m.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}`,
  ];
  if (m.ko) lines.push(`Kick-off: ${m.ko}`);
  if (m.venue) lines.push(`Venue: ${m.venue}`);
  if (m.comp) lines.push(`Competition: ${m.comp}`);
  const h = done.filter((x) => key(x.opp) === key(m.opp));
  if (h.length) lines.push(hide ? `We've played ${m.opp} ${h.length} time${h.length > 1 ? "s" : ""} before.` : `Previous games against ${m.opp}: ${h.map((x) => `${x.date} ${word[res(x)!]} ${x.us}-${x.them}`).join("; ")}`);
  else lines.push(`We haven't played ${m.opp} before.`);
  const form = done.slice(-5);
  if (form.length && !hide) lines.push(`Our last ${form.length} games (oldest first): ${form.map((x) => `${word[res(x)!]} ${x.us}-${x.them} v ${x.opp}`).join("; ")}`);
  if (hide) lines.push(`${noScoreRule()}: don't mention any scores, results, win/loss records, ${rugby() ? "tries, points" : "goals"}, scorers or league positions.`);
  else {
    const goals: Record<string, number> = {};
    done.filter((x) => seasonOf(x.date) === seasonOf(m.date)).forEach((x) => Object.entries(x.played || {}).forEach(([n, g]) => goals[n] = (goals[n] || 0) + (+g || 0)));
    const top = Object.entries(goals).filter(([, g]) => g > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (top.length) lines.push(`Top ${rugby() ? "try " : ""}scorers this season: ${top.map(([n, g]) => `${n} ${g}`).join(", ")}`);
  }
  if (m.squad?.length) lines.push(`Squad picked: ${m.squad.join(", ")}`);
  return lines.join("\n");
}

// what happened in a played game, in order, from the Live-mode timeline when there is one
function reportFacts(m: M, all: M[]) {
  const lines = [`Team: ${`${US} ${AGE}`.trim()} (grassroots ${sportName()})`,
    `Game: ${m.ha === "A" ? "away at" : m.ha === "H" ? "at home to" : "against"} ${m.opp}, ${new Date(m.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}${m.comp ? `, ${m.comp}` : ""}`];
  if (m.venue) lines.push(`Venue: ${m.venue}`);
  const SCORES = !noScoreText(), r = res(m);
  if (SCORES && r) lines.push(`Result: ${{ W: "won", D: "drew", L: "lost" }[r]} ${m.us}-${m.them}`);
  if (!SCORES) lines.push(rugby() ? `${noScoreRule()}: don't mention the score, the result (won, drew or lost), tries, kicks, points, who scored or league positions.` : "FA youth rules: don't mention the score, the result (won, drew or lost), goals, who scored or assisted, clean sheets or league positions.");
  const pl = Object.keys(m.played || {});
  if (pl.length) lines.push(`Played: ${pl.join(", ")}`);
  if (SCORES) {
    const g = Object.entries(m.played || {}).filter(([, n]) => +n > 0);
    if (g.length) lines.push(`${rugby() ? "Our try scorers" : "Our scorers"}: ${g.map(([n, c]) => +c > 1 ? `${n} ${c}` : n).join(", ")}`);
    const kk = Object.entries(m.kicks || {}).map(([n, k]) => [n, Object.entries(k).filter(([, c]) => +c > 0).map(([t, c]) => `${c} ${KICKS[t] || t}${+c > 1 ? "s" : ""}`).join(", ")]).filter(([, x]) => x);
    if (kk.length) lines.push(`Kicks: ${kk.map(([n, x]) => `${n} (${x})`).join(", ")}`);
    const a = Object.entries(m.assists || {}).filter(([, n]) => +n > 0);
    if (a.length) lines.push(`Assists: ${a.map(([n, c]) => +c > 1 ? `${n} ${c}` : n).join(", ")}`);
  }
  const k = Object.entries(m.keepers || {});
  if (k.length) lines.push(`In goal: ${k.map(([n, c]) => n + (SCORES && +c ? " (clean sheet)" : "")).join(", ")}`);
  if (m.potm) lines.push(`Player of the match: ${m.potm}`);
  const ev = m.live?.events || [];
  const tl = ev.map((e) => {
    const t = e.m ? `${e.m} ` : "";
    switch (e.k) {
      case "ko": return rugby() ? `Kick-off: ${(e.line || []).filter(Boolean).join(", ")}` : `Kick-off, ${e.form} formation: ${(e.line || []).join(", ")} (first named in goal)`;
      case "goal": return !SCORES ? "" : rugby() ? `${t}${e.t && e.t !== "try" ? (KICKS[e.t] || e.t).toUpperCase() : "TRY"}${e.n ? ` ${e.n}` : ""} (${e.s})` : `${t}GOAL ${e.n}${e.a ? `, assisted by ${e.a}` : ""} (${e.s})`;
      case "them": return SCORES ? `${t}${m.opp} scored${rugby() && e.t ? ` a ${e.t === "try" ? "try" : KICKS[e.t] || e.t}` : ""} (${e.s})` : "";
      case "sub": return `${t}${e.on} on for ${e.off}`;
      case "gk": return `${t}${e.n} went in goal`;
      case "form": return `${t}switched to ${e.form}`;
      case "ht": return `Half time${SCORES && e.s ? ` (${e.s})` : ""}`;
      case "2h": return "Second half started";
      case "ft": return `Full time${SCORES && e.s ? ` (${e.s})` : ""}`;
    }
    return "";
  }).filter(Boolean);
  lines.push(tl.length ? `Timeline, in order:\n${tl.join("\n")}` : "There is no minute-by-minute timeline for this game.");
  const h = all.filter((x) => res(x) && x.id !== m.id && x.date < m.date && key(x.opp) === key(m.opp));
  if (h.length) lines.push(`We'd played ${m.opp} ${h.length} time${h.length > 1 ? "s" : ""} before this.`);
  // the coaches' last two reports, so the draft sounds like them
  const ex = all.filter((x) => x.report?.trim() && x.id !== m.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
  return { facts: lines.join("\n"), examples: ex.map((x) => x.report!.trim()) };
}

const REPORT = `You write match reports for a children's grassroots football team's website. Parents and grandparents read them on their phones, and coaches share them in the parents' WhatsApp group.
Write as the team's coaches, in warm British English, 120 to 220 words, in short paragraphs separated by blank lines. Plain text only: no headings or bullet points. Add a few fitting emojis through the report (about 4 to 6, such as ⚽ 🧤 💪 🙌 👏 💛), as parents would in a WhatsApp group.
Tell the story of the game in order using the timeline when there is one (goals, assists, substitutions, half time). Use only the facts you are given: don't invent moments, saves, tactics, weather, quotes or details about the opponents. Only mention players by the first names given, never surnames. Be positive about every child, never single anyone out for criticism or compare children, and praise effort and teamwork whatever the result. Mention the player of the match if there is one.
If you're told not to mention scores, results or scorers, follow that strictly, even if the example reports include them: tell the story through effort, teamwork, substitutions, the keepers and the player of the match instead.
If example reports are given, match their tone, length and style, but never copy facts from them.
If the coach's notes are given, build the report around them: they're the coach's own view of the game, so use what they say, in your words. Leave out anything in the notes that would break these rules: a surname, a child's age, school or other personal details, criticism of a child, or (when you're told not to mention them) scores, results and scorers.`;

const SYSTEM = `You write short match previews for a children's grassroots football team's website. Parents and grandparents read them on their phones.
Write 2 or 3 short paragraphs, about 80 to 140 words in total, in warm, upbeat British English, as the team's coaches. Separate paragraphs with a blank line. Plain text only: no headings, no bullet points, no hashtags. Add a few fitting emojis (about 3 to 5, such as ⚽ 💪 🙌 💛), as parents would in a WhatsApp group.
Use only the facts you are given. Don't invent players, injuries, tactics, weather, quotes or anything about the opponents beyond what's listed. Only mention players by the first names given, and never single out a child for criticism. Keep the focus on effort, fun and teamwork rather than on having to win.
If there are no previous meetings, say it's a first meeting. If a fact (like kick-off time or venue) is missing, leave it out rather than guessing. End with a friendly line to parents, for example about coming along to support.`;

// the same instructions for a rugby team: rugby words and emojis instead of football ones
const forSport = (p: string) => !rugby() ? p : p.replaceAll("football", sportName()).replaceAll("⚽ 🧤", "🏉").replaceAll("⚽", "🏉")
  .replace("(goals, assists, substitutions, half time)", "(tries, conversions and kicks, replacements, half time)").replace("substitutions, the keepers and the player of the match", "replacements and the player of the match");

// Every coaching-assistant prompt starts with this: it's an assistant to the coaches, not a decision-maker about children.
const GUARD = `You are an assistant to volunteer coaches of a children's team. You suggest and draft; the coaches decide everything.
Never pick, drop or rank players, never say who should start, play where, play more or less, or be left out, and never rate, score, compare or judge an individual child.
Talk about the team as a whole. If a child is named, use only their first name and only to praise them. Never use surnames.
Don't give medical, injury, safeguarding or welfare advice: say to speak to the parent, the club welfare officer or a first aider.
If the coach asks for any of these, say kindly that it's the coaches' call and offer team-level help instead. Use warm British English.`;
const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
async function ask(system: string, content: string, max = 2000) {
  const client = new Anthropic({ apiKey: KEY });
  const r = await client.beta.messages.create({ model: "claude-opus-5-5", max_tokens: max, output_config: { effort: "low" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", system, messages: [{ role: "user", content }] } as any);
  if (r.stop_reason === "refusal") return null;
  return r.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim() || null;
}
const asJson = (t: string | null) => { const j = t && t.match(/\{[\s\S]*\}/); if (!j) return null; try { return JSON.parse(j[0]); } catch { return null; } };
const ageNum = () => +((AGE.match(/\d+/) || [])[0] || 0);

// "Find drills": Claude picks from the site's own drills for what the coach describes, and says why
type LibDrill = { id: string; title: string; focus: string[]; minutes: number | null; ages: number[]; about: string };
async function drills(body: { ask?: { text?: string }; drills?: LibDrill[] }) {
  const lib = (Array.isArray(body.drills) ? body.drills : []).filter((d) => d && typeof d.id === "string" && typeof d.title === "string").slice(0, 160)
    .map((d) => ({ id: d.id.slice(0, 80), title: d.title.slice(0, 100), focus: (Array.isArray(d.focus) ? d.focus : []).map(String).slice(0, 6), minutes: Number(d.minutes) || null,
      ages: (Array.isArray(d.ages) ? d.ages : []).map(Number).filter((n) => n > 0).slice(0, 2), about: clip(d.about, 160) }));
  const q = clip(body.ask?.text, 400);
  if (!q) return { error: "no_ask" };
  if (lib.length < 2) return { error: "no_drills" };
  const system = `${GUARD}

Your job now: help a coach find drills for a children's grassroots ${sportName()} team. Pick 3 to 5 drills ONLY from the list you're given, by id, that best fit what the coach wants to work on and suit the age group.
For each, give one or two sentences (under 40 words) on why it helps and one simple way to make it easier or harder. Then one short practical tip for the coach.
Reply with JSON only, no other text: {"picks":[{"id":"<drill id>","why":"<sentence>"}],"tip":"<one sentence>"}`;
  const content = `Age group: ${AGE || "unknown"}. What the coach wants to work on: ${q}\n\nDrills you can use:\n${JSON.stringify(lib)}`;
  const o = asJson(await ask(system, content));
  if (!o) return { error: "empty" };
  const ids = new Set(lib.map((d) => d.id));
  const picks = (Array.isArray(o.picks) ? o.picks : []).filter((p: any) => p && ids.has(p.id)).slice(0, 5).map((p: any) => ({ id: p.id, why: clip(p.why, 300) }));
  return picks.length ? { picks, tip: clip(o.tip, 300) } : { error: "empty" };
}

// "Matchday plan": a plan for the day around the next game. No children's names go in, so it can't pick anyone.
async function matchday(m: M, all: M[], body: { ask?: { text?: string; focus?: string }; team?: { format?: string; halfLength?: number } }) {
  const hide = noScoreText(), n = ageNum();
  const lines = [`Team: ${`${US} ${AGE}`.trim()} (grassroots ${sportName()})${body.team?.format ? `, plays ${clip(body.team.format, 10)}` : ""}${Number(body.team?.halfLength) ? `, ${Number(body.team?.halfLength)}-minute halves` : ""}`,
    `Game: ${m.ha === "A" ? "away at" : m.ha === "H" ? "at home to" : "against"} ${m.opp}, ${new Date(m.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}`];
  lines.push(m.ko ? `Kick-off: ${m.ko}` : "Kick-off time not set yet.");
  if (m.venue) lines.push(`Venue: ${m.venue}`);
  if (m.comp) lines.push(`Competition: ${m.comp}`);
  if (m.squad?.length) lines.push(`Squad size: ${m.squad.length} players`);
  const h = all.filter((x) => res(x) && x.date < m.date && key(x.opp) === key(m.opp)).length;
  lines.push(h ? `We've played them ${h} time${h > 1 ? "s" : ""} before.` : "First time we've played them.");
  if (body.ask?.focus) lines.push(`The coaches' last debrief said to work on: ${clip(body.ask.focus, 300)}`);
  if (body.ask?.text) lines.push(`The coach's own notes for this game: ${clip(body.ask.text, 500)}`);
  if (hide) lines.push(`${noScoreRule()}: this age group doesn't play for results. Don't mention scores, winning, league positions or targets for ${rugby() ? "tries" : "goals"}.`);
  const system = `${GUARD}

Your job now: draft a matchday plan for the coaches for this game. Plain text, under 260 words, in these sections, each starting with its emoji heading on its own line and short lines under it:
⏰ Timings (a meet time ${n && n <= 9 ? "about 30" : n && n <= 12 ? "about 40" : "about 45"} minutes before kick-off if kick-off is known, warm-up start, kick-off)
🔥 Warm-up (10 to 15 minutes, simple, everyone with a ball as much as possible)
🎯 Our focus today (two or three team-wide things, said positively)
🗣️ Team talk (three short points children can remember)
⏸️ Half time (two or three questions to ask the players, then one thing to try)
🔄 Fair minutes (a reminder that everyone gets a fair share, using the Sub planner; never name anyone)
🙌 After the game (praise effort, thank the parents and the referee)
Don't name any players. Don't suggest a line-up, positions, formation changes or who plays when. Use only the facts given; if something is missing, leave it out.`;
  const text = await ask(system, `Draft the matchday plan from these facts:\n\n${lines.join("\n")}`);
  return text ? { text: text.slice(0, 3000) } : { error: "empty" };
}

// Private coaches' debrief after a game: team-level, for the coaches only, and it can feed the next session plan
async function debrief(m: M, all: M[], body: { ask?: { text?: string }; focuses?: string[] }) {
  const f = reportFacts(m, all).facts, focuses = (Array.isArray(body.focuses) ? body.focuses : []).map((x) => clip(x, 30)).filter(Boolean).slice(0, 12);
  const system = `${GUARD}

Your job now: draft a short private debrief for the coaches after this game. Only the coaches see it. Base it on the facts and on the coach's own notes; don't invent moments.
"well": two or three things the team did well. "work": two or three team-wide things to work on at training, said constructively, never naming a child.
"focus": the one training focus that fits best, chosen exactly from this list: ${JSON.stringify(focuses)}. "idea": one sentence suggesting a practice game for the next session.
Reply with JSON only, no other text: {"well":["..."],"work":["..."],"focus":"...","idea":"..."}`;
  const content = `Facts about the game:\n${f}${body.ask?.text ? `\n\nThe coach's own notes: ${clip(body.ask.text, 800)}` : ""}`;
  const o = asJson(await ask(system, content, 1500));
  if (!o) return { error: "empty" };
  const list = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => clip(x, 240)).filter(Boolean).slice(0, 4);
  return { well: list(o.well), work: list(o.work), focus: focuses.includes(o.focus) ? o.focus : "", idea: clip(o.idea, 300) };
}

// a training session from the team's own drills: Claude picks the drills and minutes, nothing else is sent
type Drill = { id: string; title: string; focus: string[]; minutes: number | null };
async function session(body: { ask?: { focus?: string; mins?: number; age?: string; squad?: number; text?: string }; drills?: Drill[]; team?: { sport?: string } }) {
  if (body.team?.sport) SPORT = String(body.team.sport);
  const drills = (Array.isArray(body.drills) ? body.drills : []).filter((d) => d && typeof d.id === "string" && typeof d.title === "string").slice(0, 150)
    .map((d) => ({ id: d.id.slice(0, 80), title: d.title.slice(0, 100), focus: (Array.isArray(d.focus) ? d.focus : []).map(String).slice(0, 6), minutes: Number(d.minutes) || null }));
  if (drills.length < 3) return { error: "no_drills" };
  const mins = Math.max(20, Math.min(150, Number(body.ask?.mins) || 60)), focus = String(body.ask?.focus || "").slice(0, 40);
  const system = `${GUARD}

You plan training sessions for a children's grassroots ${sportName()} team. Pick drills ONLY from the list you're given, by their id.
Plan a session that starts with a warm-up, builds through two or three activities on the focus, and ends with a game. Keep it fun, active and age-appropriate, with lots of touches and little queueing.
The minutes must add up to the session length. Give each part a one-line coaching note (under 20 words) in warm British English.
Reply with JSON only, no other text: {"blocks":[{"id":"<drill id>","mins":<number>,"note":"<short note>"}],"note":"<one sentence for the coaches>"}`;
  const content = `Session length: ${mins} minutes. Focus: ${focus || "a mix"}. Age group: ${String(body.ask?.age || "").slice(0, 30) || "unknown"}. Players usually at training: ${Number(body.ask?.squad) || "unknown"}.${body.ask?.text ? `\nThe coach's notes: ${clip(body.ask.text, 400)}` : ""}\n\nDrills you can use:\n${JSON.stringify(drills)}`;
  const client = new Anthropic({ apiKey: KEY });
  const r = await client.beta.messages.create({ model: "claude-opus-5-5", max_tokens: 2000, output_config: { effort: "low" }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", system, messages: [{ role: "user", content }] } as any);
  if (r.stop_reason === "refusal") return { error: "refused" };
  const text = r.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim();
  const j = text.match(/\{[\s\S]*\}/); if (!j) return { error: "empty" };
  try {
    const o = JSON.parse(j[0]); const ids = new Set(drills.map((d) => d.id));
    const blocks = (Array.isArray(o.blocks) ? o.blocks : []).filter((b: any) => b && ids.has(b.id)).slice(0, 8)
      .map((b: any) => ({ id: b.id, mins: Math.max(1, Math.min(90, Math.round(Number(b.mins) || 10))), note: String(b.note || "").slice(0, 200) }));
    return blocks.length ? { blocks, note: String(o.note || "").slice(0, 300) } : { error: "empty" };
  } catch { return { error: "empty" }; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // A team sharing this project says which schema is theirs (tools/team_schema_sql.py); otherwise it's public.
    const body = await req.json().catch(() => ({}));
    // a warm copy of this function serves every team in the project, so start each request from the defaults
    US = Deno.env.get("TEAM_NAME") ?? "our team"; AGE = Deno.env.get("AGE_GROUP") ?? ""; SCORES = Deno.env.get("PUBLIC_SCORES") !== "false"; SPORT = Deno.env.get("SPORT") ?? "football";
    const schema = typeof body.schema === "string" && /^[a-z][a-z0-9_]{0,40}$/.test(body.schema) ? body.schema : "public";
    // coaches only: check the caller's sign-in against that team's coaches list
    const auth = req.headers.get("Authorization") ?? "";
    const me = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { db: { schema }, global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: ok } = await me.rpc("is_coach");
    if (!ok) return out({ error: "coaches_only" }, 403);
    if (!KEY) return out({ error: "no_key" }); // 200 so the site can read why
    db = schema === "public" ? HOME : service(schema);
    const { match, kind, team } = body;
    if (team?.name) US = String(team.name);
    if (team?.ageGroup) AGE = String(team.ageGroup);
    if (team?.publicScores === false) SCORES = false;
    if (team?.sport) SPORT = String(team.sport);
    if (kind === "session") return out(await session(body));
    if (kind === "drills") { await loadTeam(); return out(await drills(body)); }
    const { data: all, error } = await db.from("matches").select("id,date,opp,ha,venue,comp,ko,us,them,played,postponed,stage,squad,assists,potm,keepers,halves,live,report" + (rugby() ? ",kicks" : ""));
    if (error) throw error;
    // team.noScorers (TEAM.noScorers on the site): the team keeps scores but never names who scored or assisted
    if (team?.noScorers === true) (all as any[]).forEach((x) => {
      if (x.played) x.played = Object.fromEntries(Object.keys(x.played).map((n) => [n, 0]));
      x.assists = {}; if (x.kicks) x.kicks = {};
      if (x.live?.events) x.live = { ...x.live, events: x.live.events.map((e: any) => e.k === "goal" ? { ...e, n: undefined, a: undefined } : e) };
    });
    const m = (all as M[]).find((x) => x.id === match);
    if (!m) return out({ error: "not_found" }, 404);
    await loadTeam();
    if (kind === "matchday") return out(await matchday(m, all as M[], body));
    if (kind === "debrief") return out(await debrief(m, all as M[], body));
    let system = forSport(SYSTEM), content = `Write a preview of our next game from these facts:\n\n${facts(m, all as M[])}`;
    if (kind === "report") {
      const r = reportFacts(m, all as M[]);
      system = forSport(REPORT);
      // the Quick match report sends a few words from the coach (at most 600 characters)
      const notes = clip(body.notes, 600);
      content = `${r.examples.length ? r.examples.map((t, i) => `<example_report_${i + 1}>\n${t}\n</example_report_${i + 1}>`).join("\n\n") + "\n\n" : ""}Write the report for this game from these facts:\n\n${r.facts}${notes ? `\n\n<coach_notes>\n${notes}\n</coach_notes>` : ""}`;
    }
    const client = new Anthropic({ apiKey: KEY });
    const r = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content }],
    } as any);
    if (r.stop_reason === "refusal") return out({ error: "refused" }, 502);
    const text = r.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim();
    return text ? out({ text }) : out({ error: "empty" }, 502);
  } catch (e) {
    console.error(e);
    return out({ error: "failed" }, 500);
  }
});
