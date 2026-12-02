#!/usr/bin/env node
'use strict';
// Actual prototype modules in Node VM with a minimal DOM/storage stub.
// This is a state/HTML generation check, not a browser or security test.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = __dirname;
const modules = ['app.js','shared-workspace.js','structure-depth.js','shared-actions.js','market-age.js','goal-assignments.js','entity-editors.js','reference-ui.js','bootstrap.js'];
const sources = modules.map(name => fs.readFileSync(path.join(root,name),'utf8'));
const datasets = JSON.parse(fs.readFileSync(path.join(root,'datasets.json'),'utf8'));
const KEY = 'clusterboard.preferences.v2';
const checks=[];
function makeNode(){return {innerHTML:'',textContent:'',value:'',checked:false,style:{},classList:{add(){},remove(){}},focus(){},setSelectionRange(){},querySelectorAll(){return []},closest(){return null}};}
function createEnv({storage=new Map(),hash='',denied=false,quota=false}={}){
 const nodes=new Map([['#app',makeNode()],['#overlay',makeNode()],['#toast',makeNode()]]);
 const docHandlers={},windowHandlers={};
 const location={hash};
 const localStorage={getItem(key){if(denied)throw Object.assign(new Error('blocked'),{name:'SecurityError'});return storage.has(key)?storage.get(key):null},setItem(key,value){if(denied||quota)throw Object.assign(new Error('not available'),{name:denied?'SecurityError':'QuotaExceededError'});storage.set(key,String(value));}};
 const context=vm.createContext({DATASETS:JSON.parse(JSON.stringify(datasets)),console,location,localStorage,history:{replaceState(_state,_title,url){location.hash=String(url).slice(String(url).indexOf('#'))}},document:{body:makeNode(),activeElement:null,querySelector(selector){if(!nodes.has(selector))nodes.set(selector,makeNode());return nodes.get(selector)},addEventListener(type,fn){docHandlers[type]=fn}},window:{addEventListener(type,fn){windowHandlers[type]=fn},scrollTo(){}},confirm:()=>true,setTimeout:()=>0,clearTimeout(){}});
 vm.runInContext(sources.join('\n'),context,{filename:'clusterboard-modules.js'});
 return {context,storage,nodes,docHandlers,windowHandlers,run(code){return vm.runInContext(code,context)},json(code){return JSON.parse(vm.runInContext('JSON.stringify('+code+')',context))},html(){return nodes.get('#app').innerHTML}};
}
function check(name,fn){try{const evidence=fn();checks.push({name,pass:true,evidence});}catch(error){checks.push({name,pass:false,error:error.message.slice(0,800)});}}
check('Clean boot has shared context, no implicit actor or auth controls',()=>{
 const e=createEnv();assert.equal(e.run('actorId()'),null);assert.equal(e.run('Object.hasOwn(state,"role")'),false);assert.equal(e.run('route()'),'structure');
 assert.ok(e.html().includes('Область просмотра'));assert.doesNotMatch(e.html(),/role-select|Роль в демонстрации|Моя работа|Мои цели|Моя команда|Войти|Авторизация/);
 return {route:e.run('route()'),actor:e.run('actorId()'),persisted:!!e.storage.get(KEY)};
});
check('Cascade change saves IDs and excludes runtime data',()=>{
 const e=createEnv();e.run("scopeChanged('stream','efs');scopeChanged('team','t01');scopeChanged('person','p004');state.structureView='people';state.search='Орлова';persistPreferences();");
 const stored=JSON.parse(e.storage.get(KEY));assert.deepEqual(stored.scope,{streamId:'efs',teamId:'t01',personId:'p004'});assert.equal(stored.structureDepth,'team');assert.equal(stored.version,2);assert.equal(stored.structureView,'people');
 for(const field of ['role','actionPersonId','requests','history','reserved','goals','market'])assert.equal(Object.hasOwn(stored,field),false,field+' must not be persisted in preferences');
 return {scope:stored.scope,depth:stored.structureDepth};
});
check('Fresh VM / reopened page restores saved filters and depth',()=>{
 const storage=new Map();const a=createEnv({storage});a.run("scopeChanged('team','t01');scopeChanged('person','p004');state.structureView='people';persistPreferences();");
 const b=createEnv({storage});assert.deepEqual(b.json('state.scope'),{streamId:'efs',teamId:'t01',personId:'p004'});assert.equal(b.run('state.structureDepth'),'team');assert.equal(b.run('state.structureView'),'people');assert.equal(b.run('route()'),'structure');assert.equal(b.run('actorId()'),'p004');
 return {scope:b.json('state.scope'),depth:b.run('state.structureDepth')};
});
check('Invalid JSON and unknown format version recover without impersonation',()=>{
 for(const bad of ['{broken',JSON.stringify({version:999,scope:{personId:'p004'}}),'null','[]']){
  const e=createEnv({storage:new Map([[KEY,bad]])});assert.deepEqual(e.json('state.scope'),{streamId:'all',teamId:'all',personId:'all'});assert.equal(e.run('actorId()'),null);assert.ok(e.html().length>1000);
 }
 return {inputs:4};
});
check('Preferences validate hierarchy, enum values, deleted IDs and bounded search',()=>{
 const e=createEnv();const r=e.json("validPreferences({dataset:'missing',lastRoute:'missing',structureDepth:'team',structureView:'bad',scope:{streamId:'sdk',teamId:'t01',personId:'p004'},search:'x'.repeat(500),onlyAttention:'true'})");
 assert.equal(r.dataset,'standard');assert.equal(r.lastRoute,'structure');assert.deepEqual(r.scope,{streamId:'sdk',teamId:'all',personId:'all'});assert.equal(r.structureDepth,'stream');assert.equal(r.search.length,200);assert.equal(r.onlyAttention,false);assert.equal(r.structureView,'teams');
 const all=e.json("validPreferences({scope:{streamId:'deleted',teamId:'deleted',personId:'deleted'},structureDepth:'team'})");assert.deepEqual(all.scope,{streamId:'all',teamId:'all',personId:'all'});assert.equal(all.structureDepth,'cluster');
 const parent=e.json("validPreferences({scope:{streamId:'all',teamId:'t01',personId:'p004'},structureDepth:'team'})");assert.equal(parent.scope.streamId,'efs');assert.equal(parent.scope.personId,'p004');
 return {invalid:r.scope,derivedParent:parent.scope.streamId};
});
check('Denied storage renders and keeps new filters for session',()=>{
 const e=createEnv({denied:true});assert.equal(e.run('state.persistence'),'unavailable');e.run("scopeChanged('team','t01');scopeChanged('person','p004');");assert.equal(e.run('state.scope.personId'),'p004');assert.equal(e.run('persistPreferences()'),false);assert.ok(e.html().includes('Только на время сеанса'));assert.equal(/Выбор сохранен в браузере|Выбор сохраняется|Фильтры сохраняются в браузере/.test(e.html()),false,'Storage unavailable: the interface must not claim preferences are saved.');
 return {persistence:e.run('state.persistence'),scope:e.json('state.scope')};
});
check('Quota error does not discard restored filters or report a saved change',()=>{
 const storage=new Map([[KEY,JSON.stringify({version:2,lastRoute:'structure',structureDepth:'team',scope:{streamId:'efs',teamId:'t01',personId:'p004'}})]]);const before=storage.get(KEY);const e=createEnv({storage,quota:true});assert.equal(e.run('state.scope.personId'),'p004');e.run("scopeChanged('person','p003')");assert.equal(e.run('state.scope.personId'),'p003');assert.equal(storage.get(KEY),before);assert.equal(e.run('state.persistence'),'unavailable');assert.equal(/Выбор сохранен в браузере|Выбор сохраняется|Фильтры сохраняются в браузере/.test(e.html()),false,'Storage quota reached: the interface must not claim the new preferences are saved.');
 return {current:e.run('state.scope.personId'),stored:JSON.parse(storage.get(KEY)).scope.personId};
});
check('Hierarchical switch clears incompatible child selections',()=>{
 const e=createEnv();e.run("scopeChanged('team','t01');scopeChanged('person','p004');scopeChanged('stream','sdk');");assert.deepEqual(e.json('state.scope'),{streamId:'sdk',teamId:'all',personId:'all'});assert.equal(e.run('state.structureDepth'),'stream');
 e.run("act('reset-filters')");assert.deepEqual(e.json('state.scope'),{streamId:'all',teamId:'all',personId:'all'});assert.equal(e.run('state.structureDepth'),'cluster');assert.deepEqual(JSON.parse(e.storage.get(KEY)).scope,{streamId:'all',teamId:'all',personId:'all'});
 return {reset:e.json('state.scope')};
});
check('Dual assignments remain visible while headcount and FTE stay distinct',()=>{
 const e=createEnv();e.run("state.dataset='skewed';state.scope={streamId:'all',teamId:'all',personId:'p001'};reconcileScope();");assert.deepEqual(e.json('structureVisibleTeams().map(t=>t.id)'),['t01','t04']);const stats=e.json('structureStats(structureVisibleTeams())');assert.equal(stats.people,1);assert.equal(stats.fte,1);
 e.run("state.scope={streamId:'tips',teamId:'t04',personId:'p001'};reconcileScope();");assert.deepEqual(e.json('directoryPeople(DATASETS.skewed).map(p=>p.id)'),['p001']);assert.equal(e.run('structureStats(structureVisibleTeams()).fte'),0.2);
 return {teams:['t01','t04'],uniquePeople:stats.people,fte:stats.fte};
});
check('Stream filter gives matching cards and initiative counts',()=>{
 const e=createEnv({hash:'#/goals'});e.run("scopeChanged('stream','tips')");assert.deepEqual(e.json('visibleGoals().map(g=>g.id)'),['G-036']);assert.deepEqual(e.json("visibleMarket('open').map(t=>t.id)"),['B-014']);assert.deepEqual(e.json('visibleInitiatives().map(i=>i.id)'),['I-002','I-006']);
 const html=e.run('initiativesPage()');assert.ok(html.includes('2 инициатив'));assert.ok(html.includes('0 блокеров'));assert.ok(html.includes('1 с риском'));assert.ok(html.includes('1 без периода'));assert.equal((html.match(/<tr>/g)||[]).length,3); // heading + two rendered records
 return {goals:1,openTasks:1,initiatives:2,undated:1};
});
check('Person filter includes goal contributions without hiding all open tasks',()=>{
 const e=createEnv({hash:'#/goals'});e.run("scopeChanged('person','p004')");assert.deepEqual(e.json('visibleGoals().map(g=>g.id)'),['G-027','G-031','G-044']);assert.deepEqual(e.json("visibleMarket('review').map(t=>t.id)"),['B-020']);assert.equal(e.run("visibleMarket('open').length"),4);
 const html=e.run('marketPage()');assert.ok(html.includes('Свободные задачи показаны для выбора'));assert.doesNotMatch(html,/Мои заявки|Моя ответственность|Мой бюджет/);
 return {goals:3,review:1,open:4};
});
check('Overall and participant updates have explicit subjects without verified identity',()=>{
 const e=createEnv({hash:'#/goals'});assert.equal(e.run('actorId()'),null);
 e.run("$('#g-target').value='overall';$('#g-status').value='on_track';$('#g-comment').value='Общий результат проверен';$('#g-next').value='Проверить контракт';$('#g-progress').value='55';act('goal-save','G-031');");
 assert.equal(e.run("goals.find(g=>g.id==='G-031').progress"),55);assert.equal(e.run('state.history.at(-1).recordedFor'),'p011');assert.equal(e.run('actorId()'),null);
 e.run("scopeChanged('person','p004');$('#g-target').value='p004';$('#g-status').value='blocked';$('#g-comment').value='Ожидает согласования адаптера';$('#g-next').value='Уточнить контракт';$('#g-progress').value='99';act('goal-save','G-031');");
 assert.equal(e.run("goals.find(g=>g.id==='G-031').progress"),55);assert.equal(e.run("goals.find(g=>g.id==='G-031').status"),'on_track');assert.equal(e.run("goals.find(g=>g.id==='G-031').contributions.p004.status"),'blocked');
 const record=e.json('state.history.at(-1)');assert.equal(record.type,'contribution.updated');assert.equal(record.recordedFor,'p004');assert.equal(record.identityVerified,false);assert.equal(Object.hasOwn(record,'author'),false);
 e.run("act('reset-filters')");assert.equal(e.run('actorId()'),null);assert.ok(sources.every(src=>!src.includes('state.role')));
 return {recordedFor:record.recordedFor,identityVerified:record.identityVerified,actorAfterReset:e.run('actorId()')};
});
const report={scope:'Actual current prototype modules in Node VM; minimal DOM and localStorage mocks. Not browser QA, not security testing.',date:'2026-12-03',summary:{checks:checks.length,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length},checks};
fs.writeFileSync(path.join(root,'reference-check-results.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
process.exitCode=report.summary.failed?1:0;
