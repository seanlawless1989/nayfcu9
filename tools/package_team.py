#!/usr/bin/env python3
"""Build a ready-to-host copy of the site for another team.

    python3 tools/package_team.py teams/demo            # folder holding team.js and the team's logos
    python3 tools/package_team.py teams/demo --zip      # also make <slug>.zip next to the output folder

The team folder needs team.js (copy docs/team.js and change it) and every logo it names
(crest, sponsor, player-of-the-match and shirt-sponsor logos). Optional: badges/ with opponent
logos, and badges.json mapping a cleaned opponent name to a badge file (see BADGE_FILES in app.js).

Output goes to dist/<slug>/:
    site/       upload to the team's GitHub repository as docs/ (or any static host)
    supabase/   setup.sql for a fresh Supabase project, plus the edge functions
    SETUP.md    the steps, filled in for this team
Nothing here touches Newton Aycliffe's site or database.
"""
import argparse, json, re, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS, SQL = ROOT / "docs", ROOT / "supabase"
# Newton Aycliffe's own files that never go into another team's copy
NAYFC_ONLY = {"CNAME", "config.js", "team.js", "crest.png", "gsl.png", "coffey.jpg", "octopus.png",
              "icon-192.png", "icon-512.png", "apple-touch-icon.png", "manifest.webmanifest"}
NAYFC_DIRS = {"manager", "badges"}


def read_team(path):
    """team.js is a JavaScript object literal; node turns it into JSON so we read exactly what the browser reads."""
    js = f"global.self=global;require({json.dumps(str(path))});process.stdout.write(JSON.stringify(self.TEAM))"
    out = subprocess.run(["node", "-e", js], capture_output=True, text=True)
    if out.returncode:
        sys.exit(f"Couldn't read {path}:\n{out.stderr}")
    return json.loads(out.stdout)


def slugify(t):
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")


def logos(team):
    names = [team.get("crest") or "crest.png"]
    for k in ("sponsor", "potm", "kitSponsor"):
        if team.get(k) and team[k].get("logo"):
            names.append(team[k]["logo"])
    return list(dict.fromkeys(names))


def make_icons(crest, site, colour):
    from PIL import Image
    im = Image.open(crest).convert("RGBA")
    for size, name, pad in ((192, "icon-192.png", .08), (512, "icon-512.png", .08), (180, "apple-touch-icon.png", .1)):
        bg = Image.new("RGBA", (size, size), colour)
        inner = int(size * (1 - 2 * pad))
        c = im.copy()
        c.thumbnail((inner, inner), Image.LANCZOS)
        bg.alpha_composite(c, ((size - c.width) // 2, (size - c.height) // 2))
        bg.convert("RGB").save(site / name)


def build_site(team, src, site, keep_badges):
    shutil.copytree(DOCS, site, ignore=lambda d, names: [n for n in names if Path(d) == DOCS and (n in NAYFC_ONLY or n in NAYFC_DIRS)])
    shutil.copy(src / "team.js", site / "team.js")
    for name in logos(team):
        f = src / name
        if not f.exists():
            sys.exit(f"team.js names {name}, but {f} is missing")
        shutil.copy(f, site / name)

    colour = (team.get("colours") or {}).get("club", "#2235E8")
    make_icons(src / (team.get("crest") or "crest.png"), site, colour)
    title = f"{team['name']} {team.get('ageGroup', '')}".strip()
    (site / "manifest.webmanifest").write_text(json.dumps({
        "name": title, "short_name": team.get("appName", title), "start_url": "./", "scope": "./", "display": "standalone",
        "background_color": colour, "theme_color": colour,
        "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
                  {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
                  {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}, indent=2) + "\n")
    (site / "config.js").write_text(
        "// Supabase project details (Project Settings > API). The anon key is meant to be public;\n"
        "// the database rules decide who can change data.\n"
        "window.TEAM_CONFIG = {\n  supabaseUrl: \"https://YOUR-PROJECT.supabase.co\",\n  supabaseAnonKey: \"YOUR-ANON-KEY\",\n"
        "  // Public half of the match-alerts key pair (npx web-push generate-vapid-keys). The private half goes in the push_keys table.\n"
        "  vapidPublicKey: \"YOUR-VAPID-PUBLIC-KEY\"\n};\n")
    site_url = (team.get("siteUrl") or "").rstrip("/")
    host = re.sub(r"^https?://", "", site_url)
    if host and not host.endswith("github.io") and "/" not in host:
        (site / "CNAME").write_text(host + "\n")

    # The page's static head is what link previews (WhatsApp, Facebook) read, so write the team in.
    p = site / "index.html"
    s = p.read_text()
    age = team.get("ageGroup", "")
    swaps = [
        (r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{team.get("fullName", team["name"])} {age} results and stats">'),
        (r"<title>[^<]*</title>", f"<title>{title}</title>"),
        (r'<meta name="apple-mobile-web-app-title" content="[^"]*">', f'<meta name="apple-mobile-web-app-title" content="{team.get("appName", title)}">'),
        (r'<meta name="theme-color" content="[^"]*">', f'<meta name="theme-color" content="{colour}">'),
        (r'<h1 id="teamTitle">.*?</h1>', f'<h1 id="teamTitle">{team["name"]} <em>{age}</em></h1>'),
        (r'<p id="teamTagline">.*?</p>', f'<p id="teamTagline">{team.get("tagline", "")}</p>'),
        (r'(<img class="crest" src=")crest\.png(")', r"\g<1>" + (team.get("crest") or "crest.png") + r"\2"),
        (r'(<link rel="icon" href=")crest\.png(")', r"\g<1>" + (team.get("crest") or "crest.png") + r"\2"),
    ]
    for pat, rep in swaps:
        s, n = re.subn(pat, rep, s, count=1, flags=re.S)
        if n != 1:
            sys.exit(f"index.html has changed: couldn't find {pat}")

    # Opponent badges: Newton Aycliffe's North East set only if asked, or the team's own.
    badge_map = {}
    if keep_badges:
        shutil.copytree(DOCS / "badges", site / "badges")
        badge_map = None
    elif (src / "badges").is_dir():
        shutil.copytree(src / "badges", site / "badges")
        badge_map = json.loads((src / "badges.json").read_text()) if (src / "badges.json").exists() else {}
    p.write_text(s)
    if badge_map is not None:
        a = site / "app.js"
        s, n = re.subn(r"const BADGE_FILES=\{.*?\};", "const BADGE_FILES=" + json.dumps(badge_map) + ";", a.read_text(), count=1, flags=re.S)
        if n != 1:
            sys.exit("app.js has changed: couldn't find BADGE_FILES")
        a.write_text(s)


def build_sql(team, out):
    parts = []
    for name in ("1_schema.sql", "3_notifications.sql", "4_gallery_training.sql", "5_help_requests.sql", "6_match_updated.sql",
                 "7_team_setup.sql", "8_multi_day_tournaments.sql", "9_matchday_and_more.sql", "10_parent_login.sql", "11_rugby.sql",
                 "12_preview_alert.sql", "13_cheers.sql", "14_tournament_teams.sql", "15_tournament_squad.sql",
                 "16_availability_alerts.sql", "17_sponsors.sql", "18_player_ratings.sql", "19_player_birthdays.sql", "20_player_of_month.sql", "21_kit_sizes.sql", "22_coach_availability.sql", "23_tournament_report.sql", "24_shared_coaches.sql", "25_active_days.sql", "26_club_admin.sql", "27_my_badges.sql", "28_platform_admin.sql", "29_coach_photos.sql", "30_tournament_availability.sql", "31_fixture_change.sql", "32_fundraiser.sql", "33_team_photos.sql", "34_training_only.sql", "35_tournament_details.sql", "36_coach_own_availability.sql", "37_coach_roles.sql", "38_team_staff.sql", "39_coach_notes.sql", "40_cheer_name_required.sql", "42_formations.sql", "43_coach_invites.sql", "44_coach_extras.sql", "45_app_push.sql", "46_team_events.sql", "48_coach_views.sql", "49_app_usage.sql", "50_app_handover.sql", "51_app_handover_coach.sql", "51_footballers.sql", "52_family_messages.sql", "53_no_maybe.sql"):
        s = (SQL / name).read_text()
        s = s.replace("-- Newton Aycliffe U9s: ", f"-- {team['name']} {team.get('ageShort', '')}: ")
        if name == "3_notifications.sql":
            s = re.sub(r"https://[a-z0-9]+\.supabase\.co/functions/v1/notify", "https://YOUR-PROJECT.supabase.co/functions/v1/notify", s)
            s = re.sub(r"'Bearer eyJ[^']+'", "'Bearer YOUR-ANON-KEY'", s)
            s = s.replace("'nayfc-notify'", f"'{team.get('storageKey', 'team')}-notify'")
        if name == "4_gallery_training.sql":
            s = re.sub(r"insert into public\.training \(id, day.*?on conflict \(id\) do nothing;\n",
                       "insert into public.training (id) values (1) on conflict (id) do nothing;   -- coaches fill this in on the Training page\n", s, flags=re.S)
        if name == "7_team_setup.sql":
            # a new team starts hidden from visitors until a coach finishes Team setup, welfare sign-off included
            s += "\ninsert into public.team_settings (id, ready) values (1, false) on conflict (id) do nothing;\n"
        parts.append(f"-- ===================== {name} =====================\n" + s)
    sql = "\n".join(parts)
    for bad in ("elqwksyqwezhkekdqivn", "eyJhbGci", "Greenfield"):
        if bad in sql:
            sys.exit(f"Newton Aycliffe detail '{bad}' leaked into setup.sql")
    (out / "supabase").mkdir()
    (out / "supabase" / "setup.sql").write_text(sql)
    shutil.copytree(SQL / "functions", out / "supabase" / "functions")


SETUP = """# Setting up {title}

This folder is a complete copy of the team site for **{full}**, made from the Newton Aycliffe U9s site.
Allow about an hour. Do the steps in order.

## 1. Database (Supabase)
1. At supabase.com, create a project in the **London** region. Name it `{slug}`.
2. **Database > Extensions**: turn on `pg_cron` and `pg_net`.
3. Open `supabase/setup.sql`. Replace `coach@example.com` with the first coach's email (lower case),
   and `YOUR-PROJECT` and `YOUR-ANON-KEY` with the values from **Project Settings > API**. Paste it all into the
   **SQL Editor** and run it.
4. **Authentication > Sign In / Providers**: turn on **Allow anonymous sign-ins** (parents sign in with family codes).
5. Make the match-alerts keys: `npx web-push generate-vapid-keys`. Run
   `insert into public.push_keys (public_key, private_key) values ('<public>', '<private>');` in the SQL Editor.
   Keep the private key out of every file you upload.

## 2. Edge functions (match alerts, calendar and AI match previews and reports)
With the Supabase CLI (`supabase link --project-ref <ref>`):
```
supabase secrets set SITE_URL={site}/ TEAM_NAME="{name}" APP_NAME="{app}" TEAM_FULL_NAME="{full}" AGE_GROUP="{age}" PUBLIC_SCORES={scores} POTM_SPONSOR="{potm}" POTM_ICON="{potm_icon}" SPORT={sport}
supabase functions deploy notify
supabase functions deploy calendar --no-verify-jwt
supabase functions deploy preview
supabase functions deploy fulltime
supabase functions deploy fundraiser --no-verify-jwt
```
The pitch fundraiser takes payments only once the project has the Touchline Tales Stripe secrets
(`STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`) and the club's treasurer has linked their Stripe account from the
Fundraiser page. See supabase/functions/fundraiser/index.ts.
Then add the Touchline Tales Anthropic API key, which writes the coaches' "Suggest a preview" and "Suggest a report" drafts:
`supabase secrets set ANTHROPIC_API_KEY=<key>` (or Edge Functions > Secrets in the dashboard). Without it, those buttons
write a simple draft from the stats instead. Drafts leave out scores, results and scorers for under-7s to under-11s (FA rule).

## 3. Sign-in
**Authentication > URL Configuration**: Site URL `{site}`, and the same under Redirect URLs.
Turn on custom SMTP (**Authentication > Emails**) with a sending service; Supabase's built-in email only sends a few an hour.

## 4. The website
1. Create a GitHub repository and upload everything in `site/` into a `docs` folder.
2. Edit `docs/config.js` with the project URL, anon key and the public VAPID key.
3. **Settings > Pages**: deploy from `main`, `/docs`.{cname}
4. Open `{site}`, tap **Coach sign in** at the top of the page, and sign in with the coach email from step 1.3.

## 5. Hand over to the coach
Send the coach the link `{site}` (Coach sign in is at the top of every page). Until they finish **Team setup** (a tile on the home page once they've signed in),
only coaches can see the site. Team setup covers the club name, age group, league, format, crest, colours, kits, sponsors,
squad (first names only), fixtures, other coaches and the welfare officer's sign-off. Going live there is what opens the site
to parents. Their answers are kept in the `team_settings` table and win over `team.js`; the sign-off is in `team_signoff`.
- The club's welfare officer should agree what's public. Player photos stay coach-only until the club records
  each parent's consent; the gallery bucket is public, so only upload photos the club has consent for.
- Sign the data processing agreement with the club before any children's details go in.

Settings used for this build: format {format}, halves of {half} minutes, league "{league}".
{powered}

{scores_note}
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("team_dir", type=Path)
    ap.add_argument("--out", type=Path, default=ROOT / "dist")
    ap.add_argument("--keep-badges", action="store_true", help="include Newton Aycliffe's North East opponent badges")
    ap.add_argument("--zip", action="store_true")
    a = ap.parse_args()
    src = a.team_dir.resolve()
    team = read_team(src / "team.js")
    for k in ("name", "ageGroup", "siteUrl", "storageKey"):
        if not team.get(k):
            sys.exit(f"team.js needs a {k}")
    if "publicScores" not in team:
        sys.exit("team.js needs publicScores: true or false (the club's choice; see docs/team.js)")
    sport = team.get("sport") or "football"
    if sport not in ("football", "rugby-union", "rugby-league"):
        sys.exit("team.js sport must be football, rugby-union or rugby-league")
    rugby = sport.startswith("rugby")
    ages = [int(n) for n in re.findall(r"\d+", team["ageGroup"])]
    young = bool(ages) and 7 <= ages[0] <= 11 and not rugby
    if team["publicScores"] and young:
        print(f"Note: {team['ageGroup']} with publicScores on. FA rules don't allow U7-U11 scores, results or scorers "
              "to be published; make sure the club has chosen this.", file=sys.stderr)
    if team["storageKey"] == "nayfc" and team["name"] != "Newton Aycliffe":
        sys.exit("Give this team its own storageKey in team.js")
    slug = slugify(f"{team['name']} {team.get('ageShort', '')}")
    out = a.out / slug
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    build_site(team, src, out / "site", a.keep_badges)
    build_sql(team, out)
    site = team["siteUrl"].rstrip("/")
    host = re.sub(r"^https?://", "", site)
    (out / "SETUP.md").write_text(SETUP.format(
        title=f"{team['name']} {team.get('ageGroup', '')}".strip(), full=team.get("fullName", team["name"]), slug=slug, site=site,
        name=team["name"], app=team.get("appName", ""), age=team.get("ageGroup", ""), format=team.get("format", "5v5"),
        half=team.get("halfLength", 20), league=team.get("league", "League"),
        powered=(f'The footer shows a small "Powered by Touchline Tales" link (ref powered-{team.get("slug") or slug}); '
                 "set poweredBy: false in team.js to hide it.") if team.get("poweredBy", True) is not False else
                'The "Powered by Touchline Tales" footer link is turned off (poweredBy: false in team.js).',
        scores="true" if team["publicScores"] else "false",
        potm=(team.get("potm") or {}).get("sponsor") or "none", potm_icon=(team.get("potm") or {}).get("icon") or "🏆", sport=sport,
        scores_note=("Scores are **public**: visitors see results, scorers and " + ("try" if rugby else "goal") + " alerts."
                     + (" FA rules don't allow this for U7 to U11 teams, so the club has chosen to take that on." if young else ""))
                    if team["publicScores"] else
                    "Scores are **hidden** from visitors (" + ("the club's choice" if rugby else "FA rules for U7 to U11") + "): the public site, match alerts and calendar show "
                    "games, line-ups and awards without scores or scorers. Signed-in coaches still see and record everything. "
                    "To change it, set publicScores in docs/team.js and the PUBLIC_SCORES secret.",
        cname="" if host.endswith("github.io") else f"\n   Custom domain: `{host}` (the CNAME file is included; point the domain's DNS at GitHub Pages)."))
    if a.zip:
        shutil.make_archive(str(out), "zip", out)
        print(f"Built {out} and {out}.zip")
    else:
        print(f"Built {out}")


if __name__ == "__main__":
    main()
