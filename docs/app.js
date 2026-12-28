// Team site: everything parents and coaches use. Loaded by index.html after the page markup.
// Team-specific settings come from team.js and the Team setup page, never from this file.
(function(){
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let db=null, canWrite=false;
// team settings (docs/team.js)
const TEAM=window.TEAM||{},SK=TEAM.storageKey||"team",PL=TEAM.players||"players";
// pronouns for a player: "Can she make it?", "Can he make it?", or they for mixed teams
const PRN=/girl/i.test(PL)?{s:"she",p:"her",o:"her",sh:"she's",kid:"daughter"}:/boy|lad/i.test(PL)?{s:"he",p:"his",o:"him",sh:"he's",kid:"son"}:{s:"they",p:"their",o:"them",sh:"they've",kid:"child"};
// Sports (TEAM.sport): what changes between football and rugby. A site with no sport set is football, so existing sites don't change.
// Rugby keeps each player's tries where football keeps goals (matches.played), each player's kicks in matches.kicks
// ({"Mia":{"con":2,"pen":1}}, supabase/11_rugby.sql), and the score in points. Live events: {k:"goal"|"them", t:"try"|"con"|"pen"|"drop"|"pt", p:points}.
const SPORTS={
  football:{key:"football",ball:"⚽",goal:"goal",goals:"goals",Goals:"Goals",keeper:true,assists:true,pts:{}},
  "rugby-union":{key:"rugby-union",name:"rugby union",rugby:true,ball:"🏉",goal:"try",goals:"tries",Goals:"Tries",keeper:false,assists:false,
    pts:{try:5,con:2,pen:3,drop:3,pt:7},sinBin:10,formats:["15s","13s","12s","10s","9s","8s","7s","6s","5s","4s"],
    // England Rugby age grade rules: tries only to Under 10s, conversions from Under 11s, penalty and drop goals from Under 13s
    kinds:n=>n&&n<=10?[]:n&&n<=12?["con"]:["con","pen","drop"]},
  "rugby-league":{key:"rugby-league",name:"rugby league",rugby:true,league:true,ball:"🏉",goal:"try",goals:"tries",Goals:"Tries",keeper:false,assists:false,
    // a penalty try in league is 4 points and the conversion is taken in front of the posts
    pts:{try:4,con:2,pen:2,drop:1,pt:4},ptConv:true,sinBin:10,formats:["13s","11s","9s","7s","6s"],
    kinds:n=>n&&n<=9?[]:n&&n<=11?["con"]:["con","pen","drop"]}};
const NOSC=TEAM.noScorers===true;// TEAM.noScorers: the score is kept but who scored (and who assisted) is never recorded or shown
const SP=Object.assign({},SPORTS[TEAM.sport]||SPORTS.football,NOSC?{assists:false}:{}),RUGBY=!!SP.rugby;window.SPORT=SP;
const AGE_N=+((String(TEAM.ageGroup||"").match(/\d+/)||[])[0]||0);
// the kicks a team's age group plays with (TEAM.kicks overrides): "con", "pen", "drop"
const KINDS=RUGBY?(Array.isArray(TEAM.kicks)?TEAM.kicks:SP.kinds(AGE_N)):[];
const KICK={con:["Conversion","con","cons"],pen:["Penalty goal","pen","pens"],drop:["Drop goal","drop goal","drop goals"]};
const WELFARE=RUGBY?"safeguarding officer":"welfare officer";
function kicksOf(m){return m.kicks||{}}
// a player's points in one game: tries plus kicks
function ptsIn(m,n){const k=kicksOf(m)[n]||{};return (+played(m)[n]||0)*(SP.pts.try||0)+["con","pen","drop"].reduce((a,t)=>a+(+k[t]||0)*(SP.pts[t]||0),0)}
// "2 cons, 1 pen"
function kickText(k){return ["con","pen","drop"].filter(t=>+k[t]>0).map(t=>`${k[t]} ${+k[t]>1?KICK[t][2]:KICK[t][1]}`).join(", ")}
function kicksLine(m){return Object.entries(kicksOf(m)).filter(([,k])=>kickText(k)).map(([n,k])=>`${n} (${kickText(k)})`).join(", ")}
// FA rules stop U7-U11 scores, results and scorers being published; a club can switch public scores off (TEAM.publicScores=false).
// Visitors then get each game without its score or goals; coaches who sign in still see everything.
const noScores=()=>TEAM.publicScores===false&&!canWrite;
function maskScore(m){if(!m)return m;const o=Object.assign({},m,{us:null,them:null,assists:{},hidden:result(m)!=null||!!(m.live&&["live","ht","ft"].includes(m.live.status))});// hidden = played or under way, score kept back
  if(m.played)o.played=Object.fromEntries(Object.keys(m.played).map(n=>[n,0]));
  if(m.keepers)o.keepers=Object.fromEntries(Object.keys(m.keepers).map(n=>[n,0]));
  if(m.kicks)o.kicks={};
  if(m.live)o.live=Object.assign({},m.live,{events:(m.live.events||[]).filter(e=>e.k!=="goal"&&e.k!=="them").map(e=>{const x=Object.assign({},e);delete x.s;return x})});
  return o}
// TEAM.noScorers: anything a scorer could be read from (goals per player, assists, names on goal events) is dropped as the games load,
// for coaches too, so nothing older can show and saving a game writes it back without scorers
const noGoals=()=>NOSC||noScores();
function maskScorers(m){if(!m||!NOSC)return m;const o=Object.assign({},m,{assists:{}});if(m.played)o.played=Object.fromEntries(Object.keys(m.played).map(n=>[n,0]));if(m.kicks)o.kicks={};
  if(m.live&&m.live.events)o.live=Object.assign({},m.live,{events:m.live.events.map(e=>{if(e.k!=="goal")return e;const x=Object.assign({},e,{na:1});delete x.n;delete x.a;return x})});return o}
let RAW=[];const pubMatches=()=>(noScores()?RAW.map(maskScore):RAW.slice()).map(maskScorers);
const POTM=((TEAM.potm&&TEAM.potm.sponsor)?TEAM.potm.sponsor+" ":"")+"player of the match",POTM_IC=(TEAM.potm&&TEAM.potm.icon)||"🏆";
const SITE=(TEAM.siteUrl||location.origin).replace(/\/$/,""),APP=TEAM.appName||document.title,CREST=TEAM.crest||"crest.png";
const fileTag=APP.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
(function applyTeam(){const t=TEAM;if(!t.name)return;document.title=`${t.name} ${t.ageGroup||""}`.trim();
  const age=String(t.ageGroup||""),h=document.getElementById("teamTitle");if(h)h.innerHTML=`${esc(t.name)} <em>${esc(age).replace(/(\d)s\b/,'$1<span class="lc">s</span>')}</em>`;
  const tl=document.getElementById("teamTagline");if(tl)tl.textContent=t.tagline||"";
  // a club with several teams: TEAM.club = {name, url} links back to the club page (tools/package_club.py)
  if(tl&&t.club&&/^https?:\/\//.test(t.club.url||"")){const a=document.createElement("a");a.className="clublink";a.href=t.club.url;a.textContent=`All ${t.club.name||"club"} teams →`;tl.after(a)}
  // teams in the same age group that follow each other: TEAM.sisterTeams = [{name, url}] adds a link to each one's site
  const sis=(t.sisterTeams||[]).filter(x=>x&&x.name&&/^https?:\/\//.test(x.url||""));
  if(tl&&sis.length){const d=document.createElement("div");d.className="sisters";d.innerHTML=sis.map(x=>`<a class="clublink" href="${esc(x.url)}">${esc(x.name)} →</a>`).join("");tl.after(d)}
  document.querySelectorAll("[data-potm]").forEach(el=>el.textContent=POTM.charAt(0).toUpperCase()+POTM.slice(1));
  const c=t.colours||{},css={club:"--club",clubDeep:"--clubDeep",clubInk:"--clubInk",gold:"--gold",goldInk:"--goldInk"};Object.entries(css).forEach(([k,v])=>c[k]&&document.documentElement.style.setProperty(v,c[k]));
  const rgb=h=>{const m=/^#?([0-9a-f]{6})$/i.exec(h||"");return m?[0,2,4].map(i=>parseInt(m[1].substr(i,2),16)):null},set=(k,v)=>document.documentElement.style.setProperty(k,v);
  const mix=(a,b,k)=>"#"+a.map((v,i)=>Math.round(v*(1-k)+b[i]*k).toString(16).padStart(2,"0")).join("");
  const cl=rgb(c.club),gd=rgb(c.gold);if(gd)set("--goldRGB",gd.join(" "));
  // the masthead and hero use lighter and darker shades of the club colour; Newton Aycliffe's are tuned by hand in the CSS
  if(cl&&c.club.toUpperCase()!=="#2235E8"){const W=[255,255,255],K=[0,0,0];set("--clubRGB",cl.join(" "));set("--clubHi",mix(cl,W,.15));set("--clubMid",mix(cl,K,.12));set("--clubSoft",mix(cl,W,.3));set("--clubDark",mix(cl,K,.45));set("--clubDarker",mix(cl,K,.6));set("--shadowRGB",cl.map(v=>Math.round(v*.45)).join(" "))}
  document.querySelectorAll('img.crest,link[rel=icon]').forEach(el=>el.tagName==="LINK"?el.href=CREST:el.src=CREST)})();
// In the Touchline Tales app (App Store / Google Play: nayfcu9 app/), the page runs inside a native shell (Capacitor).
const NATIVE=!!(window.Capacitor&&typeof Capacitor.isNativePlatform==="function"&&Capacitor.isNativePlatform());
// Footer: a Privacy link (always) and a small "Powered by Touchline Tales" credit (unless team.js sets poweredBy: false).
// The ref names the team (TEAM.slug, or the same slug tools/package_team.py uses) so sign-ups can be traced back.
(function poweredBy(){const f=document.getElementById("siteFoot");if(!f)return;
  const slug=String(TEAM.slug||`${TEAM.name||""} ${TEAM.ageShort||""}`).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"team";
  const priv=`<button type="button" data-view="privacy" style="background:none;border:0;padding:0;font:inherit;color:var(--muted);opacity:.85;cursor:pointer">Privacy</button>`;
  const adm=TEAM.club&&TEAM.club.id&&/^https:\/\//.test(TEAM.club.url||"")?` · <a href="${esc(TEAM.club.url.replace(/\/?$/,"/"))}admin/" style="color:var(--muted)">Club admin</a>`:"";
  f.innerHTML=`<span id="footCoach"></span>`+(TEAM.poweredBy===false||NATIVE?priv:`${priv} · <a href="https://touchlinetales.club/?ref=powered-${slug}" target="_blank" rel="noopener">Powered by Touchline Tales</a>`)+adm+(NATIVE?` · <a href="https://touchlinetales.club/app/?switch" style="color:var(--muted)">Switch team</a>`:"");f.hidden=false})();
let tournaments=[], honours=[], T=null, H=null;
let matches=[], players=[], view="home", season=null, editing=null, playerView=null, oppView=null;
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const LONGM=["January","February","March","April","May","June","July","August","September","October","November","December"];
// Dates are shown the UK way, DD/MM/YYYY (Sean, 19 Dec 2026). ukDate("2026-12-20") = "20/12/2026",
// ukDate(x,{weekday:"short"}) = "Sun 20/12/2026", {weekday:"long"} = "Sunday 20/12/2026", {year:false} = "20/12".
const WDS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],WDL=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
function ukDate(v,o){if(v==null||v==="")return"";o=o||{};const d=v instanceof Date?v:new Date(/^\d{4}-\d\d-\d\d$/.test(String(v))?v+"T12:00:00":v);if(isNaN(d))return"";
  const p=n=>String(n).padStart(2,"0"),s=p(d.getDate())+"/"+p(d.getMonth()+1)+(o.year===false?"":"/"+d.getFullYear());
  return o.weekday?(o.weekday==="long"?WDL:WDS)[d.getDay()]+" "+s:s}
window.ukDate=ukDate;

function seasonOf(iso){if(!iso)return"";const y=+iso.slice(0,4),m=+iso.slice(5,7);const s=m>=7?y:y-1;return `${s}-${String((s+1)%100).padStart(2,"0")}`}
function todaySeason(){const d=new Date();return seasonOf(d.toISOString().slice(0,10))}
function result(m){if(m.us==null||m.them==null||m.us===""||m.them==="")return null;return m.us>m.them?"W":m.us===m.them?"D":"L"}
function played(m){return m.played||{}}
// opponents: names vary between sheets ("CLS", "FC", "Juniors"...), so compare on a cleaned-up key
function oppKey(n){return String(n||"").toLowerCase().replace(/\bcls\b/g,"chester le street").replace(/[^a-z0-9 ]+/g," ")
  .replace(/\b(a?fc|jfc|youth|juniors?|girls|the|c ?a|football club|club)\b/g," ").replace(/\s+/g," ").trim()}
// opposition badges: public.badges {key: oppKey(name), name, img: small PNG data URL}; coaches upload, everyone sees
// built-in club logos (docs/badges/); a coach upload for the same key replaces one
const BADGE_FILES={"beamish lionesses":"beamish-lionesses","brandon community":"brandon-community","chester le street town":"chester-le-street-town",
  "felling magpies":"felling-magpies","chester le street hilda park":"chester-le-street-hilda-park","chester le street amazons":"chester-le-street-amazons",
  "belmont united bluebirds":"belmont-united","birtley town":"birtley-town","bishop auckland":"bishop-auckland","clegwell buzzards":"clegwell",
  "darlington locomotive arrows":"darlington-locomotive","darlington locomotive rockets":"darlington-locomotive","durham united leopards":"durham-united",
  "east end":"newcastle-east-end","hartlepool divas":"fc-hartlepool","gateshead cleveland hall":"gateshead-cleveland-hall",
  "gateshead leam rangers":"leam-rangers","gateshead leam rangers boys":"leam-rangers","guisborough town":"guisborough-town",
  "heaton stannington":"heaton-stannington","hebburn":"hebburn","horden cw":"horden-cw","middleton rangers":"middleton-rangers",
  "newcastle city":"newcastle-city-juniors","north east sports sapphires":"north-east-sport-youth","rutherford":"rutherford-afc",
  "seaham reds":"seaham-afc","washington wildcats":"washington-afc","washington association":"washington-afc","washington":"washington-juniors",
  "washington united":"washington-united","wearside pinks":"wearside-fc","whickham phoenix":"whickham-fc","whitley bay sporting":"whitley-bay-sporting",
  "hebburn town":"hebburn","wearside pink":"wearside-fc","beamish panthers":"beamish-lionesses",
  "hetton":"hetton-juniors","hetton athena":"hetton-juniors","shincliffe":"shincliffe-juniors","sunderland west end":"sunderland-west-end",
  "hartlepool":"fc-hartlepool","fc hartlepool":"fc-hartlepool","harton and westoe":"harton-westoe","harton westoe":"harton-westoe",
  "consett":"consett-juniors","consett lionesses":"consett-juniors","washington athletic":"washington-athletic","washington athletic wolves":"washington-athletic",
  "whickham reds":"whickham-fc","whickham":"whickham-fc","hebburn town gold madrid":"hebburn","washington tigons":"washington-afc",
  "hartlepool lionhearts":"fc-hartlepool","seaham girls reds":"seaham-afc","washington association lionesses":"washington-afc",
  "chester le street":"chester-le-street-town","newton aycliffe":"newton-aycliffe","newton aycliffe wildcats":"newton-aycliffe","newton aycliffe pumas":"newton-aycliffe"};
const badgeDefaults=()=>Object.fromEntries(Object.entries(BADGE_FILES).map(([k,f])=>[k,`badges/${f}.png`]));
let BADGES=badgeDefaults();
async function loadBadges(){try{const {data}=await sb.from("badges").select("*");BADGES=badgeDefaults();(data||[]).forEach(r=>BADGES[r.key]=r.img)}catch(e){}}
function oppIni(n){return (n||"?").split(/\s+/).filter(w=>w&&!/^(fc|afc|the)$/i.test(w)).map(w=>w[0]).join("").slice(0,3).toUpperCase()}
// logo for an opponent: exact name first, then a saved name whose words (2+) all appear in it or the other way round
// ("whickham phoenix" -> "Whickham F.C. Youth U11 Girls Phoenix"). One-word names ("washington") never stretch to others.
function oppSub(a,b){let p=oppWords(a),q=oppWords(b);if(p.length>q.length)[p,q]=[q,p];return p.length>=2&&p.every(w=>q.includes(w))}
function badgeOf(n){const k=oppKey(n);if(BADGES[k])return BADGES[k];const f=k&&Object.keys(BADGES).find(x=>!x.startsWith("t:")&&oppSub(x,n));return f?BADGES[f]:null}
function badge(n,cls){const b=badgeOf(n);return b?`<img class="badge ${cls||""}" src="${b}" alt="">`:`<span class="badge ini ${cls||""}">${esc(oppIni(n))}</span>`}
window.oppBadge=n=>badgeOf(n);window.saveBadgeFile=(n,f)=>canWrite&&saveBadge(n,f);
function shrinkBadge(file){return new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const S=200,c=document.createElement("canvas");const k=Math.min(S/im.width,S/im.height,1);c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);ok(c.toDataURL("image/png"))};im.onerror=bad;im.src=r.result};r.onerror=bad;r.readAsDataURL(file)})}
async function saveBadge(name,file){try{const img=await shrinkBadge(file);const {error}=await sb.from("badges").upsert({key:oppKey(name),name,img});if(error)throw error;BADGES[oppKey(name)]=img;toast(`Badge saved for ${name}.`);render()}catch(e){toast("Couldn't save that badge. Try a PNG or JPG.")}}
// tournament logos live in the badges table too, under "t:" + the tournament's id
const tLogo=t=>t&&BADGES["t:"+t.id]||null;
async function saveTLogo(id,file){const t=tournaments.find(x=>x.id===id);if(!t)return;try{const img=await shrinkBadge(file);const {error}=await sb.from("badges").upsert({key:"t:"+id,name:t.name||"Tournament",img});if(error)throw error;BADGES["t:"+id]=img;toast(`Logo saved for ${t.name||"the tournament"}.`);render()}catch(e){toast("Couldn't save that logo. Try a PNG or JPG.")}}
function meetings(opp,before){return sortMatches(matches.filter(m=>result(m)&&sameOpp(m.opp,opp)&&(!before||m.date<before))).reverse()}
function scChip(m){const r=result(m);return `<span class="sc-chip ${r}" title="${esc(ukDate(m.date))} ${esc(m.comp||"")}">${r} ${m.us}–${m.them}</span>`}
window.H2H=opp=>meetings(opp,new Date().toISOString().slice(0,10));
function assistsOf(m){return m.assists||{}}
const ASSISTS_FROM=TEAM.assistsFrom||"2000-01";
function assistsTracked(s){return s>=ASSISTS_FROM}
function sortMatches(a){return a.slice().sort((x,y)=>(x.date||"").localeCompare(y.date||""))}
function seasonMatches(){return sortMatches(matches.filter(m=>!m.practice&&seasonOf(m.date)===season))}
function pname(id){return id}
// in the squad for games: not a training-only player (players.training, supabase/34_training_only.sql)
const inGames=p=>!!p&&p.current&&!p.training,gameName=n=>inGames(players.find(p=>p.name===n));
function numOf(name){const p=players.find(p=>p.name===name);return p&&p.num!=null&&p.num!==""?p.num:""}
function toast(t){const el=$("#toast");el.textContent=t;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,3500)}
function slug(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60)||"match"}

// ---------- stats ----------
function teamStats(list){const s={P:0,W:0,D:0,L:0,F:0,A:0};list.forEach(m=>{const r=result(m);if(!r)return;s.P++;s[r]++;s.F+=+m.us;s.A+=+m.them});s.GD=s.F-s.A;return s}
// keepers: {name: 1 = kept a clean sheet, 0 = in goal but conceded}. Older rows only have a single gk name.
function keepersOf(m){if(m.keepers&&Object.keys(m.keepers).length)return m.keepers;return m.gk?{[m.gk]:result(m)&&+m.them===0?1:0}:{}}
// a game counts once it has a score, is live, or its date has passed (some old games have no score recorded)
function counted(m){return (result(m)||isLive(m)||(m.date||"9")<todayLocal())&&!m.postponed&&m.stage!=="placeholder"}
function playerStats(list){list=list.filter(counted);const out={};const get=n=>out[n]||(out[n]={apps:0,ta:0,goals:0,tg:0,assists:0,potm:0,appsKnown:0,gk:0,cs:0});
  list.forEach(m=>{const pl=played(m);for(const [n,g] of Object.entries(pl)){const o=get(n);if(m.apps!==false){o.apps++;o.ta++;o.tg+=+g||0}else if(+g>0)o.apps++;o.goals+=+g||0}
    if(m.apps===false&&m.potm&&!(m.potm in pl))get(m.potm).apps++;// no team sheet: scorers and PotM definitely played
    for(const [n,a] of Object.entries(assistsOf(m)))get(n).assists+=+a||0;
    for(const [n,c] of Object.entries(keepersOf(m))){const o=get(n);o.gk++;o.cs+=+c?1:0}
    if(RUGBY)for(const [n,k] of Object.entries(kicksOf(m))){const o=get(n);["con","pen","drop"].forEach(t=>o[t]=(o[t]||0)+(+k[t]||0))}
    if(m.potm)get(m.potm).potm++; if(m.apps!==false)Object.keys(out).forEach(()=>{})});
  // rugby: points = tries plus kicks
  if(RUGBY)Object.values(out).forEach(o=>{["con","pen","drop"].forEach(t=>o[t]=o[t]||0);o.pts=o.goals*SP.pts.try+o.con*SP.pts.con+o.pen*SP.pts.pen+o.drop*SP.pts.drop});
  return out}
function seasons(){const set=new Set(matches.map(m=>seasonOf(m.date)).filter(Boolean));set.add(todaySeason());return [...set].sort().reverse()}
function appsTracked(list){return list.length>0}// scorers and PotM count as apps even without a team sheet

// ---------- views ----------
function setView(v){rpClose();if(v!=="tactics"&&document.body.classList.contains("tbfs-on"))tbFsOff();view=v;if((v!=="md"&&/[?&]match=/.test(location.search))||(v!=="tr"&&/[?&]tour=/.test(location.search))||(v!=="event"&&/[?&]event=/.test(location.search)))try{history.replaceState(null,"",location.pathname)}catch(e){}document.querySelectorAll("nav.tabs button").forEach(b=>b.setAttribute("aria-current",b.dataset.view===v?"page":"false"));if(v==="fund"){fSel=null;fundOpen()}render();window.scrollTo({top:0})}
function render(){btPaint();
  logCoachView();
  const sel=$("#season");const ss=seasons();if(!season||!ss.includes(season))season=ss[0];
  sel.innerHTML=ss.map(s=>`<option${s===season?" selected":""}>${s}</option>`).join("");
  const main=$("#main");const gv=view==="gfx";main.hidden=gv;$("#gfxView").hidden=!gv;if(gv){window.GFX&&GFX.refresh();document.body.classList.toggle("ro",!canWrite);return}
  if(view==="privacy"){main.innerHTML=privacyView();return}
  if(view==="login"&&main.querySelector("form"))return;   // a sign-in or invite form the coach is filling in: never draw over it
  if(!db||window.SETUP_WAIT){main.innerHTML=`<div class="card empty">Loading the results…</div>`;return}
  if(PRACTICE&&view!=="live"&&view!=="tl"){matches=matches.filter(m=>!m.practice);PRACTICE=null;if(LV&&LV.id==="practice")LV=null}
  if(setupPending()&&!canWrite&&view!=="login"){main.innerHTML=settingUpView();document.body.classList.toggle("ro",true);return}
  renderTicker();
  if(view==="home")main.innerHTML=(canWrite&&setupPending()?setupBanner():"")+qrHomeCard()+parentHomeCard()+abBanner()+bdHomeCard()+wrHomeCard()+myBadgeStrip()+tuHomeCard()+mxHomeCard()+fyHomeCard()+ntHomeCard()+evHomeCard()+homeView();
  else if(view==="setup")main.innerHTML=setupView();
  else if(view==="sponsors")main.innerHTML=sponsorsView();
  else if(view==="fund")main.innerHTML=fundView();
  else if(view==="ratings")main.innerHTML=ratingsView();
  else if(view==="cards")main.innerHTML=cardsView();
  else if(view==="wrap")main.innerHTML=wrView();
  else if(view==="poster")main.innerHTML=szView();
  else if(view==="certs")main.innerHTML=certsView();
  else if(view==="notices")main.innerHTML=noticesView();
  else if(view==="msgs")main.innerHTML=msgsView();
  else if(view==="event")main.innerHTML=evView();
  else if(view==="evnew"){if(!evEdit)evEdit=evBlank();view="event";main.innerHTML=evView()}
  else if(view==="splan")main.innerHTML=splanView();
  else if(view==="coaches")main.innerHTML=coachesView();
  else if(view==="insights")main.innerHTML=insightsView();
  else if(view==="kit")main.innerHTML=kitView();
  else if(view==="pom")main.innerHTML=pomView();
  else if(view==="birthdays")main.innerHTML=birthdaysView();
  else if(view==="cphotos")main.innerHTML=coachPhotosView();
  else if(view==="results")main.innerHTML=resultsView();
  else if(view==="fixtures")main.innerHTML=fixturesView();
  else if(view==="honours")main.innerHTML=honoursView();
  else if(view==="review")main.innerHTML=reviewView();
  else if(view==="live")main.innerHTML=liveView();
  else if(view==="tl")main.innerHTML=tlView();
  else if(view==="md")main.innerHTML=mdView();
  else if(view==="reports")main.innerHTML=reportsView();
  else if(view==="qrep")main.innerHTML=qrView();
  else if(view==="tr")main.innerHTML=trView();
  else if(view==="more")main.innerHTML=moreView();
  else if(view==="pick")main.innerHTML=pickView();
  else if(view==="avail")main.innerHTML=availView();
  else if(view==="availall")main.innerHTML=availAllView();
  else if(view==="tavail")main.innerHTML=tavView();
  else if(view==="msg")main.innerHTML=msgChase?chaseView():msgView();
  else if(view==="alerts")main.innerHTML=alertsView();
  else if(view==="app")main.innerHTML=appView();
  else if(view==="gallery")main.innerHTML=PHOTOS_ON?galleryView():homeView();
  else if(view==="calendar")main.innerHTML=calendarView();
  else if(view==="training")main.innerHTML=trainingView();
  else if(view==="tactics")main.innerHTML=tacticsView();
  else if(view==="drills")main.innerHTML=drillsView();
  else if(view==="formation")main.innerHTML=fmView();
  else if(view==="design")main.innerHTML=ddD?designerView():(view="drills",drillsView());
  else if(view==="votes")main.innerHTML=votesView();
  else if(view==="parents")main.innerHTML=parentsView();
  else if(view==="matchday")main.innerHTML=matchdayView();
  else if(view==="ftimport")main.innerHTML=ftView();
  else if(view==="ssimport")main.innerHTML=ssView();
  else if(view==="help")main.innerHTML=helpView();
  else if(view==="book")main.innerHTML=bookView();
  else if(view==="medals")main.innerHTML=medalsView();
  else if(view==="footy")main.innerHTML=fyView();
  else if(view==="tnew"||view==="tedit")main.innerHTML=tFormView();
  else if(view==="hnew"||view==="hedit")main.innerHTML=hFormView();
  else if(view==="players")main.innerHTML=playerView?playerDetail(playerView):playersView()+staffShow();
  else if(view==="squad")main.innerHTML=squadView();
  else if(view==="opps")main.innerHTML=oppView?oppDetail(oppView):oppsView();
  else if(view==="new"||view==="edit")main.innerHTML=formView();
  document.body.classList.toggle("ro",!canWrite);
  if(me)medalCheck();if(me)fyCheck();
  paintCards();if(view==="poster")szPaint();
}

// a tournament we've entered whose games aren't on the site yet comes before the next match when it's sooner
function nextTournament(before){const today=todayLocal();return tournaments.filter(t=>t.date&&tEnd(t)>=today&&!tGames(t).some(isFixture)&&(!before||t.date<before)).sort((a,b)=>a.date.localeCompare(b.date))[0]}
function tHeroHtml(t){const d=new Date(t.date+"T12:00:00");const days=Math.max(0,Math.round((d-new Date(todayLocal()+"T12:00:00"))/864e5));
  const ini=(t.name||"?").split(/\s+/).filter(w=>!/^(the|of)$/i.test(w)).map(w=>w[0]).join("").slice(0,3).toUpperCase()||"🏆";
  const cd=days===0?"Today":days===1?"Tomorrow":`In ${days} days`;
  return `<section class="hero"><div class="kick">Next up · Tournament</div>
    <div class="vs"><div class="side"><img src="${CREST}" alt=""><span>${esc(TEAM.name)}</span></div><div class="mid"><b>🏆</b><span>Tournament</span></div><div class="side">${tLogo(t)?`<img src="${tLogo(t)}" alt="">`:`<span class="ini">${esc(ini)}</span>`}<span>${esc(t.name||"Tournament")}</span></div></div>
    <div class="meta"><span class="pill cd">${cd}</span><span class="pill">${tDays(t).length>1?esc(tRange(t,true)):ukDate(d,{weekday:"short"})}</span>${t.venue?`<a class="pill" href="${tMaps(t)}" target="_blank" rel="noopener">📍 ${esc(t.venue)} · Map</a>`:""}${TMD(t).meet?`<span class="pill">🕘 Meet ${esc(TMD(t).meet)}</span>`:""}${TMD(t).kit?`<span class="pill">👕 ${esc(kitLabel(TMD(t).kit))}</span>`:""}${tWx(t)?`<span class="pill">${esc(tWx(t))}</span>`:""}</div>
    ${TMD(t).notice?`<div class="hpv">📣 ${esc(TMD(t).notice)}</div>`:""}<div class="hpv">${tSquad(t).length?`Squad: ${esc(tSquad(t).join(", "))}. `:""}${esc(tTeamsLine(t))}${tGames(t).length?"Games and kick-off times are on the Fixtures page.":"We're entered. Games and kick-off times to follow."}${t.notes?` ${esc(clip(t.notes,140))}`:""}</div>
    ${canWrite||!tSquad(t).length?heroAv("t:"+t.id):""}<div class="btns"><button class="btn gold" data-tour="${esc(t.id)}">🏆 Tournament details</button><button class="btn ghost" data-view="alerts">🔔 Match alerts</button></div></section>`}
function heroHtml(){const live=liveNow().find(m=>m.live.status!=="ft");const nm=live?null:nextFixture(),tn=live?null:nextTournament(nm&&nm.date);if(tn)return tHeroHtml(tn);const m=live||nm;if(!m)return "";
  const d=new Date(m.date+"T12:00:00");const days=Math.round((d-new Date(todayLocal()+"T12:00:00"))/864e5);
  const ini=(m.opp||"?").split(/\s+/).filter(w=>!/^(fc|afc|the)$/i.test(w)).map(w=>w[0]).join("").slice(0,3).toUpperCase();
  const us=`<div class="side"><img src="${CREST}" alt=""><span>${esc(TEAM.name)}</span></div>`,them=`<div class="side">${window.oppBadge(m.opp)?`<img src="${window.oppBadge(m.opp)}" alt="">`:`<span class="ini">${esc(ini)}</span>`}<span>${esc(m.opp)}</span></div>`;
  const home=m.ha!=="A";const h=meetings(m.opp,m.date);
  const mid=live?`<div class="mid"><b>${m.us??0}–${m.them??0}</b><span>${m.live.status==="ht"?"Half time":"Live "+minuteOf(m.live)}</span></div>`:`<div class="mid"><b>${m.ko?esc(m.ko):"VS"}</b><span>${m.ko?"Kick-off":"Kick-off TBC"}</span></div>`;
  const cd=live?"🔴 Live now":days===0?"Today":days===1?"Tomorrow":`In ${days} days`;
  return `<section class="hero"><div class="kick">${live?"Live now":"Next match"} · ${esc(compName(m.comp||""))}</div>
    <div class="vs">${home?us:them}${mid}${home?them:us}</div>
    <div class="meta"><span class="pill cd">${cd}</span><span class="pill">${ukDate(d,{weekday:"short"})}</span>${!live&&MDX(m).meet?`<span class="pill">🕘 Meet ${esc(MDX(m).meet)}</span>`:""}${!live&&MDX(m).kit&&kitLabel(MDX(m).kit)?`<span class="pill">👕 ${esc(kitLabel(MDX(m).kit))}</span>`:""}${m.venue?(live?`<span class="pill">📍 ${esc(m.venue)}</span>`:`<a class="pill" href="${mapsUrl(m)}" target="_blank" rel="noopener">📍 ${esc(m.venue)} · Map</a>`):""}${m.ha==="A"||m.ha==="H"?`<span class="pill">${m.ha==="A"?"Away":"Home"}</span>`:m.venue?"":`<span class="pill">Venue TBC</span>`}${!live&&wxText(m)?`<span class="pill">${esc(wxText(m))}</span>`:""}</div>
    ${!live&&h.length?`<div class="h2hrow">Last time: ${h.slice(0,3).map(scChip).join(" ")}</div>`:""}
    ${!live&&hasPreview(m)?`<div class="hpv"><b>Match preview:</b> ${esc(clip(m.preview,170))}</div>`:""}
    ${live?"":heroAv(avKey(m))}<div class="btns">${live?`<button class="btn gold" data-tl="${esc(m.id)}">Follow live</button>`:hasPreview(m)?`<button class="btn gold" data-md="${esc(m.id)}">📰 Read preview</button>`:""}${days<=1||live?`<button class="btn gold" data-mday="${esc(m.id)}">📣 Matchday</button>`:""}<button class="btn ghost" data-view="alerts">🔔 Match alerts</button></div></section>`}

// ---------- matchday-first home + bottom tabs (12 Dec 2026) ----------
// The next game's Yes/Maybe/No sits in the home hero: a parent answers for their own children there and then; a coach
// sees how many have answered plus their own answer. "This week" lists every game, tournament, training and event in
// the next 7 days with the family's answer. On phones the top tab strip becomes 5 app-style tabs at the bottom.
function heroAv(id){const k=` data-mid="${esc(id)}"`;
  if(canWrite){const a=AV[id]||{},c={yes:0,maybe:0,no:0};Object.values(a).forEach(v=>{if(c[v]!=null)c[v]++});const w=String(id).startsWith("t:")?0:avWaiting(id).length;
    return `<div class="hav"><div class="hav-c">Availability: ✅ ${c.yes} ❔ ${c.maybe} ❌ ${c.no}${w?` ⏳ ${w} to answer`:""} <button class="mini" data-avset="${esc(id)}">See answers</button></div>${cavBox(id)}</div>`}
  const all=myKids(),kids=all.filter(gameName);
  if(!all.length)return PL_ON?`<div class="hav"><button class="btn ghost" data-avset="${esc(id)}">Can your ${esc(PRN.kid)} make it?</button></div>`:"";
  return kids.length?`<div class="hav trav">${kids.map(n=>avRow(n,(AV_MINE[id]||{})[n],"av",false,k,`Can ${esc(n)} make it?`)).join("")}</div>`:""}
function wkChip(src,id,kids){if(!kids.length)return "";const v=kids.map(n=>(src[id]||{})[n]);if(v.some(x=>!x))return `<span class="wk-st wkask">Reply</span>`;
  const u=[...new Set(v)];return u.length>1?`<span class="wk-st">Answered</span>`:`<span class="wk-st ${u[0]}">${u[0]==="yes"?"Yes":u[0]==="no"?"No":"Maybe"}</span>`}
function weekCard(){const t0=todayLocal(),lim=new Date(Date.now()+7*864e5).toLocaleDateString("en-CA"),kids=canWrite?[]:myKids(),gk=kids.filter(gameName),L=[];
  const row=(date,attr,title,sub,chip)=>L.push({date,html:`<button class="wk-row" ${attr}><span class="wk-d"><small>${esc(new Date(date+"T12:00:00").toLocaleDateString("en-GB",{weekday:"short"}))}</small><b>${+date.slice(8)}</b></span><span class="wk-t"><b>${title}</b><span>${sub}</span></span>${chip||""}</button>`});
  matches.filter(m=>!m.practice&&!m.hidden&&!m.postponed&&!result(m)&&!m.tournament_id&&m.comp!=="Tournament"&&m.stage!=="placeholder"&&m.date>=t0&&m.date<=lim).forEach(m=>
    row(m.date,`data-md="${esc(m.id)}"`,esc((m.ha==="A"?"at ":"v ")+m.opp),esc([compName(m.comp||""),m.ko,(m.venue||"").split(",")[0]].filter(Boolean).join(" · ")),wkChip(AV_MINE,m.id,gk)));
  tournaments.filter(t=>t.date&&tEnd(t)>=t0&&t.date<=lim).forEach(t=>row(t.date<t0?t0:t.date,`data-tour="${esc(t.id)}"`,"🏆 "+esc(t.name||"Tournament"),esc([TMD(t).meet?"Meet "+TMD(t).meet:"",(t.venue||"").split(",")[0]].filter(Boolean).join(" · ")),wkChip(AV_MINE,"t:"+t.id,gk)));
  if(TR)trUpcoming(3).filter(x=>x.iso<=lim).forEach(x=>row(x.iso,`data-view="training"`,x.off?"No training":"Training",esc(x.off?"Not on this week":`${clock(TR.start)} to ${clock(TR.finish)}${TR.venue?" · "+TR.venue.split(",")[0]:""}`),x.off||!TAV_ON?"":wkChip(TAV_MINE,x.iso,kids)));
  if(EV_ON)evComing().filter(x=>x.date<=lim).forEach(x=>row(x.date,`data-evopen="${esc(x.id)}"`,`${evIc(x)} ${esc(x.title)}`,esc([evTime(x),(x.venue||"").split(",")[0]].filter(Boolean).join(" · ")),x.rsvp?wkChip(AV_MINE,"e:"+x.id,kids):""));
  if(!L.length)return "";L.sort((a,b)=>a.date.localeCompare(b.date));
  return `<section class="card wk"><h3>This week</h3>${L.map(x=>x.html).join("")}${!canWrite&&gk.length?`<p class="hint" style="margin:8px 0 0">Tap a game to answer, or <button class="mini" data-view="availall">answer every game on one page</button></p>`:""}</section>`}
// the More tab: every page on the site as tiles (coaches see their tools too)
function moreView(){return `<div class="stack">${homeMenu(true)}${canWrite?`<div class="btns"><button class="btn ghost" data-view="tactics">📋 Tactics board</button><button class="btn ghost" data-view="drills">🏃 Drills</button></div>`:""}</div>`}
const BT_SVG={home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',fixtures:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',players:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5c2.6 0 4.6 1.6 5.4 4.5"/>',gallery:'<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',results:'<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8"/>',more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'};
function btPaint(){let n=document.getElementById("btabs");if(!n){n=document.createElement("nav");n.id="btabs";n.className="btabs";n.setAttribute("aria-label","Main sections");document.body.appendChild(n);document.body.classList.add("bt-on")}
  const tabs=[["home","Home"],["fixtures","Fixtures"],["results","Results"],["players","Players"],["more","More"]],
    grp={home:["home"],fixtures:["fixtures","md","tr","matchday","avail","availall","tavail","tl","event"],players:["players","squad","medals","cards"],results:["results","reports"]},
    cur=(tabs.find(([v])=>(grp[v]||[v]).includes(view))||["more"])[0];
  n.hidden=view==="live";document.body.classList.toggle("bt-hide",view==="live");
  const h=tabs.map(([v,l])=>`<button data-view="${v}"${v===cur?' aria-current="page"':""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${BT_SVG[v]}</svg><span>${l}</span></button>`).join("");if(n.innerHTML!==h)n.innerHTML=h}

const HOME_ITEMS=[["matchday","📣","Matchday","The next game: when, where, kit and the squad"],["notices","📌","Noticeboard","News and notes from the coaches"],["fixtures","📅","Fixtures","Next games, kick-off times and venues"],["results",SP.ball,"Results","Every score, scorer and player of the match"],["reports","📝","Match reports","Write-ups from the coaches"],["players",/girl/i.test(PL)?"👧":/boy|lad/i.test(PL)?"👦":"🧒","Players",`${RUGBY?"Tries, points":"Goals"}, games and awards for each ${PL.replace(/s$/,"")}`],["medals","🏅","Medals",`Badges the ${PL} win across the season`],["cards","🃏","Player cards","A football card for every player"],["certs","📜","Certificates","Print one when a player reaches a level"],["alerts","🔔","Match alerts",`Kick-off, ${SP.goals} and full time on your phone`],["parents","👪","Parents","Sign in with your family code"],["app","📲","Get the app","On your home screen, like any other app"],["calendar","🗓️","Add to calendar","Every game in your phone's calendar"],["training","🏃","Training","When, where and what to bring"],["gallery","📸","Photos","Match-day photos and videos"],["honours","🏆","Honours","Trophies and tournaments we've won"],["review","📊","Season review","Records and milestones"],["wrap","🎁","Wrapped","The year as a story to tap through"],["opps","🆚","Opponents","Our record against every team"],["squad","👕","Squad","Players, coaches and shirt numbers"]];
const HOME_COACH=[["new","➕","Add a match","Fixture or result"],["qrep","⚡","Quick match report","Score, scorers and notes in. Report and picture out"],["tupd","📲","Send a team update","An alert to every family's phone"],["gfx","🎨","Graphics","Posts for Facebook and WhatsApp"],["book","📒","Sticker book","Print the season book"],["poster","🖼️","Season posters","Team and player posters to print"],["tnew","🏅","Tournament","Add a tournament day"],["evnew","🎉","Add an event","Party, presentation night, fundraiser"],["sponsors","🤝","Sponsors","Logos and links on the home page"],["fund","💷","Fundraiser","Sell squares on a virtual pitch"],["pom","🏅","Player of the month","Pick the star, make the poster"],["ratings","⭐","Player ratings","Scores out of 10, coaches only"],["splan","🗒️","Session plans","Plan training from the drills library"],["coaches","👥","Coaches","Who can do what"],["insights","📊","Data hub","Stats and charts, coaches only"],["birthdays","🎂","Birthdays","Reminders, coaches only"],["kit","📏","Kit sizes","Shirts, shorts and socks for ordering kit"],["cphotos","🔒","Coach photos","Private photos and videos, coaches only"],["msgs","💬","Messages","Families message the coaches"],["share","📣","Tell another coach","Know a team that would like this? Send them a link"],["help","🛟","Help and changes","Ask for a fix or a change"]];
function homeMenu(more){const tile=([v,ic,t,d],c)=>{if(v==="wrap")t=wrYear()+" Wrapped";if(v==="training"&&TR)d=`Every ${TR.day} ${clock(TR.start)}, ${TR.venue.split(",")[0]}`;if(v==="parents"&&myKids().length)d="Signed in for "+myKids().join(" and ");if(noScores())d=({results:"Every game and "+POTM,players:`Games and awards for each ${PL.replace(/s$/,"")}`,alerts:"Kick-off, half time and full time on your phone",opps:"Every team we play",review:"Appearances and milestones"})[v]||d;else if(NOSC)d=({results:"Every score and "+POTM,players:`Games and awards for each ${PL.replace(/s$/,"")}`})[v]||d;return `<button class="hm-tile${c}" data-view="${v}"><span class="ic">${ic}</span><b>${t}</b><span>${esc(d)}</span></button>`};
  const pics=GAL.filter(galOk),openPolls=POLLS.filter(pollOpen);
  if(openPolls.length||canWrite)HOME_ITEMS.some(x=>x[0]==="votes")||HOME_ITEMS.splice(4,0,["votes","🗳️","Votes",`${RUGBY?"Try":"Goal"} of the month and more`]);
  const fi=HOME_ITEMS.findIndex(x=>x[0]==="fund");if(fLive()){const t=["fund","💷","Fundraiser","Get your name on our pitch"];if(fi<0)HOME_ITEMS.splice(1,0,t)}else if(fi>=0)HOME_ITEMS.splice(fi,1);
  const vt=HOME_ITEMS.find(x=>x[0]==="votes");if(vt)vt[3]=openPolls.length?`${openPolls.length} vote${openPolls.length>1?"s":""} open now`:`${RUGBY?"Try":"Goal"} of the month and more`;
  return `${more?"":'<div class="hm-home">'}<h2 class="sect">${more?"Everything on the site":"What's on the site"}</h2><div class="hm-tiles">${HOME_ITEMS.filter(x=>(x[0]!=="app"||!alStandalone())&&(x[0]!=="gallery"||(PHOTOS_ON&&GAL_DB))&&(x[0]!=="parents"||(PL_ON&&!canWrite))&&(x[0]!=="wrap"||wrOk())).map(x=>tile(x,"")).join("")}${fyTiles()}${canWrite?(hasSetup()?[...HOME_COACH,["setup","🛠️","Team setup","Name, colours, squad and coaches"]]:HOME_COACH).filter(x=>crCan(x[0])&&(x[0]!=="share"||!window.DEMO)).map(x=>tile(x," coach")).join(""):""}</div>${more?"":"</div>"}${galWaiting().length?`<section class="card" style="margin-top:12px"><b>⚑ ${galWaiting().length} photo${galWaiting().length>1?"s":""} to look at.</b> A family asked for ${galWaiting().length>1?"them":"it"} to come down. <button class="mini" data-view="gallery">Check now</button></section>`:""}${!more&&pics.length?`<h2 class="sect">Latest photos</h2>${albums(4)}<div class="btns" style="margin-top:10px"><button class="btn ghost" data-view="gallery">All photos (${pics.length})</button></div>`:""}`}
// ---------- Wrapped: the year in review as a tap-through story (22 Dec 2026) ----------
// A story of full-screen cards for the calendar year, made only from what's already on the site: games, goals, assists,
// player of the match, keepers, tournaments, training and photos. A year usually spans two seasons (Jan-Jul and Aug-Dec).
// Who sees it: coaches (team + every player) and signed-in families (team + their own child). Never visitors.
// Scores, results and scorers are left out when the team keeps scores back (TEAM.publicScores false) or never records
// scorers (TEAM.noScorers), for coaches too, so the picture a coach shares never carries them.
// Home card from 10 December to the end of January, and always under More (December shows this year, other months last year).
let WR=null;
const wrYear=()=>{const d=new Date();return d.getMonth()===11?d.getFullYear():d.getFullYear()-1};
const wrOk=()=>!!(canWrite||myKids().length);
const wrScores=()=>TEAM.publicScores!==false&&!noScores();
const wrGoalsOn=()=>wrScores()&&!noGoals();
const WR_MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const wrMonth=iso=>WR_MON[+String(iso).slice(5,7)-1]||"";
function wrGames(y){y=String(y||wrYear());return sortMatches(matches.filter(m=>!m.practice&&String(m.date||"").startsWith(y)&&counted(m)&&!isFixture(m)&&(result(m)||Object.keys(played(m)).length||m.potm)))}
function wrHomeCard(){if(!wrOk())return "";const d=new Date(),on=(d.getMonth()===11&&d.getDate()>=10)||d.getMonth()===0;if(!on)return "";
  const y=wrYear(),g=wrGames(y);if(g.length<3)return "";const ss=[...new Set(g.map(m=>seasonOf(m.date)))];
  return `<section class="card wrhome"><div><b>🎁 Your ${y} Wrapped</b><span>${g.length} games${ss.length>1?` across ${ss.length} seasons`:""}. Tap through the year${myKids().length?`, then ${esc(myKids().join(" and "))}'s own story`:""}.</span></div><button class="btn gold" data-wr="team">Watch</button></section>`}
function wrView(){const y=wrYear();if(!wrOk())return `<div class="card empty stack"><p style="margin:0">${y} Wrapped is for the team's families and coaches.</p>${PL_ON?`<button class="btn gold" data-view="parents">Sign in with your family code</button>`:""}</div>`;
  const g=wrGames(y);if(!g.length)return `<div class="card empty">No games in ${y} yet, so there's nothing to wrap up.</div>`;
  const kids=canWrite?players.filter(inGames).map(p=>p.name).sort((a,b)=>a.localeCompare(b)):myKids();
  return `<div class="stack"><section class="card stack wrpick"><h2 style="margin:0">🎁 ${y} Wrapped</h2>
    <p class="hint" style="margin:0">The year told as a story: tap the right of the screen to go on, the left to go back. ${canWrite?`Coaches can watch every ${esc(PL.replace(/s$/,""))}'s story. Families see the team's and their own child's.`:"Only the team's families and coaches can see it."}</p>
    <button class="btn gold wrbig" data-wr="team">▶ The team's ${y}</button>
    ${kids.length?`<h2 class="sect" style="margin:6px 0 0">${canWrite?`Each ${esc(PL.replace(/s$/,""))}'s story`:"Your own story"}</h2><div class="wrkids">${kids.map(n=>`<button class="btn ghost" data-wr="p|${esc(n)}">▶ ${esc(n)}</button>`).join("")}</div>`:""}</section></div>`}

// ---- the cards ----
function wrPal(){const c=TEAM.colours||{},club=c.club||"#2235E8",deep=c.clubDeep||szMixW(club,"#000000",.35),gold=c.gold||"#FFD200",acc=c.accentDeep||c.accent||"#E5559F",soft=c.accent||szMixW(club,"#FFFFFF",.55),night=szMixW(deep,"#000000",.55);
  return {club,deep,gold,acc,soft,night,grad:`linear-gradient(160deg,${club},${deep})`,grad2:`linear-gradient(160deg,${deep},${night})`}}
function szMixW(a,b,k){const rgb=h=>{const m=/^#?([0-9a-f]{6})$/i.exec(h||"");return m?[0,2,4].map(i=>parseInt(m[1].substr(i,2),16)):[34,53,232]};return "#"+rgb(a).map((v,i)=>Math.round(v*(1-k)+rgb(b)[i]*k).toString(16).padStart(2,"0")).join("")}
function wrInk(bg){const m=/#([0-9a-f]{6})/i.exec(bg||"");if(!m)return "#FFFFFF";const [r,g,b]=[0,2,4].map(i=>parseInt(m[1].substr(i,2),16));return (r*.299+g*.587+b*.114)/255>.6?"#14182E":"#FFFFFF"}
const wrBar=(n,v,max,col,sh)=>`<div class="wrrow">${sh?wrShirt(wrNum(n),26):""}<span class="nm">${esc(n)}</span><span class="bar"><b style="width:${max?Math.max(3,v/max*100):0}%;background:${col}"></b></span><span class="v">${v}</span></div>`;
const wrTop=(o,k,f)=>Object.entries(o).map(([n,s])=>[n,f(s)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,k);
const wrPct=(a,b)=>b?Math.round(a/b*100):0;
const wrPlural=(n,w,ws)=>`${n} ${n===1?w:(ws||w+"s")}`;
// ---- pictures: the kids' own cartoon footballers, the team's kit, opponents' pins, team photos, simple drawings ----
const wrAv=(n,o)=>{try{if(typeof fyLoad==="function")fyLoad();let lk=fyLook(n);if(o&&o.gloves)lk=Object.assign({},lk,{hands:"g-keeper"});return fyAvatar(lk,o||{})}catch(e){return ""}};
function wrShirt(num,w){let K;try{K=fyKitCols()}catch(e){K={shirt:"#2235E8",trim:"#FFD200",ink:"#fff"}}
  return `<svg class="wrshirt" viewBox="-4 -4 108 100" width="${w||28}" aria-hidden="true"><path d="M30 0Q50 12 70 0L100 16 92 40 80 35 80 92 20 92 20 35 8 40 0 16Z" fill="${K.shirt}" stroke="rgba(0,0,0,.3)" stroke-width="4"/><path d="M30 0Q50 12 70 0L64 0Q50 8 36 0Z" fill="${K.trim}"/><text x="50" y="72" text-anchor="middle" font-family="Archivo Black,Arial Black,sans-serif" font-size="40" fill="${K.ink}">${esc(String(num==null?"":num))}</text></svg>`}
const wrNum=n=>{try{return numOf(n)}catch(e){return ""}};
function wrDots(list,n,P,sc){return `<div class="wrdots" aria-hidden="true">${list.map(m=>{const r=sc?result(m):null,on=n?(n in played(m)||m.potm===n):true;
  const bg=!on?"transparent":r==="W"?P.gold:r==="D"?"#ffffff":r==="L"?"rgba(255,255,255,.35)":seasonOf(m.date)===seasonOf(list[list.length-1].date)?P.gold:"#ffffff";
  return `<i style="background:${bg};${on?"":"box-shadow:inset 0 0 0 2px rgba(127,127,127,.55)"}">${n&&on&&+played(m)[n]>0&&wrGoalsOn()?"⚽":""}</i>`}).join("")}</div>`}
const WR_PITCH=`<svg class="wrpitch" viewBox="0 0 200 300" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2"><rect x="10" y="10" width="180" height="280"/><line x1="10" y1="150" x2="190" y2="150"/><circle cx="100" cy="150" r="30"/><rect x="55" y="10" width="90" height="45"/><rect x="55" y="245" width="90" height="45"/></g></svg>`;
const wrTrophy=c=>`<svg class="wrtrophy" viewBox="0 0 120 140" aria-hidden="true"><path d="M30 18H12a18 18 0 0 0 20 28M90 18h18a18 18 0 0 1-20 28" stroke="${c}" stroke-width="8" fill="none"/><path d="M28 6h64v36a32 32 0 0 1-64 0z" fill="${c}"/><path d="M40 14v26a20 20 0 0 0 10 17" stroke="rgba(255,255,255,.55)" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="52" y="72" width="16" height="24" fill="${c}"/><rect x="34" y="94" width="52" height="12" rx="3" fill="${c}"/><rect x="24" y="106" width="72" height="22" rx="4" fill="rgba(0,0,0,.35)"/></svg>`;
const wrGoalFrame=(inner)=>`<div class="wrgoal"><svg viewBox="0 0 240 120" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="wrnet" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 0L12 12M12 0L0 12" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/></pattern></defs><rect x="8" y="8" width="224" height="112" fill="url(#wrnet)"/><path d="M8 120V8H232V120" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round"/></svg><div class="wrgk">${inner}</div></div>`;
function wrPhotos(y,k){if(typeof GAL==="undefined")return [];return (GAL||[]).filter(p=>galOk(p)&&String(p.created||"").startsWith(String(y))&&(p.thumb||!isVid(p))).slice(-k).reverse()}
const wrCollage=(ph,cls)=>`<div class="wrcollage ${cls||""}" aria-hidden="true">${ph.map((p,i)=>`<img data-galimg="${esc(p.thumb||p.path)}" alt="" style="--r:${[-7,5,-3,8,-5,3][i%6]}deg">`).join("")}</div>`;
const wrConfetti=P=>`<div class="wrconf" aria-hidden="true">${Array.from({length:26},(_,i)=>`<i style="left:${(i*37)%100}%;background:${[P.gold,"#fff",P.soft,P.club][i%4]};animation-delay:${(i%9)*.35}s;animation-duration:${3+(i%5)*.6}s"></i>`).join("")}</div>`;
async function wrPaintPics(){if(!WR)return;const im=[...WR.el.querySelectorAll("img[data-galimg]")];if(!im.length)return;try{await galSign(im.map(i=>i.dataset.galimg))}catch(e){}im.forEach(i=>{const u=galSrc(i.dataset.galimg);if(u)i.src=u;else i.remove()})}

function wrTeamDeck(y){const P=wrPal(),list=wrGames(y),N=list.length,sc=wrScores(),gl=wrGoalsOn(),ps=playerStats(list),ss=[...new Set(list.map(m=>seasonOf(m.date)))].sort();
  const bySeason=ss.map(s=>{const l=list.filter(m=>seasonOf(m.date)===s);return {s,l,st:teamStats(l)}}),st=teamStats(list),C=[];
  const team=`${esc(TEAM.name||"")} ${esc(TEAM.ageShort||TEAM.ageGroup||"")}`.trim(),kids=PL.replace(/s$/,"");
  const ph=wrPhotos(y,5),sqd=players.filter(inGames).slice(0,12).map(p=>p.name);
  C.push({bg:P.grad,h:`<small>${team}</small>${ph.length>=3?wrCollage(ph,"top"):`<div class="wrcrest"><img src="${esc(CREST)}" alt=""></div><div class="wrheads">${sqd.map(n=>`<span>${wrAv(n,{head:true,w:58})}</span>`).join("")}</div>`}<div class="big" style="margin-top:auto">${y}</div><h2 style="color:${P.gold}">Wrapped</h2><p>${ss.length>1?`${ss.length===2?"Two":ss.length} seasons. One year.`:"One year."} Let's look back at it all.</p><p style="margin-top:auto"><small>Tap to start</small></p>`});
  C.push({bg:P.gold,h:`${WR_PITCH}<small>This year you played</small><div class="big">${N}</div><h2>games</h2>${wrDots(list,null,{gold:P.club,soft:P.soft,club:P.club},false)}<div style="margin-top:auto">${bySeason.length>1?bySeason.map((x,i)=>wrBar(x.s,x.l.length,N,i?P.club:P.deep)).join(""):""}</div><p>${bySeason.length>1?`${bySeason[0].s} finished in ${wrMonth(bySeason[0].l[bySeason[0].l.length-1].date)}. ${bySeason[1].s} kicked off in ${wrMonth(bySeason[1].l[0].date)}.`:`Every one of them counted.`}</p>`});
  if(gl&&st.F>0){const mo=WR_MON.map((m,i)=>list.filter(x=>+x.date.slice(5,7)===i+1).reduce((a,x)=>a+(+x.us||0),0)),best=Math.max(...mo),bi=mo.indexOf(best);
    C.push({bg:P.club,h:`<div class="wrball" aria-hidden="true">${SP.ball}</div><small>And you scored</small><div class="big">${st.F}</div><h2>${SP.goals}</h2><p>${WR_MON[bi]} was the best month: <b>${best}</b> ${best===1?SP.goal:SP.goals}.</p><div class="wrmonths">${mo.map((v,i)=>`<div class="${i===bi?"hot":""}"><span>${v||""}</span><b style="height:${best?v/best*100:0}%;background:${i===bi?"#fff":P.gold}"></b>${WR_MON[i][0]}</div>`).join("")}</div>`})}
  if(sc&&bySeason.length>1&&bySeason.every(x=>x.st.P>=3)){const [a,b]=bySeason.slice(-2),wa=wrPct(a.st.W,a.st.P),wb=wrPct(b.st.W,b.st.P),up=wb>wa||(wb===wa&&b.st.GD>a.st.GD),gd=v=>v>0?"+"+v:v<0?"−"+(-v):"0";
    C.push({bg:P.night,h:`${up?`<svg class="wrarrow" viewBox="0 0 150 110" aria-hidden="true"><path d="M8 100 L48 66 L76 80 L132 22" fill="none" stroke="${P.gold}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M104 16 L140 12 L136 48" fill="none" stroke="${P.gold}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`:""}<small>Season on season</small><h2 style="margin-top:8px">${up?`The ${esc(PL)} levelled up`:"Two seasons side by side"}</h2><div class="wrvs"><div><small>${a.s}</small><div class="big">${wa}%</div><small>games won</small></div><div class="now"><small>${b.s}</small><div class="big">${wb}%</div><small>games won</small></div><div><small>${SP.goal==="try"?"Points":"Goal"} difference</small><div class="big">${gd(a.st.GD)}</div></div><div class="now"><small>${SP.goal==="try"?"Points":"Goal"} difference</small><div class="big">${gd(b.st.GD)}</div></div></div><p style="margin-top:auto">${b.st.W} win${b.st.W===1?"":"s"} in ${b.s} so far, ${b.st.W>a.st.W?`more than all of ${a.s} (${a.st.W})`:`after ${a.st.W} in ${a.s}`}.</p>`})}
  const sco=wrTop(ps,3,s=>s.goals);
  if(gl&&sco.length){const order=sco.length===3?[sco[1],sco[0],sco[2]]:sco.length===2?[sco[1],sco[0]]:[sco[0]],hi=[150,110,80],cols=[P.gold,"#FFFFFF",szMixW(P.soft,"#FFFFFF",.4)];
    C.push({bg:P.acc,h:`<small>${SP.goal==="try"?"Top try scorers":"Golden boot race"}</small><h2 style="margin-top:8px">Your top scorers</h2><p>${sco.length>1&&sco[0][1]-sco[1][1]<=3?`${esc(sco[0][0])} and ${esc(sco[1][0])} were neck and neck all year.`:`${esc(sco[0][0])} led the way with ${sco[0][1]}.`}</p><div class="wrpod">${order.map(x=>{const i=sco.indexOf(x);return `<div class="wrstep"><span class="wrav">${wrAv(x[0],{pose:i?"stand":"up",w:i?84:104})}</span><div style="background:${cols[i]};height:${hi[i]}px;color:${wrInk(cols[i])}"><div class="g">${x[1]}</div><div class="n">${esc(x[0])}</div></div></div>`}).join("")}</div>`})}
  const ast=wrTop(ps,4,s=>s.assists),astT=Object.values(ps).reduce((a,s)=>a+s.assists,0);
  if(gl&&SP.assists&&astT>0)C.push({bg:P.night,h:`<span class="wrcorner">${wrAv(ast[0][0],{w:120})}</span><small>Goals made for a teammate</small><div class="big" style="color:${P.gold}">${astT}</div><h2>assists</h2><div style="margin-top:auto">${ast.map(([n,v])=>wrBar(n,v,ast[0][1],P.gold,1)).join("")}</div><p><b>${esc(ast[0][0])}</b> set up ${wrPlural(ast[0][1],SP.goal,SP.goals)}${ps[ast[0][0]].goals?` and scored ${ps[ast[0][0]].goals}`:""}.</p>`});
  const ap=wrTop(ps,5,s=>s.apps);
  if(ap.length)C.push({bg:P.gold,h:`<span class="wrcorner low">${wrAv(ap[0][0],{w:96})}</span><small>Never missed a beat</small><h2 style="margin-top:8px">Always there</h2><div style="margin-top:auto">${ap.map(([n,v])=>wrBar(n,v,N,P.club,1)).join("")}</div><p><b>${esc(ap[0][0])}</b> played ${ap[0][1]} of ${N} games.${ap[1]?` <b>${esc(ap[1][0])}</b> ${ap[1][1]}.`:""}</p>`});
  const gk=wrTop(ps,3,s=>s.gk),cs=sc?list.filter(m=>result(m)&&+m.them===0).length:0;
  if(SP.keeper&&gk.length)C.push({bg:P.deep,h:`<small>Behind the gloves</small>${cs?`<div class="big">${cs}</div><h2>clean sheet${cs===1?"":"s"}</h2>`:`<h2 style="margin-top:8px">Brave in goal</h2>`}${wrGoalFrame(gk.map(([n])=>wrAv(n,{gloves:1,pose:"stand",w:gk.length>2?70:86})).join(""))}<div class="wrgrid three">${gk.map(([n,v])=>`<div><div class="big">${v}</div><small>games in goal<br><b>${esc(n)}</b></small></div>`).join("")}</div><p>${Object.values(ps).filter(s=>s.gk).length} ${esc(PL)} took a turn in goal.</p>`});
  const tr=(tournaments||[]).filter(t=>String(t.date||"").startsWith(String(y))&&String(t.date)<=todayLocal()).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  if(tr.length){const won=tr.filter(t=>String(t.trophy||"").trim()),pot={};tr.forEach(t=>{if(t.potm)pot[t.potm]=(pot[t.potm]||0)+1});const pt=Object.entries(pot).sort((a,b)=>b[1]-a[1])[0],busy={};list.forEach(m=>busy[m.date]=(busy[m.date]||0)+1);const bd=Object.entries(busy).sort((a,b)=>b[1]-a[1])[0];
    C.push({bg:P.club,h:`<span class="wrcorner">${wrTrophy(P.gold)}</span><small>Tournament days</small><div class="big">${tr.length}</div><h2>tournament${tr.length===1?"":"s"}</h2><div class="wrlist">${(won.length?won:tr).slice(0,4).map(t=>`<div><b>${/winner|champion|cup|shield|plate|trophy/i.test(t.trophy||"")&&!/runner/i.test(t.trophy||"")?"🏆":t.trophy?"🥈":"⚽"} ${esc(t.name)}</b><small>${t.trophy?esc(t.trophy)+" · ":""}${wrMonth(t.date)}</small></div>`).join("")}</div><p style="margin-top:auto">${pt?`<b>${esc(pt[0])}</b> was player of the tournament${pt[1]>1?` ${pt[1]} times`:""}. `:""}${bd&&bd[1]>2?`Busiest day: ${esc(bd[0].slice(8,10)+"/"+bd[0].slice(5,7))}, ${bd[1]} games.`:""}</p>`})}
  const pm={};list.forEach(m=>{if(m.potm)pm[m.potm]=(pm[m.potm]||0)+1});const sq=players.filter(inGames).map(p=>p.name),all=sq.length>2&&sq.every(n=>pm[n]);
  if(Object.keys(pm).length)C.push({bg:P.soft,h:`<small>${POTM_IC} ${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}</small><h2 style="margin-top:8px">${all?`Every ${esc(kids)} won it`:`${Object.keys(pm).length} different winners`}</h2><p>${all?`All ${sq.length} ${esc(PL)} in the squad were picked at least once this year.`:"Picked by the coaches for effort, attitude and big moments."}</p><div class="wrfaces">${Object.entries(pm).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([n,v])=>`<span>${wrAv(n,{head:true,w:62})}<b>${POTM_IC}${v}</b><small>${esc(n)}</small></span>`).join("")}</div>`});
  if(sc){const w=list.filter(m=>result(m)==="W").sort((a,b)=>(b.us-b.them)-(a.us-a.them)||b.us-a.us).slice(0,4);
    if(w.length>=2)C.push({bg:P.night,h:`<small>The ones we'll talk about</small><h2 style="margin-top:8px">Biggest wins</h2><div class="wrlist">${w.map(m=>`<div class="wrpinrow">${typeof fyPin==="function"?fyPin(m.opp||"?",46):""}<span><b style="color:${P.gold}">${m.us}–${m.them}</b><small>v ${esc(m.opp||"")} · ${wrMonth(m.date)}</small></span></div>`).join("")}</div>`})}
  const pics=(GAL||[]).filter(p=>galOk(p)&&String(p.created||"").startsWith(String(y))).length;
  if(pics>=5)C.push({bg:P.deep,h:`<small>The touchline joined in</small><div class="big">${pics}</div><h2>photos and videos</h2><p>Added by families and coaches, so every ${esc(kids)} has the year to look back on.</p>${wrCollage(wrPhotos(y,6),"grid")}`});
  const outro=[[N,"games"]];if(gl&&st.F)outro.push([st.F,SP.goals]);if(tr.length)outro.push([tr.length,tr.length===1?"tournament":"tournaments"]);if(Object.keys(pm).length)outro.push([Object.keys(pm).length,"winners "+POTM_IC]);
  C.push({bg:`linear-gradient(160deg,${P.club},${P.night})`,share:{title:"What a year",file:`${TEAM.name||""} ${TEAM.ageShort||""}`,stats:outro,team:sqd},h:`${wrConfetti(P)}<small>That's a wrap</small><div class="wrsquad">${sqd.map(n=>`<span>${wrAv(n,{pose:"up",w:62})}</span>`).join("")}</div><div class="big" style="color:${P.gold}">${outro[1]?outro[1][0]:N}</div><h2>${outro.slice(0,2).map(([v,l])=>`${v} ${esc(l)}`).reverse().join(". ")}. 1 team.</h2><p>Thanks to every parent, carer and coach on the touchline. Here's to ${y+1}.${TEAM.cheer?" "+esc(TEAM.cheer):""}</p><button class="wrshare" data-wrshare>Save for WhatsApp</button>`});
  return C}

function wrPlayerDeck(y,n){const P=wrPal(),list=wrGames(y),N=list.length,sc=wrScores(),gl=wrGoalsOn(),ss=[...new Set(list.map(m=>seasonOf(m.date)))].sort(),all=playerStats(list),me=all[n]||{apps:0,goals:0,assists:0,potm:0,gk:0,cs:0},C=[];
  const per=ss.map(s=>{const l=list.filter(m=>seasonOf(m.date)===s);return {s,n:l.length,st:playerStats(l)[n]||{apps:0,goals:0}}});
  const pt=(tournaments||[]).filter(t=>String(t.date||"").startsWith(String(y))&&t.potm===n).length;
  const tdays=(canWrite&&ATT)?Object.keys(ATT).filter(d=>d.startsWith(String(y))&&ATT[d].length):[],tme=tdays.filter(d=>ATT[d].includes(n)).length;
  const rank=(k)=>Object.values(all).filter(s=>s[k]>me[k]).length+1;
  C.push({bg:`linear-gradient(160deg,${P.acc},${P.deep})`,h:`<small>${esc(TEAM.name||"")} ${esc(TEAM.ageShort||"")}</small><div class="wrhero">${wrAv(n,{w:190})}</div><div class="wrnumname">${wrShirt(wrNum(n),44)}</div><div class="big wrname">${esc(n)}'s</div><h2 style="color:${P.gold}">${y} Wrapped</h2><p>Your year in ${SP.key==="football"?"football":"rugby"}, card by card.</p><p style="margin-top:auto"><small>Tap to start</small></p>`});
  C.push({bg:P.gold,h:`${WR_PITCH}<small>You pulled on the shirt</small><div class="big">${me.apps}</div><h2>time${me.apps===1?"":"s"}</h2>${wrDots(list,n,{gold:P.club,soft:P.soft,club:P.club},false)}<small>Every dot is a game this year: filled ones are yours${gl&&me.goals?", ⚽ where you scored":""}.</small><div style="margin-top:auto">${per.length>1?per.map((x,i)=>wrBar(x.s,x.st.apps,x.n,i?P.club:P.deep)).join(""):""}</div><p>That's ${wrPct(me.apps,N)}% of every game the team played this year.</p>`});
  if(gl&&me.goals){const [a,b]=per.length>1?per.slice(-2):[null,per[0]];
    C.push({bg:P.club,h:`<span class="wrcorner big2">${wrAv(n,{pose:"up",w:130})}</span><small>You scored</small><div class="big">${me.goals}</div><h2>${me.goals===1?SP.goal:SP.goals}</h2>${a?`<div class="wrvs" style="margin-top:auto"><div><small>${a.s}</small><div class="big">${a.st.goals}</div></div><div class="now"><small>${b.s}</small><div class="big">${b.st.goals}</div></div></div>`:""}<p>${rank("goals")===1?`More than anyone else in the team. 🥇`:a&&b.st.goals>a.st.goals?`Already more than last season, and there's lots still to play.`:`Number ${rank("goals")} in the team this year.`}</p>`})}
  if(gl&&SP.assists&&me.assists)C.push({bg:P.night,h:`<span class="wrcorner">${wrShirt(wrNum(n),110)}</span><small>Goals you made for a teammate</small><div class="big" style="color:${P.gold}">${me.assists}</div><h2>assist${me.assists===1?"":"s"}</h2><p>${rank("assists")===1?"The team's top playmaker.":"Great teams share the ball."}</p>`});
  if(SP.keeper&&me.gk)C.push({bg:P.deep,h:`<small>Brave enough to go in goal</small><div class="big">${me.gk}</div><h2>game${me.gk===1?"":"s"} with the gloves</h2>${wrGoalFrame(wrAv(n,{gloves:1,w:96}))}${sc&&me.cs?`<p>Including <b>${wrPlural(me.cs,"clean sheet")}</b>.</p>`:`<p>Every team needs someone willing to stand between the posts.</p>`}`});
  if(me.potm)C.push({bg:P.soft,h:`<span class="wrcorner">${wrTrophy(P.deep)}</span><small>${POTM_IC} ${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}</small><div class="big">${me.potm}</div><h2>time${me.potm===1?"":"s"}</h2><p>${pt?`And player of the tournament ${pt>1?pt+" times":"once"} too.`:"Picked by the coaches for your effort and attitude."}</p>`});
  else if(pt)C.push({bg:P.soft,h:`<small>Tournament day</small><div class="big">${pt}</div><h2>player of the tournament</h2><p>The coaches' pick on the big day.</p>`});
  if(tdays.length>=3&&tme)C.push({bg:P.night,h:`<small>Training this year</small><div class="big">${tme}/${tdays.length}</div><h2>sessions</h2><p>${tme===tdays.length?"Never missed one. That's how you get better.":"Turning up is half the battle."}</p>`});
  const top=k=>Object.values(all).every(s=>s[k]<=me[k]);
  const pw=SP.keeper&&me.gk>=Math.max(3,me.apps*.3)?["The wall","More games in goal than almost anyone"]:gl&&me.goals>=3&&top("goals")?["Goal machine","Defenders saw you coming and still couldn't stop you"]:gl&&me.assists>=3&&rank("assists")<=2?["The playmaker","You made goals happen for everyone else"]:me.apps>=N*.85?["Ever-present","The team could always count on you"]:gl&&me.goals>=5?["Finisher","When the chance came, you took it"]:me.potm>=2?["Big-game player","When it mattered, you turned up"]:["Team player","Every game, every run, every week"];
  const stats=[[me.apps,"games"]];if(gl&&me.goals)stats.push([me.goals,me.goals===1?SP.goal:SP.goals]);if(gl&&me.assists)stats.push([me.assists,me.assists===1?"assist":"assists"]);if(me.potm)stats.push([me.potm,POTM_IC]);if(me.gk&&stats.length<4)stats.push([me.gk,"in goal"]);
  C.push({bg:`linear-gradient(160deg,${P.club},${P.night})`,share:{title:n,sub:pw[0],stats,av:n},h:`${wrConfetti(P)}<small>Your ${y} superpower</small><div class="wrhero sm">${wrAv(n,{pose:"up",w:150})}</div><h2 class="wrpow" style="color:${P.gold}">${pw[0]}</h2><p>${pw[1]}.</p><div class="wrchips">${stats.map(([v,l])=>`<span>${v} ${esc(l)}</span>`).join("")}</div><button class="wrshare" data-wrshare>Save for WhatsApp</button>`});
  return C}

// ---- the story player ----
function wrOpen(who){const y=wrYear();if(!wrOk())return;let deck;
  if(who==="team")deck=wrTeamDeck(y);else{const n=who.slice(2);if(!canWrite&&!myKids().includes(n))return;deck=wrPlayerDeck(y,n)}
  if(!deck||deck.length<2){toast("Not enough games this year for a story yet.");return}
  wrClose();const el=document.createElement("div");el.id="wr";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label",`${y} Wrapped`);
  el.innerHTML=`<div class="wrbox"><div class="wrbars"></div><div class="wrtop"><img src="${esc(CREST)}" alt=""><span>${esc(who==="team"?`${TEAM.name||""} ${TEAM.ageShort||""}`.trim():who.slice(2))} · ${y} Wrapped</span><button class="wrx" data-wrpause aria-label="Pause">❚❚</button><button class="wrx" data-wrclose aria-label="Close">✕</button></div><div class="wrstage" aria-live="polite"></div><button class="wrtap l" data-wrgo="-1" aria-label="Previous card"></button><button class="wrtap r" data-wrgo="1" aria-label="Next card"></button></div>`;
  document.body.appendChild(el);document.body.classList.add("wr-on");
  WR={el,deck,i:0,t0:0,paused:matchMedia("(prefers-reduced-motion: reduce)").matches,who,y,raf:0};wrDraw();WR.raf=requestAnimationFrame(wrTick);el.querySelector("[data-wrclose]").focus()}
function wrClose(){if(!WR)return;cancelAnimationFrame(WR.raf);WR.el.remove();WR=null;document.body.classList.remove("wr-on")}
const WR_DUR=6000;
function wrDraw(){const c=WR.deck[WR.i],bg=c.bg,ink=/gradient/.test(bg)?"#FFFFFF":wrInk(bg);
  WR.el.querySelector(".wrstage").innerHTML=`<div class="wrslide${matchMedia("(prefers-reduced-motion: reduce)").matches?"":" anim"}" style="background:${bg};color:${ink}">${c.h}</div>`;
  WR.el.querySelector(".wrbars").innerHTML=WR.deck.map((_,k)=>`<i><b style="width:${k<WR.i?100:0}%"></b></i>`).join("");
  WR.el.querySelector(".wrtop").style.color=ink;WR.el.querySelector("[data-wrpause]").textContent=WR.paused?"▶":"❚❚";WR.t0=performance.now();WR.prog=0;wrPaintPics()}
function wrGo(k){if(!WR)return;const n=WR.i+k;if(n<0){WR.i=0;wrDraw();return}if(n>=WR.deck.length){WR.paused=true;WR.prog=1;wrBarSet();WR.el.querySelector("[data-wrpause]").textContent="▶";return}WR.i=n;wrDraw()}
function wrBarSet(){const b=WR.el.querySelector(".wrbars").children[WR.i];if(b)b.firstChild.style.width=WR.prog*100+"%"}
function wrTick(now){if(!WR)return;if(WR.paused)WR.t0=now-WR.prog*WR_DUR;else{WR.prog=Math.min(1,(now-WR.t0)/WR_DUR);wrBarSet();if(WR.prog>=1&&WR.i<WR.deck.length-1)wrGo(1);else if(WR.prog>=1)WR.paused=true}
  WR.raf=requestAnimationFrame(wrTick)}
// the last card as a picture to share (1080 x 1350, fits WhatsApp and Instagram)
async function wrShare(){if(!WR)return;const c=WR.deck[WR.deck.length-1].share;if(!c)return;const P=wrPal(),W=1080,H=1350,cv=document.createElement("canvas");cv.width=W;cv.height=H;const x=cv.getContext("2d");
  try{await Promise.all(['80px "Archivo Black"','800 30px Archivo'].map(f=>document.fonts&&document.fonts.load(f)))}catch(e){}
  const F=(px,w)=>`${w||""} ${px}px ${w?'Archivo,Arial,sans-serif':'"Archivo Black","Arial Black",Arial,sans-serif'}`.trim();
  const g=x.createLinearGradient(0,0,W*.6,H);g.addColorStop(0,P.club);g.addColorStop(1,P.night);x.fillStyle=g;x.fillRect(0,0,W,H);
  x.strokeStyle="rgba(255,255,255,.06)";x.lineWidth=40;for(let k=-H;k<W+H;k+=120){x.beginPath();x.moveTo(k,0);x.lineTo(k+H*.5,H);x.stroke()}
  try{const im=await pcImg(CREST),s=Math.min(150/im.width,150/im.height);x.fillStyle="#fff";x.beginPath();x.arc(150,160,100,0,7);x.fill();x.drawImage(im,150-im.width*s/2,160-im.height*s/2,im.width*s,im.height*s)}catch(e){}
  const fit=(s,px,max,w)=>{x.font=F(px,w);while(px>20&&x.measureText(s).width>max){px-=2;x.font=F(px,w)}return px};
  x.fillStyle="rgba(255,255,255,.8)";x.font=F(34,800);x.fillText(`${TEAM.name||""} ${TEAM.ageShort||""}`.trim().toUpperCase(),290,150);x.fillStyle=P.gold;x.font=F(44);x.fillText(`${WR.y} WRAPPED`,290,205);
  x.fillStyle="#fff";fit(c.title.toUpperCase(),130,c.av?W-440:W-160);x.fillText(c.title.toUpperCase(),80,420);
  if(c.sub){x.fillStyle=P.gold;fit(c.sub.toUpperCase(),72,c.av?W-440:W-160);x.fillText(c.sub.toUpperCase(),80,510)}
  const svgIm=async s=>{try{const d=document.createElement("div");d.innerHTML=s;const e=d.querySelector("svg");if(!e)return null;e.setAttribute("width","400");e.setAttribute("height","524");return await pcImg("data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(e)))}catch(e){return null}};
  if(c.av){const im=await svgIm(wrAv(c.av,{pose:"up"}));if(im)x.drawImage(im,W-330,60,250,328)}
  const st=c.stats.slice(0,4),cw=(W-160-30)/2;st.forEach(([v,l],i)=>{const a=80+(i%2)*(cw+30),b=580+Math.floor(i/2)*300;x.fillStyle="rgba(255,255,255,.12)";x.beginPath();x.roundRect?x.roundRect(a,b,cw,260,30):x.rect(a,b,cw,260);x.fill();
    x.fillStyle="#fff";fit(String(v),150,cw-40);x.fillText(String(v),a+36,b+170);x.fillStyle="rgba(255,255,255,.85)";fit(String(l).toUpperCase(),34,cw-60,800);x.fillText(String(l).toUpperCase(),a+36,b+225)});
  x.fillStyle="rgba(255,255,255,.7)";x.font=F(28,600);x.fillText(`Here's to ${WR.y+1}`,80,H-60);if(TEAM.poweredBy!==false){x.textAlign="right";x.fillText("Made with Touchline Tales",W-80,H-60);x.textAlign="left"}
  const blob=await new Promise(r=>cv.toBlob(r,"image/png")),name=`${c.file||c.title}-${WR.y}-wrapped`.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".png",f=new File([blob],name,{type:"image/png"});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:`${WR.y} Wrapped`});return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast("Picture saved.")}
document.addEventListener("click",e=>{const t=e.target.closest("[data-wr],[data-wrgo],[data-wrclose],[data-wrpause],[data-wrshare]");if(!t)return;
  if(t.dataset.wr){e.preventDefault();wrOpen(t.dataset.wr);return}if(!WR)return;e.preventDefault();
  if(t.dataset.wrshare!=null){e.stopPropagation();wrShare().catch(()=>toast("Couldn't make the picture on this phone."));return}
  if(t.dataset.wrclose!=null){wrClose();return}
  if(t.dataset.wrpause!=null){WR.paused=!WR.paused;if(!WR.paused&&WR.prog>=1&&WR.i===WR.deck.length-1){WR.i=0;wrDraw();return}t.textContent=WR.paused?"▶":"❚❚";return}
  wrGo(+t.dataset.wrgo)});
document.addEventListener("keydown",e=>{if(!WR)return;if(e.key==="Escape")wrClose();else if(e.key==="ArrowRight")wrGo(1);else if(e.key==="ArrowLeft")wrGo(-1)});

function homeView(){if(noScores())return homeNoScores();
  const list=seasonMatches(),t=teamStats(list),ps=playerStats(list);
  const done=list.filter(result);const last=done.slice(-6);
  const flagged=list.filter(m=>m.check).length;
  const scorers=Object.entries(ps).filter(([,o])=>o.goals>0).sort((a,b)=>b[1].goals-a[1].goals||a[0].localeCompare(b[0]));
  const assisters=Object.entries(ps).filter(([,o])=>o.assists>0).sort((a,b)=>b[1].assists-a[1].assists||a[0].localeCompare(b[0]));
  const potms=Object.entries(ps).filter(([,o])=>o.potm>0).sort((a,b)=>b[1].potm-a[1].potm||a[0].localeCompare(b[0]));
  const max=scorers[0]?.[1].goals||1;
  const latest=done[done.length-1];
  const upcoming=list.filter(m=>!result(m)&&!m.postponed&&m.date>=new Date().toISOString().slice(0,10))[0];
  const lg=list.filter(m=>m.comp==="League"),lt=teamStats(lg),lps=playerStats(lg),ldone=lg.filter(result);
  const lsc=Object.entries(lps).filter(([,o])=>o.goals>0).sort((a,b)=>b[1].goals-a[1].goals||a[0].localeCompare(b[0]));const lmax=lsc[0]?.[1].goals||1;
  const lnext=lg.filter(m=>!result(m)&&!m.postponed&&m.date>=new Date().toISOString().slice(0,10))[0];
  const REC=t=>`<div class="record">${[["P","Played",""],["W","Won","w"],["D","Drawn","d"],["L","Lost","l"],["F","Scored",""],["A","Conceded",""],["GD",RUGBY?"Points diff":"Goal diff",""]].map(([k,l,c])=>`<div class="rec ${c}"><b>${k==="GD"&&t.GD>0?"+":""}${t[k]}</b><span>${l}</span></div>`).join("")}</div>`;
  return `<div class="stack">
  ${flagged&&canWrite?`<div class="note">${flagged} match${flagged>1?"es need":" needs"} checking. Look for the orange tag on the Results page.</div>`:""}
  ${homeLive()||heroHtml()}${weekCard()}
  ${homeMenu()}${pomHome()}
  <h2 class="sect"><span class="ctag c-league">${LEAGUE_NAME}</span> ${season}</h2>
  <section class="card"><h3>${LEAGUE_NAME} record</h3>${REC(lt)}
      ${ldone.length?`<div style="margin-top:12px" class="btns"><span class="hint">Form</span><div class="form">${ldone.slice(-6).map(m=>`<span class="chip ${result(m)}" title="${esc(m.opp)} ${m.us}-${m.them}">${result(m)}</span>`).join("")}</div></div>`:""}</section>
  <div class="cols">
    <section class="card">${ldone.length?`<h3>Latest ${LEAGUE_NAME} result</h3>${matchRow(ldone[ldone.length-1])}`:""}
      ${lnext?`<h3 style="margin-top:14px">Next ${LEAGUE_NAME} game</h3>${matchRow(lnext)}`:""}</section>
    ${NOSC?"":`<section class="card"><h3>${LEAGUE_NAME} ${RUGBY?"try scorers":"goalscorers"}</h3>${lsc.length?`<table class="lb"><tbody>${lsc.map(([n,o])=>`<tr class="click" data-player="${esc(n)}"><td>${esc(n)}</td><td style="width:55%"><div class="bar"><i style="width:${Math.max(6,o.goals/lmax*100)}%"></i><b>${o.goals}</b></div></td></tr>`).join("")}</tbody></table>`:`<p class="hint">No league ${SP.goals} yet.</p>`}</section>`}
  </div>
  <h2 class="sect">All games ${season} <span class="hint">league, cup, friendlies and tournaments</span></h2>
  <section class="card"><h3>Overall record</h3>
    <div class="record">
      ${[["P","Played",""],["W","Won","w"],["D","Drawn","d"],["L","Lost","l"],["F","Scored",""],["A","Conceded",""],["GD",RUGBY?"Points diff":"Goal diff",""]].map(([k,l,c])=>`<div class="rec ${c}"><b>${k==="GD"&&t.GD>0?"+":""}${t[k]}</b><span>${l}</span></div>`).join("")}
    </div>
    ${last.length?`<div style="margin-top:12px" class="btns"><span class="hint">Form</span><div class="form">${last.map(m=>`<span class="chip ${result(m)}" title="${esc(m.opp)} ${m.us}-${m.them}">${result(m)}</span>`).join("")}</div></div>`:""}
  </section>
  <div class="cols">
    <section class="card"><h3>Latest result, any competition</h3>${latest?matchRow(latest):`<p class="hint">No results yet this season.</p>`}
      ${(tn=>tn?`<h3 style="margin-top:14px">Next up</h3>${tCard(tn)}`:upcoming?`<h3 style="margin-top:14px">Next up</h3>${matchRow(upcoming)}`:"")(nextTournament(upcoming&&upcoming.date))}</section>
    ${(ms=>ms.length?`<section class="card"><h3>Recent milestones</h3>${ms.map(msRow).join("")}</section>`:"")(milestones().filter(x=>(x.date||"")>=new Date(Date.now()-60*864e5).toISOString().slice(0,10)).slice(0,6))}
    ${recentMedalsCard()}
    ${NOSC?"":`<section class="card"><h3>Top ${RUGBY?"try ":""}scorers, all games</h3>${scorers.length?`<table class="lb"><tbody>${scorers.slice(0,8).map(([n,o])=>`<tr class="click" data-player="${esc(n)}"><td>${esc(n)}</td><td style="width:55%"><div class="bar"><i style="width:${Math.max(6,o.goals/max*100)}%"></i><b>${o.goals}</b></div></td></tr>`).join("")}</tbody></table>`:`<p class="hint">No ${SP.goals} logged yet.</p>`}</section>`}
    ${RUGBY&&!NOSC?(pp=>`<section class="card"><h3>Top points scorers</h3>${pp.length?`<table class="lb"><tbody>${pp.slice(0,8).map(([n,o])=>`<tr class="click" data-player="${esc(n)}"><td>${esc(n)}</td><td style="width:55%"><div class="bar"><i style="width:${Math.max(6,o.pts/pp[0][1].pts*100)}%"></i><b>${o.pts}</b></div></td></tr>`).join("")}</tbody></table>`:`<p class="hint">No points logged yet.</p>`}</section>`)(Object.entries(ps).filter(([,o])=>o.pts>0).sort((a,b)=>b[1].pts-a[1].pts||a[0].localeCompare(b[0]))):""}
    ${SP.assists&&assistsTracked(season)?`<section class="card"><h3>Top assists</h3>${assisters.length?`<table class="lb"><tbody>${assisters.slice(0,8).map(([n,o])=>`<tr class="click" data-player="${esc(n)}"><td>${esc(n)}</td><td style="width:55%"><div class="bar"><i style="width:${Math.max(6,o.assists/assisters[0][1].assists*100)}%"></i><b>${o.assists}</b></div></td></tr>`).join("")}</tbody></table>`:`<p class="hint">No assists logged yet.</p>`}</section>`:""}
    <section class="card"><h3>${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}</h3>${potms.length?`<table class="lb"><tbody>${potms.map(([n,o])=>`<tr class="click" data-player="${esc(n)}"><td>${esc(n)}</td><td><span class="potm">${POTM_IC.repeat(Math.min(o.potm,6))}</span> <b>${o.potm}</b></td></tr>`).join("")}</tbody></table>`:`<p class="hint">No awards logged yet.</p>`}</section>
  </div>${fundStrip()}${sponsorStrip()}</div>`;
}

function homeNoScores(){const list=seasonMatches(),ps=playerStats(list);
  const done=list.filter(m=>!isFixture(m)&&!m.postponed),upcoming=list.filter(isFixture).filter(m=>!m.postponed&&!isLive(m))[0];
  const potms=Object.entries(ps).filter(([,o])=>o.potm>0).sort((a,b)=>b[1].potm-a[1].potm||a[0].localeCompare(b[0]));
  return `<div class="stack">${homeLive()||heroHtml()}${weekCard()}${homeMenu()}${pomHome()}
  <h2 class="sect">${esc(season)} season</h2>
  <div class="cols">
    <section class="card"><h3>Recent games</h3>${done.length?done.slice(-3).reverse().map(matchRow).join(""):`<p class="hint">No games played yet this season.</p>`}
      ${(tn=>tn?`<h3 style="margin-top:14px">Next up</h3>${tCard(tn)}`:upcoming?`<h3 style="margin-top:14px">Next up</h3>${matchRow(upcoming)}`:"")(nextTournament(upcoming&&upcoming.date))}</section>
    ${(ms=>ms.length?`<section class="card"><h3>Recent milestones</h3>${ms.map(msRow).join("")}</section>`:"")(milestones().filter(x=>(x.date||"")>=new Date(Date.now()-60*864e5).toISOString().slice(0,10)).slice(-5).reverse())}
    ${recentMedalsCard()}
    <section class="card"><h3>${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}</h3>${potms.length?`<table class="lb"><tbody>${potms.map(([n,o])=>`<tr class="click" data-player="${esc(n)}"><td>${esc(n)}</td><td style="text-align:right"><b>${o.potm}</b></td></tr>`).join("")}</tbody></table>`:`<p class="hint">None yet.</p>`}</section>
  </div><p class="hint">${RUGBY?"Scores and scorers aren't shown publicly for this age group, as the club has chosen.":"Scores and scorers aren't shown publicly for this age group, in line with FA rules for youth football."}</p>${fundStrip()}${sponsorStrip()}</div>`;
}
function matchRow(m){
  const d=m.date?new Date(m.date+"T12:00:00"):null;const r=result(m);
  const sc=Object.entries(played(m)).filter(([,g])=>g>0).map(([n,g])=>n+(g>1?` ×${g}`:"")).join(", ");
  const as=Object.entries(assistsOf(m)).filter(([,a])=>a>0).map(([n,a])=>n+(a>1?` ×${a}`:"")).join(", ");
  const cc=["League","Cup","Friendly","Tournament"].includes(m.comp)?" c-"+m.comp.toLowerCase():"";
  return `<div class="match${cc}" role="button" tabindex="0" data-edit="${esc(m.id)}">
    <div class="d">${d?`<b>${d.getDate()}</b>${MONTHS[d.getMonth()]}`:"?"}</div>
    <div style="min-width:0"><div class="o">${m.opp?badge(m.opp,"sm"):""}${m.ha==="A"?"at ":m.ha==="H"?"v ":""}${esc(m.opp||"Opponent to add")}${m.check?`<span class="flag">Check</span>`:""}</div>
      <div class="meta">${cc?`<span class="ctag">${esc(compName(m.comp))}</span>`:""}${[cc?"":m.comp,m.venue,m.ko?m.ko+" KO":!r&&!m.hidden&&!m.postponed?"KO TBC":""].filter(Boolean).map(esc).join(" · ")}</div>
      ${sc?`<div class="meta">${SP.ball} ${esc(sc)}</div>`:""}${RUGBY&&kicksLine(m)?`<div class="meta">🎯 ${esc(kicksLine(m))}</div>`:""}${as?`<div class="meta">🅰️ Assists: ${esc(as)}</div>`:""}${(k=>k.length?`<div class="meta">🧤 ${k.map(([n,c])=>esc(n)+(+c?" (clean sheet)":"")).join(", ")}</div>`:"")(Object.entries(keepersOf(m)))}${m.potm?`<div class="potm">${POTM_IC} ${esc(m.potm)}</div>`:""}${m.report&&m.report.trim()?`<div class="meta">📝 Match report</div>`:!r&&hasPreview(m)?`<div class="meta">📰 Match preview</div>`:""}
      ${!r&&!m.hidden&&!m.postponed&&mdBits(m).length?`<div class="meta">🎒 ${mdBits(m).map(esc).join(" · ")}</div>`:""}${!r&&!m.hidden&&!m.postponed&&wxText(m)?`<div class="meta">${esc(wxText(m))} at kick-off</div>`:""}${!r&&!m.hidden&&!m.postponed&&m.venue?`<div class="meta">${mapLink(mapsUrl(m),"🧭 Directions")}</div>`:""}
      ${m.postponed?`<div class="meta"><b>Postponed.</b> New date to be confirmed.</div>`:""}${!r&&!m.hidden&&!m.postponed&&!isLive(m)?wpLine(m):""}
      ${!r&&!m.hidden&&m.comp!=="Tournament"?(h=>h.length?`<div class="h2h">Previously: ${h.slice(0,4).map(scChip).join("")}</div>`:`<div class="h2h">First time we've played them</div>`)(meetings(m.opp,m.date)):""}${!r&&!m.postponed&&!m.hidden&&m.comp!=="Tournament"&&!(m.live&&m.live.status&&m.live.status!=="pre")?fixAv(m.id):""}</div>
    <div class="sc">${r?`${m.us}–${m.them}<span class="chip ${r}">${r}</span>`:m.hidden&&!m.postponed?`<span class="chip N" title="Played">✓</span>`:m.postponed?`<span class="chip P" title="Postponed">P</span>`:`<span class="chip N">${m.comp==="Tournament"?"T":"–"}</span>`}</div>
    <div class="mg edit-only"><button class="mini" data-gfx="squad" data-mid="${esc(m.id)}">Squad post</button><button class="mini" data-gfx="ft" data-mid="${esc(m.id)}"${r?"":" disabled"}>Result post</button><button class="mini" data-gfx="potm" data-mid="${esc(m.id)}"${m.potm?"":" disabled"}>PotM post</button>${(!r||isLive(m))&&!m.postponed?`<button class="mini" data-pick="${esc(m.id)}">${m.squad&&m.squad.length?`Squad picked (${m.squad.length})`:"Pick squad"}</button><button class="mini" data-live="${esc(m.id)}">▶ Live match</button><button class="mini" data-tbmatch="${esc(m.id)}">📋 Tactics</button><button class="mini" data-msg="${esc(m.id)}">Parents' message</button>`:""}</div>
    ${m.live&&m.live.events&&m.live.events.length?`<div class="mg"><button class="mini" data-tl="${esc(m.id)}">${m.live.status==="live"||m.live.status==="ht"?"🔴 Follow live":"Match timeline"}</button></div>`:""}
    ${!r&&!m.postponed&&!m.hidden&&canWrite&&m.comp!=="Tournament"?`<div class="avsum">${avSummary(m.id)}</div>`:""}
  </div>`;
}

let compFilter=null;
const LEAGUE_NAME=TEAM.league||"League";const compName=c=>c==="League"?LEAGUE_NAME:c;
const CKEY=()=>`<div class="ckey" role="group" aria-label="Filter by competition"><button class="cf${compFilter?"":" on"}" data-cf="">All</button>${["League","Cup","Friendly","Tournament"].map(c=>`<button class="cf match c-${c.toLowerCase()}${compFilter===c?" on":""}" data-cf="${c}" aria-pressed="${compFilter===c}"><span class="ctag">${compName(c)}</span></button>`).join("")}</div>`;
const byComp=ms=>compFilter?ms.filter(m=>m.comp===compFilter):ms;
const tByComp=ts=>!compFilter||compFilter==="Tournament"?ts:[];
const STAGES=["Group stage","Round of 16","Quarter final","Semi final","Final","3rd place play-off","Plate","Shield","Friendly game"];
const TROPHIES=["Winners","Runners-up","Semi-finalists","Plate winners","Shield winners"];
function tGames(t){return matches.filter(m=>m.tournament_id===t.id).sort((a,b)=>(a.date||"").localeCompare(b.date||"")||STAGES.indexOf(a.stage||"Group stage")-STAGES.indexOf(b.stage||"Group stage"))}
// A tournament runs from date to end_date; end_date is blank for a one-day tournament.
const tEnd=t=>t.end_date&&t.end_date>(t.date||"")?t.end_date:t.date||"";
const nextDay=iso=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)};
function tDays(t){const out=[];for(let d=t.date;d&&d<=tEnd(t)&&out.length<14;d=nextDay(d))out.push(d);return out}
// "14 Jun", "14–15 Jun" or "30 May – 1 Jun"; long adds full month names and the year
function tRange(t,long){if(!t.date)return"";const a=t.date,b=tEnd(t);
  if(a===b)return ukDate(a);return ukDate(a,{year:a.slice(0,4)===b.slice(0,4)?false:true})+" – "+ukDate(b)}
const dayLabel=iso=>ukDate(iso,{weekday:"short"});
// Teams entered in a tournament: [{name,group}]. group "" means the groups haven't been drawn yet.
const GROUPS=["A","B","C","D","E","F","G","H"];
const tTeams=t=>(Array.isArray(t&&t.teams)?t.teams:[]).filter(x=>x&&x.name);
const tDrawn=t=>tTeams(t).some(x=>GROUPS.includes(x.group));
function isUs(n){const k=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");const a=k(n);return !!a&&[TEAM.name,TEAM.shortName,TEAM.abbr,TEAM.appName,`${TEAM.name} ${TEAM.ageShort||""}`,`${TEAM.name} ${TEAM.ageGroup||""}`].some(x=>x&&k(x)===a)}
function tTeamsHtml(t){const ts=tTeams(t);if(!ts.length)return "";
  const chips=l=>`<div class="tchips">${l.map(x=>`<span class="tteam${isUs(x.name)?" us":""}">${esc(x.name)}</span>`).join("")}</div>`;
  const drawn=GROUPS.filter(g=>ts.some(x=>x.group===g)),left=ts.filter(x=>!GROUPS.includes(x.group));
  if(!drawn.length)return `<div class="tteams"><div class="tday">${ts.length} team${ts.length>1?"s":""} entered · <span class="tdraw">Groups to be drawn</span></div>${chips(ts)}</div>`;
  return `<div class="tteams">${drawn.map(g=>`<div class="tday">Group ${g}</div>${chips(ts.filter(x=>x.group===g))}`).join("")}${left.length?`<div class="tday">Still to be drawn</div>${chips(left)}`:""}</div>`}
// one line for the home page: who's in and whether the groups are out
function tTeamsLine(t){const ts=tTeams(t);if(!ts.length)return "";const mine=ts.find(x=>isUs(x.name)&&GROUPS.includes(x.group));
  if(mine){const w=ts.filter(x=>x.group===mine.group&&x!==mine).map(x=>x.name);return `We're in Group ${mine.group}${w.length?` with ${w.join(", ")}`:""}. `}
  return tDrawn(t)?`${ts.length} teams entered and the groups are drawn. `:`${ts.length} teams entered. Groups to be drawn. `}
function trophyIcon(x){return /^winners|plate winners|shield winners/i.test(x||"")?"🏆":/runners/i.test(x||"")?"🥈":"🏅"}
// a multi-day tournament stays under Fixtures until its last day, even once the first day's results are in
function tIsFixture(t){const today=new Date().toISOString().slice(0,10);return tEnd(t)>=today&&((t.date!==tEnd(t)&&today<tEnd(t))||!tGames(t).some(result))}
function tGameRow(m){const r=result(m);return `<div class="tgame" role="button" tabindex="0" data-edit="${esc(m.id)}"><div style="min-width:0"><div class="o"><span class="stag">${esc(m.stage||"Group stage")}</span>${esc(m.opp||"Opponent to add")}</div>
      ${(sc=>sc?`<div class="meta">${SP.ball} ${esc(sc)}</div>`:"")(Object.entries(played(m)).filter(([,x])=>x>0).map(([n,x])=>n+(x>1?` ×${x}`:"")).join(", "))}${RUGBY&&kicksLine(m)?`<div class="meta">🎯 ${esc(kicksLine(m))}</div>`:""}</div>
      <div class="sc">${r?`${m.us}–${m.them}<span class="chip ${r}">${r}</span>`:`<span class="chip N">–</span>`}</div></div>`}
// tournament details for parents (tournaments.matchday, supabase/35_tournament_details.sql): meet time and place, kit,
// what to bring, address and postcode for directions, parking, cost, finish time and a last-minute notice
const TMD=t=>t&&t.matchday||{};
const tHasInfo=t=>Object.keys(TMD(t)).some(k=>TMD(t)[k]);
const kitWear=k=>!k?"":TKITS()[k]||k==="Training kit"?`Wear the ${kitLow(k)}`:`Kit: ${k}`;
const tMaps=t=>{const d=TMD(t);return gmaps(mapClean(t.venue)||t.venue,d.address,d.postcode)};
function tFacts(t,full){const d=TMD(t);return [["📣",d.notice||""],["🕘",d.meet?`Meet at ${d.meet}${d.where?` · ${d.where}`:""}`:d.where?`Meet: ${d.where}`:""],["👕",kitWear(d.kit)],
  ["🎒",d.bring?`Bring: ${d.bring}`:""],["📍",full?[t.venue,d.address,d.postcode].filter(Boolean).join(", "):""],["🅿️",full&&d.parking?`Parking: ${d.parking}`:""],["💷",full&&d.cost?d.cost:""],["🏁",full&&d.finish?`Finishes around ${d.finish}`:""]].filter(([,v])=>v)}
// a coach who is also a parent answers for their own child on the tournament card, just like on a game in Fixtures
function tKidAv(id){const mk=coachKid();return mk&&gameName(mk)?`<div class="trav fxav edit-only">${avRow(mk,(AV[id]||{})[mk],"av",(AVBY[id]||{})[mk],` data-mid="${esc(id)}"`)}</div>`:""}
function tCard(t){
  const g=tGames(t),st=teamStats(g.filter(result));const d=t.date?new Date(t.date+"T12:00:00"):null;
  const days=tDays(t),multi=days.length>1,e=multi?new Date(tEnd(t)+"T12:00:00"):null;
  const games=multi?[...new Set(g.map(m=>m.date))].map(dt=>`<div class="tday">${days.includes(dt)?`Day ${days.indexOf(dt)+1} · `:""}${esc(dt?dayLabel(dt):"Date to add")}</div>`+g.filter(m=>m.date===dt).map(tGameRow).join("")).join(""):g.map(tGameRow).join("");
  return `<div class="match tcard c-tournament"><div class="thead">
    <div class="d">${d?multi?`<b>${d.getDate()}–${e.getDate()}</b>${MONTHS[d.getMonth()]}${e.getMonth()!==d.getMonth()?"–"+MONTHS[e.getMonth()]:""}`:`<b>${d.getDate()}</b>${MONTHS[d.getMonth()]}`:"?"}</div>
    <div style="min-width:0"><div class="o">${tLogo(t)?`<img class="badge sm" src="${tLogo(t)}" alt="">`:""}${esc(t.name||"Tournament")}${t.trophy?`<span class="trophy">${trophyIcon(t.trophy)} ${esc(t.trophy)}</span>`:""}</div>
      <div class="meta"><span class="ctag">Tournament</span>${multi?`${days.length} days${t.venue?" · ":""}`:""}${esc(t.venue||"")}${st.P?` · P${st.P} W${st.W} D${st.D} L${st.L}`:""}</div>
      ${t.potm?`<div class="potm">⭐ Player of the tournament: ${esc(t.potm)}</div>`:""}${t.notes?`<div class="meta">${esc(t.notes)}</div>`:""}${tWx(t)?`<div class="meta">${esc(tWx(t))}</div>`:""}${tEnd(t)>=todayLocal()&&t.venue?`<div class="meta">${mapLink(tMaps(t),"🧭 Directions")}</div>`:""}</div>
    <div></div></div>${tEnd(t)>=todayLocal()&&tHasInfo(t)?`<div class="tinfo">${tFacts(t).map(([i,v])=>`<div${i==="📣"?' class="tnotice"':""}><span>${i}</span>${esc(v)}</div>`).join("")}<button class="mini" data-tour="${esc(t.id)}">📋 Full details and directions</button></div>`:""}${hasTReport(t)?`<div class="trep" role="button" tabindex="0" data-tour="${esc(t.id)}"><b>📝 Tournament report</b><span>${esc(clip(t.report,150))}</span><em>Read the report →</em></div>`:""}${tTeamsHtml(t)}${tSquad(t).length&&tSquadOpen(t)?`<div class="tteams"><div class="tday">👕 Squad (${tSquad(t).length})</div><div class="tchips">${tSquad(t).map(n=>`<span class="tteam">${esc(n)}</span>`).join("")}</div></div>`:""}
    ${g.length?`<div class="tgames">${games}</div>`:`<p class="hint" style="margin-top:8px">${tEnd(t)>=new Date().toISOString().slice(0,10)?tTeams(t).length&&!tDrawn(t)?"Fixtures to follow once the groups are drawn.":"Tournament entered. Fixtures to follow.":"No games added yet."}</p>`}
    <div class="mg edit-only" style="margin-top:10px"><button class="mini" data-tedit="${esc(t.id)}">Edit tournament</button><button class="mini" data-tgame="${esc(t.id)}">+ Add a game</button>${tAvOpen(t)?`<button class="mini" data-msg="t:${esc(t.id)}">Parents' message</button>`:""}${tSquadOpen(t)?`<button class="mini" data-pick="t:${esc(t.id)}">${tSquad(t).length?`Squad picked (${tSquad(t).length})`:"Pick squad"}</button>`:""}<label class="mini bup">${tLogo(t)?"Change logo":"+ Logo"}<input type="file" accept="image/*" data-tlogo="${esc(t.id)}"></label>${g.some(m=>result(m)||isLive(m))?`<button class="mini" data-trep="${esc(t.id)}">${hasTReport(t)?"Edit tournament report":"📝 Write tournament report"}</button>`:""}<button class="mini" data-tpost="${esc(t.id)}"${t.potm?"":" disabled"}>Player of the tournament post</button>${(window.TEAM_CONFIG||window.NAYFC_CONFIG||{}).vapidPublicKey&&tEnd(t)>=todayLocal()?`<button class="mini" data-ttell="${esc(t.id)}">📣 Tell parents: groups and games confirmed</button>`:""}</div>
    ${tAvOpen(t)?canWrite?`<div class="avsum edit-only">${avSummary("t:"+t.id)}</div>${tKidAv("t:"+t.id)}`:(view==="fixtures"&&myKids().length?fixAv("t:"+t.id):`<div class="mg" style="margin-top:10px"><button class="mini" data-avset="t:${esc(t.id)}">Can your ${esc(PRN.kid)} make it?</button></div>`):""}
  </div>`;
}
// one list of cards: plain matches plus one card per tournament
function listItems(ms,ts){return [...ms.filter(m=>!m.tournament_id||!tournaments.some(t=>t.id===m.tournament_id)).map(m=>({date:m.date||"",pp:!!m.postponed,html:matchRow(m)})),...ts.map(t=>({date:t.date||"",pp:false,html:tCard(t)}))]}
function monthList(items){let out="",cur="";items.forEach(it=>{const d=new Date(it.date+"T12:00:00");const k=isNaN(d)?"Date to add":LONGM[d.getMonth()]+" "+d.getFullYear();if(k!==cur){out+=`<div class="month">${k}</div>`;cur=k}out+=it.html});return out}
function isLive(m){return !!(m.live&&(m.live.status==="live"||m.live.status==="ht"))}
function isFixture(m){if(isLive(m))return true;if(m.hidden&&m.live&&m.live.status==="ft")return false;return !result(m)&&(m.postponed||(m.date||"")>=new Date().toISOString().slice(0,10))}
// ---------- availability (parents answer; only coaches can read) ----------
let AV={};// {match_id:{player:status}}
let PHOTOS={};// player photos {name:dataURL}, everyone can see them, only coaches change them
window.playerPhoto=n=>PHOTOS[n]||null;// the poster maker (gfx.js) uses it
async function loadPhotos(){if(!sb){PHOTOS={};return}const {data}=await sb.from("player_photos").select("player,img");PHOTOS={};(data||[]).forEach(r=>PHOTOS[r.player]=r.img)}
// Website visits: counts only (see page_views in supabase/1_schema.sql). Coaches' phones don't count.
let VIEWS=null,ACTIVE=null;
async function loadViews(){ACTIVE=null;if(!sb||!canWrite){VIEWS=null;return}const {data}=await sb.from("page_views").select("day,views,visitors").order("day");VIEWS=data||[];
  try{const a=await sb.rpc("active_summary");if(!a.error&&a.data)ACTIVE=a.data}catch(e){}}
// signed-in coaches and family-code parents: one row per person per day (supabase/25_active_days.sql), once per page load
let activeLogged=null;
function logActive(){if(!sb||!me||(!canWrite&&!isParent())||activeLogged===me.id)return;activeLogged=me.id;sb.rpc("log_active").then(()=>{},()=>{})}
function activeBlock(){const A=ACTIVE;if(!A||!A.since)return "";
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"}),t=(A.days||[]).find(r=>r.day===today)||{coaches:0,parents:0},n=(x,a,b)=>`${x} ${x===1?a:b}`;
  return `<h3 style="margin-top:14px">Signed in</h3>
    <div class="kv" style="margin-top:10px">
      <div><span>Today</span><b>${t.coaches+t.parents}</b><small>${n(t.coaches,"coach","coaches")}, ${n(t.parents,"parent","parents")}</small></div>
      <div><span>Last 7 days</span><b>${A.coaches7+A.parents7}</b><small>${n(A.coaches7,"coach","coaches")}, ${n(A.parents7,"parent","parents")}</small></div>
      <div><span>Since ${esc(A.since)}</span><b>${A.coaches+A.parents}</b><small>${n(A.coaches,"coach","coaches")}, ${n(A.parents,"parent","parents")}</small></div>
    </div>
    <p class="hint" style="margin-top:6px">Different people signed in: coaches by email, parents by family code (each phone counts once).</p>`}
function logView(){try{
  if(canWrite)localStorage.setItem(SK+".coachDevice","1");
  if(localStorage.getItem(SK+".coachDevice"))return;
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"}),isNew=localStorage.getItem(SK+".seen")!==today;
  localStorage.setItem(SK+".seen",today);sb.rpc("log_view",{p_new:isNew,p_app:NATIVE}).then(()=>{},()=>{});
}catch(e){}}
// coaches' own use of the site: one count each time a signed-in coach moves to another screen (supabase/48_coach_views.sql).
// Only the owner page reads the totals. Visitor counts above leave coaches' phones out.
let cvLast=null;
function logCoachView(){if(!sb||!canWrite||window.DEMO)return;const v=view;if(!v||v===cvLast||v==="login"||v==="privacy")return;cvLast=v;
  try{sb.rpc("log_coach_view",{p_area:String(v).toLowerCase().slice(0,24),p_app:NATIVE}).then(()=>{},()=>{})}catch(e){}}
function viewsCard(){
  if(!VIEWS)return "";if(!VIEWS.length)return `<section class="card edit-only"><h3>Website visits</h3><p class="hint">Counting starts now. Check back tomorrow.</p>${activeBlock()}</section>`;
  const today=new Date().toLocaleDateString("en-CA",{timeZone:"Europe/London"}),ago=n=>new Date(Date.now()-n*864e5).toLocaleDateString("en-CA",{timeZone:"Europe/London"});
  const sum=(from,k)=>VIEWS.filter(r=>r.day>=from).reduce((t,r)=>t+r[k],0),t0=VIEWS.find(r=>r.day===today)||{views:0,visitors:0};
  const last=VIEWS.slice(-14),mx=Math.max(1,...last.map(r=>r.views));
  return `<section class="card edit-only"><h3>Website visits</h3>
    <div class="kv" style="margin-top:10px">
      <div><span>Today</span><b>${t0.views}</b><small>${t0.visitors} ${t0.visitors===1?"person":"people"}</small></div>
      <div><span>Last 7 days</span><b>${sum(ago(6),"views")}</b></div>
      <div><span>Last 30 days</span><b>${sum(ago(29),"views")}</b></div>
      <div><span>Since ${esc(VIEWS[0].day)}</span><b>${sum("",'views')}</b></div>
    </div>
    <h3 style="margin-top:14px">Last 14 days</h3><div class="bars">${last.map(r=>`<div title="${r.visitors} people"><b>${r.views}</b><i style="height:${r.views/mx*100}%"></i>${+r.day.slice(8)}</div>`).join("")}</div>
    <p class="hint" style="margin-top:6px">Times the site was opened. "People" counts each phone or computer once a day. Coaches' phones aren't counted, and nothing about who visited is stored.</p>${activeBlock()}</section>`;
}
// ---------- sponsor report (public.post_log, coaches only) ----------
// The graphics page logs each saved or copied post with the sponsors drawn on it; set beside website visits,
// that's the evidence for a sponsor's renewal. Nothing about children goes in it.
let POSTS=null;
async function loadPosts(){POSTS=null;if(!sb||!canWrite)return;try{const {data,error}=await sb.from("post_log").select("day,kind,sponsors");if(!error)POSTS=data||[]}catch(e){}}
window.logPost=(kind,sponsors)=>{if(!sb||!canWrite)return;const row={kind,sponsors:sponsors.filter(Boolean)};sb.from("post_log").insert(row).then(({error})=>{if(!error&&POSTS)POSTS.push(Object.assign({day:todayLocal()},row))},()=>{})};
const SPONSORS=()=>[...new Set([TEAM.sponsor&&TEAM.sponsor.name,TEAM.potm&&TEAM.potm.sponsor,TEAM.kitSponsor&&TEAM.kitSponsor.name].filter(Boolean))];
function sponsorReport(name,from){const vis=(VIEWS||[]).filter(r=>r.day>=from),posts=(POSTS||[]).filter(r=>r.day>=from&&(r.sponsors||[]).includes(name));
  const kinds={};posts.forEach(r=>kinds[r.kind]=(kinds[r.kind]||0)+1);
  return {views:vis.reduce((t,r)=>t+r.views,0),visitors:vis.reduce((t,r)=>t+r.visitors,0),posts:posts.length,kinds}}
const KIND_NAMES={squad:"squad announcement",ft:"full-time result",potm:"player of the match post",month:"fixture list",ms:"milestone post"},kindsText=k=>Object.entries(k).map(([x,v])=>`${v} ${KIND_NAMES[x]||x}${v===1?"":"s"}`).join(", ");
function sponsorCard(){const sp=SPONSORS();if(!canWrite||!sp.length||!POSTS||!VIEWS)return "";const from=`${season.slice(0,4)}-07-01`;
  return `<section class="card edit-only"><h3>Sponsor report</h3><p class="hint" style="margin-bottom:8px">Since 1 July ${season.slice(0,4)}. Posts are matchday graphics saved or copied from this site that show the sponsor. Only coaches see this.</p>
    ${sp.map(n=>{const r=sponsorReport(n,from);return `<div class="row" style="flex-wrap:wrap;gap:6px;padding:8px 0;border-bottom:1px solid var(--line)"><b style="flex:1 1 160px">${esc(n)}</b><span>${r.posts} post${r.posts===1?"":"s"}</span><span class="hint">${kindsText(r.kinds)}</span><button class="mini" data-sprep="${esc(n)}">Copy report</button></div>`}).join("")}
    <p class="hint" style="margin-top:8px">Visits to the site in the same period: ${sponsorReport("",from).views}.</p></section>`}
function sponsorText(n){const from=`${season.slice(0,4)}-07-01`,r=sponsorReport(n,from);
  return `${TEAM.name} ${TEAM.ageGroup||""}: thank you, ${n}\n\nSince 1 July ${season.slice(0,4)}:\n• ${r.posts} matchday post${r.posts===1?"":"s"} with your logo${Object.keys(r.kinds).length?` (${kindsText(r.kinds)})`:""}\n• ${r.views} visits to the team website\n\nThank you for supporting the team.`}
// ---------- team sponsors (public.sponsors, supabase/17_sponsors.sql) ----------
// Coaches add, change, reorder and remove sponsors on the Sponsors page; everyone sees them on the home page.
// ---------- pitch fundraiser (supabase/32_fundraiser.sql + the "fundraiser" edge function) ----------
// Supporters buy a square on a picture of the team's pitch and put their name and a message on it. It's a donation to
// the club, not a raffle: no prizes, ever (a prize makes it a lottery, which needs a licence). Payments go through
// Stripe straight to the club's own account; Touchline Tales never holds club money. Messages show once a coach approves
// them, and the page asks supporters not to put children's surnames on squares.
let FUND=null,FSQ=[],FALL=null,FUND_ON=false,FINFO=null,FSTRIPE=null,FTOTAL=null,fSel=null,fGold=false,fCover=true,fBusy=false,fEdit=null,fThanks=null,fAllRows=false,fForm={name:"",msg:"",email:"",anon:false};
const FSIZES=[[20,10],[25,20],[40,25]];// 200, 500 and 1,000 squares
const fMoney=p=>"£"+(p%100?(p/100).toFixed(2):(p/100).toLocaleString("en-GB"));
const fCardFee=p=>Math.ceil((p+20)/(1-.015))-p;// UK card 1.5% + 20p, the same sum as the edge function
const fLive=()=>!(NATIVE&&!canWrite)&&!!(FUND&&FUND.status==="live"&&!(FUND.ends&&FUND.ends<todayLocal()));
const fRaised=()=>FTOTAL?+FTOTAL.raised||0:0;
const fPrice=g=>g&&FUND.gold?FUND.gold:FUND.price;
const fFee=()=>FINFO?+FINFO.fee_bps||0:500;
const fInvoke=async body=>{try{const {data,error}=await sb.functions.invoke("fundraiser",{body:fnBody(body)});if(error){let j=null;try{j=await error.context.json()}catch(e){}return j||{error:"network"}}return data||{}}catch(e){return {error:"network"}}};
async function loadFund(){if(!sb)return;try{const {data,error}=await sb.from("fundraisers").select("*").order("id",{ascending:false}).limit(3);if(error)return;FUND_ON=true;
  FUND=(data||[]).find(f=>f.status==="live")||(data||[])[0]||null;FSQ=[];FTOTAL=null;FALL=null;if(!FUND)return;
  const [b,t]=await Promise.all([sb.from("fund_board").select("*").eq("fundraiser",FUND.id),sb.rpc("fund_total",{p_fundraiser:FUND.id})]);FSQ=b.data||[];FTOTAL=t.data||null;
  if(canWrite){const {data:a}=await sb.from("fund_squares").select("*").eq("fundraiser",FUND.id).order("created",{ascending:false});FALL=a||[]}}catch(e){}}
async function fundOpen(){await loadFund();FINFO=await fInvoke({action:"info"});if(canWrite)FSTRIPE=await fInvoke({action:"status"});if(view==="fund")render()}
function fundStrip(){if(!fLive())return "";const p=Math.min(100,fRaised()/(FUND.goal*100)*100);
  return `<section class="card fd-strip"><div style="flex:1 1 220px;min-width:0"><b>Help us raise £${FUND.goal.toLocaleString("en-GB")} for ${esc(FUND.title.charAt(0).toLowerCase()+FUND.title.slice(1))}</b>
    <div class="fd-bar" style="margin-top:8px"><i style="width:${p}%"></i></div><p class="hint" style="margin-top:6px">${fMoney(fRaised())} raised so far. Put your name on our pitch.</p></div>
    <button class="btn gold" data-view="fund">${SP.ball} Get your name on our pitch</button></section>`}
function fPitchSvg(){// the lines drawn over the squares: a football or rugby pitch
  const L=RUGBY?`<rect x="2" y="2" width="196" height="116"/><line x1="10" y1="2" x2="10" y2="118"/><line x1="190" y1="2" x2="190" y2="118"/><line x1="50" y1="2" x2="50" y2="118"/><line x1="150" y1="2" x2="150" y2="118"/><line x1="100" y1="2" x2="100" y2="118"/><line x1="82" y1="2" x2="82" y2="118" stroke-dasharray="4 4"/><line x1="118" y1="2" x2="118" y2="118" stroke-dasharray="4 4"/>`
    :`<rect x="2" y="2" width="196" height="116"/><line x1="100" y1="2" x2="100" y2="118"/><ellipse cx="100" cy="60" rx="15" ry="15"/><rect x="2" y="30" width="28" height="60"/><rect x="170" y="30" width="28" height="60"/><rect x="2" y="46" width="10" height="28"/><rect x="188" y="46" width="10" height="28"/>`;
  return `<svg class="fd-lines" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="rgba(255,255,255,.8)" stroke-width="1.4" vector-effect="non-scaling-stroke">${L}</g></svg>`}
function fBoard(){const n=FUND.cols*FUND.rows,by={};FSQ.forEach(s=>by[s.idx]=s);let h="";
  for(let i=0;i<n;i++){const s=by[i],r=Math.floor(i/FUND.cols)+1,c=i%FUND.cols+1;
    h+=s?`<button class="fd-sq ${s.state==="paid"?"taken":"held"}${s.gold?" gold":""}" data-fsq="${i}" aria-label="Square ${r}-${c}, ${s.state==="paid"?esc(s.name||"taken"):"being paid for"}"></button>`
      :`<button class="fd-sq${fSel===i?" sel":""}" data-fsq="${i}" aria-label="Square ${r}-${c}, free"${fLive()?"":" disabled"}></button>`}
  return `<div class="fd-wrap"><div class="fd-pitch" style="aspect-ratio:${FUND.cols*1.2}/${FUND.rows};min-width:${FUND.cols*15}px">${fPitchSvg()}<div class="fd-grid" style="grid-template-columns:repeat(${FUND.cols},1fr);grid-template-rows:repeat(${FUND.rows},1fr)">${h}</div></div></div>
    <div class="fd-key"><span><b class="k-free"></b>Free</span><span><b class="k-taken"></b>Taken</span>${FUND.gold?`<span><b class="k-gold"></b>Gold square (${fMoney(FUND.gold)})</span>`:""}</div>`}
function fPanel(){
  if(fThanks)return `<section class="card stack" style="gap:10px;text-align:center;align-items:center"><div class="fd-thanks"><span>${SP.ball}</span><b>I'm on the pitch</b><small>Helping ${esc(TEAM.name)} ${esc(TEAM.ageShort||"")}</small></div>
    <h3 style="margin:0">Thank you${fThanks.name&&fThanks.name!=="Anonymous"?", "+esc(fThanks.name):""}!</h3><p class="hint">Your square is on our pitch. Any message shows once a coach has seen it. Stripe has emailed your receipt.</p>
    <div class="btns" style="justify-content:center"><button class="btn gold" id="fShare">Share the fundraiser</button><button class="btn ghost" id="fAgain">Done</button></div></section>`;
  if(!fLive())return `<section class="card"><h3 style="margin-top:0">${FUND.status==="closed"||FUND.ends&&FUND.ends<todayLocal()?"This fundraiser has finished":"Coming soon"}</h3><p class="hint">${FUND.status==="draft"?"Only coaches can see this until it goes live.":"Thank you to everyone who put their name on our pitch."}</p></section>`;
  const ready=FINFO&&FINFO.ready;
  if(fSel===null)return `<section class="card stack" style="gap:10px"><h3 style="margin:0">Claim a square</h3><p class="hint">Tap any free square on the pitch to choose where your name goes.</p>
    <div class="fd-split"><div><span>A square</span><b>${fMoney(FUND.price)}</b></div>${FUND.gold?`<div><span>A gold square</span><b>${fMoney(FUND.gold)}</b></div>`:""}</div>
    ${ready?"":`<p class="note">${FINFO?"Payments aren't switched on for this team yet. Check back soon.":"Checking payments…"}</p>`}<p class="hint">This is a donation to the club, not a raffle. There are no prizes.</p></section>`;
  const r=Math.floor(fSel/FUND.cols)+1,c=fSel%FUND.cols+1,price=fPrice(fGold),card=fCardFee(price),ours=Math.round(price*fFee()/10000),total=price+(fCover?card:0),club=price-ours-(fCover?0:card);
  return `<section class="card stack" style="gap:10px"><h3 style="margin:0">Square ${r}-${c}</h3>
    ${FUND.gold?`<div class="seg" role="group" aria-label="Square type"><button data-fgold="0" aria-pressed="${!fGold}">Square ${fMoney(FUND.price)}</button><button data-fgold="1" aria-pressed="${fGold}">Gold ${fMoney(FUND.gold)}</button></div>`:""}
    <label class="f">Name on the square<input type="text" id="f-name" maxlength="30" placeholder="e.g. Nana Jean, or a business name" value="${esc(fForm.name)}"></label>
    <label class="f">Message (optional)<input type="text" id="f-msg" maxlength="80" placeholder="Up to 80 letters" value="${esc(fForm.msg)}"></label>
    <label class="f">Email for your receipt<input type="text" inputmode="email" id="f-email" maxlength="200" autocomplete="email" value="${esc(fForm.email)}"></label>
    <label class="fd-check"><input type="checkbox" id="f-anon"${fForm.anon?" checked":""}> Show my square as "Anonymous"</label>
    <label class="fd-check"><input type="checkbox" id="f-cover"${fCover?" checked":""}> Add ${fMoney(card)} to cover the card fee, so the club gets more</label>
    <div class="fd-split"><div><span>The club gets</span><b>${fMoney(club)}</b></div>${ours?`<div><span>Touchline Tales (${fFee()/100}%)</span><b>${fMoney(ours)}</b></div>`:""}<div><span>Card fee</span><b>${fMoney(card)}</b></div><div class="tot"><span>You pay</span><b>${fMoney(total)}</b></div></div>
    <p class="hint">Please don't put children's surnames on squares. Your email is only seen by the coaches, to say thank you.</p>
    <button class="btn gold" id="fPay"${fBusy||!ready?" disabled":""}>${fBusy?"Opening Stripe…":`Pay ${fMoney(total)} securely`}</button>
    ${ready?"":`<p class="note">Payments aren't switched on for this team yet.</p>`}
    <p class="hint" style="text-align:center">Card, Apple Pay or Google Pay through Stripe. A donation to the club, not a raffle.</p>
    <button class="mini" id="fBack" style="align-self:center">Pick a different square</button></section>`}
function fTakenCard(i){const s=FSQ.find(x=>x.idx===i);if(!s)return "";return `<section class="card"><h3 style="margin-top:0">${s.gold?"⭐ Gold square":"Square taken"}</h3><p><b>${esc(s.name||"Being paid for")}</b></p>${s.message?`<p class="hint">${esc(s.message)}</p>`:""}<button class="mini" id="fBack" style="margin-top:8px">Pick a free square</button></section>`}
function fWall(){const L=FSQ.filter(s=>s.state==="paid").sort((a,b)=>(b.paid_at||"").localeCompare(a.paid_at||"")).slice(0,8);if(!L.length)return "";
  return `<h3 style="margin:14px 0 4px">Latest supporters</h3>${L.map(s=>`<div class="fd-note"><span class="fd-dot">${esc((s.name||"?").charAt(0).toUpperCase())}</span><div style="min-width:0"><b>${esc(s.name)}${s.gold?" ⭐":""}</b>${s.message?`<div class="hint">${esc(s.message)}</div>`:""}</div></div>`).join("")}`}
function fundView(){
  if(!FUND_ON)return canWrite?`<section class="card empty">The fundraiser needs a quick update to the site's database first. Ask ${esc(TEAM.supportName||"the site admin")} via Help and changes.</section>`:homeView();
  if(!FUND&&!canWrite)return `<section class="card empty">No fundraiser running at the moment.</section>`;
  const pub=FUND&&(FUND.status!=="draft"||canWrite)?`<section class="card stack" style="gap:8px">${FUND.status==="draft"?`<p class="note">Draft: only coaches can see this until you press Go live.</p>`:""}<h2 style="margin:0">Get your name on our pitch</h2>
      <p class="hint">${esc(FUND.about||`Every square helps pay for ${FUND.title.charAt(0).toLowerCase()+FUND.title.slice(1)}. Pick a square, add your name and a message, and it stays on our pitch.`)}</p>
      <div class="fd-goal"><b>${fMoney(fRaised())}</b><span>raised of £${FUND.goal.toLocaleString("en-GB")} for ${esc(FUND.title.charAt(0).toLowerCase()+FUND.title.slice(1))}</span><span class="hint" style="margin-left:auto">${FTOTAL?FTOTAL.squares:0} of ${FUND.cols*FUND.rows} squares taken</span></div>
      <div class="fd-bar"><i style="width:${Math.min(100,fRaised()/(FUND.goal*100)*100)}%"></i></div></section>
    <div class="fd-cols"><section class="card">${fBoard()}${fWall()}</section><div>${fSel!==null&&FSQ.some(s=>s.idx===fSel)?fTakenCard(fSel):fPanel()}</div></div>`:"";
  return `<div class="stack">${pub}${canWrite?fCoach():""}</div>`}
// ---------- the coaches' side ----------
function fCoach(){const st=FSTRIPE||{},f=fEdit||(FUND?{title:FUND.title,about:FUND.about||"",goal:String(FUND.goal),price:String(FUND.price/100),gold:FUND.gold?String(FUND.gold/100):"",size:String(Math.max(0,FSIZES.findIndex(([c,r])=>c===FUND.cols&&r===FUND.rows))),ends:FUND.ends||""}:{title:"",about:"",goal:"1000",price:"10",gold:"25",size:"0",ends:""});
  if(!fEdit)fEdit=f;const sold=(FALL||[]).some(s=>s.state==="paid"||s.state==="held"),fee=st.fee_bps??fFee();
  const pay=st.error==="no_stripe"||(FINFO&&FINFO.stripe===false)?`<p class="hint">Touchline Tales is still switching payments on. You can set up your pitch now and go live once payments are ready.</p>`
    :!st.linked?`<p class="hint">Money from squares goes straight into the club's bank through Stripe. The club's treasurer links the club's own Stripe account once (about 10 minutes, and Stripe checks their ID).</p><div class="btns" style="margin-top:8px"><button class="btn" id="fConnect"${fBusy?" disabled":""}>Connect the club's Stripe account</button></div>`
    :st.ready?`<p><span class="fd-pill ok">Taking payments</span></p><p class="hint" style="margin-top:6px">Stripe pays the club's bank directly. Sign in at dashboard.stripe.com to see payouts.</p>`
    :`<p><span class="fd-pill">Stripe is checking the club's details</span></p><p class="hint" style="margin-top:6px">${st.details?"This usually takes a day or two.":"The Stripe form isn't finished yet."}</p><div class="btns" style="margin-top:8px"><button class="btn ghost" id="fConnect">${st.details?"Open Stripe again":"Carry on with Stripe"}</button><button class="mini" id="fRecheck">Check again</button></div>`;
  const msgs=(FALL||[]).filter(s=>s.state==="paid"&&s.message&&!s.approved&&!s.hidden);
  const paid=(FALL||[]).filter(s=>s.state==="paid"||s.state==="refunded");
  return `<h2 class="sect">Coaches only</h2>
  <section class="card"><h3 style="margin-top:0">Payments</h3>${pay}<p class="hint" style="margin-top:8px">${fee?`Touchline Tales keeps ${fee/100}% of each square. Stripe's card fee comes out of the club's money unless the supporter ticks the box to cover it.`:"No Touchline Tales fee for your team: the club keeps everything except Stripe's card fee, and supporters can cover that too."} It's a donation, not a raffle: never offer prizes for squares.</p></section>
  ${msgs.length?`<section class="card"><h3 style="margin-top:0">Messages to approve</h3><p class="hint">Nothing shows on the pitch until a coach approves it. Hide anything with a child's surname or that isn't kind.</p>${msgs.map(s=>`<div class="fd-row"><div style="flex:1 1 160px;min-width:0"><b>${esc(s.name)}</b><div class="hint">${esc(s.message)}</div></div><button class="mini" data-fok="${s.id}">Approve</button><button class="mini" data-fhide="${s.id}">Hide</button></div>`).join("")}</section>`:""}
  <section class="card stack" style="gap:10px"><h3 style="margin:0">${FUND?"The pitch":"Start a fundraiser"}</h3>
    <label class="f">What it's for<input type="text" id="fe-title" maxlength="80" placeholder="e.g. New 9v9 goals" value="${esc(f.title)}"></label>
    <label class="f">A line for supporters (optional)<input type="text" id="fe-about" maxlength="400" value="${esc(f.about)}"></label>
    <div class="fd-form"><label class="f">Goal (£)<input type="number" id="fe-goal" min="10" step="1" inputmode="numeric" value="${esc(f.goal)}"></label>
      <label class="f">Square price (£)<input type="number" id="fe-price" min="1" step="1" inputmode="decimal" value="${esc(f.price)}"${sold?" disabled":""}></label>
      <label class="f">Gold square (£, optional)<input type="number" id="fe-gold" min="1" step="1" inputmode="decimal" value="${esc(f.gold)}"${sold?" disabled":""}></label>
      <label class="f">Pitch size<select id="fe-size"${sold?" disabled":""}>${FSIZES.map(([c,r],i)=>`<option value="${i}"${+f.size===i?" selected":""}>${(c*r).toLocaleString("en-GB")} squares</option>`).join("")}</select></label>
      <label class="f">Ends (optional)<input type="date" id="fe-ends" value="${esc(f.ends)}"></label></div>
    ${sold?`<p class="hint">Prices and pitch size are fixed once squares are sold.</p>`:""}
    <div class="btns"><button class="btn gold" id="fSave"${fBusy?" disabled":""}>${FUND?"Save":"Save as a draft"}</button>${FUND&&FUND.status==="draft"?`<button class="btn" id="fLiveOn">Go live</button>`:""}${FUND&&FUND.status==="live"?`<button class="btn ghost" id="fClose">End the fundraiser</button>`:""}${FUND&&FUND.status==="closed"?`<button class="btn ghost" id="fNew">Start a new one</button>`:""}</div></section>
  ${paid.length?`<section class="card"><h3 style="margin-top:0">Supporters (${paid.filter(s=>s.state==="paid").length})</h3><p class="hint">Emails are for the coaches only, to say thank you. A refund gives the supporter all their money back, our fee included.</p>
    ${(fAllRows?paid:paid.slice(0,10)).map(s=>`<div class="fd-row"><div style="flex:1 1 180px;min-width:0"><b>${esc(s.name)}</b>${s.anon?" <span class=\"hint\">(shows as Anonymous)</span>":""}${s.hidden?" <span class=\"hint\">(hidden)</span>":""}<div class="hint">${s.idx==null?"No square: refund this one":"Square "+(Math.floor(s.idx/FUND.cols)+1)+"-"+(s.idx%FUND.cols+1)}${s.gold?" ⭐":""} · ${fMoney(s.amount||0)} · ${ukDate(s.paid_at||s.created)}${s.email?" · "+esc(s.email):""}</div></div>
      ${s.state==="refunded"?`<span class="fd-pill">Refunded</span>`:`${s.hidden?`<button class="mini" data-fshow="${s.id}">Show</button>`:`<button class="mini" data-fhide="${s.id}">Hide</button>`}<button class="mini" data-frefund="${s.id}">Refund</button>`}</div>`).join("")}
    <div class="btns" style="margin-top:10px">${paid.length>10&&!fAllRows?`<button class="btn ghost" id="fAll">Show all ${paid.length}</button>`:""}<button class="btn ghost" id="fCopy">Copy the list</button></div></section>`:""}`}
function fRead(){const v=id=>{const el=document.getElementById(id);return el?el.value:null};
  if(fEdit)[["title","fe-title"],["about","fe-about"],["goal","fe-goal"],["price","fe-price"],["gold","fe-gold"],["size","fe-size"],["ends","fe-ends"]].forEach(([k,id])=>{const x=v(id);if(x!==null)fEdit[k]=x});
  [["name","f-name"],["msg","f-msg"],["email","f-email"]].forEach(([k,id])=>{const x=v(id);if(x!==null)fForm[k]=x});const a=document.getElementById("f-anon");if(a)fForm.anon=a.checked}
document.addEventListener("input",e=>{if(view==="fund"&&e.target.id&&/^(f|fe)-/.test(e.target.id))fRead()});
document.addEventListener("change",e=>{if(view!=="fund")return;if(e.target.id==="f-cover"){fCover=e.target.checked;render()}else if(e.target.id==="f-anon"||e.target.id==="fe-size")fRead()});
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b||view!=="fund"||!sb)return;const d=b.dataset,site=location.origin+location.pathname;
  if(d.fsq!==undefined){fRead();fSel=+d.fsq;fThanks=null;render();if(innerWidth<760)setTimeout(()=>{const p=document.querySelector(".fd-cols>div");p&&p.scrollIntoView({behavior:"smooth",block:"start"})},30);return}
  if(b.id==="fBack"){fSel=null;render();return}
  if(d.fgold!==undefined){fRead();fGold=d.fgold==="1";render();return}
  if(b.id==="fAgain"){fThanks=null;fSel=null;render();return}
  if(b.id==="fShare"){const url=site+"?fund",text=`Get your name on the ${TEAM.name} pitch and help us raise money for ${FUND.title.toLowerCase()}.`;
    if(navigator.share){navigator.share({title:TEAM.name,text,url}).catch(()=>{})}else copyOut(text+" "+url,"Link copied. Paste it into WhatsApp or Facebook.");return}
  if(b.id==="fPay"){fRead();if(!fForm.name.trim()&&!fForm.anon){toast("Add the name that goes on your square.");document.getElementById("f-name")?.focus();return}
    fBusy=true;render();const r=await fInvoke({action:"checkout",fundraiser:FUND.id,idx:fSel,gold:fGold,name:fForm.anon?(fForm.name.trim()||"Anonymous"):fForm.name,message:fForm.msg,anon:fForm.anon,cover:fCover,email:fForm.email,site});
    if(r.client_secret){const p=fPrice(fGold);fPayOpen(r,p+(fCover?fCardFee(p):0));return}
    if(r.url){location.href=r.url;return}// the demo site "pays" straight away
    fBusy=false;toast(({taken:"Someone has just picked that square. Choose another one.",closed:"This fundraiser has finished.",not_ready:"Payments aren't switched on for this team yet."})[r.error]||"Couldn't open the payment page. Try again.");
    if(r.error==="taken")fSel=null;await loadFund();render();return}
  if(!canWrite)return;
  if(b.id==="fConnect"){fBusy=true;render();const r=await fInvoke({action:"connect",site});fBusy=false;if(r.url){location.href=r.url;return}toast(r.error==="no_stripe"?"Payments aren't switched on yet. Touchline Tales will let you know.":"Couldn't open Stripe. Try again.");render();return}
  if(b.id==="fRecheck"){FSTRIPE=await fInvoke({action:"status"});FINFO=await fInvoke({action:"info"});render();return}
  if(d.fok||d.fhide||d.fshow){const id=+(d.fok||d.fhide||d.fshow),row=d.fok?{approved:true}:{hidden:!!d.fhide};const {error}=await sb.from("fund_squares").update(row).eq("id",id);if(error){toast("Couldn't save that. Try again.");return}await loadFund();render();return}
  if(d.frefund){const s=(FALL||[]).find(x=>x.id===+d.frefund);if(!s||!confirm(`Refund ${fMoney(s.amount||0)} to ${s.name}? Their square goes back on the pitch.`))return;const r=await fInvoke({action:"refund",square:s.id});toast(r.ok?"Refunded. Stripe tells the supporter.":"Couldn't refund that. Try again, or refund it in Stripe.");await loadFund();render();return}
  if(b.id==="fCopy"){const L=(FALL||[]).filter(s=>s.state==="paid").map(s=>[s.name,s.email||"",fMoney(s.amount||0),s.message||""].join("\t"));copyOut(["Name\tEmail\tPaid\tMessage",...L].join("\n"),"List copied. Paste it into a spreadsheet.");return}
  if(b.id==="fAll"){fAllRows=true;render();return}
  if(b.id==="fNew"){FUND=null;fEdit=null;FALL=[];render();return}
  if(b.id==="fSave"||b.id==="fLiveOn"||b.id==="fClose"){fRead();const f=fEdit,goal=Math.round(+f.goal),price=Math.round(+f.price*100),gold=f.gold===""?null:Math.round(+f.gold*100),[cols,rows]=FSIZES[+f.size||0];
    if(b.id==="fClose"&&!confirm("End the fundraiser? The pitch stays on the site but no more squares can be bought."))return;
    if(b.id==="fSave"||b.id==="fLiveOn"){if(!f.title.trim()){toast("Say what the money is for.");return}if(!(goal>=10)){toast("Set a goal of at least £10.");return}if(!(price>=100)){toast("Squares need to cost at least £1.");return}if(gold!==null&&!(gold>price)){toast("Make the gold square cost more than a normal one, or leave it empty.");return}}
    const row={title:f.title.trim(),about:f.about.trim()||null,goal,ends:f.ends||null};if(!(FALL||[]).some(s=>s.state==="paid"||s.state==="held"))Object.assign(row,{price,gold,cols,rows});
    if(b.id==="fLiveOn")row.status="live";if(b.id==="fClose")row.status="closed";
    fBusy=true;render();const q=FUND?sb.from("fundraisers").update(row).eq("id",FUND.id):sb.from("fundraisers").insert(row);const {error}=await q;fBusy=false;
    if(error){toast("Couldn't save. Check the numbers and try again.");render();return}
    fEdit=null;await loadFund();toast(b.id==="fLiveOn"?"It's live. Share the link with your families.":b.id==="fClose"?"Fundraiser ended. Thank you!":"Saved.");render();return}
});
// Stripe's embedded payment form, in a sheet over the page. It lives outside render() so a re-render can't tear it down.
// Stripe.js must come straight from js.stripe.com (never bundled or copied), and only loads when someone pays.
let fPayEl=null;
const F_LOOK={theme:"stripe",labels:"auto",inputs:"spaced",variables:{borderRadius:"4px",colorBackground:"#ffffff",colorDanger:"#df1b41",colorPrimary:"#0570de",colorSuccess:"#00c853",colorText:"#30313d",fontFamily:"default",fontSizeBase:"16px",spacingUnit:"4px"}};
const fStripeJs=()=>window.Stripe?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement("script");s.src="https://js.stripe.com/dahlia/stripe.js";s.onload=ok;s.onerror=no;document.head.appendChild(s)});
async function fPayOpen(r,total){fPayClose();
  const el=document.createElement("div");el.className="fd-paysheet";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label","Pay for your square");
  el.innerHTML=`<div class="fd-paybox"><div class="fd-payhead"><b>Pay ${fMoney(total)} to ${esc(TEAM.name)}</b><button class="mini" id="fPayX" type="button">Cancel</button></div>
    <p class="hint">A donation to the club, paid securely through Stripe. Card details never touch this site.</p><div id="checkout-form"><p class="hint">Loading the payment form…</p></div></div>`;
  document.body.appendChild(el);document.body.classList.add("fd-paying");fPayEl={el,square:r.square,form:null};
  el.querySelector("#fPayX").addEventListener("click",()=>fPayCancel());
  try{await fStripeJs();if(!fPayEl||fPayEl.el!==el)return;
    const stripe=Stripe(r.pk,{stripeAccount:r.account});// a direct charge on the club's own Stripe account
    const checkout=stripe.initCheckoutFormSdk({clientSecret:r.client_secret,appearance:F_LOOK});
    const form=checkout.createForm({layout:"expanded"});el.querySelector("#checkout-form").innerHTML="";form.mount("#checkout-form");fPayEl.form=form;
    const L=await checkout.loadActions();if(L.type!=="success")throw new Error("actions");
    form.on("confirm",async ev=>{try{const res=await L.actions.confirm({formConfirmEvent:ev});// on success Stripe goes to ?fund&paid=<session>
        if(res&&res.type==="error")toast((res.error&&res.error.message)||"That payment didn't go through. Try again.")}catch(e){toast("That payment didn't go through. Try again.")}})
  }catch(e){if(fPayEl&&fPayEl.el===el)fPayCancel("Couldn't load the payment form. Check your signal and try again.")}}
function fPayClose(){if(!fPayEl)return;try{fPayEl.form&&fPayEl.form.unmount&&fPayEl.form.unmount()}catch(e){}fPayEl.el.remove();fPayEl=null;document.body.classList.remove("fd-paying")}
async function fPayCancel(msg){const sq=fPayEl&&fPayEl.square;fPayClose();fBusy=false;if(sq)await fInvoke({action:"release",square:sq});
  toast(msg||"No payment was taken. Your square is free again.");await loadFund();render()}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&fPayEl)fPayCancel()});
// back from Stripe: ?fund&paid=<session>, ?fund&cancelled=<square>, or ?fund&stripe=back (a coach linking the club's account)
async function fundReturn(q){const paid=q.get("paid"),gone=q.get("cancelled");try{history.replaceState(null,"",location.pathname+"?fund")}catch(e){}
  if(paid){const r=await fInvoke({action:"confirm",session:paid});if(r.paid){fThanks={name:(r.square&&r.square.name)||""};fSel=null}else toast("Your payment hasn't come through yet. If Stripe took it, your square will show shortly.")}
  if(gone){await fInvoke({action:"release",square:gone});toast("No payment was taken. Your square is free again.")}
  await fundOpen()}

let SPON=[],SPON_ON=false,spEdit=null,spBusy=false;
window.siteSponsors=()=>SPON.filter(s=>s.logo).map(s=>({id:String(s.id),name:s.name||"",logo:s.logo}));// the poster maker (gfx.js) offers these
async function loadSponsors(){if(!sb)return;try{const {data,error}=await sb.from("sponsors").select("*").order("sort").order("id");if(error)return;SPON_ON=true;SPON=data||[]}catch(e){}}
const spHref=u=>/^https?:\/\/[^\s"<>]+$/i.test(u||"")?u:"";
const spIni=n=>String(n||"?").split(/\s+/).filter(w=>/^[A-Za-z0-9]/.test(w)).map(w=>w[0]).join("").slice(0,3).toUpperCase()||"?";
function spItem(s){const inner=`<span class="sp-logo">${s.logo?`<img src="${esc(s.logo)}" alt="">`:`<span class="sp-ini">${esc(spIni(s.name))}</span>`}</span><b>${esc(s.name)}</b>${s.about?`<span>${esc(s.about)}</span>`:""}`;
  const h=spHref(s.url);return h?`<a class="sp-item" href="${esc(h)}" target="_blank" rel="noopener sponsored">${inner}</a>`:`<div class="sp-item">${inner}</div>`}
function sponsorStrip(){if(!SPON.length)return canWrite&&SPON_ON?`<section class="card edit-only"><h3>Sponsors</h3><p class="hint">Got team sponsors? Add their logos and they'll show here for everyone.</p><div class="btns" style="margin-top:8px"><button class="btn ghost" data-view="sponsors">🤝 Add sponsors</button></div></section>`:"";
  return `<h2 class="sect">Thank you to our sponsors</h2><section class="card"><div class="sp-strip">${SPON.map(spItem).join("")}</div>${canWrite?`<div class="btns edit-only" style="margin-top:10px"><button class="btn ghost" data-view="sponsors">Edit sponsors</button></div>`:""}</section>`}
// sponsors already set for matchday graphics (team.js or Team setup), offered as a one-tap start
function spFromTeam(){const t=TEAM,out=[],seen=new Set(),add=(name,logo,about)=>{name=String(name||"").trim();if(!name||seen.has(name.toLowerCase()))return;seen.add(name.toLowerCase());out.push({name,logo:logo||null,about})};
  if(t.sponsor)add(t.sponsor.name,t.sponsor.logo,"Main sponsor");if(t.kitSponsor)add(t.kitSponsor.name,t.kitSponsor.logo,"Kit sponsor");if(t.potm)add(t.potm.sponsor,t.potm.logo,"Player of the match");return out}
function spRead(){if(!spEdit)return;const v=id=>{const el=document.getElementById(id);return el?el.value:null};["name","about","url"].forEach(k=>{const x=v("sp-"+k);if(x!==null)spEdit[k]=x})}
function sponsorsView(){
  if(!canWrite)return `<div class="stack"><section class="card"><h2 style="margin-top:0">Our sponsors</h2>${SPON.length?`<div class="sp-strip">${SPON.map(spItem).join("")}</div>`:`<p class="hint">No sponsors yet.</p>`}</section></div>`;
  if(!SPON_ON)return `<section class="card empty">Sponsors need a quick update to the site's database first. Ask ${esc(TEAM.supportName||"the site admin")} via Help and changes.</section>`;
  const f=spEdit,imp=SPON.length?[]:spFromTeam();
  const row=(s,i)=>`<div class="sp-row"><span class="sp-logo">${s.logo?`<img src="${esc(s.logo)}" alt="">`:`<span class="sp-ini">${esc(spIni(s.name))}</span>`}</span><div style="flex:1;min-width:0"><b>${esc(s.name)}</b>${s.about?`<div class="hint">${esc(s.about)}</div>`:""}${spHref(s.url)?`<div class="hint" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.url.replace(/^https?:\/\/(www\.)?/i,""))}</div>`:""}</div>
    <div class="btns" style="flex:none">${i?`<button class="mini" data-spup="${s.id}" aria-label="Move up">↑</button>`:""}<button class="mini" data-spedit="${s.id}">Edit</button><button class="mini" data-spdel="${s.id}">Remove</button></div></div>`;
  return `<div class="stack">
  <section class="card"><h2 style="margin-top:0">Sponsors</h2><p class="hint">Sponsors added here show for everyone at the bottom of the home page, in this order, with a link to their website if you add one. Business names and logos only: nothing about the children.</p>
    ${SPON.length?`<div class="stack" style="gap:0;margin-top:10px">${SPON.map(row).join("")}</div>`:`<p class="hint" style="margin-top:10px">No sponsors yet.</p>`}
    ${imp.length&&!f?`<div class="note" style="margin-top:10px">Already on your matchday graphics: ${imp.map(s=>esc(s.name)).join(", ")}.<div class="btns" style="margin-top:8px"><button class="btn" id="spImport">Add ${imp.length>1?"them":"it"} here</button></div></div>`:""}
    ${f?"":`<div class="btns" style="margin-top:12px"><button class="btn gold" id="spNew">➕ Add a sponsor</button></div>`}</section>
  ${f?`<section class="card stack" style="gap:10px"><h3 style="margin:0">${f.id?"Change sponsor":"Add a sponsor"}</h3>
    <label class="f">Business name<input type="text" id="sp-name" maxlength="80" value="${esc(f.name)}"></label>
    <label class="f">What they sponsor (optional, e.g. Home kit, Player of the match)<input type="text" id="sp-about" maxlength="60" value="${esc(f.about)}"></label>
    <label class="f">Website or Facebook page (optional)<input type="text" id="sp-url" inputmode="url" placeholder="www.example.co.uk" value="${esc(f.url)}"></label>
    <div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:700;color:var(--muted)">Logo${f.logo?`<img src="${esc(f.logo)}" alt="" style="max-height:72px;max-width:180px;object-fit:contain;align-self:flex-start">`:""}
      <div class="btns"><label class="bup btn ghost">${f.logo?"Change logo":"Upload logo"}<input type="file" accept="image/*" data-splogo="1" hidden></label>${f.logo?`<button class="mini" id="spLogoOff">Remove logo</button>`:""}</div></div>
    <div class="btns"><button class="btn gold" id="spSave"${spBusy?" disabled":""}>Save sponsor</button><button class="btn ghost" id="spCancel">Cancel</button></div></section>`:""}
  ${hasSetup()?`<p class="hint">The sponsor logos drawn on matchday graphics are set in <button class="mini" data-view="setup">Team setup</button>.</p>`:""}</div>`}
function spUrl(u){u=String(u||"").trim();if(!u)return null;if(!/^https?:\/\//i.test(u))u="https://"+u;return spHref(u)&&/\.[a-z]{2,}/i.test(u)?u:undefined}
document.addEventListener("input",e=>{if(view==="sponsors"&&e.target.id&&e.target.id.startsWith("sp-"))spRead()});
document.addEventListener("change",async e=>{if(!(e.target.dataset&&e.target.dataset.splogo)||!e.target.files[0]||!spEdit)return;spRead();
  try{spEdit.logo=await shrinkLogo(e.target.files[0],400);render()}catch(er){toast("Couldn't read that picture. Try a PNG or JPG.")}});
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b||view!=="sponsors"||!canWrite||!sb)return;const d=b.dataset;
  if(b.id==="spNew"){spEdit={name:"",about:"",url:"",logo:null};render();return}
  if(b.id==="spCancel"){spEdit=null;render();return}
  if(b.id==="spLogoOff"){spRead();spEdit.logo=null;render();return}
  if(d.spedit){const s=SPON.find(x=>String(x.id)===d.spedit);if(s){spEdit={id:s.id,name:s.name||"",about:s.about||"",url:s.url||"",logo:s.logo||null};render();window.scrollTo({top:document.body.scrollHeight,behavior:"smooth"})}return}
  if(d.spdel){const s=SPON.find(x=>String(x.id)===d.spdel);if(!s||!confirm(`Remove ${s.name} from the site?`))return;const {error}=await sb.from("sponsors").delete().eq("id",s.id);if(error){toast("Couldn't remove that. Try again.");return}if(spEdit&&spEdit.id===s.id)spEdit=null;await loadSponsors();toast(`${s.name} removed.`);render();return}
  if(d.spup){const i=SPON.findIndex(x=>String(x.id)===d.spup);if(i<1)return;const L=SPON.slice();[L[i-1],L[i]]=[L[i],L[i-1]];
    const res=await Promise.all(L.map((s,k)=>s.sort===k?null:sb.from("sponsors").update({sort:k}).eq("id",s.id)).filter(Boolean));if(res.some(r=>r.error))toast("Couldn't move that. Try again.");await loadSponsors();render();return}
  if(b.id==="spImport"){const L=spFromTeam();if(!L.length)return;const {error}=await sb.from("sponsors").insert(L.map((s,k)=>Object.assign({sort:k},s)));if(error){toast("Couldn't add them. Try again.");return}await loadSponsors();toast("Sponsors added. They're on the home page now.");render();return}
  if(b.id==="spSave"&&!spBusy){spRead();const f=spEdit,name=String(f.name||"").trim().replace(/\s+/g," "),url=spUrl(f.url),about=String(f.about||"").trim().slice(0,60)||null;
    if(!name){toast("Type the business name.");return}if(url===undefined){toast("That website address doesn't look right.");return}
    const row={name:name.slice(0,80),about,url,logo:f.logo||null};spBusy=true;render();
    const q=f.id?sb.from("sponsors").update(row).eq("id",f.id):sb.from("sponsors").insert(Object.assign({sort:SPON.reduce((m,s)=>Math.max(m,s.sort+1),0)},row));
    const {error}=await q;spBusy=false;if(error){toast(/logo/i.test(error.message||"")?"That logo is too big. Try a smaller picture.":"Couldn't save that. Try again.");render();return}
    spEdit=null;await loadSponsors();toast(f.id?"Sponsor updated.":`${name} added. They're on the home page now.`);render();return}
});
// ---------- player of the month (public.player_of_month, supabase/20_player_of_month.sql) ----------
// Coaches pick one player each month on the Player of the month page (optional line on why). Everyone sees the latest
// on the home page, every award on the honours board and on the player's page; coaches make the poster from here.
let POMS=[],POM_ON=false,pomEdit=null,pomBusy=false;
const POM_IC="🏅";
async function loadPom(){if(!sb)return;try{const {data,error}=await sb.from("player_of_month").select("month,player,note").order("month",{ascending:false});if(error)return;POM_ON=true;POMS=data||[]}catch(e){}}
const ymNow=(k=0)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+k);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`};
const pomMonthName=ym=>LONGM[+ym.slice(5,7)-1]||"";
const pomLabel=ym=>`${pomMonthName(ym)} ${ym.slice(0,4)}`;
const pomOf=n=>POMS.filter(x=>x.player===n);
const pomSeason=s=>POMS.filter(x=>seasonOf(x.month+"-01")===s);
const pomFace=n=>PHOTOS[n]?pface(n,"pom-face"):`<span class="pom-face pom-num">${esc(numOf(n))||POM_IC}</span>`;
// home page: the latest award while it's still fresh (this month or the last two)
function pomHome(){const x=POMS[0];
  if(!x||x.month<ymNow(-2))return canWrite&&POM_ON?`<section class="card edit-only"><h3>${POM_IC} Player of the month</h3><p class="hint">Pick a player of the month and it shows here for everyone, with a poster ready for Facebook.</p><div class="btns" style="margin-top:8px"><button class="btn ghost" data-view="pom">${POM_IC} Choose player of the month</button></div></section>`:"";
  return `<section class="card pom-home"><div class="kick">${POM_IC} ${esc(pomMonthName(x.month))} player of the month</div>
    <div class="pom-row click" data-player="${esc(x.player)}">${pomFace(x.player)}<div style="min-width:0"><b class="pom-name">${esc(x.player)}</b>${x.note?`<p class="pom-note">${esc(x.note)}</p>`:""}</div></div>
    <div class="btns" style="margin-top:10px"><button class="btn ghost" data-view="pom">All players of the month</button>${canWrite?`<button class="btn ghost edit-only" data-pomgfx="${esc(x.month)}">Poster</button>`:""}</div></section>`}
// honours board and the list on the page
function pomList(L,coach){return `<div class="stack" style="gap:8px">${L.map(x=>`<div class="pom-item"><div class="pom-row click" data-player="${esc(x.player)}">${pomFace(x.player)}<div style="min-width:0"><div class="meta">${esc(pomLabel(x.month))}</div><b>${esc(x.player)}</b>${x.note?`<div class="meta">${esc(x.note)}</div>`:""}</div></div>
  ${coach?`<div class="mg edit-only"><button class="mini" data-pomgfx="${esc(x.month)}">Poster</button><button class="mini" data-pomedit="${esc(x.month)}">Edit</button><button class="mini" data-pomdel="${esc(x.month)}">Remove</button></div>`:""}</div>`).join("")}</div>`}
function pomView(){
  const bySeason={};POMS.forEach(x=>{const s=seasonOf(x.month+"-01");(bySeason[s]=bySeason[s]||[]).push(x)});
  const lists=Object.keys(bySeason).length?Object.entries(bySeason).map(([s,L])=>`<section class="card"><h3>${esc(s)}</h3>${pomList(L,canWrite)}</section>`).join(""):`<div class="card empty">No player of the month yet. ${POM_IC}</div>`;
  if(!canWrite)return `<div class="stack"><section class="card"><h2 style="margin-top:0">${POM_IC} Player of the month</h2><p class="hint">Each month the coaches pick one ${esc(PL.replace(/s$/,""))} who has really stood out.</p></section>${lists}</div>`;
  if(!POM_ON)return `<div class="stack"><section class="card"><h2 style="margin-top:0">${POM_IC} Player of the month</h2><p class="hint">Player of the month isn't switched on for this team's database yet. Ask Touchline Tales to turn it on.</p></section></div>`;
  if(!pomEdit){const def=new Date().getDate()<=15?ymNow(-1):ymNow(0),had=POMS.find(x=>x.month===def);pomEdit={month:def,player:had?had.player:"",note:had?had.note||"":""}}
  const months=[1,0,-1,-2,-3,-4,-5,-6,-7,-8,-9,-10,-11].map(ymNow);if(!months.includes(pomEdit.month))months.push(pomEdit.month);
  const cur=players.filter(p=>p.current).map(p=>p.name),pool=[...new Set([...cur,...(pomEdit.player?[pomEdit.player]:[])])];
  const had=POMS.find(x=>x.month===pomEdit.month);
  const s=seasonOf(pomEdit.month+"-01"),won=new Set(pomSeason(s).filter(x=>x.month!==pomEdit.month).map(x=>x.player)),none=won.size?cur.filter(n=>!won.has(n)):[];
  return `<div class="stack"><section class="card stack"><h2 style="margin-top:0">${POM_IC} Player of the month</h2>
    <p class="hint">Pick one ${esc(PL.replace(/s$/,""))} each month. Everyone sees it on the home page, the honours board and ${PRN.p} own page, and you get a poster for Facebook and WhatsApp.</p>
    <label class="f">Month<select id="pom-month">${months.sort().reverse().map(m=>`<option value="${m}"${m===pomEdit.month?" selected":""}>${esc(pomLabel(m))}${POMS.some(x=>x.month===m)?" ✓":""}</option>`).join("")}</select></label>
    <label class="f">${esc(PL.replace(/s$/,"").replace(/^./,c=>c.toUpperCase()))}<select id="pom-player"><option value="">Choose…</option>${pool.map(n=>`<option${n===pomEdit.player?" selected":""}>${esc(n)}</option>`).join("")}</select></label>
    ${none.length?`<p class="hint" style="margin-top:-6px">Not been player of the month yet this season: ${none.map(esc).join(", ")}.</p>`:""}
    <label class="f">Why, in a few words <span class="hint">(optional, everyone can see it)</span><input type="text" id="pom-note" maxlength="160" value="${esc(pomEdit.note||"")}" placeholder="e.g. Brilliant in goal all month"></label>
    <div class="btns"><button class="btn gold" id="pomSave"${pomBusy?" disabled":""}>${had?"Save changes":"Save"}</button>${had?`<button class="btn ghost" data-pomgfx="${esc(had.month)}">Make the poster</button>`:""}</div></section>
  ${lists}</div>`}
function pomRead(){if(!pomEdit)return;const v=id=>(document.getElementById(id)||{}).value;pomEdit.player=v("pom-player")||"";pomEdit.note=v("pom-note")||""}
document.addEventListener("change",e=>{if(view!=="pom"||!pomEdit)return;
  if(e.target.id==="pom-month"){const m=e.target.value,had=POMS.find(x=>x.month===m);pomEdit=had?{month:m,player:had.player,note:had.note||""}:{month:m,player:"",note:""};render();return}
  if(e.target.id==="pom-player"||e.target.id==="pom-note")pomRead()});
document.addEventListener("input",e=>{if(view==="pom"&&e.target.id==="pom-note")pomRead()});
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.pomgfx){if(!canWrite)return;e.stopPropagation();const x=POMS.find(y=>y.month===d.pomgfx);if(!x)return;F=null;setView("gfx");await (await gfxReady()).loadPom(x);return}
  if(view!=="pom"||!canWrite||!sb)return;
  if(d.pomedit){const x=POMS.find(y=>y.month===d.pomedit);if(x){pomEdit={month:x.month,player:x.player,note:x.note||""};render();window.scrollTo({top:0})}return}
  if(d.pomdel){const x=POMS.find(y=>y.month===d.pomdel);if(!x||!confirm(`Remove ${x.player} as ${pomLabel(x.month)} player of the month?`))return;
    const {error}=await sb.from("player_of_month").delete().eq("month",x.month);if(error){toast("Couldn't remove that. Try again.");return}
    await loadPom();if(pomEdit&&pomEdit.month===x.month)pomEdit={month:x.month,player:"",note:""};toast("Removed.");render();return}
  if(b.id==="pomSave"&&!pomBusy){pomRead();const f=pomEdit;if(!f.player){toast(`Choose the ${PL.replace(/s$/,"")}.`);return}
    pomBusy=true;render();const {error}=await sb.from("player_of_month").upsert({month:f.month,player:f.player,note:String(f.note||"").trim().slice(0,160)||null,updated:new Date().toISOString()},{onConflict:"month"});pomBusy=false;
    if(error){toast("Couldn't save that. Try again.");render();return}
    await loadPom();toast(`${f.player} is ${pomMonthName(f.month)} player of the month. Make the poster below.`);render();return}
});
function pface(n,cls){return PHOTOS[n]?`<img class="${cls}" src="${PHOTOS[n]}" alt="">`:""}
function shrinkPhoto(file){return new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const S=300,c=document.createElement("canvas"),k=Math.min(im.width,im.height);c.width=c.height=S;c.getContext("2d").drawImage(im,(im.width-k)/2,(im.height-k)/2,k,k,0,0,S,S);ok(c.toDataURL("image/jpeg",.82))};im.onerror=bad;im.src=r.result};r.onerror=bad;r.readAsDataURL(file)})}
async function savePhoto(n,file){try{const img=await shrinkPhoto(file);const {error}=await sb.from("player_photos").upsert({player:n,img});if(error)throw error;PHOTOS[n]=img;toast(`Photo saved for ${n}.`);render()}catch(e){toast("Couldn't save that photo. Try a JPG or PNG.")}}
// ---------- coaches and managers: name, role and photo on the Squad and Players pages (supabase/38_team_staff.sql) ----------
// Sean, 11 Nov: "Allow squad photos of managers also like players". Everyone sees the list, like player photos; only coaches
// change it. It's a display list only (no email, no sign-in): who can sign in as a coach is still Team setup's coaches list.
let STAFF=null;// null = the team's database hasn't got the table yet, so nothing shows
const STAFF_ROLES=["Manager","Assistant manager","Head coach","Coach","Goalkeeper coach","Welfare officer","Team admin"];
async function loadStaff(){if(!sb){STAFF=null;return}try{const {data,error}=await sb.from("team_staff").select("id,name,role,img,sort").order("sort").order("name");STAFF=error?null:(data||[])}catch(e){STAFF=null}}
const staffFace=(s,cls)=>s.img?`<img class="${cls}" src="${s.img}" alt="">`:`<span class="${cls} st-ini">${esc((s.name||"?").split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase())}</span>`;
function staffShow(){if(!STAFF||!STAFF.length)return "";
  return `<section class="card"><h3>${STAFF.length===1?"Coach":"Coaches and managers"}</h3><div class="st-grid">${STAFF.map(s=>`<div class="st">${staffFace(s,"st-ph")}<b>${esc(s.name)}</b><small>${esc(s.role||"")}</small></div>`).join("")}</div></section>`}
function staffCard(){if(STAFF===null)return canWrite&&sb&&!window.DEMO?`<section class="card"><h3>Coaches and managers</h3><p class="hint">Coach and manager photos aren't switched on for this team's database yet. Ask Touchline Tales to turn them on.</p></section>`:"";
  if(!canWrite)return staffShow();
  const opts=v=>[...new Set([...STAFF_ROLES,v].filter(Boolean))].map(r=>`<option${r===v?" selected":""}>${esc(r)}</option>`).join("");
  return `<section class="card"><h3>Coaches and managers</h3><p class="hint" style="margin-bottom:10px">Add the team's coaches and managers with a photo, the same as the players. Everyone who visits the site can see them, on this page and the Players page. This doesn't let anyone sign in as a coach: that's in Team setup.</p>
  <div class="stack" style="gap:8px">${STAFF.map((s,i)=>`<div class="st-row" data-sid="${esc(s.id)}">
    <label class="st-up" title="${s.img?"Change photo":"Add photo"}">${staffFace(s,"st-ph")}<span class="st-cap">${s.img?"Change":"Add photo"}</span><input type="file" accept="image/*" data-stph="${esc(s.id)}" hidden></label>
    <input type="text" value="${esc(s.name)}" aria-label="Name" data-stf="name" maxlength="60">
    <select aria-label="Role" data-stf="role">${opts(s.role)}</select>
    <div class="st-acts"><button class="mini" data-stmv="-1" aria-label="Move up"${i?"":" disabled"}>↑</button><button class="mini" data-stmv="1" aria-label="Move down"${i<STAFF.length-1?"":" disabled"}>↓</button><button class="mini" data-stdel="1" aria-label="Remove">✕</button></div>
  </div>`).join("")}</div>
  <div class="btns" style="margin-top:12px"><input type="text" id="stName" placeholder="Name, e.g. Sam or Sam Jones" maxlength="60" style="max-width:240px"><select id="stRole" style="max-width:200px">${opts(STAFF.length?"Coach":"Manager")}</select><button class="btn" id="stAdd">Add</button></div>
  <p class="hint" style="margin-top:8px">Tap a photo to change it. Ask before you add someone's photo.</p></section>`}
async function staffSave(id,patch,msg){const {error}=await sb.from("team_staff").update(Object.assign({updated:new Date().toISOString()},patch)).eq("id",id);if(error){toast("Couldn't save. Try again.");return false}const s=STAFF.find(x=>x.id===id);if(s)Object.assign(s,patch);if(msg)toast(msg);return true}
document.addEventListener("click",async e=>{if(!canWrite||!sb||!STAFF)return;const b=e.target.closest("#stAdd,[data-stmv],[data-stdel]");if(!b)return;
  if(b.id==="stAdd"){const name=$("#stName").value.trim(),role=$("#stRole").value;if(!name){toast("Type a name.");return}
    const {data,error}=await sb.from("team_staff").insert({name,role,sort:STAFF.reduce((a,s)=>Math.max(a,s.sort||0),0)+1}).select("id,name,role,img,sort").single();
    if(error){toast("Couldn't add them. Try again.");return}STAFF.push(data);toast(`${name} added. Tap the circle to add a photo.`);render();return}
  const row=b.closest("[data-sid]"),s=row&&STAFF.find(x=>x.id===row.dataset.sid);if(!s)return;
  if(b.dataset.stdel){if(!confirm(`Take ${s.name} off the coaches list?`))return;const {error}=await sb.from("team_staff").delete().eq("id",s.id);if(error){toast("Couldn't remove them. Try again.");return}STAFF=STAFF.filter(x=>x!==s);toast("Removed.");render();return}
  if(b.dataset.stmv){const i=STAFF.indexOf(s),j=i+(+b.dataset.stmv);if(j<0||j>=STAFF.length)return;[STAFF[i],STAFF[j]]=[STAFF[j],STAFF[i]];
    STAFF.forEach((x,k)=>x.sort=k+1);render();await Promise.all(STAFF.map(x=>sb.from("team_staff").update({sort:x.sort}).eq("id",x.id)))}
});
document.addEventListener("change",async e=>{const t=e.target;if(!canWrite||!sb||!STAFF)return;
  if(t.dataset.stph&&t.files&&t.files[0]){const f=t.files[0];t.value="";try{const img=await shrinkPhoto(f);const s=STAFF.find(x=>x.id===t.dataset.stph);if(await staffSave(t.dataset.stph,{img},`Photo saved${s?" for "+s.name:""}.`))render()}catch(err){toast("Couldn't save that photo. Try a JPG or PNG.")}return}
  if(t.dataset.stf){const row=t.closest("[data-sid]");if(!row)return;const v=t.value.trim();if(!v&&t.dataset.stf==="name"){toast("Type a name.");return}await staffSave(row.dataset.sid,{[t.dataset.stf]:v},"Saved.")}
});
async function loadAvail(){if(!sb||!canWrite){AV={};AVBY={};CAV={};CAV_ON=false;return}const {data}=await sb.from("availability").select("*");AV={};AVBY={};(data||[]).forEach(r=>{(AV[r.match_id]=AV[r.match_id]||{})[r.player]=r.status;if(r.by_coach)(AVBY[r.match_id]=AVBY[r.match_id]||{})[r.player]=true});await loadCav()}
// ---------- coaches' own availability (public.coach_availability, supabase/36_coach_own_availability.sql) ----------
// Each coach says if THEY can make a game ("<match id>"), tournament ("t:<id>") or training ("tr:<yyyy-mm-dd>"), and
// sees the other coaches' answers. Coaches only; parents never see it. Switched off until the SQL has been run.
let CAV={},CAV_ON=false,CTEAM=[];
const myCoachEmail=()=>String((me&&me.email)||"").toLowerCase();
async function loadCav(){if(!sb||!canWrite){CAV={};CAV_ON=false;return}try{
  const {data,error}=await sb.rpc("coach_availability_list");if(error){CAV_ON=false;return}CAV_ON=true;CAV={};
  (data||[]).forEach(r=>{(CAV[r.item]=CAV[r.item]||{})[r.email]=r.status});
  const t=await sb.rpc("coach_team");CTEAM=t.error?[]:(t.data||[])}catch(e){CAV_ON=false}}
function coachName(em){const c=CTEAM.find(x=>x.email===em);if(c&&c.name)return c.name;const l=String(em||"").split("@")[0].replace(/[._\d]+/g," ").trim().split(" ")[0]||em;return l.charAt(0).toUpperCase()+l.slice(1)}
// coach-only box: your own Yes/Maybe/No, then who else is coming
// a login can say they're an admin (runs the site, doesn't come to games): no own answer and not chased (37_coach_roles.sql)
const myCoachRow=()=>CTEAM.find(x=>x.email===myCoachEmail())||{},isCavAdmin=()=>myCoachRow().role==="admin";
// one person can sign in with two emails (e.g. a work and a personal one): logins that show the same name count as one
// coach, so your other login never shows as "⏳ you" after you've answered, and nobody is listed twice
const cavKey=e=>coachName(e).trim().toLowerCase();
function cavBox(item){if(!canWrite||!CAV_ON||!item)return "";const a=CAV[item]||{},meK=cavKey(myCoachEmail()),own=a[myCoachEmail()],mine=own||a[Object.keys(a).find(e=>cavKey(e)===meK)],k=`data-item="${esc(item)}"`;
  const seen=new Set([meK]),others=Object.keys(a).filter(e=>{const n=cavKey(e);if(seen.has(n))return false;seen.add(n);return true}),g={yes:[],maybe:[],no:[]};others.forEach(e=>g[a[e]]&&g[a[e]].push(coachName(e)));
  const wait=CTEAM.filter(c=>c.role!=="admin").map(c=>c.email).filter(e=>{const n=cavKey(e);if(a[e]||seen.has(n))return false;seen.add(n);return true}).map(coachName);
  const line=[g.yes.length?`✅ ${g.yes.map(esc).join(", ")}`:"",g.maybe.length?`❔ ${g.maybe.map(esc).join(", ")}`:"",g.no.length?`❌ ${g.no.map(esc).join(", ")}`:"",wait.length?`⏳ ${wait.map(esc).join(", ")}`:""].filter(Boolean).join(" · ");
  if(isCavAdmin())return others.length||wait.length?`<div class="cav edit-only"><div class="hint cavline">Coaches: ${line}</div></div>`:"";
  return `<div class="cav edit-only"><div class="row"><span>🧢 You</span><div class="seg" role="group" aria-label="Can you make it?"><button data-cav="yes" ${k} aria-pressed="${mine==="yes"}">Yes</button><button data-cav="maybe" ${k} aria-pressed="${mine==="maybe"}">Maybe</button><button data-cav="no" ${k} aria-pressed="${mine==="no"}">No</button>${own?`<button data-cavclr="1" ${k} aria-label="Clear your answer" title="Clear your answer">✕</button>`:""}</div></div>${others.length||wait.length?`<div class="hint cavline">Coaches: ${line}</div>`:""}</div>`}
let cavNameEdit=false;
function coachNamePick(){if(!canWrite||!CAV_ON||compFilter)return "";const c=CTEAM.find(x=>x.email===myCoachEmail()),hasRole=CTEAM.length&&"role" in (CTEAM[0]||{}),role=(c&&c.role)||"";
  const rb=(v,t)=>`<button data-cavrole="${v}" aria-pressed="${role===v}">${t}</button>`;
  const rolePick=!hasRole?"":role?`<p class="hint edit-only" style="margin:0 0 8px">${role==="admin"?"🗂️ You're set as an <b>admin</b>, so you aren't asked if you can make games and training.":role==="manager"?"🎖️ You're the team's <b>manager</b>.":role==="assistant"?"🤝 You're set as an <b>assistant coach</b> at games and training.":"🧢 You're set as a <b>coach</b> at games and training."} ${role==="manager"||crHasMgr()?`<button class="mini" data-view="coaches">Coaches and roles</button>`:`<button class="mini" data-cavrole="${role==="admin"?"coach":"admin"}">I'm ${role==="admin"?"a coach":"an admin"}</button>`}</p>`
    :`<div class="note edit-only" style="margin-bottom:8px"><b>Are you a coach or an admin?</b> Coaches say if they can make each game and training session. Admins look after the site but aren't asked.<div class="seg" style="margin-top:6px">${rb("coach","🧢 I'm a coach")}${rb("admin","🗂️ I'm an admin")}</div></div>`;
  if(role==="admin")return rolePick;
  if(c&&c.name&&!cavNameEdit)return rolePick+ `<p class="hint edit-only" style="margin:0 0 8px">The other coaches see your answers as <b>${esc(c.name)}</b>. <button class="mini" data-cavname="1">Change</button></p>`;
  return rolePick+`<label class="f edit-only trkid">Your name (the other coaches see it next to your answers)<input id="coachName" type="text" autocomplete="given-name" maxlength="40" placeholder="${esc(coachName(myCoachEmail()))}" value="${esc((c&&c.name)||"")}"></label>`}
// Coaches answer for any player too (supabase/22_coach_availability.sql), e.g. when a parent tells them on WhatsApp.
// AVBY / TAVBY mark the answers a coach set, so the coaches can tell them apart from the parents' own.
let AVBY={},TAVBY={};
// one player's row on the answer page: coaches see who set it and can clear it
function avRow(n,v,attr,by,x="",label=""){const k=`data-n="${esc(n)}"${x}`;return `<div class="row"><span>${label||esc(n)}${canWrite&&v?`${label?"<br>":" "}<span class="hint avby">${by?"set by coach":"parent said"}</span>`:""}</span><div class="seg" role="group" aria-label="${esc(n)}"><button data-${attr}="yes" ${k} aria-pressed="${v==="yes"}">Yes</button><button data-${attr}="maybe" ${k} aria-pressed="${v==="maybe"}">Maybe</button><button data-${attr}="no" ${k} aria-pressed="${v==="no"}">No</button>${canWrite&&v?`<button data-${attr}clr="1" ${k} aria-label="Clear ${esc(n)}'s answer" title="Clear the answer">✕</button>`:""}</div></div>`}
// ---------- every upcoming game (and training) on one page, for one player at a time (?avail=all) ----------
// A parent answers for all the coming games in one go instead of one link per game; a coach picks any player, e.g.
// "Leo's away for the next three weekends".
document.addEventListener("change",e=>{if(e.target.id!=="avAllKid")return;avAllKid=e.target.value||null;try{localStorage.setItem(SK+"-avkid",avAllKid||"")}catch(err){}render()});
let avAllKid=null;try{avAllKid=localStorage.getItem(SK+"-avkid")}catch(e){}
const avAllGames=()=>sortMatches(matches.filter(m=>!m.practice&&!m.postponed&&!m.hidden&&m.comp!=="Tournament"&&m.stage!=="placeholder"&&!result(m)&&!(m.live&&m.live.status&&m.live.status!=="pre")&&(m.date||"")>=todayLocal()));
// tournaments still to come get one row each, in date order with the games
const avAllItems=()=>[...avAllGames(),...tournaments.filter(t=>t.date&&tAvOpen(t)).map(t=>avTarget("t:"+t.id))].sort((a,b)=>(a.date||"").localeCompare(b.date||""));
let avAllCur=null;
// "Yes to every game": fills in every game on the list that has no answer yet for this child, so a No or Maybe stays put.
// Coaches who asked for availability alerts get one alert (for the next game), not one per game.
async function avAllYes(){const n=avAllCur;if(!n)return;const src=canWrite?AV:AV_MINE;
  const todo=avAllItems().filter(m=>!(src[m.id]||{})[n]);if(!todo.length){toast("Every game already has an answer.");return}
  todo.forEach(m=>{(AV_MINE[m.id]=AV_MINE[m.id]||{})[n]="yes";if(canWrite){(AV[m.id]=AV[m.id]||{})[n]="yes";(AVBY[m.id]=AVBY[m.id]||{})[n]=true}});render();
  let bad=0;for(const m of todo){const {error}=await sb.rpc("set_availability",{p_match:m.id,p_player:n,p_status:"yes"});if(error){bad++;delete AV_MINE[m.id][n];if(canWrite&&AV[m.id])delete AV[m.id][n]}}
  if(bad===todo.length){toast("Couldn't save that. Try again.");render();return}
  if(!canWrite)alSend({avail:{match:todo[0].id,player:n}});
  toast(`${n}: yes to ${todo.length-bad} game${todo.length-bad>1?"s":""}.${bad?` ${bad} didn't save, try those again.`:""}`);render()}
function availAllView(){const kids=canWrite?[]:myKids();
  if(!kids.length&&PREQ&&!canWrite){parentNext="availall";return `<section class="card stack"><h2>Can ${PRN.s} make it?</h2>${joinBox(`To answer, type the family code the coach sent you. You only do this once on this phone.`)}</section>`}
  const names=kids.length?kids:players.filter(p=>p.current).sort((a,b)=>(+a.num||99)-(+b.num||99)).map(p=>p.name);
  const n=names.includes(avAllKid)?avAllKid:(kids.length?kids[0]:null);
  const games=avAllItems(),sess=TAV_ON&&TR?trUpcoming(8).filter(x=>!x.off).slice(0,4).map(x=>x.iso):[];
  const pick=names.length>1||!kids.length?`<label class="f">${canWrite?`Which ${PRN.kid}?`:`Your ${PRN.kid}`}<select id="avAllKid"><option value="">Choose…</option>${names.map(x=>`<option${x===n?" selected":""}>${esc(x)}</option>`).join("")}</select></label>`:"";
  const gm=m=>m.tourn?`<b>${esc(tDays(m.tourn).length>1?tRange(m.tourn):shortDay(m.date))}</b><br><span class="hint">🏆 ${esc(m.tourn.name||"Tournament")}</span>`:`<b>${esc(shortDay(m.date))}</b><br><span class="hint">${esc(m.ha==="A"?"at ":"v ")}${esc(m.opp)}${m.ko?` · ${esc(m.ko)}`:""}</span>`;
  avAllCur=n;const gOk=!n||gameName(n),open=n&&gOk?games.filter(m=>!((canWrite?AV:AV_MINE)[m.id]||{})[n]).length:0;
  const rows=!n?`<p class="hint">Choose ${canWrite?`a ${PRN.kid}`:`your ${PRN.kid}`} above.</p>`:`
    <h3>Games</h3>${!gOk?`<p class="hint">${esc(n)} is training with us for now, so there are no games to answer yet. The coach will let you know when ${PRN.sh} can play.</p>`:""}${gOk&&open>1?`<div class="btns"><button class="btn gold" id="avAllYes">✅ Yes to every game (${open})</button></div><p class="hint" style="margin:0">Fills in every game below that hasn't got an answer yet. Any No or Maybe stays as it is, and you can change any game after.</p>`:""}${!gOk?"":games.length?`<div class="av">${games.map(m=>avRow(n,((canWrite?AV:AV_MINE)[m.id]||{})[n],"av",(AVBY[m.id]||{})[n],` data-mid="${esc(m.id)}"`,gm(m))).join("")}</div>`:`<p class="hint">No games coming up yet.</p>`}
    ${(()=>{const evs=EV_ON?evComing().filter(x=>x.rsvp):[];return evs.length?`<h3>Events</h3><div class="av">${evs.map(x=>avRow(n,((canWrite?AV:AV_MINE)["e:"+x.id]||{})[n],"av",(AVBY["e:"+x.id]||{})[n],` data-mid="e:${esc(x.id)}"`,`<b>${esc(shortDay(x.date))}</b><br><span class="hint">${evIc(x)} ${esc(x.title)}</span>`)).join("")}</div>`:""})()}
    ${sess.length?`<h3>Training</h3><div class="av">${sess.map(d=>avRow(n,((canWrite?TAV:TAV_MINE)[d]||{})[n],"tav",(TAVBY[d]||{})[n],` data-day="${d}"`,`<b>${esc(shortDay(d))}</b><br><span class="hint">${esc(clock(TR.start))} to ${esc(clock(TR.finish))}</span>`)).join("")}</div>`:""}`;
  return `<section class="card stack"><h2>Can ${PRN.s} make it?</h2>
    <p class="hint">${canWrite?avCoachHint():`${kids.length?`Answering for ${esc(n||kids[0])}.`:""} Say Yes, Maybe or No for every game and tournament coming up this season, or say yes to them all in one tap. You can change an answer any time. Only the coaches can see the answers.`}${!kids.length&&PL_ON&&!canWrite?` Got a family code? <button class="mini" data-view="parents" data-pnext="availall">Sign in</button>`:""}</p>
    ${pick}${rows}</section>`}
const avCoachHint=()=>`You're a coach, so you can set the answer for any ${PRN.kid}, for example when a parent tells you on WhatsApp. It counts just like the parent's own answer, and a parent signed in with their family code sees it too. Tap ✕ to clear an answer.`;
// the coaches' own answers go under the players' answers (in Fixtures a game row already has them, from fixAv)
function avSummary(id){return avSummary0(id)+(view==="fixtures"&&!String(id).startsWith("t:")?"":cavBox(id))}
function avSummary0(id){const a=AV[id]||{};const set=`<button class="mini" data-avset="${esc(id)}">Set answers</button>`;if(!Object.keys(a).length)return `Availability: no answers yet. Send the Parents' message to ask. ${set} ${askBtn("avpush",id)}`;const c={yes:[],maybe:[],no:[]};Object.entries(a).forEach(([n,v])=>c[v]&&c[v].push(n));const w=avWaiting(id);
  return `Availability: ✅ ${c.yes.length} ❔ ${c.maybe.length} ❌ ${c.no.length}${w.length?` ⏳ ${w.length}`:""}${c.no.length?` (can't make it: ${c.no.map(esc).join(", ")})`:""}${w.length?`<br>Not answered yet: ${w.map(esc).join(", ")} <button class="mini" data-chase="${esc(id)}">Chase replies</button> ${askBtn("avpush",id)} ${set}`:` · Everyone has answered. ${set}`}`}
// "Ask by push": a "can your child make it?" alert now, to the phones of parents still to answer (signed in with a family code,
// alerts on), opening that game, tournament or training day. The notify function checks it's a coach, at most once an hour each.
const askOk=()=>!!(sb&&CFG.vapidPublicKey&&!window.DEMO);
const askBtn=(k,v)=>askOk()?`<button class="mini" data-${k}="${esc(v)}">📲 Ask by push</button>`:"";
async function askPush(b){const lbl="📲 Ask by push";
  if(!b.dataset.sure){b.dataset.sure="1";b.textContent="Tap again to send to parents' phones";setTimeout(()=>{if(b.dataset.sure){delete b.dataset.sure;b.textContent=lbl}},6000);return}
  delete b.dataset.sure;b.disabled=true;b.textContent="Sending…";let r=null,at=null;
  try{const {data,error}=await sb.functions.invoke("notify",{body:fnBody({ask:b.dataset.avpush?{match:b.dataset.avpush}:{day:b.dataset.tavpush}})});
    if(!error&&data&&typeof data.ask==="number"){r=data.ask;at=data.askedAt}}catch(e){}
  b.disabled=false;b.textContent=lbl;const hm=at?clock(new Date(at).toTimeString().slice(0,5)):"";
  toast(r==null?"Couldn't send it. Check your connection and try again.":r===-3?"Only a signed-in coach can send this. Sign in again, then try.":r===-2?`Parents were already asked by push at ${hm}. You can ask again an hour after that.`:r===-1?"That one has been played or isn't on any more, so there's nothing to ask.":r===0?"No phones to send it to: the parents still to answer haven't got alerts on with their family code. Use Chase replies for WhatsApp.":`Sent to ${r} phone${r===1?"":"s"} of parents still to answer.`)}
// current players with no answer yet for this fixture, in shirt-number order
function avWaiting(id){const a=AV[id]||{},ev=String(id).startsWith("e:");return players.filter(p=>(ev?p.current:inGames(p))&&!a[p.name]).sort((x,y)=>(+x.num||99)-(+y.num||99)).map(p=>p.name)}
// A whole tournament gets one availability answer per player, stored with match_id "t:<tournament id>"
// (supabase/29_tournament_availability.sql). Its games use the tournament's answers.
const avKey=m=>m&&m.tournament_id?"t:"+m.tournament_id:m&&m.id;
// what an answer is for: a game, or a tournament made to look like one
function avTarget(id){const m=matches.find(x=>x.id===id);if(m)return m;const t=String(id||"").startsWith("t:")?tournaments.find(x=>x.id===id.slice(2)):null;
  if(t)return {id:"t:"+t.id,date:t.date,opp:"",tourn:t,venue:t.venue||"",squad:tSquad(t)};
  const ev=String(id||"").startsWith("e:")?evFind(id.slice(2)):null;   // a team event (supabase/46_team_events.sql)
  return ev?{id:"e:"+ev.id,date:ev.date,opp:"",ev,venue:ev.venue||"",ko:"",squad:[]}:null}
const avWhen=m=>m.tourn&&tDays(m.tourn).length>1?tRange(m.tourn,true):ukDate(m.date+"T12:00:00",{weekday:"long"});
const avWhat=m=>m.ev?`${evIc(m.ev)} ${m.ev.title}${evTime(m.ev)?`, ${evTime(m.ev)}`:""}`:m.tourn?`🏆 ${m.tourn.name||"Tournament"}`:`${m.ha==="A"?"at ":"v "}${m.opp}`;
const tAvOpen=t=>!!t&&tEnd(t)>=todayLocal();
// a tournament game's own answers if a coach set any, otherwise the tournament's
const avFor=m=>m&&Object.keys(AV[m.id]||{}).length||!m||!m.tournament_id?AV[m&&m.id]||{}:AV["t:"+m.tournament_id]||{};
function siteUrl(){return location.origin+location.pathname}
function availView(){
  let m=avTarget(availMatch);if(m&&m.tournament_id&&!Object.keys(AV[m.id]||{}).length&&!AV_MINE[m.id]){const t=avTarget("t:"+m.tournament_id);if(t){m=t;availMatch=t.id}}
  if(!m)return `<div class="card empty">That fixture couldn't be found. Ask the coach for a new link.</div>`;
  const kids=canWrite?[]:myKids();let roster=players.filter(m.ev?p=>p.current:inGames).sort((a,b)=>(+a.num||99)-(+b.num||99));
  const head=`<h2>${m.ev?`Is ${PRN.s} coming?`:`Can ${PRN.s} make it?`}</h2>
    <p><b>${esc(avWhat(m))}</b><br>${esc(avWhen(m))}${m.ko?` · ${esc(m.ko)} kick-off`:""}${m.venue?` · ${esc(m.venue)}`:""}</p>${m.tourn?`<p class="hint" style="margin:0">One answer for the whole tournament${tDays(m.tourn).length>1?", all days":""}.</p>`:""}`;
  if(kids.length){roster=roster.filter(p=>kids.includes(p.name));if(!roster.length)return `<section class="card stack">${head}<p class="hint">${kids.map(esc).join(" and ")} ${kids.length>1?"are":"is"} training with us for now, so there's nothing to answer for this game. The coach will let you know when ${PRN.sh} can play.</p><div class="btns"><button class="btn ghost" data-view="training">Training</button></div></section>`}
  else if(PREQ&&!canWrite){parentNext="avail";return `<section class="card stack">${head}${joinBox(`To answer, type the family code the coach sent you. You only do this once on this phone.`)}</section>`}
  return `<section class="card stack">${head}
    <p class="hint">${canWrite?avCoachHint():`${kids.length?`Answering for ${kids.map(esc).join(" and ")}.`:`Tap the answer next to your ${PRN.kid}'s name.`} Only the coaches can see the answers.`}${!kids.length&&PL_ON&&!canWrite?` Got a family code? <button class="mini" data-view="parents" data-pnext="avail">Sign in</button>`:""}</p>
    <div class="av">${roster.map(p=>avRow(p.name,(canWrite?AV:AV_MINE)[m.id]&&(canWrite?AV:AV_MINE)[m.id][p.name],"av",(AVBY[m.id]||{})[p.name])).join("")}</div>
    ${canWrite&&m.ev?`<div class="btns"><button class="btn gold" data-evopen="${esc(m.ev.id)}">Back to the event</button></div>`:canWrite?`<div class="btns"><button class="btn gold" data-pick="${esc(m.id)}">${m.squad&&m.squad.length?"Back to the squad":"Pick squad"}</button><button class="btn ghost" data-view="availall">One ${esc(PRN.kid)}, every game</button><button class="btn ghost" data-view="fixtures">Fixtures</button></div>`:`<div class="btns">${m.ev?`<button class="btn ghost" data-evopen="${esc(m.ev.id)}">Back to the event</button>`:""}<button class="btn ghost" data-view="availall">Answer for every game coming up</button></div>`}</section>`;
}
let availMatch=null;const AV_MINE={};
// ---------- parent login (family codes, supabase/10_parent_login.sql) ----------
// Each player has a family code the coach sends privately. Typing it once gives this phone an anonymous sign-in
// (no email, no name) linked to that child: the parent then answers availability for their own child and gets one
// vote per family. With "parents must sign in" on, the open availability links and phone votes stop working.
let PL_ON=false,PREQ=false,KIDS=[],FAMV={},FAM=null,parentNext=null;
const isParent=()=>!!(me&&(me.is_anonymous||!me.email));
const myKids=()=>isParent()?KIDS:[];
const fmtCode=c=>c?c.slice(0,3)+"-"+c.slice(3):"";
async function copyOut(tx,msg){try{await navigator.clipboard.writeText(tx);toast(msg)}catch(e){prompt("Copy this",tx)}}
// "Tell another coach": a coach sends Touchline Tales to a coach at another team through the phone's own share sheet
// (WhatsApp, Messages...). The ref tag names the team and where it was tapped, so sign-ups can be traced back.
// No prices in the message (they change, and the iPhone app mustn't point people to buy outside it).
const TT_SHARE_APP="https://apps.apple.com/gb/app/id6840618057";
async function ttShare(from){if(!canWrite||window.DEMO)return;
  const slug=String(TEAM.slug||`${TEAM.name||""} ${TEAM.ageShort||""}`).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"team";
  const url=`https://touchlinetales.club/?ref=coach-${slug}${from?"-"+from:""}`,who=`${TEAM.name||""} ${TEAM.ageShort||""}`.trim();
  const text=`We use Touchline Tales for ${who||"our team"}. Fixtures, availability, live match updates and alerts for parents, all in one place, and it's set up in minutes. Worth a look for your team: ${url}\n\nOn iPhone there's an app too: ${TT_SHARE_APP}`;
  try{if(sb)sb.rpc("log_coach_view",{p_area:"share-"+(from||"home"),p_app:NATIVE}).then(()=>{},()=>{})}catch(e){}
  if(navigator.share){try{await navigator.share({title:"Touchline Tales",text});return}catch(e){if(e&&e.name==="AbortError")return}}
  copyOut(text,"Copied. Paste it into a message to the other coach.")}
document.addEventListener("click",e=>{const b=e.target.closest("[data-ttshare]");if(b){e.preventDefault();e.stopPropagation();ttShare(b.dataset.ttshare)}},true);
async function loadParentSettings(){if(!sb)return;try{const {data,error}=await sb.from("parent_settings").select("required").maybeSingle();if(error)return;PL_ON=true;PREQ=!!(data&&data.required);authBox()}catch(e){}}
async function loadParent(){KIDS=[];FAMV={};if(!sb||!isParent())return;
  try{const [k,a,v]=await Promise.all([sb.rpc("my_children"),sb.rpc("my_availability"),sb.rpc("my_votes")]);
    KIDS=(k.data||[]).map(r=>typeof r==="string"?r:r.my_children).filter(Boolean);
    (a.data||[]).forEach(r=>{(AV_MINE[r.match_id]=AV_MINE[r.match_id]||{})[r.player]=r.status});
    (v.data||[]).forEach(r=>{FAMV[r.poll_id]=r.choice})}catch(e){}}
function joinBox(why){return `${why?`<p class="hint" style="margin:0">${why}</p>`:""}<form id="pForm" class="btns"><input type="text" id="pCode" placeholder="Family code, e.g. 7K3-M9Q" aria-label="Family code" autocomplete="off" autocapitalize="characters" spellcheck="false" style="max-width:240px"><button class="btn gold" type="submit">Sign in</button></form>`}
async function parentJoin(){const el=$("#pCode"),code=(el&&el.value||"").replace(/[^a-z0-9]/gi,"").toUpperCase();
  if(code.length!==6){toast("Family codes are six letters and numbers, like 7K3-M9Q.");return}
  if(canWrite){toast("You're signed in as a coach. Sign out first to use a family code.");return}
  if(!me){const {data,error}=await sb.auth.signInAnonymously();if(error||!data||!data.user){toast("Parent sign-in isn't switched on for this site yet. Ask the coach.");return}me=data.user}
  const {data,error}=await sb.rpc("link_family",{p_code:code});
  if(error){toast(/too many/i.test(error.message)?"Too many tries. Wait an hour, or ask the coach to check the code.":"Couldn't check that code. Try again.");return}
  if(!data){toast("That code isn't right. Check it with the coach.");return}
  await loadParent();await loadKit();kitDraft=null;await loadNotices();await loadMsgs();await loadTav();logActive();await loadMyDays();await loadGallery();alSync();authBox();toast(`Signed in. This phone is linked to ${data}.`);
  const nx=parentNext;parentNext=null;if(nx)setView(nx);else render()}
async function parentLeave(n){
  if(n){await sb.rpc("unlink_family",{p_player:n});await loadParent();await loadKit();await loadGallery();kitDraft=null;authBox();render();toast(`${n} is no longer linked to this phone.`);return}
  if(!confirm("Sign this phone out? You'll need the family code to sign in again."))return;
  await sb.rpc("unlink_family",{p_player:null});KIDS=[];FAMV={};await sb.auth.signOut();toast("This phone is signed out.")}
const coachToo=()=>`<p class="hint" style="margin:0">Are you one of the coaches? <button class="mini" id="signIn">Coach sign in</button> You'll see the coach view, and can answer for every ${esc(PL.replace(/s$/,""))}, your own included.</p>`;
function parentsView(){const kid=PRN.kid,kids=myKids();
  const what=`<ul style="margin:0;padding-left:20px"><li>Tell the coaches whether your ${kid} can make each game</li><li>Vote in team votes, one vote per family</li><li>Add your ${kid}'s kit sizes for the coaches</li>${PHOTOS_ON&&GAL_DB?`<li>See the team's match-day photos and add your own</li>`:""}</ul>`;
  if(!PL_ON)return `<section class="card stack"><h2>👪 Parents</h2><p>Parent sign-in isn't switched on for this team yet.</p></section>`;
  if(canWrite)return `<section class="card stack"><h2>👪 Parents</h2><p>You're signed in as a coach. Each family's code is on the Squad page.</p><div class="btns"><button class="btn gold" data-view="squad">Family codes</button></div></section>`;
  if(kids.length)return `<section class="card stack"><h2>👪 Parents</h2><p>This phone is signed in for <b>${kids.map(esc).join(" and ")}</b>. You can:</p>${what}
    <div class="av">${kids.map(n=>`<div class="row"><span>${esc(n)}</span><button class="mini" data-punlink="${esc(n)}">Remove</button></div>`).join("")}</div>
    <div class="btns"><button class="btn gold" data-view="availall">Answer for the games coming up</button></div>
    <p class="hint" style="margin:0">Other parent or carer? They type the same family code on their own phone, and you'll both see the same answers.</p>
    <h3>Another ${kid} in the squad?</h3>${joinBox("Type their family code as well.")}
    <div class="btns"><button class="btn ghost" id="pLeave">Sign this phone out</button></div>${coachToo()}</section>${kitFamCard()}`;
  return `<section class="card stack"><h2>👪 Parents</h2><p>Sign in with the family code the coach sent you. You only do this once on each phone, and both parents (or any carer) can use the same code on their own phones. Then you can:</p>${what}${joinBox("")}
    <p class="hint">No code? Ask the coach. We don't ask for your name or email: the code just tells the site which ${kid} is yours, so please keep it to your family.</p>${coachToo()}</section>`}
// Home, top of the page: a parent not signed in sees the family-code box first thing (9 Dec 2026: parents opening the
// app couldn't find it lower down). Gone once the phone is signed in; anyone who isn't a parent can hide it.
function parentHomeCard(){if(!PL_ON||canWrite||myKids().length)return "";try{if(localStorage.getItem(SK+".plHide"))return ""}catch(e){}
  return `<section class="card stack pl-home"><h2 style="margin:0">👪 Parent? Sign in here</h2>${joinBox(`Type the family code the coach sent you for your ${esc(PRN.kid)}, like 7K3-M9Q. You only do this once on this phone. Then you can tell the coaches if your ${esc(PRN.kid)} can make games, vote, and more.`)}<p class="hint" style="margin:0">No code? Ask the coach. <button class="mini" data-view="parents">More about signing in</button> <button class="mini" data-plhide="1">Not a parent? Hide this</button></p></section>`}
document.addEventListener("click",e=>{if(e.target.closest("[data-plhide]")){try{localStorage.setItem(SK+".plHide","1")}catch(x){}if(view==="home")render();toast("Hidden. Parents can still sign in from 👪 Parent sign in at the top.")}});
// coaches: every player's code, how many phones use it, and the "parents must sign in" switch (on the Squad page)
async function loadFam(){if(!sb||!canWrite)return;const {data,error}=await sb.rpc("family_overview");FAM=error?[]:(data||[]);if(view==="squad")render()}
const famText=f=>`Hi! Here's ${f.player}'s family code for the ${TEAM.name||""} ${TEAM.ageGroup||""} website:\n\n${fmtCode(f.code)}\n\nOpen ${siteUrl()}?parents on your phone and type it in once. Each parent or carer can type the same code on their own phone. Then you can tell us whether ${f.player} can make each game, add ${f.player}'s kit sizes, and vote in team votes.\n\nPlease keep it to your family. Thank you! ${TEAM.cheer||SP.ball}`;
function famCard(){if(!canWrite||!PL_ON)return "";const kid=PRN.kid;
  if(!FAM){loadFam();return `<section class="card edit-only"><h2>👪 Family codes</h2><p class="hint">Loading…</p></section>`}
  return `<section class="card stack edit-only"><h2>👪 Family codes</h2>
    <p class="hint">Send each family their ${kid}'s code privately, not in the group chat. They type it once on the Parents page (both parents can use the same code, each on their own phone), then they can answer availability for their own ${kid}, add their kit sizes, and vote, one vote per family. "New code" stops the old one working and signs out every phone that used it.</p>
    ${FAM.length?`<div class="av">${FAM.map(f=>`<div class="row" style="flex-wrap:wrap;gap:6px"><span style="flex:1 1 140px"><b>${esc(f.player)}</b> <code>${esc(fmtCode(f.code))}</code></span><span class="hint">${f.phones?`${f.phones} phone${f.phones>1?"s":""}`:"No phones yet"}</span><button class="mini" data-famcopy="${esc(f.player_id)}">Copy message</button><button class="mini" data-famnew="${esc(f.player_id)}">New code</button></div>`).join("")}</div>
    <div class="btns"><button class="btn ghost" id="famAll">Copy all codes</button></div>`:`<p class="hint">Codes appear here once players are in the squad.</p>`}
    <h3>Parents must sign in</h3><p class="hint">${PREQ?"On: only signed-in parents can answer availability and vote.":"Off: anyone with the link can still answer availability and vote, as before. Turn this on once every family has their code."}</p>
    <div class="seg" role="group" aria-label="Parents must sign in"><button data-preq="1" aria-pressed="${PREQ}">On</button><button data-preq="0" aria-pressed="${!PREQ}">Off</button></div></section>`}

// ---------- pick the squad for a fixture (Live match uses it) ----------
let pickMatch=null,PICK=null;
// a tournament's squad (tournaments.squad, supabase/15_tournament_squad.sql) is picked before its games are on the site:
// pickMatch is then "t:<tournament id>", and every game added to the tournament starts with that squad
const pickTourn=()=>pickMatch&&String(pickMatch).startsWith("t:")?tournaments.find(t=>t.id===pickMatch.slice(2)):null;
const tSquad=t=>(t&&Array.isArray(t.squad)?t.squad:[]).filter(Boolean);
const tSquadOpen=t=>!!t&&tEnd(t)>=todayLocal();
// the squad list with each player's availability answer (refreshed every time Pick squad opens), a count of the answers,
// and a flag where the ticks and the answer disagree: picked but can't make it, or not picked but can
function pickList(roster,a,avk=PICK.id){const lab={yes:"✅ Can make it",maybe:"❔ Maybe",no:"❌ Can't make it"};
  const c={yes:0,maybe:0,no:0,none:0};roster.forEach(p=>c[lab[a[p.name]]?a[p.name]:"none"]++);
  const flag=p=>PICK.set.has(p.name)?(a[p.name]==="no"?` <b class="pkwarn">⚠️ picked</b>`:""):(a[p.name]==="yes"?` <b class="pkwarn">not picked</b>`:"");
  return `<p class="pkcount">${Object.keys(a).length?`✅ ${c.yes} can make it · ❔ ${c.maybe} maybe · ❌ ${c.no} can't · ${c.none} no answer`:"No availability answers yet."}</p>
  <div class="av">${roster.map(p=>`<label class="row${PICK.set.has(p.name)&&a[p.name]==="no"?" pkbad":""}" for="pk-${esc(p.id)}" style="cursor:pointer"><span><input type="checkbox" id="pk-${esc(p.id)}" data-pk="${esc(p.name)}"${PICK.set.has(p.name)?" checked":""} style="width:20px;height:20px;vertical-align:-4px;margin-right:8px"><b>${esc(p.num??"")}</b> ${esc(p.name)}</span><span class="hint">${lab[a[p.name]]||"No answer"}${a[p.name]&&(AVBY[avk]||{})[p.name]?" (coach)":""}${flag(p)}</span></label>`).join("")}</div>
  <p class="hint pkn">${PICK.set.size} picked. A parent told you on WhatsApp? <button class="mini" data-avset="${esc(avk)}">Set answers</button></p>`}
// answers that came in since the site was opened: reload them when Pick squad opens, or when the coach comes back to it.
// Before the coach has saved a squad or touched a tick, the starting ticks follow the fresh answers.
async function pickRefresh(){await loadAvail();if(view!=="pick")return;if(PICK&&!PICK.touched&&!PICK.saved)PICK=null;render()}
function pickTView(t){const a=AV[pickMatch]||{};const roster=players.filter(inGames).sort((x,y)=>(+x.num||99)-(+y.num||99));
  if(!PICK||PICK.id!==pickMatch)PICK={id:pickMatch,saved:tSquad(t).length>0,set:new Set(tSquad(t).length?tSquad(t):roster.filter(p=>a[p.name]!=="no").map(p=>p.name))};
  const d=new Date(t.date+"T12:00:00");
  return `<section class="card stack"><h2>Pick the tournament squad</h2><p><b>🏆 ${esc(t.name||"Tournament")}</b>, ${tDays(t).length>1?esc(tRange(t,true)):ukDate(d,{weekday:"long"})}${t.venue?` · ${esc(t.venue)}`:""}</p>
  <p class="hint">Tick who's going. Parents see the squad on the tournament card, every game you add to the tournament starts with these players, and Live match uses them on the day. Parents' answers for the tournament are shown where they've replied.</p>
${pickList(roster,a)}
  ${tSquadOpen(t)?`<label class="row" style="cursor:pointer"><span><input type="checkbox" id="pickAlert" checked style="width:20px;height:20px;vertical-align:-4px;margin-right:8px">📣 Send a squad alert to parents' phones</span></label><p class="hint">Only sent when the squad is new or has changed since the last alert.</p>`:""}
  <div class="btns"><button class="btn gold" id="pickSave">Save squad</button><button class="btn" id="pickSavePost">Save and make the squad post</button><button class="btn ghost" data-view="fixtures">Cancel</button></div></section>`}
async function pickTSave(t){const sq=[...PICK.set].sort((a,b)=>(+(players.find(p=>p.name===a)||{}).num||99)-(+(players.find(p=>p.name===b)||{}).num||99));
  const tell=!!($("#pickAlert")&&$("#pickAlert").checked&&sq.length);
  try{await db.collection("tournaments").doc(t.id).update({squad:sq});t.squad=sq}catch(e){toast(/squad/.test(e&&e.message||"")?"The site's database needs a quick update before it can save a tournament squad. Ask Touchline Tales.":"Couldn't save the squad. Try again.");return null}
  // games already added that haven't kicked off get the same squad
  for(const g of tGames(t).filter(g=>!result(g)&&!g.postponed&&!(g.live&&g.live.status&&g.live.status!=="pre"))){try{await db.collection("matches").doc(g.id).update({squad:sq});g.squad=sq;try{localStorage.removeItem(liveKey(g.id))}catch(e){}}catch(e){}}
  const r=tell?await alSend({tsquad:t.id}):null;
  toast(`Squad saved: ${sq.length} players.${r==null?"":r>=0?" Parents with alerts on have been told.":" No change since the last alert, so none sent."}`);return t}
function pickView(){const pt=pickTourn();if(pt)return pickTView(pt);if(String(pickMatch||"").startsWith("t:"))return `<div class="card empty">Tournament not found.</div>`;
  const m=matches.find(x=>x.id===pickMatch);if(!m)return `<div class="card empty">Fixture not found.</div>`;
  const a=avFor(m),avk=Object.keys(AV[m.id]||{}).length?m.id:avKey(m);const roster=players.filter(inGames).sort((x,y)=>(+x.num||99)-(+y.num||99));
  const ts=m.tournament_id?tSquad(tournaments.find(t=>t.id===m.tournament_id)):[];
  if(!PICK||PICK.id!==m.id)PICK={id:m.id,saved:!!(m.squad&&m.squad.length||ts.length),set:new Set(m.squad&&m.squad.length?m.squad:ts.length?ts:roster.filter(p=>a[p.name]!=="no").map(p=>p.name))};
  const d=new Date(m.date+"T12:00:00");
  return `<section class="card stack"><h2>Pick the squad</h2><p><b>${m.ha==="A"?"at ":"v "}${esc(m.opp)}</b>, ${ukDate(d,{weekday:"long"})}${m.ko?` · ${esc(m.ko)} KO`:""}</p>
  <p class="hint">Tick who's in the squad. Live match will use exactly these players on the day, and the squad post will use them too. Parents' answers are shown where they've replied${m.tournament_id?" (their answer for the whole tournament)":""}.</p>
${pickList(roster,a,avk)}
  ${pickAlertable(m)?`<label class="row" style="cursor:pointer"><span><input type="checkbox" id="pickAlert" checked style="width:20px;height:20px;vertical-align:-4px;margin-right:8px">📣 Send a squad alert to parents' phones</span></label><p class="hint">Only sent when the squad is new or has changed since the last alert.</p>`:""}
  <div class="btns"><button class="btn gold" id="pickSave">Save squad</button><button class="btn" id="pickSavePost">Save and make the squad post</button><button class="btn ghost" data-view="fixtures">Cancel</button></div></section>`}
function pickAlertable(m){return !m.practice&&!m.postponed&&!result(m)&&(m.date||"")>=todayLocal()&&!(m.live&&m.live.status&&m.live.status!=="pre")}
async function pickSave(){const pt=pickTourn();if(pt)return pickTSave(pt);const m=matches.find(x=>x.id===pickMatch);const roster=players.map(p=>p.name);const sq=[...PICK.set].sort((a,b)=>(+(players.find(p=>p.name===a)||{}).num||99)-(+(players.find(p=>p.name===b)||{}).num||99));
  const tell=!!($("#pickAlert")&&$("#pickAlert").checked&&sq.length);
  try{await db.collection("matches").doc(m.id).update({squad:sq});m.squad=sq;try{localStorage.removeItem(liveKey(m.id))}catch(e){}}catch(e){toast("Couldn't save the squad. Try again.");return null}
  // the alert goes to phones with kick-off reminders on; the function only sends it when the squad is new or changed
  const r=tell?await alSend({squad:m.id}):null;
  toast(`Squad saved: ${sq.length} players.${r==null?"":r>=0?" Parents with alerts on have been told.":" No change since the last alert, so none sent."}`);return m}
window.monthFixtures=ym=>sortMatches(matches.filter(m=>(m.date||"").startsWith(ym||"")&&!m.postponed&&m.stage!=="placeholder")).map(m=>Object.assign({},m,{res:result(m)}));
// ---------- matchday details (matches.matchday, supabase/9_matchday_and_more.sql): meet time, kit, pitch, postcode ----------
const MD=m=>m&&m.matchday||{};
// a tournament game shows the tournament's meet time, kit and postcode unless the game has its own (display only, never in forms)
const MDX=m=>{const t=m&&m.tournament_id&&tournaments.find(x=>x.id===m.tournament_id);if(!t||!t.matchday)return MD(m);const d=TMD(t);return Object.assign({},d.meet?{meet:d.meet}:{},d.kit?{kit:d.kit}:{},d.postcode?{postcode:d.postcode}:{},d.notice?{notice:d.notice}:{},MD(m))};
const TKITS=()=>TEAM.kits||{home:{label:"Home"}},kitLabel=k=>!k?"":(TKITS()[k]&&TKITS()[k].label?TKITS()[k].label+" kit":k);
// Kit name inside a sentence: "Wear the yellow kit", but a name like "Octopus Energy kit" keeps its capitals
function kitLow(k){const l=kitLabel(k);return /^[A-Z]?[a-z]* kit$/.test(l)?l.toLowerCase():l}
function mdBits(m){const d=MDX(m);return [d.meet?`Meet ${d.meet}`:"",d.pitch?`Pitch ${d.pitch}`:"",kitLabel(d.kit)].filter(Boolean)}
// map links (26 Nov 2026): a Google Maps search for the venue without pitch numbers and formats ("RUSSELL FOSTER FOOTBALL CENTRE 7 v 7
// Pitch 7" -> "RUSSELL FOSTER FOOTBALL CENTRE"), plus the postcode when one was added, so the map finds the ground and not "Pitch 7"
const mapClean=v=>String(v||"").replace(/\b(pitch|pitches|field|court)\s*[a-z]?\d*[a-z]?\b/gi," ").replace(/\b\d+\s*(v|vs|a)\s*\d+\b/gi," ").replace(/#\s*\d+/g," ").replace(/\b(3g|4g|astro(turf)?|all weather)\b/gi," ").replace(/[()]/g," ").replace(/\s+/g," ").replace(/[\s,·-]+$|^[\s,·-]+/g,"").trim();
const gmaps=(...p)=>{const q=p.filter(Boolean).join(", ");return q?"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q):""};
const mapsUrl=m=>gmaps(mapClean(m.venue)||m.venue,MDX(m).postcode);
const mapLink=(u,txt)=>u?`<a class="maplink" href="${u}" target="_blank" rel="noopener">${txt||"🧭 Map"}</a>`:"";
// weather at kick-off for the place the game is played (26 Nov 2026). Where: the game's postcode (Matchday details), else its
// tournament's postcode, else a postcode written in the venue, else the venue's name looked up on OpenStreetMap (Photon) and kept
// within 80 km of TEAM.area, so a "Temple Park Centre" in Sheffield can't win over the one up the road; a home game with no venue
// uses TEAM.area itself, and so does any game whose venue cannot be found (grassroots games are local and weather is regional). Forecast from Open-Meteo, up to 15 days ahead. None of these need a key, and only the venue is sent.
const WX={},WXP={};const WXI={0:"☀️",1:"🌤️",2:"⛅",3:"☁️",45:"🌫️",48:"🌫️",51:"🌦️",53:"🌦️",55:"🌦️",56:"🌧️",57:"🌧️",61:"🌧️",63:"🌧️",65:"🌧️",66:"🌧️",67:"🌧️",71:"🌨️",73:"🌨️",75:"❄️",77:"🌨️",80:"🌦️",81:"🌧️",82:"⛈️",85:"🌨️",86:"❄️",95:"⛈️",96:"⛈️",99:"⛈️"};
const WXA=TEAM.area&&isFinite(TEAM.area.lat)?TEAM.area:null,WXPC=/\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i;
// "RUSSELL FOSTER FOOTBALL CENTRE 7 v 7 Pitch 7" -> "russell foster football centre"
const wxClean=v=>String(v||"").replace(WXPC,"").replace(/\b(pitch|pitches|field|court)\s*[a-z]?\d*[a-z]?\b/gi," ").replace(/\b\d+\s*(v|vs|a)\s*\d+\b/gi," ").replace(/#\s*\d+/g," ").replace(/\b(3g|4g|astro(turf)?|all weather|grass|main|top|bottom)\b/gi," ").replace(/[()]/g," ").replace(/\s+/g," ").replace(/[\s,·-]+$|^[\s,·-]+/g,"").trim().toLowerCase();
const wxKm=(a,b)=>{const r=Math.PI/180,x=(b.lon-a.lon)*r*Math.cos((a.lat+b.lat)*r/2),y=(b.lat-a.lat)*r;return Math.sqrt(x*x+y*y)*6371};
const wxStore=()=>{try{return JSON.parse(localStorage.getItem(SK+"-wxgeo")||"{}")}catch(e){return {}}};
// a place -> {lat,lon} or null, remembered on the phone so each venue is looked up once
function wxGeo(w){const k=w.pc?"pc:"+w.pc:"q:"+w.q;if(k in WXP)return WXP[k];const s=wxStore();if(k in s)return WXP[k]=Promise.resolve(s[k]);
  const keep=g=>{try{const s2=wxStore();s2[k]=g;localStorage.setItem(SK+"-wxgeo",JSON.stringify(s2))}catch(e){}return g};
  const photon=q=>fetch("https://photon.komoot.io/api/?limit=5&lang=en&q="+encodeURIComponent(q)+(WXA?`&lat=${WXA.lat}&lon=${WXA.lon}`:"")).then(r=>r.json())
    .then(j=>{const f=(j.features||[]).map(f=>({lat:f.geometry.coordinates[1],lon:f.geometry.coordinates[0],cc:f.properties.countrycode})).find(g=>g.cc==="GB"&&(!WXA||wxKm(WXA,g)<=80));return f?{lat:+f.lat.toFixed(3),lon:+f.lon.toFixed(3)}:null});
  // OpenStreetMap's own search as a second try, inside a box about 80 km round the home town
  const nomi=q=>fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=gb&q="+encodeURIComponent(q)+(WXA?`&bounded=1&viewbox=${WXA.lon-1.2},${WXA.lat+0.7},${WXA.lon+1.2},${WXA.lat-0.7}`:"")).then(r=>r.json())
    .then(j=>{const f=(j||[]).map(x=>({lat:+x.lat,lon:+x.lon})).find(g=>!WXA||wxKm(WXA,g)<=80);return f?{lat:+f.lat.toFixed(3),lon:+f.lon.toFixed(3)}:null});
  return WXP[k]=(w.pc?fetch("https://api.postcodes.io/postcodes/"+encodeURIComponent(w.pc)).then(r=>r.json()).then(j=>{const g=j&&j.result;return g?{lat:+g.latitude.toFixed(3),lon:+g.longitude.toFixed(3)}:null})
    :photon(w.q).catch(()=>null).then(g=>g||nomi(w.q)).then(g=>g||(w.q.includes(",")?photon(w.q.split(",")[0]).catch(()=>null):null))).then(keep,()=>{delete WXP[k];return null})}
// where a game (or a tournament, given as {tourn}) is played, for the forecast
function wxWhere(m){const t=m.tourn,pc=(t?TMD(t).postcode:MDX(m).postcode)||((WXPC.exec(m.venue||"")||[]).slice(1,3).join(""));const venue=t?t.venue:m.venue;
  if(pc)return {pc:pc.replace(/\s+/g,"").toUpperCase()};const q=wxClean(venue);if(q.length>2)return {q};
  return !venue&&WXA&&(m.ha==="H"||(t&&!t.venue))?{area:1}:null}
function wxFor(m){if(!m||!m.date||m.postponed)return null;const days=(new Date(m.date+"T12:00:00")-new Date(todayLocal()+"T12:00:00"))/864e5;if(days<0||days>15)return null;
  const w=wxWhere(m);if(!w)return null;const time=m.tourn?TMD(m.tourn).meet:m.ko,hr=Math.min(23,+(/^(\d{1,2})/.exec(time||"")||[0,m.tourn?10:12])[1]);
  const k=(m.tourn?"t:"+m.tourn.id:m.id)+"|"+JSON.stringify(w)+"|"+m.date+"|"+hr;if(k in WX)return WX[k];WX[k]=null;
  (w.area?Promise.resolve(WXA):wxGeo(w)).then(g=>{g=g||WXA;if(!g)throw 0;
    return fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.lat}&longitude=${g.lon}&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&wind_speed_unit=mph&timezone=Europe%2FLondon&start_date=${m.date}&end_date=${m.date}`)})
  .then(r=>r.json()).then(j=>{const h=j.hourly;if(!h||!h.time)throw 0;const i=Math.max(0,h.time.findIndex(t=>+t.slice(11,13)===hr));if(h.temperature_2m[i]==null)throw 0;
    WX[k]={t:Math.round(h.temperature_2m[i]),p:h.precipitation_probability[i],c:h.weather_code[i],w:Math.round(h.wind_speed_10m[i])};
    if(["md","home","fixtures","matchday","tr"].includes(view)&&!document.querySelector("#main form")&&!document.querySelector("#main textarea:focus,#main input:focus"))render()}).catch(()=>{});
  return null}
function wxText(m,bare){const w=wxFor(m);return w?`${bare?"":(WXI[w.c]||"🌡️")+" "}${w.t}°C${w.p!=null?`, ${w.p}% chance of rain`:""}${w.w>=15?`, windy (${w.w} mph)`:""}`:""}
const wxIcon=m=>{const w=wxFor(m);return w&&WXI[w.c]||"🌡️"};
// a tournament's weather at its start (meet time, else 10am), for the tournament card, page and home hero
const tWxM=t=>({tourn:t,date:t.date}),tWx=t=>t&&tEnd(t)>=todayLocal()&&wxText(tWxM(t))?wxText(tWxM(t))+(TMD(t).meet?" at the start":" in the morning"):"";
// ---------- matchday: one screen for the whole day ----------
// Parents: arrival, directions, kit, weather, availability and last-minute changes. Coaches: squad, line-up and the
// live match (timer, subs, goals), plus messages. Afterwards: result, award, photos and the report.
let mdayMatch=null;
function mdayPick(){const t=todayLocal(),live=liveNow().find(m=>m.live.status!=="ft");if(live)return live;
  const today=sortMatches(matches.filter(m=>m.date===t&&!m.postponed));if(today.length)return today.find(m=>!result(m))||today[today.length-1];
  const recent=sortMatches(matches.filter(m=>result(m)&&m.date<t&&(new Date(t)-new Date(m.date))<=2*864e5));const nx=nextFixture();
  return nx&&(new Date(nx.date)-new Date(t))<=864e5?nx:recent[recent.length-1]||nx}
function matchdayView(){const m=matches.find(x=>x.id===mdayMatch)||mdayPick();if(!m)return `<div class="card empty">No game coming up yet.</div>`;mdayMatch=m.id;
  const r=result(m),live=isLive(m),done=!!r||(m.live&&m.live.status==="ft")||m.hidden&&!isFixture(m),d=MDX(m),id=esc(m.id);
  const when=ukDate(m.date+"T12:00:00",{weekday:"long"});
  const head=`<section class="card"><div class="kick hint" style="font-weight:800;text-transform:uppercase;letter-spacing:.08em">${live?"🔴 Live now":done?"Full time":"Matchday"} · ${esc(when)}</div><h2 style="margin:4px 0 0">${m.ha==="A"?"at":"v"} ${esc(m.opp||"TBC")}</h2>
    ${done&&!m.hidden&&r?`<p style="font:800 28px var(--body);margin:6px 0 0">${m.us}–${m.them} <span class="chip ${r}">${r}</span></p>`:""}${m.postponed?`<div class="note" style="margin-top:8px"><b>⚠️ Postponed.</b> New date to be confirmed.</div>`:""}${d.notice?`<div class="note" style="margin-top:8px"><b>📣 Latest:</b> ${esc(d.notice)}</div>`:""}</section>`;
  const facts=[["🕘",d.meet?`Arrive by ${d.meet}`:""],["⏰",m.ko?`${m.ko} kick-off`:"Kick-off TBC"],["📍",[m.venue,d.pitch?`Pitch ${d.pitch}`:""].filter(Boolean).join(" · ")],["👕",d.kit?`Wear the ${kitLow(d.kit)}`:""],[wxIcon(m),(t=>t?t+" at kick-off":"")(wxText(m,true))]].filter(([,v])=>v);
  const parents=done?"":`<section class="card stack"><h3>For parents</h3><div class="mdinfo" style="display:flex;flex-direction:column;gap:6px;font-weight:600">${facts.map(([i,v])=>`<div><span style="display:inline-block;width:26px">${i}</span>${esc(v)}</div>`).join("")}</div>
    ${m.squad&&m.squad.length?`<div><b>👕 Who's playing (${m.squad.length})</b>${wpChips(m.squad)}</div>`:""}
    <div class="btns">${live?`<button class="btn gold" data-tl="${id}">Follow live</button>`:`<button class="btn gold" data-mdayav="${esc(avKey(m))}">Can your ${PRN.kid} make it?</button><button class="btn ghost" data-view="availall">All games</button>`}${mapsUrl(m)?`<a class="btn ghost" href="${mapsUrl(m)}" target="_blank" rel="noopener">🧭 Directions</a>`:""}<button class="btn ghost" data-view="alerts">🔔 Alerts</button></div></section>`;
  const coach=!canWrite?"":done?`<section class="card stack edit-only"><h3>After the game</h3><div class="btns">${qrOk(m)&&!(m.report&&m.report.trim())?`<button class="btn gold" data-qrep="${esc(m.id)}">⚡ Quick match report</button>`:""}<button class="btn gold" data-edit="${id}">Result and ${esc(POTM)}</button>${(tn=>tn?`<button class="btn ghost" data-trep="${esc(tn.id)}">${hasTReport(tn)?"Edit the tournament report":"📝 Write the tournament report"}</button>`:`<button class="btn ghost" data-mdayrep="${id}">${m.report&&m.report.trim()?"Edit the report":"✨ Write the report"}</button>`)(tournamentOf(m))}<button class="btn ghost" data-gfx="ft" data-mid="${id}"${r?"":" disabled"}>Result post</button><button class="btn ghost" data-gfx="potm" data-mid="${id}"${m.potm?"":" disabled"}>PotM post</button></div><div class="btns">${galAdd(m.id)}</div></section>`
    :`<section class="card stack edit-only"><h3>For coaches</h3>${m.comp!=="Tournament"||m.tournament_id?`<div class="avsum" style="margin:0">${avSummary(avKey(m))}</div>`:""}
      <div class="btns"><button class="btn ghost" data-pick="${id}">${m.squad&&m.squad.length?`Squad picked (${m.squad.length})`:"Pick squad"}</button><button class="btn gold" data-live="${id}">▶ Line-up and live match</button><button class="btn ghost" data-tbmatch="${id}">📋 Tactics board</button><button class="btn ghost" data-msg="${id}">Parents' message</button><button class="btn ghost" data-medit="${id}">Matchday details</button></div>
      <p class="hint" style="margin:0">Live match has the line-up, the match timer, substitutions and ${SP.goals}; parents follow along and get alerts.</p></section>`;
  const after=!done?"":`${m.potm?`<section class="card"><h3>${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}</h3><p style="font:800 22px var(--body);margin:0">${POTM_IC} ${esc(m.potm)}</p></section>`:""}
    ${(tn=>tn&&hasTReport(tn)?`<section class="card"><h3>Tournament report</h3><p style="margin:0">${esc(clip(tn.report,320))}</p><div class="btns" style="margin-top:8px"><button class="btn ghost" data-tour="${esc(tn.id)}">Read it all</button></div></section>`:"")(tournamentOf(m))}${m.report&&m.report.trim()?`<section class="card"><h3>Match report</h3><p style="margin:0">${esc(clip(m.report,320))}</p><div class="btns" style="margin-top:8px"><button class="btn ghost" data-md="${id}">Read it all</button></div></section>`:""}
    ${(ps=>ps.length?`<section class="card"><h3>Photos (${ps.length})</h3>${galGrid(ps)}</section>`:"")(galOf(m.id))}
    <div class="btns"><button class="btn ghost" data-md="${id}">Full match page</button>${m.live&&m.live.events&&m.live.events.length?`<button class="btn ghost" data-tl="${id}">Match timeline</button>`:""}</div>`;
  return `<div class="stack">${head}${parents}${coach}${after}</div>`}
function nextFixture(){const today=new Date().toISOString().slice(0,10);return sortMatches(matches.filter(m=>!result(m)&&!m.postponed&&!(m.hidden&&m.live&&m.live.status==="ft")&&(m.date||"")>=today))[0]}
function msgText(m){const d=new Date(m.date+"T12:00:00");
  if(m.tourn){const t=m.tourn;return `🏆 ${TEAM.ageGroup?TEAM.ageGroup+": ":""}${t.name||"Tournament"}\n📅 ${avWhen(m)}${t.venue?`\n📍 ${t.venue}`:""}${tFacts(t).filter(([i])=>i!=="📣").map(([i,v])=>`\n${i} ${v}`).join("")}${tMaps(t)?`\n🧭 ${tMaps(t)}`:""}${TMD(t).notice?`\n\n📣 ${TMD(t).notice}`:""}${tTeams(t).length?`\n${tTeams(t).length} teams entered`:""}\n\nFull details:\n${siteUrl()}?tour=${encodeURIComponent(t.id)}\n\nPlease let us know if your ${PRN.kid} can make it, so we can pick the squad${PREQ?" (first time? type in your family code)":""}:\n${siteUrl()}?avail=${encodeURIComponent(m.id)}\n\nGet squad and ${SP.goal} alerts on your phone:\n${siteUrl()}?alerts\n\nThank you! ${TEAM.cheer||SP.ball}`}
  return `${SP.ball} ${TEAM.ageGroup||"Match"}: ${ukDate(d,{weekday:"long"})}\n\n${m.ha==="A"?"Away at":m.ha==="H"?"Home to":"v"} ${m.opp}${m.comp?` (${compName(m.comp)})`:""}\n${m.ko?`🕙 Kick-off ${m.ko}`:"🕙 Kick-off to be confirmed"}\n${MDX(m).meet?`\n🕘 Meet at ${MDX(m).meet}`:""}\n${m.venue?`📍 ${m.venue}${MDX(m).pitch?`, pitch ${MDX(m).pitch}`:""}`:"📍 Venue to be confirmed"}${MDX(m).kit?`\n👕 ${kitLabel(MDX(m).kit)}`:""}${mapsUrl(m)?`\n🧭 ${mapsUrl(m)}`:""}\n\nFollow the game live on the day:\n${siteUrl()}?live=${encodeURIComponent(m.id)}\n\nPlease let us know if your ${PRN.kid} can make it${PREQ?" (first time? type in your family code)":""}:\n${siteUrl()}?avail=${encodeURIComponent(avKey(m))}\n\nGet kick-off and ${SP.goal} alerts on your phone:\n${siteUrl()}?alerts\n\nThank you! ${TEAM.cheer||SP.ball}`}
function msgView(){const m=avTarget(msgMatch)||nextFixture();if(!m)return `<div class="card empty">No upcoming fixtures.</div>`;
  return `<section class="card stack"><h2>Parents' message</h2>${whenBar(m.date,m.ev?m.ev.title:m.tourn?m.tourn.name||"Tournament":`${m.ha==="A"?"Away at":m.ha==="H"?"Home to":"v"} ${m.opp||""}`)}<p class="hint">Copy this into the parents' WhatsApp group. The link lets each parent say whether their ${PRN.kid} can make it, and you'll see the answers on the Fixtures page.</p>
  <textarea id="msgText" rows="12" style="width:100%;font:15px var(--body)">${esc(msgText(m))}</textarea>
  <div class="btns"><button class="btn gold" id="copyMsg">Copy message</button><button class="btn ghost" data-view="fixtures">Back to fixtures</button></div></section>`}
let msgMatch=null,msgChase=false;
// a reminder for the parents' group naming only the players we haven't heard about
function chaseText(m){const w=avWaiting(m.id);
  return `⏳ Still waiting to hear about ${m.ev?`${m.ev.title} (${avWhen(m)})`:m.tourn?`the ${(m.tourn.name||"tournament").replace(/^the /i,"")} (${avWhen(m)})`:`${avWhen(m)}${m.opp?` ${m.ha==="A"?"at":"v"} ${m.opp}`:""}`}.\n\nNot answered yet: ${w.join(", ")}\n\nPlease tap your ${PRN.kid}'s name and choose Yes, Maybe or No, so we ${m.ev?"know who's coming":"can pick the squad"}:\n${siteUrl()}?avail=${encodeURIComponent(m.id)}\n\nThank you! ${TEAM.cheer||SP.ball}`}
function chaseView(){const m=avTarget(msgMatch);if(!m)return `<div class="card empty">That fixture couldn't be found.</div>`;const w=avWaiting(m.id);
  if(!w.length)return `<section class="card stack"><h2>Chase replies</h2><p>Everyone has answered for this ${m.ev?"event":m.tourn?"tournament":"game"}. Nothing to chase.</p><div class="btns"><button class="btn ghost" data-view="fixtures">Back to fixtures</button></div></section>`;
  return `<section class="card stack"><h2>Chase replies</h2>${whenBar(m.date,m.ev?m.ev.title:m.tourn?m.tourn.name||"Tournament":`${m.ha==="A"?"Away at":m.ha==="H"?"Home to":"v"} ${m.opp||""}`)}<p class="hint">${w.length} ${w.length===1?"player hasn't":"players haven't"} answered yet. Send this to the parents' WhatsApp group. It names only first names, and the answers stay private to the coaches.</p>
  <textarea id="msgText" rows="10" style="width:100%;font:15px var(--body)">${esc(chaseText(m))}</textarea>
  <div class="btns"><button class="btn" id="waMsg">Open in WhatsApp</button><button class="btn ghost" id="copyMsg">Copy message</button><button class="btn ghost" data-view="fixtures">Back to fixtures</button></div>
  ${askOk()?`<p class="hint" style="margin:0">Or send a push to the phones of parents still to answer. It opens this ${m.tourn?"tournament":"game"} so they can tap Yes, Maybe or No. Only phones with alerts on and signed in with their family code get it.</p><div class="btns">${askBtn("avpush",m.id).replace('class="mini"','class="btn gold"')}</div>`:""}</section>`}

// ---------- match alerts (phone notifications) ----------
// Families turn these on per phone. The "notify" Supabase function sends kick-off reminders 10 and 2 minutes (not for tournament games)
// before and live updates (line-up, kick-off, goals, subs, half time, full time). iPhones only allow it from the home-screen app.
// Each phone picks what it gets: reminders (squad, preview, kick-off, postponed), goals, results (full time and player of the match), or everything live.
const AL={sub:null,checked:false,busy:false,prefs:{reminders:true,goals:false,results:false,live:true,avail:true}};
try{Object.assign(AL.prefs,JSON.parse(localStorage.getItem(SK+".alerts")||"{}"))}catch(e){}
function alIos(){return /iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)}
function alStandalone(){return NATIVE||matchMedia("(display-mode: standalone)").matches||navigator.standalone===true}
function alSupported(){if(NATIVE)return !!NPUSH;return "serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window&&!!CFG.vapidPublicKey}
async function alCheck(){if(!alSupported()){AL.checked=true;return}try{if(NATIVE)AL.sub=await npGet(false);else{const r=await navigator.serviceWorker.ready;AL.sub=await r.pushManager.getSubscription()}}catch(e){}AL.checked=true;if(view==="alerts")render()}
// after signing in or out (coach or family code): save the phone's alerts again under the new sign-in
async function alSync(){if(!sb||!alSupported())return;try{const sub=NATIVE?await npGet(false):await (await navigator.serviceWorker.ready).pushManager.getSubscription();if(!sub)return;AL.sub=sub;if(!NATIVE&&abMoved(sub))return;
  const k=`${me?me.id:""}|${canWrite}|${myKids().join(",")}`;if(localStorage.getItem(SK+".alSync")===k)return;await alSave(sub);localStorage.setItem(SK+".alSync",k)}catch(e){}}
// ---------- match alerts in the Touchline Tales app ----------
// The app opens touchlinetales.club/app/ (pick your team), then the team's own site, so every site works in it unchanged.
// Web push doesn't work inside an app, so there alerts go through Firebase Cloud Messaging (which also delivers to iPhones
// through Apple). The phone's FCM token is saved in push_subs like a web push phone, as endpoint "app:fcm:<token>", with the
// same choices, and the notify function sends those through FCM (supabase/45_app_push.sql). One token can be saved by
// several teams (a parent with two children), so turning one team's alerts off only removes that team's row.
const NPUSH=NATIVE&&window.Capacitor.Plugins&&window.Capacitor.Plugins.FirebaseMessaging||null;
const NPLAT=NATIVE&&typeof Capacitor.getPlatform==="function"?Capacitor.getPlatform():"";
function npSub(token){const endpoint="app:fcm:"+token;
  return {endpoint,toJSON:()=>({endpoint,keys:{p256dh:NPLAT||"app",auth:"app"}}),unsubscribe:async()=>{try{localStorage.removeItem(SK+".appPush")}catch(e){}return true}}}
// this team's alerts on this phone: the token while they're on (null when off); create asks permission first ("denied" if refused)
async function npGet(create){if(!NPUSH)return null;
  if(!create&&!localStorage.getItem(SK+".appPush"))return null;
  const p=create?await NPUSH.requestPermissions():await NPUSH.checkPermissions();
  if(p.receive!=="granted"){if(p.receive==="denied")AL.denied=true;return create?"denied":null}AL.denied=false;
  if(NPLAT==="android")try{await NPUSH.createChannel({id:"match_alerts",name:"Match alerts",description:"Kick-off, goals and full time",importance:5,visibility:1})}catch(e){}
  const {token}=await NPUSH.getToken();if(!token)return null;return npSub(token)}
// alert links: Newton Aycliffe U9s' own domain isn't in the app, so its alerts open its touchlinetales.club copy
const npUrl=u=>String(u||"").replace(/^https:\/\/(www\.)?nayfootball\.club/,"https://touchlinetales.club/newton-aycliffe-u9s");
if(NPUSH){NPUSH.addListener("notificationActionPerformed",e=>{const u=npUrl(e&&e.notification&&e.notification.data&&e.notification.data.url);if(/^https:\/\/touchlinetales\.club\//.test(u))location.href=u});
  // Android doesn't show an alert while the app is open, so show it as a message on the page
  NPUSH.addListener("notificationReceived",e=>{const n=e&&e.notification;if(n&&NPLAT==="android"&&n.title)toast(n.title+(n.body?": "+n.body:""))});
  NPUSH.addListener("tokenReceived",()=>{try{localStorage.removeItem(SK+".alSync")}catch(e){}alSync()})}
// ---------- asking for a rating (in the app only) ----------
// Apple's own "Enjoying Touchline Tales?" stars box (Google's on Android), through @capacitor-community/in-app-review.
// Store rules only allow their own box. Apple decides whether it really shows, and never more than 3 times a year.
// We only ask once the app has been opened on 4 different days, 25 seconds into a visit (never at launch), at most every 4 months.
const RVW=NATIVE&&!window.DEMO&&window.Capacitor.Plugins&&window.Capacitor.Plugins.InAppReview||null;
function rvDays(){try{const t=new Date().toISOString().slice(0,10),d=JSON.parse(localStorage.getItem("ttapp.days")||"[]");if(!d.includes(t)){d.push(t);localStorage.setItem("ttapp.days",JSON.stringify(d.slice(-30)))}return d.length}catch(e){return 0}}
function rvAsk(){if(!RVW)return;try{if(Date.now()-(+localStorage.getItem("ttapp.rvAt")||0)<120*864e5||rvDays()<4)return;
  localStorage.setItem("ttapp.rvAt",String(Date.now()));RVW.requestReview().catch(()=>{})}catch(e){}}
if(RVW){rvDays();setTimeout(rvAsk,25000)}
// the app reopens the last team you looked at and lists every team you've opened under "Switch team" (touchlinetales.club/app/);
// a touchlinetales.club link tapped elsewhere on the phone opens in the app
if(NATIVE){try{const p=location.pathname.replace(/[^/]*$/,""),n=`${TEAM.name||""} ${TEAM.ageGroup||""}`.trim(),L=JSON.parse(localStorage.getItem("ttapp.teams")||"[]").filter(t=>t&&t.path!==p);
    L.unshift({path:p,name:n});localStorage.setItem("ttapp.teams",JSON.stringify(L.slice(0,8)));localStorage.setItem("ttapp.last",p)}catch(e){}
  const A=window.Capacitor.Plugins&&window.Capacitor.Plugins.App;if(A)A.addListener("appUrlOpen",e=>{const u=npUrl(e&&e.url);if(/^https:\/\/touchlinetales\.club\//.test(u))location.href=u})}
function alKey(b64){const p=(b64+"=".repeat((4-b64.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/");return Uint8Array.from(atob(p),c=>c.charCodeAt(0))}
// The sign-in (a coach, or a parent's family code) is saved with the phone's alerts, so reminders to answer availability
// only go while this family's own child hasn't answered, and coaches can get availability answers (16_availability_alerts.sql).
async function alSave(sub){const j=sub.toJSON(),P=AL.prefs,a={p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth,p_reminders:P.reminders,p_live:P.live};
  let {error}=await sb.rpc("push_subscribe2",Object.assign({p_goals:!!P.goals,p_results:!!P.results,p_avail:canWrite?P.avail!==false:false},a));
  if(error)({error}=await sb.rpc("push_subscribe2",Object.assign({p_goals:!!P.goals,p_results:!!P.results},a)));// a database without supabase/16_availability_alerts.sql
  if(error)({error}=await sb.rpc("push_subscribe",Object.assign({},a,{p_live:P.live||P.goals||P.results})));// a database without supabase/9_matchday_and_more.sql
  if(error)throw error;try{localStorage.setItem(SK+".alerts",JSON.stringify(AL.prefs))}catch(e){}return j.endpoint}
async function alOn(){if(AL.busy)return;AL.busy=true;render();
  try{let sub;if(NATIVE){sub=await npGet(true);if(sub==="denied"){AL.denied=true;toast("Alerts weren't allowed. Turn on notifications for Touchline Tales in your phone's Settings.");return}if(!sub)throw new Error("no token")}
    else{if(await Notification.requestPermission()!=="granted"){toast("Alerts weren't allowed on this phone.");return}
    const r=await navigator.serviceWorker.ready;sub=(await r.pushManager.getSubscription())||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:alKey(CFG.vapidPublicKey)})}
    const ep=await alSave(sub);if(NATIVE)try{localStorage.setItem(SK+".appPush","1")}catch(e){}AL.sub=sub;sb.functions.invoke("notify",{body:fnBody({test:ep})}).catch(()=>{});toast("Alerts are on. You should get a test one now.")}
  catch(e){toast("Couldn't turn alerts on. Try again in a moment.")}finally{AL.busy=false;render()}}
async function alTest(){if(!AL.sub)return;AL.busy=true;render();try{const {data,error}=await sb.functions.invoke("notify",{body:fnBody({test:AL.sub.endpoint})});toast(!error&&data&&data.test>0?"Test alert sent. It should arrive in a few seconds.":"The test alert didn't go. Turn alerts off and on again.")}catch(e){toast("Couldn't send a test alert. Check your connection.")}finally{AL.busy=false;render()}}
async function alOff(){if(!AL.sub)return;AL.busy=true;render();try{const ep=AL.sub.endpoint;await AL.sub.unsubscribe();await sb.rpc("push_unsubscribe",{p_endpoint:ep});AL.sub=null;toast("Alerts are off on this phone.")}catch(e){toast("Couldn't turn alerts off. Try again.")}finally{AL.busy=false;render()}}
// after a live update from the coach's phone: send any new alerts straight away (the every-minute check is the back-up)
function alNotify(id){if(sb&&id&&id!=="practice")sb.functions.invoke("notify",{body:fnBody({match:id})}).catch(()=>{})}
// squad and player of the match alerts: resolves to how many phones were sent it, -1 when nothing needed sending, null when it failed
async function alSend(body){if(!sb||!CFG.vapidPublicKey)return null;   // alerts not switched on for this team
try{const {data,error}=await sb.functions.invoke("notify",{body:fnBody(body)});if(error||!data)return null;const v=data.event??data.msg??data.notice??data.squad??data.tsquad??data.potm??data.postponed??data.preview??data.tournament??data.treport??data.avail??data.fixture;return typeof v==="number"?v:null}catch(e){return null}}
function alertsView(){if(!AL.checked)alCheck();
  const head=`<h2>🔔 Match alerts</h2><p>Get a message on this phone when the squad is picked, before kick-off, and on match day. You choose how much.</p>`;
  let bodyHtml;
  if(!CFG.vapidPublicKey)bodyHtml=`<div class="note">${window.DEMO?"Match alerts are switched off in this demo. On a real team site, parents get them on their phones.":"Match alerts aren't switched on for this team yet. Everything else on the site works as normal."}</div>`;
  else if(alIos()&&!alStandalone())bodyHtml=`${abOffer()}<div class="note">${abOn()?"Or, without the app: ":""}On an iPhone or iPad, alerts only work from the club app on your home screen:<br>1. Tap the Share button <b>⬆︎</b> in Safari (on newer iPhones tap <b>⋯</b> first, then <b>Share</b>).<br>2. Scroll down, tap <b>Add to Home Screen</b>, then <b>Add</b>.<br>3. Open <b>${esc(APP)}</b> from your home screen and come back to this page.</div>`;
  else if(!alSupported())bodyHtml=`<div class="note">This browser can't show alerts. On Android use Chrome; on iPhone add the site to your home screen first.</div>`;
  else if(NATIVE?AL.denied:Notification.permission==="denied")bodyHtml=`<div class="note">Alerts are blocked for this site on this phone. Allow notifications for it in your phone's settings, then come back here.</div>`;
  else if(!NATIVE&&AL.sub&&abMoved(AL.sub))bodyHtml=`<div class="note">📲 This phone's alerts now come through the Touchline Tales app, so the website doesn't send them as well.</div><p class="hint">Not using the app after all? <button class="mini" id="abBack">Get alerts from the website again</button></p>`;
  else{const on=!!AL.sub;
    const box=(id,k,label,hint)=>`<label class="row" style="cursor:pointer"><span style="white-space:nowrap"><input type="checkbox" id="${id}"${AL.prefs[k]?" checked":""}${k!=="reminders"&&k!=="live"&&k!=="avail"&&AL.prefs.live?" disabled":""} style="width:20px;height:20px;vertical-align:-4px;margin-right:8px">${label}</span><span class="hint">${hint}</span></label>`;
    bodyHtml=`<p class="hint" style="margin:0">Choose what this phone gets:</p><div class="av">${box("al-rem","reminders","Reminders",`squad picked, match previews, 10 and 2 minutes before kick-off, games postponed${TAV_ON?`, and (once you've signed in with your family code) a nudge to say if your ${PRN.kid} can make games and training`:""}`)}
      ${TEAM.publicScores===false?"":box("al-goals","goals",SP.Goals,`each ${SP.goal} as it goes in`)}
      ${box("al-res","results","Results",`full time and the ${esc(POTM)}`)}
      ${box("al-live","live","Everything live",`line-up, kick-off, ${TEAM.publicScores===false?"":SP.goals+", "}subs, half time and full time`)}
      ${canWrite&&TAV_ON?box("al-avail","avail","Availability answers (coaches)",`each time a parent says whether their ${PRN.kid} can make a game or training`):""}</div>
      <div class="btns">${on?`<span class="pill">✅ On for this phone</span><button class="btn ghost" id="alTest"${AL.busy?" disabled":""}>Send a test alert</button><button class="btn ghost" id="alOff"${AL.busy?" disabled":""}>Turn off</button>`:`<button class="btn gold" id="alOn"${AL.busy?" disabled":""}>${AL.busy?"Turning on…":"Turn on alerts"}</button>`}</div>`}
  const help=`<details class="note"><summary><b>How to set it up on your phone</b></summary>
    <p><b>iPhone or iPad:</b> open this site in Safari, tap Share <b>⬆︎</b>, then <b>Add to Home Screen</b>. Open ${esc(APP)} from your home screen, come back to this page and tap <b>Turn on alerts</b>, then <b>Allow</b>. Needs iOS 16.4 or later.</p>
    <p><b>Android:</b> open this site in Chrome, tap <b>Turn on alerts</b>, then <b>Allow</b>. Adding it to your home screen (⋮ menu, <b>Add to Home screen</b>) makes it open like an app.</p>
    <p><b>Computer:</b> Chrome, Edge and Firefox all work. Tap <b>Turn on alerts</b> and allow notifications when asked.</p>
    <p><b>Nothing arriving?</b> Tap <b>Send a test alert</b>. If it doesn't come, check notifications are allowed for ${esc(APP)} (or your browser) in your phone's settings, and that Do Not Disturb or Focus is off.</p></details>`;
  return `<section class="card stack">${head}${bodyHtml}${help}<p class="hint">Each phone is set up on its own. We don't ask for your name, number or email, and alerts only use first names already on this site.</p></section>`}

// ---------- "Can't make the game?" alerts pop-up (11 Dec 2026) ----------
// Shown once on each phone to anyone who could get match alerts but hasn't turned them on, then walks them through it:
// one tap (then Allow) on Android, computers, the Touchline Tales app and an iPhone Home Screen app; in iPhone Safari,
// where web alerts can't work, it offers the free app or the Add to Home Screen steps. The Home Screen app and the app
// keep their own storage, so the pop-up shows once more there to finish the job. Coaches, the demo, teams without alerts,
// phones that can't get them, phones that blocked them and anyone arriving on a link to something specific never see it.
const AP={step:"",tries:0};
const apSeen=()=>{try{return !!localStorage.getItem(SK+".alPop")}catch(e){return true}};
function apIosWeb(){return alIos()&&!alStandalone()}
function apHead(){const m=nextFixture();if(m&&m.date){const d=new Date(m.date+"T12:00:00"),t=new Date(new Date().toISOString().slice(0,10)+"T12:00:00"),n=Math.round((d-t)/864e5);
    if(n>=0&&n<=6){const day=d.toLocaleDateString("en-GB",{weekday:"long"});
      const di=d.getDay()||7,ti=t.getDay()||7;// Monday 1 … Sunday 7
      return {h:n===0?"Can't make it today?":di>=6&&di>=ti?"Can't make the game this weekend?":`Can't make it on ${day}?`,
        sub:m.tourn?`${esc(m.tourn.name||"The tournament")}, ${day}`:`${day}${m.opp?` ${m.ha==="A"?"at":"v"} ${esc(m.opp)}`:""}`}}}
  return {h:"Can't make the next game?",sub:""}}
function apCheck(){if(apSeen()||document.querySelector(".alpop"))return;
  const later=()=>{if(++AP.tries<8)setTimeout(apCheck,15000)};
  if(window.DEMO||!sb||!CFG.vapidPublicKey||canWrite)return;
  if(view!=="home"||document.querySelector(".mdpop,.fypop,.lb-ov,.cheerpop,[role=dialog]")){later();return}
  const ios=apIosWeb();
  if(NATIVE?!NPUSH:!ios&&(!alSupported()||Notification.permission==="denied"))return;
  if(!AL.checked){alCheck().then(()=>setTimeout(apCheck,300));return}
  if(AL.sub||AL.denied)return;
  try{localStorage.setItem(SK+".alPop",new Date().toISOString().slice(0,10))}catch(e){return}
  AP.step="intro";apShow()}
function apBody(){const H=apHead(),ios=apIosWeb(),notSafari=ios&&/CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram|WhatsApp|GSA\//.test(navigator.userAgent);
  const what=TEAM.publicScores===false?`the line-up, kick-off, half time and full time`:`kick-off, every ${SP.goal} and the final score`;
  const shareIc=`<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style="vertical-align:-3px"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  if(AP.step==="intro")return `<div class="apbell" aria-hidden="true">🔔</div><div class="kick">${esc(H.h)}</div>${H.sub?`<p class="apnext">Next up: ${H.sub}</p>`:""}
    <p>Get live alerts on your phone: ${what}, as it happens. Like being on the touchline.</p>
    <div class="btns apbtns"><button class="btn gold bigbtn" data-ap="go">Yes, send me alerts</button><button class="btn ghost" data-ap="close">Not now</button></div>
    <p class="hint">Free. We don't ask for your name, number or email.</p>`;
  if(AP.step==="ios")return `<div class="kick">Alerts on an iPhone</div><p>iPhones only send alerts from an app, so pick one of these:</p>
    ${abOn()?`<div class="apopt"><b>1. The free Touchline Tales app</b> <span class="hint">(easiest)</span><p class="hint">Install it, open it and tap <b>Paste from the website</b>. It brings ${abWhat()} with you, then turn alerts on in the app.</p><button class="btn gold" data-abgo="1">Get the app</button></div>`:""}
    <div class="apopt"><b>${abOn()?"2. ":""}Add this site to your Home Screen</b><p class="hint">No download. Takes about 20 seconds.</p><button class="btn${abOn()?" ghost":" gold"}" data-ap="a2hs">Show me how</button></div>
    <div class="btns apbtns"><button class="btn ghost" data-ap="close">Maybe later</button></div>`;
  if(AP.step==="a2hs")return `<div class="kick">Add to Home Screen</div>
    ${notSafari?`<div class="note">First open this page in <b>Safari</b>: copy the link, open Safari and paste it in the address bar.</div><div class="btns apbtns"><button class="btn ghost" data-appcopy="${esc(siteUrl())}">Copy the link</button></div>`:""}
    <ol class="steps apsteps"><li>Tap the Share button ${shareIc} in Safari. On newer iPhones tap <b>⋯</b> first, then <b>Share</b>.</li>
    <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
    <li>Open <b>${esc(APP)}</b> from your Home Screen. This box pops up again there: tap <b>Yes, send me alerts</b>, then <b>Allow</b>.</li></ol>
    <div class="btns apbtns"><button class="btn gold" data-ap="close">Got it</button><button class="btn ghost" data-ap="back">Back</button></div>`;
  if(AP.step==="allow")return `<div class="apbell" aria-hidden="true">👆</div><div class="kick">Tap Allow</div><p>Your phone will ask if ${esc(APP)} can send notifications. Tap <b>Allow</b>.</p><p class="hint">Turning alerts on…</p>`;
  if(AP.step==="done")return `<div class="apbell" aria-hidden="true">✅</div><div class="kick">You're all set</div><p>A test alert is on its way. On match day you'll get ${what}.</p>
    <p class="hint">Want fewer or more? Choose exactly what you get in 🔔 Match alerts.</p>
    <div class="btns apbtns"><button class="btn gold" data-ap="close">Done</button><button class="btn ghost" data-ap="alerts">Choose my alerts</button></div>`;
  return `<div class="apbell" aria-hidden="true">🔕</div><div class="kick">Alerts aren't on yet</div>
    <p>${AL.denied||(!NATIVE&&"Notification" in window&&Notification.permission==="denied")?`Your phone said no to notifications. Allow them for ${esc(NATIVE?"Touchline Tales":APP)} in your phone's Settings, then turn alerts on in 🔔 Match alerts.`:"Something got in the way. Try again from 🔔 Match alerts."}</p>
    <div class="btns apbtns"><button class="btn gold" data-ap="alerts">Open Match alerts</button><button class="btn ghost" data-ap="close">Close</button></div>`}
function apShow(){let el=document.querySelector(".alpop");
  if(!el){el=document.createElement("div");el.className="mdpop alpop";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label","Match alerts");
    el.innerHTML=`<div class="mdpop-in"><button class="apx" data-ap="close" aria-label="Close">✕</button><div class="apbody"></div></div>`;document.body.appendChild(el);
    el.addEventListener("click",e=>{if(e.target===el){if(AP.step!=="allow")el.remove();return}const b=e.target.closest("[data-ap]");if(b)apAct(b.dataset.ap)})}
  el.querySelector(".apbody").innerHTML=apBody();const f=el.querySelector(".mdpop-in");f.tabIndex=-1;try{f.focus({preventScroll:true})}catch(e){}}
async function apAct(a){const el=document.querySelector(".alpop");
  if(a==="close"){if(AP.step!=="allow"&&el)el.remove();return}
  if(a==="alerts"){if(el)el.remove();setView("alerts");return}
  if(a==="back"){AP.step="ios";apShow();return}
  if(a==="a2hs"){AP.step="a2hs";apShow();return}
  if(a==="go"){if(apIosWeb()){AP.step="ios";apShow();return}
    AP.step="allow";apShow();await alOn();AP.step=AL.sub?"done":"fail";if(document.querySelector(".alpop"))apShow()}}

// ---------- get the app: install the site on the home screen ----------
// Chrome and Edge offer a one-tap install (beforeinstallprompt); iPhones need Safari's Share > Add to Home Screen.
let INSTALL=null;
addEventListener("beforeinstallprompt",e=>{e.preventDefault();INSTALL=e;if(view==="app")render()});
addEventListener("appinstalled",()=>{INSTALL=null;toast(`${APP} is on your home screen.`);if(view==="app")render()});
function appView(){const link=`${SITE}/?app`,ua=navigator.userAgent,ios=alIos(),android=/android/i.test(ua),phone=ios||android;
  const notSafari=ios&&/CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram|WhatsApp|GSA\//.test(ua);
  const head=`<h2>📲 Get the app</h2><p>Put ${esc(APP)} on your home screen. It opens like any other app, works with a poor signal at the ground, and can send you match alerts.</p>`;
  let how;
  if(alStandalone())how=`<div class="note">✅ You're using the app. Turn on match alerts so you don't miss kick-off, ${SP.goals} and full time.</div><div class="btns"><button class="btn gold" data-view="alerts">🔔 Match alerts</button></div>`;
  else if(INSTALL)how=`<div class="btns"><button class="btn gold bigbtn" id="appInstall">Install ${esc(APP)}</button></div><p class="hint">Free, no app store needed, and it takes a couple of seconds.</p>`;
  else if(notSafari)how=`<div class="note">On an iPhone this needs Safari. Copy the link, open Safari, paste it in the address bar, then follow the steps that appear.</div><div class="btns"><button class="btn gold" data-appcopy="${esc(link)}">Copy the link</button></div>`;
  else if(ios)how=`${abOffer()}${abOn()?`<p class="hint" style="margin:0">Or add the website to your home screen instead:</p>`:""}<ol class="steps"><li>Tap the Share button <b>⬆︎</b> at the bottom of Safari (on newer iPhones tap <b>⋯</b> first, then <b>Share</b>).</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. ${esc(APP)} is now on your home screen with the club crest.</li></ol>`;
  else if(android)how=`<ol class="steps"><li>Open this page in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu at the top right.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>, then <b>Install</b>.</li></ol>`;
  else how=`<p>You're on a computer. Send yourself this link and open it on your phone:</p><div class="btns"><button class="btn gold" data-appcopy="${esc(link)}">Copy the link</button></div>`;
  const next=alStandalone()?"":`<p class="hint">Then open ${esc(APP)} from your home screen and tap <b>🔔 Match alerts</b> to choose which alerts you get.${ios?" On an iPhone, alerts only work from the home-screen app.":""}</p>`;
  const share=phone||alStandalone()?`<p class="hint">Helping another parent? Send them <button class="mini" data-appcopy="${esc(link)}">this link</button> and it opens these steps.</p>`:"";
  return `<section class="card stack">${head}${how}${next}${share}</section>`}

// ---------- moving from the website to the Touchline Tales app (supabase/50_app_handover.sql) ----------
// iPhone visitors on the website see a "Get the app" banner. Tapping it makes a one-time handover in the database
// (this phone's family code sign-in and alerts), copies a link with its token and opens the App Store. In the app,
// "Paste from the website" on the pick-your-team page opens that link, and abTake() below carries everything over:
// signed in for the same children, alerts on with the same choices, and the website's alerts for this phone switched off.
// Android joins once the app is on Google Play (set TT_PLAY below).
const TT_APPSTORE="https://apps.apple.com/gb/app/touchline-tales/id6840618057",TT_PLAY="";
const abOn=()=>!NATIVE&&!window.DEMO&&!TEAM.noAppBanner&&!!sb&&(alIos()?!!TT_APPSTORE:/android/i.test(navigator.userAgent)&&!!TT_PLAY);
const abMoved=sub=>{try{return !!sub&&localStorage.getItem(SK+".alMoved")===sub.endpoint}catch(e){return false}};
function abWhat(){const k=myKids(),a=!!(AL.sub&&!NATIVE);if(canWrite)return a?`this team, your coach sign-in and your alerts`:`this team and your coach sign-in`;return k.length&&a?`this team, your family code and your alerts`:k.length?`this team and your family code`:a?`this team and your alerts`:`this team`}
function abBanner(){if(!abOn())return "";try{if(localStorage.getItem(SK+".abHide"))return ""}catch(e){return ""}
  if(!AL.checked)alCheck();
  return `<section class="card" style="position:relative;margin-bottom:12px"><button class="mini" data-abhide="1" aria-label="Hide this" style="position:absolute;top:10px;right:10px">✕</button>
    <h3 style="margin:0 34px 4px 0">📲 Get the free app</h3><p class="hint" style="margin:0 0 10px">${esc(`${TEAM.name||""} ${TEAM.ageGroup||""}`.trim()||APP)} is in the Touchline Tales app. One tap brings ${abWhat()} with you, so there's nothing to type again.</p>
    <div class="btns"><button class="btn gold" data-abgo="1">Get the app</button></div></section>`}
function abOffer(){if(!abOn())return "";if(!AL.checked)alCheck();
  return `<div class="note"><b>Easiest: the free Touchline Tales app.</b> Tap below, install it, open it and tap <b>Paste from the website</b>. It brings ${abWhat()} with you, and alerts just work.</div><div class="btns"><button class="btn gold" data-abgo="1">Get the app</button></div>`}
// Safari only lets a page copy straight after a tap, so the link is copied as a promise (ClipboardItem) while the handover is made
function abGo(){const wait=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(null),ms))]);
  const url=(async()=>{let ep=null;
      try{if(!NATIVE&&"serviceWorker" in navigator){const r=await wait(navigator.serviceWorker.ready,1500);const s=r&&await r.pushManager.getSubscription();if(s&&!abMoved(s))ep=s.endpoint}}catch(e){}
      let t=null;try{const {data}=await wait(sb.rpc("app_handover_make",{p_endpoint:ep,p_prefs:ep?AL.prefs:null}),5000)||{};if(typeof data==="string"&&/^[0-9a-f]{24}$/.test(data))t=data}catch(e){}
      try{if(ep&&t)localStorage.setItem(SK+".alMoved",ep)}catch(e){}
      return npUrl(siteUrl())+(t?"?handover="+t:"")})();
  let viaItem=false;
  try{if(window.ClipboardItem&&navigator.clipboard&&navigator.clipboard.write){navigator.clipboard.write([new ClipboardItem({"text/plain":url.then(u=>new Blob([u],{type:"text/plain"}))})]).catch(()=>{});viaItem=true}}catch(e){}
  url.then(async u=>{if(!viaItem)try{await navigator.clipboard.writeText(u)}catch(e){}
    toast(canWrite?"Copied. In the app, tap Paste from the website within 30 minutes. It signs you in as a coach, so don't send it to anyone.":"Copied. In the app, tap Paste from the website.");setTimeout(()=>{location.href=alIos()?TT_APPSTORE:TT_PLAY},canWrite?2500:700)})}
async function abTake(t){try{history.replaceState(null,"",location.pathname)}catch(e){}
  if(!sb||!/^[0-9a-f]{24}$/.test(t))return;
  try{let {data,error}=await sb.rpc("app_handover_take",{p_token:t}),coachIn=false;
    // a coach's sign-in: the app-handover function swaps the token for a one-time sign-in of the app's own (51_app_handover_coach.sql)
    if(!error&&data&&data.coach){try{const r=await sb.functions.invoke("app-handover",{body:fnBody({token:t})}),h=r&&r.data&&r.data.token_hash;
        if(h){const v=await sb.auth.verifyOtp({token_hash:h,type:"magiclink"});if(!v.error&&v.data&&v.data.user){me=v.data.user;await checkCoach();coachIn=canWrite}}}catch(e){}
      ({data,error}=await sb.rpc("app_handover_take",{p_token:t}));if(!error&&data&&data.coach)data=null}
    if(!error&&data&&data.signin&&!me&&!canWrite){const r=await sb.auth.signInAnonymously();if(r.data&&r.data.user){me=r.data.user;({data,error}=await sb.rpc("app_handover_take",{p_token:t}))}}
    if(error||!data||data.signin){toast("Welcome to the app! That link from the website has already been used. Sign in with your family code in 👪 Parents if you need to.");return}
    const kids=(data.kids||[]).filter(Boolean);
    if(kids.length){await loadParent();await loadKit();kitDraft=null;await loadNotices();await loadMsgs();await loadTav();logActive();await loadMyDays();await loadGallery();authBox()}
    let on=false;if(data.alerts&&CFG.vapidPublicKey){if(data.prefs&&typeof data.prefs==="object")for(const k of Object.keys(AL.prefs))if(typeof data.prefs[k]==="boolean")AL.prefs[k]=data.prefs[k];await alOn();on=!!AL.sub}
    render();
    toast(`Welcome to the app!${coachIn?" You're signed in as a coach.":""}${kids.length?` You're signed in for ${kids.join(" and ")}.`:""}${data.alerts?(on?" Your alerts now come here instead of the website.":" Turn alerts on in 🔔 Match alerts."):""}`)}
  catch(e){}}

// ---------- privacy notice for parents (footer link, or ?privacy) ----------
// The club is the data controller; Touchline Tales is its processor (touchlinetales.club/dpa/). Keep this in step with what the database stores.
function privacyView(){const club=esc((TEAM.club&&TEAM.club.name)||TEAM.fullName||TEAM.name||"the club"),team=esc(`${TEAM.name||""} ${TEAM.ageGroup||""}`.trim()||"team"),kid=esc(PL.replace(/s$/,""));
  const sec=(h,b)=>`<section class="card"><h3>${h}</h3>${b}</section>`;
  return `<div class="stack"><h2 style="margin:6px 0 -6px">🔒 Privacy</h2><p class="hint">How this site looks after your child's details. Last updated October 2026.</p>
  ${sec("Who's in charge",`<p>This site is run by <b>${club}</b> for its <b>${team}</b>. The club decides what goes on it and is responsible for your child's information (the "data controller"). Touchline Tales builds and hosts the site for the club and only uses the information to run it (the "data processor").</p>`)}
  ${sec("What's on the site about the children",`<ul><li>First names only, and a shirt number if the team uses them. Never surnames, ages, dates of birth, schools or addresses.</li><li>Match details: who played, ${RUGBY?"tries, kicks and points":"goals, assists, saves"}, playing time, awards and milestones, and match and tournament reports the coaches write.</li><li>A birthday (day and month only, never the year) if the coaches add one, so they get a reminder. Only the team's signed-in coaches can see it.</li><li>Coaches' own scores out of 10 for each game, used to help pick end-of-season awards. Only the team's signed-in coaches can see them.</li><li>Coaches' termly development ratings (the FA's four corner model, 1 to 5, with an optional short note) and where each child can play, to help plan their development. Only the team's signed-in coaches can see them.</li><li>Kit sizes (shirt, shorts and socks) so the team can order kit. Only the coaches and the ${kid}'s own family can see them.</li><li>Availability answers for each game and training session, and training attendance. Only the coaches can see these, and each signed-in family sees its own answers.</li><li>Notices from the coaches on the Noticeboard. A notice for one family names their ${kid} by first name and only that family and the coaches can see it.</li><li>Messages between a family and the coaches. Only the team's signed-in coaches and that ${kid}'s family (a phone signed in with the family code) can read them, and coaches can delete any message. The site keeps which coach wrote a reply, never a parent's name or number.</li><li>Player cards and certificates, made on the phone from the stats and awards above. Nothing extra is stored for them.</li><li>A small profile picture of a ${kid}, but only if the club has their parent's consent. Ask the coach to take one down at any time.</li><li>Coaches can keep match, training and team photos and videos in a private store that only the team's signed-in coaches can open. These are never shown on the site and have no public links. Ask the coach to delete a photo or video at any time.</li><li>Match-day photos and videos that families and coaches add on the Photos page. Only the team's signed-in coaches and families (a phone signed in with a family code) can see them: they're never public and have no public links. Any family can ask for a photo or video to come down, which hides it straight away, and coaches can delete any of them. The site takes the phone's location data out of each photo and video. The site keeps an anonymous code for the phone that added each photo, never a parent's name.</li></ul>`)}
  ${sec("What we keep about you and your phone",`<ul><li>Nothing that names you. Parents never give us a name or email address.</li><li>If you coach or manage the team: your name, your role and, if you agree, a photo, which the coaches add to the Squad and Players pages for everyone to see. Ask the coaches to change or remove them at any time.</li><li>If you buy a square on the club's pitch fundraiser: the name and message for your square and your email address for the receipt. Only the coaches see your email and what you paid, and messages show once a coach approves them. You pay through Stripe straight to the club; the site never sees your card.</li><li>If you sign in with your ${kid}'s family code: a random sign-in id for your phone, which ${kid} it's linked to and when, and which days the phone opens the site while signed in (so the coaches can see how many families use it, as a count, and so your phone can show you your own badges). Your availability answers and votes then count for your family. The link is deleted when you sign the phone out, when the coach makes a new code, or when your ${kid} leaves the squad. Only the coaches see family codes, and only how many phones use each one. Supabase, which runs the sign-in, keeps short technical logs that include your phone's internet address.</li><li>If you turn on match alerts, the web address your phone's alert service gives us (from Apple, Google or Mozilla) and which alerts you picked. If the phone is signed in with a family code, the alerts are linked to that sign-in, so reminders to answer availability only come while your ${kid} hasn't answered. It's deleted when you turn alerts off.</li><li>If you vote in a poll, your family (when signed in) or a random code made on your phone, so each family or phone votes once.</li><li>If you send a cheer: which cheer, the first name you typed and a random code made on your phone, used only to stop floods of cheers. Cheers and the names on them show to anyone with the link, so only type your own first name. Coaches can hide any cheer. Cheers are deleted 30 days after they're sent.</li><li>Your settings, saved on your own phone. We also count visits each day (a number only, not who visited).</li></ul><p>Coaches sign in with an email link. We keep their email address, when they signed in, which days they used the site, and any change requests they send through the site.</p>`)}
  ${sec("Why we use it",`<p>To run the team and keep families up to date. The club relies on its legitimate interest in doing that, and on consent for profile pictures.</p>`)}
  ${sec("Who can see it",`<p>Anyone with the link can see results, the squad's first names, stats, match reports and profile pictures. The site is kept out of Google and parents get the link from the club.${noScores()?" This team hides scores and scorers from visitors"+(RUGBY?" for younger age groups.":", as the FA asks for younger age groups."):""} Nobody's information is sold or used for advertising.</p>`)}
  ${sec("Who helps run it",`<p>Supabase stores the team's database in London. GitHub hosts the web pages. Google Fonts and jsDelivr supply the lettering and some code, so they see your phone's internet address when a page loads. Apple, Google or Mozilla deliver alerts (in the Touchline Tales app, Google's Firebase Cloud Messaging does). Touchline Tales uses Claude (Anthropic) to help handle coaches' change requests. Some of these are US companies; they protect information under UK-approved safeguards.</p>`)}
  ${sec("How long we keep it",`<p>Results and stats stay as the team's history while the club uses the site. A coach can remove a player at any time. If the club stops using Touchline Tales, everything is deleted within 30 days.</p>`)}
  ${sec("Your rights",`<p>You can ask to see, correct or delete your child's information, or object to it being shown. Speak to the team's coach or the club's ${WELFARE}, or email <a href="mailto:hello@touchlinetales.club">hello@touchlinetales.club</a> and we'll pass it on to the club.</p><p>If you're unhappy, you can complain to the Information Commissioner's Office at <a href="https://ico.org.uk/make-a-complaint/" target="_blank" rel="noopener">ico.org.uk/make-a-complaint</a> or on 0303 123 1113.</p>`)}
  <div class="btns"><button class="btn ghost" data-view="home">Back to the home page</button></div></div>`}

// ---------- videos, for team photos and coach photos ----------
// Phones' own video files (MP4 from Android, MOV from iPhone) up to 50 MB go up as they are, so they keep their quality.
// Before upload the site blanks out the file's metadata boxes (udta / meta / uuid), where phones keep the place a video
// was filmed and the phone's make. Each box keeps its size, so nothing else in the file moves and it plays exactly as before.
// A small picture from the video (or a plain ▶ card if the phone can't show a frame) is the thumbnail.
const VID_MAX=50*1048576,VID_TYPES={mov:"video/quicktime",mp4:"video/mp4",m4v:"video/mp4","3gp":"video/3gpp"};
const isVidFile=f=>/^video\//.test(f.type||"")||/\.(mov|mp4|m4v|3gp)$/i.test(f.name||"");
const isVid=p=>p&&p.kind==="video";
function vidExt(f){const e=((f.name||"").match(/\.([a-z0-9]+)$/i)||[])[1];const x=e&&e.toLowerCase();
  return VID_TYPES[x]?x:f.type==="video/quicktime"?"mov":f.type==="video/3gpp"?"3gp":"mp4"}
const vidLen=s=>s==null?"":`${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;
const fileExt=p=>((p&&p.path||"").match(/\.([a-z0-9]+)$/i)||[,"jpg"])[1];
// "3 photos · 1 video"
function galCount(ps){const v=ps.filter(isVid).length,f=ps.length-v;
  return [f?`${f} photo${f===1?"":"s"}`:"",v?`${v} video${v===1?"":"s"}`:""].filter(Boolean).join(" · ")||"0 photos"}
// blank out where-and-what metadata, in place. Refuses anything that isn't an MP4 / MOV file.
async function vidClean(file){const size=file.size,patches=[];
  const head=async o=>{const b=new DataView(await file.slice(o,Math.min(size,o+16)).arrayBuffer());if(b.byteLength<8)return null;
    let len=b.getUint32(0),hl=8;const typ=String.fromCharCode(b.getUint8(4),b.getUint8(5),b.getUint8(6),b.getUint8(7));
    if(len===1){if(b.byteLength<16)return null;len=Number(b.getBigUint64(8));hl=16}else if(len===0)len=size-o;return {len,hl,typ}};
  const WIPE=["udta","meta","uuid","XMP_"];
  // walks boxes inside buf[a,b): wipes metadata boxes, and looks inside tracks too
  const walk=(buf,a,b)=>{const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);let o=a;
    while(o+8<=b){let len=dv.getUint32(o),hl=8;const typ=String.fromCharCode(buf[o+4],buf[o+5],buf[o+6],buf[o+7]);
      if(len===1){len=Number(dv.getBigUint64(o+8));hl=16}else if(len===0)len=b-o;if(len<hl||o+len>b)break;
      if(WIPE.includes(typ)){buf.set([102,114,101,101],o+4);buf.fill(0,o+hl,o+len)}
      else if(typ==="trak")walk(buf,o+hl,o+len);
      o+=len}};
  let o=0,first=true,moov=false;
  while(o<size){const h=await head(o);if(!h||h.len<h.hl)throw new Error("type");
    if(first&&h.typ!=="ftyp")throw new Error("type");first=false;
    if(h.typ==="moov"||WIPE.includes(h.typ)){if(h.len>64*1048576)throw new Error("type");
      const buf=new Uint8Array(await file.slice(o,o+h.len).arrayBuffer());
      if(h.typ==="moov"){moov=true;walk(buf,h.hl,buf.length)}else{buf.set([102,114,101,101],4);buf.fill(0,h.hl)}
      patches.push([o,buf])}
    o+=h.len}
  if(!moov)throw new Error("type");
  const parts=[];let at=0;patches.forEach(([po,buf])=>{parts.push(file.slice(at,po),buf);at=po+buf.length});parts.push(file.slice(at));
  return new Blob(parts,{type:VID_TYPES[vidExt(file)]})}
// a 480px picture from about a second in, plus the video's size and length. Falls back to a plain ▶ card.
function vidPoster(blob){return new Promise(ok=>{const url=URL.createObjectURL(blob),v=document.createElement("video");let done=false,info={};
  const card=()=>{const c=document.createElement("canvas");c.width=480;c.height=270;const x=c.getContext("2d");x.fillStyle="#1d2733";x.fillRect(0,0,480,270);
    x.fillStyle="rgba(255,255,255,.9)";x.beginPath();x.moveTo(205,95);x.lineTo(205,175);x.lineTo(275,135);x.closePath();x.fill();return c};
  const fin=c=>{if(done)return;done=true;clearTimeout(t);URL.revokeObjectURL(url);try{v.removeAttribute("src");v.load()}catch(e){}
    c.toBlob(b=>ok(Object.assign({b,tw:c.width,th:c.height},info)),"image/jpeg",.75)};
  const t=setTimeout(()=>fin(card()),9000);
  v.muted=true;v.playsInline=true;v.setAttribute("playsinline","");v.preload="auto";
  v.onloadedmetadata=()=>{info={w:v.videoWidth||null,h:v.videoHeight||null,secs:isFinite(v.duration)?Math.round(v.duration):null};
    try{v.currentTime=Math.min(1,(v.duration||3)/3)}catch(e){fin(card())}};
  v.onseeked=()=>{try{const W=v.videoWidth,H=v.videoHeight;if(!W||!H){fin(card());return}const k=Math.min(1,480/Math.max(W,H)),c=document.createElement("canvas");
    c.width=Math.round(W*k);c.height=Math.round(H*k);c.getContext("2d").drawImage(v,0,0,c.width,c.height);fin(c)}catch(e){fin(card())}};
  v.onerror=()=>fin(card());v.src=url})}
// a video ready to upload: {big, ext, type, sm:{b}, w, h, secs}, or throws "big" / "type"
async function vidPrep(f){if(f.size>VID_MAX)throw new Error("big");const big=await vidClean(f),pv=await vidPoster(big),ext=vidExt(f);
  return {big,ext,type:VID_TYPES[ext],sm:pv.b,w:pv.w,h:pv.h,secs:pv.secs}}
const vidSkipMsg=(big,bad)=>[big?`${big} video${big>1?"s were":" was"} over 50 MB. Trim ${big>1?"them":"it"} on your phone (or pick a shorter clip) and try again.`:"",bad?`${bad} video${bad>1?"s":""} couldn't be read. Use the phone's own camera video (MP4 or MOV).`:""].filter(Boolean).join(" ");
const vidBadge=p=>isVid(p)?`<span class="vbadge">▶${p.secs!=null?" "+vidLen(p.secs):""}</span>`:"";

// ---------- team photos: families and coaches share match-day pictures ----------
// public.team_photos (supabase/33_team_photos.sql) plus the PRIVATE "team-photos" storage bucket. Only the team's signed-in
// coaches and families (a phone linked with a family code) can see them. Visitors see a note asking them to sign in.
// Photos go straight on for the team's families (Sean, 7 Nov: no coach approval). Any family can ask for a photo to come
// down, which hides it straight away until a coach looks again. Coaches can remove any photo.
// Pictures open through signed links that run out after an hour, so there are no public links to pass around.
// Each photo is re-drawn before upload (2000px max, plus a 480px thumbnail), which also drops the phone's location data.
// (The old public gallery, match_photos in the public "gallery" bucket, stays archived and isn't used.)
let GAL=[],galMatch="",LB=null,GAL_DB=false,galBusy=false;const GALU={};
// Edge functions serve the project's own team; another team sharing the project says which schema is theirs.
const fnBody=b=>CFG.schema?Object.assign({schema:CFG.schema},b):b;
const galBucket=()=>CFG.schema?CFG.schema+"-team-photos":"team-photos";
// on for every team once its database has team_photos; a team can switch it off with photos: false in team.js
const PHOTOS_ON=TEAM.photos!==false;
const galSee=()=>!!(me&&(canWrite||(isParent()&&KIDS.length)));
async function loadGallery(){GAL=[];GAL_DB=false;if(!sb||!PHOTOS_ON||window.DEMO)return;
  try{const {data,error}=await sb.from("team_photos").select("*").order("created");
    // a visitor isn't allowed to read it at all (42501), which still tells us it's set up
    if(!error){GAL_DB=true;GAL=galSee()?data||[]:[]}else if(error.code==="42501")GAL_DB=true}catch(e){}}
const galOk=p=>p.status==="approved";
const galOf=id=>GAL.filter(p=>p.match_id===id&&galOk(p));
const galWaiting=()=>canWrite?GAL.filter(p=>!galOk(p)):[];
const galMine=()=>me&&!canWrite?GAL.filter(p=>!galOk(p)&&p.uploader===me.id):[];
// signed links, made in batches and kept until ten minutes before they run out
async function galSign(paths){const now=Date.now(),need=[...new Set(paths)].filter(p=>p&&(!GALU[p]||GALU[p].exp<now+6e5));
  for(let i=0;i<need.length;i+=100){try{const {data,error}=await sb.storage.from(galBucket()).createSignedUrls(need.slice(i,i+100),3600);
    if(!error)(data||[]).forEach(d=>{if(d.signedUrl&&d.path)GALU[d.path]={url:d.signedUrl,exp:now+3600e3}})}catch(e){}}}
const galSrc=p=>GALU[p]&&GALU[p].exp>Date.now()?GALU[p].url:"";
async function galPaint(){const imgs=[...document.querySelectorAll("img[data-galimg]")];if(!imgs.length)return;await galSign(imgs.map(i=>i.dataset.galimg));
  imgs.forEach(i=>{const u=galSrc(i.dataset.galimg);if(u&&i.getAttribute("src")!==u)i.src=u})}
const galPaintSoon=()=>{clearTimeout(galPaintSoon.t);galPaintSoon.t=setTimeout(galPaint,0)};
// a game (matches.id) or a whole tournament day ("t:" + tournaments.id)
function galWhat(id){if(String(id).startsWith("t:")){const t=tournaments.find(x=>x.id===id.slice(2));return t?{label:t.name||"Tournament",date:t.date,attr:`data-tour="${esc(t.id)}"`}:{label:"Tournament",date:"",attr:""}}
  const m=matches.find(x=>x.id===id);return m?{label:`${m.ha==="A"?"at ":"v "}${m.opp||""}`,date:m.date,attr:`data-md="${esc(m.id)}"`,m}:{label:"Match photos",date:"",attr:""}}
const galTh=p=>`<button class="gal-th${isVid(p)?" vid":""}" data-photo="${esc(p.id)}" aria-label="${esc(p.caption||(isVid(p)?"Play video":"Open photo"))}"><img data-galimg="${esc(p.thumb)}" src="${galSrc(p.thumb)}" alt="${esc(p.caption||"")}" loading="lazy">${vidBadge(p)}</button>`;
function galGrid(list){galPaintSoon();return `<div class="gal">${list.map(galTh).join("")}</div>`}
function galAdd(id,big){if(!id||!galSee()||!GAL_DB)return "";const coach=canWrite;
  return `<div class="stack" style="gap:8px">    <div class="btns"><label class="btn gold galadd">📷 Add photos or videos<input type="file" accept="image/*,video/*" multiple data-galup="${esc(id)}" hidden></label></div>
    <p class="hint" style="margin:0">Photos and videos go straight on for the team's families.${coach?" Only add ones the club has parents' consent for.":""} Only signed-in coaches and families can see them. They're never public. Videos up to 50 MB (about a minute), so short clips work best.</p></div>`}
function photosCard(m){if(!PHOTOS_ON||!GAL_DB)return "";const ps=galOf(m.id),can=galSee()&&!isFixture(m);
  if(!galSee())return `<section class="card"><h3>Photos</h3><p class="hint" style="margin:0">Photos from our games are for the team's families. <button class="mini" data-view="parents">Sign in with your family code</button> to see them and add your own.</p></section>`;
  if(!ps.length&&!can)return "";
  return `<section class="card"><h3>Photos${ps.length>1?` (${ps.length})`:""}</h3>${ps.length?galGrid(ps):`<p class="hint">No photos or videos from this game yet.</p>`}${can?`<div style="margin-top:10px">${galAdd(m.id)}</div>`:""}</section>`}
// newest games with photos, each as an album card
function albums(n){const shown=GAL.filter(galOk),ids=[...new Set(shown.slice().reverse().map(p=>p.match_id))].slice(0,n);galPaintSoon();
  return `<div class="albs">${ids.map(id=>{const ps=galOf(id),w=galWhat(id),c=ps.find(p=>p.caption)||ps[0],rest=ps.filter(p=>p!==c),strip=rest.slice(0,3),more=ps.length-1-strip.length;
    return `<div class="alb">${galTh(c)}${strip.length?`<div class="alb-strip">${strip.map((p,i)=>i===strip.length-1&&more>0?`<div class="alb-more">${galTh(p)}<span>+${more}</span></div>`:galTh(p)).join("")}</div>`:""}
      <button class="alb-meta" ${w.attr} style="text-align:left;border:0;background:none;cursor:pointer"><b>${esc(w.label)}</b><small>${w.date?esc(shortDay(w.date))+" · ":""}${galCount(ps)}</small>${c.caption?`<i>${esc(c.caption)}</i>`:""}</button></div>`}).join("")}</div>`}
function galLabel(m){return `${shortDay(m.date)} · v ${esc(m.opp||"")}${result(m)?` · ${m.us}–${m.them}`:""}`}
// how long ago (or until) a game is, shown big on the coaches' post and message screens so nobody posts an old game's words by mistake
function dateWhen(iso){const d=new Date((iso||"")+"T12:00:00");if(isNaN(d))return null;const t=new Date();t.setHours(12,0,0,0);const n=Math.round((d-t)/864e5);
  const full=ukDate(d,{weekday:"long"});
  const a=-n,rel=n===0?"Today":n===-1?"Yesterday":n===1?"Tomorrow":n<0?(a<14?`${a} days ago`:a<60?`${Math.round(a/7)} weeks ago`:`${Math.round(a/30.4)} months ago`):n<14?`In ${n} days`:`In ${Math.round(n/7)} weeks`;
  return {n,full,rel,old:n<-2,cls:n===0?"today":n<-2?"old":n<0?"past":"future"}}
window.dateWhen=dateWhen;window.setView=setView;// gfx.js uses both
function whenBar(iso,what){const w=dateWhen(iso);if(!w)return"";
  return `<div class="whenbar w-${w.cls}"><span class="wb-ic">${w.old?"⚠️":"📅"}</span><span><b>${esc(w.full)}</b> <span class="wb-rel">${esc(w.rel)}</span>${what||w.old?`<small>${what?esc(what):""}${what&&w.old?" · ":""}${w.old?"This game has already been played. Check it's the right one before you send.":""}</small>`:""}</span></div>`}
function shortDay(iso){const d=new Date((iso||"")+"T12:00:00");return isNaN(d)?"":ukDate(d,{weekday:"short"})}
if(!PHOTOS_ON)document.querySelectorAll('nav.tabs [data-view="gallery"]').forEach(b=>b.remove());
// games and tournaments already played, newest first, for "Which game?"
function galChoices(){const today=todayLocal();
  const gs=matches.filter(m=>!m.practice&&!m.postponed&&!m.tournament_id&&(result(m)||isLive(m)||(m.date||"")<=today)).map(m=>({v:m.id,date:m.date||"",label:galLabel(m)}));
  const ts=tournaments.filter(t=>(t.date||"")<=today).map(t=>({v:"t:"+t.id,date:t.date||"",label:`${shortDay(t.date)} · ${esc(t.name||"Tournament")}`}));
  return [...gs,...ts].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,15)}
function galCheckCard(){const w=galWaiting();if(!w.length)return "";
  return `<section class="card" style="border:2px solid var(--gold,#e0b000)"><h3>⚑ Asked to take down (${w.length})</h3><p class="hint">Photos a family has asked to take down (⚑). Families can't see these until you put them back. Tap one to put it back or remove it.</p>
    <div class="gal">${w.map(p=>`<div style="position:relative">${galTh(p)}${p.flagged?`<span style="position:absolute;top:4px;left:4px;background:#c0392b;color:#fff;border-radius:6px;padding:0 5px;font-size:12px">⚑</span>`:""}</div>`).join("")}</div>
    </section>`}
function galleryView(){
  if(window.DEMO)return `<div class="stack"><section class="card"><h2 style="margin-top:0">📸 Photos</h2><p>On your own site, families and coaches share match-day photos here. Only signed-in families and coaches can see them. Photos aren't part of the demo, so nothing is uploaded here.</p></section></div>`;
  if(!GAL_DB)return `<div class="stack"><section class="card"><h2 style="margin-top:0">📸 Photos</h2><p class="hint">Photos aren't switched on for this team's database yet.${canWrite?" Ask Touchline Tales to turn them on.":""}</p></section></div>`;
  if(!galSee())return `<div class="stack"><section class="card"><h2 style="margin-top:0">📸 Photos</h2><p>Match-day photos are just for the team's families and coaches, so they're never public.</p><p>Sign in with your family code to see them and add your own.</p><div class="btns"><button class="btn gold" data-view="parents">Sign in with your family code</button></div><p class="hint">No code? Ask the coach for your ${PRN.kid}'s family code.</p></section></div>`;
  galPaintSoon();
  const ch=galChoices();if(!ch.some(c=>c.v===galMatch))galMatch=ch[0]?ch[0].v:"";
  const up=ch.length?`<section class="card"><h3>Add photos or videos</h3><label class="f">Which game?<select id="galPick">${ch.map(c=>`<option value="${esc(c.v)}"${c.v===galMatch?" selected":""}>${c.label}</option>`).join("")}</select></label><div style="margin-top:10px">${galAdd(galMatch)}</div></section>`:"";
  const mine=galMine(),mineCard=mine.length?`<section class="card"><h3>⚑ Taken down (${mine.length})</h3><p class="hint">A family asked for these to come down, so only you and the coaches can see them now. Tap one to delete it.</p>${galGrid(mine)}</section>`:"";
  const shown=GAL.filter(galOk),ids=[...new Set(shown.map(p=>p.match_id))].map(id=>({id,w:galWhat(id)})).sort((a,b)=>String(b.w.date||"").localeCompare(String(a.w.date||"")));
  const body=ids.length?ids.map(({id,w})=>`<section class="card"><button class="gal-h" ${w.attr}>${w.date?esc(shortDay(w.date))+" · ":""}${esc(w.label)} <span>${w.attr?(id.startsWith("t:")?"Tournament page →":"Match page →"):""}</span></button>${galGrid(galOf(id))}</section>`).join("")
    :`<div class="card empty">No photos yet. Add the first ones above.</div>`;
  return `<div class="stack"><h2 style="margin:6px 0 -6px">📸 Photos</h2><p class="hint">Match-day photos and videos from the team's families and coaches, newest game first. Tap one to see it full size or play it. 🔒 Only signed-in families and coaches can see them.</p>${galCheckCard()}${up}${mineCard}${body}</div>`}
function galShrink(file,max,q){return new Promise((ok,bad)=>{const url=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{const k=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement("canvas");c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);
    c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);c.toBlob(b=>b?ok({b,w:c.width,h:c.height}):bad(new Error("encode")),"image/jpeg",q)};
  im.onerror=()=>{URL.revokeObjectURL(url);bad(new Error("decode"))};im.src=url})}
async function galUpload(mid,files){files=[...files];if(!files.length||!galSee()||!GAL_DB||!mid||galBusy)return;
  const coach=canWrite;
  if(files.length>20){toast("Add up to 20 at a time.");files=files.slice(0,20)}
  galBusy=true;let ok=0,limit="",big=0,bad=0;const folder=new Date().toISOString().slice(0,7),nv=files.filter(isVidFile).length;
  for(let i=0;i<files.length&&!limit;i++){const f=files[i],vid=isVidFile(f);
    toast(vid?`Adding video ${i+1} of ${files.length}… videos can take a minute, keep this page open.`:`Adding photo ${i+1} of ${files.length}…`);
    try{const id=crypto.randomUUID();let row,ups;
      if(vid){const v=await vidPrep(f),path=`${folder}/${id}.${v.ext}`,thumb=`${folder}/${id}_t.jpg`;
        ups=[[path,v.big,v.type],[thumb,v.sm,"image/jpeg"]];row={id,match_id:mid,path,thumb,w:v.w,h:v.h,secs:v.secs,kind:"video"}}
      else{const b=await galShrink(f,2000,.86),sm=await galShrink(f,480,.75),path=`${folder}/${id}.jpg`,thumb=`${folder}/${id}_t.jpg`;
        ups=[[path,b.b,"image/jpeg"],[thumb,sm.b,"image/jpeg"]];row={id,match_id:mid,path,thumb,w:b.w,h:b.h}}
      for(const [p,b,t] of ups){const {error}=await sb.storage.from(galBucket()).upload(p,b,{contentType:t,cacheControl:"3600"});if(error){sb.storage.from(galBucket()).remove(ups.map(u=>u[0])).catch(()=>{});throw error}}
      Object.assign(row,{uploader:me.id,by_coach:coach,status:"approved"});
      const {data,error}=await sb.from("team_photos").insert(row).select().single();
      if(error){sb.storage.from(galBucket()).remove(ups.map(u=>u[0])).catch(()=>{});const m=error.message||"";if(/most (photos|videos)/i.test(m))limit=/videos/i.test(m)?"videos":"photos";throw error}
      GAL.push(data);ok++}
    catch(e){if(e&&e.message==="big")big++;else if(e&&e.message==="type")bad++;console.warn("photo upload",e)}}
  galBusy=false;const what=nv===files.length?(nv>1?"videos":"video"):nv?"":files.length>1?"photos":"photo",skip=vidSkipMsg(big,bad);
  toast(limit?`${ok?ok+" added. ":""}That's the most ${limit} one phone can add in a day. Try the rest tomorrow.`
    :ok===files.length?`${ok} ${what||"added"}${what?" added":""}.`
    :ok?`${ok} of ${files.length} added. ${skip||"Try the others again."}`
    :skip||"Couldn't add those. Check your signal and try again.");render()}
// full-screen viewer: arrows or swipe for the next photo, Esc or ✕ to close
function lbOpen(id){const p=GAL.find(x=>x.id===id);if(!p)return;const list=galOk(p)?galOf(p.match_id):(canWrite?galWaiting():galMine());LB={list,i:Math.max(0,list.indexOf(p))};lbDraw()}
function lbClose(){LB=null;document.querySelectorAll(".lb-ov:not(.cp)").forEach(x=>x.remove());document.body.classList.remove("lb-on")}
function lbStep(n){if(!LB||LB.list.length<2)return;LB.i=(LB.i+n+LB.list.length)%LB.list.length;lbDraw()}
async function lbDraw(){const p=LB&&LB.list[LB.i];if(!p){lbClose();return}
  if(!galSrc(p.path)||(isVid(p)&&!galSrc(p.thumb)))await galSign([p.path,p.thumb]);if(!LB||LB.list[LB.i]!==p)return;
  document.querySelectorAll(".lb-ov:not(.cp)").forEach(x=>x.remove());
  const w=galWhat(p.match_id),many=LB.list.length>1,src=galSrc(p.path),mine=me&&p.uploader===me.id,d=document.createElement("div");d.className="lb-ov";d.setAttribute("role","dialog");d.setAttribute("aria-label","Photo");
  const save=src?`<a class="btn ghost" href="${esc(src)}&download=${encodeURIComponent(fileTag+"-"+p.id.slice(0,8)+"."+fileExt(p))}">Save</a>`:"";
  const acts=canWrite?`${!galOk(p)?`<button class="btn gold" data-lb="ok">Put back</button>`:""}<button class="btn ghost" data-lb="cap">${p.caption?"Edit caption":"Add caption"}</button><button class="btn ghost" data-lb="del">${galOk(p)?"Delete":"Remove"}</button>`
    :mine?`<button class="btn ghost" data-lb="del">Delete</button>`:galOk(p)?`<button class="btn ghost" data-lb="flag">Ask to take down</button>`:"";
  d.innerHTML=`<div class="lb-top"><span>${many?`${LB.i+1} of ${LB.list.length} · `:""}${esc(w.label)}${w.date?", "+esc(shortDay(w.date)):""}${!galOk(p)?" · ⚑ a family asked to take this down":""}${canWrite&&!p.by_coach?" · added by a parent":""}</span><button class="lb-x" data-lb="x" aria-label="Close">✕</button></div>
    <div class="lb-img">${isVid(p)?`<video src="${esc(src)}" poster="${esc(galSrc(p.thumb))}" controls playsinline preload="metadata" aria-label="${esc(p.caption||"Match video")}"></video>`:`<img src="${esc(src)}" alt="${esc(p.caption||"Match photo")}">`}</div>${p.caption?`<p class="lb-cap">${esc(p.caption)}</p>`:""}
    <div class="lb-bar">${many?`<button class="btn ghost" data-lb="prev" aria-label="Previous">←</button>`:""}${save}${acts}${many?`<button class="btn ghost" data-lb="next" aria-label="Next">→</button>`:""}</div>`;
  // swipes on the video itself are its own scrubbing, so they don't change photo
  let sx=null;d.addEventListener("touchstart",e=>{sx=e.target.tagName==="VIDEO"?null:e.touches[0].clientX},{passive:true});d.addEventListener("touchend",e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx;sx=null;if(Math.abs(dx)>50)lbStep(dx<0?1:-1)});
  document.body.appendChild(d);document.body.classList.add("lb-on")}
function lbDrop(p){GAL=GAL.filter(x=>x.id!==p.id);LB.list.splice(LB.i,1);if(LB.i>=LB.list.length)LB.i=0;lbDraw();render()}
async function lbAction(a){const p=LB&&LB.list[LB.i];if(a==="x"||a==="bg"){lbClose();return}if(a==="prev"){lbStep(-1);return}if(a==="next"){lbStep(1);return}if(!p||!me)return;
  if(a==="ok"&&canWrite){const {error}=await sb.from("team_photos").update({status:"approved",flagged:false,checked:new Date().toISOString()}).eq("id",p.id);if(error){toast("Couldn't put it back. Try again.");return}
    p.status="approved";p.flagged=false;LB.list.splice(LB.i,1);if(LB.i>=LB.list.length)LB.i=0;toast("Put back. The team's families can see it again.");lbDraw();render();return}
  if(a==="cap"&&canWrite){const c=prompt("Caption (first names only)",p.caption||"");if(c==null)return;const {error}=await sb.from("team_photos").update({caption:c.trim().slice(0,200)}).eq("id",p.id);if(error){toast("Couldn't save the caption.");return}p.caption=c.trim().slice(0,200);lbDraw();return}
  if(a==="flag"&&!canWrite){if(!confirm(`Ask the coaches to take this ${isVid(p)?"video":"photo"} down? It's hidden from everyone straight away until a coach looks at it.`))return;
    const {error}=await sb.rpc("flag_team_photo",{p_id:p.id});if(error){toast("Couldn't do that. Try again.");return}toast(`Thanks. The ${isVid(p)?"video":"photo"} is hidden and the coaches will look at it.`);lbDrop(p);return}
  if(a==="del"&&(canWrite||p.uploader===me.id)){const nm=isVid(p)?"video":"photo";if(!confirm(canWrite&&!galOk(p)?`Remove this ${nm}? The parent who added it won't see it again.`:`Delete this ${nm} for everyone?`))return;
    const {error}=await sb.from("team_photos").delete().eq("id",p.id);if(error){toast("Couldn't delete it. Try again.");return}
    sb.storage.from(galBucket()).remove([p.path,p.thumb]).catch(()=>{});toast(nm==="video"?"Video deleted.":"Photo deleted.");lbDrop(p)}}
document.addEventListener("keydown",e=>{if(!LB)return;if(e.key==="Escape")lbClose();else if(e.key==="ArrowRight")lbStep(1);else if(e.key==="ArrowLeft")lbStep(-1)});
// ---------- coach photos: a private photo store only the team's signed-in coaches can open ----------
// public.coach_photos (supabase/29_coach_photos.sql) plus the PRIVATE "coach-photos" storage bucket. Nothing here is ever
// shown on the site: no public links, and each picture opens through a signed link that runs out after an hour.
// The database refuses everyone who isn't a coach, parents signed in with a family code included.
// CP is null when the team's database isn't set up for it yet.
let CP=null,cpAlbum="",cpOpen="",CPL=null,cpBusy=false;const CPU={};
const cpBucket=()=>CFG.schema?CFG.schema+"-coach-photos":"coach-photos";
const CP_LOCK=`<p class="hint rt-lock">🔒 Only coaches signed in to this site can see these photos. They're never shown on the site and have no public links.</p>`;
async function loadCoachPhotos(){CP=null;CPL=null;if(!sb||!canWrite||window.DEMO)return;try{const {data,error}=await sb.from("coach_photos").select("*").order("created");if(!error)CP=data||[]}catch(e){}}
const cpName=p=>p.album||"Other photos";
// albums, newest first (by their latest photo)
function cpAlbums(){const by=new Map();(CP||[]).forEach(p=>{const k=cpName(p);if(!by.has(k))by.set(k,[]);by.get(k).push(p)});
  return [...by.entries()].map(([name,ps])=>({name,ps,last:ps[ps.length-1].created})).sort((a,b)=>String(b.last).localeCompare(String(a.last)))}
// signed links, made in batches and kept until ten minutes before they run out
async function cpSign(paths){const now=Date.now(),need=[...new Set(paths)].filter(p=>p&&(!CPU[p]||CPU[p].exp<now+6e5));
  for(let i=0;i<need.length;i+=100){try{const {data,error}=await sb.storage.from(cpBucket()).createSignedUrls(need.slice(i,i+100),3600);
    if(!error)(data||[]).forEach(d=>{if(d.signedUrl&&d.path)CPU[d.path]={url:d.signedUrl,exp:now+3600e3}})}catch(e){}}}
const cpSrc=p=>CPU[p]&&CPU[p].exp>Date.now()?CPU[p].url:"";
// after the page is drawn, fill in any pictures that still need a signed link
async function cpPaint(){const imgs=[...document.querySelectorAll("img[data-cpimg]")];if(!imgs.length)return;await cpSign(imgs.map(i=>i.dataset.cpimg));
  imgs.forEach(i=>{const u=cpSrc(i.dataset.cpimg);if(u&&i.getAttribute("src")!==u)i.src=u})}
const cpTh=(p,cls="")=>`<button class="gal-th${cls}${isVid(p)?" vid":""}" data-cpph="${esc(p.id)}" aria-label="${esc(p.caption||(isVid(p)?"Play video":"Open photo"))}"><img data-cpimg="${esc(p.thumb)}" src="${cpSrc(p.thumb)}" alt="" loading="lazy">${vidBadge(p)}</button>`;
// where new photos go: a recent game, Training, Team photos, an album already made, or a new one
function cpChoices(){const recent=sortMatches(matches.filter(m=>!m.practice&&!m.postponed&&(m.date||"")<=todayLocal())).reverse().slice(0,12);
  const games=recent.map(m=>({v:"m:"+m.id,label:`v ${m.opp||""}, ${shortDay(m.date)}`,mid:m.id}));
  const named=["Training","Team photos",...cpAlbums().map(a=>a.name)].filter((x,i,a)=>a.indexOf(x)===i&&!games.some(g=>g.label===x));
  return [...games,...named.map(n=>({v:"a:"+n,label:n}))]}
function cpAddCard(fixed){
  if(fixed)return `<div class="btns" style="margin-top:10px"><label class="btn gold galadd">📷 Add photos or videos to this album<input type="file" accept="image/*,video/*" multiple data-cpup="1" hidden></label></div>`;
  const ch=cpChoices();if(!cpAlbum||(cpAlbum!=="new"&&!ch.some(c=>c.v===cpAlbum)))cpAlbum=ch.length?ch[0].v:"new";
  return `<section class="card"><h3>Add photos or videos</h3><label class="f">Which album?<select id="cpPick">${ch.map(c=>`<option value="${esc(c.v)}"${c.v===cpAlbum?" selected":""}>${esc(c.label)}</option>`).join("")}<option value="new"${cpAlbum==="new"?" selected":""}>New album…</option></select></label>
    ${cpAlbum==="new"?`<label class="f">Album name<input id="cpNewName" maxlength="80" placeholder="e.g. Presentation night 2027"></label>`:""}
    <div class="btns" style="margin-top:10px"><label class="btn gold galadd">📷 Add photos or videos<input type="file" accept="image/*,video/*" multiple data-cpup="1" hidden></label></div>
    <p class="hint" style="margin-top:8px">Pick several at once. Each photo is resized to save space, and the phone's location data is taken out of photos and videos. Videos up to 50 MB (about a minute). Only add ones the club has parents' consent for.</p></section>`}
function coachPhotosView(){
  if(!canWrite)return `<div class="stack"><section class="card empty">Coach photos are for coaches only. Sign in as a coach to see them.</section></div>`;
  if(window.DEMO)return `<div class="stack"><section class="card"><h2 style="margin-top:0">🔒 Coach photos</h2><p>On your own site, coaches keep match, training and team photos here in a private store that only signed-in coaches can open. Photos aren't part of the demo, so nothing is uploaded here.</p></section></div>`;
  if(CP===null)return `<div class="stack"><section class="card"><h2 style="margin-top:0">🔒 Coach photos</h2><p class="hint">Coach photos aren't switched on for this team's database yet. Ask Touchline Tales to turn them on.</p></section></div>`;
  setTimeout(cpPaint,0);
  const albs=cpAlbums(),open=cpOpen&&albs.find(a=>a.name===cpOpen);if(cpOpen&&!open)cpOpen="";
  if(open)return `<div class="stack"><div class="btns"><button class="btn ghost" id="cpBack">← All albums</button></div>
    <section class="card"><h2 style="margin-top:0">${esc(open.name)}</h2><p class="hint">${galCount(open.ps)}. Tap one to see it full size or play it, save it to your phone or delete it.</p>
    <div class="gal" style="margin-top:10px">${open.ps.slice().reverse().map(p=>cpTh(p)).join("")}</div>${cpAddCard(true)}${CP_LOCK}</section></div>`;
  return `<div class="stack"><section class="card"><h2 style="margin-top:0">🔒 Coach photos</h2><p>A private place for the coaches to keep match, training and team photos, and share them with each other. Save one to your phone to use it in a post or a graphic.</p>${CP_LOCK}</section>
    ${cpAddCard(false)}
    ${albs.length?`<div class="albs">${albs.map(a=>{const ps=a.ps.slice().reverse(),strip=ps.slice(1,4),more=ps.length-1-strip.length;
      return `<div class="alb">${cpTh(ps[0])}${strip.length?`<div class="alb-strip">${strip.map((p,i)=>i===strip.length-1&&more>0?`<div class="alb-more">${cpTh(p)}<span>+${more}</span></div>`:cpTh(p)).join("")}</div>`:""}
        <button class="alb-meta" data-cpalb="${esc(a.name)}" style="text-align:left;border:0;background:none;cursor:pointer"><b>${esc(a.name)}</b><small>${shortDay(String(a.last).slice(0,10))} · ${galCount(a.ps)}</small></button></div>`}).join("")}</div>`
      :`<div class="card empty">No photos yet. Add the first ones above.</div>`}</div>`}
async function cpUpload(files){files=[...files];if(!files.length||!canWrite||CP===null||cpBusy)return;
  let album,mid=null;
  if(cpOpen){album=cpOpen;const p=CP.find(x=>cpName(x)===cpOpen&&x.match_id);mid=p?p.match_id:null}
  else if(cpAlbum==="new"){album=(($("#cpNewName")||{}).value||"").trim().slice(0,80);if(!album){toast("Give the new album a name first.");return}}
  else if(cpAlbum.startsWith("m:")){const c=cpChoices().find(x=>x.v===cpAlbum);album=c?c.label:"Match photos";mid=cpAlbum.slice(2)}
  else album=cpAlbum.slice(2);
  cpBusy=true;let ok=0,big=0,bad=0;const folder=new Date().toISOString().slice(0,7);
  for(let i=0;i<files.length;i++){const f=files[i],vid=isVidFile(f);
    toast(vid?`Adding video ${i+1} of ${files.length}… videos can take a minute, keep this page open.`:`Adding photo ${i+1} of ${files.length}…`);
    try{const id=crypto.randomUUID();let row,ups;
      if(vid){const v=await vidPrep(f),path=`${folder}/${id}.${v.ext}`,thumb=`${folder}/${id}_t.jpg`;
        ups=[[path,v.big,v.type],[thumb,v.sm,"image/jpeg"]];row={id,album,match_id:mid,path,thumb,w:v.w,h:v.h,secs:v.secs,kind:"video"}}
      else{const b=await galShrink(f,2400,.88),sm=await galShrink(f,480,.75),path=`${folder}/${id}.jpg`,thumb=`${folder}/${id}_t.jpg`;
        ups=[[path,b.b,"image/jpeg"],[thumb,sm.b,"image/jpeg"]];row={id,album,match_id:mid,path,thumb,w:b.w,h:b.h}}
      for(const [p,b,t] of ups){const {error}=await sb.storage.from(cpBucket()).upload(p,b,{contentType:t,cacheControl:"3600"});if(error){sb.storage.from(cpBucket()).remove(ups.map(u=>u[0])).catch(()=>{});throw error}}
      const {data,error}=await sb.from("coach_photos").insert(row).select().single();if(error){sb.storage.from(cpBucket()).remove(ups.map(u=>u[0])).catch(()=>{});throw error}CP.push(data);ok++}
    catch(e){if(e&&e.message==="big")big++;else if(e&&e.message==="type")bad++;console.warn("coach photo upload",e)}}
  cpBusy=false;if(ok&&!cpOpen&&cpAlbum==="new")cpAlbum="a:"+album;const skip=vidSkipMsg(big,bad);
  toast(ok===files.length?`${ok} added. Only coaches can see ${ok>1?"them":"it"}.`:ok?`${ok} of ${files.length} added. ${skip||"Try the others again."}`:skip||"Couldn't add those. Check your signal and try again.");
  if(view==="cphotos")render()}
// full-screen viewer, the same look as the old gallery's
function cpLbOpen(id){const p=(CP||[]).find(x=>x.id===id);if(!p)return;const list=CP.filter(x=>cpName(x)===cpName(p)).reverse();CPL={list,i:list.indexOf(p)};cpLbDraw()}
function cpLbClose(){CPL=null;document.querySelectorAll(".lb-ov.cp").forEach(x=>x.remove());document.body.classList.remove("lb-on")}
function cpLbStep(n){if(!CPL||CPL.list.length<2)return;CPL.i=(CPL.i+n+CPL.list.length)%CPL.list.length;cpLbDraw()}
async function cpLbDraw(){const p=CPL&&CPL.list[CPL.i];if(!p){cpLbClose();return}const many=CPL.list.length>1;
  await cpSign([p.path,p.thumb]);let dl="";try{const {data}=await sb.storage.from(cpBucket()).createSignedUrl(p.path,600,{download:`${fileTag}-${p.id.slice(0,8)}.${fileExt(p)}`});dl=data&&data.signedUrl||""}catch(e){}
  if(!CPL||CPL.list[CPL.i]!==p)return;
  document.querySelectorAll(".lb-ov.cp").forEach(x=>x.remove());const d=document.createElement("div");d.className="lb-ov cp";d.setAttribute("role","dialog");d.setAttribute("aria-label",isVid(p)?"Video":"Photo");
  d.innerHTML=`<div class="lb-top"><span>${many?`${CPL.i+1} of ${CPL.list.length} · `:""}${esc(cpName(p))} · 🔒 coaches only</span><button class="lb-x" data-cpl="x" aria-label="Close">✕</button></div>
    <div class="lb-img" data-cpl="bg">${isVid(p)?`<video src="${esc(cpSrc(p.path))}" poster="${esc(cpSrc(p.thumb))}" controls playsinline preload="metadata" aria-label="${esc(p.caption||"Video")}"></video>`:`<img src="${cpSrc(p.path)}" alt="${esc(p.caption||"Photo")}">`}</div>${p.caption?`<p class="lb-cap">${esc(p.caption)}</p>`:""}
    <div class="lb-bar">${many?`<button class="btn ghost" data-cpl="prev" aria-label="Previous photo">←</button>`:""}${dl?`<a class="btn ghost" href="${esc(dl)}">Save</a>`:""}<button class="btn ghost" data-cpl="cap">${p.caption?"Edit caption":"Add caption"}</button><button class="btn ghost" data-cpl="del">Delete</button>${many?`<button class="btn ghost" data-cpl="next" aria-label="Next photo">→</button>`:""}</div>`;
  let sx=null;d.addEventListener("touchstart",e=>{sx=e.target.tagName==="VIDEO"?null:e.touches[0].clientX},{passive:true});d.addEventListener("touchend",e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx;sx=null;if(Math.abs(dx)>50)cpLbStep(dx<0?1:-1)});
  document.body.appendChild(d);document.body.classList.add("lb-on")}
async function cpAction(a){const p=CPL&&CPL.list[CPL.i];if(a==="x"||a==="bg"){cpLbClose();return}if(a==="prev"){cpLbStep(-1);return}if(a==="next"){cpLbStep(1);return}if(!p||!canWrite)return;
  if(a==="cap"){const c=prompt("Caption (first names only)",p.caption||"");if(c==null)return;const {error}=await sb.from("coach_photos").update({caption:c.trim().slice(0,200)}).eq("id",p.id);if(error){toast("Couldn't save the caption.");return}p.caption=c.trim().slice(0,200);cpLbDraw();return}
  if(a==="del"){if(!confirm(`Delete this ${isVid(p)?"video":"photo"} for all the coaches? It can't be brought back.`))return;const {error}=await sb.from("coach_photos").delete().eq("id",p.id);if(error){toast("Couldn't delete it. Try again.");return}
    sb.storage.from(cpBucket()).remove([p.path,p.thumb]).catch(()=>{});CP=CP.filter(x=>x.id!==p.id);CPL.list.splice(CPL.i,1);if(CPL.i>=CPL.list.length)CPL.i=0;toast("Photo deleted.");if(CPL.list.length)cpLbDraw();else cpLbClose();render()}}
document.addEventListener("click",e=>{const t=e.target.closest("[data-cpl],[data-cpph],[data-cpalb],#cpBack");if(!t)return;
  if(t.dataset.cpl){if(t.dataset.cpl==="bg"&&(e.target.tagName==="IMG"||e.target.tagName==="VIDEO"))return;cpAction(t.dataset.cpl);return}
  if(t.dataset.cpph){cpLbOpen(t.dataset.cpph);return}
  if(t.dataset.cpalb){cpOpen=t.dataset.cpalb;render();window.scrollTo({top:0});return}
  if(t.id==="cpBack"){cpOpen="";render();window.scrollTo({top:0})}});
document.addEventListener("change",e=>{const t=e.target;if(t.dataset&&t.dataset.cpup){const fs=[...t.files];t.value="";cpUpload(fs);return}if(t.id==="cpPick"){cpAlbum=t.value;render();if(t.value==="new")setTimeout(()=>{const i=$("#cpNewName");if(i)i.focus()},0)}});
document.addEventListener("keydown",e=>{if(!CPL)return;if(e.key==="Escape")cpLbClose();else if(e.key==="ArrowRight")cpLbStep(1);else if(e.key==="ArrowLeft")cpLbStep(-1)});

// ---------- calendar ----------
// The "calendar" Supabase function serves every fixture, tournament and training session as a feed that phones
// subscribe to and re-check by themselves (supabase/functions/calendar).
let calTraining=true;
const CAL_URL=()=>{const q=new URLSearchParams();if(!calTraining)q.set("training","0");
  if(CFG.schema){q.set("team",CFG.schema);q.set("site",location.origin+location.pathname)}
  return CFG.supabaseUrl+"/functions/v1/calendar"+(q.toString()?"?"+q:"")};
function calendarView(){const https=CAL_URL(),web=https.replace(/^https:/,"webcal:");
  return `<section class="card stack"><h2>🗓️ Fixtures in your calendar</h2>
    <p style="margin:0">Add every game to your phone's calendar in one go. When a kick-off time or venue is added or changes, your calendar updates by itself.</p>
    <label class="row" style="cursor:pointer;font-weight:700"><input type="checkbox" id="calTr"${calTraining?" checked":""} style="width:20px;height:20px;vertical-align:-4px;margin-right:8px">Include Wednesday training</label>
    <div class="calopts"><a class="btn gold" href="${web}">📱 iPhone or iPad</a><a class="btn gold" href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent(web)}" target="_blank" rel="noopener">Google Calendar (Android)</a><a class="btn ghost" href="https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent(APP)}" target="_blank" rel="noopener">Outlook</a><button class="btn ghost" id="calCopy" data-url="${esc(https)}">Copy link</button></div>
    <div class="note"><b>iPhone:</b> tap the button, then <b>Subscribe</b> and <b>Add</b>.<br><b>Android:</b> Google Calendar opens in your browser. Sign in if asked, tap <b>Add</b>, and the games appear in your Calendar app.<br><b>Anything else:</b> copy the link and add it as a calendar "from the internet" or "by URL".</div>
    <p class="hint">iPhones check for changes every few hours; Google can take up to a day. Games with no kick-off time yet show as all-day until the time is known.</p></section>`}
const ICS_TZ="BEGIN:VTIMEZONE\r\nTZID:Europe/London\r\nBEGIN:DAYLIGHT\r\nTZOFFSETFROM:+0000\r\nTZOFFSETTO:+0100\r\nTZNAME:BST\r\nDTSTART:19700329T010000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nEND:DAYLIGHT\r\nBEGIN:STANDARD\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0000\r\nTZNAME:GMT\r\nDTSTART:19701025T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nEND:STANDARD\r\nEND:VTIMEZONE";
// one game as a file, for "Add to calendar" on a match page (the feed above keeps it up to date; this doesn't)
function matchIcs(m){const e=s=>String(s||"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\n/g,"\\n"),k=/^(\d{1,2}):(\d{2})/.exec(m.ko||""),d=m.date.replace(/-/g,"");
  const nx=new Date(m.date+"T12:00:00Z");nx.setUTCDate(nx.getUTCDate()+1);const url=`${SITE}/?match=${encodeURIComponent(m.id)}`;
  const when=k?[`DTSTART;TZID=Europe/London:${d}T${k[1].padStart(2,"0")}${k[2]}00`,`DTEND;TZID=Europe/London:${d}T${String(Math.min(23,+k[1]+1)).padStart(2,"0")}${k[2]}00`]:[`DTSTART;VALUE=DATE:${d}`,`DTEND;VALUE=DATE:${nx.toISOString().slice(0,10).replace(/-/g,"")}`];
  return ["BEGIN:VCALENDAR","VERSION:2.0",`PRODID:-//${TEAM.fullName||APP}//${TEAM.ageShort||""}//EN`,ICS_TZ,"BEGIN:VEVENT",`UID:match-${m.id}@${SITE.replace(/^https?:\/\//,"")}`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"")}`,...when,
    `SUMMARY:${e(`${SP.ball} ${APP} v ${m.opp}${k?"":" (kick-off TBC)"}`)}`,m.venue?`LOCATION:${e(m.venue)}`:"",`DESCRIPTION:${e(`${compName(m.comp||"")}\n${k?`Kick-off ${m.ko}`:"Kick-off time to be confirmed"}\n${url}`)}`,`URL:${url}`,"END:VEVENT","END:VCALENDAR"].filter(Boolean).join("\r\n")+"\r\n"}
function downloadIcs(m){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([matchIcs(m)],{type:"text/calendar"}));a.download=`${fileTag}-${slug(m.opp||"match")}-${m.date}.ics`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}

// ---------- parent votes (public.polls, supabase/9_matchday_and_more.sql) ----------
// Goal of the month and players' player of the season. One vote per phone (a random id kept on it), or one per family
// once parents sign in with a family code; totals show to coaches straight away and to everyone once the vote closes.
let POLLS=[],PTOT={},pollNew=null;
const pollOpen=p=>!p.closed&&!(p.closes&&new Date(p.closes)<new Date());
const voterId=()=>{try{let v=localStorage.getItem(SK+".voter");if(!v){v=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");localStorage.setItem(SK+".voter",v)}return v}catch(e){return null}};
const myVotes=()=>{if(myKids().length)return FAMV;try{return JSON.parse(localStorage.getItem(SK+".votes")||"{}")}catch(e){return {}}};
async function loadPolls(){if(!sb)return;try{const {data,error}=await sb.from("polls").select("*").order("created",{ascending:false});if(error)return;POLLS=data||[];
  await Promise.all(POLLS.filter(p=>canWrite||!pollOpen(p)).map(async p=>{const {data:t}=await sb.rpc("poll_totals",{p_poll:p.id});PTOT[p.id]=Object.fromEntries((t||[]).map(r=>[r.choice,+r.votes]))}))}catch(e){}}
// goals from live match mode in a month, as choices for goal of the month
function monthGoals(ym){return sortMatches(matches.filter(m=>(m.date||"").startsWith(ym))).flatMap(m=>((m.live&&m.live.events)||[]).filter(e=>e.k==="goal"&&e.n&&(!e.t||e.t==="try")).map(e=>`${e.n} v ${m.opp}${e.m?` (${e.m})`:""}`))}
function pollCard(p){const mine=myVotes()[p.id],fam=myKids().length>0,locked=PREQ&&!canWrite&&!fam,open=pollOpen(p),tot=PTOT[p.id],sum=tot?Object.values(tot).reduce((a,b)=>a+b,0):0,top=tot?Math.max(0,...Object.values(tot)):0;
  return `<section class="card stack"><h3>${p.kind==="gotm"?SP.ball:p.kind==="potss"?"🏅":"🗳️"} ${esc(p.title)}</h3>
    <p class="hint" style="margin:0">${open?`${p.closes?`Voting closes ${esc(ukDate(p.closes,{weekday:"long"}))}. `:""}${fam?"One vote per family":"One vote per phone"}. You can change it until it closes.`:"Voting has closed."}</p>
    <div class="av">${(p.options||[]).map((o,i)=>{const n=tot?tot[i]||0:null;return `<div class="row"><span>${esc(o)}${n!=null?` <b>${n}</b>${n&&n===top&&!open?" 🏆":""}`:""}</span>${open&&!locked?`<button class="mini" data-vote="${esc(p.id)}|${i}" aria-pressed="${mine===i}">${mine===i?"✓ Your vote":"Vote"}</button>`:""}</div>${n!=null&&sum?`<div class="ptbar" style="margin:-4px 0 6px"><i style="width:${n/sum*100}%"></i></div>`:""}`}).join("")}</div>
    ${open&&locked?`<div class="btns"><span class="hint">Parents vote once they've signed in with their family code.</span><button class="mini" data-view="parents" data-pnext="votes">Sign in to vote</button></div>`:""}
    ${canWrite?`<div class="btns edit-only"><span class="hint">${sum} vote${sum===1?"":"s"} so far. Only coaches see totals before it closes.</span>${open?`<button class="mini" data-pollclose="${esc(p.id)}">Close the vote</button>`:""}<button class="mini" data-polldel="${esc(p.id)}">Delete</button></div>`:""}</section>`}
function votesView(){
  if(pollNew&&canWrite)return pollForm();
  const open=POLLS.filter(pollOpen),past=POLLS.filter(p=>!pollOpen(p));
  return `<div class="stack"><section class="card"><h2>🗳️ Votes</h2><p class="hint">${noGoals()?"":`${RUGBY?"Try":"Goal"} of the month, `}players' player of the season and more. Tap to vote.</p>${canWrite?`<div class="btns edit-only" style="margin-top:8px">${noGoals()?"":`<button class="btn gold" data-pollnew="gotm">${RUGBY?"Try":"Goal"} of the month</button>`}<button class="btn gold" data-pollnew="potss">Players' player of the season</button><button class="btn ghost" data-pollnew="other">Another vote</button></div>`:""}</section>
    ${open.length?open.map(pollCard).join(""):`<div class="card empty">No votes open right now.</div>`}
    ${past.length?`<h2 class="sect">Past votes</h2>${past.map(pollCard).join("")}`:""}</div>`}
function pollForm(){const k=pollNew.kind,lastMonth=(d=>{d.setDate(0);return d.toISOString().slice(0,7)})(new Date());
  return `<section class="card stack"><h2>New vote</h2>
    <label class="f">Title<input type="text" id="pf-title" value="${esc(pollNew.title)}" maxlength="80"></label>
    ${k==="gotm"?`<label class="f">Month<input type="month" id="pf-month" value="${esc(pollNew.month||lastMonth)}"></label><button class="mini" id="pfGoals" type="button">Fill in that month's ${SP.goals}</button>`:""}
    <label class="f">Choices, one per line (first names only)<textarea id="pf-opts" rows="8">${esc(pollNew.opts)}</textarea></label>
    <label class="f">Voting closes<input type="date" id="pf-closes" value="${esc(pollNew.closes)}"></label>
    <div class="btns"><button class="btn gold" id="pfSave">Open the vote</button><button class="btn ghost" id="pfCancel">Cancel</button></div></section>`}
function pollStart(kind){const d=new Date();d.setDate(d.getDate()+7);const lm=(x=>{x.setDate(0);return x})(new Date());
  pollNew={kind,closes:d.toISOString().slice(0,10),title:kind==="gotm"?`${RUGBY?"Try":"Goal"} of the month: ${LONGM[lm.getMonth()]}`:kind==="potss"?`Players' player of the season ${todaySeason()}`:"",
    month:lm.toISOString().slice(0,7),opts:kind==="gotm"?monthGoals(lm.toISOString().slice(0,7)).join("\n"):kind==="potss"?players.filter(inGames).sort((a,b)=>(+a.num||99)-(+b.num||99)).map(p=>p.name).join("\n"):""};setView("votes")}
async function pollSave(){const v=id=>($("#"+id)||{}).value||"";const title=v("pf-title").trim(),opts=[...new Set(v("pf-opts").split("\n").map(x=>x.trim()).filter(Boolean))],closes=v("pf-closes");
  if(!title||opts.length<2){toast("Add a title and at least two choices.");return}
  const row={id:`${Date.now().toString(36)}-${slug(title).slice(0,30)}`,kind:pollNew.kind,title,options:opts,closes:closes?new Date(closes+"T21:00:00").toISOString():null};
  const {error}=await sb.from("polls").insert(row);if(error){toast("Couldn't open the vote. Has the database update been run?");return}
  pollNew=null;await loadPolls();toast("Vote opened. Share the Votes page link with parents.");render()}
async function castVote(id,i){const v=voterId();if(!v){toast("This phone can't vote (private browsing?).");return}
  const {error}=await sb.rpc("cast_vote",{p_poll:id,p_voter:v,p_choice:i});if(error){if(/family code/i.test(error.message)){parentNext="votes";setView("parents");toast("Sign in with your family code to vote.");return}toast(/closed/i.test(error.message)?"This vote has closed.":"Couldn't save your vote. Try again.");return}
  const m=myVotes();m[id]=i;if(!myKids().length)try{localStorage.setItem(SK+".votes",JSON.stringify(m))}catch(e){}toast("Thanks, your vote is in.");if(canWrite)await loadPolls();render()}

// ---------- training ----------
// public.training holds one row: the weekly session shown here and added to the calendar feed until "until".
const WEEKDAYS=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
let TR=null,trEdit=null;
async function loadTraining(){if(!sb)return;try{const {data}=await sb.from("training").select("*").eq("id",1).maybeSingle();TR=data||null}catch(e){}}
function clock(t){const m=/^(\d{1,2}):(\d{2})/.exec(t||"");if(!m)return t||"";const h=+m[1];return `${h%12||12}${m[2]!=="00"?":"+m[2]:""}${h<12?"am":"pm"}`}
function trUpcoming(n){if(!TR)return [];const di=WEEKDAYS.indexOf(TR.day);if(di<0)return [];const out=[],off=TR.off||[],now=new Date(),hm=now.toTimeString().slice(0,5),d=new Date(todayLocal()+"T12:00:00");
  for(let i=0;i<120&&out.length<n;i++,d.setDate(d.getDate()+1)){const iso=d.toLocaleDateString("en-CA");if(TR.until&&iso>TR.until)break;if(d.getDay()!==di||(i===0&&hm>=TR.finish))continue;out.push({iso,off:off.includes(iso)})}return out}
// Training attendance (public.training_attendance, coaches only): {"2026-10-14": ["Ava","Mia"]}
let ATT=null,attDay=null;
async function loadAttendance(){ATT=null;if(!sb||!canWrite)return;try{const {data,error}=await sb.from("training_attendance").select("day,player");if(error)return;ATT={};(data||[]).forEach(r=>(ATT[r.day]=ATT[r.day]||[]).push(r.player))}catch(e){}}
// recent sessions to tick off: the weekly day going back eight weeks, skipping weeks off, plus any day already recorded
function trPast(){const out=new Set(Object.keys(ATT||{}));if(TR){const di=WEEKDAYS.indexOf(TR.day),d=new Date(todayLocal()+"T12:00:00");
  for(let i=0;i<63;i++,d.setDate(d.getDate()-1)){const iso=d.toLocaleDateString("en-CA");if(d.getDay()===di&&!(TR.off||[]).includes(iso))out.add(iso)}}
  return [...out].sort().reverse().slice(0,10)}
function attCard(){if(!canWrite||!ATT)return "";const days=trPast();if(!attDay||!days.includes(attDay))attDay=days[0]||todayLocal();
  const here=new Set(ATT[attDay]||[]),roster=players.filter(p=>p.current).sort((a,b)=>(+a.num||99)-(+b.num||99));
  return `<section class="card stack edit-only"><h3>Who came to training</h3><p class="hint" style="margin:0">Only coaches see this. It builds the training report in the 📊 Data hub and shows next to playing time on the Review page.</p>
    <label class="f">Session<select id="attDay">${days.map(d=>`<option value="${d}"${d===attDay?" selected":""}>${esc(shortDay(d))}${ATT[d]?` · ${ATT[d].length} came`:""}</option>`).join("")}</select></label>
    <div class="av">${roster.map(p=>`<label class="row" style="cursor:pointer"><span><input type="checkbox" data-att="${esc(p.name)}"${here.has(p.name)?" checked":""} style="width:20px;height:20px;vertical-align:-4px;margin-right:8px">${esc(p.name)}</span></label>`).join("")}</div>
    <div class="btns"><button class="btn gold" id="attSave">Save attendance</button><button class="mini" id="attAll">Tick everyone</button></div></section>`}
async function attSave(){const names=[...document.querySelectorAll("[data-att]")].filter(x=>x.checked).map(x=>x.dataset.att),day=attDay;
  try{let r=await sb.from("training_attendance").delete().eq("day",day);if(r.error)throw r.error;
    if(names.length){r=await sb.from("training_attendance").insert(names.map(player=>({day,player})));if(r.error)throw r.error}
    ATT[day]=names;if(!names.length)delete ATT[day];toast(`Saved: ${names.length} at training on ${shortDay(day)}.`);render()}catch(e){toast("Couldn't save attendance. Try again.")}}
// sessions recorded and attended per player, for one season
function attStats(seasonName){const out={},days=Object.keys(ATT||{}).filter(d=>seasonOf(d)===seasonName);days.forEach(d=>ATT[d].forEach(n=>out[n]=(out[n]||0)+1));return {sessions:days.length,out}}
// ---------- training availability (public.training_availability, supabase/16_availability_alerts.sql) ----------
// Parents say whether their child is coming to a session; only coaches see the answers. The notify function
// reminds parents who haven't answered 24 hours before, and tells coaches who asked for it as answers come in.
let TAV_ON=false,TAV={},tavDay=null;const TAV_MINE={};
async function loadTav(){if(!sb)return;try{
  if(canWrite){let {data,error}=await sb.from("training_availability").select("day,player,status,by_coach").gte("day",todayLocal());
    if(error)({data,error}=await sb.from("training_availability").select("day,player,status").gte("day",todayLocal()));// a database without 22_coach_availability.sql
    if(error){TAV_ON=false;return}TAV_ON=true;TAV={};TAVBY={};(data||[]).forEach(r=>{(TAV[r.day]=TAV[r.day]||{})[r.player]=r.status;if(r.by_coach)(TAVBY[r.day]=TAVBY[r.day]||{})[r.player]=true});return}
  const {error}=await sb.from("training_availability").select("day").limit(1);TAV_ON=!error;   // no rows for parents: this just checks it's switched on
  if(TAV_ON&&myKids().length){const {data}=await sb.rpc("my_training_availability");(data||[]).forEach(r=>{(TAV_MINE[r.day]=TAV_MINE[r.day]||{})[r.player]=r.status})}}catch(e){}}
const tavNext=()=>{const n=trUpcoming(6).find(x=>!x.off);return n?n.iso:null};
const tavLink=d=>`${siteUrl()}?tavail=${d}`;
function tavText(d){const a=TAV[d]||{},w=players.filter(p=>p.current&&!a[p.name]).sort((x,y)=>(+x.num||99)-(+y.num||99)).map(p=>p.name);
  return `🏃 Training on ${longDate(d).replace(/ \d{4}$/,"")}, ${clock(TR.start)} to ${clock(TR.finish)}${TR.venue?`, ${TR.venue.split(",")[0]}`:""}.\n\nPlease let us know if your ${PRN.kid} is coming${PREQ?" (first time? type in your family code)":""}:\n${tavLink(d)}${w.length&&w.length<players.filter(p=>p.current).length?`\n\nNot answered yet: ${w.join(", ")}`:""}\n\nThank you! ${TEAM.cheer||SP.ball}`}
// the Training page: parents get a button to answer for the next session; coaches see who's coming
function tavCard(){if(!TAV_ON||!TR)return "";const d=tavNext();if(!d)return "";
  if(!canWrite){const mine=TAV_MINE[d]||{},kids=myKids(),done=kids.length&&kids.every(n=>mine[n]);
    return `<section class="card stack"><h3>Coming to training on ${esc(shortDay(d))}?</h3><p class="hint" style="margin:0">${done?`Thanks, you've answered for ${kids.map(n=>`${esc(n)} (${({yes:"yes",no:"no",maybe:"maybe"})[mine[n]]})`).join(" and ")}.`:`Let the coaches know if your ${PRN.kid} can come. Only the coaches see the answers.`}</p>
      <div class="btns"><button class="btn${done?" ghost":" gold"}" data-tavopen="${d}">${done?"Change answer":"Answer now"}</button></div></section>`}
  const a=TAV[d]||{},c={yes:[],maybe:[],no:[]};Object.entries(a).forEach(([n,v])=>c[v]&&c[v].push(n));
  const w=players.filter(p=>p.current&&!a[p.name]).sort((x,y)=>(+x.num||99)-(+y.num||99)).map(p=>p.name);
  return `<section class="card stack edit-only"><h3>Who's coming on ${esc(shortDay(d))}</h3>
    <p style="margin:0">✅ ${c.yes.length} ❔ ${c.maybe.length} ❌ ${c.no.length}${w.length?` ⏳ ${w.length}`:""}</p>
    ${c.yes.length?`<p class="hint" style="margin:0"><b>Coming:</b> ${c.yes.map(esc).join(", ")}</p>`:""}${c.maybe.length?`<p class="hint" style="margin:0"><b>Maybe:</b> ${c.maybe.map(esc).join(", ")}</p>`:""}${c.no.length?`<p class="hint" style="margin:0"><b>Not coming:</b> ${c.no.map(esc).join(", ")}</p>`:""}${w.length?`<p class="hint" style="margin:0"><b>Not answered yet:</b> ${w.map(esc).join(", ")}</p>`:`<p class="hint" style="margin:0">Everyone has answered.</p>`}
    <p class="hint" style="margin:0">Parents who haven't answered get a reminder on their phone 24 hours before, if they have alerts on and have signed in with their family code. Only coaches see this.</p>
    ${CAV_ON?`<h3 style="margin:6px 0 0">Coaches</h3>${cavBox("tr:"+d)}`:""}
    <div class="btns"><button class="btn ghost" data-tavcopy="${d}">Copy message for parents</button>${w.length?askBtn("tavpush",d):""}<button class="mini" data-tavopen="${d}">Set answers</button></div></section>`}
function tavView(){if(!TR||!TAV_ON)return `<div class="card empty">Training answers aren't switched on for this team yet.</div>`;
  const ok=trUpcoming(8).filter(x=>!x.off).map(x=>x.iso);if(!tavDay||!ok.includes(tavDay))tavDay=ok[0]||null;
  if(!tavDay)return `<div class="card empty">There's no training coming up. Check the Training page for when it starts again.</div>`;
  const kids=canWrite?[]:myKids();let roster=players.filter(p=>p.current).sort((a,b)=>(+a.num||99)-(+b.num||99));
  const head=`<h2>Coming to training?</h2><p><b>${esc(longDate(tavDay).replace(/ \d{4}$/,""))}</b><br>${esc(clock(TR.start))} to ${esc(clock(TR.finish))}${TR.venue?` · ${esc(TR.venue)}`:""}</p>`;
  if(kids.length)roster=roster.filter(p=>kids.includes(p.name));
  else if(PREQ&&!canWrite){parentNext="tavail";return `<section class="card stack">${head}${joinBox(`To answer, type the family code the coach sent you. You only do this once on this phone.`)}</section>`}
  const mine=canWrite?(TAV[tavDay]||{}):(TAV_MINE[tavDay]||{});
  return `<section class="card stack">${head}
    ${ok.length>1?`<label class="f">Session<select id="tavDay">${ok.map(d=>`<option value="${d}"${d===tavDay?" selected":""}>${esc(shortDay(d))}</option>`).join("")}</select></label>`:""}
    <p class="hint">${canWrite?avCoachHint():`${kids.length?`Answering for ${kids.map(esc).join(" and ")}.`:`Tap the answer next to your ${PRN.kid}'s name.`} Only the coaches can see the answers.`}${!kids.length&&PL_ON&&!canWrite?` Got a family code? <button class="mini" data-view="parents" data-pnext="tavail">Sign in</button>`:""}</p>
    <div class="av">${roster.map(p=>avRow(p.name,mine[p.name],"tav",(TAVBY[tavDay]||{})[p.name])).join("")}</div>
    <div class="btns"><button class="btn ghost" data-view="training">Training details</button></div></section>`}
function trainingView(){
  if(trEdit&&canWrite)return trFormView();
  if(!TR)return `<div class="stack"><div class="card empty">Training details are on their way.</div>${sxCard()}${drillsCard()}</div>`;
  const up=trUpcoming(6),next=up.find(x=>!x.off),offSoon=up.filter(x=>x.off);
  const maps=TR.venue?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(TR.venue)}`:"";
  const facts=[["📍",TR.venue?`<a href="${maps}" target="_blank" rel="noopener">${esc(TR.venue)}</a>`:""],["🎒",TR.kit?`<b>Bring:</b> ${esc(TR.kit)}`:""],["📅",next?`<b>Next session:</b> ${longDate(next.iso)}`:""],
    ...offSoon.map(x=>["🚫",`<b>No training</b> on ${longDate(x.iso)}`]),["⏳",TR.until?`This runs until ${longDate(TR.until)}, then we move outside.`:""]].filter(([,v])=>v);
  return `<div class="stack"><section class="card stack train"><h2>🏃 Training</h2>
    <div class="trbig"><b>Every ${esc(TR.day)}</b><span>${esc(clock(TR.start))} to ${esc(clock(TR.finish))}</span></div>
    <div class="trfacts">${facts.map(([i,v])=>`<div><span>${i}</span><span>${v}</span></div>`).join("")}</div>
    ${TR.notes?`<p style="margin:0">${esc(TR.notes)}</p>`:""}
    <div class="btns"><button class="btn gold" data-view="calendar">🗓️ Add training to my calendar</button>${maps?`<a class="btn ghost" href="${maps}" target="_blank" rel="noopener">Directions</a>`:""}${canWrite?`<button class="btn ghost edit-only" id="trEditBtn">Edit training</button>`:""}</div></section>${tavCard()}${attCard()}${sxCard()}${drillsCard()}</div>`}
function trFormView(){const F2=trEdit;const off=(F2.off||[]).slice().sort();
  return `<section class="card stack"><h2>Edit training</h2>
    <div class="grid2"><label class="f">Day<select id="tr-day">${WEEKDAYS.map(d=>`<option${d===F2.day?" selected":""}>${d}</option>`).join("")}</select></label>
    <label class="f">Starts<input type="time" id="tr-start" value="${esc(F2.start)}"></label><label class="f">Finishes<input type="time" id="tr-finish" value="${esc(F2.finish)}"></label>
    <label class="f">Same every week until<input type="date" id="tr-until" value="${esc(F2.until||"")}"></label></div>
    <label class="f">Where<input type="text" id="tr-venue" value="${esc(F2.venue||"")}"></label>
    <label class="f">What to bring<input type="text" id="tr-kit" value="${esc(F2.kit||"")}"></label>
    <label class="f">Anything else parents should know<textarea id="tr-notes" rows="3">${esc(F2.notes||"")}</textarea></label>
    <div><b>Weeks off</b><div class="btns" style="margin-top:6px">${off.length?off.map(d=>`<span class="pill">${esc(shortDay(d))} <button class="mini" data-troff="${esc(d)}" aria-label="Remove">✕</button></span>`).join(""):`<span class="hint">None</span>`}</div>
      <div class="btns" style="margin-top:8px"><input type="date" id="tr-offnew"><button class="mini" id="trOffAdd">Add a week off</button></div></div>
    <p class="hint">Changes show here and in everyone's calendar (phones check every few hours).</p>
    <div class="btns"><button class="btn gold" id="trSave">Save training</button><button class="btn ghost" id="trCancel">Cancel</button></div></section>`}
function trRead(){if(!trEdit)return;const v=id=>{const el=$("#"+id);return el?el.value:""};Object.assign(trEdit,{day:v("tr-day"),start:v("tr-start"),finish:v("tr-finish"),until:v("tr-until")||null,venue:v("tr-venue").trim(),kit:v("tr-kit").trim(),notes:v("tr-notes").trim()})}
// ---------- club drills library (coaches only): one library shared by every coach of every team in the club ----------
// Lives in the project's "club" schema (supabase/26_club_admin.sql), keyed by TEAM.club.id. Each team's own data stays in
// its own schema; only drills are shared. A drill's diagram is a tactics board with the players' names taken out, kept
// as the board (so it can be changed later) and as a picture (so the club admin page can show it).
// Every team also gets the Touchline Tales drills pack (drills.js, loaded only for coaches), so the library is on every
// site, club or not. Pack drills have ids starting "tt-" and can't be edited; a club coach can make their own version.
const CLUB_ID=(TEAM.club&&TEAM.club.id)||"";
const DR_FOCUS=RUGBY?["Warm-up","Handling","Passing","Running lines","Tackling","Contact","Kicking","Game"]:["Warm-up","Passing","Dribbling","Shooting","Defending","Goalkeeping","Fitness","Game"];
let drQT=0,DRILLS=null,drOpen=null,drEdit=null,drFocus="",drAge="",drQ="",drBusy=false;
function drClub(){return sb&&CLUB_ID?sb.schema("club"):null}
function drPackJs(){return window.TT_DRILLS?Promise.resolve():new Promise(ok=>{const el=document.createElement("script");el.src="drills.js";el.onload=ok;el.onerror=()=>ok();document.head.appendChild(el)})}
function drPack(){const P=window.TT_DRILLS||{},L=(RUGBY?P.rugby:P.football)||[];
  return L.filter(d=>!d.only||(d.only==="league")===!!SP.league).map(d=>Object.assign({},d,{age_from:(d.ages||[])[0]||null,age_to:(d.ages||[])[1]||null,video:d.video||"",tt:true,author_name:"Touchline Tales",author_team:"Drills pack"}))}
async function loadDrills(){DRILLS=null;if(!canWrite)return;await drPackJs();let club=[];const c=drClub();
  // the old starter rows in a club's library are now in the pack, so they're left out here
  if(c){try{const {data,error}=await c.from("drills").select("*").eq("club",CLUB_ID).order("updated",{ascending:false}).limit(500);if(!error)club=(data||[]).filter(d=>d.author_email!=="touchlinetales@starter")}catch(e){}}
  DRILLS=club.concat(drPack())}
// a YouTube link plays inside the drill (youtube-nocookie, only after the coach taps play); other links just open
function ytId(u){const m=String(u||"").match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);return m?m[1]:""}
let drPlay="";
function drMine(d){return !!(me&&d&&(d.author_email||"")===(me.email||"").toLowerCase())}
function drFavs(){try{return JSON.parse(localStorage.getItem(SK+".drillfavs")||"[]")}catch(e){return []}}
function drFavSet(id,on){const f=drFavs().filter(x=>x!==id);if(on)f.unshift(id);try{localStorage.setItem(SK+".drillfavs",JSON.stringify(f.slice(0,200)))}catch(e){}}
function drAges(d){return d.age_from&&d.age_to?(d.age_from===d.age_to?`U${d.age_from}`:`U${d.age_from} to U${d.age_to}`):d.age_from?`U${d.age_from}+`:d.age_to?`Up to U${d.age_to}`:"All ages"}
function drMeta(d){return [drAges(d),d.players?(/^[\d\s+\-–]+$/.test(d.players)?`${d.players} players`:d.players):"",d.minutes?`${d.minutes} min`:""].filter(Boolean).join(" · ")}
// the picture is shown as an image, never put into the page as markup, so nothing in it can run
function drPic(d,cls){const s=d&&d.diagram&&d.diagram.svg;return typeof s==="string"&&/^<svg[\s>]/.test(s)?`<img class="${cls||"drpic"}" alt="Drill diagram" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}">`:""}
// a board for sharing: no names, the players numbered 1, 2, 3...
function drBoard(b){const c=JSON.parse(JSON.stringify(b));c.us=(c.us||[]).map(p=>Object.assign(p,{n:""}));delete c.squad;delete c.mid;c.title="";return c}
function drDiagram(b){const c=drBoard(b);return {board:c,svg:tbSvg(c,false,false,true)}}
function drillsCard(){if(!canWrite||!DRILLS)return "";const n=DRILLS.length,own=DRILLS.filter(d=>!d.tt).length,vids=DRILLS.filter(d=>ytId(d.video)).length,fav=drFavs().filter(id=>DRILLS.some(d=>d.id===id)).length,cn=esc((TEAM.club&&TEAM.club.name)||"the club");
  return `<section class="card stack"><h3>📚 ${CLUB_ID?`${cn} drills library`:"Drills library"}</h3>
    <p class="hint" style="margin:0">${n} drill${n===1?"":"s"}${vids?`, ${vids} with a video`:""}${CLUB_ID?`, ${own?`${own} shared by coaches across ${cn}`:`add your own and every coach at ${cn} will see them`}`:""}${fav?`, ${fav} in your favourites`:""}. Only coaches see the library.</p>
    <div class="btns"><button class="btn gold" data-view="drills">Open the drills library</button>${CLUB_ID?`<button class="btn ghost" id="drNew">Add a drill</button>`:""}</div></section>`}
function drillsView(){
  if(!canWrite)return `<div class="card empty">The drills library is for coaches. Sign in to use it.</div>`;
  if(!DRILLS)return `<div class="card empty">The drills library is loading. Check your connection if it doesn't appear.</div>`;
  if(drEdit)return drFormView();
  if(drOpen){const d=DRILLS.find(x=>x.id===drOpen);if(d)return drDetail(d);drOpen=null}
  const favs=drFavs(),q=drQ.trim().toLowerCase(),age=+drAge||0;
  const list=DRILLS.filter(d=>(drFocus==="fav"?favs.includes(d.id):drFocus==="club"?!d.tt:drFocus==="vid"?!!ytId(d.video):!drFocus||(d.focus||[]).includes(drFocus))&&(!age||((d.age_from||0)<=age&&(d.age_to||99)>=age))
    &&(!q||[d.title,d.setup,d.points,d.equipment].join(" ").toLowerCase().includes(q)));
  const chip=(k,l)=>`<button data-drfocus="${esc(k)}" aria-pressed="${drFocus===k}">${esc(l)}</button>`;
  return `<div class="stack"><section class="card stack"><div class="tbhead"><h2>📚 Drills library</h2>${CLUB_ID?`<button class="btn gold" id="drNew">Add a drill</button>`:""}</div>
    <p class="hint" style="margin:0">${CLUB_ID?`Your club's drills, shared by every coach at ${esc(TEAM.club.name||"the club")}, plus the Touchline Tales drills pack.`:"The Touchline Tales drills pack, with videos to watch."} Parents and players don't see it.</p>
    <div class="btns"><input type="text" id="drQ" placeholder="Search drills" enterkeyhint="search" value="${esc(drQ)}" style="flex:1;min-width:160px">
      <select id="drAge" aria-label="Age group"><option value="">Any age</option>${Array.from({length:14},(_,i)=>i+5).map(a=>`<option value="${a}"${+drAge===a?" selected":""}>U${a}</option>`).join("")}</select></div>
    <div class="chips drchips">${chip("","All")}${chip("fav","★ Favourites")}${chip("vid","▶ With video")}${CLUB_ID?chip("club","Our club's"):""}${DR_FOCUS.map(f=>chip(f,f)).join("")}</div></section>
    ${list.length?`<div class="drlist">${list.map(d=>`<button class="card drrow" data-drill="${esc(d.id)}">${drPic(d,"drthumb")||`<span class="drthumb drnone">${ytId(d.video)?"▶":"📋"}</span>`}<span><b>${favs.includes(d.id)?"★ ":""}${esc(d.title)}</b><span class="hint">${esc(drMeta(d))}</span><span class="hint">${esc((d.focus||[]).join(", "))}</span></span></button>`).join("")}</div>`
      :`<div class="card empty">${DRILLS.length?"No drills match that. Try another filter.":"No drills yet. Tap Add a drill to share the first one."}</div>`}</div>`}
function drDetail(d){const fav=drFavs().includes(d.id),yt=/^https:\/\//.test(d.video||""),yid=ytId(d.video);
  return `<div class="stack"><section class="card stack dr">
    <div class="btns"><button class="mini" id="drBack">← All drills</button></div>
    <h2>${esc(d.title)}</h2><p class="hint" style="margin:0">${esc(drMeta(d))}${(d.focus||[]).length?` · ${esc(d.focus.join(", "))}`:""}</p>
    ${drPic(d)}
    ${yid?`<div class="drvid">${drPlay===d.id?`<iframe src="https://www.youtube-nocookie.com/embed/${yid}?rel=0&amp;playsinline=1&amp;autoplay=1" title="${esc(d.title)} video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`
      :`<button class="drplay" data-drplay="${esc(d.id)}"><span>▶</span>Play the video</button>`}</div>
      <p class="hint" style="margin:0">Video from YouTube. <a href="${esc(d.video)}" target="_blank" rel="noopener">Open it on YouTube</a></p>`
      :yt?`<p style="margin:0"><a href="${esc(d.video)}" target="_blank" rel="noopener">▶ Watch the video</a></p>`:""}
    ${d.equipment?`<p style="margin:0"><b>You'll need:</b> ${esc(d.equipment)}</p>`:""}
    ${d.setup?`<div><h3>Set-up</h3>${reportHtml(d.setup)}</div>`:""}
    ${d.points?`<div><h3>Coaching points</h3>${reportHtml(d.points)}</div>`:""}
    ${d.tt?`<p class="hint" style="margin:0">From the Touchline Tales drills pack, written in our own words.${d.idea?` ${d.idea.url?`<a href="${esc(d.idea.url)}" target="_blank" rel="noopener">${esc(d.idea.text)}</a>`:esc(d.idea.text)}.`:""} Videos are free on YouTube and belong to the people who made them.</p>`
      :`<p class="hint" style="margin:0">Added by ${esc(d.author_name||"a coach")}${d.author_team?` (${esc(d.author_team)})`:""}.</p>`}
    <div class="btns"><button class="btn ${fav?"ghost":"gold"}" data-drfav="${esc(d.id)}">${fav?"★ In your favourites":"☆ Add to favourites"}</button><button class="btn ghost" data-drshare="${esc(d.id)}">📤 Share</button>${d.diagram&&d.diagram.board?`<button class="btn ghost" data-drboard="${esc(d.id)}">Open on the tactics board</button>`:""}${drMine(d)||!CLUB_ID?"":`<button class="btn ghost" data-drcopy="${esc(d.id)}">Make my own version</button>`}
      ${drMine(d)?`<button class="btn ghost" data-dredit="${esc(d.id)}">Edit</button><button class="btn ghost" data-drdel="${esc(d.id)}">Remove</button>`:""}</div></section></div>`}
function drBlank(){const n=+((String(TEAM.ageGroup||"").match(/\d+/)||[])[0]||0);let name="";try{name=localStorage.getItem(SK+".coachname")||""}catch(e){}
  return {id:"",title:"",age_from:n||null,age_to:n||null,players:"",minutes:null,equipment:"",focus:[],setup:"",points:"",video:"",diagram:null,pick:"",author_name:name}}
function drFormView(){const F2=drEdit,s=tbStore(),boards=[["",F2.diagram?"Keep the diagram it has":"No diagram"],...(F2.diagram?[["none","Remove the diagram"]]:[]),...(TB()?[["cur","The board on the tactics board now"]]:[]),...s.saved.map((x,i)=>["s"+i,"Saved board: "+x.name])];
  const ages=Array.from({length:14},(_,i)=>i+5),ageSel=(id,v)=>`<select id="${id}"><option value="">Any</option>${ages.map(a=>`<option value="${a}"${+v===a?" selected":""}>U${a}</option>`).join("")}</select>`;
  return `<section class="card stack"><h2>${F2.id?"Edit drill":"Add a drill"}</h2>
    <label class="f">Name of the drill<input type="text" id="dr-title" maxlength="80" value="${esc(F2.title)}" placeholder="e.g. 4 v 1 rondo"></label>
    <div class="grid2"><label class="f">From age${ageSel("dr-af",F2.age_from)}</label><label class="f">To age${ageSel("dr-at",F2.age_to)}</label>
      <label class="f">Players<input type="text" id="dr-players" maxlength="40" value="${esc(F2.players)}" placeholder="e.g. 8 to 12"></label>
      <label class="f">Minutes<input type="number" id="dr-min" min="1" max="120" value="${esc(F2.minutes??"")}"></label></div>
    <div><b>What it works on</b><div class="chips drchips" style="margin-top:6px">${DR_FOCUS.map(f=>`<button type="button" data-drtag="${esc(f)}" aria-pressed="${F2.focus.includes(f)}">${esc(f)}</button>`).join("")}</div></div>
    <label class="f">Equipment<input type="text" id="dr-eq" maxlength="200" value="${esc(F2.equipment)}" placeholder="e.g. 8 cones, 4 bibs, 1 ball"></label>
    <label class="f">Set-up<textarea id="dr-setup" rows="4" maxlength="4000" placeholder="How to lay it out and how it runs">${esc(F2.setup)}</textarea></label>
    <label class="f">Coaching points<textarea id="dr-points" rows="4" maxlength="4000" placeholder="What to look for, and how to make it easier or harder">${esc(F2.points)}</textarea></label>
    <div class="stack" style="gap:8px"><b>Diagram</b>${F2.diagram&&F2.pick!=="none"?drPic(F2):""}
      <div class="btns"><button type="button" class="btn gold" id="ddOpenBtn">✏️ ${F2.diagram&&F2.diagram.d?"Change the diagram":"Draw the diagram"}</button></div>
      <label class="f">Or use a tactics board<select id="dr-pick">${boards.map(([v,l])=>`<option value="${esc(v)}"${F2.pick===v?" selected":""}>${esc(l)}</option>`).join("")}</select></label>
      <p class="hint" style="margin:0">Draw cones, goals, players and arrows here, or pick a board from the <button type="button" class="mini" id="drToBoard">tactics board</button>. Players' names are taken off a tactics board, so it only shows numbers.</p></div>
    <label class="f">Video link (optional)<input type="text" inputmode="url" id="dr-video" value="${esc(F2.video)}" placeholder="https://youtube.com/..."></label>
    <label class="f">Your first name (shown to other coaches)<input type="text" id="dr-name" maxlength="40" value="${esc(F2.author_name)}"></label>
    <div class="btns"><button class="btn gold" id="drSave"${drBusy?" disabled":""}>${drBusy?"Saving…":"Save drill"}</button><button class="btn ghost" id="drCancel">Cancel</button></div></section>`}
function drRead(){if(!drEdit)return;const v=id=>{const el=$("#"+id);return el?el.value:""};
  Object.assign(drEdit,{title:v("dr-title").trim(),age_from:+v("dr-af")||null,age_to:+v("dr-at")||null,players:v("dr-players").trim(),minutes:+v("dr-min")||null,equipment:v("dr-eq").trim(),
    setup:v("dr-setup").trim(),points:v("dr-points").trim(),pick:v("dr-pick"),video:v("dr-video").trim(),author_name:v("dr-name").trim()})}
async function drSave(){drRead();const F2=drEdit,c=drClub();if(!F2||!c)return;
  if(!F2.title){toast("Give the drill a name.");return}
  if(F2.video&&!/^https:\/\//.test(F2.video)){toast("The video link should start with https://");return}
  if(F2.age_from&&F2.age_to&&F2.age_from>F2.age_to){const a=F2.age_from;F2.age_from=F2.age_to;F2.age_to=a}
  let diagram=F2.diagram;const s=tbStore();
  if(F2.pick==="none")diagram=null;else if(F2.pick==="cur"&&TB())diagram=drDiagram(TB());else if(/^s\d+$/.test(F2.pick)&&s.saved[+F2.pick.slice(1)])diagram=drDiagram(s.saved[+F2.pick.slice(1)].board);
  try{localStorage.setItem(SK+".coachname",F2.author_name)}catch(e){}
  const row={title:F2.title,age_from:F2.age_from,age_to:F2.age_to,players:F2.players,minutes:F2.minutes,equipment:F2.equipment,focus:F2.focus,setup:F2.setup,points:F2.points,video:F2.video,diagram,author_name:F2.author_name};
  drBusy=true;render();
  try{const r=F2.id?await c.from("drills").update(row).eq("id",F2.id).select("id"):await c.from("drills").insert(Object.assign(row,{club:CLUB_ID,author_team:`${TEAM.ageGroup||""}`.trim()})).select("id");
    if(r.error)throw r.error;await loadDrills();drOpen=(r.data&&r.data[0]&&r.data[0].id)||F2.id||null;drEdit=null;toast(F2.id?"Drill saved.":"Drill added. Every coach at the club can see it now.")}
  catch(e){toast("Couldn't save the drill. Check your connection and try again.")}
  drBusy=false;render()}
// ---------- drill designer (coaches only): draw a drill on a grid, half pitch or full pitch ----------
// A design = {bg:"grid"|"half"|"full", items:[{t,x,y,r}], arrows:[{t,x1,y1,x2,y2}]} on a 150 by 100 board (landscape).
// Item kinds: a (our players), b (bibs), gk (keeper), cone, pole, mini (small goal), goal, ball. Saved with the drill as
// diagram.d (so it can be changed later) and diagram.svg (the picture everyone sees).
const DD_KINDS={a:"Player",b:"Bibs",gk:"Keeper",cone:"Cone",pole:"Pole",mini:"Mini goal",goal:"Goal",ball:"Ball"};
const DD_ICON={a:"🔵",b:"🟠",gk:"🧤",cone:"🔺",pole:"📍",mini:"🥅",goal:"🥅",ball:"⚽"};
const DD_BG={grid:"Grid",half:"Half pitch",full:"Full pitch"};
let ddD=null,ddTool="a",ddSel=null,ddUndo=[],ddDrag=null;
function ddBlank(){return {bg:"grid",items:[],arrows:[]}}
function ddCol(){const c=TEAM.colours||{};return [c.club||"#2235E8",c.clubInk||"#fff"]}
function ddBgSvg(bg){const L='stroke="rgba(255,255,255,.9)" stroke-width=".5" fill="none"',stripes=Array.from({length:10},(_,i)=>`<rect x="${i*15}" y="0" width="15" height="100" fill="${i%2?"#2E8B3E":"#33963F"}"/>`).join("");
  if(bg==="grid")return stripes+`<rect x="15" y="10" width="120" height="80" ${L} stroke-dasharray="2 1.6"/>`+[[15,10],[135,10],[15,90],[135,90]].map(([x,y])=>`<path d="M${x-1.6} ${y+1.4}L${x} ${y-1.4}L${x+1.6} ${y+1.4}Z" fill="#FFB300"/>`).join("");
  const end=(x0,dir)=>{const bx=x0+dir*0,s=v=>x0+dir*v;return `<rect x="${Math.min(s(0),s(22))}" y="22" width="22" height="56" ${L}/><rect x="${Math.min(s(0),s(8))}" y="37" width="8" height="26" ${L}/><circle cx="${s(15)}" cy="50" r=".6" fill="#fff"/><path d="M${s(22)} 41A10 10 0 0 ${dir>0?1:0} ${s(22)} 59" ${L}/><rect x="${Math.min(s(0),s(-2))}" y="45" width="2" height="10" ${L}/>`};
  if(bg==="half")return stripes+`<rect x="3" y="3" width="144" height="94" ${L}/>${end(147,-1)}<path d="M3 38A12 12 0 0 1 3 62" ${L}/>`;
  return stripes+`<rect x="3" y="3" width="144" height="94" ${L}/><line x1="75" y1="3" x2="75" y2="97" ${L}/><circle cx="75" cy="50" r="10" ${L}/><circle cx="75" cy="50" r=".6" fill="#fff"/>${end(3,1)}${end(147,-1)}`}
function ddItemSvg(it,i,live){const sel=live&&ddSel===i,[cb,ci]=ddCol(),at=live?` data-dd="${i}"`:"",ring=sel?`<circle r="5.2" fill="none" stroke="#FF4FA3" stroke-width=".8"/>`:"";
  let g="";
  if(it.t==="a"||it.t==="b"||it.t==="gk"){const f=it.t==="a"?cb:it.t==="b"?"#FF8F1F":"#1AA8A0",k=it.t==="a"?ci:"#fff";g=`<circle r="3.3" fill="${f}" stroke="#fff" stroke-width=".55"/>${it.n?`<text y="1.25" text-anchor="middle" font-size="3.2" font-weight="800" fill="${k}" font-family="Arial,sans-serif">${esc(String(it.n).slice(0,2))}</text>`:""}`}
  else if(it.t==="cone")g=`<path d="M-1.9 1.6L0 -2L1.9 1.6Z" fill="#FFB300" stroke="#7A4E00" stroke-width=".25"/>`;
  else if(it.t==="pole")g=`<rect x="-.5" y="-3.4" width="1" height="6.8" fill="#E53935"/><rect x="-.5" y="-1" width="1" height="1.4" fill="#fff"/><circle cy="3.4" r=".9" fill="#333"/>`;
  else if(it.t==="mini")g=`<g transform="rotate(${it.r||0})"><rect x="-1.2" y="-4" width="2.4" height="8" fill="rgba(255,255,255,.25)" stroke="#fff" stroke-width=".6"/></g>`;
  else if(it.t==="goal")g=`<g transform="rotate(${it.r||0})"><rect x="-1.6" y="-7.5" width="3.2" height="15" fill="rgba(255,255,255,.25)" stroke="#fff" stroke-width=".8"/></g>`;
  else if(it.t==="ball")g=`<g transform="scale(.75)">${RUGBY?TB_OVAL:TB_BALL}</g>`;
  return `<g class="tbt" transform="translate(${it.x} ${it.y})"${at}>${live?`<circle r="5" fill="transparent"/>`:""}${ring}${g}</g>`}
function ddSvg(d,live){const heads=Object.keys(TB_ARROW).map(t=>`<marker id="ddh-${t}" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0L10 5L0 10z" fill="${TB_ARROW[t][1]}"/></marker>`).join("");
  const arrows=(d.arrows||[]).map((a,i)=>{const [,c,dash]=TB_ARROW[a.t]||TB_ARROW.run,p=tbPath(a),sel=live&&ddSel==="a"+i;
    return `<g${live?` data-ddarrow="${i}"`:""}>${live?`<path d="${p}" stroke="transparent" stroke-width="5" fill="none"/>`:""}<path d="${p}" stroke="${sel?"#FF4FA3":c}" stroke-width="1" fill="none" stroke-linecap="round"${dash?` stroke-dasharray="${dash}"`:""} marker-end="url(#ddh-${a.t})"/></g>`}).join("");
  const drawing=ddDrag&&ddDrag.arrow&&live?(()=>{const a=ddDrag.arrow,[,c,dash]=TB_ARROW[a.t];return `<path d="${tbPath(a)}" stroke="${c}" stroke-width="1" fill="none" opacity=".7"${dash?` stroke-dasharray="${dash}"`:""} marker-end="url(#ddh-${a.t})"/>`})():"";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 100"${live?' class="ddpitch" id="ddPitch" role="img" aria-label="Drill diagram"':' width="1500" height="1000"'}><defs>${heads}<clipPath id="tbBallClip"><circle r="3"/></clipPath></defs>${ddBgSvg(d.bg)}${(d.items||[]).filter(it=>it.t==="goal"||it.t==="mini").map((it)=>ddItemSvg(it,d.items.indexOf(it),live)).join("")}<g>${arrows}${drawing}</g>${(d.items||[]).filter(it=>it.t!=="goal"&&it.t!=="mini").map(it=>ddItemSvg(it,d.items.indexOf(it),live)).join("")}</svg>`}
function ddPt(e){const sv=$("#ddPitch");if(!sv)return null;const p=sv.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(sv.getScreenCTM().inverse());return {x:Math.max(1,Math.min(149,Math.round(q.x*10)/10)),y:Math.max(1,Math.min(99,Math.round(q.y*10)/10))}}
function ddPush(){ddUndo.push(JSON.stringify(ddD));if(ddUndo.length>50)ddUndo.shift()}
function ddDraw(){const w=$("#ddWrap");if(w)w.innerHTML=ddSvg(ddD,true);const c=$("#ddCount");if(c)c.textContent=ddSummary()}
function ddSummary(){const n=k=>ddD.items.filter(i=>i.t===k).length,pl=n("a")+n("b")+n("gk");return [pl&&`${pl} player${pl===1?"":"s"}`,n("cone")&&`${n("cone")} cone${n("cone")===1?"":"s"}`,ddD.arrows.length&&`${ddD.arrows.length} arrow${ddD.arrows.length===1?"":"s"}`].filter(Boolean).join(", ")||"Empty so far"}
function designerView(){const d=ddD,sel=typeof ddSel==="number"?d.items[ddSel]:null;
  const tool=(k,l)=>`<button data-ddtool="${k}" aria-pressed="${ddTool===k}">${l}</button>`;
  const hint=ddTool==="move"?"Drag things to move them. Tap one to select it, then delete or turn it.":TB_ARROW[ddTool]?`Drag on the pitch to draw a ${TB_ARROW[ddTool][0].toLowerCase()}.`:`Tap the pitch to put down a ${DD_KINDS[ddTool].toLowerCase()}. Keep tapping to add more.`;
  return `<div class="stack tb dd"><section class="card stack">
    <div class="tbhead"><h2>✏️ Draw the drill</h2><span class="hint" id="ddCount">${esc(ddSummary())}</span></div>
    <div class="ddwrap" id="ddWrap">${ddSvg(d,true)}</div>
    <div class="ddtools" role="group" aria-label="What a tap does">${tool("move","✋ Move")}${Object.keys(DD_KINDS).map(k=>tool(k,`${DD_ICON[k]} ${DD_KINDS[k]}`)).join("")}${Object.entries(TB_ARROW).map(([k,[l]])=>tool(k,`${k==="run"?"➜":k==="pass"?"⇢":k==="kick"?"⤴":"〰"} ${l}`)).join("")}</div>
    <div class="btns"><span class="hint">Area</span><div class="seg" role="group" aria-label="Area">${Object.entries(DD_BG).map(([k,l])=>`<button data-ddbg="${k}" aria-pressed="${d.bg===k}">${l}</button>`).join("")}</div></div>
    <p class="hint" style="margin:0">${hint}</p>
    ${sel?`<div class="note"><b>${esc(DD_KINDS[sel.t])}</b><div class="btns" style="margin-top:6px">${["a","b","gk"].includes(sel.t)?`<label class="hint">Label <input type="text" id="ddLabel" maxlength="2" value="${esc(sel.n||"")}" style="width:56px"></label>`:""}${sel.t==="goal"||sel.t==="mini"?`<button class="mini" id="ddRot">↻ Turn</button>`:""}<button class="mini" id="ddCopy">Copy</button><button class="mini" id="ddDel">Delete</button><button class="mini" id="ddDesel">Done</button></div></div>`
      :typeof ddSel==="string"?`<div class="note"><b>Arrow</b><div class="btns" style="margin-top:6px"><button class="mini" id="ddDel">Delete arrow</button><button class="mini" id="ddDesel">Done</button></div></div>`:""}
    <div class="btns"><button class="btn ghost" id="ddUndoBtn"${ddUndo.length?"":" disabled"}>↶ Undo</button><button class="btn ghost" id="ddClear"${d.items.length||d.arrows.length?"":" disabled"}>Clear</button></div>
    <div class="btns"><button class="btn gold" id="ddDone">Use this diagram</button><button class="btn ghost" id="ddCancel">Cancel</button></div></section>
    <p class="hint">Use first names or numbers on players only if you like; the picture is shared with coaches across the club.</p></div>`}
function ddHit(p){let best=-1,bd=99;ddD.items.forEach((it,i)=>{const r=it.t==="goal"?8:5,d=Math.hypot(it.x-p.x,it.y-p.y);if(d<r&&d<bd){bd=d;best=i}});return best}
function ddArrowHit(p){let best=-1,bd=2.2;ddD.arrows.forEach((a,i)=>{const dx=a.x2-a.x1,dy=a.y2-a.y1,L2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((p.x-a.x1)*dx+(p.y-a.y1)*dy)/L2)),d=Math.hypot(a.x1+t*dx-p.x,a.y1+t*dy-p.y);if(d<bd){bd=d;best=i}});return best}
document.addEventListener("pointerdown",e=>{if(view!=="design"||!e.target.closest||!e.target.closest("#ddPitch"))return;e.preventDefault();const p=ddPt(e);if(!p)return;
  if(TB_ARROW[ddTool]){ddDrag={arrow:{t:ddTool,x1:p.x,y1:p.y,x2:p.x,y2:p.y}};return}
  if(ddTool!=="move"){if(ddD.items.length>=80){toast("That's plenty of things on one drill.");return}ddPush();const it={t:ddTool,x:p.x,y:p.y};if(ddTool==="goal"||ddTool==="mini")it.r=p.x<40||p.x>110?0:90;ddD.items.push(it);ddSel=null;render();return}
  const i=ddHit(p);if(i>=0){ddPush();ddDrag={i,dx:ddD.items[i].x-p.x,dy:ddD.items[i].y-p.y,moved:false};if(ddSel!==i){ddSel=i;render()}return}
  const a=ddArrowHit(p);ddSel=a>=0?"a"+a:null;render()});
document.addEventListener("pointermove",e=>{if(!ddDrag||view!=="design")return;const p=ddPt(e);if(!p)return;
  if(ddDrag.arrow){ddDrag.arrow.x2=p.x;ddDrag.arrow.y2=p.y}else{const it=ddD.items[ddDrag.i];it.x=Math.round((p.x+ddDrag.dx)*10)/10;it.y=Math.round((p.y+ddDrag.dy)*10)/10;ddDrag.moved=true}ddDraw()});
function ddUp(){if(!ddDrag||view!=="design")return;const d=ddDrag;ddDrag=null;
  if(d.arrow){const a=d.arrow;if(Math.hypot(a.x2-a.x1,a.y2-a.y1)>4&&ddD.arrows.length<60){ddPush();ddD.arrows.push(a)}ddDraw();render();return}
  if(!d.moved){ddUndo.pop();ddDraw()}else render()}
document.addEventListener("pointerup",ddUp);document.addEventListener("pointercancel",ddUp);
document.addEventListener("input",e=>{if(view!=="design"||e.target.id!=="ddLabel"||typeof ddSel!=="number")return;ddD.items[ddSel].n=e.target.value.trim().slice(0,2);ddDraw()});
document.addEventListener("click",e=>{if(view!=="design")return;const t=e.target.closest("button");if(!t)return;const d=t.dataset;
  if(d.ddtool){ddTool=d.ddtool;ddSel=null;render();return}
  if(d.ddbg){ddPush();ddD.bg=d.ddbg;render();return}
  if(t.id==="ddUndoBtn"&&ddUndo.length){ddD=JSON.parse(ddUndo.pop());ddSel=null;render();return}
  if(t.id==="ddClear"){if(!confirm("Clear everything off this drill?"))return;ddPush();ddD.items=[];ddD.arrows=[];ddSel=null;render();return}
  if(t.id==="ddDesel"){ddSel=null;render();return}
  if(t.id==="ddDel"){ddPush();if(typeof ddSel==="number")ddD.items.splice(ddSel,1);else if(typeof ddSel==="string")ddD.arrows.splice(+ddSel.slice(1),1);ddSel=null;render();return}
  if(t.id==="ddRot"&&typeof ddSel==="number"){ddPush();const it=ddD.items[ddSel];it.r=((it.r||0)+45)%180;render();return}
  if(t.id==="ddCopy"&&typeof ddSel==="number"){ddPush();const it=Object.assign({},ddD.items[ddSel]);it.x=Math.min(149,it.x+6);it.y=Math.min(99,it.y+4);ddD.items.push(it);ddSel=ddD.items.length-1;render();return}
  if(t.id==="ddDone"){if(JSON.stringify({d:ddD,svg:ddSvg(ddD,false)}).length>55000){toast("That diagram is too big to save. Take a few things off.");return}if(drEdit){drEdit.diagram=ddD.items.length||ddD.arrows.length?{d:JSON.parse(JSON.stringify(ddD)),svg:ddSvg(ddD,false)}:null;drEdit.pick=""}ddD=null;view="drills";render();window.scrollTo({top:0});return}
  if(t.id==="ddCancel"){ddD=null;view="drills";render();return}
});
function ddOpen(){drRead();const d=drEdit&&drEdit.diagram&&drEdit.diagram.d;ddD=d?JSON.parse(JSON.stringify(d)):ddBlank();ddTool=ddD.items.length?"move":"a";ddSel=null;ddUndo=[];setView("design")}
// share a drill with other coaches (WhatsApp, email...): the picture plus the words
async function drShare(d){const text=[`${d.title}`,drMeta(d),d.equipment?`You'll need: ${d.equipment}`:"",d.setup?`Set-up:\n${d.setup}`:"",d.points?`Coaching points:\n${d.points}`:"",/^https:\/\//.test(d.video||"")?`Video: ${d.video}`:""].filter(Boolean).join("\n\n").replace(/\*\*/g,"");
  let file=null;const s=d.diagram&&d.diagram.svg;
  if(typeof s==="string"&&/^<svg[\s>]/.test(s)){try{const land=/viewBox="0 0 150 100"/.test(s),W=land?1500:1000,H=land?1000:1500,c=document.createElement("canvas");c.width=W;c.height=H;
    const url=URL.createObjectURL(new Blob([s],{type:"image/svg+xml"}));const im=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=url});c.getContext("2d").drawImage(im,0,0,W,H);URL.revokeObjectURL(url);
    const blob=await new Promise(r=>c.toBlob(r,"image/png"));file=new File([blob],`drill-${d.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"diagram"}.png`,{type:"image/png"})}catch(e){}}
  try{if(file&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],text,title:d.title});return}if(navigator.share){await navigator.share({text,title:d.title});return}}catch(e){if(e&&e.name==="AbortError")return}
  try{await navigator.clipboard.writeText(text);toast("Drill copied. Paste it into WhatsApp or an email.")}catch(e){toast("Couldn't share from this phone.")}
  if(file){const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}}
document.addEventListener("click",async e=>{if(view!=="drills"&&view!=="training")return;const t=e.target.closest("button");if(!t)return;const d=t.dataset;
  if(t.id==="drNew"){drEdit=drBlank();drOpen=null;if(view!=="drills")setView("drills");else render();return}
  if(view!=="drills")return;
  if(d.drill){drOpen=d.drill;drPlay="";render();window.scrollTo({top:0});return}
  if(t.id==="drBack"){drOpen=null;drPlay="";render();return}
  if(d.drplay){drPlay=d.drplay;render();return}
  if(d.drfocus!==undefined){drFocus=drFocus===d.drfocus&&d.drfocus?"":d.drfocus;render();return}
  if(d.drfav){drFavSet(d.drfav,!drFavs().includes(d.drfav));render();return}
  if(d.drtag){drRead();const f=drEdit.focus;drEdit.focus=f.includes(d.drtag)?f.filter(x=>x!==d.drtag):f.concat(d.drtag);render();return}
  if(d.dredit){const x=DRILLS.find(y=>y.id===d.dredit);if(x){drEdit=Object.assign(drBlank(),x,{pick:""});render()}return}
  if(d.drdel){if(!confirm("Remove this drill from the club library? Other coaches won't see it any more."))return;
    const {error}=await drClub().from("drills").delete().eq("id",d.drdel);if(error){toast("Couldn't remove it. Try again.");return}await loadDrills();drOpen=null;toast("Drill removed.");render();return}
  if(d.drboard){const x=DRILLS.find(y=>y.id===d.drboard);if(!x||!x.diagram||!x.diagram.board)return;const s=tbStore(),k="drill";
    s.boards[k]=Object.assign(tbNew(""),JSON.parse(JSON.stringify(x.diagram.board)),{title:x.title,squad:players.filter(p=>p.current).map(p=>p.name),at:Date.now()});s.cur=k;tbSel=null;tbUndo=[];tbMode="move";tbSave();setView("tactics");return}
  if(t.id==="drToBoard"){drRead();setView("tactics");toast("Draw the drill, then come back to the Training page and tap Add a drill.");drEdit=null;return}
  if(t.id==="drSave"){drSave();return}
  if(t.id==="ddOpenBtn"){ddOpen();return}
  if(d.drshare){const x=DRILLS.find(y=>y.id===d.drshare);if(x)drShare(x);return}
  if(d.drcopy){const x=DRILLS.find(y=>y.id===d.drcopy);if(x){const b=drBlank();drEdit=Object.assign({},b,JSON.parse(JSON.stringify(x)),{id:"",title:(x.title+" (my version)").slice(0,80),author_name:b.author_name,pick:""});delete drEdit.tt;delete drEdit.idea;delete drEdit.ages;delete drEdit.only;drOpen=null;render();window.scrollTo({top:0})}return}
  if(t.id==="drCancel"){drEdit=null;render();return}
});
document.addEventListener("input",e=>{if(view!=="drills")return;if(e.target.id==="drQ"){drQ=e.target.value;clearTimeout(drQT);const pos=e.target.selectionStart;drQT=setTimeout(()=>{render();const i=$("#drQ");if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}},250)}});
document.addEventListener("change",e=>{if(view!=="drills")return;if(e.target.id==="drAge"){drAge=e.target.value;render()}});
// help and changes: coaches send requests (public.help_requests); a scheduled Claude task answers them in "reply"
let HELP=[],helpShot=null,helpBusy=false;
const HELP_KINDS={fix:"Fix something wrong",change:"Change or add something",question:"Ask a question",problem:"Something isn't working"};
const HELP_STATUS={new:["📨","Sent"],working:["🛠️","Being worked on"],waiting:["⏳","Waiting for "+(TEAM.supportName||"a reply")],done:["✅","Done"],declined:["💬","Answered"]};
async function loadHelp(){HELP=[];if(!sb||!canWrite)return;try{const {data}=await sb.from("help_requests").select("id,created,email,kind,body,page,status,reply,link,updated").order("created",{ascending:false}).limit(50);HELP=data||[]}catch(e){}}
function shrinkShot(file){return new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,1000/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);ok(c.toDataURL("image/jpeg",.7))};im.onerror=bad;im.src=r.result};r.onerror=bad;r.readAsDataURL(file)})}
function helpView(){
  if(!canWrite)return `<div class="card empty">Sign in as a coach to send help requests.</div>`;
  const when=t=>ukDate(new Date(t))+", "+new Date(t).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  const row=h=>{const [ic,st]=HELP_STATUS[h.status]||HELP_STATUS.new;return `<div class="helpreq"><div class="hr-top"><span class="pill hst-${esc(h.status)}">${ic} ${st}</span><span class="hint">${esc(HELP_KINDS[h.kind]||"")} · ${esc(when(h.created))} · ${esc((h.email||"").split("@")[0])}</span></div>
    <p>${esc(h.body)}</p>${h.reply?`<div class="hr-reply"><b>Reply</b><p>${esc(h.reply)}</p>${/^https:\/\//.test(h.link||"")?`<a href="${esc(h.link)}" target="_blank" rel="noopener">Have a look</a>`:""}</div>`:""}</div>`};
  return `<div class="stack"><section class="card stack"><h2>🛟 Help and changes</h2>
    <p class="hint" style="margin:0">Spotted a mistake, want something changed, or stuck? Send it here. Claude checks for new requests about every hour, fixes data straight away, and builds bigger changes for ${esc(TEAM.supportName||"the site admin")} to approve. You'll see the answer on this page.</p>
    <label class="f">What's it about?<select id="help-kind">${Object.entries(HELP_KINDS).map(([k,t])=>`<option value="${k}">${t}</option>`).join("")}</select></label>
    <label class="f">Tell us what you need<textarea id="help-body" rows="5" maxlength="4000" placeholder="e.g. The score for Saturday's game should be 3-2, not 3-1"></textarea></label>
    <label class="f">Screenshot (optional)<input type="file" id="help-shot" accept="image/*"></label>${helpShot?`<img src="${helpShot}" alt="Screenshot to send" style="max-width:180px;border-radius:8px">`:""}
    <div class="btns"><button class="btn gold" id="helpSend"${helpBusy?" disabled":""}>${helpBusy?"Sending…":"Send request"}</button></div>
    <p class="hint" style="margin:0">On matchday, if something's broken and you need it now, message ${esc(TEAM.supportName||"the site admin")} as well.</p></section>
    <section class="card stack"><h3>Requests</h3>${HELP.length?HELP.map(row).join(""):`<p class="hint">Nothing sent yet.</p>`}</section></div>`}
document.addEventListener("change",async e=>{if(e.target.id!=="help-shot"||!e.target.files[0])return;try{helpShot=await shrinkShot(e.target.files[0]);if(helpShot.length>600000){helpShot=null;toast("That screenshot is too big. Try a smaller one.")}}catch(er){helpShot=null;toast("Couldn't read that picture.")}const b=$("#help-body").value,k=$("#help-kind").value;render();$("#help-body").value=b;$("#help-kind").value=k});
document.addEventListener("click",async e=>{const t=e.target.closest("#helpSend");if(!t||!canWrite||helpBusy)return;
  const body=$("#help-body").value.trim(),kind=$("#help-kind").value;if(body.length<3){toast("Say what you need first.");return}
  helpBusy=true;t.disabled=true;t.textContent="Sending…";
  const {error}=await sb.from("help_requests").insert({kind,body,page:location.search||"home",screenshot:helpShot});
  helpBusy=false;if(error){toast("Couldn't send that. Check your connection and try again.");render();return}
  helpShot=null;toast("Sent. You'll see the answer here.");await loadHelp();render()});

// ---------- milestones ----------
const MS={apps:[[10,"10 games"],[25,"25 games"],[50,"50 games"],[75,"75 games"],[100,"100 games"]],goals:[[1,"First goal"],[10,"10 goals"],[25,"25 goals"],[50,"50 goals"],[100,"100 goals"]],assists:[[1,"First assist"],[10,"10 assists"],[25,"25 assists"]],cs:[[1,"First clean sheet"],[5,"5 clean sheets"],[10,"10 clean sheets"]],potm:[[1,"First player of the match"],[5,"5 player of the match awards"],[10,"10 player of the match awards"]]};
if(RUGBY){MS.goals=[[1,"First try"],[10,"10 tries"],[25,"25 tries"],[50,"50 tries"],[100,"100 tries"]];MS.pts=[[50,"50 points"],[100,"100 points"],[250,"250 points"],[500,"500 points"]]}
function milestones(){const tot={},out=[];sortMatches(matches.filter(counted)).forEach(m=>{
    const bump=(n,k,by)=>{if(!by)return;const t=tot[n]=tot[n]||{apps:0,goals:0,assists:0,potm:0,cs:0,pts:0};const before=t[k];t[k]+=by;MS[k].forEach(([v,label])=>{if(before<v&&t[k]>=v)out.push({n,label,date:m.date,opp:m.opp,id:m.id})})};
    (m.apps!==false?Object.keys(played(m)):[...new Set([...Object.entries(played(m)).filter(([,g])=>+g>0).map(([n])=>n),...(m.potm?[m.potm]:[])])]).forEach(n=>bump(n,"apps",1));
    Object.entries(played(m)).forEach(([n,g])=>bump(n,"goals",+g||0));Object.entries(assistsOf(m)).forEach(([n,a])=>bump(n,"assists",+a||0));Object.entries(keepersOf(m)).forEach(([n,c])=>bump(n,"cs",+c?1:0));if(m.potm)bump(m.potm,"potm",1);
    if(RUGBY)[...new Set([...Object.keys(played(m)),...Object.keys(kicksOf(m))])].forEach(n=>bump(n,"pts",ptsIn(m,n)))});
  return out.reverse()}
function msRow(x){return `<div class="ms"><span>🎉 <b>${esc(x.n)}</b>: ${esc(x.label)} <span class="hint">v ${esc(x.opp||"")}, ${esc(ukDate(x.date))}</span></span><button class="mini edit-only" data-msgfx="${esc(x.n)}|${esc(x.label)}">Make graphic</button></div>`}

// ---------- playing time ----------
function halvesOf(m){return m.halves||{}}
// the most halves anyone can play in the game on the match form: 1 when it was played straight through
function hMax(){return F&&F.live&&F.live.noHt?1:2}
function ptStats(list){const t=list.filter(m=>Object.keys(halvesOf(m)).length);const out={};t.forEach(m=>{Object.keys(played(m)).forEach(n=>{const o=out[n]=out[n]||{q:0,poss:0};o.poss+=m.live&&m.live.noHt?1:2});Object.entries(halvesOf(m)).forEach(([n,q])=>{const o=out[n]=out[n]||{q:0,poss:0};o.q+=+q||0})});
  // minutes come from games run in live match mode: everyone in that day's squad could have played the whole game
  const lm=list.filter(liveMinsKept);lm.forEach(m=>{const L=m.live,len=gameLen(L);L.squad.forEach(n=>{const o=out[n]=out[n]||{q:0,poss:0};o.min=(o.min||0)+(+L.mins[n]||0);o.avail=(o.avail||0)+len})});
  return {games:t.length,mg:lm.length,out}}
// on the match form: who in this game hasn't been player of the match yet this season (coaches only)
function potmNudge(names){if(!names.length)return "";const s=seasonOf(F.date),list=matches.filter(m=>!m.practice&&m.id!==F.id&&seasonOf(m.date)===s);if(!list.some(m=>m.potm))return "";
  const ps=playerStats(list),none=names.filter(n=>!(ps[n]&&ps[n].potm));return none.length?`<p class="hint" style="margin-top:-6px">Not been ${esc(POTM)} yet this season: ${none.map(esc).join(", ")}.</p>`:""}
function liveMinsKept(m){const L=m.live;return !!(L&&L.status==="ft"&&L.mins&&Object.keys(L.mins).length&&L.squad&&L.squad.length)}
// Playing time compares children, so only coaches see it unless the club turns TEAM.publicPlayingTime on.
// Training attendance (coaches only) sits alongside, so fairness covers training as well as matches.
function ptCard(pt){if(!canWrite&&TEAM.publicPlayingTime!==true)return "";const at=canWrite&&ATT?attStats(season):null,useAt=at&&at.sessions>0;
  const names=[...new Set([...Object.keys(pt.out),...(useAt?Object.keys(at.out):[])])].filter(n=>pt.out[n]||players.some(p=>p.name===n&&p.current));
  const pc=n=>{const o=pt.out[n];return !o?0:pt.mg&&o.avail?o.min/o.avail:o.poss?o.q/o.poss:0};
  if(!pt.games&&!useAt)return `<section class="card${canWrite?" edit-only":""}"><h3>Playing time</h3><p class="hint">Not recorded yet. Use <b>▶ Live match</b> on a fixture, or the halves counter on the match form, and it'll show here.${canWrite?" Tick off who came to training on the Training page to see that here too.":""}</p></section>`;
  return `<section class="card${canWrite?" edit-only":""}"><h3>Playing time${useAt?" and training":""}</h3><p class="hint" style="margin-bottom:8px">${pt.games?`Halves played out of halves available, from the ${pt.games} game${pt.games>1?"s":""} where it was recorded. `:""}${useAt?`Training: sessions attended out of the ${at.sessions} recorded. `:""}${pt.mg?`Minutes and time on the bench come from the ${pt.mg} game${pt.mg>1?"s":""} run in live match mode. `:""}Lowest playing time first, so you can see who's due more.${canWrite&&TEAM.publicPlayingTime!==true?" Only coaches see this.":""}</p>
    <table class="lb"><thead><tr><th>Player</th>${pt.games?`<th colspan="2">Halves</th>${pt.mg?"":"<th>%</th>"}`:""}${pt.mg?`<th>Mins</th>`:""}${useAt?`<th>Training</th>`:""}</tr></thead><tbody>${names.sort((a,b)=>pc(a)-pc(b)||a.localeCompare(b)).map(n=>{const o=pt.out[n]||{q:0,poss:0};return `<tr><td>${esc(n)}</td>${pt.games?`<td style="width:40%"><div class="ptbar"><i style="width:${o.poss?o.q/o.poss*100:0}%"></i></div></td><td>${o.q}/${o.poss}</td>${pt.mg?"":`<td>${o.poss?Math.round(o.q/o.poss*100):0}%</td>`}`:""}${pt.mg?`<td style="white-space:nowrap">${o.avail?`${Math.round(o.min)}'<br><small class="hint">bench ${Math.round(o.avail-o.min)}'</small>`:"–"}</td>`:""}${useAt?`<td>${at.out[n]||0}/${at.sessions}</td>`:""}</tr>`}).join("")}</tbody></table></section>`}
function keeperStats(list){const out={};list.filter(result).forEach(m=>{const k=Object.entries(keepersOf(m));k.forEach(([n,c])=>{const o=out[n]=out[n]||{g:0,cs:0,saves:0,shared:0};o.g++;if(+c)o.cs++;if(k.length>1)o.shared++;else o.saves+=+m.saves||0})});return out}

// ---------- season review + club records ----------
function runs(list,ok){let best=0,cur=0,bs=null,cs=null,be=null;list.forEach(m=>{if(ok(result(m))){if(!cur)cs=m;cur++;if(cur>best){best=cur;bs=cs;be=m}}else cur=0});return {n:best,from:bs,to:be}}
function reviewNoScores(){const ps=playerStats(seasonMatches()),career=playerStats(matches),pt=ptStats(seasonMatches());
  const top=(o,k)=>Object.entries(o).filter(([,x])=>x[k]>0).sort((a,b)=>b[1][k]-a[1][k])[0];
  const tp=top(ps,"potm"),ma=top(ps,"apps"),ca=top(career,"apps");
  return `<div class="stack">
  <section class="card"><h2>${season} season review</h2>
    <div class="kv" style="margin-top:10px">
      <div><span>Games played</span><b>${seasonMatches().filter(counted).length}</b></div>
      <div><span>Most appearances</span><b>${ma?`${esc(ma[0])} (${ma[1].apps})`:"–"}</b></div>
      <div><span>Most ${esc(POTM)}</span><b>${tp?`${esc(tp[0])} (${tp[1].potm})`:"–"}</b></div>
      <div><span>Most appearances, all time</span><b>${ca?`${esc(ca[0])} (${ca[1].apps})`:"–"}</b></div>
    </div><p class="hint" style="margin-top:10px">Scores and scorers aren't shown publicly for this age group.</p></section>
  ${ptCard(pt)}
  <section class="card"><h3>Milestones</h3>${(ms=>ms.length?ms.map(msRow).join(""):`<p class="hint">None yet this season.</p>`)(milestones().filter(x=>seasonOf(x.date)===season))}</section>
  ${viewsCard()}${sponsorCard()}</div>`;
}
function reviewView(){if(noScores())return reviewNoScores();
  const list=seasonMatches().filter(result),t=teamStats(list),ps=playerStats(list),ks=keeperStats(list),pt=ptStats(seasonMatches());
  const big=list.slice().sort((a,b)=>(b.us-b.them)-(a.us-a.them)||b.us-a.us)[0];
  const most=list.slice().sort((a,b)=>b.us-a.us)[0];
  const unb=runs(list,r=>r!=="L"),win=runs(list,r=>r==="W"),cs=list.filter(m=>+m.them===0).length;
  const months={};seasonMatches().filter(result).forEach(m=>{const k=m.date.slice(0,7);months[k]=(months[k]||0)+(+m.us||0)});
  const mk=Object.keys(months).sort(),mx=Math.max(1,...Object.values(months));
  const top=(k)=>Object.entries(ps).filter(([,o])=>o[k]>0).sort((a,b)=>b[1][k]-a[1][k])[0];
  const nice=m=>m?`${m.us}–${m.them} v ${esc(m.opp)} <small>${esc(m.date)}</small>`:"–";
  // all-time
  const all=sortMatches(matches.filter(result));const career=playerStats(matches);
  let bestGame=null;matches.forEach(m=>Object.entries(played(m)).forEach(([n,g])=>{if(!bestGame||g>bestGame.g)bestGame={n,g,m}}));
  const bySeason={};matches.forEach(m=>{const s=seasonOf(m.date);Object.entries(played(m)).forEach(([n,g])=>{const k=s+"|"+n;bySeason[k]=(bySeason[k]||0)+(+g||0)})});
  const bestSeason=Object.entries(bySeason).sort((a,b)=>b[1]-a[1])[0];
  const allBig=all.slice().sort((a,b)=>(b.us-b.them)-(a.us-a.them))[0];const allUnb=runs(all,r=>r!=="L");
  const mostApps=Object.entries(career).sort((a,b)=>b[1].apps-a[1].apps)[0];
  return `<div class="stack">
  <section class="card"><h2>${season} season review</h2>
    <div class="kv" style="margin-top:10px">
      <div><span>Biggest win</span><b>${big&&big.us>big.them?nice(big):"–"}</b></div>
      <div><span>Most ${RUGBY?"points":"goals"} in a game</span><b>${most?nice(most):"–"}</b></div>
      <div><span>Longest unbeaten run</span><b>${unb.n} game${unb.n===1?"":"s"}</b>${unb.n?`<small>${esc(ukDate(unb.from.date))} to ${esc(ukDate(unb.to.date))}</small>`:""}</div>
      <div><span>Longest winning run</span><b>${win.n}</b></div>
      ${SP.keeper?`<div><span>Clean sheets</span><b>${cs}</b></div>`:""}
      <div><span>${RUGBY?"Points":"Goals"} per game</span><b>${t.P?(t.F/t.P).toFixed(1):"–"}</b></div>
      ${NOSC?"":`<div><span>Top ${RUGBY?"try ":""}scorer</span><b>${top("goals")?`${esc(top("goals")[0])} (${top("goals")[1].goals})`:"–"}</b></div>`}
      ${RUGBY?`<div><span>Most points</span><b>${top("pts")?`${esc(top("pts")[0])} (${top("pts")[1].pts})`:"–"}</b></div>`:""}
      ${SP.assists&&assistsTracked(season)?`<div><span>Most assists</span><b>${top("assists")?`${esc(top("assists")[0])} (${top("assists")[1].assists})`:"–"}</b></div>`:""}
      <div><span>Most player of the match</span><b>${top("potm")?`${esc(top("potm")[0])} (${top("potm")[1].potm})`:"–"}</b></div>
    </div></section>
  <section class="card"><h3>Form</h3><div class="form" style="flex-wrap:wrap">${list.map(m=>`<span class="chip ${result(m)}" title="${esc(m.opp)} ${m.us}-${m.them}">${result(m)}</span>`).join("")||`<span class="hint">No results yet.</span>`}</div></section>
  <section class="card"><h3>${RUGBY?"Points":"Goals"} scored by month</h3>${mk.length?`<div class="bars">${mk.map(k=>`<div><b>${months[k]}</b><i style="height:${months[k]/mx*100}%"></i>${MONTHS[+k.slice(5)-1]}</div>`).join("")}</div>`:`<p class="hint">No ${RUGBY?"points":"goals"} yet.</p>`}</section>
  ${ptCard(pt)}
  ${SP.keeper?`<section class="card"><h3>Goalkeepers</h3>${Object.keys(ks).length?`<table class="lb"><thead><tr><th>Keeper</th><th>Games in goal</th><th>Shared games</th><th>Clean sheets</th><th>Saves</th></tr></thead><tbody>${Object.entries(ks).sort((a,b)=>b[1].cs-a[1].cs||b[1].g-a[1].g).map(([n,o])=>`<tr><td>🧤 ${esc(n)}</td><td>${o.g}</td><td>${o.shared}</td><td><b>${o.cs}</b></td><td>${o.saves}</td></tr>`).join("")}</tbody></table><p class="hint" style="margin-top:6px">Saves only count games with one keeper.</p>`:`<p class="hint">Tap 🧤 next to a player on the match form (or in Live match) to start keeper stats.</p>`}</section>`:""}
  <section class="card"><h3>Milestones</h3>${(ms=>ms.length?ms.map(msRow).join(""):`<p class="hint">None yet this season.</p>`)(milestones().filter(x=>seasonOf(x.date)===season))}</section>
  <section class="card"><h2>All-time club records</h2><div class="kv" style="margin-top:10px">
      ${NOSC?"":`<div><span>Most ${SP.goals} in a game</span><b>${bestGame&&bestGame.g?`${esc(bestGame.n)} (${bestGame.g})`:"–"}</b>${bestGame&&bestGame.g?`<small>v ${esc(bestGame.m.opp)}, ${esc(bestGame.m.date)}</small>`:""}</div>
      <div><span>Most ${SP.goals} in a season</span><b>${bestSeason&&bestSeason[1]?`${esc(bestSeason[0].split("|")[1])} (${bestSeason[1]})`:"–"}</b>${bestSeason?`<small>${esc(bestSeason[0].split("|")[0])}</small>`:""}</div>`}
      <div><span>Biggest win</span><b>${allBig&&allBig.us>allBig.them?nice(allBig):"–"}</b></div>
      <div><span>Longest unbeaten run</span><b>${allUnb.n} games</b>${allUnb.n?`<small>${esc(ukDate(allUnb.from.date))} to ${esc(ukDate(allUnb.to.date))}</small>`:""}</div>
      <div><span>Most appearances</span><b>${mostApps&&mostApps[1].apps?`${esc(mostApps[0])} (${mostApps[1].apps})`:"–"}</b><small>Counts only games where appearances were recorded</small></div>
    </div>
    ${NOSC?"":`<h3 style="margin-top:14px">All-time top ${RUGBY?"try ":""}scorers</h3><table class="lb"><tbody>${Object.entries(career).filter(([,o])=>o.goals).sort((a,b)=>b[1].goals-a[1].goals).slice(0,10).map(([n,o],i)=>`<tr class="click" data-player="${esc(n)}"><td>${i+1}. ${esc(n)}</td><td><b>${o.goals}</b></td></tr>`).join("")}</tbody></table>`}</section>
  ${viewsCard()}${sponsorCard()}
  <section class="card edit-only"><h3>Backup</h3><p class="hint">Download everything (matches, players, tournaments, honours) to keep a copy. A copy is also saved automatically each month.</p><div class="btns" style="margin-top:8px"><button class="btn" id="bkJson">Download full backup</button><button class="btn ghost" id="bkCsv">Download results as a spreadsheet (CSV)</button></div></section>
  </div>`;
}
function dl(name,text,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}
function backupJson(){return JSON.stringify({exported:new Date().toISOString(),players,matches,tournaments,honours},null,1)}
function backupCsv(){const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;const rows=[["date","season","opponent","competition","tournament","stage","home/away","venue","kick-off","us","them","result","scorers","assists","player of the match","goalkeepers","saves","notes","match report","match preview"].concat(RUGBY?["kicks"]:[])];
  sortMatches(matches).forEach(m=>{const tn=tournaments.find(t=>t.id===m.tournament_id);rows.push([m.date,seasonOf(m.date),m.opp,m.comp,tn?tn.name:"",m.stage||"",m.ha,m.venue,m.ko,m.us,m.them,result(m)||"",Object.entries(played(m)).filter(([,g])=>g>0).map(([n,g])=>`${n} ${g}`).join("; "),Object.entries(assistsOf(m)).map(([n,a])=>`${n} ${a}`).join("; "),m.potm,Object.entries(keepersOf(m)).map(([n,c])=>n+(+c?" (clean sheet)":"")).join("; "),m.saves,m.notes,m.report||"",m.preview||""].concat(RUGBY?[kicksLine(m)]:[]))});
  return rows.map(r=>r.map(q).join(",")).join("\r\n")}

// ---------- live match (coach) + live timeline (everyone) ----------
// matches.live = {status:"pre"|"live"|"ht"|"ft", half, halfStart (ms), halfLen, form, slots:[gk,...4], squad, events:[...], mins:{name:minutes}}
// line-ups for each match format; TEAM.format picks one (5v5 for U7-U10, 7v7 U9-U10, 9v9 U11-U12, 11v11 U13+)
const FORMATS={
  "5v5":{"1-2-1":{label:["GK","DEF","LM","RM","FWD"],xy:[[50,88],[50,66],[24,44],[76,44],[50,20]]},"2-2":{label:["GK","LB","RB","LF","RF"],xy:[[50,88],[28,62],[72,62],[28,28],[72,28]]}},
  "7v7":{"2-3-1":{label:["GK","LB","RB","LM","CM","RM","FWD"],xy:[[50,90],[30,72],[70,72],[18,48],[50,50],[82,48],[50,22]]},"3-2-1":{label:["GK","LB","CB","RB","LM","RM","FWD"],xy:[[50,90],[20,70],[50,72],[80,70],[32,46],[68,46],[50,22]]},"2-1-2-1":{label:["GK","LB","RB","CM","LW","RW","FWD"],xy:[[50,90],[30,74],[70,74],[50,56],[20,40],[80,40],[50,20]]},"2-2-2":{label:["GK","LB","RB","LM","RM","LF","RF"],xy:[[50,90],[30,72],[70,72],[24,48],[76,48],[34,24],[66,24]]}},
  "9v9":{"3-3-2":{label:["GK","LB","CB","RB","LM","CM","RM","LF","RF"],xy:[[50,91],[20,74],[50,76],[80,74],[18,52],[50,54],[82,52],[34,26],[66,26]]},"3-4-1":{label:["GK","LB","CB","RB","LM","LCM","RCM","RM","FWD"],xy:[[50,91],[20,74],[50,76],[80,74],[14,50],[38,54],[62,54],[86,50],[50,22]]},"2-4-2":{label:["GK","LB","RB","LM","LCM","RCM","RM","LF","RF"],xy:[[50,91],[32,76],[68,76],[14,52],[38,56],[62,56],[86,52],[34,26],[66,26]]}},
  "11v11":{"4-4-2":{label:["GK","LB","LCB","RCB","RB","LM","LCM","RCM","RM","LF","RF"],xy:[[50,92],[14,74],[38,78],[62,78],[86,74],[14,50],[38,54],[62,54],[86,50],[36,24],[64,24]]},"4-3-3":{label:["GK","LB","LCB","RCB","RB","LCM","CM","RCM","LW","FWD","RW"],xy:[[50,92],[14,74],[38,78],[62,78],[86,74],[28,54],[50,56],[72,54],[18,28],[50,22],[82,28]]},"3-5-2":{label:["GK","LCB","CB","RCB","LWB","LCM","CM","RCM","RWB","LF","RF"],xy:[[50,92],[28,78],[50,80],[72,78],[10,52],[32,56],[50,58],[68,56],[90,52],[36,24],[64,24]]}}};
// rugby line-ups: union 15s and league 13s by shirt number (attacking up the page, forwards in front); other sizes in two lines
const RFORMATS={
  "rugby-union":{"15s":{"Positions":{label:["LHP","HK","THP","LK","LK","BF","OF","N8","SH","FH","LW","IC","OC","RW","FB"],fwd:8,
    xy:[[32,17],[50,17],[68,17],[37,30],[63,30],[20,38],[80,38],[50,42],[44,54],[28,62],[10,78],[52,66],[72,71],[90,78],[50,88]]}}},
  "rugby-league":{"13s":{"Positions":{label:["FB","RW","RC","LC","LW","SO","SH","P","HK","P","2R","2R","LF"],fwd:-6,
    xy:[[50,86],[90,68],[68,68],[32,68],[10,68],[62,53],[38,53],[32,18],[50,18],[68,18],[22,30],[78,30],[50,38]]}}}};
function rugbyForms(fmt){const n=+String(fmt||"").replace(/\D/g,"")||7,known=(RFORMATS[SP.key]||{})[fmt];if(known)return known;
  const f=Math.ceil(n/2),b=n-f,row=(k,y,o)=>Array.from({length:k},(_,i)=>[Math.round(10+(80*(i+.5))/k),y+(o&&i%2?4:0)]);
  return {"Two lines":{label:Array.from({length:n},(_,i)=>String(i+1)),xy:[...row(f,32),...row(b,64,1)]}}}
const FORMS=RUGBY?rugbyForms(TEAM.format||SP.formats[0]):FORMATS[TEAM.format]||FORMATS["5v5"],FORM0=Object.keys(FORMS)[0],SIDE=FORMS[FORM0].label.length;
// forwards and backs for the line-up alert: fwd = the first n spots are forwards, or -n = the last n are
function fwdBacks(form,line){const F=FORMS[form]||FORMS[FORM0],k=F.fwd;if(!k)return null;const fw=k>0?line.slice(0,k):line.slice(k),bk=k>0?line.slice(k):line.slice(0,k);return {fw:fw.filter(Boolean),bk:bk.filter(Boolean)}}
// ---------- coaches' own formations ----------
// public.formations (supabase/42_formations.sql): one row per formation, data = {label:[...], xy:[[x,y]...]} with the
// keeper first. Everyone can read them (parents' match pages draw the line-up in them); only coaches can write.
// They're added to FORMS after the built-in ones; only ones with the team's number of players are used.
// A game run live in one also carries its layout (live.fd), so it still draws right if the formation is deleted later.
let FM_ON=null,FM_CUSTOM=[],FE=null,fmDrag=null;
const FM_BUILT=new Set(Object.keys(FORMS)),FM_MAX=12;
function fmValid(d){return !!(d&&Array.isArray(d.label)&&Array.isArray(d.xy)&&d.label.length===SIDE&&d.xy.length===SIDE&&d.xy.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==="number"&&v>=0&&v<=100)))}
const fmLbl=s=>String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4);
const fmName=s=>String(s||"").replace(/[^A-Za-z0-9 +\-]/g,"").replace(/\s+/g," ").trim().slice(0,18);
function fmApply(rows){FM_CUSTOM.forEach(n=>{delete FORMS[n]});FM_CUSTOM=[];
  rows.forEach(r=>{const n=fmName(r.name);if(!n||n!==r.name||FM_BUILT.has(n)||!fmValid(r.data))return;FORMS[n]={label:r.data.label.map(l=>fmLbl(l)||"?"),xy:r.data.xy.map(p=>p.slice()),own:1};FM_CUSTOM.push(n)})}
async function loadFormations(){if(!sb)return;try{const {data,error}=await sb.from("formations").select("name,data").order("name");if(error){FM_ON=false;fmApply([]);return}FM_ON=true;fmApply(data||[])}catch(e){FM_ON=false}}
// the formation a line-up is drawn in: the named one, else the layout the game carried, else the team's usual one
function formOf(L){return FORMS[L&&L.form]||(L&&fmValid(L.fd)?L.fd:null)||FORMS[FORM0]}
// the formation buttons, plus "Make your own" for coaches (own=false hides it, e.g. mid-game)
function fmSeg(attr,cur,dis,own){const ks=Object.keys(FORMS),btn=own&&canWrite&&!dis;if(RUGBY&&ks.length<2&&!btn)return "";
  return `${ks.length>1||!RUGBY?`<div class="seg" role="group" aria-label="Formation">${ks.map(f=>`<button data-${attr}="${esc(f)}" aria-pressed="${cur===f}"${dis?" disabled":""}>${esc(f)}</button>`).join("")}</div>`:""}${btn?`<button class="mini" data-fmopen="1">✏️ Make your own</button>`:""}`}
// lines from the back, e.g. "2-2-2" (not counting the keeper), laid out evenly with position names
const FM_NAMES={D:{1:["CB"],2:["LB","RB"],3:["LB","CB","RB"],4:["LB","LCB","RCB","RB"],5:["LWB","LCB","CB","RCB","RWB"]},
  M:{1:["CM"],2:["LM","RM"],3:["LM","CM","RM"],4:["LM","LCM","RCM","RM"],5:["LM","LCM","CM","RCM","RM"]},
  A:{1:["AM"],2:["LAM","RAM"],3:["LW","AM","RW"]},F:{1:["FWD"],2:["LF","RF"],3:["LW","FWD","RW"]}};
const fmOut=()=>SIDE-(SP.keeper?1:0);
function fmRows(shape){return String(shape||"").split(/[^0-9]+/).filter(Boolean).map(Number)}
function fmLayout(shape){const rows=fmRows(shape),R=rows.length;if(!R||rows.some(n=>n<1||n>6)||rows.reduce((a,b)=>a+b,0)!==fmOut())return null;
  const label=SP.keeper?["GK"]:[],xy=SP.keeper?[[50,90]]:[],top=22,bot=SP.keeper?72:80;
  rows.forEach((n,r)=>{const y=R===1?50:Math.round(bot-(bot-top)*r/(R-1)),k=R===1?"M":r===0?"D":r===R-1?"F":R>3&&r===R-2?"A":"M",nm=FM_NAMES[k][n],gap=n>1?Math.min(36,76/(n-1)):0;
    for(let i=0;i<n;i++){xy.push([Math.round(50+(i-(n-1)/2)*gap),y]);label.push(RUGBY?String(label.length+1):nm?nm[i]:{D:"DEF",M:"MID",A:"MID",F:"FWD"}[k])}});
  return {label,xy}}
// "2-3-1" from a layout: outfield players grouped into lines by height on the pitch
function fmShapeOf(F){if(RUGBY)return "";const ys=[];F.xy.forEach(([,y],i)=>{if(i===0&&SP.keeper)return;const g=ys.find(o=>Math.abs(o.y-y)<=6);if(g)g.n++;else ys.push({y,n:1})});return ys.sort((a,b)=>b.y-a.y).map(o=>o.n).join("-")}
function fmNew(from){const F=FORMS[from]||FORMS[FORM0];
  return {orig:F.own?from:null,name:F.own?from:"",shape:fmShapeOf(F),label:F.label.slice(),xy:F.xy.map(p=>p.slice()),del:false}}
function fmPitch(F,edit){return `<div class="pitch${RUGBY?" rugby":""}${edit?" fm-ed":""}"${edit?` id="fmPitch"`:""}>${F.xy.map(([x,y],i)=>`<div class="spot${i===0&&SP.keeper?" gk":""}" data-fmi="${i}" style="left:${x}%;top:${y}%"><b>${i+1}</b><span>${esc(F.label[i]||"?")}</span></div>`).join("")}</div>`}
// the part of the editor that changes as the coach types the lines: the hint, the pitch and the position names
function fmLayHtml(){const lay=fmLayout(FE.shape),sum=fmRows(FE.shape).reduce((a,b)=>a+b,0);
  return `${RUGBY?`<p class="hint">Drag each player to where you want them, and type a short name for each position below.</p>`:`<p class="hint">Type how many players are in each line, starting from the back${SP.keeper?" and not counting the keeper":""}. They add up to ${fmOut()} for ${SIDE}-a-side. ${FE.shape&&!lay?`<b>${esc(FE.shape)} adds up to ${sum}, not ${fmOut()}.</b> `:""}Then drag anyone to fine-tune and change position names below.</p>`}
    ${fmPitch(FE,true)}
    <div class="grid2" style="grid-template-columns:repeat(auto-fill,minmax(90px,1fr))">${FE.label.map((l,i)=>`<label class="f">${i+1}${i===0&&SP.keeper?" (keeper)":""}<input type="text" data-fml="${i}" maxlength="4" style="text-transform:uppercase" value="${esc(l)}"></label>`).join("")}</div>`}
function fmView(){
  const own=FM_CUSTOM.slice(),back=FE&&FE.back||"tactics",side=`${SIDE}-a-side`,editing=FE&&FE.on;
  const off=FM_ON===false?`<div class="note"><b>Not switched on yet.</b> Your own formations need a small update to the team's database first. The built-in ones all work as normal.</div>`:"";
  const list=own.length?`<div class="stack" style="gap:8px">${own.map(n=>`<div class="btns" style="justify-content:space-between;align-items:center"><b>${esc(n)}</b>${editing?"":`<button class="mini" data-fmedit="${esc(n)}">Edit</button>`}</div>`).join("")}</div>`:`<p class="hint">You haven't made any yet.</p>`;
  const ed=editing?`<section class="card stack" style="gap:12px"><h3>${FE.orig?`Edit ${esc(FE.orig)}`:"New formation"}</h3>
    <div class="grid2"><label class="f">Name<input type="text" id="fmName" maxlength="18" value="${esc(FE.name)}" placeholder="${esc(FE.shape||"e.g. 2-2-2")}"></label>
    ${RUGBY?"":`<label class="f">Lines from the back<input type="text" id="fmShape" inputmode="numeric" value="${esc(FE.shape)}" placeholder="e.g. 2-2-2"></label>`}</div>
    <div id="fmLay" class="stack" style="gap:12px">${fmLayHtml()}</div>
    <div class="btns"><button class="btn gold" id="fmSave"${FM_ON===false?" disabled":""}>Save formation</button><button class="btn ghost" id="fmCancel">Cancel</button>${FE.orig?`<button class="btn ghost" id="fmDel">${FE.del?"Tap again to delete":"Delete"}</button>`:""}</div></section>`:"";
  return `<div class="stack">${off}<section class="card stack"><h2>Your own formations</h2>
    <p class="hint">Make formations of your own for ${side}. They sit next to the built-in ones in Live match and on the tactics board, and parents see them on the line-up.</p>
    ${list}<div class="btns">${editing?"":`<button class="btn gold" id="fmNewBtn"${own.length>=FM_MAX||FM_ON===false?" disabled":""}>+ New formation</button>`}<button class="btn ghost" data-view="${esc(back)}">Back</button></div>
    ${own.length>=FM_MAX?`<p class="hint">That's the most a team can keep (${FM_MAX}). Delete one to make another.</p>`:""}</section>${ed}</div>`}
async function fmSave(){const name=fmName(FE.name)||fmName(FE.shape);
  if(!name){toast("Give the formation a name.");return}
  if(FM_BUILT.has(name)){toast(`${name} is already a built-in formation. Pick it from the list, or give yours another name.`);return}
  if(name!==FE.orig&&FM_CUSTOM.includes(name)){toast(`You already have one called ${name}.`);return}
  const data={label:FE.label.map(l=>fmLbl(l)||"?"),xy:FE.xy.map(([x,y])=>[Math.round(x),Math.round(y)])};if(!fmValid(data)){toast("Something's not right with that layout. Try typing the lines again.");return}
  const b=$("#fmSave");if(b)b.disabled=true;
  try{const {error}=await sb.from("formations").upsert({name,data,updated:new Date().toISOString()},{onConflict:"name"});if(error)throw error;
    if(FE.orig&&FE.orig!==name)await sb.from("formations").delete().eq("name",FE.orig);
    await loadFormations();const back=FE.back,orig=FE.orig;FE={back};
    if(LV&&LV.status==="pre"&&!LV.locked&&(back==="live"||(orig&&LV.form===orig))){LV.form=name;liveSaveLocal()}
    toast(`Saved. ${name} is in the formation list now.`);if(back==="live"&&LV||back==="tactics")setView(back);else render()}
  catch(er){if(b)b.disabled=false;toast(/formations|schema cache|does not exist/i.test(er&&er.message||"")?"Your own formations aren't switched on for this team yet.":"Couldn't save. Check your connection and try again.")}}
document.addEventListener("click",async e=>{const t=e.target.closest&&e.target.closest("button");if(!t)return;
  if(t.dataset.fmopen){FE={back:view};setView("formation");return}
  if(view!=="formation")return;
  if(t.id==="fmNewBtn"){const back=FE&&FE.back;FE=Object.assign(fmNew(back==="live"&&LV?LV.form:FORM0),{back,on:true,orig:null,name:""});render();return}
  if(t.dataset.fmedit){FE=Object.assign(fmNew(t.dataset.fmedit),{back:FE&&FE.back,on:true});render();return}
  if(t.id==="fmCancel"){FE={back:FE&&FE.back};render();return}
  if(t.id==="fmSave"){fmSave();return}
  if(t.id==="fmDel"){if(!FE.del){FE.del=true;render();return}
    try{const {error}=await sb.from("formations").delete().eq("name",FE.orig);if(error)throw error;await loadFormations();toast(`${FE.orig} deleted.`);FE={back:FE.back};render()}catch(er){toast("Couldn't delete. Try again.")}return}
});
document.addEventListener("input",e=>{if(view!=="formation"||!FE||!FE.on)return;const t=e.target;
  if(t.id==="fmName"){FE.name=t.value;return}
  // typing the lines lays the players out again as soon as they add up (the box itself isn't redrawn, so typing carries on)
  if(t.id==="fmShape"){FE.shape=t.value.trim();const lay=fmLayout(FE.shape);if(lay){FE.label=lay.label;FE.xy=lay.xy}const w=$("#fmLay");if(w)w.innerHTML=fmLayHtml();return}
  if(t.dataset&&t.dataset.fml!=null){const i=+t.dataset.fml;FE.label[i]=fmLbl(t.value);const sp=document.querySelector(`#fmPitch [data-fmi="${i}"] span`);if(sp)sp.textContent=FE.label[i]||"?"}
});
document.addEventListener("pointerdown",e=>{if(view!=="formation"||!e.target.closest)return;const sp=e.target.closest("#fmPitch .spot");if(!sp)return;e.preventDefault();fmDrag={i:+sp.dataset.fmi,el:sp}});
document.addEventListener("pointermove",e=>{if(!fmDrag||view!=="formation")return;const pc=$("#fmPitch");if(!pc)return;const r=pc.getBoundingClientRect();
  const x=Math.round(Math.max(6,Math.min(94,(e.clientX-r.left)/r.width*100))),y=Math.round(Math.max(6,Math.min(94,(e.clientY-r.top)/r.height*100)));
  FE.xy[fmDrag.i]=[x,y];fmDrag.el.style.left=x+"%";fmDrag.el.style.top=y+"%"});
document.addEventListener("pointerup",()=>{fmDrag=null});document.addEventListener("pointercancel",()=>{fmDrag=null});
let LV=null,PRACTICE=null;// PRACTICE = a pretend fixture that only lives on this phone; nothing is saved or shown to parents
function liveKey(id){return SK+".live3."+id}
function todayLocal(){return new Date().toLocaleDateString("en-CA")}
function liveStart(id){const m=matches.find(x=>x.id===id);if(!m)return;let saved=null;try{saved=JSON.parse(localStorage.getItem(liveKey(id))||"null")}catch(e){}
  const out=Object.entries(avFor(m)).filter(([,v])=>v==="no").map(([n])=>n);
  const tsq=m.tournament_id?tSquad(tournaments.find(t=>t.id===m.tournament_id)):[];
  const sq=(m.squad&&m.squad.length)?m.squad.slice():tsq.length&&!Object.keys(played(m)).length?tsq.slice():Object.keys(played(m)).length?Object.keys(played(m)):players.filter(p=>inGames(p)&&!out.includes(p.name)).sort((a,b)=>(+a.num||99)-(+b.num||99)).map(p=>p.name);
  // another coach's phone may have started the game, or locked the line-up before kick-off
  const srv=m.live&&m.live.status&&(m.live.status!=="pre"||(m.live.events||[]).some(e=>e.k==="lu"))?m.live:null;
  // a game already finished on the server (by another phone, or fixed by hand) wins over this phone's copy
  LV=saved&&saved.v===3&&!(srv&&srv.status==="ft")?saved:srv?Object.assign({v:3,id,onSince:{},touched:{1:[],2:[]}},JSON.parse(JSON.stringify(srv))):{v:3,id,status:"pre",half:1,halfStart:null,...liveDefaults(m),form:FORM0,squad:sq,slots:sq.slice(0,SIDE).concat(Array(SIDE).fill("")).slice(0,SIDE),events:[],mins:{},onSince:{},touched:{1:[],2:[]}};
  if(!LV.squad||!LV.squad.length)LV.squad=sq;setView("live")}
// games played straight through with no half time (LV.noHt): halfLen is then the whole game. Tournament games start that way,
// and a tournament's later games copy whatever the coach chose for the last one run, so it only needs setting once
function liveDefaults(m){const len=+TEAM.halfLength||20;if(!m.tournament_id)return {halfLen:len,noHt:false};
  const prev=matches.filter(x=>x.id!==m.id&&x.tournament_id===m.tournament_id&&x.live&&x.live.status&&x.live.status!=="pre").sort((a,b)=>(+b.live.halfStart||0)-(+a.live.halfStart||0))[0];
  return prev?{halfLen:+prev.live.halfLen||len,noHt:!!prev.live.noHt}:{halfLen:len,noHt:true}}
// the whole game in minutes, and the minute half time falls at (-1 when there isn't one)
function gameLen(L){return (+L.halfLen||20)*(L.noHt?1:2)}
function htMin(L){return L.noHt?-1:+L.halfLen||20}
function liveSaveLocal(){try{localStorage.setItem(liveKey(LV.id),JSON.stringify(LV))}catch(e){}}
function livePublic(){return {locked:!!LV.locked,status:LV.status,half:LV.half,halfStart:LV.halfStart,halfLen:LV.halfLen,noHt:!!LV.noHt,form:LV.form,...(FORMS[LV.form]&&FORMS[LV.form].own?{fd:{label:FORMS[LV.form].label,xy:FORMS[LV.form].xy}}:{}),slots:LV.sin?LV.slots.map((n,i)=>n||(Object.entries(LV.sin).find(([,v])=>v.slot===i)||[""])[0]):LV.slots,squad:LV.squad,events:LV.events,mins:LV.mins}}
async function livePush(extra){const m=matches.find(x=>x.id===LV.id);if(!m)return;if(m.practice){m.live=livePublic();return}
  const body=Object.assign({played:m.played||{},assists:m.assists||{},us:m.us??0,them:m.them??0,keepers:m.keepers||{},live:livePublic(),check:""},RUGBY?{kicks:m.kicks||{}}:{},extra||{});
  const id=LV.id,last=(LV.events[LV.events.length-1]||{}).k;
  m.live=body.live;try{const r=await db.collection("matches").doc(id).update(body);if(r!=="queued"&&["ko","goal","them","sub","gk","ht","ft"].includes(last))alNotify(id)}catch(e){toast("Couldn't save that to the database. It's still on this phone.")}}
function minuteOf(L,at){if(!L||!L.halfStart)return "";const len=+L.halfLen||20;const el=Math.max(0,Math.floor(((at||Date.now())-L.halfStart)/60000))+1;
  if(L.status==="ht")return "HT";if(L.status==="ft")return "FT";
  const base=L.half===2?len:0;return el>len?`${base+len}+${el-len}'`:`${base+el}'`}
function onPitch(){return LV.slots.filter(Boolean)}
// current players who aren't in today's squad (a late arrival, or someone left off by mistake)
function notInSquad(){return players.filter(p=>inGames(p)&&!LV.squad.includes(p.name)).sort((a,b)=>(+a.num||99)-(+b.num||99)).map(p=>p.name)}
function lateAddHtml(){const r=notInSquad();return `${r.length?`<label class="f" style="max-width:320px">Late arrival: add to the squad<select id="lvAdd"><option value="">Choose…</option>${r.map(n=>`<option>${esc(n)}</option>`).join("")}</select></label>`:""}
  <div class="btns"><input type="text" id="lvNewName" placeholder="Not listed? First name" aria-label="Player not listed: first name" style="max-width:220px"><button class="btn ghost" id="lvNewAdd">Add to squad</button></div>`}
// a player who isn't on the site yet (or was marked as left) joins today's squad, and the Squad page, from the live match screen
async function liveNewPlayer(name){const m=matches.find(x=>x.id===LV.id);name=name.trim();if(!name){toast("Type a first name.");return}
  const p=players.find(p=>p.name.toLowerCase()===name.toLowerCase());if(p)name=p.name;
  if(!m.practice){try{if(p){if(!p.current){await db.collection("players").doc(p.id).update({current:true});p.current=true}}else{await db.collection("players").doc(slug(name)).set({name,num:null,current:true});if(!players.some(x=>x.name===name))players.push({id:slug(name),name,num:null,current:true})}}catch(e){toast(`Couldn't add ${name}. Try again.`);return}}
  if(!LV.squad.includes(name))LV.squad.push(name);liveSaveLocal();render();toast(`${name} added to the squad.`)}
function bench(){return LV.squad.filter(n=>!LV.slots.includes(n)&&!(LV.sin&&LV.sin[n]))}
// ---------- sub plan (coaches only: it stays on the coach's phone and never goes to parents) ----------
// LV.plan = {mode:"off"|"equal"|"manual", gk2: keeper for the second half, ch:[{m,on,off}] for manual, at: last change point dealt with, due:{m,chs}}
const PLAN_N={off:"Off",equal:"Equal minutes",fair:"Fair over the season",manual:"Choose my own"};
// "Fair over the season" (25 Nov 2026): like equal minutes, but a player who has had less of the game than the squad
// average so far this season is owed some minutes today (and one who's had more gives some back), up to a quarter of the game.
function fairOwed(sq,gl){const k=sq.join("|")+"|"+gl+"|"+(LV&&LV.id);if(fairOwed.k===k)return fairOwed.v;const pt=ptStats(seasonMatches().filter(m=>!LV||m.id!==LV.id)),sh={};
  sq.forEach(n=>{const o=pt.out&&pt.out[n];if(o&&o.avail>0)sh[n]=o.min/o.avail});const known=Object.values(sh),avg=known.length?known.reduce((a,x)=>a+x,0)/known.length:0,out={};
  sq.forEach(n=>{out[n]=n in sh?Math.max(-gl/4,Math.min(gl/4,(avg-sh[n])*gl)):0});fairOwed.k=k;fairOwed.v=out;return out}
// change points: each quarter of a half (the middle of a short half) plus half time; with no half time, each quarter of the game
function planPoints(len,noHt){if(noHt){const q=len>=12?[.25,.5,.75]:[.5];return [...new Set(q.map(f=>Math.round(len*f)))].filter(x=>x>0&&x<len)}const q=len>=12?[.25,.5,.75]:[.5],b=[];[0,len].forEach(h0=>{q.forEach(f=>b.push(h0+Math.round(len*f)));if(!h0)b.push(len)});return [...new Set(b)].filter(x=>x>0&&x<len*2).sort((a,c)=>a-c)}
function planOf(L){return L.plan||(L.plan={mode:"off",gk2:"",ch:[]})}
// the changes at minute b; xi is changed in place
function planStep(xi,mins,b,next,len,pl,sq){const out=[];
  if(pl.mode==="manual"){(pl.ch||[]).filter(c=>c.m===b).forEach(c=>{const i=xi.indexOf(c.off);if(i<0||xi.includes(c.on)||!sq.includes(c.on)){out.push({m:b,on:c.on,off:c.off,bad:1});return}xi[i]=c.on;out.push({m:b,on:c.on,off:c.off,i})});return out}
  if(SP.keeper&&b===len&&pl.gk2&&pl.gk2!==xi[0]&&sq.includes(pl.gk2)){const j=xi.indexOf(pl.gk2),old=xi[0];if(j>0){xi[j]=old;xi[0]=pl.gk2;out.push({m:b,on:pl.gk2,off:old,i:0,sw:1})}else{xi[0]=pl.gk2;out.push({m:b,on:pl.gk2,off:old,i:0})}}
  // at half time everyone has stopped anyway, so nobody gets a head start
  // players already on win ties, so changes only happen when someone is genuinely owed minutes;
  // the second-half keeper has a full half to come, so they take more of their rest in the first half
  const ow=pl.mode==="fair"?fairOwed(sq,LV&&LV.noHt?len:len*2):{},k0=SP.keeper?1:0,kp=SP.keeper?xi[0]:null,on=new Set(xi.slice(k0).filter(Boolean)),rest=len*(sq.length-xi.length)/sq.length,key=n=>(mins[n]||0)-(ow[n]||0)+(b<len&&n===pl.gk2?rest:0)-(on.has(n)&&b!==len?.5:0);
  const pool=sq.filter(n=>n!==kp).sort((a,c)=>key(a)-key(c)||on.has(c)-on.has(a)||sq.indexOf(a)-sq.indexOf(c));
  const keep=new Set(pool.slice(0,xi.length-k0)),incoming=pool.filter(n=>keep.has(n)&&!on.has(n));
  for(let i=k0;i<xi.length&&incoming.length;i++){if(xi[i]&&keep.has(xi[i]))continue;const n=incoming.shift();out.push({m:b,on:n,off:xi[i]||"",i});xi[i]=n}
  return out}
// play the plan through from the starting line-up to project everyone's minutes
function planSim(L){const len=+L.halfLen||20,end=gameLen(L),ht=htMin(L),pl=planOf(L),xi=L.slots.slice(),sq=L.squad.slice(),mins={},chs=[];sq.forEach(n=>mins[n]=0);
  const pts=[...planPoints(len,L.noHt),end];let t=0;
  pts.forEach((b,k)=>{xi.forEach(n=>{if(n in mins)mins[n]+=b-t});t=b;if(b>=end||pl.mode==="off")return;chs.push(...planStep(xi,mins,b,(pts[k+1]||end)-b,ht,pl,sq))});
  return {mins,chs,end,len,ht}}
function chLine(c){return !SP.keeper?(c.off?`${esc(c.on)} on for ${esc(c.off)}`:`${esc(c.on)} on`):c.sw?`${esc(c.on)} goes in goal, ${esc(c.off)} moves out`:c.i===0&&!c.bad?`${esc(c.on)} on in goal for ${esc(c.off)}`:c.off?`${esc(c.on)} on for ${esc(c.off)}`:`${esc(c.on)} on`}
// the game clock in whole minutes from kick-off (first half 0 to len, second half len to 2×len)
function gameMin(L){const len=+L.halfLen||20;if(L.status==="ht")return len;if(L.status!=="live"||!L.halfStart)return 0;const el=Math.floor((Date.now()-L.halfStart)/60000);return L.half===2?len+el:Math.min(el,len-1)}
// the next planned change once its minute arrives; worked out from the real minutes so far, so changes the coach made themselves are taken into account
function planDue(){const pl=LV&&LV.plan;if(!pl||pl.mode==="off"||!["live","ht"].includes(LV.status))return null;if(pl.due)return pl.due;
  const len=+LV.halfLen||20,end=gameLen(LV),now=Date.now(),gm=gameMin(LV),pts=planPoints(len,LV.noHt);
  const ready=pts.filter(b=>b>(pl.at||0)&&(LV.noHt?gm>=b:b===len?LV.status==="ht"||LV.half===2:b<len?gm>=b&&LV.half===1||LV.half===2:LV.half===2&&gm>=b));if(!ready.length)return null;
  const b=ready[ready.length-1],k=pts.indexOf(b),mins={};LV.squad.forEach(n=>mins[n]=(+LV.mins[n]||0)+(LV.onSince[n]?(now-LV.onSince[n])/60000:0));
  const chs=planStep(LV.slots.slice(),mins,b,(pts[k+1]||end)-b,htMin(LV),pl,LV.squad).filter(c=>!c.bad);
  if(!chs.length){pl.at=b;liveSaveLocal();return null}
  pl.due={m:b,chs};liveSaveLocal();try{navigator.vibrate&&navigator.vibrate([300,150,300])}catch(e){}return pl.due}
function planCard(){const pl=planOf(LV),full=onPitch().length===SIDE,extra=LV.squad.length>SIDE;
  const head=`<section class="card stack" id="planCard"><h3>Sub plan</h3><div class="seg" role="group" aria-label="Sub plan">${Object.keys(PLAN_N).map(k=>`<button data-lvplan="${k}" aria-pressed="${pl.mode===k}">${PLAN_N[k]}</button>`).join("")}</div>`;
  const what={off:"No planned subs. You make every change yourself during the game.",equal:LV.noHt?"Shares the minutes out as evenly as it can, changing at the quarter points of the game.":"Shares the minutes out as evenly as it can, changing at the quarter points of each half and at half time."+(SP.keeper?" The keeper stays in goal unless you pick a different one for the second half.":""),manual:"You choose each change: the minute, who comes on and who comes off.",fair:"Like equal minutes, but anyone who's had less of the game than the rest so far this season gets a bit more today, and anyone who's had more gives some back."+(SP.keeper&&!LV.noHt?" The keeper stays in goal unless you pick a different one for the second half.":"")}[pl.mode];
  if(pl.mode==="off")return `${head}<p class="hint">${what} Turn on a plan and this phone buzzes when each sub is due.</p></section>`;
  if(!extra)return `${head}<p class="hint">${what}</p><p class="hint">Everyone in the squad is starting, so there's nobody to bring on.</p></section>`;
  if(!full)return `${head}<p class="hint">${what}</p><p class="hint">Fill every position on the pitch above and the plan appears here.</p></section>`;
  const sim=planSim(LV),pts=planPoints(sim.len,LV.noHt),ms=LV.squad.map(n=>sim.mins[n]),lo=Math.min(...ms),hi=Math.max(...ms);
  const gk=(pl.mode==="equal"||pl.mode==="fair")&&SP.keeper&&!LV.noHt?`<label class="f" style="max-width:320px">Keeper for the second half<select id="lvGk2"><option value="">${esc(LV.slots[0])} stays in goal</option>${LV.squad.filter(n=>n!==LV.slots[0]).map(n=>`<option${n===pl.gk2?" selected":""}>${esc(n)}</option>`).join("")}</select></label>`:"";
  const add=pl.mode==="manual"?`<div class="btns"><select id="plM" aria-label="Minute">${pts.map(b=>`<option value="${b}">${b===sim.ht?"Half time":b+"'"}</option>`).join("")}</select><select id="plOn" aria-label="Coming on"><option value="">Coming on…</option>${LV.squad.map(n=>`<option>${esc(n)}</option>`).join("")}</select><select id="plOff" aria-label="Coming off"><option value="">Coming off…</option>${LV.squad.map(n=>`<option>${esc(n)}</option>`).join("")}</select><button class="btn ghost" id="lvPlanAdd">Add</button></div>
    <div class="btns"><button class="mini" id="lvPlanEq">Start from equal minutes</button></div>`:"";
  const list=sim.chs.length?`<ol class="tl">${sim.chs.map((c,k)=>`<li${c.bad?' class="bad"':""}><span class="mn">${c.m===sim.ht?"HT":c.m+"'"}</span><span class="ic">🔁</span><span>${chLine(c)}${c.bad?" <b>(won't work: check who's on at that point)</b>":""}${pl.mode==="manual"?` <button class="mini" data-lvplandel="${(pl.ch||[]).findIndex(x=>x.m===c.m&&x.on===c.on&&x.off===c.off)}" aria-label="Remove this change">✕</button>`:""}</span></li>`).join("")}</ol>`:`<p class="hint">No changes planned yet.</p>`;
  const proj=LV.squad.slice().sort((a,b)=>sim.mins[b]-sim.mins[a]).map(n=>`<tr><td>${esc(n)}</td><td style="width:50%"><div class="ptbar"><i style="width:${sim.mins[n]/sim.end*100}%"></i></div></td><td>${sim.mins[n]}'</td></tr>`).join("");
  return `${head}<p class="hint">${what} This phone buzzes when a change is due and you make it with one tap. Parents don't see the plan.</p>${gk}${add}
    <h3 style="margin-top:6px">Planned changes</h3>${list}
    <h3 style="margin-top:6px">Projected minutes</h3><table class="lb"><tbody>${proj}</tbody></table><p class="hint">Everyone plays between ${lo} and ${hi} of ${sim.end} minutes.</p></section>`}
// a gentle nudge before kick-off: who's had the least of the game so far this season (coaches only)
function fairNudge(){const list=seasonMatches().filter(m=>m.id!==LV.id),pt=ptStats(list),ps=playerStats(list),sq=LV.squad,rows=[];
  if(pt.mg){const by=sq.filter(n=>pt.out[n]&&pt.out[n].avail).sort((a,b)=>pt.out[a].min/pt.out[a].avail-pt.out[b].min/pt.out[b].avail);
    if(by.length>2){rows.push(["⏱",`Fewest minutes so far: ${by.slice(0,3).map(n=>`${esc(n)} (${Math.round(pt.out[n].min/pt.out[n].avail*100)}%)`).join(", ")}`]);
      const bn=sq.filter(n=>pt.out[n]&&pt.out[n].avail).sort((a,b)=>(pt.out[b].avail-pt.out[b].min)-(pt.out[a].avail-pt.out[a].min))[0];if(bn)rows.push(["🪑",`Most time on the bench: ${esc(bn)} (${Math.round(pt.out[bn].avail-pt.out[bn].min)} minutes)`])}}
  const ks=keeperStats(list),noGk=Object.keys(ks).length?sq.filter(n=>!ks[n]):[];
  const none=list.some(m=>m.potm)?sq.filter(n=>!(ps[n]&&ps[n].potm)):[];if(none.length)rows.push([POTM_IC,`Not been ${esc(POTM)} yet this season: ${none.map(esc).join(", ")}`]);
  if(SP.keeper&&noGk.length&&noGk.length<sq.length)rows.push(["🧤",`Not had a go in goal yet: ${noGk.map(esc).join(", ")}`]);
  return rows.length?`<section class="card"><h3>Fair play check</h3><div class="pvfacts">${rows.map(([i,v])=>`<div><span>${i}</span>${v}</div>`).join("")}</div><p class="hint">From this season's games. Only coaches see this.</p></section>`:""}
function planDueHtml(){const d=planDue();if(!d)return "";
  return `<div class="note plandue"><b>🔁 ${d.m===htMin(LV)?"Half-time changes":`Subs due (${d.m}')`}</b><ul>${d.chs.map(c=>`<li>${chLine(c)}</li>`).join("")}</ul><div class="btns"><button class="btn gold" id="lvPlanGo">Make ${d.chs.length>1?"these changes":"this change"}</button><button class="btn ghost" id="lvPlanSkip">Skip</button></div></div>`}
function clockOn(n,now){LV.onSince[n]=now;const t=LV.touched[LV.half]=LV.touched[LV.half]||[];if(!t.includes(n))t.push(n)}
function clockOff(n,now){if(LV.onSince[n]){LV.mins[n]=Math.round(((LV.mins[n]||0)+(now-LV.onSince[n])/60000)*10)/10;delete LV.onSince[n]}}
function addEv(e){const m=matches.find(x=>x.id===LV.id);e.m=minuteOf(LV);e.h=LV.half;e.s=`${m.us??0}–${m.them??0}`;e.at=Date.now();LV.events.push(e)}
function pitchHtml(L,editable){const F=formOf(L);
  return `<div class="pitch${RUGBY?" rugby":""}">${F.xy.map(([x,y],i)=>{const n=L.slots[i]||"";
    return `<div class="spot${i===0&&SP.keeper?" gk":""}" style="left:${x}%;top:${y}%">${editable?`<select data-slot="${i}" aria-label="${esc(F.label[i])}"><option value="">${esc(F.label[i])}</option>${L.squad.map(p=>`<option${p===n?" selected":""}>${esc(p)}</option>`).join("")}</select>`:`<b>${esc(numOf(n)||"")}</b><span>${esc(n||F.label[i])}</span>`}</div>`}).join("")}</div>`}
function commentary(e,m){const opp=esc(m.opp||"the opposition");if(RUGBY){const r=rugbyCommentary(e,opp);if(r!=null)return r}
  switch(e.k){case "lu":return `<b>${e.re?"Line-up change":"Line-up confirmed"}</b> (${esc(e.form)}): ${esc(e.line[0])} in goal, ${e.line.slice(1).map(esc).join(", ")}.${e.bench&&e.bench.length?` Subs: ${e.bench.map(esc).join(", ")}.`:""}`;
    case "ko":return `<b>Kick-off!</b> ${esc(TEAM.name)} line up in a ${esc(e.form)}: ${e.line.map(esc).join(", ")}.`;
    case "goal":return e.n?`<b>GOAL!</b> ${esc(e.n)} scores for ${esc(TEAM.name)}${e.a?`, set up by ${esc(e.a)}`:""}. ${e.s}`:`<b>GOAL!</b> ${esc(TEAM.name)} score${e.a?`, set up by ${esc(e.a)}`:""}. ${e.s}`;
    case "them":return `Goal for ${opp}. ${e.s}`;
    case "sub":return `Substitution: <b>${esc(e.on)}</b> comes on for ${esc(e.off)}.`;
    case "gk":return `${esc(e.n)} goes in goal.`;
    case "form":return `${esc(TEAM.name)} switch to a ${esc(e.form)}.`;
    case "ht":return e.s?`<b>Half time:</b> ${e.s}.`:`<b>Half time.</b>`;
    case "2h":return `The second half is under way.`;
    case "ft":return `<b>Full time!</b> ${esc(TEAM.name)} ${e.s||"v"} ${opp}.`;
    case "act":case "opp":return lmText(e,m);}return ""}
const EVI={lu:"📋",ko:"🟢",goal:"⚽",them:"🥅",sub:"🔁",gk:"🧤",form:"📋",ht:"⏸",["2h"]:"▶️",ft:"🏁"};
// rugby: the score events say what kind of score it was (e.t) and how many points (e.p)
const RSCORE={try:"Try",con:"Conversion",pen:"Penalty goal",drop:"Drop goal",pt:"Penalty try"};
function rugbyCommentary(e,opp){const L=x=>x.map(esc).join(", ");if(e.k==="act"||e.k==="opp")return null;
  if(e.k==="lu"){const fb=fwdBacks(e.form,e.line),h=`<b>${e.re?"Line-up change":"Line-up confirmed"}</b> (${esc(e.form)}): `;
    return h+(fb?`Forwards: ${L(fb.fw)}. Backs: ${L(fb.bk)}.`:`${L(e.line.filter(Boolean))}.`)+(e.bench&&e.bench.length?` Replacements: ${L(e.bench)}.`:"")}
  if(e.k==="goal")return e.t==="pt"?`<b>Penalty try</b> to ${esc(TEAM.name)}. ${e.s}`:e.t==="con"?`Conversion by ${esc(e.n)}. ${e.s}`:e.t==="pen"?`Penalty goal by ${esc(e.n)}. ${e.s}`:e.t==="drop"?`<b>Drop goal</b> by ${esc(e.n)}! ${e.s}`:`<b>TRY!</b> ${e.n?esc(e.n)+" scores for":"for"} ${esc(TEAM.name)}. ${e.s}`;
  if(e.k==="them")return `${RSCORE[e.t]||"Score"} for ${opp}. ${e.s}`;
  if(e.k==="sub")return `Replacement: <b>${esc(e.on)}</b> comes on for ${esc(e.off)}.`;
  return null}
const evIcon=e=>e.k==="act"||e.k==="opp"?lmIcon(e):RUGBY&&e.k==="goal"?(e.t==="try"||e.t==="pt"||!e.t?"🏉":"🎯"):RUGBY&&e.k==="them"?"🔻":EVI[e.k]||"";
function timelineHtml(L,m,asc){const ev=(L&&L.events||[]).slice();if(!asc)ev.reverse();
  return ev.length?`<ol class="tl">${ev.map(e=>`<li class="${e.k}"><span class="mn">${esc(e.k==="ht"?"HT":e.k==="ft"?"FT":e.m||"")}</span><span class="ic">${evIcon(e)}</span><span>${commentary(e,m)}</span></li>`).join("")}</ol>`:`<p class="hint">Nothing yet. Updates appear here as they happen.</p>`}
function liveBoard(m,L){const st=L&&L.status;const lab=st==="live"?`<span class="lv">LIVE</span> ${minuteOf(L)}`:st==="ht"?"Half time":st==="ft"?"Full time":"Not started";
  const ev=(L&&L.events)||[];const by={};ev.filter(e=>e.k==="goal"&&e.n&&(!RUGBY||e.t==="try")).forEach(e=>{(by[e.n]=by[e.n]||[]).push(e.m)});
  const ours=Object.entries(by).map(([n,ms])=>`${esc(n)} ${ms.map(esc).join(", ")}`);const theirs=ev.filter(e=>e.k==="them"&&(!RUGBY||e.t==="try")).map(e=>esc(e.m));
  const kicks=RUGBY?(kk=>{ev.filter(e=>e.k==="goal"&&e.n&&KICK[e.t]).forEach(e=>{const o=kk[e.n]=kk[e.n]||{};o[e.t]=(o[e.t]||0)+1});return Object.entries(kk).map(([n,k])=>`<span>🎯 ${esc(n)} (${kickText(k)})</span>`)})({}):[];
  const sc=ours.length||theirs.length||kicks.length?`<div class="scorers"><div>${ours.map(x=>`<span>${SP.ball} ${x}</span>`).join("")}${kicks.join("")}</div><div>${theirs.length?`<span>${SP.ball} ${theirs.join(", ")}</span>`:""}</div></div>`:"";
  return `<div class="board"><div class="tm"><img src="${CREST}" alt="">${esc(TEAM.name)}</div><div class="sc">${m.hidden?"v":`${m.us??0} – ${m.them??0}`}<small>${lab}</small></div><div class="tm">${badge(m.opp)}${esc(m.opp)}</div>${sc}</div>`}
// ---------- rugby live match: kicks, the opposition's scores and the sin bin ----------
// LV.ask = a try scorer waiting for the conversion; LV.askThem = picking what the opposition scored;
// LV.askKick = "pen" or "drop" waiting for the kicker; LV.sin = {name: {until, slot}} (coach's phone only: parents never see a sin bin)
const SIN_MINS=+TEAM.sinBinMins||SP.sinBin||10;
function rugbyLiveExtras(m){const sin=Object.entries(LV.sin||{});
  const kicks=[KINDS.includes("pen")?`<button class="btn ghost" data-lvkick="pen">🎯 Penalty goal (${SP.pts.pen})</button>`:"",KINDS.includes("drop")?`<button class="btn ghost" data-lvkick="drop">🎯 Drop goal (${SP.pts.drop})</button>`:"",KINDS.includes("pen")?`<button class="btn ghost" id="lvPt">Penalty try (${SP.pts.pt}${SP.ptConv?" + conversion":""})</button>`:""].join("");
  return `${kicks?`<div class="btns">${kicks}</div>`:""}${sin.length?`<div class="note"><b>🟨 Sin bin</b>${sin.map(([n,v])=>`<div class="row" style="gap:8px;margin-top:6px"><span>${esc(n)}: back at ${esc(minuteOf(LV,v.until)||`${SIN_MINS} minutes`)}${Date.now()>=v.until?" <b>(time's up)</b>":""}</span><button class="mini" data-lvsinback="${esc(n)}">Back on</button></div>`).join("")}<p class="hint" style="margin:6px 0 0">Only this phone sees the sin bin. The team plays a player short until you tap Back on.</p></div>`:""}`}
function rugbyAsk(m,on){
  if(LV.ask)return `<div class="ask"><b>Conversion for ${esc(LV.ask)}'s try?</b><div class="chips">${on.map(n=>`<button data-lvcon="${esc(n)}">✅ ${esc(n)} kicked it</button>`).join("")}<button data-lvcon="">Missed or not taken</button></div></div>`;
  if(LV.askKick)return `<div class="ask"><b>Who kicked the ${LV.askKick==="pen"?"penalty goal":"drop goal"}?</b><div class="chips">${on.map(n=>`<button data-lvkicker="${esc(n)}">${esc(n)}</button>`).join("")}<button data-lvkicker="" data-cancel="1">Cancel</button></div></div>`;
  if(LV.askThem)return `<div class="ask"><b>What did ${esc(m.opp)} score?</b><div class="chips">${["try",...KINDS,...(KINDS.includes("pen")?["pt"]:[])].map(t=>`<button data-lvthem="${t}">${RSCORE[t]} (${SP.pts[t]})</button>`).join("")}<button data-lvthem="">Cancel</button></div></div>`;
  return ""}
// a score for us: a try (n = the scorer), a kick (n = the kicker) or a penalty try (no name)
async function rugbyScore(t,n){const m=matches.find(x=>x.id===LV.id),p=SP.pts[t]||0,body={};
  if(t==="try"&&n){const pl=Object.assign({},m.played||{});pl[n]=(pl[n]||0)+1;m.played=body.played=pl}
  if(KICK[t]&&n){const k=JSON.parse(JSON.stringify(m.kicks||{}));const o=k[n]=k[n]||{};o[t]=(o[t]||0)+1;m.kicks=body.kicks=k}
  m.us=body.us=(+m.us||0)+p;addEv(Object.assign({k:"goal",t,p,na:1},n?{n}:{}));
  LV.ask=(t==="try"||t==="pt"&&SP.ptConv)&&KINDS.includes("con")?(n||TEAM.name):null;LV.askKick=null;liveSaveLocal();render();
  if(t!=="con")goalFlash(n,`${TEAM.shortName||TEAM.name} ${m.us}-${+m.them||0} ${m.opp}`,t);await livePush(body)}
function liveView(){
  const m=LV&&matches.find(x=>x.id===LV.id);if(!m)return `<div class="card empty">Pick a fixture and tap ▶ Live match.</div>`;
  const pr=m.practice?`<div class="note"><b>Practice match.</b> Try anything: nothing is saved and parents can't see it. Tap "Practice live match" on Fixtures to start again.</div>`:"";
  if(LV.status==="pre")return `<div class="live">${pr}${liveBoard(m,LV)}
    <section class="card stack"><h3>Starting line-up</h3>
    <div class="btns">${(h=>h?`<span class="hint">Formation</span>${h}`:"")(fmSeg("lvform",LV.form,LV.locked,true))}
      <span class="hint">Half time</span><div class="seg" role="group" aria-label="Half time"><button data-lvnoht="0" aria-pressed="${!LV.noHt}">Yes</button><button data-lvnoht="1" aria-pressed="${!!LV.noHt}">No, straight through</button></div>
      <label class="f" style="flex-direction:row;align-items:center;gap:8px">${LV.noHt?"Minutes in the game":"Minutes each half"}<input type="number" id="lvLen" min="5" max="${LV.noHt?90:45}" value="${LV.halfLen}" style="width:70px"></label></div>
    ${LV.noHt?`<p class="hint">Played straight through: just kick-off and full time, and minutes count as one ${LV.halfLen}-minute game.</p>`:""}
    ${pitchHtml(LV,!LV.locked)}
    <p class="hint">Subs: ${bench().map(esc).join(", ")||"none"}. ${LV.locked?`🔒 Line-up locked${m.practice?"":" and sent to parents"}. Unlock it to make a change; locking it again tells parents what changed.`:`Pick a player for each position.${SP.keeper?" The keeper is the GK spot.":""} Lock the line-up when it's final${m.practice?"":" and parents with alerts on get \"Line-up confirmed\""}.`}</p>
    ${lateAddHtml()}
    <div class="btns">${LV.locked?`<button class="btn gold bigbtn" id="lvKo">Kick off</button><button class="btn ghost" id="lvUnlock">🔓 Unlock line-up</button>`:`<button class="btn gold bigbtn" id="lvLock"${onPitch().length<SIDE?" disabled":""}>🔒 Lock line-up</button><button class="btn ghost" id="lvKo"${onPitch().length<5?" disabled":""}>Kick off</button>`}${m.practice?"":`<button class="btn ghost" data-tbmatch="${esc(m.id)}">📋 Tactics board</button>`}<button class="btn ghost" data-view="fixtures">Back</button></div></section>${planCard()}${fairNudge()}</div>`;
  const pl=played(m),as=assistsOf(m),on=onPitch(),F=formOf(LV);
  return `<div class="live">${pr}${liveBoard(m,LV)}${planDueHtml()}
  <div class="btns">${LV.status==="live"&&LV.half===1&&!LV.noHt?`<button class="btn" id="lvHt">Half time</button>`:""}${LV.status==="ht"?`<button class="btn gold" id="lv2h">Start 2nd half</button>`:""}
    ${NOSC?`<button class="btn gold" id="lvUs">${SP.ball} We scored</button>`:`<button class="btn ghost" id="lvOther">${RUGBY?"🏉 Try by someone else":"⚽ Someone else scored"}</button>`}<button class="btn ghost" id="lvThem">+ ${esc(m.opp.split(" ")[0])} scored</button><button class="btn ghost" data-lvact="__opp">➕ ${esc(m.opp.split(" ")[0])} moment</button><button class="btn ghost" id="lvUndo">Undo last</button>
    ${fmSeg("lvform",LV.form,false,false)}</div>${RUGBY?rugbyLiveExtras(m):""}
  ${pitchHtml(LV,false)}
  <div class="lp">${LV.slots.map((n,i)=>n?`<div class="pl on"><div class="nm"><span>${esc(n)}</span><span class="tag">${esc(F.label[i])}</span></div>
    <div class="acts">${NOSC?"":`<button class="goal" data-lvgoal="${esc(n)}">${RUGBY?`🏉 Try ${pl[n]||0}`:`⚽ ${pl[n]||0}`}</button>`}<button data-lvsub="${i}">🔁 Sub</button><button data-lvact="${esc(n)}" aria-label="Something ${esc(n)} did">➕</button>${RUGBY?`<button data-lvsin="${i}" aria-label="Sin bin ${esc(n)}">🟨</button>`:""}</div></div>`:"").join("")}</div>
  <p class="hint"><b>Subs bench:</b> ${bench().map(esc).join(", ")||"none"}. Rolling subs: tap 🔁 on the player coming off.</p>
  ${lateAddHtml()}
  <div class="btns">${(LV.half===2||LV.noHt)&&LV.status==="live"?`<button class="btn gold bigbtn" id="lvDone">Full time: save and finish</button>`:""}<button class="btn ghost" data-tl="${esc(m.id)}">Parents' view</button><button class="btn ghost" data-view="fixtures">${m.practice?"End practice":"Leave (keeps going)"}</button></div>
  <section class="card"><h3>Timeline</h3>${timelineHtml(LV,m)}</section>
  ${lmAsk(m)}${RUGBY?rugbyAsk(m,on):LV.ask?`<div class="ask"><b>Who assisted ${esc(LV.ask)}'s goal?</b><div class="chips">${on.filter(n=>n!==LV.ask).map(n=>`<button data-lvasg="${esc(n)}">${esc(n)}</button>`).join("")}<button data-lvasg="">No assist</button></div></div>`:""}
  ${LV.askOther?`<div class="ask"><b>Who scored${RUGBY?" the try":""}?</b><div class="chips">${bench().map(n=>`<button data-lvother="${esc(n)}">${esc(n)}</button>`).join("")}${notInSquad().map(n=>`<button data-lvother="${esc(n)}">${esc(n)} (not in squad)</button>`).join("")}<button data-lvother="">Cancel</button></div><p class="hint" style="margin:6px 0 0">Players on the pitch have their own ${RUGBY?"🏉":"⚽"} button. Anyone not in the squad is added to it. Not listed at all? Type their name under "Not listed?" below, then come back here.</p></div>`:""}
  ${LV.subSlot!=null?`<div class="ask"><b>Who's coming on for ${esc(LV.slots[LV.subSlot])}?</b><div class="chips">${bench().map(n=>`<button data-lvon="${esc(n)}">${esc(n)}</button>`).join("")}${notInSquad().map(n=>`<button data-lvon="${esc(n)}">${esc(n)} (not in squad)</button>`).join("")}</div>
    <b style="display:block;margin-top:10px">Or swap positions with</b><div class="chips">${on.filter(n=>n!==LV.slots[LV.subSlot]).map(n=>`<button data-lvswap="${esc(n)}">${esc(n)} (${F.label[LV.slots.indexOf(n)]})</button>`).join("")}<button data-lvcancel="1">Cancel</button></div></div>`:""}
  </div>`;
}
function tlView(){const m=matches.find(x=>x.id===tlMatch);if(!m)return `<div class="card empty">Match not found.</div>`;return `<div class="live">${tlBody(m)}</div>`}
// ---------- tactics board (coaches only: boards stay on the coach's phone; a coach can share a picture of one) ----------
// Pitch units: 100 wide by 150 long, our goal at the bottom. A board = {mid, title, form, kit, opp:colour, oppOn, ball, us:[{n,x,y,gk}], them:[{x,y}], arrows:[{t,x1,y1,x2,y2}], at}
// Kept in localStorage SK+".tactics" = {cur: board key, boards:{key: board}, saved:[{name, board}]}
const TB_OPP=[["#E53935","#FFFFFF","Red"],["#FFFFFF","#111111","White"],["#111111","#FFFFFF","Black"],["#1E5BD8","#FFFFFF","Blue"],["#FF8F1F","#111111","Orange"],["#7B2CBF","#FFFFFF","Purple"]];
const TB_ARROW=RUGBY?{run:["Run","#FFD200",""],pass:["Pass","#FFFFFF","2.2 1.6"],kick:["Kick","#FFFFFF",".4 1.6"]}:{run:["Run","#FFD200",""],pass:["Pass","#FFFFFF","2.2 1.6"],drib:["Dribble","#FFFFFF",""]};
// a classic black-and-white football: a black pentagon in the middle with seams out to five more, cut off by the edge of the ball
const TB_BALL=(()=>{const R=3,P=(cx,cy,r,a0)=>Array.from({length:5},(_,k)=>{const a=(a0+72*k)*Math.PI/180;return [cx+r*Math.cos(a),cy+r*Math.sin(a)]}),f=v=>v.toFixed(2),pg=pts=>`M${pts.map(p=>f(p[0])+" "+f(p[1])).join("L")}Z`;
  const mid=P(0,0,1.1,-90),outer=mid.map((_,k)=>{const a=-90+72*k,r=a*Math.PI/180;return P(3.1*Math.cos(r),3.1*Math.sin(r),1.1,a+180)});
  const seams=mid.map((p,k)=>`M${f(p[0])} ${f(p[1])}L${f(outer[k][0][0])} ${f(outer[k][0][1])}`).join("");
  return `<circle r="${R}" fill="#fff"/><g clip-path="url(#tbBallClip)"><path d="${pg(mid)}${outer.map(pg).join("")}" fill="#111"/><path d="${seams}" stroke="#111" stroke-width=".18" fill="none"/></g><circle r="${R}" fill="none" stroke="#111" stroke-width=".3"/>`})();
// a rugby ball: a white oval with a seam and stitches
const TB_OVAL=`<g transform="rotate(-35)"><ellipse rx="4.2" ry="2.6" fill="#fff" stroke="#111" stroke-width=".3"/><path d="M-2.6 0H2.6" stroke="#111" stroke-width=".25"/>${[-1.6,-.5,.6,1.7].map(x=>`<path d="M${x} -.5V.5" stroke="#111" stroke-width=".2"/>`).join("")}</g>`;
let TBS=null,tbMode="move",tbSel=null,tbUndo=[];
// Steps: a set play as 2 to 8 moments (board.frames, board.step = the one showing). Moving things changes the step that's
// showing; Play slides everyone from one step to the next so the team can see the move happen. Kept on the phone like boards.
let tbPlaying=false;
const tbSnap=b=>({us:b.us.map(p=>({x:p.x,y:p.y})),them:b.them.map(p=>({x:p.x,y:p.y})),ball:b.ball?{x:b.ball.x,y:b.ball.y}:null,arrows:JSON.parse(JSON.stringify(b.arrows||[]))});
function tbApply(b,f){b.us.forEach((p,i)=>{const q=f.us[i];if(q){p.x=q.x;p.y=q.y}});b.them=f.them.map(p=>({x:p.x,y:p.y}));b.ball=f.ball?{x:f.ball.x,y:f.ball.y}:null;b.arrows=JSON.parse(JSON.stringify(f.arrows||[]))}
const tbWait=ms=>new Promise(r=>setTimeout(r,ms));
function tbSteps(b,fs){const f=b.frames||[],chips=f.map((x,i)=>`<button data-tbstep="${i}" aria-pressed="${b.step===i}">${i+1}</button>`).join("");
  if(fs)return f.length>1?`<button id="tbPlay">${tbPlaying?"■ Stop":"▶ Play"}</button>${chips}`:"";
  return `<div class="tbsteps"><b>🎬 Steps</b>${f.length?`<div class="seg" role="group" aria-label="Steps">${chips}</div>`:""}<button class="mini" id="tbStepAdd"${f.length>=8||tbPlaying?" disabled":""}>＋ ${f.length?"Next step":"Start steps"}</button>${f.length>1?`<button class="mini tbplay" id="tbPlay">${tbPlaying?"■ Stop":"▶ Play"}</button>`:""}${f.length&&!tbPlaying?`<button class="mini" id="tbStepDel">Delete step ${b.step+1}</button>`:""}</div>
  <p class="hint" style="margin:0">${f.length?`Showing step ${b.step+1} of ${f.length}. Moving things changes this step. Tap <b>Next step</b>, then move ${esc(PL)} to where they go next. <b>Play</b> shows the move happening.`:`Show a set play moving: set up the start, tap <b>Start steps</b>, then move ${esc(PL)} and the ball for each next moment, up to 8 steps. Good for ${RUGBY?"lineouts, scrums and restarts":"corners, free kicks and kick-offs"}.`}</p>`}
async function tbPlayRun(){const b=TB();if(!b||!b.frames||b.frames.length<2)return;tbPlaying=true;tbSel=null;tbMode="move";
  b.step=0;tbApply(b,b.frames[0]);render();await tbWait(800);
  for(let i=1;i<b.frames.length&&tbPlaying&&view==="tactics";i++){const A=b.frames[i-1],B=b.frames[i],ar=$("#tbArrows");if(ar)ar.style.opacity="0";
    const at=(F,k)=>k==="ball"?F.ball:k[0]==="u"?F.us[+k.slice(1)]:F.them[+k.slice(1)];
    const els=[...document.querySelectorAll("#tbPitch [data-tbtok]")].map(el=>({el,a:at(A,el.dataset.tbtok),b:at(B,el.dataset.tbtok)})).filter(o=>o.a&&o.b);
    const t0=performance.now(),D=1200;
    await new Promise(ok=>{const f=now=>{if(!tbPlaying||view!=="tactics"){ok();return}const t=Math.min(1,(now-t0)/D),e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
      els.forEach(o=>o.el.setAttribute("transform",`translate(${(o.a.x+(o.b.x-o.a.x)*e).toFixed(2)} ${(o.a.y+(o.b.y-o.a.y)*e).toFixed(2)})`));if(t<1)requestAnimationFrame(f);else ok()};requestAnimationFrame(f)});
    if(!tbPlaying||view!=="tactics")break;b.step=i;tbApply(b,B);render();await tbWait(1000)}
  tbPlaying=false;tbSave();if(view==="tactics")render()}
function tbStore(){if(TBS)return TBS;try{TBS=JSON.parse(localStorage.getItem(SK+".tactics")||"null")}catch(e){}if(!TBS||!TBS.boards)TBS={cur:"",boards:{},saved:[]};return TBS}
function tbSave(){const s=tbStore(),ks=Object.keys(s.boards).sort((a,b)=>(s.boards[b].at||0)-(s.boards[a].at||0));ks.slice(12).forEach(k=>{if(k!==s.cur)delete s.boards[k]});
  try{localStorage.setItem(SK+".tactics",JSON.stringify(s))}catch(e){toast("This phone's storage is full, so the board wasn't kept.")}}
function TB(){const s=tbStore();return s.boards[s.cur]}
function tbKits(){const k=TEAM.kits||{},ks=Object.keys(k);return ks.length?ks.map(id=>[id,k[id].body,k[id].ink||"#fff",k[id].label||id]):[["club",(TEAM.colours||{}).club||"#2235E8",(TEAM.colours||{}).clubInk||"#fff","Club"]]}
function tbKit(b){return tbKits().find(k=>k[0]===b.kit)||tbKits()[0]}
function tbOppCol(b){return TB_OPP.find(c=>c[0]===b.opp)||TB_OPP[0]}
// a formation laid out for a full pitch: ours in the bottom half, theirs mirrored in the top half
function tbShape(form){const F=FORMS[form]||FORMS[FORM0];return F.xy.map(([x,y],i)=>({x,y:Math.round((75+y*.75)*10)/10,gk:i===0&&SP.keeper}))}
function tbThem(n){return tbShape(FORM0).slice(0,n).map(p=>({x:100-p.x,y:Math.round((150-p.y)*10)/10}))}
function tbNew(mid){const m=mid&&matches.find(x=>x.id===mid),L=m&&m.live,cur=players.filter(inGames).sort((a,b)=>(+a.num||99)-(+b.num||99)).map(p=>p.name);
  const squad=m&&m.squad&&m.squad.length?m.squad.slice():cur,form=L&&L.form&&FORMS[L.form]?L.form:FORM0;
  const names=L&&L.slots&&L.slots.filter(Boolean).length?L.slots.slice():squad.slice(0,SIDE);
  return {mid:mid||"",title:m?`v ${m.opp}`:"",form,kit:tbKits()[0][0],opp:TB_OPP[0][0],oppOn:true,ball:{x:50,y:75},
    us:tbShape(form).map((p,i)=>Object.assign(p,{n:names[i]||""})),them:tbThem(SIDE),arrows:[],squad,at:Date.now()}}
function tbOpen(mid){const s=tbStore(),k=mid||"general";if(!s.boards[k])s.boards[k]=tbNew(mid);s.cur=k;tbSel=null;tbUndo=[];tbMode="move";tbSave();setView("tactics")}
function tbPush(){const b=TB();if(!b)return;tbUndo.push(JSON.stringify(b));if(tbUndo.length>40)tbUndo.shift()}
function tbChanged(){const b=TB();if(b){b.at=Date.now();if(b.frames&&b.frames.length&&b.step!=null)b.frames[b.step]=tbSnap(b)}tbSave();render()}
function tbSquad(b){const sq=(b.squad&&b.squad.length?b.squad:players.filter(inGames).map(p=>p.name));return sq.concat(b.us.map(p=>p.n).filter(n=>n&&!sq.includes(n)))}
function tbBench(b){const on=b.us.map(p=>p.n);return tbSquad(b).filter(n=>!on.includes(n))}
// the arrow's path: straight, or a wiggle for a dribble; it stops short so the arrowhead lands on the point
function tbPath(a){const dx=a.x2-a.x1,dy=a.y2-a.y1,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,end=Math.max(0,L-2.4);
  if(a.t!=="drib")return `M${a.x1.toFixed(1)} ${a.y1.toFixed(1)}L${(a.x1+ux*end).toFixed(1)} ${(a.y1+uy*end).toFixed(1)}`;
  const n=Math.max(2,Math.round(end/3.2)),st=end/n;let d=`M${a.x1.toFixed(1)} ${a.y1.toFixed(1)}`;
  for(let i=0;i<n;i++){const s=i*st,mx=a.x1+ux*(s+st/2)-uy*(i%2?1.6:-1.6),my=a.y1+uy*(s+st/2)+ux*(i%2?1.6:-1.6);d+=`Q${mx.toFixed(1)} ${my.toFixed(1)} ${(a.x1+ux*(s+st)).toFixed(1)} ${(a.y1+uy*(s+st)).toFixed(1)}`}return d}
function tbArrowSvg(a,i,live){const [,c,dash]=TB_ARROW[a.t]||TB_ARROW.run,d=tbPath(a);
  return `<g${live?` data-tbarrow="${i}"`:""}>${live?`<path d="${d}" stroke="transparent" stroke-width="5" fill="none"/>`:""}<path d="${d}" stroke="${tbSel==="a"+i&&live?"#FF4FA3":c}" stroke-width="1.1" fill="none" stroke-linecap="round"${dash?` stroke-dasharray="${dash}"`:""} marker-end="url(#tbh-${a.t})"/></g>`}
// a rugby pitch on the same 100 by 150 board: in-goal areas, try lines, 22s, 10-metre and 5-metre lines, and the posts
function tbRugbyMarks(line){const dash=(y,d)=>`<line x1="3" y1="${y}" x2="97" y2="${y}" ${line} stroke-dasharray="${d}"/>`,posts=(y,dir)=>`<path d="M46.5 ${y}V${y-dir*5}M53.5 ${y}V${y-dir*5}M46.5 ${y-dir*1.6}H53.5" stroke="#fff" stroke-width=".7" fill="none"/>`;
  return `<rect x="3" y="3" width="94" height="144" ${line}/><line x1="3" y1="11" x2="97" y2="11" ${line}/><line x1="3" y1="139" x2="97" y2="139" ${line}/><line x1="3" y1="75" x2="97" y2="75" ${line}/>
    <line x1="3" y1="39" x2="97" y2="39" ${line}/><line x1="3" y1="111" x2="97" y2="111" ${line}/>${dash(62,"2 2")}${dash(88,"2 2")}${dash(17,"1 2")}${dash(133,"1 2")}
    <line x1="8" y1="11" x2="8" y2="139" ${line} stroke-dasharray="1 2"/><line x1="92" y1="11" x2="92" y2="139" ${line} stroke-dasharray="1 2"/>${posts(11,1)}${posts(139,-1)}`}
function tbSvg(b,live,rot,anon){const [,kb,ki]=tbKit(b),[ob,oi]=tbOppCol(b),line='stroke="rgba(255,255,255,.85)" stroke-width=".5" fill="none"';
  const stripes=Array.from({length:10},(_,i)=>`<rect x="0" y="${i*15}" width="100" height="15" fill="${i%2?"#2E8B3E":"#33963F"}"/>`).join("");
  const marks=RUGBY?tbRugbyMarks(line):`<rect x="3" y="3" width="94" height="144" ${line}/><line x1="3" y1="75" x2="97" y2="75" ${line}/><circle cx="50" cy="75" r="9" ${line}/><circle cx="50" cy="75" r=".7" fill="#fff"/>
    <rect x="21" y="3" width="58" height="21" ${line}/><rect x="36" y="3" width="28" height="7" ${line}/><circle cx="50" cy="17" r=".6" fill="#fff"/><rect x="44" y=".6" width="12" height="2.4" ${line}/>
    <rect x="21" y="126" width="58" height="21" ${line}/><rect x="36" y="140" width="28" height="7" ${line}/><circle cx="50" cy="133" r=".6" fill="#fff"/><rect x="44" y="147" width="12" height="2.4" ${line}/>`;
  const heads=Object.keys(TB_ARROW).map(t=>`<marker id="tbh-${t}" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0L10 5L0 10z" fill="${TB_ARROW[t][1]}"/></marker>`).join("");
  const tok=(x,y,fill,ink,txt,name,attr,sel,gk)=>`<g class="tbt" transform="translate(${x} ${y})"${attr}>${rot?'<g transform="rotate(-90)">':""}<circle r="4.2" fill="${gk?"#1AA8A0":fill}" stroke="${sel?"#FF4FA3":fill.toUpperCase()==="#FFFFFF"?"#111":"#fff"}" stroke-width="${sel?1:.6}"/><text y="1.5" text-anchor="middle" font-size="4" font-weight="800" fill="${gk?"#fff":ink}" font-family="Arial,sans-serif">${esc(txt)}</text>${name?`<text y="${(rot?x>92:y>140)?-5.6:8.4}" text-anchor="middle" font-size="3" font-weight="700" fill="#fff" stroke="rgba(0,0,0,.75)" stroke-width=".9" stroke-linejoin="round" paint-order="stroke" font-family="Arial,sans-serif">${esc(name)}</text>`:""}${rot?"</g>":""}</g>`;
  const them=b.oppOn?b.them.map((p,i)=>tok(p.x,p.y,ob,oi,String(i+1),"",live?` data-tbtok="t${i}"`:"",tbSel==="t"+i&&live)).join(""):"";
  const us=b.us.map((p,i)=>tok(p.x,p.y,kb,ki,anon?String(i+1):p.n?(numOf(p.n)||p.n.slice(0,1)):"?",anon?"":p.n||"Empty",live?` data-tbtok="u${i}"`:"",tbSel==="u"+i&&live,p.gk)).join("");
  const ball=b.ball?`<g class="tbt" transform="translate(${b.ball.x} ${b.ball.y})"${live?' data-tbtok="ball"':""}>${RUGBY?TB_OVAL:TB_BALL}</g>`:"";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rot?"150 100":"100 150"}"${live?' class="tbpitch" id="tbPitch" role="img" aria-label="Tactics board"':' width="1000" height="1500"'}><defs>${heads}<clipPath id="tbBallClip"><circle r="3"/></clipPath></defs><g id="tbG"${rot?' transform="translate(150 0) rotate(90)"':""}>${stripes}${marks}<g id="tbArrows">${b.arrows.map((a,i)=>tbArrowSvg(a,i,live)).join("")}</g>${them}${us}${ball}</g></svg>`}
function tbFixtures(){const today=todayLocal();return sortMatches(matches.filter(m=>!m.practice&&!m.postponed&&!result(m)&&(m.date||"")>=today)).slice(0,6)}
function tacticsView(){if(!canWrite){if(tbFs)tbFsOff();return `<div class="card empty">The tactics board is for coaches. Sign in to use it.</div>`}
  const s=tbStore();if(!TB()){s.boards.general=s.boards.general||tbNew("");s.cur="general"}const b=TB(),bn=tbBench(b),fx=tbFixtures();
  const sel=tbSel&&tbSel[0]==="u"?b.us[+tbSel.slice(1)]:null;
  const selBar=sel?`<div class="note"><b>${sel.n?esc(sel.n):"Empty spot"}</b> ${bn.length?`· swap with <span class="chips">${bn.map(n=>`<button data-tbon="${esc(n)}">${esc(n)}</button>`).join("")}</span>`:""}<div class="btns" style="margin-top:6px">${sel.n?`<button class="mini" id="tbOff">Move to the bench</button>`:""}${SP.keeper?`<button class="mini" id="tbGk">${sel.gk?"Not the keeper":"Make keeper"}</button>`:""}<button class="mini" id="tbDesel">Done</button></div></div>`
    :tbSel&&tbSel[0]==="t"?`<div class="note"><b>Opposition player ${+tbSel.slice(1)+1}</b><div class="btns" style="margin-top:6px"><button class="mini" id="tbThemDel">Remove</button><button class="mini" id="tbDesel">Done</button></div></div>`
    :tbSel&&tbSel[0]==="a"?`<div class="note"><b>Arrow</b><div class="btns" style="margin-top:6px"><button class="mini" id="tbArrowDel">Delete arrow</button><button class="mini" id="tbDesel">Done</button></div></div>`:"";
  const hint={move:"Drag players and the ball. Tap a player to swap them with a sub or move them to the bench.",run:"Draw a run: drag from where the player starts to where they should go.",pass:"Draw a pass: drag from the passer to where the ball goes.",drib:"Draw a dribble: drag from where the player picks the ball up to where they take it.",kick:"Draw a kick: drag from the kicker to where the ball lands."}[tbMode];
  if(tbFs)return tbFsView(b,selBar);
  return `<div class="stack tb">
  <section class="card stack"><div class="tbhead"><h2>📋 Tactics board</h2><button class="btn gold" id="tbFsBtn">⛶ Full screen</button></div>
    <div class="btns"><label class="f" style="flex:1;min-width:200px">Board for<select id="tbFor"><option value="general"${s.cur==="general"?" selected":""}>Training and general</option>${fx.map(m=>`<option value="${esc(m.id)}"${s.cur===m.id?" selected":""}>v ${esc(m.opp)}, ${esc(ukDate(m.date+"T12:00:00",{weekday:"short"}))}</option>`).join("")}${s.cur!=="general"&&!fx.some(m=>m.id===s.cur)?`<option value="${esc(s.cur)}" selected>${esc(b.title||"This match")}</option>`:""}</select></label>
      ${(h=>h?`<div><span class="hint">Formation</span>${h}</div>`:"")(fmSeg("tbform",b.form,false,true))}</div>
    <div class="seg tbmodes" role="group" aria-label="What a finger does">${[["move","✋ Move"],["run","➜ Run"],["pass","⇢ Pass"],RUGBY?["kick","⤴ Kick"]:["drib","〰 Dribble"]].map(([k,l])=>`<button data-tbmode="${k}" aria-pressed="${tbMode===k}">${l}</button>`).join("")}</div>
    <div class="tbwrap">${tbSvg(b,true)}</div>
    <p class="hint" style="margin:0">${hint}</p>
    ${selBar}
    ${tbSteps(b)}
    <div class="btns"><button class="btn ghost" id="tbUndo"${tbUndo.length?"":" disabled"}>↶ Undo</button><button class="btn ghost" id="tbClearArrows"${b.arrows.length?"":" disabled"}>Clear arrows</button><button class="btn ghost" id="tbReset">Reset to ${esc(b.form)}</button><button class="btn gold" id="tbShare">📤 Save or share picture</button></div>
    <p class="hint" style="margin:0"><b>Subs:</b> ${bn.length?`<span class="chips">${bn.map(n=>`<button data-tbon="${esc(n)}">${esc(n)}</button>`).join("")}</span> <span>Tap one to put them on the pitch${sel?` in place of ${esc(sel.n||"the empty spot")}`:""}.</span>`:"everyone's on the pitch."}</p>
  </section>
  <section class="card stack"><h3>Settings</h3>
    <div class="btns"><span class="hint">Our shirts</span><div class="seg" role="group" aria-label="Our shirts">${tbKits().map(([id,c,,l])=>`<button data-tbkit="${esc(id)}" aria-pressed="${b.kit===id}"><i class="sw" style="background:${esc(c)}"></i>${esc(l)}</button>`).join("")}</div></div>
    <div class="btns"><span class="hint">Opposition</span><div class="seg" role="group" aria-label="Show the opposition"><button data-tbopp="1" aria-pressed="${!!b.oppOn}">Show</button><button data-tbopp="0" aria-pressed="${!b.oppOn}">Hide</button></div>
      ${b.oppOn?`<button class="mini" id="tbThemLess"${b.them.length?"":" disabled"} aria-label="One fewer opposition player">−</button><b>${b.them.length}</b><button class="mini" id="tbThemMore"${b.them.length>=Math.max(11,SIDE)?" disabled":""} aria-label="One more opposition player">+</button>`:""}</div>
    ${b.oppOn?`<div class="btns"><span class="hint">Their shirts</span><div class="seg" role="group" aria-label="Their shirts">${TB_OPP.map(([c,,l])=>`<button data-tboppcol="${c}" aria-pressed="${b.opp===c}"><i class="sw" style="background:${c}"></i>${l}</button>`).join("")}</div></div>`:""}
    <div class="btns"><span class="hint">Ball</span><div class="seg" role="group" aria-label="Show the ball"><button data-tbball="1" aria-pressed="${!!b.ball}">Show</button><button data-tbball="0" aria-pressed="${!b.ball}">Hide</button></div></div>
  </section>
  <section class="card stack"><h3>Saved boards</h3>
    <p class="hint" style="margin:0">Keep set-ups you use again, like ${RUGBY?"a lineout, a scrum or a kick-off":"a kick-off shape, defending corners or a press"}. They're kept on this phone.</p>
    ${s.saved.length?`<div class="chips">${s.saved.map((x,i)=>`<span class="tbsaved"><button data-tbload="${i}">${esc(x.name)}</button><button data-tbdel="${i}" aria-label="Delete ${esc(x.name)}">✕</button></span>`).join("")}</div>`:""}
    <div class="btns"><input type="text" id="tbName" placeholder="Name, e.g. ${RUGBY?"Lineout move":"Defending corners"}" maxlength="40" style="max-width:260px"><button class="btn ghost" id="tbKeep">Save this board</button></div>
  </section>
  <p class="hint">Only coaches see the tactics board, and boards stay on this phone. Share a picture in the team chat if you'd like the players to see it.</p></div>`}
function tbPt(e){const sv=$("#tbPitch"),p=sv.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(($("#tbG")||sv).getScreenCTM().inverse());return {x:Math.round(q.x*10)/10,y:Math.round(q.y*10)/10}}
let tbDrag=null;
document.addEventListener("pointerdown",e=>{if(view!=="tactics"||!e.target.closest)return;const sv=e.target.closest("#tbPitch");if(!sv)return;const b=TB();if(!b)return;e.preventDefault();if(tbPlaying){tbPlaying=false;return}
  const p=tbPt(e),tk=e.target.closest("[data-tbtok]"),ar=e.target.closest("[data-tbarrow]");
  if(tbMode!=="move"){const g=document.createElementNS("http://www.w3.org/2000/svg","g");$("#tbArrows").appendChild(g);tbDrag={arrow:{t:tbMode,x1:p.x,y1:p.y,x2:p.x,y2:p.y},g};}
  else if(tk){tbDrag={tok:tk.dataset.tbtok,el:tk,p0:p,moved:false}}
  else if(ar){tbSel="a"+ar.dataset.tbarrow;render();return}
  else{if(tbSel){tbSel=null;render()}return}
  try{sv.setPointerCapture(e.pointerId)}catch(er){}});
document.addEventListener("pointermove",e=>{if(!tbDrag||view!=="tactics")return;const p=tbPt(e),b=TB();
  if(tbDrag.arrow){Object.assign(tbDrag.arrow,{x2:Math.max(1,Math.min(99,p.x)),y2:Math.max(1,Math.min(149,p.y))});tbDrag.g.innerHTML=Math.hypot(p.x-tbDrag.arrow.x1,p.y-tbDrag.arrow.y1)>3?tbArrowSvg(tbDrag.arrow,0,false):"";return}
  if(!tbDrag.moved&&Math.hypot(p.x-tbDrag.p0.x,p.y-tbDrag.p0.y)<1.5)return;
  if(!tbDrag.moved){tbPush();tbDrag.moved=true}
  const x=Math.max(2,Math.min(98,p.x)),y=Math.max(2,Math.min(148,p.y)),k=tbDrag.tok,o=k==="ball"?b.ball:k[0]==="u"?b.us[+k.slice(1)]:b.them[+k.slice(1)];
  o.x=x;o.y=y;tbDrag.el.setAttribute("transform",`translate(${x} ${y})`)});
function tbUp(){if(!tbDrag||view!=="tactics")return;const d=tbDrag,b=TB();tbDrag=null;
  if(d.arrow){if(Math.hypot(d.arrow.x2-d.arrow.x1,d.arrow.y2-d.arrow.y1)>3){tbPush();b.arrows.push(d.arrow);tbChanged()}else d.g.remove();return}
  if(d.moved){tbChanged();return}
  if(d.tok!=="ball"){tbSel=tbSel===d.tok?null:d.tok;render()}}
document.addEventListener("pointerup",tbUp);document.addEventListener("pointercancel",tbUp);
document.addEventListener("change",e=>{if(e.target.id==="tbFor"){const v=e.target.value;tbOpen(v==="general"?"":v)}});
document.addEventListener("click",async e=>{if(view!=="tactics")return;const t=e.target.closest("button");if(!t)return;const b=TB();if(!b)return;const d=t.dataset;
  if(t.id==="tbPlay"){if(tbPlaying)tbPlaying=false;else tbPlayRun();return}
  if(tbPlaying&&t.id!=="tbFsExit")tbPlaying=false;
  if(t.id==="tbStepAdd"){tbPush();if(!b.frames||!b.frames.length){b.frames=[tbSnap(b),tbSnap(b)];b.step=1}else{b.frames.splice(b.step+1,0,tbSnap(b));b.step++}tbSel=null;tbChanged();toast(`Step ${b.step+1} added. Move ${PL} to where they go next.`);return}
  if(d.tbstep){const i=+d.tbstep;if(!b.frames||!b.frames[i])return;b.step=i;tbApply(b,b.frames[i]);tbSel=null;tbSave();render();return}
  if(t.id==="tbStepDel"&&b.frames&&b.frames.length){tbPush();b.frames.splice(b.step,1);if(b.frames.length<2){if(b.frames.length)tbApply(b,b.frames[0]);b.frames=[];b.step=null}else{b.step=Math.min(b.step,b.frames.length-1);tbApply(b,b.frames[b.step])}tbSel=null;tbChanged();return}
  if(d.tbmode){tbMode=d.tbmode;tbSel=null;render();return}
  if(d.tbform){tbPush();b.form=d.tbform;const sh=tbShape(b.form),names=b.us.map(p=>p.n);b.us=sh.map((p,i)=>Object.assign(p,{n:names[i]||""}));tbChanged();return}
  if(d.tbkit){b.kit=d.tbkit;tbChanged();return}
  if(d.tboppcol){b.opp=d.tboppcol;tbChanged();return}
  if(d.tbopp){b.oppOn=d.tbopp==="1";tbChanged();return}
  if(d.tbball){tbPush();b.ball=d.tbball==="1"?{x:50,y:75}:null;tbChanged();return}
  if(d.tbon){tbPush();const n=d.tbon,i=tbSel&&tbSel[0]==="u"?+tbSel.slice(1):b.us.findIndex(p=>!p.n);
    if(i<0){toast("Tap the player they're replacing first.");return}b.us[i].n=n;tbSel=null;tbChanged();return}
  if(t.id==="tbOff"&&tbSel){tbPush();const i=+tbSel.slice(1);b.us[i].n="";tbSel=null;tbChanged();return}
  if(t.id==="tbGk"&&tbSel){tbPush();const i=+tbSel.slice(1),was=b.us[i].gk;b.us.forEach(p=>p.gk=false);b.us[i].gk=!was;tbChanged();return}
  if(t.id==="tbThemDel"&&tbSel){tbPush();b.them.splice(+tbSel.slice(1),1);tbSel=null;tbChanged();return}
  if(t.id==="tbArrowDel"&&tbSel){tbPush();b.arrows.splice(+tbSel.slice(1),1);tbSel=null;tbChanged();return}
  if(t.id==="tbDesel"){tbSel=null;render();return}
  if(t.id==="tbThemLess"){tbPush();b.them.pop();tbSel=null;tbChanged();return}
  if(t.id==="tbThemMore"){tbPush();const all=tbThem(SIDE),free=all.find(q=>!b.them.some(o=>Math.hypot(o.x-q.x,o.y-q.y)<3));b.them.push(free||{x:50,y:40});tbChanged();return}
  if(t.id==="tbUndo"&&tbUndo.length){const s=tbStore();s.boards[s.cur]=JSON.parse(tbUndo.pop());tbSel=null;tbSave();render();return}
  if(t.id==="tbClearArrows"){tbPush();b.arrows=[];tbSel=null;tbChanged();return}
  if(t.id==="tbReset"){tbPush();const sh=tbShape(b.form);b.us=sh.map((p,i)=>Object.assign(p,{n:(b.us[i]||{}).n||""}));b.them=tbThem(b.them.length);b.arrows=[];if(b.ball)b.ball={x:50,y:75};tbSel=null;tbChanged();return}
  if(t.id==="tbKeep"){const name=($("#tbName").value||"").trim();if(!name){toast("Give the board a name first.");$("#tbName").focus();return}
    const s=tbStore(),copy=JSON.parse(JSON.stringify(b)),i=s.saved.findIndex(x=>x.name.toLowerCase()===name.toLowerCase());if(i>=0)s.saved[i].board=copy;else s.saved.push({name,board:copy});tbSave();render();toast(`Saved "${name}" on this phone.`);return}
  if(d.tbload){const s=tbStore(),x=s.saved[+d.tbload];if(!x)return;tbPush();const keep={mid:b.mid,title:b.title,squad:b.squad};
    // a saved board brings its shapes and arrows; the names stay this board's own where they can
    s.boards[s.cur]=Object.assign(JSON.parse(JSON.stringify(x.board)),keep,{at:Date.now()});const nb=TB(),sq=tbSquad(nb);if(nb.us.some(p=>p.n&&!sq.includes(p.n))){const left=sq.filter(n=>!nb.us.some(p=>p.n===n));nb.us.forEach(p=>{if(p.n&&!sq.includes(p.n))p.n=left.shift()||""})}
    tbSel=null;tbChanged();toast(`Loaded "${x.name}".`);return}
  if(d.tbdel){const s=tbStore(),x=s.saved[+d.tbdel];if(x&&confirm(`Delete the saved board "${x.name}"?`)){s.saved.splice(+d.tbdel,1);tbSave();render()}return}
  if(t.id==="tbFsBtn"){tbFsOn();return}
  if(t.id==="tbFsExit"){tbFsOff();return}
  if(t.id==="tbShare")tbShare(b)});
// Full screen: the board fills the screen for showing the team on an iPad or phone at a game. The pitch turns sideways when
// the screen is wider than it is tall, the buttons get big, and the screen is kept awake. Safari on iPhone has no real full
// screen for pages, so the board covers the page there instead (and from the Home Screen there are no Safari bars at all).
let tbFs=false,tbFsNative=false,tbLock=null,tbRot=false;
const tbWide=()=>innerWidth>innerHeight;
function tbFsView(b,selBar){tbRot=tbWide();
  const btn=(id,label,dis)=>`<button id="${id}"${dis?" disabled":""}>${label}</button>`;
  return `<div class="tb tbfs ${tbRot?"land":"port"}" role="dialog" aria-label="Tactics board, full screen">
  <div class="tbfsbar">
    <button class="tbfsx" id="tbFsExit" aria-label="Exit full screen">✕ Exit</button>
    <div class="tbfsmodes" role="group" aria-label="What a finger does">${[["move","✋ Move"],["run","➜ Run"],["pass","⇢ Pass"],RUGBY?["kick","⤴ Kick"]:["drib","〰 Dribble"]].map(([k,l])=>`<button data-tbmode="${k}" aria-pressed="${tbMode===k}">${l}</button>`).join("")}</div>
    ${btn("tbUndo","↶ Undo",!tbUndo.length)}${btn("tbClearArrows","Clear arrows",!b.arrows.length)}${btn("tbReset","Reset")}${btn("tbShare","📤 Share")}${tbSteps(b,true)}
  </div>
  <div class="tbfspitch">${tbSvg(b,true,tbRot)}${selBar?`<div class="tbfssel${tbFsSelTop(b)?" top":""}">${selBar}</div>`:""}</div></div>`}
// the swap panel sits at the other end of the screen from whatever was tapped, so it never hides it
function tbFsSelTop(b){const k=tbSel||"",i=+k.slice(1),o=k[0]==="u"?b.us[i]:k[0]==="t"?b.them[i]:k[0]==="a"&&b.arrows[i]?{x:(b.arrows[i].x1+b.arrows[i].x2)/2,y:(b.arrows[i].y1+b.arrows[i].y2)/2}:null;
  return !!o&&(tbRot?o.x>50:o.y>75)}
async function tbWake(){try{if(navigator.wakeLock&&!tbLock){tbLock=await navigator.wakeLock.request("screen");tbLock.addEventListener("release",()=>{tbLock=null})}}catch(e){}}
function tbFsOn(){tbFs=true;tbSel=null;document.body.classList.add("tbfs-on");const el=document.documentElement,req=el.requestFullscreen||el.webkitRequestFullscreen;
  if(req&&!(document.fullscreenElement||document.webkitFullscreenElement)){try{const r=req.call(el);tbFsNative=true;if(r&&r.catch)r.catch(()=>{tbFsNative=false})}catch(e){tbFsNative=false}}
  else if(!req&&!(navigator.standalone||matchMedia("(display-mode: standalone)").matches)){try{if(!localStorage.getItem(SK+".tbfsTip")){localStorage.setItem(SK+".tbfsTip","1");setTimeout(()=>toast("Tip: tap Share, then Add to Home Screen. Opened from there, the board hides Safari's bars too."),600)}}catch(e){}}
  tbWake();render();window.scrollTo(0,0)}
function tbFsOff(){tbFs=false;tbSel=null;document.body.classList.remove("tbfs-on");
  if(tbFsNative&&(document.fullscreenElement||document.webkitFullscreenElement)){try{(document.exitFullscreen||document.webkitExitFullscreen).call(document)}catch(e){}}tbFsNative=false;
  if(tbLock){tbLock.release().catch(()=>{});tbLock=null}if(view==="tactics")render()}
// leaving the browser's full screen (Esc, or swiping it away on an iPad) leaves the board's full screen too
["fullscreenchange","webkitfullscreenchange"].forEach(ev=>document.addEventListener(ev,()=>{if(tbFs&&tbFsNative&&!(document.fullscreenElement||document.webkitFullscreenElement)){tbFsNative=false;tbFsOff()}}));
document.addEventListener("keydown",e=>{if(tbFs&&e.key==="Escape"&&!tbFsNative)tbFsOff()});
document.addEventListener("visibilitychange",()=>{if(tbFs&&document.visibilityState==="visible")tbWake()});
document.addEventListener("visibilitychange",()=>{if(view==="pick"&&document.visibilityState==="visible")pickRefresh()});
// turning the iPad round turns the pitch with it
addEventListener("resize",()=>{if(!tbFs||view!=="tactics")return;clearTimeout(tbFsOn.t);tbFsOn.t=setTimeout(()=>{if(tbFs&&!tbDrag&&tbWide()!==tbRot)render()},150)});
// the picture: a heading in club colours above the board, for the team chat
async function tbShare(b){const c=document.createElement("canvas");c.width=1000;c.height=1640;const x=c.getContext("2d"),col=TEAM.colours||{};
  x.fillStyle=col.clubDeep||"#16239E";x.fillRect(0,0,1000,140);x.fillStyle=col.gold||"#FFD200";x.fillRect(0,134,1000,6);
  try{const cr=await new Promise((ok,bad)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=bad;im.src=CREST});const h=96,w=h*cr.width/cr.height;x.drawImage(cr,28,22,w,h)}catch(e){}
  x.fillStyle=col.clubInk||"#fff";x.font="800 44px Archivo, Arial, sans-serif";x.fillText(`${TEAM.name||""} ${TEAM.ageShort||""}`.trim()+(b.title?` ${b.title}`:""),150,72,820);
  x.font="600 28px Archivo, Arial, sans-serif";x.globalAlpha=.85;x.fillText(`Tactics · ${b.form}`,150,112,820);x.globalAlpha=1;
  const url=URL.createObjectURL(new Blob([tbSvg(b,false)],{type:"image/svg+xml"}));
  try{const im=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=url});x.drawImage(im,0,140,1000,1500)}catch(e){toast("Couldn't make the picture on this phone.");return}finally{URL.revokeObjectURL(url)}
  const blob=await new Promise(r=>c.toBlob(r,"image/png")),name=`tactics-${(b.title||"board").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}.png`;
  try{const f=new File([blob],name,{type:"image/png"});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:"Tactics"});return}}catch(e){if(e&&e.name==="AbortError")return}
  try{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast("Picture downloaded.")}catch(e){toast("Couldn't save the picture on this phone.")}}
// While a game is live, Home leads with the whole match (score, pitch, commentary) and refreshes in place
let homeLiveHtml="";
function homeLive(){const ms=liveNow().filter(m=>m.live.status!=="ft");
  homeLiveHtml=ms.length?`<div id="homeLive" class="stack">${ms.map(m=>`<div class="live homelive"><div class="hlk"><span class="lv">LIVE</span> ${esc(compName(m.comp||""))}${m.venue?` · 📍 ${esc(m.venue)}`:""}</div>${tlBody(m,true)}</div>`).join("")}</div>`:"";return homeLiveHtml}
function refreshHomeLive(){if(view!=="home"||!db)return;const el=document.getElementById("homeLive"),prev=homeLiveHtml,h=homeLive();
  if(!!el!==!!h){render();return}if(el&&h!==prev)el.outerHTML=h}
function tlBody(m,home){const L=m.live||{};
  const mins=L.status==="ft"&&L.mins&&Object.keys(L.mins).length?`<section class="card"><h3>Minutes played</h3><table class="lb"><tbody>${Object.entries(L.mins).sort((a,b)=>b[1]-a[1]).map(([n,v])=>`<tr><td>${esc(n)}</td><td>${Math.round(v)} min</td></tr>`).join("")}</tbody></table></section>`:"";
  return `${liveBoard(m,L)}${spkBtn(m)}${home?"":cheerCard(m)}
    ${L.slots?`<section class="card"><h3>On the pitch${L.form?` (${esc(L.form)})`:""}</h3>${pitchHtml(L,false)}${(b=>b.length?`<p class="hint">Subs: ${b.map(esc).join(", ")}</p>`:"")((L.squad||[]).filter(n=>!L.slots.includes(n)))}</section>`:""}
    <section class="card"><h3>Live commentary</h3>${timelineHtml(L,m)}</section>${mins}
    ${L.status==="live"||L.status==="ht"?`<p class="hint">This page updates by itself every few seconds. ${home?`<button class="mini" data-tl="${esc(m.id)}">Follow live</button> `:""}<button class="mini" data-view="alerts">🔔 Get ${SP.goal} alerts</button></p>`:""}`}
let tlMatch=null;
// ---------- match details (tap any game) ----------
let mdMatch=null,mdFrom="results",mdWrite=false,mdPrevWrite=false;
// match reports: written by coaches on the match page, public once saved
// **words** show in bold (handy for a heading per game in a tournament report)
function reportHtml(t){return String(t||"").trim().split(/\n\s*\n/).map(p=>`<p>${esc(p.trim()).replace(/\*\*(\S(?:.*?\S)?)\*\*/g,"<b>$1</b>").replace(/\n/g,"<br>")}</p>`).join("")}
function reportCard(m){const has=!!(m.report&&m.report.trim());
  if(canWrite&&mdWrite)return `<section class="card report"><h3>Match report</h3><textarea id="mdReport" rows="10" placeholder="How did the game go? Everyone can read this once it's saved.">${esc(m.report||"")}</textarea>
    <div class="btns"><button class="btn ghost" id="mdReportAi">✨ Suggest a report</button></div><p class="hint">The suggestion is written by AI from the result, the awards and the match timeline. Read it and change anything before you save. Use first names only. Leave a blank line between paragraphs.</p><div class="btns"><button class="btn gold" id="mdReportSave">Save report</button><button class="btn ghost" id="mdReportCancel">Cancel</button></div></section>`;
  if(has)return `<section class="card report"><h3>Match report</h3>${reportHtml(m.report)}<div class="btns"><button class="btn ghost" data-share="report">📤 Share report</button>${canWrite?`<button class="mini edit-only" id="mdReportEdit">Edit report</button>`:""}</div></section>`;
  return canWrite&&(result(m)||isLive(m))?`<section class="card report edit-only"><h3>Match report</h3><p class="hint">No report yet.</p><button class="btn gold" id="mdReportEdit">Write match report</button></section>`:""}
// match previews: written by coaches before the game, public once saved, with a few facts worked out from past games
function hasPreview(m){return !!(m&&m.preview&&m.preview.trim())}
function clip(t,n){t=String(t||"").trim().replace(/\*\*/g,"").replace(/\s+/g," ");return t.length>n?t.slice(0,n).replace(/\s+\S*$/,"")+"…":t}
function previewFacts(m){if(m.hidden||noScores())return "";const rows=[];
  if(m.opp){const h=meetings(m.opp,m.date),t=teamStats(h);
    rows.push(h.length?["🆚",`Against ${esc(m.opp)}: played ${t.P}, won ${t.W}, drew ${t.D}, lost ${t.L}. Last time ${scChip(h[0])}`]:["🆕",`First time we've played ${esc(m.opp)}.`])}
  const before=sortMatches(matches.filter(x=>result(x)&&!x.practice&&x.stage!=="placeholder"&&(x.date||"")<m.date));
  const form=before.slice(-5);if(form.length)rows.push(["📈",`Last ${form.length} games: ${form.map(scChip).join(" ")}`]);
  const ps=playerStats(before.filter(x=>seasonOf(x.date)===seasonOf(m.date)));const top=Object.entries(ps).filter(([,o])=>o.goals>0).sort((a,b)=>b[1].goals-a[1].goals);
  if(top.length){const g=top[0][1].goals,lead=top.filter(([,o])=>o.goals===g).map(([n])=>esc(n));rows.push([SP.ball,`Top ${RUGBY?"try ":""}scorer this season: ${lead.join(", ")} (${g})`])}
  if(RUGBY){const pp=Object.entries(ps).filter(([,o])=>o.pts>0).sort((a,b)=>b[1].pts-a[1].pts);if(pp.length){const g=pp[0][1].pts;rows.push(["🎯",`Most points this season: ${pp.filter(([,o])=>o.pts===g).map(([n])=>esc(n)).join(", ")} (${g})`])}}
  return rows.length?`<div class="pvfacts">${rows.map(([i,v])=>`<div><span>${i}</span>${v}</div>`).join("")}</div>`:""}
// FA youth rule: written previews and reports leave out scores, results and scorers for under-7s to under-11s.
// Rugby has no such fixed rule here: it follows the club's own scores choice on the Team setup page.
function faHide(m){const n=+((String(TEAM.ageGroup||"").match(/\d+/)||[])[0]||0);return (RUGBY?TEAM.publicScores===false:n>=7&&n<=11)||m.hidden||noScores()}
// a plain report from the stats and timeline, used when the AI suggestion isn't available
function draftReport(m){const hide=faHide(m),r=result(m),ev=(m.live&&m.live.events||[]),pl=Object.keys(played(m)),ks=Object.keys(keepersOf(m));
  const where=m.ha==="A"?`away at ${m.opp}`:m.ha==="H"?`at home to ${m.opp}`:`against ${m.opp}`;
  const out=[`${SP.ball} Match report: ${TEAM.name} ${hide||!r?"v":`${m.us}-${m.them}`} ${m.opp}`];
  out.push(`${hide||!r?`What a game ${where}! 💪`:r==="W"?`A brilliant win ${where}! 🙌`:r==="D"?`A hard-fought draw ${where}. 💪`:`A tough game ${where}, but the ${PL} never stopped trying. 💪`}${pl.length?` Well done to everyone who played: ${pl.join(", ")}.`:""}`);
  if(!hide){const g=Object.entries(played(m)).filter(([,n])=>+n>0).map(([n,c])=>+c>1?`${n} (${c})`:n);if(g.length)out.push(`${SP.ball} ${SP.Goals} from ${g.join(", ")}.`);if(RUGBY&&kicksLine(m))out.push(`🎯 Kicks: ${kicksLine(m)}.`)}
  const subs=ev.filter(e=>e.k==="sub").length;if(subs)out.push(`🔁 Everyone played their part, with ${subs} substitution${subs>1?"s":""} to keep fresh legs on the pitch.`);
  if(ks.length)out.push(`🧤 ${ks.join(" and ")} took a turn in goal${!hide&&ks.some(n=>+keepersOf(m)[n])?" and kept a clean sheet":""}.`);
  if(m.potm)out.push(`${POTM_IC} ${POTM.charAt(0).toUpperCase()+POTM.slice(1)}: ${m.potm}. Well deserved! 👏`);
  out.push(`Thanks to all the parents for your support. 💛`);return out.join("\n\n")}
function shareText(m,kind){const t=kind==="report"?m.report:m.preview,link=`${SITE}/?match=${encodeURIComponent(m.id)}`;
  return `${String(t||"").trim()}\n\n${link}`}
// a plain draft from the stats, used when the AI suggestion isn't available
function draftPreview(m){const d=ukDate(m.date+"T12:00:00",{weekday:"long"});
  const where=m.ha==="A"?`away at ${m.opp}`:m.ha==="H"?`at home to ${m.opp}`:`against ${m.opp}`;
  const p1=`On ${d} we're ${where}${m.ko?`, kicking off at ${m.ko}`:""}${m.venue?` at ${m.venue}`:""}.`;
  let p2="";if(!faHide(m)){const h=meetings(m.opp,m.date),t=teamStats(h);
    p2=h.length?`We've played ${m.opp} ${h.length===1?"once":h.length+" times"} before (won ${t.W}, drew ${t.D}, lost ${t.L}), and last time it finished ${h[0].us}-${h[0].them}.`:`It's the first time we've played ${m.opp}, so it'll be a new challenge for the ${PL}.`}
  else p2=meetings(m.opp,m.date).length?`We've played ${m.opp} before, so the ${PL} will know what to expect.`:`It's the first time we've played ${m.opp}, so it'll be a new challenge for the ${PL}.`;
  return `${SP.ball} ${p1} ${p2}\n\n💪 The ${PL} have been working hard in training. Come along and cheer them on! 🙌`}
function previewCard(m){const has=hasPreview(m),before=isFixture(m)&&!isLive(m)&&!m.postponed;
  if(canWrite&&mdPrevWrite)return `<section class="card report"><h3>Match preview</h3><textarea id="mdPreview" rows="8" placeholder="What's coming up? Who are we playing, what are we working on, anything parents should know. Everyone can read this once it's saved.">${esc(m.preview||"")}</textarea>
    <div class="btns"><button class="btn ghost" id="mdPreviewAi">✨ Suggest a preview</button></div><p class="hint">The suggestion is written by AI from the stats. Read it and change anything before you save. Use first names only. Leave a blank line between paragraphs.</p>${pickAlertable(m)?`<label class="row" style="cursor:pointer"><span><input type="checkbox" id="mdPreviewAlert" checked style="width:20px;height:20px;vertical-align:-4px;margin-right:8px">📣 Send a preview alert to parents' phones</span></label><p class="hint">Sent once per game, the first time you save a preview. Later edits don't send another.</p>`:""}<div class="btns"><button class="btn gold" id="mdPreviewSave">Save preview</button><button class="btn ghost" id="mdPreviewCancel">Cancel</button></div></section>`;
  if(!before&&!has)return "";
  const facts=before?previewFacts(m):"";
  if(!has&&!facts&&!canWrite)return "";
  return `<section class="card report${has||facts?"":" edit-only"}"><h3>Match preview</h3>${has?reportHtml(m.preview):canWrite?`<p class="hint edit-only">No preview written yet.</p>`:""}${facts}${has?`<button class="btn ghost" data-share="preview" style="margin-top:10px">📤 Share preview</button> `:""}${canWrite?`<button class="${has?"mini":"btn gold"} edit-only" id="mdPreviewEdit" style="margin-top:10px">${has?"Edit preview":"Write match preview"}</button>`:""}</section>`}
function reportsView(){
  // a tournament has one report for the whole tournament; its games' own reports only show when it has none (older games)
  const ms=matches.filter(m=>m.report&&m.report.trim()&&!m.practice&&!(tournamentOf(m)&&hasTReport(tournamentOf(m))));
  const list=[...ms.map(m=>({date:m.date||"",m})),...tournaments.filter(hasTReport).map(t=>({date:t.date||"",t}))].sort((a,b)=>b.date.localeCompare(a.date)||(a.t?-1:1));
  const back=`<button class="btn ghost" data-view="results" style="align-self:flex-start">← Results</button>`;
  if(!list.length)return `<div class="stack">${back}<div class="card empty">No match reports yet.${canWrite?" Open a result and tap <b>Write match report</b>. For a tournament, tap <b>Write tournament report</b> on its card.":""}</div></div>`;
  const day=iso=>(d=>isNaN(d)?"?":`<b>${d.getDate()}</b>${MONTHS[d.getMonth()]}`)(new Date(iso+"T12:00:00"));
  let cur="",out="";list.forEach(({m,t})=>{const s=seasonOf((m||t).date);if(s!==cur){out+=`<div class="month">${s} season</div>`;cur=s}
    if(t){const g=tGames(t),st=teamStats(g.filter(result));out+=`<div class="match rep" role="button" tabindex="0" data-tour="${esc(t.id)}"><div class="d">${day(t.date)}</div>
      <div style="min-width:0"><div class="o">${tLogo(t)?`<img class="badge sm" src="${tLogo(t)}" alt="">`:""}${esc(t.name||"Tournament")}</div><div class="meta">${[`🏆 Tournament report`,g.length?`${g.length} game${g.length>1?"s":""}`:"",t.trophy?`${trophyIcon(t.trophy)} ${esc(t.trophy)}`:""].filter(Boolean).join(" · ")}</div><div class="meta">${esc(clip(t.report,220))}</div></div>
      <div class="sc">${st.P&&!noScores()?`<span class="hint">W${st.W} D${st.D} L${st.L}</span>`:""}</div></div>`;return}
    const r=result(m);const txt=m.report.trim().replace(/\*\*/g,"").replace(/\s+/g," ");
    out+=`<div class="match rep" role="button" tabindex="0" data-edit="${esc(m.id)}"><div class="d">${day(m.date)}</div>
      <div style="min-width:0"><div class="o">${m.opp?badge(m.opp,"sm"):""}${m.ha==="A"?"at ":m.ha==="H"?"v ":""}${esc(m.opp||"")}</div><div class="meta">${esc(txt.length>220?txt.slice(0,220).replace(/\s\S*$/,"")+"…":txt)}</div></div>
      <div class="sc">${r?`${m.us}–${m.them}<span class="chip ${r}">${r}</span>`:""}</div></div>`});
  return `<div class="list">${back}<h2 style="margin:6px 0 0">Match reports</h2><p class="hint">Every report, newest first. A tournament has one report for the whole tournament. Tap one to read it in full.</p>${out}</div>`}
// ---------- tournament reports (tournaments.report, supabase/23_tournament_report.sql) ----------
// A tournament gets one report for the whole tournament instead of a report for each game. It has its own page
// (?tour=<id>), the tournament card shows the start of it, and each of its games links to it.
let trTour=null,trFrom="results",trWrite=false;
const tournamentOf=m=>m&&m.tournament_id?tournaments.find(t=>t.id===m.tournament_id)||null:null;
const hasTReport=t=>!!(t&&t.report&&String(t.report).trim());
// the "report is out" alert: only when this team has alerts, and for a tournament that started in the last 14 days (notify checks the same)
function tReportAlertable(t){if(!CFG.vapidPublicKey||!t||!t.date)return false;const d=new Date();d.setDate(d.getDate()-14);const ago=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;return t.date<=todayLocal()&&t.date>=ago}
function openTour(id,write){trWrite=!!write&&canWrite;trFrom=view==="tr"?trFrom:view;trTour=id;setView("tr");try{history.replaceState(null,"",location.pathname+"?tour="+encodeURIComponent(id))}catch(e){}
  if(trWrite){const ta=$("#trReport");if(ta){ta.focus();ta.scrollIntoView({block:"center"})}}}
// the report part of a match page: a tournament game shows the tournament's report (and its own, if an older game has one)
function mdReports(m,tn){if(!tn)return reportCard(m);const own=m.report&&m.report.trim()||mdWrite?reportCard(m):"";
  if(hasTReport(tn))return `<section class="card report"><h3>Tournament report</h3><p style="margin:0">${esc(clip(tn.report,320))}</p><div class="btns" style="margin-top:8px"><button class="btn ghost" data-tour="${esc(tn.id)}">Read the tournament report</button></div></section>${own}`;
  return (canWrite&&(result(m)||isLive(m))?`<section class="card report edit-only"><h3>Tournament report</h3><p class="hint">This game is part of ${esc(tn.name||"a tournament")}, so it gets one report for the whole tournament.</p><button class="btn gold" data-trep="${esc(tn.id)}">Write tournament report</button></section>`:"")+own}
// a plain starting point from the games, the awards and the player of the tournament
function draftTReport(t){const g=tGames(t).filter(m=>m.stage!=="placeholder"&&(result(m)||Object.keys(played(m)).length)),hide=faHide({})||g.some(faHide);
  const when=new Date((t.date||"")+"T12:00:00"),day=isNaN(when)?"":ukDate(when,{weekday:"long"});
  const out=[`🏆 Tournament report: ${t.name||"the tournament"}${day?`, ${day}`:""}`];
  out.push(`What a day${t.venue?` at ${t.venue}`:""}! ${g.length?`${g.length} game${g.length>1?"s":""} and`:"A full day of football and"} we couldn't be prouder of the ${PL}. 💪${t.trophy?` ${trophyIcon(t.trophy)} ${t.trophy}!`:""}`);
  g.forEach((m,i)=>{const r=result(m),line=[`**${m.stage&&m.stage!=="Group stage"?m.stage:`Game ${i+1}`} v ${m.opp||"opponent to add"}${!hide&&r?` (${m.us}-${m.them})`:""}**`];
    if(!hide){const sc=Object.entries(played(m)).filter(([,n])=>+n>0).map(([n,c])=>+c>1?`${n} (${c})`:n);if(sc.length)line.push(`${SP.ball} ${SP.Goals} from ${sc.join(", ")}.`)}
    const ks=Object.keys(keepersOf(m));if(ks.length)line.push(`🧤 ${ks.join(" and ")} in goal.`);
    if(m.potm)line.push(`${POTM_IC} ${POTM.charAt(0).toUpperCase()+POTM.slice(1)}: ${m.potm}.`);
    line.push("(Add a line or two about the game.)");out.push(line.join("\n"))});
  if(t.potm)out.push(`⭐ Player of the tournament: ${t.potm}. Well deserved! 👏`);
  const all=[...new Set(g.flatMap(m=>Object.keys(played(m))))];if(all.length)out.push(`Well done to everyone who played: ${all.join(", ")}.`);
  out.push(`Thanks to all the parents for your support. 💛`);return out.join("\n\n")}
function trView(){const t=tournaments.find(x=>x.id===trTour);
  const back=`<button class="btn ghost" data-trback style="align-self:flex-start">← Back</button>`;
  if(!t)return `<div class="stack">${back}<div class="card empty">Tournament not found.</div></div>`;
  const g=tGames(t),st=teamStats(g.filter(result)),has=hasTReport(t);
  const head=`<section class="card"><div class="o" style="display:flex;align-items:center;gap:10px;font:400 24px var(--display)">${tLogo(t)?`<img class="badge" src="${tLogo(t)}" alt="">`:""}${esc(t.name||"Tournament")}</div>
    <div class="mdinfo" style="margin-top:8px">${[["📅",tRange(t,true)],...(tEnd(t)>=todayLocal()?tFacts(t,true):[["📍",t.venue||""]]),[wxIcon(tWxM(t)),tWx(t)?tWx(t).replace(/^\S+ /,""):""],[t.trophy?trophyIcon(t.trophy):"",t.trophy||""],["⭐",t.potm?`Player of the tournament: ${t.potm}`:""],["⚽",st.P&&!noScores()?`Played ${st.P}, won ${st.W}, drew ${st.D}, lost ${st.L}`:g.length?`${g.length} game${g.length>1?"s":""}`:""]].filter(([,v])=>v).map(([i,v])=>`<div><span>${i}</span>${esc(v)}</div>`).join("")}</div>${tMaps(t)&&tEnd(t)>=todayLocal()?`<div class="btns" style="margin-top:10px"><a class="btn ghost" href="${tMaps(t)}" target="_blank" rel="noopener">🧭 Directions</a></div>`:""}${tEnd(t)>=todayLocal()&&!tHasInfo(t)&&canWrite?`<p class="hint edit-only" style="margin-top:8px">Add the meeting time, kit and what to bring with <b>Edit tournament</b>, and parents will see them here.</p>`:""}</section>`;
  const rep=canWrite&&trWrite?`<section class="card report"><h3>Tournament report</h3><textarea id="trReport" rows="14" placeholder="How did the tournament go? One report for every game. Everyone can read this once it's saved.">${esc(t.report||"")}</textarea>
    <div class="btns"><button class="btn ghost" id="trReportDraft">✨ Start from the games</button></div><p class="hint">The starting point is built from the games, the awards and the player of the tournament. Change anything before you save. Use first names only. Leave a blank line between paragraphs.</p>${tReportAlertable(t)?`<label class="row" style="cursor:pointer"><span><input type="checkbox" id="trReportAlert" checked style="width:20px;height:20px;vertical-align:-4px;margin-right:8px">📣 Tell parents' phones the report is out</span></label><p class="hint">Sent once per tournament, the first time you save a report. Later edits don't send another. The alert doesn't include any scores.</p>`:""}<div class="btns"><button class="btn gold" id="trReportSave">Save report</button><button class="btn ghost" id="trReportCancel">Cancel</button></div></section>`
    :has?`<section class="card report"><h3>Tournament report</h3>${reportHtml(t.report)}<div class="btns"><button class="btn ghost" data-tshare="${esc(t.id)}">📤 Share report</button>${canWrite?`<button class="mini edit-only" data-trep="${esc(t.id)}">Edit report</button>`:""}</div></section>`
    :canWrite?`<section class="card report edit-only"><h3>Tournament report</h3><p class="hint">No report yet. A tournament gets one report for all of its games.</p><button class="btn gold" data-trep="${esc(t.id)}">Write tournament report</button></section>`:`<div class="card empty">No report for this tournament yet.</div>`;
  const games=g.length?`<section class="card"><h3>The games</h3><div class="tgames" style="border:0;margin:0;padding:0">${g.map(tGameRow).join("")}</div><p class="hint" style="margin-top:8px">Tap a game for the team, the awards and how it went.</p></section>`:"";
  const ph=g.flatMap(m=>galOf(m.id));
  const photos=ph.length?`<section class="card"><h3>Photos (${ph.length})</h3>${galGrid(ph)}</section>`:"";
  const coach=canWrite?`<section class="card edit-only"><h3>Coaches</h3><div class="mg"><button class="mini" data-tedit="${esc(t.id)}">Edit tournament</button><button class="mini" data-tpost="${esc(t.id)}"${t.potm?"":" disabled"}>Player of the tournament post</button></div></section>`:"";
  return `<div class="live md">${back}${head}${tSquadOpen(t)?wpCard(tSquad(t),"t:"+t.id):""}${rep}${games}${photos}${coach}</div>`}
function longDate(iso){const d=new Date((iso||"")+"T12:00:00");return isNaN(d)?"Date to add":ukDate(d,{weekday:"long"})}
// "Who's playing" (19 Dec 2026, Sean: "so parents can see who is playing, click a fixture and see the squad"):
// the picked squad near the top of a game's or tournament's page, in shirt-number order, with the family's own child marked.
function wpChips(sq){const kids=canWrite?[]:myKids(),mine=kids.filter(n=>sq.includes(n)),ns=sq.slice().sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b));
  return `${mine.length?`<p class="wpme">✅ ${esc(mine.join(" and "))} ${mine.length>1?"are":"is"} in the squad</p>`:""}<div class="tchips">${ns.map(n=>`<button class="tteam wpp${mine.includes(n)?" us":""}" data-player="${esc(n)}">${numOf(n)!==""?`<b>${esc(numOf(n))}</b> `:""}${esc(n)}</button>`).join("")}</div>`}
function wpCard(sq,pick){sq=(sq||[]).filter(Boolean);
  if(!sq.length)return `<section class="card wp"><h3>👕 Who's playing</h3><p class="hint" style="margin:0">The coaches haven't picked the squad yet. It will show here as soon as they do${canWrite?"":", and phones with match alerts on get a message"}.</p><div class="btns" style="margin-top:8px">${canWrite?`<button class="btn gold edit-only" data-pick="${esc(pick)}">Pick squad</button>`:`<button class="btn ghost" data-view="alerts">🔔 Squad alerts</button>`}</div></section>`;
  return `<section class="card wp"><h3>👕 Who's playing (${sq.length})</h3>${wpChips(sq)}</section>`}
// the fixture list line: how many are picked, and whether this family's child is one of them
function wpLine(m){const sq=(m.squad||[]).filter(Boolean);if(!sq.length)return "";const mine=(canWrite?[]:myKids()).filter(n=>sq.includes(n));
  return `<div class="meta wpl">👕 Squad picked (${sq.length})${mine.length?`: ${esc(mine.join(" and "))} ${mine.length>1?"are":"is"} in it`:""}. Tap to see who's playing</div>`}
function openMatch(id){mdWrite=false;mdPrevWrite=false;mdFrom=view==="md"?mdFrom:view;mdMatch=id;setView("md");try{history.replaceState(null,"",location.pathname+"?match="+encodeURIComponent(id))}catch(e){}}
// a full team sheet exists when someone is down as playing without scoring, or halves/live data were kept
function teamSheet(m){return m.apps!==false&&(Object.values(played(m)).some(g=>!+g)||Object.keys(halvesOf(m)).length>0||!!(m.live&&m.live.squad&&m.live.squad.length))}
function mdView(){const m=matches.find(x=>x.id===mdMatch);
  const back=`<button class="btn ghost" data-mdback style="align-self:flex-start">← Back</button>`;
  if(!m)return `<div class="stack">${back}<div class="card empty">Match not found.</div></div>`;
  const r=result(m),L=m.live||{},ev=L.events||[],pl=played(m),as=assistsOf(m),hv=halvesOf(m),ks=keepersOf(m),mins=L.mins||{};
  const tn=tournaments.find(t=>t.id===m.tournament_id);const fx=isFixture(m)&&!isLive(m);
  const lab=isLive(m)?`<span class="lv">LIVE</span> ${L.status==="ht"?"Half time":minuteOf(L)}`:r?{W:"Won",D:"Drew",L:"Lost"}[r]:m.postponed?"Postponed":m.ko?`${esc(m.ko)} KO`:"Kick-off TBC";
  const ours=Object.entries(pl).filter(([,g])=>+g>0).map(([n,g])=>{const t=ev.filter(e=>e.k==="goal"&&e.n===n&&(!RUGBY||e.t==="try")).map(e=>e.m).filter(Boolean);return `${esc(n)}${t.length?" "+t.map(esc).join(", "):+g>1?` ×${g}`:""}`});
  const theirs=ev.filter(e=>e.k==="them"&&(!RUGBY||e.t==="try")).map(e=>esc(e.m)).filter(Boolean),kk=RUGBY&&!m.hidden?kicksLine(m):"";
  const board=`<div class="board"><div class="tm"><img src="${CREST}" alt="">${esc(TEAM.name)}</div><div class="sc">${(r||isLive(m))&&!m.hidden?`${m.us??0} – ${m.them??0}`:"v"}<small>${lab}</small></div><div class="tm">${badge(m.opp)}${esc(m.opp||"Opponent to add")}</div>${ours.length||theirs.length||kk?`<div class="scorers"><div>${ours.map(x=>`<span>${SP.ball} ${x}</span>`).join("")}${kk?`<span>🎯 ${esc(kk)}</span>`:""}</div><div>${theirs.length?`<span>${SP.ball} ${theirs.join(", ")}</span>`:""}</div></div>`:""}</div>`;
  const facts=[["📅",longDate(m.date)],["⏰",m.ko?`${m.ko} kick-off`:!result(m)&&!m.hidden&&!m.postponed?"Kick-off time TBC":""],["📣",fx&&MDX(m).notice?MDX(m).notice:""],["🕘",fx&&MDX(m).meet?`Meet at ${MDX(m).meet}`:""],["📍",[m.venue,MDX(m).pitch?`Pitch ${MDX(m).pitch}`:"",m.ha==="H"?"Home":m.ha==="A"?"Away":""].filter(Boolean).join(" · ")],["👕",fx&&MDX(m).kit?`Wear the ${kitLow(MDX(m).kit)}`:""],[fx?wxIcon(m):"",fx?(t=>t?t+" at kick-off":"")(wxText(m,true)):""],["🏆",tn?`${tn.name}${m.stage?` · ${m.stage}`:""}${(d=>d.length>1&&d.includes(m.date)?` · Day ${d.indexOf(m.date)+1} of ${d.length}`:"")(tDays(tn))}`:compName(m.comp||"")]].filter(([,v])=>v);
  const info=`<section class="card mdinfo">${facts.map(([i,v])=>`<div><span>${i}</span>${esc(v)}</div>`).join("")}${fx&&mapsUrl(m)?`<div><span>🧭</span><a href="${mapsUrl(m)}" target="_blank" rel="noopener">Directions</a></div>`:""}${m.postponed?`<div><span>⚠️</span><b>Postponed.</b> New date to be confirmed.</div>`:""}${tn&&tn.trophy?`<div><span>${trophyIcon(tn.trophy)}</span>${esc(tn.trophy)}</div>`:""}</section>`;
  // the team
  const sheet=teamSheet(m),ko=ev.find(e=>e.k==="ko"),starters=ko&&ko.line||null;let names=Object.keys(pl);
  if(m.potm&&!names.includes(m.potm))names.push(m.potm);Object.keys(as).concat(Object.keys(kicksOf(m))).forEach(n=>{if(!names.includes(n))names.push(n)});
  names.sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b));
  const showG=!m.hidden,showA=showG&&(assistsTracked(seasonOf(m.date))||Object.keys(as).length),showH=Object.keys(hv).length>0,showM=Object.keys(mins).length>0;
  const team=!fx&&names.length?`<section class="card"><h3>${sheet?"The team":"What we know"}</h3><table class="lb mdteam"><thead><tr><th>Player</th>${showG?`<th>${SP.Goals}</th>`:""}${showG&&RUGBY?"<th>Kicks</th><th>Points</th>":""}${showA&&SP.assists?"<th>Assists</th>":""}${showH?"<th>Halves</th>":""}${showM?"<th>Minutes</th>":""}</tr></thead><tbody>
    ${names.map(n=>`<tr class="click" data-player="${esc(n)}"><td><span class="num">${esc(numOf(n))||"·"}</span>${esc(n)}${n in ks?` <span title="In goal">🧤</span>`:""}${m.potm===n?` <span class="potm" title="${esc(POTM)}">${POTM_IC}</span>`:""}${starters&&!starters.includes(n)?` <span class="hint">sub</span>`:""}</td>${showG?`<td>${+pl[n]?`<b>${pl[n]}</b>`:"–"}</td>`:""}${showG&&RUGBY?`<td>${esc(kickText(kicksOf(m)[n]||{}))||"–"}</td><td>${ptsIn(m,n)||"–"}</td>`:""}${showA&&SP.assists?`<td>${+as[n]||"–"}</td>`:""}${showH?`<td>${n in hv?hv[n]:"–"}</td>`:""}${showM?`<td>${n in mins?Math.round(mins[n]):"–"}</td>`:""}</tr>`).join("")}</tbody></table>
    ${sheet?"":`<p class="hint">Only the scorers${m.potm?" and player of the match":""} were written down for this game, so the full team isn't known.</p>`}</section>`:!fx&&r?`<section class="card"><h3>The team</h3><p class="hint">The team wasn't written down for this game.</p></section>`:"";
  const awards=!fx&&(m.potm||Object.keys(ks).length)?`<section class="card"><h3>Awards</h3>${m.potm?`<div class="potm">${POTM_IC} ${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}: <b>${esc(m.potm)}</b></div>`:""}${Object.entries(ks).map(([n,c])=>`<div class="meta">🧤 ${esc(n)} in goal${+c?", clean sheet":""}</div>`).join("")}</section>`:"";
  // before kick-off, the line-up the coaches locked in; the picked squad before that
  const lu=ko||[...ev].reverse().find(e=>e.k==="lu");
  const lineup=lu&&lu.line?`<section class="card"><h3>${ko?"Starting line-up":"Line-up confirmed"}${lu.form?` (${esc(lu.form)})`:""}</h3>${pitchHtml({form:lu.form,slots:lu.line,fd:lu.form===L.form?L.fd:null},false)}${(b=>b.length?`<p class="hint">Subs: ${b.map(esc).join(", ")}</p>`:"")((ko?(L.squad||[]):(lu.bench||[])).filter(n=>!lu.line.includes(n)))}</section>`
    :"";
  const story=ev.length?`<section class="card"><h3>How the game went</h3>${rpCan(m)?`<button class="btn gold rp-go" data-rp="${esc(m.id)}">▶ Replay the game</button><p class="hint" style="margin:6px 0 10px">Watch the match alerts come in again, one after another, with the score ticking over.</p>`:""}${timelineHtml(L,m,!isLive(m))}</section>`:!fx&&r?`<section class="card"><h3>How the game went</h3><p class="hint">There's no minute-by-minute story for this game. Games run with Live match mode will show one here.</p></section>`:"";
  const ms=milestones().filter(x=>x.id===m.id);
  const msHtml=ms.length?`<section class="card"><h3>Milestones in this game</h3>${ms.map(x=>`<div class="ms"><span>🎉 <b>${esc(x.n)}</b>: ${esc(x.label)}</span></div>`).join("")}</section>`:"";
  const h=m.opp?meetings(m.opp).filter(x=>x.id!==m.id):[];
  const h2h=m.opp?`<section class="card"><h3>Against ${esc(m.opp)}</h3>${h.length?`<div class="h2h">${h.slice(0,8).map(x=>`<button class="sc-btn" data-md="${esc(x.id)}">${scChip(x)}</button>`).join("")}</div>`:`<p class="hint">${fx?"First time we've played them.":"No other games against them yet."}</p>`}<button class="mini" data-opp="${esc(m.opp)}">All about ${esc(m.opp)}</button></section>`:"";
  const sm=sortMatches(matches.filter(x=>seasonOf(x.date)===seasonOf(m.date)&&!x.practice&&x.stage!=="placeholder"&&!x.postponed&&(result(x)||isLive(x))));const i=sm.findIndex(x=>x.id===m.id);
  const nav=i>=0&&(sm[i-1]||sm[i+1])?`<div class="btns mdnav">${sm[i-1]?`<button class="btn ghost" data-md="${esc(sm[i-1].id)}">← ${esc(sm[i-1].opp||"Previous")}</button>`:"<span></span>"}${sm[i+1]?`<button class="btn ghost" data-md="${esc(sm[i+1].id)}">${esc(sm[i+1].opp||"Next")} →</button>`:""}</div>`:"";
  const coach=canWrite?`<section class="card edit-only"><h3>Coaches</h3>${m.notes?`<p class="hint">Notes: ${esc(m.notes)}</p>`:""}<div class="mg"><button class="mini" data-medit="${esc(m.id)}">Edit match</button>${qrBtn(m)}${rtMatchBtn(m)}<button class="mini" data-gfx="squad" data-mid="${esc(m.id)}">Squad post</button><button class="mini" data-gfx="ft" data-mid="${esc(m.id)}"${r?"":" disabled"}>Result post</button><button class="mini" data-gfx="potm" data-mid="${esc(m.id)}"${m.potm?"":" disabled"}>PotM post</button>${fx&&!m.postponed?`<button class="mini" data-pick="${esc(m.id)}">Pick squad</button><button class="mini" data-live="${esc(m.id)}">▶ Live match</button><button class="mini" data-tbmatch="${esc(m.id)}">📋 Tactics</button><button class="mini" data-msg="${esc(m.id)}">Parents' message</button>`:""}</div>${fx&&!m.postponed&&(m.comp!=="Tournament"||m.tournament_id)?`<div class="avsum">${avSummary(avKey(m))}</div>`:""}${!fx&&r&&!window.DEMO?`<p class="hint" style="margin:10px 0 0">Know a coach at another team who would like this? <button class="mini" data-ttshare="match">📣 Tell them</button></p>`:""}</section>`:"";
  return `<div class="live md">${back}${board}${info}${fx&&!m.postponed&&!(lu&&lu.line)?wpCard(m.squad,m.id):""}${ckCard(m)}${mwCard(m)}${cheerCard(m)}${fx?previewCard(m)+mdReports(m,tn):mdReports(m,tn)+previewCard(m)}${fx&&!m.postponed?`<div class="btns"><button class="btn ghost" data-ics="${esc(m.id)}">🗓️ Add to calendar</button><button class="btn ghost" data-view="calendar">Get every game</button></div><p class="hint">"Add to calendar" saves this game once and won't change if the kick-off time or venue does. "Get every game" keeps your calendar up to date.</p>`:""}${isLive(m)?`<button class="btn gold" data-tl="${esc(m.id)}">🔴 Follow live</button>`:""}${photosCard(m)}${team}${awards}${lineup}${story}${msHtml}${h2h}${canWrite&&fx&&m.opp&&!m.postponed?oppPrep(m):""}${nav}${coach}</div>`;
}
function liveNow(){const t=todayLocal();return matches.filter(m=>m.live&&(m.live.status==="live"||m.live.status==="ht"||(m.live.status==="ft"&&m.date===t)))}
function renderTicker(){const el=document.getElementById("ticker");if(!el)return;const L=liveNow();
  if(!L.length){el.hidden=true;el.innerHTML="";el.dataset.h="";return}
  const items=L.map(m=>{const g=(m.live.events||[]).filter(e=>e.k==="goal"&&e.n&&(!RUGBY||e.t==="try")).map(e=>`${e.n} ${e.m}`).join(", ");const st=m.live.status==="live"?`🔴 LIVE ${minuteOf(m.live)}`:m.live.status==="ht"?"⏸ HALF TIME":"🏁 FULL TIME";
    return `<button class="tk" data-tl="${esc(m.id)}">${m.practice?"PRACTICE · ":""}${st} · ${esc(TEAM.name)} ${m.hidden?"v":`${m.us??0}–${m.them??0}`} ${esc(m.opp)}${g?` · ${SP.ball} ${esc(g)}`:""} · Tap to follow</button>`}).join("");
  const h=`<div class="tkin">${items}${items}</div>`;el.hidden=false;if(el.dataset.h!==h){el.dataset.h=h;el.innerHTML=h}}
// ---------- replay a game: the match alerts again, one after another, with the score ticking over ----------
// Built from the game's live events, worded the same as the alerts the notify function sends phones. Anyone can watch it.
// When scores are kept back (TEAM.publicScores=false and not a coach) the goals are already gone from the events, so
// the replay has no score in it either.
let RP=null;
function rpAlert(e,m,sc){const US=TEAM.shortName||TEAM.name,opp=m.opp||"the opposition",show=!m.hidden&&sc!=null,score=show?`${US} ${sc} ${opp}`:`${US} v ${opp}`;
  if(e.k==="act"||e.k==="opp"){const D=(e.k==="act"?LM_US:LM_THEM)[e.t];return D?{t:`${D[0]} ${D[1]}${e.n?`: ${e.n}`:""}`,b:lmText(e,m).replace(/<[^>]+>/g,"").replace(/&amp;/g,"&")}:null}
  if(RUGBY){const R={con:"Conversion",pen:"Penalty",drop:"Drop goal",pt:"Penalty try",try:"Try"};switch(e.k){
    case "goal":return {t:e.t==="pt"?"🏉 Penalty try!":e.t&&e.t!=="try"?`🎯 ${R[e.t]||"Kick"}${e.n?`: ${e.n}`:""}`:`🏉 TRY! ${e.n||US} scores`,b:score,us:1};
    case "them":return {t:`${R[e.t||""]||"Score"} for ${opp}`,b:score,them:1};
    case "sub":return e.on?{t:"🔁 Replacement",b:`${e.on} comes on for ${e.off||"a teammate"}${e.m?` (${e.m})`:""}.`}:null}}
  switch(e.k){
    case "lu":return e.line&&e.line.length?{t:e.re?"🔁 Line-up change":"✅ Line-up confirmed",b:`${US} v ${opp}${e.form?` (${e.form})`:""}: ${e.line.filter(Boolean).join(", ")}.${e.bench&&e.bench.length?` ${RUGBY?"Replacements":"Subs"}: ${e.bench.join(", ")}.`:""}`}:null;
    case "ko":return {t:"🟢 Kick-off!",b:`${US} v ${opp} is under way.`};
    case "goal":return {t:`⚽ GOAL! ${e.n||US} scores`,b:score+(e.a?`. Set up by ${e.a}.`:""),us:1};
    case "sub":return e.on?{t:"🔁 Substitution",b:`${e.on} comes on for ${e.off||"a teammate"}${e.m?` (${e.m})`:""}.`}:null;
    case "them":return {t:`Goal for ${opp}`,b:score,them:1};
    case "ht":return {t:"⏸ Half time",b:score};
    case "ft":return {t:"🏁 Full time",b:score}}
  return null}
// the alerts for a game, each with the score at that moment
function rpList(m){const ev=(m.live&&m.live.events)||[];let u=0,t=0;const out=[];
  ev.forEach(e=>{if(e.k==="goal"&&!RUGBY)u++;if(e.k==="them"&&!RUGBY)t++;const sc=e.s||(RUGBY?null:`${u}–${t}`);const a=rpAlert(e,m,sc);if(a)out.push(Object.assign(a,{m:e.k==="ht"?"HT":e.k==="ft"?"FT":e.m||"",sc,n:e.n,k:e.k,tt:e.t}))});
  if(m.potm&&out.length)out.push({t:`${POTM_IC} ${POTM.charAt(0).toUpperCase()+POTM.slice(1)}: ${m.potm}`,b:`Well done ${m.potm}!`,m:"",sc:out[out.length-1].sc,k:"potm"});
  return out}
const rpCan=m=>!!m&&!isLive(m)&&rpList(m).length>=2;
function rpOpen(id){const m=matches.find(x=>x.id===id);if(!m)return;rpClose();const list=rpList(m);if(!list.length)return;
  RP={m,list,i:0,speed:1,paused:false,timer:null};const d=document.createElement("div");d.id="rp";d.className="rp";d.setAttribute("role","dialog");d.setAttribute("aria-label","Replay of the game");
  d.innerHTML=`<div class="rp-in"><div class="rp-top"><b>▶ Replay</b><span>${esc(longDate(m.date))}</span><button id="rpX" aria-label="Close the replay">✕</button></div>
    <div class="rp-board"><div><img src="${CREST}" alt=""><span>${esc(TEAM.shortName||TEAM.name)}</span></div><div class="rp-sc" id="rpSc">${m.hidden?"v":"0 – 0"}</div><div>${badge(m.opp)}<span>${esc(m.opp||"")}</span></div><small id="rpMin">Before kick-off</small></div>
    <div class="rp-bar"><i id="rpBar"></i></div>
    <div class="rp-list" id="rpList" aria-live="polite"></div>
    <div class="rp-ctl"><button id="rpBack" aria-label="Start again">⏮</button><button id="rpPlay" class="rp-main">⏸ Pause</button><button id="rpSpd" aria-label="Speed">1×</button><button id="rpEnd" aria-label="Skip to the end">⏭</button></div></div>`;
  document.body.appendChild(d);document.body.classList.add("rp-on");rpTick()}
function rpClose(){if(!RP)return;clearTimeout(RP.timer);RP=null;const d=$("#rp");if(d)d.remove();document.body.classList.remove("rp-on");document.querySelectorAll(".gflash").forEach(x=>x.remove())}
function rpCard(a,fresh){return `<div class="rp-n${fresh?" new":""}${a.us?" us":a.them?" them":""}"><img src="icon-192.png" alt=""><div><div class="rp-h"><b>${esc(APP)}</b><small>${esc(a.m)}</small></div><strong>${esc(a.t)}</strong><span>${esc(a.b)}</span></div></div>`}
function rpShow(){const {list,i,m}=RP,a=list[i-1];$("#rpList").innerHTML=list.slice(0,i).reverse().map((x,k)=>rpCard(x,k===0)).join("");
  if(a){if(!m.hidden&&a.sc)$("#rpSc").textContent=a.sc.replace("–"," – ");$("#rpMin").textContent=a.k==="ft"?"Full time":a.k==="ht"?"Half time":a.m?`${a.m}`:a.k==="potm"?"Full time":"";
    if(a.us||a.them){const s=$("#rpSc");s.classList.remove("pop");void s.offsetWidth;s.classList.add("pop")}}
  $("#rpBar").style.width=`${i/list.length*100}%`;$("#rpPlay").textContent=i>=list.length?"↻ Watch again":RP.paused?"▶ Play":"⏸ Pause"}
function rpTick(){if(!RP)return;clearTimeout(RP.timer);if(RP.i>=RP.list.length){rpShow();return}RP.i++;rpShow();const a=RP.list[RP.i-1];
  if(RP.speed===1)sndPlay(a.k==="sub"?"sub":sndKind({k:a.k,t:a.tt}));
  if(a.us&&RP.speed===1&&!RP.m.hidden)goalFlash(a.n,`${TEAM.shortName||TEAM.name} ${a.sc||""} ${RP.m.opp||""}`.trim(),a.tt);
  if(!RP.paused&&RP.i<RP.list.length)RP.timer=setTimeout(rpTick,(a.us?3800:a.them?2800:2300)/RP.speed)}
document.addEventListener("click",e=>{const b=e.target.closest("[data-rp]");if(b){rpOpen(b.dataset.rp);return}if(!RP)return;const t=e.target.closest("button");if(!t||!t.closest("#rp"))return;
  if(t.id==="rpX"){rpClose();return}
  if(t.id==="rpPlay"){if(RP.i>=RP.list.length){RP.i=0;RP.paused=false;rpTick();return}RP.paused=!RP.paused;if(RP.paused){clearTimeout(RP.timer);rpShow()}else rpTick();return}
  if(t.id==="rpSpd"){RP.speed=RP.speed===1?2:RP.speed===2?4:1;t.textContent=RP.speed+"×";if(!RP.paused&&RP.i<RP.list.length){clearTimeout(RP.timer);RP.timer=setTimeout(rpTick,1200/RP.speed)}return}
  if(t.id==="rpBack"){clearTimeout(RP.timer);RP.i=0;$("#rpSc").textContent=RP.m.hidden?"v":"0 – 0";$("#rpMin").textContent="Before kick-off";RP.paused=false;rpTick();return}
  if(t.id==="rpEnd"){clearTimeout(RP.timer);RP.i=RP.list.length;rpShow();return}});
document.addEventListener("keydown",e=>{if(RP&&e.key==="Escape")rpClose()});
// ---------- match sounds: whistles for kick-off, half time and full time, a fanfare and crowd roar for our goals (switched on per phone) ----------
// Every sound is made on the phone with Web Audio, from plain tones and hiss. No recordings, so nothing to download and nothing borrowed.
// Played on the live page and Home while a game is live, and in replays at normal speed. Never on the coach's own live match screen.
const SND_OK=typeof window!=="undefined"&&!!(window.AudioContext||window.webkitAudioContext);
let SND=false,SND_CTX=null,SND_NOISE=null,SND_SEEN={};try{SND=SND_OK&&localStorage.getItem(SK+".sounds")==="1"}catch(e){}
function sndCtx(){if(!SND_OK)return null;if(!SND_CTX){try{SND_CTX=new (window.AudioContext||window.webkitAudioContext)()}catch(e){return null}}
  if(SND_CTX.state!=="running")try{SND_CTX.resume().catch(()=>{})}catch(e){}return SND_CTX}
// phones only let a page make sound after a tap: the first tap anywhere wakes it up
function sndUnlock(){const c=sndCtx();if(!c)return;try{const b=c.createBuffer(1,1,22050),s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start(0)}catch(e){}}
function sndHiss(c){if(SND_NOISE&&SND_NOISE.sampleRate===c.sampleRate)return SND_NOISE;const n=c.sampleRate*2,b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);let p=0;
  for(let i=0;i<n;i++){const w=Math.random()*2-1;p=(p+.02*w)/1.02;d[i]=w*.5+p*3}return SND_NOISE=b}
function sndEnv(c,t,a,h,r,v){const g=c.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.setValueAtTime(v,t+a+h);g.gain.exponentialRampToValueAtTime(.0001,t+a+h+r);return g}
function sndTone(c,out,f,t,dur,o){o=o||{};const s=c.createOscillator(),g=sndEnv(c,t,o.a||.01,Math.max(0,dur-(o.a||.01)-(o.r||.2)),o.r||.2,o.v||.1);s.type=o.type||"sine";s.frequency.setValueAtTime(f,t);
  if(o.to)s.frequency.exponentialRampToValueAtTime(o.to,t+dur);let n=s;if(o.lp){const l=c.createBiquadFilter();l.type="lowpass";l.frequency.value=o.lp;s.connect(l);n=l}n.connect(g);g.connect(out);s.start(t);s.stop(t+dur+.05)}
// a referee's pea whistle: a high tone warbling fast, with a little breath
function sndWhistle(c,out,t,dur){const s=c.createOscillator(),l=c.createOscillator(),lg=c.createGain(),g=sndEnv(c,t,.02,dur-.07,.05,.16);s.frequency.value=2900;l.frequency.value=27;lg.gain.value=170;
  l.connect(lg);lg.connect(s.frequency);s.connect(g);g.connect(out);s.start(t);l.start(t);s.stop(t+dur+.05);l.stop(t+dur+.05);
  const n=c.createBufferSource(),bp=c.createBiquadFilter(),ng=sndEnv(c,t,.02,dur-.07,.05,.035);n.buffer=sndHiss(c);bp.type="bandpass";bp.frequency.value=2900;bp.Q.value=6;n.connect(bp);bp.connect(ng);ng.connect(out);n.start(t);n.stop(t+dur+.05)}
// the crowd: soft hiss through a low filter that swells up and fades away
function sndCrowd(c,out,t,dur,v){const n=c.createBufferSource(),lp=c.createBiquadFilter(),bp=c.createBiquadFilter(),g=sndEnv(c,t,.35,dur*.35,dur*.65-.35,v);n.buffer=sndHiss(c);n.loop=true;
  lp.type="lowpass";lp.frequency.value=1500;bp.type="peaking";bp.frequency.value=700;bp.gain.value=8;n.connect(lp);lp.connect(bp);bp.connect(g);g.connect(out);n.start(t);n.stop(t+dur+.1)}
function sndBrass(c,out,f,t,dur,v){sndTone(c,out,f,t,dur,{type:"sawtooth",lp:2400,a:.02,r:.15,v});sndTone(c,out,f/2,t,dur,{type:"triangle",a:.02,r:.15,v:v*.8})}
// each sound returns how long it lasts, so spoken updates can wait for it
const SND_FX={
  ko:(c,o,t)=>{sndWhistle(c,o,t,.75);return .9},
  ht:(c,o,t)=>{sndWhistle(c,o,t,.28);sndWhistle(c,o,t+.42,.7);return 1.25},
  ft:(c,o,t)=>{sndWhistle(c,o,t,.26);sndWhistle(c,o,t+.38,.26);sndWhistle(c,o,t+.76,.9);return 1.8},
  goal:(c,o,t)=>{sndCrowd(c,o,t+.1,2.8,.22);[392,523.25,659.25].forEach((f,i)=>sndBrass(c,o,f,t+i*.13,.16,.13));
    [523.25,659.25,783.99].forEach(f=>sndBrass(c,o,f,t+.42,.95,.09));sndTone(c,o,1567.98,t+.42,.5,{v:.04,r:.4});return 2.4},
  kick:(c,o,t)=>{sndCrowd(c,o,t,1.6,.18);sndBrass(c,o,523.25,t,.14,.06);[659.25,783.99].forEach(f=>sndBrass(c,o,f,t+.16,.55,.05));return 1.3},
  them:(c,o,t)=>{sndTone(c,o,523.25,t,.35,{type:"triangle",v:.08,r:.3});sndTone(c,o,440,t+.28,.55,{type:"triangle",v:.07,r:.45});return .9},
  sub:(c,o,t)=>{sndTone(c,o,659.25,t,.5,{v:.1,r:.45});sndTone(c,o,987.77,t+.16,.6,{v:.09,r:.55});return .8},
  cheer:(c,o,t)=>{sndTone(c,o,700,t,.12,{v:.13,to:1300,r:.1});sndTone(c,o,1300,t+.09,.25,{v:.07,r:.22});return .35},
  on:(c,o,t)=>{sndTone(c,o,523.25,t,.25,{v:.09});sndTone(c,o,783.99,t+.12,.35,{v:.09,r:.3});return .5}};
function sndPlay(k){if(!SND)return 0;const c=sndCtx(),fx=SND_FX[k];if(!c||!fx||c.state!=="running")return 0;
  try{const o=c.createGain(),cp=c.createDynamicsCompressor();o.gain.value=1.4;o.connect(cp);cp.connect(c.destination);return fx(c,o,c.currentTime+.03)}catch(e){return 0}}
// which sound an event makes (rugby kicks get a shorter fanfare than a try)
function sndKind(e){if(e.k==="goal")return RUGBY&&e.t&&e.t!=="try"&&e.t!=="pt"?"kick":"goal";if(e.k==="sub")return e.on?"sub":null;return ["ko","ht","ft","them"].includes(e.k)?e.k:null}
const SND_RANK={goal:6,ft:5,ht:4,kick:3,ko:3,them:2,sub:1};
// new events since the last look, on today's games: one sound for the biggest moment, then the spoken words after it
function liveNewsCheck(){if((!SPK&&!SND)||view==="live")return;const td=todayLocal();
  matches.forEach(m=>{const ev=(m.live&&m.live.events)||[];if(!(m.id in SND_SEEN)){SND_SEEN[m.id]=ev.length;return}const from=SND_SEEN[m.id];SND_SEEN[m.id]=ev.length;
    if(m.date!==td||ev.length<=from)return;let u=0,t=0,top=null;const say=[];
    ev.forEach((e,i)=>{if(e.k==="goal"&&!RUGBY)u++;if(e.k==="them"&&!RUGBY)t++;if(i<from)return;const k=sndKind(e);if(k&&(!top||SND_RANK[k]>SND_RANK[top]))top=k;
      if(!SPK||!SPK_KINDS.includes(e.k))return;const sc=e.s||(RUGBY?null:`${u}–${t}`);const a=rpAlert(e,m,sc);if(a)say.push(spkText(a,m,sc))});
    const d=top?sndPlay(top):0;if(say.length)setTimeout(()=>say.forEach(spkSay),d*1000)})}
function sndMark(){matches.forEach(m=>{SND_SEEN[m.id]=((m.live&&m.live.events)||[]).length})}
// ---------- spoken updates: the live page reads kick-off, goals, subs, half and full time out loud (switched on per phone) ----------
const SPK_OK=typeof window!=="undefined"&&"speechSynthesis" in window&&typeof SpeechSynthesisUtterance!=="undefined";
let SPK=false,SPK_LOCK=null,SPK_UNLOCKED=false;try{SPK=SPK_OK&&localStorage.getItem(SK+".speak")==="1"}catch(e){}
const SPK_KINDS=["ko","goal","them","sub","ht","ft"];
// words for the voice: no emoji, no minute marks, the score said as "Team 2, Opposition 1", nothing about the score when scores are kept back
function spkText(a,m,sc){const US=TEAM.shortName||TEAM.name,opp=m.opp||"the opposition";let t=a.t||"",b=a.b||"";
  if(b===`${US} v ${opp}`)b="";const s=!m.hidden&&sc&&/^(\d+)\s*[–-]\s*(\d+)$/.exec(sc);if(s)b=b.replace(`${US} ${sc} ${opp}`,`${US} ${s[1]}, ${opp} ${s[2]}`);
  const clean=x=>x.replace(/[\u{1F000}-\u{1FFFF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu,"").replace(/\s*\([^)]*\)/g,"").replace(/\bGOAL\b/g,"Goal").replace(/\bTRY\b/g,"Try").replace(/ v /g," versus ").replace(/\s+/g," ").trim();
  t=clean(t);b=clean(b);return t+(b?(/[.!?]$/.test(t)?" ":". ")+b:"")}
function spkSay(txt){if(!SPK_OK||!txt)return;try{const u=new SpeechSynthesisUtterance(txt);u.lang="en-GB";u.rate=1;const v=speechSynthesis.getVoices().find(x=>/^en[-_]GB/i.test(x.lang));if(v)u.voice=v;speechSynthesis.speak(u)}catch(e){}}
async function spkWake(){try{if((SPK||SND)&&navigator.wakeLock&&!SPK_LOCK&&!document.hidden){SPK_LOCK=await navigator.wakeLock.request("screen");SPK_LOCK.addEventListener("release",()=>{SPK_LOCK=null})}}catch(e){}}
function spkBtn(m){if(!m.live||m.live.status==="ft"||m.date!==todayLocal()||(!SPK_OK&&!SND_OK))return "";
  const on=SPK||SND,hint=on?`On. Tap a button again to turn it off. Keep this page open.${SND?" On iPhone, turn silent mode off to hear the sounds.":""}`:"Hear the whistle and every goal without looking at your phone.";
  return `<div class="spk">${SND_OK?`<button class="mini${SND?" on":""}" data-snd aria-pressed="${SND}">${SND?"🔔 Match sounds on":"🔕 Match sounds"}</button>`:""}${SPK_OK?`<button class="mini${SPK?" on":""}" data-spk aria-pressed="${SPK}">${SPK?"🔊 Reading updates out loud":"🔈 Read updates out loud"}</button>`:""}<small>${hint}</small></div>`}
document.addEventListener("click",e=>{if(SPK&&!SPK_UNLOCKED&&SPK_OK){SPK_UNLOCKED=true;try{speechSynthesis.speak(new SpeechSynthesisUtterance(" "))}catch(x){}}// iPhones only allow speech after a tap
  if(SND&&!(SND_CTX&&SND_CTX.state==="running"))sndUnlock();
  if(!e.target.closest("[data-spk]"))return;SPK=!SPK;try{SPK?localStorage.setItem(SK+".speak","1"):localStorage.removeItem(SK+".speak")}catch(x){}
  if(SPK){SPK_UNLOCKED=true;sndMark();try{speechSynthesis.cancel()}catch(x){}spkSay("Spoken updates are on. You'll hear goals and subs as they happen.");spkWake();toast("🔊 Updates will be read out loud. Keep this page open.")}
  else{try{speechSynthesis.cancel()}catch(x){}if(SPK_LOCK&&!SND){SPK_LOCK.release().catch(()=>{});SPK_LOCK=null}toast("Spoken updates off.")}
  if(view==="home")refreshHomeLive();else render()});
document.addEventListener("click",e=>{if(!e.target.closest("[data-snd]"))return;SND=!SND;try{SND?localStorage.setItem(SK+".sounds","1"):localStorage.removeItem(SK+".sounds")}catch(x){}
  if(SND){sndUnlock();sndMark();const c=sndCtx();if(c&&c.state!=="running")c.resume().then(()=>sndPlay("on")).catch(()=>{});else sndPlay("on");spkWake();toast("🔔 Match sounds on: a whistle for kick-off, half time and full time, and a big cheer for every goal.")}
  else{if(SPK_LOCK&&!SPK){SPK_LOCK.release().catch(()=>{});SPK_LOCK=null}toast("Match sounds off.")}
  if(view==="home")refreshHomeLive();else render()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)spkWake()});
window.goalFlash=goalFlash;function goalFlash(n,score,t){document.querySelectorAll(".gflash").forEach(x=>x.remove());const d=document.createElement("div");d.className="gflash";d.innerHTML=`<div class="gf-in"><b>${RUGBY?({pen:"PENALTY!",drop:"DROP GOAL!",pt:"PENALTY TRY!",con:"CONVERTED!"})[t]||"TRY!":"GOAL!"}</b>${n?`<span>${esc(n)}</span>`:""}${score?`<em>${esc(score)}</em>`:""}</div>`;d.onclick=()=>d.remove();document.body.appendChild(d);try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}setTimeout(()=>d.remove(),3600)}
async function pollLive(){if(!sb||!matches.length)return;const t=todayLocal();if(!matches.some(m=>m.date===t||(m.live&&(m.live.status==="live"||m.live.status==="ht"))))return;
  try{const {data}=await sb.from("matches").select("id,us,them,live,played,assists,keepers,date"+(RUGBY?",kicks":"")).eq("date",t);
    (data||[]).forEach(r=>{if(LV&&LV.id===r.id&&view==="live")return;const raw=RAW.find(x=>x.id===r.id);if(raw)Object.assign(raw,r);if(noScores())r=maskScore(r);r=maskScorers(r);const m=matches.find(x=>x.id===r.id);if(m){if(m.us!=null&&+r.us>+m.us&&r.live&&r.live.status!=="ft"){const g=((r.live.events||[]).filter(e=>e.k==="goal").pop()||{});goalFlash(g.n,`${TEAM.shortName||TEAM.name} ${r.us}-${r.them} ${m.opp}`,g.t)}Object.assign(m,r)}});}catch(e){}
  renderTicker();if(view==="tl")render();else refreshHomeLive();liveNewsCheck()}
// ---------- supporter cheers: anyone with the link picks a ready-made cheer for the team (supabase/13_cheers.sql) ----------
// The words come from this list only (no typing), so nothing needs checking; the sender can add their own first name.
// Only ever add to the end: the database keeps each cheer's place in the list. TEAM.cheers=false turns the feature off.
const CHEER_TEXT=()=>["Good luck today! 🍀",`Come on ${TEAM.shortName||TEAM.name}! 📣`,"You've got this! 💪","Proud of you all 👏","Heads up, keep going! 🙌",`What a ${SP.goal}! 🎉`,"Great effort, team! 🌟","Enjoy every minute! 😊","Well played, all of you! ⭐",
  "Super teamwork! 🤝","Never give up! 🔥",RUGBY?"Great tackle! 💥":"Great save! 🧤","Brilliant defending! 🛡️","Brave play! 🦁","Keep smiling! 😄","Unlucky, keep trying! 💙","Second half, let's go! ⚡","We love watching you play! ❤️","Big shout from the touchline! 📢"];
let CH_ON=false,CH_MUTED=false,CHS={},CH_SEEN={},CH_BUSY=false;
async function loadCheerSettings(){if(!sb||TEAM.cheers===false)return;try{const {data,error}=await sb.from("cheer_settings").select("muted").maybeSingle();if(error)return;CH_ON=true;CH_MUTED=!!(data&&data.muted)}catch(e){}}
// cheers open a week before a game and stay open until the end of match day
function cheerOpen(m){if(!CH_ON||!m||m.practice||m.postponed)return false;const t=todayLocal(),wk=new Date(Date.now()+7*864e5).toLocaleDateString("en-CA");return m.date>=t&&m.date<=wk}
function cheerName(){try{return localStorage.getItem(SK+".cheerName")||""}catch(e){return ""}}
const cheerLine=c=>`📣 ${c.name?`<b>${esc(c.name)}</b>: `:""}${esc(CHEER_TEXT()[c.cheer]||"Come on!")}`;
function cheerCard(m){if(!cheerOpen(m))return "";if(!(m.id in CHS)){CHS[m.id]=[];setTimeout(()=>loadCheers(m.id,false))}const list=CHS[m.id];
  if(CH_MUTED)return canWrite?`<section class="card cheers" id="cheers-${esc(m.id)}"><h3>📣 Cheers</h3><p class="hint">Cheers are off for the team, so supporters can't send any and none are shown.</p><div class="btns"><button class="mini" data-cheermute="0">Turn cheers back on</button></div></section>`:"";
  const live=isLive(m),wall=list.slice(-12).reverse();
  return `<section class="card cheers" id="cheers-${esc(m.id)}"><h3>📣 ${live?"Cheer the team on":"Send a good luck cheer"}</h3>
    <p class="hint">Add your first name, then tap a cheer. It pops up on everyone's screen${live?" straight away":" and on the live page at the game"}. Cheers are for the whole team.</p>
    <label class="f">Your first name (needed for every cheer)<input type="text" id="cheerName" maxlength="20" autocomplete="given-name" value="${esc(cheerName())}" placeholder="e.g. Nana" required></label>
    <div class="chips">${CHEER_TEXT().map((t,i)=>`<button data-cheer="${i}" data-mid="${esc(m.id)}"${CH_BUSY?" disabled":""}>${esc(t)}</button>`).join("")}</div>
    ${wall.length?`<p class="hint" style="margin-top:6px"><b>${list.length} cheer${list.length===1?"":"s"}</b> so far</p><ul class="cwall">${wall.map(c=>`<li>${cheerLine(c)}${canWrite?` <button class="mini" data-cheerhide="${c.id}" data-mid="${esc(m.id)}">Hide</button>`:""}</li>`).join("")}</ul>`:`<p class="hint" style="margin-top:6px">No cheers yet. Be the first!</p>`}
    ${canWrite?`<p class="hint">Coaches: hide any cheer you don't want shown, or <button class="mini" data-cheermute="1">turn cheers off</button> for the team.</p>`:""}</section>`}
function refreshCheerCard(id){const el=document.getElementById("cheers-"+id);if(!el)return;const m=matches.find(x=>x.id===id);const h=m?cheerCard(m):"";if(!h){el.remove();return}
  const nm=document.getElementById("cheerName"),v=nm&&nm.value,f=document.activeElement===nm;el.outerHTML=h;const n2=document.getElementById("cheerName");if(n2&&v!=null){n2.value=v;if(f)n2.focus()}}
// pop new cheers up one at a time; the first load of a game just catches up quietly
let CH_Q=[];
function cheerPop(c){CH_Q.push(c);if(CH_Q.length===1)cheerNext()}
function cheerNext(){const c=CH_Q[0];if(!c)return;document.querySelectorAll(".cheerpop").forEach(x=>x.remove());const d=document.createElement("div");d.className="cheerpop";d.innerHTML=cheerLine(c);d.onclick=()=>d.remove();document.body.appendChild(d);sndPlay("cheer");
  setTimeout(()=>{d.remove();CH_Q.shift();cheerNext()},CH_Q.length>3?2200:4000)}
async function loadCheers(id,pop){if(!sb||!CH_ON)return;try{const {data,error}=await sb.rpc("cheers_for",{p_match:id});if(error)return;const list=data||[],seen=CH_SEEN[id];
  if(pop&&seen!=null)list.filter(c=>c.id>seen).forEach(cheerPop);CH_SEEN[id]=list.length?Math.max(seen||0,...list.map(c=>c.id)):(seen||0);
  const old=JSON.stringify(CHS[id]||[]);CHS[id]=list;if(JSON.stringify(list)!==old)refreshCheerCard(id)}catch(e){}}
// which game's cheers this screen shows: the live page, a match page, or Home while a game is live (never the coach's live match screen)
function cheerTargets(){if(!CH_ON)return [];if(view==="tl")return [tlMatch];if(view==="md")return [mdMatch];if(view==="home")return liveNow().filter(m=>m.live.status!=="ft").map(m=>m.id);return []}
async function pollCheers(){if(document.hidden)return;for(const id of cheerTargets()){const m=matches.find(x=>x.id===id);if(cheerOpen(m))await loadCheers(id,isLive(m)||view==="tl")}}
setInterval(pollCheers,15000);
document.addEventListener("click",async e=>{const b=e.target.closest("[data-cheer],[data-cheerhide],[data-cheermute]");if(!b||!sb)return;const d=b.dataset;
  if(d.cheermute!=null){const mu=d.cheermute==="1";if(mu&&!confirm("Turn cheers off for the team? Supporters won't be able to send any, and the ones already sent are hidden."))return;
    const {error}=await sb.from("cheer_settings").update({muted:mu}).eq("id",1);if(error){toast("Couldn't change that. Try again.");return}CH_MUTED=mu;toast(mu?"Cheers are off.":"Cheers are back on.");render();return}
  if(d.cheerhide){const {error}=await sb.rpc("hide_cheer",{p_id:+d.cheerhide});if(error){toast("Couldn't hide that cheer. Try again.");return}CHS[d.mid]=(CHS[d.mid]||[]).filter(c=>c.id!==+d.cheerhide);refreshCheerCard(d.mid);toast("Cheer hidden.");return}
  const v=voterId();if(!v){toast("This phone can't send cheers (private browsing?).");return}
  const nm=document.getElementById("cheerName"),name=nm?nm.value.trim():"";if(!name.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ' -]/g,"").trim()){toast("Add your first name first, so everyone knows who the cheer is from.");if(nm){nm.focus();nm.classList.add("need")}return}try{name?localStorage.setItem(SK+".cheerName",name):localStorage.removeItem(SK+".cheerName")}catch(x){}
  CH_BUSY=true;refreshCheerCard(d.mid);
  const {error}=await sb.rpc("send_cheer",{p_match:d.mid,p_voter:v,p_cheer:+d.cheer,p_name:name||null});CH_BUSY=false;
  if(error){refreshCheerCard(d.mid);const t=error.message||"";toast(/slow down/i.test(t)?"That's 3 cheers in 10 minutes. Have a breather and try again soon.":/off for/i.test(t)?"Cheers are off for this team.":/week before/i.test(t)?"Cheers open a week before the game.":/first name/i.test(t)?"Add your first name first, so everyone knows who the cheer is from.":/lots of/i.test(t)?"So many cheers already! Try again in a minute.":"Couldn't send that cheer. Try again.");return}
  try{localStorage.setItem(SK+".cheers",(+localStorage.getItem(SK+".cheers")||0)+1)}catch(x){}
  toast("Cheer sent! 📣");await loadCheers(d.mid,false)});
document.addEventListener("input",e=>{if(e.target.id==="cheerName")try{e.target.classList.remove("need");localStorage.setItem(SK+".cheerName",e.target.value.trim())}catch(x){}});
setInterval(pollLive,15000);setInterval(()=>{renderTicker();refreshHomeLive();if(view==="live"&&LV&&LV.plan&&!LV.plan.due&&!LV.ask&&LV.subSlot==null&&planDue()){render();return}if(view==="live"&&LV&&LV.status==="live"&&!LV.ask&&LV.subSlot==null){const b=document.querySelector(".live .board small");if(b)b.innerHTML=`<span class="lv">LIVE</span> ${minuteOf(LV)}`}},20000);
async function liveGoal(n){const m=matches.find(x=>x.id===LV.id);if(NOSC||!n){m.us=(+m.us||0)+1;addEv({k:"goal",na:1});LV.ask=null;liveSaveLocal();render();goalFlash("",`${TEAM.shortName||TEAM.name} ${m.us}-${+m.them||0} ${m.opp}`);await livePush({us:m.us});return}const pl=Object.assign({},m.played||{});pl[n]=(pl[n]||0)+1;m.played=pl;m.us=(+m.us||0)+1;addEv({k:"goal",n});LV.ask=n;liveSaveLocal();render();goalFlash(n,`${TEAM.shortName||TEAM.name} ${m.us}-${+m.them||0} ${m.opp}`);await livePush({played:pl,us:m.us})}
async function liveAssist(n){const m=matches.find(x=>x.id===LV.id);const ev=LV.events[LV.events.length-1];if(n){const a=Object.assign({},m.assists||{});a[n]=(a[n]||0)+1;m.assists=a;if(ev&&ev.k==="goal")ev.a=n}else if(ev&&ev.k==="goal")ev.na=1;LV.ask=null;liveSaveLocal();render();await livePush({assists:m.assists||{}})}
function liveFinishPlayed(m){const pl=Object.assign({},m.played||{});Object.keys(LV.mins).concat(Object.keys(LV.onSince)).forEach(n=>{if(!(n in pl))pl[n]=0});return pl}
function liveHalves(){const h={};[1,2].forEach(q=>(LV.touched[q]||[]).forEach(n=>h[n]=(h[n]||0)+1));return h}
function liveKeepers(m){const ks={};LV.events.filter(e=>e.k==="ko"||e.k==="gk").forEach(e=>{const n=e.k==="ko"?e.line[0]:e.n;if(n)ks[n]=0});if(LV.slots[0])ks[LV.slots[0]]=0;const cs=+m.them===0?1:0;Object.keys(ks).forEach(n=>ks[n]=cs);return ks}
function seasonTournaments(){return tournaments.filter(t=>seasonOf(t.date)===season)}
// ---------- league fixtures from FA Full-Time ----------
// Full-Time turns away automated readers (a Cloudflare check, Nov 2026), so the coach opens the team's Fixtures page,
// copies the table and pastes it here. The "Get fixtures" button (the "fulltime" edge function) is kept for if that changes. Rows naming the team become a list to tick; games already on the site are matched
// by date and opponent, so a kick-off time or venue that changed can be updated instead of added twice.
let FT=null;// {url, name, rows, picks:Set, busy, msg}
const FT_KEY=SK+".fulltime";
function ftStart(){let saved={};try{saved=JSON.parse(localStorage.getItem(FT_KEY)||"{}")}catch(e){}FT={url:saved.url||TEAM.fullTimeUrl||"",name:saved.name||TEAM.fullTimeName||TEAM.name||"",checked:saved.checked||"",rows:null,picks:new Set(),busy:false,msg:""};setView("ftimport")}
function ftSave(){try{localStorage.setItem(FT_KEY,JSON.stringify({url:FT.url,name:FT.name,checked:FT.checked||""}))}catch(e){}}
// coaches: a nudge on the Fixtures page when nobody on this phone has checked Full-Time for a week (league fixtures only)
function ftDue(){if(!canWrite||RUGBY)return false;let c="";try{c=(JSON.parse(localStorage.getItem(FT_KEY)||"{}")).checked||""}catch(e){}
  return !c||Date.now()-new Date(c)>6*864e5}
document.addEventListener("click",async e=>{if(view!=="md"||!canWrite)return;const t=e.target.closest("#opSave,[data-optb]");if(!t)return;
  if(t.dataset.optb){tbOpen(t.dataset.optb);return}
  const v=($("#opNote").value||"").trim().slice(0,600);t.disabled=true;try{if(v)await cnSet("opp",t.dataset.k,{t:v,at:todayLocal()});else await cnDel("opp",t.dataset.k);toast(v?"Notes saved. Only coaches can see them.":"Notes cleared.")}catch(er){toast("Couldn't save the notes. Check your signal and try again.")}render()});
// date|kick-off|venue: when these change on an upcoming game, parents with alerts on are told (notify: fixture)
const fxSig=m=>[m.date||"",String(m.ko||"").trim(),String(m.venue||"").trim()].join("|");
function fxTell(id,was){alSend({fixture:{match:id,was}}).then(r=>{if(r!=null&&r>0)toast(`Parents with alerts on have been told about the change.`)})}
const ftDate=c=>{const m=/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(c||"");if(!m)return null;const y=m[3].length===2?"20"+m[3]:m[3];return `${y}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`};
const ftTime=c=>{const m=/\b(\d{1,2})[:.](\d{2})\b/.exec(c||"");return m?`${m[1].padStart(2,"0")}:${m[2]}`:""};
// Full-Time names are long ("Whickham F.C. Youth U11 Girls Phoenix"), ours short ("Whickham Phoenix"): the same team when
// every word of the shorter name (2+ words) is in the longer one, ignoring F.C., age groups like U11 and plurals
const oppWords=n=>oppKey(n).split(" ").filter(w=>w.length>1&&!/^u\d+s?$/.test(w)).map(w=>w.length>3?w.replace(/s$/,""):w);
function sameOpp(a,b){const x=oppKey(a),y=oppKey(b);if(!x||!y)return false;if(x===y||x.includes(y)||y.includes(x))return true;
  let p=oppWords(a),q=oppWords(b);if(p.length>q.length)[p,q]=[q,p];return p.length>=2&&p.every(w=>q.includes(w))}
const ftSame=sameOpp;
// one row of cells -> {date, ko, opp, ha, venue, comp} when our team is playing in it
function ftParse(cells,name){cells=cells.map(c=>String(c||"").trim());const dc=cells.findIndex(c=>ftDate(c));if(dc<0)return null;
  const date=ftDate(cells[dc]),ko=ftTime(cells[dc])||ftTime(cells[dc+1]||"");const me=oppKey(name);
  const rest=cells.map((c,i)=>({c,i})).filter(x=>x.i!==dc&&x.c&&!/^(v|vs|v\.|-)$/i.test(x.c)&&!ftDate(x.c)&&!/^\d{1,2}[:.]\d{2}$/.test(x.c)&&!/^(l|c|f|cup|league|friendly)$/i.test(x.c)&&!/^\d+\s*-\s*\d+$/.test(x.c));
  const us=rest.findIndex(x=>me&&oppKey(x.c).includes(me));if(us<0)return null;
  const other=us>0&&rest[us-1].i>dc?rest[us-1]:rest[us+1];if(!other)return null;
  const home=other.i>rest[us].i,after=rest.filter(x=>x.i>Math.max(other.i,rest[us].i));
  const compCell=cells.find(c=>/cup|trophy|shield|plate/i.test(c)),fr=cells.some(c=>/^f$|friendly/i.test(c));
  return {date,ko,opp:other.c.replace(/\s+/g," "),ha:home?"H":"A",venue:(after[0]&&!/cup|division|league|trophy/i.test(after[0].c)?after[0].c:""),comp:compCell?"Cup":fr?"Friendly":"League"}}
// the name on Full-Time is often the club's ("Newton Aycliffe Youth Football Club U11"), not the site's ("Newton Aycliffe Pumas"):
// if the name given finds nothing, try TEAM.fullTimeName, the club's name and the team's name, and use the first that does
function ftName(rows,name){const c=[...new Set([name,TEAM.fullTimeName,TEAM.club&&TEAM.club.name,TEAM.name,String(TEAM.name||"").split(" ").slice(0,2).join(" ")].filter(Boolean))];return c.find(n=>rows.some(r=>ftParse(r,n)))||name}
function ftRows(rows,name){rows=rows||(FT&&FT.rows);name=name||(FT&&FT.name);if(!rows)return [];name=ftName(rows,name);if(FT&&rows===FT.rows&&FT.name!==name){FT.name=name}const seen=new Set();return rows.map(r=>ftParse(r,name)).filter(Boolean).filter(f=>{const k=f.date+"|"+oppKey(f.opp);if(seen.has(k))return false;seen.add(k);return true})
  .map(f=>{const ex=matches.find(m=>m.date===f.date&&ftSame(m.opp,f.opp))||matches.find(m=>!result(m)&&ftSame(m.opp,f.opp)&&m.comp===f.comp&&Math.abs(new Date(m.date)-new Date(f.date))<15*864e5&&m.date!==f.date);
    const change=ex&&!result(ex)?[ex.date!==f.date?"date":"",f.ko&&ex.ko!==f.ko?"kick-off":"",f.venue&&!sameVenue(ex.venue,f.venue)?"venue":"",f.opp&&ex.opp!==f.opp?"name":""].filter(Boolean):[];
    return Object.assign(f,{key:f.date+"|"+oppKey(f.opp),ex,change,state:!ex?"new":change.length?"changed":"same"})}).filter(f=>f.date>=todayLocal()||f.state!=="same")}
// Full-Time's own code snippet (TEAM.fullTimeSnippet, the lrcode a league or club Full-Time admin makes for club websites).
// It loads in this browser exactly as it would on any club website, inside a hidden frame, and the fixtures table it
// draws is read like a pasted one. Resolves {rows, text}; rejects when Full-Time doesn't answer.
function ftSnippet(code){return new Promise((res,rej)=>{code=String(code||"");if(!/^\d{5,12}$/.test(code))return rej(new Error("No Full-Time snippet for this team."));
  const f=document.createElement("iframe");f.setAttribute("aria-hidden","true");f.tabIndex=-1;f.style.cssText="position:absolute;left:-9999px;top:0;width:900px;height:600px;border:0";
  f.srcdoc=`<!doctype html><html><body><div id="lrep${code}">Data loading....</div><script>var lrcode='${code}'<\/script><script src="https://fulltime.thefa.com/client/api/cs1.js"><\/script></body></html>`;
  let n=0,t=null;const done=(v,e)=>{clearInterval(t);f.remove();e?rej(e):res(v)};
  const cells=el=>[...el.children].map(c=>(c.innerText||c.textContent||"").replace(/\s+/g," ").trim());
  t=setInterval(()=>{n++;let d=null;try{d=f.contentDocument}catch(e){}const box=d&&d.getElementById("lrep"+code);
    if(box&&!/Data loading/i.test(box.textContent||"")){const text=(box.innerText||box.textContent||"").trim();
      let rows=[...box.querySelectorAll("tr")].map(cells).filter(r=>r.some(c=>ftDate(c)));
      if(!rows.length)rows=text.split(/\n+/).filter(l=>ftDate(l)).map(l=>l.split(/\t|\s{2,}|\s+(?=v\s)|(?<=\sv)\s+/i));
      if(rows.length||n>16)return done({rows,text:text.slice(0,3000)})}
    if(n>40)done(null,new Error("Full-Time didn't answer."))},500);
  document.body.appendChild(f)})}
// every phone with the site open (parents too, not only coaches) checks the team's snippet by itself, at most every 2 hours,
// and hands what Full-Time shows to the ftwatch function, which updates moved dates, kick-offs and venues of games already
// on the site and tells parents (a coach's phone at once, otherwise once two phones agree). So a game moved on Full-Time
// is put right even when no coach signs in. New games still wait for a coach to tick them in Import.
// what an import changes on a game we already have: date, kick-off, venue, and the opponent's name as Full-Time writes it
// (Sean, 5 Nov: always use the Full-Time name). The opponent's logo carries over (badge() matches similar names).
const sameVenue=(a,b)=>String(a||"").toLowerCase().replace(/[^a-z0-9]/g,"")===String(b||"").toLowerCase().replace(/[^a-z0-9]/g,"");
function ftUpd(f){const b={date:f.date};if(f.ko)b.ko=f.ko;if(f.venue&&!sameVenue(f.venue,f.ex.venue))b.venue=f.venue;if(f.opp&&f.opp!==f.ex.opp)b.opp=f.opp;return b}
async function ftAuto(){const code=TEAM.fullTimeSnippet;if(RUGBY||!code||!sb||window.DEMO)return;let last=0;try{last=+localStorage.getItem(FT_KEY+".auto")||0}catch(e){}
  if(Date.now()-last<2*36e5)return;try{localStorage.setItem(FT_KEY+".auto",String(Date.now()))}catch(e){}
  let r;try{r=await ftSnippet(code)}catch(e){return}if(!r.rows.length)return;
  let saved={};try{saved=JSON.parse(localStorage.getItem(FT_KEY)||"{}")}catch(e){}const name=saved.name||TEAM.fullTimeName||TEAM.name||"";
  const names=[...new Set([name,TEAM.fullTimeName,TEAM.club&&TEAM.club.name,TEAM.name,String(TEAM.name||"").split(" ").slice(0,2).join(" ")].filter(Boolean))];
  let srv=null;try{const {data,error}=await sb.functions.invoke("ftwatch",{body:fnBody({names,rows:r.rows})});if(!error&&data&&!data.error)srv=data}catch(e){}
  if(!canWrite)return;   // a parent's phone: the server does the rest, and the change arrives on the page by itself
  const list=ftRows(r.rows,name),nw=list.filter(f=>f.state==="new").length;let n=srv?srv.changed||0:0;
  if(!srv)for(const f of list.filter(f=>f.state==="changed")){try{const b=ftUpd(f);await db.collection("matches").doc(f.ex.id).update(b);if(!f.ex.postponed&&fxSig(Object.assign({},f.ex,b))!==fxSig(f.ex))fxTell(f.ex.id,fxSig(f.ex));n++}catch(e){}}
  try{saved.checked=new Date().toISOString();saved.newOnFT=nw;localStorage.setItem(FT_KEY,JSON.stringify(saved))}catch(e){}
  if(n||nw){toast([n?`Full-Time: ${n} game${n>1?"s":""} moved, now updated on the site.`:"",nw?`${nw} new fixture${nw>1?"s":""} on Full-Time to add (Fixtures > Import).`:""].filter(Boolean).join(" "));if(view==="fixtures"||view==="home")render()}}
async function ftFromSnippet(){FT.name=$("#ft-name").value.trim();FT.busy=true;FT.msg="";render();
  try{const r=await ftSnippet(TEAM.fullTimeSnippet);FT.rows=r.rows;FT.picks=new Set(ftRows().filter(f=>f.state!=="same").map(f=>f.key));
    if(r.rows.length){FT.checked=new Date().toISOString();ftSave()}else FT.msg=`Full-Time answered but showed no fixtures${r.text?`: "${r.text.slice(0,160)}…"`:""}. Paste the table instead.`}
  catch(e){FT.msg=`Couldn't load Full-Time (${e.message}) Paste the table instead.`}finally{FT.busy=false;render()}}
function ftView(){if(!canWrite||!FT)return `<div class="card empty">Coaches only.</div>`;const list=ftRows();
  return `<section class="card stack"><h2>📥 Import league fixtures</h2>
    <p class="hint" style="margin:0">Use this whenever the league moves a game. 1. Open your team's <b>Fixtures</b> page on FA Full-Time. 2. Select the whole fixtures table and copy it. 3. Paste it below. New games are added, and any date, venue or kick-off that changed is updated. Parents with alerts on get told about changes.</p>
    ${TEAM.fullTimeSnippet?`<div class="btns"><button class="btn gold" id="ftSnip"${FT.busy?" disabled":""}>${FT.busy?"Reading Full-Time…":"Get fixtures from Full-Time"}</button></div><p class="hint" style="margin:0">The site also checks Full-Time by itself every couple of hours whenever anyone has it open, parents included, and updates moved games and tells parents straight away.</p>`:""}
    ${FT.url?`<div class="btns"><a class="btn ghost" href="${esc(FT.url)}" target="_blank" rel="noopener">Open our Full-Time fixtures ↗</a></div>`:""}
    <label class="f">Your team's name on Full-Time<input type="text" id="ft-name" value="${esc(FT.name)}"></label>
    <textarea id="ft-paste" rows="6" style="width:100%" placeholder="Paste the fixtures table here"></textarea><div class="btns" style="margin-top:6px"><button class="btn gold" id="ftPaste">Check for changes</button></div>
    ${FT.checked?`<p class="hint" style="margin:0">Last checked on this phone ${esc(ukDate(FT.checked,{weekday:"long"}))}.</p>`:""}
    <details><summary>Our Full-Time fixtures page address</summary><label class="f">Saved so the button above opens it<input type="url" id="ft-url" value="${esc(FT.url)}" placeholder="https://fulltime.thefa.com/fixtures.html?..."></label></details>
    ${FT.msg?`<div class="note">${esc(FT.msg)}</div>`:""}</section>
  ${FT.rows?`<section class="card stack"><h3>${list.length?`${list.length} fixture${list.length>1?"s":""} for ${esc(FT.name)}`:"Nothing found"}</h3>${list.length?`
    <div class="av">${list.map(f=>`<label class="row" style="cursor:pointer;align-items:flex-start"><span><input type="checkbox" data-ftpick="${esc(f.key)}"${f.state==="same"?" disabled":FT.picks.has(f.key)?" checked":""} style="width:20px;height:20px;vertical-align:-4px;margin-right:8px"><b>${esc(shortDay(f.date))}</b> ${f.ha==="A"?"at":"v"} ${esc(f.opp)}<br><span class="hint">${[f.ko?f.ko+" KO":"KO TBC",f.venue,f.comp!=="League"?f.comp:""].filter(Boolean).map(esc).join(" · ")}</span></span><span class="pill">${f.state==="new"?"New":f.state==="changed"?`Update ${f.change.join(", ")}`:"Already on the site"}</span></label>`).join("")}</div>
    <div class="btns"><button class="btn gold" id="ftImport">Add or update ticked fixtures</button><button class="mini" id="ftAll">Tick all new and changed</button></div>`:`<p class="hint">No rows with "${esc(FT.name)}" in them. Check your team's name matches Full-Time exactly.</p>`}</section>`:""}`}
async function ftFetch(){FT.url=$("#ft-url").value.trim();FT.name=$("#ft-name").value.trim();ftSave();
  if(!/^https:\/\/fulltime\.thefa\.com\//.test(FT.url)){FT.msg="Paste the address of a Full-Time page (it starts https://fulltime.thefa.com/).";render();return}
  FT.busy=true;FT.msg="";render();
  try{const {data,error}=await sb.functions.invoke("fulltime",{body:{url:FT.url}});if(error||!data||data.error)throw new Error((data&&data.error)||"");FT.rows=data.rows||[];FT.picks=new Set(ftRows().filter(f=>f.state!=="same").map(f=>f.key))}
  catch(e){FT.msg=`Couldn't read Full-Time${e.message?`: ${e.message}`:""}. Try pasting the table instead.`}finally{FT.busy=false;render()}}
function ftPasted(){FT.name=$("#ft-name").value.trim();const u=($("#ft-url")||{}).value;if(u!=null&&(!u.trim()||/^https:\/\/fulltime\.thefa\.com\//.test(u.trim())))FT.url=u.trim();const t=$("#ft-paste").value;
  FT.rows=t.split(/\r?\n/).map(l=>l.includes("\t")?l.split("\t"):l.split(/\s{2,}|\s+(?=v\s)|(?<=\sv)\s+/i)).filter(r=>r.some(c=>ftDate(c)));FT.picks=new Set(ftRows().filter(f=>f.state!=="same").map(f=>f.key));FT.msg=FT.rows.length?"":"Couldn't find any dates in that. Copy the whole fixtures table.";if(FT.rows.length){FT.checked=new Date().toISOString()}ftSave();render()}
async function ftImport(){const list=ftRows().filter(f=>FT.picks.has(f.key)&&f.state!=="same");if(!list.length){toast("Tick at least one fixture.");return}let n=0;
  for(const f of list){try{if(f.ex){const b=ftUpd(f);await db.collection("matches").doc(f.ex.id).update(b);if(!result(f.ex)&&!f.ex.postponed&&fxSig(Object.assign({},f.ex,b))!==fxSig(f.ex))fxTell(f.ex.id,fxSig(f.ex))}
    else{const b=Object.assign({},(({id,...x})=>x)(blankForm()),{date:f.date,ko:f.ko,opp:f.opp,ha:f.ha,venue:f.venue,comp:f.comp,us:null,them:null,potm:null,check:"",updated:new Date().toISOString()});delete b.saves;delete b.gk;b.postponed=false;await db.collection("matches").doc(`${f.date}-${slug(f.opp)}-${Math.random().toString(36).slice(2,6)}`).set(b)}n++}catch(e){}}
  toast(n===list.length?`Done: ${n} fixture${n>1?"s":""} added or updated.`:`${n} of ${list.length} saved. Try the rest again.`);FT=null;setView("fixtures")}
// ---------- import results (and fixtures) from a spreadsheet (coaches) ----------
// Sean, 24 Nov 2026: coaches who kept their season in Excel, Google Sheets or Numbers bring it in themselves. They pick a
// file (.xlsx, .xls, .csv, or the site's own "results as a spreadsheet" backup) or copy the cells and paste them. Each column
// is matched to a field by its heading (the coach can change any of them), every row is shown with what will happen, and
// only the ticked rows are saved. A game already on the site (same date, same opponent) gets its score and scorers
// filled in; anything else becomes a new game. Scorers ("Daisy 2, Chloe") go in as goals; appearances are marked as not
// recorded (apps=false), because a spreadsheet rarely says who played. Nothing is ever deleted.
let SS=null;// {rows:[[cells]], head:bool, map:{field:col}, picks:Set, msg, busy, file}
const SS_FIELDS=[["date","Date",1],["opp","Opponent",1],["ha","Home or away"],["score","Score (e.g. 3-1, ours first)"],["us","Our goals"],["them","Their goals"],["comp","Competition"],["scorers","Scorers"],["potm",POTM.replace(/^./,c=>c.toUpperCase())],["ko","Kick-off"],["venue","Venue"],["notes","Notes"]];
const SS_GUESS={date:/^(date|day|match date|when)$/,opp:/^(opp|opponent|opponents|opposition|vs|v|versus|against team|team played|played against|teams?)$/,ha:/^(h\/a|ha|home\/away|home or away|h or a|venue type|where)$/,
  score:/^(score|result|final score|ft|full time|scoreline)$/,us:/^(us|for|our goals|our score|scored|gf|goals for|f|home goals|we scored)$/,them:/^(them|agst|against|their goals|their score|conceded|ga|goals against|a|opp goals|they scored)$/,
  comp:/^(comp|competition|type|league\/cup|match type|game type)$/,scorers:/^(scorers?|goalscorers?|goals|who scored|goal scorers?)$/,potm:/^(potm|player of the match|motm|man of the match|star player|player of the game|pom)$/,
  ko:/^(ko|kick ?off|kick-off|time)$/,venue:/^(venue|ground|pitch|location)$/,notes:/^(notes?|comments?|report|match notes)$/};
const ssNorm=s=>String(s??"").trim();
// dd/mm/yyyy, d/m/yy, yyyy-mm-dd, "Sat 12 Oct 2026", "12 October", "12-Oct-26" and Excel day numbers -> yyyy-mm-dd
function ssDate(v){const s=ssNorm(v);if(!s)return null;let m;
  if(m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))return `${m[1]}-${m[2].padStart(2,"0")}-${m[3].padStart(2,"0")}`;
  if(m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/.exec(s)){const y=m[3].length===2?"20"+m[3]:m[3];if(+m[2]>12||+m[1]>31)return null;return `${y}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`}
  if(/^\d{5}(\.\d+)?$/.test(s)&&+s>40000&&+s<60000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(+s)*864e5);return d.toISOString().slice(0,10)}
  if(m=/(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([A-Za-z]{3,9})\.?(?:[\s\-,]+(\d{2,4}))?/.exec(s)){const mo=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[2].slice(0,3).toLowerCase());if(mo<0)return null;
    let y=m[3]?(m[3].length===2?"20"+m[3]:m[3]):null;if(!y){const s0=+String(season||seasonOf(todayLocal())).slice(0,4);y=String(mo>=6?s0:s0+1)}
    return `${y}-${String(mo+1).padStart(2,"0")}-${m[1].padStart(2,"0")}`}
  return null}
const ssScore=s=>{const m=/(\d+)\s*[-–:]\s*(\d+)/.exec(ssNorm(s));return m?[+m[1],+m[2]]:null};
const ssNum=s=>{const t=ssNorm(s);return /^\d{1,2}$/.test(t)?+t:null};
// "Daisy 2, Chloe; Amara (2)" or "Daisy x2" or "Daisy, Daisy, Chloe" -> {Daisy:2, Chloe:1, Amara:2}, names matched to the squad
function ssScorers(s){const out={},squad=players.map(p=>p.name);ssNorm(s).split(/[,;&+\n]|\band\b/i).map(x=>x.trim()).filter(Boolean).forEach(x=>{
  let n=1;const m=/^(.*?)[\s(x×]*(\d{1,2})\)?$/i.exec(x);let name=x;if(m&&m[1].trim()){name=m[1].trim();n=+m[2]}
  name=name.replace(/\(.*?\)|\bpen(alty)?\b|\bog\b/gi,"").trim();if(!name||/^(none|-|n\/a|og|own goal)$/i.test(name))return;
  const k=name.toLowerCase(),hit=squad.find(p=>p.toLowerCase()===k)||squad.find(p=>p.toLowerCase().split(" ")[0]===k.split(" ")[0]);name=hit||name.replace(/\b\w/g,c=>c.toUpperCase());
  out[name]=(out[name]||0)+n});return out}
function ssGuess(rows){const head=rows[0]||[],h=head.map(c=>ssNorm(c).toLowerCase().replace(/[?:.]/g,"").replace(/\s+/g," ")),map={};
  const isHead=h.filter(x=>x&&!ssDate(x)&&!/^\d/.test(x)).length>=2&&!head.some(c=>ssDate(c));
  if(isHead)Object.entries(SS_GUESS).forEach(([f,re])=>{const i=h.findIndex((x,j)=>re.test(x)&&!Object.values(map).includes(j));if(i>=0)map[f]=i});
  const body=isHead?rows.slice(1):rows,col=i=>body.slice(0,30).map(r=>ssNorm(r[i]));const n=Math.max(...rows.map(r=>r.length),0);
  const free=i=>!Object.values(map).includes(i);
  if(map.date==null){for(let i=0;i<n;i++)if(free(i)&&col(i).filter(ssDate).length>=Math.max(1,col(i).filter(Boolean).length*.6)){map.date=i;break}}
  if(map.score==null&&map.us==null){for(let i=0;i<n;i++)if(free(i)&&col(i).filter(c=>/^\d+\s*[-–:]\s*\d+$/.test(c)).length>=Math.max(1,col(i).filter(Boolean).length*.6)){map.score=i;break}}
  if(map.ha==null){for(let i=0;i<n;i++)if(free(i)&&col(i).filter(Boolean).length&&col(i).filter(Boolean).every(c=>/^(h|a|n|home|away|neutral)$/i.test(c))){map.ha=i;break}}
  if(map.opp==null){let best=-1,bl=0;for(let i=0;i<n;i++){if(!free(i))continue;const c=col(i).filter(Boolean);const ok=c.filter(x=>/[a-z]{3}/i.test(x)&&!ssDate(x)&&!/^(h|a|home|away|w|d|l|win|draw|loss|lost|won|league|cup|friendly)$/i.test(x));
    const len=ok.reduce((a,x)=>a+x.length,0)/(ok.length||1);if(ok.length>=c.length*.6&&ok.length&&len>bl&&len<45){best=i;bl=len}}if(best>=0)map.opp=best}
  return {head:isHead,map}}
function ssRow(r){const g=f=>SS.map[f]==null?"":ssNorm(r[SS.map[f]]);const date=ssDate(g("date"));let opp=g("opp").replace(/^(v|vs|v\.|versus)\s+/i,"").replace(/\s+/g," ");if(!date||!opp)return null;
  let ha=g("ha");ha=/^a/i.test(ha)?"A":/^n/i.test(ha)?"N":/^h/i.test(ha)?"H":"";
  // "(A)" or "away" written in the opponent cell
  const hm=/\s*[\[(](h|a|home|away)[\])]\s*$/i.exec(opp);if(hm){if(!ha)ha=/^a/i.test(hm[1])?"A":"H";opp=opp.slice(0,hm.index).trim()}
  let us=null,them=null;const sc=ssScore(g("score"));if(sc)[us,them]=sc;if(SS.map.us!=null&&ssNum(g("us"))!=null)us=ssNum(g("us"));if(SS.map.them!=null&&ssNum(g("them"))!=null)them=ssNum(g("them"));if(us==null||them==null)us=them=null;
  let comp=g("comp");comp=/cup|trophy|shield|plate|vase/i.test(comp)?"Cup":/friend/i.test(comp)?"Friendly":/tourn|festival/i.test(comp)?"Friendly":comp||!g("comp")?"League":"League";
  const goals=ssScorers(NOSC?"":g("scorers")),ko=ftTime(g("ko"));
  const ex=matches.find(m=>m.date===date&&sameOpp(m.opp,opp));
  let state="new",what=[];if(ex){if(us!=null&&(ex.us!==us||ex.them!==them))what.push(result(ex)?"change score":"add score");
    if(Object.keys(goals).length&&!Object.keys(played(ex)).some(n=>played(ex)[n]>0))what.push("add scorers");if(g("potm")&&!ex.potm)what.push(POTM||"POTM");if(g("notes")&&!ex.notes)what.push("notes");
    state=what.length?"update":"same"}
  return {key:date+"|"+oppKey(opp),date,opp,ha:ha||"H",us,them,comp,goals,potm:g("potm").slice(0,40),ko,venue:g("venue").slice(0,120),notes:g("notes").slice(0,600),ex,state,what}}
function ssList(){if(!SS||!SS.rows)return [];const seen=new Set();return (SS.head?SS.rows.slice(1):SS.rows).map(ssRow).filter(Boolean).filter(f=>{if(seen.has(f.key))return false;seen.add(f.key);return true}).sort((a,b)=>a.date.localeCompare(b.date))}
function ssStart(){SS={rows:null,head:false,map:{},picks:new Set(),msg:"",busy:false,file:""};setView("ssimport")}
function ssLoad(rows,file){rows=rows.map(r=>(r||[]).map(ssNorm)).filter(r=>r.some(Boolean));if(!rows.length){SS.msg="That looks empty. Check you picked the sheet with your games on it.";render();return}
  const g=ssGuess(rows);Object.assign(SS,{rows,head:g.head,map:g.map,file:file||"",msg:""});SS.picks=new Set(ssList().filter(f=>f.state!=="same").map(f=>f.key));render()}
// CSV with quotes, commas or semicolons; pasted cells come tab-separated
function ssCsv(t){t=String(t||"").replace(/^﻿/,"");const tab=t.includes("\t"),sep=tab?"\t":(t.split("\n")[0].split(";").length>t.split("\n")[0].split(",").length?";":",");
  const rows=[];let row=[],cell="",q=false;for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"'&&!cell)q=true;else if(c===sep){row.push(cell);cell=""}else if(c==="\n"||c==="\r"){if(c==="\r"&&t[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell=""}else cell+=c}
  if(cell||row.length){row.push(cell);rows.push(row)}return rows}
// a spreadsheet cell as text: real dates (Excel keeps them as dates) become yyyy-mm-dd, so 6/9 is never read the American way
const ssCell=c=>c instanceof Date?(isNaN(c)?"":new Date(c.getTime()+12*36e5).toISOString().slice(0,10)):c==null?"":String(c);
function ssXlsxLib(){return window.XLSX?Promise.resolve(window.XLSX):new Promise((res,rej)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";s.onload=()=>res(window.XLSX);s.onerror=()=>rej(new Error("load"));document.head.appendChild(s)})}
async function ssFile(f){if(!f)return;SS.busy=true;SS.msg="";render();
  try{if(/\.(csv|txt|tsv)$/i.test(f.name)){ssLoad(ssCsv(await f.text()),f.name)}
    else{const X=await ssXlsxLib(),wb=X.read(await f.arrayBuffer(),{cellDates:true});
      // the sheet with the most rows that have a date in them
      let best=null,bn=-1;wb.SheetNames.forEach(n=>{const r=X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:""}).map(row=>row.map(ssCell));const k=r.filter(x=>x.some(c=>ssDate(c))).length;if(k>bn){bn=k;best=r}});
      ssLoad(best||[],f.name)}}
  catch(e){SS.msg=/load/.test(e.message)?"Couldn't open that file type here (no signal?). Save it as CSV, or copy the cells and paste them below.":"Couldn't read that file. Save it as CSV, or copy the cells and paste them below."}
  finally{SS.busy=false;render()}}
function ssView(){if(!canWrite||!SS)return `<div class="card empty">Coaches only.</div>`;const list=ssList(),n=SS.rows?Math.max(...SS.rows.map(r=>r.length)):0,hdr=SS.rows&&SS.head?SS.rows[0]:null;
  const colName=i=>hdr&&hdr[i]?hdr[i]:`Column ${String.fromCharCode(65+i)}`;const sample=i=>{const r=(SS.head?SS.rows.slice(1):SS.rows).find(x=>ssNorm(x[i]));return r?ssNorm(r[i]).slice(0,24):""};
  const newPl=[...new Set(list.filter(f=>SS.picks.has(f.key)).flatMap(f=>Object.keys(f.goals)).filter(n=>!players.some(p=>p.name===n)))];
  return `<section class="card stack"><h2>📊 Import from a spreadsheet</h2>
    <p class="hint" style="margin:0">Kept your games in Excel, Google Sheets or Numbers? Bring them in here: results, scorers and fixtures. One row per game, with at least a <b>date</b> and the <b>opponent</b>. Scores can be one column (<i>3-1</i>, ours first) or two. Nothing on the site is deleted, and you see every game before it's saved.</p>
    <label class="f">Pick the file (.xlsx, .xls or .csv)<input type="file" id="ss-file" accept=".xlsx,.xls,.xlsm,.ods,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"></label>
    <details${SS.rows?"":" open"}><summary>Or copy the cells and paste them</summary><textarea id="ss-paste" rows="6" style="width:100%" placeholder="Select the rows in your spreadsheet (headings too), copy, and paste here"></textarea><div class="btns" style="margin-top:6px"><button class="btn gold" id="ssPaste">Read these</button></div></details>
    ${SS.busy?`<p class="hint">Reading the file…</p>`:""}${SS.msg?`<div class="note">${esc(SS.msg)}</div>`:""}</section>
  ${SS.rows?`<section class="card stack"><h3>Which column is which?</h3><p class="hint" style="margin:0">${SS.file?`From <b>${esc(SS.file)}</b>. `:""}We've had a guess from the headings. Change any that are wrong.</p>
    <div class="grid2">${SS_FIELDS.filter(([f])=>!NOSC||f!=="scorers").map(([f,l,req])=>`<label class="f">${esc(l)}${req?" *":""}<select data-ssmap="${f}"><option value="">(not in my sheet)</option>${Array.from({length:n},(_,i)=>`<option value="${i}"${SS.map[f]===i?" selected":""}>${esc(colName(i))}${sample(i)?` · e.g. ${esc(sample(i))}`:""}</option>`).join("")}</select></label>`).join("")}</div>
    <label class="row" style="cursor:pointer"><span>The first row is headings</span><input type="checkbox" id="ss-head"${SS.head?" checked":""} style="width:20px;height:20px"></label></section>
  <section class="card stack"><h3>${list.length?`${list.length} game${list.length>1?"s":""} found`:"No games found yet"}</h3>${list.length?`
    <div class="av">${list.map(f=>`<label class="row" style="cursor:pointer;align-items:flex-start"><span><input type="checkbox" data-sspick="${esc(f.key)}"${f.state==="same"?" disabled":SS.picks.has(f.key)?" checked":""} style="width:20px;height:20px;vertical-align:-4px;margin-right:8px"><b>${esc(shortDay(f.date))}</b> ${f.ha==="A"?"at":"v"} ${esc(f.opp)}${f.us!=null?` <b>${f.us}-${f.them}</b>`:""}<br><span class="hint">${[f.comp!=="League"?f.comp:"",Object.entries(f.goals).map(([k,v])=>k+(v>1?" "+v:"")).join(", "),f.potm?`${POTM||"POTM"}: ${f.potm}`:""].filter(Boolean).map(esc).join(" · ")}</span></span><span class="pill">${f.state==="new"?(f.us!=null?"New result":f.date>=todayLocal()?"New fixture":"New game"):f.state==="update"?esc(f.what.join(", ")):"Already on the site"}</span></label>`).join("")}</div>
    ${newPl.length?`<div class="note">Not in your squad yet: <b>${esc(newPl.join(", "))}</b>. Their goals still count. Add them on the Players page if they're in the team (check the spelling matches).</div>`:""}
    <div class="btns"><button class="btn gold" id="ssImport">Save ticked games</button><button class="mini" id="ssAll">Tick all</button><button class="mini" id="ssNone">Untick all</button></div>`:`<p class="hint">Every game needs a date and an opponent. Check those two columns are set above.</p>`}</section>`:""}`}
async function ssImport(){const list=ssList().filter(f=>SS.picks.has(f.key)&&f.state!=="same");if(!list.length){toast("Tick at least one game.");render();return}let n=0;
  for(const f of list){try{const now=new Date().toISOString();
    if(f.ex){const b={updated:now};if(f.us!=null){b.us=f.us;b.them=f.them}
      if(Object.keys(f.goals).length&&!Object.keys(played(f.ex)).some(k=>played(f.ex)[k]>0)){const p=Object.assign({},played(f.ex));Object.entries(f.goals).forEach(([k,v])=>p[k]=v);b.played=p;if(!Object.keys(played(f.ex)).length)b.apps=false}
      if(f.potm&&!f.ex.potm)b.potm=f.potm;if(f.notes&&!f.ex.notes)b.notes=f.notes;await db.collection("matches").doc(f.ex.id).update(b)}
    else{const b=Object.assign({},(({id,...x})=>x)(blankForm()),{date:f.date,ko:f.ko,opp:f.opp,ha:f.ha,venue:f.venue,comp:f.comp,us:f.us,them:f.them,potm:f.potm||null,notes:f.notes,played:f.goals,apps:false,check:"",updated:now});
      delete b.saves;delete b.gk;b.postponed=false;await db.collection("matches").doc(`${f.date}-${slug(f.opp)}-${Math.random().toString(36).slice(2,6)}`).set(b)}n++}catch(e){}}
  toast(n===list.length?`Done: ${n} game${n>1?"s":""} saved.`:`${n} of ${list.length} saved. Try the rest again.`);const past=list.some(f=>f.us!=null||f.date<todayLocal());SS=null;setView(past?"results":"fixtures")}
document.addEventListener("change",e=>{if(view!=="ssimport"||!SS)return;const t=e.target;
  if(t.id==="ss-file"){ssFile(t.files&&t.files[0]);return}
  if(t.dataset.ssmap){const f=t.dataset.ssmap;if(t.value==="")delete SS.map[f];else{const v=+t.value;Object.keys(SS.map).forEach(k=>{if(SS.map[k]===v)delete SS.map[k]});SS.map[f]=v}SS.picks=new Set(ssList().filter(x=>x.state!=="same").map(x=>x.key));render();return}
  if(t.id==="ss-head"){SS.head=t.checked;SS.picks=new Set(ssList().filter(x=>x.state!=="same").map(x=>x.key));render();return}
  if(t.dataset.sspick){t.checked?SS.picks.add(t.dataset.sspick):SS.picks.delete(t.dataset.sspick)}});
document.addEventListener("click",e=>{const t=e.target.closest("button");if(!t)return;
  if(t.dataset.ssstart!=null&&canWrite){ssStart();return}
  if(view!=="ssimport"||!SS)return;
  if(t.id==="ssPaste"){const v=($("#ss-paste")||{}).value||"";ssLoad(ssCsv(v),"");return}
  if(t.id==="ssImport"){t.disabled=true;ssImport();return}
  if(t.id==="ssAll"){ssList().filter(f=>f.state!=="same").forEach(f=>SS.picks.add(f.key));render();return}
  if(t.id==="ssNone"){SS.picks.clear();render();return}});
// Weekly training in the Fixtures list: one slim row per session for the next four weeks, so parents can say if their
// child is coming right there (same answers as the Training page and ?tavail, public.training_availability).
// Weeks off show as "No training". Hidden when a competition filter is on or another season is picked.
// A coach who is also a parent picks their own child once on this phone, and gets that child's Yes/Maybe/No in each
// training row as well as the counts (coaches sign in by email, so they have no family-code link to a child).
const coachKid=()=>{let n=null;try{n=localStorage.getItem(SK+"-coachkid")}catch(e){}return n&&players.some(p=>p.current&&p.name===n)?n:null};
document.addEventListener("change",e=>{if(e.target.id!=="coachName"||!canWrite)return;const v=e.target.value.trim().slice(0,40),c=CTEAM.find(x=>x.email===myCoachEmail());
  sb.rpc("set_my_coach_name",{p_name:v}).then(({error})=>{if(error){toast("Couldn't save your name. Try again.");return}if(c)c.name=v;else CTEAM.push({email:myCoachEmail(),name:v});cavNameEdit=false;toast(v?`Saved. The other coaches will see "${v}".`:"Name cleared.");render()})});
document.addEventListener("change",e=>{if(e.target.id!=="coachKid")return;try{localStorage.setItem(SK+"-coachkid",e.target.value||"")}catch(err){}render()});
function coachKidPick(){if(!canWrite||compFilter)return "";const n=coachKid();
  return `<label class="f edit-only trkid">Your own ${esc(PRN.kid)} (to answer games${TAV_ON&&TR?" and training":""} here)<select id="coachKid"><option value="">None</option>${players.filter(p=>p.current).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option${p.name===n?" selected":""}>${esc(p.name)}</option>`).join("")}</select></label>`}
// Games (and tournaments) in Fixtures get the same inline Yes/Maybe/No as training, so a parent signed in with their
// family code answers everything in one list instead of opening each game (U11s parents, 9 Nov 2026). Training-only
// players are left out. A coach gets their own child's row (picked once above the list).
function fixAv(id){if(view!=="fixtures")return "";const k=` data-mid="${esc(id)}"`;
  if(canWrite){const mk=coachKid(),kid=mk&&gameName(mk)?avRow(mk,(AV[id]||{})[mk],"av",(AVBY[id]||{})[mk],k):"",cv=cavBox(id);return kid||cv?`<div class="trav fxav">${kid}${cv}</div>`:""}
  const all=myKids(),kids=all.filter(gameName);
  if(!all.length)return `<div class="fxav"><button class="mini" data-avset="${esc(id)}">Can your ${esc(PRN.kid)} make it?</button></div>`;
  return kids.length?`<div class="trav fxav">${kids.map(n=>avRow(n,(AV_MINE[id]||{})[n],"av",false,k,kids.length>1?"":"Can make it?")).join("")}</div>`:""}
function fixAvAll(){if(canWrite||compFilter||!avAllItems().length)return "";const kids=myKids().filter(gameName);
  const open=kids.length?avAllItems().filter(m=>kids.some(n=>!(AV_MINE[m.id]||{})[n])).length:0;
  return `<div class="note fxall" style="margin-bottom:8px">${kids.length?(open?`✋ ${open} game${open>1?"s":""} still need${open>1?"":"s"} an answer. Tap Yes, Maybe or No on each one below, or`:`✅ You've answered every game. Change any answer below, or`):`Say if your ${esc(PRN.kid)} can make each game and training session, all on one page:`} <button class="mini" data-view="availall">${kids.length?"answer them all on one page":"Answer them all"}</button></div>`}
function trFixRows(){if(!TR||compFilter)return [];return trUpcoming(4).filter(x=>seasonOf(x.iso)===season).map(x=>({date:x.iso,pp:false,html:trFixRow(x)}))}
function trFixRow(x){const d=new Date(x.iso+"T12:00:00"),day=`<div class="d"><b>${d.getDate()}</b>${MONTHS[d.getMonth()]}</div>`;
  if(x.off)return `<div class="trfix off">${day}<div class="o">🚫 No training this ${esc(TR.day)}</div></div>`;
  const when=`${clock(TR.start)} to ${clock(TR.finish)}${TR.venue?` · ${TR.venue.split(",")[0]}`:""}`;let body="";
  if(TAV_ON){if(canWrite){const a=TAV[x.iso]||{},c={yes:0,maybe:0,no:0};Object.values(a).forEach(v=>c[v]!=null&&c[v]++);const w=players.filter(p=>p.current&&!a[p.name]).length,mk=coachKid();
      body=`<div class="trsum">✅ ${c.yes} ❔ ${c.maybe} ❌ ${c.no}${w?` ⏳ ${w}`:""} <button class="mini" data-tavopen="${x.iso}">Set answers</button>${w?` ${askBtn("tavpush",x.iso)}`:""}</div>${mk?`<div class="trav">${avRow(mk,a[mk],"tav",(TAVBY[x.iso]||{})[mk],` data-day="${x.iso}"`)}</div>`:""}${CAV_ON?`<div class="trav">${cavBox("tr:"+x.iso)}</div>`:""}`}
    else{const kids=myKids();body=kids.length?`<div class="trav">${kids.map(n=>avRow(n,(TAV_MINE[x.iso]||{})[n],"tav",false,` data-day="${x.iso}"`,kids.length>1?"":`Coming?`)).join("")}</div>`
      :`<div class="trsum"><button class="mini" data-tavopen="${x.iso}">Say if your ${esc(PRN.kid)} is coming</button></div>`}}
  else if(canWrite&&CAV_ON)body=`<div class="trav">${cavBox("tr:"+x.iso)}</div>`;
  return `<div class="trfix">${day}<div style="min-width:0"><div class="o">🏃 Training <span>${esc(when)}</span></div>${body}</div></div>`}
function fixturesView(){
  const items=listItems(byComp(seasonMatches().filter(isFixture)),tByComp(seasonTournaments().filter(tIsFixture))).concat(trFixRows(),evFixRows()).sort((a,b)=>a.date.localeCompare(b.date));
  const calBtn=`<div class="btns" style="margin-bottom:8px"><button class="btn ghost" data-view="calendar">🗓️ Add all fixtures to my calendar</button><button class="btn ghost" data-view="training">🏃 Training</button></div>`;
  if(!items.length)return `${calBtn}${CKEY()}<div class="card empty">No ${compFilter?compFilter.toLowerCase()+" ":""}fixtures left for ${season}.${canWrite?` Use <b>+ Add a match</b> to add one${RUGBY?"":`, or <button class="mini" id="ftStart">📥 import league fixtures</button>`}.`:""}</div>`;
  const pp=items.filter(i=>i.pp),rest=items.filter(i=>!i.pp);
  const nx=nextFixture();
  return `<div class="list">${calBtn}${canWrite?`<div class="btns edit-only" style="margin-bottom:8px">${nx?`<button class="btn gold" data-msg="${esc(nx.id)}">Friday parents' message (next game)</button>`:""}<button class="btn ghost" data-gmonth="1">Fixtures this month graphic</button><button class="btn ghost" id="evNew">🎉 Add an event</button><button class="btn ghost" id="practice">▶ Practice live match</button>${RUGBY?"":`<button class="btn ghost" id="ftStart">📥 ${ftDue()?"Check league fixtures":"Import league fixtures"}</button>`}<button class="btn ghost" data-ssstart>📊 Import from a spreadsheet</button></div>${ftDue()?`<div class="note edit-only" style="margin-bottom:8px">📅 Has the league moved any games? Check Full-Time once a week: <button class="mini" id="ftStart2">check now</button></div>`:""}`:""}${fixAvAll()}${CKEY()}${coachKidPick()}${coachNamePick()}${pp.length?`<div class="month">Postponed, awaiting a new date</div>`+pp.map(i=>i.html).join(""):""}${monthList(rest)}</div>`;
}
function resultsView(){
  const items=listItems(byComp(seasonMatches().filter(m=>!isFixture(m))),tByComp(seasonTournaments().filter(t=>!tIsFixture(t)))).sort((a,b)=>b.date.localeCompare(a.date));
  if(!items.length)return `${CKEY()}<div class="card empty">No ${compFilter?compFilter.toLowerCase()+" ":""}results for ${season} yet.${canWrite?` Use <b>+ Add a match</b> to log the first one, or <button class="mini" data-ssstart>📊 import them from a spreadsheet</button>.`:""}</div>`;
  return `<div class="list">${canWrite?`<div class="btns edit-only" style="margin-bottom:8px"><button class="btn ghost" data-ssstart>📊 Import results from a spreadsheet</button></div>`:""}${matches.some(m=>m.report&&m.report.trim())||tournaments.some(hasTReport)?`<div class="btns" style="margin-bottom:8px"><button class="btn ghost" data-view="reports">📝 Match reports</button></div>`:""}${CKEY()}${monthList(items)}</div>`;
}


// ---------- medals: badges the players win across a season, and badges for coaches and parents who keep coming back ----------
// Player medals are worked out on the phone from the season's games, so they need no database and follow the same rules
// as the rest of the site: when the club keeps scores private (U7-U11), visitors' copies of the games have no goals or
// results, so only medals for turning up, keeping goal and awards are shown to them; coaches see the lot. Coach-only
// things (ratings, attendance, availability, birthdays, playing time) never count towards a player's medals.
// Ids are remembered on phones (which medals someone has already seen), so never change one once it's live.
// tier: 1 bronze, 2 silver, 3 gold, 4 platinum. stat+at: counting medals, so the player page can show progress.
// sc: needs scores, so hidden from visitors when scores are private. sp: football only / rugby only.
const MD_TIER=["","bronze","silver","gold","platinum"],MD_TIERNAME=["","Bronze","Silver","Gold","Platinum"];
const MD_GROUPS=[["goals",SP.Goals],["assists","Assists"],["keeper","Goalkeeping"],["kicks","Kicking"],["apps","Turning up"],["team","Team wins"],["awards","Awards"],["special","Special moments"]];
function medalDefs(){if(medalDefs.c)return medalDefs.c;const G=SP.goal,Gs=SP.goals,P=POTM,out=[];
  const add=(group,id,ic,name,how,tier,o)=>out.push(Object.assign({group,id,ic,name,how,tier},o||{}));
  // scoring
  [[1,"g1",SP.ball,"Off the mark",`First ${G} of the season`,1],[5,"g5","🖐️","High five",`5 ${Gs} this season`,1],[10,"g10","🔟","Double figures",`10 ${Gs} this season`,2],
   [15,"g15","🎯",RUGBY?"Try machine":"Goal machine",`15 ${Gs} this season`,2],[20,"g20","🚀","Twenty club",`20 ${Gs} this season`,3],[30,"g30","🔥","Hotshot",`30 ${Gs} this season`,3],
   [50,"g50","👑","Half century",`50 ${Gs} this season`,4]].forEach(([at,id,ic,nm,how,t])=>add("goals",id,ic,nm,how,t,{stat:"goals",at,sc:1}));
  add("goals","brace","✌️","Brace",`2 ${Gs} in one game`,1,{sc:1});
  add("goals","hat","🎩","Hat-trick hero",`3 ${Gs} in one game`,2,{sc:1});
  add("goals","haul","💥","Fantastic four",`4 ${Gs} in one game`,3,{sc:1});
  add("goals","five","🌟","Fab five",`5 or more ${Gs} in one game`,4,{sc:1});
  add("goals","sc2","🎳","On a roll",`Scored in 2 games in a row`,1,{sc:1});
  add("goals","sc3","♨️","Hot streak",`Scored in 3 games in a row`,2,{sc:1});
  add("goals","sc5","⚡","Unstoppable",`Scored in 5 games in a row`,3,{sc:1});
  add("goals","ghome","🏠","Home hero",`Scored in a home game`,1,{sc:1});
  add("goals","gaway","🚌","Away day",`Scored in an away game`,1,{sc:1});
  add("goals","gcup","🏆","Cup scorer",`Scored in a cup game`,2,{sc:1});
  add("goals","gtour","🎪","Tournament scorer",`Scored at a tournament`,1,{sc:1});
  add("goals","gopp5","🗺️","Spread the love",`Scored against 5 different teams`,2,{sc:1});
  add("goals","early","🐦","Early bird",`Scored in the first 5 minutes (games followed live)`,2,{sc:1});
  add("goals","late","⏱️","Last gasp",`Scored in the last 5 minutes (games followed live)`,2,{sc:1});
  add("goals","opener","🔓","Opener",`Scored the first ${G} of a game (games followed live)`,1,{sc:1});
  add("goals","eq","⚖️","Equaliser",`Scored to draw level (games followed live)`,2,{sc:1});
  add("goals","winner","🥇","Match winner",`Scored the ${G} that won the game (games followed live)`,3,{sc:1});
  // assists (football)
  [[1,"a1","🤝","Provider","First assist of the season",1],[5,"a5","🎁","Playmaker","5 assists this season",2],[10,"a10","🧠","Maestro","10 assists this season",3],[20,"a20","🪄","Magician","20 assists this season",4]]
    .forEach(([at,id,ic,nm,how,t])=>add("assists",id,ic,nm,how,t,{stat:"assists",at,sc:1,sp:"football"}));
  add("assists","a2g","👯","Double assist","2 assists in one game",2,{sc:1,sp:"football"});
  add("assists","a3g","🎼","Conductor","3 assists in one game",3,{sc:1,sp:"football"});
  add("assists","ga","🔁","Do it all",`Scored and made an assist in the same game`,2,{sc:1,sp:"football"});
  // goalkeeping (football)
  add("keeper","gk1","🧤","Gloves on","Played in goal",1,{stat:"gk",at:1,sp:"football"});
  add("keeper","gk5","🥅","Number one","Played in goal in 5 games",2,{stat:"gk",at:5,sp:"football"});
  [[1,"cs1","🧱","Clean sheet","Kept a clean sheet in goal",1],[3,"cs3","🛡️","Brick wall","3 clean sheets this season",2],[5,"cs5","🙌","Safe hands","5 clean sheets this season",3],[10,"cs10","🏰","Fortress","10 clean sheets this season",4]]
    .forEach(([at,id,ic,nm,how,t])=>add("keeper",id,ic,nm,how,t,{stat:"cs",at,sc:1,sp:"football"}));
  add("keeper","both","↔️","Both ends",`Scored and played in goal this season`,2,{sc:1,sp:"football"});
  // kicking (rugby)
  add("kicks","con1","🦵","On target","First conversion of the season",1,{stat:"con",at:1,sc:1,sp:"rugby"});
  add("kicks","con5","🎯","Kicking boots","5 conversions this season",2,{stat:"con",at:5,sc:1,sp:"rugby"});
  add("kicks","con15","🏹","Sharpshooter","15 conversions this season",3,{stat:"con",at:15,sc:1,sp:"rugby"});
  add("kicks","drop","💧","Drop goal","Kicked a drop goal",3,{sc:1,sp:"rugby"});
  add("kicks","pen","⚖️","Three from the tee","Kicked a penalty goal",2,{sc:1,sp:"rugby"});
  [[25,"pt25","🔢","25 points","25 points this season",1],[50,"pt50","💯","50 points","50 points this season",2],[100,"pt100","🚀","100 points","100 points this season",3],[200,"pt200","👑","200 points","200 points this season",4]]
    .forEach(([at,id,ic,nm,how,t])=>add("kicks",id,ic,nm,how,t,{stat:"pts",at,sc:1,sp:"rugby"}));
  // turning up
  [[1,"ap1","👟","Kick-off","First game of the season",1],[5,"ap5","5️⃣","Regular","5 games this season",1],[10,"ap10","🔟","Ten up","10 games this season",2],[15,"ap15","💪","Squad stalwart","15 games this season",2],
   [20,"ap20","⭐","Mainstay","20 games this season",3],[30,"ap30","💎","Ever-ready","30 games this season",4]].forEach(([at,id,ic,nm,how,t])=>add("apps",id,ic,nm,how,t,{stat:"apps",at}));
  add("apps","run5","🔗","Never misses","Played 5 team games in a row",1);
  add("apps","run10","⛓️","Ironclad","Played 10 team games in a row",3);
  add("apps","month","📆","Full month","Played every game in a month (3 or more games)",2);
  add("apps","haway","🧭","Home and away","Played a home game and an away game",1);
  add("apps","away5","🛣️","Road trip","Played 5 away games",2);
  add("apps","cup","🏺","Cup tie","Played in a cup game",1);
  add("apps","tour1","🎪","Tournament day","Played at a tournament",1);
  add("apps","tour3","🎠","Tournament regular","Played at 3 tournaments",2);
  add("apps","opp10","🌍","Explorer","Played against 10 different teams",2);
  add("apps","xmas","🎄","Christmas cracker","Played a game in December",1);
  add("apps","seasons","🍂","All weathers","Played in autumn, winter and spring",2);
  add("apps","earlyko","🌅","Early riser","Played a game kicking off at 9.30am or earlier",1);
  // team wins
  [[1,"w1","🙌","First win","Played in a win",1],[5,"w5","✋","Five wins","Played in 5 wins",2],[10,"w10","🔟","Ten wins","Played in 10 wins",3],[20,"w20","🏅","Twenty wins","Played in 20 wins",4]]
    .forEach(([at,id,ic,nm,how,t])=>add("team",id,ic,nm,how,t,{stat:"wins",at,sc:1}));
  add("team","wrun3","📈","Winning run","Won 3 games in a row while playing",2,{sc:1});
  add("team","unb5","🛡️","Unbeaten five","Played 5 games in a row without losing",2,{sc:1});
  add("team","big","🎉","Big win",`Played in a win by ${RUGBY?"30 points":"5 goals"} or more`,2,{sc:1});
  add("team","thriller","🎢","Thriller",RUGBY?"Played in a game with 60 points or more":"Played in a game with 6 goals or more",1,{sc:1});
  add("team","tcs","🔒",RUGBY?"Nil to them":"Team clean sheet",RUGBY?"Played in a game where they didn't score":"Played in a game where we didn't concede",1,{sc:1});
  add("team","comeback","🔄","Comeback","Won a game after being behind (games followed live)",3,{sc:1});
  add("team","trophy","🏆","Silverware","Played at a tournament we won a trophy at",3);
  // awards
  [[1,"pm1",POTM_IC,"Star of the show",`First ${P} award this season`,1],[3,"pm3","🌟","Triple star",`3 ${P} awards this season`,2],[5,"pm5","💫","Superstar",`5 ${P} awards this season`,3],[10,"pm10","👑","Legend",`10 ${P} awards this season`,4]]
    .forEach(([at,id,ic,nm,how,t])=>add("awards",id,ic,nm,how,t,{stat:"potm",at}));
  add("awards","pmb2b","🔂","Back to back",`${P.charAt(0).toUpperCase()+P.slice(1)} in 2 games in a row`,2);
  add("awards","pot","🎖️","Player of the tournament","Named player of the tournament",3);
  add("awards","pom","📅","Player of the month","Named player of the month",3);
  add("awards","pom2","🗓️","Monthly double","Player of the month twice this season",4);
  // special
  add("special","allr","🦸","All-rounder","Scored, made an assist and played in goal this season",3,{sc:1,sp:"football"});
  add("special","collector","🧩","Collector","Won 10 different medals this season",2);
  add("special","collector25","🗃️","Super collector","Won 25 different medals this season",4);
  medalDefs.c=out.filter(d=>!d.sp||(d.sp==="rugby")===RUGBY);return medalDefs.c}
const mdDef=id=>medalDefs().find(d=>d.id===id);
// the medals a visitor can see: medals that need scores are hidden when the club keeps scores private
const mdShown=()=>medalDefs().filter(d=>!d.sc||!noGoals());
const MD_EV=new Set(["early","late","opener","eq","winner","comeback"]);
// work out every player's medals for a list of games (a season). Returns {won:{name:{id:{id,date,opp,mid}}}, stat:{name:{...}}}
function medalsFor(list){const sOf=seasonOf((list[0]||{}).date||"")||season,key=sOf+"|"+list.length+"|"+list.reduce((a,m)=>a+(+m.us||0)+(+m.them||0)+Object.keys(played(m)).length+(m.potm?1:0),0);if(medalsFor.k===key&&medalsFor.m===matches&&medalsFor.t===tournaments&&medalsFor.p===POMS)return medalsFor.c;
  const games=sortMatches(list.filter(m=>counted(m)&&!m.practice)),S={},won={};
  const st=n=>S[n]||(S[n]={goals:0,assists:0,gk:0,cs:0,apps:0,wins:0,pts:0,con:0,potm:0,away:0,home:0,scRun:0,apRun:0,wRun:0,uRun:0,tours:new Set(),opps:new Set(),gopps:new Set(),mon:new Set()});
  const give=(n,id,date,m)=>{if(!n)return;const w=won[n]=won[n]||{};if(!w[id])w[id]={id,date:date||(m&&m.date)||"",opp:m?m.opp||"":"",mid:m?m.id:""}};
  const stats=medalDefs().filter(d=>d.stat);let prevPotm=null;const monthTeam={},monthPl={};
  games.forEach(m=>{const pl=played(m),r=result(m),as=assistsOf(m),kp=keepersOf(m),ks=kicksOf(m),cup=/cup/i.test(m.comp||""),tour=m.tournament_id||m.comp==="Tournament",ok=oppKey(m.opp);
    const who=m.apps!==false?Object.keys(pl):[...new Set([...Object.entries(pl).filter(([,g])=>+g>0).map(([n])=>n),...(m.potm?[m.potm]:[])])];
    const ym=(m.date||"").slice(0,7),mo=+ym.slice(5,7);
    if(m.apps!==false){monthTeam[ym]=(monthTeam[ym]||0)+1;Object.keys(S).forEach(n=>{if(!(n in pl))S[n].apRun=0})}
    who.forEach(n=>{const o=st(n),g=+pl[n]||0,a=SP.assists&&assistsTracked(seasonOf(m.date))?+as[n]||0:0;
      o.apps++;if(m.apps!==false){o.apRun++;const k=ym+"|"+n;monthPl[k]=(monthPl[k]||0)+1}
      if(o.apRun>=5)give(n,"run5",0,m);if(o.apRun>=10)give(n,"run10",0,m);
      o.goals+=g;o.assists+=a;if(RUGBY){o.pts+=ptsIn(m,n);const k=ks[n]||{};o.con+=+k.con||0;if(+k.drop)give(n,"drop",0,m);if(+k.pen)give(n,"pen",0,m)}
      if(g>=2)give(n,"brace",0,m);if(g>=3)give(n,"hat",0,m);if(g>=4)give(n,"haul",0,m);if(g>=5)give(n,"five",0,m);
      if(g){o.scRun++;o.gopps.add(ok);if(m.ha==="H")give(n,"ghome",0,m);if(m.ha==="A")give(n,"gaway",0,m);if(cup)give(n,"gcup",0,m);if(tour)give(n,"gtour",0,m);if(o.gopps.size>=5)give(n,"gopp5",0,m)}else o.scRun=0;
      if(o.scRun>=2)give(n,"sc2",0,m);if(o.scRun>=3)give(n,"sc3",0,m);if(o.scRun>=5)give(n,"sc5",0,m);
      if(a>=2)give(n,"a2g",0,m);if(a>=3)give(n,"a3g",0,m);if(a&&g)give(n,"ga",0,m);
      if(n in kp&&!RUGBY){o.gk++;if(+kp[n])o.cs++}
      if(!RUGBY&&o.goals&&o.gk)give(n,"both",0,m);if(!RUGBY&&o.goals&&o.assists&&o.gk)give(n,"allr",0,m);
      if(m.ha==="A")o.away++;if(m.ha==="H")o.home++;if(o.home&&o.away)give(n,"haway",0,m);if(o.away>=5)give(n,"away5",0,m);
      if(cup)give(n,"cup",0,m);if(tour){o.tours.add(m.tournament_id||m.date);give(n,"tour1",0,m);if(o.tours.size>=3)give(n,"tour3",0,m)}
      if(ok){o.opps.add(ok);if(o.opps.size>=10)give(n,"opp10",0,m)}
      if(mo===12)give(n,"xmas",0,m);o.mon.add(mo>=9&&mo<=11?"a":mo===12||mo<=2?"w":mo>=3&&mo<=5?"s":"");if(o.mon.has("a")&&o.mon.has("w")&&o.mon.has("s"))give(n,"seasons",0,m);
      const ko=/^(\d{1,2})[:.](\d{2})/.exec(m.ko||"");if(ko&&+ko[1]*60+ +ko[2]<=570)give(n,"earlyko",0,m);
      if(r){if(r==="W"){o.wins++;o.wRun++;o.uRun++}else if(r==="D"){o.wRun=0;o.uRun++}else{o.wRun=0;o.uRun=0}
        if(o.wRun>=3)give(n,"wrun3",0,m);if(o.uRun>=5)give(n,"unb5",0,m);
        if(r==="W"&&+m.us-+m.them>=(RUGBY?30:5))give(n,"big",0,m);if(+m.us+ +m.them>=(RUGBY?60:6))give(n,"thriller",0,m);if(+m.them===0)give(n,"tcs",0,m)}
      stats.forEach(d=>{if(o[d.stat]>=d.at)give(n,d.id,0,m)})});
    if(m.potm){const o=st(m.potm);o.potm++;stats.forEach(d=>{if(d.stat==="potm"&&o.potm>=d.at)give(m.potm,d.id,0,m)});if(prevPotm===m.potm)give(m.potm,"pmb2b",0,m)}prevPotm=m.potm||null;
    // moments from the live timeline: scores after each event, in order
    const ev=(m.live&&m.live.events)||[];if(ev.length&&r){let prev=[0,0],behind=false,first=true;const len=m.live.halfLen?gameLen(m.live):0;
      ev.forEach(e=>{if(!e.s)return;const cur=String(e.s).split(/[–-]/).map(x=>+x);if(cur.length!==2||cur.some(isNaN))return;
        const ours=e.k==="goal"&&e.n&&(!RUGBY||e.t==="try")&&e.n in pl;
        if(ours){const abs=parseInt(e.m);// already counted from kick-off: 47' is two minutes into the second half
          if(first&&prev[0]===0&&prev[1]===0)give(e.n,"opener",0,m);
          if(abs&&abs<=5)give(e.n,"early",0,m);
          if(len&&abs&&abs>=len-4)give(e.n,"late",0,m);
          if(prev[0]<prev[1]&&cur[0]===cur[1])give(e.n,"eq",0,m);
          if(r==="W"&&prev[0]<=+m.them&&cur[0]>+m.them)give(e.n,"winner",0,m)}
        if(cur[0]<cur[1])behind=true;if(e.k==="goal"||e.k==="them")first=false;prev=cur});
      if(behind&&r==="W")who.forEach(n=>give(n,"comeback",0,m))}});
  // whole months: every game in a month with 3 or more team-sheet games
  Object.entries(monthTeam).forEach(([ym,c])=>{if(c<3)return;const last=games.filter(m=>(m.date||"").startsWith(ym)).pop();Object.keys(S).forEach(n=>{if(monthPl[ym+"|"+n]===c)give(n,"month",0,last)})});
  // tournaments, player of the tournament and player of the month
  tournaments.filter(t=>seasonOf(t.date)===sOf).forEach(t=>{if(t.potm)give(t.potm,"pot",t.date);
    if(t.trophy&&!/^(no|none|-)$/i.test(t.trophy.trim())){const tg=tGames(t);[...new Set([...tSquad(t),...tg.flatMap(m=>Object.keys(played(m)))])].forEach(n=>give(n,"trophy",tEnd(t)))}});
  const pm={};POMS.filter(x=>seasonOf(x.month+"-01")===sOf).slice().reverse().forEach(x=>{pm[x.player]=(pm[x.player]||0)+1;give(x.player,"pom",x.month+"-28");if(pm[x.player]>=2)give(x.player,"pom2",x.month+"-28")});
  // collectors last, counting the medals a visitor can see
  const shown=new Set(mdShown().map(d=>d.id));Object.entries(won).forEach(([n,w])=>{const k=Object.keys(w).filter(id=>shown.has(id)).length;if(k>=10)give(n,"collector",Object.values(w).map(x=>x.date).sort()[9]);if(k>=25)give(n,"collector25",Object.values(w).map(x=>x.date).sort()[24])});
  Object.values(won).forEach(w=>Object.keys(w).forEach(id=>{if(!shown.has(id))delete w[id]}));
  const c={won,stat:S};Object.assign(medalsFor,{k:key,m:matches,t:tournaments,p:POMS,c});return c}
// one player's medals this season, newest first
function playerMedals(n,list){const w=(medalsFor(list||seasonMatches()).won[n])||{};return Object.values(w).sort((a,b)=>(b.date||"").localeCompare(a.date||""))}
// the medals won lately by anyone, newest first
function recentMedals(days){const from=new Date(Date.now()-days*864e5).toISOString().slice(0,10),out=[];
  Object.entries(medalsFor(seasonMatches()).won).forEach(([n,w])=>Object.values(w).forEach(x=>{if((x.date||"")>=from)out.push(Object.assign({n},x))}));
  return out.sort((a,b)=>(b.date||"").localeCompare(a.date||"")||(mdDef(b.id).tier-mdDef(a.id).tier))}
function medalHtml(d,o){o=o||{};const lock=o.locked;
  return `<div class="mdl ${MD_TIER[d.tier]}${lock?" lock":""}${o.cls?" "+o.cls:""}" title="${esc(d.name)}: ${esc(d.how)}" data-mdid="${esc(d.id)}"${d.group==="me"?' data-mdme="1"':""}${lock?' data-mdlock="1"':""}${o.sub!=null?` data-mdsub="${esc(o.sub)}"`:""} role="button" tabindex="0" aria-label="${esc(d.name)}: ${esc(d.how)}">${o.blank?`<span class="disc blank"></span>`:`<span class="rib"></span><span class="disc"><i>${d.ic}</i></span>`}
    <b>${esc(d.name)}</b>${o.sub!=null?`<span>${esc(o.sub)}</span>`:""}${o.prog!=null?`<span class="mprog"><i style="width:${Math.round(o.prog*100)}%"></i></span>`:""}</div>`}
// tap any medal (not in the printed book or the pop-up) to see what it's for, its level, and who has won it
function medalInfo(el){const me=!!el.dataset.mdme,id=el.dataset.mdid,d=me?myMedalDefs().find(x=>x.id===id):mdDef(id);if(!d)return;
  const lock=!!el.dataset.mdlock,sub=el.dataset.mdsub||"";
  let who=[];if(!me){const w=medalsFor(seasonMatches()).won;who=Object.keys(w).filter(n=>w[n][id]).sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b))}
  const status=me?(lock?`Not yet${sub?`: ${sub}`:""}`:"You've earned this one"):lock?(sub&&sub!==d.how?`Not won yet: ${sub} so far`:"Not won yet"):(sub&&sub!=="Won"&&sub!==d.how?`Won ${sub}`:"");
  const old=document.querySelector(".mdpop");if(old)old.remove();
  const box=document.createElement("div");box.className="mdpop mdinfo-pop";box.setAttribute("role","dialog");box.setAttribute("aria-label",d.name);
  box.innerHTML=`<div class="mdpop-in">${medalHtml(d,{cls:"xl",locked:lock})}
    <p class="hint" style="margin-top:4px">${MD_TIERNAME[d.tier]} ${me?"badge":"medal"}${me?"":` · ${esc((MD_GROUPS.find(([g])=>g===d.group)||[,""])[1])}`}</p>
    <p style="font-weight:700;font-size:16px">${esc(d.how)}.</p>${status?`<p class="hint">${esc(status)}</p>`:""}
    ${me?"":`<p class="hint">${who.length?`Won this season by ${who.map(esc).join(", ")}`:"Nobody has won it yet this season. Who'll be first?"}</p>`}
    <div class="btns" style="justify-content:center"><button class="btn gold" data-mdclose>Got it</button></div></div>`;
  document.body.appendChild(box);box.addEventListener("click",e=>{if(e.target===box||e.target.closest("[data-mdclose]"))box.remove()});const b=box.querySelector("[data-mdclose]");b&&b.focus()}
document.addEventListener("click",e=>{const el=e.target.closest&&e.target.closest(".mdl[data-mdid]");if(!el||el.closest(".bp,.mdpop"))return;e.stopPropagation();medalInfo(el)},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const p=document.querySelector(".mdinfo-pop");if(p)p.remove();return}
  if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches(".mdl[data-mdid]")&&!e.target.closest(".bp,.mdpop")){e.preventDefault();medalInfo(e.target)}});
const mdNice=d=>ukDate(d);
// progress towards the next counting medals a player hasn't won yet, closest first
// medals for a run of games (in a row) and the run each one counts, so "Next to win" and "So close!" can show them too
const MD_RUNS={sc2:["scRun",2],sc3:["scRun",3],sc5:["scRun",5],run5:["apRun",5],run10:["apRun",10],wrun3:["wRun",3],unb5:["uRun",5]};
function nextMedals(n,k){const c=medalsFor(seasonMatches()),o=c.stat[n]||{},w=c.won[n]||{};const shown=new Set(mdShown().map(d=>d.id));
  const best={};mdShown().filter(d=>d.stat&&!w[d.id]&&shown.has(d.id)).forEach(d=>{if(!best[d.stat]||d.at<best[d.stat].at)best[d.stat]=d});
  mdShown().filter(d=>MD_RUNS[d.id]&&!w[d.id]).forEach(d=>{const [st,at]=MD_RUNS[d.id];if(!(o[st]>0))return;const kk="run:"+st;if(!best[kk]||at<best[kk].at)best[kk]=Object.assign({},d,{stat:st,at,run:1})});
  return Object.values(best).map(d=>({d,have:o[d.stat]||0,p:Math.min(.99,(o[d.stat]||0)/d.at)})).sort((a,b)=>b.p-a.p).slice(0,k||3)}
// ---------- So close! (28 Dec 2026): current players who are one away from a medal, on the Medals page ----------
function soCloseCard(){const rows=[];players.filter(p=>p.current).sort((a,b)=>(+a.num||99)-(+b.num||99)||a.name.localeCompare(b.name)).forEach(p=>nextMedals(p.name,4).forEach(x=>{if(x.have>0&&x.d.at-x.have===1)rows.push({n:p.name,x})}));
  if(!rows.length)return "";
  return `<section class="card"><h3>🤏 So close!</h3><p class="hint" style="margin-top:0">One more and these medals are won.</p>${rows.slice(0,10).map(({n,x})=>`<div class="ms mdrow"><span>${medalHtml(x.d,{cls:"sm",locked:1})}<span><b class="click" data-player="${esc(n)}">${esc(n)}</b> is one away from <b>${esc(x.d.name)}</b><br><span class="hint">${esc(x.d.how)} · ${x.have} of ${x.d.at}${x.d.run?" in a row":""}</span></span></span></div>`).join("")}${rows.length>10?`<p class="hint">And ${rows.length-10} more.</p>`:""}</section>`}
function playerMedalCard(n){const mine=playerMedals(n),all=mdShown(),got=new Set(mine.map(x=>x.id)),nx=nextMedals(n,3);
  return `<section class="card medals"><h3>🏅 Medals: ${mine.length} won this season</h3>
    ${mine.length?`<div class="mdgrid">${mine.map(x=>medalHtml(mdDef(x.id),{sub:mdNice(x.date)})).join("")}</div>`:`<p class="hint">No medals yet this season. Every game counts!</p>`}
    ${nx.length?`<h3 style="margin-top:12px">${nx.some(x=>x.have>0&&x.d.at-x.have===1)?"🤏 So close! ":""}Next to win</h3><div class="mdgrid">${nx.map(x=>medalHtml(x.d,{locked:1,sub:`${x.have} of ${x.d.at}${x.d.run?" in a row":""}`,prog:x.p})).join("")}</div>`:""}
    <details style="margin-top:10px"><summary>See all ${all.length} medals</summary><div class="mdgrid" style="margin-top:8px">${all.map(d=>medalHtml(d,{locked:!got.has(d.id),sub:got.has(d.id)?"Won":d.how})).join("")}</div></details></section>`}
function medalRow(x){const d=mdDef(x.id);return `<div class="ms mdrow"><span>${medalHtml(d,{cls:"sm"})}<span><b class="click" data-player="${esc(x.n)}">${esc(x.n)}</b> won <b>${esc(d.name)}</b><br><span class="hint">${esc(d.how)}${x.opp?` · v ${esc(x.opp)}`:""}${x.date?`, ${esc(mdNice(x.date))}`:""}</span></span></span>${canWrite?`<button class="mini edit-only" data-msgfx="${esc(x.n)}|${esc(d.name)}">Make graphic</button>`:""}</div>`}
const recentMedalsCard=()=>(ms=>ms.length?`<section class="card"><h3>🏅 New medals</h3>${ms.map(medalRow).join("")}<div class="btns" style="margin-top:8px"><button class="mini" data-view="medals">Every medal</button></div></section>`:"")(recentMedals(21).slice(0,5));

// ---------- your badges: for coaches and signed-in parents, for coming back to the site (supabase/27_my_badges.sql) ----------
// The days come from active_days (one row per signed-in person per day, already kept for the coaches' usage card).
// Everything else is counted from what this phone already has: its own availability answers, votes and cheers.
let MYDAYS=null;
async function loadMyDays(){MYDAYS=null;if(!sb||!me||(!canWrite&&!isParent()))return;try{const {data,error}=await sb.rpc("my_days");MYDAYS=error?[]:(Array.isArray(data)?data:[]).map(r=>typeof r==="string"?r:r.my_days||r.day).filter(Boolean)}catch(e){MYDAYS=[]}}
function myMedalDefs(){const coach=canWrite,out=[];const add=(id,ic,name,how,tier,stat,at,who)=>{if(!who||(who==="coach")===coach)out.push({id,ic,name,how,tier,stat,at,group:"me"})};
  add("v1","👋","Welcome aboard","Signed in to the site",1,"days",1);
  add("v5","🙂","Getting the hang of it","Opened the site on 5 different days",1,"days",5);
  add("v10","😎","Regular","Opened the site on 10 different days",2,"days",10);
  add("v25","🎟️","Season ticket","Opened the site on 25 different days",2,"days",25);
  add("v50","📣","Superfan","Opened the site on 50 different days",3,"days",50);
  add("v100","🛋️","Part of the furniture","Opened the site on 100 different days",4,"days",100);
  add("wk2","🔥","Two weeks running","Opened the site 2 weeks in a row",1,"weeks",2);
  add("wk4","🔥","Four weeks running","Opened the site 4 weeks in a row",2,"weeks",4);
  add("wk8","🔥","Eight weeks running","Opened the site 8 weeks in a row",3,"weeks",8);
  add("wk12","☄️","Twelve weeks running","Opened the site 12 weeks in a row",3,"weeks",12);
  add("wk20","🌋","Twenty weeks running","Opened the site 20 weeks in a row",4,"weeks",20);
  add("md1","📣","Matchday","Opened the site on a match day",1,"mdays",1);
  add("md5","🏟️","Matchday regular","Opened the site on 5 match days",2,"mdays",5);
  add("md10","🎽","Never miss a game","Opened the site on 10 match days",3,"mdays",10);
  add("md20","🏆","Every week, every game","Opened the site on 20 match days",4,"mdays",20);
  add("app","📲","On the home screen","Opened the site as an app from the Home Screen",1,"app",1);
  add("alerts","🔔","Alerts on","Turned on match alerts on this phone",1,"alerts",1);
  add("av1","✅","Let us know",`Answered availability for the first time`,1,"avail",1,"parent");
  add("av10","📋","Always lets us know",`Answered availability for 10 games`,2,"avail",10,"parent");
  add("av25","🗂️","Coach's favourite",`Answered availability for 25 games`,3,"avail",25,"parent");
  add("tav1","🏃","Training too","Answered for a training session",1,"tav",1,"parent");
  add("tav10","👟","Training regular","Answered for 10 training sessions",2,"tav",10,"parent");
  add("vote1","🗳️","First vote","Voted in a team vote",1,"votes",1,"parent");
  add("vote5","🎙️","Voice of the touchline","Voted in 5 team votes",2,"votes",5,"parent");
  add("ch1","📢","Cheerleader","Sent a cheer from this phone",1,"cheers",1,"parent");
  add("ch10","🥁","Loudest on the line","Sent 10 cheers from this phone",2,"cheers",10,"parent");
  add("kit","👕","Kit sorted","Added kit sizes",1,"kit",1,"parent");
  add("live1","🔴","Live and kicking","The team has followed a game live",1,"live",1,"coach");
  add("live10","📡","Live pro","10 games followed live",2,"live",10,"coach");
  add("live25","🛰️","Broadcaster","25 games followed live",3,"live",25,"coach");
  add("res10","📝","Results logged","10 results on the site",1,"results",10,"coach");
  add("res50","📚","Record keeper","50 results on the site",3,"results",50,"coach");
  add("rep1","✍️","Reporter","First match report written",1,"reports",1,"coach");
  add("rep10","📰","Columnist","10 match reports written",3,"reports",10,"coach");
  add("post10","🎨","Social star","10 graphics posted",2,"posts",10,"coach");
  add("poll1","🗳️","Poll starter","Started a team vote",1,"polls",1,"coach");
  add("pomc","🏅","Award giver","Picked a player of the month",1,"poms",1,"coach");
  return out}
function myStats(){const days=new Set(MYDAYS||[]);if(me)days.add(todayLocal());const ds=[...days].sort();
  const wk=d=>Math.floor((Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/864e5+3)/7);let best=0,run=0,last=null,cur=0;
  [...new Set(ds.map(wk))].sort((a,b)=>a-b).forEach(w=>{run=last!=null&&w===last+1?run+1:1;best=Math.max(best,run);last=w});
  if(last!=null&&last>=wk(todayLocal())-1)cur=run;
  const md=new Set(matches.filter(m=>!m.practice&&m.stage!=="placeholder").map(m=>m.date));
  let cheers=0;try{cheers=+localStorage.getItem(SK+".cheers")||0}catch(e){}
  const kids=myKids();
  return {days:ds.length,weeks:best,curWeeks:cur,mdays:ds.filter(d=>md.has(d)).length,app:alStandalone()?1:0,alerts:AL.sub?1:0,
    avail:Object.values(AV_MINE).reduce((a,o)=>a+kids.filter(n=>o[n]).length,0),tav:Object.values(TAV_MINE).reduce((a,o)=>a+kids.filter(n=>o[n]).length,0),
    votes:Object.keys(FAMV).length,cheers,kit:KIT&&kids.some(n=>KIT[n]&&(KIT[n].shirt||KIT[n].shorts||KIT[n].socks))?1:0,
    live:matches.filter(m=>m.live&&m.live.status==="ft").length,results:matches.filter(m=>result(m)&&!m.practice).length,
    reports:matches.filter(m=>m.report&&m.report.trim()).length,posts:(POSTS||[]).length,polls:POLLS.length,poms:POMS.length}}
function myMedals(){const s=myStats();return myMedalDefs().map(d=>({d,got:(s[d.stat]||0)>=d.at,have:s[d.stat]||0}))}
// the strip on Home for signed-in coaches and parents
function myBadgeStrip(){if(!me||(!canWrite&&!isParent()))return "";const L=myMedals(),got=L.filter(x=>x.got),s=myStats();
  const nx=L.filter(x=>!x.got).sort((a,b)=>b.have/b.d.at-a.have/a.d.at)[0];
  return `<section class="card mystrip"><div class="mdgrid">${got.slice(-4).reverse().map(x=>medalHtml(x.d,{cls:"sm"})).join("")}</div>
    <div><b>Your badges: ${got.length} of ${L.length}</b>${s.curWeeks>1?` · 🔥 ${s.curWeeks} weeks running`:""}<br><span class="hint">${nx?`Next: ${esc(nx.d.name)} (${esc(nx.d.how.toLowerCase())}, ${nx.have} of ${nx.d.at})`:"You've got every badge!"}</span></div>
    <button class="mini" data-view="medals">See them</button></section>`}
function medalsView(){const list=seasonMatches(),c=medalsFor(list),defs=mdShown(),signed=me&&(canWrite||isParent());
  const who=id=>Object.entries(c.won).filter(([,w])=>w[id]).map(([n])=>n).sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b));
  const kids=myKids(),mine=signed?myMedals():[];
  const roster=[...new Set([...players.filter(p=>p.current).map(p=>p.name),...Object.keys(c.won)])].sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b));
  return `<div class="stack"><section class="card"><h2 style="margin-top:0">🏅 Medals: ${esc(season)}</h2><p class="hint">Players win medals for what they do across the season: ${noScores()?"turning up, tournaments and awards":NOSC?`${SP.keeper?"clean sheets, ":""}turning up, team wins and awards`:`${SP.goals}, ${SP.assists?"assists, clean sheets, ":""}turning up, team wins and awards`}. There are ${defs.length} to collect, from bronze up to platinum, and they go in the sticker book at the end of the season.</p>
    ${kids.length?`<div class="btns">${kids.map(n=>`<button class="btn gold" data-player="${esc(n)}">${esc(n)}'s medals</button>`).join("")}</div>`:""}</section>
    ${signed?`<section class="card"><h3>Your badges: ${mine.filter(x=>x.got).length} of ${mine.length}</h3><p class="hint">${canWrite?"For you and the coaching team, for keeping the site going.":"For using the site. They're kept on this phone's sign-in, and nobody else sees them."}</p>
      <div class="mdgrid">${mine.slice().sort((a,b)=>b.got-a.got).map(x=>medalHtml(x.d,{locked:!x.got,sub:x.got?"Won":`${Math.min(x.have,x.d.at)} of ${x.d.at}`,prog:x.got?null:Math.min(.99,x.have/x.d.at)})).join("")}</div></section>`
     :PL_ON&&!canWrite?`<section class="card"><h3>Parents: get your own badges</h3><p class="hint">Sign in with your family code and you'll collect badges for following the team, and get a pop-up whenever your ${esc(PRN.kid)} wins a medal.</p><div class="btns"><button class="btn gold" data-view="parents">Sign in with your family code</button></div></section>`:""}
    <section class="card"><h3>Medals won by each ${esc(PL.replace(/s$/,""))}</h3><table class="lb"><tbody>${roster.map(n=>{const w=playerMedals(n,list);return `<tr class="click" data-player="${esc(n)}"><td>${esc(n)}</td><td class="mdmini">${w.slice(0,8).map(x=>`<span title="${esc(mdDef(x.id).name)}" class="${MD_TIER[mdDef(x.id).tier]}">${mdDef(x.id).ic}</span>`).join("")}${w.length>8?` +${w.length-8}`:""}</td><td style="text-align:right"><b>${w.length}</b></td></tr>`}).join("")||`<tr><td class="hint">No players yet.</td></tr>`}</tbody></table></section>
    ${soCloseCard()}
    ${MD_GROUPS.map(([g,label])=>{const ds=defs.filter(d=>d.group===g);if(!ds.length)return "";
      return `<details class="card mdgroup"${g===MD_GROUPS.find(([k])=>defs.some(d=>d.group===k))[0]?" open":""}><summary><h3>${esc(label)} <span class="hint">${ds.filter(d=>who(d.id).length).length} of ${ds.length} won</span></h3></summary><div class="mdlist">${ds.map(d=>{const w=who(d.id);return `<div class="mditem">${medalHtml(d,{cls:"sm",locked:!w.length})}<div><b>${esc(d.name)}</b> <span class="tier ${MD_TIER[d.tier]}">${MD_TIERNAME[d.tier]}</span><br><span class="hint">${esc(d.how)}</span><br>${w.length?w.map(n=>`<button class="mdname" data-player="${esc(n)}">${esc(n)}</button>`).join(" "):`<span class="hint">Nobody yet. Who'll be first?</span>`}</div></div>`}).join("")}</div></details>`}).join("")}</div>`}

// pop-ups: when a signed-in parent's child wins a medal, or a coach or parent earns a badge. Which ones this phone has
// already shown are kept on the phone (localStorage); the first time, everything already won is noted quietly.
function medalCheck(){clearTimeout(medalCheck.t);medalCheck.t=setTimeout(()=>{try{
  if(!me||(!canWrite&&!isParent())||!db||["live","gfx","book","login","setup"].includes(view)||document.querySelector(".mdpop"))return;
  const now=[];myMedals().filter(x=>x.got).forEach(x=>now.push({k:"me:"+x.d.id,d:x.d,who:null}));
  if(MYDAYS===null)return;// wait until the days have loaded, so day badges aren't announced as new each time
  const ts=todaySeason(),list=sortMatches(matches.filter(m=>seasonOf(m.date)===ts));
  myKids().forEach(n=>playerMedals(n,list).forEach(x=>now.push({k:`p:${n}:${ts}:${x.id}`,d:mdDef(x.id),who:n,x})));
  const key=SK+".medals."+(me.id||"").slice(0,8);let seen=null;try{seen=JSON.parse(localStorage.getItem(key)||"null")}catch(e){}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify([...new Set([...(seen||[]),...now.map(x=>x.k)])].slice(-600)))}catch(e){}};
  if(!Array.isArray(seen)){save();const kid=now.filter(x=>x.who),own=now.filter(x=>!x.who);
    if(kid.length){const k=kid[0].who,L=kid.filter(x=>x.who===k).sort((a,b)=>a.d.tier-b.d.tier);medalPop([L[L.length-1]],`${k} has won ${L.length} medal${L.length>1?"s":""} so far!`)}
    else if(own.length)medalPop(own.slice(-1),`You've already got ${own.length} badge${own.length>1?"s":""}!`);return}
  const s=new Set(seen),fresh=now.filter(x=>!s.has(x.k));save();if(fresh.length)medalPop(fresh)}catch(e){}},1500)}
function medalPop(L,head){const x=L[L.length-1],d=x.d;const el=document.createElement("div");el.className="mdpop";el.setAttribute("role","dialog");el.setAttribute("aria-label","New medal");
  el.innerHTML=`<div class="mdpop-in"><div class="confetti">${Array.from("🎉✨⭐🎊🎉✨⭐🎊").map((c,i)=>`<i style="--i:${i}">${c}</i>`).join("")}</div>
    <div class="kick">${esc(head||(x.who?`${x.who} has won a medal!`:"You've earned a badge!"))}</div>
    ${medalHtml(d,{cls:"xl"})}<p>${esc(d.how)}${x.x&&x.x.opp?` v ${esc(x.x.opp)}`:""}</p>
    <p class="hint">${MD_TIERNAME[d.tier]||""} ${x.who?"medal":"badge"}${L.length>1?` · and ${L.length-1} more new: ${esc(L.slice(0,-1).map(y=>(y.who?y.who+": ":"")+y.d.name).slice(-4).join(", "))}`:""}</p>
    <div class="btns" style="justify-content:center">${x.who?`<button class="btn gold" data-player="${esc(x.who)}" data-mdclose>See ${esc(x.who)}'s medals</button>`:`<button class="btn gold" data-view="medals" data-mdclose>See my badges</button>`}<button class="btn ghost" data-mdclose>Brilliant!</button></div></div>`;
  document.body.appendChild(el);el.addEventListener("click",e=>{if(e.target===el||e.target.closest("[data-mdclose]"))el.remove()})}

// ---------- sticker book ----------
const BOOK_PH={};
// a player's medals for the book: best first (gold before bronze), so the ones that fit on the page are the proudest
const bookMedals=(n,list)=>playerMedals(n,list).slice().sort((a,b)=>mdDef(b.id).tier-mdDef(a.id).tier||(a.date||"").localeCompare(b.date||""));// photos stay in this browser tab only; never uploaded
function bookView(){
  const list=seasonMatches(),done=list.filter(result),t=teamStats(done),ps=playerStats(list),ts=seasonTournaments();
  const roster=[...new Set([...Object.keys(ps).filter(n=>ps[n].apps||ps[n].goals||ps[n].potm),...(season===todaySeason()?players.filter(inGames).map(p=>p.name):[])])]
    .sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b));
  const st=n=>Object.assign({apps:0,goals:0,assists:0,potm:0,pts:0},ps[n]||{});
  const pot=n=>ts.filter(x=>x.potm===n).length;
  const scorers=NOSC?[]:roster.filter(n=>st(n).goals).sort((a,b)=>st(b).goals-st(a).goals).slice(0,8);
  const at=SP.assists&&assistsTracked(season),tracked=appsTracked(list);
  const troph=[...ts.filter(x=>x.trophy).map(x=>({title:x.name,ach:x.trophy,date:x.date,when:tRange(x)})),...honours.filter(h=>seasonOf(h.date)===season).map(h=>({title:h.title,ach:h.achievement,date:h.date}))];
  let pg=0;const page=(cls,body)=>{pg++;return `<section class="bp ${cls}"><div class="band t"></div><div class="inner">${body}</div><div class="band b"></div><div class="pno">${pg}</div></section>`};
  const nice=d=>ukDate(d);
  // cover
  let out=`<section class="bp cover"><h2>${esc(TEAM.fullName||TEAM.name)}</h2><img class="crest" src="${CREST}" alt="">
    <h1>${esc(TEAM.ageGroup||"")}<br>Sticker Album</h1><h2>Season ${esc(season)}</h2><div class="burst">★ Collect them all! ★</div>
    <div class="spons">${[TEAM.sponsor,TEAM.potm&&TEAM.potm.logo?{logo:TEAM.potm.logo,name:TEAM.potm.sponsor}:null].filter(x=>x&&x.logo).map(x=>`<img src="${esc(x.logo)}" alt="${esc(x.name)}">`).join("")}</div></section>`;pg++;
  // season in numbers
  out+=page("",`<h1 class="ttl">The season in numbers</h1>
    <div class="rec">${[["P","Played"],["W","Won"],["D","Drawn"],["L","Lost"],["F","Scored"],["A","Conceded"],["GD",RUGBY?"Points diff":"Goal diff"]].map(([k,l])=>`<div><b>${k==="GD"&&t.GD>0?"+":""}${t[k]}</b><span>${l}</span></div>`).join("")}</div>
    <div class="two"><div>${NOSC?"":`<h3>Top ${RUGBY?"try ":""}scorers</h3>`}<table>${NOSC?"":scorers.map((n,i)=>`<tr><td>${i+1}. ${esc(n)}</td><td class="n">${st(n).goals}</td></tr>`).join("")||`<tr><td>No ${SP.goals} logged yet</td></tr>`}</table>${RUGBY?`<h3 style="margin-top:6mm">Points</h3><table>${roster.filter(n=>st(n).pts).sort((a,b)=>st(b).pts-st(a).pts).slice(0,6).map(n=>`<tr><td>🎯 ${esc(n)}</td><td class="n">${st(n).pts}</td></tr>`).join("")||`<tr><td>None yet</td></tr>`}</table>`:""}</div>
    <div><h3>${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}</h3><table>${roster.filter(n=>st(n).potm).sort((a,b)=>st(b).potm-st(a).potm).map(n=>`<tr><td>${POTM_IC} ${esc(n)}</td><td class="n">${st(n).potm}</td></tr>`).join("")||`<tr><td>None yet</td></tr>`}</table>
    ${at?`<h3 style="margin-top:6mm">Assists</h3><table>${roster.filter(n=>st(n).assists).sort((a,b)=>st(b).assists-st(a).assists).slice(0,6).map(n=>`<tr><td>🅰️ ${esc(n)}</td><td class="n">${st(n).assists}</td></tr>`).join("")||`<tr><td>None yet</td></tr>`}</table>`:""}</div></div>
    ${troph.length?`<div class="hl">🏆 ${troph.map(x=>`${esc(x.title)}: ${esc(x.ach)}`).join(" · ")}</div>`:""}`);
  // results (split across pages, 34 rows each)
  const rows=sortMatches(list.filter(m=>result(m)||m.comp==="Tournament"));
  for(let i=0;i<Math.max(rows.length,1);i+=34){const chunk=rows.slice(i,i+34);
    out+=page("",`<h1 class="ttl">Results${i?" (continued)":""}</h1><table class="res"><tr><th>Date</th><th>Opponent</th><th>Comp</th><th>Score</th><th></th>${NOSC?"":"<th>Scorers</th>"}</tr>
    ${chunk.map(m=>{const r=result(m);const tn=m.tournament_id?tournaments.find(x=>x.id===m.tournament_id):null;return `<tr><td>${nice(m.date)}</td><td>${esc(m.opp||"")}${m.stage&&m.stage!=="placeholder"?` <span class="hint">(${esc(m.stage)})</span>`:""}</td><td>${esc(tn?tn.name:m.comp||"")}</td><td class="n">${r?`${m.us}–${m.them}`:""}</td><td>${r?`<span class="wdl ${r}">${r}</span>`:""}</td>${NOSC?"":`<td class="hint">${esc(Object.entries(played(m)).filter(([,g])=>g>0).map(([n,g])=>n+(g>1?` ×${g}`:"")).join(", "))}</td>`}</tr>`}).join("")||`<tr><td colspan="6">No results yet.</td></tr>`}</table>`)}
  // honours
  if(troph.length)out+=page("",`<h1 class="ttl">Honours</h1>${troph.map(x=>`<div class="hl" style="font-size:16pt">${trophyIcon(x.ach)} ${esc(x.title)}: ${esc(x.ach)} <span class="hint">${x.when||nice(x.date)}</span></div>`).join("")}
    ${ts.filter(x=>x.potm).length?`<h3 style="margin-top:8mm">Players of the tournament</h3><table>${ts.filter(x=>x.potm).map(x=>`<tr><td>⭐ ${esc(x.potm)}</td><td>${esc(x.name)}</td></tr>`).join("")}</table>`:""}
    ${pomSeason(season).length?`<h3 style="margin-top:8mm">Players of the month</h3><table>${pomSeason(season).slice().reverse().map(x=>`<tr><td>${POM_IC} ${esc(x.player)}</td><td>${esc(pomLabel(x.month))}</td></tr>`).join("")}</table>`:""}`);
  // player pages
  roster.forEach((n,i)=>{const o=st(n),mds=bookMedals(n,list),many=mds.length>16;const best=sortMatches(list.filter(m=>(played(m)[n]||0)>0)).sort((a,b)=>played(b)[n]-played(a)[n])[0];
    out+=page("player",`<div class="top"><div class="slot">${BOOK_PH[n]&&BOOK_LAYOUT==="print"?`<img src="${BOOK_PH[n]}" alt="">`:(BOOK_LAYOUT==="stickers"?`<div class="sn">${i+2}</div><div class="sl">Stick ${esc(n)} here</div>`:BOOK_LAYOUT==="print"?`<div class="sl">Add ${esc(n)}'s photo</div>`:`<div class="sn">${esc(numOf(n))||"·"}</div><div class="sl">${esc(n)}</div>`)}</div>
      <div><div class="big">${esc(numOf(n))||"·"}</div><h1 class="pname">${esc(n)}</h1>
      <div class="stats">${tracked?`<div><b>${o.apps}</b><span>Games</span></div>`:""}${NOSC?"":`<div><b>${o.goals}</b><span>${SP.Goals}</span></div>`}${RUGBY&&!NOSC?`<div><b>${o.pts}</b><span>Points</span></div>`:""}${at?`<div><b>${o.assists}</b><span>Assists</span></div>`:""}<div><b>${o.potm}</b><span>Player of the match</span></div>${pot(n)?`<div><b>${pot(n)}</b><span>Player of the tournament</span></div>`:""}${(k=>k?`<div><b>${k}</b><span>Player of the month</span></div>`:"")(pomSeason(season).filter(x=>x.player===n).length)}</div>
      ${best?`<div class="hl">${SP.ball} Best game: ${played(best)[n]} ${played(best)[n]>1?SP.goals:SP.goal} v ${esc(best.opp)} (${nice(best.date)})</div>`:""}</div></div>
      ${mds.length?`<div class="bmd"><h3>${BOOK_LAYOUT==="stickers"?"Stick my medals here":"My medals"} <span class="hint">${mds.length} won this season</span></h3><div class="mdls">${mds.slice(0,many?15:16).map(x=>medalHtml(mdDef(x.id),{blank:BOOK_LAYOUT==="stickers"})).join("")}${many?`<div class="mdl more"><span class="disc"><i>+${mds.length-15}</i></span><b>more medals</b></div>`:""}</div></div>`:""}
      <div class="lines"><h3>My favourite moment this season</h3><i></i><i></i>${mds.length?"":"<i></i>"}</div>
      <div class="lines"><h3>My coach says…</h3><i></i><i></i>${mds.length?"":"<i></i>"}</div>
      ${mds.length?"":`<div class="lines"><h3>Autographs</h3><i></i><i></i></div>`}`)});
  // sticker sheets
  if(BOOK_LAYOUT==="stickers"){const stk=[{shiny:1,img:CREST,cap:"Club badge",no:1},...roster.map((n,i)=>({n,no:i+2})),...[TEAM.sponsor,TEAM.potm&&TEAM.potm.logo?{logo:TEAM.potm.logo,name:TEAM.potm.sponsor}:null].filter(x=>x&&x.logo).map((x,i)=>({shiny:1,img:x.logo,cap:x.name,no:roster.length+2+i}))];
    for(let i=0;i<stk.length;i+=9)out+=page("",`<h1 class="ttl">Stickers${i?"":` <span class="hint" style="font-family:Archivo;font-size:10pt;text-transform:none">Print on sticker paper and cut out</span>`}</h1><div class="sheet">${stk.slice(i,i+9).map(x=>x.n?
      `<div class="stk"><span class="no">No. ${x.no}</span><div class="ph" style="${BOOK_PH[x.n]?`background-image:url('${BOOK_PH[x.n]}')`:""}">${BOOK_PH[x.n]?"":esc(numOf(x.n)||"")}</div><div class="cap"><span>${esc(x.n)}</span><span>${esc(numOf(x.n))}</span></div></div>`:
      `<div class="stk shiny"><span class="no">No. ${x.no}</span><div class="ph"><img src="${x.img}" alt=""></div><div class="cap"><span>${esc(x.cap)}</span><span>✦</span></div></div>`).join("")}</div>`)
    // medal stickers: each player's medals (up to the 15 or 16 places on their page), to cut out and stick in
    const ms=roster.flatMap(n=>{const L=bookMedals(n,list);return L.slice(0,L.length>16?15:16).map(x=>({n,d:mdDef(x.id)}))});
    for(let i=0;i<ms.length;i+=30)out+=page("",`<h1 class="ttl">Medal stickers${i?"":` <span class="hint" style="font-family:Archivo;font-size:10pt;text-transform:none">Cut out and stick on each player's page</span>`}</h1><div class="mdsheet">${ms.slice(i,i+30).map(x=>`<div class="mdstk">${medalHtml(x.d)}<span>${esc(x.n)}</span></div>`).join("")}</div>`)}
  return `<div class="bookctl card stack" style="margin-bottom:16px"><h2>Sticker book: ${esc(season)}</h2>
    <p class="hint">Built from this season's results, with every medal each player has won. Change the season at the top right. Add a photo for each player, then press <b>Print or save as PDF</b> and choose "Save as PDF" or your printer. Photos stay on this device. They're never uploaded to the site and they're cleared when you close the page.</p>
    <div class="bookbar"><div class="seg" role="group" aria-label="Photos"><button data-blay="stickers" aria-pressed="${BOOK_LAYOUT==="stickers"}">Sticker sheets</button><button data-blay="print" aria-pressed="${BOOK_LAYOUT==="print"}">Photos printed in</button><button data-blay="none" aria-pressed="${BOOK_LAYOUT==="none"}">No photos</button></div>
    <button class="btn gold" id="bookPrint">Print or save as PDF</button></div>
    ${BOOK_LAYOUT==="none"?"":`<div class="bookph">${roster.map(n=>`<label>${BOOK_PH[n]?`<img src="${BOOK_PH[n]}" alt="">`:`<span class="ph0"></span>`}<span>${esc(n)}</span><input type="file" accept="image/*" data-bookph="${esc(n)}"></label>`).join("")}</div>`}</div>
    <div id="book">${out}</div>`;
}
let BOOK_LAYOUT="print";
document.addEventListener("change",async e=>{const n=e.target.dataset&&e.target.dataset.bookph;if(!n||!e.target.files[0])return;
  if(BOOK_PH[n])URL.revokeObjectURL(BOOK_PH[n]);BOOK_PH[n]=URL.createObjectURL(e.target.files[0]);render()});
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.blay){BOOK_LAYOUT=b.dataset.blay;render()}
  if(b.id==="bookPrint")window.print();
  if(b.dataset.cf!=null&&b.closest(".ckey")){compFilter=b.dataset.cf||null;render()}
  if(b.dataset.pscope){pScope=b.dataset.pscope;render()}
  if(b.dataset.pick){pickMatch=b.dataset.pick;PICK=null;setView("pick");pickRefresh()}
  if(b.id==="pickSave"){if(await pickSave())setView("fixtures")}
  if(b.id==="pickSavePost"){const pt=pickTourn(),m=await pickSave();if(m){setView("gfx");const g=await gfxReady();if(pt&&g.loadTSquad)await g.loadTSquad(pt);else await g.loadMatch(pt?{opp:pt.name,date:pt.date,venue:pt.venue,comp:"Tournament",squad:tSquad(pt)}:m,"squad")}}
  if(b.dataset.live){liveStart(b.dataset.live)}
  if(b.dataset.tbmatch!=null)tbOpen(b.dataset.tbmatch);
  if(b.id==="practice"){try{localStorage.removeItem(liveKey("practice"))}catch(e){}matches=matches.filter(m=>!m.practice);
    PRACTICE={id:"practice",practice:true,date:todayLocal(),opp:"Practice FC",ha:"H",comp:"Friendly",venue:"Practice",ko:"",us:0,them:0,played:{},assists:{},keepers:{},apps:false,squad:players.filter(inGames).sort((a,b)=>(+a.num||99)-(+b.num||99)).map(p=>p.name)};
    matches.push(PRACTICE);liveStart("practice");toast("Practice match: nothing is saved and parents won't see it.")}
  if(b.dataset.gmonth){setView("gfx");(await gfxReady()).loadMonth(new Date().toISOString().slice(0,7))}
  if(b.dataset.msg){msgMatch=b.dataset.msg;msgChase=false;setView("msg")}
  if(b.dataset.chase){msgMatch=b.dataset.chase;msgChase=true;setView("msg")}
  if((b.dataset.avpush||b.dataset.tavpush)&&canWrite){askPush(b);return}
  if(b.id==="waMsg"){const t=$("#msgText").value;window.open("https://wa.me/?text="+encodeURIComponent(t),"_blank","noopener")}
  if(b.id==="copyMsg"){const ta=$("#msgText");try{navigator.clipboard.writeText(ta.value).then(()=>toast("Copied. Paste it into WhatsApp."),()=>{ta.select();toast("Selected, now copy it.")})}catch(e){ta.select()}}
  if(b.id==="avAllYes"){avAllYes();return}
  if(b.dataset.avset){availMatch=b.dataset.avset;setView("avail");if(canWrite)loadAvail().then(()=>{if(view==="avail")render()});return}
  if(b.dataset.avclr&&canWrite){const n=b.dataset.n,mid=b.dataset.mid||availMatch,was=(AV[mid]||{})[n];if(AV[mid])delete AV[mid][n];if(AVBY[mid])delete AVBY[mid][n];render();
    sb.from("availability").delete().eq("match_id",mid).eq("player",n).then(({error})=>{if(error){(AV[mid]=AV[mid]||{})[n]=was;render();toast("Couldn't clear that. Try again.")}else toast(`${n}'s answer cleared.`)});return}
  if(b.dataset.tavclr&&canWrite){const n=b.dataset.n,day=b.dataset.day||tavDay,was=(TAV[day]||{})[n];if(TAV[day])delete TAV[day][n];if(TAVBY[day])delete TAVBY[day][n];render();
    sb.from("training_availability").delete().eq("day",day).eq("player",n).then(({error})=>{if(error){(TAV[day]=TAV[day]||{})[n]=was;render();toast("Couldn't clear that. Try again.")}else toast(`${n}'s training answer cleared.`)});return}
  if(b.dataset.av){const n=b.dataset.n,v=b.dataset.av,mid=b.dataset.mid||availMatch;(AV_MINE[mid]=AV_MINE[mid]||{})[n]=v;if(canWrite){(AV[mid]=AV[mid]||{})[n]=v;(AVBY[mid]=AVBY[mid]||{})[n]=true}render();
sb.rpc("set_availability",{p_match:mid,p_player:n,p_status:v}).then(({error})=>{toast(error?(/family code/i.test(error.message)?"Sign in with your family code first.":"Couldn't save that. Try again."):`${canWrite?"Saved":"Thanks"}, ${n}: ${String(mid).startsWith("e:")?(v==="yes"?"coming":v==="no"?"not coming":"maybe coming"):v==="yes"?"can make it":v==="no"?"can't make it":"maybe"}.`);
      if(!error&&!canWrite)alSend({avail:{match:mid,player:n}})})}// tells the coaches who asked for availability alerts
  if(b.dataset.tav){const n=b.dataset.n,v=b.dataset.tav,day=b.dataset.day||tavDay;(TAV_MINE[day]=TAV_MINE[day]||{})[n]=v;if(canWrite){(TAV[day]=TAV[day]||{})[n]=v;(TAVBY[day]=TAVBY[day]||{})[n]=true}render();
    sb.rpc("set_training_availability",{p_day:day,p_player:n,p_status:v}).then(({error})=>{toast(error?(/family code/i.test(error.message)?"Sign in with your family code first.":"Couldn't save that. Try again."):`${canWrite?"Saved":"Thanks"}, ${n}: ${v==="yes"?"coming to training":v==="no"?"not coming to training":"maybe coming to training"}.`);
      if(!error&&!canWrite)alSend({tavail:{day,player:n}})})}
  if(b.dataset.cavrole&&canWrite){const v=b.dataset.cavrole,c=myCoachRow(),was=c.role;
    sb.rpc("set_my_coach_role",{p_role:v}).then(({error})=>{if(error){toast("Couldn't save that. Try again.");return}
      if(CTEAM.includes(c))c.role=v;else CTEAM.push({email:myCoachEmail(),name:"",role:v});if(v==="admin")Object.values(CAV).forEach(a=>delete a[myCoachEmail()]);
      toast(v==="admin"?"Saved: you're an admin, so you won't be asked about games and training.":"Saved: you're a coach. Say if you can make each game and training below.");render()});return}
  if(b.dataset.cavname){cavNameEdit=true;render();const i=$("#coachName");if(i)i.focus();return}
  if((b.dataset.cav||b.dataset.cavclr)&&canWrite){const it=b.dataset.item,em=myCoachEmail(),v=b.dataset.cav||"",was=(CAV[it]||{})[em];CAV[it]=CAV[it]||{};if(v)CAV[it][em]=v;else delete CAV[it][em];render();
    sb.rpc("set_coach_availability",{p_item:it,p_status:v}).then(({error})=>{if(error){if(was)CAV[it][em]=was;else delete CAV[it][em];render();toast("Couldn't save that. Try again.")}else toast(v?`Saved: you ${v==="yes"?"can make it":v==="no"?"can't make it":"might make it"}.`:"Your answer is cleared.")});return}
  if(b.dataset.tavopen){tavDay=b.dataset.tavopen;setView("tavail");return}
  if(b.dataset.tavcopy){const d=b.dataset.tavcopy;copyOut(tavText(d),"Copied. Paste it into WhatsApp.")}
  if(b.dataset.msgfx){const [n,label]=b.dataset.msgfx.split("|");setView("gfx");(await gfxReady()).loadMilestone(n,label)}
  if(b.id==="bkJson")dl(`${(TEAM.abbr||"team")+"_"+(TEAM.ageShort||"")}_backup_${new Date().toISOString().slice(0,10)}.json`,backupJson(),"application/json");
  if(b.id==="bkCsv")dl(`${(TEAM.abbr||"team")+"_"+(TEAM.ageShort||"")}_results_${new Date().toISOString().slice(0,10)}.csv`,backupCsv(),"text/csv");
  if(b.dataset.tl){tlMatch=b.dataset.tl;setView("tl")}
  if(b.id==="alOn")alOn();
  if(b.id==="alOff")alOff();
  if(b.id==="alTest")alTest();
  if(view==="live"&&LV){const m=matches.find(x=>x.id===LV.id);if(!m)return;const now=Date.now();
    if(b.dataset.lvform&&!(LV.status==="pre"&&LV.locked)){const f=b.dataset.lvform;if(f!==LV.form){LV.form=f;if(LV.status!=="pre")addEv({k:"form",form:f});liveSaveLocal();render();if(LV.status!=="pre")livePush()}}
    if(b.id==="lvUnlock"&&LV.status==="pre"){LV.locked=false;liveSaveLocal();render();if(!m.practice)db.collection("matches").doc(LV.id).update({live:livePublic()}).then(()=>{m.live=livePublic()},()=>{});return}
    if(b.id==="lvLock"&&LV.status==="pre"&&onPitch().length===SIDE){
      // "Line-up confirmed" goes out the first time; after an unlock, only a different line-up sends "Line-up change"
      const prev=[...LV.events].reverse().find(e=>e.k==="lu"),bn=bench();
      const same=prev&&prev.form===LV.form&&prev.line.join("|")===LV.slots.join("|")&&(prev.bench||[]).join("|")===bn.join("|");
      LV.locked=true;if(!same)addEv(Object.assign({k:"lu",form:LV.form,line:LV.slots.slice(),bench:bn},prev?{re:1}:{}));liveSaveLocal();render();
      if(m.practice){m.live=livePublic();toast("Line-up locked. In a real game parents with alerts on would get it now.");return}
      // only the line-up goes to the server here: the score stays blank until kick-off
      try{await db.collection("matches").doc(LV.id).update({live:livePublic()});m.live=livePublic();if(!same)alNotify(LV.id);toast(same?"Line-up locked. It hasn't changed, so no new alert.":"Line-up locked. Parents with alerts on will get it now.")}catch(x){if(!same)LV.events.pop();LV.locked=false;liveSaveLocal();render();toast("Couldn't send the line-up. Check your signal and try again.")}return}
    if(b.dataset.lvnoht!=null&&LV.status==="pre"){const on=b.dataset.lvnoht==="1";if(on!==!!LV.noHt){LV.noHt=on;const pl=planOf(LV);if(on)pl.gk2="";liveSaveLocal();render()}return}
    if(b.dataset.lvplan&&LV.status==="pre"){planOf(LV).mode=b.dataset.lvplan;liveSaveLocal();render();return}
    if(b.id==="lvPlanAdd"){const pl=planOf(LV),c={m:+$("#plM").value,on:$("#plOn").value,off:$("#plOff").value};if(!c.on||!c.off||c.on===c.off){toast("Pick who's coming on and who's coming off.");return}pl.ch=(pl.ch||[]).concat(c).sort((a,x)=>a.m-x.m);liveSaveLocal();render();return}
    if(b.dataset.lvplandel!=null){const pl=planOf(LV),k=+b.dataset.lvplandel;if(k>=0)pl.ch.splice(k,1);liveSaveLocal();render();return}
    if(b.id==="lvPlanEq"){const pl=planOf(LV);pl.mode="equal";const sim=planSim(LV);pl.ch=sim.chs.filter(c=>!c.sw).map(c=>({m:c.m,on:c.on,off:c.off}));pl.mode="manual";liveSaveLocal();render();return}
    if(b.id==="lvPlanSkip"){const pl=planOf(LV);if(pl.due){pl.at=pl.due.m;pl.due=null}liveSaveLocal();render();return}
    if(b.id==="lvPlanGo"){const pl=planOf(LV),d=pl.due;if(!d)return;
      d.chs.forEach(c=>{const j=LV.slots.indexOf(c.on);if(c.sw&&j>0){LV.slots[j]=LV.slots[0];LV.slots[0]=c.on;addEv({k:"gk",n:c.on});return}
        const i=LV.slots.indexOf(c.off);if(i<0||j>=0||!LV.squad.includes(c.on))return;LV.slots[i]=c.on;if(LV.status==="live"){clockOff(c.off,now);clockOn(c.on,now)}addEv({k:"sub",off:c.off,on:c.on});if(i===0)addEv({k:"gk",n:c.on})});
      pl.at=d.m;pl.due=null;liveSaveLocal();render();livePush();return}
    if(b.id==="lvKo"){LV.status="live";LV.half=1;LV.halfStart=now;onPitch().forEach(n=>clockOn(n,now));addEv({k:"ko",form:LV.form,line:LV.slots.slice()});liveSaveLocal();render();livePush()}
    if(b.dataset.lvgoal){if(RUGBY)rugbyScore("try",b.dataset.lvgoal);else liveGoal(b.dataset.lvgoal)}
    if(b.id==="lvNewAdd"){const i=$("#lvNewName");liveNewPlayer(i?i.value:"");return}
    if(b.id==="lvUs"){LV.subSlot=null;LV.ask=null;LV.askKick=null;LV.askThem=false;if(RUGBY)rugbyScore("try","");else liveGoal("");return}
    if(b.id==="lvOther"){LV.askOther=!LV.askOther;LV.subSlot=null;LV.ask=null;LV.askKick=null;LV.askThem=false;render()}
    if(b.dataset.lvother!=null){const n=b.dataset.lvother;LV.askOther=false;if(!n){render()}else{if(!LV.squad.includes(n))LV.squad.push(n);if(RUGBY)rugbyScore("try",n);else liveGoal(n)}}
    if(b.dataset.lvcon!=null){if(b.dataset.lvcon)rugbyScore("con",b.dataset.lvcon);else{LV.ask=null;liveSaveLocal();render()}}
    if(b.dataset.lvkick){LV.askKick=b.dataset.lvkick;LV.ask=null;LV.askThem=false;render()}
    if(b.dataset.lvkicker!=null){if(b.dataset.lvkicker)rugbyScore(LV.askKick,b.dataset.lvkicker);else{LV.askKick=null;render()}}
    if(b.id==="lvPt")rugbyScore("pt");
    if(b.dataset.lvthem!=null){const t=b.dataset.lvthem;LV.askThem=false;if(t){m.them=(+m.them||0)+SP.pts[t];addEv({k:"them",t,p:SP.pts[t]});liveSaveLocal();render();livePush({them:m.them})}else render()}
    if(b.dataset.lvsin){const i=+b.dataset.lvsin,n=LV.slots[i];if(n){LV.sin=LV.sin||{};LV.sin[n]={until:now+SIN_MINS*60000,slot:i};LV.slots[i]="";if(LV.status==="live")clockOff(n,now);liveSaveLocal();render()}}
    if(b.dataset.lvsinback){const n=b.dataset.lvsinback,v=(LV.sin||{})[n];if(v){delete LV.sin[n];const i=LV.slots[v.slot]===""?v.slot:LV.slots.indexOf("");if(i>=0){LV.slots[i]=n;if(LV.status==="live")clockOn(n,now)}liveSaveLocal();render()}}
    if(b.dataset.lvasg!=null)liveAssist(b.dataset.lvasg);
    if(b.dataset.lvsub){LV.subSlot=+b.dataset.lvsub;render()}
    if(b.dataset.lvcancel){LV.subSlot=null;render()}
    if(b.dataset.lvon){const i=LV.subSlot,off=LV.slots[i],on=b.dataset.lvon;if(!LV.squad.includes(on))LV.squad.push(on);LV.slots[i]=on;LV.subSlot=null;if(LV.status==="live"){clockOff(off,now);clockOn(on,now)}addEv({k:"sub",off,on});if(i===0)addEv({k:"gk",n:on});liveSaveLocal();render();livePush()}
    if(b.dataset.lvswap){const i=LV.subSlot,j=LV.slots.indexOf(b.dataset.lvswap),a=LV.slots[i];LV.slots[i]=LV.slots[j];LV.slots[j]=a;LV.subSlot=null;if(i===0||j===0)addEv({k:"gk",n:LV.slots[0]});liveSaveLocal();render();livePush()}
    if(b.id==="lvThem"&&RUGBY){LV.askThem=true;LV.ask=null;LV.askKick=null;render()}
    else if(b.id==="lvThem"){m.them=(+m.them||0)+1;addEv({k:"them"});liveSaveLocal();render();livePush({them:m.them})}
    if(b.id==="lvUndo"){const i=[...LV.events].reverse().findIndex(e=>["goal","them","sub","act","opp"].includes(e.k));if(i<0)return;const k=LV.events.length-1-i,e=LV.events[k];
      if(e.k==="goal"&&RUGBY){if(e.t==="try"&&e.n){const pl=Object.assign({},m.played);pl[e.n]=Math.max(0,(pl[e.n]||0)-1);m.played=pl}
        if(KICK[e.t]&&e.n){const k=JSON.parse(JSON.stringify(m.kicks||{})),o=k[e.n]||{};o[e.t]=Math.max(0,(o[e.t]||0)-1);if(!o[e.t])delete o[e.t];if(Object.keys(o).length)k[e.n]=o;else delete k[e.n];m.kicks=k}
        m.us=Math.max(0,(+m.us||0)-(+e.p||0))}
      else if(e.k==="goal"){const pl=Object.assign({},m.played);if(e.n)pl[e.n]=Math.max(0,(pl[e.n]||0)-1);m.played=pl;m.us=Math.max(0,(+m.us||0)-1);if(e.a){const a=Object.assign({},m.assists);a[e.a]=Math.max(0,(a[e.a]||0)-1);if(!a[e.a])delete a[e.a];m.assists=a}}
      if(e.k==="them")m.them=Math.max(0,(+m.them||0)-(+e.p||1));
      if(e.k==="sub"){const s=LV.slots.indexOf(e.on);if(s>=0){LV.slots[s]=e.off;if(LV.status==="live"){clockOff(e.on,now);clockOn(e.off,now)}}}
      LV.events.splice(k,1);LV.ask=null;LV.askKick=null;LV.askThem=false;liveSaveLocal();render();livePush({played:m.played||{},us:m.us??0,them:m.them??0,assists:m.assists||{}})}
    if(b.id==="lvHt"){onPitch().forEach(n=>clockOff(n,now));LV.status="ht";addEv({k:"ht"});liveSaveLocal();render();livePush({halves:liveHalves()})}
    if(b.id==="lv2h"){LV.status="live";LV.half=2;LV.halfStart=now;onPitch().forEach(n=>clockOn(n,now));addEv({k:"2h"});liveSaveLocal();render();livePush()}
    if(b.id==="lvDone"&&m.practice){onPitch().forEach(n=>clockOff(n,now));addEv({k:"ft"});LV.status="ft";m.live=livePublic();try{localStorage.removeItem(liveKey("practice"))}catch(e){}LV=null;tlMatch="practice";setView("tl");toast("Practice finished. This is what parents would see. Nothing was saved.");
      setTimeout(()=>{},0);return}
    if(b.id==="lvDone"){onPitch().forEach(n=>clockOff(n,now));addEv({k:"ft"});LV.status="ft";const pl=liveFinishPlayed(m),kk=SP.keeper?liveKeepers(m):{};m.keepers=kk;
      await livePush({played:pl,halves:liveHalves(),us:+m.us||0,them:+m.them||0,keepers:kk});try{localStorage.removeItem(liveKey(LV.id))}catch(e){}
      const id=LV.id;LV=null;toast("Full time saved. Pick the player of the match on the match form.");const mm=matches.find(x=>x.id===id);if(mm&&canWrite){F=JSON.parse(JSON.stringify(mm));F.played=F.played||{};F.assists=F.assists||{};F.halves=F.halves||{};F.keepers=Object.assign({},keepersOf(F));F.us=F.us??"";F.them=F.them??"";F.potm=F.potm||"";setView("edit")}}
  }});
document.addEventListener("change",e=>{if(e.target.id==="attDay"){attDay=e.target.value;render()}if(e.target.id==="tavDay"){tavDay=e.target.value;render()}
  if(e.target.dataset.ftpick&&FT){e.target.checked?FT.picks.add(e.target.dataset.ftpick):FT.picks.delete(e.target.dataset.ftpick)}});
document.addEventListener("change",e=>{const al={"al-rem":"reminders","al-goals":"goals","al-res":"results","al-live":"live","al-avail":"avail"}[e.target.id];if(!al)return;AL.prefs[al]=e.target.checked;if(view==="alerts")render();
  try{localStorage.setItem(SK+".alerts",JSON.stringify(AL.prefs))}catch(x){}
  if(AL.sub)alSave(AL.sub).then(()=>toast("Saved."),()=>toast("Couldn't save that. Try again."))});
document.addEventListener("change",e=>{if(e.target.dataset.badge&&e.target.files[0]){saveBadge(e.target.dataset.badge,e.target.files[0]);return}if(e.target.dataset.tlogo&&e.target.files[0]){saveTLogo(e.target.dataset.tlogo,e.target.files[0]);return}if(e.target.dataset.photo&&e.target.files[0]){savePhoto(e.target.dataset.photo,e.target.files[0]);return}
  if(e.target.dataset.pk&&PICK){const n=e.target.dataset.pk;if(e.target.checked)PICK.set.add(n);else PICK.set.delete(n);PICK.touched=true;render();return}
  if(!LV)return;
  if(e.target.dataset.slot!=null){const i=+e.target.dataset.slot,n=e.target.value;const j=LV.slots.indexOf(n);if(n&&j>=0&&j!==i)LV.slots[j]=LV.slots[i];LV.slots[i]=n;liveSaveLocal();render();return}
  if(e.target.id==="lvLen"){LV.halfLen=Math.min(LV.noHt?90:45,Math.max(5,+e.target.value||20));liveSaveLocal();if(planOf(LV).mode!=="off")render();return}
  if(e.target.id==="lvGk2"){planOf(LV).gk2=e.target.value;liveSaveLocal();render();return}
  if(e.target.id==="lvAdd"&&e.target.value){LV.squad.push(e.target.value);liveSaveLocal();render();return}
});

// ---------- honours ----------
function honoursView(){
  const items=[...tournaments.filter(t=>t.trophy).map(t=>({date:t.date||"",when:tRange(t,true),title:t.name,ach:t.trophy,sub:t.potm?`Player of the tournament: ${t.potm}`:"",notes:t.notes,t:t.id})),
    ...honours.map(h=>({date:h.date||"",title:h.title,ach:h.achievement,sub:"",notes:h.notes,h:h.id}))].sort((a,b)=>b.date.localeCompare(a.date));
  const bySeason={};items.forEach(i=>{(bySeason[seasonOf(i.date)||"Undated"]=bySeason[seasonOf(i.date)||"Undated"]||[]).push(i)});
  const awards=tournaments.filter(t=>t.potm).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  return `<div class="stack"><section class="card"><h2>Honours board</h2><p class="hint">Every trophy the ${esc(TEAM.ageGroup||"team")} have won. Tournament trophies appear here automatically; add league and cup trophies with the button below.</p>
    <div class="btns edit-only" style="margin-top:10px"><button class="btn gold" data-view="hnew">+ Add an honour</button></div></section>
  ${items.length?Object.entries(bySeason).map(([s,list])=>`<section class="card"><h3>${esc(s)}</h3><div class="list">${list.map(i=>`<div class="hon"><div class="ic">${trophyIcon(i.ach)}</div>
    <div style="min-width:0"><div class="t">${esc(i.title)}</div><div class="meta"><b>${esc(i.ach||"")}</b>${i.when?` · ${esc(i.when)}`:i.date?` · ${ukDate(i.date)}`:""}</div>${i.sub?`<div class="potm">⭐ ${esc(i.sub)}</div>`:""}${i.notes?`<div class="meta">${esc(i.notes)}</div>`:""}</div>
    <div class="edit-only">${i.h?`<button class="mini" data-hedit="${esc(i.h)}">Edit</button>`:`<button class="mini" data-tedit="${esc(i.t)}">Edit</button>`}</div></div>`).join("")}</div></section>`).join(""):`<div class="card empty">No trophies yet. They'll appear here as soon as one is won. 🏆</div>`}
  ${awards.length?`<section class="card"><h3>Players of the tournament</h3><table class="lb"><tbody>${awards.map(t=>`<tr class="click" data-player="${esc(t.potm)}"><td>⭐ ${esc(t.potm)}</td><td>${esc(t.name)}</td><td>${esc(tRange(t,true))}</td></tr>`).join("")}</tbody></table></section>`:""}
  ${POMS.length?`<section class="card"><h3>Players of the month</h3><table class="lb"><tbody>${POMS.map(x=>`<tr class="click" data-player="${esc(x.player)}"><td>${POM_IC} ${esc(x.player)}</td><td>${esc(pomLabel(x.month))}</td></tr>`).join("")}</tbody></table></section>`:""}
  </div>`;
}
function tFormView(){
  if(!T)T={id:null,name:"",date:new Date().toISOString().slice(0,10),venue:"",potm:"",trophy:"",notes:""};
  const g=T.id?tGames(T):[];const names=[...new Set(g.flatMap(m=>Object.keys(played(m))))];const pool=names.length?names:players.filter(inGames).map(p=>p.name);
  const other=T.trophy&&!TROPHIES.includes(T.trophy);
  return `<form id="tform" class="stack" novalidate><h2>${T.id?"Edit tournament":"Add a tournament"}</h2>
  <section class="card stack" style="gap:12px">
    <label class="f">Tournament name<input type="text" id="t-name" value="${esc(T.name)}" placeholder="e.g. Durham FC Sister Club Tournament"></label>
    <div class="grid2"><label class="f">First day<input type="date" id="t-date" value="${esc(T.date||"")}"></label><label class="f">Last day<input type="date" id="t-end" value="${esc(T.end_date&&T.end_date>(T.date||"")?T.end_date:"")}" min="${esc(T.date||"")}"></label></div>
    <p class="hint" style="margin-top:-6px">For a tournament over 2 or 3 days, set the last day. Leave it blank for a one-day tournament.</p>
    <label class="f">Venue<input type="text" id="t-venue" value="${esc(T.venue||"")}"></label>
  </section>
  ${tInfoForm()}
  <section class="card stack" style="gap:12px">
    <label class="f">Teams entered<textarea id="t-teams" rows="6" placeholder="One team per line, us included">${esc(tTeams(T).map(x=>x.name).join("\n"))}</textarea></label>
    <p class="hint" style="margin-top:-6px">One team per line. Leave each group as <b>To be drawn</b> until the draw is made, and the site shows "Groups to be drawn".</p>
    <div id="t-groups">${tGroupPick(tTeams(T))}</div>
    <label class="f">Player of the tournament<select id="t-potm"><option value="">Not chosen yet</option>${pool.map(n=>`<option${n===T.potm?" selected":""}>${esc(n)}</option>`).join("")}</select></label>
    <label class="f">Trophy won<select id="t-trophy"><option value="">No trophy</option>${TROPHIES.map(x=>`<option${x===T.trophy?" selected":""}>${x}</option>`).join("")}<option value="__other"${other?" selected":""}>Something else…</option></select></label>
    <label class="f" id="t-other-wrap"${other?"":" hidden"}>What did we win?<input type="text" id="t-other" value="${other?esc(T.trophy):""}" placeholder="e.g. Fair play award"></label>
    <label class="f">Notes<textarea id="t-notes">${esc(T.notes||"")}</textarea></label>
    <p class="hint">Add each game from the tournament card with <b>+ Add a game</b>, and pick its stage (group stage, semi final, final…).</p>
  </section>
  <div class="btns"><button class="btn gold" type="submit" id="saveT">${T.id?"Save tournament":"Create tournament"}</button><button type="button" class="btn ghost" data-view="results">Cancel</button>
  ${T.id&&!g.length?`<button type="button" class="btn danger" id="delT" style="margin-left:auto">Delete tournament</button>`:""}</div></form>`;
}
// the "Details for parents" part of the tournament form (tournaments.matchday)
function tInfoForm(){const d=TMD(T),ks=[...Object.keys(TKITS()),"Training kit"],other=d.kit&&!ks.includes(d.kit);
  return `<section class="card stack" style="gap:12px"><h3 style="margin:0">Details for parents</h3><p class="hint" style="margin:0">Everyone can see these on the tournament card, the home page and the tournament page, and they go in the parents' message. Leave anything you don't know yet blank.</p>
    <div class="grid2"><label class="f">Meet / arrive by<input type="time" id="ti-meet" value="${esc(d.meet||"")}"></label><label class="f">Finishes around<input type="time" id="ti-finish" value="${esc(d.finish||"")}"></label></div>
    <label class="f">Where to meet<input type="text" id="ti-where" value="${esc(d.where||"")}" maxlength="120" placeholder="e.g. By the clubhouse, look for the team flag"></label>
    <label class="f">Kit<select id="ti-kit"><option value="">Not set</option>${ks.map(k=>`<option value="${esc(k)}"${d.kit===k?" selected":""}>${esc(TKITS()[k]&&TKITS()[k].label||k)}</option>`).join("")}<option value="__other"${other?" selected":""}>Something else…</option></select></label>
    <label class="f" id="ti-kito-wrap"${other?"":" hidden"}>What kit?<input type="text" id="ti-kito" value="${other?esc(d.kit):""}" maxlength="80" placeholder="e.g. Home shirts, black shorts"></label>
    <label class="f">What to bring<input type="text" id="ti-bring" value="${esc(d.bring||"")}" maxlength="200" placeholder="e.g. Shin pads, boots and astro trainers, water, packed lunch"></label>
    <div class="grid2"><label class="f">Address<input type="text" id="ti-addr" value="${esc(d.address||"")}" maxlength="120" placeholder="Street and town"></label><label class="f">Postcode<input type="text" id="ti-pc" value="${esc(d.postcode||"")}" maxlength="10" autocapitalize="characters" placeholder="for directions"></label></div>
    <label class="f">Parking<input type="text" id="ti-park" value="${esc(d.parking||"")}" maxlength="150" placeholder="e.g. Free car park on site, fills up by 9am"></label>
    <label class="f">Cost for families<input type="text" id="ti-cost" value="${esc(d.cost||"")}" maxlength="120" placeholder="e.g. £2 entry per adult, cash only. Food stall on site."></label>
    <label class="f">Last-minute changes<input type="text" id="ti-notice" value="${esc(d.notice||"")}" maxlength="200" placeholder="e.g. Now meeting at 8:30. Bring a warm top."></label></section>`}
document.addEventListener("change",e=>{if(e.target.id==="ti-kit"){const w=$("#ti-kito-wrap");if(w)w.hidden=e.target.value!=="__other"}});
function tReadInfo(){const v=id=>($("#"+id)?.value??"").trim();if(!$("#ti-meet"))return TMD(T);
  const d={meet:v("ti-meet"),finish:v("ti-finish"),where:v("ti-where"),kit:v("ti-kit")==="__other"?v("ti-kito"):v("ti-kit"),bring:v("ti-bring"),address:v("ti-addr"),postcode:v("ti-pc").toUpperCase(),parking:v("ti-park"),cost:v("ti-cost"),notice:v("ti-notice")};
  Object.keys(d).forEach(k=>{if(!d[k])delete d[k]});return d}
function tGroupPick(ts){if(!ts.length)return "";
  return `<div class="tgpick">${ts.map(x=>`<label class="tgrow"><span>${esc(x.name)}</span><select data-tgroup="${esc(x.name)}"><option value="">To be drawn</option>${GROUPS.map(g=>`<option value="${g}"${x.group===g?" selected":""}>Group ${g}</option>`).join("")}</select></label>`).join("")}</div>`}
// the teams box as it stands on the form, keeping any groups already picked
function tReadTeams(){const box=$("#t-teams");if(!box)return tTeams(T);const was={};document.querySelectorAll("[data-tgroup]").forEach(el=>was[el.dataset.tgroup.toLowerCase()]=el.value);
  const old={};tTeams(T).forEach(x=>old[x.name.toLowerCase()]=x.group||"");const seen=new Set(),out=[];
  box.value.split(/\n/).map(x=>x.replace(/\s+/g," ").trim().slice(0,60)).filter(Boolean).forEach(n=>{const k=n.toLowerCase();if(seen.has(k))return;seen.add(k);out.push({name:n,group:(k in was?was[k]:old[k])||""})});
  return out.slice(0,64)}
document.addEventListener("input",e=>{if(e.target.id==="t-teams"){const el=$("#t-groups");if(el)el.innerHTML=tGroupPick(tReadTeams())}});
async function saveTournament(){
  const v=id=>$("#"+id)?.value??"";const tr=v("t-trophy")==="__other"?v("t-other").trim():v("t-trophy");
  const body={name:v("t-name").trim(),date:v("t-date")||null,venue:v("t-venue").trim(),potm:v("t-potm")||null,trophy:tr,notes:v("t-notes").trim(),updated:new Date().toISOString()};
  if(!body.name||!body.date){toast("Add the tournament name and date.");return}
  const end=v("t-end"),multi=!!end&&end>body.date;
  if(end&&end<body.date){toast("The last day can't be before the first day.");return}
  if(multi&&tDays({date:body.date,end_date:end}).length>7){toast("A tournament can run for up to a week.");return}
  // only send end_date when it's used, or when the database already has the column (rows loaded with it)
  if(multi||"end_date" in T)body.end_date=multi?end:null;
  // same for teams: older databases have no teams column until supabase/14_tournament_teams.sql is run
  const teams=tReadTeams();if(teams.length||"teams" in T)body.teams=teams;
  // and for the details for parents: supabase/35_tournament_details.sql adds the matchday column
  const info=tReadInfo();if(Object.keys(info).length||"matchday" in T)body.matchday=Object.keys(info).length?info:null;
  const id=T.id||`${body.date}-${slug(body.name)}`;
  const off=T.id?tGames(T).filter(m=>m.date&&(m.date<body.date||m.date>(multi?end:body.date))).length:0;
  try{await db.collection("tournaments").doc(id).set(body);toast(off?`Tournament saved. ${off} game${off>1?"s are":" is"} on a date outside the tournament days, so open ${off>1?"them":"it"} to change the date.`:"Tournament saved.");season=seasonOf(body.date)||season;T=null;setView(tIsFixture(Object.assign({id},body))?"fixtures":"results")}
  catch(e){toast(/matchday/.test(e&&e.message||"")?"The site's database needs a quick update before it can save the details for parents. Ask Touchline Tales.":/teams/.test(e&&e.message||"")?"The site's database needs a quick update before it can save the teams. Ask Touchline Tales, or save without them for now.":"Couldn't save. Check your connection and try again.")}
}
function hFormView(){
  if(!H)H={id:null,title:"",achievement:"Winners",date:new Date().toISOString().slice(0,10),notes:""};
  return `<form id="hform" class="stack" novalidate><h2>${H.id?"Edit honour":"Add an honour"}</h2><section class="card stack" style="gap:12px">
    <label class="f">Trophy or competition<input type="text" id="h-title" value="${esc(H.title)}" placeholder="e.g. ${esc(LEAGUE_NAME)} Division 1"></label>
    <label class="f">Achievement<select id="h-ach">${["Winners","Runners-up","Champions","Promoted","Semi-finalists","Fair play award"].map(x=>`<option${x===H.achievement?" selected":""}>${x}</option>`).join("")}</select></label>
    <label class="f">Date<input type="date" id="h-date" value="${esc(H.date||"")}"></label>
    <label class="f">Notes<textarea id="h-notes">${esc(H.notes||"")}</textarea></label></section>
  <div class="btns"><button class="btn gold" type="submit">${H.id?"Save":"Add to the honours board"}</button><button type="button" class="btn ghost" data-view="honours">Cancel</button>
  ${H.id?`<button type="button" class="btn danger" id="delH" style="margin-left:auto">Delete</button>`:""}</div></form>`;
}
async function saveHonour(){
  const v=id=>$("#"+id)?.value??"";const body={title:v("h-title").trim(),achievement:v("h-ach"),date:v("h-date")||null,notes:v("h-notes").trim(),updated:new Date().toISOString()};
  if(!body.title){toast("Add the trophy name.");return}
  try{await db.collection("honours").doc(H.id||`${body.date||"undated"}-${slug(body.title)}`).set(body);toast("Added to the honours board.");H=null;setView("honours")}catch(e){toast("Couldn't save. Try again.")}
}

let pScope="season";
const COMPS=["League","Cup","Friendly","Tournament"];
function pottCount(n,ts){return ts.filter(t=>t.potm===n).length}
function playersView(){
  const career=pScope==="career";
  const base=career?sortMatches(matches.filter(m=>m.stage!=="placeholder")):seasonMatches();
  const list=byComp(base),ps=playerStats(list),tracked=appsTracked(list),at=SP.assists&&(career||assistsTracked(season));
  const ts=(!compFilter||compFilter==="Tournament")?(career?tournaments:seasonTournaments()):[];const showPott=ts.some(t=>t.potm);
  const pms=compFilter?[]:career?POMS:pomSeason(season),showPom=pms.length>0;
  const names=[...new Set([...players.filter(inGames).map(p=>p.name),...Object.keys(ps).filter(n=>{const o=ps[n];return o.apps||o.goals||o.assists||o.potm}),...ts.map(t=>t.potm).filter(Boolean),...pms.map(x=>x.player)])];
  const rows=names.map(n=>({n,o:ps[n]||{apps:0,goals:0,assists:0,potm:0},pt:pottCount(n,ts),pm:pms.filter(x=>x.player===n).length})).sort((a,b)=>(RUGBY?(b.o.pts||0)-(a.o.pts||0):0)||b.o.goals-a.o.goals||b.o.apps-a.o.apps||a.n.localeCompare(b.n));
  const what=(compFilter?compFilter.toLowerCase()+" ":"")+(career?"career stats, all seasons":`stats, ${season}`);
  const tot=rows.reduce((a,{o})=>({g:a.g+o.goals,a:a.a+o.assists,p:a.p+(o.pts||0)}),{g:0,a:0,p:0});const showCs=rows.some(r=>r.o.gk);
  if(noGoals())return `<div class="btns" style="margin-bottom:8px"><div class="seg" role="group" aria-label="Season or career"><button data-pscope="season" aria-pressed="${!career}">${esc(season)}</button><button data-pscope="career" aria-pressed="${career}">Career (all seasons)</button></div></div>
  ${CKEY()}
  <section class="card"><h2>${what[0].toUpperCase()+what.slice(1)}</h2>
   <p class="hint" style="margin-bottom:10px">${(c=>`${c.length} game${c.length===1?"":"s"}`)(list.filter(counted))}.${NOSC&&!noScores()?"":" Scores and scorers aren't shown publicly for this age group."}</p>
   <div class="scroll"><table class="lb"><thead><tr><th>Player</th>${tracked?"<th>Apps</th>":""}${showCs?"<th>Games in goal</th>":""}<th>PotM</th>${showPott?"<th>Player of tournament</th>":""}${showPom?"<th>Player of month</th>":""}</tr></thead><tbody>
   ${rows.sort((a,b)=>b.o.apps-a.o.apps||a.n.localeCompare(b.n)).map(({n,o,pt,pm})=>`<tr class="click" data-player="${esc(n)}"><td>${PHOTOS[n]?pface(n,"pthumb"):`<span class="num">${esc(numOf(n))||"·"}</span>`}${esc(n)}</td>${tracked?`<td>${o.apps}</td>`:""}${showCs?`<td>${o.gk||""}</td>`:""}<td>${o.potm}</td>${showPott?`<td>${pt||""}</td>`:""}${showPom?`<td>${pm||""}</td>`:""}</tr>`).join("")}
   </tbody></table></div><p class="hint" style="margin-top:10px">Tap a player to see ${PRN.p} record.</p></section>`;
  return `<div class="btns" style="margin-bottom:8px"><div class="seg" role="group" aria-label="Season or career"><button data-pscope="season" aria-pressed="${!career}">${esc(season)}</button><button data-pscope="career" aria-pressed="${career}">Career (all seasons)</button></div></div>
  ${CKEY()}
  <section class="card"><h2>${what[0].toUpperCase()+what.slice(1)}</h2>
   <p class="hint" style="margin-bottom:10px">${(c=>`${c.length} game${c.length===1?"":"s"}${career?" across "+new Set(c.map(m=>seasonOf(m.date))).size+" seasons":""}`)(list.filter(counted))} · ${tot.g} ${SP.goals}${RUGBY?` · ${tot.p} points`:""}${at?` · ${tot.a} assists`:""}.${tracked?((k=>k<list.filter(counted).length?` Full team sheets only exist for ${k} of these ${list.filter(counted).length} games (most of 2025-26 only recorded the scorers). In the others, the scorers and player of the match count as playing, so Apps are a minimum, and ${SP.goals} per game only uses the ${k} full team sheets.`:"")(list.filter(m=>counted(m)&&m.apps!==false).length)):` Appearances weren't recorded for these games, so only ${SP.goals} and awards show.`}${career&&at?" Assists are recorded from 2026-27.":""}</p>
   <div class="scroll"><table class="lb"><thead><tr><th>Player</th>${tracked?"<th>Apps</th>":""}<th>${SP.Goals}</th>${RUGBY?"<th>Kicks</th><th>Points</th>":""}${at?"<th>Assists</th>":""}${showCs?"<th>Clean sheets <span class='hint'>/ in goal</span></th>":""}<th>PotM</th>${showPott?"<th>Player of tournament</th>":""}${showPom?"<th>Player of month</th>":""}${tracked?`<th>${SP.Goals} per game</th>`:""}</tr></thead><tbody>
   ${rows.map(({n,o,pt,pm})=>`<tr class="click" data-player="${esc(n)}"><td>${PHOTOS[n]?pface(n,"pthumb"):`<span class="num">${esc(numOf(n))||"·"}</span>`}${esc(n)}</td>${tracked?`<td>${o.apps}</td>`:""}<td><b>${o.goals}</b></td>${RUGBY?`<td>${esc(kickText(o))||"–"}</td><td><b>${o.pts||0}</b></td>`:""}${at?`<td>${o.assists}</td>`:""}${showCs?`<td>${o.cs||(o.gk?0:"")}${o.gk?` <span class="hint">/${o.gk}</span>`:""}</td>`:""}<td>${o.potm}</td>${showPott?`<td>${pt||""}</td>`:""}${showPom?`<td>${pm||""}</td>`:""}${tracked?`<td>${o.ta?(o.tg/o.ta).toFixed(2):"–"}</td>`:""}</tr>`).join("")}
   </tbody></table></div><p class="hint" style="margin-top:10px">Tap a player to see ${PRN.p} record split by season and competition.</p></section>`;
}
function compSplit(n,list,ts){if(noGoals())return compSplitNs(n,list,ts);
  const rows=COMPS.map(c=>{const l=list.filter(m=>m.comp===c);const o=playerStats(l)[n]||{apps:0,goals:0,assists:0,potm:0};return {c,o,tracked:appsTracked(l),partial:appsTracked(l)&&l.filter(counted).some(m=>m.apps===false),pt:c==="Tournament"?pottCount(n,ts):0}}).filter(r=>r.o.apps||r.o.goals||r.o.assists||r.o.potm||r.o.gk||r.pt||r.o.pts);
  if(!rows.length)return `<p class="hint">Nothing recorded yet.</p>`;
  return `<div class="scroll"><table class="lb cs"><thead><tr><th></th><th>Apps</th><th>${SP.Goals}</th>${RUGBY?"<th>Points</th>":'<th data-s="Ast" title="Assists"><span>Assists</span></th><th data-s="CS" title="Clean sheets"><span>Clean sheets</span></th>'}<th>PotM</th></tr></thead><tbody>${rows.map(r=>`<tr><td><span class="ctag c-${r.c.toLowerCase()}">${compName(r.c)}</span></td><td>${r.tracked?r.o.apps+(r.partial?"*":""):"–"}</td><td><b>${r.o.goals}</b></td>${RUGBY?`<td>${r.o.pts||0}</td>`:`<td>${r.o.assists}</td><td>${r.o.gk?r.o.cs:"–"}</td>`}<td>${r.o.potm}${r.pt?`<span class="hint pt" title="Player of the tournament">+${r.pt} 🏆</span>`:""}</td></tr>`).join("")}</tbody></table></div>${rows.some(r=>r.pt)?`<p class="hint">🏆 Player of the tournament awards.</p>`:""}${rows.some(r=>r.partial)?`<p class="hint">* Some of these games only recorded the scorers, so this counts the scorers and player of the match and may be missing other games she played.</p>`:""}`;
}

function compSplitNs(n,list,ts){const rows=COMPS.map(c=>{const l=list.filter(m=>m.comp===c);const o=playerStats(l)[n]||{apps:0,potm:0};return {c,o,pt:c==="Tournament"?pottCount(n,ts):0}}).filter(r=>r.o.apps||r.o.potm||r.pt);
  if(!rows.length)return `<p class="hint">Nothing recorded yet.</p>`;
  return `<div class="scroll"><table class="lb cs"><thead><tr><th></th><th>Apps</th><th>PotM</th></tr></thead><tbody>${rows.map(r=>`<tr><td><span class="ctag c-${r.c.toLowerCase()}">${compName(r.c)}</span></td><td>${r.o.apps}</td><td>${r.o.potm}${r.pt?`<span class="hint pt" title="Player of the tournament">+${r.pt} 🏆</span>`:""}</td></tr>`).join("")}</tbody></table></div>${rows.some(r=>r.pt)?`<p class="hint">🏆 Player of the tournament awards.</p>`:""}`;
}
function oppsView(){if(noScores())return oppsNoScores();
  const today=new Date().toISOString().slice(0,10);const groups={};
  matches.forEach(m=>{if(!m.opp||(m.comp==="Tournament"&&!m.tournament_id))return;const k=oppKey(m.opp);(groups[k]=groups[k]||[]).push(m)});
  const rows=Object.values(groups).map(list=>{const done=sortMatches(list.filter(result));const t=teamStats(done);
    const next=sortMatches(list.filter(m=>!result(m)&&!m.postponed&&m.date>=today))[0];
    const pp=list.some(m=>m.postponed&&!result(m));const name=(next||sortMatches(list).slice(-1)[0]).opp;return {name,t,done,next,pp}})
    .sort((a,b)=>(a.next?a.next.date:"9")<(b.next?b.next.date:"9")?-1:(a.next?a.next.date:"9")>(b.next?b.next.date:"9")?1:b.t.P-a.t.P||a.name.localeCompare(b.name));
  return `<section class="card"><h2>Head to head</h2><p class="hint" style="margin-bottom:10px">Every team we've played or are due to play, with the next game first. Last 5 reads oldest to newest. Tap a team to see every result against them.</p>
   <div class="scroll"><table class="lb"><thead><tr><th>Opponent</th><th>P</th><th>W</th><th>D</th><th>L</th><th>F</th><th>A</th><th>Last 5</th><th>Next</th></tr></thead><tbody>
   ${rows.map(({name,t,done,next,pp})=>`<tr class="click" data-opp="${esc(name)}"><td>${badge(name,"sm")}${esc(name)}${canWrite&&!badgeOf(name)?` <label class="bup" onclick="event.stopPropagation()">+ badge<input type="file" accept="image/*" data-badge="${esc(name)}"></label>`:""}</td><td>${t.P}</td><td>${t.W}</td><td>${t.D}</td><td>${t.L}</td><td>${t.F}</td><td>${t.A}</td>
     <td><div class="form" style="justify-content:flex-end">${done.slice(-5).map(m=>`<span class="chip ${result(m)}" title="${esc(ukDate(m.date))} ${m.us}-${m.them}">${result(m)}</span>`).join("")||"–"}</div></td>
     <td>${next?ukDate(next.date):pp?"Postponed":"–"}</td></tr>`).join("")}
   </tbody></table></div></section>`;
}
function oppsNoScores(){const today=new Date().toISOString().slice(0,10);const groups={};
  matches.forEach(m=>{if(!m.opp||(m.comp==="Tournament"&&!m.tournament_id))return;const k=oppKey(m.opp);(groups[k]=groups[k]||[]).push(m)});
  const rows=Object.values(groups).map(list=>{const p=list.filter(m=>counted(m)&&!isFixture(m)).length;const next=sortMatches(list.filter(m=>isFixture(m)&&!m.postponed&&m.date>=today))[0];return {name:(next||sortMatches(list).slice(-1)[0]).opp,p,next}})
    .sort((a,b)=>(a.next?a.next.date:"9").localeCompare(b.next?b.next.date:"9")||b.p-a.p||a.name.localeCompare(b.name));
  return `<section class="card"><h2>Teams we play</h2><p class="hint" style="margin-bottom:10px">Every team we've played or are due to play, with the next game first.</p>
   <div class="scroll"><table class="lb"><thead><tr><th>Opponent</th><th>Played</th><th>Next</th></tr></thead><tbody>
   ${rows.map(({name,p,next})=>`<tr class="click" data-opp="${esc(name)}"><td>${badge(name,"sm")}${esc(name)}</td><td>${p}</td><td>${next?ukDate(next.date):"–"}</td></tr>`).join("")}
   </tbody></table></div></section>`;
}
function oppDetail(name){
  const list=sortMatches(matches.filter(m=>sameOpp(m.opp,name))).reverse();const t=teamStats(list.filter(result));
  return `<div class="stack"><button class="btn ghost" data-back style="align-self:flex-start">← All opponents</button>
  <section class="card"><div style="display:flex;align-items:center;gap:14px;margin-bottom:10px">${badge(name,"lg")}<h2 style="margin:0">${esc(name)}</h2>${canWrite?`<label class="bup btn ghost" style="margin-left:auto">${BADGES[oppKey(name)]?"Change badge":"Upload badge"}<input type="file" accept="image/*" data-badge="${esc(name)}"></label>`:""}</div>
    ${noScores()?"":`<div class="record">${[["P","Played",""],["W","Won","w"],["D","Drawn","d"],["L","Lost","l"],["F","Scored",""],["A","Conceded",""],["GD",RUGBY?"Points diff":"Goal diff",""]].map(([k,l,c])=>`<div class="rec ${c}"><b>${k==="GD"&&t.GD>0?"+":""}${t[k]}</b><span>${l}</span></div>`).join("")}</div>`}</section>
  <section class="card"><h3>Every game against them</h3><div class="list">${list.map(matchRow).join("")}</div></section></div>`;
}

// ---------- runs (28 Dec 2026): a player's run this season on their page ("Scored in 3 games running, still going"), and
// the best run this season when it was longer. Scoring, assists, clean sheets and unbeaten runs count the games the player
// played in, like the medals; a team game they missed ends a run of games played. Runs that come from scores are left out
// when the team keeps scores back (noGoals). ----------
function runsFor(n){const L=sortMatches(seasonMatches().filter(m=>counted(m)&&!isFixture(m))),R={},asOn=!!SP.assists&&assistsTracked(season);
  const bump=(k,on)=>{const o=R[k]||(R[k]={now:0,best:0});if(on){o.now++;o.best=Math.max(o.best,o.now)}else o.now=0};
  L.forEach(m=>{const pl=played(m),known=m.apps!==false&&Object.keys(pl).length;
    if(n in pl){if(known)bump("apps",true);const g=+pl[n]||0,a=asOn?+(assistsOf(m)[n])||0:0,r=result(m);
      bump("sc",g>0);if(asOn)bump("ga",g>0||a>0);
      if(!RUGBY&&n in keepersOf(m)&&r)bump("cs",+m.them===0);
      if(r)bump("unb",r!=="L")}
    else if(known)bump("apps",false)});
  return R}
function runsCard(n){const R=runsFor(n),sc=!noGoals(),G=RUGBY?"Scored a try":"Scored",out=[];
  const T={sc:[sc,"🔥",x=>`${G} in ${x} games running`],ga:[sc,"🎯",x=>`Scored or set one up in ${x} games running`],cs:[sc,"🧤",x=>`${x} clean sheets in a row in goal`],
    unb:[sc,"🛡️",x=>`Unbeaten in ${x} games played`],apps:[true,"🔗",x=>`Played ${x} team games in a row`]};
  Object.entries(T).forEach(([k,[on,ic,txt]])=>{const o=R[k];if(!on||!o||o.best<2)return;if(k==="ga"&&R.sc&&R.ga.now<=R.sc.now&&R.ga.best<=R.sc.best)return;
    out.push({live:o.now>=2,h:`<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)"><span aria-hidden="true" style="font-size:20px;line-height:1.2">${ic}</span><span>${o.now>=2?`<b>${txt(o.now)}</b>, still going${o.best>o.now?`<span class="hint" style="display:block">Best this season: ${o.best}</span>`:""}`:`${txt(o.best)}<span class="hint" style="display:block">Best run this season</span>`}</span></div>`})});
  if(!out.length)return "";out.sort((a,b)=>b.live-a.live);
  return `<section class="card"><h3>${out[0].live?"🔥 On a run":"Best runs this season"}</h3>${out.map(x=>x.h).join("")}</section>`}
function playerDetail(n){
  const ss=seasons().slice().reverse();
  const rows=ss.map(s=>{const l=sortMatches(matches.filter(m=>seasonOf(m.date)===s));const o=playerStats(l)[n]||{apps:0,goals:0,assists:0,potm:0};return {s,o,tracked:appsTracked(l),partial:appsTracked(l)&&l.filter(counted).some(m=>m.apps===false)}}).filter(r=>r.o.goals||r.o.apps||r.o.potm||r.o.assists||r.o.gk);
  const games=sortMatches(matches.filter(m=>counted(m)&&n in played(m)||m.potm===n||n in assistsOf(m)||n in kicksOf(m))).reverse();
  const tot=playerStats(matches)[n]||{apps:0,goals:0,potm:0};
  return `<div class="stack"><button class="btn ghost" data-back style="align-self:flex-start">← All players</button>
  <section class="card"><div class="pcard">${PHOTOS[n]?`<div class="pphoto">${pface(n,"")}<span>${esc(numOf(n))||""}</span></div>`:`<div class="big">${esc(numOf(n))||"·"}</div>`}<div><h2 style="margin:0">${esc(n)}</h2><p class="hint">${noGoals()?`${tot.apps||0} appearances · `:RUGBY?`${tot.goals} career tries · ${tot.pts||0} points · `:`${tot.goals} career goals · ${tot.assists||0} assists · `}${tot.potm} ${esc(TEAM.potm&&TEAM.potm.sponsor||"player of the match")} awards${(k=>k?` · ${k} player of the tournament`:"")(tournaments.filter(t=>t.potm===n).length)}${(k=>k?` · ${k} player of the month`:"")(pomOf(n).length)}</p>${canWrite?`<label class="bup btn ghost">${PHOTOS[n]?"Change photo":"Add photo"}<input type="file" accept="image/*" data-photo="${esc(n)}"></label> <span class="hint">Everyone can see player photos.</span>`:""}</div></div></section>
  <button class="btn gold" data-story="${esc(n)}" style="align-self:flex-start">✨ ${esc(n)}'s ${esc(season)} season story</button>
  ${runsCard(n)}${pcPlayerCard(n)}${ctPlayerCard(n)}
  ${(L=>L.length?`<section class="card"><h3>Player of the month</h3>${L.map(x=>`<div class="potm">${POM_IC} ${esc(pomLabel(x.month))}${x.note?` <span class="meta">· ${esc(x.note)}</span>`:""}</div>`).join("")}${canWrite?`<div class="mg edit-only" style="margin-top:8px">${L.map(x=>`<button class="mini" data-pomgfx="${esc(x.month)}">${esc(pomMonthName(x.month))} poster</button>`).join("")}</div>`:""}</section>`:"")(pomOf(n))}
  ${(ms=>ms.length?`<section class="card"><h3>Milestones</h3>${ms.map(msRow).join("")}</section>`:"")(milestones().filter(x=>x.n===n))}
  ${fyPlayerCard(n)}${playerMedalCard(n)}
  ${rtPlayerCard(n)}${bdPlayerCard(n)}${kitPlayerCard(n)}<div class="csgrid"><section class="card"><h3>${esc(season)} by competition</h3>${compSplit(n,seasonMatches(),seasonTournaments())}</section>
  <section class="card"><h3>Career by competition</h3>${compSplit(n,matches.filter(m=>m.stage!=="placeholder"),tournaments)}</section></div>
  ${noGoals()?"":`<section class="card"><h3>By season</h3><table class="lb"><thead><tr><th>Season</th><th>Apps</th><th>${SP.Goals}</th>${RUGBY?"<th>Kicks</th><th>Points</th>":"<th>Assists</th><th>Clean sheets</th>"}<th>PotM</th></tr></thead><tbody>
  ${rows.map(r=>`<tr><td>${r.s}</td><td>${r.tracked?r.o.apps+(r.partial?"*":""):"–"}</td><td>${r.o.goals}</td>${RUGBY?`<td>${esc(kickText(r.o))||"–"}</td><td>${r.o.pts||0}</td>`:`<td>${assistsTracked(r.s)?r.o.assists:"–"}</td><td>${r.o.gk?r.o.cs:"–"}</td>`}<td>${r.o.potm}</td></tr>`).join("")}</tbody></table>${rows.some(r=>r.partial)?`<p class="hint">* Some of these games only recorded the scorers, so this counts the scorers and player of the match and may be missing other games she played.</p>`:""}</section>`}
  <section class="card"><h3>Matches</h3><div class="list">${games.map(matchRow).join("")||`<p class="hint">No matches logged yet.</p>`}</div></section></div>`;
}

// ---------- footballers and team pins (8 Dec 2026): collectables for the children, beside medals and player cards ----------
// Each child designs a cartoon footballer (never a photo) and earns locker items (boots, headbands, keeper gloves, the
// captain's armband, celebrations) by turning up: games played, training sessions attended and a weekly at-home
// challenge the family ticks off. Never from goals, so every child can earn every item and nobody is ranked.
// Team pins: one pin for every club a child has played, drawn from made-up colours and the club's initials (never a
// real club badge, so no club's permission is needed). No scores are shown.
// Who sees them: only the child's own family (a phone signed in with the family code) and the team's coaches.
// Stored in public.player_avatar (supabase/51_footballers.sql: coaches and the child's own family only) and on this
// phone. Training counts come from my_training_attendance() (a family's own children only). Before the SQL is run
// everything still works, kept on this phone.
const FY_SKIN=["#F9D7BF","#EEC1A0","#D9A27A","#B97A52","#8D5A3B","#5E3B26"];
const FY_HAIR=["#1E1A17","#3B2618","#6B4226","#A0522D","#D9A441","#C2562B"];
const FY_STYLES=[["short","Short"],["pony","Ponytail"],["bun","Bun"],["long","Long"],["braids","Braids"],["curly","Curly"],["buzz","Very short"]];
// [id, slot, name, how it's won, [stat, how many] or null for everyone, value]
const FY_ITEMS=[
  ["b-black","boots","Black boots","Everyone starts with these",null,"#26232B"],
  ["b-blue","boots","Blue boots","Play 3 games",["g",3],"#3D8BFD"],
  ["b-red","boots","Red boots","Play 3 games in a row",["run",3],"#E53935"],
  ["b-pink","boots","Pink boots","Do 4 weekly challenges",["ch",4],"#FF5C8A"],
  ["b-gold","boots","Gold boots","Come to 10 training sessions",["tr",10],"#F2C230"],
  ["b-silver","boots","Silver boots","Play 25 games",["g",25],"#C0C6D4"],
  ["h-pink","head","Pink headband","Play your first game",["g",1],"#FF5C8A"],
  ["h-blue","head","Blue headband","Come to 5 training sessions",["tr",5],"#3D8BFD"],
  ["h-gold","head","Gold headband","Win "+POTM,["potm",1],"#F2C230"],
  ["g-keeper","hands","Keeper gloves","Play 5 games",["g",5],"#FF7A1A"],
  ["a-capt","arm","Captain's armband","Play 15 games",["g",15],"#F2C230"],
  ["c-stand","celeb","Standing proud","Everyone starts with this",null,"stand"],
  ["c-up","celeb","Arms up","Do your first weekly challenge",["ch",1],"up"],
  ["c-robot","celeb","The robot","Do 2 weekly challenges",["ch",2],"robot"],
  ["c-plane","celeb","The aeroplane","Play 10 games",["g",10],"plane"],
  ["c-flex","celeb","Muscles","Come to 20 training sessions",["tr",20],"flex"]
].map(([id,slot,name,how,need,val])=>({id,slot,name,how,need,val}));
const FY_SLOTS=[["all","All"],["boots","Boots"],["kit","Kit bits"],["celeb","Celebrations"]];
const FY_CH=RUGBY?["Make 30 passes to someone at home, both ways","Catch a high ball 10 times without dropping it","Practise 20 spin passes with your weaker hand",
  "Side-step round 5 shoes in the garden or park","Teach someone at home a skill you learned at training","Do 10 pop passes off the ground",
  "Run, stop, turn: 5 shuttle runs between two jumpers","Help tidy the kit bag or the cones after training"]
 :["Do 10 keepy-uppies (or as many as you can, then beat it)","Dribble the ball round 5 shoes in the garden or park","Kick the ball against a wall 50 times, using both feet",
  "Practise with your weaker foot for 10 minutes","Teach someone at home a skill you learned at training","Head the ball back to someone 10 times",
  "Do 20 toe taps on top of the ball","Try a new trick: a step-over, a drag-back or a Cruyff turn","Pass to someone 30 times without it stopping",
  "Stop the ball dead with the sole of your foot 20 times","Run, stop, turn: 5 shuttle runs between two jumpers","Help tidy the kit bag or the cones after training"];
const fyWeek=()=>Math.floor((Date.now()/864e5+3)/7);
const fyChallenge=()=>FY_CH[fyWeek()%FY_CH.length];
let FY={key:null,looks:{},db:null,tr:{},busy:false},fyKid=null,fyTab="locker",fyPart="skin",fyCat="all",fyDraft=null,fyQ=[];
const fyItem=id=>FY_ITEMS.find(x=>x.id===id);
// a family's own children; for a coach who is also a parent, the child they picked as their own (Fixtures or Training)
const fyMine=()=>canWrite?(coachKid()?[coachKid()]:[]):myKids();
const fyCan=n=>!!n&&(canWrite||myKids().includes(n)||(!!window.DEMO&&players.some(p=>p.name===n)));
function fyDefault(n){const h=[...String(n)].reduce((a,c)=>a+c.charCodeAt(0),0),sk=(TEAM.fySkin||[]).filter(i=>FY_SKIN[i]);
  return {skin:sk.length?sk[h%sk.length]:h%FY_SKIN.length,hc:(h>>1)%FY_HAIR.length,style:FY_STYLES[h%FY_STYLES.length][0],kit:Object.keys(TEAM.kits||{home:1})[0]||"home",num:String(numOf(n)||""),
    boots:"b-black",head:"",hands:"",arm:"",celeb:"c-stand",ch:[],made:false}}
// a skin tone only counts once the family has made the footballer themselves; until then it follows the team default
const fyLook=n=>{const d=fyDefault(n),s=FY.looks[n]||{},o=Object.assign({},d,s);if(!s.made)o.skin=d.skin;return o};
// ---- loading: looks from the database (or this phone), and training counts ----
function fyLoad(){const kids=canWrite?[]:myKids(),key=`${me?me.id:""}|${canWrite}|${kids.join(",")}`;if(FY.key===key||FY.busy)return;FY.key=key;FY.busy=true;
  players.forEach(p=>{try{const v=localStorage.getItem(SK+".fy."+p.name);if(v&&!FY.looks[p.name])FY.looks[p.name]=JSON.parse(v)}catch(e){}});
  (async()=>{try{if(sb&&(canWrite||kids.length)){
      const {data,error}=await sb.from("player_avatar").select("player,look");FY.db=!error;if(!error)(data||[]).forEach(r=>{if(r.look&&typeof r.look==="object"){FY.looks[r.player]=r.look;try{localStorage.setItem(SK+".fy."+r.player,JSON.stringify(r.look))}catch(e){}}});
      if(!canWrite){const r=await sb.rpc("my_training_attendance");FY.tr={};if(!r.error)(r.data||[]).forEach(x=>{(FY.tr[x.player]=FY.tr[x.player]||new Set()).add(String(x.day))})}}
    }catch(e){}FY.busy=false;if(["home","players","footy"].includes(view))render()})()}
function fyTrain(n){if(canWrite&&typeof ATT!=="undefined"&&ATT)return Object.values(ATT).filter(l=>l.includes(n)).length;return FY.tr[n]?FY.tr[n].size:0}
// what a child has done, for the locker: games played (any season), longest run of games in a row, training, awards, challenges
function fyStats(n){const L=sortMatches(matches.filter(m=>!m.practice&&counted(m)&&!isFixture(m)&&m.stage!=="placeholder"));let g=0,run=0,best=0,potm=0;
  L.forEach(m=>{const pl=played(m),known=m.apps!==false&&Object.keys(pl).length;if(n in pl){g++;run++;best=Math.max(best,run)}else if(known)run=0;if(m.potm===n)potm++});
  return {g,run:best,potm,tr:fyTrain(n),ch:(fyLook(n).ch||[]).length}}
function fyEarned(n,s){s=s||fyStats(n);return FY_ITEMS.filter(x=>!x.need||(s[x.need[0]]||0)>=x.need[1])}
function fyKitCols(k){const kits=TEAM.kits||{},c=TEAM.colours||{},K=kits[k]||Object.values(kits)[0]||{body:c.club||"#13804A",trim:c.gold||"#F2C230",ink:c.clubInk||"#fff"};
  const light=String(K.body).toLowerCase()==="#ffffff";return {shirt:K.body,trim:K.trim||K.band||c.gold||"#F2C230",ink:K.ink||(light?c.club:"#fff"),shorts:K.shorts||(light?(c.club||"#13804A"):"#FFFFFF"),socks:K.socks||K.body}}
function fyShade(hex,a){let n=parseInt(String(hex).replace("#","").padEnd(6,"0").slice(0,6),16),r=n>>16,g=n>>8&255,b=n&255;const f=v=>Math.max(0,Math.min(255,Math.round(a<0?v*(1+a):v+(255-v)*a)));return "#"+[f(r),f(g),f(b)].map(v=>v.toString(16).padStart(2,"0")).join("")}
// the footballer, drawn as an SVG. look = saved choices; pose overrides the worn celebration
function fyAvatar(look,o){o=o||{};const K=fyKitCols(look.kit),O="#2A2230",SW=2.6,s=FY_SKIN[look.skin]||FY_SKIN[1],sD=fyShade(s,-.14),h=FY_HAIR[look.hc]||FY_HAIR[2],hD=fyShade(h,-.25),hL=fyShade(h,.35);
  const it=id=>id?fyItem(id):null,boots=(it(look.boots)||fyItem("b-black")).val,band=it(look.head)?it(look.head).val:null,gloves=!!it(look.hands),arm=!!it(look.arm);
  const pose=o.pose||(it(look.celeb)||{val:"stand"}).val,sh=K.shirt,white=String(sh).toLowerCase()==="#ffffff",shD=fyShade(sh,white?-.08:-.18);
  const st=`stroke="${O}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"`;
  const limb=(d,c,w=11)=>`<path d="${d}" fill="none" stroke="${O}" stroke-width="${w+SW*2}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const P={stand:[["M54 128 Q48 146 52 162",52,166],["M146 128 Q152 146 148 162",148,166]],up:[["M58 120 Q46 98 44 70",44,64],["M142 120 Q154 98 156 70",156,64]],
    plane:[["M52 124 Q34 126 18 132",14,134],["M148 124 Q166 126 182 132",186,134]],robot:[["M54 128 Q40 132 36 112",36,106],["M146 128 Q152 146 148 162",148,166]],
    flex:[["M54 124 Q30 124 34 100",36,94],["M146 124 Q170 124 166 100",164,94]]}[pose]||null;
  const A=P||[["M54 128 Q48 146 52 162",52,166],["M146 128 Q152 146 148 162",148,166]];
  const arms=A.map(a=>limb(a[0],s)).join("");
  const hands=A.map(([,x,y])=>gloves?`<rect x="${x-11}" y="${y-11}" width="22" height="22" rx="8" fill="#FF7A1A" ${st}/><path d="M${x-11} ${y+5} H${x+11}" stroke="${O}" stroke-width="5"/>`:`<circle cx="${x}" cy="${y}" r="8" fill="${s}" ${st}/>`).join("");
  const fringe=`<path d="M63 70 C59 36 82 23 102 25 C125 26 141 40 137 70 C133 59 126 51 114 48 C104 57 86 59 74 54 C70 58 66 63 63 70Z" fill="${h}" ${st}/><path d="M80 34 C90 29 104 28 114 31" stroke="${hL}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>`;
  let back="",front="";const y=look.style;
  if(y==="pony"){back=`<path d="M124 38 C154 36 166 70 152 108 C148 94 142 86 132 80Z" fill="${hD}" ${st}/><circle cx="128" cy="40" r="5" fill="${band||"#FF5C8A"}" ${st}/>`;front=fringe}
  else if(y==="bun"){back=`<circle cx="100" cy="24" r="14" fill="${hD}" ${st}/>`;front=fringe}
  else if(y==="long"){back=`<path d="M64 60 C54 98 58 124 72 128 L128 128 C142 124 146 98 136 60Z" fill="${hD}" ${st}/>`;front=fringe}
  else if(y==="braids"){const br=x=>[0,1,2,3].map(i=>`<ellipse cx="${x}" cy="${86+i*12}" rx="6.5" ry="7.5" fill="${hD}" ${st}/>`).join("")+`<circle cx="${x}" cy="134" r="4" fill="${band||"#FF5C8A"}" ${st}/>`;back=br(64)+br(136);front=fringe}
  else if(y==="curly"){const C=[[68,58],[74,44],[86,34],[100,30],[114,34],[126,44],[132,58],[64,70],[136,70]];front=C.map(([x,yy])=>`<circle cx="${x}" cy="${yy}" r="12" fill="${h}" ${st}/>`).join("")+C.map(([x,yy])=>`<circle cx="${x}" cy="${yy}" r="10.6" fill="${h}"/>`).join("")+`<path d="M70 56 C80 44 96 40 112 44 C122 46 128 52 130 58 C118 52 100 52 84 58Z" fill="${h}"/>`}
  else if(y==="buzz")front=`<path d="M64 66 C62 36 84 28 100 28 C116 28 138 36 136 66 C128 52 116 46 100 46 C84 46 72 52 64 66Z" fill="${h}" ${st}/>`;
  else front=`<path d="M63 68 C58 36 80 22 102 24 C126 24 142 40 137 68 L132 56 L124 50 L117 57 L108 48 L99 56 L89 48 L81 56 L71 53Z" fill="${h}" ${st}/>`;
  const bandSvg=band?`<path d="M64 60 C84 46 116 46 136 60 L136 69 C116 56 84 56 64 69Z" fill="${band}" ${st}/>`:"";
  const armband=arm?`<path d="M140 118 L152 124 L149 132 L137 126Z" fill="#F2C230" ${st}/><text x="144.5" y="128.5" text-anchor="middle" font-family="Archivo Black,Arial Black,sans-serif" font-size="7" fill="${O}" transform="rotate(27 144.5 126)">C</text>`:"";
  const happy=pose!=="stand",num=esc(String(look.num||"").slice(0,2)),vb=o.head?"38 6 124 124":"0 0 200 262";
  return `<svg class="fyav" viewBox="${vb}" ${o.w?`width="${o.w}"`:""} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cartoon footballer">
 <ellipse cx="100" cy="252" rx="50" ry="7" fill="rgba(0,0,0,.13)"/>${back}
 ${limb("M88 184 V206",s,13)}${limb("M112 184 V206",s,13)}
 <rect x="78" y="200" width="20" height="35" rx="5" fill="${K.socks}" ${st}/><rect x="102" y="200" width="20" height="35" rx="5" fill="${K.socks}" ${st}/>
 <path d="M78 208 H98 M102 208 H122" stroke="${K.trim}" stroke-width="4"/>
 <path d="M98 232 L98 246 Q98 250 93 250 L68 250 Q62 250 62 244 Q62 236 72 234 L78 230Z" fill="${boots}" ${st}/>
 <path d="M102 232 L102 246 Q102 250 107 250 L132 250 Q138 250 138 244 Q138 236 128 234 L122 230Z" fill="${boots}" ${st}/>
 <path d="M66 246 H96 M104 246 H134" stroke="rgba(255,255,255,.55)" stroke-width="2"/>
 <path d="M66 160 H134 L138 192 Q122 194 104 192 L100 186 L96 192 Q78 194 62 192Z" fill="${K.shorts}" ${st}/>
 <path d="M66 166 L63 190 M134 166 L137 190" stroke="${K.trim}" stroke-width="3"/>
 ${arms}
 <path d="M76 103 Q100 96 124 103 L142 111 Q152 118 154 132 L140 136 L137 168 Q100 173 63 168 L60 136 L46 132 Q48 118 58 111Z" fill="${sh}" ${st}/>
 <path d="M120 104 L142 111 Q152 118 154 132 L140 136 L137 168 Q128 170 118 170 Q126 140 120 104Z" fill="${shD}" opacity=".55"/>
 <path d="M47 129 L60 133 M153 129 L140 133" stroke="${K.trim}" stroke-width="4" stroke-linecap="round"/>
 <path d="M88 100 L100 112 L112 100" stroke="${K.trim}" stroke-width="5" fill="none" stroke-linejoin="round"/>
 ${num?`<text x="100" y="153" text-anchor="middle" font-family="Archivo Black,Arial Black,sans-serif" font-size="28" fill="${K.ink}" stroke="${white?"#fff":O}" stroke-width="${white?0:2.5}" paint-order="stroke">${num}</text>`:""}
 ${armband}${hands}
 <path d="M93 88 H107 V102 Q100 106 93 102Z" fill="${sD}" ${st}/>
 <circle cx="64" cy="72" r="7" fill="${s}" ${st}/><circle cx="136" cy="72" r="7" fill="${s}" ${st}/>
 <path d="M100 32 C124 32 137 48 137 68 C137 90 121 102 100 102 C79 102 63 90 63 68 C63 48 76 32 100 32Z" fill="${s}" ${st}/>
 ${front}${bandSvg}
 <path d="M80 62 Q87 58 93 61 M107 61 Q113 58 120 62" stroke="${hD}" stroke-width="3" fill="none" stroke-linecap="round"/>
 <ellipse cx="87" cy="72" rx="5" ry="6" fill="${O}"/><ellipse cx="113" cy="72" rx="5" ry="6" fill="${O}"/>
 <circle cx="89" cy="70" r="1.9" fill="#fff"/><circle cx="115" cy="70" r="1.9" fill="#fff"/><circle cx="85.5" cy="74.5" r=".9" fill="#fff"/><circle cx="111.5" cy="74.5" r=".9" fill="#fff"/>
 <ellipse cx="78" cy="84" rx="6" ry="3.6" fill="#FF6B6B" opacity=".28"/><ellipse cx="122" cy="84" rx="6" ry="3.6" fill="#FF6B6B" opacity=".28"/>
 <path d="M98 80 Q100 82 102 80" stroke="${sD}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
 <path d="M90 87 Q100 ${happy?99:95} 110 87 Z" fill="#7A2B35" ${st} stroke-width="2"/><path d="M95 ${happy?94:91} Q100 ${happy?90:89} 105 ${happy?94:91}" fill="#FF8A8A"/>
</svg>`}
// item pictures for the locker
function fyIcon(x){const O="#2A2230";if(x.slot==="boots")return `<svg viewBox="0 0 60 40" width="52"><path d="M8 10 Q8 4 16 4 L30 4 L32 22 L52 26 Q58 28 56 34 L6 34 Q2 34 4 28Z" fill="${x.val}" stroke="${O}" stroke-width="2" stroke-linejoin="round"/><g fill="${O}"><rect x="10" y="34" width="4" height="4"/><rect x="24" y="34" width="4" height="4"/><rect x="40" y="34" width="4" height="4"/></g></svg>`;
  if(x.slot==="head")return `<svg viewBox="0 0 60 40" width="52"><path d="M6 26 C18 6 42 6 54 26 L54 34 C42 16 18 16 6 34Z" fill="${x.val}" stroke="${O}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  if(x.slot==="hands")return `<svg viewBox="0 0 60 40" width="52"><rect x="6" y="6" width="20" height="26" rx="8" fill="${x.val}" stroke="${O}" stroke-width="2"/><rect x="34" y="6" width="20" height="26" rx="8" fill="${x.val}" stroke="${O}" stroke-width="2"/><path d="M6 26 H26 M34 26 H54" stroke="${O}" stroke-width="4"/></svg>`;
  if(x.slot==="arm")return `<svg viewBox="0 0 60 40" width="52"><rect x="4" y="11" width="52" height="18" rx="4" fill="${x.val}" stroke="${O}" stroke-width="2"/><text x="30" y="26" text-anchor="middle" font-family="Archivo Black,Arial Black,sans-serif" font-size="13" fill="${O}">C</text></svg>`;
  return `<div class="fyic-pose">${fyAvatar({skin:1,hc:2,style:"short",kit:Object.keys(TEAM.kits||{home:1})[0]||"home",num:""},{pose:x.val,w:46})}</div>`}
function fyName(n){return esc(n)}
// ---- team pins ----
const FY_PINC=[["#C8102E","#FFFFFF"],["#6CABDD","#0B2545"],["#F5A300","#111111"],["#0B2545","#FFFFFF"],["#5B2A86","#F2C230"],["#2E7D32","#FFFFFF"],["#B71C1C","#111111"],["#00838F","#FFFFFF"],["#EF6C00","#0B2545"],["#455A64","#FFD54F"],["#AD1457","#FFFFFF"],["#1565C0","#FFEB3B"]];
const FY_PINS=["halves","stripe","hoops","sash"];
function fyInit(name){const w=oppKey(name).split(" ").filter(x=>x&&!/^(u\d+s?|under|\d+s?|s|ladies|boys|blues|reds|whites)$/.test(x));
  if(!w.length)return "?";return (w.length===1?w[0].slice(0,2):w.slice(0,3).map(x=>x[0]).join("")).toUpperCase()}
let fyPinSeq=0;
function fyPin(name,size){const k=oppKey(name),h=[...k].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7),[c1,c2]=FY_PINC[h%FY_PINC.length],shape=FY_PINS[(h>>3)%FY_PINS.length],id="fyp"+(++fyPinSeq),ini=esc(fyInit(name));
  const clip=`clip-path="url(#c${id})"`;
  const pat=shape==="halves"?`<path d="M50 14 A36 36 0 0 1 50 86Z" fill="${c2}"/>`:shape==="stripe"?`<rect x="40" y="10" width="20" height="80" fill="${c2}" ${clip}/>`:shape==="hoops"?`<rect x="10" y="36" width="80" height="11" fill="${c2}" ${clip}/><rect x="10" y="56" width="80" height="11" fill="${c2}" ${clip}/>`:`<path d="M18 26 L84 70 L84 88 L10 40Z" fill="${c2}" ${clip}/>`;
  return `<svg class="fypin" viewBox="0 0 100 104" width="${size||76}" role="img" aria-label="${esc(name)} pin"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF1B8"/><stop offset=".45" stop-color="#E0B12E"/><stop offset="1" stop-color="#8A6512"/></linearGradient><clipPath id="c${id}"><circle cx="50" cy="50" r="36"/></clipPath></defs>
 <ellipse cx="54" cy="95" rx="30" ry="6" fill="rgba(0,0,0,.3)"/><circle cx="50" cy="50" r="44" fill="url(#${id})"/><circle cx="50" cy="50" r="36" fill="${c1}"/>${pat}
 <circle cx="50" cy="50" r="21" fill="rgba(0,0,0,.3)"/><text x="50" y="${ini.length>2?57:58}" text-anchor="middle" font-family="Archivo Black,Arial Black,sans-serif" font-size="${ini.length>2?17:21}" fill="#fff">${ini}</text>
 <path d="M22 34 Q34 16 56 14" stroke="rgba(255,255,255,.5)" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`}
// the clubs a child has played (any season), first game first; and clubs on this season's list not played yet
function fyPinsOf(n){const got={};sortMatches(matches.filter(m=>!m.practice&&counted(m)&&!isFixture(m)&&m.opp&&n in played(m))).forEach(m=>{const k=oppKey(m.opp);if(!k)return;
    const o=got[k]||(got[k]={key:k,name:m.opp,first:m.date,ha:m.ha,times:0});o.times++});
  const list=Object.values(got).sort((a,b)=>(a.first||"").localeCompare(b.first||"")),todo={};
  seasonMatches().forEach(m=>{const k=oppKey(m.opp);if(k&&m.stage!=="placeholder"&&!got[k]&&!todo[k])todo[k]=m.opp});return {list,todo:Object.values(todo)}}
// ---- the player page card and the home card ----
function fyPlayerCard(n){if(!fyCan(n))return "";fyLoad();const look=fyLook(n),e=fyEarned(n),P=fyPinsOf(n);
  return `<section class="card fycard"><div class="fystage sm" data-fy="open|${esc(n)}|locker">${fyAvatar(look)}</div><div class="fycard-b">
    <div class="eyebrow">${esc(n)}'s footballer</div><b class="fyttl">${look.made?`${e.length} of ${FY_ITEMS.length} locker items`:"Make your footballer"}</b>
    <p class="hint">${look.made?`${P.list.length} team pin${P.list.length===1?"":"s"} collected. `:""}Only ${esc(n)}'s family and the coaches can see this.</p>
    <div class="btns">${look.made?`<button class="mini" data-fy="open|${esc(n)}|locker">🎒 Locker</button><button class="mini" data-fy="open|${esc(n)}|make">✏️ Change</button>`:`<button class="btn gold" data-fy="open|${esc(n)}|make">✏️ Make ${esc(n)}'s footballer</button>`}<button class="mini" data-fy="open|${esc(n)}|pins">📍 Team pins</button></div></div></section>`}
// Home shows the card once per child (the first visit after it arrives, or until the ✕ is tapped); after that the
// footballer lives in the "What's on the site" menu as a tile (fyTiles).
const FY_SHOWN=new Set();
const fyHidden=n=>{try{return localStorage.getItem(SK+".fyhome."+n)==="1"}catch(e){return false}};
function fyTiles(){return fyMine().map(n=>`<button class="hm-tile" data-fy="open|${esc(n)}|${fyLook(n).made?"locker":"make"}"><span class="ic">⚽</span><b>${esc(n)}'s footballer</b><span>Locker, challenges and team pins</span></button>`).join("")}
function fyHomeCard(){const kids=fyMine().filter(n=>FY_SHOWN.has(n)||!fyHidden(n));if(!kids.length)return "";fyLoad();
  kids.forEach(n=>{if(!FY_SHOWN.has(n)){FY_SHOWN.add(n);try{localStorage.setItem(SK+".fyhome."+n,"1")}catch(e){}}});
  return kids.map(n=>{const look=fyLook(n),P=fyPinsOf(n);return `<section class="card fycard fyhome"><button class="fyx" data-fy="hide|${esc(n)}" aria-label="Hide this card" title="Hide (it stays in the menu below)">✕</button><div class="fystage sm" data-fy="open|${esc(n)}|locker">${fyAvatar(look)}</div><div class="fycard-b">
    <div class="eyebrow">${esc(n)}'s footballer</div><b class="fyttl">${look.made?`${fyEarned(n).length} of ${FY_ITEMS.length} locker items · ${P.list.length} pin${P.list.length===1?"":"s"}`:`Make ${esc(n)}'s own footballer`}</b>
    <p class="hint">${look.made?`This week's challenge: ${esc(fyChallenge())}`:"Pick hair, skin and kit, then earn boots, gloves and celebrations by turning up."}</p>
    <div class="btns">${look.made?`<button class="mini" data-fy="open|${esc(n)}|locker">🎒 Locker</button><button class="mini" data-fy="open|${esc(n)}|pins">📍 Team pins</button>`:`<button class="btn gold" data-fy="open|${esc(n)}|make">✏️ Start</button>`}</div></div></section>`}).join("")}
// ---- the page: make, locker, pins ----
// ---------- kick-up records (28 Dec 2026): on a child's footballer page the family logs keepy-uppies with the left foot,
// the right foot and both feet, and tries to beat the best. Kept in the footballer's saved look (look.ku), so it needs no
// database change, and only the child's family and the coaches see it. Football only. ----------
const KU_FEET=[["l","Left foot"],["r","Right foot"],["b","Both feet"]];
let kuFoot="b";
const kuOf=n=>Object.assign({l:0,r:0,b:0,ld:"",rd:"",bd:"",log:[]},fyLook(n).ku||{});
function fyKickups(n){const k=kuOf(n),nm=f=>(KU_FEET.find(x=>x[0]===f)||[,""])[1];
  return `<section class="card"><h3 style="margin-top:0">⚽ Kick-up records</h3><p class="hint" style="margin-top:0">How many keepy-uppies before the ball touches the ground? Pick a foot, have a go, then type how many. Beat the best to set a new record.</p>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0">${KU_FEET.map(([f,l])=>`<button type="button" data-fy="kufoot|${f}" aria-pressed="${kuFoot===f}" style="border:2px solid ${kuFoot===f?"var(--club)":"var(--line)"};background:${kuFoot===f?"var(--field)":"var(--card)"};color:var(--ink);border-radius:14px;padding:10px 6px;text-align:center;font:inherit;cursor:pointer">
      <span style="display:block;font-size:13px;font-weight:700">${l}</span><span style="display:block;font-family:var(--display);font-size:30px;line-height:1.2">${k[f]||0}</span><span class="hint" style="display:block;font-size:12px">${k[f+"d"]?`Best · ${esc(mdNice(k[f+"d"]))}`:"No record yet"}</span></button>`).join("")}</div>
    <div class="btns" style="align-items:center"><input id="kuNum" type="number" inputmode="numeric" min="0" max="9999" placeholder="How many?" aria-label="How many kick-ups with the ${esc(nm(kuFoot).toLowerCase())}" style="max-width:150px"><button type="button" class="btn gold" data-fy="kusave">Save ${esc(nm(kuFoot).toLowerCase())}</button></div>
    ${k.log.length?`<h3 style="margin-top:14px">Latest goes</h3><div class="list">${k.log.slice(0,8).map(x=>`<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--line)"><span>${esc(mdNice(x.d))} · ${esc(nm(x.f))}</span><b>${+x.v||0}${x.rec?" 🏆":""}</b></div>`).join("")}</div>`:""}</section>`}
async function kuSave(n){const el=document.getElementById("kuNum"),v=Math.floor(+(el&&el.value));if(!el||el.value===""||!(v>=0)||v>9999){toast("Type how many kick-ups.");return}
  const look=fyLook(n),k=kuOf(n),f=kuFoot,rec=v>(k[f]||0);
  if(rec){k[f]=v;k[f+"d"]=todayLocal()}k.log=[{d:todayLocal(),f,v,rec:rec||undefined},...(k.log||[])].slice(0,30);look.ku=k;
  await fySave(n,look);render();toast(rec?`New record, ${n}! ${v} with the ${(KU_FEET.find(x=>x[0]===f)||[,""])[1].toLowerCase()}. 🏆`:`Saved. The record is ${k[f]}. Keep going!`)}
function fyView(){const n=fyKid;if(!fyCan(n))return `<div class="stack"><section class="card empty">Footballers are only for the ${esc(PRN.kid)}'s own family and the coaches. Sign in with your family code on the Parents page.</section></div>`;fyLoad();
  const tabs=`<div class="fytabs">${[["make","✏️ Make"],["locker","🎒 Locker"],["pins","📍 Team pins"],...(RUGBY?[]:[["ku","⚽ Kick-ups"]])].map(([k,l])=>`<button class="fytab${fyTab===k?" on":""}" data-fy="tab|${k}">${l}</button>`).join("")}</div>`;
  return `<div class="stack"><button class="btn ghost" data-player="${esc(n)}" style="align-self:flex-start">← ${esc(n)}</button>
    <section class="card"><h2 style="margin:0">${fyTab==="ku"&&!RUGBY?`${esc(n)}'s kick-ups`:fyTab==="pins"?`${esc(n)}'s team pins`:fyTab==="make"?`Make ${esc(n)}'s footballer`:`${esc(n)}'s locker`}</h2><p class="hint" style="margin:4px 0 10px">Only ${esc(n)}'s family and the coaches can see this.</p>${tabs}</section>
    ${fyTab==="make"?fyMake(n):fyTab==="ku"&&!RUGBY?fyKickups(n):fyTab==="pins"?fyPinsView(n):fyLocker(n)}</div>`}
function fyMake(n){const d=fyDraft&&fyDraft.n===n?fyDraft.look:(fyDraft={n,look:fyLook(n)}).look;
  const parts=[["skin","Skin"],["hair","Hair"],["colour","Colour"],["kit","Kit"],["num","Number"]];
  const sw=(k,list,cur)=>`<div class="fysw">${list.map((c,i)=>`<button class="${i===cur?"on":""}" style="background:${c}" data-fy="set|${k}|${i}" aria-label="Colour ${i+1}"></button>`).join("")}</div>`;
  let body="";
  if(fyPart==="skin")body=`<div class="eyebrow">Skin tone</div>${sw("skin",FY_SKIN,+d.skin)}`;
  else if(fyPart==="hair")body=`<div class="eyebrow">Hair style</div><div class="fyopts">${FY_STYLES.map(([k,l])=>`<button class="${d.style===k?"on":""}" data-fy="set|style|${k}" aria-label="${l}">${fyAvatar(Object.assign({},d,{style:k,head:""}),{head:1})}<span>${l}</span></button>`).join("")}</div>`;
  else if(fyPart==="colour")body=`<div class="eyebrow">Hair colour</div>${sw("hc",FY_HAIR,+d.hc)}`;
  else if(fyPart==="kit"){const ks=Object.keys(TEAM.kits||{home:1});body=`<div class="eyebrow">Team kit</div><div class="fyopts">${ks.map(k=>`<button class="${d.kit===k?"on":""}" data-fy="set|kit|${esc(k)}">${fyAvatar(Object.assign({},d,{kit:k}))}<span>${esc((TEAM.kits&&TEAM.kits[k]&&TEAM.kits[k].label)||k)}</span></button>`).join("")}</div>`}
  else body=`<div class="eyebrow">Shirt number</div><input class="fynum" id="fyNum" inputmode="numeric" maxlength="2" value="${esc(d.num)}"><p class="hint">${numOf(n)?`${esc(n)}'s squad number is ${esc(numOf(n))}.`:""} Any number from 1 to 99.</p>`;
  return `<section class="card"><div class="fystage">${fyAvatar(d)}</div>
    <div class="fyparts">${parts.map(([k,l])=>`<button class="fytab${fyPart===k?" on":""}" data-fy="part|${k}">${l}</button>`).join("")}</div>
    <div class="fypanel">${body}</div>
    <div class="btns"><button class="btn ghost" data-fy="random">🎲 Surprise me</button><button class="btn gold" data-fy="save">Save ${esc(n)}'s footballer</button></div></section>`}
function fyLocker(n){const look=fyLook(n),s=fyStats(n),got=new Set(fyEarned(n,s).map(x=>x.id));
  const left=FY_ITEMS.filter(x=>!got.has(x.id)).map(x=>({x,p:Math.min(.99,(s[x.need[0]]||0)/x.need[1])})).sort((a,b)=>b.p-a.p).slice(0,2);
  const wearing=x=>look[x.slot]===x.id,inCat=x=>fyCat==="all"||(fyCat==="kit"?["head","hands","arm"].includes(x.slot):x.slot===fyCat);
  const ch=fyChallenge(),done=(look.ch||[]).includes(fyWeek());
  return `<section class="card fylock-top"><div class="fystage">${fyAvatar(look)}</div><div><div class="eyebrow">Next to win</div>
      ${left.length?left.map(({x,p})=>`<div class="fynext"><b>${esc(x.name)}</b><span class="hint">${esc(x.how)} (${Math.min(s[x.need[0]]||0,x.need[1])} of ${x.need[1]})</span><div class="fybar"><i style="width:${Math.round(p*100)}%"></i></div></div>`).join(""):`<p><b>${esc(n)} has every item!</b></p>`}
      ${look.made?"":`<p class="hint">Tip: <button class="mini" data-fy="tab|make">make ${esc(n)}'s footballer</button> first.</p>`}</div></section>
    <section class="card fych"><div class="eyebrow">This week's challenge</div><p style="margin:4px 0 8px"><b>${esc(ch)}</b></p>
      ${done?`<p class="hint">✅ Done this week. A new one comes on Monday. ${(look.ch||[]).length} done so far.</p>`:`<div class="btns"><button class="btn gold" data-fy="chal">✅ ${esc(n)} did it</button></div><p class="hint">Do it at home with someone, then tap the button. ${(look.ch||[]).length} done so far.</p>`}</section>
    <section class="card"><div class="fyparts">${FY_SLOTS.map(([k,l])=>`<button class="fytab${fyCat===k?" on":""}" data-fy="cat|${k}">${l}</button>`).join("")}</div>
      <div class="fygrid">${FY_ITEMS.filter(inCat).map(x=>{const g=got.has(x.id),w=wearing(x);return `<button class="fyitem${g?"":" locked"}${w?" worn":""}" ${g?`data-fy="wear|${x.id}"`:`data-fy="how|${x.id}"`}>${g?"":`<i class="fypad">🔒</i>`}<span class="fyic">${fyIcon(x)}</span><b>${esc(x.name)}</b><span class="hint">${w?"Wearing":g?"Tap to wear":esc(x.how)}</span>${!g&&x.need?`<div class="fybar"><i style="width:${Math.round(Math.min(1,(s[x.need[0]]||0)/x.need[1])*100)}%"></i></div>`:""}</button>`}).join("")}</div>
      <p class="hint" style="margin-top:10px">Every ${esc(PRN.kid)} can earn every item, by turning up and trying. Goals never count, and nobody is compared with anyone else.${canWrite?"":` Training counts once the coaches tick the training register.`}</p></section>`}
function fyPinsView(n){const P=fyPinsOf(n);
  return `<section class="card"><p style="margin:0 0 10px"><b>${P.list.length} club${P.list.length===1?"":"s"} played</b>${P.todo.length?` · ${P.todo.length} still to play this season`:""}</p>
    <div class="fyboard">${P.list.map(o=>`<div class="fypinw">${fyPin(o.name)}<b>${esc(o.name)}</b><span>${o.times>1?`Played ${o.times} times`:`First game ${ukDate((o.first||"")+"T12:00:00")}`}</span></div>`).join("")}
      ${P.todo.map(name=>`<div class="fypinw off"><svg viewBox="0 0 100 104" width="76"><circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="2.5" stroke-dasharray="6 5"/><text x="50" y="58" text-anchor="middle" font-family="Archivo Black,Arial Black,sans-serif" font-size="22" fill="rgba(255,255,255,.4)">?</text></svg><b>${esc(name)}</b><span>Not played yet</span></div>`).join("")}
      ${!P.list.length&&!P.todo.length?`<p class="fyempty">Pins appear here after ${esc(n)}'s games.</p>`:""}</div>
    <p class="hint" style="margin-top:10px">A pin for every club ${esc(n)} plays. Pins use each club's initials and colours we've picked, not their real badge.</p></section>`}
// ---- saving ----
async function fySave(n,look){FY.looks[n]=look;try{localStorage.setItem(SK+".fy."+n,JSON.stringify(look))}catch(e){}
  if(sb&&FY.db!==false&&!window.DEMO_NO_DB){try{const {error}=await sb.from("player_avatar").upsert({player:n,look,updated:new Date().toISOString()},{onConflict:"player"});if(error)FY.db=false}catch(e){}}}
// ---- pop-ups: a new locker item or a new pin for a signed-in family's own child ----
function fyCheck(){if(document.querySelector(".fypop"))return;const kids=fyMine();if(!kids.length)return;fyLoad();if(FY.busy)return;
  kids.forEach(n=>{const now=[...fyEarned(n).filter(x=>x.need).map(x=>"i:"+x.id),...fyPinsOf(n).list.map(o=>"p:"+o.key)],k=SK+".fyseen."+n;let seen=null;try{seen=JSON.parse(localStorage.getItem(k)||"null")}catch(e){}
    if(!seen){try{localStorage.setItem(k,JSON.stringify(now))}catch(e){}return}
    now.filter(x=>!seen.includes(x)).forEach(x=>{if(!fyQ.some(q=>q.n===n&&q.x===x))fyQ.push({n,x})})});
  if(fyQ.length&&!document.querySelector(".mdpop"))fyPop()}
function fyPop(){const q=fyQ.shift();if(!q)return;const {n,x}=q,k=SK+".fyseen."+n;try{const s=JSON.parse(localStorage.getItem(k)||"[]");s.push(x);localStorage.setItem(k,JSON.stringify(s))}catch(e){}
  let inner="";
  if(x.startsWith("i:")){const it=fyItem(x.slice(2));if(!it)return fyPop();const look=Object.assign({},fyLook(n),{[it.slot]:it.id});
    inner=`<div class="kick">New in ${esc(n)}'s locker!</div><div class="fyburst">${fyAvatar(look,{pose:it.slot==="celeb"?it.val:"up",w:180})}</div><h2>${esc(it.name)}</h2><p>${esc(it.how)}. Brilliant, ${esc(n)}!</p>
      <div class="btns"><button class="btn ghost" data-fy="close">Later</button><button class="btn gold" data-fy="put|${esc(n)}|${it.id}">Put ${it.slot==="boots"||it.slot==="hands"?"them":"it"} on</button></div>`}
  else{const o=fyPinsOf(n).list.find(p=>"p:"+p.key===x);if(!o)return fyPop();const tot=fyPinsOf(n);
    inner=`<div class="kick">New pin for ${esc(n)}'s board!</div><div class="fyburst">${fyPin(o.name,170)}</div><h2>${esc(o.name)}</h2><p>That's ${tot.list.length} club${tot.list.length===1?"":"s"} played${tot.todo.length?`, ${tot.todo.length} still to play this season`:""}.</p>
      <div class="btns"><button class="btn gold" data-fy="pinsee|${esc(n)}">See the board</button><button class="btn ghost" data-fy="close">Close</button></div>`}
  document.body.insertAdjacentHTML("beforeend",`<div class="fypop" role="dialog" aria-modal="true"><div class="fypop-in"><div class="fyrays"></div>${inner}</div></div>`)}
function fyClosePop(){const p=document.querySelector(".fypop");if(p)p.remove();if(fyQ.length)setTimeout(fyPop,300)}
document.addEventListener("click",async e=>{const b=e.target.closest("[data-fy]");if(!b)return;e.preventDefault();e.stopPropagation();
  const [a,x,y]=b.dataset.fy.split("|");
  if(a==="open"){fyKid=x;fyTab=y||"locker";fyDraft=null;fyPart="skin";setView("footy");return}
  if(a==="tab"){fyTab=x;fyDraft=null;render();return}
  if(a==="part"){fyPart=x;render();return}
  if(a==="kufoot"){kuFoot=x;render();return}
  if(a==="kusave"){await kuSave(fyKid);return}
  if(a==="cat"){fyCat=x;render();return}
  if(a==="set"&&fyDraft){fyDraft.look[x]=["skin","hc"].includes(x)?+y:y;render();return}
  if(a==="random"&&fyDraft){const r=l=>Math.floor(Math.random()*l);Object.assign(fyDraft.look,{skin:r(FY_SKIN.length),hc:r(FY_HAIR.length),style:FY_STYLES[r(FY_STYLES.length)][0]});render();return}
  if(a==="save"&&fyDraft){const el=document.getElementById("fyNum");if(el)fyDraft.look.num=el.value.replace(/\D/g,"").slice(0,2);const n=fyDraft.n,look=Object.assign({},fyDraft.look,{made:true});
    await fySave(n,look);fyDraft=null;fyTab="locker";toast(`${n}'s footballer is saved.`);render();return}
  if(a==="wear"){const n=fyKid,it=fyItem(x),look=fyLook(n);if(!it)return;look[it.slot]=look[it.slot]===it.id&&!["boots","celeb"].includes(it.slot)?"":it.id;await fySave(n,look);render();return}
  if(a==="how"){const it=fyItem(x);if(it)toast(`${it.name}: ${it.how}.`);return}
  if(a==="chal"){const n=fyKid,look=fyLook(n);look.ch=[...new Set([...(look.ch||[]),fyWeek()])];await fySave(n,look);toast(`Brilliant, ${n}! Challenge done.`);render();fyCheck();return}
  if(a==="put"){const it=fyItem(y),look=fyLook(x);if(it){look[it.slot]=it.id;await fySave(x,look)}fyClosePop();if(view==="footy"||view==="players"||view==="home")render();return}
  if(a==="pinsee"){fyClosePop();fyKid=x;fyTab="pins";setView("footy");return}
  if(a==="close"){fyClosePop();return}
  if(a==="hide"){FY_SHOWN.delete(x);try{localStorage.setItem(SK+".fyhome."+x,"1")}catch(err){}toast(`${x}'s footballer is in the menu on Home now.`);render();return}
},true);
document.addEventListener("input",e=>{if(e.target&&e.target.id==="fyNum"&&fyDraft){fyDraft.look.num=e.target.value.replace(/\D/g,"").slice(0,2);const st=document.querySelector(".fystage");if(st)st.innerHTML=fyAvatar(fyDraft.look)}});

// ---------- coach ratings: each player scored out of 10 after a game, for the coaches' player of the year ----------
// public.player_ratings (supabase/18_player_ratings.sql). Only signed-in coaches can read or write it: the database
// refuses everyone else, parents signed in with a family code included, so nothing here ever reaches a parent's phone.
let RT=null,rtMatch=null,rtDraft=null,rtSort="avg",rtBusy=false;
async function loadRatings(){RT=null;if(!sb||!canWrite)return;try{const {data,error}=await sb.from("player_ratings").select("match_id,player,score");if(!error)RT=data||[]}catch(e){}}
const rtGames=()=>seasonMatches().filter(m=>counted(m)&&!isFixture(m)&&!m.postponed).reverse();
function rtOf(id){const o={};(RT||[]).forEach(r=>{if(r.match_id===id)o[r.player]=r.score});return o}
const rtAvg=(t,n)=>n?(Math.round(t/n*10)/10).toFixed(1):"–";
// season totals for every player with at least one score, in the season picked at the top of the page
function rtTable(list){const ids=new Set(list.map(m=>m.id)),out={};
  (RT||[]).forEach(r=>{if(!ids.has(r.match_id))return;const o=out[r.player]||(out[r.player]={n:r.player,g:0,t:0,hi:0});o.g++;o.t+=+r.score;o.hi=Math.max(o.hi,+r.score)});
  const rows=Object.values(out).map(o=>Object.assign(o,{a:o.t/o.g}));
  return rows.sort(rtSort==="tot"?(x,y)=>y.t-x.t||y.a-x.a:(x,y)=>y.a-x.a||y.g-x.g||x.n.localeCompare(y.n))}
// who to score for a game: the team sheet, or the whole squad when it wasn't written down
function rtNames(m){const pl=Object.keys(played(m));const known=m.apps!==false&&pl.length;
  const names=known?pl:players.filter(inGames).map(p=>p.name);Object.keys(rtOf(m.id)).forEach(n=>{if(!names.includes(n))names.push(n)});
  return {known,names:names.sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b))}}
const rtWho=m=>`${m.ha==="A"?"at":"v"} ${esc(m.opp||"Opponent")}`;
const rtDate=m=>{const d=new Date(m.date+"T12:00:00");return ukDate(d,{weekday:"short"})};
const RT_LOCK=`<p class="hint rt-lock">🔒 Only coaches signed in to this site can see ratings. Parents, families and visitors never see them.</p>`;
function ratingsView(){
  if(!canWrite)return `<div class="stack"><section class="card empty">Ratings are for coaches only. Sign in as a coach to see them.</section></div>`;
  if(RT===null)return `<div class="stack"><section class="card"><h2 style="margin-top:0">Player ratings</h2><p class="hint">Ratings aren't switched on for this team's database yet. Ask Touchline Tales to turn them on.</p></section></div>`;
  if(rtMatch)return rtForm();
  const games=rtGames(),tab=rtTable(games),done=games.filter(m=>Object.keys(rtOf(m.id)).length),top=tab[0];
  const table=tab.length?`<table class="lb rt-tab"><thead><tr><th>#</th><th>Player</th><th>Games</th><th>Total</th><th>Average</th></tr></thead><tbody>
    ${tab.map((o,i)=>`<tr class="click" data-player="${esc(o.n)}"><td>${i+1}</td><td><span class="num">${esc(numOf(o.n))||"·"}</span>${esc(o.n)}</td><td>${o.g}</td><td>${o.t}</td><td><b>${rtAvg(o.t,o.g)}</b></td></tr>`).join("")}</tbody></table>
    <p class="hint" style="margin-top:8px">Average is the total divided by the number of games each player was scored in. Someone scored in only a few games can top the averages, so keep an eye on the Games column.</p>`
    :`<p class="hint">No scores yet this season. Pick a game below and give each ${esc(PL.replace(/s$/,""))} a score out of 10.</p>`;
  const row=m=>{const n=Object.keys(rtOf(m.id)).length,of=rtNames(m).names.length;
    return `<button class="rt-game" data-rtm="${esc(m.id)}"><span class="rt-g1">${badge(m.opp)}<span><b>${rtWho(m)}</b><small>${rtDate(m)} · ${esc(compName(m.comp||""))}</small></span></span>${n?`<span class="pill rt-ok">✓ ${n} scored</span>`:`<span class="pill rt-no">Score now</span>`}</button>`};
  return `<div class="stack">
  <section class="card"><h2 style="margin-top:0">Player ratings · ${esc(season)}</h2>
    <p>After each game, give every ${esc(PL.replace(/s$/,""))} who played a score out of 10. The totals and averages build up over the season to help pick the coaches' player of the year.</p>${RT_LOCK}</section>
  ${top?`<section class="card rt-lead"><div class="rt-trophy">🏆</div><div><div class="kick">Top of the ${rtSort==="tot"?"totals":"averages"}</div><b>${esc(top.n)}</b><span>${rtSort==="tot"?`${top.t} points from ${top.g} game${top.g===1?"":"s"}`:`${rtAvg(top.t,top.g)} average from ${top.g} game${top.g===1?"":"s"}`}</span></div></section>`:""}
  <section class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px"><h3 style="margin:0">Season table</h3>
    ${tab.length?`<div class="seg" role="group" aria-label="Sort by"><button data-rtsort="avg" aria-pressed="${rtSort==="avg"}">Average</button><button data-rtsort="tot" aria-pressed="${rtSort==="tot"}">Total</button></div>`:""}</div>${table}</section>
  <section class="card"><h3>Score a game</h3><p class="hint" style="margin-bottom:8px">${games.length?`${done.length} of ${games.length} game${games.length===1?"":"s"} scored this season.`:"No games played this season yet."}</p>
    <div class="stack" style="gap:8px">${games.map(row).join("")}</div></section></div>`;
}
function rtForm(){const m=matches.find(x=>x.id===rtMatch);const back=`<button class="btn ghost" data-rtback style="align-self:flex-start">← All ratings</button>`;
  if(!m)return `<div class="stack">${back}<section class="card empty">Game not found.</section></div>`;
  if(!rtDraft||rtDraft.id!==m.id)rtDraft={id:m.id,s:rtOf(m.id)};const {known,names}=rtNames(m),s=rtDraft.s;
  const pick=n=>`<div class="rt-p"><div class="rt-n"><span class="num">${esc(numOf(n))||"·"}</span><b>${esc(n)}</b>${m.potm===n?` <span title="${esc(POTM)}">${POTM_IC}</span>`:""}${+played(m)[n]>0?` <span class="hint">${SP.ball} ${played(m)[n]}</span>`:""}<span class="rt-v">${s[n]?`${s[n]}/10`:"–"}</span></div>
    <div class="rt-btns" role="group" aria-label="Score for ${esc(n)}">${[1,2,3,4,5,6,7,8,9,10].map(v=>`<button data-rtn="${esc(n)}" data-rtv="${v}" aria-pressed="${s[n]===v}">${v}</button>`).join("")}</div></div>`;
  const n=Object.keys(s).length,tot=Object.values(s).reduce((a,b)=>a+b,0);
  return `<div class="stack">${back}
  <section class="card"><h2 style="margin:0">${rtWho(m)}</h2><p class="hint">${longDate(m.date)} · ${esc(compName(m.comp||""))}</p>
    <p style="margin-top:8px">Tap a score out of 10 for each ${esc(PL.replace(/s$/,""))}. Tap it again to clear it.${known?"":` The team sheet wasn't written down for this game, so the whole squad is listed. Leave anyone who didn't play blank.`}</p>${RT_LOCK}</section>
  <section class="card rt-list">${names.map(pick).join("")||`<p class="hint">No ${esc(PL)} on the squad yet.</p>`}</section>
  <div class="btns rt-save"><button class="btn gold" id="rtSave"${rtBusy?" disabled":""}>Save scores</button><span class="hint">${n?`${n} scored · average ${rtAvg(tot,n)}`:"Nothing scored yet"}</span></div></div>`;
}
async function rtSave(){const d=rtDraft;if(!d||!canWrite||rtBusy)return;const old=rtOf(d.id);rtBusy=true;render();
  try{const up=Object.entries(d.s).filter(([n,v])=>old[n]!==v).map(([player,score])=>({match_id:d.id,player,score}));
    const gone=Object.keys(old).filter(n=>!(n in d.s));
    if(up.length){const {error}=await sb.from("player_ratings").upsert(up,{onConflict:"match_id,player"});if(error)throw error}
    if(gone.length){const {error}=await sb.from("player_ratings").delete().eq("match_id",d.id).in("player",gone);if(error)throw error}
    await loadRatings();rtMatch=null;rtDraft=null;toast("Scores saved. Only coaches can see them.")}
  catch(e){toast("Couldn't save the scores. Check your connection and try again.")}
  rtBusy=false;render();window.scrollTo({top:0})}
// on a player's page and the match page, for coaches only
function rtPlayerCard(n){if(!canWrite||!RT)return "";const games=rtGames().slice().reverse(),list=games.map(m=>[m,rtOf(m.id)[n]]).filter(([,v])=>v);
  if(!list.length)return "";const t=list.reduce((a,[,v])=>a+v,0);
  return `<section class="card edit-only"><h3>Coach ratings · ${esc(season)}</h3><p><b>${rtAvg(t,list.length)}</b> average from ${list.length} game${list.length===1?"":"s"} (${t} in total).</p>
    <div class="rt-hist">${list.map(([m,v])=>`<button class="rt-chip" data-rtm="${esc(m.id)}" title="${esc(rtDate(m))} ${rtWho(m)}"><b>${v}</b><small>${esc(oppIni(m.opp))}</small></button>`).join("")}</div>${RT_LOCK}</section>`}
const rtMatchBtn=m=>canWrite&&RT&&!isFixture(m)&&counted(m)?`<button class="mini" data-rtm="${esc(m.id)}">⭐ ${Object.keys(rtOf(m.id)).length?"Player ratings":"Rate players"}</button>`:"";
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.rtm){if(!canWrite)return;e.stopPropagation();rtMatch=b.dataset.rtm;rtDraft=null;const m=matches.find(x=>x.id===rtMatch);if(m&&seasonOf(m.date))season=seasonOf(m.date);setView("ratings");return}
  if("rtback" in b.dataset){rtMatch=null;rtDraft=null;render();window.scrollTo({top:0});return}
  if(b.dataset.rtsort){rtSort=b.dataset.rtsort;render();return}
  if(b.dataset.rtn&&rtDraft){const n=b.dataset.rtn,v=+b.dataset.rtv;if(rtDraft.s[n]===v)delete rtDraft.s[n];else rtDraft.s[n]=v;const y=window.scrollY;render();window.scrollTo({top:y});return}
  if(b.id==="rtSave"){rtSave();return}
},true);

// ---------- kit sizes: shirt, shorts and socks for each player, so ordering kit is easy ----------
// public.player_kit (supabase/21_kit_sizes.sql). Coaches read and write every player's sizes; a parent signed in with a
// family code only their own child's (the database enforces it). Visitors can't read any of it.
let KIT=null,kitDraft=null,kitBusy=false;
const KIT_F=[["shirt","Shirt"],["shorts","Shorts"],["socks","Socks"]];
const KIT_SIZES={shirt:["3-4","5-6","7-8","9-10","11-12","13","XS","S","M","L","XL","XXL"],shorts:["3-4","5-6","7-8","9-10","11-12","13","XS","S","M","L","XL","XXL"],
  socks:["Infant 9-12","Junior 12-2","Junior 13-3","Youth 3-6","Adult 7-11","Adult 12+"]};
// smallest to biggest for the order list: known sizes in the order above, anything else typed after them
const kitRank=(f,v)=>{const i=KIT_SIZES[f].findIndex(x=>x.toLowerCase()===String(v).toLowerCase());return i<0?99:i};
async function loadKit(){KIT=null;if(!sb||!(canWrite||myKids().length))return;try{const {data,error}=await sb.from("player_kit").select("player,shirt,shorts,socks,notes");if(!error){KIT={};(data||[]).forEach(r=>KIT[r.player]=r)}}catch(e){}}
const kitNames=()=>players.filter(p=>p.current).sort((a,b)=>(+a.num||99)-(+b.num||99)||a.name.localeCompare(b.name)).map(p=>p.name);
const kitClean=v=>String(v||"").trim().replace(/\s+/g," ");
const kitHas=r=>r&&(r.shirt||r.shorts||r.socks||r.notes);
function kitOrder(src){const names=kitNames(),out={};KIT_F.forEach(([f])=>{const c={};names.forEach(n=>{const v=src[n]&&kitClean(src[n][f]);if(v)c[v]=(c[v]||0)+1});
  out[f]=Object.entries(c).sort((a,b)=>kitRank(f,a[0])-kitRank(f,b[0])||a[0].localeCompare(b[0],undefined,{numeric:true}))});
  out.missing=names.filter(n=>!KIT_F.every(([f])=>src[n]&&kitClean(src[n][f])));return out}
function kitText(){const names=kitNames(),o=kitOrder(KIT||{}),k=KIT||{};
  const lines=[`Kit sizes: ${TEAM.name||""} ${TEAM.ageShort||""}`.trim()+` (${names.length} ${PL})`,""];
  KIT_F.forEach(([f,l])=>lines.push(`${l}: ${o[f].length?o[f].map(([v,c])=>`${v} x${c}`).join(", "):"none yet"}`));
  if(o.missing.length)lines.push("",`Still to add sizes for: ${o.missing.join(", ")}`);
  lines.push("","Player by player:");
  names.forEach(n=>{const r=k[n]||{},num=numOf(n);lines.push(`${num?num+" ":""}${n}: ${KIT_F.map(([f,l])=>`${l.toLowerCase()} ${kitClean(r[f])||"?"}`).join(", ")}${kitClean(r.notes)?` (${kitClean(r.notes)})`:""}`)});
  return lines.join("\n")}
const KIT_LOCK=`<p class="hint rt-lock">🔒 Only the coaches, and each family for their own ${esc(PRN.kid)}, can see kit sizes. Other families and visitors never see them.</p>`;
function kitInit(names){kitDraft=kitDraft||{};names.forEach(n=>{if(kitDraft[n])return;const r=(KIT||{})[n]||{};kitDraft[n]={shirt:r.shirt||"",shorts:r.shorts||"",socks:r.socks||"",notes:r.notes||""}})}
const kitDirtyText=()=>{const c=kitChanged().length;return c?`Changes for ${c} ${c===1?PL.replace(/s$/,""):PL} not saved yet`:"All saved"};
const kitRow=(n,tag)=>{const d=kitDraft[n]||{};return `<div class="kit-p"><div class="rt-n"><span class="num">${esc(numOf(n))||"·"}</span><b>${esc(n)}</b>${tag&&!kitHas(KIT[n])?` <span class="pill rt-no kit-new">To add</span>`:""}</div>
    <div class="kit-in">${KIT_F.map(([f,l])=>`<label class="f">${l}<input type="text" list="kit-${f}" maxlength="20" autocomplete="off" data-kitn="${esc(n)}" data-kitf="${f}" value="${esc(d[f])}" placeholder="Size"></label>`).join("")}</div>
    <label class="f kit-note">Notes (optional)<input type="text" maxlength="120" data-kitn="${esc(n)}" data-kitf="notes" value="${esc(d.notes)}" placeholder="e.g. goalkeeper top, gloves size 6, name on shirt"></label></div>`};
const kitDatalists=()=>KIT_F.map(([f])=>`<datalist id="kit-${f}">${KIT_SIZES[f].map(v=>`<option value="${esc(v)}">`).join("")}</datalist>`).join("");
// ---------- data hub (coach insights): the season's data shown as charts (coaches only) ----------
// Everything here is worked out on the coach's phone from data the site already loads for coaches (matches, availability,
// training attendance, player ratings). Nothing new is stored and parents never see it. Four tabs: players, playing time,
// availability and team. Charts are plain SVG/HTML with a title on every mark, and every chart has the numbers beside it.
let insTab="players",insPl=null,insCa=null,insCb=null;
const INS_TABS=[["players","Players"],["time","Game time"],["avail","Availability"],["training","Training"],["team","Team"],["squad","Squad plan"],["corners","Four corners"]];
function insGames(){return seasonMatches().filter(m=>counted(m)&&(result(m)||Object.keys(played(m)).length||m.potm))}
function insDate(m){return ukDate(String(m.date||"").slice(0,10))}
function insRoster(games){const s=new Set(players.filter(inGames).map(p=>p.name));games.forEach(m=>Object.keys(played(m)).forEach(n=>s.add(n)));
  return [...s].sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b))}
// did n play in m? a team sheet (apps) lists everyone; without one, scorers and the player of the match certainly played
function insIn(m,n){const pl=played(m);return n in pl&&(m.apps!==false||+pl[n]>0)||m.potm===n}
// share of the game n played (0 to 1), from the halves counter; null when it wasn't recorded for that game
function insShare(m,n){const h=halvesOf(m);if(!Object.keys(h).length||!(n in played(m)))return null;return Math.min(1,(+h[n]||0)/(m.live&&m.live.noHt?1:2))}
function insRate(m,n){if(!RT)return null;const r=rtOf(m.id)[n];return r==null?null:+r}
function insAvg(a){a=a.filter(v=>v!=null);return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
const insPct=v=>v==null?"–":Math.round(v*100)+"%";
function insTabs(){return `<div class="seg ins-tabs" role="tablist">${INS_TABS.map(([k,t])=>`<button data-instab="${k}" role="tab" aria-pressed="${insTab===k}">${t}</button>`).join("")}</div>`}
function insightsView(){
  if(!canWrite)return `<div class="stack"><section class="card empty">The data hub is for coaches only. Sign in as a coach to see it.</section></div>`;
  const games=insGames();
  const head=`<section class="card"><h2 style="margin-top:0">📊 Data hub · ${esc(season)}</h2><p class="hint">Your season as charts, worked out from what's already on the site. Only coaches can see this page. Tap any square, bar or dot to see its numbers.</p>${insTabs()}</section>`;
  if(insTab==="training")return `<div class="stack ins">${head}${insTraining()}</div>`;
  if(!games.length)return `<div class="stack">${head}<section class="card empty">No games played yet this season. Charts appear here once results are in. The <b>Training</b> tab works already.</section></div>`;
  const body=insTab==="time"?insTime(games):insTab==="avail"?insAvail():insTab==="team"?insTeam(games):insTab==="squad"?insSquad(games):insTab==="corners"?insCorners(games):insPlayers(games);
  return `<div class="stack ins">${head}${body}</div>`}

// ---- players tab ----
function insPlayers(games){const names=insRoster(games);if(!insPl||!names.includes(insPl))insPl=names[0];
  return insGrid(games,names)+insForm(games,names)+insCompare(games,names)+insInvolve(games,names)+insRace(games,names)}
// compare two players side by side: every number for the season, the better one of each pair in bold
function insSum(games,n){const mine=games.filter(m=>insIn(m,n)),ps=playerStats(games)[n]||{goals:0,assists:0,potm:0};
  const rs=mine.map(m=>insRate(m,n)).filter(v=>v!=null),sh=mine.map(m=>insShare(m,n)).filter(v=>v!=null);
  const asked=seasonMatches().filter(m=>!m.postponed&&m.stage!=="placeholder"&&AV[m.id]&&Object.keys(AV[m.id]).length),yes=asked.filter(m=>AV[m.id][n]==="yes").length;
  const at=ATT?attStats(season):null,w=mine.filter(m=>result(m)==="W").length,res=mine.filter(result).length;
  return {g:mine.length,goals:ps.goals,assists:ps.assists,potm:ps.potm,rate:insAvg(rs),last:insAvg(rs.slice(-3)),best:rs.length?Math.max(...rs):null,share:insAvg(sh),
    avail:asked.length?yes/asked.length:null,train:at&&at.sessions?(at.out[n]||0)/at.sessions:null,win:res?w/res:null}}
function insCompare(games,names){if(!insCa||!names.includes(insCa))insCa=names[0];const a=insCa,b=insCb&&insCb!==a&&names.includes(insCb)?insCb:names.find(x=>x!==a);insCb=b;
  if(!b)return "";const A=insSum(games,a),B=insSum(games,b),useA=SP.assists&&assistsTracked(season);
  const f1=v=>v==null?"–":v.toFixed(1),rows=[["Games played",o=>o.g,String],...(NOSC?[]:[[SP.Goals,o=>o.goals,String]]),...(useA?[["Assists",o=>o.assists,String]]:[]),[POTM_IC+" "+POTM.charAt(0).toUpperCase()+POTM.slice(1),o=>o.potm,String],
    ...(RT&&RT.length?[["Average rating",o=>o.rate,f1],["Last 3 ratings",o=>o.last,f1],["Best rating",o=>o.best,v=>v==null?"–":String(v)]]:[]),
    ["Share of each game",o=>o.share,insPct],["Said available",o=>o.avail,insPct],...(ATT?[["Training",o=>o.train,insPct]]:[]),["Games won when playing",o=>o.win,insPct]];
  const sel=(id,v)=>`<select id="${id}" aria-label="Pick a player">${names.map(x=>`<option${x===v?" selected":""}>${esc(x)}</option>`).join("")}</select>`;
  return `<section class="card"><h3>Compare players</h3><div class="ins-vs">${sel("insCa",a)}<span>v</span>${sel("insCb",b)}</div>${insRadar(games,names,a,b)}
    <table class="lb ins-cmp"><tbody>${rows.map(([k,f,fmt])=>{const x=f(A),y=f(B),mx=Math.max(x||0,y||0)||1,hi=x!=null&&y!=null&&x!==y?(x>y?"a":"b"):"";
      return `<tr><td class="${hi==="a"?"win":""}">${fmt(x)}<div class="ins-mini l"><i style="width:${(x||0)/mx*100}%"></i></div></td><th>${k}</th><td class="${hi==="b"?"win":""}">${fmt(y)}<div class="ins-mini"><i class="c2" style="width:${(y||0)/mx*100}%"></i></div></td></tr>`}).join("")}</tbody></table>
    <p class="hint" style="margin-top:8px">Bold is the higher of the two. Share of each game uses the halves counter; availability counts the games where it was asked.</p></section>`}
// with and without: how the team got on in games each player played, against games they missed (team sheets only)
function insWith(list){const sheets=list.filter(m=>result(m)&&m.apps!==false&&Object.keys(played(m)).length);
  if(sheets.length<4)return `<section class="card"><h3>With and without</h3><p class="hint">Needs at least 4 results with a team sheet (who played) to compare. ${sheets.length} so far.</p></section>`;
  const st=g=>{const s=teamStats(g);return {P:s.P,pts:s.P?(s.W*3+s.D)/s.P:null,win:s.P?s.W/s.P:null,gd:s.P?s.GD/s.P:null}};
  const rows=insRoster(sheets).map(n=>{const w=sheets.filter(m=>insIn(m,n)),wo=sheets.filter(m=>!insIn(m,n));return {n,w:st(w),wo:st(wo)}}).filter(o=>o.w.P);
  const ok=o=>o.w.P>=2&&o.wo.P>=2,diff=o=>ok(o)?o.w.pts-o.wo.pts:null;
  rows.sort((a,b)=>(diff(b)??-99)-(diff(a)??-99)||b.w.P-a.w.P);
  const gd=v=>v==null?"–":(v>0?"+":"")+v.toFixed(1),pts=v=>v==null?"–":v.toFixed(1);
  return `<section class="card"><h3>With and without</h3><p class="hint">How the team did in games each ${esc(PL.replace(/s$/,""))} played compared with games they missed, from ${sheets.length} results with a team sheet. Points per game counts a win as 3 and a draw as 1. Small numbers of games can mislead, so it's only worked out when there are at least 2 games each way.</p>
    <div class="ins-with">${rows.map(o=>{const d=diff(o),w=`${pts(o.w.pts)} (${o.w.P} game${o.w.P===1?"":"s"}, won ${insPct(o.w.win)}, GD ${gd(o.w.gd)})`,wo=o.wo.P?`${pts(o.wo.pts)} (${o.wo.P} game${o.wo.P===1?"":"s"}, won ${insPct(o.wo.win)}, GD ${gd(o.wo.gd)})`:"played every game";
      return `<div class="iw-r" title="${esc(`${o.n}. With: ${w}. Without: ${wo}`)}"><div class="iw-t"><span class="click" data-player="${esc(o.n)}">${esc(o.n)}</span>${d==null?`<span class="iw-d">${o.wo.P?"too few games":"–"}</span>`:`<span class="iw-d ${d>=.25?"up":d<=-.25?"dn":""}">${d>0?"▲ +":d<0?"▼ ":""}${d.toFixed(1)}</span>`}</div><small><b>With</b> ${w}<br><b>Without</b> ${wo}</small></div>`}).join("")}</div>
    <p class="hint" style="margin-top:8px">The number on the right is the difference in points per game. ▲ means the team picked up more points with them playing. It shows a pattern, not the reason for it.</p></section>`}
// ---- more chart types: radar (compare), goals race, game time v rating scatter, results donut, rolling form ----
// which games get an x-axis label: about six, the last one only when it has room
function insTk(i,n){const st=Math.ceil(n/6),r=(n-1)%st;return i%st===0||(i===n-1&&(r===0||r>=st*.75))}
// spread end-of-line labels so they never sit on top of each other
function insSpread(ys,gap,lo,hi){const o=ys.map((y,i)=>({y,i})).sort((a,b)=>a.y-b.y);for(let k=1;k<o.length;k++)if(o[k].y-o[k-1].y<gap)o[k].y=o[k-1].y+gap;
  const over=o.length?o[o.length-1].y-hi:0;if(over>0)o.forEach(p=>p.y-=over);o.forEach(p=>p.y=Math.max(lo,p.y));const out=[];o.forEach(p=>out[p.i]=p.y);return out}
// radar: each player's shape across the season, every spoke scaled to the best in the squad
function insRadar(games,names,a,b){const useA=SP.assists&&assistsTracked(season),all=names.map(n=>insSum(games,n));
  const ax=[["Games",o=>o.g],...(NOSC?[]:[[SP.Goals,o=>o.goals]]),...(useA?[["Assists",o=>o.assists]]:[]),...(RT&&RT.length?[["Rating",o=>o.rate]]:[]),["Game time",o=>o.share],["Available",o=>o.avail],...(ATT?[["Training",o=>o.train]]:[])];
  const mx=ax.map(([,f])=>Math.max(...all.map(f).map(v=>v||0))||1),A=insSum(games,a),B=insSum(games,b);
  const W=320,H=250,cx=W/2,cy=H/2+4,R=88,n=ax.length,pt=(i,r)=>[cx+r*Math.sin(2*Math.PI*i/n),cy-r*Math.cos(2*Math.PI*i/n)];
  const poly=o=>ax.map(([,f],i)=>pt(i,R*Math.min(1,(f(o)||0)/mx[i])).map(v=>v.toFixed(1)).join(",")).join(" ");
  const tip=(o,nm)=>ax.map(([k,f],i)=>{const v=f(o);return `${k} ${v==null?"–":k==="Rating"?v.toFixed(1):["Game time","Available","Training"].includes(k)?insPct(v):v}`}).join(", ");
  return `<svg class="ins-svg ins-radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${a} and ${b} compared on ${ax.map(x=>x[0]).join(", ")}`)}">
    ${[.33,.66,1].map(r=>`<polygon class="g" points="${ax.map((x,i)=>pt(i,R*r).join(",")).join(" ")}"/>`).join("")}
    ${ax.map((x,i)=>{const [x1,y1]=pt(i,R),[lx,ly]=pt(i,R+16);return `<line class="g" x1="${cx}" y1="${cy}" x2="${x1}" y2="${y1}"/><text class="ax" x="${lx}" y="${ly+3}" text-anchor="${Math.abs(lx-cx)<8?"middle":lx>cx?"start":"end"}">${esc(x[0])}</text>`}).join("")}
    <polygon class="rd b" points="${poly(B)}"><title>${esc(`${b}: ${tip(B)}`)}</title></polygon><polygon class="rd a" points="${poly(A)}"><title>${esc(`${a}: ${tip(A)}`)}</title></polygon>
    ${ax.map(([,f],i)=>[[A,"a"],[B,"b"]].map(([o,c])=>{const [x,y]=pt(i,R*Math.min(1,(f(o)||0)/mx[i]));return `<circle class="rdp ${c}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>`}).join("")).join("")}
  </svg><div class="ins-leg"><span><i class="sw c1"></i>${esc(a)}</span><span><i class="sw c2"></i>${esc(b)}</span><span>The edge of each spoke is the best in the squad</span></div>`}
// goals race: running total through the season for the top four scorers
function insRace(games,names){if(NOSC)return "";const list=games.filter(m=>Object.values(played(m)).some(g=>+g>0)||result(m));if(list.length<2)return "";
  const tot={};names.forEach(n=>tot[n]=0);list.forEach(m=>Object.entries(played(m)).forEach(([n,g])=>{if(n in tot)tot[n]+=+g||0}));
  const top=Object.entries(tot).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([n])=>n);if(!top.length)return "";
  const run=top.map(n=>{let c=0;return list.map(m=>c+=+played(m)[n]||0)}),mx=Math.max(1,...run.map(r=>r[r.length-1]));
  const W=340,H=180,L=24,R=72,T=10,B=24,x=i=>L+i*(W-L-R)/(list.length-1),y=v=>T+(1-v/mx)*(H-T-B);
  const ends=insSpread(run.map(r=>y(r[r.length-1])),12,T+4,H-B);
  return `<section class="card"><h3>Top scorers race</h3><p class="hint">Running total of ${SP.goals} through the season for the top ${top.length}.</p>
    <svg class="ins-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Running total of ${SP.goals} for ${esc(top.join(", "))}">
    ${[0,Math.round(mx/2),mx].filter((v,i,a)=>a.indexOf(v)===i).map(v=>`<line class="g" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join("")}
    ${run.map((r,k)=>`<path class="race c${k+1}" d="${r.map((v,i)=>`${i?"L":"M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}"/>`).join("")}
    ${run.map((r,k)=>r.map((v,i)=>v>(i?r[i-1]:0)?`<circle class="rdot c${k+1}" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5"><title>${esc(`${top[k]}: ${v} after v ${list[i].opp} (${insDate(list[i])})`)}</title></circle>`:"").join("")).join("")}
    ${run.map((r,k)=>`<text class="rlab" x="${W-R+6}" y="${ends[k]+4}">${esc(top[k])} ${r[r.length-1]}</text>`).join("")}
    ${list.map((m,i)=>insTk(i,list.length)?`<text class="ax" x="${x(i)}" y="${H-6}" text-anchor="middle">${esc(oppIni(m.opp))}</text>`:"").join("")}
    </svg><div class="ins-leg">${top.map((n,k)=>`<span><i class="sw c${k+1}"></i>${esc(n)}</span>`).join("")}</div></section>`}
// scatter: share of each game against average rating, so you can spot who rates well but plays less
function insScatter(games,names){if(!(RT&&RT.length))return "";const pts=names.map(n=>{const o=insSum(games,n);return {n,x:o.share,y:o.rate,g:o.g}}).filter(o=>o.x!=null&&o.y!=null);
  if(pts.length<3)return "";const W=340,H=240,L=30,R=12,T=12,B=30,lo=Math.max(0,Math.floor(Math.min(...pts.map(p=>p.y))-1)),hi=Math.min(10,Math.ceil(Math.max(...pts.map(p=>p.y))+.5));
  const x0=Math.max(0,Math.floor((Math.min(...pts.map(p=>p.x))-.05)*10)/10),x1=Math.min(1,Math.ceil((Math.max(...pts.map(p=>p.x))+.05)*10)/10);
  const x=v=>L+(v-x0)/((x1-x0)||1)*(W-L-R),y=v=>T+(hi-v)/(hi-lo||1)*(H-T-B),mx=insAvg(pts.map(p=>p.x)),my=insAvg(pts.map(p=>p.y));
  // labels: try right, left, above, below each dot; leave a label off (tap the dot instead) when every spot is taken
  const box=[],hit=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;pts.forEach(p=>box.push({x:x(p.x)-6,y:y(p.y)-6,w:12,h:12}));
  const lab=pts.map(p=>{const w=p.n.length*5.6+2,h=11,cx=x(p.x),cy=y(p.y);for(const [bx,by,an] of [[cx+8,cy-5.5,"start"],[cx-8-w,cy-5.5,"end"],[cx-w/2,cy-18,"middle"],[cx-w/2,cy+7,"middle"]]){const b={x:bx,y:by,w,h};
      if(bx<L||bx+w>W||by<T-2||by+h>H-B)continue;if(box.some(o=>hit(o,b)))continue;box.push(b);return {x:an==="start"?bx:an==="end"?bx+w:bx+w/2,y:by+9,an}}return null});
  return `<section class="card"><h3>Game time v rating</h3><p class="hint">Each dot is a ${esc(PL.replace(/s$/,""))}: further right plays more of each game, higher up rates better. Top left is rating well but playing less. The dashed lines are the squad averages. Tap a dot to see who it is.</p>
    <svg class="ins-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of each game against average coach rating for each player">
    ${[x0,(x0+x1)/2,x1].map(v=>`<line class="g" x1="${x(v)}" x2="${x(v)}" y1="${T}" y2="${H-B}"/><text class="ax" x="${x(v)}" y="${H-B+14}" text-anchor="middle">${Math.round(v*100)}%</text>`).join("")}
    ${[lo,(lo+hi)/2,hi].map(v=>`<line class="g" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L-5}" y="${y(v)+4}" text-anchor="end">${+v.toFixed(1)}</text>`).join("")}
    <line class="avg" x1="${x(mx)}" x2="${x(mx)}" y1="${T}" y2="${H-B}"/><line class="avg" x1="${L}" x2="${W-R}" y1="${y(my)}" y2="${y(my)}"/>
    <text class="ax" x="${W-R}" y="${H-4}" text-anchor="end">Share of each game →</text>
    ${pts.map((p,i)=>`<g class="sc"><circle cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="5"/>${lab[i]?`<text class="slab" x="${lab[i].x.toFixed(1)}" y="${lab[i].y.toFixed(1)}" text-anchor="${lab[i].an}">${esc(p.n)}</text>`:""}<circle class="hit" cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="13"><title>${esc(`${p.n}: ${insPct(p.x)} of each game, average rating ${p.y.toFixed(1)} (${p.g} games)`)}</title></circle></g>`).join("")}
    </svg></section>`}
// results donut and rolling form: how the season has gone, and whether it's getting better
function insFormCard(list){const t=teamStats(list);if(t.P<2)return "";
  const seg=[["W","Won","win"],["D","Drawn","draw"],["L","Lost","loss"]].map(([k,l,c])=>({k,l,c,v:t[k]})).filter(s=>s.v);
  const C=2*Math.PI*36;let off=0;const ring=seg.map(s=>{const len=s.v/t.P*C,gap=seg.length>1?1.5:0,el=`<circle class="dn-${s.c}" r="36" cx="50" cy="50" stroke-dasharray="${Math.max(0,len-gap).toFixed(2)} ${(C-len+gap).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"><title>${s.l}: ${s.v} of ${t.P}</title></circle>`;off+=len;return el}).join("");
  const p=list.map(m=>({W:3,D:1,L:0})[result(m)]),roll=p.map((v,i)=>{const w=p.slice(Math.max(0,i-2),i+1);return w.reduce((s,x)=>s+x,0)/w.length}),avg=p.reduce((s,v)=>s+v,0)/p.length;
  const W=340,H=150,L=26,R=10,T=10,B=24,x=i=>L+i*(W-L-R)/(list.length-1),y=v=>T+(3-v)/3*(H-T-B);
  const line=`<svg class="ins-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Points per game over the last 3 games through the season">
    ${[0,1,2,3].map(v=>`<line class="g" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join("")}
    <line class="avg" x1="${L}" x2="${W-R}" y1="${y(avg)}" y2="${y(avg)}"/>
    <path class="ln" d="${roll.map((v,i)=>`${i?"L":"M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}"/>
    ${list.map((m,i)=>`<g class="pt"><circle class="fr-${result(m)}" cx="${x(i)}" cy="${y(roll[i])}" r="4.5"/><circle class="hit" cx="${x(i)}" cy="${y(roll[i])}" r="13"><title>${esc(`v ${m.opp}, ${insDate(m)}: ${m.us}–${m.them} (${result(m)}). Last 3 games: ${roll[i].toFixed(1)} points a game`)}</title></circle></g>`).join("")}
    ${list.map((m,i)=>insTk(i,list.length)?`<text class="ax" x="${x(i)}" y="${H-6}" text-anchor="middle">${esc(oppIni(m.opp))}</text>`:"").join("")}
  </svg>`;
  const now=roll[roll.length-1],trend=now-avg>=.4?"better than":now-avg<=-.4?"worse than":"about the same as";
  return `<section class="card"><h3>Form over the season</h3>
    <div class="ins-donut"><svg viewBox="0 0 100 100" role="img" aria-label="${esc(seg.map(s=>`${s.l} ${s.v}`).join(", "))}"><g transform="rotate(-90 50 50)">${ring}</g><text x="50" y="49" text-anchor="middle" class="dn-n">${Math.round(t.W/t.P*100)}%</text><text x="50" y="62" text-anchor="middle" class="dn-s">won</text></svg>
      <div class="ins-leg" style="flex-direction:column;gap:6px">${seg.map(s=>`<span><i class="sw st-${s.c}"></i>${s.l} <b>${s.v}</b></span>`).join("")}</div></div>
    <h3 style="margin-top:14px">Points a game, last 3 games</h3><p class="hint">A win is 3 points and a draw 1. Each dot is the average of that game and the two before it, coloured by that game's result. The dashed line is the season average (${avg.toFixed(1)}). The last 3 games are ${trend} the season so far.</p>${line}</section>`}
// season at a glance: one row per player, one column per game. Shade = coach rating when there is one.
function insGrid(games,names){const rated=RT&&RT.length,cs=m=>!!result(m)&&+m.them===0,ncs=games.filter(cs).length;
  const cell=(m,n)=>{const on=insIn(m,n),g=+played(m)[n]||0,a=+assistsOf(m)[n]||0,gk=n in keepersOf(m),pom=m.potm===n,r=insRate(m,n),av=(AV[m.id]||{})[n];
    if(!on){const t=`${n} v ${m.opp}, ${insDate(m)}: ${av==="no"?"said not available":"didn't play"}`;return `<td class="ig-off" title="${esc(t)}" aria-label="${esc(t)}">${av==="no"?"✕":""}</td>`}
    const bits=[g?`${g} ${g===1?SP.goal:SP.goals}`:"",a?`${a} assist${a===1?"":"s"}`:"",pom?POTM:"",gk?"in goal":"",cs(m)?"clean sheet":"",r!=null?`rated ${r}/10`:""].filter(Boolean),t=`${n} v ${m.opp}, ${insDate(m)}: played${bits.length?", "+bits.join(", "):""}`;
    const alpha=r!=null?(.12+.7*(r/10)).toFixed(2):rated?".12":".22",dark=r!=null&&r>=7;
    return `<td class="ig-on${dark?" ig-dk":""}" style="--a:${alpha}" title="${esc(t)}" aria-label="${esc(t)}">${g?`<b>${g}</b>`:""}${a?`<i class="ig-as">${a>1?a:""}a</i>`:""}${pom?`<i class="ig-pom">★</i>`:""}${gk&&!g&&!pom?`<i class="ig-gk">🧤</i>`:""}</td>`};
  return `<section class="card"><h3>Season at a glance</h3><p class="hint">Each square is one game. ${rated?"Darker squares are higher coach ratings. ":""}A number is ${SP.goals}${SP.assists?", <b>a</b> is an assist":""}, ★ is ${esc(POTM)}${SP.keeper?", 🧤 played in goal":""}, ✕ said they couldn't play. 🛡️ marks a clean sheet (the other team didn't score)${SP.keeper?", and the 🧤 number in Clean sheets is how many they kept in goal":""}.</p>
  <div class="ig-wrap"><table class="ig"><thead><tr><th></th>${games.map(m=>`<th title="${esc(m.opp)} ${esc(insDate(m))}"><span>${esc(oppIni(m.opp))}</span><small>${esc(m.date.slice(8,10))}/${esc(m.date.slice(5,7))}</small></th>`).join("")}<th>Played</th><th>Clean<br>sheets</th></tr></thead>
  <tbody>${names.map(n=>{const p=games.filter(m=>insIn(m,n)).length,c=games.filter(m=>cs(m)&&insIn(m,n)),k=SP.keeper?c.filter(m=>n in keepersOf(m)).length:0;
    return `<tr><th class="click" data-player="${esc(n)}">${esc(n)}</th>${games.map(m=>cell(m,n)).join("")}<td class="ig-n">${p}/${games.length}</td><td class="ig-n ig-cs" title="${esc(`${n}: played in ${c.length} clean sheet${c.length===1?"":"s"}${k?`, ${k} of them in goal`:""}`)}">${c.length}${k?` <small>🧤${k}</small>`:""}</td></tr>`}).join("")}</tbody>
  <tfoot><tr><th>🛡️ Clean sheet</th>${games.map(m=>`<td class="ig-ft" title="${esc(`v ${m.opp}, ${insDate(m)}: ${cs(m)?"clean sheet":result(m)?"conceded":"no score entered"}`)}">${cs(m)?"🛡️":""}</td>`).join("")}<td class="ig-n">${ncs}/${games.filter(m=>result(m)).length}</td><td></td></tr></tfoot></table></div>
  ${rated?`<div class="ig-key"><span>Rating</span>${[2,4,6,8,10].map(r=>`<i style="--a:${(.12+.7*(r/10)).toFixed(2)}"${r>=7?' class="ig-dk"':""}>${r}</i>`).join("")}</div>`:""}</section>`}
// one player's form: their rating each game against the team average, and how much of each game they played
function insForm(games,names){const n=insPl,mine=games.filter(m=>insIn(m,n)),rated=RT&&RT.length;
  const rs=mine.map(m=>({m,r:insRate(m,n),avg:insAvg(Object.values(rtOf(m.id)).map(Number))})).filter(o=>o.r!=null);
  const ps=playerStats(games)[n]||{goals:0,assists:0,potm:0},ra=insAvg(rs.map(o=>o.r)),last=insAvg(rs.slice(-3).map(o=>o.r));
  const tile=(k,v,s)=>`<div><span>${k}</span><b>${v}</b>${s?`<small>${s}</small>`:""}</div>`;
  const trend=ra!=null&&last!=null&&rs.length>3?(last-ra>=.5?"▲ up on their average":last-ra<=-.5?"▼ down on their average":"steady"):"";
  let chart="";
  if(rs.length){const W=340,H=150,L=26,R=8,T=10,B=26,x=i=>rs.length===1?(L+W-R)/2:L+i*(W-L-R)/(rs.length-1),y=v=>T+(10-v)*(H-T-B)/10;
    const path=k=>rs.map((o,i)=>o[k]==null?"":`${i&&rs[i-1][k]!=null?"L":"M"}${x(i).toFixed(1)},${y(o[k]).toFixed(1)}`).join("");
    chart=`<svg class="ins-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(n)}'s coach rating in each game">
      ${[0,5,10].map(v=>`<line class="g" x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join("")}
      <path class="avg" d="${path("avg")}"/><path class="ln" d="${path("r")}"/>
      ${rs.map((o,i)=>`<g class="pt"><circle cx="${x(i)}" cy="${y(o.r)}" r="5"/><circle class="hit" cx="${x(i)}" cy="${y(o.r)}" r="14"><title>${esc(`v ${o.m.opp}, ${insDate(o.m)}: ${o.r}/10 (team average ${o.avg.toFixed(1)})`)}</title></circle></g>`).join("")}
      ${rs.map((o,i)=>insTk(i,rs.length)?`<text class="ax" x="${x(i)}" y="${H-8}" text-anchor="middle">${esc(oppIni(o.m.opp))}</text>`:"").join("")}
    </svg><div class="ins-leg"><span><i class="sw ln"></i>${esc(n)}</span><span><i class="sw avg"></i>Team average that game</span></div>`}
  else chart=`<p class="hint">${rated?`${esc(n)} hasn't been rated yet this season.`:`Rate ${esc(PL)} after each game on the <button class="mini" data-view="ratings">Player ratings</button> page and their form shows here.`}</p>`;
  const sh=mine.map(m=>({m,s:insShare(m,n)})).filter(o=>o.s!=null);
  const share=sh.length?`<h3 style="margin-top:16px">How much of each game</h3><div class="ins-cols" role="img" aria-label="Share of each game ${esc(n)} played">${sh.map(o=>`<div title="${esc(`v ${o.m.opp}, ${insDate(o.m)}: ${insPct(o.s)} of the game`)}"><span class="tk"><i style="height:${Math.max(3,o.s*100)}%"></i></span><small>${esc(oppIni(o.m.opp))}</small></div>`).join("")}</div>`:"";
  return `<section class="card"><div class="ins-hd"><h3>Player form</h3><select id="insPl" aria-label="Pick a player">${names.map(x=>`<option${x===n?" selected":""}>${esc(x)}</option>`).join("")}</select></div>
    <div class="kv ins-kv">${tile("Games",`${mine.length}/${games.length}`)}${NOSC?"":tile(SP.Goals,ps.goals)}${SP.assists?tile("Assists",ps.assists):""}${tile(POTM_IC+" Awards",ps.potm)}${ra!=null?tile("Average rating",ra.toFixed(1),trend?`Last 3: ${last.toFixed(1)}, ${trend}`:""):""}</div>
    <h3 style="margin-top:14px">Coach rating each game</h3>${chart}${share}</section>`}
// who's involved in the goals: goals and assists stacked for each player
function insInvolve(games,names){if(NOSC)return "";const ps=playerStats(games),useA=SP.assists&&assistsTracked(season);
  const rows=names.map(n=>({n,g:(ps[n]||{}).goals||0,a:useA?(ps[n]||{}).assists||0:0})).filter(o=>o.g+o.a).sort((a,b)=>(b.g+b.a)-(a.g+a.a)||b.g-a.g);
  if(!rows.length)return `<section class="card"><h3>${useA?"Goal involvements":SP.Goals}</h3><p class="hint">No ${SP.goals} recorded yet this season.</p></section>`;
  const mx=Math.max(...rows.map(o=>o.g+o.a)),tot=rows.reduce((s,o)=>s+o.g,0);
  return `<section class="card"><h3>${useA?`${SP.Goals} and assists`:SP.Goals}</h3><p class="hint">${rows.length} different ${rows.length===1?PL.replace(/s$/,""):PL} have ${useA?"scored or set up":"scored"} this season.${tot?` The top scorer has ${Math.round(rows.slice().sort((a,b)=>b.g-a.g)[0].g/tot*100)}% of the ${SP.goals}.`:""}</p>
    ${useA?`<div class="ins-leg"><span><i class="sw c1"></i>${SP.Goals}</span><span><i class="sw c2"></i>Assists</span></div>`:""}
    <div class="ins-hb">${rows.map(o=>`<div class="r"><span class="click" data-player="${esc(o.n)}">${esc(o.n)}</span><div class="b">${o.g?`<i class="c1" style="width:${o.g/mx*100}%" title="${esc(`${o.n}: ${o.g} ${o.g===1?SP.goal:SP.goals}`)}"></i>`:""}${o.a?`<i class="c2" style="width:${o.a/mx*100}%" title="${esc(`${o.n}: ${o.a} assist${o.a===1?"":"s"}`)}"></i>`:""}</div><b>${o.g}${useA?` + ${o.a}`:""}</b></div>`).join("")}</div></section>`}

// ---- playing time tab ----
function insTime(games){const names=insRoster(games),hv=games.filter(m=>Object.keys(halvesOf(m)).length);
  const rows=names.map(n=>{const s=hv.map(m=>insShare(m,n)),got=s.filter(v=>v!=null),miss=hv.filter(m=>!insIn(m,n)).length;
    const last=hv.slice(-3).map(m=>insShare(m,n)).filter(v=>v!=null);return {n,avg:insAvg(got),last:insAvg(last),g:got.length,miss}}).filter(o=>o.g||o.miss<hv.length);
  const team=insAvg(rows.map(o=>o.avg));
  let html="";
  if(!hv.length)html=`<section class="card"><h3>Share of each game</h3><p class="hint">Use the halves counter on the match form (or ▶ Live match) and each ${esc(PL.replace(/s$/,""))}'s share of the games shows here.</p></section>`;
  else{rows.sort((a,b)=>(a.avg??0)-(b.avg??0)||a.n.localeCompare(b.n));
    const due=rows.filter(o=>o.avg!=null&&team!=null&&o.avg<team-.1).slice(0,3);
    html=`<section class="card"><h3>Share of each game</h3><p class="hint">How much of the games they were at each ${esc(PL.replace(/s$/,""))} played, from the ${hv.length} game${hv.length===1?"":"s"} with halves recorded. The line is the squad average (${insPct(team)}). Lowest first.</p>
    ${due.length?`<p class="ins-call">Due more time: <b>${due.map(o=>esc(o.n)).join(", ")}</b></p>`:""}
    <div class="ins-hb ins-pt">${rows.map(o=>{const tr=o.avg!=null&&o.last!=null&&hv.length>3?(o.last-o.avg>=.15?"▲":o.last-o.avg<=-.15?"▼":""):"";
      return `<div class="r"><span class="click" data-player="${esc(o.n)}">${esc(o.n)}</span><div class="b" title="${esc(`${o.n}: ${insPct(o.avg)} of the games they were at (${o.g} game${o.g===1?"":"s"}), last 3: ${insPct(o.last)}`)}"><i class="c1" style="width:${(o.avg||0)*100}%"></i>${team!=null?`<em style="left:${team*100}%"></em>`:""}</div><b>${insPct(o.avg)}${tr?` <small class="${tr==="▲"?"up":"dn"}" title="Last 3 games ${insPct(o.last)}">${tr}</small>`:""}</b></div>`}).join("")}</div>
    <p class="hint" style="margin-top:8px">▲ or ▼ means their last 3 games were well above or below their season so far.</p></section>`}
  return html+insScatter(games,names)+insPos(games,names)}
// where they started: positions from the line-up at kick-off in games run in live match mode
function insZone(lbl){lbl=String(lbl||"").toUpperCase();if(lbl==="GK")return 0;if(/WB|B$|CB|DEF/.test(lbl))return 1;if(/M$|CM|MID/.test(lbl))return 2;return 3}
function insPos(games,names){const out={},zl=RUGBY?["Forwards","Backs"]:SP.keeper?["Goal","Defence","Midfield","Attack"]:["Defence","Midfield","Attack"];let n0=0;
  games.forEach(m=>{const ko=m.live&&(m.live.events||[]).find(e=>e.k==="ko"&&e.line);if(!ko)return;n0++;const form=ko.form||m.live.form,F=FORMS[form]||FORMS[FORM0];
    ko.line.forEach((n,i)=>{if(!n)return;const o=out[n]=out[n]||{z:Array(zl.length).fill(0),bench:0};
      if(RUGBY){const fb=fwdBacks(form,ko.line);o.z[fb&&fb.fw.includes(n)?0:1]++}else{let z=insZone(F.label[i]);if(!SP.keeper)z=Math.max(0,z-1);o.z[z]++}});
    (m.live.squad||[]).filter(n=>n&&!ko.line.includes(n)&&insIn(m,n)).forEach(n=>{const o=out[n]=out[n]||{z:Array(zl.length).fill(0),bench:0};o.bench++})});
  if(!n0)return `<section class="card"><h3>Where they started</h3><p class="hint">Run a game in <b>▶ Live match</b> and each ${esc(PL.replace(/s$/,""))}'s starting position shows here.</p></section>`;
  const list=names.filter(n=>out[n]),mx=Math.max(1,...list.map(n=>out[n].z.reduce((s,v)=>s+v,0)+out[n].bench));
  return `<section class="card"><h3>Where they started</h3><p class="hint">Starting positions from the ${n0} game${n0===1?"":"s"} run in live match mode${RUGBY?"":", and how often they started on the bench"}. Positions changed during a game aren't counted.</p>
    <div class="ins-leg">${zl.map((z,i)=>`<span><i class="sw c${i+1}"></i>${z}</span>`).join("")}<span><i class="sw cb"></i>Bench</span></div>
    <div class="ins-hb">${list.map(n=>{const o=out[n];return `<div class="r"><span class="click" data-player="${esc(n)}">${esc(n)}</span><div class="b">${o.z.map((v,i)=>v?`<i class="c${i+1}" style="width:${v/mx*100}%" title="${esc(`${n}: started ${v} in ${zl[i].toLowerCase()}`)}"></i>`:"").join("")}${o.bench?`<i class="cb" style="width:${o.bench/mx*100}%" title="${esc(`${n}: started ${o.bench} on the bench`)}"></i>`:""}</div><b>${o.z.reduce((s,v)=>s+v,0)}/${o.z.reduce((s,v)=>s+v,0)+o.bench}</b></div>`}).join("")}</div></section>`}

// ---- availability tab ----
function insAvail(){const asked=seasonMatches().filter(m=>!m.postponed&&m.stage!=="placeholder"&&AV[m.id]&&Object.keys(AV[m.id]).length);
  if(!asked.length)return `<section class="card"><h3>Availability</h3><p class="hint">Once parents (or coaches) start answering <b>Can you play?</b> for games, you'll see who's usually available and who never replies.</p></section>`;
  const names=insRoster(asked),K=[["yes","Available","win"],["maybe","Maybe","draw"],["no","Can't play","loss"],["","No reply","none"]];let html="";
  if(asked.length){const rows=names.map(n=>{const c={yes:0,maybe:0,no:0,"":0};asked.forEach(m=>{const v=(AV[m.id]||{})[n];c[v in c?v:""]++});return {n,c}}).sort((a,b)=>b.c[""]-a.c[""]||a.c.yes-b.c.yes);
    const quiet=rows.filter(o=>o.c[""]/asked.length>=.5).map(o=>o.n);
    html+=`<section class="card"><h3>Who's available</h3><p class="hint">Answers for the ${asked.length} game${asked.length===1?"":"s"} this season where availability was asked, most "no reply" first.</p>
    ${quiet.length?`<p class="ins-call">Rarely reply: <b>${quiet.map(esc).join(", ")}</b>. Worth a word with their parents.</p>`:""}
    <div class="ins-leg">${K.map(([,l,c])=>`<span><i class="sw st-${c}"></i>${l}</span>`).join("")}</div>
    <div class="ins-hb">${rows.map(o=>`<div class="r"><span class="click" data-player="${esc(o.n)}">${esc(o.n)}</span><div class="b">${K.map(([k,l,c])=>o.c[k]?`<i class="st-${c}" style="width:${o.c[k]/asked.length*100}%" title="${esc(`${o.n}: ${l.toLowerCase()} for ${o.c[k]} of ${asked.length}`)}"></i>`:"").join("")}</div><b>${o.c.yes}/${asked.length}</b></div>`).join("")}</div></section>`;
    const need=SIDE,cnt=asked.map(m=>({m,y:Object.values(AV[m.id]).filter(v=>v==="yes").length})),mx=Math.max(need+2,...cnt.map(o=>o.y));
    html+=`<section class="card"><h3>${PL.charAt(0).toUpperCase()+PL.slice(1)} available each game</h3><p class="hint">How many said yes for each game. The dashed line is a full side (${need}).</p>
    <div class="ins-cols ins-need" style="--need:${need/mx*100}%" role="img" aria-label="Players available each game">${cnt.map(o=>`<div title="${esc(`v ${o.m.opp}, ${insDate(o.m)}: ${o.y} available`)}"><b>${o.y}</b><span class="tk"><i class="${o.y<need?"short":""}" style="height:${Math.max(3,o.y/mx*100)}%"></i></span><small>${esc(oppIni(o.m.opp))}</small></div>`).join("")}</div>
    ${cnt.some(o=>o.y<need)?`<p class="hint" style="margin-top:6px">⚠ Lighter bars are games where fewer than a full side said yes.</p>`:""}</section>`}
  html+=`<section class="card"><h3>Training</h3><p class="hint">Who came to training is on the <button class="mini" data-instab="training">Training</button> tab.</p></section>`;
  return html}

// ---- training tab: who came to training (public.training_attendance, ticked off on the Training page) ----
// Parents' answers beforehand (training_availability) are loaded for past sessions the first time the tab opens, so
// coaches can see who said yes but didn't come. Coaches only, nothing new is stored.
let TAVP=null,tavpBusy=false;
async function loadTavPast(){if(TAVP||tavpBusy||!sb||!canWrite)return;tavpBusy=true;TAVP={};
  try{const {data,error}=await sb.from("training_availability").select("day,player,status").lt("day",todayLocal());if(!error)(data||[]).forEach(r=>{(TAVP[r.day]=TAVP[r.day]||{})[r.player]=r.status})}catch(e){}
  tavpBusy=false;if(view==="insights"&&insTab==="training"&&Object.keys(TAVP).length)render()}
// weekly sessions since the first one ticked this season that nobody has ticked off yet
function trUnticked(days){if(!TR||!days.length)return [];const di=WEEKDAYS.indexOf(TR.day);if(di<0)return [];
  const have=new Set(days),out=[],t=todayLocal(),hm=new Date().toTimeString().slice(0,5),d=new Date(days[0]+"T12:00:00");
  for(let i=0;i<400;i++,d.setDate(d.getDate()+1)){const iso=d.toLocaleDateString("en-CA");if(iso>t||(iso===t&&hm<(TR.finish||"23:59"))||(TR.until&&iso>TR.until))break;
    if(d.getDay()===di&&!(TR.off||[]).includes(iso)&&!have.has(iso))out.push(iso)}return out}
function insTrainingData(){const days=Object.keys(ATT||{}).filter(d=>seasonOf(d)===season).sort(),N=days.length;
  const names=players.filter(p=>p.current).map(p=>p.name);days.forEach(d=>ATT[d].forEach(n=>{if(!names.includes(n))names.push(n)}));
  names.sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b));
  const rows=names.map(n=>{const went=days.filter(d=>ATT[d].includes(n)),l4=days.slice(-4),c4=l4.filter(d=>ATT[d].includes(n)).length;
    let miss=0;for(let i=N-1;i>=0&&!ATT[days[i]].includes(n);i--)miss++;
    return {n,c:went.length,pct:N?went.length/N:0,l4:l4.length?c4/l4.length:null,miss,last:went[went.length-1]||null}});
  return {days,N,rows}}
function insTraining(){
  if(!ATT)return `<section class="card"><h3>Training attendance</h3>${cnOff("Training attendance")}</section>`;
  const {days,N,rows}=insTrainingData(),goBtn=`<button class="btn ghost" data-view="training">🏃 Tick who came on the Training page</button>`;
  if(!N)return `<section class="card"><h3>Who's been to training</h3><p class="hint">Nothing ticked off yet this season. After each session, tick who came on the Training page (it takes a few seconds) and the report builds up here: who comes most, who's missed the last few, and who said yes but didn't turn up.</p><div class="btns">${goBtn}</div></section>`;
  loadTavPast();
  const P1=PL.replace(/s$/,""),tile=(k,v,s)=>`<div><span>${k}</span><b>${v}</b>${s?`<small>${s}</small>`:""}</div>`,dm=d=>`${+d.slice(8,10)}/${+d.slice(5,7)}`;
  const per=days.map(d=>({d,c:ATT[d].length})),avg=per.reduce((s,o)=>s+o.c,0)/N,best=per.reduce((a,o)=>o.c>a.c?o:a,per[0]),squad=players.filter(p=>p.current).length;
  const every=rows.filter(o=>o.c===N),gone=N>=2?rows.filter(o=>o.miss>=Math.min(3,N)).sort((a,b)=>b.miss-a.miss):[],unt=trUnticked(days);
  let html=`<section class="card"><h3>Who's been to training</h3><p class="hint">From the ${N} session${N===1?"":"s"} ticked off on the Training page this season, ${esc(shortDay(days[0]))} to ${esc(shortDay(days[N-1]))}.</p>
    <div class="kv ins-kv">${tile("Sessions",N)}${tile("Average turnout",avg.toFixed(1),squad?`of ${squad} (${Math.round(avg/squad*100)}%)`:"")}${tile("Best turnout",best.c,esc(shortDay(best.d)))}${tile("Been to every one",every.length,every.length&&every.length<=3?every.map(o=>esc(o.n)).join(", "):"")}</div>
    ${gone.length?`<p class="ins-call">Missed the last ${Math.min(3,N)} or more: ${gone.map(o=>`<b>${esc(o.n)}</b> (${o.last?`last came ${esc(shortDay(o.last))}`:"not been yet this season"})`).join(", ")}. Worth checking in with their parents.</p>`:""}
    ${unt.length?`<p class="hint">⚠ Not ticked off yet: ${unt.slice(-4).map(d=>esc(shortDay(d))).join(", ")}${unt.length>4?` and ${unt.length-4} more`:""}. If training was on, tick who came so the numbers stay right.</p>`:""}
    <div class="btns"><button class="btn ghost" id="insAttCopy">📋 Copy report</button>${unt.length?goBtn:""}</div></section>`;
  const mx=Math.max(squad,...per.map(o=>o.c),1);
  html+=`<section class="card"><h3>Turnout each session</h3><p class="hint">How many ${esc(PL)} came to each session. The dashed line is the average (${avg.toFixed(1)}).</p>
    <div class="ins-cols ins-need" style="--need:${avg/mx*100}%" role="img" aria-label="${esc(PL)} at each training session">${per.map(o=>`<div title="${esc(`${shortDay(o.d)}: ${o.c} came`)}"><b>${o.c}</b><span class="tk"><i style="height:${Math.max(3,o.c/mx*100)}%"></i></span><small>${dm(o.d)}</small></div>`).join("")}</div></section>`;
  const TA=TAVP||{},said=(d,n)=>(TA[d]||{})[n];
  const cell=(d,n)=>{const on=ATT[d].includes(n),a=said(d,n),t=`${n}, ${shortDay(d)}: ${on?"came":"didn't come"}${a==="yes"?on?"":" (said yes)":a==="no"?" (said they couldn't)":a==="maybe"?" (said maybe)":""}`;
    return on?`<td class="ig-on" style="--a:.55" title="${esc(t)}" aria-label="${esc(t)}">✓</td>`:`<td class="ig-off${a==="yes"?" ig-ny":""}" title="${esc(t)}" aria-label="${esc(t)}">${a==="no"?"✕":a==="yes"?"!":""}</td>`};
  const anyTa=days.some(d=>TA[d]),rdays=days.slice().reverse();
  html+=`<section class="card"><h3>Session by session</h3><p class="hint">✓ came${anyTa?`, ✕ said they couldn't come, <b>!</b> said yes but didn't come`:""}. Newest session first. Tap a square for details, and scroll sideways for older ones.</p>
    <div class="ig-wrap"><table class="ig"><thead><tr><th></th>${rdays.map(d=>`<th title="${esc(shortDay(d))}"><span>${esc(shortDay(d).slice(0,2))}</span><small>${dm(d)}</small></th>`).join("")}<th>Came</th></tr></thead>
    <tbody>${rows.map(o=>`<tr><th class="click" data-player="${esc(o.n)}">${esc(o.n)}</th>${rdays.map(d=>cell(d,o.n)).join("")}<td class="ig-n">${o.c}/${N}</td></tr>`).join("")}</tbody>
    <tfoot><tr><th>Total</th>${per.slice().reverse().map(o=>`<td class="ig-ft" title="${esc(`${shortDay(o.d)}: ${o.c} came`)}"><b>${o.c}</b></td>`).join("")}<td></td></tr></tfoot></table></div></section>`;
  const sorted=rows.slice().sort((a,b)=>a.pct-b.pct||a.n.localeCompare(b.n));
  html+=`<section class="card"><h3>Attendance by ${esc(P1)}</h3><p class="hint">Share of the ${N} session${N===1?"":"s"} each ${esc(P1)} came to, lowest first.${N>4?" ▲ or ▼ means the last 4 sessions were well above or below their season so far.":""}</p>
    <div class="ins-hb">${sorted.map(o=>{const tr=N>4&&o.l4!=null?(o.l4-o.pct>=.2?"▲":o.l4-o.pct<=-.2?"▼":""):"";
      return `<div class="r"><span class="click" data-player="${esc(o.n)}">${esc(o.n)}</span><div class="b" title="${esc(`${o.n}: ${o.c} of ${N} sessions (${Math.round(o.pct*100)}%)${N>4?`, last 4: ${Math.round(o.l4*4)} of 4`:""}`)}"><i class="c1" style="width:${o.pct*100}%"></i></div><b>${o.c}/${N}${tr?` <small class="${tr==="▲"?"up":"dn"}">${tr}</small>`:""}</b></div>`}).join("")}</div></section>`;
  const asked=days.filter(d=>TA[d]&&Object.keys(TA[d]).length);
  if(asked.length){const cmp=rows.map(o=>{let y=0,yc=0,yn=0,nc=0;asked.forEach(d=>{const a=said(d,o.n),on=ATT[d].includes(o.n);if(a==="yes"){y++;on?yc++:yn++}else if(on&&!a)nc++});return {n:o.n,y,yc,yn,nc}}).filter(o=>o.y||o.nc);
    const flaky=cmp.filter(o=>o.yn>=2).sort((a,b)=>b.yn-a.yn);
    html+=`<section class="card"><h3>Said yes v came</h3><p class="hint">For the ${asked.length} session${asked.length===1?"":"s"} where families answered <b>Coming to training?</b> beforehand.</p>
      ${flaky.length?`<p class="ins-call">Said yes but didn't come more than once: ${flaky.map(o=>`<b>${esc(o.n)}</b> (${o.yn})`).join(", ")}</p>`:""}
      <div class="ig-wrap"><table class="lb ins-yc"><thead><tr><th></th><th>Said yes</th><th>Came</th><th>Didn't come</th><th>Came, no answer</th></tr></thead><tbody>
      ${cmp.map(o=>`<tr><td>${esc(o.n)}</td><td>${o.y}</td><td>${o.yc}</td><td>${o.yn?`<b>${o.yn}</b>`:0}</td><td>${o.nc}</td></tr>`).join("")}</tbody></table></div></section>`}
  return html}
function insTrainingText(){const {days,N,rows}=insTrainingData();if(!N)return "";
  const out=[`${TEAM.name||"Team"}: training attendance ${season}`,`${N} session${N===1?"":"s"}, ${shortDay(days[0])} to ${shortDay(days[N-1])}`,""];
  rows.slice().sort((a,b)=>b.c-a.c||a.n.localeCompare(b.n)).forEach(o=>out.push(`${o.n}: ${o.c}/${N} (${Math.round(o.pct*100)}%)${o.miss>=3&&N>=3?`, missed the last ${o.miss}`:""}`));
  return out.join("\n")}
document.addEventListener("click",e=>{if(view==="insights"&&e.target.closest("#insAttCopy"))copyOut(insTrainingText(),"Report copied. Paste it into WhatsApp or an email.")});

// ---- team tab ----
function insTeam(games){const list=games.filter(result),U=RUGBY?"Points":SP.Goals;
  if(!list.length)return `<section class="card"><h3>Team</h3><p class="hint">No results yet this season.</p></section>`;
  const mx=Math.max(1,...list.map(m=>Math.max(+m.us,+m.them))),t=teamStats(list),ps=playerStats(list);
  const scorers=Object.values(ps).filter(o=>o.goals>0).length,scoredIn=list.filter(m=>+m.us>0).length,cs=list.filter(m=>+m.them===0).length;
  const tile=(k,v,s)=>`<div><span>${k}</span><b>${v}</b>${s?`<small>${s}</small>`:""}</div>`;
  const chart=`<div class="ins-leg"><span><i class="sw c1"></i>${U} for</span><span><i class="sw c2"></i>${U} against</span></div>
    <div class="ins-div" role="img" aria-label="${U} for and against each game">${list.map(m=>`<div title="${esc(`v ${m.opp}, ${insDate(m)}: ${m.us}–${m.them} (${result(m)})`)}"><span class="up">${+m.us?`<b>${m.us}</b>`:""}<i class="c1" style="height:${+m.us/mx*100}%"></i></span><span class="dn"><i class="c2" style="height:${+m.them/mx*100}%"></i>${+m.them?`<b>${m.them}</b>`:""}</span><small class="chip ${result(m)}">${result(m)}</small></div>`).join("")}</div>`;
  const split=(lbl,f)=>{const s=teamStats(list.filter(f));return s.P?`<tr><td>${lbl}</td><td>${s.P}</td><td>${s.W}</td><td>${s.D}</td><td>${s.L}</td><td>${s.F}</td><td>${s.A}</td><td><b>${Math.round(s.W/s.P*100)}%</b></td></tr>`:""};
  const comps=[...new Set(list.map(m=>m.tournament_id?"Tournament":compName(m.comp||"")||"Other"))];
  const halfs=insHalves(list);
  return `<section class="card"><h3>Every game</h3><div class="kv ins-kv">${tile("Played",t.P,`${t.W} won, ${t.D} drawn, ${t.L} lost`)}${tile(`${U} per game`,(t.F/t.P).toFixed(1),`${(t.A/t.P).toFixed(1)} against`)}${tile("Scored in",`${scoredIn}/${t.P}`,"games")}${SP.keeper?tile("Clean sheets",cs):""}${NOSC?"":tile(`Different ${SP.goals==="goals"?"scorers":"try scorers"}`,scorers)}</div>${chart}</section>
  ${insFormCard(list)}<section class="card"><h3>Where we do best</h3><table class="lb"><thead><tr><th></th><th>P</th><th>W</th><th>D</th><th>L</th><th>F</th><th>A</th><th>Won</th></tr></thead><tbody>
    ${split("Home",m=>m.ha==="H"&&!m.tournament_id)}${split("Away",m=>m.ha==="A"&&!m.tournament_id)}${comps.length>1?comps.map(c=>split(esc(c),m=>(m.tournament_id?"Tournament":compName(m.comp||"")||"Other")===c)).join(""):""}</tbody></table></section>${insWith(list)}${insPairs(list)}${halfs}`}
// first half v second half, only from games where the live clock was actually running (goals spread across the game)
function insHalves(list){const ok=list.filter(m=>{const L=m.live;if(!L||L.noHt||!L.events)return false;const ev=L.events.filter(e=>e.k==="goal"||e.k==="them");return ev.length&&ev.some(e=>e.h===2)&&new Set(ev.map(e=>e.m)).size>1});
  if(ok.length<2)return "";const c={f1:0,f2:0,a1:0,a2:0};ok.forEach(m=>m.live.events.forEach(e=>{if(e.k==="goal")c[e.h===2?"f2":"f1"]++;if(e.k==="them")c[e.h===2?"a2":"a1"]++}));
  const mx=Math.max(1,c.f1,c.f2,c.a1,c.a2),bar=(v,cl,l)=>`<div class="r"><span>${l}</span><div class="b"><i class="${cl}" style="width:${v/mx*100}%" title="${esc(`${l}: ${v}`)}"></i></div><b>${v}</b></div>`;
  return `<section class="card"><h3>First half or second half?</h3><p class="hint">From the ${ok.length} games run live with the clock going.</p><div class="ins-leg"><span><i class="sw c1"></i>For</span><span><i class="sw c2"></i>Against</span></div>
  <div class="ins-hb">${bar(c.f1,"c1","1st half, for")}${bar(c.a1,"c2","1st half, against")}${bar(c.f2,"c1","2nd half, for")}${bar(c.a2,"c2","2nd half, against")}</div></section>`}
// ---- coaches' own notes: four corner wheels, who can play where, notes on the opposition ----
// public.coach_notes (supabase/39_coach_notes.sql): one row per (kind, k) with a small JSON body. COACHES ONLY: visitors
// have no rights at all and family-code parents are refused by is_coach(). kind "fc" = four corner wheel
// (k = player|term), "pos" = where a player can play (k = player), "opp" = notes on an opposition (k = oppKey).
let CN=null;
async function loadCoachNotes(){CN=null;if(!sb||!canWrite)return;try{const {data,error}=await sb.from("coach_notes").select("kind,k,data");if(!error){CN={};(data||[]).forEach(r=>{(CN[r.kind]=CN[r.kind]||{})[r.k]=r.data})}}catch(e){}}
const cnGet=(kind,k)=>CN&&CN[kind]&&CN[kind][k]||null;
async function cnSet(kind,k,data){const {error}=await sb.from("coach_notes").upsert({kind,k,data,updated:new Date().toISOString()},{onConflict:"kind,k"});if(error)throw error;(CN[kind]=CN[kind]||{})[k]=data}
async function cnDel(kind,k){const {error}=await sb.from("coach_notes").delete().eq("kind",kind).eq("k",k);if(error)throw error;if(CN[kind])delete CN[kind][k]}
const cnOff=what=>`<p class="hint">${what} isn't switched on for this team's database yet. Ask ${esc(TEAM.supportName||"Touchline Tales")} to turn it on.</p>`;
// pitch zones: the same groups as "Where they started"
const ZL=RUGBY?["Forwards","Backs"]:SP.keeper?["Goal","Defence","Midfield","Attack"]:["Defence","Midfield","Attack"];
const ZS=RUGBY?ZL:SP.keeper?["GK","Def","Mid","Att"]:["Def","Mid","Att"];
function slotZone(form,i){const F=FORMS[form]||FORMS[FORM0];if(RUGBY){const k=F.fwd,n=F.label.length;if(!k)return 1;return (k>0?i<k:i>=n+k)?0:1}
  let z=insZone(F.label[i]);if(!SP.keeper)z=Math.max(0,z-1);return z}
// how many of each zone the team's usual formation needs
const zoneNeed=()=>{const F=FORMS[FORM0],c=ZL.map(()=>0);F.label.forEach((l,i)=>c[slotZone(FORM0,i)]++);return c};
// starting spots from the kick-off line-ups of games run in live match mode
function posStarts(games){const out={};let n=0;
  games.forEach(m=>{const ko=m.live&&(m.live.events||[]).find(e=>e.k==="ko"&&e.line);if(!ko)return;n++;const form=ko.form||m.live.form,F=FORMS[form]||FORMS[FORM0],fm=FORMS[form]?form:FORM0;
    ko.line.forEach((nm,i)=>{if(!nm||!F.xy[i])return;const o=out[nm]=out[nm]||{z:ZL.map(()=>0),at:{},n:0};o.n++;o.z[slotZone(fm,i)]++;
      const key=F.label[i]+"@"+F.xy[i].join(",");(o.at[key]=o.at[key]||{l:F.label[i],x:F.xy[i][0],y:F.xy[i][1],c:0}).c++})});
  return {out,n}}
// where a player can play: what the coaches ticked, or (until they do) wherever they've started
function canPlay(nm,starts){const s=cnGet("pos",nm);if(s&&Array.isArray(s.z))return {z:s.z.filter(i=>i<ZL.length),sug:false};
  const o=starts[nm];return {z:o?o.z.map((v,i)=>v?i:-1).filter(i=>i>=0):[],sug:true}}

// ---- squad plan tab: next game cover, depth chart, who can play where, position passport ----
let insPp=null;
function insSquad(games){const names=insRoster(games),{out,n}=posStarts(games);if(!insPp||!names.includes(insPp))insPp=names[0];
  const nx=tbFixtures()[0];
  return (nx?insCover(nx,names,out,true):"")+insDepth(names,out)+insCanPlay(names,out)+insPassport(names,out,n)}
// next game: who's said yes, and is every part of the pitch covered?
function insCover(m,names,starts,link){const av=AV[m.id]||{},c={yes:0,maybe:0,no:0};names.forEach(nm=>{const v=av[nm];if(v in c)c[v]++});
  const need=zoneNeed(),asked=c.yes+c.maybe+c.no>0,pool=asked?names.filter(nm=>av[nm]==="yes"):names.filter(nm=>av[nm]!=="no");
  const rows=ZL.map((z,i)=>{const yes=pool.filter(nm=>canPlay(nm,starts).z.includes(i)),may=asked?names.filter(nm=>av[nm]==="maybe"&&canPlay(nm,starts).z.includes(i)):[];
    const st=yes.length<need[i]?"short":yes.length===need[i]?"just":"ok";
    return `<div class="cv-r cv-${st}"><b>${z}</b><span>${yes.length?yes.map(esc).join(", "):"Nobody yet"}${may.length?` <i>(maybe: ${may.map(esc).join(", ")})</i>`:""}</span><em>${st==="short"?`⚠ need ${need[i]}`:st==="just"?"just enough":"✓"}</em></div>`}).join("");
  const gaps=ZL.filter((z,i)=>pool.filter(nm=>canPlay(nm,starts).z.includes(i)).length<need[i]);
  return `<section class="card"><h3>Cover for the next game</h3><p class="hint">${link?`<button class="mini" data-md="${esc(m.id)}">v ${esc(m.opp||"TBC")}, ${esc(insDate(m))}</button> `:""}${asked?`<b>${c.yes}</b> available, ${c.maybe} maybe, ${c.no} can't play, ${names.length-c.yes-c.maybe-c.no} not replied. A full side is ${SIDE}.`:`Nobody has answered <b>Can you play?</b> yet, so this counts everyone who hasn't said no.`}</p>
    ${gaps.length?`<p class="ins-call">Short in ${gaps.map(z=>`<b>${z.toLowerCase()}</b>`).join(" and ")}. Worth asking who else could cover.</p>`:""}
    <div class="cv">${rows}</div><p class="hint" style="margin-top:6px">"Need" is how many your usual ${RUGBY?"line-up":`formation (${esc(FORM0)})`} uses there. Where a ${esc(PL.replace(/s$/,""))} can play comes from <b>Who can play where</b> below.</p></section>`}
// depth chart: everyone who can play in each part of the pitch
function insDepth(names,starts){const need=zoneNeed(),cols=ZL.map((z,i)=>({z,i,l:names.filter(nm=>canPlay(nm,starts).z.includes(i))}));
  return `<section class="card"><h3>Squad depth</h3><p class="hint">Who can play in each part of the pitch. <i>Slanted names</i> are worked out from where they've started, until you tick it below.</p>
    <div class="dp" style="--n:${ZL.length}">${cols.map(o=>`<div class="dp-c${o.l.length<=need[o.i]?" thin":""}"><h4>${o.z}<small>&nbsp;${o.l.length}</small></h4>${o.l.length?o.l.map(nm=>{const s=canPlay(nm,starts);return `<span class="click${s.sug?" sug":""}" data-player="${esc(nm)}">${esc(nm)}</span>`}).join(""):`<span class="hint">Nobody</span>`}${o.l.length<=need[o.i]?`<em>⚠ ${o.l.length<need[o.i]?"not enough":"no cover"}</em>`:""}</div>`).join("")}</div></section>`}
function insCanPlay(names,starts){if(CN===null)return `<section class="card"><h3>Who can play where</h3>${cnOff("Who can play where")}</section>`;
  return `<section class="card"><h3>Who can play where</h3><p class="hint">Tick where each ${esc(PL.replace(/s$/,""))} can play. It saves as you tap, and only coaches see it.</p>
    <div class="cp">${names.map(nm=>{const s=canPlay(nm,starts);return `<div class="cp-r"><span>${esc(nm)}${s.sug&&s.z.length?` <small class="hint">suggested</small>`:""}</span><div class="seg">${ZL.map((z,i)=>`<button data-cnpos="${esc(nm)}" data-z="${i}" aria-pressed="${s.z.includes(i)}" title="${esc(z)}">${esc(ZS[i])}</button>`).join("")}</div></div>`}).join("")}</div></section>`}
// position passport: every spot a player has started in, on a pitch, so everyone gets a go
function insPassport(names,starts,n){
  if(!n)return `<section class="card"><h3>Position passport</h3><p class="hint">Run a game in <b>▶ Live match</b> and every ${esc(PL.replace(/s$/,""))}'s starting spots show here on a pitch.</p></section>`;
  const o=starts[insPp]||{z:ZL.map(()=>0),at:{},n:0},spots=Object.values(o.at),F=FORMS[FORM0],mx=Math.max(1,...spots.map(s=>s.c));
  const ghost=F.xy.map(([x,y],i)=>spots.some(s=>Math.abs(s.x-x)<4&&Math.abs(s.y-y)<4)?"":`<g class="pp-g"><circle cx="${x}" cy="${y}" r="4.2"/><text x="${x}" y="${y+1.3}" text-anchor="middle">${esc(F.label[i])}</text></g>`).join("");
  const line='stroke="rgba(255,255,255,.8)" stroke-width=".5" fill="none"';
  const pitch=`<svg class="pp" viewBox="0 0 100 100" role="img" aria-label="${esc(`Where ${insPp} has started`)}"><rect width="100" height="100" fill="#2E8B3E"/>${[0,2,4,6,8].map(i=>`<rect y="${i*10+10}" width="100" height="10" fill="#33963F"/>`).join("")}
    <rect x="3" y="3" width="94" height="94" ${line}/><line x1="3" y1="3" x2="97" y2="3" ${line}/>${RUGBY?"":`<circle cx="50" cy="3" r="9" ${line}/><rect x="21" y="79" width="58" height="18" ${line}/><rect x="36" y="91" width="28" height="6" ${line}/>`}
    ${ghost}${spots.map(s=>{const r=4.2+3*s.c/mx;return `<g class="pp-s"><circle cx="${s.x}" cy="${s.y}" r="${r.toFixed(1)}"><title>${esc(`${s.l}: started ${s.c} time${s.c===1?"":"s"}`)}</title></circle><text x="${s.x}" y="${s.y+1.6}" text-anchor="middle">${s.c}</text><text class="pp-l" x="${s.x}" y="${(s.y+r+3.6).toFixed(1)}" text-anchor="middle">${esc(s.l)}</text></g>`}).join("")}</svg>`;
  const tried=ZL.map((z,i)=>o.z[i]?`${z} ${o.z[i]}`:"").filter(Boolean),not=ZL.filter((z,i)=>!o.z[i]);
  const never=ZL.map((z,i)=>({z,l:names.filter(nm=>!(starts[nm]&&starts[nm].z[i]))}));
  return `<section class="card"><div class="ins-hd"><h3>Position passport</h3><select id="insPp" aria-label="Pick a player">${names.map(x=>`<option${x===insPp?" selected":""}>${esc(x)}</option>`).join("")}</select></div>
    <p class="hint">Every spot ${esc(insPp)} has started in, from the ${n} game${n===1?"":"s"} run live. Bigger circles are more starts. Faint circles are spots in your ${RUGBY?"line-up":esc(FORM0)} they haven't tried.</p>
    <div class="pp-wrap">${pitch}</div>
    <p style="margin:8px 0 0">${o.n?`Started ${o.n} game${o.n===1?"":"s"}: ${tried.map(esc).join(", ")}.`:`${esc(insPp)} hasn't started a game run live yet.`}${not.length&&o.n?` <b>Not tried yet:</b> ${not.map(z=>esc(z.toLowerCase())).join(", ")}.`:""}</p>
    <h3 style="margin-top:14px">Not tried yet</h3><p class="hint">${RUGBY?"It's good for":"The FA encourages"} young ${esc(PL)} to try every position. These haven't started in each part of the pitch yet.</p>
    <div class="cv">${never.map(x=>`<div class="cv-r"><b>${x.z}</b><span>${x.l.length?x.l.map(nm=>`<span class="click" data-pp="${esc(nm)}">${esc(nm)}</span>`).join(", "):"Everyone has had a go ✓"}</span></div>`).join("")}</div></section>`}

// ---- four corners tab: the FA's four corner model, rated each term by the coaches ----
const FC=[["tech","Technical",RUGBY?"Handling, passing, tackling technique, kicking":"Ball control, first touch, passing, dribbling"],["phys","Physical","Agility, balance, coordination, speed"],["psych","Psychological","Confidence, focus, decisions, bouncing back"],["soc","Social","Teamwork, communication, encouraging others"]];
const FC_LV=["Just starting","Developing","Getting there","Confident","Excellent"];
// terms: Autumn (Aug to Dec), Spring (Jan to Mar), Summer (Apr to Jul), named by the season they're in
function fcTerm(iso){const y=+iso.slice(0,4),mo=+iso.slice(5,7),s=mo>=8?y:y-1,ss=`${s}-${String((s+1)%100).padStart(2,"0")}`;return `${mo>=8?"Autumn":mo<=3?"Spring":"Summer"} ${ss}`}
function fcPrev(t){const [n,ss]=t.split(" "),s=+ss.slice(0,4),p=`${s-1}-${String(s%100).padStart(2,"0")}`;return n==="Summer"?`Spring ${ss}`:n==="Spring"?`Autumn ${ss}`:`Summer ${p}`}
let insFc=null,insFt=null,fcDraft=null,fcBusy=false;
function fcOf(nm,t){return cnGet("fc",`${nm}|${t}`)}
function fcRadar(cur,prev){const W=300,H=230,cx=W/2,cy=H/2+2,R=82,n=FC.length,pt=(i,r)=>[cx+r*Math.sin(2*Math.PI*i/n),cy-r*Math.cos(2*Math.PI*i/n)];
  const poly=o=>FC.map(([k],i)=>pt(i,R*(+o[k]||0)/5).map(v=>v.toFixed(1)).join(",")).join(" ");
  return `<svg class="ins-svg ins-radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="Four corner wheel">
    ${[1,2,3,4,5].map(r=>`<polygon class="g" points="${FC.map((x,i)=>pt(i,R*r/5).join(",")).join(" ")}"/>`).join("")}
    ${FC.map((x,i)=>{const [x1,y1]=pt(i,R),[lx,ly]=pt(i,R+14);return `<line class="g" x1="${cx}" y1="${cy}" x2="${x1}" y2="${y1}"/><text class="ax" x="${lx}" y="${ly+4}" text-anchor="${Math.abs(lx-cx)<8?"middle":lx>cx?"start":"end"}">${x[1]}</text>`}).join("")}
    ${prev?`<polygon class="rd b fc-prev" points="${poly(prev)}"><title>${esc("Last term: "+FC.map(([k,l])=>`${l} ${prev[k]||"–"}`).join(", "))}</title></polygon>`:""}
    ${cur?`<polygon class="rd a" points="${poly(cur)}"><title>${esc("This term: "+FC.map(([k,l])=>`${l} ${cur[k]||"–"}`).join(", "))}</title></polygon>${FC.map(([k],i)=>cur[k]?(([x,y])=>`<circle class="rdp a" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>`)(pt(i,R*cur[k]/5)):"").join("")}`:""}
  </svg>`}
function insCorners(games){const names=insRoster(games),now=fcTerm(todayLocal());if(!insFc||!names.includes(insFc))insFc=names[0];if(!insFt)insFt=now;
  if(CN===null)return `<section class="card"><h3>Four corner wheel</h3>${cnOff("The four corner wheel")}</section>`;
  const terms=[...new Set([now,fcPrev(now),...Object.keys(CN.fc||{}).map(k=>k.split("|")[1])])].sort((a,b)=>fcSortKey(b).localeCompare(fcSortKey(a)));
  if(!fcDraft||fcDraft.n!==insFc||fcDraft.t!==insFt){const s=fcOf(insFc,insFt)||{};fcDraft={n:insFc,t:insFt,v:Object.assign({},s),dirty:false}}
  const prev=fcOf(insFc,fcPrev(insFt)),cur=FC.some(([k])=>fcDraft.v[k])?fcDraft.v:null;
  const rated=names.filter(nm=>fcOf(nm,insFt)).length;
  const wheel=`<section class="card"><div class="ins-hd"><h3>Four corner wheel</h3><select id="insFc" aria-label="Pick a player">${names.map(x=>`<option${x===insFc?" selected":""}>${esc(x)}</option>`).join("")}</select></div>
    <p class="hint">The FA's four corner model: rate each ${esc(PL.replace(/s$/,""))} from 1 to 5 once a term and see how they're growing. <select id="insFt" aria-label="Term" class="fc-t">${terms.map(t=>`<option${t===insFt?" selected":""}>${esc(t)}</option>`).join("")}</select></p>
    ${fcRadar(cur,prev)}<div class="ins-leg"><span><i class="sw c1"></i>${esc(insFt)}</span>${prev?`<span><i class="sw c2"></i>${esc(fcPrev(insFt))}</span>`:`<span>No wheel for ${esc(fcPrev(insFt))} to compare with</span>`}</div>
    <div class="fc">${FC.map(([k,l,d])=>`<div class="fc-r"><div><b>${l}</b><small>${d}</small></div><div class="seg">${[1,2,3,4,5].map(v=>`<button data-fcset="${k}" data-v="${v}" aria-pressed="${+fcDraft.v[k]===v}" title="${FC_LV[v-1]}">${v}</button>`).join("")}</div>${fcDraft.v[k]?`<em>${FC_LV[fcDraft.v[k]-1]}${prev&&prev[k]&&prev[k]!==fcDraft.v[k]?` <span class="${fcDraft.v[k]>prev[k]?"up":"dn"}">${fcDraft.v[k]>prev[k]?"▲":"▼"} from ${prev[k]}</span>`:""}</em>`:""}</div>`).join("")}</div>
    <label class="f" style="margin-top:10px">Next steps for ${esc(insFc)} (optional)<textarea id="fcNote" rows="2" maxlength="300" placeholder="e.g. use the weaker foot more, talk to teammates">${esc(fcDraft.v.note||"")}</textarea></label>
    <div class="btns"><button class="btn gold" id="fcSave"${fcBusy?" disabled":""}>${fcBusy?"Saving…":`Save ${esc(insFc)}'s wheel`}</button>${fcOf(insFc,insFt)?`<button class="btn ghost" id="fcDel">Clear this term</button>`:""}</div>
    <p class="hint" style="margin-top:8px">1 just starting, 2 developing, 3 getting there, 4 confident, 5 excellent. Only coaches see this. It's for spotting what each child needs next, not for picking teams, so keep notes kind and factual: parents can ask to see what's kept about their child.</p></section>`;
  const cell=(o,p,k)=>{const v=o&&+o[k];return v?`<td class="fc-c" style="--a:${(.12+.14*v).toFixed(2)}"${v>=4?' data-dk="1"':""}>${v}${p&&p[k]&&p[k]!==v?`<i class="${v>p[k]?"up":"dn"}">${v>p[k]?"▲":"▼"}</i>`:""}</td>`:`<td class="fc-c none">–</td>`};
  const avg=FC.map(([k])=>insAvg(names.map(nm=>{const o=fcOf(nm,insFt);return o&&+o[k]||null})));
  const table=`<section class="card"><h3>Whole squad, ${esc(insFt)}</h3><p class="hint">${rated} of ${names.length} rated this term. ▲ and ▼ show a change since last term. Tap a name to open their wheel.</p>
    <div class="ig-wrap"><table class="ig fc-tb"><thead><tr><th></th>${FC.map(([,l])=>`<th>${({Technical:"Tech",Physical:"Phys",Psychological:"Psych",Social:"Social"})[l]}</th>`).join("")}</tr></thead><tbody>
    ${names.map(nm=>{const o=fcOf(nm,insFt),p=fcOf(nm,fcPrev(insFt));return `<tr><th class="click" data-fcpick="${esc(nm)}">${esc(nm)}</th>${FC.map(([k])=>cell(o,p,k)).join("")}</tr>`}).join("")}</tbody>
    ${rated?`<tfoot><tr><th>Squad average</th>${avg.map(v=>`<td class="ig-n">${v==null?"–":v.toFixed(1)}</td>`).join("")}</tr></tfoot>`:""}</table></div>
    ${rated>=3?(()=>{const lo=FC.map(([,l],i)=>({l,v:avg[i]})).filter(x=>x.v!=null).sort((a,b)=>a.v-b.v)[0];return lo?`<p class="ins-call">The squad's lowest corner this term is <b>${esc(lo.l.toLowerCase())}</b> (${lo.v.toFixed(1)}). A good one to build into training.</p>`:""})():""}</section>`;
  return wheel+table}
const fcSortKey=t=>{const [n,ss]=t.split(" ");return ss+({Autumn:"1",Spring:"2",Summer:"3"}[n]||"0")};

// ---- partnerships: which players have played together most, and how those games went (team sheets only) ----
let insPa=null;
function insPairs(list){const sheets=list.filter(m=>result(m)&&m.apps!==false&&Object.keys(played(m)).length);
  if(sheets.length<3)return `<section class="card"><h3>Partnerships</h3><p class="hint">Needs at least 3 results with a team sheet (who played). ${sheets.length} so far.</p></section>`;
  const names=insRoster(sheets);if(!insPa||!names.includes(insPa))insPa=names[0];
  const pts=m=>({W:3,D:1,L:0})[result(m)],pair=(a,b)=>{const g=sheets.filter(m=>insIn(m,a)&&insIn(m,b));return {g:g.length,ppg:g.length?g.reduce((s,m)=>s+pts(m),0)/g.length:null}};
  const mine=names.filter(nm=>nm!==insPa).map(nm=>Object.assign({nm},pair(insPa,nm))).filter(o=>o.g).sort((a,b)=>b.g-a.g||(b.ppg??0)-(a.ppg??0));
  const all=[];names.forEach((a,i)=>names.slice(i+1).forEach(b=>{const p=pair(a,b);if(p.g)all.push(Object.assign({a,b},p))}));
  const most=all.slice().sort((x,y)=>y.g-x.g||(y.ppg??0)-(x.ppg??0)).slice(0,5),best=all.filter(o=>o.g>=3).sort((x,y)=>y.ppg-x.ppg||y.g-x.g).slice(0,5);
  const mg=Math.max(1,...mine.map(o=>o.g)),pp=v=>v==null?"–":v.toFixed(1);
  const li=o=>`<div class="pr"><span><span class="click" data-player="${esc(o.a)}">${esc(o.a)}</span> + <span class="click" data-player="${esc(o.b)}">${esc(o.b)}</span></span><b>${o.g} game${o.g===1?"":"s"}</b><small>${pp(o.ppg)} pts a game</small></div>`;
  return `<section class="card"><div class="ins-hd"><h3>Partnerships</h3><select id="insPa" aria-label="Pick a player">${names.map(x=>`<option${x===insPa?" selected":""}>${esc(x)}</option>`).join("")}</select></div>
    <p class="hint">Who ${esc(insPa)} has played alongside most, from ${sheets.length} results with a team sheet, and the points a game the team got when they played together (a win is 3, a draw 1).</p>
    <div class="ins-hb">${mine.map(o=>`<div class="r"><span class="click" data-player="${esc(o.nm)}">${esc(o.nm)}</span><div class="b" title="${esc(`${insPa} and ${o.nm}: ${o.g} game${o.g===1?"":"s"} together, ${pp(o.ppg)} points a game`)}"><i class="c1" style="width:${o.g/mg*100}%"></i></div><b>${o.g} <small>${pp(o.ppg)}</small></b></div>`).join("")}</div>
    <h3 style="margin-top:14px">Played together most</h3><div class="prs">${most.map(li).join("")}</div>
    ${best.length?`<h3 style="margin-top:14px">Best partnerships</h3><p class="hint">Highest points a game together, from pairs with at least 3 games together.</p><div class="prs">${best.map(li).join("")}</div>`:""}
    <p class="hint" style="margin-top:8px">It shows a pattern, not the reason for it. Small numbers of games can mislead.</p></section>`}

// ---- opposition prep: on an upcoming game's page, coaches only ----
function oppPrep(m){const h=meetings(m.opp,m.date).slice(0,3),key=oppKey(m.opp),note=cnGet("opp",key);
  const last=h.map(x=>{const sc=Object.entries(played(x)).filter(([,g])=>+g>0).map(([n,g])=>`${n}${+g>1?` ×${g}`:""}`);
    return `<div class="op-m"><button class="sc-btn" data-md="${esc(x.id)}">${scChip(x)}</button> <span>${esc(insDate(x))}${x.ha==="H"?", home":x.ha==="A"?", away":""}</span>${sc.length?`<div class="hint">${SP.ball} ${esc(sc.join(", "))}</div>`:""}${x.notes?`<div class="hint">Your notes then: ${esc(x.notes)}</div>`:""}</div>`}).join("");
  const names=insRoster(insGames()),{out}=posStarts(insGames());
  return `<section class="card edit-only op-prep"><h3>🔎 Opposition prep</h3><p class="hint">Only coaches see this.</p>
    <h4>Last time${h.length>1?"s":""} we played them</h4>${h.length?last:`<p class="hint">First time we've played ${esc(m.opp)}.</p>`}
    <h4>Your notes on ${esc(m.opp)}</h4>${CN===null?cnOff("Opposition notes"):`<textarea id="opNote" rows="3" maxlength="600" placeholder="e.g. quick number 9, long throws, they press high">${esc(note&&note.t||"")}</textarea>
    <div class="btns"><button class="btn ghost" id="opSave" data-k="${esc(key)}">Save notes</button>${note&&note.at?`<span class="hint">Last saved ${esc(insDate({date:note.at}))}. Kept for every game against them.</span>`:""}</div>`}
    <div class="btns" style="margin-top:8px"><button class="btn gold" data-optb="${esc(m.id)}">📋 Plan it on the tactics board</button></div></section>${names.length?insCover(m,names,out,false):""}`}

document.addEventListener("click",e=>{if(view!=="insights")return;const b=e.target.closest("[data-instab]");if(b){insTab=b.dataset.instab;try{localStorage.setItem(SK+".instab",insTab)}catch(err){}render();return}
  const t=e.target.closest(".iw-r[title],.ig td[title],.ins-cols>div[title],.ins-div>div[title],.ins-hb i[title],.ins-hb .b[title],.ins-svg .hit,.ins-svg .rdot,.ins-svg .rd,.ins-donut circle");if(t){const s=t.getAttribute("title")||(t.querySelector("title")||{}).textContent;if(s)toast(s)}});
document.addEventListener("change",e=>{if(view!=="insights")return;const id=e.target.id;if(id==="insPl")insPl=e.target.value;else if(id==="insCa")insCa=e.target.value;else if(id==="insCb")insCb=e.target.value;else if(id==="insPp")insPp=e.target.value;else if(id==="insPa")insPa=e.target.value;else if(id==="insFc"||id==="insFt"){if(fcDraft&&fcDraft.dirty&&!confirm("Leave without saving this wheel?")){e.target.value=id==="insFc"?insFc:insFt;return}if(id==="insFc")insFc=e.target.value;else insFt=e.target.value}else return;render()});
document.addEventListener("input",e=>{if(view==="insights"&&e.target.id==="fcNote"&&fcDraft){fcDraft.v.note=e.target.value;fcDraft.dirty=true}});
document.addEventListener("click",async e=>{if(view!=="insights")return;const t=e.target.closest("[data-cnpos],[data-fcset],#fcSave,#fcDel,[data-fcpick],[data-pp]");if(!t)return;const d=t.dataset;
  if(d.pp){insPp=d.pp;render();setTimeout(()=>{const el=$("#insPp");el&&el.closest(".card").scrollIntoView({behavior:"smooth"})},30);return}
  if(d.fcpick){if(fcDraft&&fcDraft.dirty&&!confirm("Leave without saving this wheel?"))return;insFc=d.fcpick;render();setTimeout(()=>{const el=$("#insFc");el&&el.closest(".card").scrollIntoView({behavior:"smooth"})},30);return}
  if(d.fcset){fcDraft.v[d.fcset]=+d.v;fcDraft.dirty=true;render();return}
  if(d.cnpos){const games=insGames(),{out}=posStarts(games),cur=canPlay(d.cnpos,out).z.slice(),z=+d.z,i=cur.indexOf(z);if(i>=0)cur.splice(i,1);else cur.push(z);cur.sort();
    t.disabled=true;try{await cnSet("pos",d.cnpos,{z:cur})}catch(er){toast("Couldn't save that. Check your signal and try again.")}render();return}
  if(t.id==="fcSave"&&!fcBusy){const v={};FC.forEach(([k])=>{if(fcDraft.v[k])v[k]=+fcDraft.v[k]});const note=(fcDraft.v.note||"").trim().slice(0,300);if(note)v.note=note;
    if(!FC.some(([k])=>v[k])){toast("Pick a score for at least one corner first.");return}
    fcBusy=true;render();try{await cnSet("fc",`${fcDraft.n}|${fcDraft.t}`,v);fcDraft.dirty=false;toast(`${fcDraft.n}'s wheel saved. Only coaches can see it.`)}catch(er){toast("Couldn't save the wheel. Check your signal and try again.")}fcBusy=false;fcDraft=null;render();return}
  if(t.id==="fcDel"&&confirm(`Clear ${insFc}'s wheel for ${insFt}?`)){try{await cnDel("fc",`${insFc}|${insFt}`)}catch(er){toast("Couldn't clear it. Try again.");return}fcDraft=null;render();return}});
try{insTab=localStorage.getItem(SK+".instab")||"players";if(!INS_TABS.some(([k])=>k===insTab))insTab="players"}catch(e){}
function kitView(){
  if(!canWrite)return `<div class="stack"><section class="card empty">Kit sizes are for coaches only. Sign in as a coach to see them.</section></div>`;
  if(KIT===null)return `<div class="stack"><section class="card"><h2 style="margin-top:0">Kit sizes</h2><p class="hint">Kit sizes aren't switched on for this team's database yet. Ask ${esc(TEAM.supportName||"Touchline Tales")} via Help and changes to turn them on.</p></section></div>`;
  const names=kitNames();kitInit(names);
  const o=kitOrder(KIT),done=names.length-o.missing.length;
  const sum=`<div class="kit-sum">${KIT_F.map(([f,l])=>`<div><b>${l}</b>${o[f].length?o[f].map(([v,c])=>`<span class="kit-pill">${esc(v)} <i>×${c}</i></span>`).join(""):`<span class="hint">None yet</span>`}</div>`).join("")}</div>`;
  return `<div class="stack">
  <section class="card"><h2 style="margin-top:0">Kit sizes</h2>
    <p>Keep each ${esc(PL.replace(/s$/,""))}'s shirt, shorts and socks size here, so ordering kit is one message to the supplier. Families signed in with their family code can fill in their own ${esc(PRN.kid)}'s sizes too, so you can ask them to do it. Shirt numbers are on the <button class="mini" data-view="squad">Squad</button> page.</p>${KIT_LOCK}</section>
  <section class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px"><h3 style="margin:0">Order list</h3><span class="hint">${done} of ${names.length} ${esc(PL)} done</span></div>
    ${sum}${o.missing.length&&done?`<p class="hint" style="margin-top:8px">Still to add: ${o.missing.map(esc).join(", ")}</p>`:""}
    <div class="btns" style="margin-top:10px"><button class="btn ghost" id="kitCopy"${done?"":" disabled"}>📋 Copy order list</button></div></section>
  <section class="card stack" style="gap:16px">${names.map(n=>kitRow(n,1)).join("")||`<p class="hint">No ${esc(PL)} on the squad yet. Add them on the Squad page first.</p>`}</section>
  ${kitDatalists()}
  <div class="btns rt-save"><button class="btn gold" id="kitSave"${kitBusy?" disabled":""}>Save sizes</button><span class="hint" id="kitDirty">${kitDirtyText()}</span></div></div>`;
}
// players whose sizes in the form differ from what's saved
function kitChanged(){if(!kitDraft||!KIT)return [];return Object.keys(kitDraft).filter(n=>{const d=kitDraft[n],r=KIT[n]||{};return ["shirt","shorts","socks","notes"].some(f=>kitClean(d[f])!==kitClean(r[f]))})}
async function kitSave(){if(!kitDraft||!(canWrite||myKids().length)||kitBusy)return;const ch=kitChanged();if(!ch.length){toast("Nothing to save.");return}kitBusy=true;render();
  try{const row=n=>{const d=kitDraft[n],o={player:n,updated:new Date().toISOString()};["shirt","shorts","socks","notes"].forEach(f=>o[f]=kitClean(d[f])||null);return o};
    const up=ch.map(row).filter(kitHas),gone=ch.filter(n=>!kitHas(row(n))&&KIT[n]);
    if(up.length){const {error}=await sb.from("player_kit").upsert(up,{onConflict:"player"});if(error)throw error}
    if(gone.length){const {error}=await sb.from("player_kit").delete().in("player",gone);if(error)throw error}
    await loadKit();kitDraft=null;toast(canWrite?"Kit sizes saved. Only coaches and each family can see them.":"Kit sizes saved. Only you and the coaches can see them.")}
  catch(e){toast("Couldn't save the sizes. Check your connection and try again.")}
  kitBusy=false;render()}
// on a player's page, for coaches only
function kitPlayerCard(n){const fam=!canWrite&&myKids().includes(n);if(!KIT||!(canWrite||fam))return "";const r=KIT[n];
  return `<section class="card"><h3>Kit sizes</h3>${kitHas(r)?`<p>${KIT_F.map(([f,l])=>`${l} <b>${esc(r[f]||"–")}</b>`).join(" · ")}</p>${r.notes?`<p class="hint">${esc(r.notes)}</p>`:""}`:`<p class="hint">No sizes yet.</p>`}
    <div class="btns"><button class="mini" data-view="${fam?"parents":"kit"}">${kitHas(r)?"Change sizes":"Add sizes"}</button></div>${KIT_LOCK}</section>`}
// on the Parents page: a signed-in family fills in their own child's sizes
function kitFamCard(){const kids=myKids();if(!kids.length)return "";
  if(!KIT)return "";kitInit(kids);
  return `<section class="card stack" style="gap:14px"><h2 style="margin:0">📏 Kit sizes</h2><p class="hint" style="margin:0">Add ${kids.length>1?"each":"your"} ${esc(PRN.kid)}'s sizes so the coaches can order the right kit. Change them any time they grow.</p>
    ${kids.map(n=>kitRow(n,0)).join("")}${kitDatalists()}
    <div class="btns"><button class="btn gold" id="kitSave"${kitBusy?" disabled":""}>Save sizes</button><span class="hint" id="kitDirty">${kitDirtyText()}</span></div>${KIT_LOCK}</section>`}
document.addEventListener("input",e=>{const t=e.target;if((view!=="kit"&&view!=="parents")||!t.dataset||!t.dataset.kitn||!kitDraft)return;
  (kitDraft[t.dataset.kitn]||(kitDraft[t.dataset.kitn]={}))[t.dataset.kitf]=t.value;const d=$("#kitDirty");if(d)d.textContent=kitDirtyText()});
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
  if(b.id==="kitSave"&&(view==="kit"||view==="parents")){kitSave();return}
  if(view!=="kit"||!canWrite)return;
  if(b.id==="kitCopy"){if(kitChanged().length)toast("Save your changes first, then copy.");else copyOut(kitText(),"Order list copied. Paste it into an email or WhatsApp.");return}
});
// ---------- birthdays: day and month only (never the year, so no ages), for coaches' reminders ----------
// public.player_birthdays (supabase/19_player_birthdays.sql). Only signed-in coaches can read or write it: the database
// refuses everyone else, parents signed in with a family code included. Nothing about birthdays is ever shown publicly.
let BD=null,bdDraft=null,bdBusy=false;
const BD_MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const BD_DAYS=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
async function loadBirthdays(){BD=null;bdDraft=null;if(!sb||!canWrite)return;try{const {data,error}=await sb.from("player_birthdays").select("player,bday");if(!error){BD={};(data||[]).forEach(r=>BD[r.player]=r.bday)}}catch(e){}}
const bdText=md=>{const [m,d]=md.split("-").map(Number);return `${String(d).padStart(2,"0")}/${String(m).padStart(2,"0")}`};
// the next time this birthday comes round (29 February counts as 28 February outside leap years)
function bdNext(md){const [m,d]=md.split("-").map(Number),t=new Date(todayLocal()+"T12:00:00");
  const on=y=>new Date(y,m-1,m===2&&d===29&&!((y%4===0&&y%100!==0)||y%400===0)?28:d,12);
  let x=on(t.getFullYear());if(x<t)x=on(t.getFullYear()+1);return {date:x,days:Math.round((x-t)/864e5)}}
const bdWhen=o=>o.days===0?"today":o.days===1?"tomorrow":o.days<7?`on ${BD_DAYS[o.date.getDay()]}`:`in ${o.days} days`;
function bdList(){const cur=new Set(players.filter(p=>p.current).map(p=>p.name));
  return Object.entries(BD||{}).filter(([n])=>cur.has(n)).map(([n,md])=>Object.assign({n,md},bdNext(md))).sort((a,b)=>a.days-b.days||a.n.localeCompare(b.n))}
const bdMsg=n=>`Happy birthday ${n}! 🎂 Have a brilliant day from everyone at ${TEAM.name}${TEAM.ageShort?" "+TEAM.ageShort:""} ${RUGBY?"🏉":"⚽"}`;
const BD_LOCK=`<p class="hint rt-lock">🔒 Only coaches signed in to this site can see birthdays. We keep the day and month only, never the year.</p>`;
const bdRow=o=>`<div class="bd-row"><span class="bd-cake">🎂</span><span class="bd-who"><b>${esc(o.n)}</b><small>${esc(bdText(o.md))} · ${o.days===0?"<b>today!</b>":bdWhen(o)}</small></span><button class="mini" data-bdcopy="${esc(o.n)}">Copy message</button></div>`;
// top of the home page, coaches only, when someone's birthday is in the next 7 days
function bdHomeCard(){if(!canWrite||!BD)return "";const up=bdList().filter(o=>o.days<=7);if(!up.length)return "";
  return `<section class="card bd-home edit-only"><h3>${up.some(o=>o.days===0)?"🎉 Birthday today":"Birthdays this week"}</h3>${up.map(bdRow).join("")}<p class="hint" style="margin-top:6px">Copy a message to post in the team chat. Only coaches see this card.</p></section>`}
function bdPlayerCard(n){if(!canWrite||!BD)return "";const md=BD[n],o=md&&bdNext(md);
  return `<section class="card edit-only"><h3>Birthday</h3>${md?`<p>🎂 <b>${esc(bdText(md))}</b> · ${o.days===0?"today!":bdWhen(o)}</p>`:`<p class="hint">No birthday added yet. Add it and the site reminds the coaches the week before.</p>`}
    <div class="btns" style="margin-top:8px"><button class="mini" data-view="birthdays">${md?"Change birthdays":"Add birthday"}</button>${md?`<button class="mini" data-bdcopy="${esc(n)}">Copy birthday message</button>`:""}</div>${BD_LOCK}</section>`}
function birthdaysView(){
  if(!canWrite)return `<div class="stack"><section class="card empty">Birthdays are for coaches only. Sign in as a coach to see them.</section></div>`;
  if(BD===null)return `<div class="stack"><section class="card"><h2 style="margin-top:0">Birthdays</h2><p class="hint">Birthdays aren't switched on for this team's database yet. Ask Touchline Tales to turn them on.</p></section></div>`;
  if(!bdDraft){bdDraft={};Object.entries(BD).forEach(([n,md])=>{const [m,d]=md.split("-").map(Number);bdDraft[n]={m,d}})}
  const names=players.filter(p=>p.current).map(p=>p.name).sort((a,b)=>(+numOf(a)||99)-(+numOf(b)||99)||a.localeCompare(b)),up=bdList().slice(0,4);
  const row=n=>{const v=bdDraft[n]||{};return `<div class="bd-edit"><span class="bd-n"><span class="num">${esc(numOf(n))||"·"}</span><b>${esc(n)}</b></span>
    <select data-bdd="${esc(n)}" aria-label="${esc(n)}'s birthday: day"><option value="">Day</option>${Array.from({length:31},(_,i)=>`<option${v.d===i+1?" selected":""}>${i+1}</option>`).join("")}</select>
    <select data-bdm="${esc(n)}" aria-label="${esc(n)}'s birthday: month"><option value="">Month</option>${BD_MONTHS.map((x,i)=>`<option value="${i+1}"${v.m===i+1?" selected":""}>${x}</option>`).join("")}</select></div>`};
  return `<div class="stack">
  <section class="card"><h2 style="margin-top:0">🎂 Birthdays</h2><p>Add each ${esc(PL.replace(/s$/,""))}'s birthday and the site reminds the coaches the week before, with a message ready to post in the team chat.</p>${BD_LOCK}</section>
  ${up.length?`<section class="card"><h3>Coming up</h3>${up.map(bdRow).join("")}</section>`:""}
  <section class="card"><h3>Squad</h3><p class="hint" style="margin-bottom:8px">Day and month only. Leave both blank to remove a birthday.</p><div class="bd-list">${names.map(row).join("")||`<p class="hint">No ${esc(PL)} on the squad yet.</p>`}</div></section>
  <div class="btns rt-save"><button class="btn gold" id="bdSave"${bdBusy?" disabled":""}>Save birthdays</button></div></div>`;
}
async function bdSave(){if(!canWrite||bdBusy||!bdDraft)return;const up=[],gone=[];
  for(const [n,v] of Object.entries(bdDraft)){if(!v.d&&!v.m){if(BD[n])gone.push(n);continue}
    if(!v.d||!v.m){toast(`Pick both a day and a month for ${n}.`);return}
    if(v.d>[31,29,31,30,31,30,31,31,30,31,30,31][v.m-1]){toast(`${BD_MONTHS[v.m-1]} doesn't have ${v.d} days. Check ${n}'s birthday.`);return}
    const md=String(v.m).padStart(2,"0")+"-"+String(v.d).padStart(2,"0");if(BD[n]!==md)up.push({player:n,bday:md})}
  if(!up.length&&!gone.length){toast("Nothing has changed.");return}
  bdBusy=true;render();
  try{if(up.length){const {error}=await sb.from("player_birthdays").upsert(up,{onConflict:"player"});if(error)throw error}
    if(gone.length){const {error}=await sb.from("player_birthdays").delete().in("player",gone);if(error)throw error}
    await loadBirthdays();toast("Birthdays saved. Only coaches can see them.")}
  catch(e){toast("Couldn't save the birthdays. Check your connection and try again.")}
  bdBusy=false;render()}
document.addEventListener("change",e=>{const s=e.target;if(!bdDraft||!s.dataset||!(s.dataset.bdd||s.dataset.bdm))return;
  const n=s.dataset.bdd||s.dataset.bdm,v=bdDraft[n]||(bdDraft[n]={});v[s.dataset.bdd?"d":"m"]=s.value?+s.value:null});
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.view==="birthdays")bdDraft=null;
  if(b.dataset.bdcopy){e.stopPropagation();copyOut(bdMsg(b.dataset.bdcopy),"Copied. Paste it into the team chat.");return}
  if(b.id==="bdSave"){bdSave();return}
},true);

// ---------- season story ("Wrapped"): a few swipeable slides for one player, from the stats already on the site ----------
let STORY=null;
function storySlides(n,s){const list=sortMatches(matches.filter(m=>!m.practice&&seasonOf(m.date)===s)),o=playerStats(list)[n]||{apps:0,goals:0,assists:0,potm:0,gk:0,cs:0};
  const mine=list.filter(m=>counted(m)&&n in played(m)),ms=milestones().filter(x=>x.n===n&&seasonOf(x.date)===s).reverse(),hide=noScores(),out=[];
  const potms=list.filter(m=>m.potm===n),tn=tournaments.filter(t=>seasonOf(t.date)===s&&tGames(t).some(m=>n in played(m)));
  out.push(`${PHOTOS[n]?`<img class="ph" src="${PHOTOS[n]}" alt="">`:`<img class="cr" src="${CREST}" alt="">`}<div class="k">${esc(TEAM.name||"")} ${esc(TEAM.ageShort||"")}</div><h2>${esc(n)}'s ${esc(s)} season</h2><p>Tap to go through it.</p>`);
  if(o.apps)out.push(`<div class="k">Games played</div><div class="n">${o.apps}</div><p>${tn.length?`Including ${tn.length} tournament${tn.length>1?"s":""}. `:""}${mine[0]?`First one: v ${esc(mine[0].opp)}, ${esc(shortDay(mine[0].date))}.`:""}</p>`);
  if(!hide&&(o.goals||o.assists||o.pts)){const best=mine.map(m=>[m,+played(m)[n]||0]).sort((a,b)=>b[1]-a[1])[0];
    out.push(`<div class="k">${SP.Goals}</div><div class="n">${o.goals}</div><p>${RUGBY&&o.pts?`${o.pts} points in all${kickText(o)?`, with ${kickText(o)}`:""}. `:""}${o.assists&&assistsTracked(s)?`Plus ${o.assists} assist${o.assists>1?"s":""}. `:""}${best&&best[1]>1?`Best game: ${best[1]} v ${esc(best[0].opp)}.`:best&&best[1]?`Scored v ${esc(best[0].opp)}.`:""}</p>`)}
  if(o.gk)out.push(`<div class="k">In goal</div><div class="n">🧤 ${o.gk}</div><p>${o.cs?`${o.cs} clean sheet${o.cs>1?"s":""}.`:"Brave in goal every time."}</p>`);
  if(potms.length)out.push(`<div class="k">${esc(POTM)}</div><div class="n">${POTM_IC} ${potms.length}</div><p>${potms.slice(0,3).map(m=>`v ${esc(m.opp)}`).join(", ")}${potms.length>3?" and more":""}.</p>`);
  {const pm=pomSeason(s).filter(x=>x.player===n).reverse();if(pm.length)out.push(`<div class="k">Player of the month</div><div class="n">${POM_IC} ${pm.length}</div><p>${pm.map(x=>esc(pomMonthName(x.month))).join(", ")}.</p>`)}
  if(ms.length)out.push(`<div class="k">Milestones</div><h2>🎉</h2><p>${ms.slice(0,4).map(x=>esc(x.label)).join("<br>")}</p>`);
  if(!hide){const w=mine.filter(m=>result(m)==="W"),big=w.slice().sort((a,b)=>(b.us-b.them)-(a.us-a.them))[0];
    if(mine.filter(result).length)out.push(`<div class="k">With ${esc(n)} on the pitch</div><div class="n">${w.length}</div><p>win${w.length===1?"":"s"}${big?`, the biggest ${big.us}–${big.them} v ${esc(big.opp)}`:""}.</p>`)}
  out.push(`<img class="cr" src="${CREST}" alt=""><h2>Thanks, ${esc(n)}!</h2><p>${o.apps?"What a season. See you next time out.":"The season's only just started."}</p>`);
  return out}
function storyShow(){const el=$("#story");if(!STORY){if(el)el.remove();return}
  const sl=STORY.slides,i=STORY.i;let d=el;if(!d){d=document.createElement("div");d.id="story";d.setAttribute("role","dialog");d.setAttribute("aria-label","Season story");document.body.appendChild(d)}
  d.innerHTML=`<div class="sbars">${sl.map((_,k)=>`<i class="${k<i?"done":k===i?"on":""}"><b></b></i>`).join("")}</div><button class="x" data-story="close" aria-label="Close">✕</button>
    <div class="sl">${sl[i]}</div><div class="nav"><button data-story="prev" aria-label="Back"></button><button data-story="next" aria-label="Next"></button></div>`;
  clearTimeout(STORY.t);STORY.t=setTimeout(()=>storyGo(1),5000)}
function storyGo(k){if(!STORY)return;const i=STORY.i+k;if(i>=STORY.slides.length){clearTimeout(STORY.t);STORY=null;storyShow();return}STORY.i=Math.max(0,i);storyShow()}
document.addEventListener("click",e=>{const b=e.target.closest("[data-story]");if(!b)return;const a=b.dataset.story;
  if(a==="close"){clearTimeout(STORY&&STORY.t);STORY=null;storyShow()}else if(a==="prev")storyGo(-1);else if(a==="next")storyGo(1);else{STORY={slides:storySlides(a,season),i:0};storyShow()}});
document.addEventListener("keydown",e=>{if(!STORY)return;if(e.key==="Escape"){clearTimeout(STORY.t);STORY=null;storyShow()}if(e.key==="ArrowRight")storyGo(1);if(e.key==="ArrowLeft")storyGo(-1)});
(()=>{let x0=null;document.addEventListener("touchstart",e=>{if(STORY)x0=e.touches[0].clientX},{passive:true});document.addEventListener("touchend",e=>{if(!STORY||x0==null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>50)storyGo(dx<0?1:-1)},{passive:true})})();

function squadView(){
  const ps=players.slice().sort((a,b)=>(b.current-a.current)||(!!a.training-!!b.training)||((+a.num||99)-(+b.num||99))||a.name.localeCompare(b.name));
  return `<div class="stack"><section class="card"><h2>Squad</h2>
  <p class="hint" style="margin-bottom:12px">First names only. Players marked "Left" stay in the records but drop off the match form. "Training only" is for a new player who can't play games yet: they get a family code and training availability, but stay off game availability, Pick squad and the match screen.</p>
  <div class="stack" style="gap:8px">${ps.map(p=>`<div class="sq" data-pid="${esc(p.id)}">
    <input type="text" id="sqn-${esc(p.id)}" value="${esc(p.name)}" aria-label="Name" data-f="name" ${canWrite?"":"disabled"}>
    <input type="number" id="sqk-${esc(p.id)}" value="${esc(p.num??"")}" aria-label="Shirt number" data-f="num" ${canWrite?"":"disabled"}>
    <div class="seg edit-only"><button data-cur="1" aria-pressed="${inGames(p)}">In squad</button><button data-cur="t" aria-pressed="${!!(p.current&&p.training)}">Training only</button><button data-cur="0" aria-pressed="${!p.current}">Left</button></div>
  </div>`).join("")}</div>
  <div class="btns edit-only" style="margin-top:14px"><input type="text" id="newName" placeholder="New player's first name" style="max-width:240px"><input type="number" id="newNum" placeholder="No." style="max-width:90px"><button class="btn" id="addP">Add player</button></div>
  <p class="hint" style="margin-top:12px">Renaming here doesn't change old match records, so keep each name the same once ${PRN.sh} played.</p></section>${staffCard()}${famCard()}</div>`;
}

// ---------- Team setup (supabase/7_team_setup.sql) ----------
// A coach fills this in instead of someone editing team.js. Saving writes team_settings, and the page reloads in the new look.
// Only shown when the database has a team_settings row (new teams); Newton Aycliffe has none and keeps using team.js.
const SETUP_KEY=SK+".setup";let SETUP_ROW=window.TEAM_SETUP||null;
const hasSetup=()=>!!(SETUP_ROW&&!SETUP_ROW.none),setupPending=()=>hasSetup()&&SETUP_ROW.ready===false;
let SU=null,SU_COACHES=null,SU_SHARE=0,SU_SIGN=null,SU_FIX=[],suBusy=false;
const SU_AGES=["Under 6s","Under 7s","Under 8s","Under 9s","Under 10s","Under 11s","Under 12s","Under 13s","Under 14s","Under 15s","Under 16s","Under 17s","Under 18s","Open age"];
// scores hidden by default: football follows the FA (Under 7s to Under 11s); rugby suggests hiding them for mini rugby (Under 7s to Under 12s)
const youngAge=(a,sp)=>{const n=+(/\d+/.exec(a||"")||[0])[0];return n>=7&&n<=((SPORTS[sp]||SP).rugby?12:11)};
const hexRgb=h=>{const m=/^#?([0-9a-f]{6})$/i.exec(h||"");return m?[0,2,4].map(i=>parseInt(m[1].substr(i,2),16)):null};
const inkFor=h=>{const c=hexRgb(h)||[0,0,0];const L=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*L[0]+.7152*L[1]+.0722*L[2]>.35?"#111111":"#FFFFFF"};
const darken=(h,k)=>{const c=hexRgb(h);return c?"#"+c.map(v=>Math.round(v*(1-k)).toString(16).padStart(2,"0")).join("").toUpperCase():h};
function suFromTeam(){const t=TEAM,c=t.colours||{},ks=Object.values(t.kits||{});
  return Object.assign({sport:SP.key,fullName:t.fullName||"",name:t.name||"",ageGroup:t.ageGroup||"Under 10s",players:t.players||"players",league:t.league||"",format:t.format||(SP.formats?SP.formats[0]:"7v7"),halfLength:t.halfLength||20,
    hashtags:t.hashtags||"",supportName:t.supportName||"",club:c.club||"#2235E8",second:c.gold||"#FFD200",
    homeBody:(ks[0]||{}).body||c.club||"#2235E8",homeTrim:(ks[0]||{}).trim||c.gold||"#FFD200",awayBody:(ks[1]||{}).body||"",awayTrim:(ks[1]||{}).trim||"",
    crest:t.crest||"crest.png",sponsorName:(t.sponsor&&t.sponsor.name)||"",sponsorLogo:(t.sponsor&&t.sponsor.logo)||"",potmName:(t.potm&&t.potm.sponsor)||"",potmLogo:(t.potm&&t.potm.logo)||"",squad:""},t._setup||{},{squad:""})}
// turn the form into the same shape as TEAM in team.js
function suTeam(f){const n=(/\d+/.exec(f.ageGroup)||[])[0],ageShort=n?`U${n}s`:f.ageGroup;
  const abbr=(f.fullName||f.name).split(/\s+/).filter(w=>/^[A-Za-z]/.test(w)).map(w=>w[0]).join("").toUpperCase().slice(0,6)||"TEAM";
  const kind={girls:"Girls",boys:"Boys",lads:"Boys"}[f.players]||"";const rest=f.fullName.replace(f.name,"").trim();
  const kit=(label,body,trim)=>({label,body,trim,ink:inkFor(body),band:trim,bandInk:inkFor(trim)});
  const kits={home:kit("Home",f.homeBody,f.homeTrim)};if(hexRgb(f.awayBody))kits.away=kit("Away",f.awayBody,hexRgb(f.awayTrim)?f.awayTrim:f.homeBody);
  const tags=f.hashtags.trim(),_setup=Object.assign({},f);delete _setup.squad;
  return {sport:f.sport||"football",name:f.name,shortName:f.name,fullName:f.fullName,abbr,ageGroup:f.ageGroup,ageShort,players:f.players,tagline:[rest,kind].filter(Boolean).join(" · "),
    appName:`${abbr} ${ageShort}`,supportName:f.supportName||"the site admin",league:f.league||"League",format:f.format,halfLength:+f.halfLength||20,
    colours:Object.assign({},TEAM.colours||{},{club:f.club,clubDeep:darken(f.club,.3),clubInk:inkFor(f.club),gold:f.second,goldInk:inkFor(f.second)}),crest:f.crest||"crest.png",
    sponsor:f.sponsorName?{name:f.sponsorName,logo:f.sponsorLogo||"",mark:f.sponsorName.split(/\s+/).map(w=>w[0]).join("").toLowerCase().slice(0,3)}:null,
    potm:{sponsor:f.potmName||"",logo:f.potmName?f.potmLogo||"":"",icon:"🏆",ribbon:`${abbr} ${ageShort}`.toUpperCase()},kitSponsor:null,kits,captain:"",
    hashtags:tags,shortHashtags:tags.split(/\s+/).slice(0,2).join(" "),publicScores:TEAM.publicScores===true,_setup}}
function shrinkLogo(file,S){return new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(S/im.width,S/im.height,1),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);ok(c.toDataURL("image/png"))};im.onerror=bad;im.src=r.result};r.onerror=bad;r.readAsDataURL(file)})}
async function suLoad(){if(!sb||!canWrite)return;
  try{const {data}=await sb.rpc("list_coaches");SU_COACHES=data||[]}catch(e){SU_COACHES=[]}
  try{const {data,error}=await sb.rpc("coach_share_count");SU_SHARE=error?0:+data||0}catch(e){SU_SHARE=0}// sister sites sharing this coach list (22_shared_coaches.sql)
  try{const {data}=await sb.from("team_signoff").select("*").eq("id",1).maybeSingle();SU_SIGN=data||null}catch(e){SU_SIGN=null}
  if(view==="setup")render()}
function suRemember(row){SETUP_ROW=row;try{localStorage.setItem(SETUP_KEY,JSON.stringify(row))}catch(e){}}
function settingUpView(){return `<section class="card empty"><h2>${esc(TEAM.name||"This team")}'s site is being set up</h2><p class="hint">It'll be ready soon. The club will share the link when it's live.</p><p class="hint" style="margin-top:12px">Are you one of the coaches? <button class="mini" id="signIn">Coach sign in</button> to finish setting it up.</p></section>`}
function setupBanner(){return `<section class="card" style="border-left:6px solid var(--gold);margin-bottom:12px"><h2 style="margin-top:0">Finish setting up your team</h2><p class="hint">Only coaches can see the site until you've added your team's details and your ${WELFARE} has signed it off. It takes about 20 minutes.</p><div class="btns" style="margin-top:10px"><button class="btn gold" data-view="setup">Set up your team</button></div></section>`}
function setupView(){
  if(!canWrite)return `<section class="card empty">Sign in as a coach to set up the team.</section>`;
  if(!SU)SU=suFromTeam();if(SU_COACHES===null)suLoad();const f=SU,S=SU_SIGN||{};
  const inp=(k,label,type="text",extra="")=>`<label class="f">${label}<input type="${type}" id="su-${k}" value="${esc(f[k])}"${extra}></label>`;
  const col=(k,label)=>`<label class="f">${label}<input type="color" id="su-${k}" value="${esc(hexRgb(f[k])?f[k]:"#FFFFFF")}"></label>`;
  const sel=(k,label,opts)=>`<label class="f">${label}<select id="su-${k}">${opts.map(([v,t])=>`<option value="${esc(v)}"${String(f[k])===String(v)?" selected":""}>${esc(t)}</option>`).join("")}</select></label>`;
  const logo=(k,label,src)=>`<div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:700;color:var(--muted)">${label}${src?`<img src="${esc(src)}" alt="" style="max-height:72px;max-width:160px;object-fit:contain;align-self:flex-start">`:""}<label class="bup btn ghost" style="align-self:flex-start">${src?"Change":"Upload"}<input type="file" accept="image/*" data-sulogo="${k}" hidden></label></div>`;
  const live=hasSetup()&&SETUP_ROW.ready===true,scores=S.id?S.public_scores:TEAM.publicScores===true&&!youngAge(f.ageGroup,f.sport);
  const fs=SPORTS[f.sport]||SPORTS.football,wo=fs.rugby?"safeguarding officer":"welfare officer",Wo=wo[0].toUpperCase()+wo.slice(1);
  const fx=matches.filter(m=>!m.practice&&m.us==null&&m.date>=new Date().toISOString().slice(0,10)).length;
  const sq=players.filter(p=>p.current).map(p=>p.name);
  const chk=(k,label,on)=>`<label style="display:flex;gap:10px;align-items:flex-start;margin:8px 0;cursor:pointer"><input type="checkbox" id="su-${k}"${on?" checked":""} style="width:20px;height:20px;flex:none;margin-top:1px"><span>${label}</span></label>`;
  const link=(u,t)=>u?`<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`:t;
  return `<div class="stack">
  <section class="card"><h2 style="margin-top:0">Team setup</h2><p class="hint">${live?"Your site is live. Change anything here and save; parents see it straight away.":"Fill this in from top to bottom. Save as you go: nobody but coaches can see the site until step 6 is done."}</p></section>
  <section class="card stack" style="gap:10px"><h3 style="margin:0">1. Your team</h3>
    <div class="grid2">${sel("sport","Sport",[["football","Football"],["rugby-union","Rugby union"],["rugby-league","Rugby league"]])}</div>
    <div class="grid2">${inp("fullName","Club's full name")}${inp("name","Team name, as it appears in scores")}</div>
    <div class="grid2">${sel("ageGroup","Age group",SU_AGES.map(a=>[a,a]))}${sel("players","Players",[["girls","Girls"],["boys","Boys"],["players","Mixed"]])}</div>
    <div class="grid2">${inp("league","League")}${sel("format","Format",(fs.formats||["5v5","7v7","9v9","11v11"]).map(x=>[x,x]))}${inp("halfLength","Half length (minutes)","number",' min="5" max="50"')}</div>
    <div class="grid2">${inp("hashtags","Hashtags for posts (optional)")}${inp("supportName","Who coaches message for help")}</div></section>
  <section class="card stack" style="gap:10px"><h3 style="margin:0">2. Your look</h3>
    <div class="grid2">${logo("crest","Club crest",f.crest)}${col("club","Main club colour")}${col("second","Second colour")}</div>
    <div class="grid2">${col("homeBody","Home shirt")}${col("homeTrim","Home trim")}${col("awayBody","Away shirt")}${col("awayTrim","Away trim")}</div>
    <div class="grid2">${inp("sponsorName","Main sponsor (optional)")}${logo("sponsorLogo","Main sponsor logo",f.sponsorLogo)}</div>
    <div class="grid2">${inp("potmName","Player of the match sponsor (optional)")}${logo("potmLogo","Their logo",f.potmLogo)}</div>
    <div class="btns"><button class="btn gold" id="suSave"${suBusy?" disabled":""}>Save team details</button></div></section>
  <section class="card stack" style="gap:10px"><h3 style="margin:0">3. Your squad</h3>
    <p class="hint">${sq.length?`In the squad: ${sq.map(esc).join(", ")}.`:"Nobody added yet."} First names only: no surnames, ages, birthdays or schools. Two players with the same name? Use a nickname they're happy with.</p>
    <label class="f">Add players, one per line (add a shirt number after the name if you use them, e.g. "Ava 7")<textarea id="su-squad" rows="6" style="font:inherit">${esc(f.squad||"")}</textarea></label>
    <div class="btns"><button class="btn" id="suSquad">Add these players</button><button class="btn ghost" data-view="squad">Edit the squad</button></div></section>
  <section class="card stack" style="gap:10px"><h3 style="margin:0">4. Your fixtures</h3>
    <p class="hint">${fx?`${fx} upcoming fixture${fx>1?"s":""} on the site.`:"No fixtures yet."} Add as many as you have; you can add more any time from <b>Add a match</b>.</p>
    ${SU_FIX.map((r,i)=>`<div class="grid2" data-sufix="${i}"><label class="f">Date<input type="date" data-fx="date" value="${esc(r.date)}"></label><label class="f">Opponent<input type="text" data-fx="opp" value="${esc(r.opp)}"></label><label class="f">Home or away<select data-fx="ha">${[["H","Home"],["A","Away"],["N","Neutral"]].map(([v,t])=>`<option value="${v}"${r.ha===v?" selected":""}>${t}</option>`).join("")}</select></label><label class="f">Kick-off<input type="time" data-fx="ko" value="${esc(r.ko)}"></label><label class="f">Competition<select data-fx="comp">${["League","Cup","Friendly"].map(c=>`<option${r.comp===c?" selected":""}>${c}</option>`).join("")}</select></label></div>`).join("")}
    <div class="btns"><button class="btn ghost" id="suFixAdd">+ Add a fixture row</button><button class="btn ghost" data-ssstart>📊 Import from a spreadsheet</button>${SU_FIX.length?`<button class="btn" id="suFixSave">Save these fixtures</button>`:""}</div></section>
  <section class="card stack" style="gap:10px"><h3 style="margin:0">5. Your coaches</h3>
    <p class="hint">Only these people can sign in and change the site. Anyone you add can sign in straight away with a link sent to their email: send them the coach sign-in link below.${SU_SHARE&&(TEAM.sisterTeams||[]).length?` This list is shared with ${(TEAM.sisterTeams||[]).map(x=>esc(x.name)).join(" and ")}, so adding or removing a coach here does the same there.`:""} Coaches who are also parents sign in here as a coach and can then answer for every ${esc(PL.replace(/s$/,""))}, their own included.</p>
    ${SU_COACHES===null?`<p class="hint">Loading…</p>`:`<div class="stack" style="gap:6px">${SU_COACHES.map(e=>`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>${esc(e)}</span>${me&&e===String(me.email||"").toLowerCase()?`<span class="hint">You</span>`:`<button class="mini" data-sucoachdel="${esc(e)}">Remove</button>`}</div>`).join("")}</div>`}
    <div class="btns"><input type="text" id="su-coach" inputmode="email" placeholder="New coach's email" style="max-width:280px"><button class="btn" id="suCoachAdd">Add coach</button></div>
    <p class="hint" style="margin:0">Coach sign-in link: <b>${esc(location.origin+location.pathname)}?coach</b> <button class="mini" id="suCoachLink">Copy</button></p>
    <p class="hint" style="margin:0">Don't know their email? <button class="mini" id="suInvite">Make an invite link</button> and send it on WhatsApp. It works once, for one coach, for 30 days.</p></section>
  <section class="card stack" style="gap:10px;border-left:6px solid var(--gold)"><h3 style="margin:0">6. ${fs.rugby?"Safeguarding":"Welfare"} sign-off${live?"":" and go live"}</h3>
    <p class="hint">Please go through this with your club ${wo}. How we keep the children safe: first names only; the site is kept out of Google and parents get the link from the club; only the coaches above can change anything; your data sits in its own database in London, kept only for your club; sticker book photos stay on the coach's phone.</p>
    <div class="grid2"><label class="f">${Wo}'s name<input type="text" id="su-wname" value="${esc(S.welfare_name||"")}"></label><label class="f">${Wo}'s email<input type="text" id="su-wemail" inputmode="email" value="${esc(S.welfare_email||"")}"></label></div>
    <p class="hint" style="margin-top:-4px">Kept on file for your club's records only. The site never emails this address: no sign-in emails, alerts, reminders or reports.</p>
    <div><b>Should visitors see scores?</b><p class="hint">${fs.rugby?"Mini rugby is played without leagues, so we suggest hiding scores for Under 7s to Under 12s. Hidden means visitors don't see scores, scorers, try alerts or scores in their calendar.":"The FA's youth rules for Under 7s to Under 11s say scores shouldn't be published. Hidden means visitors don't see scores, scorers, goal alerts or scores in their calendar."} Coaches still see everything.</p>
      <div class="seg" style="margin-top:8px"><button data-suscores="1" aria-pressed="${!!scores}">Show scores</button><button data-suscores="0" aria-pressed="${!scores}">Hide scores</button></div></div>
    ${chk("wok",`Our ${wo} has read how the site handles children's details and is happy for it to go live with the scores choice above.`,S.welfare_agreed)}${fs.rugby?`<p class="hint">England Rugby's photography guidance asks for written consent from parents before a child is named alongside a photo. Only upload player photos for children whose parents have agreed.</p>`:""}
    ${chk("terms",`The club accepts the ${link(TEAM.termsUrl,"terms")}.`,S.terms_agreed)}
    ${chk("dpa",`The club accepts the ${link(TEAM.dpaUrl||"https://touchlinetales.club/dpa/","data processing agreement")}. The club is the data controller.`,S.dpa_agreed)}
    <label class="f">Name and role of the person agreeing for the club (secretary or chair)<input type="text" id="su-by" value="${esc(S.agreed_by||"")}"></label>
    <div class="btns"><button class="btn gold" id="suLive"${suBusy?" disabled":""}>${live?"Save sign-off":"Go live"}</button></div></section></div>`}
let suScores=null;
function suRead(){if(!SU)return;document.querySelectorAll("[id^=su-]").forEach(el=>{const k=el.id.slice(3);if(k in SU)SU[k]=el.value});
  document.querySelectorAll("[data-sufix]").forEach(row=>{const r=SU_FIX[+row.dataset.sufix];row.querySelectorAll("[data-fx]").forEach(el=>r[el.dataset.fx]=el.value)})}
async function suSaveSettings(extra){const f=SU;const settings=Object.assign(suTeam(f),extra||{});
  const row={id:1,settings,ready:hasSetup()?SETUP_ROW.ready:false,updated:new Date().toISOString(),updated_by:(me&&me.email)||""};Object.assign(row,extra&&extra._row||{});delete settings._row;
  const {data,error}=await sb.from("team_settings").upsert(row).select("settings,ready,updated").single();if(error)throw error;suRemember(data);return data}
document.addEventListener("input",e=>{if(view==="setup"&&e.target.closest&&e.target.closest("#main"))suRead()});
document.addEventListener("change",async e=>{const k=e.target.dataset&&e.target.dataset.sulogo;if(view==="setup")suRead();
  if(view==="setup"&&e.target.id==="su-sport"){const fs=SPORTS[SU.sport]||SPORTS.football;SU.format=(fs.formats||["7v7"])[0];suScores=null;render();return}
  if(!k||!e.target.files[0])return;
  try{SU[k]=await shrinkLogo(e.target.files[0],k==="crest"?512:400);render()}catch(er){toast("Couldn't read that picture. Try a PNG or JPG.")}});
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b||view!=="setup"||!canWrite)return;suRead();
  if(b.dataset.suscores!=null){suScores=b.dataset.suscores==="1";document.querySelectorAll("[data-suscores]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));return}
  if(b.id==="suSave"){if(!SU.fullName.trim()||!SU.name.trim()){toast("Add the club's name and the team name first.");return}
    suBusy=true;b.disabled=true;try{await suSaveSettings();location.replace(location.pathname+"?setup")}catch(er){suBusy=false;b.disabled=false;toast("Couldn't save. Check your connection and try again.")}return}
  if(b.id==="suSquad"){const lines=String(SU.squad||"").split(/\n/).map(s=>s.trim()).filter(Boolean),add=[],bad=[];
    for(const l of lines){const m=/^(.+?)(?:\s+#?(\d{1,2}))?$/.exec(l),name=m[1].trim();if(/\s/.test(name)||!/^[\p{L}'’-]+$/u.test(name)){bad.push(l);continue}
      if(!players.some(p=>p.name.toLowerCase()===name.toLowerCase())&&!add.some(p=>p.name.toLowerCase()===name.toLowerCase()))add.push({name:name.charAt(0).toUpperCase()+name.slice(1),num:m[2]?+m[2]:null})}
    if(bad.length){toast(`First names only, one word each. Check: ${bad.join(", ")}`);return}if(!add.length){toast("Type some first names, one per line.");return}
    b.disabled=true;let n=0;for(const p of add){try{await db.collection("players").doc(slug(p.name)).set({name:p.name,num:p.num,current:true});n++}catch(er){}}
    SU.squad="";toast(n===add.length?`${n} player${n>1?"s":""} added.`:`Added ${n} of ${add.length}. Try the rest again.`);render();return}
  if(b.id==="suFixAdd"){const last=SU_FIX[SU_FIX.length-1];SU_FIX.push({date:"",opp:"",ha:"H",ko:last?last.ko:"",comp:"League"});render();return}
  if(b.id==="suFixSave"){const rows=SU_FIX.filter(r=>r.date||r.opp);if(rows.some(r=>!r.date||!r.opp.trim())){toast("Each fixture needs a date and an opponent.");return}
    b.disabled=true;let n=0;for(const r of rows){const id=`${r.date}-${slug(r.opp)}-${Math.random().toString(36).slice(2,6)}`;
      try{await db.collection("matches").doc(id).set({date:r.date,opp:r.opp.trim(),ha:r.ha,venue:"",comp:r.comp,ko:r.ko||"",us:null,them:null,potm:null,played:{},assists:{},postponed:false,tournament_id:null,stage:"",halves:{},keepers:{},gk:null,saves:null,notes:"",apps:true,check:"",updated:new Date().toISOString()});n++}catch(er){}}
    SU_FIX=[];toast(`${n} fixture${n===1?"":"s"} saved.`);render();return}
  if(b.id==="suCoachAdd"){const em=($("#su-coach").value||"").trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){toast("Type the coach's email address.");return}
    // the welfare officer's address is contact info only: adding it as a coach would let sign-in emails go to it, so ask first
    if(SU_SIGN&&em===String(SU_SIGN.welfare_email||"").trim().toLowerCase()&&!confirm(`${em} is your ${(SPORTS[SU.sport]||SP).rugby?"safeguarding":"welfare"} officer's email. Adding it as a coach means they can sign in and get sign-in emails from the site. Add them as a coach anyway?`))return;
    const {error}=await sb.rpc("add_coach",{new_email:em});if(error){toast("Couldn't add that coach. Try again.");return}toast(`${em} can now sign in${SU_SHARE?" (on the shared sites too)":""}.`);$("#su-coach").value="";SU_COACHES=null;suLoad();return}
  if(b.id==="suInvite"){const who=(prompt("Who's it for? (first name, just so you remember)")||"").trim();b.disabled=true;const {data,error}=await sb.rpc("make_coach_invite",{p_note:who});b.disabled=false;
    if(error||!data){toast("Couldn't make an invite link just now. Try again.");return}const u=location.origin+location.pathname+"?invite="+data;
    copyOut(`${who?`Hi ${who}, h`:"H"}ere's your link to be a coach on our ${TEAM.name||""} ${TEAM.ageGroup||""} site. Open it and type your email, then use the code we email you: ${u}`,"Invite copied. Paste it into WhatsApp. It works once, for 30 days.");return}
  if(b.id==="suCoachLink"){const u=location.origin+location.pathname+"?coach";try{await navigator.clipboard.writeText(u);toast("Link copied.")}catch(e){prompt("Copy this link:",u)}return}
  if(b.dataset.sucoachdel){const em=b.dataset.sucoachdel;if(!confirm(`Remove ${em}? They won't be able to sign in any more.`))return;
    const {error}=await sb.rpc("remove_coach",{old_email:em});if(error){toast("Couldn't remove that coach.");return}toast(`${em} removed.`);SU_COACHES=null;suLoad();return}
  if(b.id==="suLive"){const S=SU_SIGN||{},scores=suScores!=null?suScores:(S.id?S.public_scores:TEAM.publicScores===true&&!youngAge(SU.ageGroup,SU.sport));
    const wn=$("#su-wname").value.trim(),we=$("#su-wemail").value.trim(),by=$("#su-by").value.trim(),ok=k=>$("#su-"+k).checked;
    if(!SU.fullName.trim()||!SU.name.trim()){toast("Fill in step 1 first.");return}
    if(!wn||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(we)){toast(`Add the ${(SPORTS[SU.sport]||SP).rugby?"safeguarding":"welfare"} officer's name and email.`);return}
    if(!ok("wok")||!ok("terms")||!ok("dpa")){toast("All three boxes need ticking before the site can go live.");return}
    if(!by){toast("Add the name and role of the person agreeing for the club.");return}
    suBusy=true;b.disabled=true;
    try{const {error}=await sb.from("team_signoff").upsert({id:1,welfare_name:wn,welfare_email:we.toLowerCase(),public_scores:scores,welfare_agreed:true,terms_agreed:true,dpa_agreed:true,agreed_by:by,coach_email:String(me.email||"").toLowerCase(),agreed_at:new Date().toISOString()});if(error)throw error;
      await suSaveSettings({publicScores:scores,_row:{ready:true}});location.replace(location.pathname+"?setup")}
    catch(er){suBusy=false;b.disabled=false;toast("Couldn't save the sign-off. Check your connection and try again.")}return}
});
// pick up a coach's changes made on another phone: if the database copy is newer than this phone's, reload once
// On a phone's first visit (nothing kept yet) the results wait for this answer instead, so visitors never glimpse a site that's still being set up.
async function suRefresh(){if(!sb)return;const first=window.SETUP_WAIT,done=()=>{if(first){window.SETUP_WAIT=false;render()}};
  const {data,error}=await sb.from("team_settings").select("settings,ready,updated").eq("id",1).maybeSingle();
  if(error){if(first&&(error.code==="PGRST205"||/does not exist|schema cache/i.test(error.message||"")))suRemember({none:true});done();return}// no table: an older database
  const row=data||{none:true},old=SETUP_ROW||{};if(first&&row.none){suRemember(row);done();return}
  if(!first&&row.updated===old.updated&&row.ready===old.ready&&!!row.none===!!old.none)return;
  suRemember(row);let seen="";try{seen=sessionStorage.getItem(SETUP_KEY)||""}catch(e){}
  if(seen!==String(row.updated)){try{sessionStorage.setItem(SETUP_KEY,String(row.updated))}catch(e){}location.reload();return}done()}

// ---------- the match form ----------
let F=null;
// the score the form adds up to: goals in football, points from tries and kicks in rugby
function formSum(){return RUGBY?[...new Set([...Object.keys(F.played),...Object.keys(F.kicks||{})])].reduce((a,n)=>a+ptsIn(F,n),0):Object.values(F.played).reduce((a,b)=>a+(+b||0),0)}
function blankForm(){return {id:null,date:new Date().toISOString().slice(0,10),opp:"",ha:"H",venue:"",comp:"League",ko:"",us:"",them:"",potm:"",played:{},assists:{},halves:{},keepers:{},gk:"",saves:"",notes:"",check:"",apps:true,postponed:false,tournament_id:null,stage:""}}
function formView(){
  if(!F)F=blankForm();if(RUGBY)F.kicks=F.kicks||{};
  const opps=[...new Set(matches.map(m=>m.opp).filter(Boolean))].sort(), venues=[...new Set(matches.map(m=>m.venue).filter(Boolean))].sort();
  const fs=F.date?seasonOf(F.date):season;const seasonNames=new Set(matches.filter(m=>seasonOf(m.date)===fs).flatMap(m=>Object.keys(played(m))));const roster=players.filter(p=>inGames(p)||p.name in F.played||(fs!==todaySeason()&&seasonNames.has(p.name))).sort((a,b)=>(+a.num||99)-(+b.num||99));
  const goalSum=formSum();
  const mism=F.us!==""&&F.us!=null&&+F.us!==goalSum;
  const playedNames=Object.keys(F.played);
  return `<form id="mform" class="stack" novalidate>
  <h2>${F.id?"Edit match":"Add a match"}</h2>
  ${F.check?`<div class="note"><b>To check:</b> ${esc(F.check)}<br><span class="hint">Saving this match marks it as checked and removes the Check tag.</span></div>`:""}
  <section class="card stack" style="gap:12px"><h3>The match</h3>
    <div class="grid2">
      <label class="f" style="grid-column:1/-1">Opponent<input type="text" id="f-opp" list="${F.comp==="Tournament"&&tTeams(tournaments.find(y=>y.id===F.tournament_id)).length?"tteams":"opps"}" value="${esc(F.opp)}" required></label>
      <label class="f">Date<input type="date" id="f-date" value="${esc(F.date)}" required></label>
      <label class="f">Kick-off<input type="time" id="f-ko" value="${esc(F.ko)}"></label>
      <label class="f">Venue<input type="text" id="f-venue" list="venues" value="${esc(F.venue)}"></label>
      <label class="f">Meet / arrive by<input type="time" id="f-meet" value="${esc(MD(F).meet||"")}"></label>
      <label class="f">Pitch<input type="text" id="f-pitch" value="${esc(MD(F).pitch||"")}" placeholder="e.g. 3" maxlength="20"></label>
      <label class="f">Kit<select id="f-kit"><option value="">Not set</option>${Object.entries(TKITS()).map(([k,x])=>`<option value="${esc(k)}"${MD(F).kit===k?" selected":""}>${esc(x.label||k)}</option>`).join("")}<option value="Training kit"${MD(F).kit==="Training kit"?" selected":""}>Training kit</option></select></label>
      <label class="f" style="grid-column:1/-1">Last-minute changes for parents<input type="text" id="f-notice" value="${esc(MD(F).notice||"")}" maxlength="200" placeholder="e.g. Now on pitch 4. Bring a warm top."></label>
      <label class="f">Venue postcode<input type="text" id="f-pc" value="${esc(MD(F).postcode||"")}" placeholder="for directions and weather" maxlength="10" autocapitalize="characters"></label>
      <label class="f">Competition<select id="f-comp">${["League","Cup","Friendly","Tournament"].map(c=>`<option${c===F.comp?" selected":""}>${c}</option>`).join("")}</select></label>
    </div>
    ${F.comp==="Tournament"?`<div class="grid2"><label class="f">Which tournament<select id="f-tid"><option value="">Choose…</option>${tournaments.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(t=>`<option value="${esc(t.id)}"${t.id===F.tournament_id?" selected":""}>${esc(t.name)} (${esc(tRange(t,true))})</option>`).join("")}</select></label>
      <label class="f">Stage<select id="f-stage">${STAGES.map(x=>`<option${x===(F.stage||"Group stage")?" selected":""}>${x}</option>`).join("")}</select></label></div>
      ${(x=>x&&tDays(x).length>1?`<div><div class="hint" style="margin-bottom:6px">Which day was this game?</div><div class="mg">${tDays(x).map((d,i)=>`<button type="button" class="mini" data-tday="${d}" aria-pressed="${F.date===d}"${F.date===d?' style="border-color:var(--club)"':""}>${F.date===d?"✓ ":""}Day ${i+1} · ${dayLabel(d)}</button>`).join("")}</div></div>`:"")(tournaments.find(y=>y.id===F.tournament_id))}
      <p class="hint">New tournament? Create it first with <b>+ Add a tournament</b>.</p>`:""}
    <datalist id="tteams">${tTeams(tournaments.find(y=>y.id===F.tournament_id)).filter(x=>!isUs(x.name)).map(x=>`<option value="${esc(x.name)}">`).join("")}</datalist>
    <datalist id="opps">${opps.map(o=>`<option value="${esc(o)}">`).join("")}</datalist>
    <datalist id="venues">${venues.map(o=>`<option value="${esc(o)}">`).join("")}</datalist>
    <label class="f" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="f-pp"${F.postponed?" checked":""} style="width:20px;height:20px"> Postponed (new date to be confirmed)</label>
    <div class="seg" role="group" aria-label="Home or away"><button type="button" data-ha="H" aria-pressed="${F.ha==="H"}">Home</button><button type="button" data-ha="A" aria-pressed="${F.ha==="A"}">Away</button><button type="button" data-ha="N" aria-pressed="${F.ha==="N"}">Neutral</button></div>
  </section>
  <section class="card stack" style="gap:12px"><h3>Who played${NOSC?"":RUGBY?" and scored":", scored and assisted"}</h3>
    <p class="hint">${NOSC?"Tick everyone who played. This team doesn't record who scored, so just put the final score in below.":RUGBY?`Tick everyone who played, then tap + for each try (🏉)${KINDS.length?` and each kick they landed (${KINDS.map(t=>KICK[t][0].toLowerCase()+"s").join(", ")})`:""}.`:"Tick everyone who played, then tap + for each goal (⚽) and each assist (🅰️). Tap 🧤 for whoever went in goal (more than one is fine), then tick Clean sheet for each keeper who didn't concede."}</p>
    <div class="pp">${roster.map(p=>{const on=p.name in F.played;const g=F.played[p.name]||0;return `<div class="pr${on?" on":""}">
      <label for="pl-${esc(p.id)}"><input type="checkbox" id="pl-${esc(p.id)}" data-play="${esc(p.name)}"${on?" checked":""}><span class="n">${esc(p.num??"")}</span><span>${esc(p.name)}</span></label>
      ${NOSC?"":`<div class="step"><span class="ball" aria-hidden="true">${SP.ball}</span><button type="button" data-goal="-1" data-n="${esc(p.name)}" aria-label="One less ${SP.goal} for ${esc(p.name)}"${g?"":" disabled"}>−</button><output>${g}</output><button type="button" data-goal="1" data-n="${esc(p.name)}" aria-label="One more ${SP.goal} for ${esc(p.name)}">+</button></div>`}
      ${RUGBY&&!NOSC?KINDS.map(t=>{const k=(F.kicks[p.name]||{})[t]||0;return `<div class="step"><span class="ball" aria-hidden="true" title="${KICK[t][0]}s">🎯<small>${KICK[t][1]}</small></span><button type="button" data-kick="${t}" data-d="-1" data-n="${esc(p.name)}" aria-label="One less ${KICK[t][0].toLowerCase()} for ${esc(p.name)}"${k?"":" disabled"}>−</button><output>${k}</output><button type="button" data-kick="${t}" data-d="1" data-n="${esc(p.name)}" aria-label="One more ${KICK[t][0].toLowerCase()} for ${esc(p.name)}">+</button></div>`}).join(""):""}
      ${SP.assists?`<div class="step"><span class="ball" aria-hidden="true">🅰️</span><button type="button" data-assist="-1" data-n="${esc(p.name)}" aria-label="One less assist for ${esc(p.name)}"${(F.assists[p.name]||0)?"":" disabled"}>−</button><output>${F.assists[p.name]||0}</output><button type="button" data-assist="1" data-n="${esc(p.name)}" aria-label="One more assist for ${esc(p.name)}">+</button></div>`:""}
      <div class="step"><span class="ball" aria-hidden="true" title="Halves played">⏱</span><button type="button" data-qtr="-1" data-n="${esc(p.name)}" aria-label="One less half for ${esc(p.name)}"${(F.halves[p.name]||0)?"":" disabled"}>−</button><output>${F.halves[p.name]||0}</output><button type="button" data-qtr="1" data-n="${esc(p.name)}" aria-label="One more half for ${esc(p.name)}"${(F.halves[p.name]||0)>=hMax()?" disabled":""}>+</button></div>
      ${SP.keeper?`<div class="kps"><button type="button" class="kp" data-kp="${esc(p.name)}" aria-pressed="${p.name in F.keepers}">🧤 In goal</button>${p.name in F.keepers?`<button type="button" class="kp cs" data-kcs="${esc(p.name)}" aria-pressed="${!!+F.keepers[p.name]}">Clean sheet</button>`:""}</div>`:""}</div>`}).join("")}</div>
    <p class="hint">${hMax()===1?"⏱ = played in the game, 0 or 1 (no half time in this one; optional, for fair playing time).":"⏱ = halves played, 0 to 2 (optional, for fair playing time)."}</p>
  </section>
  <section class="card stack" style="gap:12px"><h3>Final score</h3>
    <div class="score"><label class="f">${esc(TEAM.name)}<input type="number" min="0" id="f-us" value="${esc(F.us)}" placeholder="${NOSC?"":goalSum}"></label><span>–</span><label class="f">${esc(F.opp||"Them")}<input type="number" min="0" id="f-them" value="${esc(F.them)}"></label></div>
    ${mism&&!NOSC?`<p class="hint" style="color:var(--warnInk)">${RUGBY?`The tries and kicks add up to ${goalSum} points. Fine if there was a penalty try; add it in the notes.`:`The scorers add up to ${goalSum}. Fine if there was an own goal; add it in the notes.`}</p>`:""}
    <label class="f"${F.comp==="Tournament"?" hidden":""}>${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}<select id="f-potm"><option value="">Not chosen yet</option>${(playedNames.length?playedNames:roster.map(p=>p.name)).map(n=>`<option${n===F.potm?" selected":""}>${esc(n)}</option>`).join("")}</select></label>${F.comp!=="Tournament"?potmNudge(playedNames):""}
    ${SP.keeper?`<div class="grid2"><label class="f">Keeper saves (optional)<input type="number" min="0" id="f-saves" value="${esc(F.saves??"")}"></label></div>`:""}
    <label class="f">Notes<textarea id="f-notes">${esc(F.notes)}</textarea></label>
  </section>
  <div class="btns"><button class="btn gold" type="submit" id="saveM">${F.id?"Save changes":"Save match"}</button><button type="button" class="btn ghost" data-cancel>Cancel</button>
   ${F.id?`<button type="button" class="btn danger" id="delM" style="margin-left:auto">Delete match</button>`:""}</div>
  </form>`;
}
function readForm(){const v=id=>$("#"+id)?.value??"";F.opp=v("f-opp").trim();F.date=v("f-date");F.ko=v("f-ko");F.venue=v("f-venue").trim();F.comp=v("f-comp");
  F.us=v("f-us")===""?"":+v("f-us");F.them=v("f-them")===""?"":+v("f-them");F.potm=v("f-potm");F.notes=v("f-notes");F.saves=v("f-saves")===""?"":+v("f-saves");if($("#f-pp"))F.postponed=$("#f-pp").checked;
  if($("#f-meet")){const md={meet:v("f-meet"),pitch:v("f-pitch").trim(),kit:v("f-kit"),postcode:v("f-pc").trim().toUpperCase(),notice:v("f-notice").trim()};Object.keys(md).forEach(k=>{if(!md[k])delete md[k]});F.matchday=md}
  if($("#f-tid")){F.tournament_id=$("#f-tid").value||null;F.stage=$("#f-stage").value}else if(F.comp!=="Tournament"){F.tournament_id=null;F.stage=""}}
async function saveMatch(){
  readForm();
  if(!F.date||!F.opp){toast("Add the date and opponent first.");return}
  if(F.comp==="Tournament"&&!F.tournament_id){toast("Pick which tournament this game was in.");return}
  if(F.comp==="Tournament"&&(x=>x&&tDays(x).length>1&&!tDays(x).includes(F.date))(tournaments.find(y=>y.id===F.tournament_id))){toast("Pick which day of the tournament this game was on.");return}
  if(F.comp==="Tournament")F.potm="";
  const goalSum=formSum();
  const body={date:F.date,opp:F.opp,ha:F.ha,venue:F.venue,comp:F.comp,ko:F.ko,us:F.us===""?(Object.keys(F.played).length&&F.them!==""?goalSum:null):F.us,them:F.them===""?null:F.them,
    potm:F.potm||null,played:F.played,assists:F.assists||{},postponed:!!F.postponed&&F.us===""&&F.them==="",tournament_id:F.tournament_id||null,stage:F.stage||"",halves:F.halves||{},keepers:F.keepers||{},gk:Object.keys(F.keepers||{})[0]||null,saves:F.saves===""||F.saves==null?null:+F.saves,notes:F.notes,apps:F.apps!==false||Object.values(F.played).some(g=>!(+g>0)),check:"",updated:new Date().toISOString()};
  if(F.matchday&&(Object.keys(F.matchday).length||(matches.find(x=>x.id===F.id)||{}).matchday))body.matchday=F.matchday;
  if(!F.id&&body.tournament_id&&(sq=>sq.length)(tSquad(tournaments.find(t=>t.id===body.tournament_id))))body.squad=tSquad(tournaments.find(t=>t.id===body.tournament_id));
  if(RUGBY)body.kicks=Object.fromEntries(Object.entries(F.kicks||{}).filter(([n,k])=>n in F.played&&kickText(k)));
  const id=F.id||`${F.date}-${slug(F.opp)}-${Math.random().toString(36).slice(2,6)}`;
  $("#saveM").disabled=true;
  const was=F.id?matches.find(x=>x.id===F.id)||{}:{},tellPP=!!F.id&&!!body.postponed!==!!was.postponed&&body.date>=new Date().toISOString().slice(0,10);// the function alerts on postponed, and resets when it's back on
  // a newly chosen player of the match for a game just played is sent to parents' phones (the function skips older games)
  const tellFx=!!F.id&&!!was.id&&body.us==null&&body.them==null&&!body.postponed&&body.stage!=="placeholder"&&fxSig(was)!==fxSig(body)&&(body.date>=todayLocal()||was.date>=todayLocal()),wasSig=fxSig(was);
  const prevPotm=F.id?(matches.find(x=>x.id===F.id)||{}).potm||null:null,tellPotm=!!body.potm&&body.potm!==prevPotm&&body.us!=null&&body.comp!=="Tournament";
  let qd=false;try{try{qd=(await db.collection("matches").doc(id).set(body))==="queued"}catch(er){if(!("matchday" in body))throw er;delete body.matchday;await db.collection("matches").doc(id).set(body);toast("Match saved, but not the meet time, pitch or kit: the database needs its October update.");await new Promise(r=>setTimeout(r,2500))}// older database without matches.matchday
    toast(qd?"Saved on this phone. It'll send when you have signal.":"Match saved.");
    if(tellPP)alSend({postponed:id}).then(r=>{if(body.postponed&&r!=null&&r>=0)toast("Match saved. Parents with alerts on have been told it's postponed.")});
    if(tellFx)fxTell(id,wasSig);
    if(tellPotm)alSend({potm:id}).then(r=>{if(r!=null&&r>=0)toast(`Match saved. ${POTM.charAt(0).toUpperCase()+POTM.slice(1)} sent to parents' phones.`)});season=seasonOf(F.date);F=null;editing=null;setView(isFixture(body)?"fixtures":"results")}
  catch(e){$("#saveM").disabled=false;toast(e&&e.code==="quota_exceeded"?"The results store is full.":"Couldn't save. Check your connection and try again.");if(e&&e.code==="invalid_argument"){canWrite=false;render()}}
}

// ---------- sortable stats tables: tap a column heading to sort, tap again to flip ----------
function cellVal(td){const t=(td?td.textContent:"").trim();if(t===""||t==="–"||t==="-")return null;const n=parseFloat(t.replace(/^[^\d.-]+/,""));return isNaN(n)?t.toLowerCase():n}
document.addEventListener("click",e=>{const th=e.target.closest("table.lb thead th");if(!th)return;const tr=th.parentElement,tb=th.closest("table").tBodies[0];if(!tb)return;
  const i=[...tr.children].indexOf(th);const rows=[...tb.rows];const cv=(r)=>i===0&&r.dataset.player?r.dataset.player.toLowerCase():i===0&&r.dataset.opp?r.dataset.opp.toLowerCase():cellVal(r.cells[i]);const num=rows.some(r=>typeof cv(r)==="number");
  const dir=th.dataset.sort==="desc"?"asc":th.dataset.sort==="asc"?"desc":(num?"desc":"asc");tr.querySelectorAll("th").forEach(x=>delete x.dataset.sort);th.dataset.sort=dir;
  rows.sort((a,b)=>{const x=cv(a),y=cv(b);if(x===y)return 0;if(x===null)return 1;if(y===null)return -1;const c=typeof x==="number"&&typeof y==="number"?x-y:String(x).localeCompare(String(y));return dir==="asc"?c:-c}).forEach(r=>tb.appendChild(r))});
// ---------- Quick match report, the "match report machine" (27 Dec 2026) ----------
// A coach puts in the score, who scored and a few notes. The site saves the result (so Results, the stats, medals and the
// team page update straight away), writes a child-safe report (AI through the preview function, or a plain draft),
// checks it, then makes the result picture to share. Nothing is public until the coach saves each step.
// Child-safe: first names only, nobody picked out for a mistake, no personal details, and for under-7s to under-11s
// (FA youth rules, faHide) no score, result or scorers in the report or on the picture. The score is still saved.
let QR=null,QR_BUSY=false;
const QR_NOTES=["Great teamwork","Never gave up","Lovely passing","Brave in goal","Strong in defence","Played in the cold and rain","Lots of smiles","Someone's first game"];
const qrOk=m=>!!m&&!m.practice&&!m.tournament_id&&m.comp!=="Tournament"&&m.stage!=="placeholder"&&!!m.date&&m.date<=todayLocal();
// games from the last three weeks still waiting for a result or a report, newest first
function qrGames(){const from=new Date(Date.now()-21*864e5).toLocaleDateString("en-CA");
  return sortMatches(matches.filter(m=>qrOk(m)&&!m.hidden&&!m.postponed&&m.date>=from&&!(result(m)&&m.report&&m.report.trim()))).reverse()}
function qrStart(id){const m=matches.find(x=>x.id===id);if(!qrOk(m))return false;
  const roster=players.filter(inGames).map(p=>p.name),had=Object.keys(played(m));
  const who=had.length?had:(m.squad||[]).filter(n=>players.some(p=>p.name===n)).length?(m.squad||[]).filter(n=>players.some(p=>p.name===n)):roster;
  QR={id,step:1,us:m.us??"",them:m.them??"",usAuto:m.us==null,played:Object.fromEntries(who.map(n=>[n,+played(m)[n]||0])),assists:Object.assign({},assistsOf(m)),
    potm:m.potm||"",notes:"",text:"",safe:faHide(m),showWho:!had.length&&!(m.squad||[]).length,firstPotm:m.potm||null};
  return true}
const qrSum=()=>Object.values(QR.played).reduce((a,b)=>a+(+b||0),0);
const qrM=()=>QR&&matches.find(x=>x.id===QR.id);
function qrHead(m){return `${m.ha==="A"?"Away at":m.ha==="H"?"Home to":"v"} ${esc(m.opp||"Opponent")} · ${esc(longDate(m.date))}`}
function qrView(){
  if(!canWrite)return `<div class="card empty">This page is for coaches. <button class="mini" data-view="login">Coach sign in</button></div>`;
  const back=`<div class="btns"><button class="mini" data-view="home">← Home</button></div>`;
  if(QR&&!qrM())QR=null;
  if(!QR){const g=qrGames();
    return `<div class="stack">${back}<section class="card stack"><h2 style="margin:0">⚡ Quick match report</h2><p class="hint" style="margin:0">Put in the score, who scored and a few notes. The site saves the result, writes a report the parents can read and makes a picture to share. About a minute.</p></section>
    ${g.length?`<section class="card stack"><h3 style="margin:0">Which game?</h3>${g.map(m=>`<button class="qr-game" data-qrep="${esc(m.id)}"><b>${qrHead(m)}</b><span>${isLive(m)?"Being played now":result(m)?"Result in, no report yet":"Waiting for the result"}${m.comp?` · ${esc(compName(m.comp))}`:""}</span></button>`).join("")}</section>`
      :`<div class="card empty">No games from the last three weeks are waiting for a result or a report.${crCan("new")?` <button class="mini" data-view="new">➕ Add a match</button>`:""}</div>`}
    <p class="hint">Tournament games get one report for the whole day: open the tournament and tap <b>Write tournament report</b>.</p></div>`}
  const m=qrM(),steps=["The result","The report","Share"].map((s,i)=>`<span class="${QR.step===i+1?"on":QR.step>i+1?"done":""}">${QR.step>i+1?"✓":i+1} ${s}</span>`).join("");
  const top=`${back}<section class="card stack"><h2 style="margin:0">⚡ Quick match report</h2><p class="hint" style="margin:0">${qrHead(m)}</p><div class="qr-steps">${steps}</div></section>`;
  if(QR.step===1)return `<div class="stack">${top}${qrStep1(m)}</div>`;
  if(QR.step===2)return `<div class="stack">${top}${qrStep2(m)}</div>`;
  return `<div class="stack">${top}${qrStep3(m)}</div>`}
function qrStep1(m){const names=Object.keys(QR.played),all=[...new Set([...players.filter(inGames).map(p=>p.name),...names])];
  const step=(k,v)=>`<div class="qr-num"><button type="button" data-qrsc="${k}|-1" aria-label="One less"${v===""||+v<=0?" disabled":""}>−</button><output>${v===""?"–":v}</output><button type="button" data-qrsc="${k}|1" aria-label="One more">+</button></div>`;
  const sum=qrSum(),mism=!NOSC&&QR.us!==""&&+QR.us!==sum&&sum>0;
  return `<section class="card stack"><h3 style="margin:0">Final score</h3>
    <div class="qr-score"><div><span>${esc(TEAM.name)}</span>${step("us",QR.us)}</div><b>–</b><div><span>${esc(m.opp||"Them")}</span>${step("them",QR.them)}</div></div>
    ${QR.safe?`<p class="hint" style="margin:0">🛡️ Under-11s and younger: the score is saved for the coaches, but the report and the picture leave out the score, the result and who scored (FA youth rules).</p>`:""}</section>
  <section class="card stack"><div class="row" style="justify-content:space-between;gap:8px"><h3 style="margin:0">Who played (${names.length})</h3><button class="mini" id="qrWho">${QR.showWho?"Done":"Change"}</button></div>
    ${QR.showWho?`<div class="qr-chips">${all.map(n=>`<button type="button" class="qr-chip" data-qrpl="${esc(n)}" aria-pressed="${n in QR.played}">${n in QR.played?"✓ ":""}${esc(n)}</button>`).join("")}</div>`
      :`<p class="hint" style="margin:0">${names.length?esc(names.join(", ")):"Nobody ticked yet. Tap Change."}</p>`}</section>
  ${NOSC?"":`<section class="card stack"><h3 style="margin:0">${RUGBY?"Who scored a try":"Who scored"}</h3><p class="hint" style="margin:0">Tap a name once for each ${SP.goal}. Tap − to take one off.</p>
    <div class="qr-chips">${names.map(n=>{const g=+QR.played[n]||0;return `<span class="qr-sc${g?" on":""}"><button type="button" data-qrg="${esc(n)}">${esc(n)}${g?` <b>${SP.ball}${g>1?" "+g:""}</b>`:""}</button>${g?`<button type="button" class="qr-minus" data-qrgm="${esc(n)}" aria-label="One less ${SP.goal} for ${esc(n)}">−</button>`:""}</span>`}).join("")||`<span class="hint">Tick who played first.</span>`}</div>
    ${mism?`<p class="hint" style="margin:0;color:var(--warnInk)">The scorers add up to ${sum}. Fine if there was an own goal${RUGBY?" or a kick":""}.</p>`:""}</section>`}
  <section class="card stack"><label class="f">${esc(POTM.charAt(0).toUpperCase()+POTM.slice(1))}<select id="qrPotm"><option value="">Not chosen</option>${names.map(n=>`<option${n===QR.potm?" selected":""}>${esc(n)}</option>`).join("")}</select></label>
    <label class="f">A few notes for the report (optional)<textarea id="qrNotes" rows="4" maxlength="600" placeholder="e.g. lovely passing in the second half, Ava's first game in goal, everyone kept going in the rain">${esc(QR.notes)}</textarea></label>
    <div class="qr-chips">${QR_NOTES.map(t=>`<button type="button" class="qr-chip sm" data-qrn="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div>
    <p class="hint" style="margin:0">First names only. The report praises effort and teamwork and never picks a child out for a mistake.</p></section>
  <div class="btns"><button class="btn gold" id="qrGo"${QR_BUSY?" disabled":""}>${QR_BUSY?"Writing your report…":"✨ Save the result and write the report"}</button><button class="btn ghost" data-view="qrep">Cancel</button></div>`}
function qrStep2(){const c=qrChecks(QR.text);
  return `<section class="card stack"><h3 style="margin:0">Your report</h3><p class="hint" style="margin:0">The result is saved. Read the report and change anything you like. Parents see it once you save it.</p>
    <textarea id="qrText" rows="14">${esc(QR.text)}</textarea><div id="qrChecks">${qrChecksHtml(c)}</div>
    <div class="btns"><button class="btn gold" id="qrSave"${QR_BUSY?" disabled":""}>Save the report</button><button class="btn ghost" id="qrAgain"${QR_BUSY?" disabled":""}>${QR_BUSY?"Writing…":"✨ Write it again"}</button><button class="btn ghost" id="qrBack">← Back to the result</button></div></section>`}
function qrStep3(m){
  return `<section class="card stack"><h3 style="margin:0">✅ It's on the team site</h3><p style="margin:0">The result, the stats and the report are live${m.potm?`, and ${esc(m.potm)} is ${esc(POTM)}`:""}.</p>
    <div class="btns"><button class="btn gold" id="qrShare">📤 Share the report</button><button class="btn ghost" data-md="${esc(m.id)}">See the match page</button></div></section>
  <section class="card stack"><h3 style="margin:0">🎨 Picture for Facebook and WhatsApp</h3><div class="qr-pic" id="qrPic"><span class="hint">Making the picture…</span></div>
    <label class="row" style="cursor:pointer;gap:8px;justify-content:flex-start"><input type="checkbox" id="qrSafe"${QR.safe?" checked":""} style="width:20px;height:20px">Leave out the score and scorers${faHide(m)?" (FA youth rules for this age group)":""}</label>
    <div class="btns"><label class="btn ghost bup">📷 Add a team photo<input type="file" accept="image/*" id="qrPhoto" hidden></label><button class="btn gold" id="qrPicSave">Save the picture</button><button class="btn ghost" id="qrCap">Copy the caption</button></div>
    <p class="hint" style="margin:0">Only use photos the club has parents' consent for. <button class="mini" id="qrPicEdit">More options in Graphics</button></p></section>
  <div class="btns"><button class="btn ghost" data-view="qrep">⚡ Another game</button><button class="btn ghost" data-view="home">Done</button></div>`}
// the safety check on the report text: advice for the coach, who can still save
const QR_NEG=/\b(poor(ly)?|terrible|awful|useless|rubbish|lazy|sloppy|careless|clumsy|blame[ds]?|fault|mistakes?|let (us|the team|everyone) down|should have|cost us|disappointing|gave away|own goal)\b/gi;
const QR_PERSONAL=/\b(school|primary|years? old|aged \d+|address|street|postcode)\b|@\S+|\b0\d{3,4}\s?\d{3}\s?\d{3,4}\b/gi;
const QR_SCORE=/\b\d{1,2}\s?[-–:]\s?\d{1,2}\b|\b(won|wins?|winning|beat|lost|losing|defeat(ed)?|draw|drew|scored|scorers?|goals?|hat-?tricks?|clean sheets?|assist(ed|s)?|tries|try scorers?)\b/gi;
function qrChecks(t){t=String(t||"");const found=re=>[...new Set((t.match(re)||[]).map(x=>x.trim().toLowerCase()))];
  const sq=players.map(p=>p.name),sur=[];
  sq.forEach(n=>{const re=new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}\\s+([A-Z][a-z'’-]{2,})`,"g");let x;while((x=re.exec(t))){if(!sq.includes(x[1])&&!/^(And|But|Or|Then|What|Well|We|Our|The)$/.test(x[1]))sur.push(n+" "+x[1])}});
  const out=[{ok:!sur.length,t:"First names only",d:sur.length?`Looks like a surname: ${[...new Set(sur)].join(", ")}`:""},
    {ok:!found(QR_NEG).length,t:"Kind about every child",d:found(QR_NEG).length?`Check: ${found(QR_NEG).join(", ")}`:""},
    {ok:!found(QR_PERSONAL).length,t:"No personal details",d:found(QR_PERSONAL).length?`Check: ${found(QR_PERSONAL).join(", ")}`:""}];
  if(QR&&QR.safe){const s=found(QR_SCORE),noIn=s.filter(x=>!/^goals?$/.test(x)||/\bgoals?\b/i.test(t.replace(/\b(in|between the|goal ?kick|the) goals?\b/gi,"")));
    out.push({ok:!noIn.length,t:"No score, result or scorers (FA youth rules)",d:noIn.length?`Check: ${noIn.join(", ")}`:""})}
  return out}
function qrChecksHtml(c){return `<div class="qr-checks">${c.map(x=>`<div class="${x.ok?"ok":"warn"}">${x.ok?"✅":"⚠️"} <b>${esc(x.t)}</b>${x.d?`<span>${esc(x.d)}</span>`:""}</div>`).join("")}</div>`}
// the coach's notes go to the report writer as they are; the plain draft adds them as a paragraph
function qrNotesLine(){const n=String(QR.notes||"").trim().replace(/\s+/g," ");return n?`📝 From the coaches: ${n.replace(/[.!]?$/,".")}`:""}
async function qrWrite(m){let txt=null,why="";
  try{const {data,error}=await sb.functions.invoke("preview",{body:fnBody({match:m.id,kind:"report",notes:String(QR.notes||"").slice(0,600),childSafe:true,
    team:Object.assign({name:TEAM.name,ageGroup:TEAM.ageGroup,publicScores:TEAM.publicScores===false||QR.safe?false:TEAM.publicScores},NOSC?{noScorers:true}:{},RUGBY?{sport:SP.key}:{})})});
    if(!error&&data&&data.text)txt=data.text;else why=(data&&data.error)||""}catch(e){}
  if(!txt){const d=draftReport(m).split("\n\n"),nl=qrNotesLine();if(nl)d.splice(Math.max(1,d.length-1),0,nl);txt=d.join("\n\n");
    toast(why==="no_key"?"AI reports aren't switched on yet, so here's a simple report from the result and your notes.":"Couldn't reach the report writer, so here's a simple report from the result and your notes.")}
  return txt}
function qrRead(){const p=$("#qrPotm"),n=$("#qrNotes"),t=$("#qrText");if(p)QR.potm=p.value;if(n)QR.notes=n.value;if(t)QR.text=t.value}
const qrRaw=id=>RAW.find(x=>x.id===id);
async function qrSaveResult(){const m=qrM();if(!m)return;qrRead();
  if(QR.us===""||QR.them===""){toast("Put in both scores first (0 is fine).");return}
  if(!Object.keys(QR.played).length){toast("Tick who played first.");return}
  const pl=QR.played,body={us:+QR.us,them:+QR.them,played:pl,assists:Object.fromEntries(Object.entries(QR.assists||{}).filter(([n,a])=>n in pl&&+a>0)),potm:QR.potm||null,postponed:false,check:"",updated:new Date().toISOString()};
  QR_BUSY=true;render();
  try{await db.collection("matches").doc(m.id).update(body)}catch(e){QR_BUSY=false;render();toast("Couldn't save the result. Check your connection and try again.");return}
  Object.assign(m,body);const r=qrRaw(m.id);if(r)Object.assign(r,body);
  if(body.potm&&body.potm!==QR.firstPotm){QR.firstPotm=body.potm;alSend({potm:m.id}).then(x=>{if(x!=null&&x>=0)toast(`${POTM.charAt(0).toUpperCase()+POTM.slice(1)} sent to parents' phones.`)})}
  toast("Result saved. Writing your report…");
  QR.text=await qrWrite(m);QR_BUSY=false;QR.step=2;render();window.scrollTo({top:0})}
async function qrSaveReport(){const m=qrM();if(!m)return;qrRead();const txt=QR.text.trim();if(!txt){toast("The report is empty.");return}
  const bad=qrChecks(txt).filter(x=>!x.ok);if(bad.length&&!confirm(`The safety check found something to look at:\n\n${bad.map(x=>`• ${x.t}: ${x.d}`).join("\n")}\n\nSave the report anyway?`))return;
  QR_BUSY=true;render();
  try{await db.collection("matches").doc(m.id).update({report:txt})}catch(e){QR_BUSY=false;render();toast("Couldn't save the report. Check your connection and try again.");return}
  m.report=txt;const r=qrRaw(m.id);if(r)r.report=txt;QR_BUSY=false;QR.step=3;render();window.scrollTo({top:0});toast("Report saved. It's on the team site.");qrPaint()}
// the result picture, drawn by gfx.js (the Graphics page) and shown here as an image
async function qrPaint(){const m=qrM(),box=$("#qrPic");if(!m||!box)return;
  try{const g=await gfxReady();if(g.ready)await g.ready;await g.loadMatch(m,"ft",{safe:QR.safe});const src=g.snapshot&&g.snapshot();
    if(src&&$("#qrPic"))$("#qrPic").innerHTML=`<img src="${src}" alt="Full time picture v ${esc(m.opp||"")}">`}
  catch(e){if($("#qrPic"))$("#qrPic").innerHTML=`<span class="hint">Couldn't make the picture here. Tap More options in Graphics.</span>`}}
// a game today or in the last three days with no result yet: a nudge on the coaches' home page
function qrHomeCard(){if(!canWrite)return "";const from=new Date(Date.now()-3*864e5).toLocaleDateString("en-CA");
  const m=qrGames().find(x=>x.date>=from&&!result(x)&&!isLive(x));if(!m)return "";
  return `<section class="card qr-home edit-only"><b>⚡ How did it go ${m.ha==="A"?"at":"against"} ${esc(m.opp||"the other team")}?</b><span>Put in the score and a few notes. The site writes the report and makes the picture.</span><button class="btn gold" data-qrep="${esc(m.id)}">Quick match report</button></section>`}
const qrBtn=m=>canWrite&&qrOk(m)?`<button class="mini" data-qrep="${esc(m.id)}">⚡ Quick report</button>`:"";
// tapping the Quick match report tile starts again from the list of games
document.addEventListener("click",e=>{const v=e.target.closest&&e.target.closest('[data-view="qrep"]');if(v){QR=null;QR_BUSY=false}},true);
document.addEventListener("input",e=>{if(!QR)return;const id=e.target.id;if(id==="qrNotes")QR.notes=e.target.value;else if(id==="qrText"){QR.text=e.target.value;const c=$("#qrChecks");if(c)c.innerHTML=qrChecksHtml(qrChecks(QR.text))}});
document.addEventListener("change",async e=>{if(!QR)return;const t=e.target;
  if(t.id==="qrPotm")QR.potm=t.value;
  if(t.id==="qrSafe"){QR.safe=t.checked;qrPaint()}
  if(t.id==="qrPhoto"&&t.files&&t.files[0]){const g=await gfxReady();if(g.photo){await g.photo(t.files[0]);const src=g.snapshot();if(src&&$("#qrPic"))$("#qrPic").innerHTML=`<img src="${src}" alt="Full time picture">`}t.value=""}});
document.addEventListener("click",async e=>{const b=e.target.closest&&e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.qrep){if(!canWrite)return;e.stopPropagation();if(qrStart(d.qrep)){setView("qrep")}return}
  if(!QR||view!=="qrep")return;
  if(d.qrsc){qrRead();const [k,n]=d.qrsc.split("|");const v=Math.max(0,(+QR[k]||0)+ +n);QR[k]=v;if(k==="us")QR.usAuto=false;render();return}
  if(d.qrpl){qrRead();const n=d.qrpl;if(n in QR.played){delete QR.played[n];if(QR.potm===n)QR.potm=""}else QR.played[n]=0;if(QR.usAuto&&QR.us!=="")QR.us=qrSum();render();return}
  if(d.qrg||d.qrgm){qrRead();const n=d.qrg||d.qrgm;QR.played[n]=Math.max(0,(+QR.played[n]||0)+(d.qrg?1:-1));if(QR.usAuto||QR.us===""){QR.us=qrSum();QR.usAuto=true}if(QR.them==="")QR.them=0;render();return}
  if(d.qrn){qrRead();const cur=String(QR.notes||"").trim();QR.notes=cur?`${cur.replace(/[.,]?$/,"")}. ${d.qrn}`:d.qrn;render();const n=$("#qrNotes");if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length)}return}
  if(b.id==="qrWho"){qrRead();QR.showWho=!QR.showWho;render();return}
  if(b.id==="qrGo"){if(!QR_BUSY)qrSaveResult();return}
  if(b.id==="qrBack"){qrRead();QR.step=1;render();return}
  if(b.id==="qrAgain"){const m=qrM();if(!m||QR_BUSY)return;if(QR.text.trim()&&!confirm("Write the report again? Your changes in the box will go."))return;QR_BUSY=true;render();QR.text=await qrWrite(m);QR_BUSY=false;render();return}
  if(b.id==="qrSave"){if(!QR_BUSY)qrSaveReport();return}
  if(b.id==="qrShare"){const m=qrM();if(!m)return;const text=shareText(m,"report");
    if(navigator.share){try{await navigator.share({text});return}catch(er){if(er&&er.name==="AbortError")return}}
    try{await navigator.clipboard.writeText(text);toast("Copied. Paste it into WhatsApp.")}catch(er){prompt("Copy this",text)}return}
  if(b.id==="qrPicSave"||b.id==="qrCap"){const g=await gfxReady();if(g.ready)await g.ready;const x=document.getElementById(b.id==="qrPicSave"?"saveBtn":"copyCap");if(x)x.click();return}
  if(b.id==="qrPicEdit"){const m=qrM();if(!m)return;F=null;playerView=null;setView("gfx");await (await gfxReady()).loadMatch(m,"ft",{safe:QR.safe});return}
});
// ---------- events ----------
document.addEventListener("click",async e=>{
  if(e.target.closest("a.maplink,.hero a.pill"))return;
  const t=e.target.closest("button,tr.click,[data-edit],[data-tour],.match,.pom-row[data-player]");if(!t)return;
  if(t.closest("#gfxView"))return;
  if(t.tagName!=="BUTTON"&&e.target.closest(".fxav"))return;   // the gap around Yes/Maybe/No in a Fixtures row
  if(t.dataset.lb){lbAction(t.dataset.lb);return}
  if(t.dataset.photo){lbOpen(t.dataset.photo);return}
  if(t.dataset.ics){const m=matches.find(x=>x.id===t.dataset.ics);if(m)downloadIcs(m);return}
  if(t.dataset.abgo){abGo();return}
  if(t.dataset.abhide){try{localStorage.setItem(SK+".abHide","1")}catch(err){}render();return}
  if(t.id==="abBack"&&AL.sub){try{localStorage.removeItem(SK+".alMoved");localStorage.removeItem(SK+".alSync")}catch(err){}try{await alSave(AL.sub);toast("Alerts from the website are back on.")}catch(err){toast("Couldn't turn them back on. Try again.")}render();return}
  if(t.dataset.appcopy){try{await navigator.clipboard.writeText(t.dataset.appcopy);toast("Link copied.")}catch(err){prompt("Copy this link",t.dataset.appcopy)}return}
  if(t.id==="appInstall"&&INSTALL){const e=INSTALL;INSTALL=null;e.prompt();try{await e.userChoice}catch(err){}render();return}
  if(t.id==="calCopy"){try{await navigator.clipboard.writeText(t.dataset.url);toast("Calendar link copied.")}catch(err){prompt("Copy this link",t.dataset.url)}return}
  if(t.id==="trEditBtn"&&canWrite){trEdit=JSON.parse(JSON.stringify(TR||{day:"Wednesday",start:"18:00",finish:"19:00",off:[]}));render();return}
  if(t.id==="trCancel"){trEdit=null;render();return}
  if(t.id==="attSave"){attSave();return}
  if(t.dataset.mday){mdayMatch=t.dataset.mday==="1"?null:t.dataset.mday;setView("matchday");return}
  if(t.dataset.mdayav){availMatch=t.dataset.mdayav;view="avail";render();return}
  if(t.dataset.mdayrep){mdWrite=true;mdPrevWrite=false;mdFrom="matchday";mdMatch=t.dataset.mdayrep;setView("md");return}
  if((t.id==="ftStart"||t.id==="ftStart2")&&canWrite){ftStart();return}
  if(t.id==="ftFetch"){ftFetch();return}
  if(t.id==="ftPaste"){ftPasted();return}
  if(t.id==="ftSnip"){ftFromSnippet();return}
  if(t.id==="ftImport"){t.disabled=true;ftImport();return}
  if(t.id==="ftAll"){ftRows().filter(f=>f.state!=="same").forEach(f=>FT.picks.add(f.key));render();return}
  if(t.dataset.sprep){const tx=sponsorText(t.dataset.sprep);try{await navigator.clipboard.writeText(tx);toast("Report copied. Paste it into an email.")}catch(er){prompt("Copy this report",tx)}return}
  if(t.dataset.vote){const [id,i]=t.dataset.vote.split("|");castVote(id,+i);return}
  if(t.dataset.punlink){parentLeave(t.dataset.punlink);return}
  if(t.id==="pLeave"){parentLeave(null);return}
  if(t.dataset.famcopy){const f=(FAM||[]).find(x=>x.player_id===t.dataset.famcopy);if(f)copyOut(famText(f),`Copied. Send it to ${f.player}'s family.`);return}
  if(t.id==="famAll"&&FAM){copyOut(`${TEAM.name||""} ${TEAM.ageGroup||""} family codes (keep private)\n\n${FAM.map(f=>`${f.player}: ${fmtCode(f.code)}`).join("\n")}\n\nParents type their code at ${siteUrl()}?parents`,"All codes copied.");return}
  if(t.dataset.famnew&&canWrite){const f=(FAM||[]).find(x=>x.player_id===t.dataset.famnew);if(!f||!confirm(`Make a new code for ${f.player}? The old one stops working and any phones using it are signed out.`))return;
    const {error}=await sb.rpc("new_family_code",{p_player:f.player_id});toast(error?"Couldn't make a new code. Try again.":`New code made for ${f.player}. Send it to the family.`);await loadFam();return}
  if(t.dataset.preq&&canWrite){const on=t.dataset.preq==="1";const {error}=await sb.from("parent_settings").update({required:on}).eq("id",1);if(error){toast("Couldn't change that. Try again.");return}PREQ=on;toast(on?"Parents now need their family code to answer and vote.":"Anyone with the link can answer and vote again.");render();return}
  if(t.dataset.pollnew&&canWrite){pollStart(t.dataset.pollnew);return}
  if(t.id==="pfCancel"){pollNew=null;render();return}
  if(t.id==="pfSave"){pollSave();return}
  if(t.id==="pfGoals"&&pollNew){const mo=$("#pf-month").value,g=monthGoals(mo);pollNew.month=mo;pollNew.title=$("#pf-title").value;if(/^(Goal|Try) of the month: /.test(pollNew.title)&&mo)pollNew.title=`${RUGBY?"Try":"Goal"} of the month: ${LONGM[+mo.slice(5)-1]}`;pollNew.closes=$("#pf-closes").value;pollNew.opts=g.join("\n");render();if(!g.length)toast(`No ${SP.goals} recorded in Live match mode that month. Type them in.`);return}
  if(t.dataset.pollclose){await sb.from("polls").update({closed:true}).eq("id",t.dataset.pollclose);await loadPolls();render();return}
  if(t.dataset.polldel&&confirm("Delete this vote and its results?")){await sb.from("polls").delete().eq("id",t.dataset.polldel);await loadPolls();render();return}
  if(t.id==="attAll"){document.querySelectorAll("[data-att]").forEach(x=>x.checked=true);return}
  if(t.id==="trOffAdd"&&trEdit){trRead();const d=$("#tr-offnew").value;if(!d){toast("Pick a date first.");return}trEdit.off=[...new Set([...(trEdit.off||[]),d])];render();return}
  if(t.dataset.troff&&trEdit){trRead();trEdit.off=(trEdit.off||[]).filter(x=>x!==t.dataset.troff);render();return}
  if(t.id==="trSave"&&trEdit&&canWrite){trRead();const row=Object.assign({},trEdit,{id:1,updated:new Date().toISOString()});if(!/^\d{1,2}:\d{2}/.test(row.start)||!/^\d{1,2}:\d{2}/.test(row.finish)){toast("Add a start and finish time.");return}t.disabled=true;
    const {data,error}=await sb.from("training").upsert(row).select().single();if(error){t.disabled=false;toast("Couldn't save training. Try again.");return}TR=data;trEdit=null;toast("Training saved.");render();return}
  if(t.dataset.gfx){const m=matches.find(x=>x.id===t.dataset.mid);if(m){F=null;playerView=null;setView("gfx");await (await gfxReady()).loadMatch(m,t.dataset.gfx)}return}
  if(t.dataset.view==="share"){ttShare("home");return}
  if(t.dataset.view==="tupd"){tuOpen();return}
  if(t.dataset.view){F=null;T=null;H=null;trEdit=null;playerView=null;oppView=null;parentNext=t.dataset.pnext||null;if(t.dataset.view==="new"){F=blankForm()}setView(t.dataset.view);return}
  if(t.dataset.edit||t.dataset.md){const id=t.dataset.edit||t.dataset.md;if(matches.some(x=>x.id===id))openMatch(id);return}
  if(t.id==="mdReportEdit"){mdWrite=true;render();const ta=$("#mdReport");if(ta){ta.focus();ta.scrollIntoView({block:"center"})}return}
  if(t.id==="mdReportCancel"){mdWrite=false;render();return}
  if(t.id==="mdPreviewEdit"){mdPrevWrite=true;render();const ta=$("#mdPreview");if(ta){ta.focus();ta.scrollIntoView({block:"center"})}return}
  if(t.id==="mdPreviewCancel"){mdPrevWrite=false;render();return}
  if(t.id==="mdPreviewAi"||t.id==="mdReportAi"){const rep=t.id==="mdReportAi",m=matches.find(x=>x.id===mdMatch),ta=$(rep?"#mdReport":"#mdPreview");if(!m||!ta||!canWrite)return;
    if(ta.value.trim()&&!confirm(`Replace what's in the box with a suggested ${rep?"report":"preview"}?`))return;
    t.disabled=true;const was=t.textContent;t.textContent="Writing…";let txt=null,why="";
    try{const {data,error}=await sb.functions.invoke("preview",{body:fnBody({match:m.id,kind:rep?"report":"preview",team:Object.assign({name:TEAM.name,ageGroup:TEAM.ageGroup,publicScores:TEAM.publicScores},NOSC?{noScorers:true}:{},RUGBY?{sport:SP.key}:{})})});if(!error&&data&&data.text)txt=data.text;else why=(data&&data.error)||""}catch(e){}
    t.disabled=false;t.textContent=was;
    if(txt)toast("Here's a suggestion. Check it and make it your own before saving.");else{txt=rep?draftReport(m):draftPreview(m);toast(why==="no_key"?"AI suggestions aren't switched on yet, so here's a simple draft from the stats.":"Couldn't get an AI suggestion, so here's a simple draft from the stats.")}
    ta.value=txt;ta.focus();return}
  if(t.dataset.share){const m=matches.find(x=>x.id===mdMatch);if(!m)return;const text=shareText(m,t.dataset.share);
    if(navigator.share){try{await navigator.share({text});return}catch(e){if(e&&e.name==="AbortError")return}}
    try{await navigator.clipboard.writeText(text);toast("Copied. Paste it into WhatsApp.")}catch(e){prompt("Copy this",text)}return}
  if(t.id==="mdPreviewSave"){const m=matches.find(x=>x.id===mdMatch);if(!m||!canWrite)return;const txt=$("#mdPreview").value.trim(),tell=!!(txt&&$("#mdPreviewAlert")&&$("#mdPreviewAlert").checked);t.disabled=true;
    try{await db.collection("matches").doc(m.id).update({preview:txt||null});m.preview=txt||null;const raw=RAW.find(x=>x.id===m.id);if(raw)raw.preview=m.preview;mdPrevWrite=false;
      // the function only sends the first time a game's preview is saved
      const r=tell?await alSend({preview:m.id}):null;
      toast(txt?`Match preview saved.${r==null?"":r>=0?" Parents with alerts on have been told.":" An alert was already sent for this game, so no new one."}`:"Match preview removed.");render()}catch(e){t.disabled=false;toast("Couldn't save the preview. Check your connection and try again.")}return}
  if(t.id==="mdReportSave"){const m=matches.find(x=>x.id===mdMatch);if(!m||!canWrite)return;const txt=$("#mdReport").value.trim();t.disabled=true;
    try{await db.collection("matches").doc(m.id).update({report:txt||null});m.report=txt||null;mdWrite=false;toast(txt?"Match report saved.":"Match report removed.");render()}catch(e){t.disabled=false;toast("Couldn't save the report. Check your connection and try again.")}return}
  if(t.dataset.tour){if(tournaments.some(x=>x.id===t.dataset.tour))openTour(t.dataset.tour);return}
  if(t.dataset.trep){if(canWrite&&tournaments.some(x=>x.id===t.dataset.trep))openTour(t.dataset.trep,true);return}
  if("trback" in t.dataset){setView(trFrom||"results");return}
  if(t.id==="trReportCancel"){trWrite=false;render();return}
  if(t.id==="trReportDraft"){const x=tournaments.find(y=>y.id===trTour),ta=$("#trReport");if(!x||!ta)return;if(ta.value.trim()&&!confirm("Replace what's in the box with a starting point from the games?"))return;ta.value=draftTReport(x);ta.focus();return}
  if(t.id==="trReportSave"){const x=tournaments.find(y=>y.id===trTour);if(!x||!canWrite)return;const txt=$("#trReport").value.trim(),tell=!!(txt&&$("#trReportAlert")&&$("#trReportAlert").checked);t.disabled=true;
    try{await db.collection("tournaments").doc(x.id).update({report:txt||null});x.report=txt||null;trWrite=false;
      // the function only sends the first time a tournament's report is saved
      const r=tell?await alSend({treport:x.id}):null;
      toast(txt?`Tournament report saved.${r==null?"":r>=0?" Parents with alerts on have been told.":" An alert was already sent for this tournament, so no new one."}`:"Tournament report removed.");render()}
    catch(e){t.disabled=false;toast(/report/.test(e&&e.message||"")?"The site's database needs a quick update before it can save a tournament report. Ask Touchline Tales.":"Couldn't save the report. Check your connection and try again.")}return}
  if(t.dataset.tshare){const x=tournaments.find(y=>y.id===t.dataset.tshare);if(!x)return;const text=`${String(x.report||"").trim()}\n\n${SITE}/?tour=${encodeURIComponent(x.id)}`;
    if(navigator.share){try{await navigator.share({text});return}catch(e){if(e&&e.name==="AbortError")return}}
    try{await navigator.clipboard.writeText(text);toast("Copied. Paste it into WhatsApp.")}catch(e){prompt("Copy this",text)}return}
  if("mdback" in t.dataset){setView(mdFrom||"results");return}
  if(t.dataset.medit){const m=matches.find(x=>x.id===t.dataset.medit);if(!m||!canWrite)return;
    F=JSON.parse(JSON.stringify(m));F.played=F.played||{};F.assists=F.assists||{};F.halves=F.halves||{};F.keepers=Object.assign({},keepersOf(F));F.us=F.us??"";F.them=F.them??"";F.potm=F.potm||"";setView("edit");return}
  if(t.dataset.player){playerView=t.dataset.player;setView("players");return}
  if(t.dataset.tday&&F){readForm();F.date=t.dataset.tday;render();return}
  if(t.dataset.tedit){const x=tournaments.find(y=>y.id===t.dataset.tedit);if(x&&canWrite){T=JSON.parse(JSON.stringify(x));setView("tedit")}return}
  if(t.dataset.hedit){const x=honours.find(y=>y.id===t.dataset.hedit);if(x&&canWrite){H=JSON.parse(JSON.stringify(x));setView("hedit")}return}
  if(t.dataset.tgame){const x=tournaments.find(y=>y.id===t.dataset.tgame);if(!x)return;F=Object.assign(blankForm(),{comp:"Tournament",tournament_id:x.id,date:x.date||blankForm().date,venue:x.venue||"",ha:"N",stage:"Group stage"});
    const prev=tGames(x).slice(-1)[0];if(prev){F.played=Object.fromEntries(Object.keys(played(prev)).map(n=>[n,0]));if(tDays(x).includes(prev.date))F.date=prev.date}setView("new");return}
  // one alert for the whole tournament when the draw and kick-off times are in (no kick-off countdown for tournament games)
  if(t.dataset.ttell){if(!t.dataset.sure){t.dataset.sure="1";t.textContent="Tap again to send to parents' phones";return}
    t.disabled=true;const r=await alSend({tournament:t.dataset.ttell});t.disabled=false;delete t.dataset.sure;t.textContent="📣 Tell parents: groups and games confirmed";
    toast(r==null?"Couldn't send it. Check your connection and try again.":r<0?"Parents have already been told about this tournament.":`Sent to ${r} phone${r===1?"":"s"}.`);return}
  if(t.dataset.tpost){const x=tournaments.find(y=>y.id===t.dataset.tpost);if(x&&x.potm){F=null;setView("gfx");await (await gfxReady()).loadTournament(x)}return}
  if(t.id==="delT"){if(t.dataset.sure){try{await db.collection("tournaments").doc(T.id).delete();toast("Tournament deleted.");T=null;setView("results")}catch(err){toast("Couldn't delete it.")}}else{t.dataset.sure="1";t.textContent="Tap again to delete"}return}
  if(t.id==="delH"){if(t.dataset.sure){try{await db.collection("honours").doc(H.id).delete();toast("Removed.");H=null;setView("honours")}catch(err){toast("Couldn't delete it.")}}else{t.dataset.sure="1";t.textContent="Tap again to delete"}return}
  if(t.dataset.opp){oppView=t.dataset.opp;setView("opps");return}
  if("back" in t.dataset){playerView=null;oppView=null;render();return}
  if("cancel" in t.dataset){F=null;setView("results");return}
  if(t.dataset.ha&&F){readForm();F.ha=t.dataset.ha;render();return}
  if(t.dataset.goal&&F){readForm();const n=t.dataset.n;const g=Math.max(0,(F.played[n]||0)+ +t.dataset.goal);F.played[n]=g;
    if(F.us!==""&&F.us!=null&&!F._usTouched){F.us=formSum()}render();return}
  if(t.dataset.kick&&F){readForm();const n=t.dataset.n,k=t.dataset.kick;F.kicks=F.kicks||{};const o=F.kicks[n]=Object.assign({},F.kicks[n]);o[k]=Math.max(0,(o[k]||0)+ +t.dataset.d);if(!o[k])delete o[k];if(!(n in F.played))F.played[n]=0;
    if(F.us!==""&&F.us!=null&&!F._usTouched){F.us=formSum()}render();return}
  if(t.dataset.kp&&F){readForm();const n=t.dataset.kp;F.keepers=F.keepers||{};if(n in F.keepers)delete F.keepers[n];else{F.keepers[n]=F.them!==""&&+F.them===0?1:0;if(!(n in F.played))F.played[n]=0}render();return}
  if(t.dataset.kcs&&F){readForm();const n=t.dataset.kcs;F.keepers[n]=+F.keepers[n]?0:1;render();return}
  if(t.dataset.qtr&&F){readForm();const n=t.dataset.n;F.halves=F.halves||{};const q=Math.min(hMax(),Math.max(0,(F.halves[n]||0)+ +t.dataset.qtr));if(q)F.halves[n]=q;else delete F.halves[n];if(q&&!(n in F.played))F.played[n]=0;render();return}
  if(t.dataset.assist&&F){readForm();const n=t.dataset.n;F.assists=F.assists||{};const a=Math.max(0,(F.assists[n]||0)+ +t.dataset.assist);if(a)F.assists[n]=a;else delete F.assists[n];
    if(a&&!(n in F.played))F.played[n]=0;render();return}
  if(t.id==="delM"){if(t.dataset.sure){try{await db.collection("matches").doc(F.id).delete();toast("Match deleted.");F=null;setView("results")}catch(err){toast("Couldn't delete it. Try again.")}}
    else{t.dataset.sure="1";t.textContent="Tap again to delete";setTimeout(()=>{if(t.isConnected){delete t.dataset.sure;t.textContent="Delete match"}},4000)}return}
  if(t.dataset.cur!=null){const row=t.closest("[data-pid]");const p=players.find(p=>p.id===row.dataset.pid);const c=t.dataset.cur,up=c==="0"?{current:false}:{current:true,training:c==="t"};try{await db.collection("players").doc(p.id).update(up)}catch(err){toast(c==="t"?"Couldn't update. Ask Touchline Tales to switch on training-only players.":"Couldn't update. Try again.")}return}
  if(t.id==="addP"){FAM=null;const name=$("#newName").value.trim();if(!name){toast("Type a first name.");return}if(players.some(p=>p.name.toLowerCase()===name.toLowerCase())){toast(`${name} is already in the squad.`);return}
    const num=$("#newNum").value;try{await db.collection("players").doc(slug(name)).set({name,num:num===""?null:+num,current:true});toast(`${name} added.`)}catch(err){toast(`Couldn't add ${PRN.o}. Try again.`)}return}
});
document.addEventListener("click",e=>{if(LB&&e.target.classList&&e.target.classList.contains("lb-img"))lbClose()});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.classList&&(e.target.classList.contains("match")||e.target.classList.contains("tgame")||e.target.classList.contains("trep"))){e.preventDefault();e.target.click()}});
document.addEventListener("change",async e=>{
  const t=e.target;if(t.closest&&t.closest("#gfxView"))return;
  if(t.id==="season"){season=t.value;playerView=null;render();return}
  if(t.dataset.galup){const fs=[...t.files];t.value="";galUpload(t.dataset.galup,fs);return}
  if(t.id==="galPick"){galMatch=t.value;render();return}
  if(t.id==="calTr"){calTraining=t.checked;render();return}
  if(t.dataset.play&&F){readForm();const n=t.dataset.play;if(t.checked)F.played[n]=F.played[n]||0;else{delete F.played[n];if(F.assists)delete F.assists[n];if(F.halves)delete F.halves[n];if(F.keepers)delete F.keepers[n];if(F.kicks)delete F.kicks[n];if(F.potm===n)F.potm=""}render();return}
  if(t.id==="f-us"&&F){F._usTouched=true}
  if(t.id==="f-comp"&&F){readForm();F.comp=t.value;if(F.comp==="Tournament")F.ha="N";render();return}
  if(t.id==="f-tid"&&F){readForm();const x=tournaments.find(y=>y.id===t.value);if(x){F.date=x.date||F.date;if(!F.venue)F.venue=x.venue||""}render();return}
  if(t.id==="t-trophy"){$("#t-other-wrap").hidden=t.value!=="__other";return}
  if(t.dataset.f){const row=t.closest("[data-pid]");const p=players.find(p=>p.id===row.dataset.pid);const val=t.dataset.f==="num"?(t.value===""?null:+t.value):t.value.trim();if(!val&&t.dataset.f==="name")return;
    try{await db.collection("players").doc(p.id).update({[t.dataset.f]:val});toast("Saved.")}catch(err){toast("Couldn't save. Try again.")}}
});
document.addEventListener("submit",e=>{if(e.target.id==="pForm"){e.preventDefault();parentJoin()}else if(e.target.id==="mform"){e.preventDefault();saveMatch()}else if(e.target.id==="tform"){e.preventDefault();saveTournament()}else if(e.target.id==="hform"){e.preventDefault();saveHonour()}else e.preventDefault()});

// ---------- boot (Supabase) ----------
const CFG=window.TEAM_CONFIG||window.NAYFC_CONFIG||{};
let sb=null, me=null;
// ---------- no signal (28 Dec 2026): coaches can add and change matches with no signal at the ground ----------
// The last copy of each table (matches, players, tournaments, honours) is kept on the phone, so the site still opens and
// shows the results with no signal. A change a coach makes with no signal waits on the phone (the "outbox") and shows
// straight away, then goes to the database in order as soon as there's signal: when the phone comes back online, when
// the page comes back into view, and every 20 seconds while anything is waiting. Only network failures wait; a change
// the database refuses still shows an error. Alerts for a change that waited are not sent late, except the live score
// for a game that's still going. A coach's sign-in is remembered on the phone so they stay a coach with no signal.
const offK=k=>SK+"."+(CFG.schema||"main")+".off."+k;
const offNet=(error,status)=>!status||/failed to fetch|load failed|network|fetch|offline/i.test((error&&error.message)||"");
function offGet(c){try{const v=localStorage.getItem(offK("t."+c));return v?JSON.parse(v):null}catch(e){return null}}
function offPut(c,rows){try{localStorage.setItem(offK("t."+c),JSON.stringify(rows))}catch(e){}}
function offQ(){try{return JSON.parse(localStorage.getItem(offK("q"))||"[]")}catch(e){return []}}
function offSetQ(q){try{if(q.length)localStorage.setItem(offK("q"),JSON.stringify(q));else localStorage.removeItem(offK("q"))}catch(e){}}
// a change joins the queue; a change to the same row straight after the last one is folded into it (live games send lots)
function offPush(x){const q=offQ(),l=q[q.length-1];
  if(l&&l.c===x.c&&l.id===x.id&&x.op==="update"&&(l.op==="update"||l.op==="set"))l.b=Object.assign({},l.b,x.b);else q.push(x);offSetQ(q)}
// the rows with the waiting changes put on top, so the page shows what the coach just did
function offApply(c,rows){const q=offQ().filter(x=>x.c===c);if(!q.length)return rows;const out=rows.map(r=>Object.assign({},r));
  q.forEach(x=>{const i=out.findIndex(r=>r.id===x.id);if(x.op==="delete"){if(i>=0)out.splice(i,1);return}
    const b=Object.assign({},x.b);if("check" in b){b.check_note=b.check||"";delete b.check}delete b.updated;
    if(i>=0)Object.assign(out[i],b);else if(x.op==="set")out.push(Object.assign({id:x.id},b))});return out}
// a coach confirmed on this phone (by email) stays a coach when the coach list can't be checked for lack of signal
function offCoach(email,ok){const e=String(email||"").toLowerCase();try{if(ok===undefined)return !!e&&localStorage.getItem(offK("coach"))===e;
  if(ok)localStorage.setItem(offK("coach"),e);else localStorage.removeItem(offK("coach"))}catch(x){}return false}
// with no signal an expired sign-in can't be refreshed, so take the user from the copy the sign-in keeps on this phone
function offUser(){if(navigator.onLine!==false)return null;try{const k=CFG.schema?"sb-"+CFG.schema+"-auth-token":"sb-"+new URL(CFG.supabaseUrl).hostname.split(".")[0]+"-auth-token";
  const v=JSON.parse(localStorage.getItem(k)||"null");return (v&&(v.user||(v.currentSession&&v.currentSession.user)))||null}catch(e){return null}}
let OFFLINE=false;
// the strip along the bottom: what's waiting to send, or that the page is showing the copy kept on this phone
function offBar(){let el=document.getElementById("offbar");const n=offQ().length;
  if(!n&&!OFFLINE){if(el)el.remove();return}
  if(!el){el=document.createElement("div");el.id="offbar";el.setAttribute("role","status");
    el.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;width:min(560px,calc(100% - 24px));box-sizing:border-box;display:flex;gap:10px;align-items:center;background:var(--ink);color:var(--bg);border-radius:14px;padding:10px 14px;font-size:14px;line-height:1.35;box-shadow:0 6px 24px rgba(0,0,0,.25)";
    document.body.appendChild(el)}
  el.innerHTML=`<span aria-hidden="true">📶</span><span>${n?`<b>No signal.</b> ${n} change${n===1?"":"s"} saved on this phone. ${n===1?"It":"They"}'ll send when you have signal.`:"<b>No signal.</b> Showing the results saved on this phone."}</span>${n?`<button type="button" class="mini" id="offSend" style="white-space:nowrap">Send now</button>`:""}`}
document.addEventListener("click",e=>{if(e.target&&e.target.id==="offSend"){toast("Trying to send…");db&&db.flush&&db.flush(true)}});
function makeDb(sb){
  const subs={matches:[],players:[],tournaments:[],honours:[]},rows={};
  const toDoc=r=>{const d=Object.assign({},r);delete d.id;if("check_note" in d){d.check=d.check_note||"";delete d.check_note}if(d.us===undefined)d.us=null;return {id:r.id,data:()=>d}};
  const toRow=(id,b)=>{const r=Object.assign({id},b);if("check" in r){r.check_note=r.check||"";delete r.check}delete r.updated;return r};
  const emit=c=>{const snap={docs:offApply(c,rows[c]||[]).map(toDoc)};subs[c].forEach(([ok])=>ok(snap))};
  // no signal: show the copy kept on this phone (see offGet) instead of failing
  async function load(c){let r;try{r=await sb.from(c).select("*")}catch(e){r={error:e,status:0}}const {data,error,status}=r;
    if(error){if(offNet(error,status)&&offGet(c)){rows[c]=offGet(c);if(!OFFLINE){OFFLINE=true;setTimeout(offBar)}emit(c);return}throw error}
    rows[c]=data;offPut(c,data);emit(c)}
  // one change to the database: true once it's saved, false when there's no signal; a refusal throws
  async function send(c,op,id,b){let q;if(op==="set")q=sb.from(c).upsert(toRow(id,b));else if(op==="update"){const r=toRow(id,b);delete r.id;q=sb.from(c).update(r).eq("id",id)}else q=sb.from(c).delete().eq("id",id);
    let r;try{r=await q}catch(e){return false}if(!r.error)return true;if(offNet(r.error,r.status))return false;throw {code:"invalid_argument",message:r.error.message}}
  // a change waits in the queue when there's no signal, or when changes before it are still waiting (so they go in order)
  async function write(c,op,id,b){if(!offQ().length&&await send(c,op,id,b)){await load(c).catch(()=>{});return "saved"}
    offPush({c,op,id,b:b||null,at:Date.now()});emit(c);offBar();setTimeout(()=>flush(),4000);return "queued"}
  async function flush(loud){if(flush.busy||!offQ().length)return;flush.busy=true;const done=new Set(),live=new Set();let stuck=false;
    try{try{await sb.auth.getSession()}catch(e){}
      while(offQ().length){const x=offQ()[0];let ok;
        try{ok=await send(x.c,x.op,x.id,x.b)}catch(e){// refused (not signed in any more, say): keep a copy on the phone and carry on
          const q=offQ();q.shift();offSetQ(q);try{const f=JSON.parse(localStorage.getItem(offK("failed"))||"[]");f.push(Object.assign({err:e.message||""},x));localStorage.setItem(offK("failed"),JSON.stringify(f.slice(-50)))}catch(er){}
          toast("One change made with no signal couldn't be saved. Sign in again and check it.");done.add(x.c);continue}
        if(!ok){stuck=true;break}
        const q=offQ();q.shift();offSetQ(q);done.add(x.c);if(x.c==="matches"&&x.b&&x.b.live)live.add(x.id)}
    }finally{flush.busy=false}
    for(const c of done)await load(c).catch(()=>{});
    if(!stuck&&OFFLINE){OFFLINE=false;Promise.all(["players","matches","tournaments","honours"].map(c=>load(c).catch(()=>{})))}
    if(done.size&&!offQ().length)toast("Back in signal: your changes have been saved.");else if(stuck&&loud)toast("Still no signal. Your changes are safe on this phone.");
    live.forEach(id=>{const m=matches.find(x=>x.id===id);if(m&&m.live&&m.live.status&&!["pre","ft"].includes(m.live.status))alNotify(id)});
    offBar()}
  async function retry(){if(offQ().length)return flush();if(OFFLINE){try{await Promise.all(["players","matches","tournaments","honours"].map(load));OFFLINE=false;offBar()}catch(e){}}}
  window.addEventListener("online",()=>retry());
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")retry()});
  setInterval(()=>{if(offQ().length||OFFLINE)retry()},20000);
  setTimeout(()=>{offBar();retry()},3000);
  return {collection:c=>({
    onSnapshot(ok,bad){subs[c].push([ok,bad]);load(c).catch(e=>bad&&bad(e));return()=>{}},
    doc:id=>({
      set(b){return write(c,"set",id,b)},
      update(b){return write(c,"update",id,b)},
      delete(){return write(c,"delete",id)}
    })}),
    reload(){return Promise.all([load("players"),load("matches"),load("tournaments"),load("honours")])},
    flush,pending:()=>offQ().length};
}
function authBox(){
  const el=document.getElementById("auth");if(!el)return;
  // a coach who is also a parent may have this phone signed in with a family code: they can still sign in as a coach
  if(me&&isParent()){el.innerHTML=(KIDS.length?`<button class="mini" data-view="parents">👪 ${esc(KIDS.join(", "))}</button>`:PL_ON?`<button class="mini" data-view="parents">👪 Parent sign in</button>`:"")+(/[?&]coach\b/.test(location.search)?`<button class="mini" id="signIn">Coach sign in</button>`:"")}
  else if(me){el.innerHTML=`<span class="who">${canWrite?"Coach":"Signed in"}: ${esc(me.email)}</span><button class="mini" id="signOut">Sign out</button>`}
  // shown to everyone signed out (not only with ?coach) so coaches can find it at the top of the page
  else{el.innerHTML=(PL_ON?`<button class="mini" data-view="parents">👪 Parent sign in</button>`:"")+`<button class="mini" id="signIn">Coach sign in</button>`}
  // the Home Screen app always opens at the plain address (no ?coach), so coaches get a sign-in link in the footer there
  const fc=document.getElementById("footCoach");
  if(fc)fc.innerHTML=!canWrite&&(alStandalone()||/[?&]coach\b/.test(location.search))?`<button type="button" id="signIn" style="background:none;border:0;padding:0;font:inherit;color:var(--muted);opacity:.85;cursor:pointer">Coach sign in</button> · `:"";
}
// the graphics maker (gfx.js) is only for coaches, so it's fetched once one signs in
function loadGfx(){if(window.GFX||document.getElementById("gfxjs"))return;const el=document.createElement("script");el.id="gfxjs";el.src="gfx.js";
  el.onload=()=>{window.GFX&&GFX.setSquad(players.filter(inGames).sort((a,b)=>(+a.num||99)-(+b.num||99)));if(view==="gfx")render()};document.body.appendChild(el)}
const gfxReady=()=>window.GFX?Promise.resolve(window.GFX):new Promise(ok=>{loadGfx();document.getElementById("gfxjs").addEventListener("load",()=>ok(window.GFX),{once:true})});
async function checkCoach(){
  canWrite=false;matches=pubMatches();
  if(me&&!isParent()){let r;try{r=await sb.from("coaches").select("email").eq("email",(me.email||"").toLowerCase()).maybeSingle()}catch(e){r={error:e,status:0}}const net=!!r.error&&offNet(r.error,r.status);canWrite=net?offCoach(me.email):!!r.data;if(!net)offCoach(me.email,canWrite);if(!canWrite&&!net){await sb.auth.signOut();me=null;toast("That email isn't on the club's coach list.")}}
  if(!canWrite&&["new","edit","gfx","live","msg","pick","tnew","tedit","hnew","hedit","book","help","setup","ftimport","ssimport","ratings","insights","birthdays","kit","cphotos","drills","design","formation","splan","coaches"].includes(view))view="home";
  if(canWrite&&TEAM.publicScores===false){matches=RAW.map(maskScorers);if(PRACTICE)matches.push(PRACTICE)}
  if(canWrite)loadGfx();
  FAM=null;await loadParent();logActive();await loadMyDays();
  await loadTav();alSync();await loadFormations();
  await loadAvail();await loadPhotos();await loadStaff();await loadViews();await loadHelp();await loadAttendance();await loadPolls();await loadPosts();await loadRatings();await loadCoachNotes();await loadNotices();await loadMsgs();await loadCertPrefs();await loadBirthdays();await loadCoachPhotos();await loadGallery();await loadKit();await loadDrills();
  authBox();render();
  setTimeout(()=>ftAuto().catch(()=>{}),4000);
}
document.addEventListener("click",async e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.id==="signOut"){await sb.auth.signOut();return}
  if(b.id==="signIn"){showLogin();return}
});
function showLogin(note){const m=document.getElementById("main");view="login";
    m.hidden=false;document.getElementById("gfxView").hidden=true;
    m.innerHTML=`<form class="card stack" id="loginForm" style="max-width:420px"><h2>Coach sign in</h2><p class="hint">${note||""}We'll email you a sign-in link and a code. Only coaches on the club's list can add matches.${me&&isParent()?" This phone is signed in with a family code: as a coach you'll see every player, so you won't need it. If you sign out as a coach later, type the family code again.":""}</p><label class="f">Email<input type="text" id="loginEmail" inputmode="email" autocomplete="email"></label><div class="btns"><button class="btn" type="submit">Email me a link</button><button class="btn ghost" type="button" data-view="home">Cancel</button></div></form>`}
// coach invite link (43_coach_invites.sql): <site>?invite=<code>, sent on WhatsApp by a coach or by us, so nobody needs the
// new coach's email first. They type their own email here, it goes on the coaches list, and the usual sign-in email follows.
function showInvite(code,note){const m=document.getElementById("main");view="login";m.hidden=false;document.getElementById("gfxView").hidden=true;
  m.innerHTML=`<form class="card stack" id="inviteForm" style="max-width:420px"><h2>🧢 You're invited to coach</h2><p class="hint">${note||""}You've been invited to be a coach on the <b>${esc(TEAM.name||"")} ${esc(TEAM.ageGroup||"")}</b> site. Type your email and we'll send you a sign-in code. No password needed.</p>
    <label class="f">Your email<input type="email" id="inviteEmail" autocomplete="email" required></label><div class="btns"><button class="btn gold" type="submit">Send my sign-in code</button></div></form>`;
  m.dataset.invite=code;setTimeout(()=>{const i=document.getElementById("inviteEmail");i&&i.focus()},50)}
document.addEventListener("submit",async e=>{if(e.target.id!=="inviteForm")return;e.preventDefault();const m=document.getElementById("main"),btn=e.target.querySelector("button");
  const email=(document.getElementById("inviteEmail").value||"").trim().toLowerCase(),code=m.dataset.invite||"";if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){toast("Type your email address.");return}
  btn.disabled=true;const {data,error}=await sb.rpc("redeem_coach_invite",{p_code:code,p_email:email});
  if(error||!data){btn.disabled=false;showInvite(code,"<b>That invite link has already been used or has run out.</b> Ask for a new one. ");return}
  try{const q=new URLSearchParams(location.search);q.delete("invite");history.replaceState(null,"",location.pathname+(q.toString()?"?"+q:""))}catch(er){}
  const r=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:location.origin+location.pathname}});
  if(r.error){toast(r.error.status===429?"Too many sign-in emails just now. Try again in an hour.":"You're on the coach list, but the sign-in email didn't send. Tap Coach sign in to try again.");showLogin();return}
  loginCodeStep(email)});
// step 2: the code from the email. On an iPhone the Home Screen app keeps its own sign-in, separate from Safari,
// so tapping the emailed link signs in Safari, not the app; typing the code signs in the app itself.
function loginCodeStep(email){const m=document.getElementById("main");view="login";
  m.innerHTML=`<form class="card stack" id="codeForm" style="max-width:420px"><h2>Check your email</h2><p class="hint">We've sent a sign-in email to <b>${esc(email)}</b> (it can land in junk). Either tap the link in it, or type the code from it here.${alStandalone()?" You're using the Home Screen app, so <b>type the code</b>: the link would open in your browser instead.":""}</p>
    <label class="f">Code<input type="text" id="loginCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" style="font-size:1.4em;letter-spacing:.2em"></label>
    <div class="btns"><button class="btn" type="submit">Sign in</button><button class="btn ghost" type="button" id="signIn">Use a different email</button></div></form>`;
  m.dataset.email=email;setTimeout(()=>{const i=document.getElementById("loginCode");i&&i.focus()},50)}
document.addEventListener("submit",async e=>{
  if(e.target.id!=="codeForm")return;e.preventDefault();
  const email=document.getElementById("main").dataset.email||"",token=(document.getElementById("loginCode").value||"").replace(/\D/g,"");
  if(token.length<6){toast("Type the code from the email.");return}
  const {error}=await sb.auth.verifyOtp({email,token,type:"email"});
  if(error){toast(error.status===429?"Too many tries. Wait a few minutes and try again.":"That code didn't work. Check it, or use the newest email if you asked for more than one.");return}
  view="home";toast("You're signed in as a coach.");// onAuthStateChange runs checkCoach
});
document.addEventListener("submit",async e=>{
  if(e.target.id!=="loginForm")return;e.preventDefault();
  const email=document.getElementById("loginEmail").value.trim();if(!email){toast("Type your email.");return}
  const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:location.origin+location.pathname}});
  // a refused sign-up (only_coaches_can_sign_up) comes back as a database error; Supabase's own email limit as 429
  if(!error){loginCodeStep(email);return}
  toast(!error?"Check your email for the sign-in link (it can land in junk).":error.status===429||/rate limit/i.test(error.message||"")?"Too many sign-in emails in the last hour. Use the last link we sent, or try again in an hour.":/database error|coach/i.test(error.message||"")?"That email isn't on the club's coach list.":"Couldn't send the sign-in email just now. Try again in a few minutes.");
});
// ---------- live match moments: shots, saves, tackles and more, for the live commentary (25 Nov 2026) ----------
// A coach taps ➕ next to a player (or "➕ Their moment" for the opposition). Each moment is a live event {k:"act", t, n}
// or {k:"opp", t}: it goes in the commentary and the replay, but never sends a phone alert (too many buzzes) and never
// changes the score. Counts feed the player cards (shots, saves, tackles).
const LM_US=RUGBY?{tackle:["💥","Big tackle","Big tackle by {n}."],save:["🛡️","Try-saving tackle","<b>Try-saving tackle</b> by {n}!"],break:["⚡","Line break","<b>Line break</b> by {n}!"],carry:["🐂","Strong carry","Strong carry from {n}."],turnover:["🔄","Turnover","Turnover won by {n}."],kick:["🦶","Great kick","Great kick from {n}."],steal:["🙌",SP.league?"Ball steal":"Lineout steal",`${SP.league?"Ball":"Lineout"} steal by {n}.`],offload:["🤝","Offload","Lovely offload from {n}."]}
  :{shot:["🎯","Shot wide","{n} shoots, but it's just wide."],sot:["🎯","Shot saved","{n} gets a shot on target, but the keeper saves it."],post:["🥅","Hit the woodwork","{n} hits the woodwork! So close."],save:["🧤","Great save","<b>Great save</b> by {n}!"],block:["🛡️","Block","Big block from {n}."],tackle:["💪","Tackle","Strong tackle by {n} wins the ball back."],skill:["✨","Skill","Lovely bit of skill from {n}."],chance:["👟","Chance made","{n} makes a chance for {us}."],corner:["🚩","Won a corner","{n} wins a corner for {us}."],pen:["⚠️","Won a penalty","{n} wins a penalty for {us}!"]};
const LM_THEM=RUGBY?{break:["⚡","Line break","{opp} make a line break."],pen:["🟡","Penalty","Penalty to {opp}."],turnover:["🔄","Turnover","{opp} win a turnover."]}
  :{shot:["🎯","Shot wide","{opp} shoot, but it's wide."],sot:["🧤","Shot saved","{opp} get a shot on target, and it's saved."],post:["🥅","Hit the woodwork","{opp} hit the woodwork!"],chance:["👟","Chance","{opp} have a chance."],corner:["🚩","Corner","Corner to {opp}."]};
function lmText(e,m){const D=(e.k==="act"?LM_US:LM_THEM)[e.t];if(!D)return "";
  return D[2].replace("{n}",`<b>${esc(e.n||"")}</b>`).replace("{us}",esc(TEAM.name)).replace("{opp}",esc(m.opp||"the opposition"))}
const lmIcon=e=>((e.k==="act"?LM_US:LM_THEM)[e.t]||[""])[0];
function lmAsk(m){if(!LV||!LV.askAct)return "";
  if(LV.askAct==="__opp")return `<div class="ask"><b>What did ${esc(m.opp)} do?</b><div class="chips">${Object.entries(LM_THEM).map(([k,d])=>`<button data-lvmom="${k}">${d[0]} ${esc(d[1])}</button>`).join("")}<button data-lvmom="">Cancel</button></div></div>`;
  const keep=LV.slots[0]===LV.askAct&&SP.keeper;
  const list=Object.entries(LM_US).sort((a,b)=>keep?(a[0]==="save"?-1:b[0]==="save"?1:0):0);
  return `<div class="ask"><b>What did ${esc(LV.askAct)} do?</b><div class="chips">${list.map(([k,d])=>`<button data-lvmom="${k}">${d[0]} ${esc(d[1])}</button>`).join("")}<button data-lvmom="">Cancel</button></div><p class="hint" style="margin:6px 0 0">It goes in the live commentary for parents. It doesn't buzz their phones or change the score.</p></div>`}
// how many of each moment a player had in these games
function lmCounts(list){const out={};(list||[]).forEach(m=>((m.live&&m.live.events)||[]).forEach(e=>{if(e.k!=="act"||!e.n)return;const o=out[e.n]=out[e.n]||{};o[e.t]=(o[e.t]||0)+1}));return out}

// ---------- player cards: a football-card for each player, made from the stats on the site (25 Nov 2026) ----------
// Our own design (not any game's): the big number is the SHIRT NUMBER, never a rating, so no child is ranked on a public
// page. The card's colour goes by games played this season, so everyone can reach gold by turning up:
// bronze under 10 games, silver 10 to 24, gold 25 and up. Player of the month this season makes it a "Star" card.
// Scores-based numbers (goals, assists, clean sheets) are left off for visitors when the team keeps scores back.
const PC_TIERS={bronze:{a:"#E7B98A",b:"#9A6235",ink:"#2B1A0C",line:"#F6D7B5",name:"Bronze"},silver:{a:"#F1F4F6",b:"#9AA6AF",ink:"#1E262C",line:"#FFFFFF",name:"Silver"},gold:{a:"#FCE79A",b:"#C9962A",ink:"#2A1F05",line:"#FFF3C4",name:"Gold"},platinum:{a:"#E4EEF7",b:"#5F7A93",ink:"#0E1B28",line:"#FFFFFF",name:"Platinum"},star:{a:"#1C4A33",b:"#0B1F15",ink:"#F2C230",line:"#F2C230",name:"Star"}};
function pcPos(n,list){const c={};list.forEach(m=>((m.live&&m.live.events)||[]).forEach(e=>{if(e.k!=="ko"||!Array.isArray(e.line))return;const i=e.line.indexOf(n);if(i<0)return;const F=FORMS[e.form];if(!F)return;const l=F&&F.label&&F.label[i];if(l)c[l]=(c[l]||0)+1}));
  return Object.entries(c).sort((a,b)=>b[1]-a[1])[0]?.[0]||""}
function pcData(n){const list=seasonMatches(),o=playerStats(list)[n]||{apps:0,goals:0,assists:0,potm:0,gk:0,cs:0},lm=lmCounts(list)[n]||{},sc=!noGoals();
  const shown=new Set(mdShown().map(d=>d.id)),med=playerMedals(n).filter(x=>shown.has(x.id)).length,tpotm=seasonTournaments().filter(t=>t.potm===n).length;
  const S=[["GMS",o.apps||0]];
  if(RUGBY){if(sc)S.push(["TRY",o.goals||0],["PTS",o.pts||0]);S.push(["POT",(o.potm||0)+tpotm],["MED",med]);[["TKL",(lm.tackle||0)+(lm.save||0)],["BRK",lm.break||0],["TOV",lm.turnover||0],["CRY",lm.carry||0]].forEach(x=>S.length<6&&S.push(x))}
  else{if(sc)S.push(["GLS",o.goals||0],["AST",o.assists||0]);S.push(["POT",(o.potm||0)+tpotm],["MED",med]);
    const more=(o.gk?[sc?["CS",o.cs||0]:null,["SAV",lm.save||0]]:[]).concat([["TKL",(lm.tackle||0)+(lm.block||0)],["SKL",(lm.skill||0)+(lm.chance||0)]]).filter(Boolean);more.forEach(x=>S.length<6&&S.push(x))}
  const apps=o.apps||0,star=pomOf(n).some(x=>seasonOf(x.month+"-15")===season);
  const anon=pcAnon&&view==="cards"&&pcOpen===n;
  return {n,anon,num:numOf(n),pos:pcPos(n,list),tier:star?"star":apps>=30?"platinum":apps>=20?"gold":apps>=10?"silver":"bronze",stats:S.slice(0,6),apps,photo:anon?"":PHOTOS[n]||""}}
// hide name and photo (28 Dec 2026): a card to share outside the team shows the shirt number, never the name or photo
let pcAnon=false;
const pcCache={};
function pcImg(src){return new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=src})}
async function pcCanvas(d){const W=600,H=860,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d"),T=PC_TIERS[d.tier];
  try{await Promise.all(['120px "Archivo Black"','600 30px Archivo','800 30px Archivo'].map(f=>document.fonts&&document.fonts.load(f)))}catch(e){}
  const shape=(i)=>{const r=34,ch=70;x.beginPath();x.moveTo(i+ch,i);x.lineTo(W/2-60,i);x.quadraticCurveTo(W/2,i+26,W/2+60,i);x.lineTo(W-i-ch,i);x.lineTo(W-i,i+ch);x.lineTo(W-i,H-i-110);
    x.quadraticCurveTo(W-i,H-i-60,W-i-50,H-i-36);x.lineTo(W/2+20,H-i);x.lineTo(W/2-20,H-i);x.lineTo(i+50,H-i-36);x.quadraticCurveTo(i,H-i-60,i,H-i-110);x.lineTo(i,i+ch);x.closePath()};
  shape(6);const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,T.a);g.addColorStop(.55,T.b);g.addColorStop(1,T.a);x.fillStyle=g;x.fill();
  x.save();x.clip();x.globalAlpha=.09;x.strokeStyle=T.line;x.lineWidth=14;for(let k=-H;k<W+H;k+=46){x.beginPath();x.moveTo(k,0);x.lineTo(k+H*.6,H);x.stroke()}x.globalAlpha=1;
  const sh=x.createRadialGradient(W*.7,120,10,W*.7,120,420);sh.addColorStop(0,"rgba(255,255,255,.35)");sh.addColorStop(1,"rgba(255,255,255,0)");x.fillStyle=sh;x.fillRect(0,0,W,H);x.restore();
  shape(22);x.strokeStyle=T.line;x.lineWidth=3;x.globalAlpha=.8;x.stroke();x.globalAlpha=1;
  // photo or a big initial
  const px=230,py=74,pw=320,ph=330;
  if(d.photo){try{const im=await pcImg(d.photo),s=Math.max(pw/im.width,ph/im.height),w=im.width*s,h=im.height*s;x.save();x.beginPath();x.rect(px,py,pw,ph);x.clip();x.drawImage(im,px+(pw-w)/2,py+(ph-h)/2,w,h);
    const fd=x.createLinearGradient(0,py+ph*.6,0,py+ph);fd.addColorStop(0,"rgba(0,0,0,0)");fd.addColorStop(1,T.b);x.fillStyle=fd;x.fillRect(px,py,pw,ph);x.restore()}catch(e){d.photo=""}}
  if(!d.photo){x.fillStyle=T.ink;x.globalAlpha=.14;x.beginPath();x.arc(px+pw/2,py+ph/2-10,128,0,7);x.fill();x.globalAlpha=.85;x.textAlign="center";x.font='150px "Archivo Black", Arial';x.fillText(d.anon?"★":(d.n[0]||"?").toUpperCase(),px+pw/2,py+ph/2+42);x.globalAlpha=1}
  // number, position, crest
  x.textAlign="center";x.fillStyle=T.ink;x.font='118px "Archivo Black", Arial';x.fillText(String(d.num||"·"),130,190,180);
  x.font='800 40px Archivo, Arial';if(d.pos)x.fillText(d.pos,130,240,170);
  x.fillRect(80,262,100,3);
  try{const cr=await pcImg(CREST),h=96,w=Math.min(130,h*cr.width/cr.height);x.drawImage(cr,130-w/2,282,w,h)}catch(e){}
  // name
  x.font='64px "Archivo Black", Arial';let fs=64;const nm=d.anon?(d.num?"NUMBER "+d.num:"PLAYER"):d.n.toUpperCase();while(fs>34&&x.measureText(nm).width>W-90){fs-=2;x.font=`${fs}px "Archivo Black", Arial`}x.fillText(nm,W/2,478);
  x.globalAlpha=.55;x.fillRect(70,500,W-140,3);x.globalAlpha=1;
  // stats: two columns of three
  x.textAlign="left";d.stats.forEach(([l,v],i)=>{const col=i<3?0:1,row=i%3,cx=col?W/2+40:95,cy=572+row*76;x.font='54px "Archivo Black", Arial';x.fillText(String(v),cx,cy);const vw=x.measureText(String(v)).width;x.font='800 32px Archivo, Arial';x.fillText(l,cx+vw+14,cy-2)});
  x.globalAlpha=.55;x.fillRect(W/2-1,525,3,190);x.globalAlpha=1;
  // footer
  x.textAlign="center";x.font='800 26px Archivo, Arial';x.fillText(`${TEAM.name||""} ${TEAM.ageShort||TEAM.ageGroup||""}`.trim().toUpperCase(),W/2,770,W-140);
  x.font='600 22px Archivo, Arial';x.globalAlpha=.8;x.fillText(`${T.name.toUpperCase()} · ${season}`,W/2,802);x.globalAlpha=1;
  return c}
async function pcUrl(n){const d=pcData(n),k=JSON.stringify([d.num,d.pos,d.tier,d.stats,season,(d.photo||"").length,TEAM.name,d.anon]);if(pcCache[n]&&pcCache[n].k===k)return pcCache[n].u;
  const c=await pcCanvas(d),u=c.toDataURL("image/png");pcCache[n]={k,u};return u}
function pcTag(n,cls){return `<img class="pcimg ${cls||""}" data-pc="${esc(n)}" alt="${esc(n)}'s player card" width="300" height="430">`}
// fill in every card on the page once it's drawn (called at the end of render)
let pcBusy=false;
async function paintCards(){if(pcBusy)return;pcBusy=true;try{for(const el of document.querySelectorAll("img[data-pc]:not([src])")){try{el.src=await pcUrl(el.dataset.pc)}catch(e){}}}finally{pcBusy=false}
  if(document.querySelector("img[data-pc]:not([src])"))setTimeout(paintCards,50)}
async function pcShare(n){try{const im=await pcImg(await pcUrl(n)),c=document.createElement("canvas");c.width=760;c.height=1020;const x=c.getContext("2d"),col=TEAM.colours||{},g=x.createLinearGradient(0,0,0,1020);g.addColorStop(0,col.clubDeep||"#16239E");g.addColorStop(1,col.club||"#2235E8");x.fillStyle=g;x.fillRect(0,0,760,1020);x.drawImage(im,80,80,600,860);
  const blob=await new Promise(r=>c.toBlob(r,"image/png")),anon=pcAnon&&pcOpen===n,name=anon?"player-card.png":`${n.toLowerCase().replace(/[^a-z0-9]+/g,"-")}-player-card.png`,f=new File([blob],name,{type:"image/png"});
  if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f],title:anon?"Player card":`${n}'s player card`});return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast("Card downloaded.")}catch(e){toast("Couldn't make the picture on this phone.")}}
let pcOpen=null;
function cardsView(){const sq=players.filter(inGames).sort((a,b)=>(+a.num||99)-(+b.num||99)||a.name.localeCompare(b.name));
  if(pcOpen&&sq.some(p=>p.name===pcOpen))return `<div class="stack"><button class="btn ghost" data-pcback style="align-self:flex-start">← All cards</button>
    <section class="card stack" style="align-items:center">${pcTag(pcOpen,"big")}${pcAnon?`<p class="hint" style="margin:0;text-align:center">Name and photo hidden, for sharing outside the team.</p>`:""}<div class="btns" style="justify-content:center"><button class="btn gold" data-pcshare="${esc(pcOpen)}">Share or save the card</button><button class="btn ghost" data-pcanon aria-pressed="${pcAnon}">${pcAnon?"👁️ Show name and photo":"🙈 Hide name and photo"}</button><button class="btn ghost" data-player="${esc(pcOpen)}">${esc(pcOpen)}'s page</button></div></section></div>`;
  return `<div class="stack"><section class="card"><h2 style="margin-top:0">🃏 Player cards · ${esc(season)}</h2>
    <p class="hint" style="margin:0">A card for every ${esc(PL.replace(/s$/,""))}, made from this season's games. The big number is the shirt number. Cards go <b>bronze</b>, then <b>silver</b> at 10 games, <b>gold</b> at 20 and <b>platinum</b> at 30, and a player of the month gets a <b>Star</b> card. Tap a card to share it.</p></section>
    <div class="pcgrid">${sq.map(p=>`<button class="pcbtn" data-pcopen="${esc(p.name)}">${pcTag(p.name)}</button>`).join("")||`<div class="card empty">No players yet.</div>`}</div></div>`}
function pcPlayerCard(n){if(!gameName(n))return "";return `<section class="card stack pcside"><h3 style="margin:0">🃏 Player card</h3><button class="pcbtn" data-pcopen="${esc(n)}">${pcTag(n)}</button><div class="btns"><button class="btn ghost" data-pcshare="${esc(n)}">Share or save</button></div></section>`}

// ---------- certificates: printable certificates when a player reaches a level (25 Nov 2026) ----------
// The levels are the team's own (public.team_prefs 'certs', supabase/44_coach_extras.sql; the defaults below until a coach
// changes them). Everyone sees a player's certificates on their page and can print them. Score-based ones (goals,
// hat-tricks, assists, clean sheets) are left out for visitors when the team keeps scores back, like the medals, and
// training ones are for coaches only (attendance is coaches-only data). A coach can also make one by hand (Most improved...).
const CT_DEF={apps:[1,10,25,50,100],goals:[1,5,10,25,50],assists:[5,10,25],cs:[1,5,10],train:[10,25,50],hat:true,potm:true,pom:true,tour:true};
let CTP=null,CT_ON=false;
async function loadCertPrefs(){CTP=null;CT_ON=false;if(!sb)return;try{const {data,error}=await sb.from("team_prefs").select("k,v");if(error)return;CT_ON=true;const r=(data||[]).find(x=>x.k==="certs");if(r)CTP=r.v}catch(e){}}
const ctLv=()=>Object.assign({},CT_DEF,CTP||{});
const ctN=k=>(ctLv()[k]||[]).map(Number).filter(x=>x>0).sort((a,b)=>a-b);
const ctTeam=()=>`${TEAM.name||""}${TEAM.ageShort||TEAM.ageGroup?` ${TEAM.ageShort||TEAM.ageGroup}`:""}`;
function certsFor(n){const out=[],L=ctLv(),sc=!noGoals(),games=sortMatches(matches.filter(m=>counted(m)&&!m.practice&&!isFixture(m)));let apps=0,goals=0,ast=0,cs=0;
  const add=(id,title,line,date)=>out.push({id,title,line,date:date||""}),cross=(was,now,lv)=>lv.filter(t=>t>was&&t<=now);
  games.forEach(m=>{const pl=played(m);const on=n in pl&&m.apps!==false||(m.apps===false&&(+pl[n]>0||m.potm===n));
    if(on){const was=apps;apps++;cross(was,apps,ctN("apps")).forEach(t=>add("apps"+t,t===1?"First game":`${t} games`,t===1?`for playing ${PRN.p} first game for ${ctTeam()}`:`for playing ${t} games for ${ctTeam()}`,m.date))}
    const g=+pl[n]||0;if(g&&sc){const was=goals;goals+=g;cross(was,goals,ctN("goals")).forEach(t=>add("goals"+t,t===1?`First ${SP.goal}`:`${t} ${SP.goals}`,t===1?`for scoring ${PRN.p} first ${SP.goal} for ${ctTeam()}`:`for scoring ${t} ${SP.goals} for ${ctTeam()}`,m.date));
      if(L.hat&&g>=3&&!RUGBY)add("hat:"+m.id,"Hat-trick",`for scoring a hat-trick ${m.ha==="A"?"at":"against"} ${m.opp||"the opposition"}`,m.date)}
    const a=+assistsOf(m)[n]||0;if(a&&sc&&!RUGBY){const was=ast;ast+=a;cross(was,ast,ctN("assists")).forEach(t=>add("ast"+t,`${t} assists`,`for setting up ${t} goals for ${ctTeam()}`,m.date))}
    const k=keepersOf(m);if(sc&&n in k&&+k[n]){const was=cs;cs++;cross(was,cs,ctN("cs")).forEach(t=>add("cs"+t,t===1?"First clean sheet":`${t} clean sheets`,t===1?`for keeping ${PRN.p} first clean sheet`:`for keeping ${t} clean sheets`,m.date))}
    if(L.potm&&m.potm===n)add("potm:"+m.id,POTM.charAt(0).toUpperCase()+POTM.slice(1),`for being ${POTM} ${m.ha==="A"?"at":"against"} ${m.opp||"the opposition"}`,m.date)});
  if(L.pom)pomOf(n).forEach(x=>add("pom:"+x.month,"Player of the month",`for being player of the month for ${pomLabel(x.month)}`,x.month+"-28"));
  if(L.tour)tournaments.forEach(t=>{const inIt=tSquad(t).includes(n)||tGames(t).some(m=>n in played(m));if(!inIt)return;
    if(/^(winners|plate winners|shield winners|cup winners)/i.test(t.trophy||""))add("tour:"+t.id,t.trophy,`for winning the ${t.name||"tournament"} (${t.trophy.toLowerCase()})`,t.date);
    if(t.potm===n)add("tpot:"+t.id,"Player of the tournament",`for being player of the tournament at the ${t.name||"tournament"}`,t.date)});
  if(canWrite&&ATT){const days=Object.keys(ATT).filter(d=>ATT[d].includes(n)).sort();ctN("train").forEach(t=>{if(days.length>=t)add("train"+t,`${t} training sessions`,`for coming to ${t} training sessions`,days[t-1])})}
  return out.sort((a,b)=>(b.date||"").localeCompare(a.date||""))}
async function ctCanvas(name,title,line,date){const W=1754,H=1240,c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d"),col=TEAM.colours||{},club=col.club||"#13804A",gold=col.gold||"#F2C230";
  try{await Promise.all(['90px "Archivo Black"','600 40px Archivo','100px "Luckiest Guy"'].map(f=>document.fonts&&document.fonts.load(f)))}catch(e){}
  x.fillStyle="#FFFDF7";x.fillRect(0,0,W,H);x.strokeStyle=club;x.lineWidth=34;x.strokeRect(40,40,W-80,H-80);x.strokeStyle=gold;x.lineWidth=8;x.strokeRect(84,84,W-168,H-168);
  [[110,110],[W-110,110],[110,H-110],[W-110,H-110]].forEach(([a,b])=>{x.fillStyle=gold;x.beginPath();x.arc(a,b,16,0,7);x.fill()});
  try{const cr=await pcImg(CREST),h=200,w=h*cr.width/cr.height;x.drawImage(cr,W/2-w/2,130,w,h)}catch(e){}
  x.textAlign="center";x.fillStyle=club;x.font='92px "Archivo Black", Arial';x.fillText("CERTIFICATE",W/2,430);
  x.fillStyle="#3B3B3B";x.font='600 36px Archivo, Arial';x.fillText("O F   A C H I E V E M E N T",W/2,486);
  x.font='600 38px Archivo, Arial';x.fillText("This is awarded to",W/2,590);
  x.fillStyle=club;let fs=128;x.font=`${fs}px "Luckiest Guy", "Archivo Black", Arial`;while(fs>60&&x.measureText(name).width>W-400){fs-=4;x.font=`${fs}px "Luckiest Guy", "Archivo Black", Arial`}x.fillText(name,W/2,730);
  x.fillStyle=gold;x.fillRect(W/2-300,760,600,6);
  x.fillStyle="#1E1E1E";x.font='800 54px Archivo, Arial';x.fillText(title,W/2,850,W-300);
  x.font='500 40px Archivo, Arial';const words=line.split(" ");let ln="",y=920;words.forEach(w=>{const t=ln?ln+" "+w:w;if(x.measureText(t).width>W-420){x.fillText(ln,W/2,y);ln=w;y+=52}else ln=t});if(ln)x.fillText(ln,W/2,y);
  x.strokeStyle="#555";x.lineWidth=2;x.beginPath();x.moveTo(300,1050);x.lineTo(760,1050);x.moveTo(W-760,1050);x.lineTo(W-300,1050);x.stroke();
  x.fillStyle="#555";x.font='600 30px Archivo, Arial';x.fillText("Coach",530,1090);x.fillText(date?ukDate(date+"T12:00:00"):"Date",W-530,1090);
  x.fillStyle=club;x.font='800 30px Archivo, Arial';x.fillText(ctTeam().toUpperCase(),W/2,1150);
  return c}
async function ctOut(name,title,line,date,how){try{const c=await ctCanvas(name,title,line,date),fn=`${name}-${title}`.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+".png";
  if(how==="print"){const u=c.toDataURL("image/png"),f=document.createElement("iframe");f.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0";document.body.appendChild(f);
    const d=f.contentWindow.document;d.open();d.write(`<!doctype html><title>${esc(name)} certificate</title><style>@page{size:A4 landscape;margin:0}html,body{margin:0}img{width:100%;height:100vh;object-fit:contain;display:block}</style><img src="${u}">`);d.close();
    const go=()=>{try{f.contentWindow.focus();f.contentWindow.print()}catch(e){}setTimeout(()=>f.remove(),60000)};const im=d.querySelector("img");if(im.complete)setTimeout(go,100);else im.onload=go;return}
  const blob=await new Promise(r=>c.toBlob(r,"image/png")),file=new File([blob],fn,{type:"image/png"});
  if(how==="share"&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:`${name}'s certificate`});return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast("Certificate downloaded.")}catch(e){toast("Couldn't make the certificate on this phone.")}}
const ctBtns=(n,c)=>`<button class="mini" data-ct="print" data-ctn="${esc(n)}" data-ctid="${esc(c.id)}">🖨️ Print</button><button class="mini" data-ct="share" data-ctn="${esc(n)}" data-ctid="${esc(c.id)}">Save</button>`;
function ctPlayerCard(n){const L=certsFor(n);if(!L.length)return "";const show=L.slice(0,6);
  return `<section class="card"><h3>📜 Certificates</h3>${show.map(c=>`<div class="ctrow"><span><b>${esc(c.title)}</b><span class="hint"> · ${esc(c.date?shortDate(c.date):"")}</span></span><span class="btns">${ctBtns(n,c)}</span></div>`).join("")}
    ${L.length>show.length?`<div class="btns" style="margin-top:8px"><button class="mini" data-view="certs" data-ctp="${esc(n)}">All ${L.length} certificates</button></div>`:""}<p class="hint" style="margin:8px 0 0">Print on A4, landscape.</p></section>`}
const shortDate=d=>{const x=new Date(String(d).slice(0,10)+"T12:00:00");return isNaN(x)?"":ukDate(x)};
let ctPlayer="",ctEditLv=false,ctCustom=null;
function certsView(){const sq=players.filter(inGames).sort((a,b)=>a.name.localeCompare(b.name));
  if(ctPlayer){const L=certsFor(ctPlayer);return `<div class="stack"><button class="btn ghost" data-ctback style="align-self:flex-start">← All certificates</button>
    <section class="card"><h2 style="margin-top:0">📜 ${esc(ctPlayer)}'s certificates</h2>${L.length?L.map(c=>`<div class="ctrow"><span><b>${esc(c.title)}</b><span class="hint"> · ${esc(c.line)} · ${esc(shortDate(c.date))}</span></span><span class="btns">${ctBtns(ctPlayer,c)}</span></div>`).join(""):`<p class="hint">None yet.</p>`}</section></div>`}
  const since=new Date();since.setDate(since.getDate()-30);const from=since.toLocaleDateString("en-CA");
  const recent=[];sq.forEach(p=>certsFor(p.name).forEach(c=>{if((c.date||"")>=from)recent.push(Object.assign({n:p.name},c))}));recent.sort((a,b)=>b.date.localeCompare(a.date));
  const L=ctLv(),lvRow=(k,t,why)=>`<label class="f">${t}${why?` <span class="hint">${why}</span>`:""}<input type="text" data-ctlv="${k}" value="${esc(ctN(k).join(", "))}" inputmode="numeric"></label>`,tick=(k,t)=>`<label class="chk"><input type="checkbox" data-ctlv="${k}"${L[k]?" checked":""}> ${t}</label>`;
  return `<div class="stack"><section class="card"><h2 style="margin-top:0">📜 Certificates</h2><p class="hint" style="margin:0">A certificate is ready to print whenever a ${esc(PL.replace(/s$/,""))} reaches one of the team's levels. Families can print them from their ${esc(PRN.kid)}'s page too.</p></section>
    <section class="card"><h3>Earned in the last 30 days</h3>${recent.length?recent.map(c=>`<div class="ctrow"><span><b>${esc(c.n)}</b>: ${esc(c.title)}<span class="hint"> · ${esc(shortDate(c.date))}</span></span><span class="btns">${ctBtns(c.n,c)}</span></div>`).join(""):`<p class="hint">Nothing new in the last 30 days.</p>`}</section>
    <section class="card"><h3>Every ${esc(PL.replace(/s$/,""))}</h3><div class="chips drchips">${sq.map(p=>`<button data-ctp="${esc(p.name)}">${esc(p.name)} (${certsFor(p.name).length})</button>`).join("")}</div></section>
    ${canWrite?`<section class="card stack"><h3 style="margin:0">Make one by hand</h3><p class="hint" style="margin:0">For end-of-season awards and anything else: Most improved, Coaches' award, Best attitude…</p>
      <div class="grid2"><label class="f">${esc(PL.replace(/s$/,"").replace(/^./,c=>c.toUpperCase()))}<select id="ctcN">${sq.map(p=>`<option>${esc(p.name)}</option>`).join("")}</select></label><label class="f">Award<input type="text" id="ctcT" maxlength="60" placeholder="Most improved player" list="ctcL"><datalist id="ctcL">${["Most improved player","Coaches' player of the season","Players' player of the season","Parents' player of the season","Top goalscorer","Best attitude","Golden boot","Golden glove","Clubman award","Effort award"].map(t=>`<option>${t}</option>`).join("")}</datalist></label></div>
      <label class="f">Words under the award<input type="text" id="ctcW" maxlength="140" value="for a brilliant ${esc(season)} season"></label><label class="f">Date<input type="date" id="ctcD" value="${todayLocal()}"></label>
      <div class="btns"><button class="btn gold" data-ctc="print">🖨️ Print</button><button class="btn ghost" data-ctc="share">Save</button></div></section>
    <section class="card stack"><h3 style="margin:0">The team's levels</h3>${CT_ON?"":cnOff("Changing the levels")}
      ${ctEditLv&&CT_ON?`<p class="hint" style="margin:0">Numbers separated by commas. Leave a box empty to switch that one off.</p>${lvRow("apps","Games played")}${lvRow("goals",SP.Goals,TEAM.publicScores===false?"(coaches and the player's page only when scores are shown)":"")}${RUGBY?"":lvRow("assists","Assists")}${SP.keeper?lvRow("cs","Clean sheets"):""}${lvRow("train","Training sessions","(coaches only)")}
        ${RUGBY?"":tick("hat","Hat-tricks")}${tick("potm",POTM.charAt(0).toUpperCase()+POTM.slice(1))}${tick("pom","Player of the month")}${tick("tour","Tournament winners and player of the tournament")}
        <div class="btns"><button class="btn gold" id="ctSave">Save levels</button><button class="btn ghost" id="ctCancel">Cancel</button><button class="btn ghost" id="ctReset">Back to the usual levels</button></div>`
      :`<p class="hint" style="margin:0">Games: ${ctN("apps").join(", ")||"off"} · ${SP.Goals}: ${ctN("goals").join(", ")||"off"}${RUGBY?"":` · Assists: ${ctN("assists").join(", ")||"off"}`}${SP.keeper?` · Clean sheets: ${ctN("cs").join(", ")||"off"}`:""} · Training: ${ctN("train").join(", ")||"off"}${!RUGBY&&L.hat?" · every hat-trick":""}${L.potm?` · every ${esc(POTM)}`:""}${L.pom?" · player of the month":""}${L.tour?" · tournament winners":""}</p>${CT_ON?`<div class="btns"><button class="btn ghost" id="ctEdit">Change the levels</button></div>`:""}`}</section>`:""}</div>`}

// ---------- team update: a coach types a short message and sends it to every family's phone (14 Dec 2026) ----------
// Two steps so it isn't sent by accident or too often: write it, then check how it looks on a phone and press Send.
// It's saved as a noticeboard notice for every family (so it's on the site too, for a week) and pushed through
// notify {notice}. Team-wide notices are capped at TU_MAX a day across all the coaches (it counts today's notices
// for every family, so a noticeboard post counts too). Notes for one family aren't capped.
const TU_MAX=3;let TU={step:"write",text:"",busy:false};
const tuToday=()=>(NT||[]).filter(x=>!x.player&&new Date(x.created).toLocaleDateString("en-CA")===todayLocal()).length;
const tuLeft=()=>Math.max(0,TU_MAX-tuToday());
function tuSplit(s){s=String(s||"").replace(/\s+\n/g,"\n").trim();const one=s.replace(/\s+/g," ");if(one.length<=80&&!s.includes("\n"))return {title:one,body:""};
  const first=((s.match(/^[^\n]*?[.!?](?=\s)|^[^\n]*/)||[""])[0]).trim();if(first.length>=4&&first.length<=80)return {title:first,body:s.slice(first.length).trim()};
  return {title:one.slice(0,78).replace(/\s+\S*$/,"")+"…",body:s}}
function tuBody(){const left=tuLeft(),who=esc(TEAM.name||"Your team");
  if(!NT_ON)return `<div class="apbell">📲</div><div class="kick">Team updates</div>${cnOff("Team updates")}<div class="btns apbtns"><button class="btn ghost" data-tu="close">Close</button></div>`;
  if(!CFG.vapidPublicKey)return `<div class="apbell">📲</div><div class="kick">Team updates</div><p class="hint">Phone alerts aren't switched on for this team yet, so a team update can't be sent. Ask ${esc(TEAM.supportName||"Touchline Tales")} to turn them on.</p><div class="btns apbtns"><button class="btn ghost" data-tu="close">Close</button></div>`;
  if(TU.step==="done")return `<div class="apbell">✅</div><div class="kick">Sent</div><p>${esc(TU.msg||"")}</p><p class="hint">It's on the Noticeboard too, for a week.</p><div class="btns apbtns"><button class="btn gold" data-tu="close">Done</button><button class="btn ghost" data-tu="board">See the Noticeboard</button></div>`;
  if(!left&&TU.step!=="done")return `<div class="apbell">⏸️</div><div class="kick">That's ${TU_MAX} today</div><p>The team has had ${TU_MAX} updates today, which is the most we send in a day so families keep their alerts switched on.</p><p class="hint">You can still put it on the Noticeboard without a push, or send it tomorrow. A note for one family isn't limited.</p><div class="btns apbtns"><button class="btn gold" data-tu="board">Open the Noticeboard</button><button class="btn ghost" data-tu="close">Close</button></div>`;
  if(TU.step==="check"){const p=tuSplit(TU.text),b=p.body.length>170?p.body.slice(0,168).replace(/\s+\S*$/,"")+"…":p.body;
    return `<div class="kick">Step 2 of 2: check it</div><p class="apnext">This is how it will look on families' phones:</p>
      <div class="tuphone"><div class="tuhd"><img src="${CREST}" alt=""><span>${who}</span><em>now</em></div><b>📣 ${esc(p.title)}</b><span>${esc(b||`From the ${TEAM.name||"team"} coaches.`)}</span></div>
      <p class="hint" style="text-align:left">It goes to every phone with alerts on for ${who}, and goes on the Noticeboard for a week. You can't take a push back once it's sent. ${left-1?`After this, ${left-1} more can go today.`:"This is the last one that can go today."}</p>
      <div class="btns apbtns"><button class="btn gold" data-tu="send"${TU.busy?" disabled":""}>${TU.busy?"Sending…":"📲 Send to families now"}</button><button class="btn ghost" data-tu="back"${TU.busy?" disabled":""}>Back to change it</button></div>`}
  return `<div class="kick">📲 Send a team update</div><p class="apnext" style="font-weight:400">Step 1 of 2: write it. It goes to every family's phone as an alert.</p>
    <label class="f" style="text-align:left">Your update<textarea id="tuText" rows="4" maxlength="300" placeholder="e.g. Training is off tonight, the pitch is frozen. See you Saturday!">${esc(TU.text)}</textarea></label>
    <p class="hint" style="text-align:left;margin:4px 0 0"><span id="tuCount">${TU.text.length}</span>/300 · First names only. ${left} of ${TU_MAX} team updates left today.</p>
    <div class="btns apbtns"><button class="btn gold" data-tu="next">Next: check it</button><button class="btn ghost" data-tu="close">Cancel</button></div>`}
function tuHomeCard(){if(!canWrite||!crCan("tupd")||!NT_ON||!CFG.vapidPublicKey)return "";
  return `<section class="card tucard"><div><b>📲 Send a team update</b><span class="hint">Type a message and it goes to every family's phone as an alert.</span></div><button class="btn gold" data-view="tupd">Write one</button></section>`}
async function tuOpen(){TU={step:"write",text:"",busy:false};if(NT===null&&sb)await loadNotices();tuShow();const ta=document.querySelector("#tuText");if(ta)ta.focus()}
function tuShow(){let el=document.querySelector(".tupop");
  if(!el){el=document.createElement("div");el.className="mdpop alpop tupop";el.setAttribute("role","dialog");el.setAttribute("aria-modal","true");el.setAttribute("aria-label","Send a team update");
    el.innerHTML=`<div class="mdpop-in"><button class="apx" data-tu="close" aria-label="Close">✕</button><div class="tubody"></div></div>`;document.body.appendChild(el);
    el.addEventListener("click",e=>{if(e.target===el){if(!TU.busy&&!TU.text)el.remove();return}const b=e.target.closest("[data-tu]");if(b)tuAct(b.dataset.tu)});
    el.addEventListener("input",e=>{if(e.target.id==="tuText"){TU.text=e.target.value;const c=el.querySelector("#tuCount");if(c)c.textContent=TU.text.length}})}
  el.querySelector(".tubody").innerHTML=tuBody()}
async function tuAct(a){const el=document.querySelector(".tupop");
  if(a==="close"){if(TU.busy)return;if(el)el.remove();if(TU.step==="done"&&view==="home")render();return}
  if(a==="board"){if(el)el.remove();setView("notices");return}
  if(a==="back"){TU.step="write";tuShow();return}
  if(a==="next"){TU.text=String(TU.text||"").trim();if(TU.text.length<3){toast("Type your update first.");return}TU.step="check";tuShow();return}
  if(a==="send"){if(TU.busy)return;await loadNotices();if(!tuLeft()){TU.step="write";tuShow();return}
    const p=tuSplit(TU.text),exp=new Date(Date.now()+7*864e5).toLocaleDateString("en-CA"),
      row={id:`${Date.now().toString(36)}-update`,kind:"news",title:p.title,body:p.body,player:null,expires:exp,pinned:false,author:myCoachEmail(),created:new Date().toISOString()};
    TU.busy=true;tuShow();const {error}=await sb.from("team_notices").insert(row);
    if(error){TU.busy=false;tuShow();toast("Couldn't send it. Check your signal and try again.");return}
    const r=await alSend({notice:row.id});TU.busy=false;await loadNotices();
    TU.msg=r==null?"It's on the Noticeboard, but the phone alert didn't go. Try again in a minute, or let us know if it keeps happening.":r>0?`Your update went to ${r} phone${r===1?"":"s"}.`:"It's on the Noticeboard. No phones have alerts on yet, so there was no one to send it to.";
    TU.step="done";tuShow();return}}

// ---------- messages between a family and the coaches (15 Dec 2026) ----------
// public.family_messages (supabase/52_family_messages.sql): one conversation per child. A phone signed in with that child's
// family code writes as the family; every coach of the team reads it all and can reply. Nobody else can read it.
// A new message pushes through notify {msg}: to the coaches' phones, or to that family's phones (one buzz per 5 minutes).
// Coaches can switch messages off for the team (team_prefs 'msgs' {off:true}). "Seen" is kept on each phone.
let MX=[],MX_ON=false,MX_OFF=false,mxThread=null,mxKid=null,mxBusy=false,mxDraft="";
async function loadMsgs(){MX=[];MX_ON=false;if(!sb||!me)return;
  try{const [a,b]=await Promise.all([sb.from("family_messages").select("id,player,from_coach,author,body,created").order("created",{ascending:true}).limit(800),sb.from("team_prefs").select("v").eq("k","msgs").maybeSingle()]);
    if(a.error)return;MX_ON=true;MX=a.data||[];MX_OFF=!!(b&&!b.error&&b.data&&b.data.v&&b.data.v.off)}catch(e){}}
const mxSeenAll=()=>{try{return JSON.parse(localStorage.getItem(SK+".mxSeen")||"{}")}catch(e){return {}}};
function mxMarkSeen(p){const s=mxSeenAll(),last=MX.filter(x=>x.player===p).map(x=>x.created).sort().pop();if(!last||s[p]===last)return;s[p]=last;try{localStorage.setItem(SK+".mxSeen",JSON.stringify(s))}catch(e){}}
// messages from the other side that this phone hasn't seen yet
const mxUnread=p=>{const s=mxSeenAll();return MX.filter(x=>(p==null||x.player===p)&&x.from_coach!==canWrite&&(!s[x.player]||x.created>s[x.player])).length};
const mxCanUse=()=>MX_ON&&(canWrite||(!MX_OFF&&myKids().length>0));
const mxTime=c=>{const d=new Date(c);return isNaN(d)?"":(d.toLocaleDateString("en-CA")===todayLocal()?"":ukDate(d)+", ")+d.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})};
const mxWho=x=>!x.from_coach?(canWrite?`${esc(x.player)}'s family`:"You"):canWrite?(x.author===myCoachEmail()?"You":esc(String(x.author||"A coach").split("@")[0])):"Coaches";
function mxHomeCard(){if(!mxCanUse())return "";const n=mxUnread(null);
  if(canWrite)return n?`<section class="card tucard"><div><b>💬 ${n} new message${n>1?"s":""} from families</b><span class="hint">Only the coaches can read them.</span></div><button class="btn gold" data-view="msgs">Read</button></section>`:"";
  return `<section class="card tucard"><div><b>💬 ${n?`${n} new message${n>1?"s":""} from the coaches`:"Message the coaches"}</b><span class="hint">${n?"Tap to read and reply.":`Can't make it, running late, a question? It goes to all the team's coaches.`}</span></div><button class="btn ${n?"gold":"ghost"}" data-view="msgs">${n?"Read":"Write"}</button></section>`}
function mxBubbles(L){return L.length?`<div class="mxlist">${L.map(x=>`<div class="mxb${x.from_coach===canWrite?" me":""}"><div class="mxw">${mxWho(x)} · ${esc(mxTime(x.created))}</div><div class="mxt">${esc(x.body)}</div>${canWrite?`<button class="mxdel" data-mxdel="${x.id}" aria-label="Delete this message">Delete</button>`:""}</div>`).join("")}</div>`:`<div class="empty" style="padding:14px 0">No messages yet.</div>`}
function mxBox(p){return `<label class="f" style="margin-top:10px">${canWrite?`Reply to ${esc(p)}'s family`:"Your message"}<textarea id="mxText" rows="3" maxlength="1000" placeholder="${canWrite?"e.g. Thanks for letting us know, hope she feels better soon.":`e.g. ${esc(p)} has a cold and won't make training tonight.`}">${esc(mxDraft)}</textarea></label>
  <div class="btns"><button class="btn gold" id="mxSend" data-mxp="${esc(p)}"${mxBusy?" disabled":""}>${mxBusy?"Sending…":"Send"}</button></div>`}
function msgsView(){const head=`<h2 style="margin:0">💬 Messages</h2>`;
  if(!MX_ON)return `<div class="stack"><section class="card">${head}${canWrite?cnOff("Messages"):myKids().length?`<p class="hint">Messages aren't switched on for this team yet.</p>`:`<p>Sign in with your ${esc(PRN.kid)}'s family code to message the coaches.</p><div class="btns"><button class="btn gold" data-view="parents">Sign in with a family code</button></div>`}</section></div>`;
  if(!canWrite){const kids=myKids();if(!mxKid||!kids.includes(mxKid))mxKid=kids[0];
    if(MX_OFF)return `<div class="stack"><section class="card">${head}<p>The coaches have switched messages off for this team. Please get in touch with them the usual way.</p></section></div>`;
    const L=MX.filter(x=>x.player===mxKid);mxMarkSeen(mxKid);
    return `<div class="stack"><section class="card">${head}<p class="hint" style="margin:6px 0 0">Messages go to all of the team's coaches, and only they and your family can read them. Something urgent on match day? Ring the coach.</p>
      ${kids.length>1?`<div class="chips drchips" style="margin-top:8px">${kids.map(k=>`<button data-mxkid="${esc(k)}" aria-pressed="${k===mxKid}">${esc(k)}${mxUnread(k)?" •":""}</button>`).join("")}</div>`:""}</section>
      <section class="card">${mxBubbles(L)}${mxBox(mxKid)}</section></div>`}
  if(mxThread){const L=MX.filter(x=>x.player===mxThread);mxMarkSeen(mxThread);
    return `<div class="stack"><section class="card"><button class="mini" data-mxback="1">← All messages</button><h2 style="margin:8px 0 0">💬 ${esc(mxThread)}'s family</h2><p class="hint" style="margin:4px 0 0">Every coach of the team can read and reply to this. Only this family sees your replies.</p></section>
      <section class="card">${mxBubbles(L)}${mxBox(mxThread)}</section></div>`}
  const by={};MX.forEach(x=>{by[x.player]=x});const threads=Object.values(by).sort((a,b)=>b.created.localeCompare(a.created)),sq=players.filter(p=>p.current).map(p=>p.name).sort();
  return `<div class="stack"><section class="card">${head}<p class="hint" style="margin:6px 0 0">Families signed in with their family code can message the coaches here. Every coach sees every message, and each family only sees their own.</p>
      ${MX_OFF?`<p class="note" style="margin-top:8px"><b>Messages are switched off.</b> Families can't send new ones.</p>`:""}</section>
    <section class="card">${threads.length?threads.map(x=>{const n=mxUnread(x.player);return `<button class="mxrow" data-mxopen="${esc(x.player)}"><b>${esc(x.player)}'s family${n?` <span class="pill">${n} new</span>`:""}</b><span>${x.from_coach?"Coach: ":""}${esc(clip(x.body,90))}</span><em>${esc(mxTime(x.created))}</em></button>`}).join(""):`<div class="empty">No messages yet. Families see a "Message the coaches" button once they sign in with their family code.</div>`}</section>
    <section class="card"><label class="f">Message a family<select id="mxNew"><option value="">Pick a ${esc(PL.replace(/s$/,""))}…</option>${sq.map(n=>`<option>${esc(n)}</option>`).join("")}</select></label>
      ${crCan("setup")?`<label class="chk" style="margin-top:8px"><input type="checkbox" id="mxOn"${MX_OFF?"":" checked"}> Let families message the coaches</label>`:""}</section></div>`}
document.addEventListener("input",e=>{if(e.target.id==="mxText")mxDraft=e.target.value});
document.addEventListener("change",async e=>{const t=e.target;if(view!=="msgs")return;
  if(t.id==="mxNew"&&t.value){mxThread=t.value;mxDraft="";render();return}
  if(t.id==="mxOn"&&canWrite){const off=!t.checked;const {error}=await sb.from("team_prefs").upsert({k:"msgs",v:{off},updated:new Date().toISOString()});if(error){toast("Couldn't change that. Try again.");t.checked=!off;return}MX_OFF=off;toast(off?"Messages switched off. Families can't send new ones.":"Messages switched on.");render()}});
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b||view!=="msgs")return;const d=b.dataset;
  if(d.mxkid){mxKid=d.mxkid;mxDraft="";render();return}
  if(d.mxopen){mxThread=d.mxopen;mxDraft="";render();window.scrollTo({top:0});return}
  if(d.mxback){mxThread=null;mxDraft="";render();return}
  if(d.mxdel&&canWrite){if(!confirm("Delete this message for everyone?"))return;const {error}=await sb.from("family_messages").delete().eq("id",+d.mxdel);if(error){toast("Couldn't delete it.");return}MX=MX.filter(x=>x.id!==+d.mxdel);render();return}
  if(b.id==="mxSend"&&!mxBusy){const p=d.mxp,text=String(mxDraft||"").trim();if(text.length<2){toast("Type your message first.");return}
    if(!canWrite&&MX_OFF){toast("The coaches have switched messages off.");return}
    const row=canWrite?{player:p,body:text,from_coach:true,author:myCoachEmail()}:{player:p,body:text};
    mxBusy=true;render();const {data,error}=await sb.from("family_messages").insert(row).select().single();mxBusy=false;
    if(error){render();toast("Couldn't send it. Check your signal and try again.");return}
    mxDraft="";MX.push(data);render();const f=$("#mxText");if(f)f.blur();alSend({msg:data.id});return}});
// new messages while the page is open: look again when the phone comes back to it
document.addEventListener("visibilitychange",async()=>{if(document.visibilityState!=="visible"||!mxCanUse())return;const n=MX.length;await loadMsgs();if(MX.length!==n&&(view==="msgs"||view==="home"))render()});

// ---------- noticeboard: announcements from the coaches, with a push to phones (25 Nov 2026) ----------
// public.team_notices (supabase/44_coach_extras.sql). A note for everyone shows on the home page and the Noticeboard
// for anyone who opens the site; a note for one family only reaches the coaches and the phones signed in with that
// child's family code (the database checks it). "Send to phones" asks the notify function to push it once.
const NT_KINDS={news:["📣","News"],cancel:["🚫","Cancelled or changed"],kit:["👕","Kit"],event:["🎉","Event"],reminder:["⏰","Reminder"]};
let NT=null,NT_ON=false,ntEdit=null,ntBusy=false;
async function loadNotices(){NT=null;NT_ON=false;if(!sb)return;try{const {data,error}=await sb.from("team_notices").select("*").order("created",{ascending:false}).limit(60);if(error)return;NT_ON=true;NT=data||[]}catch(e){}}
const ntLive=x=>!x.expires||x.expires>=todayLocal();
function ntRow(x,full){const k=NT_KINDS[x.kind]||NT_KINDS.news;
  return `<div class="ntrow${x.pinned?" pin":""}"><div class="ntic">${k[0]}</div><div style="min-width:0"><b>${esc(x.title)}</b>${x.player?` <span class="pill">For ${esc(x.player)}'s family</span>`:""}${x.pinned?` <span class="pill">📌 Pinned</span>`:""}
    ${x.body?`<p style="margin:4px 0 0;white-space:pre-wrap">${esc(full?x.body:clip(x.body,180))}</p>`:""}<span class="hint">${esc(shortDate(x.created))}${x.expires?` · until ${esc(shortDate(x.expires))}`:""}</span>
    ${canWrite&&full?`<div class="btns" style="margin-top:6px"><button class="mini" data-ntedit="${esc(x.id)}">Edit</button><button class="mini" data-ntdel="${esc(x.id)}">Delete</button>${x.player?"":`<button class="mini" data-ntpin="${esc(x.id)}">${x.pinned?"Unpin":"Pin to the top"}</button>`}</div>`:""}</div></div>`}
function ntHomeCard(){if(!NT_ON||!NT)return "";const L=NT.filter(ntLive).sort((a,b)=>(b.pinned-a.pinned)||b.created.localeCompare(a.created)).slice(0,2);if(!L.length)return "";
  return `<section class="card ntcard"><div class="row" style="justify-content:space-between;gap:8px"><h3 style="margin:0">📌 Noticeboard</h3><button class="mini" data-view="notices">All notices</button></div>${L.map(x=>ntRow(x,false)).join("")}</section>`}
function noticesView(){if(!NT_ON)return `<div class="stack"><section class="card"><h2 style="margin-top:0">📌 Noticeboard</h2>${canWrite?cnOff("The noticeboard"):`<p class="hint">No notices yet.</p>`}</section></div>`;
  if(ntEdit&&canWrite)return ntForm();const live=NT.filter(ntLive).sort((a,b)=>(b.pinned-a.pinned)||b.created.localeCompare(a.created)),old=NT.filter(x=>!ntLive(x));
  return `<div class="stack"><section class="card"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><h2 style="margin:0">📌 Noticeboard</h2>${canWrite&&crCan("notice")?`<div class="btns" style="margin:0"><button class="btn gold" data-view="tupd">📲 Send a team update</button><button class="btn ghost" id="ntNew">Write a notice</button></div>`:""}</div>
    <p class="hint" style="margin:6px 0 0">${canWrite?"Everything here is from the coaches. Notes for everyone are on the site for anyone with the link; a note for one family only reaches that family.":`News from the coaches.${myKids().length?"":` Notes just for your family show here once you sign in with your family code.`} Turn on <button class="mini" data-view="alerts">🔔 Match alerts</button> to get them on your phone.`}</p></section>
    ${live.length?`<section class="card">${live.map(x=>ntRow(x,true)).join("")}</section>`:`<div class="card empty">No notices right now.</div>`}
    ${old.length?`<details class="card"><summary>Older notices (${old.length})</summary>${old.map(x=>ntRow(x,true)).join("")}</details>`:""}</div>`}
function ntForm(){const f=ntEdit,sq=players.filter(p=>p.current).sort((a,b)=>a.name.localeCompare(b.name));
  return `<section class="card stack"><h2 style="margin:0">${f.id?"Edit the notice":"Write a notice"}</h2>
    <div class="chips drchips">${Object.entries(NT_KINDS).map(([k,[i,l]])=>`<button data-ntkind="${k}" aria-pressed="${f.kind===k}">${i} ${l}</button>`).join("")}</div>
    <label class="f">Headline<input type="text" id="ntT" maxlength="80" value="${esc(f.title)}" placeholder="${f.kind==="cancel"?"No training on Tuesday":f.kind==="kit"?"Bring your black socks on Saturday":"Christmas party on 20 December"}"></label>
    <label class="f">Message<textarea id="ntB" rows="5" maxlength="1500">${esc(f.body)}</textarea></label>
    <div class="grid2"><label class="f">Who it's for<select id="ntP"><option value="">Every family</option>${sq.map(p=>`<option${f.player===p.name?" selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
    <label class="f">Show it until (optional)<input type="date" id="ntE" value="${esc(f.expires||"")}"></label></div>
    <label class="chk"><input type="checkbox" id="ntPush"${f.id?"":" checked"}> Send it to phones that have alerts on${f.id?" (again)":""}</label>
    <p class="hint" style="margin:0">First names only. A note for one family only goes to the phones signed in with that ${esc(PRN.kid)}'s family code.</p>
    <div class="btns"><button class="btn gold" id="ntSave"${ntBusy?" disabled":""}>${f.id?"Save":"Post the notice"}</button><button class="btn ghost" id="ntCancel">Cancel</button></div></section>`}
function ntRead(){const v=id=>{const el=$("#"+id);return el?el.value:""};if(!ntEdit)return;Object.assign(ntEdit,{title:v("ntT").trim(),body:v("ntB").trim(),player:v("ntP")||null,expires:v("ntE")||null})}

// ---------- team events in the diary: presentation night, fundraiser, Christmas party... (26 Nov 2026) ----------
// public.team_events (supabase/46_team_events.sql). Coaches add them; they show in Fixtures with the games, tournaments
// and training, on the home page while they're coming up, and in the calendar feed. Anyone with the link sees them
// (no names in them). With "Ask who's coming" on, parents answer Yes/Maybe/No in the usual availability table with
// match_id "e:<event id>", so the counts, Set answers, Chase replies, Ask by push and coach alerts all work as for a
// game. Training-only players are asked too. "Send to phones" asks the notify function to push it ({event: id}).
const EV_KINDS={party:["🥳","Party"],presentation:["🏆","Presentation night"],fundraiser:["💷","Fundraiser"],social:["🎉","Team social"],meeting:["🗣️","Parents' meeting"],other:["📌","Something else"]};
let EVS=[],EV_ON=false,evOpen=null,evEdit=null,evBusy=false;
async function loadEvents(){if(!sb)return;try{const {data,error}=await sb.from("team_events").select("*").order("date").order("start");if(error){EV_ON=false;EVS=[];return}EV_ON=true;EVS=data||[]}catch(e){}}
const evFind=id=>EVS.find(x=>x.id===id);
const evIc=x=>x.kind==="party"&&/christmas|xmas|festive/i.test(x.title)?"🎄":(EV_KINDS[x.kind]||EV_KINDS.other)[0];
const evTime=x=>x.start?`${clock(x.start)}${x.finish?` to ${clock(x.finish)}`:""}`:"";
const evLong=x=>ukDate(x.date+"T12:00:00",{weekday:"long"});
const evComing=()=>EVS.filter(x=>x.date>=todayLocal());
const evMaps=x=>x.venue?"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(x.venue):"";
const evUrl=x=>`${siteUrl()}?event=${encodeURIComponent(x.id)}`;
function evOpenIt(id){evOpen=id;evEdit=null;setView("event");try{history.replaceState(null,"",location.pathname+"?event="+encodeURIComponent(id))}catch(e){}window.scrollTo({top:0})}
// the answers for an event: counts and the coach's buttons, or the parent's own children
function evAnswers(x,slim){const id="e:"+x.id;if(!x.rsvp)return "";
  if(canWrite){if(slim){const a=AV[id]||{},c={yes:0,maybe:0,no:0};Object.values(a).forEach(v=>c[v]!=null&&c[v]++);const w=avWaiting(id).length,mk=coachKid();
      return `<div class="trsum">✅ ${c.yes} ❔ ${c.maybe} ❌ ${c.no}${w?` ⏳ ${w}`:""} <button class="mini" data-avset="${esc(id)}">Set answers</button>${w?` ${askBtn("avpush",id)}`:""}</div>${mk?`<div class="trav">${avRow(mk,a[mk],"av",(AVBY[id]||{})[mk],` data-mid="${esc(id)}"`)}</div>`:""}`}
    return `<p class="hint" style="margin:0">${avSummary0(id)}</p>`}
  const kids=myKids();
  if(kids.length)return `<div class="trav">${kids.map(n=>avRow(n,(AV_MINE[id]||{})[n],"av",false,` data-mid="${esc(id)}"`,kids.length>1?"":"Coming?")).join("")}</div>`;
  return `<div class="trsum"><button class="mini" data-avset="${esc(id)}">Say if your ${esc(PRN.kid)} is coming</button></div>`}
// Fixtures: one slim row per event still to come this season (hidden with a competition filter, like training)
function evFixRows(){if(!EV_ON||compFilter)return [];return evComing().filter(x=>seasonOf(x.date)===season).map(x=>({date:x.date,pp:false,html:evFixRow(x)}))}
function evFixRow(x){const d=new Date(x.date+"T12:00:00"),meta=[evTime(x),x.venue&&x.venue.split(",")[0],x.cost].filter(Boolean).join(" · ");
  return `<div class="trfix evfix"><div class="d"><b>${d.getDate()}</b>${MONTHS[d.getMonth()]}</div><div style="min-width:0"><button class="evlink" data-evopen="${esc(x.id)}"><span class="o">${evIc(x)} ${esc(x.title)}${meta?` <span>${esc(meta)}</span>`:""}</span></button>${evAnswers(x,true)}</div></div>`}
// home page: anything in the next three weeks
function evHomeCard(){if(!EV_ON)return "";const lim=new Date(Date.now()+21*864e5).toLocaleDateString("en-CA"),L=evComing().filter(x=>x.date<=lim).slice(0,3);if(!L.length)return "";
  return `<section class="card evcard"><h3 style="margin:0">🗓️ Coming up</h3>${L.map(evFixRow).join("")}</section>`}
function evView(){if(evEdit&&canWrite)return evForm();const x=evFind(evOpen);
  if(!x)return `<div class="card empty">That event couldn't be found. It may have been taken off the diary. <button class="mini" data-view="fixtures">Fixtures</button></div>`;
  const k=EV_KINDS[x.kind]||EV_KINDS.other,past=x.date<todayLocal(),maps=evMaps(x);
  return `<div class="stack"><section class="card stack evpage"><div class="hint">${esc(k[1])}</div><h2 style="margin:0">${evIc(x)} ${esc(x.title)}</h2>
    <div class="tinfo"><div><span>📅</span>${esc(evLong(x))}${evTime(x)?`, ${esc(evTime(x))}`:""}</div>${x.venue?`<div><span>📍</span>${esc(x.venue)}</div>`:""}${x.cost?`<div><span>💷</span>${esc(x.cost)}</div>`:""}</div>
    ${x.details?`<p style="margin:0;white-space:pre-wrap">${esc(x.details)}</p>`:""}
    ${x.rsvp&&!past?`<h3 style="margin:6px 0 0">Who's coming?</h3>${evAnswers(x,false)}${canWrite?"":`<p class="hint" style="margin:0">Only the coaches can see the answers.</p>`}`:""}
    <div class="btns">${past?"":`<button class="btn ghost" data-evics="${esc(x.id)}">🗓️ Add to my calendar</button>`}${maps?`<a class="btn ghost" href="${maps}" target="_blank" rel="noopener">🧭 Directions</a>`:""}<button class="btn ghost" data-view="fixtures">Fixtures</button></div>
    ${canWrite?`<div class="btns edit-only"><button class="btn gold" data-evmsg="${esc(x.id)}">Copy message for parents</button>${askOk()&&!past?`<button class="btn ghost" data-evpush="${esc(x.id)}">📲 Send to phones</button>`:""}<button class="mini" data-evedit="${esc(x.id)}">Edit</button><button class="mini" data-evdel="${esc(x.id)}">Delete</button></div>`:""}</section></div>`}
function evBlank(){return {kind:"party",title:"",date:"",start:"",finish:"",venue:"",cost:"",details:"",rsvp:true}}
function evForm(){const f=evEdit;if(!EV_ON)return `<section class="card stack"><h2 style="margin:0">Add an event</h2>${cnOff("Events in the diary")}<div class="btns"><button class="btn ghost" id="evCancel">Back</button></div></section>`;
  const ph={party:"Christmas party",presentation:"End of season presentation night",fundraiser:"Bag pack at Tesco",social:"Team bowling",meeting:"Parents' meeting",other:"Kit collection"}[f.kind]||"";
  return `<section class="card stack"><h2 style="margin:0">${f.id?"Edit the event":"Add an event"}</h2>
    <p class="hint" style="margin:0">For things that aren't a game or training, like a party, presentation night or fundraiser. It goes in Fixtures and everyone's calendar.</p>
    <div class="chips drchips">${Object.entries(EV_KINDS).map(([k,[i,l]])=>`<button data-evkind="${k}" aria-pressed="${f.kind===k}">${i} ${l}</button>`).join("")}</div>
    <label class="f">What is it?<input type="text" id="evT" maxlength="80" value="${esc(f.title)}" placeholder="${esc(ph)}"></label>
    <div class="grid2"><label class="f">Date<input type="date" id="evD" value="${esc(f.date)}"></label><label class="f">Cost (optional)<input type="text" id="evC" maxlength="60" value="${esc(f.cost)}" placeholder="£5 per child, free for adults"></label></div>
    <div class="grid2"><label class="f">Starts (optional)<input type="time" id="evS" value="${esc(f.start)}"></label><label class="f">Finishes (optional)<input type="time" id="evF" value="${esc(f.finish)}"></label></div>
    <label class="f">Where (optional)<input type="text" id="evV" maxlength="160" value="${esc(f.venue)}" placeholder="Name of the place, and the postcode"></label>
    <label class="f">Details (optional)<textarea id="evB" rows="5" maxlength="1500" placeholder="What to bring, what to wear, food, who's welcome...">${esc(f.details)}</textarea></label>
    <label class="chk"><input type="checkbox" id="evR"${f.rsvp?" checked":""}> Ask who's coming (parents tap Yes, Maybe or No, like a game)</label>
    ${askOk()?`<label class="chk"><input type="checkbox" id="evPush"${f.id?"":" checked"}> Send it to phones that have alerts on${f.id?" (again)":""}</label>`:""}
    <p class="hint" style="margin:0">Anyone with the team's link can see events, so don't put children's surnames or private details here.</p>
    <div class="btns"><button class="btn gold" id="evSave"${evBusy?" disabled":""}>${f.id?"Save":"Add to the diary"}</button><button class="btn ghost" id="evCancel">Cancel</button></div></section>`}
function evRead(){const v=id=>{const el=$("#"+id);return el?el.value:""};if(!evEdit||!$("#evT"))return;
  Object.assign(evEdit,{title:v("evT").trim(),date:v("evD"),start:v("evS"),finish:v("evF"),venue:v("evV").trim(),cost:v("evC").trim(),details:v("evB").trim(),rsvp:!!($("#evR")&&$("#evR").checked)})}
function evText(x){return `${evIc(x)} ${TEAM.ageGroup?TEAM.ageGroup+": ":""}${x.title}\n📅 ${evLong(x)}${evTime(x)?`, ${evTime(x)}`:""}${x.venue?`\n📍 ${x.venue}`:""}${x.cost?`\n💷 ${x.cost}`:""}${x.details?`\n\n${x.details}`:""}\n\n${x.rsvp?`Please tap Yes, Maybe or No so we know who's coming:\n`:"All the details:\n"}${evUrl(x)}\n\nThank you! ${TEAM.cheer||SP.ball}`}
function evIcs(x){const e=s=>String(s||"").replace(/\\/g,"\\\\").replace(/;/g,"\;").replace(/,/g,"\\,").replace(/\n/g,"\\n"),d=x.date.replace(/-/g,""),hm=t=>{const m=/^(\d{1,2}):(\d{2})/.exec(t||"");return m?m[1].padStart(2,"0")+m[2]+"00":""};
  const nx=new Date(x.date+"T12:00:00Z");nx.setUTCDate(nx.getUTCDate()+1);const s=hm(x.start);let f=hm(x.finish);if(s&&(!f||f<=s))f=String(Math.min(23,+s.slice(0,2)+2)).padStart(2,"0")+s.slice(2);
  const when=s?[`DTSTART;TZID=Europe/London:${d}T${s}`,`DTEND;TZID=Europe/London:${d}T${f}`]:[`DTSTART;VALUE=DATE:${d}`,`DTEND;VALUE=DATE:${nx.toISOString().slice(0,10).replace(/-/g,"")}`];
  return ["BEGIN:VCALENDAR","VERSION:2.0",`PRODID:-//${TEAM.fullName||APP}//${TEAM.ageShort||""}//EN`,ICS_TZ,"BEGIN:VEVENT",`UID:event-${x.id}@${SITE.replace(/^https?:\/\//,"")}`,`DTSTAMP:${new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"")}`,...when,
    `SUMMARY:${e(`${evIc(x)} ${APP}: ${x.title}`)}`,x.venue?`LOCATION:${e(x.venue)}`:"",`DESCRIPTION:${e([x.cost,x.details,evUrl(x)].filter(Boolean).join("\n\n"))}`,`URL:${evUrl(x)}`,"END:VEVENT","END:VCALENDAR"].filter(Boolean).join("\r\n")+"\r\n"}
async function evPush(id){const r=await alSend({event:id});return r==null?"Phone alerts aren't switched on for this team, so it's on the site only.":r>0?`Sent to ${r} phone${r===1?"":"s"}.`:r===0?"Already sent, or no phones with alerts on yet.":"Couldn't send it."}
document.addEventListener("click",async e=>{const t=e.target.closest("button");if(!t)return;const d=t.dataset;
  if(d.evopen){evOpenIt(d.evopen);return}
  if(t.id==="evNew"){if(!canWrite)return;evEdit=evBlank();setView("event");window.scrollTo({top:0});return}
  if(d.evkind){evRead();evEdit.kind=d.evkind;render();return}
  if(t.id==="evCancel"){const back=evEdit&&evEdit.id;evEdit=null;if(back)render();else setView("fixtures");return}
  if(d.evedit){const x=evFind(d.evedit);if(x){evEdit=Object.assign({},x);render();window.scrollTo({top:0})}return}
  if(d.evdel){if(!confirm("Take this event off the diary? Any answers for it are deleted too."))return;const {error}=await sb.from("team_events").delete().eq("id",d.evdel);if(error){toast("Couldn't delete it.");return}
    sb.from("availability").delete().eq("match_id","e:"+d.evdel).then(()=>{});EVS=EVS.filter(x=>x.id!==d.evdel);toast("Event deleted.");setView("fixtures");return}
  if(d.evics){const x=evFind(d.evics);if(!x)return;const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([evIcs(x)],{type:"text/calendar"}));a.download=`${fileTag}-${slug(x.title)}-${x.date}.ics`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);return}
  if(d.evmsg){const x=evFind(d.evmsg);if(!x)return;const txt=evText(x);if(navigator.share){try{await navigator.share({text:txt});return}catch(err){if(err&&err.name==="AbortError")return}}try{await navigator.clipboard.writeText(txt);toast("Copied. Paste it into the parents' WhatsApp group.")}catch(err){prompt("Copy this",txt)}return}
  if(d.evpush){if(!d.sure){d.sure="1";const l=t.textContent;t.textContent="Tap again to send to parents' phones";setTimeout(()=>{if(d.sure){delete d.sure;t.textContent=l}},6000);return}
    delete d.sure;t.disabled=true;toast(await evPush(d.evpush));t.disabled=false;return}
  if(t.id==="evSave"){evRead();const f=evEdit;if(!f.title){toast("Say what the event is, e.g. Christmas party.");return}if(!/^\d{4}-\d{2}-\d{2}$/.test(f.date)){toast("Pick the date.");return}
    const push=$("#evPush")&&$("#evPush").checked,id=f.id||`${Date.now().toString(36)}-${(f.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"event").slice(0,30)}`.replace(/-$/,"");
    const row={id,kind:f.kind,title:f.title,date:f.date,start:f.start||"",finish:f.finish||"",venue:f.venue,cost:f.cost,details:f.details,rsvp:!!f.rsvp,updated:new Date().toISOString()};
    evBusy=true;render();const {error}=await sb.from("team_events").upsert(row);evBusy=false;if(error){toast("Couldn't save the event. Try again.");render();return}
    await loadEvents();evEdit=null;let msg=f.id?"Event saved.":"Event added to the diary.";if(push&&row.date>=todayLocal())msg+=" "+await evPush(id);
    toast(msg);evOpenIt(id);return}
});

// ---------- session planner: plan a training session from the drills library, with an AI suggestion (25 Nov 2026) ----------
// Saved in coach_notes kind 'plan' (k = the session date), coaches only. "Suggest a session" asks the preview function
// (kind "session") to pick from this site's own drills; with no AI key it builds one here from the library instead.
let sxDay=null,sxDraft=null,sxBusy=false;
function sxDays(){const up=trUpcoming(6).filter(x=>!x.off).map(x=>x.iso),saved=Object.keys((CN&&CN.plan)||{}).filter(k=>/^\d{4}-\d\d-\d\d$/.test(k)),all=[...new Set(up.concat(saved))].sort(),t=todayLocal();
  return all.filter(d=>d<t).slice(-3).concat(all.filter(d=>d>=t).slice(0,12))}
function sxSum(p){const b=(p&&p.blocks)||[];return b.length?`${b.length} part${b.length===1?"":"s"}, ${b.reduce((a,x)=>a+(+x.mins||0),0)} minutes${p.focus?` · ${p.focus}`:""}`:"Not planned yet"}
function sxCard(){if(!canWrite)return "";if(!CN)return `<section class="card"><h3>🗒️ Session plans</h3>${cnOff("Session plans")}</section>`;const d=sxDays().find(x=>x>=todayLocal()),p=d&&cnGet("plan",d);
  return `<section class="card stack"><h3 style="margin:0">🗒️ Session plans</h3><p class="hint" style="margin:0">${d?`Next session, ${longDate(d)}: <b>${esc(sxSum(p))}</b>.`:"Plan a session from the drills library."} Only coaches see plans.</p>
    <div class="btns"><button class="btn gold" data-sxday="${esc(d||todayLocal())}">${p?"Open the plan":"Plan the session"}</button><button class="btn ghost" data-view="splan">All plans</button></div></section>`}
function sxAge(){const m=String(TEAM.ageGroup||TEAM.ageShort||"").match(/(\d{1,2})/);return m?+m[1]:0}
function splanView(){if(!canWrite)return `<div class="card empty">Session plans are for coaches. Sign in to use them.</div>`;if(!CN)return `<div class="stack"><section class="card"><h2>🗒️ Session plans</h2>${cnOff("Session plans")}</section></div>`;
  if(sxDay)return sxForm();const days=sxDays();
  return `<div class="stack"><section class="card"><h2 style="margin-top:0">🗒️ Session plans</h2><p class="hint" style="margin:0">Pick drills from the library, set the minutes, add notes, or let ✨ Suggest a session do it. Only coaches see plans.</p></section>${sxSeasonCard()}
    <section class="card stack">${days.map(d=>{const s=!cnGet("plan",d)&&sxSeasonFor(d);return `<button class="rt-game" data-sxday="${esc(d)}"><span><b>${esc(longDate(d))}</b><small> ${esc(sxSum(cnGet("plan",d)))}${s?` · season: ${esc(s.fest?"festival week":s.focus)}`:""}</small></span><span class="pill">${cnGet("plan",d)?"Open":"Plan it"}</span></button>`}).join("")||`<p class="hint">Add your training details on the Training page first.</p>`}
      <div class="btns"><input type="date" id="sxOther" value="${todayLocal()}"><button class="mini" id="sxOtherGo">Plan another day</button></div></section></div>`}
function sxForm(){const p=sxDraft,total=p.blocks.reduce((a,x)=>a+(+x.mins||0),0),age=sxAge();
  const lib=(DRILLS||[]).filter(d=>(!p.focus||(d.focus||[]).includes(p.focus)||(d.focus||[]).includes("Warm-up")||(d.focus||[]).includes("Game"))&&(!age||((d.age_from||0)<=age&&(d.age_to||99)>=age)));
  return `<div class="stack"><button class="btn ghost" data-sxback style="align-self:flex-start">← All plans</button><section class="card stack"><h2 style="margin:0">🗒️ ${esc(longDate(sxDay))}</h2>
    <div class="grid2"><label class="f">Focus<select id="sxF"><option value="">Mixed</option>${DR_FOCUS.filter(f=>f!=="Warm-up"&&f!=="Game").map(f=>`<option${p.focus===f?" selected":""}>${f}</option>`).join("")}</select></label>
    <label class="f">Session length (minutes)<input type="number" id="sxM" min="20" max="150" value="${+p.mins||60}"></label></div>
    ${sxWorkHtml(p)}
    <div class="btns"><button class="btn gold" id="sxAi"${sxBusy?" disabled":""}>${sxBusy?"Thinking…":"✨ Suggest a session"}</button><button class="btn ghost" id="sxTn">🌙 Tonight mode</button></div>
    ${sxTn?sxTnPanel():p.tonight?`<div class="sxtnbar">🌙 <b>Tonight: ${p.tonight.n} players, ${p.tonight.mins} minutes, ${esc((SX_SPACE[p.tonight.space]||"").toLowerCase())}${p.tonight.keeper?"":", no keeper"}.</b> <button class="mini" id="sxTn">Change</button> <button class="mini" id="sxTnOff">Clear</button>${ATT&&sxDay<=todayLocal()?` <button class="mini" id="sxTnReg">Save as the register</button>`:""}</div>`:""}
    <h3 style="margin:6px 0 0">The session · ${total} of ${+p.mins||60} minutes</h3>${sxRateHtml(p)}
    ${p.blocks.length?`<ol class="spl">${p.blocks.map((b,i)=>`<li><div class="row" style="gap:8px;justify-content:space-between;flex-wrap:wrap"><b>${b.id?`<button class="linkish" data-drill="${esc(b.id)}">${esc(b.title)}</button>`:esc(b.title)}</b>
      <span class="btns"><input type="number" min="1" max="90" value="${+b.mins||10}" data-sxmin="${i}" style="width:64px" aria-label="Minutes"> min ${sxRateBtns(b,i)}<button class="mini" data-sxup="${i}" aria-label="Move up">↑</button><button class="mini" data-sxdel="${i}" aria-label="Remove">✕</button></span></div>${b.tn?`<div class="sxtnline">🌙 ${esc(b.tn)}</div>`:""}
      <input type="text" data-sxnote="${i}" value="${esc(b.note||"")}" maxlength="200" placeholder="Coaching points, groups, who leads it…" style="width:100%;margin-top:6px"></li>`).join("")}</ol>`:`<p class="hint">No drills yet. Add some below or tap ✨ Suggest a session.</p>`}
    <div class="btns"><select id="sxAdd" style="flex:1;min-width:180px"><option value="">Add a drill…</option>${lib.map(d=>`<option value="${esc(d.id)}">${esc(d.title)} (${esc((d.focus||[]).join(", "))}${d.minutes?`, ${d.minutes} min`:""})</option>`).join("")}</select><button class="mini" id="sxAddGo">Add</button><button class="mini" id="sxAddOwn">Add my own</button></div>
    <label class="f">Notes for the coaches<textarea id="sxN" rows="3" maxlength="800" placeholder="Equipment, who's leading what, anyone to keep an eye on">${esc(p.note||"")}</textarea></label>
    <div class="btns"><button class="btn gold" id="sxSave">Save the plan</button><button class="btn ghost" id="sxShare">Share with the coaches</button>${cnGet("plan",sxDay)?`<button class="btn ghost" id="sxDelete">Delete</button>`:""}</div></section></div>`}
function sxRead(){const p=sxDraft;if(!p)return;const v=id=>{const el=$("#"+id);return el?el.value:null};if(v("sxF")!=null)p.focus=v("sxF");if(v("sxM")!=null)p.mins=+v("sxM")||60;if(v("sxN")!=null)p.note=v("sxN").trim();
  document.querySelectorAll("[data-sxmin]").forEach(el=>{const b=p.blocks[+el.dataset.sxmin];if(b)b.mins=Math.max(1,+el.value||1)});document.querySelectorAll("[data-sxnote]").forEach(el=>{const b=p.blocks[+el.dataset.sxnote];if(b)b.note=el.value.trim()})}
// no AI: warm-up, two or three drills on the focus, finish with a game. Picks fit Tonight mode, prefer 👍 drills, skip 👎 ones and last week's.
function sxLocal(p,day){day=day||sxDay||todayLocal();const used=new Set(),out=[],total=+p.mins||60,push=(d,m)=>{if(!d)return;used.add(d.id);out.push({id:d.id,title:d.title,mins:m,note:""})},pk=f=>sxPick(f,used,p,day);
  push(pk("Warm-up"),Math.round(total*.15));const opts=sxMains(),main=sxAutoFocus(p,day)||opts[Math.floor(Math.random()*opts.length)];
  push(pk(main),Math.round(total*.25));push(pk(main)||pk(DR_FOCUS[2]),Math.round(total*.25));push(pk("Game"),total-out.reduce((a,x)=>a+x.mins,0));
  return out}
function sxText(){const p=sxDraft,tn=p.tonight;return `🗒️ Training plan, ${longDate(sxDay)}${p.focus?` (${p.focus})`:""}${tn?`\n🌙 Tonight: ${tn.n} players, ${tn.mins} minutes, ${SX_SPACE[tn.space]||""}`.replace(/, $/,""):""}\n\n${p.blocks.map((b,i)=>`${i+1}. ${b.title} (${b.mins} min)${b.tn?`\n   ${b.tn}`:""}${b.note?`\n   ${b.note}`:""}`).join("\n")}${p.note?`\n\nNotes: ${p.note}`:""}`}

// ---------- matchday checklist: the jobs before a game, ticked off by any coach (25 Nov 2026) ----------
// coach_notes kind 'chk': k "_list" = the team's own list, k = a match id = what's ticked for that game. Coaches only.
// The first few lines are worked out from the site itself (squad picked, availability, line-up...).
const CK_DEF=["Kit bag and shirts","Match balls","Goalkeeper gloves","First aid kit","Water and spare bottles","Bibs and cones","Nets, pegs and corner flags","Referee confirmed","Pitch booked","Parents told the meet time"];
let ckEdit=false;
const ckList=()=>{const l=cnGet("chk","_list");return l&&Array.isArray(l.items)?l.items:CK_DEF};
function ckAuto(m){const av=AV[m.id]||{},sq=players.filter(inGames),ans=sq.filter(p=>av[p.name]).length;
  return [[`Squad picked${(m.squad||[]).length?` (${m.squad.length})`:""}`,(m.squad||[]).length>0,`data-pick="${esc(m.id)}"`],
    [`Availability: ${ans} of ${sq.length} answered`,sq.length>0&&ans===sq.length,`data-avset="${esc(m.id)}"`],
    ["Match preview written",!!(m.preview||"").trim(),`data-md="${esc(m.id)}"`]]}
function ckCard(m){if(!canWrite||!m||!isFixture(m)||m.postponed)return "";if(!CN)return "";const done=(cnGet("chk",m.id)||{}).done||[],items=ckList(),auto=ckAuto(m),n=done.filter(x=>items.includes(x)).length+auto.filter(a=>a[1]).length,all=items.length+auto.length;
  if(ckEdit)return `<section class="card stack"><h3 style="margin:0">✅ Matchday checklist: your list</h3><p class="hint" style="margin:0">One job per line. Every game uses this list.</p><textarea id="ckL" rows="10">${esc(items.join("\n"))}</textarea>
    <div class="btns"><button class="btn gold" id="ckSave">Save the list</button><button class="btn ghost" id="ckCancel">Cancel</button><button class="btn ghost" id="ckReset">Back to the usual list</button></div></section>`;
  return `<section class="card stack ckcard"><div class="row" style="justify-content:space-between;gap:8px"><h3 style="margin:0">✅ Matchday checklist</h3><span class="pill${n===all?" rt-ok":""}">${n} of ${all}</span></div>
    <div class="ck">${auto.map(([t,ok,act])=>`<div class="ckrow auto"><span>${ok?"✅":"⬜"}</span><span>${esc(t)}</span>${ok?"":`<button class="mini" ${act}>Do it</button>`}</div>`).join("")}
    ${items.map(t=>`<label class="ckrow"><input type="checkbox" data-ck="${esc(m.id)}" data-cki="${esc(t)}"${done.includes(t)?" checked":""}><span>${esc(t)}</span></label>`).join("")}</div>
    <p class="hint" style="margin:0">Ticks are shared with the other coaches. Only coaches see this. <button class="mini" id="ckEdit">Change the list</button></p></section>`}

// ---------- coach permissions: manager, coach, assistant coach, admin (25 Nov 2026, supabase/44_coach_extras.sql) ----------
// While nobody is a manager every coach can do everything, as before. Once someone is a manager:
//   managers: everything, including the coaches list, roles, team setup, sponsors and the fundraiser
//   coaches and admins: everything else (admins aren't asked if they can make games and training)
//   assistants: the matchday jobs (live matches, availability, training, ratings, notes, photos, drills, tactics),
//               but not adding or deleting games, tournaments or players, notices to every family, or the jobs above
// The database enforces the coaches list and roles; the rest is what the site shows each coach.
const CR_ROLES={manager:["🎖️","Manager","Everything, including the coaches list and who can do what"],coach:["🧢","Coach","Everything except the coaches list, team setup, sponsors and the fundraiser"],assistant:["🤝","Assistant coach","Match days, training, availability, ratings and notes. Can't add or delete games or players"],admin:["🗂️","Admin","Like a coach, but runs the site and isn't asked about games and training"]};
const crMine=()=>(myCoachRow().role||"coach"),crHasMgr=()=>CTEAM.some(c=>c.role==="manager");
function crCan(what){if(!canWrite)return false;if(!crHasMgr())return true;const r=crMine();if(r==="manager")return true;
  if(["setup","sponsors","fund","roles"].includes(what))return false;
  if(r==="assistant"&&["new","tnew","delete","players","notice","tupd","pom","kit","invite"].includes(what))return false;return true}
function coachesView(){if(!canWrite)return `<div class="card empty">This page is for coaches.</div>`;
  const mgr=crHasMgr(),can=!mgr||crMine()==="manager",byRole=r=>CTEAM.filter(c=>(c.role||"coach")===r);
  return `<div class="stack"><section class="card"><h2 style="margin-top:0">👥 Coaches and permissions</h2>
    <p class="hint" style="margin:0">${mgr?`You're ${CR_ROLES[crMine()]?`${/^[aeiou]/i.test(CR_ROLES[crMine()][1])?"an":"a"} <b>${CR_ROLES[crMine()][1].toLowerCase()}</b>`:"a coach"}. ${can?"You can change anyone's role.":"Only a manager can change roles or the coaches list."}`:"Nobody is a <b>manager</b> yet, so every coach can do everything. Make someone a manager to keep the coaches list, team setup, sponsors and the fundraiser to them."}</p></section>
    <section class="card"><h3>What each role can do</h3>${Object.entries(CR_ROLES).map(([k,[i,l,d]])=>`<div class="pvfacts"><div><span>${i}</span><b>${l}</b>: ${esc(d)}</div></div>`).join("")}</section>
    <section class="card stack"><h3 style="margin:0">The coaches (${CTEAM.length})</h3>${CTEAM.length?CTEAM.map(c=>{const r=c.role||"coach";return `<div class="crrow"><div style="min-width:0"><b>${esc(coachName(c.email))}</b>${c.email===myCoachEmail()?" (you)":""}<div class="hint" style="overflow-wrap:anywhere">${esc(c.email)}</div></div>
      ${can?`<select data-crset="${esc(c.email)}" aria-label="Role">${Object.entries(CR_ROLES).map(([k,[i,l]])=>`<option value="${k}"${k===r?" selected":""}>${i} ${l}</option>`).join("")}</select>`:`<span class="pill">${CR_ROLES[r]?CR_ROLES[r][0]+" "+CR_ROLES[r][1]:r}</span>`}</div>`}).join(""):`<p class="hint">${CAV_ON?"Nobody on the list yet.":cnOff("Coach roles")}</p>`}
    <p class="hint" style="margin:0">${can?(hasSetup()?"Add or remove coaches in Team setup, or send an invite link from there.":"To add or remove a coach, ask Touchline Tales."):""} A role change works on this team's site straight away.</p></section></div>`}

// ---------- clicks for the 25 Nov features ----------
document.addEventListener("click",async e=>{const t=e.target.closest("button");if(!t)return;const d=t.dataset;
  // live moments
  if(d.lvact!=null&&LV){LV.askAct=d.lvact;LV.ask=null;LV.askOther=false;LV.subSlot=null;render();return}
  if(d.lvmom!=null&&LV){const who=LV.askAct;LV.askAct=null;if(!d.lvmom||!who){render();return}
    addEv(who==="__opp"?{k:"opp",t:d.lvmom}:{k:"act",t:d.lvmom,n:who});liveSaveLocal();render();livePush();return}
  // player cards
  if("pcanon" in d){pcAnon=!pcAnon;render();return}
  if(d.pcopen){pcAnon=false;pcOpen=d.pcopen;setView("cards");window.scrollTo({top:0});return}
  if("pcback" in d){pcAnon=false;pcOpen=null;render();return}
  if(d.pcshare){pcShare(d.pcshare);return}
  // certificates
  if(d.ct){const n=d.ctn,c=certsFor(n).find(x=>x.id===d.ctid);if(c)ctOut(n,c.title,c.line,c.date,d.ct);return}
  if(d.ctp!=null){ctPlayer=d.ctp;if(view!=="certs")setView("certs");else render();window.scrollTo({top:0});return}
  if("ctback" in d){ctPlayer="";render();return}
  if(d.ctc){const n=$("#ctcN").value,ti=$("#ctcT").value.trim(),w=$("#ctcW").value.trim(),dt=$("#ctcD").value;if(!ti){toast("Type the award, e.g. Most improved player.");return}ctOut(n,ti,w,dt,d.ctc);return}
  if(t.id==="ctEdit"){ctEditLv=true;render();return}
  if(t.id==="ctCancel"){ctEditLv=false;render();return}
  if(t.id==="ctReset"||t.id==="ctSave"){let v={};if(t.id==="ctSave"){document.querySelectorAll("[data-ctlv]").forEach(el=>{const k=el.dataset.ctlv;v[k]=el.type==="checkbox"?el.checked:el.value.split(/[^\d]+/).map(Number).filter(x=>x>0&&x<1000)})}
    t.disabled=true;const {error}=await sb.from("team_prefs").upsert({k:"certs",v,updated:new Date().toISOString()});t.disabled=false;if(error){toast("Couldn't save that. Try again.");return}CTP=v;ctEditLv=false;toast("Certificate levels saved.");render();return}
  // noticeboard
  if(t.id==="ntNew"){ntEdit={kind:"news",title:"",body:"",player:null,expires:null};render();return}
  if(d.ntkind){ntRead();ntEdit.kind=d.ntkind;render();return}
  if(t.id==="ntCancel"){ntEdit=null;render();return}
  if(d.ntedit){const x=NT.find(y=>y.id===d.ntedit);if(x){ntEdit=Object.assign({},x);render();window.scrollTo({top:0})}return}
  if(d.ntdel){if(!confirm("Delete this notice?"))return;const {error}=await sb.from("team_notices").delete().eq("id",d.ntdel);if(error){toast("Couldn't delete it.");return}NT=NT.filter(x=>x.id!==d.ntdel);toast("Notice deleted.");render();return}
  if(d.ntpin){const x=NT.find(y=>y.id===d.ntpin);if(!x)return;const {error}=await sb.from("team_notices").update({pinned:!x.pinned}).eq("id",x.id);if(error){toast("Couldn't change it.");return}x.pinned=!x.pinned;render();return}
  if(t.id==="ntSave"){ntRead();const f=ntEdit;if(!f.title){toast("Add a headline.");return}if(!f.player&&!crCan("notice")){toast("Only the manager or coaches can post to every family.");return}
    let push=$("#ntPush")&&$("#ntPush").checked;
    // a push to every family: same daily cap and a second "are you sure" step as Send a team update
    if(push&&!f.player){if(!f.id&&!tuLeft()){if(!confirm(`The team has had ${TU_MAX} updates today, the most we send in a day. Post it on the Noticeboard without a phone alert?`))return;push=false}
      else if(!confirm("Send this to every family's phone now? You can't take an alert back once it's sent."))return}
    const row={id:f.id||`${Date.now().toString(36)}-${(f.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"note").slice(0,30)}`,kind:f.kind,title:f.title,body:f.body,player:f.player,expires:f.expires,pinned:!!f.pinned,author:myCoachEmail()};
    ntBusy=true;render();const {error}=await sb.from("team_notices").upsert(row);ntBusy=false;if(error){toast("Couldn't save the notice. Try again.");render();return}
    await loadNotices();ntEdit=null;let msg="Notice posted.";if(push){const r=await alSend({notice:row.id});msg=r==null?"Notice posted. (Phone alerts aren't switched on for this team, so it's on the site only.)":r>0?`Notice posted and sent to ${r} phone${r===1?"":"s"}.`:"Notice posted. No phones with alerts on to send it to yet."}
    toast(msg);render();return}
  // session plans
  if(d.sxday){sxTn=null;sxDay=d.sxday;const p=cnGet("plan",sxDay);sxDraft=JSON.parse(JSON.stringify(p||{focus:"",mins:TR?Math.max(30,Math.min(120,(()=>{const [a,b]=[TR.start,TR.finish].map(x=>{const m=String(x||"").match(/(\d+):(\d+)/);return m?+m[1]*60+ +m[2]:0});return b>a?b-a:60})())):60,blocks:[],note:""}));if(view!=="splan")setView("splan");else render();window.scrollTo({top:0});return}
  if("sxback" in d){sxRead();sxDay=null;sxDraft=null;render();return}
  if(t.id==="sxOtherGo"){const v=$("#sxOther").value;if(v){t.dataset.sxday=v;sxDay=v;sxDraft=JSON.parse(JSON.stringify(cnGet("plan",v)||{focus:"",mins:60,blocks:[],note:""}));render()}return}
  if(view==="splan"&&d.drill){sxRead();drOpen=d.drill;setView("drills");return}
  if(d.sxdel!=null){sxRead();sxDraft.blocks.splice(+d.sxdel,1);render();return}
  if(d.sxup!=null){sxRead();const i=+d.sxup;if(i>0){const b=sxDraft.blocks;[b[i-1],b[i]]=[b[i],b[i-1]]}render();return}
  if(t.id==="sxAddGo"){sxRead();const id=$("#sxAdd").value,dr=(DRILLS||[]).find(x=>x.id===id);if(!dr)return;sxDraft.blocks.push({id:dr.id,title:dr.title,mins:+dr.minutes||10,note:""});render();return}
  if(t.id==="sxAddOwn"){sxRead();const ti=(prompt("What's the activity called?")||"").trim();if(!ti)return;sxDraft.blocks.push({id:"",title:ti.slice(0,80),mins:10,note:""});render();return}
  if(t.id==="sxAi"){sxRead();if(sxDraft.blocks.length&&!confirm("Replace the drills in this plan with a suggestion?"))return;sxBusy=true;render();let blocks=null,why="";
    try{const age=sxAge(),R=sxRated(sxDay),ok=x=>(!age||((x.age_from||0)<=age&&(x.age_to||99)>=age))&&(R[x.id]||0)>=0&&sxFits(x,sxDraft.tonight),lib=(DRILLS||[]).filter(ok).slice(0,120).map(x=>({id:x.id,title:x.title,focus:x.focus||[],minutes:x.minutes||null}));
      const {data,error}=await sb.functions.invoke("preview",{body:fnBody({kind:"session",ask:{focus:sxAutoFocus(sxDraft,sxDay),mins:sxDraft.tonight?sxDraft.tonight.mins:+sxDraft.mins||60,age:TEAM.ageGroup||"",squad:sxDraft.tonight?sxDraft.tonight.n:players.filter(inGames).length,workOn:sxWork(sxDay).slice(0,2).map(w=>w.why.join(", "))},drills:lib,team:Object.assign({name:TEAM.name,ageGroup:TEAM.ageGroup},RUGBY?{sport:SP.key}:{})})});
      if(!error&&data&&Array.isArray(data.blocks)){blocks=data.blocks.map(b=>{const dr=(DRILLS||[]).find(x=>x.id===b.id);return dr?{id:dr.id,title:dr.title,mins:Math.max(1,Math.min(90,+b.mins||10)),note:String(b.note||"").slice(0,200)}:null}).filter(Boolean);if(data.note&&!sxDraft.note)sxDraft.note=String(data.note).slice(0,800)}else why=(data&&data.error)||""}catch(x){}
    sxBusy=false;if(!blocks||!blocks.length){blocks=sxLocal(sxDraft);toast(why==="no_key"?"AI suggestions aren't switched on yet, so here's a session from the drills library.":"Here's a session from the drills library.")}else toast("Here's a suggestion. Change anything you like, then save.");
    sxDraft.blocks=blocks;if(sxDraft.tonight){sxTnStart();sxTnApply();sxTn=null}render();return}
  if(t.id==="sxSave"){sxRead();try{await cnSet("plan",sxDay,sxDraft);toast("Plan saved. The other coaches can see it.")}catch(x){toast("Couldn't save the plan. Try again.")}render();return}
  if(t.id==="sxDelete"){if(!confirm("Delete this plan?"))return;try{await cnDel("plan",sxDay);sxDay=null;sxDraft=null;toast("Plan deleted.")}catch(x){toast("Couldn't delete it.")}render();return}
  if(t.id==="sxShare"){sxRead();const txt=sxText();if(navigator.share){try{await navigator.share({text:txt});return}catch(x){if(x&&x.name==="AbortError")return}}try{await navigator.clipboard.writeText(txt);toast("Copied. Paste it into the coaches' chat.")}catch(x){prompt("Copy this",txt)}return}
  // checklist
  if(t.id==="ckEdit"){ckEdit=true;render();return}
  if(t.id==="ckCancel"){ckEdit=false;render();return}
  if(t.id==="ckSave"||t.id==="ckReset"){const items=t.id==="ckReset"?CK_DEF:$("#ckL").value.split("\n").map(x=>x.trim().slice(0,80)).filter(Boolean).slice(0,30);try{await cnSet("chk","_list",{items});ckEdit=false;toast("Checklist saved.")}catch(x){toast("Couldn't save that.")}render();return}
});
document.addEventListener("change",async e=>{const el=e.target;
  if(el.dataset&&el.dataset.ck){const id=el.dataset.ck,it=el.dataset.cki,cur=Object.assign({done:[]},cnGet("chk",id)||{}),s=new Set(cur.done);if(el.checked)s.add(it);else s.delete(it);cur.done=[...s];
    try{await cnSet("chk",id,cur)}catch(x){el.checked=!el.checked;toast("Couldn't save that tick.")}render();return}
  if(el.dataset&&el.dataset.crset){const em=el.dataset.crset,r=el.value,c=CTEAM.find(x=>x.email===em),was=c&&c.role;
    if(r==="manager"&&!crHasMgr()&&em!==myCoachEmail()&&!confirm(`Make ${coachName(em)} a manager? Only managers will then be able to change the coaches list and roles.`)){el.value=was||"coach";return}
    const {error}=await sb.rpc("set_coach_role",{p_email:em,p_role:r});if(error){toast(/least one manager/.test(error.message)?"The team needs at least one manager. Make someone else a manager first.":/Only/.test(error.message)?"Only a manager can change roles.":"Couldn't save that. Try again.");el.value=was||"coach";return}
    if(c)c.role=r;toast(`${coachName(em)} is now ${/^[aeiou]/i.test(CR_ROLES[r][1])?"an":"a"} ${CR_ROLES[r][1].toLowerCase()}.`);render();return}
});

// ---------- training night upgrades (27 Nov 2026): Tonight mode, the season plan, and learning from the last match ----------
// Everything lives in coach_notes kind 'plan' (no database change), coaches only:
//   k = a date          a session plan; it can also carry tonight {n,mins,space,keeper}, stars 1-5 and a 👍/👎 (r) on each drill
//   k = "_season"       the season plan: {blocks:[{from, weeks, focus}]}, every training night in a block gets that focus
//   k = "m:<match id>"  after a game: {date, opp, issues:[...], note}; the next suggestion works on what went wrong
const SX_ISSUES=RUGBY?[["Dropped passes and knock-ons","Handling"],["Passes went behind or astray","Passing"],["Ran into contact with no support","Running lines"],["Missed tackles","Tackling"],["Lost the ball in contact","Contact"],["Kicks went wrong","Kicking"],["Lost our shape","Game"]]
  :[["Lost the ball under pressure","Dribbling"],["Passes went astray","Passing"],["Not enough shots, or missed chances","Shooting"],["Let in easy goals","Defending"],["Didn't win the ball back","Defending"],["The keeper had a hard time","Goalkeeping"],["Tired late on","Fitness"],["Bunched up, no spacing","Game"]];
const SX_SPACE={full:"Full pitch",half:"Half pitch",small:"Small area or indoor hall"};
const sxIso=(iso,n)=>{const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return d.toLocaleDateString("en-CA")};
const sxMains=()=>DR_FOCUS.filter(f=>!["Warm-up","Game","Goalkeeping","Fitness"].includes(f));
let sxTn=null,sxSeasonEdit=null,mwOpen=null;

// what the last few games say to work on, for a session on `day`: [{focus, why}] best first
function sxWork(day){const L=Object.entries((CN&&CN.plan)||{}).filter(([k,v])=>k.startsWith("m:")&&v&&v.date&&v.date<=day&&v.date>=sxIso(day,-21)&&(v.issues||[]).length).map(x=>x[1]).sort((a,b)=>b.date.localeCompare(a.date));
  if(!L.length)return [];const score={},why={};
  L.forEach((m,i)=>m.issues.forEach(t=>{const f=(SX_ISSUES.find(x=>x[0]===t)||[])[1];if(!f)return;score[f]=(score[f]||0)+(i===0?2:1);(why[f]=why[f]||[]).push(t)}));
  // a session already given to it since that game counts as one step done
  Object.entries(CN.plan).forEach(([k,p])=>{if(/^\d{4}-/.test(k)&&k>L[L.length-1].date&&k<day&&p&&p.focus&&score[p.focus])score[p.focus]-=1});
  return Object.keys(score).filter(f=>score[f]>0).sort((a,b)=>score[b]-score[a]).map(f=>({focus:f,why:[...new Set(why[f])],vs:L[0].opp}))}
// drills coaches rated: id -> total of 👍 (+1) and 👎 (-1) over the last ten weeks
function sxRated(day){const out={};Object.entries((CN&&CN.plan)||{}).forEach(([k,p])=>{if(!/^\d{4}-/.test(k)||k>=day||k<sxIso(day,-70)||!p)return;(p.blocks||[]).forEach(b=>{if(b.id&&b.r)out[b.id]=(out[b.id]||0)+b.r})});return out}
// the season plan block that covers a day
function sxSeasonFor(day){const s=cnGet("plan","_season");if(!s||!Array.isArray(s.blocks))return null;
  for(const b of s.blocks){const end=sxIso(b.from,7*(+b.weeks||1)-1);if(day>=b.from&&day<=end){const wk=Math.floor((new Date(day+"T12:00:00")-new Date(b.from+"T12:00:00"))/6048e5)+1;return {focus:b.focus,week:wk,weeks:+b.weeks||1,fest:wk===(+b.weeks||1)&&(+b.weeks||1)>2}}}return null}

// how many players a drill needs, read from its "players" line ("Pairs", "Groups of 4-6", "6-12", "2 v 2 + keepers")
function sxNeed(d){const s=String(d.players||"").toLowerCase();let n=4;const vs=s.match(/(\d+)\s*v\s*(\d+)/),num=s.match(/(\d+)/);
  if(vs)n=+vs[1]+ +vs[2];else if(/pair/.test(s))n=2;else if(/whole|squad|two teams/.test(s))n=4;else if(num)n=+num[1];return n+(/keeper/.test(s)&&!/1 server/.test(s)?1:0)}
const sxKeeper=d=>/keeper/i.test(String(d.players||""))||(d.focus||[]).includes("Goalkeeping");
// space a drill wants, from the yards in its kit list and set-up: full, half or small
function sxRoom(d){const t=`${d.equipment||""} ${d.setup||""}`.toLowerCase();if(/full pitch|full-size pitch/.test(t))return "full";const y=[...t.matchAll(/(\d{2,3})\s*(?:x\s*\d{2,3}\s*)?(?:yards|yds|m\b|metres)/g)].map(m=>+m[1]);
  return /half pitch|half a pitch/.test(t)||Math.max(0,...y)>=35?"half":"small"}
function sxFits(d,tn){if(!tn)return true;if(sxNeed(d)>tn.n)return false;if(!tn.keeper&&sxKeeper(d))return false;const r=sxRoom(d),o={small:0,half:1,full:2};return o[r]<=o[tn.space||"full"]}
// how to split the players tonight for one drill
function sxSplit(d,n){const s=String(d.players||"").toLowerCase(),g=s.match(/(?:groups? of|teams? of)\s*(\d+)/),gk=/keeper/.test(s)?" Keepers in goal.":"";
  if((d.focus||[]).includes("Game")||/two teams|\d+\s*v\s*\d+/.test(s)){const a=Math.ceil(n/2),b=Math.floor(n/2);return n>=12?`Two games of ${Math.ceil(n/4)} v ${Math.floor(n/4)}, or ${a} v ${b}.${gk}`:`${a} v ${b}${a!==b?" (a coach joins the smaller side, or rotate a player on)":""}.${gk}`}
  if(/pair/.test(s))return n%2?`${Math.floor(n/2)} pairs, one group of 3.`:`${n/2} pairs.`;
  if(g){const k=+g[1],full=Math.max(1,Math.floor(n/k)),left=n-full*k;return left?`${full} group${full===1?"":"s"} of ${k}, put the other ${left} in ${left===1?"one of them":"a smaller group"}.`:`${full} group${full===1?"":"s"} of ${k}.`}
  return `All ${n} together.`}
function sxShrink(d,space){if(space==="full")return "";const r=sxRoom(d);if(space==="small"&&r!=="small")return " Make the area about half the size.";if(space==="small")return " Keep the grid tight, about 15 x 15 yards.";return ""}

// pick a drill for a focus: fits tonight, not 👎 lately, prefers 👍, avoids what was used last week
function sxPick(f,used,p,day){const age=sxAge(),okA=d=>!age||((d.age_from||0)<=age&&(d.age_to||99)>=age),R=sxRated(day||todayLocal()),last=new Set(((cnGet("plan",sxIso(day||todayLocal(),-7))||{}).blocks||[]).map(b=>b.id));
  let c=(DRILLS||[]).filter(d=>okA(d)&&(d.focus||[]).includes(f)&&!used.has(d.id));const tn=p&&p.tonight;
  const narrow=(arr,test)=>{const x=arr.filter(test);return x.length?x:arr};
  if(f!=="Goalkeeping"&&!(p&&p.focus==="Goalkeeping"))c=narrow(c,d=>!(d.focus||[]).includes("Goalkeeping"));if(tn)c=narrow(c,d=>sxFits(d,tn));c=narrow(c,d=>(R[d.id]||0)>=0);c=narrow(c,d=>!last.has(d.id));if(!c.length)return null;
  const bag=[];c.forEach(d=>{const w=(R[d.id]||0)>0?3:1;for(let i=0;i<w;i++)bag.push(d)});return bag[Math.floor(Math.random()*bag.length)]}
// the focus a new plan gets: what the coach picked, else what the last match says, else the season plan
function sxAutoFocus(p,day){if(p.focus)return p.focus;const w=sxWork(day)[0];if(w)return w.focus;const s=sxSeasonFor(day);return s&&!s.fest?s.focus:""}

// Tonight mode: rebuild the plan around who's here, the time and the space
function sxTnStart(){const day=sxDay,p=sxDraft,roster=players.filter(x=>x.current).map(x=>x.name),prev=p.tonight;let who;
  if(prev&&Array.isArray(prev.who))who=prev.who.filter(n=>roster.includes(n));
  else if(ATT&&ATT[day])who=ATT[day].slice();
  else{const a=TAV[day]||{};who=roster.filter(n=>a[n]==="yes"||a[n]==="maybe");if(!who.length)who=roster.filter(n=>a[n]!=="no")}
  const total=p.blocks.reduce((a,x)=>a+(+x.mins||0),0)||+p.mins||60;
  sxTn={who:new Set(who),mins:prev&&prev.mins||total,space:prev&&prev.space||"full",keeper:prev?!!prev.keeper:true}}
function sxTnPanel(){const roster=players.filter(x=>x.current).sort((a,b)=>(+a.num||99)-(+b.num||99)),T=sxTn,a=TAV[sxDay]||{};
  return `<section class="card stack sxtn"><h3 style="margin:0">🌙 Tonight mode</h3><p class="hint" style="margin:0">Tick who's here, then rebuild. Drills that need more players, a keeper or more room get swapped, the minutes fit the time you've got, and each drill says how to split the players.${Object.keys(a).length?" Ticks start from the availability answers.":""}</p>
    <div class="sxwho">${roster.map(p=>`<label class="sxkid${T.who.has(p.name)?" on":""}"><input type="checkbox" data-sxwho="${esc(p.name)}"${T.who.has(p.name)?" checked":""}>${esc(p.name)}${a[p.name]?`<small>${a[p.name]==="yes"?"said yes":a[p.name]==="no"?"said no":"maybe"}</small>`:""}</label>`).join("")}</div>
    <p class="hint" style="margin:0"><b id="sxTnN">${T.who.size}</b> here. <button class="mini" id="sxTnAll">Everyone</button> <button class="mini" id="sxTnNone">Nobody</button></p>
    <div class="grid2"><label class="f">Time we've got (minutes)<input type="number" id="sxTnM" min="15" max="150" value="${+T.mins||60}"></label>
      <label class="f">Space<select id="sxTnS">${Object.entries(SX_SPACE).map(([k,v])=>`<option value="${k}"${T.space===k?" selected":""}>${v}</option>`).join("")}</select></label></div>
    <label class="row" style="gap:8px;justify-content:flex-start;cursor:pointer"><input type="checkbox" id="sxTnK"${T.keeper?" checked":""} style="width:20px;height:20px"> A keeper is here tonight</label>
    <div class="btns"><button class="btn gold" id="sxTnGo">Rebuild for tonight</button><button class="btn ghost" id="sxTnX">Close</button></div></section>`}
function sxTnRead(){if(!sxTn)return;const m=$("#sxTnM"),s=$("#sxTnS"),k=$("#sxTnK");if(m)sxTn.mins=Math.max(15,Math.min(150,+m.value||60));if(s)sxTn.space=s.value;if(k)sxTn.keeper=k.checked}
function sxTnApply(){const p=sxDraft,T=sxTn,n=T.who.size,tn={n,mins:T.mins,space:T.space,keeper:T.keeper,who:[...T.who]};p.tonight=tn;p.mins=T.mins;
  if(!p.blocks.length)p.blocks=sxLocal(Object.assign({},p,{mins:T.mins,focus:sxAutoFocus(p,sxDay)}),sxDay);
  const used=new Set(p.blocks.map(b=>b.id).filter(Boolean)),swaps=[];
  p.blocks=p.blocks.map(b=>{const d=b.id&&(DRILLS||[]).find(x=>x.id===b.id);if(!d||sxFits(d,tn))return b;
    let alt=null;for(const f of [...(d.focus||[]).filter(x=>x!=="Goalkeeping"||tn.keeper),"Game"]){const a=sxPick(f,used,p,sxDay);if(a&&sxFits(a,tn)){alt=a;break}}
    if(!alt)return b;used.add(alt.id);swaps.push(`${d.title} → ${alt.title}`);return {id:alt.id,title:alt.title,mins:b.mins,note:b.note}});
  // fit the minutes to tonight's time
  const total=p.blocks.reduce((a,x)=>a+(+x.mins||0),0)||1;if(total!==T.mins&&p.blocks.length){let left=T.mins;p.blocks.forEach((b,i)=>{b.mins=i===p.blocks.length-1?Math.max(3,left):Math.max(3,Math.round((+b.mins||10)*T.mins/total));left-=b.mins})}
  p.blocks.forEach(b=>{const d=b.id&&(DRILLS||[]).find(x=>x.id===b.id);b.tn=d?(sxSplit(d,n)+sxShrink(d,T.space)).trim():`${n} players.`;if(d&&!sxFits(d,tn))b.tn+=" Needs adapting tonight."});
  return swaps}

// the season plan editor, on the Session plans page
function sxSeasonDefault(){const mains=sxMains(),out=[];let from=(trUpcoming(1)[0]||{}).iso||todayLocal();for(let i=0;i<5;i++){out.push({from,weeks:6,focus:mains[i%mains.length]});from=sxIso(from,42)}return out}
function sxSeasonCard(){const s=cnGet("plan","_season"),E=sxSeasonEdit;
  if(E)return `<section class="card stack"><h3 style="margin:0">📅 Season plan</h3><p class="hint" style="margin:0">Give each block of weeks a theme. Every training night in a block gets a plan on that theme, and the last week of a block of 3 or more is a festival week: games only. You can still change any night.</p>
    ${E.map((b,i)=>`<div class="sxblk"><label class="f">Starts<input type="date" data-sxbf="${i}" value="${esc(b.from)}"></label><label class="f">Weeks<input type="number" min="1" max="16" data-sxbw="${i}" value="${+b.weeks||6}"></label>
      <label class="f">Theme<select data-sxbt="${i}">${DR_FOCUS.filter(f=>f!=="Warm-up"&&f!=="Game").map(f=>`<option${b.focus===f?" selected":""}>${f}</option>`).join("")}</select></label><button class="mini" data-sxbdel="${i}" aria-label="Remove this block">✕</button></div>`).join("")}
    <div class="btns"><button class="mini" id="sxBAdd">Add a block</button></div>
    <div class="btns"><button class="btn gold" id="sxSSave">Save the season plan</button><button class="btn ghost" id="sxSX">Cancel</button>${s?`<button class="btn ghost" id="sxSDel">Delete it</button>`:""}</div></section>`;
  const bl=s&&Array.isArray(s.blocks)?s.blocks:[],now=sxSeasonFor(todayLocal())||sxSeasonFor((trUpcoming(1)[0]||{}).iso||todayLocal());
  return `<section class="card stack"><h3 style="margin:0">📅 Season plan</h3>${bl.length?`<p class="hint" style="margin:0">${now?`Now: <b>${esc(now.focus)}</b>, week ${now.week} of ${now.weeks}${now.fest?" (festival week)":""}.`:"No block covers this week."}</p>
    <div class="sxblks">${bl.map(b=>`<div class="sxb${now&&now.focus===b.focus&&todayLocal()>=b.from?" on":""}"><b>${esc(b.focus)}</b><small>${esc(shortDay(b.from))} · ${+b.weeks} week${+b.weeks===1?"":"s"}</small></div>`).join("")}</div>
    <div class="btns"><button class="btn gold" id="sxFill">Plan every empty night</button><button class="btn ghost" id="sxSEdit">Change it</button></div>`
    :`<p class="hint" style="margin:0">Theme your training in blocks of weeks, like passing for six weeks, then dribbling, and every training night gets a plan to match.</p><div class="btns"><button class="btn gold" id="sxSEdit">Plan the season</button></div>`}</section>`}
function sxSeasonRead(){if(!sxSeasonEdit)return;document.querySelectorAll("[data-sxbf]").forEach(el=>{const b=sxSeasonEdit[+el.dataset.sxbf];if(b&&el.value)b.from=el.value});
  document.querySelectorAll("[data-sxbw]").forEach(el=>{const b=sxSeasonEdit[+el.dataset.sxbw];if(b)b.weeks=Math.max(1,Math.min(16,+el.value||1))});
  document.querySelectorAll("[data-sxbt]").forEach(el=>{const b=sxSeasonEdit[+el.dataset.sxbt];if(b)b.focus=el.value})}
function sxMinsTR(){if(!TR)return 60;const [a,b]=[TR.start,TR.finish].map(x=>{const m=String(x||"").match(/(\d+):(\d+)/);return m?+m[1]*60+ +m[2]:0});return b>a?Math.max(30,Math.min(120,b-a)):60}
function sxFestival(mins){const used=new Set(),out=[],push=(d,m)=>{if(d){used.add(d.id);out.push({id:d.id,title:d.title,mins:m,note:""})}};
  push(sxPick("Warm-up",used,null),Math.round(mins*.2));push(sxPick("Game",used,null),Math.round(mins*.35));push(sxPick("Game",used,null),mins-out.reduce((a,x)=>a+x.mins,0));
  if(out.length)out[out.length-1].note="Festival week: small-sided games, everyone plays, have fun.";return out}

// after a game: what went wrong, for the next session
function mwCard(m){if(!canWrite||!m||isFixture(m)||m.postponed||!result(m)&&!(m.live&&m.live.status==="ft"))return "";if(!CN)return "";
  if(m.date<sxIso(todayLocal(),-28))return "";const k="m:"+m.id,v=cnGet("plan",k)||{issues:[],note:""},open=mwOpen===m.id||!(v.issues||[]).length;
  const next=sxDays().find(d=>d>todayLocal()||(d===todayLocal()));
  if(!open)return `<section class="card stack"><div class="row" style="justify-content:space-between;gap:8px"><h3 style="margin:0">🧠 Work on at training</h3><button class="mini" data-mwedit="${esc(m.id)}">Change</button></div>
    <p class="hint" style="margin:0">${v.issues.map(esc).join(" · ")}${v.note?`<br>${esc(v.note)}`:""}</p>
    <p class="hint" style="margin:0">The next suggested session works on ${esc([...new Set(v.issues.map(t=>(SX_ISSUES.find(x=>x[0]===t)||[])[1]).filter(Boolean))].join(" and ").toLowerCase())}.</p>${next?`<div class="btns"><button class="btn ghost" data-sxday="${esc(next)}">Plan ${esc(shortDay(next))}</button></div>`:""}</section>`;
  return `<section class="card stack"><h3 style="margin:0">🧠 What should training work on?</h3><p class="hint" style="margin:0">Tick what went wrong in this game. The next suggested session picks drills to fix it. Only coaches see this.</p>
    <div class="sxwho">${SX_ISSUES.map(([t])=>`<label class="sxkid${(v.issues||[]).includes(t)?" on":""}"><input type="checkbox" data-mwi="${esc(t)}"${(v.issues||[]).includes(t)?" checked":""}>${esc(t)}</label>`).join("")}</div>
    <label class="f">Anything else<input type="text" id="mwNote" maxlength="200" value="${esc(v.note||"")}" placeholder="e.g. great effort, struggled on the bigger pitch"></label>
    <div class="btns"><button class="btn gold" data-mwsave="${esc(m.id)}">Save</button>${(v.issues||[]).length?`<button class="btn ghost" data-mwx>Cancel</button>`:""}</div></section>`}

function sxWorkHtml(p){const w=sxWork(sxDay),s=sxSeasonFor(sxDay);if(!w.length&&!s)return "";
  return `<div class="sxwork">${w.length?`<div>🧠 <b>From the last game${w[0].vs?` v ${esc(w[0].vs)}`:""}:</b> ${w.map(x=>`<button class="mini${p.focus===x.focus?" on":""}" data-sxwork="${esc(x.focus)}" title="${esc(x.why.join(", "))}">${esc(x.focus)}</button>`).join(" ")}</div>`:""}${s?`<div>📅 <b>Season plan:</b> ${s.fest?"festival week, games only":`${esc(s.focus)}, week ${s.week} of ${s.weeks}`}${!s.fest&&p.focus!==s.focus?` <button class="mini" data-sxwork="${esc(s.focus)}">Use it</button>`:""}</div>`:""}${!p.focus&&(w.length||s&&!s.fest)?`<div class="hint">With the focus on Mixed, ✨ Suggest works on ${esc((w[0]||s).focus.toLowerCase())}.</div>`:""}</div>`}
// how did it go: stars and 👍/👎 on each drill, for a session that has happened
function sxRateHtml(p){if(!sxDay||sxDay>todayLocal()||!p.blocks.length)return "";const s=+p.stars||0;
  return `<div class="sxrate"><b>How did it go?</b> <span class="sxstars">${[1,2,3,4,5].map(i=>`<button class="mini${i<=s?" on":""}" data-sxstar="${i}" aria-label="${i} out of 5">${i<=s?"★":"☆"}</button>`).join("")}</span>
    <span class="hint"> Rate each drill with 👍 or 👎 too. Suggestions use the 👍 ones more and leave the 👎 ones out for a while.</span></div>`}
function sxRateBtns(b,i){if(!sxDay||sxDay>todayLocal()||!b.id)return "";return `<button class="mini${b.r===1?" on":""}" data-sxr="${i}" data-v="1" aria-label="Worked well">👍</button><button class="mini${b.r===-1?" on":""}" data-sxr="${i}" data-v="-1" aria-label="Didn't work">👎</button>`}

document.addEventListener("click",async e=>{const t=e.target.closest("button");if(!t)return;const d=t.dataset;
  // Tonight mode
  if(t.id==="sxTn"){sxRead();sxTnStart();render();return}
  if(t.id==="sxTnX"){sxTn=null;render();return}
  if(t.id==="sxTnAll"||t.id==="sxTnNone"){sxTnRead();sxTn.who=new Set(t.id==="sxTnAll"?players.filter(x=>x.current).map(x=>x.name):[]);render();return}
  if(t.id==="sxTnGo"){sxRead();sxTnRead();if(sxTn.who.size<2){toast("Tick at least two players.");return}const sw=sxTnApply();sxTn=null;
    toast(sw.length?`Rebuilt for ${sxDraft.tonight.n}: ${sw.length} drill${sw.length===1?"":"s"} swapped. Save the plan to keep it.`:`Rebuilt for ${sxDraft.tonight.n}. Save the plan to keep it.`);render();return}
  if(t.id==="sxTnOff"){sxRead();delete sxDraft.tonight;sxDraft.blocks.forEach(b=>delete b.tn);render();return}
  if(t.id==="sxTnReg"){const tn=sxDraft.tonight;if(!tn||!ATT)return;if(ATT[sxDay]&&!confirm(`Replace the register for ${shortDay(sxDay)}?`))return;
    try{let r=await sb.from("training_attendance").delete().eq("day",sxDay);if(r.error)throw r.error;if(tn.who.length){r=await sb.from("training_attendance").insert(tn.who.map(player=>({day:sxDay,player})));if(r.error)throw r.error}
      ATT[sxDay]=tn.who.slice();toast(`Register saved: ${tn.who.length} at training.`)}catch(x){toast("Couldn't save the register. Try again.")}render();return}
  // ratings
  if(d.sxstar){sxRead();sxDraft.stars=+d.sxstar===+sxDraft.stars?0:+d.sxstar;render();return}
  if(d.sxr!=null){sxRead();const b=sxDraft.blocks[+d.sxr];if(b){const v=+d.v;b.r=b.r===v?0:v}render();return}
  // what to work on, from the last match
  if(d.sxwork){sxRead();sxDraft.focus=d.sxwork;render();return}
  // season plan
  if(t.id==="sxSEdit"){const s=cnGet("plan","_season");sxSeasonEdit=JSON.parse(JSON.stringify(s&&s.blocks&&s.blocks.length?s.blocks:sxSeasonDefault()));render();return}
  if(t.id==="sxSX"){sxSeasonEdit=null;render();return}
  if(t.id==="sxBAdd"){sxSeasonRead();const L=sxSeasonEdit,last=L[L.length-1],mains=sxMains();L.push({from:last?sxIso(last.from,7*(+last.weeks||1)):todayLocal(),weeks:6,focus:mains[L.length%mains.length]});render();return}
  if(d.sxbdel!=null){sxSeasonRead();sxSeasonEdit.splice(+d.sxbdel,1);render();return}
  if(t.id==="sxSSave"){sxSeasonRead();const blocks=sxSeasonEdit.filter(b=>b.from&&b.focus).sort((a,b)=>a.from.localeCompare(b.from));try{await cnSet("plan","_season",{blocks});sxSeasonEdit=null;toast("Season plan saved. Tap Plan every empty night to fill the plans in.")}catch(x){toast("Couldn't save the season plan. Try again.")}render();return}
  if(t.id==="sxSDel"){if(!confirm("Delete the season plan? Plans already made for each night stay."))return;try{await cnDel("plan","_season");sxSeasonEdit=null;toast("Season plan deleted.")}catch(x){toast("Couldn't delete it.")}render();return}
  if(t.id==="sxFill"){if(!DRILLS){toast("The drills library is still loading. Try again in a moment.");return}const days=trUpcoming(40).filter(x=>!x.off).map(x=>x.iso).filter(d=>sxSeasonFor(d)&&!cnGet("plan",d));
    if(!days.length){toast("Every training night in the season plan already has a plan.");return}if(!confirm(`Make plans for ${days.length} training night${days.length===1?"":"s"}? Nights that already have a plan are left alone.`))return;
    t.disabled=true;const mins=sxMinsTR(),rows=days.map(day=>{const s=sxSeasonFor(day),p={focus:s.fest?"":s.focus,mins,blocks:[],note:s.fest?"Festival week: games only, everyone plays.":`${s.focus}, week ${s.week} of ${s.weeks}.`,season:true};p.blocks=s.fest?sxFestival(mins):sxLocal(p,day);return {kind:"plan",k:day,data:p,updated:new Date().toISOString()}});
    const {error}=await sb.from("coach_notes").upsert(rows,{onConflict:"kind,k"});t.disabled=false;if(error){toast("Couldn't make the plans. Try again.");return}rows.forEach(r=>(CN.plan=CN.plan||{})[r.k]=r.data);toast(`${rows.length} plan${rows.length===1?"":"s"} made. Open any night to change it.`);render();return}
  // match review
  if(d.mwedit){mwOpen=d.mwedit;render();return}
  if("mwx" in d){mwOpen=null;render();return}
  if(d.mwsave){const m=matches.find(x=>x.id===d.mwsave);if(!m)return;const issues=[...document.querySelectorAll("[data-mwi]")].filter(x=>x.checked).map(x=>x.dataset.mwi),note=($("#mwNote")||{}).value||"";
    try{if(!issues.length&&!note.trim())await cnDel("plan","m:"+m.id);else await cnSet("plan","m:"+m.id,{date:m.date,opp:m.opp||"",issues,note:note.trim()});mwOpen=null;toast(issues.length?"Saved. The next suggested session will work on it.":"Saved.")}catch(x){toast("Couldn't save that. Try again.")}render();return}
});
document.addEventListener("change",e=>{const el=e.target;
  if(el.dataset&&el.dataset.sxwho!=null&&sxTn){if(el.checked)sxTn.who.add(el.dataset.sxwho);else sxTn.who.delete(el.dataset.sxwho);el.closest("label").classList.toggle("on",el.checked);const n=$("#sxTnN");if(n)n.textContent=sxTn.who.size;return}
  if(el.dataset&&el.dataset.mwi!=null){el.closest("label").classList.toggle("on",el.checked);return}
  if(el.id==="sxTnS"||el.id==="sxTnM"||el.id==="sxTnK")sxTnRead()});

// ---------- season posters: a printable end-of-season poster for the team or one player (25 Nov 2026) ----------
// Our own design, drawn on a canvas at A4 size (2480 x 3508, 300 dpi) from what's already on the site. COACHES ONLY: the
// poster is never shown on the site, a coach downloads, prints or shares it. Players are first names only, as everywhere.
// Scores, results, goals, assists and clean sheets are left off when the team keeps scores back (TEAM.publicScores false)
// or the age group is one where the FA doesn't allow them to be published (U7 to U11), even though coaches can see them:
// the poster then shows games, tournaments, training, awards and moments instead.
let szMode="team",szPl="",szDark=false,szCo=true,szSpOn=true,szHead="",szNote="",szT=null,szBusy=false,szAgain=false,szLast=null;
const szScores=()=>TEAM.publicScores!==false&&!youngAge(TEAM.ageGroup,SP.key);
const szRgb=h=>{const m=/^#?([0-9a-f]{6})$/i.exec(h||"");return m?[0,2,4].map(i=>parseInt(m[1].substr(i,2),16)):[34,53,232]};
const szMix=(a,b,k)=>"#"+szRgb(a).map((v,i)=>Math.round(v*(1-k)+szRgb(b)[i]*k).toString(16).padStart(2,"0")).join("");
const szLum=h=>{const [r,g,b]=szRgb(h);return (r*.299+g*.587+b*.114)/255};
const szA=(h,a)=>`rgba(${szRgb(h).join(",")},${a})`;
function szPal(){const c=TEAM.colours||{},club=c.club||"#2235E8",deep=c.clubDeep||szMix(club,"#000000",.35),gold=c.gold||"#FFD200";
  const acc=szLum(club)>.62?(szLum(deep)<.5?deep:"#14182E"):club;// club colour as text on paper, unless it's too pale to read
  const k=Object.values(TEAM.kits||{})[0]||{body:club,trim:gold,ink:szLum(club)>.6?"#111111":"#FFFFFF"};
  return szDark?{bg:szMix(deep,"#000000",.55),ink:"#FFFFFF",sub:"rgba(255,255,255,.72)",card:"rgba(255,255,255,.07)",line:"rgba(255,255,255,.16)",acc:szLum(club)<.55?szMix(club,"#FFFFFF",.4):club,club,deep,gold,kit:k,faint:"rgba(255,255,255,.12)"}
    :{bg:"#FBFAF6",ink:"#14182E",sub:"#5B6075",card:"#FFFFFF",line:"#E4E1D8",acc,club,deep,gold,kit:k,faint:"#ECEAE3"}}
async function szImg(src){if(!src)return null;try{return await pcImg(src)}catch(e){return null}}
// first names only: the squad is first names already, coaches' names are cut to the first word
const szFirst=s=>String(s||"").trim().split(/\s+/)[0]||"";
function szGames(){return seasonMatches().filter(m=>counted(m)&&!isFixture(m)&&(result(m)||Object.keys(played(m)).length||m.potm))}
function szSponsors(){const out=[],seen=new Set(),add=(name,logo)=>{const k=String(name||logo||"").toLowerCase();if(!k||seen.has(k))return;seen.add(k);out.push({name:name||"",logo:logo||""})};
  if(TEAM.sponsor)add(TEAM.sponsor.name,TEAM.sponsor.logo);if(TEAM.kitSponsor)add(TEAM.kitSponsor.name,TEAM.kitSponsor.logo);if(TEAM.potm&&TEAM.potm.sponsor)add(TEAM.potm.sponsor,TEAM.potm.logo);
  (SPON||[]).forEach(s=>add(s.name,s.logo));return out.slice(0,8)}
function szHomeGround(list){const c={};list.filter(m=>m.ha==="H"&&m.venue).forEach(m=>{const v=String(m.venue).split(",")[0].trim();c[v]=(c[v]||0)+1});return Object.entries(c).sort((a,b)=>b[1]-a[1])[0]?.[0]||""}
function szTrainDays(){return ATT?Object.keys(ATT).filter(d=>seasonOf(d)===season&&ATT[d].length):[]}
function szMoments(list,n){const c=lmCounts(list),t={};Object.entries(c).forEach(([who,o])=>{if(n&&who!==n)return;Object.entries(o).forEach(([k,v])=>t[k]=(t[k]||0)+v)});
  const L=RUGBY?[["tackle","tackles"],["break","line breaks"],["carry","carries"],["turnover","turnovers"],["save","try savers"]]:[["save","saves"],["tackle","tackles"],["block","blocks"],["shot","shots"],["skill","skills"],["chance","chances made"]];
  return L.map(([k,l])=>[t[k]||0,l]).filter(x=>x[0]>0)}

// ---- drawing helpers (on a 1240 x 1754 page, drawn at double size) ----
function szCtx(){const W=1240,H=1754,c=document.createElement("canvas");c.width=W*2;c.height=H*2;const x=c.getContext("2d");x.scale(2,2);return {c,x,W,H}}
function szRR(x,a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()}
const SZF={d:'"Archivo Black","Arial Black",Arial,sans-serif',b:'Archivo,Arial,sans-serif'};
function szT2(x,s,a,b,o){o=o||{};let px=o.px||30;const f=()=>`${o.w||""} ${px}px ${o.f==="b"?SZF.b:SZF.d}`.trim();x.font=f();if(o.max)while(px>10&&x.measureText(s).width>o.max){px-=1;x.font=f()}
  x.fillStyle=o.c||"#000";x.textAlign=o.al||"left";x.textBaseline=o.bl||"alphabetic";if(o.ls&&"letterSpacing" in x)x.letterSpacing=o.ls+"px";x.fillText(s,a,b);if("letterSpacing" in x)x.letterSpacing="0px";return px}
function szWrap(x,items,a,b,maxW,lh,o){// lays words or chips out in lines; returns the y after the last line
  let cx=a,cy=b;x.font=`${o.w||600} ${o.px}px ${SZF.b}`;items.forEach((s,i)=>{const t=s+(i<items.length-1?(o.sep||"   "):"");const w=x.measureText(t).width;if(cx>a&&cx+w>a+maxW){cx=a;cy+=lh}x.fillStyle=o.c;x.textAlign="left";x.fillText(t,cx,cy);cx+=w});return cy+lh}
function szLabel(x,P,s,a,b){x.fillStyle=P.gold;x.fillRect(a,b-17,6,22);szT2(x,s.toUpperCase(),a+16,b,{px:21,c:P.sub,f:"b",w:800,ls:2})}
function szShirt(x,cx,top,w,P,num){const k=P.kit,h=w*.92,s=w/100;x.save();x.translate(cx-w/2,top);x.scale(s,s);
  x.beginPath();x.moveTo(30,0);x.quadraticCurveTo(50,12,70,0);x.lineTo(100,16);x.lineTo(92,40);x.lineTo(80,35);x.lineTo(80,92);x.lineTo(20,92);x.lineTo(20,35);x.lineTo(8,40);x.lineTo(0,16);x.closePath();
  x.fillStyle=k.body||P.club;x.fill();x.lineWidth=2.4;x.strokeStyle=szLum(k.body||P.club)>.85?"#C9C6BD":szA("#000000",.18);x.stroke();
  x.fillStyle=k.trim||P.gold;x.beginPath();x.moveTo(30,0);x.quadraticCurveTo(50,12,70,0);x.lineTo(64,0);x.quadraticCurveTo(50,8,36,0);x.closePath();x.fill();
  x.restore();if(num!==""&&num!=null)szT2(x,String(num),cx,top+h*.72,{px:Math.round(w*.42),c:k.ink||"#FFFFFF",al:"center"})}
function szCrestDisc(x,img,cx,cy,r,P){x.fillStyle="#FFFFFF";x.beginPath();x.arc(cx,cy,r,0,7);x.fill();x.lineWidth=6;x.strokeStyle=P.gold;x.stroke();
  if(img){const s=Math.min(r*1.45/img.width,r*1.45/img.height);x.drawImage(img,cx-img.width*s/2,cy-img.height*s/2,img.width*s,img.height*s)}}
function szBand(x,W,h,P){x.fillStyle=P.deep;x.fillRect(0,0,W,h);x.save();x.beginPath();x.rect(0,0,W,h);x.clip();x.strokeStyle=szA(P.club,.55);x.lineWidth=44;
  for(let k=W*.42;k<W+h;k+=104){x.beginPath();x.moveTo(k,0);x.lineTo(k-h*.8,h);x.stroke()}x.restore();x.fillStyle=P.gold;x.fillRect(0,h-10,W,10)}
function szPill(x,s,a,b,P,al){x.font=`800 26px ${SZF.b}`;if("letterSpacing" in x)x.letterSpacing="2px";const w=x.measureText(s).width+44;if("letterSpacing" in x)x.letterSpacing="0px";const l=al==="center"?a-w/2:a;
  szRR(x,l,b,w,50,25);x.fillStyle=P.gold;x.fill();szT2(x,s,l+22,b+34,{px:26,c:(TEAM.colours||{}).goldInk||"#14182E",f:"b",w:800,ls:2})}
function szTile(x,a,b,w,h,v,l,P,hi){szRR(x,a,b,w,h,22);x.fillStyle=hi?P.acc:P.card;x.fill();if(!hi&&!szDark){x.lineWidth=2;x.strokeStyle=P.line;x.stroke()}
  szT2(x,String(v),a+w/2,b+h*.6,{px:Math.min(88,h*.52),c:hi?(szLum(P.acc)>.6?"#14182E":"#FFFFFF"):P.acc,al:"center",max:w-20});
  szT2(x,l.toUpperCase(),a+w/2,b+h-24,{px:20,c:hi?(szLum(P.acc)>.6?"#14182E":"rgba(255,255,255,.85)"):P.sub,al:"center",f:"b",w:800,ls:1.5,max:w-16})}
async function szFoot(x,W,H,P){const sp=szSpOn?szSponsors():[];const y0=H-118;x.fillStyle=P.line;x.fillRect(60,y0,W-120,2);
  if(sp.length){szT2(x,"PROUDLY SUPPORTED BY",60,y0+34,{px:18,c:P.sub,f:"b",w:800,ls:2});let a=60;const top=y0+48,hh=52;
    for(const s of sp){const im=await szImg(s.logo);if(im){const w=Math.min(170,hh*im.width/im.height);if(szDark){szRR(x,a-6,top-6,w+12,hh+12,8);x.fillStyle="#FFFFFF";x.fill()}x.drawImage(im,a,top,w,hh);a+=w+34}
      else{const px=szT2(x,s.name,a,top+36,{px:26,c:P.ink,f:"b",w:800,max:260});x.font=`800 ${px}px ${SZF.b}`;a+=x.measureText(s.name).width+34}if(a>W-300)break}}
  if(TEAM.poweredBy!==false)szT2(x,"Made with Touchline Tales",W-60,H-30,{px:17,c:P.sub,f:"b",w:600,al:"right"});
  szT2(x,`${ctTeam()} · ${season}`.toUpperCase(),W-60,y0+34,{px:18,c:P.sub,f:"b",w:800,al:"right",ls:2})}
async function szFonts(){try{await Promise.all(['80px "Archivo Black"','800 30px Archivo','600 30px Archivo'].map(f=>document.fonts&&document.fonts.load(f)))}catch(e){}}

// ---- the team poster ----
async function szTeam(){await szFonts();const {c,x,W,H}=szCtx(),P=szPal(),sc=szScores(),list=szGames(),st=teamStats(list),ps=playerStats(list),crest=await szImg(CREST);
  x.fillStyle=P.bg;x.fillRect(0,0,W,H);
  // header
  szBand(x,W,330,P);const sp=szSpOn?szSponsors():[];
  if(sp.length)szT2(x,("Sponsored by "+sp.slice(0,3).map(s=>s.name).join(" & ")).toUpperCase(),W/2,46,{px:18,c:"rgba(255,255,255,.8)",f:"b",w:800,al:"center",ls:3,max:W-120});
  szCrestDisc(x,crest,170,190,112,P);
  szT2(x,String(TEAM.name||"").toUpperCase(),318,178,{px:104,c:"#FFFFFF",max:W-370});
  szT2(x,[TEAM.ageGroup,TEAM.league&&sc?TEAM.league:""].filter(Boolean).join(" · ").toUpperCase(),320,226,{px:28,c:P.gold,f:"b",w:800,ls:2,max:W-380});
  szPill(x,(szHead||`Season ${season}`).toUpperCase(),318,250,P);
  // headline numbers
  const tiles=sc?[[st.P,"Played"],[st.W,"Won",1],[st.D,"Drawn"],[st.L,"Lost"],[st.P?Math.round(st.W/st.P*100)+"%":"–","Win rate"]]
    :[[list.length,"Games"],[seasonTournaments().length,"Tournaments"],[szTrainDays().length||insRoster(list).length,szTrainDays().length?"Training":"Players",0],[Object.values(ps).reduce((a,o)=>a+(o.apps||0),0),"Appearances",1],[list.filter(m=>m.potm).length+pomSeason(season).length,"Awards"]];
  const tw=(W-120-4*20)/5;tiles.forEach(([v,l,hi],i)=>szTile(x,60+i*(tw+20),370,tw,170,v,l,P,hi));
  // every result in order, or games month by month
  let y=600;
  if(sc){szLabel(x,P,"Every result, in order",60,y);const R=list.filter(result),n=R.length,per=n<=24?Math.max(n,1):Math.ceil(n/2),sz=Math.min(n<=24?44:38,Math.floor((W-120)/per)-6);
    R.forEach((m,i)=>{const r=result(m),row=i<per?0:1,col=row?i-per:i,a=60+col*(sz+6),b=y+22+row*(sz+8);szRR(x,a,b,sz,sz,7);
      x.fillStyle=r==="W"?P.acc:r==="D"?P.gold:szDark?"rgba(255,255,255,.22)":"#C8C5BC";x.fill();szT2(x,r,a+sz/2,b+sz*.72,{px:sz*.55,c:r==="W"?(szLum(P.acc)>.6?"#14182E":"#FFFFFF"):r==="L"&&szDark?"#FFFFFF":"#14182E",al:"center"})});
    if(!n)szT2(x,"No results yet this season.",60,y+52,{px:26,c:P.sub,f:"b",w:600})}
  else{szLabel(x,P,"Games month by month",60,y);const ms=[7,8,9,10,11,0,1,2,3,4,5],cnt=ms.map(mo=>list.filter(m=>+m.date.slice(5,7)-1===mo).length),mx=Math.max(1,...cnt),bw=(W-120)/ms.length;
    ms.forEach((mo,i)=>{const h=cnt[i]?Math.max(10,cnt[i]/mx*62):3,a=60+i*bw+8,b=y+86-h;szRR(x,a,b,bw-16,h,5);x.fillStyle=cnt[i]?P.acc:P.faint;x.fill();
      if(cnt[i])szT2(x,String(cnt[i]),a+(bw-16)/2,b-8,{px:20,c:P.ink,al:"center"});szT2(x,MONTHS[mo].toUpperCase(),a+(bw-16)/2,y+112,{px:17,c:P.sub,f:"b",w:800,al:"center"})})}
  // two columns
  y=740;const L=60,R0=W/2+12,CW=W/2-72;
  const card=(a,b,w,h)=>{szRR(x,a,b,w,h,24);x.fillStyle=P.card;x.fill();if(!szDark){x.lineWidth=2;x.strokeStyle=P.line;x.stroke()}};
  if(sc){card(L,y,CW,250);szLabel(x,P,`${SP.Goals} scored and conceded`,L+28,y+46);
    szT2(x,String(st.F),L+28,y+150,{px:96,c:P.acc});szT2(x,"SCORED",L+30,y+182,{px:20,c:P.sub,f:"b",w:800,ls:2});
    szT2(x,String(st.A),L+CW-28,y+150,{px:96,c:P.ink,al:"right"});szT2(x,"CONCEDED",L+CW-30,y+182,{px:20,c:P.sub,f:"b",w:800,ls:2,al:"right"});
    const tot=Math.max(1,st.F+st.A),bx=L+28,bw=CW-56,fw=bw*st.F/tot;szRR(x,bx,y+204,bw,18,9);x.fillStyle=szDark?"rgba(255,255,255,.25)":"#D8D5CC";x.fill();if(st.F){szRR(x,bx,y+204,Math.max(18,fw),18,9);x.fillStyle=P.acc;x.fill()}
    szT2(x,`${st.GD>0?"+":""}${st.GD}`,L+CW/2,y+128,{px:46,c:P.gold,al:"center"});szT2(x,"DIFFERENCE",L+CW/2,y+160,{px:16,c:P.sub,f:"b",w:800,al:"center",ls:2});
    const R=list.filter(result),win=R.filter(m=>result(m)==="W").sort((a,b)=>(b.us-b.them)-(a.us-a.them)||b.us-a.us)[0],cs=SP.keeper?R.filter(m=>+m.them===0).length:null,hi=R.slice().sort((a,b)=>b.us-a.us)[0];
    const half=(CW-20)/2;card(L,y+272,half,190);card(L+half+20,y+272,half,190);
    szLabel(x,P,"Biggest win",L+24,y+314);if(win){szT2(x,`${win.us}–${win.them}`,L+half/2,y+392,{px:64,c:P.acc,al:"center",max:half-30});szT2(x,`v ${win.opp}`.toUpperCase(),L+half/2,y+436,{px:18,c:P.sub,f:"b",w:800,al:"center",max:half-30})}
    else szT2(x,"Still to come",L+half/2,y+392,{px:30,c:P.sub,al:"center"});
    const b2=L+half+20;if(cs!=null){szLabel(x,P,"Clean sheets",b2+24,y+314);szT2(x,String(cs),b2+half/2,y+410,{px:92,c:P.acc,al:"center"})}
    else{szLabel(x,P,"Most in a game",b2+24,y+314);szT2(x,hi?String(hi.us):"–",b2+half/2,y+392,{px:64,c:P.acc,al:"center"});if(hi)szT2(x,`v ${hi.opp}`.toUpperCase(),b2+half/2,y+436,{px:18,c:P.sub,f:"b",w:800,al:"center",max:half-30})}
    // right: top scorer and every scorer
    card(R0,y,CW,462);// noScorers: the same card shows the player of the match awards instead of scorers
    const sc2=(NOSC?Object.entries(ps).filter(([,o])=>o.potm>0).map(([n,o])=>[n,{goals:o.potm}]):Object.entries(ps).filter(([,o])=>o.goals>0)).sort((a,b)=>b[1].goals-a[1].goals||a[0].localeCompare(b[0]));
    szLabel(x,P,NOSC?`Most ${POTM}`:`Top ${RUGBY?"try scorer":"scorer"}`,R0+28,y+46);
    if(sc2.length){const [tn,to]=sc2[0],joint=sc2.filter(([,o])=>o.goals===to.goals).map(([n])=>n);szShirt(x,R0+96,y+74,124,P,joint.length>1?"":numOf(tn));
      szT2(x,(joint.length>1?joint.slice(0,3).join(" & "):tn).toUpperCase(),R0+184,y+130,{px:54,c:P.ink,max:CW-210});szT2(x,`${to.goals} ${NOSC?(to.goals===1?"award":"awards"):to.goals===1?SP.goal:SP.goals}`.toUpperCase(),R0+186,y+178,{px:30,c:P.acc,f:"b",w:800,ls:1})}
    else szT2(x,NOSC?"None yet":"No scorers yet",R0+28,y+140,{px:34,c:P.sub});
    szT2(x,NOSC?"EVERY AWARD":`ALL OUR ${SP.Goals.toUpperCase()==="GOALS"?"SCORERS":"TRY SCORERS"}`,R0+28,y+246,{px:18,c:P.sub,f:"b",w:800,ls:2});
    let yy=szWrap(x,sc2.map(([n,o])=>`${n} ${o.goals}`),R0+28,y+282,CW-56,34,{px:25,w:600,c:P.ink,sep:"  ·  "});
    const top=(k)=>Object.entries(ps).filter(([,o])=>(o[k]||0)>0).sort((a,b)=>b[1][k]-a[1][k])[0];
    const ta=SP.assists&&assistsTracked(season)&&top("assists"),tp=top("potm");
    if(ta)szT2(x,`MOST ASSISTS  ${ta[0].toUpperCase()} (${ta[1].assists})`,R0+28,Math.max(yy,y+392),{px:20,c:P.acc,f:"b",w:800,ls:1,max:CW-56});
    if(tp&&!NOSC)szT2(x,`MOST ${POTM.toUpperCase()}  ${tp[0].toUpperCase()} (${tp[1].potm})`,R0+28,y+430,{px:20,c:P.acc,f:"b",w:800,ls:1,max:CW-56})}
  else{// no scores: tournaments and awards
    card(L,y,CW,462);szLabel(x,P,"Tournaments",L+28,y+46);const ts=seasonTournaments().sort((a,b)=>(a.date||"").localeCompare(b.date||""));let yy=y+96;
    if(!ts.length)szT2(x,"None yet this season",L+28,yy,{px:26,c:P.sub,f:"b",w:600});
    const tm=szMoments(list);ts.slice(0,tm.length?4:6).forEach(t=>{szT2(x,(t.name||"Tournament").toUpperCase(),L+28,yy,{px:26,c:P.ink,max:CW-56});szT2(x,[t.trophy,t.potm?`Player of the tournament: ${t.potm}`:""].filter(Boolean).join(" · ")||(t.date?niceD(t.date):""),L+28,yy+28,{px:20,c:P.acc,f:"b",w:700,max:CW-56});yy+=66});
    if(tm.length){szT2(x,"ON THE PITCH",L+28,y+340,{px:18,c:P.sub,f:"b",w:800,ls:2});szWrap(x,tm.map(([v,l])=>`${v} ${l}`),L+28,y+374,CW-56,32,{px:23,w:600,c:P.ink,sep:"  ·  "})}
    card(R0,y,CW,462);szLabel(x,P,"Player of the month",R0+28,y+46);yy=y+96;const pm=pomSeason(season).slice().sort((a,b)=>a.month.localeCompare(b.month));
    if(!pm.length)szT2(x,"Picked each month by the coaches",R0+28,yy,{px:24,c:P.sub,f:"b",w:600});
    pm.slice(0,5).forEach(p=>{szT2(x,pomMonthName(p.month).toUpperCase(),R0+28,yy,{px:20,c:P.sub,f:"b",w:800,ls:2});szT2(x,p.player.toUpperCase(),R0+CW-28,yy,{px:28,c:P.acc,al:"right",max:CW-260});yy+=44});
    const aw=Object.entries(ps).filter(([,o])=>o.potm>0).sort((a,b)=>a[0].localeCompare(b[0]));
    if(aw.length){szT2(x,POTM.toUpperCase(),R0+28,Math.max(yy+14,y+330),{px:18,c:P.sub,f:"b",w:800,ls:2,max:CW-56});szWrap(x,aw.map(([n,o])=>`${n} ${o.potm}`),R0+28,Math.max(yy+48,y+364),CW-56,32,{px:23,w:600,c:P.ink,sep:"  ·  "})}}
  // the squad
  y=1236;szLabel(x,P,"The squad",60,y);const sq=players.filter(inGames).sort((a,b)=>(+a.num||99)-(+b.num||99)||a.name.localeCompare(b.name)),n=sq.length;
  const cols=Math.min(10,Math.max(6,Math.ceil(n/3))),rows=Math.ceil(n/cols),cw=(W-120)/cols,rh=Math.min(150,(1490-y-24)/Math.max(rows,1)),sw=Math.min(100,cw*.7,(rh-46)/.92);
  sq.forEach((p,i)=>{const r=Math.floor(i/cols),cI=i%cols,inRow=Math.min(cols,n-r*cols),off=(cols-inRow)*cw/2,cx=60+off+cI*cw+cw/2,top=y+22+r*rh;
    szShirt(x,cx,top,sw,P,p.num??"");szT2(x,p.name.toUpperCase(),cx,top+sw*.92+24,{px:17,c:P.ink,f:"b",w:800,al:"center",max:cw-8})});
  // coaches, home ground, honours
  y=1508;const third=(W-120-40)/3,boxes=[];
  const co=szCo?(CTEAM||[]).filter(c=>c.email).map(c=>{const r=c.role&&CR_ROLES[c.role]?CR_ROLES[c.role][1]:"";return [szFirst(coachName(c.email)),r]}).filter(c=>c[0]).slice(0,4):[];
  if(co.length)boxes.push(["Coaches",co.map(([n,r])=>r&&r!=="Coach"?`${n} (${r.toLowerCase()})`:n).join(", ")]);
  const hg=szHomeGround(list);if(hg)boxes.push(["Home ground",hg]);
  const tr=seasonTournaments().filter(t=>t.trophy&&/winner|champion|runner/i.test(t.trophy));if(tr.length)boxes.push(["Honours",tr.map(t=>`${t.trophy} · ${t.name||""}`).join(", ")]);
  if(TEAM.league&&boxes.length<3&&sc)boxes.push(["League",TEAM.league]);
  if(boxes.length<3&&TR)boxes.push(["Training",`${TR.day}s, ${String(TR.venue||"").split(",")[0]}`]);
  boxes.slice(0,3).forEach(([h,t],i)=>{const a=60+i*(third+20);szLabel(x,P,h,a,y+18);szLines(x,String(t),third-10,24,2).forEach((l,k)=>szT2(x,l,a,y+54+k*30,{px:24,c:P.ink,f:"b",w:700,max:third-10}))});
  await szFoot(x,W,H,P);return c}
function szLines(x,t,maxW,px,max){x.font=`700 ${px}px ${SZF.b}`;const out=[];let ln="";t.split(" ").forEach(w=>{const tt=ln?ln+" "+w:w;if(x.measureText(tt).width>maxW&&ln){out.push(ln);ln=w}else ln=tt});if(ln)out.push(ln);
  if(out.length>max){out.length=max;out[max-1]+="…"}return out}
const niceD=d=>ukDate(d);

// ---- the player poster ----
async function szPlayer(n){await szFonts();const {c,x,W,H}=szCtx(),P=szPal(),sc=szScores(),list=szGames(),o=playerStats(list)[n]||{apps:0,goals:0,assists:0,potm:0,gk:0,cs:0},crest=await szImg(CREST),photo=await szImg(PHOTOS[n]);
  x.fillStyle=P.bg;x.fillRect(0,0,W,H);
  szBand(x,W,250,P);szCrestDisc(x,crest,130,124,82,P);
  szT2(x,ctTeam().toUpperCase(),240,112,{px:56,c:"#FFFFFF",max:W-300});szPill(x,(szHead||`Season ${season}`).toUpperCase(),240,140,P);
  // hero: number, name and photo
  const num=numOf(n),pos=pcPos(n,list);
  const fx=W-60-400,fy=290,fw=400,fh=440;
  if(num!==""){x.save();x.globalAlpha=szDark?.14:.08;szT2(x,String(num),fx-30,700,{px:380,c:P.acc,al:"right"});x.restore()}
szRR(x,fx,fy,fw,fh,34);x.fillStyle=P.acc;x.fill();
  if(photo){x.save();szRR(x,fx+12,fy+12,fw-24,fh-24,26);x.clip();const s=Math.max((fw-24)/photo.width,(fh-24)/photo.height);x.drawImage(photo,fx+fw/2-photo.width*s/2,fy+fh/2-photo.height*s/2,photo.width*s,photo.height*s);x.restore()}
  else{x.save();szRR(x,fx,fy,fw,fh,34);x.clip();x.strokeStyle=szA("#FFFFFF",.12);x.lineWidth=30;for(let k=fx;k<fx+fw+fh;k+=80){x.beginPath();x.moveTo(k,fy);x.lineTo(k-fh*.7,fy+fh);x.stroke()}x.restore();szShirt(x,fx+fw/2,fy+100,250,P,num)}
  if(num!==""){x.beginPath();x.arc(fx+fw-46,fy+fh-46,54,0,7);x.fillStyle=P.gold;x.fill();x.lineWidth=6;x.strokeStyle=P.bg;x.stroke();szT2(x,String(num),fx+fw-46,fy+fh-26,{px:54,c:(TEAM.colours||{}).goldInk||"#14182E",al:"center"})}
  szT2(x,"PLAYER",60,370,{px:22,c:P.sub,f:"b",w:800,ls:4});
  szT2(x,n.toUpperCase(),56,480,{px:140,c:P.ink,max:fx-90});
  let hy=540;if(pos){szT2(x,`USUALLY PLAYS ${pos}`,60,hy,{px:24,c:P.acc,f:"b",w:800,ls:2,max:fx-100});hy+=44}
  if(szNote){x.font=`italic 600 30px ${SZF.b}`;const words=(`“${szNote}”`).split(" ");let ln="",yy=hy+20,k=0;words.forEach(w=>{const t=ln?ln+" "+w:w;if(x.measureText(t).width>fx-110&&ln){if(k<4){x.fillStyle=P.ink;x.textAlign="left";x.fillText(ln,60,yy)}k++;yy+=40;ln=w}else ln=t});if(k<4){x.fillStyle=P.ink;x.fillText(ln,60,yy)}
    szT2(x,"— THE COACHES",60,Math.min(yy,hy+20+3*40)+40,{px:18,c:P.sub,f:"b",w:800,ls:2})}
  // stat tiles
  const tp=seasonTournaments().filter(t=>tSquad(t).includes(n)||tGames(t).some(m=>n in played(m))).length,pom=pomOf(n).filter(p=>seasonOf(p.month+"-15")===season).length,tr=szTrainDays().filter(d=>ATT[d].includes(n)).length;
  const shown=new Set(mdShown().filter(d=>sc||!d.sc).map(d=>d.id)),med=playerMedals(n,list).filter(m=>shown.has(m.id)).length;
  const T=[[o.apps||0,"Games",1,1]];if(sc){if(!NOSC)T.push([o.goals||0,SP.Goals]);if(SP.assists&&assistsTracked(season))T.push([o.assists||0,"Assists"]);if(RUGBY)T.push([o.pts||0,"Points"]);if(SP.keeper&&o.gk)T.push([o.cs||0,"Clean sheets"])}
  T.push([o.potm||0,POTM.length>22?"Player of the match":POTM],[pom,"Player of the month"],[tp,"Tournaments"],[tr,"Training sessions"],[med,"Medals"]);
  const TT=T.filter(t=>t[3]||t[0]>0).slice(0,8),per=TT.length<=5?Math.max(TT.length,1):TT.length===6?3:4,tw=(W-120-(per-1)*20)/per,rowsN=Math.ceil(TT.length/per);
  TT.forEach(([v,l,hi],i)=>{const r=Math.floor(i/per),cI=i%per;szTile(x,60+cI*(tw+20),770+r*146,tw,130,v,l,P,hi)});
  // game by game
  let y=770+rowsN*146+36;szLabel(x,P,"Game by game",60,y);const G=list,gw=Math.min(48,(W-120)/Math.max(G.length,1)-6);let gx=60,gy=y+24;
  G.forEach(m=>{const pl=played(m),on=insIn(m,n),g=sc?+pl[n]||0:0,star=m.potm===n;if(gx+gw>W-60){gx=60;gy+=gw+30}
    szRR(x,gx,gy,gw,gw,9);x.fillStyle=on?P.acc:P.faint;x.fill();if(star){x.fillStyle=P.gold;x.beginPath();x.arc(gx+gw/2,gy+gw/2,gw*.24,0,7);x.fill()}
    if(g)szT2(x,String(g),gx+gw/2,gy+gw+24,{px:Math.min(20,gw*.5),c:P.acc,al:"center"});gx+=gw+6});
  gy+=gw+(sc?58:38);x.font=`700 19px ${SZF.b}`;let lx=60;[[P.acc,"Played"],[P.faint,"Didn't play"],[P.gold,POTM.charAt(0).toUpperCase()+POTM.slice(1),1]].concat(sc?[[null,`Number under a game = ${SP.goals}`]]:[]).forEach(([col,l,dot])=>{
    if(col){szRR(x,lx,gy-16,20,20,5);x.fillStyle=dot?P.acc:col;x.fill();if(dot){x.fillStyle=col;x.beginPath();x.arc(lx+10,gy-6,5,0,7);x.fill()}lx+=28}szT2(x,l,lx,gy,{px:19,c:P.sub,f:"b",w:700});x.font=`700 19px ${SZF.b}`;lx+=x.measureText(l).width+30});
  // highlights and moments
  y=gy+34;const half=(W-120-24)/2;
  const card=(a,b,w,h)=>{szRR(x,a,b,w,h,24);x.fillStyle=P.card;x.fill();if(!szDark){x.lineWidth=2;x.strokeStyle=P.line;x.stroke()}};
  const hgt=H-150-y;card(60,y,half,hgt);szLabel(x,P,"Season highlights",88,y+46);
  const SCK=/^(goals|hat:|ast|cs)/;const hl=certsFor(n).filter(h=>seasonOf(h.date)===season&&(sc||!SCK.test(h.id))).reverse();let yy=y+92;
  if(!hl.length)szT2(x,"Plenty more to come",88,yy,{px:24,c:P.sub,f:"b",w:600});
  const fit=Math.max(1,Math.floor((hgt-80)/56));hl.slice(-fit).forEach(h=>{x.fillStyle=P.gold;x.beginPath();x.arc(96,yy-8,7,0,7);x.fill();szT2(x,h.title.toUpperCase(),114,yy,{px:22,c:P.ink,max:half-70});
    szT2(x,(h.date?niceD(h.date)+" · ":"")+h.line.replace(/^for /,""),114,yy+26,{px:17,c:P.sub,f:"b",w:600,max:half-70});yy+=56});
  const R0=60+half+24;card(R0,y,half,hgt);szLabel(x,P,"On the pitch",R0+28,y+46);yy=y+92;const mo=szMoments(list,n);
  if(o.gk&&SP.keeper)mo.unshift([o.gk,o.gk===1?"game in goal":"games in goal"]);
  if(!mo.length)szT2(x,"Saves, tackles and skills added on match days show here",R0+28,yy,{px:20,c:P.sub,f:"b",w:600,max:half-56});
  mo.slice(0,Math.max(1,Math.floor((hgt-80)/54))).forEach(([v,l])=>{szT2(x,String(v),R0+28,yy+6,{px:44,c:P.acc});x.font=`44px ${SZF.d}`;szT2(x,l.toUpperCase(),R0+40+x.measureText(String(v)).width,yy,{px:21,c:P.ink,f:"b",w:800,ls:1,max:half-120});yy+=54});
  await szFoot(x,W,H,P);return c}

async function szCanvas(){return szMode==="player"&&szPl?szPlayer(szPl):szTeam()}
async function szPaint(){if(view!=="poster")return;if(szBusy){szAgain=true;return}szBusy=true;try{const c=await szCanvas();szLast=c;const im=$("#szImg");if(im)im.src=c.toDataURL("image/jpeg",.82)}catch(e){console.error(e)}finally{szBusy=false}
  if(szAgain){szAgain=false;szPaint()}}
const szSoon=()=>{clearTimeout(szT);szT=setTimeout(szPaint,350)};
function szName(){return `${szMode==="player"&&szPl?szPl+"-":""}${TEAM.name||"team"}-${TEAM.ageShort||""}-${season}-season-poster`.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+".png"}
async function szOut(how){try{const c=await szCanvas(),fn=szName();
  if(how==="print"){const u=c.toDataURL("image/png"),f=document.createElement("iframe");f.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0";document.body.appendChild(f);
    const d=f.contentWindow.document;d.open();d.write(`<!doctype html><title>Season poster</title><style>@page{size:A4 portrait;margin:0}html,body{margin:0}img{width:100%;height:100vh;object-fit:contain;display:block}</style><img src="${u}">`);d.close();
    const go=()=>{try{f.contentWindow.focus();f.contentWindow.print()}catch(e){}setTimeout(()=>f.remove(),60000)};const im=d.querySelector("img");if(im.complete)setTimeout(go,100);else im.onload=go;return}
  const blob=await new Promise(r=>c.toBlob(r,"image/png")),file=new File([blob],fn,{type:"image/png"});
  if(how==="share"&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:"Season poster"});return}catch(e){if(e&&e.name==="AbortError")return}}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);toast("Poster downloaded.")}catch(e){console.error(e);toast("Couldn't make the poster on this phone.")}}
function szView(){if(!canWrite)return `<div class="card empty">Season posters are made by the coaches.</div>`;
  const sq=players.filter(inGames).sort((a,b)=>a.name.localeCompare(b.name));if(!szPl||!sq.some(p=>p.name===szPl))szPl=sq[0]?.name||"";
  const seg=(k,v,l,on)=>`<button data-${k}="${v}" aria-pressed="${on}">${l}</button>`;
  return `<div class="stack"><section class="card stack"><h2 style="margin:0">🖼️ Season posters · ${esc(season)}</h2>
    <p class="hint" style="margin:0">A poster of the season to print or send to families, for the whole team or for one ${esc(PL.replace(/s$/,""))}. It's made from what's on the site, with your badge, colours and sponsors. Only coaches can make one, and it's never shown on the site.${szScores()?"":` Scores, results and ${SP.goals} are left off, as ${TEAM.publicScores===false?"this team keeps scores back":"the FA asks for younger age groups"}: it shows games, tournaments, awards and moments instead.`} Change the season at the top of the page.</p>
    <div class="seg" role="group" aria-label="Team or player">${seg("szm","team","Team poster",szMode==="team")}${seg("szm","player","Player poster",szMode==="player")}</div>
    ${szMode==="player"?`<label>${esc(PL.replace(/s$/,"").replace(/^./,c=>c.toUpperCase()))}<select id="sz-pl">${sq.map(p=>`<option${p.name===szPl?" selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
      <label>A line from the coaches (optional)<input type="text" id="sz-note" maxlength="140" value="${esc(szNote)}" placeholder="Brilliant all season, never stopped running"></label>`:""}
    <label>Headline<input type="text" id="sz-head" maxlength="40" value="${esc(szHead)}" placeholder="Season ${esc(season)}"></label>
    <div class="seg" role="group" aria-label="Look">${seg("szth","light","Light",!szDark)}${seg("szth","dark","Dark",szDark)}</div>
    <label class="chk"><input type="checkbox" id="sz-sp"${szSpOn?" checked":""}> Show sponsors</label>${szMode==="team"?`<label class="chk"><input type="checkbox" id="sz-co"${szCo?" checked":""}> Show coaches' first names</label>`:""}
    <div class="btns"><button class="btn gold" data-szout="share">Save or share</button><button class="btn ghost" data-szout="print">🖨️ Print (A4)</button><button class="btn ghost" data-szout="dl">Download</button></div></section>
    <section class="card szwrap"><img id="szImg" class="szimg" alt="Season poster preview"></section></div>`}
document.addEventListener("click",e=>{if(view!=="poster")return;const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.szm){szMode=d.szm;render();return}if(d.szth){szDark=d.szth==="dark";render();return}if(d.szout){szOut(d.szout);return}});
document.addEventListener("input",e=>{if(view!=="poster")return;const id=e.target.id;if(id==="sz-head"){szHead=e.target.value.trim();szSoon()}else if(id==="sz-note"){szNote=e.target.value.trim();szSoon()}});
document.addEventListener("change",e=>{if(view!=="poster")return;const id=e.target.id;if(id==="sz-pl"){szPl=e.target.value;szPaint()}else if(id==="sz-sp"){szSpOn=e.target.checked;szPaint()}else if(id==="sz-co"){szCo=e.target.checked;szPaint()}});

(async function(){
  render();
  if(!window.supabase||!CFG.supabaseUrl||!CFG.supabaseAnonKey){document.getElementById("main").innerHTML=`<div class="card empty">This site isn't connected to its database yet. Add the Supabase details to config.js (see the README).</div>`;return}
  // CFG.schema: this team's own section when several teams share one Supabase project (tools/team_schema_sql.py).
  // Its sign-in is kept apart too, so a coach of one team signing in on another team's page can't sign them out of their own.
  // An old or already-used sign-in link comes back as #error=...&error_code=otp_expired. Left in the address, supabase-js
  // would treat it as a failed sign-in and sign the coach OUT of the session they already had, then show the visitor view
  // with no message. So take it out of the address first, keep any existing sign-in, and explain what happened.
  // (kept for the tab too, because the first visit after a Team setup change reloads the page once)
  const linkErr=(()=>{const h=new URLSearchParams(location.hash.replace(/^#/,"")),q=new URLSearchParams(location.search);
    const code=h.get("error_code")||q.get("error_code")||h.get("error")||q.get("error");
    if(!code){let k=null;try{k=sessionStorage.getItem("linkErr");sessionStorage.removeItem("linkErr")}catch(e){}return k}
    try{sessionStorage.setItem("linkErr",code)}catch(e){}
    let qs=location.search;if(q.has("error")||q.has("error_code")){["error","error_code","error_description"].forEach(k=>q.delete(k));qs=q.toString()?"?"+q.toString():""}
    try{history.replaceState(null,"",location.pathname+qs)}catch(e){}return code})();
  sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseAnonKey,CFG.schema?{db:{schema:CFG.schema},auth:{storageKey:"sb-"+CFG.schema+"-auth-token"}}:{});
  db=makeDb(sb);canWrite=false;
  if(window.SETUP_WAIT)suRefresh().catch(()=>{window.SETUP_WAIT=false;render()});
  const {data:{session}}=await sb.auth.getSession();me=session?.user||offUser();
  sb.auth.onAuthStateChange((_ev,s)=>{const u=s?.user||null;if((u&&u.id)!==(me&&me.id)){me=u;checkCoach()}});
  db.collection("players").onSnapshot(s=>{players=s.docs.map(d=>Object.assign({id:d.id},d.data()));window.GFX&&GFX.setSquad(players.filter(inGames).sort((a,b)=>(+a.num||99)-(+b.num||99)));if(view!=="new"&&view!=="edit"&&view!=="login"&&view!=="setup")render()},()=>toast("Couldn't load the squad. Reload the page."));
  const formOpen=()=>view==="qrep"||["new","edit","login","tnew","tedit","hnew","hedit","setup"].includes(view)||(view==="md"&&(mdWrite||mdPrevWrite))||(view==="tr"&&trWrite)||(view==="training"&&!!trEdit)||(view==="drills"&&!!drEdit)||view==="design";
  db.collection("matches").onSnapshot(s=>{RAW=s.docs.map(d=>Object.assign({id:d.id},d.data())).filter(m=>m.stage!=="placeholder");matches=pubMatches();if(PRACTICE)matches.push(PRACTICE);if(!formOpen())render()},()=>toast("Couldn't load the results. Reload the page."));
  db.collection("tournaments").onSnapshot(s=>{tournaments=s.docs.map(d=>Object.assign({id:d.id},d.data()));if(!formOpen())render()},()=>{});
  db.collection("honours").onSnapshot(s=>{honours=s.docs.map(d=>Object.assign({id:d.id},d.data()));if(!formOpen())render()},()=>{});
  if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
  await loadBadges();
  await Promise.all([loadTraining(),loadPolls(),loadParentSettings(),loadCheerSettings(),loadSponsors(),loadPom(),loadFund(),loadEvents()]);
  if(!window.SETUP_WAIT)suRefresh().catch(()=>{});
  await checkCoach();
  if(linkErr){try{sessionStorage.removeItem("linkErr")}catch(e){}if(canWrite)toast("You're already signed in as a coach. That email link was an old one, so you don't need it.");
    else showLogin("<b>That sign-in link has already been used or has run out.</b> Each email link works once. Type your email for a new one, then use the newest email (or type its code). Next time, open this page from your bookmark or Home Screen, not the old email. ")}
  const qinv=new URLSearchParams(location.search).get("invite");if(qinv&&!canWrite)showInvite(qinv.trim().toLowerCase());else if(qinv&&canWrite){toast("You're already signed in as a coach, so you don't need that invite.");try{history.replaceState(null,"",location.pathname)}catch(e){}}
  logView();
  {const qho=new URLSearchParams(location.search).get("handover");if(qho&&NATIVE)await abTake(qho)}
  if(new URLSearchParams(location.search).has("alerts")){view="alerts";render()}
  {const q=new URLSearchParams(location.search).get("msgs");if(q)mxThread=mxKid=q}
  for(const v of ["qrep","wrap","msgs","fixtures","gallery","calendar","training","help","setup","votes","matchday","privacy","parents","sponsors","pom","drills","cphotos","notices","cards","certs","poster"])if(new URLSearchParams(location.search).has(v))setView(v);
  if(new URLSearchParams(location.search).has("fund")){view="fund";render();fundReturn(new URLSearchParams(location.search))}
  const qm=new URLSearchParams(location.search).get("match");if(qm){mdMatch=qm;mdFrom="results";view="md";render()}
  const qev=new URLSearchParams(location.search).get("event");if(qev){evOpen=qev;view="event";render()}
  const qtr=new URLSearchParams(location.search).get("tour");if(qtr){trTour=qtr;trFrom="results";view="tr";render()}
  if(new URLSearchParams(location.search).has("app")){view="app";render()}
  const ql=new URLSearchParams(location.search).get("live");if(ql){tlMatch=ql;view="tl";render()}
  const qt=new URLSearchParams(location.search).get("tavail");if(qt!==null){tavDay=qt;view="tavail";render()}
  const qa=new URLSearchParams(location.search).get("avail");if(qa==="all"){view="availall";render()}else if(qa){availMatch=qa;try{const {data}=await sb.from("matches").select("id").eq("id",qa);}catch(e){}view="avail";render()}
  setTimeout(apCheck,6000);   // the "Can't make the game?" alerts pop-up, once per phone
})();
})();
