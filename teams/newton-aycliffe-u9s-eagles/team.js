// Newton Aycliffe Under 9s Eagles (boys), set up 2 Dec 2026 (Newton Aycliffe teams are free). Lives in the NAYFC U9s Supabase project, schema na_u9_eagles (tools/team_schema_sql.py).
self.TEAM = {
  name: "Newton Aycliffe Eagles",                    // used in scores, commentary and posts
  shortName: "Eagles",                               // the GOAL! flash
  fullName: "Newton Aycliffe Youth Football Club",
  abbr: "NAYFC",
  ageGroup: "Under 9s",                         // no "Eagles" suffix: Team setup's age list must match it
  ageShort: "U9s Eagles",
  players: "boys",
  tagline: "Youth Football Club · Boys",
  appName: "NAYFC U9s Eagles",
  siteUrl: "https://touchlinetales.club/newton-aycliffe-u9s-eagles/",
  club: { id: "newton-aycliffe", name: "Newton Aycliffe", url: "https://touchlinetales.club/newton-aycliffe/" },
  supportName: "Touchline Tales",

  league: "Teesside Junior Football Alliance League",
  fullTimeName: "Newton Aycliffe",              // how the team is named on Full-Time (Newton Aycliffe Juniors U9)
  fullTimeUrl: "https://fulltime.thefa.com/displayTeam.html?id=306600018",
  assistsFrom: "2026-27",
  format: "7v7",
  halfLength: 20,
  publicScores: true,                            // as the other Newton Aycliffe teams; the coach can switch them off in Team setup
  poweredBy: true,

  colours: { club: "#2235E8", clubDeep: "#16239E", clubInk: "#FFFFFF", gold: "#FFD200", goldInk: "#1A1A1A",
             accent: "#8FD3FF", accentDeep: "#2E86DE" },
  crest: "crest.png",
  sponsor: null,
  potm: { sponsor: "", logo: "", icon: "🏆", ribbon: "NAYFC U9 EAGLES" },
  kitSponsor: null,
  kits: {
    yellow: { label: "Yellow", body: "#FFD200", trim: "#2235E8", ink: "#111111", band: "#2235E8", bandInk: "#FFFFFF" },
    blue:   { label: "Blue",   body: "#2235E8", trim: "#FFD200", ink: "#FFFFFF", band: "#FFD200", bandInk: "#111111" }
  },
  captain: "",

  hashtags: "#NAYFC #NewtonAycliffe #GrassrootsFootball",
  shortHashtags: "#NAYFC #Grassroots",
  cheer: "💙💛",
  area: { name: "Newton Aycliffe", lat: 54.618, lon: -1.572 },   // home town: match-day weather looks venues up near here
  storageKey: "nayfc-u9-eagles"
};
