const MSG={
  dailySetRecover:"No s'ha pogut recuperar el progrés diari del SET; els canvis no es desaran.",
  semanticLoad:"No s'ha pogut carregar el model semàntic.",
  wiktionaryFail:"No s'ha pogut consultar el Viccionari.",
  savedRoundRecover:"No s'ha pogut recuperar la partida guardada.",
  articleCodeGen:"No s'ha pogut generar el codi d'aquest article.",
  mainImageFail:"No s'ha pogut obtenir la imatge principal."
};
const $ = id => document.getElementById(id);
const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/ç/g,"c").replace(/[·’']/g,"").replace(/[^a-z0-9 ]/g,"").replace(/\s+/g," ").trim();
const semanticNorm = s => s.toLowerCase().normalize("NFD").replace(/c\u0327/g,"ç").replace(/[\u0300-\u036f]/g,"").replace(/[·’']/g,"").replace(/[^a-zç0-9 ]/g,"").replace(/\s+/g," ").trim();
let semanticModel;
function getSemanticModel(){
  if(semanticModel) return semanticModel;
  const data=window.semanticData;
  if(data.dimensions!==300||!Array.isArray(data.words)||!data.words.length||typeof data.vectors!=="string") throw new Error("Model semàntic incomplet.");
  const binary=atob(data.vectors), dimensions=data.dimensions;
  if(binary.length!==data.words.length*dimensions) throw new Error("Mida incorrecta del model semàntic.");
  const vectors=new Int8Array(binary.length), lengths=new Float32Array(data.words.length), index=new Map(), forms=new Map(), exact=new Map();
  for(let i=0;i<binary.length;i++) vectors[i]=binary.charCodeAt(i);
  data.words.forEach((word,i)=>{
    const key=semanticNorm(word), form=word.normalize("NFC");
    if(!key||exact.has(form)) throw new Error("Vocabulari semàntic invàlid.");
    // index: entrada principal (la més freqüent); forms: totes les grafies amb la mateixa forma sense accents.
    if(!index.has(key)){ index.set(key,i); forms.set(key,[]); }
    forms.get(key).push(i); exact.set(form,i);
    let sum=0; for(let j=0;j<dimensions;j++){ const v=vectors[i*dimensions+j]; sum+=v*v; }
    if(!sum) throw new Error("Vector semàntic buit.");
    lengths[i]=Math.sqrt(sum);
  });
  const similarity=(a,b)=>{
    let dot=0, x=a*dimensions, y=b*dimensions;
    for(let j=0;j<dimensions;j++) dot+=vectors[x+j]*vectors[y+j];
    return dot/(lengths[a]*lengths[b]);
  };
  const variants=word=>forms.get(semanticNorm(word))||[];
  // Forma exacta si existeix; si no, la més freqüent sense tenir en compte els accents.
  const pick=word=>exact.get(word.toLowerCase().normalize("NFC"))??index.get(semanticNorm(word));
  semanticModel={index,forms,exact,variants,pick,similarity,size:data.words.length,words:data.words};
  window.semanticData=null;
  return semanticModel;
}
const shuf = a => { const c=[...a]; for(let i=c.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[c[i],c[j]]=[c[j],c[i]];} return c; };
const localDay=()=>{ const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const formatDay=date=>{ const [year,month,day]=date.split("-"); return `${day}/${month}/${year}`; };
const showGameMode=(id,mode,date="")=>{ $(id).textContent=`Partida actual: ${mode}${date?` · ${formatDay(date)}`:""}`; };
const daySeed=(day,salt)=>{ let h=salt>>>0; for(const c of day) h=Math.imul(h^c.charCodeAt(0),16777619)>>>0; return h; };
const validContextWord=word=>typeof word==="string"&&/^\p{L}[\p{L}\p{M}·’'-]*$/u.test(word);
const sameContextWord=(a,b)=>a.toLowerCase().normalize("NFC")===b.toLowerCase().normalize("NFC");
const dailyStatusIds={set:"setDailyStatus",contexto:"cxoDailyStatus",wordle:"wdDailyStatus",pedantle:"pedDailyStatus"};
const unsavedDailyWins=new Set();
const dailyWinKey=(game,date)=>`${game}:${date}`;
const dailyValidators={
  set(date){
    const value=localStorage.getItem(`daily_solved_v1_set_${date}`);
    if(value!==null&&value!=="1") throw new Error("Estat diari invàlid.");
    return value==="1";
  },
  contexto(date){
    const marker=localStorage.getItem(`daily_solved_v1_contexto_${date}`);
    if(marker!==null&&marker!=="1") throw new Error("Estat diari invàlid.");
    let solved=false;
    const value=localStorage.getItem(`mot_a_mot_ca_daily_v1_${date}`);
    if(value!==null){
      const saved=JSON.parse(value);
      if(!saved||saved.version!==1||!validContextWord(saved.word)||
        !Array.isArray(saved.guesses)||!saved.guesses.every(validContextWord)||
        !["","won","revealed"].includes(saved.solution)) throw new Error("Estat diari invàlid.");
      if(saved.solution==="won"&&!saved.guesses.some(word=>sameContextWord(word,saved.word)))
        throw new Error("Resultat diari invàlid.");
      solved=saved.solution==="won";
    }
    return solved||marker==="1";
  },
  pedantle(date){
    const value=localStorage.getItem(`viquipedia_ca_daily_v1_${date}`);
    if(value===null) return false;
    const saved=JSON.parse(value);
    if(!saved||saved.version!==1||!["","won","revealed"].includes(saved.solution)) throw new Error("Estat diari invàlid.");
    return saved.solution==="won";
  },
  wordle(date){
    const value=localStorage.getItem("wd_ca_daily_v1");
    if(value===null) return false;
    const saved=JSON.parse(value);
    if(!saved||typeof saved!=="object"||Array.isArray(saved)) throw new Error("Estat diari invàlid.");
    const round=saved[date];
    if(round===undefined) return false;
    if(!round||typeof round.word!=="string"||!/^[A-ZÇ]{5}$/.test(round.word)||
      !Array.isArray(round.guesses)||round.guesses.length>6||
      !round.guesses.every(w=>typeof w==="string"&&/^[A-ZÇ]{5}$/.test(w))||
      round.guesses.slice(0,-1).includes(round.word)) throw new Error("Estat diari invàlid.");
    return round.guesses.includes(round.word);
  }
};
function refreshDailyStatus(game){
  const date=localDay(), target=$(dailyStatusIds[game]), key=dailyWinKey(game,date);
  let solved=false, unsaved=unsavedDailyWins.has(key);
  try{
    solved=dailyValidators[game](date);
    if(solved) unsavedDailyWins.delete(key);
    unsaved=unsaved&&!solved;
    target.classList.toggle("solved",solved);
    target.classList.toggle("unsaved",unsaved);
    target.textContent=solved?"Repte diari: resolt":unsaved?"Repte diari: resolt, però no s'ha pogut desar":"Repte diari: no resolt";
    target.title=`Repte diari del ${date}`;
    return solved;
  }catch(error){
    console.error("No s'ha pogut comprovar el repte diari.",error);
    target.classList.remove("solved");
    target.classList.toggle("unsaved",unsaved);
    target.textContent=unsaved?"Repte diari: resolt, però no s'ha pogut desar":"Repte diari: no s'ha pogut comprovar";
    target.title=`Repte diari del ${date}`;
    return false;
  }
}

function dailySaveOutcome(game,date,won,saved){
  const key=dailyWinKey(game,date);
  if(saved) unsavedDailyWins.delete(key);
  else if(won) unsavedDailyWins.add(key);
  refreshDailyStatus(game);
}
function markDailySolved(game,date){
  let saved=false;
  try{ localStorage.setItem(`daily_solved_v1_${game}_${date}`,"1"); saved=true; }
  catch(error){ console.error("No s'ha pogut desar el repte diari resolt.",error); }
  dailySaveOutcome(game,date,true,saved);
}
const refreshDailyStatuses=()=>Object.keys(dailyStatusIds).forEach(refreshDailyStatus);
window.addEventListener("focus",refreshDailyStatuses);
window.addEventListener("storage",refreshDailyStatuses);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) refreshDailyStatuses(); });
setInterval(refreshDailyStatuses,60000);
const makeToast = el => { let t; return (msg,ms=1700)=>{ clearTimeout(t); el.textContent=msg; el.classList.add("show"); t=setTimeout(()=>el.classList.remove("show"),ms); }; };

class NetworkError extends Error {}
async function fetchJson(url,service,timeout=10000){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  try{
    let response;
    try{ response=await fetch(url,{signal:controller.signal}); }
    catch(error){ if(error instanceof TypeError) throw new NetworkError(`${service}: connexió no disponible`,{cause:error}); throw error; }
    if(!response.ok) throw new Error(`${service}: HTTP ${response.status}`);
    return await response.json();
  }finally{ clearTimeout(timer); }
}
const hasCatalanSection=text=>/^==[ \t]*Català[ \t]*==[ \t]*$/m.test(text);
const isRateLimited=(error,service="Viccionari")=>error?.message===`${service}: HTTP 429`;
// Retorna l'extracte de la pàgina, o "" si no existeix; llança un error si la resposta és incompleta.
async function wiktionaryExtract(title,redirects=false){
  const params=new URLSearchParams({action:"query",prop:"extracts",explaintext:"1",titles:title,format:"json",origin:"*"});
  if(redirects) params.set("redirects","1");
  const data=await fetchJson(`https://ca.wiktionary.org/w/api.php?${params}`,"Viccionari");
  if(data.error||!data.query?.pages||typeof data.query.pages!=="object") throw new Error(data.error?.info||"Resposta incompleta del Viccionari.");
  const pages=Object.values(data.query.pages);
  if(pages.length!==1||!pages[0]||(!Object.hasOwn(pages[0],"missing")&&typeof pages[0].extract!=="string")) throw new Error("Resposta incompleta del Viccionari.");
  return typeof pages[0].extract==="string"?pages[0].extract:"";
}
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dailyIndex=(date,length)=>{
  const [year,month,day]=date.split("-").map(Number), days=Math.floor(Date.UTC(year,month-1,day)/86400000);
  return (days%length+length)%length;
};
const formatTime=sec=>`${String(sec/60|0).padStart(2,"0")}:${String(sec%60).padStart(2,"0")}`;
function saveProgress(key,state,statusId){
  try{
    localStorage.setItem(key,JSON.stringify(state));
    $(statusId).textContent="";
    return true;
  }catch(error){
    console.error("No s'ha pogut desar el progrés.",error);
    $(statusId).textContent="No s'ha pogut desar el progrés en aquest navegador.";
    return false;
  }
}

function levenshtein(a,b){
  const m=a.length, n=b.length;
  if(!m)return n; if(!n)return m;
  const dp=Array.from({length:m+1},(_,i)=>[i]);
  for(let j=1;j<=n;j++) dp[0][j]=j;
  for(let i=1;i<=m;i++) for(let j=1;j<=n;j++){
    const cost=a[i-1]===b[j-1]?0:1;
    dp[i][j]=Math.min(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1]+cost);
  }
  return dp[m][n];
}

/* ==================== NUCLI COMPARTIT ==================== */
/* Emmagatzematge unificat: base per substituir els getItem/JSON.parse dispersos. */
const store = {
  get(key, validate) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return null;
      const value = JSON.parse(raw);
      if (validate && !validate(value)) throw new Error("Dades invàlides a " + key);
      return value;
    } catch (error) {
      console.error("No s'ha pogut llegir " + key + ".", error);
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error("No s'ha pogut desar " + key + ".", error);
      return false;
    }
  }
};

/* Rellotge reutilitzable (base per al SET i futurs jocs amb temps). */
function createTimer(onTick) {
  let elapsedMs = 0, startedAt = null, iv = null;
  const now = () => elapsedMs + (startedAt === null ? 0 : performance.now() - startedAt);
  return {
    start() {
      if (startedAt === null) {
        startedAt = performance.now();
        iv = setInterval(() => onTick(Math.floor(now() / 1000)), 250);
      }
    },
    pause() {
      if (startedAt === null) return;
      elapsedMs = now(); startedAt = null;
      clearInterval(iv); iv = null;
      return Math.floor(elapsedMs / 1000);
    },
    reset() { elapsedMs = 0; startedAt = null; clearInterval(iv); iv = null; },
    seconds() { return Math.floor(now() / 1000); }
  };
}

/* Registre únic de jocs: font de veritat per a slugs, pestanyes i selector. */
const GAMES = [
  { id: "pedantle",   slug: "viquipedia", title: "Viquipedia" },
  { id: "connexions", slug: "connexions", title: "Connexions" },
  { id: "set",        slug: "set",        title: "SET" },
  { id: "wordle",     slug: "parauleta",  title: "Parauleta" },
  { id: "contexto",   slug: "mot-a-mot",  title: "Mot a mot" }
];
/* ==================== FI NUCLI ==================== */

let activeGame = "pedantle";
const hub=document.querySelector(".hub");
const tabs=[...document.querySelectorAll(".tab")];
const gamePicker=$("gamePicker");
tabs.forEach(btn=>gamePicker.add(new Option(btn.textContent,btn.dataset.g)));
const gameSlugs=Object.fromEntries(GAMES.map(g=>[g.id,g.slug]));
const appearance=document.querySelector(".appearance");
const themeButtons=[...document.querySelectorAll("[data-theme-choice]")];
const themeStatus=$("themeStatus");
const themeMeta=document.querySelector('meta[name="theme-color"]');
const themeKey="jocs-ca-theme";
const systemTheme=window.matchMedia("(prefers-color-scheme: dark)");
let selectedTheme="system";
function applyTheme(theme){
  selectedTheme=theme;
  const resolvedTheme=theme==="system"?(systemTheme.matches?"dark":"light"):theme;
  document.documentElement.dataset.theme=resolvedTheme;
  themeButtons.forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.themeChoice===theme)));
  themeMeta.content=resolvedTheme==="dark"?"#17191b":"#ffffff";
}
try{
  const savedTheme=localStorage.getItem(themeKey);
  if(savedTheme!==null&&!["light","dark","system"].includes(savedTheme)){
    console.error("La preferència d'aparença desada no és vàlida.");
    themeStatus.textContent="La preferència desada no és vàlida.";
  }
  applyTheme(savedTheme==="light"||savedTheme==="dark"?savedTheme:"system");
}catch(error){
  console.error("No s'ha pogut llegir la preferència d'aparença.",error);
  themeStatus.textContent="No s'ha pogut llegir la preferència desada.";
  applyTheme("system");
}
systemTheme.addEventListener("change",()=>{
  if(selectedTheme==="system") applyTheme("system");
});
themeButtons.forEach(button=>button.addEventListener("click",()=>{
  const theme=button.dataset.themeChoice;
  if(!["light","dark","system"].includes(theme)) return;
  applyTheme(theme);
  try{
    localStorage.setItem(themeKey,theme);
    themeStatus.textContent="";
    appearance.open=false;
    appearance.querySelector("summary").focus();
  }catch(error){
    console.error("No s'ha pogut desar la preferència d'aparença.",error);
    themeStatus.textContent="No s'ha pogut desar la preferència.";
  }
}));
document.addEventListener("click",event=>{
  if(appearance.open&&!appearance.contains(event.target)) appearance.open=false;
});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&appearance.open){
    appearance.open=false;
    appearance.querySelector("summary").focus();
  }
});
function selectGame(btn){
  activeGame = btn.dataset.g;
  gamePicker.value=activeGame;
  hub.dataset.game=activeGame;
  tabs.forEach(b => b.classList.toggle("active", b === btn));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + activeGame));
  window.dispatchEvent(new Event("game-selection-changed"));
}
function selectGameFromHash(){
  const hash=location.hash.slice(1);
  const btn=tabs.find(tab => hash===gameSlugs[tab.dataset.g] || hash==="panel-"+gameSlugs[tab.dataset.g] || hash==="panel-"+tab.dataset.g);
  if(btn) selectGame(btn);
}
function navigateToGame(btn){
  selectGame(btn);
  history.replaceState(history.state,"","#"+gameSlugs[activeGame]);
}
tabs.forEach(btn=>btn.addEventListener("click",()=>navigateToGame(btn)));
gamePicker.addEventListener("change",()=>{
  const btn=tabs.find(tab=>tab.dataset.g===gamePicker.value);
  if(btn) navigateToGame(btn);
  else console.error("El joc seleccionat no és vàlid.");
});
window.addEventListener("hashchange",selectGameFromHash);
selectGameFromHash();

let modalShareFn = null, modalNextFn = null;
const openModal = (title, desc, emojis, onShare, onNext, nextLabel="Següent") => {
  $("mTitle").textContent = title; $("mDesc").textContent = desc; $("mEmojis").textContent = emojis;
  $("mNext").textContent = nextLabel;
  modalShareFn = onShare; modalNextFn = onNext; $("modalBg").classList.add("show");
};
const closeModal = () => $("modalBg").classList.remove("show");
$("mClose").onclick = closeModal;
$("modalBg").onclick = e => { if(e.target === $("modalBg")) closeModal(); };
document.addEventListener("keydown", e => { if(e.key === "Escape" && $("modalBg").classList.contains("show")) closeModal(); });
$("mShare").onclick = () => modalShareFn && modalShareFn();
$("mNext").onclick = () => { closeModal(); modalNextFn && modalNextFn(); };

let resetProgressAction=null;
function confirmProgressReset(game,onConfirm){
  resetProgressAction=onConfirm;
  $("resetDescription").textContent=`S'esborrarà tot el progrés de ${game} en aquest navegador i es reiniciarà la partida actual. Aquesta acció no es pot desfer.`;
  $("resetDialog").showModal();
  $("resetCancel").focus();
}
$("resetCancel").onclick=()=>$("resetDialog").close();
$("resetDialog").onclose=()=>{ resetProgressAction=null; };
$("resetConfirm").onclick=()=>{
  const action=resetProgressAction;
  resetProgressAction=null; $("resetDialog").close();
  if(action) action();
};

/* ==================== 1. CONNEXIONS ==================== */
(() => {
  const KEY="cx_ca_v3", EMO={1:"🟨",2:"🟩",3:"🟦",4:"🟪"};
  const PUZZLES=[
        {
          id: "p1",
          title: "Partida #1 · Tradicions i llengua",
          cats: [
            { level: 1, name: "Ingredients d'una escudella", words: ["PILOTA", "GALETS", "CIGRONS", "BOTIFARRA"] },
            { level: 2, name: "Castells i torres humanes", words: ["PINYA", "TRONC", "POM", "ENXANETA"] },
            { level: 3, name: "Paraules que comencen per animal", words: ["CAVALLER", "GALLET", "GOSADIA", "RATAFIA"] },
            { level: 4, name: "___ de Sant Joan", words: ["NIT", "COCA", "FOGUERA", "HERBA"] }
          ]
        },
        {
          id: "p2",
          title: "Partida #2 · Costa i natura",
          cats: [
            { level: 1, name: "Pobles de la Costa Brava", words: ["CADAQUÉS", "BEGUR", "CALELLA", "TOSSA"] },
            { level: 2, name: "Fruits secs", words: ["AMETLLA", "AVELLANA", "NOU", "PINYÓ"] },
            { level: 3, name: "Peces d'escacs", words: ["TORRE", "CAVALL", "ALFIL", "PEÓ"] },
            { level: 4, name: "Coses que tenen fulles", words: ["ARBRE", "LLIBRE", "GANIVET", "CALENDARI"] }
          ]
        },
        {
          id: "p3",
          title: "Partida #3 · Tardor i música",
          cats: [
            { level: 1, name: "Bolets comestibles", words: ["ROVELLÓ", "LLENEGUES", "CEPS", "MOIXERNÓ"] },
            { level: 2, name: "Parts d'un vaixell", words: ["PROA", "POPA", "BABORD", "ESTRIBORD"] },
            { level: 3, name: "Instruments de la cobla", words: ["TENORA", "TIBLE", "FLABIOL", "FISCORN"] },
            { level: 4, name: "Cap ___ (expressions)", words: ["GROS", "DE SETMANA", "GIRAT", "A PEUS"] }
          ]
        },
        {
          id: "p4",
          title: "Partida #4 · Barcelona i Nadal",
          cats: [
            { level: 1, name: "Llocs emblemàtics de Barcelona", words: ["GRÀCIA", "MONTJUÏC", "CIUTADELLA", "BARCELONETA"] },
            { level: 2, name: "Tradicions de Nadal a Catalunya", words: ["TIÓ", "CAGANER", "PESSEBRE", "NEULES"] },
            { level: 3, name: "Relleus de muntanya", words: ["CINGLE", "SERRA", "COLL", "VALL"] },
            { level: 4, name: "Fer ___ (locucions verbals)", words: ["SERVEI", "VIA", "CAS", "BONA CARA"] }
          ]
        },
        {
          id: "p5",
          title: "Partida #5 · Geografia i cuina",
          cats: [
            { level: 1, name: "Rius de Catalunya", words: ["EBRE", "LLOBREGAT", "TER", "SEGRE"] },
            { level: 2, name: "Plats de la cuina catalana", words: ["FRICANDÓ", "SUQUET", "TRINXAT", "ESQUEIXADA"] },
            { level: 3, name: "Eines de fusteria", words: ["SERRA", "MARTELL", "RIBOT", "ESCAIRE"] },
            { level: 4, name: "Bona ___", words: ["SORT", "FEINA", "HORA", "PEÇA"] }
          ]
        },
        {
          id: "p6",
          title: "Partida #6 · Temps i jocs",
          cats: [
            { level: 1, name: "Danses tradicionals", words: ["SARDANA", "JOTA", "CONTRAPÀS", "BALLET"] },
            { level: 2, name: "Moments del dia", words: ["MATÍ", "MIGDIA", "VESPRE", "MATINADA"] },
            { level: 3, name: "Estris de cuina", words: ["PAELLA", "CASSOLA", "COLADOR", "MORTER"] },
            { level: 4, name: "Jocs de taula i d'atenció", words: ["DAMES", "PARXÍS", "DÒMINO", "LOTO"] }
          ]
        },
        {
          id: "p7",
          title: "Partida #7 · Cultura i vida",
          cats: [
            { level: 1, name: "Tradicions i festes catalanes", words: ["CASTELLS", "CORREFOC", "SARDANA", "PATUM"] },
            { level: 2, name: "Parts d'un arbre", words: ["ARREL", "TRONC", "BRANCA", "FULLA"] },
            { level: 3, name: "Paraules que van davant de «JOC»", words: ["EN", "DE", "A", "PER"] },
            { level: 4, name: "___ de mar (sense «de mar»)", words: ["ESTEL", "CAVALL", "LLEÓ", "ERIÇÓ"] }
          ]
        },
        {
          id: "p8",
          title: "Partida #8 · Ciutat i viatges",
          cats: [
            { level: 1, name: "Mitjans de transport urbà", words: ["METRO", "TRAMVIA", "AUTOBÚS", "BICICLETA"] },
            { level: 2, name: "Elements d'un mapa", words: ["LLEGENDA", "ESCALA", "BRÚIXOLA", "MERIDIÀ"] },
            { level: 3, name: "Maneres de dir «molt bé»", words: ["GENIAL", "FANTÀSTIC", "EXCEL·LENT", "FENOMENAL"] },
            { level: 4, name: "Peixos comestibles", words: ["GALL", "LLENGUADO", "RAP", "LLUÇ"] }
          ]
        },
        {
          id: "p9",
          title: "Partida #9 · Cuina i llengua",
          cats: [
            { level: 1, name: "Ingredients bàsics del pa amb tomàquet", words: ["PA", "TOMÀQUET", "OLI", "SAL"] },
            { level: 2, name: "Instruments de corda", words: ["GUITARRA", "VIOLÍ", "ARPA", "VIOLONCEL"] },
            { level: 3, name: "Paraules agudes sense accent", words: ["PAPER", "CARRER", "CANTAR", "SOROLL"] },
            { level: 4, name: "Coses que tenen «llengua»", words: ["SABATA", "CAMPANA", "FOC", "TERRA"] }
          ]
        },
        {
          id: "p10",
          title: "Partida #10 · Mar i cel",
          cats: [
            { level: 1, name: "Peixos del Mediterrani", words: ["ORADA", "LLOBARRO", "TONYINA", "NERO"] },
            { level: 2, name: "Fenòmens meteorològics", words: ["CALAMARSADA", "BOIRA", "TRO", "GELADA"] },
            { level: 3, name: "Constel·lacions del zodíac", words: ["ÀRIES", "TAURE", "CÀNCER", "BALANÇA"] },
            { level: 4, name: "___ de vent", words: ["COP", "RATXA", "MÀNEGA", "MOLÍ"] }
          ]
        },
        {
          id: "p11",
          title: "Partida #11 · Lletres i arts",
          cats: [
            { level: 1, name: "Escriptors en llengua catalana", words: ["MERCÈ RODOREDA", "JACINT VERDAGUER", "JOSEP PLA", "QUIM MONZÓ"] },
            { level: 2, name: "Colors primaris o secundaris", words: ["VERMELL", "GROC", "BLAU", "TARONJA"] },
            { level: 3, name: "Signes de puntuació", words: ["COMA", "PUNT", "GUIONET", "APÒSTROF"] },
            { level: 4, name: "Paraules que es llegeixen igual del dret i del revés", words: ["ALA", "NEN", "ARA", "NAN"] }
          ]
        },
        {
          id: "p12",
          title: "Partida #12 · Esport i moviment",
          cats: [
            { level: 1, name: "Esports de raqueta", words: ["TENNIS", "PÀDEL", "BÀDMINTON", "ESQUAIX"] },
            { level: 2, name: "Parts del cos humà", words: ["CLAVÍCULA", "GENOLL", "TURMELL", "COLZE"] },
            { level: 3, name: "Moviments de dansa o gimnàstica", words: ["PIRUETA", "SALT", "ESTIRAMENT", "FLEXIÓ"] },
            { level: 4, name: "Maneres de puntuar en esports", words: ["GOL", "ASSAIG", "CISTELLA", "DIANA"] }
          ]
        },
        {
          id: "p13",
          title: "Partida #13 · Casa i objectes",
          cats: [
            { level: 1, name: "Mobles d'un menjador", words: ["TAULA", "CADIRA", "APARADOR", "SOFÀ"] },
            { level: 2, name: "Eines de costura", words: ["AGULLA", "FIL", "TISORES", "DIDAL"] },
            { level: 3, name: "Tipus de clau", words: ["ANGLESA", "ALLEN", "ESTRELLA", "PLANA"] },
            { level: 4, name: "Coses que es poden «estirar»", words: ["CORDILL", "MASSA", "GOMA", "LLIT"] }
          ]
        },
        {
          id: "p14",
          title: "Partida #14 · Camps i jardins",
          cats: [
            { level: 1, name: "Hortalisses d'estiu", words: ["TOMÀQUETS", "PEBROTS", "CARBASSÓ", "ALBERGÍNIA"] },
            { level: 2, name: "Flors conegudes", words: ["ROSA", "CLAVELL", "GIRA-SOL", "TULIPA"] },
            { level: 3, name: "Insectes dels jardins", words: ["PAPALLONA", "ABELLA", "FORMIGA", "MARIETA"] },
            { level: 4, name: "___ de blat", words: ["ESPIGA", "CAMP", "SAC", "FARINA"] }
          ]
        },
        {
          id: "p15",
          title: "Partida #15 · Història i ciència",
          cats: [
            { level: 1, name: "Planetes del sistema solar", words: ["MERCURI", "VÈNUS", "MART", "JÚPITER"] },
            { level: 2, name: "Metalls comuns", words: ["FERRO", "COURE", "OR", "PLOM"] },
            { level: 3, name: "Unitats de mesura del SI", words: ["METRE", "QUILOGRAM", "SEGON", "AMPER"] },
            { level: 4, name: "___ atòmica", words: ["BOMBA", "ENERGIA", "MASSA", "EDAT"] }
          ]
        },
        {
          id: "p16",
          title: "Partida #16 · Música i so",
          cats: [
            { level: 1, name: "Notes musicals", words: ["DO", "RE", "MI", "FA"] },
            { level: 2, name: "Estils musicals", words: ["JAZZ", "BLUES", "RUMBA", "SOUL"] },
            { level: 3, name: "Parts d'una guitarra", words: ["MÀSTIL", "TRAST", "CORDA", "CLAVILLER"] },
            { level: 4, name: "___ de so", words: ["ONA", "TÈCNIC", "PISTA", "PROVA"] }
          ]
        },
        {
          id: "p17",
          title: "Partida #17 · Vi i taula",
          cats: [
            { level: 1, name: "Varietats de raïm", words: ["GARNATXA", "XAREL·LO", "MACABEU", "PARELLADA"] },
            { level: 2, name: "Formatges tradicionals", words: ["MATÓ", "TUPÍ", "SERRAT", "MAÓ"] },
            { level: 3, name: "Recipient per beure", words: ["COPA", "GOT", "TASSA", "PORRÓ"] },
            { level: 4, name: "___ de taula", words: ["ESTOVALLES", "TOVALLÓ", "COBERT", "VI"] }
          ]
        },
        {
          id: "p18",
          title: "Partida #18 · Professions i feina",
          cats: [
            { level: 1, name: "Oficis d'abans i d'ara", words: ["FORNER", "FERRER", "SABATER", "PASTOR"] },
            { level: 2, name: "Personal sanitari", words: ["METGE", "INFERMERA", "FARMACÈUTIC", "LLEVADORA"] },
            { level: 3, name: "Rols en una obra de teatre", words: ["DIRECTOR", "ACTOR", "ESCENÒGRAF", "APUNTADOR"] },
            { level: 4, name: "___ de feina", words: ["LLOC", "HORARI", "RITME", "COL·LEGA"] }
          ]
        },
        {
          id: "p19",
          title: "Partida #19 · Animals del món",
          cats: [
            { level: 1, name: "Mamífers marins", words: ["DOFÍ", "BALENA", "ORCA", "FOCA"] },
            { level: 2, name: "Ocells rapinyaires", words: ["ÀGUILA", "FALCÓ", "XORIGUER", "ASTOR"] },
            { level: 3, name: "Amfibis i rèptils", words: ["GRANOTA", "TRITÓ", "SARGANTANA", "TORTUGA"] },
            { level: 4, name: "___ de llop", words: ["UDOL", "ULLAL", "PETJADA", "PELL"] }
          ]
        },
        {
          id: "p20",
          title: "Partida #20 · Llenguatge i refranys",
          cats: [
            { level: 1, name: "Dies de la setmana", words: ["DILLUNS", "DIMARTS", "DIMECRES", "DIJOUS"] },
            { level: 2, name: "Mesos de primavera i estiu", words: ["ABRIL", "MAIG", "JUNY", "JULIOL"] },
            { level: 3, name: "Punts cardinals", words: ["NORD", "SUD", "EST", "OEST"] },
            { level: 4, name: "Nombres i quantitats exactes", words: ["DOS", "TRES", "MIL", "CENT"] }
          ]
        },
        {
          id: "p21",
          title: "Partida #21 · Cinema i espectacle",
          cats: [
            { level: 1, name: "Gèneres cinematogràfics", words: ["COMÈDIA", "DRAMA", "OEST", "SUSPENS"] },
            { level: 2, name: "Elements d'un rodatge", words: ["GUIÓ", "CLAQUETA", "FOCUS", "CÀMERA"] },
            { level: 3, name: "Premis de cinema o arts", words: ["GAUDÍ", "GOYA", "ÒSCAR", "PALMA"] },
            { level: 4, name: "___ de pantalla", words: ["ESTALVI", "FONS", "BRILLANTOR", "CAPTURA"] }
          ]
        },
        {
          id: "p22",
          title: "Partida #22 · Roba i calçat",
          cats: [
            { level: 1, name: "Peces d'abrigar", words: ["ABRIC", "CAÇADORA", "JERSÈI", "ARMILLA"] },
            { level: 2, name: "Tipus de calçat", words: ["ESPARDENYA", "BOTA", "SANDÀLIA", "MOCASSÍ"] },
            { level: 3, name: "Teixits naturals o clàssics", words: ["LLANA", "LLÍ", "COTÓ", "SEDA"] },
            { level: 4, name: "___ de camisa", words: ["COLL", "PUNY", "BOTÓ", "BUTXACA"] }
          ]
        },
        {
          id: "p23",
          title: "Partida #23 · Temps i espai",
          cats: [
            { level: 1, name: "Astre o cos celeste", words: ["SOL", "LLUNA", "COMETA", "ASTEROIDE"] },
            { level: 2, name: "Parts d'un rellotge", words: ["AGULLA", "ESFERA", "PÈNDOL", "CORRETJA"] },
            { level: 3, name: "Estacions de l'any", words: ["PRIMAVERA", "ESTIU", "TARDOR", "HIVERN"] },
            { level: 4, name: "Expressions amb «vista»", words: ["A PRIMERA VISTA", "A SIMPLE VISTA", "VISTA D'OCELL", "VISTA CANSADA"] }
          ]
        },
        {
          id: "p24",
          title: "Partida #24 · Catalunya endins",
          cats: [
            { level: 1, name: "Comarques de Catalunya", words: ["GARROTXA", "PRIORAT", "ALT EMPORDÀ", "BAIX EBRE"] },
            { level: 2, name: "Monestirs històrics", words: ["POBLET", "SANTES CREUS", "MONTSERRAT", "RIPOLL"] },
            { level: 3, name: "Dolços tradicionals", words: ["MEL I MATÓ", "PANELLETS", "CREMA CATALANA", "CARQUINYOLIS"] },
            { level: 4, name: "___ de mar", words: ["BRISA", "ONADA", "SALABRE", "SORRA"] }
          ]
        },
        {
          id: "p25",
          title: "Partida #25 · Pirineus i hivern",
          cats: [
            { level: 1, name: "Valls o zones del Pirineu", words: ["CERDANYA", "ARAN", "PALLARS", "RIPOLLÈS"] },
            { level: 2, name: "Esports d'hivern", words: ["ESQUÍ", "SURF DE NEU", "PATINATGE", "BIATLÓ"] },
            { level: 3, name: "Elements de fred", words: ["GLAÇ", "NEU", "CARÀMBOLS", "GEBRE"] },
            { level: 4, name: "Expressions amb «a la»", words: ["FRESCA", "BABALÀ", "LLARGA", "DERIVA"] }
          ]
        },
        {
          id: "p26",
          title: "Partida #26 · Escola i lectura",
          cats: [
            { level: 1, name: "Material escolar", words: ["LLAPIS", "GOMA", "CARPETA", "REGLA"] },
            { level: 2, name: "Gèneres literaris", words: ["NOVEL·LA", "POESIA", "TEATRE", "ASSAIG"] },
            { level: 3, name: "Parts d'un llibre", words: ["PORTADA", "ÍNDEX", "CAPÍTOL", "CONTRAPORTADA"] },
            { level: 4, name: "Qualificacions escolars", words: ["NOTABLE", "EXCEL·LENT", "APROVAT", "SUSPÈS"] }
          ]
        },
        {
          id: "p27",
          title: "Partida #27 · Begudes i cafè",
          cats: [
            { level: 1, name: "Tipus de cafè", words: ["TALLAT", "CIGALÓ", "BOMBÓ", "SOL"] },
            { level: 2, name: "Refrescos i begudes fredes", words: ["ORXATA", "LIMONADA", "AIGUA AMB GAS", "TE FRED"] },
            { level: 3, name: "Ingredients de pastisseria", words: ["SUCRE", "MANTEGA", "OU", "LLEVAT"] },
            { level: 4, name: "___ de llet", words: ["BRIC", "CREMA", "GOT", "DENT"] }
          ]
        },
        {
          id: "p28",
          title: "Partida #28 · Arquitectura i ciutat",
          cats: [
            { level: 1, name: "Elements d'un edifici", words: ["FAÇANA", "TEULADA", "ESCALA", "PATI"] },
            { level: 2, name: "Espais urbans", words: ["PLAÇA", "AVINGUDA", "RONDA", "PASSEIG"] },
            { level: 3, name: "Tipus d'arcs o voltes", words: ["MIG PUNT", "APUNTAT", "REBAIXAT", "CARPANELL"] },
            { level: 4, name: "___ de pedra", words: ["PONT", "MUR", "PARET", "CASTELL"] }
          ]
        },
        {
          id: "p29",
          title: "Partida #29 · Sons i veus",
          cats: [
            { level: 1, name: "Sons d'animals", words: ["MIOL", "LLADRUC", "CANT", "BRAM"] },
            { level: 2, name: "Maneres de parlar o emetre so", words: ["CRIT", "XIUXIUEIG", "GEMEC", "SOSPIR"] },
            { level: 3, name: "Instruments de percussió", words: ["TIMBAL", "XILÒFON", "PANDERO", "MARAQUES"] },
            { level: 4, name: "A tot ___", words: ["VOLUM", "DRAP", "VENT", "GAS"] }
          ]
        },
        {
          id: "p30",
          title: "Partida #30 · Jocs i sort",
          cats: [
            { level: 1, name: "Pals de la baralla", words: ["ORS", "COPES", "ESPASES", "BASTONS"] },
            { level: 2, name: "Jocs infantils al carrer", words: ["FET I AMAGAR", "TOCAR I PARAR", "CORDA", "XARRANCA"] },
            { level: 3, name: "Elements dels jocs de taula", words: ["FITXA", "GOBELET", "CASELLA", "DAU"] },
            { level: 4, name: "Tocar ___", words: ["FERRO", "FUSTA", "PIANO", "FONS"] }
          ]
        },
        {
          id: "p31",
          title: "Partida #31 · Cos i salut",
          cats: [
            { level: 1, name: "Quatre dels cinc sentits", words: ["VISTA", "OÏDA", "OLFACTE", "TACTE"] },
            { level: 2, name: "Dits de la mà", words: ["POLZE", "ÍNDEX", "COR", "ANULAR"] },
            { level: 3, name: "Àmbits mèdics o hospitalaris", words: ["PEDIATRIA", "CARDIOLOGIA", "TRAUMATOLOGIA", "DERMATOLOGIA"] },
            { level: 4, name: "Fer ___", words: ["MAL", "SALUT", "ESPORT", "NET"] }
          ]
        },
        {
          id: "p32",
          title: "Partida #32 · Mar i navegació",
          cats: [
            { level: 1, name: "Tipus d'embarcacions", words: ["VELER", "IOT", "BARCA", "FERRI"] },
            { level: 2, name: "Costes o mars", words: ["MEDITERRANI", "CANTÀBRIC", "ATLÀNTIC", "BÀLTIC"] },
            { level: 3, name: "Elements de senyalització o port", words: ["FAR", "BOIA", "MOLL", "ÀNCORA"] },
            { level: 4, name: "Anar a la ___", words: ["DERIVA", "PLATJA", "PESCA", "FEINA"] }
          ]
        },
        {
          id: "p33",
          title: "Partida #33 · Eines i taller",
          cats: [
            { level: 1, name: "Eines per subjectar o tallar", words: ["TENALLES", "ESTENALLES", "CISALLES", "XERRAC"] },
            { level: 2, name: "Elements de fixació", words: ["CLAU", "CARGOL", "REBLÓ", "TAC"] },
            { level: 3, name: "Materials de construcció", words: ["MAÓ", "CIMENT", "GUIX", "MARBRE"] },
            { level: 4, name: "___ de ferro", words: ["FIL", "REIXA", "PORTA", "CAMÍ"] }
          ]
        },
        {
          id: "p34",
          title: "Partida #34 · Fruites i rebost",
          cats: [
            { level: 1, name: "Fruites d'estiu", words: ["PRÉSSEC", "CIRERA", "SÍNDRIA", "MELÓ"] },
            { level: 2, name: "Cítrics", words: ["TARONJA", "LLIMONA", "LLIMA", "POMEL"] },
            { level: 3, name: "Conserves o pots del rebost", words: ["MELMELADA", "OLIVES", "TONYINA EN LLAUNA", "COGOMBRES"] },
            { level: 4, name: "___ de fruita", words: ["SUCRE", "COMPOTA", "PASTÍS", "BOL"] }
          ]
        },
        {
          id: "p35",
          title: "Partida #35 · Llengua i gramàtica",
          cats: [
            { level: 1, name: "Categories gramaticals", words: ["NOM", "ADJECTIU", "VERB", "ADVERBI"] },
            { level: 2, name: "Temps verbals en català", words: ["PRESENT", "IMPERFET", "FUTUR", "CONDICIONAL"] },
            { level: 3, name: "Articles o determinants", words: ["EL", "LA", "UN", "AQUEST"] },
            { level: 4, name: "Paraules amb dièresi", words: ["RAÏM", "CREÏLLA", "AIGÜES", "PINGÜÍ"] }
          ]
        },
        {
          id: "p36",
          title: "Partida #36 · Colors i llum",
          cats: [
            { level: 1, name: "Tons de blau", words: ["CEL", "MARÍ", "TURQUESA", "INDI"] },
            { level: 2, name: "Fonts de llum", words: ["LÀMPADA", "ESPELMA", "LLANTERNA", "REFLECTOR"] },
            { level: 3, name: "Propietats de la llum o el color", words: ["BRILLANTOR", "MATÍS", "TONALITAT", "REFLEX"] },
            { level: 4, name: "Veure-ho tot ___", words: ["NEGRE", "ROSA", "BLANC", "CLAR"] }
          ]
        },
        {
          id: "p37",
          title: "Partida #37 · Viatges i mapes",
          cats: [
            { level: 1, name: "Documents o objectes per viatjar", words: ["PASSAPORT", "BITLLET", "MALETA", "CARTERA"] },
            { level: 2, name: "Allotjaments", words: ["HOTEL", "HOSTAL", "CÀMPING", "APARTAMENT"] },
            { level: 3, name: "Països veïns o propers", words: ["FRANÇA", "ANDORRA", "ITÀLIA", "PORTUGAL"] },
            { level: 4, name: "___ de viatge", words: ["DIARI", "GUIA", "ITINERARI", "RECORD"] }
          ]
        },
        {
          id: "p38",
          title: "Partida #38 · Temps i calendari",
          cats: [
            { level: 1, name: "Unitats de temps", words: ["MINUT", "SEGON", "SETMANA", "DÈCADA"] },
            { level: 2, name: "Celebracions assenyalades", words: ["SANT JORDI", "LA MERCÈ", "CARNESTOLTES", "TOTS SANTS"] },
            { level: 3, name: "Parts del dia o la nit", words: ["ALBA", "CREPÚSCLE", "MITJANIT", "MATINADA"] },
            { level: 4, name: "Períodes del calendari", words: ["MES", "TRIMESTRE", "SEMESTRE", "ANY"] }
          ]
        },
        {
          id: "p39",
          title: "Partida #39 · Cuina mediterrània",
          cats: [
            { level: 1, name: "Arrossos i fideus", words: ["PAELLA", "ARRÒS NEGRE", "FIDEUÀ", "ARRÒS A BANDA"] },
            { level: 2, name: "Salses i acompanyaments", words: ["ALLIOLI", "ROMESCO", "PICADA", "SOFREGIT"] },
            { level: 3, name: "Herbes aromàtiques", words: ["ROMANÍ", "FARIGOLA", "ALFÀBREGA", "JULIVERT"] },
            { level: 4, name: "Maneres de cuinar", words: ["A LA BRASA", "A LA CASSOLA", "A LA PLANXA", "AL FORN"] }
          ]
        },
        {
          id: "p40",
          title: "Partida #40 · Fauna salvatge",
          cats: [
            { level: 1, name: "Grans felins", words: ["LLEÓ", "TIGRE", "LLEOPARD", "JAGUAR"] },
            { level: 2, name: "Animals de la sabana", words: ["ELEFANT", "GIRAFA", "ZEBRA", "RINOCERONT"] },
            { level: 3, name: "Ocells vinculats a l'aigua", words: ["ÀNEC", "OCA", "CIGONYA", "GAVINA"] },
            { level: 4, name: "Animals del bosc", words: ["GUINEU", "SENGLAR", "CÉRVOL", "ESQUIROL"] }
          ]
        },
        {
          id: "p41",
          title: "Partida #41 · Música i dansa",
          cats: [
            { level: 1, name: "Instruments de vent de fusta", words: ["FLAUTA", "OBOÈ", "CLARINET", "FAGOT"] },
            { level: 2, name: "Elements d'una partitura", words: ["PENTAGRAMA", "CLAU", "COMPÀS", "SILENCI"] },
            { level: 3, name: "Balls i ritmes populars", words: ["BOLERO", "VALS", "POLCA", "HAVANERA"] },
            { level: 4, name: "___ de música", words: ["ESCOLA", "SALA", "FESTIVAL", "BOTIGA"] }
          ]
        },
        {
          id: "p42",
          title: "Partida #42 · Tecnologia i oficina",
          cats: [
            { level: 1, name: "Perifèrics d'ordinador", words: ["TECLAT", "RATOLÍ", "MONITOR", "IMPRESSORA"] },
            { level: 2, name: "Elements d'una pàgina o document", words: ["TÍTOL", "PARÀGRAF", "ENLLAÇ", "PEU"] },
            { level: 3, name: "Accions digitals", words: ["DESCARREGAR", "COMPARTIR", "GUARDAR", "COPIAR"] },
            { level: 4, name: "___ de dades", words: ["BASE", "NÚVOL", "PAQUET", "FITXER"] }
          ]
        },
        {
          id: "p43",
          title: "Partida #43 · Comerç i diners",
          cats: [
            { level: 1, name: "Establiments de barri", words: ["FORN", "PEIXATERIA", "VERDULERIA", "FARMÀCIA"] },
            { level: 2, name: "Formes de pagament", words: ["EFECTIU", "TARGETA", "BIZUM", "TRANSFERÈNCIA"] },
            { level: 3, name: "Conceptes econòmics bàsics", words: ["PREU", "DESCOMPTE", "REBUT", "PRESSUPOST"] },
            { level: 4, name: "Fer ___", words: ["CAIXA", "COMPTES", "REBAIXES", "NEGOCI"] }
          ]
        },
        {
          id: "p44",
          title: "Partida #44 · Natura i paisatge",
          cats: [
            { level: 1, name: "Formacions rocoses o coves", words: ["COVA", "AVENC", "BALMA", "PEDRERA"] },
            { level: 2, name: "Cursos i masses d'aigua", words: ["RIU", "RIEROL", "LLAC", "ESTANY"] },
            { level: 3, name: "Arbres autòctons o habituals", words: ["ALZINA", "ROURE", "PI", "FAIG"] },
            { level: 4, name: "___ de muntanya", words: ["CIM", "CIMAL", "VESANT", "REFUGI"] }
          ]
        },
        {
          id: "p45",
          title: "Partida #45 · Esports d'equip i pista",
          cats: [
            { level: 1, name: "Esports amb pilota gran", words: ["FUTBOL", "BÀSQUET", "HANDBOL", "VOLEIBOL"] },
            { level: 2, name: "Posicions o rols d'equip", words: ["PORTER", "DEFENSA", "DAVANTER", "CAPITÀ"] },
            { level: 3, name: "Elements d'un partit", words: ["ÀRBITRE", "MARCADOR", "PRÒRROGA", "PENAL"] },
            { level: 4, name: "___ d'equip", words: ["ESPERIT", "TREBALL", "JOC", "UNIFORME"] }
          ]
        },
        {
          id: "p46",
          title: "Partida #46 · Vestir i complements",
          cats: [
            { level: 1, name: "Complements per al coll o cap", words: ["BUFANDA", "GORRA", "BARRET", "CORBATA"] },
            { level: 2, name: "Parts d'un vestit o pantaló", words: ["BUTXACA", "CINTURA", "VORA", "CREMALLERA"] },
            { level: 3, name: "Accessoris de moda", words: ["ULLERES", "RELLOTGE", "ANELL", "COLLAR"] },
            { level: 4, name: "Posar-se ___", words: ["BÉ", "SERIÓS", "A PUNT", "AL DIA"] }
          ]
        },
        {
          id: "p47",
          title: "Partida #47 · Arts i oficis creatius",
          cats: [
            { level: 1, name: "Tècniques pictòriques", words: ["OLI", "AQUAREL·LA", "TREMPS", "PASTEL"] },
            { level: 2, name: "Materials d'artista", words: ["PINZELL", "PALETA", "CAVALLET", "TELA"] },
            { level: 3, name: "Arts escèniques o visuals", words: ["DANSA", "CIRC", "FOTOGRAFIA", "ESCULTURA"] },
            { level: 4, name: "___ d'art", words: ["OBRA", "GALERIA", "MUSEU", "HISTÒRIA"] }
          ]
        },
        {
          id: "p48",
          title: "Partida #48 · Ment i emocions",
          cats: [
            { level: 1, name: "Emocions habituals", words: ["ALEGRIA", "TRISTESA", "POR", "SORPRESA"] },
            { level: 2, name: "Estats d'ànim o actituds", words: ["CALMA", "ENTUSIASME", "DUBTE", "PACIÈNCIA"] },
            { level: 3, name: "Processos mentals", words: ["MEMÒRIA", "ATENCIÓ", "IMAGINACIÓ", "RAÓ"] },
            { level: 4, name: "Perdre els ___", words: ["NERVIS", "ESTREPS", "SENTITS", "PAPERS"] }
          ]
        },
        {
          id: "p49",
          title: "Partida #49 · Cel, aire i clima",
          cats: [
            { level: 1, name: "Tipus de núvols", words: ["CÚMUL", "CIRRUS", "ESTRAT", "NIMBOSTRAT"] },
            { level: 2, name: "Vents del Mediterrani", words: ["TRAMUNTANA", "MESTRAL", "GREGAL", "LLEVANT"] },
            { level: 3, name: "Elements del cel", words: ["ESTRELLA", "SOL", "LLUNA", "ARC DE SANT MARTÍ"] },
            { level: 4, name: "Perdre's en els ___", words: ["NÚVOLS", "LLIMBS", "SOMNIS", "PENSAMENTS"] }
          ]
        },
        {
          id: "p50",
          title: "Partida #50 · Paraules i dobles sentits",
          cats: [
            { level: 1, name: "Tipus de clau", words: ["MESTRA", "ALLEN", "ANGLESA", "DE PAS"] },
            { level: 2, name: "Tipus de copa", words: ["DE VI", "DE XAMPANY", "D'ARBRE", "ESPORTIVA"] },
            { level: 3, name: "Tipus de banc", words: ["DE PLAÇA", "DE PEIX", "DE DADES", "FINANCER"] },
            { level: 4, name: "Tipus de ratolí", words: ["DE CAMP", "D'ORDINADOR", "DOMÈSTIC", "DE LABORATORI"] }
          ]
        },
        {
          id: "p51",
          title: "Partida #51 · Cuina dolça",
          cats: [
            { level: 1, name: "Postres catalanes", words: ["CREMA", "MEL I MATÓ", "BRAÇ DE GITANO", "PANELLETS"] },
            { level: 2, name: "Tipus de xocolata o cacau", words: ["NEGRA", "AMB LLET", "BLANCA", "EN POLS"] },
            { level: 3, name: "Estris de rebosteria", words: ["ESPÀTULA", "BATEDORA", "MOTLLE", "MÀNEGA"] },
            { level: 4, name: "Tipus de sucre", words: ["BLANC", "MORÈ", "DE LLUSTRE", "EN TERRONS"] }
          ]
        },
        {
          id: "p52",
          title: "Partida #52 · Transport i mobilitat",
          cats: [
            { level: 1, name: "Vehicles de dues rodes", words: ["BICICLETA", "MOTOCICLETA", "PATINET", "CICLOMOTOR"] },
            { level: 2, name: "Infraestructures viàries", words: ["CARRETERA", "AUTOPISTA", "TÚNEL", "VIADUCTE"] },
            { level: 3, name: "Senyals o elements de trànsit", words: ["SEMÀFOR", "PAS DE VIANANTS", "ROTONDA", "CARRIL BICI"] },
            { level: 4, name: "Agafar el ___", words: ["TREN", "VOL", "FIL", "RITME"] }
          ]
        },
        {
          id: "p53",
          title: "Partida #53 · Geografia mundial",
          cats: [
            { level: 1, name: "Continents", words: ["EUROPA", "ÀSIA", "ÀFRICA", "OCEANIA"] },
            { level: 2, name: "Illes grans o conegudes", words: ["MALLORCA", "SICÍLIA", "CRETA", "ISLÀNDIA"] },
            { level: 3, name: "Estrets o canals famosos", words: ["GIBRALTAR", "SUEZ", "PANAMÀ", "BÒSFOR"] },
            { level: 4, name: "___ del món", words: ["CAP", "VOLTA", "FI", "RÈCORD"] }
          ]
        },
        {
          id: "p54",
          title: "Partida #54 · Casa i habitacions",
          cats: [
            { level: 1, name: "Estances d'un habitatge", words: ["CUINA", "MENJADOR", "DORMITORI", "BANY"] },
            { level: 2, name: "Elements d'un bany", words: ["AIXETA", "MIRALL", "TOVALLOLA", "DUTXA"] },
            { level: 3, name: "Electrodomèstics comuns", words: ["NEVERA", "RENTADORA", "RENTAVAIXELLES", "MICROONES"] },
            { level: 4, name: "Fer ___", words: ["LLIT", "NETEJA", "SOPAR", "FESTA"] }
          ]
        },
        {
          id: "p55",
          title: "Partida #55 · Llenguatge col·loquial",
          cats: [
            { level: 1, name: "Paraules per dir «diners» col·loquialment", words: ["CALERS", "PASTA", "PELA", "MONEDES"] },
            { level: 2, name: "Maneres de dir «menjar»", words: ["ENDRAPAR", "CRUSPIR", "OMPLIR EL PAP", "FER UN MOS"] },
            { level: 3, name: "Expressions de sorpresa", words: ["QUÈ DIUS", "NO POT SER", "DE VERES", "NO M'HO CREC"] },
            { level: 4, name: "Expressions amb «joc»", words: ["DE NENS", "DE MANS", "DE PARAULES", "DE TAULA"] }
          ]
        },
        {
          id: "p56",
          title: "Partida #56 · Ciència i natura",
          cats: [
            { level: 1, name: "Estats de la matèria", words: ["SÒLID", "LÍQUID", "GASÓS", "PLASMA"] },
            { level: 2, name: "Parts d'una planta", words: ["ARREL", "TIJA", "FULLA", "FLOR"] },
            { level: 3, name: "Ciències naturals o exactes", words: ["BIOLOGIA", "GEOLOGIA", "QUÍMICA", "FÍSICA"] },
            { level: 4, name: "___ natural", words: ["PARC", "RECURS", "GAS", "PAISATGE"] }
          ]
        },
        {
          id: "p57",
          title: "Partida #57 · Cinema, ràdio i premsa",
          cats: [
            { level: 1, name: "Seccions d'un diari", words: ["OPINIÓ", "CULTURA", "ECONOMIA", "ESPORTS"] },
            { level: 2, name: "Elements de premsa escrita", words: ["TITULAR", "EDITORIAL", "CRÒNICA", "ENTREVISTA"] },
            { level: 3, name: "Paraules del món audiovisual", words: ["PLA", "MUNTATGE", "SO", "ESCENA"] },
            { level: 4, name: "En ___", words: ["DIRECTE", "VIU", "CONSTRUCCIÓ", "PROVES"] }
          ]
        },
        {
          id: "p58",
          title: "Partida #58 · Jardí i flors",
          cats: [
            { level: 1, name: "Arbusts o plantes de jardí", words: ["BOIX", "LLORER", "GINESTA", "HIBISC"] },
            { level: 2, name: "Eines de jardineria", words: ["PALA", "RASTRELL", "REGADORA", "PODADORA"] },
            { level: 3, name: "Fruits d'arbres o arbustos", words: ["MORA", "GERD", "NABIU", "FIGA"] },
            { level: 4, name: "Expressions amb «flor»", words: ["A FLOR DE PELL", "A FLOR DE LLAVI", "A FLOR D'AIGUA", "A FLOR DE TERRA"] }
          ]
        },
        {
          id: "p59",
          title: "Partida #59 · Oficis i serveis",
          cats: [
            { level: 1, name: "Professions del mar i port", words: ["PESCADOR", "MARINER", "CAPITÀ", "PRÀCTIC"] },
            { level: 2, name: "Serveis públics o urbans", words: ["BIBLIOTECA", "PISCINA", "MERCAT", "CORREUS"] },
            { level: 3, name: "Treballadors de l'espectacle", words: ["MÚSIC", "BALLARÍ", "PRESENTADOR", "IL·LUMINADOR"] },
            { level: 4, name: "___ de servei", words: ["ESTACIÓ", "FULL", "HORA", "COTXE"] }
          ]
        },
        {
          id: "p60",
          title: "Partida #60 · Nombres i matemàtiques",
          cats: [
            { level: 1, name: "Operacions aritmètiques", words: ["SUMA", "RESTA", "MULTIPLICACIÓ", "DIVISIÓ"] },
            { level: 2, name: "Figures geomètriques planes", words: ["QUADRAT", "TRIANGLE", "CERCLE", "PENTÀGON"] },
            { level: 3, name: "Nombres primers menors de 15", words: ["DOS", "TRES", "ONZE", "TRETZE"] },
            { level: 4, name: "Fer ___", words: ["CÀLCULS", "MITJANA", "NÚMEROS", "COMPTES"] }
          ]
        },
        {
          id: "p61",
          title: "Partida #61 · Animals i hàbitats",
          cats: [
            { level: 1, name: "Animals de granja", words: ["VACA", "PORC", "OVELLA", "CABRA"] },
            { level: 2, name: "Animals nocturns", words: ["MÚSSOL", "ÒLIBA", "TEIXÓ", "GRILL"] },
            { level: 3, name: "Coses que fan els gats", words: ["FILAR", "ESGARRAPAR", "SALTAR", "MIOLAR"] },
            { level: 4, name: "___ de gat", words: ["ULL", "PEU", "PÈL", "UNGLA"] }
          ]
        },
        {
          id: "p62",
          title: "Partida #62 · Focs i calor",
          cats: [
            { level: 1, name: "Combustibles o material per encendre", words: ["LLENYA", "CARBÓ", "BRASA", "ESTELLES"] },
            { level: 2, name: "Fenòmens tèrmics", words: ["CALOR", "FLAMA", "FUM", "CENDRA"] },
            { level: 3, name: "Eines o llocs del foc", words: ["LLAR DE FOC", "BARBACOA", "FOGUERA", "FORN"] },
            { level: 4, name: "Jugar amb ___", words: ["FOC", "FUSTA", "AIGUA", "LLUM"] }
          ]
        },
        {
          id: "p63",
          title: "Partida #63 · Roba de casa i tèxtil",
          cats: [
            { level: 1, name: "Roba de llit", words: ["LLENÇOL", "MANTA", "COIXÍ", "EDREDÓ"] },
            { level: 2, name: "Peces interiors", words: ["MITJÓ", "CALÇOTETS", "CALCES", "SAMARRETA"] },
            { level: 3, name: "Acabats o detalls de costura", words: ["VORAVIU", "BORDAT", "PUNT", "COSTURA"] },
            { level: 4, name: "Fibres tèxtils", words: ["LLANA", "COTÓ", "SEDA", "LLÍ"] }
          ]
        },
        {
          id: "p64",
          title: "Partida #64 · Catalunya i festa",
          cats: [
            { level: 1, name: "Figures festives", words: ["DRAC", "ÀLIGA", "MULASSA", "GIGANT"] },
            { level: 2, name: "Elements de festa major", words: ["PREGÓ", "REPIC", "CERCAVILA", "CASTELL DE FOCS"] },
            { level: 3, name: "Begudes de festa", words: ["CAVA", "VERMUT", "RATAFIA", "AIGUARDENT"] },
            { level: 4, name: "___ de festa", words: ["DIA", "AMBIENT", "CARRER", "ROBA"] }
          ]
        },
        {
          id: "p65",
          title: "Partida #65 · Temps, direccions i llocs",
          cats: [
            { level: 1, name: "Direccions o sentits", words: ["ESQUERRA", "DRETA", "ENDAVANT", "ENDARRERE"] },
            { level: 2, name: "Posicions relatives", words: ["DAMUNT", "DAVALL", "DINS", "FORA"] },
            { level: 3, name: "Moments propers", words: ["AVUI", "DEMÀ", "AHIR", "ARA"] },
            { level: 4, name: "A ___ (expressions de mesura, termini o distància)", words: ["LLARG", "CURT", "MÀ", "DISTÀNCIA"] }
          ]
        },
        {
          id: "p66",
          title: "Partida #66 · Elements del carrer",
          cats: [
            { level: 1, name: "Mobiliari urbà", words: ["FANAL", "PAPERERA", "BANC", "FONT"] },
            { level: 2, name: "Accessos d'un edifici o carrer", words: ["PORTAL", "VESTÍBUL", "PORXO", "PASSATGE"] },
            { level: 3, name: "Tipus de botigues o locals", words: ["LLIBRERIA", "FLORISTERIA", "PERFUMERIA", "JOIERIA"] },
            { level: 4, name: "Fer ___", words: ["CARRER", "BARRI", "CUA", "PAS"] }
          ]
        },
        {
          id: "p67",
          title: "Partida #67 · Cuina i sabors",
          cats: [
            { level: 1, name: "Sabors bàsics", words: ["DOLÇ", "SALAT", "ÀCID", "AMARG"] },
            { level: 2, name: "Condiments i espècies", words: ["PEBRE", "PEBRE ROIG", "COMÍ", "SAFRÀ"] },
            { level: 3, name: "Maneres de cuinar ous", words: ["FREGITS", "BULLITS", "REMENATS", "ESCALFATS"] },
            { level: 4, name: "Expressions amb «gust»", words: ["BON", "MAL", "DE", "MOLT DE"] }
          ]
        },
        {
          id: "p68",
          title: "Partida #68 · Jocs de paraules",
          cats: [
            { level: 1, name: "Paraules escrites amb «ix»", words: ["CAIXA", "PEIX", "BRUIXA", "FEIXA"] },
            { level: 2, name: "Paraules que indiquen força o intensitat", words: ["FORÇA", "POTÈNCIA", "VIGOR", "ENERGIA"] },
            { level: 3, name: "Arbres fruiters", words: ["FIGUERA", "PERERA", "POMERA", "CIRERER"] },
            { level: 4, name: "Canviant una lletra formen «MAR»", words: ["MAL", "MAS", "MAT", "BAR"] }
          ]
        },
        {
          id: "p69",
          title: "Partida #69 · Viatges i descobertes",
          cats: [
            { level: 1, name: "Mitjans de transport de llarga distància", words: ["TREN", "AVIÓ", "VAIXELL", "AUTOCAR"] },
            { level: 2, name: "Llocs d'arribada o sortida", words: ["ESTACIÓ", "AEROPORT", "PORT", "TERMINAL"] },
            { level: 3, name: "Elements d'orientació", words: ["GPS", "MAPA", "BRÚIXOLA", "ESTRELLA POLAR"] },
            { level: 4, name: "Fer ___", words: ["CAMÍ", "RUTA", "PARADA", "ESCALA"] }
          ]
        },
        {
          id: "p70",
          title: "Partida #70 · Cultura i oci",
          cats: [
            { level: 1, name: "Espais culturals", words: ["TEATRE", "AUDITORI", "SALA D'EXPOSICIONS", "MUSEU"] },
            { level: 2, name: "Activitats de cap de setmana", words: ["EXCURSIÓ", "CONCERT", "CINEMA", "MERCAT"] },
            { level: 3, name: "Tipus d'entrades o accessos", words: ["ABONAMENT", "PASSI", "ENTRADA", "INVITACIÓ"] },
            { level: 4, name: "___ d'estrena", words: ["NIT", "SESSIÓ", "DIA", "FUNCIÓ"] }
          ]
        },
        {
          id: "p71",
          title: "Partida #71 · Objectes quotidians",
          cats: [
            { level: 1, name: "Coses que es guarden a la butxaca", words: ["CLAUS", "MONEDER", "MÒBIL", "MOCADOR"] },
            { level: 2, name: "Objectes amb rodes", words: ["CARRETÓ", "MALETA", "COTXET", "CADIRA DE RODES"] },
            { level: 3, name: "Coses que es tanquen amb clau o pany", words: ["PORTA", "CALAIX", "ARMARI", "CAIXA FORTA"] },
            { level: 4, name: "___ de mà", words: ["BOSSETA", "RELLOTGE", "FRE", "EINA"] }
          ]
        },
        {
          id: "p72",
          title: "Partida #72 · Món vegetal",
          cats: [
            { level: 1, name: "Cereals", words: ["BLAT", "ORDI", "CIVADA", "SÈGOL"] },
            { level: 2, name: "Llegums", words: ["LLENTIES", "PÈSOLS", "FESOLS", "CIGRONS"] },
            { level: 3, name: "Plantes d'interior o balcó", words: ["FALGUERA", "CACTUS", "GERANI", "POTUS"] },
            { level: 4, name: "Hortalisses que creixen sota terra", words: ["PATATA", "PASTANAGA", "NAP", "RAVE"] }
          ]
        },
        {
          id: "p73",
          title: "Partida #73 · Esport i competició",
          cats: [
            { level: 1, name: "Proves d'atletisme", words: ["CURSA", "SALT DE LLARGADA", "LLANÇAMENT DE PES", "MARATÓ"] },
            { level: 2, name: "Esports aquàtics", words: ["NATACIÓ", "WATERPOLO", "REM", "SURF DE VELA"] },
            { level: 3, name: "Premis o reconeixements esportius", words: ["MEDALLA", "TROFEU", "COPA", "DIPLOMA"] },
            { level: 4, name: "Batre ___", words: ["UN RÈCORD", "UNA MARCA", "UN TEMPS", "UN RIVAL"] }
          ]
        },
        {
          id: "p74",
          title: "Partida #74 · Final de sèrie",
          cats: [
            { level: 1, name: "Paraules relacionades amb el foc i la llum", words: ["ESPURNA", "CENTELLA", "LLAMPEC", "RESPLENDOR"] },
            { level: 2, name: "Paraules del món del viatge i l'exploració", words: ["EXPEDICIÓ", "TRAVESSA", "EXPLORADOR", "FITA"] },
            { level: 3, name: "Paraules que es fan servir per mesurar o pesar", words: ["BÀSCULA", "BALANÇA", "TERMÒMETRE", "CRONÒMETRE"] },
            { level: 4, name: "___ final", words: ["PUNT", "ETAPA", "PARTIDA", "DECISIÓ"] }
          ]
        }
  ];
  let st={}, idx=0, rem=[], sel=[], solved=[], err=0, over=false, hist=[], emoHist=[], round=0;
  const toast=makeToast($("cxToast"));
  const migrateLegacyProgress=()=>{
    const old=JSON.parse(localStorage.getItem("connexions_ca_status_v2")||"{}");
    const legacy=JSON.parse(localStorage.getItem("connexions_ca_completed_v1")||"[]");
    if(Array.isArray(legacy)) legacy.forEach(id=>{ old[id]="completed"; });
    const recent=JSON.parse(localStorage.getItem("cx_ca_v2")||"{}");
    const migrated={...old};
    Object.entries(recent).forEach(([id,status])=>{
      const target=id==="p3"?"p4":id==="p4"?"p5":id;
      if(migrated[target]!=="completed") migrated[target]=status;
    });
    return migrated;
  };
  try{
    const saved=localStorage.getItem(KEY);
    if(saved!==null) st=JSON.parse(saved)||{};
    else {
      st=migrateLegacyProgress();
      localStorage.setItem(KEY,JSON.stringify(st));
    }
  }catch(error){ console.error("No s'ha pogut recuperar el progrés de Connexions.",error); $("cxStorageStatus").textContent="No s'ha pogut recuperar o desar el progrés en aquest navegador."; }

  const save=()=>saveProgress(KEY,st,"cxStorageStatus");
  const label=p=> (st[p.id]==="completed"?"✓ ":st[p.id]==="failed"?"✕ ":"· ")+p.title;
  const refreshSel=()=>{ Array.from($("cxSel").options).forEach((o,i)=>o.textContent=label(PUZZLES[i])); const b=$("cxBadge"),s=st[PUZZLES[idx].id]; b.className="badge"+(s==="completed"?" ok":s==="failed"?" err":""); b.textContent=s==="completed"?"FET":s==="failed"?"NO ENCERTAT":""; };
  $("cxSel").innerHTML=PUZZLES.map((p,i)=>`<option value="${i}">${label(p)}</option>`).join("");
  const load=i=>{
    ++round;
    idx=(i+PUZZLES.length)%PUZZLES.length; $("cxSel").value=idx;
    const p=PUZZLES[idx]; rem=shuf(p.cats.flatMap(c=>c.words)); sel=[]; solved=[]; err=0; over=false; hist=[]; emoHist=[];
    $("cxAct").style.display="flex"; $("cxEnd").style.display="none"; refreshSel(); render();
  };
  const tileMeasure=document.createElement("canvas").getContext("2d");
  const fitTiles=()=>{
    $("cxGrid").querySelectorAll(".cx-tile").forEach(tile=>{
      tile.style.fontSize="";
      const style=getComputedStyle(tile), size=parseFloat(style.fontSize);
      const available=tile.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      if(available<=0) return;
      tileMeasure.font=`${style.fontWeight} ${size}px ${style.fontFamily}`;
      const longest=Math.max(...tile.textContent.split(/\s+/).map(word=>tileMeasure.measureText(word).width));
      if(longest>available) tile.style.fontSize=`${size*available/longest}px`;
    });
  };
  new ResizeObserver(fitTiles).observe($("cxGrid"));
  const render=()=>{
    $("cxSolved").innerHTML=solved.map(c=>`<div class="cx-grp d${c.level}"><b>${c.name}</b><span>${c.words.join(", ")}</span></div>`).join("");
    $("cxGrid").innerHTML="";
    rem.forEach(w=>{
      const b=document.createElement("button"); b.className="cx-tile"+(sel.includes(w)?" sel":""); b.textContent=w; b.disabled=over;
      b.onclick=()=>{ if(over)return; const k=sel.indexOf(w); if(k>-1)sel.splice(k,1); else if(sel.length<4)sel.push(w); else return toast("Màxim 4 mots"); render(); };
      $("cxGrid").appendChild(b);
    });
    fitTiles();
    $("cxDots").innerHTML=Array.from({length:4},(_,k)=>`<span class="dot${k<err?" lost":""}"></span>`).join("");
    $("cxDesel").disabled=!sel.length||over; $("cxSub").disabled=sel.length!==4||over; $("cxShuf").disabled=over;
  };
  const finish=won=>{
    over=true; sel=[]; const p=PUZZLES[idx];
    if(!(st[p.id]==="completed"&&!won)){ st[p.id]=won?"completed":"failed"; save(); }
    if(!won){ solved.push(...p.cats.filter(c=>!solved.includes(c))); rem=[]; }
    refreshSel(); render(); $("cxAct").style.display="none"; $("cxEnd").style.display="flex";
    const showM=()=>openModal(won?"Molt bé!":"Sense intents", won?`${p.title} · ${err} errors`:`Solucions de ${p.title}`, emoHist.join("\n"),
      ()=>navigator.clipboard?.writeText(["Connexions CAT",p.title,...emoHist].join("\n")).then(()=>toast("Copiat!")), ()=>load(idx+1));
    const current=round; setTimeout(()=>{if(current===round)showM();},350); $("cxResBtn").onclick=showM;
  };
  $("cxSub").onclick=()=>{
    const g=[...sel], key=[...g].sort().join("|");
    if(hist.includes(key)) return toast("Ja provat"); hist.push(key);
    const p=PUZZLES[idx];
    emoHist.push(g.map(w=>EMO[p.cats.find(c=>c.words.includes(w)).level]).join(""));
    const m=p.cats.find(c=>!solved.includes(c)&&g.every(w=>c.words.includes(w)));
    if(m){ solved.push(m); rem=rem.filter(w=>!m.words.includes(w)); sel=[]; render(); if(solved.length===4)finish(true); else toast("Encert!"); }
    else { err++; $("cxGrid").classList.remove("shake"); void $("cxGrid").offsetWidth; $("cxGrid").classList.add("shake");
      const one=p.cats.some(c=>!solved.includes(c)&&g.filter(w=>c.words.includes(w)).length===3);
      if(err>=4){ const current=round; over=true; render(); setTimeout(()=>{if(current===round)finish(false);},500); }
      else { render(); toast(one?"A punt (3 de 4)!":"No és cap grup"); } }
  };
  $("cxShuf").onclick=()=>{ rem=shuf(rem); render(); };
  $("cxDesel").onclick=()=>{ sel=[]; render(); };
  $("cxSel").onchange=e=>load(+e.target.value);
  $("cxNextBtn").onclick=()=>load(idx+1);
  $("cxClear").onclick=()=>confirmProgressReset("Connexions",()=>{ st={}; const saved=save(); load(idx); toast(saved?"Progrés esborrat":"No s'ha pogut desar"); });
  const firstUnplayed=PUZZLES.findIndex(p=>st[p.id]!=="completed"&&st[p.id]!=="failed");
  load(firstUnplayed<0?0:firstUnplayed);
})();

/* ==================== 2. SET ==================== */
(() => {
  const COLS=["red","green","purple"], SHPS=["oval","diamond","squiggle"], NUMS=[1,2,3], SHDS=["solid","striped","open"];
  const HEX={red:"#d93025",green:"#188038",purple:"#6a3d9a"};
  const DAILY_KEY="set_ca_daily_v1", SAVED_KEY="set_ca_round_v1";
  let dailyRounds={}, dailyStorageReady=true, board=[], sets=[], found=[], keys=new Set(), sel=[], over=false, sec=0, iv=null, ord=0, boardDay=null;
  let elapsedMs=0, timerStartedAt=null;
  const isSet=(a,b,c)=>["color","shape","number","shading"].every(k=>(a[k]===b[k]&&b[k]===c[k])||(a[k]!==b[k]&&a[k]!==c[k]&&b[k]!==c[k]));
  const findSets=cards=>{
    const all=[];
    for(let i=0;i<10;i++)for(let j=i+1;j<11;j++)for(let k=j+1;k<12;k++)
      if(isSet(cards[i],cards[j],cards[k])) all.push([i,j,k]);
    return all;
  };
  const sortFound=found=>found.sort((a,b)=>(Math.min(...a.cards.map(c=>c.number))*10+a.cards.reduce((s,c)=>s+c.number,0))-(Math.min(...b.cards.map(c=>c.number))*10+b.cards.reduce((s,c)=>s+c.number,0))||a.ord-b.ord);
  const foundFromKeys=(board,keyList)=>sortFound(keyList.map((key,index)=>({cards:key.split("-").map(Number).map(i=>board[i]).sort((a,b)=>a.number-b.number),ord:index})));
  const validateRound=saved=>{
    const validCard=card=>card&&COLS.includes(card.color)&&SHPS.includes(card.shape)&&
      NUMS.includes(card.number)&&SHDS.includes(card.shading);
    if(!saved||saved.version!==1||!Array.isArray(saved.board)||saved.board.length!==12||
      !saved.board.every(validCard)||new Set(saved.board.map(card=>`${card.color}-${card.shape}-${card.number}-${card.shading}`)).size!==12||
      !Array.isArray(saved.keys)||!Array.isArray(saved.sel)||saved.sel.length>2||
      !saved.sel.every(index=>Number.isSafeInteger(index)&&index>=0&&index<12)||
      new Set(saved.sel).size!==saved.sel.length||!Number.isSafeInteger(saved.sec)||saved.sec<0||
      typeof saved.over!=="boolean") throw new Error("La partida del SET desada no és vàlida.");
    const all=findSets(saved.board), normalizedKeys=saved.keys.map(key=>{
      if(typeof key!=="string"||!/^([0-9]|1[01])-(?:[0-9]|1[01])-(?:[0-9]|1[01])$/.test(key)) return null;
      const indices=key.split("-").map(Number);
      if(new Set(indices).size!==3) return null;
      const normalized=indices.sort((a,b)=>a-b).join("-");
      return all.some(set=>set.join("-")===normalized)?normalized:null;
    });
    if(normalizedKeys.includes(null)||new Set(normalizedKeys).size!==normalizedKeys.length||
      (saved.over!==(normalizedKeys.length===all.length))) throw new Error("El progrés de la partida del SET no és vàlid.");
    return {...saved,keys:normalizedKeys,sets:all};
  };
  const readDailyRounds=()=>{
    const raw=localStorage.getItem(DAILY_KEY);
    if(raw===null) return {};
    const rounds=JSON.parse(raw);
    if(!rounds||typeof rounds!=="object"||Array.isArray(rounds)||
      !Object.entries(rounds).every(([date,saved])=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&validateRound(saved)))
      throw new Error("El progrés diari del SET no és vàlid.");
    return rounds;
  };
  try{ dailyRounds=readDailyRounds(); }
  catch(error){
    dailyStorageReady=false;
    console.error("No s'ha pogut recuperar el progrés diari del SET.",error);
    $("setStorageStatus").textContent=MSG.dailySetRecover;
  }
  const elapsedMilliseconds=()=>elapsedMs+(timerStartedAt===null?0:performance.now()-timerStartedAt);
  const elapsedSeconds=()=>Math.floor(elapsedMilliseconds()/1000);
  const roundState=()=>({version:1,board,keys:[...keys],sel,sec:elapsedSeconds(),over});
  const pauseTimer=(save=true)=>{
    if(timerStartedAt===null) return;
    elapsedMs=elapsedMilliseconds(); timerStartedAt=null;
    clearInterval(iv); iv=null; sec=Math.floor(elapsedMs/1000);
    $("setTime").textContent=formatTime(sec);
    if(save) saveCurrentRound();
  };
  const updateTimer=()=>{
    const current=elapsedSeconds();
    if(current===sec) return;
    sec=current; $("setTime").textContent=formatTime(sec); saveCurrentRound();
  };
  const syncTimer=()=>{
    if(over||activeGame!=="set"||document.hidden){ pauseTimer(); return; }
    if(timerStartedAt===null){ timerStartedAt=performance.now(); iv=setInterval(updateTimer,250); }
  };
  const saveRound=()=>{
    if(boardDay||board.length!==12) return true;
    return saveProgress(SAVED_KEY,roundState(),"setStorageStatus");
  };
  const saveDailyRound=()=>{
    if(!boardDay||board.length!==12) return true;
    if(!dailyStorageReady){
      $("setStorageStatus").textContent=MSG.dailySetRecover;
      return false;
    }
    dailyRounds[boardDay]=roundState();
    return saveProgress(DAILY_KEY,dailyRounds,"setStorageStatus");
  };
  const saveCurrentRound=()=>boardDay?saveDailyRound():saveRound();
  const readSavedRound=()=>{
    const raw=localStorage.getItem(SAVED_KEY);
    if(raw===null) return null;
    return validateRound(JSON.parse(raw));
  };
  const svg=(s,c,sh)=>{
    const col=HEX[c], fill=sh==="solid"?col:sh==="striped"?`url(#st-${c})`:"none";
    const d=s==="oval"?`<rect x="10" y="5" width="30" height="90" rx="15" fill="${fill}" stroke="${col}" stroke-width="5"/>`
      :s==="diamond"?`<polygon points="25,4 46,50 25,96 4,50" fill="${fill}" stroke="${col}" stroke-width="5"/>`
      :`<path d="M14,10 C38,5 45,25 32,48 C20,70 42,80 35,93 C25,100 5,85 16,60 C28,35 2,25 14,10Z" fill="${fill}" stroke="${col}" stroke-width="5"/>`;
    return `<svg viewBox="0 0 50 100">${d}</svg>`;
  };
  const cardsHtml=c=>Array.from({length:c.number},()=>svg(c.shape,c.color,c.shading)).join("");
  const render=()=>{
    const focused=document.activeElement?.closest("#setBoard .set-card")?.dataset.index;
    $("setBoard").innerHTML="";
    board.forEach((c,i)=>{
      const el=document.createElement("button"); el.type="button"; el.className="set-card"+(sel.includes(i)?" sel":""); el.innerHTML=cardsHtml(c);
      const colors={red:"vermell",green:"verd",purple:"lila"}, shapes={oval:"oval",diamond:"rombe",squiggle:"corba"}, shadings={solid:"ple",striped:"ratllat",open:"buit"};
      el.dataset.index=i; el.disabled=over;
      el.setAttribute("aria-label",`${c.number} ${c.number===1?"figura":"figures"}, ${shapes[c.shape]}, ${colors[c.color]}, ${shadings[c.shading]}`);
      el.setAttribute("aria-pressed",String(sel.includes(i)));
      if(!over) el.onclick=()=>{
        $("setBoard").querySelectorAll(".hint").forEach(x=>x.classList.remove("hint"));
        const p=sel.indexOf(i); if(p>-1)sel.splice(p,1); else if(sel.length<3)sel.push(i); render();
        if(sel.length===3){
          const [a,b,c]=sel, k=[...sel].sort((a,b)=>a-b).join("-");
          if(isSet(board[a],board[b],board[c])&&!keys.has(k)){
            keys.add(k); found.push({cards:[board[a],board[b],board[c]].sort((x,y)=>x.number-y.number),ord:ord++});
            sortFound(found);
            $("setMsg").textContent=`Set ${found.length} de ${sets.length} trobat!`;
            if(found.length>=sets.length){ over=true; pauseTimer(false); $("setMsg").textContent=`Completat en ${formatTime(sec)}!`; }
          } else $("setMsg").textContent=keys.has(k)?"Ja trobat":"No és un SET";
          sel=[]; saveCurrentRound();
          if(over&&boardDay) markDailySolved("set",boardDay);
          setTimeout(render,250);
        }else{
          saveCurrentRound();
        }
      };
      $("setBoard").appendChild(el);
    });
    if(focused!==undefined&&!over) $("setBoard").children[Number(focused)]?.focus();
    $("setFound").textContent=found.length; $("setGoal").textContent=sets.length;
    $("setList").innerHTML=found.length?found.map((f,i)=>`<div class="set-row"><b style="color:var(--ok);font-size:.8rem">#${i+1}</b>${f.cards.map(c=>`<div class="set-mini">${cardsHtml(c)}</div>`).join("")}</div>`).join("")
      :`<span style="color:var(--muted);font-size:.85rem">Cap encara.</span>`;
  };
  const init=(daily=false)=>{
    if(board.length) saveCurrentRound();
    pauseTimer(false);
    const deck=[]; COLS.forEach(c=>SHPS.forEach(s=>NUMS.forEach(n=>SHDS.forEach(sh=>deck.push({color:c,shape:s,number:n,shading:sh})))));
    const date=localDay();
    let seed=daySeed(date,0x534554);
    const random=()=>{ seed=(seed+0x6d2b79f5)>>>0; let x=seed; x=Math.imul(x^(x>>>15),x|1); x^=x+Math.imul(x^(x>>>7),x|61); return ((x^(x>>>14))>>>0)/4294967296; };
    const shuffle=cards=>{ const copy=[...cards]; for(let i=copy.length-1;i>0;i--){ const j=Math.floor(random()*(i+1)); [copy[i],copy[j]]=[copy[j],copy[i]]; } return copy; };
    let generated=false;
    for(let t=0;t<250;t++){ const smp=(daily?shuffle(deck):shuf(deck)).slice(0,12), all=findSets(smp);
      if(all.length>=6){ board=smp; sets=all; generated=true; break; }
    }
    if(!generated){ $("setMsg").textContent="No s'ha pogut generar un tauler nou. Torna-ho a provar."; syncTimer(); return; }
    boardDay=daily?date:null;
    const savedDaily=daily&&dailyRounds[date]?validateRound(dailyRounds[date]):null;
    if(savedDaily){
      board=savedDaily.board; sets=savedDaily.sets;
    }
    showGameMode("setMode",daily?"repte diari":"aleatòria",daily?date:"");
    $("setToday").disabled=daily; $("setSaved").disabled=!daily;
    refreshDailyStatus("set");
    found=[]; keys.clear(); sel=[]; over=false; ord=0; sec=0; elapsedMs=0;
    if(savedDaily){
      keys=new Set(savedDaily.keys); sel=[...savedDaily.sel]; over=savedDaily.over; sec=savedDaily.sec; ord=savedDaily.keys.length;
      found=foundFromKeys(board,savedDaily.keys);
    }
    elapsedMs=sec*1000;
    $("setTime").textContent=formatTime(sec);
    $("setMsg").textContent=over?`Completat en ${formatTime(sec)}!`:"Tria 3 cartes.";
    $("setStorageStatus").textContent=dailyStorageReady?"":MSG.dailySetRecover;
    render();
    if(daily) saveDailyRound();
    else saveRound();
    syncTimer();
  };
  const restoreSaved=()=>{
    try{
      const saved=readSavedRound();
      if(!saved){ $("setStorageStatus").textContent="No hi ha cap partida del SET guardada."; return; }
      pauseTimer(false);
      board=saved.board; sets=saved.sets; keys=new Set(saved.keys); sel=saved.sel;
      found=foundFromKeys(board,saved.keys);
      over=saved.over; sec=saved.sec; elapsedMs=sec*1000; ord=saved.keys.length; boardDay=null;
      showGameMode("setMode","habitual"); $("setToday").disabled=false; $("setSaved").disabled=true;
      refreshDailyStatus("set");
      $("setTime").textContent=formatTime(sec);
      $("setMsg").textContent=over?`Completat en ${formatTime(sec)}!`:"Tria 3 cartes.";
      $("setStorageStatus").textContent=""; render();
      syncTimer();
    }catch(error){
      console.error("No s'ha pogut recuperar la partida del SET.",error);
      $("setStorageStatus").textContent="No s'ha pogut recuperar la partida guardada del SET.";
    }
  };
  $("setClr").onclick=()=>{ sel=[]; render(); saveCurrentRound(); };
  $("setHint").onclick=()=>{ const r=sets.find(s=>!keys.has([...s].sort((a,b)=>a-b).join("-"))); if(r){ $("setBoard").children[r[0]].classList.add("hint"); $("setMsg").textContent="Pista en taronja."; } };
  $("setNew").onclick=()=>init(); $("setToday").onclick=()=>init(true); $("setSaved").onclick=restoreSaved;
  window.addEventListener("game-selection-changed",syncTimer);
  document.addEventListener("visibilitychange",syncTimer);
  window.addEventListener("pageshow",syncTimer);
  window.addEventListener("pagehide",()=>{ if(timerStartedAt===null) saveCurrentRound(); else pauseTimer(); });
  init(true);
  if(!(dailyRounds[localDay()]?.over||refreshDailyStatus("set"))) restoreSaved();
})();

/* ==================== 3. WORDLE ==================== */
(() => {
  const RAW=["ABANS","ABRIL","ACORD","ACTIU","ACTOR","AFANY","AIGUA","ALBA","ALTA","AMANT","AMARG","AMICS","AMPLA","ANAR","ANELL","ANGEL","ANIMA","ANYS","APART","APLEC","ARBRE","ARENA","ARMES","ARROS","ARTS","ASPRE","ATUR","AULA","AVALL","AVANT","AVUI","BAIXA","BALCO","BALLA","BALLS","BANDA","BANY","BARCA","BARRA","BARRI","BASE","BASTO","BATRE","BLANC","BLAU","BLAT","BLOC","BOIRA","BOIX","BOLET","BOLSA","BOMBA","BONES","BONS","BORD","BOTA","BOTO","BOU","BRANCA","BRASA","BRAC","BREU","BRISA","BROT","BRUT","BUFET","BULLA","BUSCA","CABAL","CABRA","CAIXA","CALA","CALMA","CALOR","CAMI","CAMP","CANCO","CANVI","CAPA","CARA","CARGOL","CARN","CARRO","CARTA","CASA","CASSA","CAUSA","CAVA","CEL","CENDRA","CENT","CERA","CERCA","CINC","CINTA","CIRC","CLAU","CLIMA","COBRE","COCA","COIXI","COLL","COLOM","COLOR","COMU","COPA","CORAL","CORBA","CORD","CORDA","CORN","CORRE","CORT","COSA","COSTA","CREAR","CREIX","CREMA","CRIDA","CRIM","CRISI","CRIST","CRIT","CRU","CUINA","CUIR","CUIT","CUNYA","CURA","CURS","CURT","DAMA","DANSA","DARD","DATA","DAU","DEBIL","DENT","DRET","DRAC","DUBTE","DUES","DUR","EBRE","EDAT","EINA","EIX","ENTRE","EQUIP","ERA","ERROR","ESCAC","ESPAI","ESTAT","ESTIL","ESTIU","ETAPA","EXIT","EXTRA","FALDA","FALLA","FALS","FAM","FAMA","FANG","FASE","FAUNA","FAVOR","FEBLE","FEINA","FELIC","FERM","FERRO","FESTA","FET","FEU","FIBRA","FIGA","FIL","FILA","FINA","FINS","FIRMA","FITXA","FLAC","FLAMA","FLANC","FLAUTA","FLOR","FLOTA","FOC","FONS","FONT","FORA","FORCA","FORMA","FORN","FORT","FRASE","FRE","FRED","FRESC","FRUIT","FUET","FUGA","FULL","FUM","FURIA","FUSTA","FUTUR","GALL","GAMBA","GANA","GAS","GATA","GAT","GAUDI","GEL","GENER","GENI","GENT","GERD","GEST","GIR","GLAC","GOL","GOMA","GORRA","GOT","GRAN","GRAU","GREC","GREU","GRILL","GRIS","GROC","GROS","GRUP","GUIX","GUST","HABIT","HEURA","HOLA","HOME","HONOR","HORA","HOTEL","HUMA","HUMOR","ILLA","INDEX","INFERN","IRIS","JARDI","JAZZ","JEURE","JOC","JOIA","JOVE","JUNTA","JUNTS","JUNY","JURAT","JUST","KILO","LLAC","LLAMP","LLANA","LLARG","LLAUNA","LLEI","LLENA","LLET","LLEU","LLIBRE","LLIGAR","LLIRIS","LLIS","LLIST","LLIT","LLOC","LLOP","LLUIR","LLUM","LLUNA","LLUNY","MACA","MADUR","MAIG","MALVA","MAMA","MANAT","MANCA","MANIA","MANO","MANT","MANTA","MAPA","MAR","MARCA","MARC","MAREA","MARES","MARGE","MARI","MARIT","MASSA","MAST","MAT","MATA","MATI","MATO","MATS","MEL","MELO","MENA","MENOR","MENOS","MENT","MENU","MENYS","MERC","MERO","MES","MESA","META","METGE","METRO","MEU","MIC","MICA","MIG","MIL","MILLA","MIM","MINA","MINER","MIR","MIRA","MIRAR","MISSA","MITA","MITJA","MIXT","MOBIL","MOBLE","MOC","MODA","MODEL","MODI","MODO","MOFA","MOIX","MOLA","MOLES","MOLI","MOLL","MOLT","MON","MONJA","MONO","MONS","MONT","MORA","MORIR","MORO","MORRO","MORT","MOS","MOSCA","MOTA","MOTEL","MOTIU","MOTO","MOTS","MOURE","MUDA","MUDAR","MUFA","MULA","MULES","MUR","MURS","MUSEU","MUT","MUTS"];
  const OLD_RAW=[
        "ABANS", "ABRIL", "ACORD", "ACTIU", "ACTOR", "AFANY", "AIGUA", "AIXEC", "ALBA", "ALBES",
        "ALCAR", "ALTA", "ALTES", "AMANT", "AMARG", "AMICS", "AMPLA", "AMPLES", "ANAR", "ANELL",
        "ANELLS", "ANGEL", "ANGELS", "ANIMA", "ANIMS", "ANYS", "APART", "APLEC", "APOST", "ARBRE",
        "ARBRES", "ARENA", "ARENES", "ARMES", "ARROS", "ARTS", "ASPRE", "ATUR", "AULA", "AULES",
        "AURES", "AVALL", "AVANT", "AVENT", "AVUI", "BAGA", "BAIXA", "BAIXES", "BALCO", "BALLA",
        "BALLS", "BANDA", "BANDES", "BANY", "BANYS", "BARCA", "BARRA", "BARRES", "BARRI", "BARRIS",
        "BASAR", "BASE", "BASES", "BASTO", "BATRE", "BLANC", "BLANCS", "BLAU", "BLAUS", "BLAT",
        "BLATS", "BLOC", "BLOCS", "BOIRA", "BOIRES", "BOIX", "BOLCA", "BOLET", "BOLETS", "BOLSA",
        "BOLSES", "BOMBA", "BOMBES", "BONES", "BONS", "BORD", "BORDS", "BOTA", "BOTES", "BOTO",
        "BOTONS", "BOU", "BOUS", "BRANCA", "BRASA", "BRASES", "BRAC", "BREU", "BRISA", "BRISES",
        "BROT", "BROTS", "BRUIX", "BRUT", "BRUTS", "BUFET", "BUIX", "BULLA", "BULLES", "BUSCA",
        "CABAL", "CABRA", "CABRES", "CAIXA", "CAIXES", "CALA", "CALES", "CALMA", "CALMES", "CALOR",
        "CALORS", "CALCAT", "CAMI", "CAMINS", "CAMP", "CAMPS", "CANCO", "CANVI", "CANVIS", "CAPA",
        "CAPES", "CARA", "CARES", "CARGOL", "CARN", "CARNS", "CARRO", "CARROS", "CARTA", "CARTES",
        "CASA", "CASES", "CASSA", "CASSES", "CAUSA", "CAUSES", "CAVA", "CAVES", "CEDIR", "CEL",
        "CELS", "CENDRA", "CENT", "CENTS", "CERA", "CERES", "CERCA", "CERCLE", "CIGRO", "CIM",
        "CIMS", "CINEMA", "CINC", "CINTA", "CINTES", "CIRC", "CIRCS", "CIRERA", "CLARA", "CLARES",
        "CLAU", "CLAUS", "CLIMA", "COBERT", "COBRE", "COBRIR", "COCA", "COQUES", "COIXI", "COLL",
        "COLLS", "COLOM", "COLOMS", "COLOR", "COLORS", "COLPE", "COLPS", "COLZE", "COLZES", "COMBAT",
        "COMERC", "COMPS", "COMPTES", "COMU", "COMUNS", "CONILL", "CONTAR", "CONTES", "CONTRA", "COPA",
        "COPES", "CORAL", "CORALS", "CORBA", "CORBES", "CORD", "CORDA", "CORDES", "CORN", "CORNS",
        "CORRE", "CORRER", "CORREU", "CORREUS", "CORT", "CORTS", "COSA", "COSES", "COST", "COSTA",
        "COSTES", "COSTUM", "COTO", "COTONS", "CREAR", "CREIX", "CREMA", "CREMES", "CRIDA", "CRIDES",
        "CRIM", "CRIMS", "CRISI", "CRIST", "CRIT", "CRITS", "CROSTA", "CRU", "CRUA", "CRUES",
        "CRUS", "CUBELL", "CUINA", "CUINES", "CUIR", "CUIT", "CUITA", "CUNYA", "CURA", "CURES",
        "CURS", "CURSA", "CURSES", "CURT", "CURTA", "CURTES", "CURTS", "DADES", "DAMA", "DAMES",
        "DANSA", "DANSES", "DARD", "DARDS", "DATA", "DATES", "DAU", "DAUS", "DAURA", "DEBIL",
        "DECADA", "DECIDIR", "DEFENSA", "DEIXAR", "DEMA", "DEMANAR", "DENT", "DENTS", "DRET", "DRETA",
        "DRETES", "DRETS", "DRAC", "DRACS", "DUBTE", "DUBTES", "DUES", "DUR", "DURA", "DURES",
        "DURS", "EBRE", "EDAT", "EDATS", "EINA", "EINES", "EIX", "EIXOS", "ELEGIR", "ENLLAC",
        "ENMIG", "ENTRA", "ENTRAR", "ENTRADA", "ENTRE", "ENVA", "ENVAS", "ENVIA", "ENVIAR", "EPOCA",
        "EQUIP", "EQUIPS", "ERA", "ERES", "ERIÇÓ", "ERROR", "ERRORS", "ESCAC", "ESCACS", "ESCALA",
        "ESCALES", "ESCENA", "ESCOLA", "ESCOLES", "ESCRIT", "ESCRITS", "ESCURA", "ESCURES", "ESPAI", "ESPAIS",
        "ESPELMA", "ESPERA", "ESPERAR", "ESPERIT", "ESPIGA", "ESPINA", "ESPORT", "ESPORTS", "ESPOSA", "ESPUMA",
        "ESTACIO", "ESTAT", "ESTATS", "ESTERIL", "ESTIL", "ESTILS", "ESTIMA", "ESTIMAR", "ESTIU", "ESTIUS",
        "ESTRANY", "ESTRI", "ESTRIS", "ESTUDI", "ESTUDIS", "ETAPA", "ETAPES", "ETICA", "EUROPA", "EVITAR",
        "EXACTA", "EXAMEN", "EXIT", "EXITS", "EXTRA", "FABRICA", "FACIL", "FACILS", "FALDA", "FALDES",
        "FALLA", "FALLES", "FALS", "FALSA", "FALSES", "FALSOS", "FAM", "FAMA", "FAMES", "FAMILIA",
        "FAMOS", "FANAL", "FANALS", "FANG", "FANGS", "FARINA", "FAROL", "FAROLS", "FASE", "FASES",
        "FATIGA", "FAUNA", "FAVOR", "FAVORS", "FEBLE", "FEBLES", "FEBRER", "FEINA", "FEINES", "FELIC",
        "FERIDA", "FERIDES", "FERM", "FERMA", "FERMES", "FERMS", "FERRO", "FERROS", "FESTA", "FESTES",
        "FET", "FETA", "FETES", "FETS", "FEU", "FIABLE", "FIBRA", "FIBRES", "FIDEL", "FIDELS",
        "FIGA", "FIGUES", "FIGURA", "FIL", "FILA", "FILES", "FILOS", "FILS", "FINA", "FINALS",
        "FINES", "FINS", "FIRMA", "FIRMES", "FISCAL", "FISICA", "FITXA", "FITXES", "FITXER", "FLAC",
        "FLACA", "FLAQUES", "FLACS", "FLAMA", "FLAMES", "FLANC", "FLANCS", "FLAUTA", "FLECA", "FLEQUES",
        "FLETXA", "FLOR", "FLORS", "FLOTA", "FLOTES", "FLUID", "FLUX", "FOC", "FOCS", "FOGUERA",
        "FOIA", "FOIES", "FOLIA", "FOLIS", "FOLL", "FOLLA", "FOLLES", "FOLLS", "FONS", "FONT",
        "FONTS", "FORA", "FORAT", "FORATS", "FORCA", "FORCES", "FORMA", "FORMES", "FORN", "FORNS",
        "FORT", "FORTA", "FORTES", "FORTS", "FOSCA", "FOSQUES", "FOSSA", "FOSSES", "FOTO", "FOTOS",
        "FRAGIL", "FRANCA", "FRANJA", "FRASE", "FRASES", "FRE", "FRED", "FREDA", "FREDES", "FREDS",
        "FRENAR", "FRESC", "FRESCA", "FRESCS", "FRUIT", "FRUITA", "FRUITES", "FRUITS", "FUET", "FUETS",
        "FUGA", "FUGES", "FUGIR", "FULL", "FULLA", "FULLES", "FULLS", "FUM", "FUMS", "FUNCIO",
        "FURIA", "FURIES", "FUSTA", "FUSTES", "FUTUR", "FUTURS", "GAFAR", "GAFA", "GAFES", "GALL",
        "GALLS", "GAMBA", "GAMBES", "GANA", "GANES", "GANIVET", "GARBA", "GARBES", "GARDA", "GUARDES",
        "GAS", "GASOS", "GASTAR", "GATA", "GATES", "GAT", "GATS", "GAUDI", "GAVINA", "GEL",
        "GELADA", "GELAR", "GELS", "GEMEC", "GEMECS", "GENER", "GENERE", "GENI", "GENIS", "GENOLL",
        "GENT", "GENTS", "GERD", "GERDS", "GERMA", "GERMANS", "GEST", "GESTOS", "GIGANT", "GIR",
        "GIRA", "GIRAR", "GIRS", "GLAC", "GLACOS", "GLOBUS", "GLORIA", "GOL", "GOLS", "GOMA",
        "GOMES", "GORRA", "GORRES", "GOT", "GOTA", "GOTES", "GOTS", "GOVERN", "GRACIA", "GRACIES",
        "GRAN", "GRANA", "GRANER", "GRANS", "GRANOTA", "GRAU", "GRAUS", "GREC", "GRECA", "GRECS",
        "GREGAL", "GREIX", "GREU", "GREUS", "GRILL", "GRILLS", "GRIS", "GRISA", "GRISES", "GRISOS",
        "GROC", "GROGA", "GROCS", "GROS", "GROSSA", "GROSSES", "GROSSOS", "GRUP", "GRUPS", "GUANYAR",
        "GUARDA", "GUARDAR", "GUERRA", "GUERRES", "GUIA", "GUIES", "GUIAR", "GUIO", "GUIONS", "GUIX",
        "GUIXOS", "GUST", "GUSTOS", "HABITAT", "HABITUS", "HABIT", "HABITS", "HEURA", "HEROI", "HEROIS",
        "HISTORIA", "HIVERN", "HIVERNS", "HOLA", "HOME", "HOMES", "HONOR", "HONORS", "HORA", "HORARI",
        "HORES", "HORITZO", "HOSTAL", "HOSTALS", "HOTEL", "HOTELS", "HUMA", "HUMANA", "HUMANES", "HUMANS",
        "HUMOR", "HUMORS", "IBERIC", "IDENTIC", "IDIOMA", "IDIOMES", "IGUAL", "IGUALS", "ILLUSIO", "ILLA",
        "ILLES", "IMATGE", "IMATGES", "IMPERI", "IMPERIS", "IMPORT", "IMPULS", "INCENDI", "INCLUS", "INDEX",
        "INDICI", "INFERN", "INFERNS", "INFORME", "INICIAL", "INICIAR", "INSECTE", "INSTANT", "INSTITUT", "INSULT",
        "INTENS", "INTENT", "INTENTS", "INTERES", "INTERIOR", "INTERN", "INTERNS", "INTERVAL", "INTIM", "INVENT",
        "INVENTS", "INVERS", "INVITAR", "IRIS", "IRONIA", "IRONIC", "ISLES", "ISLANDIA", "ITALIA", "JAGUAR",
        "JARDI", "JARDINS", "JAZZ", "JEURE", "JOC", "JOCS", "JOIA", "JOIES", "JOIERIA", "JORNADA",
        "JORNAL", "JOVE", "JOVES", "JOVENT", "JUDICI", "JUGADA", "JUGAR", "JUGADOR", "JULIOL", "JUNTA",
        "JUNTES", "JUNTS", "JUNY", "JURAT", "JURATS", "JUST", "JUSTA", "JUSTES", "JUSTICIA", "JUSTOS",
        "KILO", "KILOS", "LABOR", "LABORS", "LLAC", "LLACS", "LLADRE", "LLADRES", "LLAGA", "LLAGUES",
        "LLAMPEC", "LLAMP", "LLAMPS", "LLANA", "LLANES", "LLANCA", "LLANCAR", "LLARD", "LLARDA", "LLARG",
        "LLARGA", "LLARGS", "LLATI", "LLAUNA", "LLAUNES", "LLEGAT", "LLEGIR", "LLEI", "LLEIS", "LLENA",
        "LLENES", "LLENGA", "LLENGUA", "LLENGUES", "LLENT", "LLEO", "LLEONS", "LLEOPARD", "LLESCA", "LLET",
        "LLETS", "LLETRA", "LLETRES", "LLEU", "LLEUGER", "LLEUS", "LLEVAT", "LLEVATS", "LLIBRE", "LLIBRES",
        "LLIBRERIA", "LLICO", "LLICONS", "LLIGAR", "LLIMONA", "LLIMPI", "LLINCA", "LLIR", "LLIRIS", "LLIS",
        "LLISA", "LLISES", "LLISOS", "LLIST", "LLISTA", "LLISTES", "LLIT", "LLITS", "LLIURA", "LLIURES",
        "LLIURAR", "LLOBARRO", "LLOC", "LLOCS", "LLOP", "LLOPS", "LLORER", "LLORERS", "LLOTJA", "LLOTGES",
        "LLUC", "LLUCOS", "LLUENT", "LLUIR", "LLUITA", "LLUITES", "LLUITAR", "LLUM", "LLUMS", "LLUNA",
        "LLUNES", "LLUNY", "LLUNYA", "LLUSTRE", "MACABEU", "MACA", "MAQUES", "MACS", "MADUR", "MADURA",
        "MADURES", "MADURS", "MAGATZEM", "MAGIA", "MAGIC", "MAGICA", "MAGICS", "MAGNIFIC", "MAIG", "MAIGS",
        "MALLORCA", "MALTA", "MALALT", "MALALTA", "MALAMENT", "MALDAT", "MALDES", "MALEFIC", "MALESTAR", "MALETA",
        "MALETES", "MALGRAT", "MALLS", "MALTA", "MALVA", "MALVES", "MAMA", "MAMIFER", "MANAT", "MANATS",
        "MANCA", "MANCAR", "MANDAT", "MANDATS", "MANEGA", "MANEJAR", "MANERA", "MANERES", "MANIA", "MANO",
        "MANOS", "MANSA", "MANSES", "MANSO", "MANSOS", "MANT", "MANTA", "MANTES", "MANTEGA", "MANTO",
        "MANTS", "MANUAL", "MANUALS", "MAPA", "MAPES", "MAQUETA", "MAQUINA", "MAR", "MARATO", "MARCA",
        "MARCAR", "MARQUES", "MARCAT", "MARC", "MARCS", "MAREA", "MAREES", "MARES", "MARGE", "MARGES",
        "MARI", "MARINA", "MARINES", "MARINER", "MARINS", "MARISCA", "MARISCOS", "MARIT", "MARITS", "MARME",
        "MARQUES", "MARQUES", "MARRO", "MARRONS", "MARTILL", "MARTIR", "MARXA", "MARXAR", "MARXES", "MASCA",
        "MASQUES", "MASCLE", "MASCLES", "MASIA", "MASIES", "MASSA", "MASSES", "MASSIS", "MASSIU", "MAST",
        "MASTS", "MASTER", "MAT", "MATA", "MATAR", "MATES", "MATERIA", "MATERIES", "MATI", "MATINS",
        "MATINAL", "MATIS", "MATO", "MATONS", "MATRICULA", "MATRO", "MATRONS", "MATS", "MAXIM", "MAXIMA",
        "MAXIMES", "MAXIMS", "MECANICA", "MEDALLA", "MEDALLES", "MEDIC", "MEDICA", "MEDICS", "MEDIDA", "MEDIDES",
        "MEDIR", "MEDITERR", "MEITAT", "MEITATS", "MEL", "MELS", "MELIC", "MELICS", "MELO", "MELONS",
        "MEMBRA", "MEMBRES", "MEMORIA", "MEMORIES", "MENA", "MENAR", "MENES", "MENJA", "MENJAR", "MENJARS",
        "MENJADOR", "MENOR", "MENORS", "MENOS", "MENT", "MENTAL", "MENTALS", "MENTIDA", "MENTIR", "MENTITS",
        "MENTS", "MENU", "MENUS", "MENUT", "MENUTA", "MENUTES", "MENUTS", "MENYS", "MERCANT", "MERCAT",
        "MERCATS", "MERCE", "MERCURI", "MEREIX", "MERIT", "MERITS", "MERO", "MEROS", "MES", "MESA",
        "MESES", "MESCLA", "MESCLAR", "MESCLES", "MESOS", "MESURA", "MESURES", "MESURAR", "MET", "META",
        "METALL", "METALLS", "METGE", "METGES", "METODE", "METODES", "METRE", "METRES", "METRIC", "METRO",
        "METROS", "METXA", "METXES", "MEU", "MEVA", "MEVES", "MEUS", "MIC", "MICA", "MIQUES",
        "MICS", "MICRO", "MICROS", "MIG", "MIGDIA", "MIGS", "MIGRACIO", "MIL", "MILA", "MILENNI",
        "MILERS", "MILITAR", "MILITARS", "MILLA", "MILLES", "MILLIO", "MILLIONS", "MILLOR", "MILLORA", "MILLORAR",
        "MILLORES", "MILLORS", "MILS", "MIM", "MIMA", "MIMAR", "MIMS", "MINA", "MINAR", "MINES",
        "MINER", "MINERS", "MINERAL", "MINERALS", "MINIM", "MINIMA", "MINIMES", "MINIMS", "MINISTRE", "MINISTRES",
        "MINOR", "MINORIA", "MINORS", "MINUT", "MINUTS", "MIOL", "MIOLS", "MIOLAR", "MIRA", "MIRADA",
        "MIRADES", "MIRALL", "MIRALLS", "MIRAR", "MIRAT", "MISERIA", "MISERIES", "MISSA", "MISSES", "MISSATGE",
        "MISSIO", "MISSIONS", "MISTERI", "MISTERIS", "MISTIC", "MISTICA", "MISTICS", "MISTURA", "MISTURES", "MITA",
        "MITES", "MITJA", "MITJANA", "MITJANES", "MITJANS", "MITJO", "MITJONS", "MITJA", "MITJES", "MITRA",
        "MITRES", "MIXT", "MIXTA", "MIXTES", "MIXTS", "MOBIL", "MOBILS", "MOBLE", "MOBLES", "MOC",
        "MOCADOR", "MOCADORS", "MOCAR", "MOCS", "MODA", "MODES", "MODEL", "MODELS", "MODERN", "MODERNA",
        "MODERNES", "MODERNS", "MODEST", "MODESTA", "MODESTES", "MODESTOS", "MODI", "MODO", "MODOS", "MODUL",
        "MODULS", "MOFA", "MOFAR", "MOFES", "MOIX", "MOIXA", "MOIXES", "MOIXERNO", "MOIXOS", "MOL",
        "MOLA", "MOLARS", "MOLDE", "MOLDES", "MOLDIR", "MOLES", "MOLI", "MOLINS", "MOLL", "MOLLA",
        "MOLLES", "MOLLS", "MOLT", "MOLTA", "MOLTES", "MOLTS", "MOMENT", "MOMENTS", "MON", "MONARCA",
        "MONEDA", "MONEDES", "MONEDER", "MONEDERS", "MONESTIR", "MONGE", "MONGES", "MONJA", "MONJES", "MONJO",
        "MONJOS", "MONO", "MONOS", "MONOPOLI", "MONSTRE", "MONSTRES", "MONT", "MONTA", "MONTANYA", "MONTAR",
        "MONTAT", "MONTS", "MONUMENT", "MORA", "MORAR", "MORAT", "MORATS", "MORDRE", "MORENA", "MORENES",
        "MORENO", "MORENOS", "MORES", "MORIR", "MORIT", "MORO", "MOROS", "MORRO", "MORROS", "MORT",
        "MORTA", "MORTAL", "MORTALS", "MORTES", "MORTS", "MORTER", "MORTERS", "MOS", "MOSCA", "MOSCAR",
        "MOSQUES", "MOSSOS", "MOSTRA", "MOSTRAR", "MOSTRES", "MOTA", "MOTES", "MOTEL", "MOTELS", "MOTIU",
        "MOTIUS", "MOTIVAR", "MOTIVAT", "MOTO", "MOTORS", "MOTS", "MOTXILLA", "MOURE", "MOVENT", "MOVER",
        "MOVIMENT", "MUDA", "MUDAR", "MUDAT", "MUDES", "MUDESA", "MUFA", "MUFES", "MUGIR", "MUGIT",
        "MUGITS", "MULA", "MULASSA", "MULES", "MULLA", "MULLAR", "MULLAT", "MULLATS", "MULTA", "MULTAR",
        "MULTES", "MULTITUD", "MUNDIAL", "MUNDIALS", "MUNICIPI", "MUNTA", "MUNTANYA", "MUNTAR", "MUNTAT", "MUNTES",
        "MUNTS", "MUR", "MURALLA", "MURAT", "MURES", "MURMURI", "MURS", "MUSCUL", "MUSCULS", "MUSEU",
        "MUSEUS", "MUSIC", "MUSICA", "MUSICAL", "MUSICALS", "MUSIQUES", "MUSICS", "MUT", "MUTA", "MUTACIO",
        "MUTAR", "MUTAT", "MUTES", "MUTS", "MUTU", "MUTUA", "MUTUES", "MUTUS"
  ];
  const EXTRA_DICTIONARY=[
        "FEBRE", "FONS", "FORCA", "ULL", "ULLS", "PEU", "PEUS", "MA", "MANS", "CAP", "CAPS",
        "COR", "CORS", "NAS", "NASSOS", "DIT", "DITS", "CAMA", "CAMES", "BRAC", "BRACOS", "ULLERA",
        "PA", "PANS", "VI", "VINS", "OLI", "OLIS", "SAL", "SALS", "OU", "OUS", "LLET", "CARN",
        "PEIX", "PEIXOS", "ARROS", "PASTA", "SOU", "SOUS", "RENDA", "RENDES", "PREU", "PREUS",
        "BANCA", "BANQUES", "CAIXA", "TAULA", "TAULES", "LLIT", "LLITS", "PORTA", "PORTES", "MUR",
        "PARET", "PARETS", "SOSTRE", "SOSTRES", "TERRA", "TERRES", "CEL", "MAR", "RIU", "RIUS",
        "BOSC", "BOSCOS", "PRAT", "PRATS", "SERRA", "SERRES", "VALL", "VALLS", "PLA", "PLANS",
        "ILLA", "COSTA", "PLATJA", "PLATGES", "CARRER", "PLACA", "PLACES", "PONT", "PONTS", "TORRE",
        "TORRES", "CASTELL", "ESGLESIA", "MERCAT", "BOTIGA", "HOTEL", "BAR", "BARS", "TREN", "TRENS",
        "COTXE", "COTXES", "MOTO", "MOTOS", "BUS", "BUSOS", "BARCA", "BARQUES", "AVIO", "AVIONS",
        "LLIBRE", "FULL", "FULLS", "LLETRA", "PARAULA", "FRASE", "TEXT", "TEXTOS", "DIARI", "REVISTA",
        "MAPA", "MAPES", "REBOT", "REBOTS", "PILOTA", "PILOTES", "GOL", "GOLS", "PARTIT", "PARTITS",
        "EQUIP", "JOC", "JOCS", "FITXA", "DAU", "DAUS", "CARTA", "CARTES", "SORT", "SORTES",
        "DIA", "DIES", "NIT", "NITS", "MATI", "VESPRE", "SETMANA", "MES", "MESOS", "ANY", "ANYS",
        "HORA", "HORES", "MINUT", "MINUTS", "SEGON", "SEGONS", "AVUI", "DEMA", "AHIR", "ARA",
        "SEMPRE", "MAI", "MOLT", "POC", "POCS", "BÉ", "MAL", "SI", "NO", "PERO", "PERQUE",
        "AMB", "PER", "PERA", "DE", "DEL", "DELS", "AL", "ALS", "EN", "FINS", "CONTRA",
        "SOBRE", "SOTA", "DINS", "FORA", "DAVANT", "DARRERE", "PROPER", "LLUNY", "AQUI", "ALLA",
        "ALT", "ALTS", "BAIX", "BAIXOS", "LLARG", "CURT", "GRAN", "PETIT", "PETITS", "NOU", "NOUS",
        "VELL", "VELLS", "JOVE", "BO", "DOLENT", "FALS", "CERT", "CERTS", "CLAU", "FORT", "DEBIL",
        "DUR", "TOU", "TOUS", "FRED", "CALENT", "SEC", "SECS", "MULLAT", "BRUT", "NET", "NETS",
        "PLE", "PLENS", "BUIT", "BUITS", "OBERT", "OBERTS", "TANCAT", "TANCATS", "SOL", "SOLS",
        "SOLA", "SOLES", "ALTRE", "ALTRES", "MATEIX", "MATEIXA", "TOT", "TOTS", "TOTA", "TOTES",
        "CADA", "ALGUN", "ALGUNS", "CAP", "NINGU", "RES", "ALGO", "QUI", "QUE", "QUAN", "ON",
        "COM", "QUANT", "QUINA", "QUINES", "QUIN", "QUINS", "AQUEST", "AQUESTA", "AQUESTS", "AQUESTES",
        "AQUEL", "AQUELLA", "AQUELLS", "AQUELLES", "MEU", "TEU", "SEU", "NOSTRE", "VOSTRE", "SEUS"
  ];
  const makeWords=raw=>Array.from(new Set(raw.map(w=>norm(w).toUpperCase()).filter(w=>w.length===5)));
  const invalidWords=new Set(["AQUEL","AVENT","COMPS","ENMIG","GAFAR","LLENA","MANOS","MANSO","MANTO","MEDIR","MENOS","MODOS","MOLDE","MONGE","MORIT","MOVER","BOLSA","CUNYA","LLENT","MARME","MONTA"]);
  const cedillaWords=["FELIÇ","CAPAÇ","AVANÇ","AUDAÇ","AVENÇ","VELOÇ","ATROÇ","FEROÇ","FUGAÇ","LLENÇ","VORAÇ","VIVAÇ","TENAÇ","SAGAÇ","XORIÇ","VERAÇ","SOLAÇ","PEDAÇ","RAPAÇ","ARBOÇ","ALERÇ","BRAÇA","CALÇA","CALÇÓ","CANÇÓ","CAÇAR","CAÇAT","DANÇA","DOLÇA","FORÇA","LLIÇÓ","MAÇOS","PINÇA","PLAÇA","PUNÇÓ","ALÇAR","ALÇAT","ERIÇÓ"];
  const wordleNorm=s=>s.normalize("NFC").toUpperCase().replace(/Ç/g,"\uE000").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\uE000/g,"Ç");
  const displayWords=new Map(cedillaWords.map(w=>[norm(w).toUpperCase(),w]));
  const WORDS=makeWords([...RAW,...OLD_RAW,...cedillaWords]).filter(w=>!invalidWords.has(w));
  let shuffleSeed=0x6a09e667;
  for(let i=WORDS.length-1;i>0;i--){
    shuffleSeed=(Math.imul(shuffleSeed,1664525)+1013904223)>>>0;
    const j=Math.floor(shuffleSeed/0x100000000*(i+1));
    [WORDS[i],WORDS[j]]=[WORDS[j],WORDS[i]];
  }
  const dict=new Set([...WORDS,...cedillaWords,...EXTRA_DICTIONARY].map(wordleNorm).filter(w=>w.length===5&&!invalidWords.has(norm(w).toUpperCase()))), DAILY_KEY="wd_ca_daily_v1", SAVED_KEY="wd_ca_round_v1", ROWS=[["Q","W","E","R","T","Y","U","I","O","P"],["A","S","D","F","G","H","J","K","L","Ç"],["ENVIAR","Z","X","C","V","B","N","M","ESBORRA"]];
  let dailyGames={}, storageReady=true, day="", secret="", secretDisplay="", roundMode="daily", guesses=[], cur="", over=false, won=false, busy=false, emos=[], round=0;
  const toast=makeToast($("wdToast"));
  try{
    const saved=localStorage.getItem(DAILY_KEY);
    if(saved!==null){
      const data=JSON.parse(saved);
      if(!data||typeof data!=="object"||Array.isArray(data)||!Object.entries(data).every(([date,game])=>
        /^\d{4}-\d{2}-\d{2}$/.test(date)&&game&&typeof game.word==="string"&&/^[A-ZÇ]{5}$/.test(game.word)&&
        Array.isArray(game.guesses)&&game.guesses.length<=6&&game.guesses.every(w=>typeof w==="string"&&/^[A-ZÇ]{5}$/.test(w))&&
        !game.guesses.slice(0,-1).some(w=>w===game.word))){
        throw new Error("Les dades del repte diari no són vàlides.");
      }
      dailyGames=data;
    }
  }catch(error){ storageReady=false; console.error("No s'ha pogut recuperar el progrés de Parauleta.",error); $("wdStorageStatus").textContent="No s'ha pogut recuperar el progrés diari; els canvis no es desaran."; }
  const saveDaily=(date=day)=>{
    const saved=storageReady&&saveProgress(DAILY_KEY,dailyGames,"wdStorageStatus");
    const game=dailyGames[date];
    if(game) dailySaveOutcome("wordle",date,game.guesses.includes(game.word),saved);
    return saved;
  };
  const saveSaved=()=>saveProgress(SAVED_KEY,{
    version:1,word:secretDisplay,guesses:guesses.map(guess=>guess.w),over,won
  },"wdStorageStatus");
  const readSaved=()=>{
    const value=localStorage.getItem(SAVED_KEY);
    if(value===null) return null;
    const saved=JSON.parse(value);
    const validWord=word=>typeof word==="string"&&Array.from(word).length===5&&/^[A-ZÇ]{5}$/.test(wordleNorm(word));
    if(!saved||saved.version!==1||!validWord(saved.word)||!Array.isArray(saved.guesses)||
      saved.guesses.length>6||!saved.guesses.every(word=>typeof word==="string"&&/^[A-ZÇ]{5}$/.test(word))||
      typeof saved.over!=="boolean"||typeof saved.won!=="boolean") throw new Error("La partida guardada no és vàlida.");
    const guessed=saved.guesses.some(word=>wordleNorm(word)===wordleNorm(saved.word));
    if(saved.won!==guessed||saved.over!==(guessed||saved.guesses.length===6))
      throw new Error("El resultat de la partida guardada no és vàlid.");
    return saved;
  };
  $("wdSub").textContent=`5 lletres · 6 intents · ${WORDS.length} mots · sense accents ni dièresi`;
  const refreshBadge=()=>{ const b=$("wdBadge"), failed=roundMode==="daily"&&over&&!won; b.className="badge"+(failed?" err":""); b.textContent=failed?"NO ENCERTAT":""; };
  $("wdKb").innerHTML=ROWS.map(r=>`<div class="kb-r">${r.map(k=>`<button class="key${k.length>1?" wide":""}" data-k="${k}">${k==="ESBORRA"?"⌫":k}</button>`).join("")}</div>`).join("");
  $("wdKb").querySelectorAll(".key").forEach(b=>b.onclick=()=>onKey(b.dataset.k));
  const emoji=ev=>ev.map(s=>s==="correct"?"🟩":s==="present"?"🟨":"⬜").join("");
  const shakeBoard=()=>{ $("wdBoard").classList.add("shake"); setTimeout(()=>$("wdBoard").classList.remove("shake"),350); };
  const evalG=(g,t)=>{ const res=Array(5).fill("absent"), tc=t.split(""), gc=g.split("");
    for(let i=0;i<5;i++)if(gc[i]===tc[i]){res[i]="correct";tc[i]=gc[i]=null;}
    for(let i=0;i<5;i++)if(gc[i]){const p=tc.indexOf(gc[i]);if(p>-1){res[i]="present";tc[p]=null;}} return res; };
  const render=()=>{
    $("wdBoard").innerHTML="";
    for(let r=0;r<6;r++){
      const sub=r<guesses.length, w=sub?guesses[r].w:(r===guesses.length?cur:""), ev=sub?guesses[r].ev:null;
      const row=document.createElement("div"); row.className="wd-row";
      for(let c=0;c<5;c++){
        const ch=w[c]||"";
        row.innerHTML+=`<div class="wd-tile${ch?" fil":""}${ev?" "+ev[c]:""}">${ch}</div>`;
      }
      $("wdBoard").appendChild(row);
    }
    const rk={absent:1,present:2,correct:3}, best={};
    guesses.forEach(g=>g.w.split("").forEach((ch,i)=>{ const letter=wordleNorm(ch); if(!best[letter]||rk[g.ev[i]]>rk[best[letter]])best[letter]=g.ev[i]; }));
    $("wdKb").querySelectorAll(".key").forEach(b=>{ const letter=wordleNorm(b.dataset.k); b.classList.remove("absent","present","correct"); if(best[letter])b.classList.add(best[letter]); });
  };
  const start=(word,mode,date="",saved=null)=>{
    ++round;
    roundMode=mode; day=date;
    secretDisplay=word.toUpperCase();
    secret=wordleNorm(secretDisplay);
    $("wdWiki").disabled=false;
    $("wdToday").disabled=mode==="daily"; $("wdSaved").disabled=mode!=="daily";
    showGameMode("wdMode",mode==="wiki"?"mot del Viccionari":mode==="local"?"aleatòria (llista diària)":mode==="saved"?"habitual":"repte diari",day);
    $("wdNotice").textContent="";
    guesses=saved?saved.guesses.map(word=>({w:word,ev:evalG(wordleNorm(word),secret)})):[]; cur="";
    over=saved?.over||false; won=saved?.won||false; busy=false; emos=guesses.map(guess=>emoji(guess.ev));
    $("wdEnd").style.display=over?"flex":"none"; $("wdNextBtn").textContent=mode==="daily"?"Mot del Viccionari":"Següent"; refreshBadge(); render();
    if(mode==="wiki"||mode==="local") saveSaved();
  };
  const startDaily=()=>{
    const date=localDay();
    if(!Object.hasOwn(dailyGames,date)){
      const index=dailyIndex(date,WORDS.length);
      dailyGames[date]={word:displayWords.get(WORDS[index])||WORDS[index],guesses:[]};
      saveDaily(date);
    }
    const game=dailyGames[date];
    start(game.word,"daily",date);
    guesses=game.guesses.map(w=>({w,ev:evalG(wordleNorm(w),secret)}));
    emos=guesses.map(g=>emoji(g.ev));
    won=guesses.some(g=>wordleNorm(g.w)===secret); over=won||guesses.length===6;
    if(over) $("wdEnd").style.display="flex";
    refreshBadge(); render(); refreshDailyStatus("wordle");
  };
  const startLocal=()=>{
    const word=WORDS[Math.random()*WORDS.length|0];
    start(displayWords.get(word)||word,"local");
    $("wdNotice").textContent="Sense accés al Viccionari: s'ha triat un mot de la llista diària.";
  };
  async function startWiki(){
    if(!navigator.onLine){ startLocal(); return; }
    const current=++round;
    busy=true; $("wdWiki").disabled=true;
    $("wdNotice").textContent="Buscant un mot català al Viccionari…";
    try{
      const candidates=shuf(getSemanticModel().words.filter(word=>/^\p{L}{5}$/u.test(word)&&/^[A-Z]{5}$/.test(norm(word).toUpperCase())&&!invalidWords.has(norm(word).toUpperCase())));
      if(!candidates.length) throw new Error("No hi ha candidats al vocabulari semàntic.");
      for(const word of candidates.slice(0,8)){
        const extract=await wiktionaryExtract(word);
        if(current!==round) return;
        if(hasCatalanSection(extract)){
          dict.add(wordleNorm(word)); start(word,"wiki"); return;
        }
      }
      $("wdNotice").textContent="No s'ha trobat cap mot català entre els candidats. Torna-ho a provar.";
    }catch(error){
      if(current!==round) return;
      console.error("No s'ha pogut preparar un mot del Viccionari.",error);
      if(error instanceof NetworkError){ startLocal(); return; }
      $("wdNotice").textContent=isRateLimited(error)?"El Viccionari ha limitat les peticions. Torna-ho a provar més tard.":"No s'ha pogut obtenir un mot del Viccionari. Comprova la connexió i torna-ho a provar.";
    }finally{
      if(current===round){ busy=false; $("wdWiki").disabled=false; }
    }
  }
  const showEnd=()=>{
    const label=roundMode==="wiki"?"Viccionari":roundMode==="local"?"llista diària":roundMode==="saved"?"habitual":day;
    openModal(won?"L'has encertat!":"Sense intents", won?`${label} · ${secretDisplay} · ${guesses.length}/6`:`Era ${secretDisplay}`, emos.join("\n"),
      ()=>navigator.clipboard?.writeText([`Parauleta ${label} (${won?guesses.length:"X"}/6)`,...emos].join("\n")).then(()=>toast("Copiat!")), startWiki, roundMode==="daily"?"Mot del Viccionari":"Següent");
  };
  async function onKey(k){
    if(over||busy) return;
    if(k==="ESBORRA"||k==="BACKSPACE"){ cur=cur.slice(0,-1); return render(); }
    if(k==="ENVIAR"||k==="ENTER"){
      if(cur.length<5){ shakeBoard(); return toast("Calen 5 lletres"); }
      const cand=wordleNorm(cur);
      if(invalidWords.has(norm(cand).toUpperCase())) return toast("Aquest mot no és vàlid");
      if(!dict.has(cand)){
        let validInModel=false;
        try{ validInModel=getSemanticModel().pick(cand)!==undefined; }
        catch(error){ console.error("No s'ha pogut consultar el model semàntic de Parauleta.",error); }
        if(validInModel) dict.add(cand);
        else{
          const current=round;
          busy=true; toast("Consultant el Viccionari…",1100);
          try{
            const params=new URLSearchParams({action:"query",list:"search",srsearch:`intitle:${cand.toLowerCase()}`,srnamespace:"0",srlimit:"50",srprop:"",format:"json",origin:"*"});
            let valid=false;
            for(let batch=0;batch<3&&!valid;batch++){
              const search=await fetchJson(`https://ca.wiktionary.org/w/api.php?${params}`,"Viccionari");
              if(current!==round) return;
              if(search.error||!Array.isArray(search.query?.search)) throw new Error(search.error?.info||"Resposta incompleta del Viccionari.");
              const titles=search.query.search.filter(x=>typeof x.title==="string"&&/^\p{L}{5}$/u.test(x.title)&&wordleNorm(x.title)===cand).map(x=>x.title);
              for(const title of titles){
                const extract=await wiktionaryExtract(title,true);
                if(current!==round) return;
                if(hasCatalanSection(extract)){valid=true;break;}
              }
              if(valid||!search.continue) break;
              if(!Number.isInteger(search.continue.sroffset)||batch===2) throw new Error("La cerca al Viccionari és incompleta.");
              params.set("sroffset",search.continue.sroffset);
            }
            if(valid) dict.add(cand);
            else { busy=false; shakeBoard(); return toast("No s'ha trobat en català al Viccionari"); }
          }catch(error){
            if(current!==round) return;
            console.error(MSG.wiktionaryFail,error); busy=false;
            return toast(isRateLimited(error)?"El Viccionari ha limitat les peticions. Torna-ho a provar més tard.":"No s'ha pogut consultar el diccionari",3500);
          }
          busy=false;
        }
      }
      const ev=evalG(cand,secret); guesses.push({w:cur,ev});
      emos.push(emoji(ev));
      cur=""; render();
      if(roundMode==="daily"){ dailyGames[day].guesses=guesses.map(g=>g.w); saveDaily(); }
      if(cand===secret){ over=won=true; refreshBadge(); $("wdEnd").style.display="flex"; toast("Genial!"); const current=round; setTimeout(()=>{if(current===round)showEnd();},400); }
      else if(guesses.length>=6){ over=true; refreshBadge(); $("wdEnd").style.display="flex"; toast(`Era ${secretDisplay}`,2200); const current=round; setTimeout(()=>{if(current===round)showEnd();},500); }
      if(roundMode!=="daily") saveSaved();
      return;
    }
    const ch=k==="Ç"?"Ç":norm(k).toUpperCase();
    if(/^[A-ZÇ]$/.test(ch)&&cur.length<5){ cur+=ch; render(); }
  }
  document.addEventListener("keydown",e=>{ if(activeGame!=="wordle"||e.ctrlKey||e.metaKey||e.altKey||document.querySelector("dialog[open]")||$("modalBg").classList.contains("show"))return; if(e.key==="Enter"||e.key==="Backspace"||/^[a-zA-ZçÇàèéíòóúüÀÈÉÍÓÚÜ]$/.test(e.key)){ e.preventDefault(); onKey(e.key.toUpperCase()); } });
  $("wdToday").onclick=startDaily;
  $("wdWiki").onclick=startWiki;
  const restoreSaved=()=>{
    try{
      const saved=readSaved();
      if(saved===null){ $("wdStorageStatus").textContent="No hi ha cap partida habitual guardada."; return; }
      start(saved.word,"saved","",saved);
    }catch(error){
      console.error("No s'ha pogut recuperar la partida guardada de Parauleta.",error);
      $("wdStorageStatus").textContent=MSG.savedRoundRecover;
    }
  };
  $("wdSaved").onclick=restoreSaved;
  $("wdNextBtn").onclick=startWiki; $("wdResBtn").onclick=showEnd;
  startDaily();
  if(!refreshDailyStatus("wordle")) restoreSaved();
})();

/* ==================== 4. TROBA EL MOT ==================== */
(() => {
  const SEEDS=[
    "sol","lluna","mar","muntanya","riu","bosc","arbre","flor","pluja","neu","foc","terra","illa","desert","gos","gat","llop","cavall","vaca","ocell","peix","abella","poma","pera","plàtan","taronja","pa","formatge","aigua","cafè","vi","ull","mà","peu","cor","cervell","casa","porta","taula","cadira","llit","llibre","clau","cotxe","tren","avió","vaixell","ciutat","platja","escola","biblioteca","treball","ciència","música","cinema","amor","alegria","temps","diners","futbol","nedar","història","Catalunya","Barcelona","idioma","esport","planeta","estrella","vent","hivern","estiu",
    "oceà","llac","font","cascada","volcà","vall","cova","roca","pedra","sorra","fang","costa","glacera","tempesta","núvol","boira","gel","tro","llum","ombra","alba","vespre","tardor","primavera","clima","cel","aire",
    "jardí","parc","camp","prat","fulla","branca","arrel","llavor","fruit","herba","pi","roure","olivera","rosa","bolet","blat","arròs","maduixa","cirera","préssec","raïm","llimona","patata","tomàquet","ceba","pastanaga","enciam","col","mongeta",
    "ou","llet","mantega","mel","sucre","sal","oli","sopa","amanida","carn","xocolata","galeta","pastís","esmorzar","dinar","sopar","cuina","forn","ganivet","cullera","forquilla","plat","got","tassa","ampolla",
    "finestra","teulada","paret","sostre","escala","habitació","bany","dutxa","mirall","armari","sofà","coixí","manta","tovallola","roba","sabata","barret","camisa","faldilla","pantalons",
    "botiga","mercat","carrer","plaça","pont","torre","castell","museu","teatre","hospital","estació","aeroport","port","poble","barri","carretera","camí","mapa","bicicleta","moto","autobús","metro","tractor","semàfor","roda","motor","viatge","maleta",
    "família","mare","pare","germà","germana","fill","filla","avi","àvia","amic","amiga","veí","infant","nadó","persona","metge","mestra","alumne","pagès","cuiner","artista","músic","pintor","escriptor","científic","policia","fuster","veterinari",
    "cap","cabell","cara","nas","boca","dent","llengua","orella","coll","espatlla","braç","cama","genoll","dit","pell","sang","pulmó","estómac","múscul","salut","malaltia","medicina",
    "joc","pilota","equip","cursa","salt","dansa","cançó","pintura","dibuix","fotografia","escultura","poema","conte","notícia","diari","revista","paper","llapis","bolígraf","pinzell","color","vermell","blau","verd","groc","blanc","negre",
    "ordinador","pantalla","teclat","ratolí","telèfon","càmera","ràdio","televisió","internet","correu","carta","rellotge","calendari","hora","minut","setmana","any","passat","futur","nit","matí","migdia",
    "univers","galàxia","coet","astronauta","energia","electricitat","bateria","imant","màquina","eina","martell","cargol","tisores","fil","agulla","corda","fusta","vidre","metall","ferro","or","plata","coure","diamant",
    "natura","animal","insecte","papallona","formiga","mosca","mosquit","aranya","serp","tortuga","granota","cocodril","elefant","lleó","tigre","ós","panda","zebra","mico","conill","dofí","balena","tauró","pop","medusa","cranc","ànec","gall","gallina","colom","àguila","mussol","ploma","ala","cua","niu",
    "melodia","ritme","silenci","veu","so","soroll","paraula","frase","pregunta","resposta","idea","pensament","record","somni","desig","por","tristesa","sorpresa","esperança","felicitat","amistat","pau","guerra","llibertat","justícia","llei","govern","país","món","cultura","tradició","festa","aniversari","regal","vacances",
    "viure","parlar","escoltar","mirar","aprendre","llegir","escriure","córrer","caminar","saltar","dormir","menjar","beure","jugar","cantar","ballar","riure","plorar","pensar","recordar","construir","descobrir","viatjar","volar","créixer","estimar","compartir","ajudar","treballar","estudiar","cuinar","pintar","buscar","trobar","perdre","guanyar",
    "fred","calent","suau","dur","lent","ràpid","gran","petit","alt","baix","llarg","curt","nou","vell","jove","bonic","feliç","trist","fort","feble","dolç","amarg","tendre","valent","tranquil","amable","brillant","clar","fosc","buit","ple","obert","tancat","rodó","quadrat","recte","lliure","salvatge"
  ];
  const MCR_WORDS=["la","i","a","d","l","en","un","va","al","més","no","o","s","ser","seu","era","anys","any","sobre","tot","molt","fer","cap","part","persones","estat","si","població","dos","gran","barcelona","sant","pot","durant","ciutat","fa","fet","primer","lloc","família","tres","nom","temps","tenia","segle","mateix","perquè","n","m","dia","col","manera","habitatges","primera","forma","tenir","homes","vida","ara","nou","món","dir","municipi","poder","obra","bé","maig","categoria","grup","veure","mort","març","menys","general","quatre","setembre","ni","cas","octubre","casa","nombre","final","cosa","terme","millor","dades","tipus","català","principal","francès","y","juny","gener","arribar","partir","km","abril","moment","punt","història","haver","molts","regió","rei","desembre","mediana","fill","poble","informació","empresa","banda","govern","renda","vegada","poc","sistema","novembre","exemple","febrer","web","bar","juliol","aigua","anar","tal","ús","país","universitat","donar","santa","text","títol","guerra","agost","nord","situat","cop","començar","frança","nova","maria","llibre","centre","zona","davant","important","treball","sud","equip","habitatge","linear","serveis","madrid","major","través","sol","construcció","estar","disc","cinc","següent","riu","total","edat","segona","música","llarg","persona","mitjà","partit","avui","segon","qualsevol","època","desenvolupament","projecte","passar","costat","gent","política","trobar","causa","llengua","europa","espècie","força","suport","església","treballar","servei","majoria","sèrie","conegut","article","vol","passat","aquí","aconseguir","social","actual","espai","pare","línia","canvi","pas","fan","cens","ordre","t","nacional","nivell","president","plaça","ajuntament","anglès","edifici","morir","territori","servir","acord","porta","carrer","procés","color","departament","jo","tornar","resta","antic","planta","dona","mica","esquerra","paper","premi","període","edició","públic","coses","cos","oficial","at","capital","conjunt","província","mes","res","tracta","escola","temporada","terra","director","base","origen","massa","art","rebre","programa","valència","crear","relació","fitxa","dret","possible","joc","museu","activitat","sobretot","illa","data","hores","imatge","càrrec","camp","dreta","posar","deixar","autor","gràcies","república","format","polític","objectiu","anomenat","mar","estil","petit","entrada","acabar","veu","catalana","local","camí","sent","home","èxit","espanyol","escriure","setmana","moviment","situació","voltant","llibres","exèrcit","codi","elements","estudis","estudi","mig","qualitat","consell","formació","guanyar","fons","pàgina","hora","gènere","material","finals","sentit","interior","cultura","central","original","novel","versió","societat","tema","fitxer","accés","alemanya","direcció","estiu","unió","nit","superior","participar","superfície","obtenir","membre","to","mare","personal","posició","drets","noves","baixa","comarca","producció","castell","regne","municipal","curs","interès","militar","est","sí","roma","nous","germà","petita","fora","fi","formar","passa","comunicació","educació","generalitat","realitzar","peix","compte","anterior","model","resultat","pau","nomenat","déu","mostra","pedra","creació","llista","internacional","únic","seguir","estructura","funció","institut","referència","districte","control","filla","jove","viure","realitat","set","llum","feina","club","conèixer","oest","alt","or","natural","muntanya","futbol","cultural","mundial","sis","capacitat","x","etapa","últim","deu","clar","coneguda","mi","especial","lliure","popular","entorn","prendre","caràcter","teatre","batalla","recerca","mitjana","presència","carrera","portar","anomenada","construir","organització","quedar","entrar","número","comerç","façana","idea","gratuït","mà","classe","alemany","mantenir","espanyola","respecte","àrea","costa","animals","valor","utilitzar","vers","paraules","saber","dècada","principis","vista","decidir","c","salut","barri","professor","estudiant","acció","revista","londres","xarxa","parts","viu","e","comte","comunitat","propi","bisbe","cinema","quantitat","problema","llei","defensa","administració","néixer","p","principi","professional","densitat","plantes","document","sector","dit","establir","fos","tercer","meitat","v","sortir","experiència","musical","companyia","anual","motiu","mas","escriptor","pla","transport","campanya","futur","televisió","vila","enllaç","mesura","fotografia","inici","presentar","imperi","classificació","prova","participació","diferent","escrit","cert","creu","por","detall","fàcil","contingut","exposició","pobresa","perdre","vist","font","tropes","castellà","seguretat","formes","via","igual","continuar","ajuda","acte","energia","jugar","publicat","aire","cara","disseny","fundació","favor","amor","associació","literatura","restes","publicar","paraula","blanc","importància","pocs","mercat","lluita","cm","h","resum","parla","estudiar","trobat","evitar","contacte","atenció","naixement","àmbit","viatge","parlar","dur","civil","copa","b","recursos","canviar","convertir","baix","cor","sortida","donat","mal","emperador","palau","hotel","fusta","grec","discussió","cançó","gaudir","mena","treballs","gestió","llegir","cel","divisió","present","personatge","mil","pares","automòbil","diferència","reparació","festa","entitat","produir","selecció","diari","producte","campionat","jugador","tercera","tradició","relacions","usuari","nucli","teoria","carretera","restauració","correu","foc","peu","victòria","patrimoni","proper","figura","influència","estació","serra","demanar","biblioteca","llindar","compositor","comú","parlament","tècnica","efecte","pàrquing","colors","pensar","reial","independència","arc","coneixement","francesa","torre","tradicional","fabricació","pràctica","taula","negre","menor","velocitat","pis","unit","postal","millorar","màxim","blog","resposta","parc","difícil","matí","diners","índia","actualitat","capbaix","màxima","propietat","raó","memòria","altitud","record","iniciar","veritat","seguit","llibertat","proposta","actor","domini","just","permetre","volta","esdevenir","sala","binomial","mestre","cantó","exterior","secció","pintura","crisi","poeta","vall","amic","oli","atac","alcalde","protecció","enviar","cambra","lliga","clau","destacar","ningú","navegació","economia","mida","pintor","desenvolupar","ambient","arribada","posterior","senyor","real","marca","comentari","doble","bloc","occidental","ajudar","capella","artista","ple","llatí","valors","congrés","habitació","considerat","son","àrab","poesia","diumenge","ministre","falta","vuit","necessitat","grau","ulls","festival","àlbum","duc","unitat","escala","tasca","ocupar","objecte","particular","ruta","marxa","distància","acadèmia","alçada","comtat","marc","premsa","publicació","efectes","presentació","temple","aplicació","port","representació","arts","visita","ésser","monestir","obert","concepte","fort","governador","salvador","existència","hivern","romana","termes","històric","nau","honor","tractament","brasil","feta","extrem","element","coberta","lectura","intentar","investigació","referències","inferior","deixa","cursa","similar","príncep","dissabte","menjar","creixement","inicial","independent","explicar","pes","comercial","vídeo","possibilitat","fase","malaltia","front","cuina","continuació","longitud","matrimoni","celebrar","darrere","recuperar","comissió","vora","preu","actriu","digital","composició","obrir","temperatura","segur","conserva","piano","indústria","germans","nadal","responsable","econòmic","federació","escut","internet","mínim","sola","descobrir","entendre","bo","pista","puig","conseqüència","crítica","òpera","competició","dinastia","carta","divendres","actuació","distribució","qüestió","escena","taller","casar","llenguatge","humà","pressió","oriental","frontera","anàlisi","assolir","tractat","europea","aparèixer","directe","caure","so","familiar","portugal","visió","posa","cantant","règim","vi","quin","britànic","ocupació","mesures","ciències","física","expressió","treballadors","cicle","conflicte","habitual","citar","medalla","reconeixement","oposició","pell","traducció","fundar","pont","individual","dirigir","canal","dubte","matèria","visitar","evolució","afegir","infantil","rus","fem","líder","tarda","trobada","comprar","quina","volum","recorregut","arquitectura","acabat","aspecte","concentració","tv","dedicat","mètode","argentina","interessant","industrial","tecnologia","ferro","festes","capaç","corrent","parella","oferir","posat","lent","legal","peça","clima","concurs","te","humana","masia","concert","gust","quart","terreny","necessari","electrònic","voluntat","buscar","esposa","varietat","decisió","clients","motor","començament","bastant","gen","assassinat","manca","millora","simple","gens","sort","parell","periodista","resistència","catedral","arquitecte","ensenyament","treure","opinió","lletres","llac","complet","notícies","cotxe","palma","ocasió","policia","debat","abandonar","bandera","funcionament","mostrar","junt","ahir","jornada","sang","aprendre","reina","escollit","contrari","límit","vermell","solució","iniciativa","reserva","plana","orquestra","presó","considerar","terrassa","risc","opció","escrita","perdut","vent","ràpid","pagar","w","deixat","degut","medieval","campió","missió","foto","context","dalt","vaixell","germana","patir","sessió","diputat","diputació","agafar","pantalla","accedir","roba","comuna","platja","botiga","sentir","pèrdua","medi","intenció","frac","nen","possibles","r","santiago","orde","coll","viena","dirigit","editorial","actiu","lleó","venda","tron","compartir","secretari","bosc","con","agrícola","normal","comandament","ciència","península","ciclista","finalitat","aprenentatge","consum","papa","aniversari","atacar","semblant","cim","extensió","filosofia","tocar","organitzar","protagonista","generació","localitat","provocar","tren","blau","constant","intervenció","residència","reforma","fundador","oportunitat","marxar","donant","bellesa","lletra","aparició","química","metge","cadena","oferta","obertura","pujar","regnat","interpretació","plantilla","do","hospital","ganes","augment","f","inclòs","fugir","hostatgeria","ràdio","electrònica","combat","successor","missatge","oficina","càrrega","documentació","junta","assemblea","religió","portal","reunió","expedició","menú","estada","succeir","bronze","identitat","verd","dilluns","esport","violència","poema","presa","pa","partida","rosa","natura","urbà","planeta","marina","maneres","traslladar","lluitar","plata","paisatge","cavall","oscar","símbol","voler","inscripció","famós","curt","roca","escenari","conca","corona","tram","pena","acceptar","titular","secundària","actuar","enviat","finestra","mesa","clara","tractar","ritme","esforç","intent","espera","exercir","descripció","operacions","autoritat","homenatge","esdeveniment","termini","jardí","arbre","primavera","inventari","estrella","fàbrica","espectacle","rural","revolta","tret","marit","impacte","pensament","senyal","cort","caiguda","incloure","dijous","condició","vessant","reconèixer","historiador","coneixements","futbolista","ocupa","ordinador","derrota","responsabilitat","rectangular","cura","representant","retorn","promoció","mur","restaurant","modern","blanca","complex","perill","notícia","retirar","difusió","registre","documental","arxiu","anglesa","breu","animal","permanent","aeroport","arquitectònic","greu","unir","fred","disposició","reacció","clàssic","elecció","eina","turisme","reduir","compra","escacs","vacances","enciclopèdia","gira","torn","tècnic","grega","carn","cent","corresponent","celebració","princesa","mapa","convertit","vendre","esperit","operació","solar","fortalesa","europeu","compost","aliments","fruit","vell","tens","milà","negra","ponent","altura","augmentar","boca","comandant","arquebisbe","parròquia","propietari","revolució","cd","film","naturalesa","observar","discurs","roger","contracte","decoració","signar","tornada","google","torneig","feu","béns","error","rebel","matar","venir","adreça","plataforma","global","declarar","destacat","conquesta","enginyeria","ideal","g","recordar","vint","entrenador","presentat","cost","washington","establiment","gas","romandre","tranquil","defensar","programació","enrere","instrument","calor","lloguer","llançament","resolució","noia","notable","resoldre","científic","ministeri","assegurar","vot","disputar","recent","demostrar","anunciar","reconegut","superar","idioma","comitè","pregunta","físic","estàndard","eix","passada","escriptura","nota","religiosa","sa","neu","raons","senzill","italiana","organitzat","freqüència","compromís","conseller","artístic","descobert","institució","llegenda","representar","pagament","créixer","lingüística","ciutadania","agricultura","tribu","branca","dificultats","disponible","gol","val","dedicar","ull","quadre","marge","llet","conservació","concret","màquina","calendari","pilot","democràcia","plat","dura","fira","informe","guinea","amunt","seguiment","expansió","aparell","durada","elèctric","dotze","àcid","cua","afegit","exercici","tancar","entrevista","sucre","peixos","justícia","aprofitar","llevant","medicina","cardenal","programari","determinar","utilització","migdia","setge","ribera","negoci","escultura","manteniment","definició","quarta","derrotar","possessió","elegit","frase","forn","ronda","constitució","trajectòria","mirar","potència","esmentat","post","sexual","ampliar","preguntes","capítol","sòl","electoral","ajut","estrena","kg","comportament","triar","consulta","portada","comptar","monument","femení","religiós","esperar","noruega","fórmula","ferrer","introduir","recuperació","tendència","adquirir","creixent","usar","barreja","retornar","culte","matemàtiques","gel","primària","apartat","fe","tardor","escoltar","allotjament","dibuix","roig","adaptació","candidat","ampli","assistir","faig","circuit","xinès","sal","basa","llar","rang","rock","músic","editor","marcar","patró","paret","relleu","execució","capa","útil","establert","accident","sensació","moda","crític","invasió","flota","característica","abast","promoure","elaboració","pilota","recollir","estratègia","tancat","dimecres","colònia","pluja","mòbil","diàmetre","fonamental","introducció","confiança","vehicle","groc","preparar","dic","impossible","estona","aplicar","lateral","agents","be","company","localització","proposar","fenomen","espacial","realització","gràcia","guió","pati","significat","estadi","reunir","japonès","activa","guitarra","excepció","conte","facilitar","evident","papers","tribunal","absis","pressupost","complir","viatjar","llicència","caixa","combinació","parlant","borgonya","diversitat","advocat","diòcesi","equivalent","denominació","socialista","facultat","connexió","escolar","soler","toca","veritable","retirada","suficient","ample","guia","episodi","reflexió","corea","dansa","pols","visites","endemà","ermita","ex","avió","ocell","curses","suma","territorial","profunditat","ou","agència","dimarts","finalitzar","dinamarca","desig","lector","cuba","virus","ous","recepta","autonomia","ubicació","circular","ordenar","coalició","ca","consciència","treballat","avançar","august","regidor","regular","encarregat","tesi","amenaça","controlar","gal","decidit","convent","perspectiva","actitud","parroquial","transformació","víctor","trencar","exili","descriure","llançar","interpretar","avaluació","anomenar","eliminar","destrucció","colla","càmera","campanar","enemic","literari","econòmiques","definir","conservar","cabot","punta","llit","prat","garantir","educatiu","demanda","noble","coure","moral","guanyador","corda","transició","assistència","univers","fosc","recinte","conseqüències","publicitat","buit","vidre","petició","moure","conferència","k","relacionat","ànima","fusió","turó","selva","temporal","mirada","càncer","guàrdia","mandat","estranger","sorgir","atlàntic","nació","trànsit","absència","individuals","protegir","marta","columna","suposar","ceràmica","relat","serrat","àngel","u","estatal","amistat","riquesa","baixar","car","pacífic","respondre","generar","casat","adoptar","personalitat","banc","indret","ball","enorme","elevat","determinat","universal","reducció","presidència","taules","alternativa","humor","convocatòria","negocis","tomba","esperança","substituir","destinat","sopar","còmic","explotació","fil","privat","marí","estendre","competència","telèfon","equilibri","demà","granada","sorpresa","barranc","cerca","juvenil","organisme","cita","potencial","durar","declaració","referèndum","proponent","contribuir","silenci","secret","transmissió","resultar","completar","romànica","aprovar","previst","incorporar","desaparèixer","pitjor","creure","identificar","cementiri","fiscal","ferrocarril","passeig","governar","torrent","portuguès","causar","moneda","flor","descobriment","amplada","votar","cònsol","cant","cristiana","finançament","refugi","competir","provar","aliança","destí","sexe","marcat","orientació","vegetació","derrotat","pujol","igualtat","nomenar","cistella","dolor","riba","decret","perfil","onze","canviat","professorat","gos","tom","cau","mineral","córrer","immobiliària","vespre","productor","angle","lat","caça","nuclear","perciformes","voltants","joventut","escollir","plegat","crema","pesca","factor","diàleg","cafè","trenta","declarat","ascens","vestit","judici","estima","hereu","ocupat","visual","dinar","canó","destruir","carboni","probable","llevat","escultor","consultar","vas","dificultat","galeria","gamma","fama","sorra","beneficis","intercanvi","procediment","innovació","alumne","vencedor","aprovat","college","salvar","infant","sir","russa","propòsit","descoberta","financera","arròs","imperial","atmosfera","q","brillant","associat","cercle","vaga","meridional","xocolata","minut","bàsquet","comèdia","perfecte","vella","mitologia","maresme","agenda","òrbita","posada","manifestació","agustí","blat","crida","habilitat","doctor","sobirania","impostos","parar","oci","tensió","continent","ficció","lluna","pujada","preparació","circumstàncies","increment","proximitat","aventura","assaig","integració","hola","vapor","sens","plaer","esquerre","benet","prestigi","espasa","sec","metall","cobert","pendent","noi","verge","jutge","agent","zero","recurs","successió","inversió","horta","compondre","testimoni","escapar","busca","filòsof","taxa","variant","catàleg","muralla","oncle","estrenar","client","comprovar","permís","alimentació","bateria","records","relatiu","aprovació","parlat","visible","principat","salt","combatre","hàbitat","carregat","argument","mot","ensenyar","pasta","dictadura","quinze","rècord","enginyer","òrgan","belga","conquerir","multimèdia","tinent","au","violí","pobres","aus","reproducció","intensitat","típic","escriptora","solitari","comunista","pal","dividit","pres","vicepresident","variable","somni","disputa","placa","existir","ofertes","formatge","preparat","sostre","dispositiu","sultà","descens","noguera","protegit","revisió","tall","expressar","pacte","metro","nena","rival","rendiment","assumir","llibret","teatral","informar","recollida","referent","llargada","braç","retaule","mobilitat","autora","ampliació","lògica","comparació","cervell","tanca","específic","còpia","correcte","redacció","teixit","arrel","humanitat","comarcal","cantar","basc","desaparegut","bany","clic","masses","essencial","separació","afirmar","jornades","capçalera","virtual","quarts","estret","vocal","sobreviure","indicar","fracàs","totalitat","tancament","mediterrani","cooperació","debutar","avantatge","portaveu","modificar","as","altar","varietats","manifest","professora","saló","aturar","abat","vertical","norma","aixecar","mecanisme","sou","culpa","continuïtat","cinquè","neteja","individu","gòtic","desert","flux","oxigen","imposar","pintar","aportació","rellotge","roda","journal","criteri","disposar","gràfic","xifra","titulat","pi","estètica","llinda","federal","monedes","seqüència","antiguitat","sacerdot","cavalleria","acadèmic","positiu","líquid","cedir","animació","suau","dividir","balcó","cristianisme","candidatura","raça","open","judicial","avi","empresari","atès","càlcul","modificació","sonora","cinquanta","tropical","despeses","feliç","adequat","lliurament","acompanyar","regional","japonesa","piscina","explicació","formulari","conservatori","considerable","arma","natal","sentiment","fruits","corrupció","absolut","recórrer","emetre","component","directora","geografia","destinació","licitud","ombra","colom","cridar","terrestre","sentència","signatura","secundari","petroli","cavaller","nebot","persa","espectacular","passió","proclamar","infanteria","cova","horari","gris","travessa","concedir","popularitat","mode","persecució","golf","dormir","votació","impedir","observació","configuració","projecció","retrat","paquet","segell","nét","masculí","ment","ciutadà","fes","ona","costum","ambiental","amiga","separat","cabell","proporcionar","esquena","aportar","integral","lliurar","julià","substitució","margarida","reservar","disciplina","avinguda","marró","ric","equipament","freqüent","romànic","online","mecànica","reduït","jazz","triomf","debut","fauna","turc","estatut","laboratori","oral","enterrat","estany","creuar","enfrontar","professió","profunda","formal","singular","editar","llargària","coronel","renunciar","incendi","aula","subjecte","oceà","índex","repressió","radiació","impulsar","deute","gruix","badia","consens","estrany","casal","instruccions","pop","ateneu","abraçada","repartiment","grandària","sobirà","confirmar","abadia","inauguració","gir","estable","químic","ingressar","benefici","tancada","parada","fruita","farina","pilar","inspiració","ofici","transmetre","negar","estàtua","acer","progrés","empresarial","cognom","masculina","mental","crònica","repte","analitzar","alliberament","legislació","funcionar","matemàtic","macedònia","sotmetre","conduir","monarquia","combustible","comentar","parcial","existent","desconegut","morta","conversa","munt","milió","talent","abandonat","dimensió","anell","dissenyar","noblesa","herència","rambla","cerimònia","cultiu","protegida","comporta","heroi","molí","emissió","soroll","impuls","videojoc","trama","acceptació","bàsic","jaciment","executiu","lema","hidrogen","jurisdicció","emir","estatus","neerlandès","semblar","disponibilitat","impressió","tirar","regal","sostenible","dipòsit","contemporani","encàrrec","conselleria","equació","rebutjar","administratiu","shah","constituir","rol","precisió","jurat","infància","citat","distinció","acusat","entrenament","víctima","farmàcia","desaparició","teulada","artificial","lisboa","capturar","circulació","regla","inaugurar","seixanta","aparcament","traduir","tros","serralada","finca","biografia","alegria","artilleria","bisbat","perfecta","interacció","omplir","drama","senat","pianista","bicicleta","pol","benestar","esquí","muntatge","fomentar","síntesi","gravat","lord","identificació","acollir","forat","pertànyer","santuari","senyora","limitat","etiqueta","repetir","alcohol","fam","manual","unanimitat","suec","anunci","targeta","rica","alfabet","cobertura","predecessor","evidència","magnitud","cartell","reserves","roja","taronja","hipòtesi","condemnat","percentatge","renovació","reconstrucció","rector","ideologia","liceu","diccionari","bonic","veí","mamífers","obligar","influències","cobrir","jueu","docent","repertori","gràfica","elaborar","solidaritat","creador","ànim","ciclisme","extinció","gegant","conclusió","fòrum","hisenda","soviètic","barroc","apartament","agradable","mesurar","gat","ofensiva","dinàmica","exemplar","globus","donació","espiritual","rellevant","roc","encarregar","elaborat","institucional","incorporació","separar","llegat","aposta","recepció","informàtica","signe","proporció","all","naval","fragment","cinta","caminar","terç","enviament","proteïna","delta","mestra","luxe","pacient","intern","màgia","vital","atur","administrador","distingir","cadenes","conveni","barra","cup","marbre","polonès","negativa","ports","amant","addicional","especialitzat","dobles","estel","ala","intervenir","provisional","poblat","conreu","venus","narrativa","tallar","alba","dieta","prevenció","bell","quaranta","esclatar","baixada","provincial","satisfer","detectar","fresc","dominant","difondre","plàstic","pròxim","ratolí","cúpula","oblidar","pèl","full","concessió","comprensió","comanda","tracte","guionista","somriure","z","actualització","coma","deixeble","descans","inicials","septentrional","talla","transformar","jueva","gestionar","bomba","emprar","tub","magdalena","electricitat","garantia","nacionalitat","potes","aparença","franc","dominar","liberal","gai","califa","imprescindible","mantingut","conscient","universitari","profund","coordinació","observatori","ajudant","monumental","aparells","herba","situar","contrast","fidel","dita","cosí","potent","urbanització","agradar","estabilitat","felicitat","presoner","cercar","vestits","periodisme","condicionat","fulla","comprendre","gravar","nazi","seca","rebuig","afectar","operatiu","autorització","carbó","polèmica","membrana","cristià","sencer","continu","acollida","ubicat","cordes","bord","monarca","multitud","tic","compliment","radical","dorsal","trajecte","suposat","irlandès","constància","olor","recta","bonica","matriu","concepció","quadrat","cervesa","contaminació","pastís","servidor","dignitat","bob","llatina","aproximació","pit","avançat","estimat","ducat","convèncer","sensibilitat","intens","pobre","cors","lineal","saga","participant","pesar","lingüístic","modernista","lleialtat","afavorir","herbes","audiència","renaixement","cràter","protesta","substància","vídua","retirat","abundant","efectiu","aliat","crèdit","contactes","convidat","cantonada","gravetat","sèrbia","bíblia","aliment","transferència","senador","metges","colonial","enfrontament","traçat","litoral","civilització","soci","practicar","avís","occità","nacionalista","vèncer","fotògraf","nomenament","porter","faltar","restar","presidenta","rànquing","navegant","afluent","mobles","butlletí","entrega","especialista","definit","uniforme","complicat","tèxtil","salsa","continental","llibreria","clan","canviant","confondre","assentament","lideratge","irregular","equador","dama","tela","imaginació","virtut","optar","ambaixador","bestiar","jugada","documentat","conductor","humitat","fosca","governant","envair","visitant","avanç","mart","hebreu","propaganda","tripulació","catedràtic","suc","eliminació","eficaç","contribució","planificació","carregar","suprem","cèlebre","moreno","vegetal","dirigent","delegació","esquerres","setanta","preguntar","riure","excés","descendent","argent","essència","esmorzar","volar","utilitat","orgue","emergència","característic","confederació","captura","dependència","horitzontal","dissolució","contemporanis","percepció","excepcional","mescla","paleta","panamà","executar","menjador","dibuixant","soldat","resistir","poètica","promesa","circ","comunicat","puntuació","botó","muntar","autèntic","creativitat","duran","crèdits","genus","valoració","protocol","memorial","classificat","gràfics","possessions","favorable","legislatura","tribut","missa","regulació","reforçar","informat","transparència","parcel","matemàtica","restaurar","campament","lligat","mòdul","soprano","frontal","occident","massís","tempesta","mina","plural","doctrina","delegat","mite","flora","roser","franja","magatzem","monjo","previ","complexitat","júpiter","claustre","funcional","conducta","corba","ceba","classificar","casament","incrementar","narcís","explosió","reclamar","democràtic","divertit","genètica","travessar","mascle","amo","granota","argentí","definitiu","armada","derivat","himne","desplaçament","descarregar","calcular","cable","sentits","designar","deessa","bacteris","audiovisual","pur","despesa","fortuna","bizantí","coral","toc","tennis","porto","radi","expert","externa","arxipèlag","ferit","ma","sisè","panorama","experimentar","adquisició","priorat","pasqua","esborrar","frankfurt","tresor","obligació","correspondència","extern","valorar","assalt","curiós","negociar","esmentar","femella","convivència","preocupació","integrar","disparar","destruït","topònim","alliberar","assessor","tretze","islam","variació","sacre","resultant","gra","rellevància","esfera","guarnició","depressió","salvatge","significatiu","nas","nacionalisme","probabilitat","curiositat","vuitanta","estant","consorci","provocat","convocar","vinculat","concloure","mides","j","lligada","eficiència","avançada","vigilància","creuer","atorgar","terror","centenar","disminució","misteri","green","esquema","tremp","doctorat","matinada","pinta","duresa","rodatge","dialecte","dramàtica","batxillerat","eficàcia","pou","bella","muller","guanyadora","borbó","àudio","identificat","lleuger","vinya","anunciat","consideració","cotó","cipriniformes","re","assenyalar","prosa","rotació","sòlid","conversió","regent","fantàstic","túnel","sumar","trasllat","manuscrit","interessat","elevació","sorprenent","consistori","fang","espectador","os","golfes","especialitat","reputació","pseudònim","malalt","reprendre","java","harmonia","fita","teorema","geometria","exposar","receptor","investigar","activista","estimada","olímpic","narració","rehabilitació","originari","plantejar","financer","exclusiva","porc","negatiu","catòlic","afectat","inclusió","derivada","casc","immigració","navegador","delicte","vocació","diagnòstic","màrtir","mantega","basílica","molecular","urbanisme","adult","estimar","ginebra","mirall","emocional","tenor","disposat","racó","fixar","acordar","sagrada","teologia","ciutadella","terminal","baptista","info","denunciar","penal","ètica","domicili","dolç","linux","constitucional","organista","explorar","garriga","infantesa","tràfic","arqueològic","atendre","net","fum","exploració","aturada","minoria","testament","confusió","acceptat","excusa","triangle","maó","vigor","extraordinari","tipologia","girar","vescomte","acompanyament","proclamat","expulsió","comtessa","llança","experimental","investigador","raja","paella","oliva","enfocament","memòries","genial","discapacitat","ordenat","desnivell","musulmà","convencional","alumini","estudiat","periòdic","censura","import","feble","tossal","coincidir","demostració","teràpia","gastronomia","pavelló","traductor","imaginar","novetat","corredor","metre","nevera","gest","gallec","tir","centrat","blues","poderós","suspensió","adaptar","decadència","fabricar","cartogràfic","danès","obtenció","hoquei","seminari","passi","afrontar","sorprendre","contenir","trinitat","divulgació","màster","espectre","calefacció","abella","òptica","biologia","subministrament","portuguesa","comunicar","defecte","sortint","penjar","estranya","ml","esclat","aeri","brasiler","àvia","certificat","notar","foment","estadística","bossa","catorze","concili","vela","admissibilitat","examen","acadèmica","magnífic","après","tronc","bot","extra","respectar","atemptat","lesió","llistat","indi","consolidar","rodona","cereals","assessorament","atractiu","exigir","agulla","arizona","cornisa","veïna","experiment","bici","filial","suís","xerrada","influir","fabricant","mel","baró","infecció","aleta","qualitats","agrupació","postguerra","gros","crim","dosi","implicació","puntes","pastor","fusteria","perduda","aprenent","accessible","conservador","autobús","desembocadura","extracció","rescat","austríac","drac","psicologia","siluriformes","content","verb","ordenació","davanter","enquesta","bressol","moro","tocat","poblet","calent","beure","emmagatzematge","estrangera","accent","ribes","assistent","lucre","emoció","bretó","afició","revoltar","sindicat","emigrar","trencaclosques","marató","menció","militant","resident","climàtic","tragèdia","carib","sobrenom","comportar","guardiola","trofeu","postres","consistent","mèdic","itinerari","poma","ocupant","insecte","creença","prohibició","variar","expulsar","granja","despertar","impost","renovar","molècula","adopció","nul","amateur","síndrome","confirmat","empat","impressionant","connectat","jurídic","processó","magnètic","metodologia","mesquita","min","clàssiques","dèficit","samarreta","satisfacció","fibra","reportatge","avis","cadira","potenciar","llinatge","registrat","egipci","revolucionari","mercaderies","núvol","fetge","fidelitat","campus","companya","terratrèmol","gana","bus","ingrés","dedicació","focus","condemna","escocès","alternatiu","guardar","setze","mexicà","extens","marítim","ascensió","bola","emplaçament","descompte","recuperat","denúncia","centenari","atracció","afores","auxiliar","fotogràfic","sinònim","sabor","xoc","mora","instant","dibuixar","anvers","comfort","sensible","reconstruir","cessió","avaluar","estès","assegurat","decorat","cremar","interfície","desastre","paga","benvinguda","electricista","alcaldessa","guitarrista","secretaria","lleure","moto","natació","raïm","incident","plom","dissenyador","hongarès","prohibit","turca","pic","calci","miniatura","ressò","registrar","lliurement","regiment","aviació","protagonisme","convençut","groga","botànic","remunta","guarda","èmfasi","apreciar","teula","trimestre","feudal","carena","fuster","exposat","prevenir","escorça","clínica","eficient","almirall","tauler","fals","emprendre","tomàquet","sostenibilitat","sanitat","gravació","descendència","excursió","estratègic","horitzó","malta","saltar","burgesia","calma","revisar","contractació","barrera","factura","oposat","cala","dada","nerviós","ruptura","balanç","prevere","ramaderia","armat","assumpte","entrant","funcionari","reflexionar","ucraïnès","gemma","violoncel","mèrit","realisme","patronat","infraestructura","daurat","disminuir","càstig","brigada","euro","melodia","incidència","vil","productora","brava","textura","teòric","estalvi","vergonya","maquinària","liderat","parents","onada","defensor","negociació","vestir","visir","obligatori","solucionar","ampolla","jutjat","dolent","adolescent","flauta","pràctic","rostre","sofrir","rebuda","prohibir","captar","rugbi","cria","roure","manifestar","seda","paraguai","modificat","morter","dissoldre","renom","dictador","discriminació","ventall","càtedra","cc","capitalisme","simetria","bagdad","consolidació","fantasia","bloqueig","contractar","pressa","directiva","lima","localitzat","diputada","aplicat","meta","aïllament","anada","llana","demandes","fila","detecció","zeus","instància","confluència","tabac","navegar","contemplar","bonet","pròleg","pagès","amagat","aïllat","xic","fox","postura","mac","escriptori","virrei","llavor","ventura","corporal","marshall","indicat","instrucció","trenca","exacta","dramaturg","connectar","quilòmetre","ritual","barret","intèrpret","significar","determinació","entreteniment","immediat","cortesia","setè","dimissió","rendir","ballar","afirmació","celler","casanova","eta","beguda","consentiment","convergència","elegant","legió","prima","entusiasme","graduar","revelar","beca","ros","desgràcia","bombardeig","rigor","raval","primitiu","ensenya","marcador","deure","setmanal","privilegi","test","paràmetre","prioritat","cabal","cinturó","gramàtica","butxaca","sus","repartir","transcripció","mata","contactar","realista","ortografia","magistrat","volcà","saturn","oposar","teclat","fresca","duquessa","confirmació","restants","interí","diplomàtic","trencat","entès","borsa","canya","lampisteria","banys","lats","combinar","complement","assetjar","múscul","serp","llimona","guixaire","extreure","inspecció","degradació","perfecció","perillós","instrumental","altiplà","apoderar","rodar","caminant","astronomia","tallat","elit","autopista","actualitzat","malàisia","implementació","deures","suportar","escolta","sacrifici","comparar","solista","redactar","incapaç","fitxar","forçar","enzim","ciprínids","amagar","encant","pàtria","exclusió","dramàtic","arqueologia","acudir","discutir","ambaixada","cooperativa","despatx","fusionar","maduresa","clínic","precedent","episcopal","triple","escó","festivitat","beta","atletisme","simfonia","màgic","barana","patriarca","glòria","transportar","penya","silva","mural","morera","retard","quercus","bol","tapa","treballador","mensual","tecnològic","limitar","bou","preservar","nus","colonització","ratpenat","osca","estructural","atzar","bars","emissora","armament","crisis","formigó","sodi","pebre","setmanari","escalada","superficial","transparent","hort","controvèrsia","inventar","noruec","ocórrer","paciència","inserció","recollit","rioja","causant","nitrogen","mol","compostes","congregació","inspirar","fugida","assassí","llop","esment","continuat","falla","titularitat","ulleres","gilbert","justificar","dimitir","paratge","franklin","legítim","convenient","vocabulari","iva","prefectura","acta","par","perdó","joies","qualificació","odi","flamenc","ral","grapat","newton","febre","auditori","pollastre","bibliografia","córdoba","quint","volant","creta","boira","esquadra","ballet","nervis","dominació","combinat","tallada","cv","processament","got","clot","contractat","plasma","informatiu","pila","inscriure","regalar","vitamina","aixecament","coet","invenció","operador","eixample","efectuar","economista","lògic","tinta","parlamentari","sofert","semicircular","finançar","reglament","manipulació","abundància","interessar","cama","agrair","reflex","sagrat","gabinet","johnny","alerta","nocturn","llogaret","semblança","nu","fracassar","traïció","oblidat","avantguarda","trist","noces","matrícula","acumulació","foscor","pioner","voluntari","creatiu","raig","partidari","avisar","impremta","pintada","adjunt","media","detenció","atleta","convenció","dotzena","residencial","vèrtex","exhibició","convidar","netejar","fluid","nepal","correcció","desena","progressió","motlle","motivació","anarquista","recte","pantalons","transversal","embaràs","terrible","remei","admetre","centrar","socialisme","refugiar","corpus","devoció","carro","localitzar","fongs","humida","còmode","sorteig","creixen","dany","cobrar","descàrrega","nadó","adolescència","cine","rodó","traspàs","noranta","diòxid","atreure","criticar","coca","astrònom","embassament","venjança","criminal","combustió","violinista","dakota","esplendor","medicament","finances","faraó","vector","seleccionar","percussió","enterrament","estrès","piràmide","orgull","amat","infinit","visibilitat","defensiva","asiàtic","sonda","fortificació","orella","exportació","tim","peculiar","mentida","autònom","feminista","coordinador","procedir","anònim","aclarir","interval","suggerir","primàries","renúncia","romàntic","oració","supressió","valent","joia","mg","informàtic","petó","triangular","canadenc","fallida","préstec","butlla","segment","asteroide","lapse","currículum","notació","western","normalitat","refusar","originar","soc","calç","mecànic","màrqueting","miranda","mites","coberts","animar","adient","remodelació","trastorn","bengala","derivar","circumscripció","reproduir","algorisme","campana","promocionar","complert","mobilització","broma","abús","africana","conducció","dutxa","tanc","quota","cerebral","adhesió","pronunciat","enderrocar","anal","preferit","trio","entregar","passatge","far","crani","enamorat","trencament","firma","elemental","lunar","expedient","casino","fix","acusació","passejar","bacallà","greix","comissari","galàxia","explotar","casualitat","oblit","mexicana","telescopi","llençar","procedència","compatible","assassinar","votants","txec","gratis","culpable","proporcional","ciment","vassall","consola","filtre","labor","cursar","heretar","niu","tsar","cirurgia","saviesa","mediació","eclesiàstic","picada","profit","armeni","corregir","ètnia","aterratge","mobiliari","caos","hemisferi","rumb","fracció","vestuari","esclau","preservació","remarcar","fiable","assumpció","pesta","narrador","promotor","acusar","orfeó","guix","inclinació","sueca","jerarquia","monstre","imaginari","infern","software","digne","escàndol","designació","domèstic","guardó","regnar","fletxa","restablir","cohesió","proclamació","diferencial","plantar","absorció","recolzar","rendició","liderar","justa","bec","experimentat","manlleu","lah","diana","protectorat","basca","curtmetratge","governat","subfamília","tira","terrorisme","millorat","costar","desembarcar","pineda","confiar","oslo","cansat","empenta","bisbal","treva","presidir","alcaldia","previsió","poètic","manxa","prometre","nàixer","frontó","primari","evolucionar","dominat","recompensa","sanitari","amable","copiar","admiració","precipitació","apuntar","collita","cruïlla","exacte","regència","mosaic","arquebisbat","ascendir","explorador","obrer","privacitat","maternitat","certesa","desplegament","treballadora","feixista","inventor","carnet","email","làser","agraïment","senyoria","commemoració","cronologia","ascendència","desplaçar","folre","batre","virtuts","cava","propietària","gnu","botànica","simbòlic","invitació","emblema","tolerància","desús","vincle","jacint","porció","integritat","jurista","emmagatzemar","cassola","berber","preciós","parlada","lr","algues","conspiració","protagonitzar","ecològic","mariscal","nevada","resistent","borrell","automàtic","homònim","encontre","protestant","salts","parent","var","migració","mític","rapidesa","fixat","islàmica","clergat","trilogia","operar","evangeli","comoditat","divuit","perímetre","dimoni","compressió","recomanar","polonesa","modernitat","recomanació","abandonament","patent","consellera","url","cuinar","papal","racional","olla","substrat","festiu","apunt","vàlid","partícula","espiral","holandès","perpendicular","destacable","sindical","transformat","humil","immoble","humit","filologia","polígon","aprofitat","polar","projectar","baixant","saludable","cometre","múltiple","dispersió","genèric","comercialització","pantà","banca","atacant","aurora","aqüeducte","esclavitud","pelatge","increïble","prosperitat","verbal","ràbia","esportista","consort","decisiu","ferida","diagonal","inaugural","llicenciat","claredat","mons","excavació","addició","carnaval","tija","declivi","imprimir","glucosa","diversió","llunyà","mali","reemplaçar","llagostera","ibèric","estimació","dependent","bitllet","sistemàtica","calcària","babilònia","ventre","invertir","protector","acompanyant","batlle","superioritat","born","repetició","invisible","inevitable","afecte","tesis","esborrany","carter","nissaga","acostar","influent","submissió","comerciant","sac","partitura","cuir","arcades","ós","barca","llotja","aguantar","mola","nata","precís","acrònim","tele","detenir","innovador","inventat","òxid","pensió","jubilació","criatura","epidèmia","dotar","supervisió","seriós","oxidació","feixisme","quartet","afer","plànol","onades","determinant","llàstima","troballa","vestíbul","cabra","forçat","recipient","logotip","dolços","robatori","crit","rasa","enllaçar","rosegador","quim","diable","neutral","paradís","dotat","noció","israelià","arxidiòcesi","call","perseguir","baronia","orbital","diferenciar","alegre","saquejar","prestar","enregistrar","sagristia","commemorar","coherent","arena","ph","distribuir","tributari","decorar","gala","erosió","amplitud","residir","porteria","deutes","aprofundir","maquinari","equatorial","mortal","mercuri","adulta","presbiteri","lliçó","àtom","abordar","brut","àrbitre","experimentació","fantasma","ploma","comprometre","fluvial","sostenir","contestar","tortuga","hàbit","contundent","andalús","gespa","curiosa","espadanya","franquícia","infanta","prototip","ferm","subvenció","legalitat","irlandesa","modernisme","morfologia","gota","recaptar","moderat","frau","misèria","redactor","finalista","atlètic","lírica","indígena","esborrament","pecat","goma","submarí","arrebossat","icona","descomposició","facultats","tribal","disset","naturalista","muscular","regidoria","hereva","porxo","brutal","aixecat","unificació","pagat","leone","llapis","entesa","equipat","boix","erupció","robar","reaccionar","premier","ivori","allunyat","aliar","inscrit","gaèlic","difunt","serbi","consumidor","paràgraf","observador","pintades","tràmit","lliurat","apropar","cadàver","suplement","vaca","autodeterminació","tast","arreglar","venerat","relacionar","violació","viola","cul","patata","anècdota","lliura","alteració","funcionalitat","custòdia","descansar","salari","incertesa","faccions","flexible","urgència","reservat","entrenar","temperat","contrària","progressiu","certamen","argila","comunal","atlas","seient","geni","pica","predominant","exigent","cunyat","revelació","croada","demarcació","boig","consagració","escàs","islàmic","indicant","llenç","pedagogia","educar","suïcidi","miracle","annex","irlandesos","mortalitat","actualitzar","suprimir","elegir","implementar","latitud","complicitat","indicador","rastre","recaptació","incapacitat","facció","batalló","intermedi","sopa","atribuir","nominal","duració","circumstància","preferència","microones","robot","inspector","paradigma","compensació","ametlla","go","jurament","golejador","profeta","suite","hegemonia","mitges","obrera","pisa","codificació","condemnar","conveniència","normalització","excursionista","sonar","biodiversitat","repòs","prim","emperadriu","handbol","concentrar","fictici","reforç","camisa","coloració","presidencial","reformar","sofre","punk","bassa","catolicisme","gerent","respiració","pronunciar","lava","repàs","raonable","aristocràcia","quarter","degà","barrejar","dependre","circumferència","compromès","cocció","parer","terrorista","higiene","restant","senyorial","expresident","volts","suspendre","supermercat","vicari","joieria","legislatiu","cavitat","distintiu","bordeus","debatre","sonata","accessoris","forest","contingent","immersió","bizantina","patrona","jordà","bobby","pertinença","urani","estricte","qualificar","motociclisme","quinzena","debilitat","trucar","safata","goig","accessibilitat","conill","moll","modernització","guerrer","escalar","basar","reflectir","antologia","brillantor","posta","radar","governamental","sospita","llegendari","desdejuni","droga","plorar","pastoral","aficionat","justificació","margarita","jamaica","duel","emigració","reposar","fonament","encantat","palla","cívic","permanència","resolt","àlgebra","menuts","passadís","ironia","posicionament","farmacèutic","valer","abolició","dol","diagrama","budisme","corriol","aplicable","drap","coherència","escalfament","prefecte","mirador","validesa","conceptual","articulació","demòcrata","viatger","madame","ron","antena","soldà","brossa","country","historial","ressenya","comunisme","tutor","tennista","allargar","vuitè","enclavament","vesprada","tàctica","espòs","finalització","escissió","merda","sarsuela","timbre","acústica","sexualitat","tristesa","corporació","administrar","subespècie","bilingüe","saudita","asil","potassi","impossibilitat","consecutiu","prefix","ària","comunitari","canonge","espatlla","cromosoma","papallona","càlid","sequera","processador","cartera","bombers","baralla","taverna","cristall","sentimental","cacera","amfibis","tonalitat","miqueta","percebre","ballarina","senyalització","afany","homeopatia","poblament","cantata","inestabilitat","proposició","annexió","fuga","biològic","trentena","escapada","coordinar","bastida","multa","anatomia","granit","jutjar","esbrinar","cineasta","patins","enfortir","folklore","quadrangular","trucada","partició","coronació","completes","toro","esperanto","ornamentació","vulgar","davantera","cilindre","auge","acceleració","funeral","tia","nadiu","esparreguera","implicar","productivitat","pistola","maca","estómac","neoclàssic","bogeria","divinitat","variat","ferroviari","repercussió","neerlandesa","aturat","desigualtat","metabolisme","agressió","psicològic","refredar","armari","pascal","gola","loqui","lustrar","municipalitat","camió","favorit","indicació","portàtil","òptic","tracció","retòrica","fosa","endèmic","invent","expandir","precursor","morella","rematada","queixa","tertúlia","angular","lambert","divorci","impulsor","colomer","portalada","bravo","indispensable","proveir","dinàmic","floral","sepulcre","muntat","mineria","erigir","farcit","planxa","còmoda","càpsula","ascensor","flexibilitat","quars","notari","llicenciar","empremta","pretor","insistir","especialització","miler","revés","urgent","llacuna","alimentar","exiliat","emirat","correspondre","encreuament","suplent","planter","substitut","pan","malestar","fallar","grip","directiu","imminent","ganivet","ètnic","mariner","diploma","rec","predomini","vigilar","promès","avenç","tiberi","salvació","qualificat","defensiu","estalviar","àguila","certificació","inoblidable","diví","frenar","geologia","monopoli","mama","tirada","mini","meravella","cronista","metàfora","lingüista","dimonis","maniobra","tramuntana","genoma","cresta","duo","pesat","adreçat","adjectiu","pissarra","cíclids","posseir","desembarcament","activar","iris","elefant","gm","collada","embarassada","eterna","imposició","meravellós","elevar","esquelet","martell","contrasenya","rèptils","tortura","presentador","closca","tutela","metropolità","neboda","consumir","emocionant","dotació","puntual","ressonància","rivalitat","immens","recopilació","culminar","inca","solitud","assignar","gòbids","gendre","cera","caracteritzar","informal","denominar","candidata","bemoll","rescatar","lloctinent","cremat","trigar","patrocini","trista","massacre","vacant","phoenix","organitzador","capitalista","amanida","gelat","desfer","enfonsar","militància","allargat","traça","pedagog","paixà","sepultura","sintaxi","ordinari","tramvia","pronunciació","cec","nomenclatura","caserna","mantell","podi","gradual","educat","absent","fòssil","reclamació","ecologia","violent","sonor","mixt","chen","bèstia","edificar","caracas","monja","antropologia","rutina","puresa","cacau","compensar","pregària","compacte","satisfet","gendarmeria","usual","armadura","sender","adossat","sociologia","desè","cruel","insuficient","competitivitat","sufragi","àrtic","consegüent","conforme","arsenal","compàs","líquida","equipatge","solemne","pernil","originalitat","distingit","flama","oratori","magnesi","consistir","simulació","numeració","clarinet","activació","premiat","pesos","romanticisme","enriquir","homo","gramenet","caritat","polo","desambiguació","limitació","acordat","llargmetratge","constar","incursió","ornamental","gall","intimitat","angoixa","progressista","opus","màniga","paviment","veterinari","barat","industrialització","inusual","reciclatge","arqueòleg","batman","participatiu","avortament","influenciat","llenya","eixir","inútil","reg","atles","pretendent","preveure","misteriós","escull","desfeta","absurd","fisiologia","taca","asfalt","programar","viabilitat","estimular","advertir","mos","criat","folk","budista","marea","inquisició","plàstica","terminologia","telefonia","encert","proporcionat","rodalies","truita","refer","postgrau","animat","apropiat","luxemburguès","gimnàstica","acceptable","penetració","genètic","assignació","flanc","jubilat","olimpíada","alfa","revestiment","artesania","brou","comiat","cs","sanció","citació","màscara","ansietat","evacuació","imitació","fossa","necròpolis","judaisme","exactitud","importar","plaga","hoste","temor","dubtar","pelegrinatge","etimologia","pactar","fermentació","teòleg","genoll","concretar","coincidència","constructor","patrimonial","seure","injecció","caçar","especulació","iniciació","esprint","sensibilització","importació","munició","intercanviar","etern","valentia","tropa","racisme","intersecció","competent","datació","demogràfic","danesa","allotjar","associar","directori","rèplica","raonament","rierol","maco","otomana","brasilera","homosexual","accelerar","cartró","trompeta","íntim","ambició","bloquejar","impecable","tor","deduir","inèdit","ràfec","prior","botí","peó","envelliment","consistència","lèxic","seguidor","proliferació","ànec","documentar","cru","mossèn","pedrera","ordenada","logo","bessons","austeritat","cànon","opcional","neolític","reorganització","mail","autonòmic","daus","admès","verificar","fris","admissió","llicenciatura","innocent","altures","dot","guanys","ambiciós","penetrar","requisit","cometes","aroma","tomb","envergadura","arxiduc","cercador","novena","copyright","arles","savi","tacte","conviure","bridge","tenda","lleial","restringit","innocència","saqueig","encendre","neutralitat","interrupció","respirar","zinc","divers","yuan","rajola","deteriorament","taxi","panzer","encapçalar","filosòfic","pirata","agut","tastar","ficar","letó","atraure","parat","vinagre","ratlla","pòstum","adéu","detectiu","graella","cabuda","revers","exponent","corresponsal","fundadora","legitimitat","visualització","manipular","cuidar","escassetat","aresta","estoc","constatar","unificar","huracà","obediència","erudit","elegància","glacera","weber","excessiu","preferir","insígnia","potable","olivera","agregat","menyspreu","bullir","caçador","destinar","obstacle","telefilm","vacuna","imam","node","enciclopèdic","nombrós","filòleg","reixa","inconvenient","búlgar","simpatia","detallat","orgànic","subtropical","desfilada","vitalitat","inflació","protestar","tendresa","pipí","hindú","acabament","xat","gimnàs","conformitat","comparable","cimera","mitjanit","vel","rar","graduació","nòrdic","compilació","humanista","fràgil","retenir","jugadora","cascada","coeficient","veterà","cretaci","canceller","mag","tell","cabina","olives","recital","contradicció","orador","apostar","soterrani","tambor","ajustar","predir","simbolisme","aritmètica","làmina","baixista","àpat","dens","lleu","vigència","fractura","tribuna","propagació","retallada","enveja","retre","plus","assetjament","captivitat","iconografia","ascendent","alto","senyoriu","representatiu","berna","homosexualitat","enginy","estètic","ignorància","polinomi","inconscient","creient","disfrutar","humanitats","àgil","concentrat","bala","historiografia","ecosistema","alçar","caminada","cia","bru","especificar","autogovern","faceta","canyella","sofà","mahoma","electró","àlies","martiri","formular","orina","abstracte","reestructuració","perjudici","sufix","concebre","mod","emblemàtic","masclista","configurar","desacord","temàtic","multiplicació","diferenciació","exigència","diplomàtica","sensor","èpica","ruïna","solo","mandíbula","datar","uruguaià","pòrtic","abadessa","tramitació","claret","formulació","ministra","dj","murphy","vençut","regadiu","pastissos","necessitar","transferir","bruixa","efectivitat","engegar","llogar","manar","cartografia","missioner","jesuïta","clausura","subgrup","rosegadors","agrupar","fleca","restricció","cripta","fiabilitat","autoritzat","llis","gr","incert","credibilitat","laberint","bust","lluminositat","ferrocarrils","cosina","contraposició","xemeneia","proa","prominent","descobridor","novè","pinya","tipografia","plan","planificar","heretat","inflamació","confecció","verí","gallina","ritus","examinar","tuberculosi","prostitució","regularitat","invers","tèrmic","perenne","reparar","mongol","investidura","cometa","fertilitat","alterar","ordi","motivar","dors","clorur","cremada","hostil","extint","neptú","aterrar","requerit","indirecta","dinosaure","batejar","senzillesa","germànic","adjacent","lectora","diabetis","calibre","autobiografia","bautista","escombraries","cabdill","calçat","consonant","milícia","voltatge","pics","convicció","lligar","rata","logística","pedagògic","autovia","puta","conservant","coratge","sever","lladre","gremi","triomfar","preocupat","trampa","cucs","desgast","pietat","gasolina","decoratiu","autoescola","vulnerabilitat","compositora","sultanat","finit","singularitat","estimulant","felicitar","fixació","desplegar","fusell","criar","motocicleta","fèrtil","adequació","croat","disturbis","computació","marxista","ullada","carnestoltes","ètic","nan","globalització","presumpte","productiu","tirador","matança","pulmonar","laguna","atòmic","tes","batuda","sulfat","carril","nervi","banqueta","assegurança","feminisme","prehistòria","ram","ramat","tova","monitor","bales","fatal","contrapunt","fumar","sogre","confrontació","inundació","madura","amenaçar","particularitat","enhorabona","abandó","paradoxa","maqueta","embarcació","creuat","omega","ingredient","harmònica","panxa","entusiasta","constructiu","genocidi","substancial","interrompre","autenticitat","salva","confessar","ira","musa","afinitat","esmena","predicció","anuari","contracció","passaport","malik","represa","subscripció","fornícula","similitud","alcorà","extracte","autoritzar","pólvora","maneig","alarma","hivernacle","argumentar","superació","arrencar","firmar","simplicitat","ampit","artesanal","retallar","pits","arbust","frare","panell","captació","corall","holandesa","recreació","amistós","desviació","helicòpter","anotar","apte","generador","mansió","cintura","mentalitat","subtil","contenidor","transcendència","desintegració","baríton","penjant","ultramar","pànic","implantar","embrió","enter","burton","raspall","afluència","suggeriment","neutre","rap","indiscutible","acudit","ozó","barba","atrapat","duet","viable","amical","maquillatge","obsessió","txad","ritu","seny","recurrent","nazisme","unitari","sòcol","intestí","puny","aplegar","bombolla","alimentari","lituà","identificador","estímul","competitiu","còlera","mètrica","feix","imitar","horda","franciscà","bolívar","ovella","fàrmac","nina","modest","quotidià","escenografia","cuiner","berenar","secta","grava","lambda","arrencada","onda","fotografiar","inexistent","reproductor","devolució","arle","inestable","solana","fosfat","gastar","malnom","porno","xeic","benedictí","regeneració","cosir","semestre","maternal","generalitzat","cloenda","deformació","dèbil","tecla","segregació","mercantil","reflectit","menut","caseta","desafiament","escapament","abric","ridícul","forja","hostal","patinatge","didàctic","insurrecció","escalfar","reeixit","empatar","sànscrit","promocional","vàlvula","venedor","abstracció","holocaust","practicant","recompte","albergar","rereguarda","hemeroteca","fitxatge","aliè","assagista","user","plebs","abdomen","borda","galera","clàusula","despertador","cargol","formatiu","castigar","tràgic","núvia","literal","delicat","torreta","colesterol","salmó","lluitador","reorganitzar","tou","conformar","sastre","prada","litúrgia","indumentària","emergent","tigre","coco","núpcies","picant","espiritualitat","tarannà","mudar","sabater","celta","picat","crucial","visca","lament","enganxar","ras","boxa","infermera","estirar","mutació","barbacoa","liberalisme","caudal","soviet","detriment","negat","hèlix","descartar","mausoleu","apogeu","audició","acumular","rectificació","procurador","enfonsament","planejar","capitell","llorer","subcampió","generositat","adjudicació","empleat","espina","absorbir","comunió","xip","platí","fallada","dípter","dames","passejada","subhasta","gestació","engany","califat","contar","oïda","persistent","funerari","sergent","maxwell","vocalista","subdivisió","apache","fòsfor","vescomtat","exprés","flotant","autoestima","minimitzar","drenatge","parèntesi","vermellós","magnànim","pausa","indemnització","maduració","fre","híbrid","silici","inflexió","khanat","derivació","mencionat","honorari","cabana","confessió","desigual","indignació","foguera","cofundador","julivert","subterrani","extermini","decimal","cérvol","enamorada","anarquisme","exiliar","suspès","oportú","pestanya","argolla","valuós","internament","xassís","diner","consolat","benedicció","gual","collons","bondat","capitular","optimisme","avantpassat","blindatge","ventilació","adversari","ester","seqüela","bastó","íntima","orientar","habitant","porpra","prosperar","primats","aproximat","sàtira","iogurt","abstenció","dual","cregut","privilegiat","racial","musell","mascota","tauleta","activisme","perifèria","conrear","plenitud","reviure","aparador","evacuar","tripartit","let","òptim","relativitat","conqueridor","esbarjo","viatjant","reconciliació","estalvis","jurar","canalla","enganxat","ratllat","infinitat","transbordador","coordinat","amfiteatre","gruixut","senderisme","tarn","dilució","bibliotecari","xiquet","alè","coronar","vivenda","significació","rectoria","sarcòfag","síndic","tonyina","confraria","falange","pretext","acoblament","apòstol","residu","sabó","resurrecció","dent","digestiu","proveïdor","fon","injustícia","maleta","segrest","cansament","atrapar","parentiu","ponència","embarcar","coixí","ferradura","aconsellar","continuant","cola","espia","guineu","mamífer","vetllar","carbonat","subsòl","curar","mill","cl","cúmul","contraure","abdicar","hidràulica","adoptant","personalitzat","davallada","rosat","indiferent","salat","vigilant","cooperatiu","cinètica","motxilla","pressionar","relaxant","llest","escocesa","cendra","abolir","karen","horror","cultivar","joguina","seguici","alpí","grandesa","radial","interactiu","heli","reactor","insistència","calaix","bolet","capsa","paleolític","nutrició","multinacional","maia","portaavions","referir","forquilla","acomiadar","geògraf","idèntic","arranjament","natiu","guiar","insular","complot","escuma","incompliment","infermeria","pessic","enganyar","geològic","constituent","salutació","enamorar","esquadró","emèrit","abreujat","diamant","pulmó","graduat","farmacèutica","melmelada","glacial","diaca","mandra","fonètica","celebrant","madeira","barrejat","florir","motllura","nostàlgia","beisbol","supervivent","contenció","garatge","emancipació","nasal","dòlar","poetessa","taquilla","especialitzar","fbi","negació","hostilitat","surrealista","cullerada","meditació","comissionat","nebulosa","verdura","supervisar","dl","consecució","popularitzar","opinar","obvi","fracassat","allegro","mat","balança","mobilitzar","provisions","heroïna","veracitat","cub","revenja","entramat","remuntar","espionatge","coreografia","anunciació","doblatge","mesurat","consolida","encesa","peninsular","resumir","assoliment","mànec","ferotge","invertit","eco","toxicitat","maillot","admirar","pinus","abonar","germanastre","passiva","tassa","multiplicar","rugby","tallant","requerir","assentar","fascinant","capvespre","cisterna","enigma","lligam","dictar","primordial","rem","jardineria","cobra","subscriure","optimista","paròdia","patologia","muntanyós","advocada","calvari","mosca","optimitzar","psicòleg","delimitat","panteó","nana","brot","parra","intriga","amplària","cronològic","rerefons","palanca","catàstrofe","contralt","assabentar","opressió","nedar","retrocés","respectat","filera","tòxic","aeronau","subsistència","epítet","imponent","pisces","vulnerable","carpeta","orgullós","piqué","tònica","pala","bambú","repartit","ressaltar","tridimensional","agraït","vestimenta","pretensió","tòpic","harper","narratiu","romanesa","compresa","precoç","primogènit","oracle","majúscula","temptació","gelosia","immillorable","secular","contraatac","viver","status","mut","vorera","encunyar","carnisseria","adscrit","rectangle","dinou","deficiència","lamentable","travessia","complementar","flash","tumor","cordó","gravador","emissor","filmar","celeste","fragmentació","banyera","suro","cursiva","amnistia","orquestral","balneari","fondo","dormitori","mística","llauna","desencadenar","extingir","marroquí","factoria","llom","agitació","irritable","interferència","assimilació","desviar","fatiga","comprimit","sanguini","missatger","polèmic","lli","enfonsat","aïllar","desesperació","ensenyança","encertat","gorra","curvatura","vandalisme","apassionat","llebre","congost","assumit","refugiat","propulsió","simfònic","excavar","calculat","deserts","mercader","verificació","ió","insulina","calze","tio","fricció","amfitrió","buc","cinquantena","hàbil","extingit","colpejar","acusada","voleibol","insuficiència","fiord","numèric","rocafort","discret","penis","rampa","mutu","teixidor","reconquesta","acostament","atenenc","associatiu","destacament","banya","empènyer","mocador","renal","gallego","correlació","grafia","plecòpter","binari","ucraïnesa","traspassar","amfibi","reclutar","escorta","inesperat","groguenc","gesta","efímer","equivalència","fondre","bit","pany","pebrot","estança","plantació","repassar","nínxol","lluminós","pescar","diocesà","internat","pirateria","prompte","arterial","kurd","links","microscopi","lot","aristòcrata","itinerant","retardar","timpà","bústia","estrofa","titella","rendibilitat","símptoma","ignorar","deliciós","instaurar","dental","marginal","massatge","bat","alumna","vivent","desordre","silueta","antecessor","mencionar","ocasionar","articular","cafeteria","elector","anàleg","medicació","brooks","acreditació","comptabilitat","anella","muda","nocions","càmping","incipient","malvat","retrocedir","bari","portador","revisat","madur","ocultar","vainilla","compatibilitat","agreujant","auditoria","alfabètic","comissaria","loir","estrada","desitjar","calçada","gauss","bacteri","emilia","arrossegar","consagrar","capadòcia","llevar","telenotícies","inèrcia","llosa","glaç","emprenedor","decepció","caramel","casta","incorrecte","longitudinal","estàtica","publicitari","túnica","corral","explícit","cullera","preliminar","caracterització","agressiu","crueltat","periodicitat","alineació","desenllaç","muntada","mesurament","pagesia","desempat","admissible","enterrar","níquel","bis","deïtat","deixalles","poligonal","gramatical","làpida","rigorós","unilateral","tempo","analogia","finlandès","comestible","remot","bugaderia","ratificar","rentar","fong","refrigeració","xut","pronòstic","yi","pota","ultra","sot","toponímia","precaució","llera","inclinat","ocult","semifinal","metròpoli","recopilar","palestí","precarietat","queviures","hereditari","immunitat","acostumat","sospitós","nacho","improvisació","gelatina","escultòric","tresorer","acceptant","optimització","palmer","dinamo","odissea","pescador","esgotat","frustració","inquietud","allau","pera","falda","passejant","picar","conclave","sobres","mestratge","confiat","deposar","spa","arrest","empatia","míssil","sinagoga","entretingut","gènesi","contreure","sofriment","controlador","immunitari","pessebre","enderrocament","desembocar","mer","privatització","fot","assolar","cartutx","àliga","ds","subsistir","ponce","vedella","empresonament","balustrada","caldera","gata","descarregat","supremacia","guerrilla","jaqueta","sarajevo","topologia","thriller","allunyar","ploure","tapar","ase","impressionat","minúscula","humilitat","romaní","preferent","descontentament","caixmir","retenció","prolongació","contrabaix","anunciant","ofrena","arcada","subconjunt","contorn","misericòrdia","gimnasta","calvados","bromera","lleig","eventual","moble","litre","amorós","indiferència","dialectal","formalitzar","espectral","desobediència","instantània","estela","negreta","lavabo","alzina","auto","fermesa","acollidor","ortodox","fonda","prolífic","guaita","destinatari","amoníac","especificació","menta","arpa","dièsel","ballarí","analitzat","petjada","desagradable","reedició","assetjat","classicisme","meteorologia","portella","bibliogràfic","aparellament","sindicalista","sistemàtic","ancestral","suprimit","mus","clor","errada","vertader","comercialitzar","ancià","bufa","rotonda","contrarestar","efímera","ideari","predicar","idear","callar","traure","resclosa","casual","banquer","clergue","acurat","combatent","ratxa","embotits","adveniment","conjunció","elisa","oasi","amir","most","cessar","lev","olimpíades","alçament","plutó","romanç","frens","teulat","armistici","entrevistar","vals","intestinal","nawab","sard","metralladora","ingesta","pergamí","licor","eternitat","decretar","inseguretat","secreció","terapèutica","simbologia","succés","xa","debutant","oponent","beneficiar","dipositar","professionalitat","acomiadament","qüestionar","agrari","antigen","seven","zoo","remenar","afiliació","tendre","ajuntar","sonoritat","passiu","conducte","herbàcia","hormona","accidental","calb","processar","informant","personalitzar","inducció","entrenat","copiat","floració","simpàtic","controvertit","enteniment","oda","pam","iranià","senglar","abraçar","equitat","dinamisme","explosiu","robòtica","marxant","papir","xef","notorietat","veronica","apart","padró","incondicional","generós","enlairament","cadí","maledicció","faixa","soldadura","ratificat","divulgar","bioquímica","pastanaga","naturalitat","ego","digitalització","clade","bucle","aspirant","bankia","aliatge","destitució","adoració","carlina","esmalt","exhibir","regulador","sulfur","banquet","simplificar","astronòmic","rupestre","violeta","fetus","triga","manganès","lleva","preocupant","obesitat","modulació","volcànic","retratar","seljúcida","estuari","curació","bombardejar","tos","orfe","aspiració","soluble","cessament","perdonar","anotació","vinil","trobador","àtic","matrimonial","ignorant","guitar","mona","desocupat","esbós","facturació","disminuït","trompa","digestió","acaballes","confort","aguiló","palmera","somiar","trepitjar","bakú","piramidal","estepa","rigidesa","sida","acidesa","cuc","perfum","assaltar","comestibles","rho","gras","previsible","congelació","clip","marxisme","sàtrapa","associativa","barraca","malmès","minerva","canari","pluralitat","liquidació","palès","municions","perla","atzur","espelma","desconfiança","atribució","tapat","aquàtic","reprimir","antecedent","eslovè","aperitiu","matinal","grat","relaxació","padrí","matern","frescor","emboscada","inserir","signant","adoptiu","descendir","tintoreria","saludar","verdader","divorciar","atribut","addicció","instint","lactància","sahib","distant","aranya","pontificat","cambrer","tàndem","plec","waterpolo","heràldica","pròrroga","batut","cuirassat","encoratjar","popa","manat","estimulació","subclasse","bruc","peatge","sociòleg","cítrics","om","manta","andorrana","cosmopolita","judes","vertebral","pastura","oboè","susceptible","quocient","internacionalització","llibreta","balena","traçar","vellesa","verola","plegar","bíblic","prudència","terminació","rentat","evangelista","margalida","ensenyant","ecologista","gastronòmic","guany","antropòleg","hipermercat","rebaixar","naixent","illot","colze","motí","patrulla","variabilitat","malària","electorat","quintet","musicòleg","ajust","comboi","pebrots","regust","subministrar","recessió","farga","xocar","laic","rètol","libre","vibracions","truc","visigot","xai","temptativa","artefacte","incomparable","corb","sintetitzar","sínode","cartaginès","crioll","afectació","suspens","infart","idoni","escletxa","baptisme","encarar","drive","pandanus","ambigüitat","cautxú","biomassa","relíquia","alqueria","acres","molestar","ebullició","api","contemplació","macedoni","comprovació","entrepà","turista","regnant","exponencial","moderació","injust","saturació","mestressa","paràlisi","hipoteca","vichy","geòleg","acústic","semàntica","substantiu","marquesa","prosseguir","cerimonial","transsepte","clos","remake","capçada","apassionant","discoteca","perfeccionar","analògic","persistència","ferir","quarantena","amarg","espot","biòleg","fluïdesa","calcita","delegada","devesa","homicidi","programador","profunditats","baluard","polivalent","metafísica","novell","etanol","anglosaxó","federalisme","geomètric","castellano","regressió","ancestre","llamp","declinar","infracció","tarifa","difós","obeir","estadístic","alfabetització","significant","vena","preludi","pneumònia","alternança","pròstata","premissa","ubicar","ioga","aguilera","instructor","benestant","provisió","hidràulic","comprensible","intuïció","convergent","vanessa","açores","totxo","contesa","degustació","instrumentació","àries","eslògan","timó","apocalipsi","notificació","ocular","telecomunicació","islandès","pertinent","vibració","arrodonit","empresonar","reclutament","rendible","rumor","iaia","surf","emotiu","dilema","teló","contrafort","desforestació","aforament","heretgia","diplomàcia","retir","ventral","atent","rígid","carnívors","místic","vetllada","fluix","meridià","arboç","conquistar","preocupar","dossier","ordenament","suburbi","navegable","autodidacta","bear","eslovac","collar","gradient","topografia","equilibrat","liti","ordenança","guardapols","intensiu","computacional","clandestinitat","soltera","igualar","impressor","capitulació","sensorial","encaixar","hindi","confós","metadades","gimnàstic","rocós","coneixedor","satíric","desconeixement","pelegrí","corporatiu","retina","sincer","donatiu","nora","parany","modular","emergir","majestat","aparcar","boicot","taulell","acreditar","cremallera","llaç","acre","jou","agilitat","indirecte","lluir","induir","juràssic","fossat","cassó","vetlla","encantar","carreu","poliesportiu","veneració","cras","comptable","basal","temperament","malson","culminació","bac","exportar","sabateria","urna","premiar","sobtat","demolició","refracció","esgrima","afecció","aeròdrom","porcellana","còdex","nimfa","suïcida","volada","sabana","patrocinador","clavegueram","consultor","eclipsi","monòleg","extraterrestre","suor","esplèndid","evaporació","fragilitat","sílex","fotre","subtítol","refredament","boda","intermediari","complementari","germanor","educador","oval","pudor","sospitar","romanent","rima","excitació","deficient","biogràfic","sobra","fallit","vigília","facial","abatut","endevinar","seduir","surrealisme","mentor","alberg","madrona","costura","recaure","figuera","asseure","dissolvent","encomanar","estafa","bretxa","assequible","subgènere","apagar","embolcall","ofensiu","falcó","activat","simplificació","excloure","senecio","ban","cortina","pietós","kremlin","robust","depuració","danyar","tieta","adreçar","enderroc","conformació","medicinal","pinzell","abreviatura","instauració","cristiano","esgotament","respiratori","desmuntar","estol","encès","dialèctica","tauró","memorable","aerolínia","escalfor","rat","autocar","cantonal","majordom","pigment","sinceritat","hl","profetes","contractada","homogeni","venjar","rull","litúrgic","quadra","viral","boja","profecia","xicot","envoltar","prototipus","diagnosticar","secessió","subordinat","prudent","periodístic","artèria","delimitació","desavantatge","sorda","tutorial","geodèsic","unix","apogon","genealogia","ajustat","pedestal","ocasional","rebaixa","falsedat","impunitat","arbitratge","confidencialitat","agave","baba","sigma","deportació","tina","turbina","sègol","paladar","compassió","tangent","pulla","portell","decantar","tona","gàbia","hexagonal","apartar","cònica","abastar","coenzim","eocè","sintonia","porus","casquet","arameu","plet","polpa","imparable","mico","modernitzar","fascinació","boví","compatriota","enverinat","hipotètic","mascarell","glàndula","ramal","repoblació","dau","cirera","fotosíntesi","mancança","simular","istme","manejar","polarització","despoblat","precisar","cooperar","musaranya","topar","vermut","esquirol","plàtan","anonimat","residual","sabre","apèndix","nàutic","tsunami","bai","pe","condecoració","secretariat","faldilla","ret","destresa","prunus","automobilisme","desterrat","subjacent","factible","pallissa","pensador","flaix","cast","largo","ronyó","disfressa","pizza","rabí","incidir","ovari","comandar","aconsellable","manufactura","arxiduquessa","soja","arcaic","ophrys","evolutiu","estendard","tars","vassallatge","reialesa","plomatge","cadet","denominador","arxiver","perfumeria","sèrum","exhaustiu","moliner","honestedat","fissió","arrelat","improbable","marisc","miserable","orografia","pacifista","íntegre","rovell","servent","subratllar","terrissa","prisma","resina","peruà","intolerància","papat","socialització","travesser","xerrar","diafragma","collir","impactar","feblesa","detector","votant","veredicte","acompliment","burla","forense","desitjable","esbart","vehicular","quer","intrigues","cangur","vascular","fideus","degustar","trivial","astronauta","marcial","habitar","catalitzador","carrosseria","sext","vincular","tiroteig","burgès","reclam","involucrar","filferro","socors","màfia","antiaeri","delicadesa","maltractament","contraban","fax","carbassa","micròfon","recrear","harmònic","inquietant","escènic","santedat","abastament","martini","catifa","albanès","ceràmic","croata","entreveure","psi","escalinata","circus","cansada","atri","eufòria","lotus","mercaderia","aeronàutica","inofensiu","abdominal","televisor","nadir","cilíndric","ràtio","embolicat","marsupial","salinitat","hemoglobina","arca","usurpador","empitjorar","perjudicar","congelats","lleixiu","pretemporada","imperialisme","aspirar","obac","jungla","tap","pivot","comptador","molls","escepticisme","inflorescència","taxonomia","evasió","esclava","biaix","úter","impressionar","projectil","suavitat","genitals","utopia","indicatiu","creïble","vietnamita","traïdor","impotència","blindat","tro","filmació","desafiar","obsolet","contesta","irònic","dinamitzar","validació","apartheid","unànime","opereta","clarence","disfressat","dominic","diarrea","hispano","burocràcia","represàlia","eslau","dormint","querella","arsènic","prostituta","aventurer","creuada","incentivar","safareig","ok","inherent","termodinàmica","nedador","humorista","regar","cansalada","excursionisme","criptografia","comitiva","analista","ganxet","carlí","modelar","genet","mantinguda","radiofònic","visat","preliminars","reunificació","corrosió","grafit","intacte","transcórrer","bombarder","desxifrar","costaner","revolt","hinduisme","expressionisme","pregar","fraternitat","deposició","donzella","alterat","confeccionar","prehistòric","rom","peregrinació","llanterna","desocupació","perjudicial","enciam","baga","monoclínic","figurar","merèixer","braga","fonema","capitoli","bei","exaltació","sacrificar","sauna","destral","cricètids","abdicació","progressar","rosada","assecar","incompatible","comprador","focal","tràiler","miocè","xarop","vinguda","argumentació","humanisme","exempció","enriquiment","estuc","condensació","fragata","plenari","midó","fart","tàctil","instar","interromput","reelecció","cactus","excrements","vast","novela","galeta","licitació","atol","escampar","interferir","declarant","terracota","aplaudiments","acreditat","mancat","gitana","cognitiu","especular","torsió","ambulància","feinada","hipocresia","danyat","brasa","embolic","eclèctic","rai","grifó","sintètic","teleosti","àpex","dispersar","dictat","brunet","dubtós","entaulament","hidròxid","insult","verdós","fortificar","caravana","hebrea","terapèutic","artròpodes","avorrit","distorsió","enfocar","candela","categorització","batista","navili","malla","gluten","exempt","atrevit","jurisprudència","electromagnètic","brutícia","coautor","convenciment","penitència","impressora","desviament","bielorús","iraquià","incendiar","connectivitat","judo","xapa","titani","inhibició","teixir","cardíac","admirable","marcgravi","estival","preferible","zoologia","senyoreta","latent","tòrax","estabilitzar","automatització","pallasso","expressivitat","senda","pregó","bessó","mecanització","assimilar","servitud","meteorològic","participi","compareixença","gastat","tirania","benjamí","morro","tríptic","wadi","anarquia","epístola","safrà","calmar","fregit","fènix","civada","farigola","guapo","pornografia","puré","predicador","intermitent","denunciant","vinculant","prémer","fada","condicionament","congelat","retòric","planer","condicionar","mostreig","solstici","demo","irreversible","sembrar","basilical","mania","estatge","intoxicació","letal","collage","patriarcal","benvingut","locomotora","coreògraf","legalització","infusió","taló","cocaïna","lila","vessar","espès","reobrir","avançament","clariana","abisme","dolmen","alleujar","artemisia","facsímil","racista","cardiovascular","assessora","paritat","magrana","nòmina","amoni","ventilador","desesperat","dolçor","adherir","nigra","eròtic","primat","arreglat","xulo","comentarista","concurrència","plistocè","infraroig","fulletó","inacabat","superposició","associacionisme","paràsit","reialme","ídol","agressivitat","intensificar","criada","ministerial","requeriment","violar","comparatiu","condicional","veneçolà","sufocar","desequilibri","promontori","entrevistat","cranc","felicitació","provenir","conjugació","dedicatòria","reactiu","implacable","forjar","bateig","perllongar","llibertari","habilitar","passatger","naufragi","faula","estrat","loteria","plujós","supòsit","declinació","flexió","lluentor","reformista","sor","encaix","sobretaula","vet","validar","victoriós","èxode","clientela","olfacte","isòtop","furgoneta","ressorgiment","merino","grua","vampir","vici","prevalença","bagatge","eqüestre","compartiment","proletariat","trinquet","celestial","mitjons","manilles","qüestionari","admirador","alabastre","historieta","aminoàcid","miner","milla","inactiu","amour","penúltima","pastes","frustrat","epicentre","predisposició","cinglera","polze","esclavatge","sandy","espantar","barber","exagerat","casolà","rebot","radiant","paràbola","rectificar","nunci","destructor","pega","àcida","aïllant","fuselatge","whisky","instituir","xifrat","basset","colorant","acampar","enfortiment","molla","brigadier","bicolor","pentinat","formidable","excentricitat","tort","solc","somerset","germandat","expectació","led","llavi","aleatori","indefinit","paracaigudes","pronom","sincronització","sociolingüística","cúria","carcassa","sublim","rana","presenciar","xou","natalitat","pantaló","reporter","indici","hepatitis","citoplasma","radioactivitat","immortalitat","anís","babel","refinat","pupil","arrendament","alfil","adjudicar","absolutisme","expo","lesionat","esculpit","sirena","veneciana","crom","abonament","sobrepassar","euphorbia","trasplantament","filtrar","collaret","beneficiat","restitució","acordió","horrible","elasticitat","llibreter","lledó","predicació","paio","exjugador","interaccionar","antagonista","esquivar","cuidat","bóta","carreró","cabaret","filtració","estella","eminent","elogi","biga","psiquiatre","acampada","monàrquic","eradicar","matricular","rpm","humorístic","llaüt","inoxidable","purificació","agregar","pèndol","petxina","irrigació","ur","restringir","cadència","provençal","anomalia","caricatura","paleontologia","batedora","afiliar","aquari","insígnies","desmantellament","card","vial","irracional","mix","vistiplau","devastar","opositor","conseqüent","tibetà","mucosa","zel","emigrat","volador","corregit","erecció","tisores","ganxo","saxo","biògraf","mono","irrupció","naixença","canut","promulgació","monetari","trombó","embranzida","bla","incomplet","objectivitat","aglomeració","doblar","píxel","dietari","objecció","paternitat","fiança","decaure","brau","justificat","maduixa","enunciat","parisenc","interactuar","legat","termal","camperol","mosquit","torrat","aquila","salvia","mànega","consumit","quotidianitat","pico","mitològic","canalització","altea","magma","gestapo","etíop","lligadura","circumdant","planetari","psiquiàtric","tau","patrici","ratificació","prodigi","atmosfèric","patern","elèctrode","apropiació","brisa","litigi","tàcit","bolxevic","colonialisme","petar","gravitacional","rifle","rematar","farsa","longevitat","buidar","cosmologia","regir","naturalisme","mediador","ostentar","caragol","refredat","bebè","motriu","corbat","carret","innovar","tàctic","accelerador","sinistre","pub","argot","inhibidor","interlocutor","crosta","càsting","xicota","distreure","regna","platejat","enganxada","prescripció","rústic","gitano","rama","enllaçat","desallotjament","kart","coreana","concórrer","exquisit","antisemitisme","ostatge","solvència","cruixent","subjectiu","còmplice","tímid","eremita","tità","balada","confiscar","beatificació","mostassa","fúria","cementeri","padrins","transcendent","llangardaix","gramàtic","molar","abatre","encarnació","anelles","carpa","persistir","dispers","carregador","modelatge","begut","sensibilitzar","persuadir","assecadora","rococó","incòmode","escac","marihuana","endemisme","vibrant","congelador","medalló","reposició","ortodòxia","vespres","dutxes","venerable","benzina","replicació","influenciar","bufet","oferiment","competidor","migjorn","esquerda","arcàngel","textual","conopial","reafirmar","swing","contrastar","divisòria","retallat","reconciliar","perpetu","nèctar","calat","assolellat","lleugeresa","pontífex","curie","cereal","corbata","recitatiu","decebut","compaginar","viuda","erotisme","micro","zoom","articulat","disgust","bufeta","uniformitat","pertorbació","dong","xalet","arrestar","pipa","martinet","radioactiu","carolingi","vertigen","nosa","destituir","concòrdia","gres","discreció","delaware","ingestió","samurai","apropament","nexe","psicoanàlisi","hipertensió","envoltant","galega","dejuni","gelea","inactivitat","cornet","imatgeria","serenitat","minvar","tem","delimitar","versàtil","sioux","culpabilitat","sobrenatural","magnat","subcontinent","estèril","decreixent","fúnebre","monsieur","respectuós","fast","dogma","distracció","espontani","talaia","llombard","llunyania","butaca","rosca","beina","revetlla","habitable","compilador","nòmada","reemplaçament","accionista","estàtic","leucèmia","tango","diversificació","forca","jet","pin","canonada","espinal","arrelament","acomplir","saba","autoritari","tinença","alertar","desactivar","muntant","imperatiu","amelia","corretja","seducció","convincent","falgueres","compendi","medusa","incitar","basquetbol","trampolí","farciment","inferioritat","virtuós","amagatall","cuixa","narrar","tundra","yin","pancarta","bosó","bastió","contrapartida","oca","polir","rebost","calculadora","artífex","llautó","triàsic","lavabos","espín","verema","escorxador","cabals","pistó","mezzosoprano","expressiu","recordatori","relaxar","témer","transcriure","dofí","duplicat","dux","insignificant","tramitar","neguit","enverinament","rada","adscripció","xiqueta","anèmia","parkinson","animador","entropia","procònsol","penúltim","referenciar","perdurar","incansable","rua","edil","polit","polímer","transacció","conspirar","abocar","hitita","colonitzar","travessada","canell","body","dictamen","nitrat","peculiaritat","quinta","suborn","estancament","reticle","republicanisme","divisa","sancionat","carisma","londinenc","munió","falç","trair","concertista","terratinent","amabilitat","crack","calamars","cíclic","estacional","lama","emocionat","perforació","lira","departamental","catalogar","salvament","fera","rosari","tanda","assajar","puntuar","austral","lam","locutor","sabata","conferenciant","consular","obscur","projector","liquidar","adequar","irritació","conya","recitar","lentitud","conductivitat","corrector","búlgara","mistral","patriotisme","arrabassar","apoderat","frisó","perifèric","publicista","somali","apassionada","xifratge","cetacis","mara","autòcton","muntanyenc","sumari","prioritzar","consigna","accepció","rotund","expectativa","negociant","ambulant","agregació","billar","conjuntura","vagina","ribot","absolutista","desfet","patriarcat","clavar","host","fesomia","lòbul","llegar","fuita","aixeta","vagó","parisenca","insuportable","allunyament","pedal","meteorit","amar","mediocre","espurna","doc","dal","vellut","còctel","contratemps","desconnexió","refrescant","desprendre","opi","tip","sectorial","expropiació","musculatura","moix","orquestració","normand","magnetisme","perfeccionament","botxí","esgotar","való","turmell","descentralització","concreció","quantificació","espècimen","preposició","logístic","diminutiu","enfilar","asma","provocació","caliu","tala","rosassa","vareta","bunyol","posicionar","cunyada","ocre","guarir","past","solfeig","tolerar","complicar","rotatiu","maluc","redistribució","paraigua","silicona","neutralitzar","rinoceront","confidencial","assassina","doblet","terciari","tabú","carabassa","coordenada","apagada","matís","terrenal","finlandesa","tolerant","deportat","albergínia","hemorràgia","emplenar","torró","desertar","foia","neozelandès","índole","arranjar","fecundació","marginació","oligarquia","precipitar","conglomerat","semàfor","trapezoïdal","lleopard","bobina","vacunació","sacerdotal","reciclar","antàrtic","espiga","fenici","comerciar","bruixeria","gram","monografia","conjectura","reaparèixer","gamba","melòdic","rentadora","mall","ardent","clement","demografia","pinces","nutricional","sofisticat","sionista","sami","subjecció","rumba","dificultar","testimoniatge","tenacitat","maleït","pubilla","xiïta","plàcid","vara","fructosa","encertar","rehabilitar","fisioteràpia","penyal","guerriller","blanqueig","runa","hardware","òcul","lèmur","antibiòtic","afiliat","tàxon","ortogonal","zaire","malversació","eucaristia","pesquer","restablert","moralitat","minimalista","metgessa","aptitud","brutalitat","estirat","canalitzar","basques","lamentar","cobalt","degradat","simètric","versatilitat","organitzatiu","parir","avaria","anus","cavalcada","graner","reversible","madurar","trauma","compilar","advertència","fermi","èter","larva","intendent","cosmos","sindicalisme","qi","asteca","redempció","religiositat","adulteri","monàstic","vestigi","apagat","remetre","sondeig","distribuïdor","tricolor","ruïnós","equipar","veterinària","tèbia","protó","racionalitat","sensual","llançador","elàstic","protestantisme","saldo","caiac","adormit","paisatgista","propagar","innegable","cherokee","ela","ham","evangelització","perdiu","pertinences","clímax","barriada","cançoner","làbrids","texans","hospitalitat","enemistat","confiscació","condensador","confortable","cicló","sulfúric","eruga","accentuar","cistercenc","fotut","lloar","mota","irrellevant","problemàtic","comercialitzat","divergència","altern","làtex","duplicar","medir","zoòleg","último","centrecampista","subsegüent","constatació","triomfant","carolíngia","octava","racionalisme","automatitzat","socioeconòmic","expressionista","ceguesa","impediment","diligència","consultoria","existencial","rotor","silenciós","capgirar","rumex","fumat","transcendental","anhel","iode","anormal","radiodifusió","barbàrie","gelada","cinisme","etrusc","transliteració","concertar","estandardització","acetat","desapercebut","vidu","fàstic","categoritzar","bufar","puzzle","confús","ramader","incomprensible","irregularitat","coregonus","etrusca","escrivà","lolita","agulló","bilateral","víking","censor","enllestit","batec","siríac","cocodril","restituir","eslava","monòxid","boxejador","suscitar","zoològic","espàtula","brúixola","ornitològic","blanquinós","columnista","llibretista","guan","estri","arcaica","estacionament","interceptar","discutible","sensacional","somrient","cambrera","predilecció","pinar","materialisme","idealisme","epíleg","invasor","foli","omnipresent","induït","sedimentació","desistir","reportar","penetrant","oxidant","mòmia","bilingüisme","estructurar","plantada","cotoneaster","tensor","sobri","precedir","talús","obsequi","planell","pervivència","equilibrar","autisme","metamorfosi","supervisor","paller","euclidià","bulb","rally","trimestral","gripau","satisfactori","humiliació","zebra","actina","plebiscit","desafiant","castor","molsa","ultimàtum","mossegada","tectònica","racionalista","conciliar","segrestar","avorriment","pàncrees","brodat","cancelleria","colossal","qualitatiu","predilecte","clatell","abocador","neoliberal","mussol","albirar","refet","aval","desfavorable","crònic","fredor","aspre","tovallola","hidròlisi","pessimista","viscositat","cistell","alcoholisme","emmagatzemament","individualisme","cartolina","préssec","pet","arrasar","sogra","quantificar","inacceptable","ofegar","comparèixer","estructuració","sagrament","cuinat","orifici","immòbil","galó","incògnita","desguàs","margall","canonització","salm","refresc","guerrera","capell","taüt","crucifixió","luterana","karate","insomni","còmput","estigma","artritis","saliva","ateisme","anagrama","renovable","posseïdor","molest","vapors","abaixar","quadrant","demència","alquímia","andante","elm","alliberació","adhesiu","grisenc","innecessari","cinto","genital","sensualitat","ambre","calorós","napolità","atorgament","picardia","genitiu","solter","precipitat","remor","sucursal","saxofonista","engrandir","materialitzar","necròpoli","intuir","autobiogràfic","llitera","codificar","seixantena","anticòs","espeleologia","imposta","trencadís","albedo","gratificant","redundància","repensar","piper","sintetitzador","comunicatiu","sinus","remolatxa","encantador","axial","rostit","inhabilitació","empassar","apreciació","migratori","desconnectar","remitent","anestèsia","clavat","mullat","derrocar","omissió","maldat","concloent","chihuahua","caverna","ornament","efemèride","floristeria","escopeta","revolucionar","florit","jersei","lea","quantia","mousse","procura","celebritat","computadora","canonitzat","ventosa","falsificació","formiga","difracció","intranet","tapís","cisma","rogenc","pauta","reutilitzar","transformador","morat","espectroscòpia","federalista","feudalisme","cingle","rupit","eucaliptus","telègraf","arquitecta","verger","inquiet","encapçalament","glaciació","virtuosisme","adherència","lloro","urdú","pròsper","elogiar","portadora","zen","florentí","dolorós","rossinyol","melic","invocar","alveolar","pirita","malbaratament","gmt","futurista","migdiada","preocupada","beneficiós","ramona","percebut","cortesana","exclusivitat","complicació","instrumentista","inadequat","funk","aromàtic","àrid","agreujar","jubilar","aclariment","escudella","estampa","astre","classicista","clandestí","confessor","esfondrament","encanteri","refinament","guiatge","flagel","xantatge","conversar","dramatúrgia","evidenciar","tint","nuvi","kazakh","enfadat","cristiandat","vernís","punyent","cànem","bioquímic","segellar","decadent","bony","locució","molèstia","dilatació","pessimisme","reducte","telefònic","aleví","immune","astrologia","interconnexió","paleontòleg","apologia","bruixot","iniciador","safari","artesana","zeta","blavós","normalitzar","homofòbia","escenògraf","cúbic","bandoler","defendre","mentir","ratllada","comprovant","diagnosi","llima","taxista","prelat","encens","termòmetre","hamburguesa","transmissor","oceànic","salvaguardar","enrenou","suposició","imant","pegar","dialogar","assaborir","àgora","aerodinàmica","alternar","intercontinental","medallista","moderador","tubular","porro","faena","cubisme","alcohòlic","embolicar","excomunió","estavellar","reactivar","aplaudir","llàgrima","sermó","submergit","ofendre","solemnitat","tradicionalista","fagot","plor","rebaixes","neuràlgic","incubació","quiosc","postulat","xamfrà","capta","quiet","marga","avet","heterogeni","paralitzar","grana","torxa","honest","manada","delegar","autoretrat","visor","preeminència","cartellera","centímetre","bastard","ànsia","gerra","patriota","versemblança","escrutini","discrepància","desarmament","lituana","consultiu","deteriorat","degeneració","pasturatge","tonal","hospitalari","liberalització","eixamplar","trosset","agonia","umbel","clam","navajo","homínids","articulista","prefaci","arenós","cantor","ressentiment","islamista","relaxat","sexta","moldre","cotització","certificar","pecíol","hidroxil","monòlit","capitania","profusió","aproximar","divisor","inquisidor","cordial","pintoresc","gratitud","neuronal","fortí","bifurcació","dissimular","arrossegat","prismàtics","impopular","lactosa","caixer","axioma","quilo","insòlit","patriòtic","depredador","etiquetar","graciós","àzeri","regle","partidària","eludir","riuada","canis","arriscat","seqüencial","polifacètic","desar","cultivat","revocar","cocodrils","connotació","epinephelus","honrat","corró","cruesa","cosmètica","simbiosi","respectable","cartaginesa","honorable","selectivitat","gerència","impressionisme","fregament","georgiana","permeabilitat","aiguardent","concordança","exuberant","muntanyisme","decenni","entretenir","sen","obviar","entranyes","perillositat","afeblir","spirogyra","afortunat","bretona","marcatge","filtrat","perdedor","inviable","germen","poblar","cris","melissa","solubilitat","fotocòpia","xèrif","compravenda","improvisar","usabilitat","ressuscitar","multiplicitat","sòcia","allargament","devot","besavi","biosfera","climatologia","anas","recer","prejudici","impressionista","infinitiu","disfunció","granular","cloure","zenit","pacificació","auster","petri","desterrament","vaginal","castany","afinació","lícit","remolc","abreviació","esglaó","gavina","esfèric","evocar","tors","aviador","convecció","planxar","morse","patentar","impermeable","antany","botella","enllestir","distanciament","interrelació","deshabitat","ajornar","exercitar","decent","negligència","maharajà","blocar","tristor","fluir","capra","salix","plausible","ruc","supernova","gelós","inhalació","contenciós","contaminant","rosales","virregnat","estatueta","inexistència","baronessa","inseparable","descompondre","gloriós","pelvis","delfí","armar","corinti","invitat","congelar","galleria","prometedor","orgasme","alienació","pamela","lligament","minvant","caducitat","psiquiatria","paradeta","esquizofrènia","batuta","assecador","rapte","ardiaca","divulgador","primacia","precepte","insultar","equitació","sotabosc","bengalí","galta","làmpada","ferri","radiografia","altaveu","remoure","lliri","obrador","indubtable","deshidratació","erroni","cabellera","sensat","propici","polimerasa","coneixença","homeòpata","escombra","dissidència","cartel","mongeta","avenc","fregar","subordre","areny","alleugerir","afeccionat","guisa","calla","ambigu","huit","veler","prolongat","embut","xampú","abstinència","idealista","convex","bucal","input","flabiol","ametller","noguer","carbassó","melodrama","fugaç","bufo","tacada","tara","covalent","atm","arriscar","replicar","randa","sentenciar","deutor","embalatge","basketball","braille","eradicació","tesla","xec","extremitat","homòleg","oient","esquer","camell","carnívor","cep","logaritme","punxa","microprocessador","camuflatge","estam","enquadernació","sustentació","liquiditat","operacional","voltar","viaducte","privar","feltre","teranyina","sèsam","fossar","èxtasi","deliri","duplicació","encabir","efemèrides","preàmbul","maximitzar","maionesa","accessori","garra","wen","pentagonal","debilitar","extravagant","saxòfon","shogun","dissociació","severitat","polaritat","senar","amfitriona","sord","artiller","simbolitzar","contagi","recompensat","calcari","beneir","dissident","retratista","figa","fums","esclerosi","castedat","recular","paintball","tutoria","ancoratge","pícnic","passivitat","afusellament","incolor","alferes","postular","pilós","quimioteràpia","quimera","urbs","aconsellat","jardiner","nirvana","explicatiu","bestiari","comando","emmalaltir","frec","raresa","falguera","gingebre","reverend","embotit","envàs","cigne","hibridació","democratització","borratxo","arrodonir","milionari","etimològic","miratge","culpar","egoisme","patogen","preuat","turquesa","resar","detallar","apiaceae","algoritme","improvisat","simposi","simulador","iugoslau","vulneració","almívar","adagio","fluorescència","transistor","penalització","eslàlom","brindar","tul","masclisme","fisonomia","cànnabis","impensable","indult","tàtar","erudició","creuament","oratòria","condol","plagi","cèntric","malai","emocionar","gap","sancionar","solvent","xiprer","mineralogia","monitoratge","auditiu","ataronjat","fuet","revitalització","contractual","timoner","operístic","espontaneïtat","despullat","correguda","pastilla","inversor","nàhuatl","pronunciament","egoista","estilitzat","neó","demagògia","paganisme","palmell","covardia","gruta","perxa","plàncton","paperera","agressor","congestió","hidratació","efígie","flautista","topogràfic","tombar","progenitor","reliquiari","sincrotró","metil","cafeïna","nano","sonet","balma","copte","circulatori","biotecnologia","mercer","clavecí","grupet","autocrítica","peduncle","duana","còrtex","rodet","abastir","epònim","remuneració","bigoti","malenconia","contraatacar","notropis","freqüentar","busseig","torero","pneumàtic","allistar","coagulació","ocupacional","sabotatge","sacerdoci","juniperus","dominical","sella","dòric","conserves","caputxa","conferir","pugna","veto","genealògic","eclíptica","roseta","aglutinar","reiniciar","redundant","espill","alcàsser","compressor","sosteniment","idiota","observable","urbanitzar","relatar","legionari","bullit","tènue","deducció","sanatori","vanitat","rajolí","tiquet","decorador","brolla","calar","escèptic","sobrietat","salvaguarda","sepulcral","duna","reglamentació","consolar","assessoria","nuesa","candelera","jurisdiccional","serventa","episcopat","ingenu","oasis","afganès","inuit","embargament","potenciació","fervent","canelons","culleradeta","adornat","amargor","orfenat","tonto","reciprocitat","ofensa","factorització","vespertiliònids","choctaw","subordinació","prestatge","duomo","masoveria","instruir","luxós","mandarí","trinxera","almirallat","subsidi","estrateg","apostolat","escarabat","fervor","subjectar","maori","ceramista","cottus","resignació","dictatorial","navalla","disco","preventiu","intercessió","respectiu","cupido","fotograma","hispànic","forner","fregir","jònic","obelisc","bor","guarderia","menysprear","consultora","llagosta","personificació","destrossar","errant","violat","baròmetre","carismàtic","encíclica","escurçar","baptisteri","obsessionat","òvul","revòlver","fems","pressupostari","albanesa","pleuronectiformes","lliscant","etnològic","dèspota","adrenalina","morena","desconcert","centralista","reclusió","tramesa","fullatge","vigorós","rizoma","calcedònia","pastora","conservadorisme","loch","túmul","neoclassicisme","coadjutor","epidermis","fus","acètic","sacarosa","aixafar","torrada","epopeia","sunnita","llong","cortesà","brillar","instantani","confident","brevetat","estirada","cucut","tractor","subjectivitat","entresòl","heroic","engranatge","gerres","contribuent","antipapa","modèstia","durador","dominicà","calces","llémena","interminable","commutació","gresca","concubina","aplanat","ració","curat","recobrar","db","ge","gerro","mercenari","epilèpsia","desmantellar","diürn","manament","preexistent","atenenca","tetraodontiformes","finestreta","embuts","migrar","lluç","cartògraf","usurpar","cursor","policromia","serial","milo","tendir","halo","rivulus","legalitzar","genuí","analític","murtra","notori","harem","influx","nítric","centralitat","multilingüe","etnologia","presumir","filament","toll","coster","primaveral","bonança","dovella","fortunes","lupa","adob","heura","bolígraf","infectat","mediocritat","implícit","avantbraç","silent","plasticitat","aura","càtode","trineu","eclipsis","abrupte","taure","diversificar","evocació","predicat","finesa","semen","retribució","volàtil","estupidesa","intempèrie","darreria","fèmur","excedent","lupus","disculpa","punxar","cervical","inaccessible","myotis","crepuscle","teològic","excèntric","devastació","esteroides","aprovisionament","manifestant","cacic","txagatai","antioxidant","diplomat","dopamina","fugitiu","pubertat","beixamel","foneria","acacia","encants","basalt","espinós","misticisme","emulsió","socialdemocràcia","feixuc","divulgatiu","diferenciable","sílice","astrofísica","carxofa","horst","barril","psitàcids","despoblament","arquetip","esculpir","escalador","pedalar","esmenar","padrina","àgata","absorbent","incompetència","trompetista","adobar","arbitrari","fluor","libi","regenerar","llistó","menstruació","gratacel","mate","planura","retall","llaminadures","litografia","pòster","ren","emular","peròxid","trad","visa","ionització","irreal","gralla","columba","revitalitzar","brent","alinear","amplificador","honorar","capo","suplir","coleòpters","ranxo","concertat","esvelt","centúria","centaurea","virreina","saturat","veloç","interruptor","repoblar","xenofòbia","ranura","ànsies","guardaespatlles","esperma","lepidòpters","hòstia","siemens","escalfat","sonat","centralisme","cardinal","verticalitat","macarrons","leal","ventafocs","obstrucció","bastidor","introductori","alpinista","reflexiu","enèrgic","abusar","superintendent","anticipar","grada","uzbek","beneficència","alforja","avellana","erica","refrany","anular","reproductiu","gadiformes","balboa","aviram","enginyós","paradoxal","astor","vip","afroamericà","reformador","temible","desallotjar","soia","domesticació","inundar","xipriota","pamflet","delinqüent","sobrecàrrega","desfilar","ineludible","populus","restaurador","fetal","cèrcol","matriculació","quirúrgic","aguait","individualitat","fanàtic","embarcament","pinça","venedora","homogeneïtat","indignat","maligne","lliscar","voltor","inconfusible","nacionalització","fecunditat","fricativa","pilotar","còsmic","invariant","bombeta","tòfona","cònic","eriçó","rítmic","formalització","encarnar","alga","culinari","gentilesa","placenta","fluorescent","diluvi","granger","lliscament","cosinus","qüestor","palet","ignició","estatura","dg","llençol","ninja","forçós","desgraciat","bipolar","draper","immediatesa","guant","tallaferro","contradictori","iònic","truncat","castanyer","terapeuta","mossegar","delme","sociològic","cadell","excedir","alleujament","rellegir","libanès","apaivagar","estadista","quinzenal","galàctic","bitlles","macrúrids","infiltració","menyspreable","platea","arruïnar","lona","serafí","mustang","infinitesimal","bombons","rosetó","cony","biblioteconomia","quark","festeig","espitllera","triplet","comparsa","panda","colador","bitxo","bodega","vibrar","coexistència","sardina","ensorrar","rebeca","notificar","remodelar","virginitat","legislador","sacsejar","deix","pardal","picador","senescal","poal","arxivar","minva","mosso","ceptre","vàndal","opacitat","ioruba","romeria","vesícula","bes","filet","nouvingut","monticle","vinyeta","additiu","aversió","sikh","gloriosa","arreplegar","pom","efervescència","ondulat","letona","ullet","gravitació","xiulet","anolis","relacional","amalgama","caòtic","entonació","endarrerir","bescuit","climatització","bòbila","desbloquejar","defugir","afaitar","sobrant","perpetuar","orenga","agha","graó","medial","infernal","adonis","anorèxia","terciària","falangista","hípica","tailandès","transposició","enigmàtic","enyorança","cirerer","discòrdia","comediant","tresoreria","indoeuropeu","falca","benèfic","desestimar","ant","indonesi","separatista","transitori","virulència","advocacia","búnquer","perpetuïtat","cedre","pragmàtica","llaurar","individualista","palomino","alosa","bidimensional","anió","fragància","sobresortint","daphne","follia","cagar","pijama","maça","calc","traca","maçó","caca","peca","llenca"];
  const dailySeed=date=>{ const [year,month,day]=date.split("-").map(Number), days=Math.floor((Date.UTC(year,month-1,day)-Date.UTC(2026,0,1))/86400000);
    let x=Math.imul(days+1,2654435761)>>>0; x^=x>>>15; x=Math.imul(x,2246822519)>>>0; return SEEDS[((x^(x>>>13))>>>0)%SEEDS.length]; };

  let randomWords=null;
  function getRandomWords(){
    if(randomWords) return randomWords;
    const candidates=new Set(MCR_WORDS);
    randomWords=getSemanticModel().words.filter(word=>candidates.has(word));
    if(!randomWords.length){ randomWords=null; throw new Error("No hi ha mots aleatoris al model semàntic."); }
    return randomWords;
  }

  let secret="", secretNorm="", secretIndex=-1, guesses=[], solved=false, ranks=null, round=0, dailyDay=null, dailyResult="";
  const savedProgressKey="mot_a_mot_ca_round_v1";
  const dailyProgressKey=date=>`mot_a_mot_ca_daily_v1_${date}`;
  const validWord=validContextWord;
  const cxoEntry=$("cxoEntry"), cxoHint=$("cxoHint");
  let cxoHintTimer;
  const setHint=(message,sticky=true,html=false)=>{
    clearTimeout(cxoHintTimer);
    cxoHint.classList.remove("follow");
    if(html) cxoHint.innerHTML=message;
    else cxoHint.textContent=message;
    if(sticky&&message){
      cxoHint.classList.add("follow");
      cxoHintTimer=setTimeout(()=>cxoHint.classList.remove("follow"),3000);
    }
  };
  const updateCxoEntryHeight=()=>cxoHint.style.setProperty("--cxo-entry-height",`${cxoEntry.getBoundingClientRect().height}px`);
  updateCxoEntryHeight();
  new ResizeObserver(updateCxoEntryHeight).observe(cxoEntry);
  function readProgress(key){
    const value=localStorage.getItem(key);
    if(value===null) return null;
    const saved=JSON.parse(value);
    if(!saved||saved.version!==1||!validWord(saved.word)||!Array.isArray(saved.guesses)||
      !saved.guesses.every(validWord)||!["","won","revealed"].includes(saved.solution)) throw new Error("Partida desada invàlida.");
    if(saved.solution==="won"&&!saved.guesses.some(word=>sameContextWord(word,saved.word)))
      throw new Error("Resultat diari desat invàlid.");
    return saved;
  }
  const readDailyProgress=date=>readProgress(dailyProgressKey(date));
  function saveRoundProgress(){
    const state={version:1,word:secret,guesses:guesses.map(guess=>guess.label),hints:guesses.filter(guess=>guess.hint).map(guess=>guess.label),solution:dailyResult};
    const key=dailyDay?dailyProgressKey(dailyDay):savedProgressKey;
    try{
      localStorage.setItem(key,JSON.stringify(state));
      $("cxoStorageStatus").textContent="";
      if(dailyDay) dailySaveOutcome("contexto",dailyDay,dailyResult==="won",true);
      return true;
    }catch(error){
      console.error("No s'ha pogut desar la partida de Mot a mot.",error);
      $("cxoStorageStatus").textContent=dailyDay
        ?"No s'ha pogut desar la partida diària; els canvis no es desaran."
        :"No s'ha pogut desar la partida habitual; els canvis no es desaran.";
      if(dailyDay) dailySaveOutcome("contexto",dailyDay,dailyResult==="won",false);
      return false;
    }
  }

  const render=()=>{
    const s=[...guesses].sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));
    $("cxoList").innerHTML=s.map(g=>{
      const col=g.rank===1?"#188038":g.rank!==null&&g.rank<=1000?"#2e7d4c":g.rank!==null&&g.rank<=5000?"#b06000":"#666";
      const lbl=g.rank===null?"DESCONEGUT":g.rank===1?"ENCERT":g.rank<=1000?"CALENT":g.rank<=5000?"TÈBI":"FRED";
      const pct=g.rank===null?0:100*(1-Math.sqrt((g.rank-1)/(ranks.length-1)));
      return `<div class="cxo-row${g.hint?" pista":""}"><b>${g.rank??"—"}</b><div><div>${escapeHtml(g.label)}${g.hint?' <span class="cxo-tag" title="Paraula revelada per una pista">💡 pista</span>':""}</div><div class="bar"><i style="width:${pct}%;background:${col}"></i></div></div><b style="color:${col};text-align:right;font-size:.75rem">${lbl}</b></div>`;
    }).join("");
    $("cxoTries").textContent=guesses.length;
    $("cxoReveal").disabled=solved||!secret;
    const ranked=guesses.filter(g=>g.rank!==null).map(g=>g.rank);
    $("cxoBest").textContent=ranked.length?Math.min(...ranked):"—";
  };

  function startRound(word, date=null, mode="aleatòria", saved=null, saveInitial=true){
    ++round;
    dailyDay=date; refreshDailyStatus("contexto");
    $("cxoToday").disabled=!!date; $("cxoSaved").disabled=!date;
    secret=saved?.word||word; secretNorm=semanticNorm(secret); guesses=[]; solved=false; dailyResult=""; ranks=null;
    $("cxoSend").disabled=true; $("cxoClueBtn").disabled=true; $("cxoReveal").disabled=true;
    $("cxoClue").textContent=""; $("cxoClue").style.display="none"; $("cxoInput").value=""; $("cxoForms").innerHTML="";
    $("cxoStorageStatus").textContent="";
    showGameMode("cxoMode",date?"repte diari":mode,date||""); setHint("Preparant el mapa semàntic…",false); $("cxoList").innerHTML="";
    $("cxoTries").textContent="0"; $("cxoBest").textContent="—";
    try{
      const model=getSemanticModel(), target=model.pick(secret);
      if(target===undefined) throw new Error(`Falta la paraula secreta: ${secret}`);
      secretIndex=target;
      const scores=new Float64Array(model.size);
      for(let i=0;i<model.size;i++) scores[i]=model.similarity(target,i);
      const order=Array.from({length:model.size},(_,i)=>i);
      order.sort((a,b)=>a===target?-1:b===target?1:scores[b]-scores[a]||a-b);
      ranks=new Uint32Array(model.size); order.forEach((index,i)=>{ ranks[index]=i+1; });
      $("cxoSize").textContent=model.size.toLocaleString("ca");
      if(saved){
        const hintLabels=new Set(Array.isArray(saved.hints)?saved.hints.filter(x=>typeof x==="string"):[]);
        guesses=saved.guesses.map(label=>{
          const index=model.pick(label);
          return index===undefined
            ?{n:semanticNorm(label),label,rank:null}
            :{n:semanticNorm(model.words[index]),i:index,label:model.words[index],rank:ranks[index],hint:hintLabels.has(label)||hintLabels.has(model.words[index])};
        });
        dailyResult=saved.solution;
        if(dailyResult==="won"&&!guesses.some(guess=>guess.i===secretIndex))
          throw new Error("El progrés diari no coincideix amb el mot secret.");
        solved=dailyResult!=="";
      }
      $("cxoSend").disabled=solved; $("cxoClueBtn").disabled=solved;
      setHint(dailyResult==="won"
        ?`🎉 Encert! Era «${secret}» en ${guesses.length} ${guesses.length===1?"intent":"intents"}.`
        :dailyResult==="revealed"?`El mot secret era «${secret}».`:"A punt! Una posició més baixa indica més relació.",false);
      render();
      if(!saved&&saveInitial) saveRoundProgress();
    }catch(error){
      console.error(MSG.semanticLoad,error);
      setHint(saved?"No s'ha pogut recuperar la partida diària desada.":"No s'ha pogut carregar el model semàntic. Torna a generar el fitxer del joc.");
    }
  }

  async function send(choice){
    if(solved||!secret||$("cxoSend").disabled) return;
    const model=getSemanticModel();
    const raw=choice===undefined?$("cxoInput").value.trim():model.words[choice], k=semanticNorm(raw); if(!k)return;
    const index=choice??model.pick(raw);
    if(guesses.some(g=>index===undefined?g.i===undefined&&g.n===k:g.i===index)){ $("cxoInput").value=""; $("cxoForms").innerHTML=""; setHint("Ja l'has provat."); return; }
    if(index===undefined){
      if(!/^\p{L}[\p{L}\p{M}·’'-]*$/u.test(raw)){ setHint("Escriu un únic mot per consultar-lo al Viccionari."); return; }
      const current=round;
      $("cxoSend").disabled=true;
      setHint("Aquest mot no és al model. Consultant el Viccionari…");
      try{
        const extract=await wiktionaryExtract(raw.toLowerCase(),true);
        if(current!==round||solved) return;
        if(!hasCatalanSection(extract)){
          setHint("No s'ha trobat aquest mot en català al Viccionari. Comprova'n la grafia.");
          return;
        }
        guesses.push({n:k,label:raw.toLowerCase(),rank:null});
        if($("cxoInput").value.trim()===raw) $("cxoInput").value="";
        setHint("Mot trobat al Viccionari, però desconegut pel model: no se'n pot calcular la posició.");
        render();
        saveRoundProgress();
      }catch(error){
        if(current!==round||solved) return;
        console.error(MSG.wiktionaryFail,error);
        setHint(isRateLimited(error)?"El Viccionari ha limitat les peticions. Torna-ho a provar més tard.":"No s'ha pogut consultar el Viccionari. Comprova la connexió i torna-ho a provar.");
      }finally{
        if(current===round&&!solved) $("cxoSend").disabled=false;
      }
      return;
    }
    const rk=ranks[index];
    guesses.push({n:k,i:index,label:model.words[index],rank:rk});
    $("cxoInput").value=""; $("cxoForms").innerHTML="";
    if(index===secretIndex){ solved=true; dailyResult="won"; $("cxoSend").disabled=true; $("cxoClueBtn").disabled=true; $("cxoReveal").disabled=true; setHint(`🎉 Encert! Era «${secret}» en ${guesses.length} ${guesses.length===1?"intent":"intents"}.`); }
    else setHint(`Posició ${rk.toLocaleString("ca")} de ${ranks.length.toLocaleString("ca")}. Com més baixa, més relació.`);
    render();
    saveRoundProgress();
    if(dailyDay&&dailyResult==="won") markDailySolved("contexto",dailyDay);
  }

  const revealSecret=()=>{
    if(!secret||solved) return;
    solved=true; $("cxoSend").disabled=true; $("cxoClueBtn").disabled=true; $("cxoReveal").disabled=true; $("cxoForms").innerHTML="";
    dailyResult="revealed";
    setHint(`El mot secret era <b style="color:var(--err)">${escapeHtml(secret)}</b>.`,true,true);
    saveRoundProgress();
  };
  $("cxoReveal").onclick=()=>{
    if(!secret||solved) return;
    $("cxoClueDef").disabled=$("cxoClueNear").disabled=$("cxoClueBtn").disabled;
    $("cxoRevealDialog").showModal();
  };
  $("cxoRevealCancel").onclick=()=>$("cxoRevealDialog").close();
  $("cxoRevealConfirm").onclick=()=>{ $("cxoRevealDialog").close(); revealSecret(); };
  const viccionariDefinitions=extract=>{
    const lang=extract.match(/^==\s*Català\s*==\s*$/m);
    if(!lang) return [];
    let tail=extract.slice(lang.index+lang[0].length);
    const next=tail.search(/^==\s*[^=\n]+==\s*$/m);
    if(next>=0) tail=tail.slice(0,next);
    const pos=/^(Nom|Verb|Adjectiu|Adverbi|Pronom|Preposició|Conjunció|Interjecció|Article|Determinant|Numeral|Locució|Contracció|Prefix|Sufix|Abreviatura|Sigla)\b/i;
    const out=[]; let inPos=false, skipped=false;
    for(const line of tail.split("\n")){
      const h=line.match(/^=+\s*(.+?)\s*=+\s*$/);
      if(h){ inPos=pos.test(h[1]); skipped=false; continue; }
      const t=line.trim();
      if(!inPos||!t) continue;
      if(!skipped){ skipped=true; continue; }
      const d=t.replace(/^\d+[.)]\s*/,"");
      if(d.length>=6&&out.length<3) out.push(d);
    }
    return out;
  };
    $("cxoClueDef").onclick=async()=>{
    $("cxoRevealDialog").close();
    if(!secret||solved) return;
    const current=round, word=secret, target=secretNorm;
    $("cxoClueBtn").disabled=true; $("cxoClue").style.display="block"; $("cxoClue").textContent="Buscant la definició al Viccionari…";
    try{
      const extract=await wiktionaryExtract(word.toLowerCase(),true);
      if(current!==round||solved) return;
      const defs=viccionariDefinitions(extract);
      if(!defs.length) throw new Error("No hi ha cap definició disponible.");
      const masked=defs.join(" · ").replace(/\p{L}[\p{L}\p{M}]*/gu,part=>semanticNorm(part).includes(target)?"[…]":part);
      $("cxoClue").textContent=`Pista del Viccionari: ${masked}`;
    }catch(error){
      if(current!==round||solved) return;
      console.error("No s'ha pogut obtenir la definició.",error);
      $("cxoClue").textContent=isRateLimited(error)?"El Viccionari ha limitat les peticions. Torna-ho a provar més tard.":"No s'ha pogut obtenir la definició del Viccionari. Prova l'altra pista o torna-ho a provar.";
    }finally{
      if(current===round&&!solved) $("cxoClueBtn").disabled=false;
    }
  };
  $("cxoClueNear").onclick=()=>{
    $("cxoRevealDialog").close();
    if(!secret||solved) return;
    const model=getSemanticModel();
    const known=guesses.filter(g=>g.rank!=null).map(g=>g.rank);
    const best=known.length?Math.min(...known):ranks.length;
    const used=new Set(guesses.map(g=>g.i));
    let target=Math.max(2,Math.ceil((best+1)/2)), idx=-1;
    while(target<best){
      idx=ranks.indexOf(target);
      if(idx>=0&&!used.has(idx)) break;
      idx=-1; target++;
    }
    if(idx<0){ setHint("Ja ets massa a prop: no hi ha cap paraula intermèdia per mostrar."); return; }
    guesses.push({n:semanticNorm(model.words[idx]),i:idx,label:model.words[idx],rank:target,hint:true});
    setHint(`Pista: «${model.words[idx]}» és a la posició ${target.toLocaleString("ca")}.`);
    render();
    saveRoundProgress();
  };
  // Si el mot escrit té diverses grafies amb accent al model (te/té), les ofereix abans d'enviar.
  const renderForms=()=>{
    let options=[];
    try{ if(secret&&!solved) options=getSemanticModel().variants($("cxoInput").value.trim()); }catch{}
    if(options.length<2){ $("cxoForms").innerHTML=""; return; }
    const model=getSemanticModel(), picked=model.pick($("cxoInput").value.trim());
    $("cxoForms").innerHTML="<span>Quina forma?</span>"+options.map(i=>`<button type="button" data-index="${i}"${i===picked?' class="pick" title="Opció per defecte (Intro)"':""}${guesses.some(g=>g.i===i)?" disabled":""}>${escapeHtml(model.words[i])}</button>`).join("");
  };
  $("cxoForms").onclick=e=>{ const b=e.target.closest("button[data-index]"); if(b&&!b.disabled) send(Number(b.dataset.index)); };
  $("cxoInput").oninput=renderForms;
  $("cxoEntry").onsubmit=e=>{ e.preventDefault(); send(); };
  $("cxoRand").onclick=()=>{
    try{
      const offline=!navigator.onLine, words=offline?SEEDS:getRandomWords();
      startRound(words[Math.random()*words.length|0],null,offline?"aleatòria (llista diària, sense connexió)":"aleatòria");
    }catch(error){
      console.error("No s'ha pogut preparar la partida aleatòria de Mot a mot.",error);
      setHint("No s'ha pogut preparar la partida aleatòria. Comprova el model semàntic.");
    }
  };
  $("cxoToday").onclick=()=>{
    const date=localDay();
    let saved=null;
    try{ saved=readDailyProgress(date); }
    catch(error){
      console.error("No s'ha pogut recuperar la partida diària de Mot a mot.",error);
      startRound(dailySeed(date),date,"repte diari",null,false);
      $("cxoStorageStatus").textContent="No s'ha pogut recuperar la partida diària desada; s'ha començat una partida nova.";
      return;
    }
    startRound(dailySeed(date),date,"repte diari",saved);
  };
  const restoreSaved=()=>{
    try{
      const saved=readProgress(savedProgressKey);
      if(saved===null){ $("cxoStorageStatus").textContent="No hi ha cap partida habitual guardada."; return; }
      startRound(saved.word,null,"habitual",saved);
    }catch(error){
      console.error("No s'ha pogut recuperar la partida guardada de Mot a mot.",error);
      $("cxoStorageStatus").textContent=MSG.savedRoundRecover;
    }
  };
  $("cxoSaved").onclick=restoreSaved;
  $("cxoToday").onclick();
  if(!refreshDailyStatus("contexto")) restoreSaved();
})();

/* ==================== 5. VIQUIPÈDIA ==================== */
(() => {
  let title="", tokens=[], revealed=new Set(), hints=new Map(), tries=0, hits=0, solved=false, hist=[], topPool=[], busy=false, round=0;
  let pageId=null, solution="";
  const KEY="viquipedia_ca_round_v1";
  const DAILY_KEY="viquipedia_ca_daily_v1_";
  const dailyArticles=["Natura","Peter Paul Rubens","Xatrac àrtic","Història de l'estructura de l'exèrcit romà","Andrea Dworkin","Huracà Dog (1950)","The Division Bell","Jaguar","Jaume Porta i Casanellas","Hodonímia de Barcelona","Alçament de Pasqua","Ciutat Prohibida","Expedició Discovery","Llet","Història del metro de Barcelona","El tres de maig a Madrid","Rogier van der Weyden","Rembrandt van Rijn","We Can Do It!","Línia 10 del metro de Barcelona","Solimà I el Magnífic","Assassinat de Robert F. Kennedy","Rococó","Pintura","Experiment de Michelson-Morley","Expedició Shackleton-Rowett","Juan Sánchez Cotán","Ratpenats","Reial Club Deportiu Espanyol de Barcelona","Reineta gegant","Badalona","Juan de Juni","Lluís I de Castella","Grecs","Climent I","Retaule dels sants Abdó i Senén","Tiranosauroïdeus","Jaume Vicens i Vives","Horari d'estiu","L'Anunciació Friedsam","Fagòcit","Piràmide (arquitectura)","Monestir de Sant Cugat del Vallès","Rata mesquera","Alcarràs (pel·lícula)","Atom Heart Mother","Hospital de la Santa Creu i Sant Pau","Joan Maragall i Gorina","Sgt. Pepper's Lonely Hearts Club Band","Evolució dels mamífers","Calígula","Lluís Llach i Grande","Karate","Boril (cortesà)","Retaule de la Transfiguració (Huguet)","Carl von Linné","Taj Mahal","Gertie the Dinosaur","Ratolí de peus grossos de Petter","Austràlia (pel·lícula)","Fluorita","Batalla de Muret","The Final Cut","Tríptic de Mérode","Jack Kirby","Accident del transbordador espacial Challenger","Garri Kaspàrov","Atemptat d'Enpetrol","Sistema electoral dels Estats Units d'Amèrica","Enciam","Història de l'estètica","Diable de Tasmània","Cent famoses vistes d'Edo","Sistema solar","Complex de l'exosoma","Nevado del Ruiz","Amchitka","Desxiframent dels sistemes d'escriptura egipcis","Shogun","Casablanca (pel·lícula)","Casa Lleó i Morera","Revolució Industrial","Ferugliotèrids","Antoni Agustí i Albanell","Setge","La Mare de Déu del canonge Van der Paele","Mercuri (planeta)","Flocke","England expects that every man will do his duty","GATCPAC","Enzim","Retaule de Pertegàs","Literatura fenício-púnica","Art romànic de la Baixa Cerdanya","Anticòs","Antioxidant","The Million Dollar Homepage","Jean Fouquet","El gran dia de Girona","Expedició Amundsen","Coordenades polars","Anells de Neptú","Esclavitud a l'antiga Grècia","Relacions entre la Corona d'Aragó i l'Imperi Romà d'Orient","Oligocè","Moviment antitabac al Tercer Reich","El davallament de la Creu (Van der Weyden)","Enterrament a Ornans","Bifenil policlorat","Exposició Internacional de Barcelona","Petrus Christus","Bartolomé Esteban Murillo","Oganessó","Procés de Reorganització Nacional","Retaule de Sant Miquel (Huguet)","J. R. R. Tolkien","Determinant (matemàtiques)","Ferrer Bassa","Claude Lorrain","Paracerateri","Autoincompatibilitat","Díptic de Crucifixió i Judici Final","Lluís de Borbó i Farnese","Ratpenat de Racey","Hipposideros besaoka","Berenguer de Cruïlles","Xuetes","Associació Lliure de Sindicats d'Alemanya","Eocè","Llop marsupial","Pink Floyd","Arquitectura de Barcelona","Samantha Smith","Setge de Montsegur","Thelma i Louise","El rapte de les sabines (Giambologna)","Joan Lluís Vives i March","Mew","Vulcanisme a Io","Lavanify miolaka","David Ben-Gurion","Jan Mayen","La Monyos","Gat","Illa de la Discòrdia (Barcelona)","Retaule de Sant Vicenç de Sarrià","Beluga","Dmitri Mendeléiev","Introducció a la teoria de grups","Barthélemy d'Eyck","Josep Puig i Cadafalch","Meddle","Retaule de Sant Bernadí i l'Àngel Custodi","Àcid desoxiribonucleic","Invasions japoneses de Corea (1592-1598)","Killer Queen","Llegenda de les quatre barres de sang","Llibre d'hores de la reina Maria de Navarra","Classificació de les roques ígnies","Pere Calders i Rossinyol","Ambondro mahabo","Història de la medicina","Eleccions presidencials dels Estats Units de 2016","Neptú (planeta)","Arquitectura de Madagascar","Discografia de Simon and Garfunkel","Triceratop","50 millors jugadors de la història de l'NBA","Fragment d'una crucifixió","Animals (disc)","Parlament Europeu","Méthode de Nomenclature Chimique","Pobles de la mar","Palau Nacional (Barcelona)","Malaltia de Crohn","Angkor Vat","Línia 11 del metro de Barcelona","Josep Tapiró i Baró","Cant de les balenes","Blaveta de l'espantallops","Batalla de les Termòpiles (480 aC)","Clau (notació musical)","Genji Monogatari","Núvol d'Oort","Montargull (Artesa de Segre)","Epifania de Miquel Àngel","Basílica de Sant Francesc d'Assís","Guerra Civil espanyola","Expedició 1","Far West","Star Wars Episode I: The Phantom Menace","Orgull i prejudici (pel·lícula de 1940)","Filosofia presocràtica","Evolució","Arquitectura longobarda","Emma Goldman","Introducció a l'evolució","Catedral de Jaén","La Gioconda (còpia del Museu del Prado)","Escultura del Renaixement","Tercera Guerra Servil","Ratpenat de cova d'Aellen","Castell de Verrès","Urna de Sant Càndid","Sistema immunitari","Mobiliari urbà de Barcelona","Execució mitjançant l'ús d'un elefant","Samurai","Casa de la Ciutat (Barcelona)","Rinoceront de Java","Satèl·lits de Neptú","Arrel cúbica","Batalla del Cefís","Santo Domingo el Antiguo","Grand Theft Auto IV","Línia 5 del metro de Barcelona","Basílica de Sant Apol·linar el Nou","Catedral de Mallorca","Alcoi","Revolució islàmica","Monestir de La Rábida","Litoria aurea","Citoplasma","Martinus van Marum","Epidèmia de febre groga de 1821","Castell japonès","Terra baixa","Pompeia","Història del pensament evolucionista","Teoria d'equacions","Bandera d'Europa","L'adoració de l'Anyell Místic","Casa Milà","A Momentary Lapse of Reason","Gas noble","Palos de la Frontera","Mosaics de Delos","The Sinking of the Lusitania","Derivada","Cèl·lula","Introducció als virus","Guineu grisa de les illes Santa Bàrbara","Sant Eloi al seu taller","Dragó de Komodo","Grand Palais","Ernest Shackleton","Esclat de raigs gamma","Dermoteri","Andorra","Christophe Plantin","Apol·lo (lepidòpter)","James Naismith","Concurs anual d'edificis i establiments artístics","Metro de Barcelona","Guerra nuclear","Diplodoc","Simfonia núm. 8 (Mahler)","How a Mosquito Operates","Reixes de la catedral de Toledo","Catedral de Tarragona","Problema d'Apol·loni","(243) Ida","Palau de la Música Catalana","Papa Lli","El Judici Final (Van der Weyden)","Llagostera","El diari de Bridget Jones (pel·lícula)","Art públic de Barcelona","Penicil·lina","Mitocondri","Doctrina catòlica sobre els Deu Manaments","Artemisia Gentileschi","Història de l'escultura","Tuberculosi","Deinonychus antirrhopus","Batalla de Sekigahara","Exploració de Júpiter","Paulí de York","Retaule major de la catedral de Toledo","La Baronia de Rialb","Assassin's Creed II","Formatge de Maó","Rosetta@home","Sírius","Estrella binària","Jaume Huguet","Cràter de Chicxulub","Ildefons Cerdà i Sunyer","Vàlia","Henri Matisse","Edgar Degas","Bergen","Història del Japó","Gaspar Homar i Mezquida","Ingmar Bergman","Dungeons & Dragons","Setge de Barcelona (1713-1714)","Anells d'Urà","Forma canònica de Jordan","World Trade Center 7","Escultura de l'Hospital de la Santa Creu i Sant Pau","Basílica de Sant Vidal de Ravenna","Jadeïta","Políedre","Genètica","Tintín al país dels soviets","Teorema de la suma de dos quadrats","Història de Barcelona","Sistema electoral de Catalunya","Guerra Boshin","Disc de Nebra","Ratpenat de cova de Griveaud","Nombre π","El príncep","Centre d'Esplai Infantil i Juvenil Mowgli","Capelles de la catedral de Toledo","Història de les campanyes militars romanes","Natura morta","Steven Spielberg","Bronzes de Benín","Capella de Reyes Nuevos de la catedral de Toledo","Vent","Velociraptor","Retaule de Sant Agustí","Wish You Were Here","Alonso Fernández de Córdoba y Figueroa","Hipopòtam nan","Batalla de Hastings","Cavalls de Sant Marc","Pangolins","Línia 3 del metro de Barcelona","Magic Johnson","Urani","Necròpolis de Guiza","Escultura","Temporada d'huracans de l'Atlàntic de 1911","Paleocè","Albrecht Dürer","Art asturià","Akrotiri (Santorí)","Immunologia","El jurament dels Horacis","Exèrcit micènic","Anime","Ramon Llull","Xifratge de Cèsar","Uruguai","Avatar (pel·lícula)","Guerra italiana del 1521-1526","Donkey Kong 64","Hidrogen","The Dark Side of the Moon","Operació Llàgrima","Història del periodisme","Pa","Ermessenda de Carcassona","Airbus A380","Vincent van Gogh","Michelangelo Buonarroti","Guerra contra Nabis","Tapís de la Creació","Urbanisme de Barcelona","Mont Tambora","Escola del Bullenhuser Damm","Línia 8 del metro de Barcelona","Babakotia radofilai","Drosera regia","Història dels gitanos","Ronc (zoologia)","Star Wars episodi III: La venjança dels Sith","Tauró de mans llargues","Catedral de Barcelona","Guerrers de Riace","Declivi de les poblacions d'amfibis","La gran onada de Kanagawa","El Senyor dels Anells: El retorn del rei","Little Nemo (pel·lícula de 1911)","Retaule de Sant Vicenç","Aïllament reproductiu","La Gioconda","Escultura romana","Lluís Domènech i Montaner","Virus","Tenerife","Retrat d'una noia jove","Pintures de la cel·la de Sant Miquel","Nebulosa del Cranc","Henry Moore","Escòcia","Juan Martínez Montañés","Leptictidium","ROT13","Organismes ediacarians","Línia 1 del metro de Barcelona","Escultura etrusca","La Flagel·lació (Huguet)","L'Anunciació (Van Eyck, Washington)","Rosegadors","Satèl·lits de Júpiter","Batalla de Montjuïc (1641)","L'Espoli (Catedral de Toledo)","Lèmur mostela de dents petites","Pedro de Mena","Sedna (planeta nan)","Quars","Ferdinand de Lesseps","Família Airbus A320","Línia evolutiva de Ponyta","Consulta sobre la independència de Catalunya a Arenys de Munt","Blas de Prado","Guerra dels Ossos","Japó","Panda vermell comú","Sherlock Holmes Baffled","Expedició Nimrod","Persecució de Dioclecià","Jinmeiyō kanji","Nit de lluna","Joe Masseria","Imperi Sassànida","Història de l'Església Catòlica a Catalunya","Castor","Joan Miró i Ferrà","Zebra","Museus Vaticans","Sol","Catedral de Sigüenza","Nàutils","Retaule del Conestable","Metabolisme","Manga","Estiracosaure","Francisco de Goya y Lucientes","Alps Escandinaus","Cromatòfor","Huracà Erika (2003)","Dinosaures","Alan Rickman","Casa Trinxet","Depressió tropical deu (2005)","Las Meninas (Picasso)","Senpai i kōhai","Bot Halkett","Equidna de musell curt","Antoni Gaudí i Cornet","Aritmètica modular","Lisa Gherardini","Antoni Tàpies i Puig","Franci","Ian Thorpe","Josep Maria Jujol i Gibert","Línia 6 del metro de Barcelona","Selecció sexual","La fi del món (Doctor Who, 2x13)","Papa Higini","Big-bang","Els jocs de la fam","William-Adolphe Bouguereau","A Saucerful of Secrets","Campaspero","Taxonomia","Bouvet","Catedral de la Seu d'Urgell","Línia 9 del metro de Barcelona","Púlpits de San Lorenzo","Casa Batlló","Antic Règim","Espai vectorial","Línia 2 del metro de Barcelona","Ornitorrinc","Cinturó d'asteroides","Història de la Terra","Experiment de Cavendish","Diego Velázquez","Klaus Ebner","L'Enterrament del comte d'Orgaz","Terratrèmol de Llorca de 2011","Bombardeig de Singapur (1944-1945)","MissingNo.","Estació de Waddesdon Road","The Witcher 3: Wild Hunt","Amfibis","Mamífers marins","Tríptic de l'enterrament de Crist","Tortuga carei","Voltaire","Museu Nacional d'Art de Catalunya","Castell de Fénis","Frederic Prieto i Caballé","Temple Expiatori de la Sagrada Família","Presa de les Tres Gorges","Asteroide troià","Katsushika Hokusai","Parc Juràssic","Leila Khaled","Homeopatia","Abutiu","Abraham Lincoln","Zankoku na tenshi no these","Ràdio Cornellà","Sigeric (rei dels visigots)","Beatificació de Tarragona","Cetacis","Gorgosaure","Tortellà","Acròpolis d'Atenes","Ummagumma","Basilosaure","Edat mitjana","Charles Robert Darwin","James Cook","Descens crioscòpic","Smilodon","Emblema nacional de Belarús","Parc de la Ciutadella","Leonardo da Vinci","Contrapunt","Arquitectura paleocristiana","Mercè Rodoreda i Gurguí","Bioremediació de residus radioactius","Barroc sicilià","Maurice Ravel","Experiment de Davisson-Germer","Oda Nobunaga","Tanc","Pla Cerdà","Fonts de Barcelona","Retrat d'un cartoixà","Star Wars episodi VI: El retorn del Jedi","Terrissa","Llibre de Kells","Guerra de Creta","Escultura gòtica","Baixa Cerdanya","The Piper at the Gates of Dawn","Volta de la Capella Sixtina","Parc del Laberint d'Horta","Ninja","Guerra de la independència de Texas","Mark Twain","Leptictidium tobieni","Retaulet amb la Mare de Déu i sants","Retaule de l'Epifania (Huguet)","Hermes amb Dionís infant","Rorqual blau","Robert Campin","Península Ibèrica cartaginesa","Religió","Tecnologies de la informació i la comunicació","Expressionisme","Donatello","Jesús de Natzaret","Monopoli","Simfonia coral","La Nativitat (Robert Campin)","Pintures murals de la conquesta de Mallorca","Castells de Gran Bretanya i Irlanda","Castellar del Vallès","Primats","Airbus A330","Art de Catalunya","Anaclet","Hans Memling","Àtom","Tresor de l'Oxus","Juan Fernández de Navarrete","Arqueta de Sant Cugat","Calcita","Winston Churchill","Museu Arqueològic Nacional d'Atenes","Ghost of Tsushima","Fonts de la historicitat de Jesús","Hipòcrates","Línia 7 del metro de Barcelona","Jurassic World Evolution","Uapití","Marga Richter","Ocells","Lleó","Cor de la catedral de Toledo","Depressió tropical deu (2007)","Vaga general espanyola de 2010","Saturn (planeta)","Museu Diocesà de Barcelona","Treva de Nadal","Gos","Parcs i jardins de Barcelona","Fiódor Dostoievski","Mi, Belarussi","Experiment de Millikan","Papa Eusebi","Huracà de Cuba de 1910","Age of Empires","Funció trigonomètrica","Papa Evarist","Manuel Joaquim Raspall i Mayol","IK del Pegàs","Anurs","Rinoceront de Dürer","Machine Gun Kelly","Estat Lliure del Congo","Edat moderna","Cristòfor Colom","Lèmurs","Catedral de València","Croada contra la Corona d'Aragó","Teodoric I (rei dels visigots)","Espai exterior","Rater gris ibèric","Urà (planeta)","Schwertmannita","Cop d'estat al Gabon de 1964","Tempesta tropical Marco (2008)","Xavier Miserachs i Ribalta","Retaule de Vallmoll","Trident de Goodman","Star Wars episodi VII: El despertar de la força","Discografia de Pink Floyd","Matrimoni homosexual a Espanya","Papa Sixt I","Retaule de Sant Esteve Protomàrtir (Granollers)","Star Wars episodi V: L'Imperi contraataca","Cromosoma","Enric Sagnier i Villavecchia","La Seu d'Urgell","Bacteris","Reparació de l'ADN","Benito Arias Montano","Star Wars episodi II: L'atac dels clons","La guerra de les galàxies","Dragó lleopard","Ratolí de Thomas de la Serralada Oriental","Línia 4 del metro de Barcelona","Catedral de Girona","Eugeni Xammar i Puigventós","Psitacosaure","David (Donatello)","Capella de San Blas de la catedral de Toledo","Captura i emmagatzematge de diòxid de carboni","Rei Artús","El Senyor dels Anells: Les dues torres","Anells de Júpiter","Capibara","Mamut","Mont Fuji","Nana blanca","Manuel de Falla y Matheu","Dona i ocell","Catedral de Roda d'Isàvena","Escultura romànica","Augment ebullioscòpic","Mare de Déu del Roser (Murillo)","Michael Jordan","Sirenis","El matrimoni Arnolfini","Gastroenteritis rotavírica","Star Wars episodi IV: Una nova esperança","Cygnus X-1","Declaració d'Independència de Lituània","Cal·listo (satèl·lit)","Nucli cel·lular","Actina","Expedició Endurance","Kitsune","Reacció en cadena de la polimerasa","Nebulosa planetària","Teorema del cosinus","Divuit Grans Preludis Corals","Indagació sobre la naturalesa i les causes de la riquesa de les nacions","Catedral de Toledo","Lluís Muncunill i Parellada","Formigues","El Greco","Declinació del llatí","Colosseu","Frida Kahlo","Ateisme","Acrocantosaure","Programa San Marco","Stuart Milner-Barry","El Canto del Loco","Pal·ladianisme","Josep Maria Subirachs i Sitjar","Lèmur de cua anellada","Mare de Déu dels Consellers","Tau de la Balena","Cèl·lula dendrítica","Luis Eugenio Meléndez","Llaunes de sopa Campbell's","Ceràmica i mosaics de l'Hospital de la Santa Creu i Sant Pau","Compsognathus longipes","Hugo Claus","Algorisme de la colònia de formigues","Catedral de Sevilla","Jan van Eyck","Fossa de les cavernes","Crist en majestat de Taüll","Retrat d'una dama (Van der Weyden)","Trident rogenc","Art antic","Pressió osmòtica","Arqueus","Arbre del pa","Integració","Bombardejos atòmics d'Hiroshima i Nagasaki","Jocs Olímpics","Obscured by Clouds","Edward Sheriff Curtis","Vrancke van der Stockt","Electró","Nelson Mandela","Bot (peix)","Californi","Art de l'antiga Grècia","Las Meninas","Porc formiguer","Tintín al Congo","Paritat del zero","Dia de la Terra (Palestina)","Mèxic","Llotja de la Seda","Cervesa","Catedral d'Amiens","Alfred Hitchcock","Retaule gòtic del Monestir de Santes Creus","Catedral de Santiago de Compostel·la","Lliga de Delos","Rata arborícola cresta-roja","Llengües de l'Imperi Romà","Spilocuscus","Seu Vella de Lleida","Antic Egipte","GRB 970508","La Mare de Déu del canceller Rolin","Raffaello Sanzio","Golda Meïr","Màxim tèrmic del Paleocè-Eocè","Mamífers","Art","Talc","Retaule del Sant Esperit","Aston Martin DBS V12","Escultura del Renaixement a la Corona d'Aragó","Riumar","Claustre del Mas del Vent","Mauna Kea","More","Andy Warhol","Samsung Galaxy S III","Ovella","Penjat, arrossegat i esquarterat","Dorudon","Lluna","Bandera de Belarús"];
  let activeKey=KEY;
  const selectedHints=new Map();
  let feedbackSequence=0;
  const topicTypes={
    people:new Set(["Q5"]),
    places:new Set(["Q515","Q6256","Q8502","Q23442","Q4022","Q486972"]),
    screen:new Set(["Q11424","Q5398426","Q24856"]),
    music:new Set(["Q482994","Q7366","Q2188189","Q207628","Q169930"]),
    books:new Set(["Q571","Q8261","Q7725634"]),
    nature:new Set(["Q16521","Q310890"]),
    sports:new Set(["Q13406554","Q27020041"]),
    history:new Set(["Q13418847","Q178561"]),
    games:new Set(["Q7889","Q7058673"])
  };
  const classifiedArticles=new Map();
  const topicPools=new Map();
  const noTopicResults="No s'han trobat articles dels temes triats amb aquests filtres entre els primers resultats.";
  const entry=$("pedEntry"), feedbackEl=$("pedFeedback");
  const updateEntryHeight=()=>feedbackEl.style.setProperty("--ped-entry-height",`${entry.getBoundingClientRect().height}px`);
  updateEntryHeight();
  new ResizeObserver(updateEntryHeight).observe(entry);
  let feedbackTimer;
  const feedback=(message,kind="")=>{
    clearTimeout(feedbackTimer);
    feedbackEl.textContent=message; feedbackEl.className="ped-feedback"+(kind?" "+kind:"")+(message?" follow":"");
    if(message) feedbackTimer=setTimeout(()=>feedbackEl.classList.remove("follow"),3000);
  };
  const validPageId=id=>Number.isSafeInteger(id)&&id>0&&id<=0xffffffff;
  const encodeArticleCode=id=>String(id);
  const decodeArticleCode=code=>{
    const text=code.trim().toUpperCase();
    // Legacy format: V1-<base36(id XOR 0x9e3779b9)>-<id % 97>
    const legacy=/^V1-([0-9A-Z]{1,7})-([0-9]{2})$/.exec(text);
    if(legacy){
      const encoded=parseInt(legacy[1],36);
      if(encoded>0xffffffff) return null;
      const id=(encoded^0x9e3779b9)>>>0;
      return validPageId(id)&&String(id%97).padStart(2,"0")===legacy[2]?id:null;
    }
    if(!/^[0-9]{1,10}$/.test(text)) return null;
    const id=Number(text);
    return validPageId(id)?id:null;
  };

  const tokenize=str=>str.split(/(\s+|[.,;:()"'«»—–\-/]+)/).map(p=>{
    const n=semanticNorm(p);
    return /^[a-zç0-9]+$/.test(n)?{raw:p,n,word:true}:{raw:p,n:"",word:false};
  });
  const save=()=>{
    const saved=saveProgress(activeKey,{
      version:1,title,body:tokens.map(token=>token.raw).join(""),pageId,
      revealed:[...revealed],hints:[...hints],selectedHints:[...selectedHints],
      tries,hits,solution,hist
    },"pedStorageStatus");
    if(activeKey.startsWith(DAILY_KEY)) dailySaveOutcome("pedantle",activeKey.slice(DAILY_KEY.length),solution==="won",saved);
    return saved;
  };
  function restore(saved){
    const count=value=>Number.isSafeInteger(value)&&value>=0;
    const pairs=value=>Array.isArray(value)&&value.every(pair=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==="string");
    const validHints=pairs(saved.hints)&&saved.hints.every(([,options])=>
      options&&typeof options==="object"&&!Array.isArray(options)&&Object.keys(options).length>0&&
      Object.entries(options).every(([kind,hint])=>["syn","sim","sem"].includes(kind)&&hint&&
        typeof hint.label==="string"&&typeof hint.score==="number"&&Number.isFinite(hint.score)));
    if(saved.version!==1||typeof saved.title!=="string"||!saved.title||typeof saved.body!=="string"||
       !(saved.pageId===null||validPageId(saved.pageId))||!Array.isArray(saved.revealed)||
       !saved.revealed.every(word=>typeof word==="string")||!validHints||!pairs(saved.selectedHints)||
       !saved.selectedHints.every(([,kind])=>["syn","sim","sem"].includes(kind))||
       !count(saved.tries)||!count(saved.hits)||saved.hits>saved.tries||
       !["","won","revealed"].includes(saved.solution)||!Array.isArray(saved.hist)||
       !saved.hist.every(item=>item&&typeof item.w==="string"&&
         (item.n===undefined||count(item.n)&&item.n>0)&&["c","s","syn","sem"].every(key=>count(item[key])))){
      throw new Error("Les dades de la partida de Viquipèdia no són vàlides.");
    }
    title=saved.title; tokens=tokenize(saved.body); pageId=saved.pageId;
    revealed=new Set(saved.revealed); hints=new Map(saved.hints);
    selectedHints.clear(); saved.selectedHints.forEach(([word,kind])=>selectedHints.set(word,kind));
    tries=saved.tries; hits=saved.hits; hist=saved.hist.map(item=>item.pista?{...item,rev:Array.isArray(item.rev)?item.rev.filter(x=>typeof x==="string"):[]}:({...item,n:item.n??1})); solution=saved.solution; solved=!!solution;
    render(); $("pedSend").disabled=solved; $("pedReveal").disabled=solved;
    if(pageId!==null){ $("pedShareCode").value=encodeArticleCode(pageId); $("pedCopyCode").disabled=false; }
    else $("pedShareStatus").textContent=MSG.articleCodeGen;
    if(solved){
      renderSolution();
      showArticleSource(title);
      showArticleImage(round,title);
    }
  }

  async function getTopicTitle(topics,excluded,current){
    const key=topics.slice().sort().join(",")+"|"+excluded.slice().sort().join(",");
    if(!topicPools.has(key)){
      const statement=key=>Array.from(topicTypes[key],type=>`P31=${type}`).join("|");
      const query=[`haswbstatement:${topics.map(statement).join("|")}`,...excluded.map(key=>`-haswbstatement:${statement(key)}`)].join(" ");
      let continuation={};
      const matches=[];
      for(let page=0;page<5;page++){
        const searchParams=new URLSearchParams({action:"query",list:"search",srsearch:query,srsort:"incoming_links_desc",srlimit:"50",srprop:"",format:"json",origin:"*",...continuation});
        const data=await fetchJson(`https://www.wikidata.org/w/api.php?${searchParams}`,"Wikidata");
        if(data.error) throw new Error(data.error.info||"Error de Wikidata.");
        if(!Array.isArray(data.query?.search)) throw new Error("Resposta incompleta de Wikidata.");
        if(current!==round) return;
        const ids=data.query.search.map(item=>item.title).filter(id=>/^Q\d+$/.test(id));
        if(ids.length){
          const entityParams=new URLSearchParams({action:"wbgetentities",ids:ids.join("|"),props:"claims|sitelinks",sitefilter:"cawiki",format:"json",origin:"*"});
          const result=await fetchJson(`https://www.wikidata.org/w/api.php?${entityParams}`,"Wikidata");
          if(result.error) throw new Error(result.error.info||"Error de Wikidata.");
          if(!result.entities||typeof result.entities!=="object") throw new Error("Resposta incompleta de Wikidata.");
          if(current!==round) return;
          Object.values(result.entities).forEach(entity=>{
            const article=entity.sitelinks?.cawiki?.title;
            const types=(entity.claims?.P31||[]).map(claim=>claim.mainsnak?.datavalue?.value?.id).filter(Boolean);
            const hasTopic=key=>types.some(type=>topicTypes[key].has(type));
            if(article&&topics.some(hasTopic)&&!excluded.some(hasTopic)) matches.push(article);
          });
        }
        if((matches.length&&page>=1)||!data.continue?.sroffset) break;
        continuation=data.continue;
      }
      if(!matches.length) throw new Error(noTopicResults);
      topicPools.set(key,matches);
    }
    const matches=topicPools.get(key);
    return matches[Math.random()*matches.length|0];
  }

  async function getPopularTitle(topics,excluded,current){
    if(topics.length) return getTopicTitle(topics,excluded,current);
    if(!topPool.length){
      const now=new Date(), articles=new Set();
      for(let offset=1;offset<=3;offset++){
        const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-offset,1));
        const y=d.getUTCFullYear(), m=String(d.getUTCMonth()+1).padStart(2,"0");
        const j=await fetchJson(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/ca.wikipedia/all-access/${y}/${m}/all-days`,"Viquipèdia");
        if(!Array.isArray(j?.items?.[0]?.articles)) throw new Error("Resposta incompleta de Wikimedia.");
        if(current!==round) return;
        j.items[0].articles.map(a=>a.article.replace(/_/g," "))
          .filter(t=>!t.includes(":")&&t!=="Portada"&&t!=="Main Page"&&t.length>2)
          .slice(0,350).forEach(t=>articles.add(t));
      }
      topPool=[...articles];
    }
    if(!topPool.length) throw new Error("No s'han trobat articles populars.");
    if(!excluded.length) return topPool[Math.random()*topPool.length|0];
    const candidates=shuf(topPool);
    for(let i=0;i<candidates.length;i+=50){
      const titles=candidates.slice(i,i+50);
      const unknown=titles.filter(title=>!classifiedArticles.has(title));
      if(unknown.length){
        const params=new URLSearchParams({action:"wbgetentities",sites:"cawiki",titles:unknown.join("|"),props:"claims|sitelinks",sitefilter:"cawiki",format:"json",origin:"*"});
        const data=await fetchJson(`https://www.wikidata.org/w/api.php?${params}`,"Wikidata");
        if(data.error) throw new Error(data.error.info||"Error de Wikidata.");
        if(!data.entities||typeof data.entities!=="object") throw new Error("Resposta incompleta de Wikidata.");
        if(current!==round) return;
        unknown.forEach(title=>classifiedArticles.set(title,null));
        Object.values(data.entities).forEach(entity=>{
          const article=entity.sitelinks?.cawiki?.title;
          const types=(entity.claims?.P31||[]).map(claim=>claim.mainsnak?.datavalue?.value?.id).filter(Boolean);
          if(article&&types.length) classifiedArticles.set(article,types);
        });
      }
      const hasTopic=(types,key)=>types.some(type=>topicTypes[key].has(type));
      const matches=titles.filter(title=>{
        const types=classifiedArticles.get(title);
        return !types||!excluded.some(key=>hasTopic(types,key));
      });
      if(matches.length) return matches[Math.random()*matches.length|0];
    }
    throw new Error("No s'han trobat articles populars amb aquests filtres.");
  }

  async function wiktionarySynonyms(word){
    const out=new Set();
    const j=await fetchJson(`https://ca.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(word)}&format=json&origin=*`,"Viccionari");
    if(j.error) throw new Error(j.error.info||"Error del Viccionari.");
    if(!j.query?.pages) throw new Error("Resposta incompleta del Viccionari.");
    const p=Object.values(j.query.pages)[0];
    if(!p||p.missing!==undefined||!p.extract) return out;
    const lang=p.extract.match(/^==\s*Català\s*==[ \t]*$/m);
    if(!lang) return out;
    const tail=p.extract.slice(lang.index+lang[0].length);
    const nextLanguage=tail.search(/^==[ \t]*[^=\n]+?[ \t]*==[ \t]*$/m);
    const catalan=nextLanguage<0?tail:tail.slice(0,nextLanguage);
    const headings=[...catalan.matchAll(/^(={3,})[ \t]*Sinònims[ \t]*\1[ \t]*$/gmi)];
    headings.forEach(h=>{
      const section=catalan.slice(h.index+h[0].length).split(/^={2,}[^\n]*={2,}[ \t]*$/m)[0];
      section.split(/[,\n;]/).map(w=>w.trim().replace(/\.$/,"")).forEach(w=>{
        if(/^\p{L}[\p{L}\p{M}]*$/u.test(w)) out.add(semanticNorm(w));
      });
    });
    return out;
  }

  const synonymCache=new Map();
  let synonymQueue=Promise.resolve(), nextSynonymRequest=0;
  function queuedSynonyms(word,current){
    const task=synonymQueue.then(async()=>{
      if(current!==round||solved) return null;
      if(synonymCache.has(word)) return synonymCache.get(word);
      const delay=Math.max(0,nextSynonymRequest-Date.now());
      if(delay) await new Promise(resolve=>setTimeout(resolve,delay));
      if(current!==round||solved) return null;
      nextSynonymRequest=Date.now()+500;
      const synonyms=await wiktionarySynonyms(word);
      synonymCache.set(word,synonyms);
      return synonyms;
    });
    synonymQueue=task.then(()=>{},()=>{});
    return task;
  }

  const isSimilarWord=(guessW, hiddenW)=>{
    if(guessW.length>=4 && hiddenW.length>=4){
      const dist=levenshtein(guessW,hiddenW);
      const maxL=Math.max(guessW.length,hiddenW.length);
      if(dist<=2 && (1-dist/maxL)>=0.6) return true;
    }
    return false;
  };

  let flashSet=new Set(), lastMarks=new Set(), flashTimer=null, flashIdx=0, flashSource="";
  const FLASH_MS=6000;
  const flashTouch=()=>{
    clearTimeout(flashTimer);
    if(flashSet.size) flashTimer=setTimeout(()=>{ flashSet=new Set(); flashSource=""; render(); },FLASH_MS);
  };
  const flashClear=()=>{ clearTimeout(flashTimer); flashSet=new Set(); lastMarks=new Set(); flashIdx=0; flashSource=""; };
  const flashAdd=n=>{ if(!n) return; lastMarks.add(n); if(flashSource!=="guess") flashSet=new Set(); flashSource="guess"; flashSet.add(n); flashTouch(); };
  const scrollToFlash=()=>{
    const els=Array.from(document.querySelectorAll("#pedTitle .flash, #pedBody .flash"));
    if(!els.length) return;
    els[flashIdx%els.length].scrollIntoView({block:"center",behavior:"smooth"});
    flashIdx=(flashIdx+1)%els.length;
  };
  const semStrength=score=>Math.max(0,Math.min(1,(score-0.53)/(0.85-0.53)));
  const hintLabels={syn:"Possible sinònim",sim:"Semblança en l'escriptura",sem:"Possible relació semàntica"};
  const renderToks=(arr,isTitle=false)=>arr.map(t=>{
    if(!t.word) return escapeHtml(t.raw);
    const fl=flashSet.has(t.n)?" flash":"";
    if(solved||revealed.has(t.n)) return `<span class="rev${fl}" data-n="${escapeHtml(t.n)}">${escapeHtml(t.raw)}</span>`;
    const options=hints.get(t.n), selected=selectedHints.get(t.n);
    const kind=options&&(options[selected]?selected:options.syn?"syn":options.sim?"sim":"sem"), h=options?.[kind];
    const len=Math.min(8,Math.max(2,t.raw.length));
    const semStyle=kind==="sem"&&h&&typeof h.score==="number"?` style="--sem:${semStrength(h.score).toFixed(2)}"`:"";
    if(h&&!isTitle){
      const multiple=Object.keys(options).length>1, tag=escapeHtml(h.label);
      const label=hintLabels[kind];
      if(multiple){
        const stars=["syn","sim","sem"].filter(other=>other!==kind&&options[other]).map(other=>{ const same=options[other].label===options[kind].label; const st=other==="sem"?` style="--sem:${semStrength(options.sem.score).toFixed(2)}"`:""; return `<button type="button" class="hint-star ${other}${same?" same":""}"${st} data-word="${escapeHtml(t.n)}" data-kind="${other}" aria-label="Mostra la pista: ${hintLabels[other]}${same?" (igual que la mostrada)":""}">${same?"=":"*"}</button>`; }).join("");
        return `<span class="hint-group ${kind}"><button type="button" class="blk ${kind}${fl} has-extra"${semStyle} data-word="${escapeHtml(t.n)}" aria-label="Mostra totes les pistes d'aquest mot ocult">${"■".repeat(len)}</button><span class="hint-tag"><span aria-hidden="true">${tag}</span><span class="hint-stars">${stars}</span></span></span>`;
      }
      return `<button type="button" class="blk ${kind}${fl}"${semStyle} data-word="${escapeHtml(t.n)}" data-tag="${tag}" title="${label}" aria-label="Mostra la pista: ${label}">${"■".repeat(len)}</button>`;
    }
    return `<span class="blk">${"■".repeat(len)}</span>`;
  }).join("");

  let historySort={column:"number",direction:"descending"};
  const histResult=h=>{
    if(h.pista&&h.n===undefined) return `${h.rev.length} ${h.rev.length===1?"mot revelat":"mots revelats"}`;
    const counts=[h.c?`${h.c} ${h.c===1?"exacta":"exactes"}`:"",h.syn?`${h.syn} ${h.syn===1?"possible sinònim":"possibles sinònims"}`:"",h.s?`${h.s} ${h.s===1?"semblant":"semblants"}`:"",h.sem?`${h.sem} ${h.sem===1?"relacionat":"relacionats"}`:""].filter(Boolean).join(" · ")||"0";
    return h.pista?`<span class="cxo-tag" title="Mot revelat per una pista">💡 pista</span> ${counts}`:counts;
  };
  const render=()=>{
    $("pedTries").textContent=tries; $("pedHits").textContent=hits;
    if(solved) $("pedReveal").disabled=true;
    $("pedTitle").innerHTML=renderToks(tokenize(title),true);
    $("pedBody").innerHTML=renderToks(tokens,false);
    let nextNumber=tries;
    const entries=hist.map(h=>{
      if(h.pista&&h.n===undefined) return {h,number:nextNumber+0.5,label:"💡"};
      const end=nextNumber, start=end-(h.n??1)+1;
      nextNumber=start-1;
      return {h,number:start,label:start===end?String(end):`${start}–${end}`};
    });
    if(historySort.column==="number"){
      entries.sort((a,b)=>historySort.direction==="ascending"?a.number-b.number:b.number-a.number);
    }else{
      entries.sort((a,b)=>{
        const order=a.h.w.localeCompare(b.h.w,"ca",{sensitivity:"base"});
        return (historySort.direction==="ascending"?order:-order)||a.number-b.number;
      });
    }
    $("pedHist").innerHTML=entries.map(({h,label})=>`<tr class="${h.pista?"ped-pista":""}" data-w="${escapeHtml(h.pista&&h.n===undefined?h.rev.join(" "):h.w)}" tabindex="0" title="Marca aquest mot al text"><td>${label}</td><td>${escapeHtml(h.w)}</td><td><b>${histResult(h)}</b></td></tr>`).join("");
    const numberActive=historySort.column==="number", wordActive=historySort.column==="word";
    $("pedHistNumberHeader").setAttribute("aria-sort",numberActive?historySort.direction:"none");
    $("pedHistWordHeader").setAttribute("aria-sort",wordActive?historySort.direction:"none");
    $("pedHistNumberSort").querySelector(".ped-sort-arrow").textContent=numberActive?(historySort.direction==="ascending"?"▲":"▼"):"";
    $("pedHistWordSort").querySelector(".ped-sort-arrow").textContent=wordActive?(historySort.direction==="ascending"?"▲":"▼"):"";
  };
  const sortHistory=column=>{
    if(historySort.column===column) historySort.direction=historySort.direction==="ascending"?"descending":"ascending";
    else historySort={column,direction:column==="number"?"descending":"ascending"};
    render();
  };
  $("pedHistNumberSort").onclick=()=>sortHistory("number");
  $("pedHistWordSort").onclick=()=>sortHistory("word");
  const renderSolution=()=>{
    const result=solution==="won"
      ?`<small style="color:var(--ok)">— Trobat en ${tries} ${tries===1?"intent":"intents"}!</small>`
      :'<small style="color:var(--err)">— Descobert</small>';
    $("pedTitle").innerHTML=`<span class="rev">${escapeHtml(title)}</span> ${result}`;
  };

  function showArticleSource(article){
    const target=$("pedSource"), link=document.createElement("a"), license=document.createElement("a");
    link.href=`https://ca.wikipedia.org/wiki/${encodeURIComponent(article.replace(/ /g,"_"))}`;
    link.target="_blank"; link.rel="noopener noreferrer"; link.textContent=article;
    license.href="https://creativecommons.org/licenses/by-sa/4.0/";
    license.target="_blank"; license.rel="noopener noreferrer"; license.textContent="CC BY-SA 4.0";
    target.replaceChildren("Text adaptat i truncat de l'article «",link,"» de la Viquipèdia, disponible sota ",license,".");
    target.hidden=false;
  }

  async function showArticleImage(current,article){
    const target=$("pedImage");
    target.textContent="Carregant la imatge principal…";
    try{
      const params=new URLSearchParams({action:"query",prop:"pageimages",piprop:"thumbnail|name",pithumbsize:"500",titles:article,format:"json",origin:"*"});
      const data=await fetchJson(`https://ca.wikipedia.org/w/api.php?${params}`,"Viquipèdia");
      if(data.error) throw new Error(data.error.info||"Error de la Viquipèdia.");
      if(!data.query?.pages) throw new Error("Resposta incompleta de la Viquipèdia.");
      if(current!==round||!solved||title!==article) return;
      const page=Object.values(data.query.pages)[0], source=page?.thumbnail?.source;
      target.textContent="";
      if(!source){ target.textContent="Aquest article no té cap imatge principal disponible."; return; }
      if(!page.pageimage) throw new Error("No s'ha rebut el nom del fitxer de la imatge.");
      const url=new URL(source);
      if(url.protocol!=="https:") throw new Error("Adreça d'imatge no segura.");
      const link=document.createElement("a");
      link.href=`https://ca.wikipedia.org/wiki/${encodeURIComponent("Fitxer:"+page.pageimage.replace(/ /g,"_"))}`;
      link.target="_blank"; link.rel="noopener noreferrer"; link.textContent="Autoria i llicència de la imatge";
      const img=document.createElement("img");
      img.className="ped-image"; img.alt=`Imatge principal de ${article}`;
      img.onerror=()=>{ if(current===round){ console.error("No s'ha pogut carregar la imatge."); target.textContent="No s'ha pogut carregar la imatge principal."; } };
      img.src=url.href; target.append(img,link);
    }catch(error){
      if(current!==round) return;
      console.error(MSG.mainImageFail,error);
      target.textContent=MSG.mainImageFail;
    }
  }

  function resetRound(){
    ++round;
    title=""; tokens=[]; pageId=null; solution=""; busy=false; solved=false; tries=0; hits=0; hist=[]; revealed=new Set(); hints.clear(); selectedHints.clear(); flashClear();
    $("pedSend").disabled=true; $("pedReveal").disabled=true; $("pedInput").value=""; feedback("");
    $("pedShareCode").value=""; $("pedCopyCode").disabled=true; $("pedShareStatus").textContent="";
    $("pedTries").textContent="0"; $("pedHits").textContent="0";
    $("pedTitle").textContent="Carregant article…"; $("pedBody").textContent=""; $("pedImage").textContent=""; $("pedSource").textContent=""; $("pedSource").hidden=true; $("pedHist").innerHTML="";
  }
  function setMode(key){
    activeKey=key;
    const daily=key!==KEY;
    showGameMode("pedMode",daily?"repte diari":"habitual",daily?key.slice(DAILY_KEY.length):"");
    $("pedToday").disabled=daily;
    $("pedSaved").disabled=!daily;
    refreshDailyStatus("pedantle");
  }
  async function loadArticle(sharedPageId=null,dailyTitle=null){
    resetRound();
    const current=round;
    const topics=Array.from(document.querySelectorAll('input[name="pedTopic"]:checked'),input=>input.value);
    const excluded=Array.from(document.querySelectorAll('input[name="pedExclude"]:checked'),input=>input.value);
    if(sharedPageId===null&&dailyTitle===null&&topics.some(topic=>excluded.includes(topic))){
      $("pedTitle").textContent="El tema triat també està exclòs. Canvia els filtres i prova-ho de nou.";
      return;
    }
    try{
      const nextTitle=sharedPageId===null?(dailyTitle??await getPopularTitle(topics,excluded,current)):null;
      if(current!==round) return;
      if(sharedPageId===null&&!nextTitle) throw new Error("No s'han trobat articles populars.");
      const params=new URLSearchParams({action:"parse",prop:"text",section:"0",format:"json",origin:"*"});
      if(sharedPageId===null) params.set("page",nextTitle); else params.set("pageid",String(sharedPageId));
      if(dailyTitle!==null) params.set("redirects","1");
      const d=await fetchJson(`https://ca.wikipedia.org/w/api.php?${params}`,"Viquipèdia");
      if(sharedPageId!==null&&["missingtitle","nosuchpageid"].includes(d.error?.code)) throw new Error("No s'ha trobat l'article d'aquest codi.");
      if(d.error) throw new Error(d.error.info||"Error de la Viquipèdia.");
      if(!d?.parse?.text?.["*"]) throw new Error("L'article no té contingut disponible.");
      if(current!==round||solved) return;
      if(sharedPageId!==null&&(d.parse.pageid!==sharedPageId||!d.parse.title||d.parse.title.includes(":"))) throw new Error("No s'ha trobat l'article d'aquest codi.");
      title=d.parse.title||nextTitle;
      const tmp=document.createElement("div"); tmp.innerHTML=d.parse.text["*"];
      tmp.querySelectorAll('style,script,table,sup.reference,.mw-ref,.mw-references-wrap,.reflist,ol.references,[typeof~="mw:Extension/ref"],[typeof~="mw:Extension/references"]').forEach(el=>el.remove());
      tokens=tokenize((tmp.textContent||"").replace(/\s+/g," ").trim().slice(0,2200));
      render(); $("pedSend").disabled=false; $("pedReveal").disabled=false;
      if(validPageId(d.parse.pageid)){ pageId=d.parse.pageid; $("pedShareCode").value=encodeArticleCode(pageId); $("pedCopyCode").disabled=false; }
      else $("pedShareStatus").textContent=MSG.articleCodeGen;
      save();
    }catch(error){
      if(current!==round) return;
      console.error("No s'ha pogut carregar l'article.",error);
      $("pedTitle").textContent=/^(Wikidata|Viquipèdia): HTTP 429$/.test(error.message)
        ?"Wikimedia ha limitat temporalment les peticions (429). Espera una estona i torna-ho a provar."
        :error.message==="No s'han trobat articles populars amb aquests filtres."||error.message===noTopicResults||error.message==="No s'ha trobat l'article d'aquest codi."?error.message:"No s'ha pogut carregar l'article. Comprova la connexió i prova'n un altre.";
    }
  }

  async function guess(){
    if(!title||solved||busy) return;
    const raw=$("pedInput").value.trim(), k=semanticNorm(raw); if(!k)return;
    const current=round, currentFeedback=++feedbackSequence, words=new Map(raw.split(/\s+/).map(w=>[semanticNorm(w),w]).filter(([w])=>w));
    const previousWords=new Set(hist.filter(h=>!(h.pista&&h.n===undefined)).flatMap(h=>h.w.split(/\s+/).map(semanticNorm)));
    const repeated=[];
    for(const [w,original] of words){
      if(previousWords.has(w)){ repeated.push(original); words.delete(w); }
    }
    const repeatMessage=repeated.length?`Ja ${repeated.length===1?"havies provat":"havies provat aquests mots"}: ${repeated.join(", ")}.`:"";
    if(!words.size){ $("pedInput").value=""; feedback(repeatMessage); return; }
    flashClear();
    busy=true; $("pedSend").disabled=true;
    tries+=words.size;
    let totalCount=0, hitCount=0, synonymError=false, synonymLimited=false, semanticError=false;
    const hiddenCounts=new Map(), hiddenForms=new Map();
    tokens.filter(t=>t.word&&!revealed.has(t.n)).forEach(t=>{
      hiddenCounts.set(t.n,(hiddenCounts.get(t.n)||0)+1);
      if(!hiddenForms.has(t.n)) hiddenForms.set(t.n,new Set());
      hiddenForms.get(t.n).add(t.raw.toLowerCase().normalize("NFC"));
    });
    const missing=[], titleTokens=tokenize(title).filter(t=>t.word), entriesByWord=new Map();
    for(const [w,original] of words){
      const cnt=tokens.filter(t=>t.word&&t.n===w).length+titleTokens.filter(t=>t.n===w).length;
      totalCount+=cnt;
      entriesByWord.set(w,{w:original,n:1,c:cnt,s:0,syn:0,sem:0});
      if(cnt>0){ hitCount++; flashAdd(w); revealed.add(w); hints.delete(w); selectedHints.delete(w); }
      else missing.push([w,original]);
    }
    hits+=hitCount;
    const tWords=titleTokens.filter(t=>t.n.length>1).map(t=>t.n);
    if(k===semanticNorm(title)||(tWords.length>0&&tWords.every(w=>revealed.has(w)))){ solved=true; solution="won"; revealed.add(semanticNorm(title)); }
    const entries=[...entriesByWord.values()];
    hist.unshift(...entries.slice().reverse());
    const latestEntry=entries[entries.length-1];
    $("pedInput").value="";
    feedback([repeatMessage,totalCount?`Encert! ${totalCount} ${totalCount===1?"aparició":"aparicions"} al títol o a l'article.`:"Buscant paraules semblants…"].filter(Boolean).join(" · "),totalCount?"hit":"");
    render(); save();
    if(solved) {
      renderSolution();
      showArticleSource(title);
      showArticleImage(current,title);
    } else {
      let model=null;
      try{ model=getSemanticModel(); }
      catch(error){ console.error(MSG.semanticLoad,error); semanticError=true; }
      const missingWords=new Set(missing.map(([w])=>w));
      const matchedKindsByWord=new Map([...words.keys()].map(w=>[w,new Map()])), priority={sem:1,sim:2,syn:3};
      const recordMatch=(w,hn,kind)=>{
        const matchedKinds=matchedKindsByWord.get(w);
        if(!matchedKinds.has(hn)||priority[kind]>priority[matchedKinds.get(hn)]) matchedKinds.set(hn,kind);
        flashAdd(hn);
      };
      const setHint=(hn,kind,w,score=0)=>{
        const options=hints.get(hn)||{}, previous=options[kind];
        if(previous&&kind==="sem"&&score<=previous.score) return false;
        options[kind]={label:`~${w}`,score};
        hints.set(hn,options);
        return true;
      };
      // Paraula amagada: la grafia exacta de l'article. Paraula provada: la grafia exacta si porta
      // accents; si no, totes les grafies possibles (te/té), quedant-se amb la més propera.
      const targetsOf=hn=>{
        const exact=[...hiddenForms.get(hn)].map(f=>model.exact.get(f)).filter(i=>i!==undefined);
        return exact.length?exact:model.variants(hn);
      };
      const sourcesOf=original=>{
        const typed=model.exact.get(original.toLowerCase().normalize("NFC"));
        return typed!==undefined&&/[\u0300-\u036f]/.test(original.normalize("NFD"))?[typed]:model.variants(original);
      };
      for(const [w,original] of words){
        const sources=model?sourcesOf(original):[], fallback=model?.pick(original);
        hiddenCounts.forEach((count,hn)=>{
          if(revealed.has(hn)) return;
          let score=0, best=fallback;
          if(w.length>=4&&hn.length>=4&&sources.length){
            const targets=targetsOf(hn);
            for(const source of sources) for(const target of targets){
              const s=model.similarity(source,target);
              if(s>score){ score=s; best=source; }
            }
          }
          const shown=best!==undefined?model.words[best]:original.toLowerCase();
          const similar=missingWords.has(w)&&isSimilarWord(w,hn);
          // A weaker semantic match than the existing hint is not shown, so it must not be counted either.
          const semApplied=score>=0.53&&setHint(hn,"sem",shown,score);
          if(similar){ recordMatch(w,hn,"sim"); setHint(hn,"sim",shown,score); }
          else if(semApplied) recordMatch(w,hn,"sem");
        });
      }
      const updateFeedback=()=>{
        let simHits=0, synHits=0, semHits=0;
        matchedKindsByWord.forEach((matchedKinds,w)=>{
          const entry=entriesByWord.get(w);
          let entrySimHits=0, entrySynHits=0, entrySemHits=0;
          matchedKinds.forEach((kind,hn)=>{
            const count=hiddenCounts.get(hn);
            if(kind==="syn") entrySynHits+=count;
            else if(kind==="sim") entrySimHits+=count;
            else entrySemHits+=count;
          });
          entry.s=entrySimHits; entry.syn=entrySynHits; entry.sem=entrySemHits;
          simHits+=entrySimHits; synHits+=entrySynHits; semHits+=entrySemHits;
        });
        const details=[repeatMessage,totalCount?`Encert! ${totalCount} ${totalCount===1?"aparició":"aparicions"}`:"",
          synHits?`${synHits} ${synHits===1?"possible sinònim":"possibles sinònims"}`:"",
          simHits?`${simHits} ${simHits===1?"semblant":"semblants"} en l'escriptura`:"",
          semHits?`${semHits} ${semHits===1?"possible relació semàntica":"possibles relacions semàntiques"}`:"",
          synonymLimited?"El Viccionari ha limitat les peticions de sinònims.":synonymError?"No s'han pogut consultar els sinònims.":"",
          semanticError?MSG.semanticLoad:"",
          !totalCount&&!synHits&&!simHits&&!semHits&&!synonymError&&!semanticError?"Cap coincidència. Prova un altre mot.":""].filter(Boolean);
        if(hist[0]===latestEntry&&currentFeedback===feedbackSequence) feedback(details.join(" · "),totalCount?"hit":synHits||simHits||semHits?"similar":"");
        render(); save();
      };
      updateFeedback();
      busy=false; $("pedSend").disabled=false;
      missing.filter(([w])=>w.length>=4).forEach(([w,original])=>{
        queuedSynonyms(original.toLowerCase().normalize("NFC"),current).then(synonyms=>{
          if(current!==round||solved||!synonyms) return;
          hiddenCounts.forEach((count,hn)=>{
            if(!revealed.has(hn)&&synonyms.has(hn)){
              recordMatch(w,hn,"syn"); setHint(hn,"syn",original.toLowerCase());
            }
          });
          updateFeedback();
        },error=>{
          console.error("No s'han pogut consultar els sinònims.",error);
          if(current!==round||solved) return;
          synonymError=true;
          if(isRateLimited(error)) synonymLimited=true;
          updateFeedback();
        });
      });
      return;
    }
    busy=false; $("pedSend").disabled=solved;
  }

  $("pedEntry").onsubmit=e=>{ e.preventDefault(); guess(); };
  const keepKeyboard=(el,handler)=>{
    let hadFocus=false;
    el.addEventListener("mousedown",e=>e.preventDefault());
    el.addEventListener("pointerdown",()=>{ hadFocus=document.activeElement===$("pedInput"); },true);
    el.addEventListener("click",e=>{
      handler(e);
      if(hadFocus&&document.activeElement!==$("pedInput")) $("pedInput").focus({preventScroll:true});
      hadFocus=false;
    });
  };
  keepKeyboard(feedbackEl,()=>{
    if(!lastMarks.size) return;
    if(flashSource!=="guess"||!flashSet.size){ flashSet=new Set(lastMarks); flashSource="guess"; flashIdx=0; render(); }
    flashTouch();
    scrollToFlash();
  });
  keepKeyboard($("pedHist"),event=>{
    const row=event.target.closest("tr[data-w]");
    if(!row) return;
    const marks=new Set();
    for(const w of row.dataset.w.split(/\s+/).map(semanticNorm).filter(Boolean)){
      if(revealed.has(w)) marks.add(w);
      hints.forEach((options,hn)=>{
        if(!revealed.has(hn)&&Object.values(options).some(o=>semanticNorm(String(o.label).replace(/^~/,""))===w)) marks.add(hn);
      });
    }
    if(!marks.size) return;
    flashSet=marks; flashSource="history"; flashIdx=0;
    render(); flashTouch();
    scrollToFlash();
  });
  $("pedHist").addEventListener("keydown",e=>{
    if(e.key==="Enter"||e.key===" "){ const row=e.target.closest("tr[data-w]"); if(row){ e.preventDefault(); row.click(); } }
  });
  let inputFocusedBeforeHintClick=false, restoreInputFocusOnHintClose=false;
  document.addEventListener("pointerdown",event=>{
    inputFocusedBeforeHintClick=event.target instanceof Element&&
      !!event.target.closest("#pedBody button.blk[data-word]")&&document.activeElement===$("pedInput");
  },true);
  $("pedBody").addEventListener("click",event=>{
    const star=event.target.closest("button.hint-star");
    if(star){
      const index=Array.from($("pedBody").querySelectorAll(".hint-group")).indexOf(star.closest(".hint-group"));
      selectedHints.set(star.dataset.word,star.dataset.kind);
      render(); save();
      if(event.detail===0) $("pedBody").querySelectorAll(".hint-group")[index]?.querySelector("button.blk")?.focus({preventScroll:true});
      return;
    }
    const button=event.target.closest("button[data-word]");
    if(!button) return;
    const options=hints.get(button.dataset.word), list=$("pedHintList");
    list.replaceChildren();
    for(const [kind,label] of [["syn","Possible sinònim"],["sim","Semblança d'escriptura"],["sem","Relació semàntica"]]){
      if(!options?.[kind]) continue;
      const item=document.createElement("li"), word=document.createElement("span");
      word.className=`hint-word ${kind}`; if(kind==="sem"&&typeof options.sem.score==="number") word.style.setProperty("--sem",semStrength(options.sem.score).toFixed(2)); word.textContent=options[kind].label.slice(1);
      item.append(`${label}: `,word); list.appendChild(item);
    }
    restoreInputFocusOnHintClose=event.detail===0
      ?document.activeElement===$("pedInput")
      :inputFocusedBeforeHintClick;
    inputFocusedBeforeHintClick=false;
    $("pedHintDialog").showModal();
  });
  $("pedHintClose").onclick=()=>$("pedHintDialog").close();
  $("pedHintDialog").onclose=()=>{
    if(restoreInputFocusOnHintClose) setTimeout(()=>$("pedInput").focus(),0);
    restoreInputFocusOnHintClose=false;
  };
  $("pedReveal").onclick=()=>{ if(solved) return; $("pedRevealHint").disabled=!tokens.length; $("pedRevealDialog").showModal(); };
  $("pedRevealHint").onclick=async()=>{
    if(solved||!tokens.length||busy) return;
    const titleWords=new Set(tokenize(title).filter(t=>t.word).map(t=>t.n));
    const counts=new Map();
    tokens.forEach(t=>{ if(t.word&&!revealed.has(t.n)&&!titleWords.has(t.n)) counts.set(t.n,(counts.get(t.n)||0)+1); });
    const strict=[...counts].filter(([n,c])=>n.length>4&&c>1).map(([n])=>n);
    const pool=strict.length?strict:[...counts.keys()];
    $("pedRevealDialog").close();
    if(!pool.length){ feedback("No queda cap mot per revelar."); return; }
    const word=shuf(pool)[0];
    const shown=tokens.find(t=>t.word&&t.n===word)?.raw||word;
    const previousInput=$("pedInput").value, current=round, before=hist.length;
    $("pedInput").value=shown;
    await guess();
    if(current!==round) return;
    $("pedInput").value=previousInput;
    if(hist.length>before){ hist[0].pista=true; render(); save(); }
  };
  $("pedRevealCancel").onclick=()=>$("pedRevealDialog").close();
  $("pedRevealConfirm").onclick=()=>{
    $("pedRevealDialog").close();
    if(solved)return;
    solved=true; solution="revealed"; $("pedSend").disabled=true; feedback("Solució descoberta."); render(); renderSolution(); save(); showArticleSource(title); showArticleImage(round,title);
  };
  $("pedCopyCode").onclick=async()=>{
    const code=$("pedShareCode").value, current=round;
    try{
      if(!navigator.clipboard?.writeText) throw new Error("Porta-retalls no disponible.");
      await navigator.clipboard.writeText(code);
      if(current===round) $("pedShareStatus").textContent="Codi copiat.";
    }catch(error){
      if(current!==round) return;
      console.error("No s'ha pogut copiar el codi.",error);
      $("pedShareCode").focus(); $("pedShareCode").select();
      $("pedShareStatus").textContent="No s'ha pogut copiar automàticament. Copia el codi seleccionat.";
    }
  };
  const loadCode=()=>{
    const pageId=decodeArticleCode($("pedJoinCode").value);
    if(pageId===null){ $("pedShareStatus").textContent="El codi no és vàlid. Comprova'l i torna-ho a provar."; return; }
    $("pedShareDialog").close();
    setMode(KEY);
    loadArticle(pageId);
  };
  $("pedShareOpen").onclick=()=>{ $("pedShareDialog").showModal(); $("pedJoinCode").focus(); };
  $("pedShareClose").onclick=()=>$("pedShareDialog").close();
  $("pedShareDialog").onkeydown=e=>{ if(e.key==="Escape"){ e.preventDefault(); $("pedShareDialog").close(); } };
  $("pedLoadCode").onclick=loadCode;
  $("pedJoinCode").onkeydown=e=>{ if(e.key==="Enter"){ e.preventDefault(); loadCode(); } };
  const updateFilterSummary=()=>{
    const selected=Array.from(document.querySelectorAll('input[name="pedTopic"]:checked'));
    const included=new Set(selected.map(input=>input.value));
    document.querySelectorAll('input[name="pedExclude"]').forEach(input=>{
      input.disabled=included.has(input.value);
      if(input.disabled) input.checked=false;
    });
    const count=document.querySelectorAll('input[name="pedExclude"]:checked').length;
    const topics=selected.length?selected.map(input=>input.parentElement.textContent.trim()).join(", "):"Tots";
    $("pedFilterSummary").textContent=topics+(count?` · ${count} ${count===1?"tema exclòs":"temes exclosos"}`:"");
  };
  document.querySelectorAll('input[name="pedTopic"]').forEach(input=>input.addEventListener("change",updateFilterSummary));
  document.querySelectorAll('input[name="pedExclude"]').forEach(input=>input.addEventListener("change",updateFilterSummary));
  updateFilterSummary();
  $("pedNew").onclick=()=>{ setMode(KEY); loadArticle(); };
  $("pedToday").onclick=()=>{
    const day=localDay(), key=DAILY_KEY+day;
    try{
      const saved=localStorage.getItem(key);
      setMode(key);
      if(saved!==null){ resetRound(); restore(JSON.parse(saved)); }
      else {
        loadArticle(null,dailyArticles[dailyIndex(day,dailyArticles.length)]);
      }
    }catch(error){
      console.error("No s'ha pogut recuperar el repte diari de Viquipèdia.",error);
      $("pedStorageStatus").textContent="No s'ha pogut recuperar el repte diari.";
    }
  };
  $("pedSaved").onclick=()=>{
    try{
      const saved=localStorage.getItem(KEY);
      if(saved===null){ $("pedStorageStatus").textContent="No hi ha cap partida habitual guardada."; return; }
      resetRound(); setMode(KEY); restore(JSON.parse(saved));
    }catch(error){
      console.error("No s'ha pogut recuperar la partida de Viquipèdia.",error);
      $("pedStorageStatus").textContent="No s'ha pogut recuperar la partida habitual guardada.";
    }
  };
  $("pedToday").onclick();
  if(!refreshDailyStatus("pedantle")) $("pedSaved").onclick();
})();
getSemanticModel();
refreshDailyStatuses();
window.appReady=true;
window.finishLoadingScreen();
