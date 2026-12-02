#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const base=__dirname, datasets=JSON.parse(fs.readFileSync(path.join(base,'datasets.json'),'utf8'));
const sources=['app.js','shared-workspace.js','shared-actions.js','goal-assignments.js'].map(name=>fs.readFileSync(path.join(base,name),'utf8')).join('\n');
const checks=[];
function env(){
  const elements=new Map();
  const node=()=>({innerHTML:'',value:'',textContent:'',style:{},focus(){},classList:{add(){},remove(){}},querySelectorAll(){return[]}});
  const e={DATASETS:JSON.parse(JSON.stringify(datasets)),console,location:{hash:'#/assignments'},window:{scrollTo(){}},document:{body:node(),activeElement:null,querySelector(q){if(!elements.has(q))elements.set(q,node());return elements.get(q)},getElementById(){return null}},confirm:()=>true,setTimeout:()=>0,clearTimeout(){}};
  vm.createContext(e);vm.runInContext(sources,e);
  vm.runInContext('render=function(){}; closeModal=function(){return true}; toast=function(){}; persistPreferences=function(){}; initializeGoalAssignments();',e);
  e.run=code=>vm.runInContext(code,e);e.json=code=>JSON.parse(e.run('JSON.stringify('+code+')'));
  return e;
}
function test(name,run){try{run();checks.push({name,pass:true});console.log('PASS '+name);}catch(error){checks.push({name,pass:false,error:error.message});console.error('FAIL '+name+': '+error.message);}}
test('Demonstration goal has ten unique executors, owner and common progress preserved',()=>{
  const e=env(),g=e.json("goals.find(g=>g.id==='G-031')");assert.equal(g.participants.length,10);assert.equal(new Set(g.participants).size,10);assert(g.participants.includes('p004'));assert(g.participants.includes('p002'));assert.equal(g.contributions.p004.updated,'25 ноя');assert.equal(g.owner,'p011');assert.equal(g.progress,40);assert.equal(g.status,'risk');
});
test('Bulk selection is not capped at ten and never duplicates employee IDs',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); handleGoalAssignmentAction('ga-select-visible'); handleGoalAssignmentAction('ga-select-visible')");
  const d=e.json('state.goalAssignments');assert.equal(d.selected.length,140);assert.equal(new Set(d.selected).size,140);assert.equal(e.run("goalAssignmentCommit(state.goalAssignments).ok"),true);assert.equal(e.run("goals.find(g=>g.id==='G-031').progress"),40);
});
test('Filtering and clearing visible candidates preserves selected people outside filter',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); state.goalAssignments.selected.push('p051'); state.goalAssignments.streamId='efs'; state.goalAssignments.teamId='t01'; handleGoalAssignmentAction('ga-clear-visible');");
  assert.deepEqual(e.json('state.goalAssignments.selected'),['p051']);e.run("state.goalAssignments.query='Анна Орлова'; handleGoalAssignmentAction('ga-select-visible')");assert.deepEqual(e.json('state.goalAssignments.selected'),['p051','p004']);
});
test('A person with multiple assignments appears once and can be found through the second team',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); DATASETS.standard.positions.push({id:'extra',personId:'p004',teamId:'t02',load:20}); state.goalAssignments.teamId='t02'; state.goalAssignments.streamId='efs'; state.goalAssignments.query='Анна Орлова'");
  assert.deepEqual(e.json('visibleGoalAssignmentCandidates().map(p=>p.id)'),['p004']);
});
test('Removal is atomic, requires a reason, and retains contribution evidence and archive',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); goals.find(g=>g.id==='G-031').contributions.p004.note='Contract evidence'; state.goalAssignments.selected=state.goalAssignments.selected.filter(id=>id!=='p004')");
  assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),false);assert.equal(e.run("goals.find(g=>g.id==='G-031').participants.includes('p004')"),true);
  e.run("state.goalAssignments.note='Передать контрактные тесты Марии'; goalAssignmentCommit(state.goalAssignments)");const g=e.json("goals.find(g=>g.id==='G-031')");assert.equal(g.participants.includes('p004'),false);assert.equal(g.contributions.p004.note,'Contract evidence');assert.equal(g.contributions.p004.workExpected,false);assert.equal(g.assignmentArchive[0].contribution.note,'Contract evidence');assert.equal(g.progress,40);assert.equal(g.status,'risk');assert.equal(g.due,'2026-12-18');
});
test('Retained declined contribution is not silently reactivated',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); goals.find(g=>g.id==='G-031').contributions.p004.workExpected=false; state.goalAssignments.selected.push('p051'); goalAssignmentCommit(state.goalAssignments)");assert.equal(e.run("goals.find(g=>g.id==='G-031').contributions.p004.workExpected"),false);
});
test('Owner change needs reason and acceptance; one owner is independent of ten executors',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); state.goalAssignments.ownerId='p021'");assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),false);e.run("state.goalAssignments.note='Передача общей ответственности'");assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),false);e.run('state.goalAssignments.ownerConfirmed=true');assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),true);const g=e.json("goals.find(g=>g.id==='G-031')");assert.equal(g.owner,'p021');assert.equal(g.participants.length,10);assert.equal(g.progress,40);assert.equal(g.assignmentHistory[0].identityVerified,false);
});
test('Empty participant list requires explicit confirmation while owner remains',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); state.goalAssignments.selected=[]; state.goalAssignments.note='Владелец завершает самостоятельно'");assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),false);e.run('state.goalAssignments.emptyConfirmed=true');assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),true);assert.equal(e.run("goals.find(g=>g.id==='G-031').owner"),'p011');
});
test('Terminal goals and stale assignment drafts reject writes',()=>{
  const e=env();e.run("openGoalAssignments('G-019'); state.goalAssignments.selected.push('p051')");assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),false);e.run("state.goalAssignments=null;openGoalAssignments('G-031');goals.find(g=>g.id==='G-031').owner='p021';state.goalAssignments.selected.push('p051')");assert.equal(e.run('goalAssignmentCommit(state.goalAssignments).ok'),false);assert.equal(e.run("goals.find(g=>g.id==='G-031').participants.includes('p051')"),false);
});
test('Unsaved navigation can be cancelled; confirmed discard restores current assignments',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); state.goalAssignments.selected.push('p051')");assert.equal(e.run('hasDirtyAssignments()'),true);e.confirm=()=>false;assert.equal(e.run('guardGoalAssignmentsLeave()'),false);assert.equal(e.run("state.goalAssignments.selected.includes('p051')"),true);e.confirm=()=>true;assert.equal(e.run('guardGoalAssignmentsLeave()'),true);assert.equal(e.run('hasDirtyAssignments()'),false);
});
test('Current goal remains visible outside global scope and source helper uses no hidden actor',()=>{
  const e=env();e.run("openGoalAssignments('G-031'); state.scope={streamId:'tips',teamId:'all',personId:'all'}");const page=e.run('renderGoalAssignmentsPage()');assert(page.includes('Вне текущего фильтра'));assert(page.includes('ga-selected-count">10'));assert(page.includes('G-031'));assert(!/Моя работа|Роль в демонстрации|role-select/.test(page));
});
const result={scope:'Goal assignments module with actual seed data in Node VM; not browser QA',checks:checks.length,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length,results:checks};
console.log(JSON.stringify(result,null,2));
process.exitCode=result.failed?1:0;
