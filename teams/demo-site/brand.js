// Touchline Tales club preview (touchlinetales.club/your-club/): a club types its name, picks its colours and adds its badge,
// and the demo site opens in that club's own name, colours and badge straight away, with the made-up season playing out.
// It's a sales tool: a club sees what its own site would look like before anyone sets anything up.
//
// It's the demo underneath (demo.js, no database). The badge and colours stay in this browser (localStorage tt-brand) and
// nothing is sent anywhere until the visitor taps "Get this for <club>" and gives their email, which goes through
// /assets/signup-send.js as a "trial" sign-up and makes their real site (/assets/new-site.js), the same as "Try it now".
// A link can carry the club in too, so a club can be sent its own preview without typing anything:
//   /your-club/?club=Riverside+Juniors&c1=1D3C8F&c2=F2C230&kids=boys   (no badge in a link: the club adds that itself)
// Built by: python3 tools/package_demo.py --brand --to ../touchlinetales-sites/your-club
// Loaded before demo.js: it lays the club over TEAM and sets window.DEMO_DATA.{dress, dressScript, brand, words, hiddenTeam}.
(function(){
const T=window.TEAM=window.TEAM||{},SK=T.storageKey||"tt-preview",INFO="tt-brand",DBKEY=SK+"-db";
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const J=k=>{try{return JSON.parse(ls.get(k)||"null")}catch(e){return null}};
const esc=t=>String(t==null?"":t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const count=(n,t,p)=>{try{window.ttCount&&window.ttCount(n,t,Object.assign({page:location.pathname},p||{}))}catch(e){}};
const NATIVE=!!(window.Capacitor&&typeof Capacitor.isNativePlatform==="function"&&Capacitor.isNativePlatform());
const q=new URLSearchParams(location.search),REF=(q.get("ref")||"").slice(0,40);

// ---------- colours ----------
const hex=v=>{v=String(v||"").trim().replace(/^#/,"");if(/^[0-9a-f]{3}$/i.test(v))v=v.split("").map(c=>c+c).join("");return /^[0-9a-f]{6}$/i.test(v)?"#"+v.toUpperCase():""};
const rgb=h=>{h=hex(h);return h?[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)):null};
const toHex=a=>"#"+a.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,"0")).join("").toUpperCase();
const lum=h=>{const c=rgb(h)||[0,0,0];const L=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*L[0]+.7152*L[1]+.0722*L[2]};
const inkFor=h=>lum(h)>.35?"#111111":"#FFFFFF";   // the same rule as Team setup (app.js inkFor)
const mix=(a,b,k)=>{const x=rgb(a),y=rgb(b);return x&&y?toHex(x.map((v,i)=>v+(y[i]-v)*k)):a};
const darken=(h,k)=>mix(h,"#000000",k);
// the colour the site is built around has to carry white or dark text on the cream page, so a very light main colour
// (a white kit) swaps places with the second colour when that's the stronger one
function palette(c1,c2){let a=hex(c1)||"#13804A",b=hex(c2)||"#F2C230";if(lum(a)>.7&&lum(b)<lum(a))[a,b]=[b,a];
  if(lum(a)>.7)a=darken(a,.55);
  return {club:a,clubDeep:darken(a,.3),clubInk:inkFor(a),gold:b,goldInk:inkFor(b),accent:mix(a,"#FFFFFF",.75),accentDeep:lum(a)>.45?darken(a,.35):a}}

// ---------- names ----------
const clean=s=>String(s||"").replace(/[<>]/g,"").replace(/\s+/g," ").trim().slice(0,50);
// "Riverside Juniors FC" shows as "Riverside Juniors" next to the age group; the full name stays on the footer and graphics
const shortOf=s=>{const t=s.replace(/\s+(A\.?F\.?C\.?|J\.?F\.?C\.?|F\.?C\.?|Football Club|Junior Football Club|Youth Football Club|Juniors? F\.?C\.?)$/i,"").trim();return t.length>=3?t:s};
const poss=s=>/s$/i.test(s)?s+"'":s+"'s";   // Rangers' site, United's site
const initials=s=>s.split(/\s+/).filter(w=>/^[A-Za-z]/.test(w)).map(w=>w[0]).join("").toUpperCase().slice(0,4)||"FC";
// a plain shield with the club's initials, until they add their real badge
const shield=(ab,c,b)=>"data:image/svg+xml,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><path d="M120 10 214 40v72c0 60-40 98-94 118C66 210 26 172 26 112V40z" fill="${c}" stroke="${b}" stroke-width="10"/><text x="120" y="${ab.length>3?140:146}" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${ab.length>3?54:ab.length>2?66:80}" text-anchor="middle" fill="${inkFor(c)}">${ab.replace(/[^A-Z]/g,"")}</text></svg>`);
// the made-up squad is twelve girls; a boys' team gets twelve boys and a mixed team half and half
const BOYS={Grace:"Jack",Rosie:"Leo",Poppy:"Alfie",Isla:"Oscar",Freya:"Finley",Millie:"Max",Ella:"Ethan",Ruby:"Harry",Ava:"Noah",Mia:"Theo",Harper:"Archie",Zara:"Charlie"};
const MIXED={Rosie:"Leo",Isla:"Oscar",Millie:"Max",Ruby:"Harry",Mia:"Theo",Zara:"Charlie"};
const KIDS={girls:"Girls",boys:"Boys",mixed:"Mixed"};

// ---------- what this browser has (a link wins: it's how a club is sent its own preview) ----------
let info=J(INFO);
if(info&&!(info.club&&info.at))info=null;
if(q.get("club")){const club=clean(q.get("club"));
  if(club){const same=info&&info.club===club;
    const n={club,c1:hex(q.get("c1"))||(same&&info.c1)||"#13804A",c2:hex(q.get("c2"))||(same&&info.c2)||"#F2C230",kids:KIDS[q.get("kids")]?q.get("kids"):(same&&info.kids)||"girls",
      badge:same?info.badge||"":"",at:new Date().toISOString(),from:"link"};
    // the same link opened again keeps the badge they added and the game they're watching
    if(!same||["c1","c2","kids"].some(k=>n[k]!==info[k])){info=n;save(info);count("brand-link","Club preview opened from a link",{ref:REF})}}}

function save(i){const ok=ls.set(INFO,JSON.stringify(i));if(!ok&&i.badge){i=Object.assign({},i,{badge:""});ls.set(INFO,JSON.stringify(i))}
  try{sessionStorage.removeItem(DBKEY)}catch(e){}ls.del(SK+".setup")}

if(info){
  const full=info.club,name=shortOf(full),ab=initials(name),P=palette(info.c1,info.c2),kid=KIDS[info.kids]?info.kids:"girls";
  const app=`${ab} ${T.ageShort||"U12s"}`;
  Object.assign(T,{name,shortName:name,fullName:full,abbr:ab,players:kid==="mixed"?"players":kid,tagline:kid==="mixed"?"":KIDS[kid],appName:app,
    league:T.league,colours:P,crest:info.badge||shield(ab,P.club,P.gold),
    kits:{home:{label:"Home",body:P.club,trim:P.gold,ink:P.clubInk,band:P.gold,bandInk:P.goldInk},
          away:{label:"Away",body:"#FFFFFF",trim:P.club,ink:P.club,band:P.club,bandInk:P.clubInk}},
    potm:Object.assign({},T.potm,{ribbon:app.toUpperCase()}),hashtags:"#"+name.replace(/[^A-Za-z0-9]/g,""),shortHashtags:"#"+name.replace(/[^A-Za-z0-9]/g,""),cheer:"👏⚽"});
  if(window.TEAM_SETUP&&TEAM_SETUP.settings)Object.assign(T,TEAM_SETUP.settings);   // anything a visitor changed on Team setup in this preview
  window.SETUP_WAIT=false;
  const MAP=kid==="boys"?BOYS:kid==="mixed"?MIXED:{};
  const nm=Object.keys(MAP).length?new RegExp("\\b("+Object.keys(MAP).join("|")+")\\b","g"):null;
  const word=kid==="boys"?"boys":"players";
  const says=s=>{s=s.replace(/Sample Town Junior Football Club/g,full).replace(/Sample Town/g,name).replace(/SAMPLE TOWN/g,name.toUpperCase()).replace(/SAMPLE%20TOWN/g,encodeURIComponent(name.toUpperCase()))
      .replace(/\bSTFC\b/g,ab+(/FC$/.test(ab)?"":" FC")).replace(/\bthe Town\b/g,"the "+name.split(" ").pop());
    if(!nm)return s;
    s=s.replace(nm,m=>MAP[m]).replace(/\bthe girls\b/g,"the "+word).replace(/\bThe girls\b/g,"The "+word);
    if(MAP.Millie)s=s.replace(/\bher first goal\b/g,"his first goal");
    if(MAP.Poppy)s=s.replace(/\bShe ran\b/g,"He ran").replace(/\bher team-mates\b/g,"his team-mates");
    return s};
  const walk=v=>Array.isArray(v)?v.map(walk):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).map(([k,x])=>[says(k),walk(x)])):typeof v==="string"?says(v):v;
  const code=n=>n.slice(0,3).toUpperCase()+"123",ava=MAP.Ava||"Ava";
  window.DEMO_DATA=Object.assign(window.DEMO_DATA||{},{
    dress:{key:[full,kid].join("|"),apply(D){Object.keys(D).forEach(k=>{if(k!=="team_settings")D[k]=walk(D[k])});
      const byId=Object.fromEntries((D.players||[]).map(p=>[p.id,p.name]));(D.family_codes||[]).forEach(f=>{if(byId[f.player_id])f.code=code(byId[f.player_id])})}},
    dressScript:s=>walk(s),
    hiddenTeam:{publicScores:false,ageGroup:"Under 9s",ageShort:"U9s",appName:`${ab} U9s`,potm:Object.assign({},T.potm,{ribbon:`${ab} U9s`})},
    words:{tip:`This is ${poss(name)} site as your parents would see it. Today's game is live: tap the red bar to follow it. To try parent sign-in, open Parents and type ${ava}'s family code, ${code(ava)}.`,
      coachTip:"You're a coach now. Open today's game and tap ▶ Live match to record goals and subs, or make a matchday graphic in your club's colours."},
    brand:{name:full,poss:poss(full),short:name,coach:"coach@"+(name.toLowerCase().replace(/[^a-z0-9]+/g,"")||"club")+".example",cta:NATIVE?"Get this for real":`Get this for ${name.length>18?"your club":name}`,act}});
  count("brand-view","Club preview viewed",{kids:kid,badge:info.badge?"yes":"no",from:info.from||"form"});
}

// ---------- the start card: club name, players, colours and badge ----------
// The badge is shrunk on the phone (as Team setup does) and its two main colours are picked out for the colour boxes.
function shrink(file,S){return new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{
  const k=Math.min(S/im.width,S/im.height,1)||1,c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));
  const x=c.getContext("2d");x.drawImage(im,0,0,c.width,c.height);ok({url:c.toDataURL("image/png"),cols:colours(x,c.width,c.height)})};im.onerror=bad;im.src=r.result};r.onerror=bad;r.readAsDataURL(file)})}
// the two commonest strong colours in the badge (near-white, see-through and grey pixels left out unless there's nothing else)
function colours(x,w,h){let d;try{d=x.getImageData(0,0,w,h).data}catch(e){return []}
  const b={},grey={};for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;const r=d[i],g=d[i+1],bl=d[i+2],mx=Math.max(r,g,bl),mn=Math.min(r,g,bl);
    const key=[r,g,bl].map(v=>v>>5).join(","),into=(mx-mn<28||mx>235&&mn>215)?grey:b;(into[key]=into[key]||{n:0,r:0,g:0,b:0});const o=into[key];o.n++;o.r+=r;o.g+=g;o.b+=bl}
  const top=o=>Object.values(o).sort((a,c)=>c.n-a.n).map(o=>toHex([o.r/o.n,o.g/o.n,o.b/o.n]));
  const out=[];for(const c of [...top(b),...top(grey)]){if(out.every(o=>{const a=rgb(o),z=rgb(c);return Math.hypot(a[0]-z[0],a[1]-z[1],a[2]-z[2])>90}))out.push(c);if(out.length===2)break}
  return out}
const SWATCH=["#C8102E","#13804A","#1D3C8F","#6CABDD","#0B0B0B","#FFFFFF","#F2C230","#F47A20","#6A1B9A","#7A263A"];
function card(first){
  if(document.querySelector(".ttbrand-gate"))return;
  const i=info||{club:"",c1:"#1D3C8F",c2:"#F2C230",kids:"girls",badge:""};let badge=i.badge||"";
  const el=document.createElement("div");el.className="ttbrand-gate";
  el.innerHTML=`<form class="ttlead ttbrand" novalidate aria-label="See your club's site">${first?"":`<button type="button" class="x" aria-label="Close">×</button>`}
    <h3>See your club's own site</h3><p>Type your club's name, pick its colours and add its badge. Your club's site opens straight away, with a made-up squad and season so you can try everything.</p>
    <input name="club" placeholder="Club name, e.g. Riverside Juniors FC" autocomplete="organization" required maxlength="50" value="${esc(i.club)}">
    <div class="br-row"><label class="br-badge"><span class="br-pic">${badge?`<img src="${esc(badge)}" alt="">`:"＋"}</span><input type="file" name="badge" accept="image/*"><span class="br-l">${badge?"Change badge":"Add your badge"}</span></label>
      <div class="br-cols"><label>Main colour<input type="color" name="c1" value="${esc(hex(i.c1)||"#1D3C8F")}"></label><label>Second colour<input type="color" name="c2" value="${esc(hex(i.c2)||"#F2C230")}"></label></div></div>
    <div class="br-sw" aria-label="Quick colours">${SWATCH.map(c=>`<button type="button" style="background:${c}" data-c="${c}" aria-label="${c}"></button>`).join("")}</div>
    <p class="small br-hint">${badge?"We picked these colours from your badge. Change them if they're not quite right.":"Tap a colour box, or a quick colour (it fills the main colour, then the second)."}</p>
    <div class="br-kids" role="radiogroup" aria-label="Players">${Object.entries(KIDS).map(([k,l])=>`<label><input type="radio" name="kids" value="${k}"${(i.kids||"girls")===k?" checked":""}><span>${l==="Mixed"?"Mixed team":l+"' team"}</span></label>`).join("")}</div>
    <div class="br-prev" aria-hidden="true"><img alt=""><span><b></b><em>Under 12s</em></span></div>
    <button class="send">Show me our site</button>
    <p class="msg" role="status" aria-live="polite"></p>
    <p class="small">Your badge stays on this phone: nothing is sent to us. ${NATIVE?"":`<a href="../demo/">Just looking? See the demo team</a>.`}</p></form>`;
  document.body.appendChild(el);const f=el.querySelector("form"),msg=f.querySelector(".msg");let next=1;
  const prev=()=>{const P=palette(f.c1.value,f.c2.value),name=shortOf(clean(f.club.value)||"Your club"),pv=f.querySelector(".br-prev");
    pv.style.background=P.club;pv.style.color=P.clubInk;pv.style.borderBottom=`5px solid ${P.gold}`;pv.querySelector("b").textContent=name;
    pv.querySelector("img").src=badge||shield(initials(name),P.club,P.gold);pv.querySelector("em").style.color=P.gold};
  prev();
  if(!first)el.querySelector(".x").onclick=()=>el.remove();
  f.addEventListener("input",e=>{e.target.classList.remove("bad");prev()});
  f.querySelector(".br-sw").addEventListener("click",e=>{const b=e.target.closest("[data-c]");if(!b)return;f["c"+next].value=b.dataset.c.toLowerCase();next=next===1?2:1;prev()});
  f.c1.addEventListener("change",()=>next=2);f.c2.addEventListener("change",()=>next=1);
  f.badge.addEventListener("change",async()=>{const file=f.badge.files&&f.badge.files[0];if(!file)return;msg.textContent="Adding your badge…";
    try{const r=await shrink(file,240);badge=r.url;f.querySelector(".br-pic").innerHTML=`<img src="${esc(badge)}" alt="">`;f.querySelector(".br-l").textContent="Change badge";
      if(r.cols[0])f.c1.value=r.cols[0].toLowerCase();if(r.cols[1])f.c2.value=r.cols[1].toLowerCase();
      f.querySelector(".br-hint").textContent=r.cols.length?"We picked these colours from your badge. Change them if they're not quite right.":"Now pick your club's colours.";msg.textContent="";prev()}
    catch(x){msg.textContent="Sorry, we couldn't open that picture. Try a PNG or JPG of your badge."}});
  f.addEventListener("submit",e=>{e.preventDefault();const club=clean(f.club.value);
    if(!club){f.club.classList.add("bad");msg.textContent="Please type your club's name.";f.club.focus();return}
    const n={club,c1:hex(f.c1.value),c2:hex(f.c2.value),kids:f.kids.value||"girls",badge,at:new Date().toISOString(),from:"form"};
    save(n);count("brand-made","Club preview made",{kids:n.kids,badge:badge?"yes":"no",edit:first?"no":"yes"});
    f.querySelector(".send").disabled=true;msg.textContent="Opening your site…";location.replace(location.pathname+(REF?"?ref="+encodeURIComponent(REF):""))});
  if(first)setTimeout(()=>f.club.focus(),50)}

// ---------- "Get this for <club>": their email, then their real site (the same as Try it now) ----------
function keep(){
  if(document.querySelector(".ttbrand-keep"))return;
  const el=document.createElement("form");el.className="ttlead ttbrand-keep";el.noValidate=true;el.setAttribute("aria-label","Get this for your club");
  el.innerHTML=`<button type="button" class="x" aria-label="Close">×</button><h3>Get this for ${esc(T.name)}</h3>
    <p>Tell us which team it's for and your email, and we'll make your real site now, on its own web address, with you as the coach. Add your badge and colours again on Team setup (it takes a minute).${NATIVE?"":" First month free, then £5 a month per team. Free setup, cancel anytime."}</p>
    <input name="team" placeholder="Team, e.g. ${esc(T.name)} U10s" required maxlength="60" value="${esc(T.name)} ">
    <input name="email" type="email" placeholder="Your email" autocomplete="email" required>
    <select name="sport" aria-label="Sport"><option value="football">Football</option><option value="rugby-union">Rugby union</option><option value="rugby-league">Rugby league</option></select>
    <button class="send">Make our real site</button><p class="msg" role="status" aria-live="polite"></p>
    <p class="small">We'll only use your email about your site (<a href="../privacy/" target="_blank" rel="noopener">privacy</a>).</p>`;
  document.body.appendChild(el);el.querySelector(".x").onclick=()=>el.remove();
  const t=el.team;setTimeout(()=>{t.focus();t.setSelectionRange(t.value.length,t.value.length)},50);
  el.addEventListener("input",e=>e.target.classList.remove("bad"));
  el.addEventListener("submit",async e=>{e.preventDefault();const msg=el.querySelector(".msg");
    const bad=[...el.querySelectorAll("[required]")].filter(x=>!x.value.trim()||!x.checkValidity()||x.name==="team"&&x.value.trim()===T.name);bad.forEach(x=>x.classList.add("bad"));
    if(bad.length){msg.textContent=bad[0].name==="team"?"Add the team, e.g. U10s Girls.":"Please fill in the highlighted boxes.";bad[0].focus();return}
    const b=el.querySelector(".send");b.disabled=true;msg.textContent="Building your site…";
    const team=el.team.value.trim().slice(0,60),email=el.email.value.trim(),sport=el.sport.value;
    const payload={"Team":team,"Email":email,"Sport":{"football":"Football","rugby-union":"Rugby union","rugby-league":"Rugby league"}[sport]||"Football","Where":"Club preview",
      "Club":T.fullName,"Colours":[T.colours.club,T.colours.gold].join(" / "),"Badge added":info&&info.badge?"Yes":"No","Link used":REF,
      _subject:`Touchline Tales trial started: ${team}`,_replyto:email,_template:"table",_captcha:"false"};
    if(!REF)delete payload["Link used"];
    let id=null;try{const r=window.ttSendSignup?await window.ttSendSignup("trial",payload):null;id=r&&r.id}catch(x){}
    ls.set("tt-lead","sent");count("brand-keep","Club preview: get this",{sport});
    if(window.ttStartSite&&await window.ttStartSite({team,email,sport,lead:id,ref:REF||"your-club",where:"club-preview"}))return;
    // no real site just now (limits, no spare places, no signal): the on-this-phone trial in their team's name, as Try it now does
    ls.set("tt-trial",JSON.stringify({team,email,sport,at:new Date().toISOString(),lead:id,ref:REF||"your-club"}));location.href="../try/"});
}
function act(k){if(k==="edit")card(false);if(k==="keep")keep()}

const css=`.ttbrand-gate{position:fixed;inset:0;z-index:9998;background:rgba(14,42,29,.72);display:flex;align-items:flex-start;justify-content:center;padding:12px;overflow:auto}
.ttbrand-gate .ttlead{position:relative;left:auto;right:auto;bottom:auto;width:100%;margin:auto}
.ttlead select{display:block;width:100%;box-sizing:border-box;font:16px/1.3 Rubik,system-ui,sans-serif;border:1.5px solid #cfcab9;border-radius:10px;padding:9px 11px;margin:0 0 8px;background:#fff;color:#0E2A1D}
.ttlead .small{font-size:12.5px;color:#3E4F45;margin:8px 0 0}
.ttlead .bad{border-color:#C0392B}
.ttbrand .br-row{display:flex;gap:12px;align-items:center;margin:2px 0 8px}
.ttbrand .br-badge{display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;font-size:12px;font-weight:600;color:#13804A;width:92px;flex:none;text-align:center}
.ttbrand .br-badge input{position:absolute;width:1px;height:1px;opacity:0}
.ttbrand .br-pic{width:68px;height:68px;border:2px dashed #cfcab9;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:28px;color:#8a8573;background:#fff;overflow:hidden}
.ttbrand .br-pic img{width:100%;height:100%;object-fit:contain}
.ttbrand .br-badge:focus-within .br-pic{outline:3px solid #F2C230}
.ttbrand .br-cols{display:flex;gap:10px;flex:1}
.ttbrand .br-cols label{flex:1;font-size:12.5px;font-weight:600;display:flex;flex-direction:column;gap:4px}
.ttbrand .br-cols input{width:100%;height:44px;padding:2px;border:1.5px solid #cfcab9;border-radius:10px;background:#fff;margin:0;box-sizing:border-box;cursor:pointer}
.ttbrand .br-sw{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 2px}
.ttbrand .br-sw button{width:28px;height:28px;border-radius:50%;border:1.5px solid rgba(0,0,0,.25);cursor:pointer;padding:0}
.ttbrand .br-hint{margin:4px 0 8px}
.ttbrand .br-kids{display:flex;gap:6px;margin:0 0 10px}
.ttbrand .br-kids label{flex:1}
.ttbrand .br-kids input{position:absolute;opacity:0;width:1px;height:1px}
.ttbrand .br-kids span{display:block;text-align:center;font-size:13px;font-weight:600;border:1.5px solid #cfcab9;border-radius:999px;padding:8px 4px;cursor:pointer;background:#fff}
.ttbrand .br-kids input:checked+span{background:#0E2A1D;border-color:#0E2A1D;color:#fff}
.ttbrand .br-kids input:focus-visible+span{outline:3px solid #F2C230}
.ttbrand .br-prev{display:flex;align-items:center;gap:10px;border-radius:12px;padding:10px 12px;margin:0 0 10px}
.ttbrand .br-prev img{width:44px;height:44px;object-fit:contain}
.ttbrand .br-prev span{font:700 19px/1.1 Oswald,Archivo,sans-serif;text-transform:uppercase}
.ttbrand .br-prev em{font-style:normal;margin-left:6px}`;
function mount(){const s=document.createElement("style");s.textContent=css;document.head.appendChild(s);if(!info)card(true)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount);else mount();
})();
