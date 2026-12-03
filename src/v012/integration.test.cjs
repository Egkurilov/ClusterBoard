/* Integration of the built standalone portal: actual inline scripts and storage.
 * Only the final CB12.start() call is disabled. Browser layout is covered by UI QA.
 * Run: node src/v012/integration.test.cjs [path/to/public/index.html]
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const htmlPath = path.resolve(process.argv[2] || path.join(__dirname, '../../public/index.html'));
const html = fs.readFileSync(htmlPath, 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
assert.equal(scripts.filter(s => /CB12\.start\(\);/.test(s)).length, 1, 'Expected one production startup call');
const STORAGE = 'clusterboard-functional-demo-v03';
const clone = v => JSON.parse(JSON.stringify(v));

function makePortal(initial = {}, hash = '') {
  const values = new Map(Object.entries(initial));
  const writes = [], listeners = new Map(), nodes = new Map();
  const state = { failKey: null, confirms: true, timer: 0, downloads:[], blobs:new Map() };
  class Element {
    constructor(id = '') {
      this.id = id; this.value = ''; this.checked = false; this.disabled = false;
      this.dataset = {}; this.style = { setProperty() {}, removeProperty() {} };
      this.attributes = new Map(); this.innerHTML = ''; this.textContent = '';
      this.scrollTop = 0; this.scrollLeft = 0; this.scrollWidth = 1000; this.clientWidth = 1000;
      this.children = []; this.parentNode = null; this.isConnected = true;
      const classes = new Set();
      this.classList = { add: (...v) => v.forEach(x => classes.add(x)), remove: (...v) => v.forEach(x => classes.delete(x)), contains: x => classes.has(x), toggle(x, on) { on = on === undefined ? !classes.has(x) : on; if (on) classes.add(x); else classes.delete(x); return on; } };
    }
    setAttribute(k,v) { this.attributes.set(k,String(v)); }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    hasAttribute(k) { return this.attributes.has(k); }
    removeAttribute(k) { this.attributes.delete(k); }
    querySelector(s) { return document.querySelector(s); }
    querySelectorAll() { return []; }
    appendChild(n) { n.parentNode=this; this.children.push(n); return n; }
    append(...ns) { ns.forEach(n => this.appendChild(n)); }
    remove() { this.isConnected=false; }
    closest() { return null; }
    contains(n) { return n===this || this.children.includes(n); }
    addEventListener() {}
    removeEventListener() {}
    insertAdjacentHTML(_where,s) { this.innerHTML+=s; }
    getBoundingClientRect() { return {x:0,y:0,left:0,top:0,right:1000,bottom:800,width:1000,height:800}; }
    focus() { document.activeElement=this; }
    click() { if(this.tagName==='A' && this.download)state.downloads.push({name:this.download,blob:state.blobs.get(this.href)}); }
    scrollIntoView() {}
    setSelectionRange() {}
    matches() { return false; }
  }
  for (const id of ['app','modal-host','toast-host','import-file','cb-boot']) nodes.set(id,new Element(id));
  const document = {
    body:new Element('body'), documentElement:new Element('html'), activeElement:null,
    getElementById(id) { return nodes.get(id) || null; },
    querySelector(s) { return /^#[a-zA-Z0-9_-]+$/.test(s) ? nodes.get(s.slice(1)) || null : null; },
    querySelectorAll() { return []; }, createElement(tag) { const n=new Element();n.tagName=tag.toUpperCase();return n; },
    createElementNS(_ns,tag) { return this.createElement(tag); },
    addEventListener(type,fn) { const key='document:'+type; listeners.set(key,[...(listeners.get(key)||[]),fn]); },
    removeEventListener() {}, fonts:{ready:Promise.resolve()}
  };
  document.activeElement=document.body;
  const location={hash,search:'',protocol:'http:',href:'http://localhost/'+hash,replace(v){this.href=v;},reload(){}};
  const localStorage = {
    getItem:k => values.has(k) ? values.get(k) : null,
    setItem(k,v) { if(state.failKey===k || state.failKey==='*') { const e=new Error('Storage quota reached');e.name='QuotaExceededError';throw e; } values.set(k,String(v));writes.push(k); },
    removeItem:k => values.delete(k), clear:() => values.clear(), key:i => [...values.keys()][i] || null
  };
  class BrowserURL extends URL {}
  BrowserURL.createObjectURL = blob => {const key='blob:integration-'+state.blobs.size;state.blobs.set(key,blob);return key;};
  BrowserURL.revokeObjectURL = key => state.blobs.delete(key);
  const context = {
    console, document, location, localStorage, navigator:{userAgent:'ClusterBoard integration VM',clipboard:{writeText:async()=>{}}},
    Element, HTMLElement:Element, HTMLInputElement:Element, HTMLTextAreaElement:Element,
    Blob, URL:BrowserURL, URLSearchParams, structuredClone, Intl,
    innerWidth:1440,innerHeight:900,scrollX:0,scrollY:0,devicePixelRatio:1,
    matchMedia:() => ({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}}),
    getComputedStyle:() => ({getPropertyValue:()=>'',display:'block',position:'static'}),
    requestAnimationFrame:() => ++state.timer,cancelAnimationFrame(){},
    setTimeout:() => ++state.timer,clearTimeout(){},setInterval:() => ++state.timer,clearInterval(){},
    ResizeObserver:class {observe(){}disconnect(){}unobserve(){}},
    MutationObserver:class {observe(){}disconnect(){}},
    addEventListener(type,fn) { listeners.set(type,[...(listeners.get(type)||[]),fn]); },removeEventListener(){},
    confirm:() => state.confirms,alert(){},scrollTo(){},
    history:{replaceState(_state,_title,url){location.hash=String(url).includes('#')?'#'+String(url).split('#').slice(1).join('#'):String(url);},pushState(){}},
  };
  context.window=context;context.self=context;
  vm.createContext(context);
  for(let i=0;i<scripts.length;i++) vm.runInContext(scripts[i].replace(/^CB12\.start\(\);\s*$/m,'/* Startup is driven explicitly by integration checks. */'),context,{filename:'public/index.html:inline-'+(i+1),timeout:10000});
  // The actual recovery layer now flushes its pending writes and switches to durable mode.
  vm.runInContext('CBRecovery.ready(); CB12.normalize(data); CB12.validate(data); CB12.trackEvents();',context);
  const run = code => vm.runInContext(code,context,{timeout:10000});
  const json = code => clone(run(code));
  const field = (id,value='',checked=false,dataset={}) => {const e=new Element(id);e.value=value;e.checked=checked;e.dataset=dataset;nodes.set(id,e);return e;};
  return {context,run,json,field,nodes,state,values,writes,listeners,localStorage};
}

function legacyExport() {
  const p=makePortal();
  p.run(`
    data.people[0].name='Сотрудник из загруженной базы';
    data.current.cluster.name='Рабочая структура до обновления';
    data.future.cluster.name='Согласованный план до обновления';
    const legacyGoal=data.goals[0];
    Object.assign(legacyGoal,{ownerId:data.people[0].id,participants:data.people.slice(1,12).map(p=>p.id),status:'on_track',progress:37,criterion:'Измеримый результат из v0.11',isAdditional:true,contributions:{[data.people[1].id]:'Согласованные контракты'},lineage:{source:'manual-v011',keep:true},participantContributions:{[data.people[1].id]:{progress:20,evidence:'Ссылка на подтверждение'}}});
    data.goalEvents=[{id:'legacy-event',goalId:legacyGoal.id,actor:'Егор К.',at:'2026-10-12T10:00:00Z',text:'Исходная история'}];
    data.transferEvents=[{id:'legacy-transfer',at:'2026-10-12T11:00:00Z',actor:'Егор К.',text:'Исходный перевод'}];
    data.future.streams.push({...clone(data.future.streams[0]),id:'future-only-stream',name:'Новый стрим плана',leadId:null});
    data.future.teams.push({...clone(data.future.teams[0]),id:'future-only-team',streamId:'future-only-stream',name:'Новая команда плана',leadId:null});
  `);
  const out=p.json('CB12.baseExport()');out.uiVersion='0.11';delete out.data.marketTasks;
  return out;
}
function fromLegacy() {const fixture=legacyExport();return {fixture,p:makePortal({[STORAGE]:JSON.stringify(fixture.data)})};}
function mountImport(p,payload) {
  const input=p.field('import-file','chosen.json');
  const bytes=typeof payload==='string'?payload:JSON.stringify(payload);
  input.files=[{size:Buffer.byteLength(bytes),text:async()=>bytes}];
  p.context.testImportInput=input;return input;
}
function initializeAssignment(p) {
  p.run("ui.view='goals';v5.module='goals';ui.goalTab='assign';ui.goalQuarter=data.goals[0].quarter;ui.goalFilter='all';ui.goalQuery='';ui.goalStream='all';ui.goalTeam='all';ui.goalPerson='';CB12.assignments.open(data.goals[0].id);");
}

let passed=0;
async function test(name,fn) { try { await fn();passed++;console.log('PASS '+name); } catch(e) { console.error('FAIL '+name+'\n'+e.stack);process.exitCode=1; } }

(async()=>{
  await test('built production inline scripts initialize with real integration wrappers',()=>{
    const p=makePortal();
    assert.equal(p.run('CB12.version'),'0.12');
    assert.equal(p.run('typeof CB12.assignments.save'),'function');
    assert.equal(p.run('typeof CB12.market.action'),'function');
    assert.equal(p.run('typeof CB12.editors.action'),'function');
    assert.equal(p.run('typeof UX11.commit'),'function');
    assert.deepEqual(p.json('data.marketTasks'),[]);
  });
  await test('v0.11 browser data survive startup and actual save without replacing people or assignments',()=>{
    const {fixture,p}=fromLegacy();
    for(const key of ['current','future','people','goals','goalEvents','transferEvents','initiatives','initiativeSettings'])assert.deepEqual(p.json('data.'+key),fixture.data[key],key+' changed during load');
    assert.equal(p.run('save()'),true);
    const stored=JSON.parse(p.values.get(STORAGE));
    assert.deepEqual(stored.goals,fixture.data.goals);
    assert.deepEqual(stored.people,fixture.data.people);
    assert.deepEqual(stored.marketTasks,[]);
    assert.equal(stored.goalEvents[0].actor,'Егор К.');
    assert.equal(stored.goalEvents[0].identityVerified,undefined);
  });
  await test('existing empty catalogs remain empty on startup and import without adding demo people',async()=>{
    const fixture=legacyExport();delete fixture.data.demoProducts081;
    fixture.data.current.products=[];fixture.data.future.products=[];fixture.data.goals=[];fixture.data.goalEvents=[];fixture.data.initiatives=[];
    const p=makePortal({[STORAGE]:JSON.stringify(fixture.data)});
    assert.deepEqual(p.json('data.people'),fixture.data.people);
    for(const key of ['current.products','future.products','goals','initiatives','marketTasks'])assert.deepEqual(p.json('data.'+key),[],key);
    assert.equal(p.run('data.demoProducts081'),undefined);
    const other=makePortal();mountImport(other,fixture);await other.run('CB12.importFile(testImportInput)');
    assert.deepEqual(other.json('data.people'),fixture.data.people);
    for(const key of ['current.products','future.products','goals','initiatives','marketTasks'])assert.deepEqual(other.json('data.'+key),[],key);
    assert.equal(other.run('data.demoProducts081'),undefined);
  });
  await test('real assignment save persists 10+ executors, old contributions, lineage and historical results',()=>{
    const {fixture,p}=fromLegacy();initializeAssignment(p);
    const expectedCount=fixture.data.people.length-1;assert.ok(expectedCount>=10);
    p.run('CB12.assignments.action("assign-select-found");');
    assert.equal(p.run('CB12.assignments.peek().selected.length'),expectedCount);
    assert.equal(p.run('UX11.dirty()'),true);
    assert.equal(p.run('CB12.assignments.save()'),true);
    assert.equal(p.run('UX11.dirty()'),false);
    const stored=JSON.parse(p.values.get(STORAGE)),g=stored.goals[0];
    assert.equal(g.participants.length,expectedCount);assert.equal(new Set(g.participants).size,expectedCount);
    assert.equal(g.ownerId,fixture.data.goals[0].ownerId);
    for(const key of ['progress','status','dueDate','criterion','contributions','participantContributions','lineage','isAdditional'])assert.deepEqual(g[key],fixture.data.goals[0][key],key);
    const reload=makePortal(Object.fromEntries(p.values));
    assert.deepEqual(reload.json('data.goals[0]'),g);
    assert.equal(reload.run('data.goalEvents[0].identityVerified'),false);
  });
  await test('actual marketplace create action writes dates, ownership and ADR fields through UX11.commit',()=>{
    const {p}=fromLegacy();
    p.run("ui.view='market';v5.module='market';CB12.market.action('market-new');");
    const person=p.run('data.people[0].id'),owner=p.run('data.people[1].id');
    const fields={title:'Проверить контракт уведомлений',requester:person,owner,stream:'',priority:'P1',context:'Общий контракт для двух команд',what:'Описать версионирование',how:'ADR и совместное ревью',result:'Принятый ADR с примерами',due:'',estimate:'8',reason:''};
    for(const [key,value]of Object.entries(fields))p.field('cb12m-'+key,value);
    assert.equal(p.run("CB12.market.action('market-save')"),true);
    const task=p.json('data.marketTasks[0]');
    assert.equal(task.title,fields.title);assert.equal(task.requesterId,person);assert.equal(task.acceptingOwnerId,owner);
    assert.equal(task.status,'open');assert.equal(task.createdAt,task.openSince);assert.equal(task.assigneeId,null);
    assert.equal(task.events[0].identityVerified,false);assert.equal(task.how,fields.how);
    assert.deepEqual(JSON.parse(p.values.get(STORAGE)).marketTasks,[task]);
    const reload=makePortal(Object.fromEntries(p.values));assert.deepEqual(reload.json('data.marketTasks'),[task]);
    assert.equal(reload.run('CB12.market.age(data.marketTasks[0],Date.parse(data.marketTasks[0].createdAt)+3*86400000).days'),3);
  });
  await test('real commit rolls back data and persisted bytes on storage failure, mutation error and tab conflict',()=>{
    const {p}=fromLegacy();assert.equal(p.run('save()'),true);
    const before=p.json('data'),bytes=p.values.get(STORAGE);
    p.state.failKey=STORAGE;
    assert.equal(p.run("UX11.commit(()=>{data.goals[0].progress=99;data.people[0].name='SHOULD ROLLBACK';data.marketTasks.push({id:'failed'});})"),false);
    assert.deepEqual(p.json('data'),before);assert.equal(p.values.get(STORAGE),bytes);
    p.state.failKey=null;
    assert.equal(p.run("UX11.commit(()=>{data.goals[0].progress=88;throw Error('invalid mutation');})"),false);
    assert.deepEqual(p.json('data'),before);assert.equal(p.values.get(STORAGE),bytes);
    p.run('v5.storageConflict=true;');
    assert.equal(p.run('UX11.commit(()=>{data.goals[0].progress=77;})'),false);
    assert.deepEqual(p.json('data'),before);assert.equal(p.values.get(STORAGE),bytes);
    p.run('v5.storageConflict=false;');assert.equal(p.run('UX11.commit(()=>{data.goals[0].progress=55;})'),true);
    assert.equal(JSON.parse(p.values.get(STORAGE)).goals[0].progress,55);
  });
  await test('real assignment storage failure retains draft and rollback; retry succeeds once',()=>{
    const {p}=fromLegacy();p.run('save()');initializeAssignment(p);p.run('CB12.assignments.action("assign-select-found");');
    const expectedCount=p.run('data.people.length-1');
    const before=p.json('data');p.state.failKey=STORAGE;
    assert.equal(p.run('CB12.assignments.save()'),false);assert.deepEqual(p.json('data'),before);
    assert.equal(p.run('CB12.assignments.dirty()'),true);assert.equal(p.run('CB12.assignments.peek().selected.length'),expectedCount);
    p.state.failKey=null;assert.equal(p.run('CB12.assignments.save()'),true);
    assert.equal(p.run('data.goals[0].participants.length'),expectedCount);assert.equal(p.run('data.goals[0].assignmentVersion'),1);
    assert.equal(p.run('data.goalEvents.filter(e=>e.type==="goal_assignments").length'),1);
  });
  await test('v0.11 import uses actual file workflow, backs up prior data and preserves historical actors',async()=>{
    const {p}=fromLegacy();p.run('save()');const before=p.json('data'),incoming=legacyExport();
    incoming.data.current.cluster.name='Импортированная база';incoming.data.goalEvents[0].id='fresh-imported-history';incoming.data.transferEvents[0].id='fresh-imported-transfer';
    const input=mountImport(p,incoming);await p.run('CB12.importFile(testImportInput)');
    assert.equal(p.run('data.current.cluster.name'),'Импортированная база');
    assert.deepEqual(p.json('data.goals'),incoming.data.goals);
    assert.deepEqual(p.json('data.goalEvents'),incoming.data.goalEvents);
    assert.deepEqual(p.json('data.transferEvents'),incoming.data.transferEvents);
    assert.deepEqual(p.json('data.marketTasks'),[]);
    assert.deepEqual(JSON.parse(p.values.get(STORAGE+'-before-import-v012')),before);
    assert.equal(JSON.parse(p.values.get(STORAGE)).current.cluster.name,'Импортированная база');
    assert.equal(input.value,'');assert.equal(p.run('CB12.importing'),false);
    assert.ok(!p.nodes.get('toast-host').innerHTML.includes('Импорт не выполнен'),'Import threw after committing: '+p.nodes.get('toast-host').innerHTML);
  });
  await test('actual download export and re-import preserve marketplace and assignment history',async()=>{
    const {p}=fromLegacy();initializeAssignment(p);
    p.run(`CB12.assignments.action('assign-remove',data.goals[0].participants[0]);CB12.assignments.peek().note='Согласована смена состава';CB12.assignments.save();
      UX11.commit(()=>data.marketTasks.push({id:'integration-task',code:'БЗ-900',title:'Проверить обратную совместимость',status:'open',priority:'P2',requesterId:data.people[0].id,acceptingOwnerId:data.people[1].id,createdById:data.people[0].id,assigneeId:null,streamId:null,context:'Тест экспорта',what:'Сохранить данные',how:'Экспорт и импорт',result:'Все связи сохранены',dueDate:'',createdAt:'2026-11-30T12:00:00Z',updatedAt:'2026-12-01T10:00:00Z',openSince:'2026-12-01T10:00:00Z',returnedAt:'2026-12-01T10:00:00Z',returnHistory:[{at:'2026-12-01T10:00:00Z',reason:'Согласован возврат',remainingWork:'Ревью'}],events:[{id:'task-e1',kind:'returned',at:'2026-12-01T10:00:00Z',identityVerified:false}],version:2}));exportJSON();`);
    assert.equal(p.state.downloads.length,1);assert.equal(p.state.downloads[0].name,'clusterboard-v012-backup.json');
    const exported=JSON.parse(await p.state.downloads[0].blob.text());assert.equal(exported.uiVersion,'0.12');
    assert.deepEqual(exported.data.marketTasks,p.json('data.marketTasks'));assert.equal(exported.data.goals[0].assignmentArchive.length,1);
    const other=makePortal();mountImport(other,exported);await other.run('CB12.importFile(testImportInput)');
    for(const key of ['marketTasks','goals','goalEvents','transferEvents','people','current','future','initiatives'])assert.deepEqual(other.json('data.'+key),exported.data[key],key);
    const reload=makePortal(Object.fromEntries(other.values));assert.deepEqual(reload.json('data.goals[0].assignmentArchive'),exported.data.goals[0].assignmentArchive);
    assert.deepEqual(reload.json('data.marketTasks'),exported.data.marketTasks);
  });
  await test('rejected, cancelled and failed imports leave active and saved data intact',async()=>{
    const {p}=fromLegacy();p.run('save()');const before=p.json('data'),bytes=p.values.get(STORAGE);
    const invalid=legacyExport();invalid.data.marketTasks={not:'an array'};mountImport(p,invalid);await p.run('CB12.importFile(testImportInput)');
    assert.deepEqual(p.json('data'),before);assert.equal(p.values.get(STORAGE),bytes);
    const incoming=legacyExport();incoming.data.current.cluster.name='Must not import';
    p.state.confirms=false;mountImport(p,incoming);await p.run('CB12.importFile(testImportInput)');
    assert.deepEqual(p.json('data'),before);assert.equal(p.values.get(STORAGE),bytes);
    p.state.confirms=true;p.state.failKey=STORAGE;mountImport(p,incoming);await p.run('CB12.importFile(testImportInput)');
    assert.deepEqual(p.json('data'),before);assert.equal(p.values.get(STORAGE),bytes);assert.equal(p.run('CB12.importing'),false);
  });
  await test('saved filters round-trip across reload including future-only stream and team',()=>{
    const {p}=fromLegacy();
    p.run(`CB12.started=true;ui.version='future';ui.perspective='team';ui.scopeStream='future-only-stream';ui.scopeTeam='future-only-team';ui.scopeLinks=true;
      ui.goalQuarter=data.goals[0].quarter;ui.goalStream=data.current.streams[0].id;ui.goalTeam='all';ui.goalPerson=data.people[0].id;ui.goalFilter='active';ui.goalQuery='Платежи';ui.goalTab='assign';ui.disc=data.disciplines[0];ui.view='goals';v5.module='goals';v5.goalView='assign';v5.peopleView='structure';
      Object.assign(c9,{page:'gantt',query:'Архитектура',stage:'all',priority:'P1',owner:data.people[1].id,stream:'all',system:'all',metric:'active',sort:'deadline',filters:true});
      Object.assign(CB12.market.state,{tab:'in_progress',query:'ADR',sort:'newest',streamId:data.current.streams[0].id,personId:data.people[0].id});CB12.persistPreferences();`);
    const expected=p.json('CB12.snapshotPreferences()');
    assert.equal(expected.route,'#/goals/assignment');assert.ok(p.values.has(STORAGE+'-preferences-v012'));
    const reload=makePortal(Object.fromEntries(p.values));reload.run('CB12.restorePreferences();applyRoute5(CB12.savedRoute);');
    assert.deepEqual(reload.json('CB12.snapshotPreferences()'),expected);
    assert.equal(reload.run('ui.scopeStream'),'future-only-stream');assert.equal(reload.run('ui.scopeTeam'),'future-only-team');
    assert.equal(reload.run('CB12.market.state.personId'),p.run('data.people[0].id'));
  });
  await test('preference storage failure is isolated from business data and invalid IDs safely reset',()=>{
    const {p}=fromLegacy();const before=p.json('data');p.run('CB12.started=true;');p.state.failKey=STORAGE+'-preferences-v012';p.run('CB12.persistPreferences();');
    assert.equal(p.run('CB12.preferencesAvailable'),false);assert.deepEqual(p.json('data'),before);
    p.state.failKey=null;
    p.localStorage.setItem(STORAGE+'-preferences-v012',JSON.stringify({version:1,ui:{scopeStream:'missing',scopeTeam:'missing',goalPerson:'missing',goalStream:'missing',goalTeam:'missing'},market:{personId:'missing',streamId:'missing'},route:'#/goals/assignment'}));
    p.run('CB12.restorePreferences();');assert.equal(p.run('ui.goalPerson'),'');assert.equal(p.run('ui.goalStream'),'all');assert.equal(p.run('ui.goalTeam'),'all');
    assert.equal(p.run('CB12.market.state.personId'),'all');assert.equal(p.run('CB12.market.state.streamId'),'all');
  });
  console.log(passed+' integration checks passed.');
})();
