let referencePreviousRoute='';
function referenceCanLeave(target) {
  if(referencePreviousRoute==='assignments'&&target!=='assignments'&&!guardGoalAssignmentsLeave())return false;
  if($('#overlay').innerHTML&&!closeModal())return false;
  return true;
}
function referenceNavigate(target) {
  if(!referenceCanLeave(target))return false;
  location.hash='#/'+target;
  return true;
}
function act(a,id){
  if(a==='close-modal'){closeModal();return;}
  if(handleGoalAssignmentAction(a,id))return;
  if(handleEntityEditorAction(a,id))return;
  if(a==='navigate'){referenceNavigate(id);return;}
  if(handleStructureAction(a,id))return;
  if(handleSharedAction(a,id))return;
  if(a==='toggle-filters'){state.expandedFilters=!state.expandedFilters;render();return;}
  if(a==='reset-filters'){state.scope={streamId:'all',teamId:'all',personId:'all'};state.structureDepth='cluster';state.search='';state.onlyAttention=false;persistPreferences();render();return;}
  if(a==='goal-tab'){state.goalTab=id;persistPreferences();render();return;}
  if(a==='market-tab'){state.marketTab=id;persistPreferences();render();return;}
  if(a==='initiative-view'){state.initiativeView=id;persistPreferences();render();return;}
  if(a==='person-detail'){personDetail(id);return;}
  if(a==='person-goals'){closeModal(true);state.scope={streamId:'all',teamId:'all',personId:id};state.goalTab='active';location.hash='#/goals';persistPreferences();render();return;}
  if(a==='initiative-detail'){initiativeDetail(id);return;}
  if(a==='initiative-save'){if(!required(['i-note']))return;const i=initiatives.find(x=>x.id===id),start=$('#i-start').value,end=$('#i-end').value,pr=Number($('#i-progress').value);if(start&&end&&start>end)return error('Дата начала не может быть позже окончания.');if((i.start&&i.start!==start||i.end&&i.end!==end)&&!$('#i-date-reason').value.trim())return error('Укажите причину изменения ранее заданного периода.');if(!Number.isFinite(pr)||pr<0||pr>100)return error('Прогресс должен быть от 0 до 100.');Object.assign(i,{status:$('#i-status').value,progress:$('#i-status').value==='done'?100:pr,note:$('#i-note').value,next:$('#i-next').value,nextDate:$('#i-nextdate').value,dateChangeReason:$('#i-date-reason').value,start,end,updated:'3 дек'});state.history.push({type:'initiative.update',id,identityVerified:false,note:i.note});closeModal(true);render();toast('Инициатива обновлена.');return;}
  if(a==='budget'){const pid=id||selectedPersonId(),budget=pid?personBudget(pid):null;showModal('Бюджет участия на бирже',pid?`<h3>${esc(person(pid).name)}</h3><div class="detail-grid section-gap"><div><span class="label">Согласовано на период</span><strong>${budget===null?'Не подтверждено':budget+' ч/нед'}</strong></div><div><span class="label">Период</span><strong>7–25 декабря 2026</strong></div><div><span class="label">Зарезервировано</span><strong>${actorReserved(pid)} ч/нед</strong></div><div><span class="label">Осталось</span><strong>${budget===null?'Не определено':Math.max(0,budget-actorReserved(pid))+' ч/нед'}</strong></div></div><p class="mini muted">Бюджет выделяется внутри рабочего времени сотрудника. Организационные доли FTE считаются отдельно.</p>`:'<p>Выберите сотрудника в фильтре, чтобы увидеть его бюджет участия.</p>',btn('Закрыть','close-modal'));return;}
  if(a==='presentation'){presentation();return;}
  if(a==='notifications'){const risk=scopedGoals().filter(g=>['risk','blocked'].includes(g.status)),review=visibleMarket('review');showModal('Обновления по выбранной области',`<p class="mini muted">${esc(scopeLabel())}</p>${risk.map(g=>`<div class="detail-section"><h3>${esc(g.title)}</h3><p>${esc(person(g.owner).name)} · ${statusNames[g.status]}</p>${btn('Открыть цель','goal-detail',g.id,'link')}</div>`).join('')}${review.map(t=>`<div class="detail-section"><h3>${esc(t.title)}</h3><p>На приемке · ${esc(person(t.acceptor).name)}</p>${btn('Открыть задачу','task-detail',t.id,'link')}</div>`).join('')}${risk.length+review.length?'':'<p class="section-gap">По выбранным фильтрам ожидающих обновлений нет.</p>'}`,btn('Закрыть','close-modal'));return;}
  if(a==='future'){showModal('План изменений структуры',`<div class="callout">${icon('layers')}<p>Опубликованный состав и план изменений хранятся отдельно. В плане видны переводы, доли назначения и дата вступления изменений в силу.</p></div><p class="mini muted section-gap">Редактор оргизменений в этом концепте не реализован. Три уровня просмотра относятся к текущей структуре.</p>`,btn('Закрыть','close-modal'));return;}
}
document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="#/"]');
  if(link){const target=link.getAttribute('href').replace('#/','').split('/')[0];if(target!==route()&&!referenceCanLeave(target)){e.preventDefault();return;}}
  const el=e.target.closest('[data-action]');
  if(el){e.preventDefault();act(el.dataset.action,el.dataset.id);}
});
document.addEventListener('change',e=>{
  if(e.target.closest('#overlay'))modalDirty=true;
  if(handleGoalAssignmentChange(e))return;
  if(handleMarketAgeChange(e))return;
  if(handleSharedChange(e))return;
  if(handleStructureChange(e))return;
  if(e.target.id==='scope-stream'){scopeChanged('stream',e.target.value);return;}
  if(e.target.id==='scope-team'){scopeChanged('team',e.target.value);return;}
  if(e.target.id==='scope-person'){scopeChanged('person',e.target.value);return;}
  if(e.target.id==='goal-attention'){state.onlyAttention=e.target.checked;persistPreferences();render();}
});
document.addEventListener('input',e=>{
  if(handleGoalAssignmentInput(e))return;
  if(e.target.closest('#overlay'))modalDirty=true;
  e.target.closest('.field')?.classList.remove('invalid');
  if(e.target.id==='g-progress'&&$('#progress-value'))$('#progress-value').textContent=e.target.value+'%';
  if(e.target.id==='structure-search'){const pos=e.target.selectionStart;state.search=e.target.value;persistPreferences();render();$('#structure-search').focus();$('#structure-search').setSelectionRange(pos,pos);}
});
document.addEventListener('keydown',e=>{
  const dialog=$('#overlay [role="dialog"]');if(!dialog)return;
  if(e.key==='Escape'){e.preventDefault();closeModal();}
  if(e.key==='Tab'){const nodes=[...dialog.querySelectorAll('button:not(:disabled),a,input,select,textarea,summary,[tabindex="0"]')].filter(el=>el.offsetParent!==null);if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
});
window.addEventListener('hashchange',()=>{
  const target=route();
  if(!referenceCanLeave(target)){history.replaceState(null,'','#/'+referencePreviousRoute);return;}
  referencePreviousRoute=target;reconcileScope();persistPreferences();render();window.scrollTo(0,0);
});
window.addEventListener('beforeunload',e=>{if(modalDirty||hasDirtyAssignments()){e.preventDefault();e.returnValue='';}});
initializeMarketDates();
initializeGoalAssignments();
initEntityEditingDemo();
restorePreferences();
if(!location.hash||location.hash==='#/work')history.replaceState(null,'','#/'+(location.hash==='#/work'?'goals':state.lastRoute||'structure'));
referencePreviousRoute=route();
reconcileScope();persistPreferences();render();
