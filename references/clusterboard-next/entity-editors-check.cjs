#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=__dirname;
const datasets=JSON.parse(fs.readFileSync(path.join(root,'datasets.json'),'utf8'));
const sources=['app.js','shared-workspace.js','shared-actions.js','entity-editors.js'].map(name=>fs.readFileSync(path.join(root,name),'utf8')).join('\n');
function node(value=''){return {value,checked:false,innerHTML:'',textContent:'',style:{},classList:{add(){},remove(){}},focus(){},closest(){return this},querySelectorAll(){return []}};}
function setup(){
 const nodes=new Map();const context=vm.createContext({DATASETS:JSON.parse(JSON.stringify(datasets)),console,location:{hash:'#/goals'},document:{querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},body:node(),activeElement:null},window:{scrollTo(){}},localStorage:{getItem(){return null},setItem(){}},setTimeout(){return 0},clearTimeout(){},confirm(){return true},__modal:null,__error:null,__toast:null});
 vm.runInContext(sources,context);
 vm.runInContext("showModal=(title,body,footer,opts)=>{__modal={title,body,footer,opts}};closeModal=()=>true;render=()=>{};error=message=>{__error=message};toast=message=>{__toast=message};initEntityEditingDemo();",context);
 return {run(code){return vm.runInContext(code,context)},json(code){return JSON.parse(vm.runInContext('JSON.stringify('+code+')',context))},form(fields){nodes.clear();Object.entries(fields).forEach(([id,value])=>{const n=node(typeof value==='object'?'':String(value));if(typeof value==='object')Object.assign(n,value);nodes.set('#'+id,n)});context.__error=null},get modal(){return context.__modal},get error(){return context.__error},get toast(){return context.__toast}};
}
function goalForm(e,id,patch={}){const g=e.json(`goals.find(g=>g.id==='${id}')`);return {'ge-title':g.title,'ge-owner':g.owner,'ge-stream':g.stream,'ge-status':g.status,'ge-progress':g.progress,'ge-criterion':g.criterion,'ge-due':g.due,'ge-note':g.note||'Состояние проверено.','ge-next':g.nextStep||'','ge-reason':'',...patch};}
function initiativeForm(e,id,patch={}){const i=e.json(`initiatives.find(i=>i.id==='${id}')`);return {'ie-title':i.title,'ie-owner':i.owner,'ie-customer':i.customer,'ie-stream':i.stream,'ie-priority':i.priority,'ie-status':i.status,'ie-progress':i.progress,'ie-note':i.note||'Состояние проверено.','ie-description':i.description,'ie-systems':i.systems.join(', '),'ie-start':i.start,'ie-end':i.end,'ie-next':i.next,'ie-next-date':i.nextDate,'ie-reason':'',...patch};}
const results=[];
function check(name,fn){try{fn();results.push({name,pass:true})}catch(err){results.push({name,pass:false,error:err.message})}}
check('Explicit editor controls and accessible labels are present',()=>{
 const e=setup();e.run("goalDetail('G-031')");assert.match(e.modal.body,/Обновить прогресс/);assert.match(e.modal.body,/Редактировать цель/);assert.match(e.modal.body,/Назначить исполнителей/);
 e.run("goalEdit('G-031')");assert.match(e.modal.body,/for="ge-owner"/);assert.match(e.modal.body,/id="ge-owner"/);assert.match(e.modal.body,/for="ge-progress"/);
 e.run("initiativeDetail('I-001')");assert.match(e.modal.body,/Редактировать инициативу/);
 e.run("initiativeEdit('I-001')");assert.match(e.modal.body,/for="ie-owner"/);assert.match(e.modal.body,/id="ie-progress"/);
});
check('Goal owner and progress update atomically, retaining participants and replacement lineage',()=>{
 const e=setup();e.run("state.scope.personId='p004';goals.find(g=>g.id==='G-044').contributions={p003:{status:'done',note:'Готово'}}");
 const before=e.json("goals.find(g=>g.id==='G-044')");e.form(goalForm(e,'G-044',{'ge-owner':'p055','ge-progress':55,'ge-reason':'Объем передан новому владельцу.'}));
 assert.equal(e.run("saveGoalEdit('G-044')"),true);const after=e.json("goals.find(g=>g.id==='G-044')");assert.equal(after.owner,'p055');assert.equal(after.progress,55);assert.equal(after.kind,'replacement');assert.equal(after.replaces,'G-019');assert.deepEqual(after.participants,before.participants);assert.deepEqual(after.contributions,before.contributions);assert.equal(after.version,before.version+1);assert.equal(e.run("visibleGoals().some(g=>g.id==='G-044')"),false);assert.match(e.toast,/фильтр/);assert.equal(e.run('state.history[0].identityVerified'),false);assert.equal(e.run('state.history[0].before.owner'),'p004');
});
check('Invalid progress or missing change reason leaves goal and history intact',()=>{
 for(const patch of [{'ge-progress':101},{'ge-progress':''},{'ge-progress':25.5},{'ge-owner':'p055','ge-reason':''},{'ge-due':'2026-02-31','ge-reason':'Дата уточнена'},{'ge-owner':'missing','ge-reason':'Передача'}]){
  const e=setup(),before=e.json("goals.find(g=>g.id==='G-027')");e.form(goalForm(e,'G-027',patch));assert.equal(e.run("saveGoalEdit('G-027')"),false);assert.ok(e.error);assert.deepEqual(e.json("goals.find(g=>g.id==='G-027')"),before);assert.equal(e.run('state.history.length'),0);
 }
});
check('Terminal goals cannot be edited or silently reopened',()=>{
 for(const status of ['done','replaced','cancelled']){const e=setup();e.run(`goals[0].status='${status}'`);const before=e.json('goals[0]');e.form(goalForm(e,'G-027',{'ge-status':'on_track'}));assert.equal(e.run("saveGoalEdit('G-027')"),false);assert.deepEqual(e.json('goals[0]'),before);e.run("goalEdit('G-027')");assert.doesNotMatch(e.modal.footer,/goal-edit-save/);}
});
check('Goal completion normalizes common progress without changing personal contributions',()=>{
 const e=setup(),before=e.json("goals.find(g=>g.id==='G-031').contributions");e.form(goalForm(e,'G-031',{'ge-status':'done','ge-progress':80}));assert.equal(e.run("saveGoalEdit('G-031')"),true);assert.equal(e.run("goals.find(g=>g.id==='G-031').progress"),100);assert.deepEqual(e.json("goals.find(g=>g.id==='G-031').contributions"),before);
});
check('Initiative owner and progress update, systems deduplicate, current filter updates',()=>{
 const e=setup();e.run("location.hash='#/initiatives';state.scope.personId='p001'");e.form(initiativeForm(e,'I-001',{'ie-owner':'p002','ie-progress':72,'ie-systems':'ЕФС, Profile API, ефс, Profile API','ie-reason':'Ответственность передана.'}));assert.equal(e.run("saveInitiativeEdit('I-001')"),true);assert.equal(e.run("initiatives[0].owner"),'p002');assert.equal(e.run("initiatives[0].progress"),72);assert.deepEqual(e.json('initiatives[0].systems'),['ЕФС','Profile API']);assert.equal(e.run('visibleInitiatives().length'),0);assert.equal(e.run('state.history[0].identityVerified'),false);assert.equal(e.run('state.history[0].before.owner'),'p001');
});
check('Invalid initiative period or missing reason leaves the whole entity unchanged',()=>{
 for(const patch of [{'ie-end':'2026-11-01','ie-reason':'Перенос'},{'ie-start':'2026-02-31','ie-reason':'Перенос'},{'ie-end':'2026-12-26','ie-reason':''},{'ie-owner':'p003','ie-reason':''},{'ie-progress':'NaN'},{'ie-systems':' , , '}]){
  const e=setup(),before=e.json('initiatives[0]');e.form(initiativeForm(e,'I-001',patch));assert.equal(e.run("saveInitiativeEdit('I-001')"),false);assert.ok(e.error);assert.deepEqual(e.json('initiatives[0]'),before);assert.equal(e.run('state.history.length'),0);
 }
});
check('Undated initiatives remain valid and identifiable',()=>{
 const e=setup();e.form(initiativeForm(e,'I-006',{'ie-progress':10}));assert.equal(e.run("saveInitiativeEdit('I-006')"),true);assert.equal(e.run("initiatives.find(i=>i.id==='I-006').start"),'');assert.equal(e.run("initiatives.find(i=>i.id==='I-006').end"),'');
});
check('Reopening a completed initiative requires deliberate confirmation',()=>{
 const e=setup();e.run("initiatives[0].status='done';initiatives[0].progress=100");const before=e.json('initiatives[0]');e.form(initiativeForm(e,'I-001',{'ie-status':'on_track','ie-progress':75,'ie-reopen-confirm':{checked:false}}));assert.equal(e.run("saveInitiativeEdit('I-001')"),false);assert.deepEqual(e.json('initiatives[0]'),before);e.form(initiativeForm(e,'I-001',{'ie-status':'on_track','ie-progress':75,'ie-reopen-confirm':{checked:true}}));assert.equal(e.run("saveInitiativeEdit('I-001')"),true);assert.equal(e.run('initiatives[0].progress'),75);
});
check('Ten executors remain readable and unsafe text is escaped',()=>{
 const e=setup();e.run("goals[1].participants=DATASETS.standard.people.slice(0,10).map(p=>p.id);goals[1].title='<img src=x onerror=alert(1)>'");e.run("goalDetail('G-031')");assert.match(e.modal.body,/Исполнители · 10/);assert.doesNotMatch(e.modal.title,/<img/);assert.match(e.modal.title,/&lt;img/);e.run("goalEdit('G-031')");assert.match(e.modal.body,/value="&lt;img/);
});
const summary={checks:results.length,passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,scope:'Current entity editor modules in Node VM with minimal DOM/storage stubs; not browser QA',results};
console.log(JSON.stringify(summary,null,2));
if(summary.failed)process.exitCode=1;
