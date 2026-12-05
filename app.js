/* ---------- pure logic (no DOM) ---------- */
let state=null;
let uidN=0;
function uid(){ uidN++; return 'x'+Math.random().toString(36).slice(2,8)+uidN.toString(36); }
function toNum(v){ if(v===null||v===undefined||v==='') return null; const n=Number(v); return Number.isFinite(n)?n:null; }
function sum(arr,f){ return arr.reduce((t,x)=>t+(f(x)||0),0); }
function mean(a){ return a.length?a.reduce((t,x)=>t+x,0)/a.length:null; }
function isGraded(a){ return typeof a.earned==='number' && Number.isFinite(a.earned); }
const MODES=[['points','Total points'],['avg','Average of items'],['avg1','Average, drop lowest']];

/* percent for one category, from graded items only */
function catPct(c,k){
  const it=c.assignments.filter(a=>a.catId===k.id&&isGraded(a)&&a.possible>0);
  if(!it.length) return null;
  if(k.mode==='points') return 100*sum(it,a=>a.earned)/sum(it,a=>a.possible);
  let ps=it.map(a=>100*a.earned/a.possible).sort((x,y)=>x-y);
  if(k.mode==='avg1'&&ps.length>1) ps=ps.slice(1);
  return mean(ps);
}
function catPoints(c,k){
  const it=c.assignments.filter(a=>a.catId===k.id&&isGraded(a)&&a.possible>0);
  return it.length?{E:sum(it,a=>a.earned),P:sum(it,a=>a.possible),n:it.length}:null;
}
function schemeCount(c){ return Math.max(1,...c.categories.map(k=>k.w.length)); }
function schemeGrade(c,i){
  let w=0,acc=0;
  for(const k of c.categories){
    const wt=k.w[i]||0; if(!(wt>0)) continue;
    const p=catPct(c,k); if(p==null) continue;
    acc+=wt*p; w+=wt;
  }
  return w>0?acc/w:null;
}
/* the course grade is the best of its weightings, scaled to what has been graded so far */
function courseOverall(c){
  const graded=c.assignments.filter(a=>isGraded(a)&&a.possible>0);
  if(!graded.length) return null;
  if(!c.categories.some(k=>k.w.some(x=>x>0))) return 100*sum(graded,a=>a.earned)/sum(graded,a=>a.possible);
  const vals=[];
  for(let i=0;i<schemeCount(c);i++){ const g=schemeGrade(c,i); if(g!=null) vals.push(g); }
  return vals.length?Math.max(...vals):null;
}
function termAverage(courses){ return mean(courses.map(courseOverall).filter(v=>v!=null)); }
function histAverage(h){ return mean(h.map(e=>e.pct).filter(v=>typeof v==='number')); }
function allAverage(h,courses){
  return mean(h.map(e=>e.pct).filter(v=>typeof v==='number').concat(courses.map(courseOverall).filter(v=>v!=null)));
}
function whatIf(c,target){
  const pend=c.assignments.filter(a=>!isGraded(a)&&a.possible>0);
  if(!pend.length) return {kind:'none'};
  const at=p=>courseOverall({...c,assignments:c.assignments.map(a=>isGraded(a)?a:{...a,earned:(a.possible||0)*p})});
  const lo=at(0), hi=at(1);
  if(lo==null||hi==null) return {kind:'none'};
  if(lo>=target) return {kind:'secured',lo,n:pend.length};
  if(hi<target) return {kind:'out',hi,n:pend.length};
  /* grade is monotonic in p, so bisect for the average that lands on the target */
  let a=0,b=1;
  for(let i=0;i<40;i++){ const m=(a+b)/2; if(at(m)>=target) b=m; else a=m; }
  return {kind:'need',pct:100*b,n:pend.length};
}
function termKey(t){
  const m=/(winter|spring|summer|fall|autumn)\D*(\d{4})/i.exec(t||'');
  if(!m) return -1;
  return +m[2]*10+{winter:0,spring:1,summer:2,fall:3,autumn:3}[m[1].toLowerCase()];
}
function nextTerm(t){
  const m=/(winter|spring|summer|fall|autumn)\D*(\d{4})/i.exec(t||'');
  if(!m) return '';
  const s=m[1].toLowerCase(), y=+m[2];
  if(s==='fall'||s==='autumn') return 'Winter '+(y+1);
  if(s==='winter') return 'Spring '+y;
  return 'Fall '+y;
}
function newCategory(c){ return {id:uid(),name:'New category',mode:'points',w:Array.from({length:c?schemeCount(c):1},()=>0)}; }
function newCourse(o){
  return {id:uid(),code:o.code||'',name:o.name||'',instructor:'',notes:[],
    categories:[{id:uid(),name:'Assignments',mode:'avg',w:[30]},{id:uid(),name:'Midterm',mode:'points',w:[30]},{id:uid(),name:'Final exam',mode:'points',w:[40]}],assignments:[]};
}
function normalize(s){
  s=s||{};
  const courses=(Array.isArray(s.courses)?s.courses:[]).map(c=>({
    id:String(c.id||uid()),code:String(c.code||''),name:String(c.name||''),instructor:String(c.instructor||''),
    notes:Array.isArray(c.notes)?c.notes.map(String):[],
    categories:(Array.isArray(c.categories)?c.categories:[]).map(k=>({
      id:String(k.id||uid()),name:String(k.name||''),mode:['points','avg','avg1'].includes(k.mode)?k.mode:'points',
      w:Array.isArray(k.w)?k.w.map(x=>toNum(x)??0):[toNum(k.weight)??0]
    })),
    assignments:(Array.isArray(c.assignments)?c.assignments:[]).map(a=>({
      id:String(a.id||uid()),name:String(a.name||''),catId:a.catId||null,date:String(a.date||''),
      earned:toNum(a.earned),possible:toNum(a.possible)??0
    }))
  }));
  const history=(Array.isArray(s.history)?s.history:[]).map(e=>({
    id:String(e.id||uid()),term:String(e.term||''),code:String(e.code||''),name:String(e.name||''),pct:toNum(e.pct)
  }));
  return {v:2,seed:String(s.seed||''),term:String(s.term||'Fall 2026'),courses,history};
}
/* an older save that held only the demo data, or nothing at all, is replaced by the seed */
const SEED_ID='fall2026-b';
function shouldReseed(raw){
  if(!raw||typeof raw!=='object') return true;
  if(raw.example) return true;
  if(raw.seed!==SEED_ID&&Array.isArray(raw.courses)&&raw.courses.some(c=>c&&c.id==='math115')) return true;
  return (raw.v||1)<2 && !(raw.courses&&raw.courses.length) && !(raw.history&&raw.history.length);
}
function blankState(){ return normalize({term:state?state.term:'Fall 2026',courses:[],history:[]}); }

state=(typeof makeSeed==='function')?makeSeed():normalize({term:'Fall 2026',courses:[],history:[]});


/* ---------- UI ---------- */
function h(tag,props,...kids){
  const el=document.createElement(tag); let val;
  if(props) for(const k in props){
    const v=props[k];
    if(v===null||v===undefined||v===false) continue;
    if(k==='class') el.className=v;
    else if(k==='value') val=v;
    else if(k==='checked') el.checked=true;
    else if(k.slice(0,2)==='on') el.addEventListener(k.slice(2),v);
    else el.setAttribute(k,v===true?'':v);
  }
  for(const kid of kids.flat(Infinity)){
    if(kid===null||kid===undefined||kid===false) continue;
    el.append(kid instanceof Node?kid:String(kid));
  }
  if(val!==undefined) el.value=val;
  return el;
}
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayStr=()=>ymd(new Date());
function fmtDate(s){ if(!s) return 'No date'; const p=s.split('-').map(Number); return new Date(p[0],p[1]-1,p[2]).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}); }
const pctText=p=>p==null?'—':p.toFixed(1)+'%';
const avgText=p=>p==null?'—':p.toFixed(1);
const trimNum=n=>String(Math.round(n*100)/100);

let binds=[];
const ui={adding:false,finishing:false,finish:null,filter:'all',cal:null,msg:'',focusAid:null,showUw:true};
{ const n=new Date(); ui.cal={y:n.getFullYear(),m:n.getMonth(),sel:null}; }
let saveStatus={text:'',kind:''};
const store={ref:null}; let dirty=false, writing=false, timer=null, lastSaved='', dlApi=null;
const LS_KEY='grade-portal-v1';

function bindFn(fn){ binds.push(fn); fn(); }
function bindText(el,fn){ bindFn(()=>{ el.textContent=fn(); }); return el; }
function refresh(){ binds.forEach(f=>f()); }
function onEdit(){ refresh(); scheduleSave(); }

const tone=p=>p==null?'':p>=80?'g-a':p>=70?'g-b':p>=60?'g-c':'g-d';
function gradeBar(get){
  const fill=h('i'), el=h('span',{class:'bar'},fill);
  bindFn(()=>{ const p=get(); fill.style.width=p==null?'0%':Math.max(0,Math.min(100,p))+'%'; fill.className=tone(p); });
  return el;
}
function statusOf(a){
  if(isGraded(a)) return {key:'graded',label:'Graded'};
  if(a.date&&a.date>todayStr()) return {key:'upcoming',label:'Upcoming'};
  return {key:'pending',label:'Not graded'};
}
function field(label,id,control){ return h('div',{class:'field'},h('label',{for:id},label),control); }
function inp(obj,key,o){
  o=o||{};
  const el=h('input',{type:o.type||'text',id:o.id,class:(o.boxed?'':'flat ')+(o.cls||''),placeholder:o.ph,'aria-label':o.label,autocomplete:'off',
    step:o.type==='number'?'any':null,inputmode:o.type==='number'?'decimal':null,value:obj[key]==null?'':obj[key]});
  el.addEventListener('input',()=>{
    obj[key]=o.type==='number'?(toNum(el.value)??(o.def===undefined?null:o.def)):el.value;
    onEdit();
  });
  return el;
}
function sel(obj,key,options,o){
  o=o||{};
  const el=h('select',{id:o.id,class:o.boxed?'':'flat','aria-label':o.label},options.map(x=>h('option',{value:x[0]},x[1])));
  const cur=obj[key]==null?'':obj[key];
  el.value=options.some(x=>x[0]===cur)?cur:options[0][0];
  el.addEventListener('change',()=>{ obj[key]=el.value===''?null:el.value; onEdit(); });
  return el;
}
function stat(label,fn){ return h('div',null,h('dt',null,label),bindText(h('dd'),fn)); }
function confirmBtn(label,sure,fn,cls){
  let armed=false,t; const b=h('button',{type:'button',class:cls||'btn'},label);
  b.addEventListener('click',()=>{
    if(!armed){ armed=true; b.textContent=sure; b.classList.add('armed'); t=setTimeout(()=>{armed=false;b.textContent=label;b.classList.remove('armed');},3500); }
    else{ clearTimeout(t); fn(); }
  });
  return b;
}

/* ---------- persistence ---------- */
function setStatus(text,kind){
  saveStatus={text,kind:kind||''};
  const el=document.getElementById('savestat');
  if(el){ el.textContent=text; el.className='savestat '+(kind||''); }
}
function scheduleSave(){ dirty=true; setStatus('Saving…',''); clearTimeout(timer); timer=setTimeout(flush,600); }
async function flush(){
  if(writing||!dirty) return;
  writing=true; dirty=false;
  const str=JSON.stringify(state); let localOk=true;
  try{ localStorage.setItem(LS_KEY,str); }catch(e){ localOk=false; }
  if(store.ref){
    try{ await store.ref.set({v:2,data:str,updatedAt:new Date().toISOString()}); lastSaved=str; setStatus('Saved to your account','ok'); }
    catch(e){ setStatus(localOk?'Couldn’t reach your account. Kept on this device.':'Not saved','bad'); }
  }else setStatus(localOk?'Saved on this device':'Not saved (browser storage is blocked)',localOk?'ok':'bad');
  writing=false;
  if(dirty){ clearTimeout(timer); timer=setTimeout(flush,300); }
}
function loadLocal(){
  try{
    const raw=localStorage.getItem(LS_KEY); if(!raw) return null;
    const o=JSON.parse(raw); if(shouldReseed(o)) return null;
    return normalize(o);
  }catch(e){ return null; }
}
async function connect(){
  const local=loadLocal();
  if(local){ state=local; render(); }
  try{
    if(!window.claude||!window.claude.use){ if(!local){ dirty=true; flush(); } setStatus('Saved in this browser','ok'); return; }
    const res=await Promise.all([claude.use('db'),claude.use('user'),claude.use('downloads')]);
    const db=res[0], user=res[1]; dlApi=res[2];
    const id=user?await user.id():null;
    if(!db||!id){ setStatus('Saved on this device only','warn'); if(!local){ dirty=true; flush(); } return; }
    const ref=db.doc('data/users/'+id+'/gradebook');
    store.ref=ref;
    const wait=setTimeout(()=>setStatus('Can’t reach your account yet. Edits stay on this device.','warn'),10000);
    ref.onSnapshot(snap=>{
      if(snap.metadata.hasPendingWrites) return;
      const live=!snap.metadata.fromCache;
      if(live) clearTimeout(wait);
      if(snap.exists){
        const d=snap.data();
        if(d&&typeof d.data==='string'){
          if(d.data===lastSaved){ setStatus('Saved to your account','ok'); return; }
          if(dirty||writing) return;
          let raw; try{ raw=JSON.parse(d.data); }catch(e){ return; }
          if(shouldReseed(raw)){ if(live){ dirty=true; flush(); } return; }
          state=normalize(raw); lastSaved=d.data; render(); setStatus('Saved to your account','ok');
        }
      }else if(live){ dirty=true; flush(); }
    },()=>{ store.ref=null; setStatus('Account storage unavailable. Using this device.','warn'); });
  }catch(e){ setStatus('Saved on this device only','warn'); }
}

/* ---------- routing and shell ---------- */
function route(){
  const hs=location.hash.replace('#','');
  if(hs.indexOf('course-')===0) return {name:'course',id:hs.slice(7)};
  return {name:['gradebook','calendar','history','settings'].includes(hs)?hs:'gradebook'};
}
function header(r){
  const cur=r.name==='course'?'gradebook':r.name;
  const tabs=[['gradebook','Gradebook'],['calendar','Calendar'],['history','Course history'],['settings','Settings']];
  return h('header',{class:'top'},
    h('div',{class:'topline'},
      h('div',{class:'brand'},h('span',{class:'brand-name'},'Grade Portal'),h('span',{class:'brand-term'},state.term)),
      h('span',{id:'savestat',class:'savestat '+saveStatus.kind,role:'status'},saveStatus.text)),
    h('nav',{class:'tabs','aria-label':'Sections'},tabs.map(t=>h('a',{href:'#'+t[0],'aria-current':cur===t[0]?'page':null},t[1]))));
}
function render(){
  binds=[];
  const r=route();
  document.getElementById('app').replaceChildren(header(r),view(r));
  refresh();
  if(ui.focusAid){
    const el=document.querySelector('[data-aid="'+ui.focusAid+'"] .a-name');
    if(el){ el.focus(); el.select(); }
    ui.focusAid=null;
  }
}
function view(r){
  if(r.name==='course'){
    const c=state.courses.find(x=>x.id===r.id);
    return c?courseView(c):h('section',{class:'view'},h('a',{class:'back',href:'#gradebook'},'‹ Gradebook'),h('p',{class:'empty panel'},'That course isn’t in your gradebook anymore.'));
  }
  return {gradebook:gradebookView,calendar:calendarView,history:historyView,settings:settingsView}[r.name]();
}
function averages(){
  return [
    stat('Term average',()=>avgText(termAverage(state.courses))),
    stat('Overall average',()=>avgText(histAverage(state.history))),
    stat('Overall with this term',()=>avgText(allAverage(state.history,state.courses)))
  ];
}

/* ---------- gradebook ---------- */
function gradebookView(){
  const sec=h('section',{class:'view'});
  sec.append(h('div',{class:'viewhead'},
    h('div',null,h('h1',null,'Gradebook'),h('p',{class:'sub'},state.term)),
    h('div',{class:'actions'},
      h('button',{type:'button',class:'btn primary','aria-expanded':String(ui.adding),onclick:()=>{ui.adding=!ui.adding;ui.finishing=false;render();}},'Add course'),
      state.courses.length?h('button',{type:'button',class:'btn',onclick:()=>{ui.finishing=!ui.finishing;ui.adding=false;ui.finish=null;render();}},'Finish term'):null)));
  sec.append(h('dl',{class:'panel strip'},averages()));
  if(ui.adding) sec.append(addCourseForm());
  if(ui.finishing&&state.courses.length) sec.append(finishPanel());
  const list=h('div',{class:'panel'});
  if(!state.courses.length) list.append(h('p',{class:'empty'},'No courses yet. Use Add course to start tracking your grades.'));
  state.courses.forEach(c=>{
    const awaiting=()=>c.assignments.filter(a=>!isGraded(a)&&a.date&&a.date<=todayStr()).length;
    list.append(h('a',{class:'crow',href:'#course-'+c.id},
      h('div',{class:'cinfo'},
        h('span',{class:'ccode'},c.code||'No code'),
        h('strong',null,c.name||'Untitled course'),
        bindText(h('span',{class:'cmeta'}),()=>awaiting()?awaiting()+' awaiting a grade':c.assignments.filter(isGraded).length+' graded')),
      gradeBar(()=>courseOverall(c)),
      bindText(h('span',{class:'cpct num'}),()=>pctText(courseOverall(c))),
      h('span',{class:'chev','aria-hidden':'true'},'›')));
  });
  sec.append(list);
  return sec;
}
function addCourseForm(){
  const code=h('input',{id:'ac-code',placeholder:'CS 201',autocomplete:'off'});
  const name=h('input',{id:'ac-name',placeholder:'Course name',autocomplete:'off',required:true});
  const f=h('form',{class:'panel form'},
    h('div',{class:'fgrid'},field('Course code','ac-code',code),field('Course name','ac-name',name)),
    h('div',{class:'frow'},h('button',{type:'submit',class:'btn primary'},'Add course'),
      h('button',{type:'button',class:'btn',onclick:()=>{ui.adding=false;render();}},'Cancel')),
    h('p',{class:'note',style:'margin-top:10px'},'New courses start with assignments, midterm and final exam. Rename them and change the weights on the course page.'));
  f.addEventListener('submit',e=>{
    e.preventDefault();
    const c=newCourse({code:code.value.trim(),name:name.value.trim()});
    state.courses.push(c); ui.adding=false; scheduleSave(); location.hash='#course-'+c.id;
  });
  return f;
}
function finishPanel(){
  if(!ui.finish){
    const g={}; state.courses.forEach(c=>{ const p=courseOverall(c); g[c.id]=p==null?null:Math.round(p*10)/10; });
    ui.finish={next:nextTerm(state.term),pcts:g};
  }
  const box=h('div',{class:'panel form'});
  box.append(h('h2',null,'Finish '+state.term),
    h('p',{class:'note',style:'margin:6px 0 12px'},'This moves each course into your course history. Change a final grade below if it differs from your current one.'));
  state.courses.forEach((c,i)=>{
    const id='fin-'+i;
    const v=h('input',{id,type:'number',step:'any',inputmode:'decimal',value:ui.finish.pcts[c.id]==null?'':ui.finish.pcts[c.id],'aria-label':'Final grade for '+(c.name||c.code)});
    v.addEventListener('input',()=>{ ui.finish.pcts[c.id]=toNum(v.value); });
    box.append(h('div',{class:'fin'},h('label',{for:id},(c.code?c.code+' · ':'')+(c.name||'Untitled')),v));
  });
  const nx=h('input',{id:'fin-next',value:ui.finish.next,autocomplete:'off'});
  nx.addEventListener('input',()=>{ui.finish.next=nx.value;});
  box.append(h('div',{class:'fgrid',style:'margin-top:14px;max-width:16rem'},field('Next term','fin-next',nx)),
    h('div',{class:'frow'},
      h('button',{type:'button',class:'btn primary',onclick:()=>{
        state.courses.forEach(c=>{ state.history.push({id:uid(),term:state.term,code:c.code,name:c.name,pct:ui.finish.pcts[c.id]??null}); });
        state.courses=[]; state.term=(ui.finish.next||'').trim()||state.term; ui.finishing=false; ui.finish=null;
        scheduleSave(); location.hash='#history'; render();
      }},'Move to course history'),
      h('button',{type:'button',class:'btn',onclick:()=>{ui.finishing=false;ui.finish=null;render();}},'Cancel')));
  return box;
}

/* ---------- course page ---------- */
function courseView(c){
  const sec=h('section',{class:'view'});
  sec.append(h('a',{class:'back',href:'#gradebook'},'‹ Gradebook'));
  sec.append(h('div',{class:'panel chead'},
    h('div',{class:'cfields'},
      inp(c,'name',{cls:'name-in',label:'Course name',ph:'Course name'}),
      h('div',{class:'row2'},
        field('Course code','cc-code',inp(c,'code',{id:'cc-code',boxed:true,ph:'CS 201'})),
        field('Instructor','cc-ins',inp(c,'instructor',{id:'cc-ins',boxed:true,ph:'Prof. name'})))),
    h('div',{class:'overall'},
      bindText(h('span',{class:'big num'}),()=>pctText(courseOverall(c))),
      gradeBar(()=>courseOverall(c)),
      bindText(h('span',{class:'based'}),()=>c.assignments.filter(isGraded).length+' of '+c.assignments.length+' assignments graded'))));
  if(c.notes.length) sec.append(h('div',{class:'panel cnotes'},c.notes.map(t=>h('span',null,t))));

  /* categories and weightings */
  const n=schemeCount(c);
  const cols='minmax(0,1fr) 13.5rem repeat('+n+',6rem) 5rem 2rem';
  const cats=h('div',{class:'panel ledger'});
  const wlabel=i=>n>1?'Weighting '+(i+1):'Weight';
  cats.append(h('div',{class:'krow khead',style:'--kcols:'+cols},
    h('span',null,'Category'),h('span',null,'How it’s graded'),
    Array.from({length:n},(_,i)=>h('span',{class:'r'},wlabel(i))),h('span',{class:'r'},'Grade'),h('span')));
  c.categories.forEach(k=>{
    cats.append(h('div',{class:'krow',style:'--kcols:'+cols},
      inp(k,'name',{label:'Category name',ph:'Category'}),
      sel(k,'mode',MODES,{label:'How '+(k.name||'category')+' is graded'}),
      Array.from({length:n},(_,i)=>h('div',{class:'wcell'},inp(k.w,i,{type:'number',def:0,label:wlabel(i)+' for '+(k.name||'category')+' in percent'}),h('span',{class:'note'},'%'))),
      bindText(h('span',{class:'num r'}),()=>pctText(catPct(c,k))),
      h('button',{type:'button',class:'xbtn','aria-label':'Delete category '+(k.name||''),onclick:()=>{
        const rest=c.categories.filter(x=>x.id!==k.id), to=rest.length?rest[0].id:null;
        c.assignments.forEach(a=>{ if(a.catId===k.id) a.catId=to; });
        c.categories=rest; scheduleSave(); render();
      }},'×')));
  });
  const tot=h('div',{class:'krow ktotal',style:'--kcols:'+cols},h('span',null,'Totals'),h('span'));
  const tcells=Array.from({length:n},()=>h('span',{class:'num r'}));
  tot.append(...tcells,h('span'),h('span'));
  bindFn(()=>{ tcells.forEach((el,i)=>{ const t=sum(c.categories,k=>k.w[i]); el.textContent=trimNum(t)+'%'; el.className='num r'+(Math.abs(t-100)<0.005?'':' bad'); }); });
  cats.append(tot);
  const catActions=h('div',{class:'actions'},
    h('button',{type:'button',class:'btn sm',onclick:()=>{ c.categories.push(newCategory(c)); scheduleSave(); render(); }},'Add category'),
    n<3?h('button',{type:'button',class:'btn sm',onclick:()=>{ c.categories.forEach(k=>{ k.w.length=n; k.w.push(k.w[0]||0); }); scheduleSave(); render(); }},'Add alternate weighting'):null,
    n>1?h('button',{type:'button',class:'btn sm',onclick:()=>{ c.categories.forEach(k=>{ k.w.length=n-1; }); scheduleSave(); render(); }},'Remove last weighting'):null);
  sec.append(h('div',{class:'section'},
    h('div',{class:'viewhead'},h('h2',null,'Categories'),catActions),cats,
    h('p',{class:'note'},n>1?'Your grade uses whichever weighting gives the higher result. Only graded categories count, so weights are scaled to what has a score so far.':'Only graded categories count, so weights are scaled to what has a score so far.')));

  /* assignments */
  const led=h('div',{class:'panel ledger'});
  const wrap=h('div');
  led.append(wrap);
  wrap.append(h('div',{class:'arow ahead'},h('span',null,'Due'),h('span',null,'Assignment'),h('span',null,'Category'),h('span',null,'Score'),h('span',{style:'text-align:right'},'%'),h('span',null,'Status'),h('span')));
  let rows=[...c.assignments].sort((x,y)=>{
    if(!x.date&&!y.date) return 0; if(!x.date) return 1; if(!y.date) return -1; return y.date.localeCompare(x.date);
  });
  if(ui.filter==='graded') rows=rows.filter(isGraded);
  if(ui.filter==='pending') rows=rows.filter(a=>!isGraded(a));
  if(!rows.length) wrap.append(h('p',{class:'empty'},c.assignments.length?'Nothing matches this filter.':'No assignments yet. Add the first one to start building this grade.'));
  rows.forEach(a=>{
    const opts=c.categories.map(k=>[k.id,k.name||'Unnamed']);
    if(!opts.length||!c.categories.some(k=>k.id===a.catId)) opts.unshift(['','No category']);
    const status=h('span',{class:'status'});
    bindFn(()=>{ const s=statusOf(a); status.className='status s-'+s.key; status.textContent=s.label; });
    wrap.append(h('div',{class:'arow','data-aid':a.id},
      h('span',{class:'date',style:'display:contents'},inp(a,'date',{type:'date',label:'Due date'})),
      inp(a,'name',{cls:'a-name',label:'Assignment name',ph:'Assignment name'}),
      h('span',{class:'cat',style:'display:contents'},sel(a,'catId',opts,{label:'Category'})),
      h('div',{class:'score'},inp(a,'earned',{type:'number',label:'Points earned',ph:'—'}),h('span',null,'/'),inp(a,'possible',{type:'number',def:0,label:'Points possible'})),
      bindText(h('span',{class:'apct num'}),()=>isGraded(a)&&a.possible>0?(100*a.earned/a.possible).toFixed(1)+'%':'—'),
      status,
      h('button',{type:'button',class:'xbtn','aria-label':'Delete '+(a.name||'assignment'),onclick:()=>{ c.assignments=c.assignments.filter(x=>x.id!==a.id); scheduleSave(); render(); }},'×')));
  });
  const fbtn=(k,l)=>h('button',{type:'button',class:'btn sm','aria-pressed':String(ui.filter===k),onclick:()=>{ui.filter=k;render();}},l);
  sec.append(h('div',{class:'section'},
    h('div',{class:'viewhead'},h('h2',null,'Assignments'),
      h('div',{class:'actions'},h('div',{class:'filters'},fbtn('all','All'),fbtn('graded','Graded'),fbtn('pending','Not graded')),
        h('button',{type:'button',class:'btn sm primary',onclick:()=>{
          const a={id:uid(),name:'New assignment',catId:c.categories.length?c.categories[0].id:null,date:todayStr(),earned:null,possible:100};
          c.assignments.push(a); ui.focusAid=a.id; ui.filter='all'; scheduleSave(); render();
        }},'Add assignment'))),
    led,
    h('p',{class:'note'},'Leave Score blank for work that isn’t graded yet. Give upcoming work its points possible so the target calculator can use it. If Crowdmark only shows a percent, enter it out of 100.')));

  /* target */
  const out=h('p',{role:'status','aria-live':'polite'});
  if(typeof c.target!=='number') c.target=90;
  const tin=inp(c,'target',{id:'tg',boxed:true,type:'number',def:90});
  bindFn(()=>{
    const w=whatIf(c,c.target||0);
    if(w.kind==='none') out.textContent='Add upcoming assignments with points possible and no score to see what you need.';
    else if(w.kind==='secured') out.textContent='Already secured: even a zero on the '+w.n+' remaining item'+(w.n===1?'':'s')+' leaves you at '+w.lo.toFixed(1)+'%.';
    else if(w.kind==='out') out.textContent='Out of reach: full marks on the '+w.n+' remaining item'+(w.n===1?'':'s')+' tops out at '+w.hi.toFixed(1)+'%.';
    else out.textContent='Average at least '+w.pct.toFixed(1)+'% across the '+w.n+' remaining item'+(w.n===1?'':'s')+'.';
  });
  sec.append(h('div',{class:'section'},h('h2',null,'Target grade'),h('div',{class:'panel target'},field('Goal (%)','tg',tin),out)));

  sec.append(h('div',null,confirmBtn('Delete this course','Click again to delete course',()=>{
    state.courses=state.courses.filter(x=>x.id!==c.id); scheduleSave(); location.hash='#gradebook';
  },'btn danger')));
  return sec;
}

/* ---------- calendar ---------- */
const colorVar=i=>'var(--c'+(i%6+1)+')';
/* University of Waterloo important dates (undergraduate), from uwaterloo.ca/important-dates/undergraduate.
   k: term = classes begin/end, break = reading week and holidays, fees = tuition and fees due, exam = exam periods.
   s = first day, e = last day (omitted for a single day). Check the official page, since dates can change. */
const UW_CHECKED='December 4, 2026';
const UW_URL='https://uwaterloo.ca/important-dates/undergraduate';
const UW_KINDS={term:'Classes begin and end',break:'Breaks and holidays',fees:'Tuition and fees due',exam:'Exams'};
const UW_DATES=[
  {s:'2026-08-25',k:'fees',t:'Tuition due (Fall 2026)'},
  {s:'2026-09-07',k:'break',t:'Labour Day'},
  {s:'2026-09-09',k:'term',t:'Classes begin (Fall 2026)'},
  {s:'2026-10-10',e:'2026-10-18',k:'break',t:'Reading Week'},
  {s:'2026-10-12',k:'break',t:'Thanksgiving Day'},
  {s:'2026-12-08',k:'term',t:'Classes end (Fall 2026)'},
  {s:'2026-12-09',k:'exam',t:'Pre-exam study day'},
  {s:'2026-12-10',e:'2026-12-23',k:'exam',t:'Final exams (Fall 2026)'},
  {s:'2026-12-17',k:'fees',t:'Tuition due (Winter 2027)'},
  {s:'2026-12-24',e:'2026-12-31',k:'break',t:'Holiday closure'},
  {s:'2027-01-01',e:'2027-01-03',k:'break',t:'Holiday closure'},
  {s:'2027-01-11',k:'term',t:'Classes begin (Winter 2027)'},
  {s:'2027-02-13',e:'2027-02-21',k:'break',t:'Reading Week'},
  {s:'2027-02-15',k:'break',t:'Family Day'},
  {s:'2027-03-26',k:'break',t:'Good Friday'},
  {s:'2027-04-12',k:'term',t:'Classes end (Winter 2027)'},
  {s:'2027-04-13',e:'2027-04-14',k:'exam',t:'Pre-exam study days'},
  {s:'2027-04-15',e:'2027-04-30',k:'exam',t:'Final exams (Winter 2027)'},
  {s:'2027-04-26',k:'fees',t:'Tuition due (Spring 2027)'},
  {s:'2027-05-10',k:'term',t:'Classes begin (Spring 2027)'},
  {s:'2027-05-24',k:'break',t:'Victoria Day'},
  {s:'2027-07-01',k:'break',t:'Canada Day'},
  {s:'2027-07-02',k:'break',t:'Additional day off'},
  {s:'2027-08-02',k:'break',t:'Civic Holiday'},
  {s:'2027-08-05',k:'term',t:'Classes end (Spring 2027)'},
  {s:'2027-08-06',k:'exam',t:'Pre-exam study day'},
  {s:'2027-08-09',e:'2027-08-21',k:'exam',t:'Final exams (Spring 2027)'},
  {s:'2027-09-06',k:'break',t:'Labour Day'},
  {s:'2027-09-08',k:'term',t:'Classes begin (Fall 2027)'},
  {s:'2027-10-09',e:'2027-10-17',k:'break',t:'Reading Week'},
  {s:'2027-10-11',k:'break',t:'Thanksgiving Day'},
  {s:'2027-12-07',k:'term',t:'Classes end (Fall 2027)'},
  {s:'2027-12-08',k:'exam',t:'Pre-exam study day'},
  {s:'2027-12-09',e:'2027-12-23',k:'exam',t:'Final exams (Fall 2027)'},
  {s:'2027-12-24',e:'2027-12-31',k:'break',t:'Holiday closure'},
  {s:'2028-01-01',e:'2028-01-03',k:'break',t:'Holiday closure'},
  {s:'2028-01-10',k:'term',t:'Classes begin (Winter 2028)'},
  {s:'2028-02-19',e:'2028-02-27',k:'break',t:'Reading Week'},
  {s:'2028-02-21',k:'break',t:'Family Day'},
  {s:'2028-04-07',k:'term',t:'Classes end (Winter 2028)'}
];
let uwCache=null;
function uwByDay(){
  if(uwCache) return uwCache;
  const out={};
  UW_DATES.forEach(ev=>{
    const a=ev.s.split('-').map(Number), z=(ev.e||ev.s).split('-').map(Number);
    const d=new Date(a[0],a[1]-1,a[2],12), end=new Date(z[0],z[1]-1,z[2],12);
    for(; d<=end; d.setDate(d.getDate()+1)) (out[ymd(d)]=out[ymd(d)]||[]).push(ev);
  });
  return (uwCache=out);
}
function uwUpcoming(from,to){ return UW_DATES.filter(ev=>(ev.e||ev.s)>=from&&ev.s<=to).sort((a,b)=>a.s.localeCompare(b.s)); }
function uwText(ev){
  const f=s=>{ const p=s.split('-').map(Number); return new Date(p[0],p[1]-1,p[2]).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); };
  return ev.e?f(ev.s)+' to '+f(ev.e):f(ev.s);
}
function uwChip(ev){ return h('span',{class:'chip ev ev-'+ev.k,title:ev.t},h('span',{class:'t'},ev.t)); }
function uwRow(ev){
  return h('div',{class:'litem ev-'+ev.k},
    h('span',{class:'dot'}),
    h('span',null,h('strong',null,ev.t),h('br'),h('small',null,uwText(ev))),
    h('span',{class:'status'},{term:'Term',break:'Break',fees:'Fees',exam:'Exams'}[ev.k]));
}

function calendarView(){
  const {y,m}=ui.cal, sec=h('section',{class:'view'});
  const items=[]; state.courses.forEach((c,ci)=>c.assignments.forEach(a=>items.push({a,c,ci})));
  const by={}; items.forEach(it=>{ if(it.a.date) (by[it.a.date]=by[it.a.date]||[]).push(it); });
  const ev=ui.showUw?uwByDay():{};
  const title=new Date(y,m,1).toLocaleDateString(undefined,{month:'long',year:'numeric'});
  const shift=d=>{ const n=new Date(y,m+d,1); ui.cal.y=n.getFullYear(); ui.cal.m=n.getMonth(); ui.cal.sel=null; render(); };
  sec.append(h('div',{class:'calbar'},h('h1',null,title),
    h('button',{type:'button',class:'btn sm','aria-pressed':String(ui.showUw),onclick:()=>{ui.showUw=!ui.showUw;render();}},'University dates'),
    h('button',{type:'button',class:'btn sm','aria-label':'Previous month',onclick:()=>shift(-1)},'‹'),
    h('button',{type:'button',class:'btn sm',onclick:()=>{const n=new Date();ui.cal={y:n.getFullYear(),m:n.getMonth(),sel:null};render();}},'Today'),
    h('button',{type:'button',class:'btn sm','aria-label':'Next month',onclick:()=>shift(1)},'›')));
  if(ui.showUw) sec.append(h('div',{class:'legend'},Object.keys(UW_KINDS).map(k=>h('span',{class:'lg ev-'+k},h('i'),UW_KINDS[k]))));
  const grid=h('div',{class:'cal',role:'grid'});
  grid.append(h('div',{class:'calhead'},['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>h('div',{class:'dow'},d))));
  const lead=new Date(y,m,1).getDay(), days=new Date(y,m+1,0).getDate(), t=todayStr();
  const cells=[]; for(let i=0;i<lead;i++) cells.push(null); for(let d=1;d<=days;d++) cells.push(d); while(cells.length%7) cells.push(null);
  const keyOf=d=>y+'-'+pad(m+1)+'-'+pad(d);
  const spans=ui.showUw?UW_DATES.filter(e=>e.e&&e.e!==e.s):[];
  for(let w=0;w<cells.length;w+=7){
    const row=cells.slice(w,w+7);
    /* multi-day events become one strip per week row */
    const segs=[];
    spans.forEach(e=>{
      let a=-1,z=-1;
      row.forEach((d,i)=>{ if(d==null) return; const k=keyOf(d); if(k>=e.s&&k<=e.e){ if(a<0) a=i; z=i; } });
      if(a>=0) segs.push({e,a,z,first:keyOf(row[a])===e.s,last:keyOf(row[z])===e.e});
    });
    segs.sort((p,q)=>p.a-q.a||(q.z-q.a)-(p.z-p.a));
    const laneEnds=[];
    segs.forEach(sg=>{ let l=laneEnds.findIndex(end=>end<sg.a); if(l<0){ l=laneEnds.length; laneEnds.push(sg.z); } else laneEnds[l]=sg.z; sg.lane=l; });
    const weekEl=h('div',{class:'week',style:'--lanes:'+laneEnds.length});
    row.forEach(d=>{
      if(d==null){ weekEl.append(h('div',{class:'day blank'})); return; }
      const key=keyOf(d), list=by[key]||[], evs=ev[key]||[];
      const single=evs.filter(e=>!e.e||e.e===e.s);
      const all=single.map(e=>uwChip(e)).concat(list.map(it=>h('span',{class:'chip'+(isGraded(it.a)?' done':''),style:'--cc:'+colorVar(it.ci)},h('span',{class:'t'},(it.c.code||'Course')+' · '+(it.a.name||'Assignment')))));
      const chips=h('div',{class:'chips'},all.slice(0,3));
      if(all.length>3) chips.append(h('span',{class:'more'},'+'+(all.length-3)+' more'));
      const count=evs.length+list.length;
      weekEl.append(h('button',{type:'button',class:'day'+(key===t?' today':'')+(ui.cal.sel===key?' sel':''),'aria-label':d+' '+title+(count?', '+count+' item'+(count===1?'':'s'):''),onclick:()=>{ui.cal.sel=key;render();}},
        h('span',{class:'dn'},String(d)),chips));
    });
    segs.forEach(sg=>weekEl.append(h('div',{class:'evbar ev-'+sg.e.k+(sg.first?' first':'')+(sg.last?' last':''),style:'--col:'+sg.a+';--span:'+(sg.z-sg.a+1)+';--ln:'+sg.lane},sg.e.t)));
    grid.append(weekEl);
  }
  sec.append(grid);
  let head, list, evList=[];
  if(ui.cal.sel){ head=fmtDate(ui.cal.sel); list=(by[ui.cal.sel]||[]); evList=ui.showUw?(ev[ui.cal.sel]||[]):[]; }
  else{
    const end=ymd(new Date(Date.now()+14*86400000));
    head='Next 14 days'; list=items.filter(it=>it.a.date>=t&&it.a.date<=end&&!isGraded(it.a)).sort((p,q)=>p.a.date.localeCompare(q.a.date));
    evList=ui.showUw?uwUpcoming(t,end):[];
  }
  const box=h('div',{class:'panel'});
  if(!list.length) box.append(h('p',{class:'empty'},ui.cal.sel?'No assignments due on this day.':'No assignments due in the next two weeks.'));
  list.forEach(it=>{
    const st=statusOf(it.a);
    box.append(h('a',{class:'litem',href:'#course-'+it.c.id,style:'--cc:'+colorVar(it.ci)},
      h('span',{class:'dot'}),
      h('span',null,h('strong',null,it.a.name||'Assignment'),h('br'),h('small',null,(it.c.code||it.c.name)+' · '+fmtDate(it.a.date))),
      h('span',{class:'status s-'+st.key},st.label)));
  });
  sec.append(h('div',{class:'section'},h('h2',null,head),box));
  if(evList.length) sec.append(h('div',{class:'section'},h('h2',null,'University dates'),h('div',{class:'panel'},evList.map(uwRow))));
  if(ui.showUw) sec.append(h('p',{class:'note'},'University dates are from the ',h('a',{href:UW_URL,target:'_blank',rel:'noopener'},'Waterloo undergraduate important dates page'),', checked '+UW_CHECKED+'. Dates can change, so confirm on that page.'));
  return sec;
}

/* ---------- course history ---------- */
function historyView(){
  const sec=h('section',{class:'view'});
  sec.append(h('div',{class:'viewhead'},h('div',null,h('h1',null,'Course history'),h('p',{class:'sub'},'Final grades from completed terms'))));
  sec.append(h('dl',{class:'panel strip'},averages()));

  if(state.courses.length){
    const box=h('div',{class:'panel'});
    box.append(h('div',{class:'termhead'},h('h3',null,state.term+' (in progress)'),bindText(h('span',{class:'num'}),()=>'Term average '+avgText(termAverage(state.courses)))));
    state.courses.forEach(c=>{
      box.append(h('a',{class:'hrow link',href:'#course-'+c.id},
        h('span',{class:'hcode'},c.code),h('span',null,c.name),
        bindText(h('span',{class:'hpct num'}),()=>pctText(courseOverall(c))),h('span',{class:'chev','aria-hidden':'true'},'›')));
    });
    sec.append(box);
  }

  const terms=[]; state.history.forEach(e=>{ if(!terms.includes(e.term)) terms.push(e.term); });
  terms.sort((a,b)=>termKey(b)-termKey(a));
  terms.forEach(tm=>{
    const entries=state.history.filter(e=>e.term===tm), box=h('div',{class:'panel'});
    box.append(h('div',{class:'termhead'},h('h3',null,tm||'No term'),
      bindText(h('span',{class:'num'}),()=>'Term average '+avgText(histAverage(entries)))));
    box.append(h('div',{class:'hrow hhead'},h('span',null,'Code'),h('span',null,'Course'),h('span',{style:'text-align:right'},'Final %'),h('span')));
    entries.forEach(e=>{
      box.append(h('div',{class:'hrow'},
        inp(e,'code',{label:'Course code',cls:'hcode'}),inp(e,'name',{label:'Course name'}),
        inp(e,'pct',{type:'number',label:'Final percent',cls:'hpct'}),
        h('button',{type:'button',class:'xbtn','aria-label':'Delete '+(e.name||'course'),onclick:()=>{ state.history=state.history.filter(x=>x.id!==e.id); scheduleSave(); render(); }},'×')));
    });
    sec.append(box);
  });
  if(!terms.length) sec.append(h('p',{class:'empty panel'},'No completed terms yet. Finish a term from the gradebook, or add a past course below.'));

  const tIn=h('input',{id:'hc-term',placeholder:'Winter 2026',list:'hc-terms',autocomplete:'off',value:terms[0]||''});
  const dl=h('datalist',{id:'hc-terms'},terms.map(t=>h('option',{value:t})));
  const code=h('input',{id:'hc-code',placeholder:'CS 101',autocomplete:'off'});
  const name=h('input',{id:'hc-name',placeholder:'Course name',autocomplete:'off',required:true});
  const pc=h('input',{id:'hc-pct',type:'number',step:'any',inputmode:'decimal',placeholder:'85'});
  const f=h('form',{class:'panel form'},
    h('div',{class:'fgrid'},field('Term','hc-term',tIn),field('Course code','hc-code',code),field('Course name','hc-name',name),field('Final grade (%)','hc-pct',pc)),dl,
    h('div',{class:'frow'},h('button',{type:'submit',class:'btn primary'},'Add to history')));
  f.addEventListener('submit',e=>{
    e.preventDefault();
    state.history.push({id:uid(),term:tIn.value.trim(),code:code.value.trim(),name:name.value.trim(),pct:toNum(pc.value)});
    scheduleSave(); render();
  });
  sec.append(h('div',{class:'section'},h('h2',null,'Add a past course'),f));
  return sec;
}

/* ---------- settings ---------- */
function settingsView(){
  const sec=h('section',{class:'view'});
  sec.append(h('h1',null,'Settings'));
  if(ui.msg) sec.append(h('p',{class:'msg',role:'status'},ui.msg));
  sec.append(h('div',{class:'section'},h('h2',null,'Current term'),
    h('div',{class:'panel form'},h('div',{class:'fgrid'},field('Term name','st-term',inp(state,'term',{id:'st-term',boxed:true}))))));

  const file=h('input',{type:'file',id:'imp',class:'fileinput',accept:'.json,application/json'});
  file.addEventListener('change',()=>{
    const f=file.files&&file.files[0]; if(!f) return;
    const rd=new FileReader();
    rd.onload=()=>{
      try{ const o=JSON.parse(String(rd.result)); if(!o||typeof o!=='object'||!Array.isArray(o.courses)) throw new Error('shape'); state=normalize(o); ui.msg='Backup imported.'; }
      catch(e){ ui.msg='That file isn’t a Grade Portal backup.'; }
      scheduleSave(); render();
    };
    rd.readAsText(f);
  });
  sec.append(h('div',{class:'section'},h('h2',null,'Your data'),
    h('div',{class:'panel form'},
      h('p',{class:'note'},'Everything you enter is saved automatically in this browser. A backup file lets you move your data or keep a copy.'),
      h('div',{class:'frow'},
        h('button',{type:'button',class:'btn',onclick:async()=>{
          try{
            const a=document.createElement('a');
            a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
            a.download='grade-portal-backup.json'; document.body.append(a); a.click(); a.remove();
            ui.msg='Backup downloaded.';
          }catch(e){ ui.msg='Couldn’t save the backup file.'; }
          render();
        }},'Export backup'),
        h('label',{class:'btn',for:'imp',tabindex:'0',onkeydown:e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); file.click(); } }},'Import backup'),file,
        confirmBtn('Erase everything','Click again to erase all data',()=>{ state=blankState(); ui.msg='All data erased.'; scheduleSave(); render(); },'btn danger')))));
  ui.msg='';
  return sec;
}

window.addEventListener('hashchange',()=>{ window.scrollTo(0,0); render(); });
render();
connect();
