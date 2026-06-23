
let baseProblems=[],customProblems=[],csvSets=[],problems=[],filtered=[],idx=0,voices=[],autoMode=false,speechToken=0;
const $=id=>document.getElementById(id);
const state={ratings:JSON.parse(localStorage.getItem("ratings_v154")||"{}"),excluded:JSON.parse(localStorage.getItem("excluded_v154")||"{}"),settings:JSON.parse(localStorage.getItem("settings_v154")||"{}")};

const PROGRESS_KEY="lastProgress_v154";
let wakeLock=null,backgroundMode=false,keepAliveAudio=null;
function saveProgress(){
  const p=current&&current(); if(!p)return;
  try{
    localStorage.setItem(PROGRESS_KEY,JSON.stringify({
      id:p.id,idx:idx,category:$("categorySelect")?.value||"すべて",
      order:$("orderSelect")?.value||"sequential",
      search:$("searchInput")?.value||"",
      folder:typeof folderState!=="undefined"?folderState.activeFolderId:"all",
      time:Date.now()
    }));
  }catch(e){}
}
function restoreProgress(){
  try{
    const saved=JSON.parse(localStorage.getItem(PROGRESS_KEY)||"null");
    if(!saved)return false;
    if(saved.category&&$("categorySelect")&&[...$("categorySelect").options].some(o=>o.value===saved.category))$("categorySelect").value=saved.category;
    if(saved.order&&$("orderSelect"))$("orderSelect").value=saved.order;
    if(saved.search&&$("searchInput"))$("searchInput").value=saved.search;
    if(typeof folderState!=="undefined"&&saved.folder)folderState.activeFolderId=saved.folder;
    applyFilters();
    const pos=filtered.findIndex(p=>p.id===saved.id);
    if(pos>=0){idx=pos;return true;}
    if(Number.isFinite(saved.idx)&&saved.idx>=0&&saved.idx<filtered.length){idx=saved.idx;return true;}
  }catch(e){}
  return false;
}
async function enableWakeLock(){
  try{
    if("wakeLock" in navigator){
      wakeLock=await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release",()=>{wakeLock=null;});
    }
  }catch(e){}
}
function releaseWakeLock(){try{if(wakeLock)wakeLock.release();}catch(e){} wakeLock=null;}
function setupKeepAliveAudio(){
  if(keepAliveAudio)return;
  try{
    const audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    const osc=audioCtx.createOscillator();
    const gain=audioCtx.createGain();
    gain.gain.value=0.00001;
    osc.frequency.value=20;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    keepAliveAudio={audioCtx,osc,gain};
  }catch(e){}
}
function stopKeepAliveAudio(){
  try{if(keepAliveAudio){keepAliveAudio.osc.stop();keepAliveAudio.audioCtx.close();}}catch(e){}
  keepAliveAudio=null;
}
async function enableBackgroundPlayback(){
  backgroundMode=true;
  setupKeepAliveAudio();
  await enableWakeLock();
  if($("backgroundAudioStatus"))$("backgroundAudioStatus").textContent="バックグラウンド再生補助：ON";
  if($("backgroundAudioBtn"))$("backgroundAudioBtn").textContent="バックグラウンド再生補助ON";
  try{localStorage.setItem("backgroundMode_v154","true");}catch(e){}
}
function disableBackgroundPlayback(){
  backgroundMode=false;
  releaseWakeLock();
  stopKeepAliveAudio();
  if($("backgroundAudioStatus"))$("backgroundAudioStatus").textContent="バックグラウンド再生補助：OFF";
  if($("backgroundAudioBtn"))$("backgroundAudioBtn").textContent="バックグラウンド再生補助";
  try{localStorage.setItem("backgroundMode_v154","false");}catch(e){}
}
async function toggleBackgroundPlayback(){
  if(backgroundMode)disableBackgroundPlayback();else await enableBackgroundPlayback();
}
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible"&&backgroundMode)enableWakeLock();
});

window.addEventListener("DOMContentLoaded",()=>{load().catch(e=>{console.error(e);$("jpText").textContent="読み込みエラー: "+e.message;});});

async function load(){
  const res=await fetch("problems.json",{cache:"no-store"});
  baseProblems=await res.json();
  customProblems=JSON.parse(localStorage.getItem("customProblems_v154")||"[]");
  csvSets=JSON.parse(localStorage.getItem("csvSets_v154")||"[]");
  rebuildProblems();
  setupCategories();applyFilters();setupVoices();restoreSettings();restoreProgress();setupListLabels();render();renderList();renderCsvSetList();setupExplainSwipe();
  if($("autoSpeakCheck").checked)setTimeout(()=>speakCurrent("jp"),300);
}
function rebuildProblems(){
  const setProblems=csvSets.flatMap(set=>(set.problems||[]).map(p=>({...p,csvSetId:set.id,csvSetName:set.name})));
  problems=[...baseProblems,...customProblems,...setProblems];
}
function saveAll(){localStorage.setItem("ratings_v154",JSON.stringify(state.ratings));localStorage.setItem("excluded_v154",JSON.stringify(state.excluded));localStorage.setItem("settings_v154",JSON.stringify(state.settings));}
function saveCsvSets(){localStorage.setItem("csvSets_v154",JSON.stringify(csvSets));}
function current(){return filtered[idx];}
function hay(p){return [p.jp,p.en,p.category,p.explanation,p.csvSetName,...(p.slots||[]).flatMap(s=>[s.text,s.label])].join(" ").toLowerCase();}
function setupCategories(){
  const cats=["すべて",...Array.from(new Set(problems.map(p=>p.category).filter(Boolean)))];
  $("categorySelect").innerHTML=cats.map(c=>`<option value="${attr(c)}">${esc(c)}</option>`).join("");
}
function applyFilters(){
  const cat=$("categorySelect").value||"すべて", q=$("searchInput").value.trim().toLowerCase(), order=$("orderSelect").value;
  filtered=problems.filter(p=>{
    if(cat!="すべて"&&p.category!==cat)return false;
    if(order==="excluded"&&!state.excluded[p.id])return false;
    if(order!=="excluded"&&state.excluded[p.id])return false;
    if(q&&!hay(p).includes(q))return false;
    return true;
  });
  if(order==="random")filtered.sort(()=>Math.random()-.5);
  if(order==="weak")filtered.sort((a,b)=>(state.ratings[a.id]||99)-(state.ratings[b.id]||99));
  idx=Math.min(idx,Math.max(0,filtered.length-1));
}
function updateSlider(){const total=Math.max(filtered.length,1);$("problemSlider").max=String(total);$("problemSlider").value=String(Math.min(idx+1,total));$("sliderLabel").textContent=`${Math.min(idx+1,total)} / ${total}`;}
function render(){
  const p=current();if($("fullInput"))$("fullInput").value="";
  if(!p){$("counter").textContent="0 / 0";$("tagBadge").textContent="問題なし";$("jpText").textContent="条件に合う問題がありません。";$("slotArea").innerHTML="";updateSlider();return;}
  $("counter").textContent=`${idx+1} / ${filtered.length}`;$("tagBadge").textContent=p.csvSetName||p.category||"";$("jpText").textContent=p.jp;updateSlider();
  const hint=$("hintLevel").value;
  $("slotArea").innerHTML=(p.slots||[]).map((s,i)=>{
    const n=i+1;const show=hint==="all"||(Number(hint)>=n&&Number(hint)>0);
    return `<div class="slotBox ${show?'revealed':''}" data-answer="${attr(s.text)}">
      <div class="slotHeader"><div><span class="slotNumber">slot${n}</span> <span class="slotLabel">${esc(s.label||"語順ユニット")}</span></div><span class="tapHint">${show?'表示中':'タップで表示'}</span></div>
      <div class="slotAnswer" style="${show?'display:block':''}">${esc(s.text)}</div>
    </div>`;
  }).join("");
  document.querySelectorAll("#slotArea .slotBox").forEach(box=>box.addEventListener("click",()=>revealSlot(box)));
  const structure=(p.slots||[]).map((s,i)=>`slot${i+1}（${s.label||"語順ユニット"}）: ${s.text}`).join("\n");
  const explanation=p.explanation||"英語の出現順にslot1から順番に入力します。";
  $("enText").textContent=p.en;
  $("structureText").textContent=structure;
  $("exText").textContent=explanation;
  if($("practiceEnText"))$("practiceEnText").textContent=p.en;
  if($("practiceStructureText"))$("practiceStructureText").textContent=structure;
  if($("practiceExText"))$("practiceExText").textContent=explanation;
  if($("practiceExplainBox"))$("practiceExplainBox").style.display="none";
  saveProgress();
}

function revealSlot(box){const ans=box.querySelector(".slotAnswer"),hint=box.querySelector(".tapHint");if(ans)ans.style.display="block";box.classList.add("revealed");if(hint)hint.textContent="表示中";}
function checkAnswer(){document.querySelectorAll("#slotArea .slotBox").forEach(box=>{revealSlot(box);box.classList.remove("correct","wrong");});showPracticeExplanation();}
function next(){if(!filtered.length)return;idx=(idx+1)%filtered.length;render();showTab("practice");scrollTopCard();if($("autoSpeakCheck").checked&&!autoMode)setTimeout(()=>speakCurrent("jp"),250);}
function prev(){if(!filtered.length)return;idx=(idx-1+filtered.length)%filtered.length;render();showTab("practice");scrollTopCard();}
function scrollTopCard(){const el=$("practiceCard");if(el)el.scrollIntoView({behavior:"smooth",block:"start"});}
function clearInputs(){document.querySelectorAll("#slotArea .slotAnswer").forEach(a=>a.style.display="none");document.querySelectorAll("#slotArea .slotBox").forEach(b=>{b.classList.remove("revealed","correct","wrong");const h=b.querySelector(".tapHint");if(h)h.textContent="タップで表示";});if($("fullInput"))$("fullInput").value="";}
function showPracticeExplanation(){const box=$("practiceExplainBox");if(!box)return;box.style.display=box.style.display==="none"||!box.style.display?"block":"none";if(box.style.display==="block")box.scrollIntoView({behavior:"smooth",block:"nearest"});}

function allSlots(){const out=[];problems.forEach(p=>(p.slots||[]).forEach((s,i)=>out.push({problem:p,slot:s,index:i})));return out;}
function setupListLabels(){const labels=[...new Set(allSlots().map(x=>x.slot.label||"語順ユニット"))].sort((a,b)=>a.localeCompare(b));const cur=$("listLabelSelect").value||"all";$("listLabelSelect").innerHTML=['<option value="all">すべて</option>',...labels.map(l=>`<option value="${attr(l)}">${esc(l)}</option>`)].join("");if([...$("listLabelSelect").options].some(o=>o.value===cur))$("listLabelSelect").value=cur;}
function renderList(){
  setupListLabels();
  const mode=$("listModeSelect").value,label=$("listLabelSelect").value,q=$("listSearch").value.trim().toLowerCase();
  if(mode==="labels"){
    const map=new Map();
    allSlots().forEach(x=>{const lab=x.slot.label||"語順ユニット";if(q&&!lab.toLowerCase().includes(q))return;if(!map.has(lab))map.set(lab,{count:0,terms:new Set()});map.get(lab).count++;map.get(lab).terms.add(x.slot.text);});
    const entries=[...map.entries()].sort((a,b)=>b[1].count-a[1].count);
    $("listStats").textContent=`${entries.length} 分類`;
    $("unitList").innerHTML=entries.map(([lab,r])=>`<div class="unitItem"><div class="unitTitle"><span>${esc(lab)}</span><span class="unitCount">${r.terms.size}種類 / ${r.count}例</span></div><div class="exampleActions"><button onclick="document.getElementById('listModeSelect').value='terms';document.getElementById('listLabelSelect').value='${attr(lab)}';renderList();">この分類の語句を見る</button></div></div>`).join("")||"<div class='unitItem'>該当なし</div>";
    return;
  }
  const map=new Map();
  allSlots().forEach(x=>{const lab=x.slot.label||"語順ユニット",term=x.slot.text||"";if(label!=="all"&&lab!==label)return;if(q&&!term.toLowerCase().includes(q)&&!lab.toLowerCase().includes(q)&&!hay(x.problem).includes(q))return;const key=lab+"|||"+term;if(!map.has(key))map.set(key,{label:lab,term,items:[]});map.get(key).items.push(x.problem);});
  const entries=[...map.values()].sort((a,b)=>b.items.length-a.items.length||a.term.localeCompare(b.term));
  $("listStats").textContent=`${entries.length} 語句`;
  $("unitList").innerHTML=entries.map(e=>{const unique=[...new Map(e.items.map(p=>[p.id,p])).values()];return `<div class="unitItem"><div class="unitTitle"><span>${esc(e.term)}</span><span class="unitCount">${esc(e.label)} / ${unique.length}例</span></div><div class="exampleList">${unique.slice(0,5).map(p=>`<div class="exampleItem"><div class="exampleJp">${esc(p.jp)}</div><div class="exampleEn">${esc(p.en)}</div><div class="exampleActions"><button onclick="jumpToProblem('${p.id}')">この問題へ</button></div></div>`).join("")}</div></div>`;}).join("")||"<div class='unitItem'>該当なし</div>";
}
function jumpToProblem(id){let pos=filtered.findIndex(p=>p.id===id);if(pos<0){$("categorySelect").value="すべて";$("searchInput").value="";applyFilters();pos=filtered.findIndex(p=>p.id===id);}idx=pos>=0?pos:0;render();showTab("practice");scrollTopCard();}

function renderCsvSetList(){
  const el=$("csvSetList");
  if(!csvSets.length){el.innerHTML="<div class='csvSetItem'>追加済みCSVセットはありません。</div>";return;}
  el.innerHTML=csvSets.map(set=>`<div class="csvSetItem"><div class="csvSetTitle"><span>${esc(set.name)}</span><span>${(set.problems||[]).length}問</span></div><div class="csvSetMeta">追加日時: ${esc(set.createdAt||"")}</div><div class="csvSetActions"><button onclick="filterCsvSet('${set.id}')">このセットを表示</button><button onclick="deleteCsvSet('${set.id}')">このセットを削除</button></div></div>`).join("");
}
function filterCsvSet(setId){const set=csvSets.find(s=>s.id===setId);if(!set)return;filtered=problems.filter(p=>p.csvSetId===setId);idx=0;render();renderList();showTab("practice");scrollTopCard();setCsvStatus("CSVセット「"+set.name+"」のみ表示しています。","ok");}
function deleteCsvSet(setId){const set=csvSets.find(s=>s.id===setId);if(!set)return;if(!confirm("CSVセット「"+set.name+"」を削除しますか？"))return;csvSets=csvSets.filter(s=>s.id!==setId);saveCsvSets();rebuildProblems();setupCategories();applyFilters();setupListLabels();idx=0;render();renderList();renderCsvSetList();setCsvStatus("CSVセット「"+set.name+"」を削除しました。","ok");}

function parseCSVText(text){const rows=[];let row=[],cell="",q=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c=='"'&&q&&n=='"'){cell+='"';i++;}else if(c=='"'){q=!q;}else if(c===","&&!q){row.push(cell);cell="";}else if((c==="\n"||c==="\r")&&!q){if(c==="\r"&&n==="\n")i++;row.push(cell);if(row.some(x=>String(x).trim()!==""))rows.push(row);row=[];cell="";}else cell+=c;}if(cell||row.length){row.push(cell);rows.push(row);}if(!rows.length)return[];const headers=rows.shift().map(h=>h.trim().replace(/^\ufeff/,""));return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||""])));}
function rowToProblem(r){const slots=[];for(let i=1;i<=30;i++){const text=(r["slot"+i]||"").trim();if(text)slots.push({text,label:r["slot"+i+"_label"]||"語順ユニット"});}return{id:r.id||("CSV"+Date.now()+Math.random().toString(36).slice(2)),category:r.category||"CSV追加",jp:r.jp||"",en:r.en||"",explanation:r.explanation||"CSVから追加した問題です。",slots};}
async function importCsv(){const input=$("csvFileInput");if(!input.files||!input.files[0]){setCsvStatus("CSVファイルを選択してください。","error");return;}try{const file=input.files[0];const rows=parseCSVText(await file.text());const imported=rows.map(rowToProblem).filter(p=>p.jp&&p.en&&p.slots.length);if(!imported.length)throw new Error("jp, en, slot1 が必要です。");const setId="SET"+Date.now();const name=($("csvSetNameInput").value||"").trim()||file.name.replace(/\.csv$/i,"")||("CSVセット"+(csvSets.length+1));const createdAt=new Date().toLocaleString();const tagged=imported.map((p,i)=>({...p,id:setId+"_"+(i+1),category:p.category||name}));csvSets.unshift({id:setId,name,createdAt,problems:tagged});saveCsvSets();rebuildProblems();setupCategories();applyFilters();setupListLabels();idx=filtered.findIndex(p=>p.csvSetId===setId);if(idx<0)idx=0;render();renderList();renderCsvSetList();showTab("practice");setCsvStatus("CSVセット「"+name+"」として"+imported.length+"問を追加しました。","ok");}catch(e){setCsvStatus("CSV読み込みに失敗しました。\n"+e.message,"error");}}
function csvEscape(v){v=String(v??"");return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}
function downloadText(filename,text){const blob=new Blob(["\ufeff"+text],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);}
function templateCsv(){const headers=["id","category","jp","en"];for(let i=1;i<=30;i++){headers.push("slot"+i,"slot"+i+"_label");}headers.push("explanation");const make=()=>Object.fromEntries(headers.map(h=>[h,""]));const r=make();Object.assign(r,{id:"SAMPLE001",category:"サンプル",jp:"1991年にColemanらは肩甲下動脈系を使用した遊離皮弁を報告した。",en:"In 1991, Coleman and colleagues reported a free flap based on the subscapular arterial system.",slot1:"In 1991",slot1_label:"文頭時間句",slot2:"Coleman and colleagues",slot2_label:"主語",slot3:"reported",slot3_label:"述語",slot4:"a free flap",slot4_label:"目的語",slot5:"based on the subscapular arterial system",slot5_label:"目的語説明",explanation:"slot1からslot30まで使えます。英文に出てくる順番で必要なところまで入力し、残りは空欄にします。"});const r2=make();Object.assign(r2,{id:"SAMPLE002",category:"サンプル",jp:"創部は改善したが、痛みは保存的治療にもかかわらず続いた。",en:"The wound improved, but the pain continued despite conservative treatment.",slot1:"The wound",slot1_label:"第1文主語",slot2:"improved",slot2_label:"第1文述語",slot3:"but",slot3_label:"接続詞",slot4:"the pain",slot4_label:"第2文主語",slot5:"continued",slot5_label:"第2文述語",slot6:"despite conservative treatment",slot6_label:"譲歩句",explanation:"接続文も英文に出てくる順番でslotを並べます。"});const csv=headers.join(",")+"\n"+[r,r2].map(row=>headers.map(h=>csvEscape(row[h])).join(",")).join("\n");downloadText("word_order_slot_template_slot30.csv",csv);setCsvStatus("slot1〜slot30まで含むテンプレートCSVをダウンロードしました。","ok");}
function setCsvStatus(msg,kind=""){const el=$("csvStatus");el.className="customStatus "+kind;el.textContent=msg;}

function restoreCustomSettings(){$("apiKeyInput").value=localStorage.getItem("openai_api_key_v154")||"";$("modelInput").value=localStorage.getItem("openai_model_v154")||"gpt-4.1-mini";}
function saveCustomSettings(){localStorage.setItem("openai_api_key_v154",$("apiKeyInput").value.trim());localStorage.setItem("openai_model_v154",$("modelInput").value.trim()||"gpt-4.1-mini");}
function setCustomStatus(msg,kind=""){const el=$("customStatus");el.className="customStatus "+kind;el.textContent=msg;}
function extractJsonText(data){if(data.output_text)return data.output_text;try{const parts=[];(data.output||[]).forEach(o=>(o.content||[]).forEach(c=>{if(c.type==="output_text"&&c.text)parts.push(c.text);else if(c.text)parts.push(c.text)}));return parts.join("\n");}catch(e){return"";}}
async function generateCustomProblem(){saveCustomSettings();const apiKey=$("apiKeyInput").value.trim(),model=$("modelInput").value.trim()||"gpt-4.1-mini",jp=$("customJpInput").value.trim();if(!apiKey){setCustomStatus("OpenAI APIキーを入力してください。","error");return;}if(!jp){setCustomStatus("日本語文を入力してください。","error");return;}setCustomStatus("生成中です。");const prompt=`次の日本語を自然な英語にし、英語に出てくる順番そのままに語順スロットへ分解してください。JSONだけで返してください。\n形式:{\"category\":\"自由入力\",\"jp\":\"元の日本語\",\"en\":\"English sentence\",\"slots\":[{\"text\":\"In 1991\",\"label\":\"文頭時間句\"}],\"explanation\":\"日本語解説\"}\n日本語:${jp}`;try{const res=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+apiKey},body:JSON.stringify({model,input:prompt,temperature:0.2})});if(!res.ok)throw new Error("APIエラー: "+res.status);let text=extractJsonText(await res.json()).trim().replace(/^```json\s*/,"").replace(/^```\s*/,"").replace(/```$/,"").trim();const obj=JSON.parse(text);const p={id:"C"+Date.now(),category:obj.category||"自由入力",jp,en:obj.en||"",slots:Array.isArray(obj.slots)?obj.slots:[],explanation:obj.explanation||""};customProblems.unshift(p);localStorage.setItem("customProblems_v154",JSON.stringify(customProblems));rebuildProblems();setupCategories();applyFilters();setupListLabels();idx=filtered.findIndex(x=>x.id===p.id);render();renderList();renderCsvSetList();showTab("practice");setCustomStatus("問題を追加しました。\n英語: "+p.en,"ok");}catch(e){setCustomStatus("生成に失敗しました。\n"+e.message,"error");}}

function showTab(id){document.querySelectorAll(".tabPage").forEach(p=>p.classList.remove("activePage"));document.querySelectorAll(".tab").forEach(t=>t.classList.remove("active"));$(id).classList.add("activePage");document.querySelector(`.tab[data-tab="${id}"]`).classList.add("active");}
function esc(s){return String(s||"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
function attr(s){return esc(s).replace(/"/g,"&quot;");}
function norm(s){return String(s||"").toLowerCase().replace(/[.,!?;:]/g,"").replace(/\s+/g," ").trim();}

function setupVoices(){function fill(){voices=speechSynthesis.getVoices();const ja=voices.filter(v=>v.lang.startsWith("ja")),en=voices.filter(v=>v.lang.startsWith("en"));$("jaVoice").innerHTML=ja.map(v=>`<option value="${attr(v.name)}">${esc(v.name)} (${v.lang})</option>`).join("");$("enVoice").innerHTML=en.map(v=>`<option value="${attr(v.name)}">${esc(v.name)} (${v.lang})</option>`).join("");if(state.settings.jaVoice)$("jaVoice").value=state.settings.jaVoice;if(state.settings.enVoice)$("enVoice").value=state.settings.enVoice;}fill();speechSynthesis.onvoiceschanged=fill;}
function chunkText(text,maxLen=80){const parts=[];let buf="";String(text).split(/([。．！？!?、，,])/).forEach(t=>{if((buf+t).length>maxLen&&buf){parts.push(buf);buf=t}else buf+=t});if(buf.trim())parts.push(buf);return parts;}
function speakSequence(text,lang,voiceName,token,rateOverride){return new Promise(resolve=>{const chunks=chunkText(text,lang.startsWith("ja")?55:90);let i=0;const run=()=>{if(token!==speechToken){resolve(false);return;}if(i>=chunks.length){resolve(true);return;}const u=new SpeechSynthesisUtterance(chunks[i++]);u.lang=lang;u.rate=Number(rateOverride||$("rateRange").value||.85);const v=voices.find(x=>x.name==voiceName)||voices.find(x=>x.lang.startsWith(lang.slice(0,2)));if(v)u.voice=v;u.onend=()=>setTimeout(run,80);u.onerror=()=>setTimeout(run,80);speechSynthesis.speak(u);};run();});}
function stopSpeech(){speechToken++;speechSynthesis.cancel();}
function speakCurrent(kind){const p=current();if(!p)return;stopSpeech();const token=speechToken;if(kind==="jp")speakSequence(p.jp,"ja-JP",$("jaVoice").value,token);else speakSequence(p.en,"en-US",$("enVoice").value,token);}
function wait(ms){return new Promise(r=>setTimeout(r,ms));}
async function autoLoop(){while(autoMode){const p=current();if(!p)break;showTab("explain");const token=++speechToken;speechSynthesis.cancel();let ok=await speakSequence(p.jp,"ja-JP",$("jaVoice").value,token);if(!autoMode||!ok)break;await wait(Number($("gapRange").value||900));ok=await speakSequence(p.en,"en-US",$("enVoice").value,token);if(!autoMode||!ok)break;await wait(900);idx=(idx+1)%filtered.length;render();}}
function startAuto(){autoMode=!autoMode;$("autoBtn").textContent=autoMode?"停止":"連続再生";if(autoMode){if(backgroundMode){setupKeepAliveAudio();enableWakeLock();}autoLoop();}else stopSpeech();}

let explainAudioMode=false;
const explainAudioState={order:"jp-en"};
function explainAudioStatus(msg,kind=""){const el=$("explainAudioStatus");if(el){el.className="customStatus "+kind;el.textContent=msg;}}
function updateExplainOrderButton(){const b=$("explainOrderBtn");if(b)b.textContent=explainAudioState.order==="en-jp"?"順番: 英語→日本語":"順番: 日本語→英語";}
function restoreExplainAudioSettings(){
  explainAudioState.order=state.settings.explainOrder||"jp-en";
  if($("explainRepeatCheck"))$("explainRepeatCheck").checked=!!state.settings.explainRepeat;
  if($("explainRandomCheck"))$("explainRandomCheck").checked=!!state.settings.explainRandom;
  if($("explainJaRate")&&state.settings.explainJaRate)$("explainJaRate").value=state.settings.explainJaRate;
  if($("explainEnRate")&&state.settings.explainEnRate)$("explainEnRate").value=state.settings.explainEnRate;
  if($("explainJaCount")&&state.settings.explainJaCount)$("explainJaCount").value=state.settings.explainJaCount;
  if($("explainEnCount")&&state.settings.explainEnCount)$("explainEnCount").value=state.settings.explainEnCount;
  if($("explainSentenceGapSec")&&state.settings.explainSentenceGapSec)$("explainSentenceGapSec").value=state.settings.explainSentenceGapSec;
  if($("explainNextGapSec")&&state.settings.explainNextGapSec)$("explainNextGapSec").value=state.settings.explainNextGapSec;
  updateExplainOrderButton();
}
function explainCount(kind){const id=kind==="jp"?"explainJaCount":"explainEnCount";return Math.max(1,Math.min(10,Number($(id)?.value||1)));}
function explainRate(kind){const id=kind==="jp"?"explainJaRate":"explainEnRate";return Number($(id)?.value||0.85);}
function explainSentenceGap(){return Math.max(0,Number($("explainSentenceGapSec")?.value||1))*1000;}
function explainNextGap(){return Math.max(0,Number($("explainNextGapSec")?.value||2))*1000;}
function explainSetNow(kind,p){
  const el=$("explainNowText");
  if(!el||!p)return;
  el.className="explainNowText "+(kind==="jp"?"readingJp":"readingEn");
  el.innerHTML=`<div class="readingLabel">${kind==="jp"?"日本語を再生中":"英語を再生中"}</div><div>${esc(kind==="jp"?p.jp:p.en)}</div>`;
}
function explainClearNow(){const el=$("explainNowText");if(el){el.className="explainNowText";el.textContent="再生すると、ここに読み上げ中の文が表示されます。";}}
async function speakExplainPart(kind,p,token){
  const text=kind==="jp"?p.jp:p.en, lang=kind==="jp"?"ja-JP":"en-US", voice=kind==="jp"?$("jaVoice").value:$("enVoice").value;
  for(let i=0;i<explainCount(kind);i++){
    explainSetNow(kind,p);
    const ok=await speakSequence(text,lang,voice,token,explainRate(kind));
    if(!ok||token!==speechToken)return false;
    if(i<explainCount(kind)-1){await wait(explainSentenceGap());if(token!==speechToken)return false;}
  }
  return true;
}
async function playExplainCurrent(kind){
  const p=current();if(!p)return;
  explainAudioMode=false;stopSpeech();const token=speechToken;showTab("explain");
  explainAudioStatus((kind==="jp"?"日本語":"英語")+"を再生中です。","ok");
  const ok=await speakExplainPart(kind,p,token);
  if(ok){explainAudioStatus("再生が終了しました。","ok");}
}
function explainFolderOptionsHtml(selected){
  const lines=[`<option value="all" ${selected==="all"?'selected':''}>すべて</option>`,`<option value="${ROOT_FOLDER_ID}" ${selected===ROOT_FOLDER_ID?'selected':''}>全フォルダ内のCSV</option>`,`<option value="${UNFILED_FOLDER_ID}" ${selected===UNFILED_FOLDER_ID?'selected':''}>未分類CSV</option>`];
  function walk(parent,depth){getChildFolders(parent).forEach(f=>{lines.push(`<option value="${attr(f.id)}" ${selected===f.id?'selected':''}>${'　'.repeat(depth)}${esc(f.name)}</option>`);walk(f.id,depth+1);});}
  if(typeof getChildFolders==="function")walk(ROOT_FOLDER_ID,1);
  return lines.join("");
}
function audioSetsForFolder(folderId){
  if(folderId==="all")return csvSets;
  if(folderId===ROOT_FOLDER_ID)return csvSets;
  if(folderId===UNFILED_FOLDER_ID)return csvSets.filter(s=>!s.folderId);
  if(typeof csvSetsInFolder==="function")return csvSetsInFolder(folderId);
  return csvSets;
}
function renderExplainAudioSelectors(){
  const fs=$("explainFolderSelect"), ss=$("explainSetSelect");if(!fs||!ss)return;
  const savedFolder=state.settings.explainAudioFolder||"all";
  const folder=[...fs.options].some(o=>o.value===savedFolder)?fs.value||savedFolder:savedFolder;
  fs.innerHTML=explainFolderOptionsHtml(folder);
  if([...fs.options].some(o=>o.value===folder))fs.value=folder;
  const curSet=state.settings.explainAudioSet||"all";
  const sets=audioSetsForFolder(fs.value);
  ss.innerHTML=`<option value="all">フォルダ内すべて</option>`+sets.map(set=>`<option value="${attr(set.id)}">${esc(set.name)}（${(set.problems||[]).length}問）</option>`).join("");
  if([...ss.options].some(o=>o.value===curSet))ss.value=curSet;
}
function getExplainAudioProblems(){
  const fs=$("explainFolderSelect"), ss=$("explainSetSelect");
  const folderId=fs?fs.value:"all", setId=ss?ss.value:"all";
  if(setId&&setId!=="all")return problems.filter(p=>p.csvSetId===setId&&!state.excluded[p.id]);
  if(folderId==="all")return filtered.length?filtered:problems.filter(p=>!state.excluded[p.id]);
  const ids=new Set(audioSetsForFolder(folderId).map(s=>s.id));
  return problems.filter(p=>p.csvSetId&&ids.has(p.csvSetId)&&!state.excluded[p.id]);
}
function syncCurrentToProblem(p){const pos=filtered.findIndex(x=>x.id===p.id);idx=pos>=0?pos:0;render();}
async function playExplainSequence(continuous=false){
  if(backgroundMode){setupKeepAliveAudio();enableWakeLock();}
  const list=getExplainAudioProblems();
  if(!list.length){explainAudioStatus("再生対象がありません。フォルダまたはファイルを選び直してください。","error");return;}
  const oldFiltered=filtered.slice(), oldIdx=idx;
  filtered=list.slice();
  explainAudioMode=true;$("explainPlayBtn").textContent="再生中";if($("explainContinuousBtn"))$("explainContinuousBtn").textContent="連続再生中";showTab("explain");stopSpeech();let token=speechToken;
  let playIndex=$("explainRandomCheck").checked?Math.floor(Math.random()*list.length):Math.max(0,list.findIndex(p=>current()&&p.id===current().id));
  try{
    while(explainAudioMode){
      const p=list[playIndex];if(!p)break;
      idx=playIndex;render();showTab("explain");
      explainAudioStatus((playIndex+1)+" / "+list.length+" を再生中です。","ok");
      const order=explainAudioState.order==="en-jp"?["en","jp"]:["jp","en"];
      for(let i=0;i<order.length;i++){
        const kind=order[i];
        const ok=await speakExplainPart(kind,p,token);if(!ok||!explainAudioMode)throw new Error("stopped");
        if(i<order.length-1){await wait(explainSentenceGap());if(token!==speechToken||!explainAudioMode)throw new Error("stopped");}
      }
      await wait(explainNextGap());if(token!==speechToken||!explainAudioMode)throw new Error("stopped");
      if($("explainRandomCheck").checked){playIndex=Math.floor(Math.random()*list.length);}else{playIndex++;}
      if(playIndex>=list.length){
        if($("explainRepeatCheck").checked || continuous){playIndex=0;}else break;
      }
      if(!continuous && !$("explainRepeatCheck").checked && list.length===1)break;
    }
    if(explainAudioMode)explainAudioStatus("再生が終了しました。","ok");
  }catch(e){}
  render();
  explainAudioMode=false;$("explainPlayBtn").textContent="選択範囲を再生";if($("explainContinuousBtn"))$("explainContinuousBtn").textContent="連続再生";
}
function stopExplainAudio(){explainAudioMode=false;stopSpeech();$("explainPlayBtn").textContent="選択範囲を再生";if($("explainContinuousBtn"))$("explainContinuousBtn").textContent="連続再生";explainAudioStatus("停止しました。","");}
function toggleExplainOrder(){explainAudioState.order=explainAudioState.order==="en-jp"?"jp-en":"en-jp";updateExplainOrderButton();persist();}
function restoreSettings(){if(state.settings.hint)$("hintLevel").value=state.settings.hint;if(state.settings.rate)$("rateRange").value=state.settings.rate;if(state.settings.gap)$("gapRange").value=state.settings.gap;if(state.settings.font)$("fontRange").value=state.settings.font;document.body.style.fontSize=$("fontRange").value+"px";$("autoSpeakCheck").checked=state.settings.autoSpeak!==false;restoreExplainAudioSettings();renderExplainAudioSelectors();restoreCustomSettings();if(localStorage.getItem("backgroundMode_v154")==="true")enableBackgroundPlayback();else disableBackgroundPlayback();}
function persist(){state.settings={hint:$("hintLevel").value,jaVoice:$("jaVoice").value,enVoice:$("enVoice").value,rate:$("rateRange").value,gap:$("gapRange").value,font:$("fontRange").value,autoSpeak:$("autoSpeakCheck").checked,explainOrder:explainAudioState.order,explainRepeat:$("explainRepeatCheck")?$("explainRepeatCheck").checked:false,explainRandom:$("explainRandomCheck")?$("explainRandomCheck").checked:false,explainJaRate:$("explainJaRate")?$("explainJaRate").value:"0.85",explainEnRate:$("explainEnRate")?$("explainEnRate").value:"0.85",explainJaCount:$("explainJaCount")?$("explainJaCount").value:"1",explainEnCount:$("explainEnCount")?$("explainEnCount").value:"1",explainSentenceGapSec:$("explainSentenceGapSec")?$("explainSentenceGapSec").value:"1",explainNextGapSec:$("explainNextGapSec")?$("explainNextGapSec").value:"2",explainAudioFolder:$("explainFolderSelect")?$("explainFolderSelect").value:"all",explainAudioSet:$("explainSetSelect")?$("explainSetSelect").value:"all"};document.body.style.fontSize=$("fontRange").value+"px";saveAll();}

document.querySelectorAll(".tab").forEach(t=>t.addEventListener("click",()=>showTab(t.dataset.tab)));
["categorySelect","orderSelect"].forEach(id=>$(id).addEventListener("change",()=>{applyFilters();render();renderList();showTab("practice");scrollTopCard();}));
$("searchInput").addEventListener("input",()=>{applyFilters();render();renderList();});
$("hintLevel").addEventListener("change",()=>{persist();render();});
$("listModeSelect").addEventListener("change",renderList);
$("listLabelSelect").addEventListener("change",renderList);
$("listSearch").addEventListener("input",renderList);
$("checkBtn").addEventListener("click",checkAnswer);
$("clearBtn").addEventListener("click",clearInputs);
$("nextBtn").addEventListener("click",next);
$("prevBtn").addEventListener("click",prev);
$("autoBtn").addEventListener("click",startAuto);
$("speakJpBtn").addEventListener("click",()=>speakCurrent("jp"));
$("speakEnBtn").addEventListener("click",()=>speakCurrent("en"));
$("explainSpeakJpBtn").addEventListener("click",()=>playExplainCurrent("jp"));
$("explainSpeakEnBtn").addEventListener("click",()=>playExplainCurrent("en"));
$("explainPlayBtn").addEventListener("click",()=>{if(explainAudioMode)stopExplainAudio();else playExplainSequence(false);});
$("explainContinuousBtn").addEventListener("click",()=>{if(explainAudioMode)stopExplainAudio();else playExplainSequence(true);});
$("explainStopBtn").addEventListener("click",stopExplainAudio);
$("backgroundAudioBtn").addEventListener("click",toggleBackgroundPlayback);
$("explainOrderBtn").addEventListener("click",toggleExplainOrder);
$("practiceExplainBtn").addEventListener("click",showPracticeExplanation);
$("explainFolderSelect").addEventListener("change",()=>{state.settings.explainAudioFolder=$("explainFolderSelect").value;state.settings.explainAudioSet="all";renderExplainAudioSelectors();persist();});
$("explainSetSelect").addEventListener("change",persist);
$("problemSlider").addEventListener("input",()=>{if(!filtered.length)return;idx=Math.min(Math.max(Number($("problemSlider").value)-1,0),filtered.length-1);render();showTab("practice");scrollTopCard();});
$("excludeBtn").addEventListener("click",()=>{const p=current();if(!p)return;state.excluded[p.id]=!state.excluded[p.id];saveAll();applyFilters();render();renderList();});
document.querySelectorAll(".ratingRow button[data-rate]").forEach(b=>b.addEventListener("click",()=>{const p=current();if(!p)return;state.ratings[p.id]=Number(b.dataset.rate);saveAll();next();}));
$("resetBtn").addEventListener("click",()=>{if(confirm("履歴をリセットしますか？")){state.ratings={};state.excluded={};saveAll();applyFilters();render();renderList();}});
$("importCsvBtn").addEventListener("click",importCsv);
$("templateBtn").addEventListener("click",templateCsv);
$("generateCustomBtn").addEventListener("click",generateCustomProblem);
$("clearCustomBtn").addEventListener("click",()=>{$("customJpInput").value="";setCustomStatus("");});
$("apiKeyInput").addEventListener("change",saveCustomSettings);
$("modelInput").addEventListener("change",saveCustomSettings);
["jaVoice","enVoice","rateRange","gapRange","fontRange","autoSpeakCheck","explainRepeatCheck","explainRandomCheck","explainJaRate","explainEnRate","explainJaCount","explainEnCount","explainSentenceGapSec","explainNextGapSec","explainFolderSelect","explainSetSelect"].forEach(id=>$(id).addEventListener("change",persist));

let sx=null,sy=null;const card=$("practiceCard");card.addEventListener("touchstart",e=>{sx=e.changedTouches[0].clientX;sy=e.changedTouches[0].clientY},{passive:true});card.addEventListener("touchend",e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.4){dx<0?next():prev();}sx=null;sy=null;},{passive:true});


/* ===== 音声再生タブのフリック対応 v15.6 ===== */
let explainSwipeRestartTimer=null;
function explainShowCurrentOnly(){
  const p=current();
  const el=$("explainNowText");
  if(!p||!el)return;
  el.className="explainNowText";
  el.innerHTML=`<div class="readingLabel">表示中</div><div>${esc(p.jp)}</div><div style="margin-top:8px">${esc(p.en)}</div>`;
}
function explainMove(delta){
  const list=getExplainAudioProblems();
  if(!list||!list.length)return;
  const wasPlaying=explainAudioMode;
  const cur=current();
  let pos=cur?list.findIndex(p=>p.id===cur.id):-1;
  if(pos<0)pos=idx>=0&&idx<list.length?idx:0;
  pos=(pos+delta+list.length)%list.length;
  clearTimeout(explainSwipeRestartTimer);
  explainAudioMode=false;
  stopSpeech();
  filtered=list.slice();
  idx=pos;
  render();
  showTab("explain");
  explainShowCurrentOnly();
  if(typeof explainAudioStatus==="function")explainAudioStatus((idx+1)+" / "+filtered.length+" を表示中です。","");
  if(wasPlaying){
    explainSwipeRestartTimer=setTimeout(()=>{
      if(!filtered.length)return;
      playExplainSequence(true);
    },250);
  }
}
function setupExplainSwipe(){
  const el=$("explainSwipeArea")||$("explain");
  if(!el||el.dataset.swipeReady==="1")return;
  el.dataset.swipeReady="1";
  let startX=null,startY=null;
  el.addEventListener("touchstart",e=>{
    if(!e.changedTouches||!e.changedTouches.length)return;
    startX=e.changedTouches[0].clientX;
    startY=e.changedTouches[0].clientY;
  },{passive:true});
  el.addEventListener("touchend",e=>{
    if(startX==null||!e.changedTouches||!e.changedTouches.length)return;
    const dx=e.changedTouches[0].clientX-startX;
    const dy=e.changedTouches[0].clientY-startY;
    if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.2){
      dx<0?explainMove(1):explainMove(-1);
    }
    startX=null;
    startY=null;
  },{passive:true});
}

if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("service-worker.js").catch(()=>{}));


/* ===== フォルダ管理追加機能 v15.4 folder edition ===== */
let folderState={folders:[],activeFolderId:"all",selectedFolderId:"root"};
const FOLDER_KEY="folderState_v154";
const ROOT_FOLDER_ID="root";
const UNFILED_FOLDER_ID="unfiled";

function loadFolderState(){
  try{folderState=JSON.parse(localStorage.getItem(FOLDER_KEY)||"{}");}catch(e){folderState={};}
  if(!Array.isArray(folderState.folders))folderState.folders=[];
  if(!folderState.activeFolderId)folderState.activeFolderId="all";
  if(!folderState.selectedFolderId)folderState.selectedFolderId=ROOT_FOLDER_ID;
}
function saveFolderState(){localStorage.setItem(FOLDER_KEY,JSON.stringify(folderState));}
function getFolder(id){return folderState.folders.find(f=>f.id===id);}
function folderName(id){if(id===ROOT_FOLDER_ID)return "全フォルダ";if(id===UNFILED_FOLDER_ID)return "未分類";const f=getFolder(id);return f?f.name:"未分類";}
function folderPath(id){if(id===ROOT_FOLDER_ID)return "全フォルダ";if(id===UNFILED_FOLDER_ID)return "未分類";const f=getFolder(id);if(!f)return "未分類";const names=[];let cur=f,guard=0;while(cur&&guard++<50){names.unshift(cur.name);cur=getFolder(cur.parentId);}return names.join(" / ");}
function getChildFolders(parentId){return folderState.folders.filter(f=>(f.parentId||ROOT_FOLDER_ID)===parentId).sort((a,b)=>a.name.localeCompare(b.name));}
function getDescendantFolderIds(id){const out=[id];getChildFolders(id).forEach(ch=>out.push(...getDescendantFolderIds(ch.id)));return out;}
function setFolderStatus(msg,kind=""){const el=$("folderStatus");if(el){el.className="customStatus "+kind;el.textContent=msg;}}
function setFolderIdForSet(setId,folderId){const set=csvSets.find(s=>s.id===setId);if(!set)return;set.folderId=folderId===UNFILED_FOLDER_ID?null:folderId;saveCsvSets();rebuildProblems();setupCategories();applyFilters();setupListLabels();idx=0;render();renderList();renderCsvSetList();renderFolderUI();}
function csvSetsInFolder(folderId){
  if(folderId===ROOT_FOLDER_ID)return csvSets;
  if(folderId===UNFILED_FOLDER_ID)return csvSets.filter(s=>!s.folderId);
  const ids=new Set(getDescendantFolderIds(folderId));
  return csvSets.filter(s=>ids.has(s.folderId));
}
function selectTrainingFolder(folderId){
  folderState.activeFolderId=folderId;
  folderState.selectedFolderId=folderId===UNFILED_FOLDER_ID?ROOT_FOLDER_ID:folderId;
  saveFolderState();
  applyFilters();idx=0;render();renderList();renderFolderUI();showTab("practice");scrollTopCard();
  setFolderStatus("出題対象を「"+(folderId==="all"?"すべて":folderPath(folderId))+"」にしました。","ok");
}
function selectFolderForManage(folderId){folderState.selectedFolderId=folderId;saveFolderState();renderFolderUI();}
function makeFolderOptions(selected){
  const lines=[`<option value="${ROOT_FOLDER_ID}">全フォルダ</option>`,`<option value="${UNFILED_FOLDER_ID}">未分類</option>`];
  function walk(parent,depth){getChildFolders(parent).forEach(f=>{lines.push(`<option value="${attr(f.id)}" ${selected===f.id?'selected':''}>${'　'.repeat(depth)}${esc(f.name)}</option>`);walk(f.id,depth+1);});}
  walk(ROOT_FOLDER_ID,1);
  return lines.join("");
}
function renderFolderTreeNode(f,depth=0){
  const count=csvSets.filter(s=>s.folderId===f.id).length;
  const active=folderState.selectedFolderId===f.id?" activeFolder":"";
  const children=getChildFolders(f.id).map(c=>renderFolderTreeNode(c,depth+1)).join("");
  return `<div class="folderNode${active}"><div class="folderNodeTop"><button class="folderNameBtn" onclick="selectFolderForManage('${attr(f.id)}')">${esc(f.name)} <span class="unitCount">${count}セット</span></button><button class="folderSmallBtn" onclick="selectTrainingFolder('${attr(f.id)}')">練習</button><button class="folderSmallBtn" onclick="renameFolder('${attr(f.id)}')">名前変更</button><button class="folderSmallBtn" onclick="moveFolder('${attr(f.id)}')">移動</button><button class="folderSmallBtn" onclick="deleteFolder('${attr(f.id)}')">削除</button></div>${children?`<div class="folderChildren">${children}</div>`:""}</div>`;
}
function renderFolderUI(){
  if(typeof renderExplainAudioSelectors==="function")renderExplainAudioSelectors();
  const parentSelect=$("folderParentSelect");if(!parentSelect)return;
  parentSelect.innerHTML=makeFolderOptions(folderState.selectedFolderId===UNFILED_FOLDER_ID?ROOT_FOLDER_ID:folderState.selectedFolderId);
  if([...parentSelect.options].some(o=>o.value===folderState.selectedFolderId))parentSelect.value=folderState.selectedFolderId;
  const rootCount=csvSets.length,unfiledCount=csvSets.filter(s=>!s.folderId).length;
  $("folderTree").innerHTML=`<div class="folderNode ${folderState.selectedFolderId===ROOT_FOLDER_ID?'activeFolder':''}"><div class="folderNodeTop"><button class="folderNameBtn" onclick="selectFolderForManage('${ROOT_FOLDER_ID}')">全フォルダ <span class="unitCount">${rootCount}セット</span></button><button class="folderSmallBtn" onclick="selectTrainingFolder('all')">練習</button></div></div><div class="folderNode ${folderState.selectedFolderId===UNFILED_FOLDER_ID?'activeFolder':''}"><div class="folderNodeTop"><button class="folderNameBtn" onclick="selectFolderForManage('${UNFILED_FOLDER_ID}')">未分類 <span class="unitCount">${unfiledCount}セット</span></button><button class="folderSmallBtn" onclick="selectTrainingFolder('${UNFILED_FOLDER_ID}')">練習</button></div></div>`+getChildFolders(ROOT_FOLDER_ID).map(f=>renderFolderTreeNode(f)).join("");
  const sets=csvSetsInFolder(folderState.selectedFolderId||ROOT_FOLDER_ID);
  $("folderSetList").innerHTML=sets.length?sets.map(set=>`<div class="csvSetItem"><div class="csvSetTitle"><span>${esc(set.name)}</span><span>${(set.problems||[]).length}問</span></div><div class="csvSetMeta">現在の場所: ${esc(folderPath(set.folderId||UNFILED_FOLDER_ID))}</div><span class="folderBadge">${esc(set.createdAt||"")}</span><div class="csvSetActions"><button onclick="filterCsvSet('${set.id}')">このセットを表示</button><button onclick="deleteCsvSet('${set.id}')">削除</button></div><div class="folderSetMove"><label>移動先<select id="move_${attr(set.id)}">${makeFolderOptions(set.folderId||UNFILED_FOLDER_ID)}</select></label><button onclick="setFolderIdForSet('${set.id}',document.getElementById('move_${attr(set.id)}').value)">移動</button></div></div>`).join(""):"<div class='csvSetItem'>このフォルダにCSVセットはありません。</div>";
}
function addFolder(){
  const name=($("folderNameInput").value||"").trim();const parent=$("folderParentSelect").value||ROOT_FOLDER_ID;
  if(!name){setFolderStatus("フォルダ名を入力してください。","error");return;}
  const parentId=parent===UNFILED_FOLDER_ID?ROOT_FOLDER_ID:parent;
  const id="F"+Date.now()+Math.random().toString(36).slice(2,6);
  folderState.folders.push({id,name,parentId});folderState.selectedFolderId=id;saveFolderState();$("folderNameInput").value="";renderFolderUI();setFolderStatus("フォルダ「"+name+"」を作成しました。","ok");
}

function renameFolder(folderId){
  const f=getFolder(folderId);if(!f)return;
  const name=prompt("新しいフォルダ名を入力してください。",f.name||"");
  if(name===null)return;
  const trimmed=name.trim();
  if(!trimmed){setFolderStatus("フォルダ名を入力してください。","error");return;}
  f.name=trimmed;
  saveFolderState();renderFolderUI();renderExplainAudioSelectors();
  setFolderStatus("フォルダ名を変更しました。","ok");
}
function isFolderDescendant(childId,parentId){
  let cur=getFolder(childId),guard=0;
  while(cur&&guard++<50){
    if(cur.parentId===parentId)return true;
    cur=getFolder(cur.parentId);
  }
  return false;
}
function moveFolder(folderId){
  const f=getFolder(folderId);if(!f)return;
  const candidates=(folderState.folders||[]).filter(x=>x.id!==folderId&&!isFolderDescendant(x.id,folderId));
  const choices=[{id:ROOT_FOLDER_ID,name:"全フォルダ直下"},...candidates.map(x=>({id:x.id,name:folderPath(x.id)}))];
  const msg="移動先を番号で選んでください。\n"+choices.map((x,i)=>(i+1)+". "+x.name).join("\n");
  const ans=prompt(msg,"1");
  if(ans===null)return;
  const n=Number(ans);
  if(!Number.isInteger(n)||n<1||n>choices.length){setFolderStatus("移動先の番号が正しくありません。","error");return;}
  f.parentId=choices[n-1].id;
  saveFolderState();renderFolderUI();renderExplainAudioSelectors();
  setFolderStatus("フォルダの場所を変更しました。","ok");
}

function deleteFolder(folderId){
  const f=getFolder(folderId);if(!f)return;
  const ids=new Set(getDescendantFolderIds(folderId));
  const setCount=csvSets.filter(s=>ids.has(s.folderId)).length;
  if(!confirm("フォルダ「"+f.name+"」を削除しますか？\n中のサブフォルダも削除され、CSVセットは未分類に移動します。"))return;
  folderState.folders=folderState.folders.filter(x=>!ids.has(x.id));
  csvSets.forEach(s=>{if(ids.has(s.folderId))s.folderId=null;});
  folderState.selectedFolderId=ROOT_FOLDER_ID;if(ids.has(folderState.activeFolderId))folderState.activeFolderId="all";
  saveFolderState();saveCsvSets();rebuildProblems();setupCategories();applyFilters();render();renderList();renderCsvSetList();renderFolderUI();setFolderStatus("フォルダを削除し、"+setCount+"セットを未分類に移動しました。","ok");
}

const originalLoad=load;
load=async function(){loadFolderState();await originalLoad();renderFolderUI();};

const originalApplyFilters=applyFilters;
applyFilters=function(){
  const cat=$("categorySelect").value||"すべて", q=$("searchInput").value.trim().toLowerCase(), order=$("orderSelect").value;
  const active=folderState.activeFolderId||"all";
  let allowedSetIds=null;
  if(active && active!=="all")allowedSetIds=new Set(csvSetsInFolder(active).map(s=>s.id));
  filtered=problems.filter(p=>{
    if(allowedSetIds){if(!p.csvSetId||!allowedSetIds.has(p.csvSetId))return false;}
    if(cat!="すべて"&&p.category!==cat)return false;
    if(order==="excluded"&&!state.excluded[p.id])return false;
    if(order!=="excluded"&&state.excluded[p.id])return false;
    if(q&&!hay(p).includes(q))return false;
    return true;
  });
  if(order==="random")filtered.sort(()=>Math.random()-.5);
  if(order==="weak")filtered.sort((a,b)=>(state.ratings[a.id]||99)-(state.ratings[b.id]||99));
  idx=Math.min(idx,Math.max(0,filtered.length-1));
};

const originalRenderCsvSetList=renderCsvSetList;
renderCsvSetList=function(){
  const el=$("csvSetList");
  if(!csvSets.length){el.innerHTML="<div class='csvSetItem'>追加済みCSVセットはありません。</div>";renderFolderUI();return;}
  el.innerHTML=csvSets.map(set=>`<div class="csvSetItem"><div class="csvSetTitle"><span>${esc(set.name)}</span><span>${(set.problems||[]).length}問</span></div><div class="csvSetMeta">追加日時: ${esc(set.createdAt||"")} / フォルダ: ${esc(folderPath(set.folderId||UNFILED_FOLDER_ID))}</div><div class="csvSetActions"><button onclick="filterCsvSet('${set.id}')">このセットを表示</button><button onclick="deleteCsvSet('${set.id}')">このセットを削除</button></div></div>`).join("");
  renderFolderUI();
};

const originalDeleteCsvSet=deleteCsvSet;
deleteCsvSet=function(setId){originalDeleteCsvSet(setId);renderFolderUI();};

const originalImportCsv=importCsv;
importCsv=async function(){
  const beforeIds=new Set(csvSets.map(s=>s.id));
  await originalImportCsv();
  const added=csvSets.find(s=>!beforeIds.has(s.id));
  if(added && folderState.selectedFolderId && ![ROOT_FOLDER_ID,UNFILED_FOLDER_ID].includes(folderState.selectedFolderId)){
    added.folderId=folderState.selectedFolderId;saveCsvSets();rebuildProblems();setupCategories();applyFilters();setupListLabels();render();renderList();renderCsvSetList();setCsvStatus("CSVセット「"+added.name+"」をフォルダ「"+folderPath(added.folderId)+"」に追加しました。","ok");
  }else renderFolderUI();
};

document.addEventListener("DOMContentLoaded",()=>{
  if($("addFolderBtn"))$("addFolderBtn").addEventListener("click",addFolder);
  if($("showAllFoldersBtn"))$("showAllFoldersBtn").addEventListener("click",()=>selectTrainingFolder("all"));
  if($("showUnfiledBtn"))$("showUnfiledBtn").addEventListener("click",()=>selectTrainingFolder(UNFILED_FOLDER_ID));
});

window.addEventListener("beforeunload",saveProgress);
