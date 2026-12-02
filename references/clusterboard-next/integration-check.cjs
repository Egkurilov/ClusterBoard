#!/usr/bin/env node
'use strict';
// Integration checks execute all shipped modules and the actual action dispatcher.
// The DOM/storage below are minimal stubs; browser layout is verified separately.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=__dirname;
const modules=['app.js','shared-workspace.js','structure-depth.js','shared-actions.js','market-age.js','goal-assignments.js','entity-editors.js','reference-ui.js','bootstrap.js'];
const source=modules.map(name=>fs.readFileSync(path.join(root,name),'utf8')).join('\n');
const datasets=JSON.parse(fs.readFileSync(path.join(root,'datasets.json'),'utf8'));
const checks=[];
function environment(hash='#/market') {
  const nodes=new Map(),events={},windowEvents={},storage=new Map(),prompts=[];
  let doc,answer=false;
  function node(id='') { return {id:id.replace(/^#/,''),innerHTML:'',textContent:'',value:'',checked:false,style:{},dataset:{},inOverlay:false,selectionStart:0,selectionEnd:0,offsetParent:{},classList:{add(){},remove(){}},focus(){doc.activeElement=this;},setSelectionRange(){},querySelectorAll(){return[]},closest(selector){if(selector==='#overlay')return this.inOverlay?get('#overlay'):null;if(selector==='.field')return this;return null;},getAttribute(name){return this[name]??null;}}; }
  function get(selector){if(selector==='#overlay [role="dialog"]'&&!get('#overlay').innerHTML)return null;if(!nodes.has(selector))nodes.set(selector,node(selector));return nodes.get(selector);}
  doc={body:node('body'),activeElement:null,querySelector:get,getElementById:id=>get('#'+id),addEventListener:(type,fn)=>events[type]=fn};
  const location={hash};
  const c=vm.createContext({console,DATASETS:JSON.parse(JSON.stringify(datasets)),document:doc,location,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},history:{replaceState(_a,_b,url){location.hash=String(url).slice(String(url).indexOf('#'));}},window:{addEventListener:(type,fn)=>windowEvents[type]=fn,scrollTo(){}},setTimeout:()=>0,clearTimeout(){},confirm(message){prompts.push(message);return answer;}});
  vm.runInContext(source,c,{filename:'reference-v3-combined.js'});
  const run=code=>vm.runInContext(code,c),json=code=>JSON.parse(run('JSON.stringify('+code+')'));
  return {c,run,json,events,windowEvents,nodes,prompts,location,html:()=>get('#app').innerHTML,modal:()=>get('#overlay').innerHTML,confirm:value=>{answer=value;},set(values){for(const [id,value] of Object.entries(values)){const n=get('#'+id);n.inOverlay=true;if(typeof value==='boolean')n.checked=value;else n.value=String(value);}},change(id,value,details={}){const target=get('#'+id);Object.assign(target,details);if(typeof value==='boolean')target.checked=value;else target.value=String(value);events.change({target});},input(id,value){const target=get('#'+id);target.value=String(value);events.input({target});},clock(stamp){run('marketReferenceNowISO=()=>'+JSON.stringify(stamp));},act(action,id){run('act('+JSON.stringify(action)+','+JSON.stringify(id)+')');},hash(to){location.hash='#/'+to;windowEvents.hashchange();},error:()=>get('#form-error').textContent};
}
function check(name,fn){try{const evidence=fn();checks.push({name,pass:true,evidence});}catch(error){checks.push({name,pass:false,error:error.stack.split('\n').slice(0,4).join('\n')});}}
check('Actual publish → claim → approved return → reassign preserves creation and resets waiting',()=>{
  const e=environment();const created='2026-12-03T09:00:00+03:00',assigned='2026-12-04T09:00:00+03:00',returned='2026-12-05T09:00:00+03:00',reassigned='2026-12-06T09:00:00+03:00';
  e.clock(created);e.act('task-new');
  e.set({'task-title':'Integration cycle task','task-context':'Contract stability','task-result':'A verified artifact','task-criteria':'One verifiable outcome\nIndependent review','task-approach':'Existing contracts','task-sponsor':'p001','task-acceptor':'p011','task-stream':'efs','task-weekly':'2','task-weeks':'2','task-start':'2026-12-07','task-end':'2026-12-18','task-priority':'Обычный','task-goal':'','task-initiative':''});
  e.act('task-publish');let t=e.json('market.at(-1)'),id=t.id;
  assert.equal(t.createdAt,created);assert.equal(t.openSince,created);assert.equal(t.status,'open');
  e.clock(assigned);e.act('task-claim',id);e.set({'claim-person':'p004','claim-check':true});e.act('claim-confirm',id);
  t=e.json(`market.find(t=>t.id===${JSON.stringify(id)})`);assert.equal(t.assignee,'p004');assert.equal(t.openSince,null);assert.equal(t.assignedAt,assigned);assert.equal(e.run("actorReserved('p004')"),2);
  e.act('task-return',id);e.set({'return-reason':'Capacity moved to an incident; artifact saved'});e.act('task-return-confirm',id);
  const request=e.json('state.requests.at(-1)');assert.equal(request.type,'task_return');assert.equal(e.run(`market.find(t=>t.id===${JSON.stringify(id)}).assignee`),'p004');
  e.clock(returned);e.act('request-detail',request.id);e.set({'request-reviewer':'p001','request-note':'Continue from saved artifact; remaining review assigned next'});e.act('request-approve',request.id);
  t=e.json(`market.find(t=>t.id===${JSON.stringify(id)})`);assert.equal(t.status,'open');assert.equal(t.assignee,null);assert.equal(t.createdAt,created);assert.equal(t.returnedAt,returned);assert.equal(t.openSince,returned);assert.equal(t.returnHistory.length,1);assert.equal(t.returnHistory[0].at,returned);assert.equal(t.returnHistory[0].from,'p004');assert.equal(e.run("actorReserved('p004')"),0);
  e.clock(reassigned);assert.equal(e.run(`marketAgeInfo(market.find(t=>t.id===${JSON.stringify(id)})).days`),1);e.act('task-claim',id);e.set({'claim-person':'p005','claim-check':true});e.act('claim-confirm',id);
  t=e.json(`market.find(t=>t.id===${JSON.stringify(id)})`);assert.equal(t.assignee,'p005');assert.equal(t.createdAt,created);assert.equal(t.openSince,null);assert.equal(t.returnedAt,returned);assert.equal(e.run(`marketAgeInfo(market.find(t=>t.id===${JSON.stringify(id)})).available`),false);
  return {task:id,createdAt:t.createdAt,lastReturnedAt:t.returnedAt,currentAssignee:t.assignee,events:t.availabilityHistory.map(h=>h.type)};
});
check('Cross-stream approval closes waiting only after both business confirmations',()=>{
  const e=environment();e.act('task-claim','B-014');e.set({'claim-person':'p004','claim-check':true,'claim-reason':'Dedicated four-hour weekly window'});e.act('claim-confirm','B-014');const r=e.json('state.requests.at(-1)');assert.equal(r.type,'market');
  const before=e.json("market.find(t=>t.id==='B-014')");e.act('request-detail',r.id);e.set({'request-reviewer':'p001','request-note':'Window confirmed'});e.act('request-approve',r.id);assert.equal(e.run("market.find(t=>t.id==='B-014').status"),'open');assert.equal(e.run("market.find(t=>t.id==='B-014').openSince"),before.openSince);
  e.act('request-detail',r.id);e.set({'request-reviewer':'p051','request-note':'Task owner accepts'});e.act('request-approve',r.id);const after=e.json("market.find(t=>t.id==='B-014')");assert.equal(after.status,'in_progress');assert.equal(after.openSince,null);assert.equal(after.createdAt,before.createdAt);assert.equal(after.assignedAt,e.run('marketReferenceNowISO()'));
  return {firstConfirmation:'still open',secondConfirmation:'assigned',creationPreserved:true};
});
check('Ten executors are saved through checkbox handlers and action dispatcher without changing progress',()=>{
  const e=environment('#/goals'),before=e.json("goals.find(g=>g.id==='G-027')");e.act('goal-assignments-open','G-027');e.windowEvents.hashchange();
  const ids=e.json("DATASETS.standard.people.slice(0,10).map(p=>p.id)");
  ids.forEach(id=>e.change('ga-person-'+id,true,{dataset:{gaPerson:id},inOverlay:false}));e.act('ga-save');
  const g=e.json("goals.find(g=>g.id==='G-027')");assert.equal(g.participants.length,10);assert.equal(new Set(g.participants).size,10);assert.equal(g.progress,before.progress);assert.equal(g.status,before.status);assert.equal(g.owner,before.owner);assert.match(e.html(),/id="ga-selected-count">10</);assert.match(e.run('goalsPage()'),/10 исполнителей/);assert.equal(e.run('hasDirtyAssignments()'),false);
  return {goal:g.id,executors:g.participants.length,owner:g.owner,commonProgress:g.progress,historyEvents:g.assignmentHistory.length};
});
check('Goal editor saves owner and progress through the actual dispatcher and preserves executors',()=>{
  const e=environment('#/goals'),g=e.json("goals.find(g=>g.id==='G-031')"),beforeIds=[...g.participants];e.act('goal-edit',g.id);assert.match(e.modal(),/Редактирование цели/);
  e.set({'ge-title':g.title,'ge-owner':'p012','ge-stream':g.stream,'ge-status':'on_track','ge-progress':'67','ge-criterion':g.criterion,'ge-due':g.due,'ge-note':'Reviewed integration outcome','ge-next':'Finish validation','ge-reason':'Responsibility transferred to delivery owner'});e.act('goal-edit-save',g.id);
  const after=e.json("goals.find(g=>g.id==='G-031')");assert.equal(after.owner,'p012');assert.equal(after.progress,67);assert.deepEqual(after.participants,beforeIds);assert.equal(after.participants.length,10);assert.equal(e.json('state.history.at(-1)').type,'goal.edited');assert.equal(e.modal(),'');assert.match(e.run('goalsPage()'),/67%/);
  return {owner:after.owner,progress:after.progress,executors:after.participants.length};
});
check('Initiative editor changes IT owner, progress and period and updates registry/Gantt',()=>{
  const e=environment('#/initiatives'),i=e.json("initiatives.find(i=>i.id==='I-001')");e.act('initiative-edit',i.id);assert.match(e.modal(),/Редактирование инициативы/);
  e.set({'ie-title':i.title,'ie-owner':'p011','ie-customer':i.customer,'ie-stream':i.stream,'ie-priority':'P1','ie-status':'on_track','ie-progress':'81','ie-note':'Release criteria checked','ie-description':i.description,'ie-systems':'ЕФС, Profile API, ЕФС','ie-start':i.start,'ie-end':'2026-12-28','ie-next':'Acceptance review','ie-next-date':'2026-12-10','ie-reason':'New accountable owner and agreed delivery window'});e.act('initiative-edit-save',i.id);
  const after=e.json("initiatives.find(i=>i.id==='I-001')");assert.equal(after.owner,'p011');assert.equal(after.progress,81);assert.equal(after.end,'2026-12-28');assert.equal(after.systems.length,2);assert.equal(e.json('state.history.at(-1)').type,'initiative.edited');assert.match(e.run('initiativesPage()'),/81%/);e.act('initiative-view','gantt');assert.match(e.html(),/81%/);assert.equal(e.modal(),'');
  return {owner:after.owner,progress:after.progress,end:after.end,systems:after.systems};
});
check('Assignment navigation guard preserves unsaved selections when cancelled, then discards on confirmation',()=>{
  const e=environment('#/goals');e.act('goal-assignments-open','G-027');e.windowEvents.hashchange();e.change('ga-person-p010',true,{dataset:{gaPerson:'p010'},inOverlay:false});assert.equal(e.run('hasDirtyAssignments()'),true);
  const before=e.json('state.goalAssignments.selected');e.confirm(false);e.act('navigate','market');assert.equal(e.location.hash,'#/assignments');assert.deepEqual(e.json('state.goalAssignments.selected'),before);
  e.hash('initiatives');assert.equal(e.location.hash,'#/assignments');assert.deepEqual(e.json('state.goalAssignments.selected'),before);
  e.confirm(true);e.act('navigate','market');e.windowEvents.hashchange();assert.equal(e.location.hash,'#/market');assert.equal(e.run('hasDirtyAssignments()'),false);assert.equal(e.run("goals.find(g=>g.id==='G-027').participants.includes('p010')"),false);
  return {cancelledNavigation:'kept draft and route',confirmedNavigation:'discarded draft',prompts:e.prompts.length};
});
check('Editor change events mark dirty and protect closing/navigation until user decides',()=>{
  const e=environment('#/goals');e.act('goal-edit','G-027');e.change('ge-owner','p011',{inOverlay:true});assert.equal(e.run('modalDirty'),true);e.confirm(false);e.act('close-modal');assert.notEqual(e.modal(),'');e.act('navigate','market');assert.equal(e.location.hash,'#/goals');assert.notEqual(e.modal(),'');
  e.confirm(true);e.act('navigate','market');assert.equal(e.location.hash,'#/market');assert.equal(e.modal(),'');assert.equal(e.run("goals.find(g=>g.id==='G-027').owner"),'p004');
  return {cancelledClose:'kept form',cancelledNavigation:'kept route',confirmedNavigation:'discarded unsaved editor'};
});
const report={scope:'All 9 shipped modules, real act/change/input/hashchange handlers in Node VM with minimal DOM/storage stubs. Not browser QA.',date:'2026-12-03',summary:{checks:checks.length,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length},checks};
fs.writeFileSync(path.join(root,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));process.exitCode=report.summary.failed?1:0;
