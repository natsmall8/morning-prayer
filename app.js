{
const TRACK=window.TRACK||"his";
const LORDS="Our Father, which art in heaven, Hallowed be thy Name. Thy kingdom come. Thy will be done, in earth as it is in heaven. Give us this day our daily bread. And forgive us our trespasses, As we forgive them that trespass against us. And lead us not into temptation; But deliver us from evil: For thine is the kingdom, The power, and the glory, For ever and ever. Amen.";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const localISO=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parseISO=s=>{const[y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)};
const fmt=s=>parseISO(s).toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
const fmtS=s=>parseISO(s).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const JK="mp-journal-"+TRACK;

let days=[],months=[],psalms={},cur=null,journal=ls.get(JK,{}),saveT=null;
const todayISO=localISO(new Date());
let fs=ls.get("mp-fs",19);document.documentElement.style.setProperty("--fs",fs+"px");
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}

/* ---------- decryption (AES-GCM, key from passphrase via PBKDF2) ---------- */
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function decrypt(obj,pass){
  if(!obj||!obj.ct)return obj;
  const km=await crypto.subtle.importKey("raw",new TextEncoder().encode(pass),"PBKDF2",false,["deriveKey"]);
  const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt:b64(obj.salt),iterations:obj.iter||200000,hash:"SHA-256"},km,{name:"AES-GCM",length:256},false,["decrypt"]);
  const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64(obj.iv)},key,b64(obj.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

function md(src){
  const out=[];let list=null;
  const inl=t=>esc(t).replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>");
  for(const raw of String(src).split("\n")){
    const l=raw.trim();let m;
    if(!l){if(list){out.push(`</${list}>`);list=null}continue}
    if((m=l.match(/^\*\*(.+)\*\*$/))&&!list){out.push(`<h3>${esc(m[1])}</h3>`);continue}
    if((m=l.match(/^[-*] (.*)/))){if(list!=="ul"){if(list)out.push(`</${list}>`);out.push("<ul>");list="ul"}out.push(`<li>${inl(m[1])}</li>`);continue}
    if((m=l.match(/^\d+\. (.*)/))){if(list!=="ol"){if(list)out.push(`</${list}>`);out.push("<ol>");list="ol"}out.push(`<li>${inl(m[1])}</li>`);continue}
    if(list){out.push(`</${list}>`);list=null}
    out.push(`<p>${inl(l)}</p>`);
  }
  if(list)out.push(`</${list}>`);
  return out.join("");
}
const paras=t=>String(t).split(/\n+/).map(p=>`<p>${esc(p)}</p>`).join("");
const psNum=s=>(String(s).match(/(\d+)/)||[])[1];

function pick(){
  const h=location.hash.slice(1);
  if(/^\d{4}-\d{2}-\d{2}$/.test(h)&&days.some(d=>d.date===h))return h;
  if(days.some(d=>d.date===todayISO))return todayISO;
  if(!days.length)return null;
  if(todayISO<days[0].date)return days[0].date;
  const past=days.filter(d=>d.date<todayISO);
  return past.length?past[past.length-1].date:days[0].date;
}

function renderDots(){
  const mDays=days.filter(d=>d.month===cur.month);
  $("dots").innerHTML=mDays.map(d=>`<button data-d="${esc(d.date)}" class="${d.date===cur.date?"cur ":""}${d.date===todayISO?"today ":""}${journal[d.date]?.text?"done ":""}${d.synthesis?"sy":""}" aria-label="Day ${esc(d.day)}, ${esc(fmtS(d.date))}${journal[d.date]?.text?", journaled":""}"></button>`).join("");
}

function render(){
  const date=pick();
  if(!date){$("theme").textContent="";$("date").textContent="";$("main").innerHTML=`<p class="empty">No readings are loaded yet.</p>`;return}
  cur=days.find(d=>d.date===date);
  const i=days.indexOf(cur),m=months.find(x=>x.id===cur.month);
  $("mtitle").textContent=m?m.title:"Morning Prayer";
  $("date").textContent=`Day ${cur.day} · ${fmt(cur.date)}`;
  $("theme").textContent=cur.theme;
  $("sub").textContent=date===todayISO?"Today's reading":todayISO<days[0].date&&i===0?`Begins ${fmt(days[0].date)}`:date<todayISO?(i===days.length-1&&todayISO>date?"The next readings haven't been loaded yet":"An earlier day"):"A day ahead";
  $("prev").disabled=i===0;$("next").disabled=i===days.length-1;
  renderDots();
  const n=psNum(cur.psalm),pv=psalms[n];
  const sec=(lab,body,ref)=>`<section><p class="lab">${lab}</p>${ref?`<p class="ref">${esc(ref)}</p>`:""}${body}</section>`;
  let h="";
  h+=`<section><details open><summary><span style="display:block"><span class="lab" style="display:block">Psalm</span><span class="ref" style="display:block">${esc(cur.psalm)} (KJV)</span></span></summary><div class="ps">${pv?pv.map((v,k)=>`<p><sup>${k+1}</sup>${esc(String(v).replace(/\s+([,;:.?!])/g,"$1"))}</p>`).join(""):`<p>Read ${esc(cur.psalm)}.</p>`}</div></details></section>`;
  h+=sec("Prayer",`<div class="text">${paras(cur.prayer)}</div>`,cur.prayer_ref);
  h+=sec("Scripture",`<div class="text dc">${paras(cur.scripture)}</div>`,cur.scripture_ref+" (KJV)");
  if(cur.lead)h+=sec("Before you read",`<div class="ctx" style="margin-top:0">${esc(cur.lead)} <b>(Claude)</b></div>`);
  if(cur.quote)h+=sec("Reading",`<div class="text dc">${paras(cur.quote)}</div>${cur.context?`<div class="ctx"><b>Context (Claude):</b> ${esc(cur.context)}</div>`:""}`,cur.quote_ref);
  if(cur.quote2)h+=sec("Second reading",`<div class="text">${paras(cur.quote2)}</div>${cur.context2?`<div class="ctx"><b>Context (Claude):</b> ${esc(cur.context2)}</div>`:""}`,cur.quote2_ref);
  if(cur.synthesis)h+=`<section><div class="syn">${md(cur.synthesis)}</div></section>`;
  if(cur.question)h+=sec("Reflect",`<p class="q">${esc(cur.question)}</p>`);
  h+=sec("Write",`<textarea id="jt" aria-label="Your prayer or thoughts" placeholder="Your own prayer or thoughts…"></textarea><div class="saved" id="saved"></div>`);
  h+=sec("The Lord's Prayer",`<div class="text"><p>${esc(LORDS)}</p></div>`);
  h+=`<p class="fin">FINIS.</p><div class="tools">Text size <button id="fsm" aria-label="Smaller text">A−</button><button id="fsp" aria-label="Larger text">A+</button></div>`;
  $("main").innerHTML=h;
  const jt=$("jt");jt.value=journal[cur.date]?.text||"";
  $("saved").textContent=journal[cur.date]?.updated?"Saved "+new Date(journal[cur.date].updated).toLocaleString():"";
  jt.addEventListener("input",()=>{clearTimeout(saveT);const d=cur.date,v=jt.value;saveT=setTimeout(()=>save(d,v),500)});
  $("fsm").onclick=()=>setFs(-1);$("fsp").onclick=()=>setFs(1);
}
function setFs(k){fs=Math.max(15,Math.min(26,fs+k));ls.set("mp-fs",fs);document.documentElement.style.setProperty("--fs",fs+"px")}

function save(d,text){
  journal[d]={date:d,text,updated:Date.now()};ls.set(JK,journal);
  if(cur&&cur.date===d){renderDots();$("saved").textContent="Saved "+new Date().toLocaleString()}
}

function go(date){if(date)location.hash=date}
$("prev").onclick=()=>{const i=days.indexOf(cur);if(i>0)go(days[i-1].date)};
$("next").onclick=()=>{const i=days.indexOf(cur);if(i<days.length-1)go(days[i+1].date)};
$("today").onclick=()=>{history.replaceState(null,"",location.pathname+location.search);showJ(false);render();scrollTo(0,0)};
$("dots").onclick=e=>{const b=e.target.closest("button");if(b)go(b.dataset.d)};
$("jbtn").onclick=()=>{location.hash=location.hash==="#journal"?"":"journal"};

function showJ(on){$("jv").classList.toggle("on",on);$("main").style.display=on?"none":"";$("jbtn").textContent=on?"Readings":"Journal";if(on)renderJ()}
function renderJ(){
  const es=Object.entries(journal).filter(([,v])=>v&&v.text&&v.text.trim()).sort((a,b)=>b[0].localeCompare(a[0]));
  $("jlist").innerHTML=es.length?es.map(([d,v])=>{const day=days.find(x=>x.date===d);return`<div class="je"><button data-d="${esc(d)}"><div class="d">${esc(fmt(d))}${day?" · Day "+esc(day.day):""}</div><div class="t">${esc(day?day.theme:"")}</div><div class="x">${esc(v.text)}</div></button></div>`}).join(""):`<p class="empty">Nothing written yet. Your entries from the Write box will collect here.</p>`;
}
$("jlist").onclick=e=>{const b=e.target.closest("button");if(b)go(b.dataset.d)};
$("jexp").onclick=()=>{
  const blob=new Blob([JSON.stringify({track:TRACK,exported:new Date().toISOString(),journal},null,1)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`morning-prayer-journal-${TRACK}-${todayISO}.json`;document.body.appendChild(a);a.click();a.remove();
  $("jmsg").textContent="Backup file saved to your Downloads.";
};
$("jimp").onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  try{const data=JSON.parse(await f.text());const j=data.journal||data;let n=0;
    for(const[k,v]of Object.entries(j)){if(!/^\d{4}-\d{2}-\d{2}$/.test(k)||!v||typeof v.text!=="string")continue;const l=journal[k];if(!l||(v.updated||0)>(l.updated||0)){journal[k]={date:k,text:v.text,updated:v.updated||Date.now()};n++}}
    ls.set(JK,journal);$("jmsg").textContent=`Imported ${n} entr${n===1?"y":"ies"}.`;renderJ();
  }catch(err){$("jmsg").textContent="That file couldn't be read."}
  e.target.value="";
};

function route(){if(location.hash==="#journal"){showJ(true)}else{showJ(false);render()}scrollTo(0,0)}
addEventListener("hashchange",route);
addEventListener("keydown",e=>{if(e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT")return;if(e.key==="ArrowLeft")$("prev").click();if(e.key==="ArrowRight")$("next").click()});

let raw=null;
async function unlock(pass){
  const out=[];
  for(const r of raw){const m=await decrypt(r.data,pass);out.push({meta:r.meta,m})}
  days=[];months=[];
  for(const {meta,m} of out){const id=m.id||meta.file;months.push({id,title:m.title||meta.title});for(const d of m.days)days.push({...d,month:id})}
  days.sort((a,b)=>a.date.localeCompare(b.date));
}
async function load(){
  try{
    $("status").textContent="Loading readings…";
    const idx=await (await fetch("../data/months.json",{cache:"no-cache"})).json();
    const list=idx.months.filter(m=>m[TRACK]);
    const [ps,...files]=await Promise.all([fetch("../data/psalms.json").then(r=>r.json()),...list.map(m=>fetch("../data/"+m[TRACK],{cache:"no-cache"}).then(r=>r.json()))]);
    psalms=ps;raw=list.map((meta,i)=>({meta,data:files[i]}));
    const pass=ls.get("mp-pass","");
    const needs=raw.some(r=>r.data&&r.data.ct);
    if(needs){
      try{await unlock(pass)}catch(e){$("status").textContent="";$("gate").classList.add("on");setTimeout(()=>$("gp").focus(),50);return}
    }else await unlock("");
    $("status").textContent="";
    route();
  }catch(e){$("status").textContent="Couldn't load the readings. Check your connection and reopen the app.";}
}
$("gf").onsubmit=async e=>{
  e.preventDefault();const p=$("gp").value.trim();$("gmsg").textContent="Checking…";
  try{await unlock(p);ls.set("mp-pass",p);$("gate").classList.remove("on");$("gmsg").textContent="";route()}
  catch(err){$("gmsg").textContent="That passphrase didn't work. Check the spelling and try again."}
};
load();

if("serviceWorker" in navigator){addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}))}
}
