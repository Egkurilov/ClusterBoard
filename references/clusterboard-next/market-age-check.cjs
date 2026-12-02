#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=__dirname,checks=[];
const context=vm.createContext({console,Date,market:[],state:{marketTab:'open',marketSort:'waiting'},esc:x=>String(x??''),icon:()=>'',plural:(n,one,few,many)=>n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many,person:id=>({id,name:id}),badge:(t,c)=>`<span class="${c||''}">${t}</span>`});
vm.runInContext(fs.readFileSync(path.join(root,'market-age.js'),'utf8'),context);
function run(name,fn){try{fn();checks.push({name,pass:true});}catch(e){checks.push({name,pass:false,error:e.message});}}
const now='2026-12-03T09:00:00+03:00';
run('New publication has creation timestamp and less than one day waiting',()=>{
  const t={id:'B-new',status:'open',assignee:null};context.marketTaskPublished(t,now);
  assert.equal(t.createdAt,now);assert.equal(t.openSince,now);assert.equal(context.marketAgeInfo(t,now).days,0);assert.match(context.marketAgeCard(t),/Без исполнителя менее дня/);
});
run('Old open task uses continuous open period, not title or status update date',()=>{
  const t={status:'open',assignee:null,createdAt:'2026-11-18T09:00:00+03:00',openSince:'2026-11-25T09:00:00+03:00',updated:'2 дек'};
  assert.equal(context.marketAgeInfo(t,now).days,8);assert.match(context.marketAgeCard(t),/Без исполнителя 8 дней/);
});
run('Return/reassignment/second return preserves creation and resets waiting period only',()=>{
  const t={id:'B-cycle',status:'open',assignee:null};context.marketTaskPublished(t,'2026-11-18T09:00:00+03:00');
  t.assignee='p055';t.status='in_progress';context.marketTaskAssigned(t,'2026-11-20T09:00:00+03:00');
  assert.equal(t.openSince,null);assert.equal(context.marketAgeInfo(t,now).available,false);assert.doesNotMatch(context.marketAgeCard(t),/Без исполнителя/);
  t.returnHistory=[{from:'p055',reason:'Changed plan'}];t.assignee=null;t.status='open';context.marketTaskReturned(t,'2026-11-30T09:00:00+03:00','p055');
  assert.equal(context.marketAgeInfo(t,now).days,3);assert.equal(t.returnHistory.length,1);assert.equal(t.returnHistory[0].at,t.returnedAt);
  t.assignee='p056';t.status='in_progress';context.marketTaskAssigned(t,'2026-12-01T09:00:00+03:00');
  assert.equal(t.returnedAt,'2026-11-30T09:00:00+03:00');assert.equal(context.marketAgeInfo(t,now).available,false);
  t.assignee=null;t.status='open';context.marketTaskReturned(t,'2026-12-02T09:00:00+03:00','p056');
  assert.equal(context.marketAgeInfo(t,now).days,1);assert.equal(t.createdAt,'2026-11-18T09:00:00+03:00');assert.equal(t.returnHistory.length,2);
});
run('Missing, malformed, future and inconsistent dates never become fabricated ages',()=>{
  const t={status:'open',assignee:null,createdAt:null,openSince:null};
  assert.equal(context.marketAgeInfo(t,now).days,null);assert.match(context.marketAgeDetails(t),/Дата не указана/);assert.match(context.marketAgeCard(t),/срок неизвестен/);
  for(const stamp of ['bad','2026-02-31T09:00:00+03:00','2026-12-05T09:00:00+03:00'])assert.equal(context.marketDayCount(stamp,now),null);
  const wrong={...t,createdAt:'2026-12-02T09:00:00+03:00',openSince:'2026-11-30T09:00:00+03:00'};
  assert.equal(context.marketAgeInfo(wrong,now).days,null);assert.equal(context.marketAgeInfo(wrong,now).inconsistent,true);
});
run('Assigned and completed tasks do not display a running waiting counter',()=>{
  for(const status of ['in_progress','review','done']){
    const t={status,assignee:'p004',createdAt:'2026-11-18T09:00:00+03:00',openSince:'2026-11-18T09:00:00+03:00'};
    assert.equal(context.marketAgeInfo(t,now).available,false);assert.doesNotMatch(context.marketAgeCard(t),/Без исполнителя/);
  }
});
run('Sorting uses current waiting periods; unknown ages stay behind known open dates',()=>{
  const tasks=[{id:'fresh',status:'open',createdAt:now,openSince:now},{id:'missing',status:'open'},{id:'returned',status:'open',createdAt:'2026-11-01T09:00:00+03:00',openSince:'2026-12-02T09:00:00+03:00'},{id:'old',status:'open',createdAt:'2026-11-20T09:00:00+03:00',openSince:'2026-11-20T09:00:00+03:00'},{id:'assigned',status:'in_progress',assignee:'p004',createdAt:'2026-10-01T09:00:00+03:00'}];
  assert.equal(context.sortedMarketTasks(tasks,'waiting',now).map(t=>t.id).join(','),'old,returned,fresh,missing,assigned');
  assert.equal(context.sortedMarketTasks(tasks,'newest',now)[0].id,'fresh');
});
run('Seed initialization is idempotent and leaves supplied missing dates untouched',()=>{
  context.market=[{id:'B-012',status:'open'},{id:'B-014',status:'open'},{id:'B-016',status:'open',createdAt:null,openSince:null},{id:'unknown',status:'open'}];
  context.initializeMarketDates();context.initializeMarketDates();
  assert.equal(context.marketAgeInfo(context.market[0],now).days,8);assert.equal(context.marketAgeInfo(context.market[1],now).days,3);assert.equal(context.market[1].returnHistory.length,1);
  assert.equal(context.market[2].createdAt,null);assert.equal(context.market[3].createdAt,undefined);
});
const result={scope:'Date helpers and lifecycle hooks in Node VM, not browser testing',clock:now,checks,summary:{checks:checks.length,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length}};
console.log(JSON.stringify(result,null,2));if(result.summary.failed)process.exitCode=1;
