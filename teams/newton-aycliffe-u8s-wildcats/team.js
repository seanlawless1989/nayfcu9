// Newton Aycliffe Under 8s Wildcats (girls), set up 5 Nov 2026 (Newton Aycliffe teams are free). Lives in the NAYFC U9s Supabase project, schema na_u8_wildcats (tools/team_schema_sql.py).
self.TEAM = {
  name: "Newton Aycliffe",                       // used in scores, commentary and posts
  shortName: "Wildcats",                               // the GOAL! flash
  fullName: "Newton Aycliffe Youth Football Club",
  abbr: "NAYFC",
  ageGroup: "Under 8s",                         // no "Wildcats" suffix: Team setup's age list must match it
  ageShort: "U8s Wildcats",
  players: "girls",
  tagline: "Youth Football Club · Girls",
  appName: "NAYFC U8s Wildcats",
  siteUrl: "https://touchlinetales.club/newton-aycliffe-u8s-wildcats/",
  club: { id: "newton-aycliffe", name: "Newton Aycliffe", url: "https://touchlinetales.club/newton-aycliffe/" },
  supportName: "Touchline Tales",

  league: "Russell Foster League",
  fullTimeName: "Newton Aycliffe",              // how the team is named on Full-Time (Newton Aycliffe Youth Football Club U8 W)
  fullTimeUrl: "https://fulltime.thefa.com/fixtures.html?selectedSeason=592151960&selectedFixtureGroupAgeGroup=0&selectedDivision=182112510&selectedCompetition=0&selectedTeam=712189283",   // U8 Girls Premier Division, our team only (Open our Full-Time fixtures button)
  // fullTimeSnippet: "",                       // add the U8 W Full-Time code snippet number (lrcode) here when the club's Full-Time admin makes one: turns on the automatic checks
  assistsFrom: "2026-27",
  format: "5v5",
  halfLength: 20,
  publicScores: true,                            // 5 Nov: scores shown; the coach can switch them off in Team setup
  noScorers: true,                               // 7 Dec: scores and live scoring kept, but who scored (or assisted) is never recorded or shown
  poweredBy: true,

  colours: { club: "#2235E8", clubDeep: "#16239E", clubInk: "#FFFFFF", gold: "#FFD200", goldInk: "#1A1A1A",
             accent: "#F7A3D3", accentDeep: "#E5559F" },
  crest: "crest.png",
  sponsor: null,
  potm: { sponsor: "", logo: "", icon: "🏆", ribbon: "NAYFC U8 WILDCATS" },
  kitSponsor: null,
  kits: {
    yellow: { label: "Yellow", body: "#FFD200", trim: "#2235E8", ink: "#111111", band: "#2235E8", bandInk: "#FFFFFF" },
    blue:   { label: "Blue",   body: "#2235E8", trim: "#FFD200", ink: "#FFFFFF", band: "#FFD200", bandInk: "#111111" }
  },
  captain: "",

  hashtags: "#NAYFC #NewtonAycliffe #GirlsFootball",
  shortHashtags: "#NAYFC #GirlsFootball",
  cheer: "💙💛",
  area: { name: "Newton Aycliffe", lat: 54.618, lon: -1.572 },   // home town: match-day weather looks venues up near here
  storageKey: "nayfc-u8-wildcats"
};
