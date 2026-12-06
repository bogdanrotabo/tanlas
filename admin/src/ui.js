/* Pages and assets of the admin panel. No external requests: fonts, scripts
 * and styles come from this Worker only (CSP: 'self'). */

const HEAD = (title) => `<!DOCTYPE html>
<html lang="ro"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
<link rel="stylesheet" href="/admin/app.css">
</head>`;

const BRAND = `<a class="brand" href="/"><svg viewBox="0 0 32 32" aria-hidden="true"><path class="f" d="M4 28V14h12V4h12v24z"/><path class="p" d="M9 28v-8h13V9"/></svg><span><b>TANLAS</b> <i>ADMIN</i></span></a>`;

export const LOGIN_HTML = `${HEAD("Admin · Tanlas")}
<body class="auth">
<main class="card">
  ${BRAND}
  <h1>Intră în panoul de admin</h1>
  <p class="muted">Primești un link de acces pe email. Accesul este permis doar adreselor autorizate.</p>
  <!--MSG-->
  <form id="loginForm" novalidate>
    <label for="email">Adresa de email</label>
    <input id="email" name="email" type="email" autocomplete="email" required placeholder="adresa@exemplu.ch">
    <button class="btn" type="submit">Trimite linkul de acces</button>
  </form>
  <p class="note" id="loginMsg" role="status" aria-live="polite" hidden></p>
  <p class="back"><a href="/">← Înapoi la tanlas.ch</a></p>
</main>
<script src="/admin/app.js"></script>
</body></html>`;

export const VERIFY_HTML = `${HEAD("Confirmă accesul · Tanlas")}
<body class="auth">
<main class="card">
  ${BRAND}
  <h1>Confirmă accesul</h1>
  <p class="muted">Apasă butonul ca să intri în panoul de admin pe acest dispozitiv. Sesiunea rămâne activă 30 de zile.</p>
  <form method="post" action="/admin/verify">
    <input type="hidden" name="t" value="{{TOKEN}}">
    <button class="btn" type="submit">Intră în panou</button>
  </form>
</main>
</body></html>`;

export const PANEL_HTML = `${HEAD("Panou admin · Tanlas")}
<body class="panel">
<header class="top">
  ${BRAND}
  <div class="range" role="group" aria-label="Perioadă">
    <button type="button" data-days="1">Azi</button>
    <button type="button" data-days="7" aria-pressed="true">7 zile</button>
    <button type="button" data-days="30">30 zile</button>
    <button type="button" data-days="90">90 zile</button>
    <button type="button" data-days="365">1 an</button>
  </div>
  <div class="who"><span id="me"></span> <button type="button" class="link" id="logout">Ieșire</button></div>
</header>
<main class="wrap" id="app">
  <p class="muted" id="loading">Se încarcă…</p>
  <section class="kpis" id="kpis"></section>
  <section class="box">
    <h2>Vizitatori <span class="muted small">— din ce țară, cât au stat și când (ora Elveției). Apasă pe un rând ca să vezi ce a făcut.</span></h2>
    <div class="tablewrap"><table class="visits"><thead><tr>
      <th>Când</th><th>Țară</th><th>Cât a stat</th><th>Pagini</th><th>Acțiuni</th><th>Dispozitiv</th><th>Limbă</th><th>Venit de la</th>
    </tr></thead><tbody id="recent"></tbody></table></div>
  </section>
  <section class="box"><h2>Vizite pe zi</h2><div id="chart" class="chart"></div></section>
  <div class="grid">
    <section class="box"><h2>Țări</h2><div id="countries"></div></section>
    <section class="box"><h2>Ce au făcut (acțiuni)</h2><div id="actions"></div></section>
    <section class="box"><h2>Secțiuni văzute pe pagina principală</h2><div id="sections"></div></section>
    <section class="box"><h2>Pagini</h2><div id="pages"></div></section>
    <section class="box"><h2>De unde au venit</h2><div id="referrers"></div></section>
    <section class="box"><h2>Dispozitive și limbă</h2><div id="devices"></div><div id="langs"></div></section>
  </div>
  <p class="muted small privacy">Statistici fără cookie-uri și fără adrese IP stocate. O vizită este recunoscută printr-un cod care se schimbă zilnic; „vizitatori” înseamnă persoane distincte pe zi. Vizitele voastre, când sunteți logați, nu se numără. Datele se șterg automat după 13 luni.</p>
</main>
<dialog id="dlg"><div class="dlg__head"><h2 id="dlgTitle">Vizită</h2><button type="button" class="link" id="dlgClose">Închide ✕</button></div><div id="dlgBody"></div></dialog>
<script src="/admin/app.js"></script>
</body></html>`;

export const APP_CSS = `
:root{--ink:#0c2b30;--tq:#1f8a8a;--mist:#eef3f3;--line:#d6e0e0;--muted:#5b6f72;--bad:#b3261e;--bg:#f7f9f9}
*{box-sizing:border-box}
body{margin:0;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--ink);background:var(--bg)}
a{color:var(--tq)}
.brand{display:inline-flex;align-items:center;gap:8px;text-decoration:none;color:var(--ink);font-size:16px;letter-spacing:.06em}
.brand svg{width:28px;height:28px}.brand .f{fill:none;stroke:var(--ink);stroke-width:2}.brand .p{fill:none;stroke:var(--tq);stroke-width:2.5}
.brand i{font-style:normal;color:var(--tq)}
.muted{color:var(--muted)}.small{font-size:13px;font-weight:400}
.btn{display:inline-block;width:100%;padding:12px 16px;border:0;border-radius:8px;background:var(--ink);color:#fff;font:inherit;font-weight:600;cursor:pointer}
.btn:hover{background:#163f46}
.link{background:none;border:0;color:var(--tq);font:inherit;cursor:pointer;padding:0;text-decoration:underline}
.auth{display:grid;place-items:center;min-height:100vh;padding:20px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:28px;max-width:420px;width:100%;box-shadow:0 6px 24px rgba(12,43,48,.06)}
.card h1{font-size:22px;margin:18px 0 6px}
.card label{display:block;font-weight:600;margin:18px 0 6px}
.card input{width:100%;padding:11px 12px;border:1px solid var(--line);border-radius:8px;font:inherit;margin-bottom:12px}
.card input:focus{outline:2px solid var(--tq);border-color:transparent}
.note{background:var(--mist);border-radius:8px;padding:10px 12px}.note--err{background:#fbeaea;color:var(--bad)}
.back{margin:18px 0 0;font-size:14px}
.top{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between;padding:12px 20px;background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:2}
.range{display:flex;gap:4px;background:var(--mist);padding:4px;border-radius:9px}
.range button{border:0;background:none;padding:6px 12px;border-radius:6px;font:inherit;color:var(--ink);cursor:pointer}
.range button[aria-pressed=true]{background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.08);font-weight:600}
.who{font-size:14px;color:var(--muted)}
.wrap{max-width:1200px;margin:0 auto;padding:20px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:16px}
.kpi{background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.kpi b{display:block;font-size:26px;line-height:1.1}.kpi span{color:var(--muted);font-size:13px}
.box{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:16px;min-width:0}
.box h2{font-size:15px;margin:0 0 12px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:0 16px}
.bars{list-style:none;margin:0;padding:0}
.bars li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:5px 0;font-size:14px}
.bars .lbl{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bars .val{color:var(--muted);font-variant-numeric:tabular-nums;text-align:right}
.bars .bar{grid-column:1/-1;height:6px;background:var(--mist);border-radius:3px;overflow:hidden}
.bars .bar i{display:block;height:100%;background:var(--tq);border-radius:3px}
.empty{color:var(--muted);font-size:14px}
.chart{display:flex;align-items:flex-end;gap:3px;height:150px;padding-top:10px;border-bottom:1px solid var(--line)}
.chart .col{flex:1;min-width:3px;display:flex;flex-direction:column;justify-content:flex-end;height:100%;position:relative}
.chart .col i{display:block;background:var(--tq);border-radius:3px 3px 0 0;min-height:1px}
.chart .col:hover i{background:var(--ink)}
.chart-x{display:flex;justify-content:space-between;color:var(--muted);font-size:12px;margin-top:4px}
.tablewrap{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
th{font-size:12px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
tbody tr{cursor:pointer}tbody tr:hover{background:var(--mist)}
dialog{border:0;border-radius:14px;padding:0;max-width:640px;width:calc(100% - 24px);box-shadow:0 20px 60px rgba(0,0,0,.25)}
dialog::backdrop{background:rgba(12,43,48,.4)}
.dlg__head{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid var(--line);position:sticky;top:0;background:#fff}
.dlg__head h2{margin:0;font-size:16px}
#dlgBody{padding:14px 18px;max-height:70vh;overflow:auto}
.meta{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;font-size:14px;margin-bottom:14px}
.meta dt{color:var(--muted)}.meta dd{margin:0}
.tl{list-style:none;margin:0;padding:0;border-left:2px solid var(--line)}
.tl li{position:relative;padding:4px 0 8px 16px;font-size:14px}
.tl li::before{content:"";position:absolute;left:-6px;top:10px;width:10px;height:10px;border-radius:50%;background:var(--line)}
.tl li.pageview::before{background:var(--ink)}.tl li.action::before{background:var(--tq)}
.tl time{color:var(--muted);font-variant-numeric:tabular-nums;margin-right:8px}
.tl .d{color:var(--muted)}
.privacy{margin-top:8px}
/* On a tablet the eight-column visitor table ran 259px past its box (portrait)
   and 3px (landscape). Between 641 and 1100px the cells are tighter, the
   language column steps out (it stays in the visit's detail) and the source is
   cut to one width; below 900px the actions count steps out too. */
@media (min-width:641px) and (max-width:1100px){
.wrap{padding:16px}
table.visits th,table.visits td{padding:7px 7px;font-size:13px}
table.visits th:nth-child(7),table.visits td:nth-child(7){display:none}
table.visits td:nth-child(8){max-width:140px;overflow:hidden;text-overflow:ellipsis}
}
@media (min-width:641px) and (max-width:900px){
table.visits th:nth-child(5),table.visits td:nth-child(5){display:none}
table.visits td:nth-child(2){max-width:170px;overflow:hidden;text-overflow:ellipsis}
table.visits td:nth-child(8){max-width:110px}
}
/* On a phone the visitor table becomes three short lines per visit instead of
   eight columns scrolling sideways: who and how long, when and how many pages,
   on what and from where. Actions and language stay in the visit's detail. */
@media (max-width:640px){
.top{padding:10px 12px;gap:8px}.range button{padding:6px 9px}.who{font-size:13px}.wrap{padding:12px}
.tablewrap{overflow:visible}
table.visits thead{display:none}
table.visits,table.visits tbody{display:block}
table.visits tr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:10px 2px;border-bottom:1px solid var(--line)}
table.visits td{display:block;padding:0;border:0;min-width:0;overflow:hidden;text-overflow:ellipsis}
table.visits td:nth-child(2){grid-row:1;grid-column:1;font-weight:600}
table.visits td:nth-child(3){grid-row:1;grid-column:2;text-align:right}
table.visits td:nth-child(1){grid-row:2;grid-column:1;color:var(--muted);font-size:13px}
table.visits td:nth-child(4){grid-row:2;grid-column:2;text-align:right;color:var(--muted);font-size:13px}
table.visits td:nth-child(4)::after{content:" pag."}
table.visits td:nth-child(6){grid-row:3;grid-column:1;color:var(--muted);font-size:13px}
table.visits td:nth-child(8){grid-row:3;grid-column:2;text-align:right;color:var(--muted);font-size:13px;max-width:150px}
table.visits td:nth-child(5),table.visits td:nth-child(7){display:none}
table.visits td.empty{grid-column:1/-1;grid-row:1}
table.visits:not(.all) tbody tr:nth-child(n+16){display:none}
.more{display:block;margin:10px auto 0;padding:8px 14px;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink);font:inherit;font-weight:600;cursor:pointer}
}
@media (min-width:641px){.more{display:none}}
`;

export const APP_JS = `(function(){"use strict";
var $=function(id){return document.getElementById(id)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}

/* ---- login page ---- */
var lf=$("loginForm");
if(lf){lf.addEventListener("submit",function(e){e.preventDefault();
  var em=$("email").value.trim(),msg=$("loginMsg"),btn=lf.querySelector("button");
  if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(em)){msg.hidden=false;msg.className="note note--err";msg.textContent="Scrie o adresă de email validă.";return}
  btn.disabled=true;
  fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:em})})
  .then(function(r){msg.hidden=false;msg.className="note";
    msg.textContent=r.ok?"Dacă adresa are acces, linkul a fost trimis. Verifică emailul (și folderul spam). Linkul e valabil 15 minute.":"A apărut o eroare. Încearcă din nou."})
  .catch(function(){msg.hidden=false;msg.className="note note--err";msg.textContent="Fără conexiune. Încearcă din nou."})
  .then(function(){setTimeout(function(){btn.disabled=false},4000)});
});return}

/* ---- panel ---- */
if(!$("app"))return;
var DN;try{DN=new Intl.DisplayNames(["ro"],{type:"region"})}catch(e){}
function country(c){if(!c||c==="??"||c==="XX"||c==="T1")return"necunoscută";var n=c;try{n=DN?DN.of(c):c}catch(e){}return flag(c)+" "+n}
function flag(c){if(!/^[A-Z]{2}$/.test(c))return"";return String.fromCodePoint(127397+c.charCodeAt(0),127397+c.charCodeAt(1))}
function dur(ms){ms=Math.round(ms||0);var s=Math.round(ms/1000);if(s<60)return s+" s";var m=Math.floor(s/60);if(m<60)return m+" min "+(s%60)+" s";return Math.floor(m/60)+" h "+(m%60)+" min"}
var TZ="Europe/Zurich";
function dt(ms){return new Date(ms).toLocaleString("ro-RO",{timeZone:TZ,weekday:"short",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"})}
function tm(ms){return new Date(ms).toLocaleTimeString("ro-RO",{timeZone:TZ,hour:"2-digit",minute:"2-digit",second:"2-digit"})}
var SECT={principle:"Principiu",modules:"Module",explore:"În perete (explorare)",compare:"Comparație",planning:"Planificare",process:"Proces",contact:"Contact / ofertă",about:"Despre noi"};
var PAGE={"/":"Pagina principală","/planer/":"Planificator (configurator)","/404.html":"Pagină inexistentă"};
var DEV={wc:"WC",bidet:"bideu",basin:"lavoar",double:"lavoar dublu",shower:"duș",bathtub:"cadă",urinal:"pisoar",washer:"mașină de spălat",sink:"chiuvetă bucătărie",slop:"chiuvetă serviciu",grab:"bară de sprijin",mirror:"oglindă"};
function devs(s){return String(s||"").replace(/\\b(wc|bidet|basin|double|shower|bathtub|urinal|washer|sink|slop|grab|mirror)\\b/g,function(m){return DEV[m]})}
var LANGN;try{LANGN=new Intl.DisplayNames(["ro"],{type:"language"})}catch(e){}
function lang(l){if(!l||l==="?")return"?";try{return LANGN?LANGN.of(l):l}catch(e){return l}}

function bars(el,rows,label,val,fmt){
  if(!rows||!rows.length){el.innerHTML='<p class="empty">Încă nu sunt date.</p>';return}
  var max=Math.max.apply(null,rows.map(val))||1;
  el.innerHTML='<ul class="bars">'+rows.map(function(r){var v=val(r);
    return '<li><span class="lbl" title="'+esc(label(r))+'">'+esc(label(r))+'</span><span class="val">'+esc(fmt?fmt(r):v)+'</span><span class="bar"><i data-w="'+Math.max(2,Math.round(v/max*100))+'"></i></span></li>'}).join("")+'</ul>';
  sizes(el);
}
/* CSP allows no inline style attributes: sizes are set through the DOM. */
function sizes(root){root.querySelectorAll("[data-w]").forEach(function(i){i.style.width=i.getAttribute("data-w")+"%"});
  root.querySelectorAll("[data-h]").forEach(function(i){i.style.height=i.getAttribute("data-h")+"%"})}
var days=7;
function load(){
  $("loading").hidden=false;
  fetch("/api/admin/stats?days="+days,{credentials:"same-origin"}).then(function(r){if(r.status===401){location.reload();throw 0}return r.json()}).then(render)
  .catch(function(e){if(e!==0)$("loading").textContent="Nu am putut încărca datele."});
}
function render(d){
  $("loading").hidden=true;$("me").textContent=d.me;
  var t=d.totals;
  var k=[[t.visitors,"Vizitatori (unici pe zi)"],[t.visits,"Vizite"],[t.pageviews,"Pagini văzute"],[dur(t.avg_ms),"Timp mediu activ pe site"],
    [t.visits?Math.round(t.bounces/t.visits*100)+" %":"–","Au plecat fără să facă nimic"],[t.planner,"Vizite cu planificatorul"],[d.live,"Activi acum (5 min)"]];
  $("kpis").innerHTML=k.map(function(x){return'<div class="kpi"><b>'+esc(x[0])+'</b><span>'+esc(x[1])+'</span></div>'}).join("");
  // chart: fill every day of the range
  var map={};d.perDay.forEach(function(r){map[r.day]=r});
  var list=[],n=Math.min(days,365);for(var i=n-1;i>=0;i--){var dd=new Date(Date.now()-i*864e5).toISOString().slice(0,10);list.push(map[dd]||{day:dd,visits:0,visitors:0})}
  var mx=Math.max.apply(null,list.map(function(r){return r.visits}))||1;
  $("chart").innerHTML=list.map(function(r){return'<div class="col" title="'+r.day+': '+r.visits+' vizite, '+r.visitors+' vizitatori"><i data-h="'+Math.round(r.visits/mx*100)+'"></i></div>'}).join("");
  sizes($("chart"));
  var x=$("chart").nextElementSibling;if(!x||!x.classList.contains("chart-x")){x=document.createElement("div");x.className="chart-x";$("chart").after(x)}
  x.innerHTML="<span>"+list[0].day+"</span><span>max "+mx+" vizite/zi</span><span>"+list[list.length-1].day+"</span>";
  bars($("countries"),d.countries,function(r){return country(r.country)},function(r){return r.visits},function(r){return r.visits+" vizite · "+dur(r.avg_ms)});
  bars($("actions"),d.actions,function(r){return r.name},function(r){return r.n},function(r){return r.n+" ori · "+r.visits+" viz."});
  bars($("sections"),d.sections,function(r){return SECT[r.name]||r.name},function(r){return r.visits});
  bars($("pages"),d.pages,function(r){return PAGE[r.path]||r.path},function(r){return r.views},function(r){return r.views+" · "+r.visits+" viz."});
  bars($("referrers"),d.referrers,function(r){return r.ref==="(direct)"?"Direct / fără sursă":r.ref},function(r){return r.visits});
  bars($("devices"),d.devices,function(r){return r.device},function(r){return r.visits});
  bars($("langs"),d.langs,function(r){return"Limbă: "+lang(r.lang)},function(r){return r.visits});
  $("recent").innerHTML=d.recent.length?d.recent.map(function(v){
    return'<tr data-id="'+esc(v.id)+'"><td>'+esc(dt(v.started))+'</td><td>'+esc(country(v.country))+(v.region?' <span class="muted small">'+esc(v.region)+'</span>':'')+'</td><td><b>'+dur(v.engaged_ms)+'</b></td><td>'+v.pages+'</td><td>'+v.actions+'</td><td>'+esc(v.device+" · "+v.browser)+'</td><td>'+esc(lang(v.lang))+'</td><td>'+esc(v.referrer||v.utm_source||"direct")+'</td></tr>'}).join(""):'<tr><td colspan="8" class="empty">Încă nu sunt vizite în perioada aleasă.</td></tr>';
  // On a phone only the first 15 visits show until asked, so the chart and the
  // rankings below are not pushed thousands of pixels down.
  var tbl=$("recent").closest("table"),more=document.getElementById("more");tbl.classList.remove("all");
  if(d.recent.length>15){if(!more){more=document.createElement("button");more.type="button";more.id="more";more.className="more";
    more.addEventListener("click",function(){tbl.classList.add("all");more.hidden=true});tbl.parentNode.after(more)}
    more.hidden=false;more.textContent="Arată toate cele "+d.recent.length+" vizite"}
  else if(more)more.hidden=true;
}
document.querySelectorAll(".range button").forEach(function(b){b.addEventListener("click",function(){
  document.querySelectorAll(".range button").forEach(function(o){o.setAttribute("aria-pressed",o===b?"true":"false")});
  days=+b.getAttribute("data-days");load()})});
$("recent").addEventListener("click",function(e){var tr=e.target.closest("tr[data-id]");if(!tr)return;
  fetch("/api/admin/visit?id="+encodeURIComponent(tr.getAttribute("data-id")),{credentials:"same-origin"}).then(function(r){return r.json()}).then(function(d){
    var v=d.visit;$("dlgTitle").textContent="Vizită din "+country(v.country)+" · "+dt(v.started);
    var meta=[["Durată activă",dur(v.engaged_ms)],["Pe site între",tm(v.started)+" – "+tm(v.last_seen)],["Regiune",v.region||"–"],["Dispozitiv",v.device+" · "+v.os+" · "+v.browser],["Limbă",lang(v.lang)],["Venit de la",v.referrer||v.utm_source||"direct"]];
    var html='<dl class="meta">'+meta.map(function(m){return"<dt>"+esc(m[0])+"</dt><dd>"+esc(m[1])+"</dd>"}).join("")+"</dl>";
    html+='<ol class="tl">'+d.events.map(function(e){
      var what=e.type==="pageview"?"Pagină: "+(PAGE[e.path]||e.path):e.type==="section"?"A văzut secțiunea: "+(SECT[e.detail]||e.detail):e.name;
      var det=e.type==="action"&&e.detail?' <span class="d">('+esc(devs(e.detail))+')</span>':"";
      return'<li class="'+e.type+'"><time>'+tm(e.ts)+'</time>'+esc(what)+det+'</li>'}).join("")+"</ol>";
    $("dlgBody").innerHTML=html;$("dlg").showModal();})});
$("dlgClose").addEventListener("click",function(){$("dlg").close()});
$("logout").addEventListener("click",function(){fetch("/api/admin/logout",{method:"POST"}).then(function(){location.href="/"})});
load();
})();`;
