/* Goal → people mapping. The chosen employee is context, not an authenticated user. */
function initializeGoalAssignments() {
  if (state.goalAssignmentsInitialized) return;
  state.goalAssignmentsInitialized = true;
  const demo = goals.find(g => g.id === 'G-031');
  if (demo) {
    demo.participants = [...new Set([...(demo.participants || []), ...DATASETS.standard.people.filter(p => p.id !== demo.owner).map(p => p.id)])].slice(0, 10);
    demo.contributions = demo.contributions || {};
    demo.participants.forEach(id => {
      if (!demo.contributions[id]) demo.contributions[id] = {status:'in_progress',workExpected:true,updated:'3 дек'};
    });
  }
  state.goalAssignments = null;
}
function goalAssignmentClock() { return typeof referenceNowISO === 'function' ? referenceNowISO() : '2026-12-03T09:00:00+03:00'; }
function goalAssignmentPeople() {
  const seen = new Set();
  return DATASETS.standard.people.filter(p => { if (!p || !p.id || seen.has(p.id)) return false; seen.add(p.id); return true; });
}
function goalAssignmentPerson(id) { return goalAssignmentPeople().find(p => p.id === id) || {id,name:'Сотрудник недоступен',role:''}; }
function goalAssignmentSignature(g) { return JSON.stringify({owner:g.owner || '',participants:[...new Set(g.participants || [])].sort()}); }
function createGoalAssignmentDraft(g) {
  return {goalId:g.id,ownerId:g.owner || '',selected:[...new Set(g.participants || [])],baseline:goalAssignmentSignature(g),query:'',streamId:'all',teamId:'all',note:'',ownerConfirmed:false,emptyConfirmed:false,error:''};
}
function getGoalAssignmentDraft() {
  const current = state.goalAssignments;
  if (current && goals.some(g => g.id === current.goalId)) return current;
  const visible = typeof scopedGoals === 'function' ? scopedGoals() : goals;
  const g = visible.find(g => !terminalGoal(g)) || visible[0] || goals.find(g => !terminalGoal(g)) || goals[0];
  if (!g) return null;
  return state.goalAssignments = createGoalAssignmentDraft(g);
}
function hasDirtyAssignments() {
  const d = state.goalAssignments;
  return !!d && (JSON.stringify({owner:d.ownerId || '',participants:[...new Set(d.selected)].sort()}) !== d.baseline || !!d.note.trim());
}
function resetGoalAssignmentDraft() {
  const d = state.goalAssignments, g = goals.find(g => g.id === d?.goalId);
  state.goalAssignments = g ? createGoalAssignmentDraft(g) : null;
}
function guardGoalAssignmentsLeave(message = 'Назначения не сохранены. Уйти и отменить изменения?') {
  if (!hasDirtyAssignments()) return true;
  if (!confirm(message)) return false;
  resetGoalAssignmentDraft();
  return true;
}
function openGoalAssignments(goalId) {
  const current = state.goalAssignments;
  if (current && current.goalId !== goalId && !guardGoalAssignmentsLeave()) return false;
  if (typeof closeModal === 'function' && closeModal() === false) return false;
  const goal = goals.find(g => g.id === goalId);
  if (goal && (!current || current.goalId !== goalId)) state.goalAssignments = createGoalAssignmentDraft(goal);
  getGoalAssignmentDraft();
  if (location.hash !== '#/assignments') location.hash = '#/assignments';
  if (typeof persistPreferences === 'function') persistPreferences();
  render();
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  return true;
}
function goalAssignmentCandidateTeams(personId) {
  const d = DATASETS.standard;
  const teamIds = new Set(d.positions.filter(x => x.personId === personId).map(x => x.teamId));
  const p = goalAssignmentPerson(personId);
  if (p.homeTeamId) teamIds.add(p.homeTeamId);
  return d.teams.filter(t => teamIds.has(t.id));
}
function visibleGoalAssignmentCandidates(d = getGoalAssignmentDraft()) {
  if (!d) return [];
  const q = d.query.trim().toLocaleLowerCase('ru');
  return goalAssignmentPeople().filter(p => {
    const teams = goalAssignmentCandidateTeams(p.id);
    if (d.teamId !== 'all' && !teams.some(t => t.id === d.teamId)) return false;
    if (d.streamId !== 'all' && !teams.some(t => t.streamId === d.streamId) && p.homeStreamId !== d.streamId) return false;
    return !q || `${p.name} ${p.role} ${teams.map(t => t.name).join(' ')}`.toLocaleLowerCase('ru').includes(q);
  });
}
function goalAssignmentChangeSet(d, g) {
  const before = new Set(g.participants || []), after = new Set(d.selected);
  return {added:[...after].filter(id => !before.has(id)),removed:[...before].filter(id => !after.has(id)),ownerChanged:d.ownerId !== g.owner};
}
function goalAssignmentCommit(d) {
  const g = goals.find(g => g.id === d?.goalId);
  if (!g) return {ok:false,error:'Цель недоступна. Выберите другую цель.'};
  if (terminalGoal(g)) return {ok:false,error:'Завершенную, отмененную или замененную цель можно только просматривать.'};
  if (goalAssignmentSignature(g) !== d.baseline) return {ok:false,error:'Состав цели уже изменился. Нажмите «Обновить данные» и повторите выбор.'};
  const known = new Set(goalAssignmentPeople().map(p => p.id));
  if (!known.has(d.ownerId)) return {ok:false,error:'Выберите владельца общего результата из справочника.'};
  const selected = [...new Set(d.selected)];
  if (selected.some(id => !known.has(id))) return {ok:false,error:'В составе есть недоступный сотрудник. Уберите его из выбранных и сохраните снова.'};
  const changes = goalAssignmentChangeSet({...d,selected},g);
  if ((changes.removed.length || changes.ownerChanged) && !d.note.trim()) return {ok:false,error:'Укажите причину снятия исполнителей или смены владельца результата.'};
  if (changes.ownerChanged && !d.ownerConfirmed) return {ok:false,error:'Подтвердите, что новый владелец принял ответственность за общий результат.'};
  if (!selected.length && !d.emptyConfirmed) return {ok:false,error:'Подтвердите сохранение цели без дополнительных исполнителей.'};
  if (!changes.added.length && !changes.removed.length && !changes.ownerChanged) return {ok:false,error:'Состав и владелец не изменились.'};
  const now = goalAssignmentClock();
  const contributions = {...(g.contributions || {})};
  const archive = [...(g.assignmentArchive || [])];
  changes.removed.forEach(id => {
    const old = contributions[id] || {};
    archive.push({personId:id,removedAt:now,reason:d.note.trim(),contribution:{...old}});
    contributions[id] = {...old,workExpected:false,coveragePending:false,assignmentActive:false,removedAt:now,removalReason:d.note.trim()};
  });
  changes.added.forEach(id => {
    const old = contributions[id];
    contributions[id] = old ? {...old,workExpected:true,coveragePending:false,assignmentActive:true,reassignedAt:now} : {status:'in_progress',workExpected:true,assignmentActive:true,assignedAt:now,updated:'3 дек'};
  });
  const event = {type:'goal.assignments.changed',id:g.id,at:now,recordedFor:d.ownerId,identityVerified:false,previousOwner:g.owner,owner:d.ownerId,added:changes.added,removed:changes.removed,reason:d.note.trim(),participants:[...selected]};
  // All validation precedes this one commit. Common progress/status/due are untouched.
  Object.assign(g,{owner:d.ownerId,participants:selected,contributions,assignmentArchive:archive,assignmentHistory:[...(g.assignmentHistory || []),event],assignmentsUpdatedAt:now,version:(Number(g.version)||0)+1});
  state.history.push(event);
  return {ok:true,changes,event};
}
function goalAssignmentPeopleOptions(selected) {
  return '<option value="">Выберите владельца</option>' + goalAssignmentPeople().map(p => `<option value="${esc(p.id)}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
}
function goalAssignmentPreviewName(p) {
  const teams = goalAssignmentCandidateTeams(p.id);
  return `${esc(p.role)}${teams.length ? ' · ' + esc(teams.map(t => t.name).join(', ')) : ''}`;
}
function renderGoalAssignmentsPage() {
  const d = getGoalAssignmentDraft();
  if (!d) return `${pageHead('Назначение целей','У одной цели может быть несколько исполнителей.')}<section class="panel"><div class="empty"><h3>Пока нет целей</h3><p>Создайте цель, затем назначьте исполнителей.</p>${btn('Добавить цель','goal-new','','primary')}</div></section>`;
  const g = goals.find(g => g.id === d.goalId), readonly = terminalGoal(g), selected = new Set(d.selected), candidates = visibleGoalAssignmentCandidates(d), changes = goalAssignmentChangeSet(d,g), dirty = hasDirtyAssignments();
  const visibleGoals = typeof scopedGoals === 'function' ? scopedGoals() : goals;
  const choices = visibleGoals.some(x => x.id === g.id) ? visibleGoals : [g,...visibleGoals];
  const teams = DATASETS.standard.teams.filter(t => d.streamId === 'all' || t.streamId === d.streamId);
  const picked = d.selected.map(goalAssignmentPerson);
  const errorBlock = d.error ? `<div class="ga-error" role="alert">${icon('alert')}<span>${esc(d.error)}</span>${d.error.includes('уже изменился') ? btn('Обновить данные','ga-reload','','small') : ''}</div>` : '';
  return `${pageHead('Назначение целей','Выберите цель, отметьте исполнителей и сохраните общий состав.',btn('К списку целей','ga-back','','','list'))}
    <div class="ga-top panel"><label class="field" for="ga-goal">Цель<select id="ga-goal" aria-label="Цель для назначения">${choices.map(x => `<option value="${esc(x.id)}" ${x.id === g.id ? 'selected' : ''}>${esc(x.id + ' · ' + x.title)}${terminalGoal(x) ? ' · только просмотр' : ''}</option>`).join('')}</select></label>
      <p class="ga-filter-explainer">Область просмотра сверху ограничивает список целей. Исполнителей можно выбирать из всего кластера; их поиск и фильтры находятся ниже.</p><div class="ga-goal-summary"><div><div class="summary-line">${badge(g.id,'blue')}${statusPill(g.status)}<span class="mini muted">До ${dateLabel(g.due)}</span>${!visibleGoals.some(x => x.id === g.id) ? badge('Вне текущего фильтра') : ''}</div><h2>${esc(g.title)}</h2><p>${esc(g.criterion || 'Критерий результата пока не указан.')}</p></div><div class="ga-common-progress"><span>Общий результат</span><strong>${g.progress}%</strong><small>Назначения его не меняют</small></div></div>
      <div class="ga-owner"><label class="field" for="ga-owner">Владелец общего результата<select id="ga-owner" aria-label="Владелец общего результата" ${readonly?'disabled':''}>${goalAssignmentPeopleOptions(d.ownerId)}</select></label><p>Один владелец отвечает за результат цели. Исполнителей можно назначить несколько, в том числе из разных команд.</p></div>
    </div>
    ${readonly ? `<div class="callout ga-readonly">${icon('history')}<p>Цель завершена, отменена или заменена. Назначения и история доступны для просмотра.</p></div>` : ''}
    ${errorBlock}
    <div class="ga-layout">
      <section class="panel ga-candidates"><div class="panel-heading"><div><h2>Добавить исполнителей</h2><p class="mini muted">Поиск по всему кластеру · ${goalAssignmentPeople().length} человек</p></div></div>
        <div class="ga-search-fields"><label class="field ga-search" for="ga-search">Поиск сотрудника<input id="ga-search" type="search" value="${esc(d.query)}" placeholder="Имя, роль или команда" autocomplete="off" ${readonly?'disabled':''}></label><label class="field" for="ga-stream">Стрим<select id="ga-stream" ${readonly?'disabled':''}><option value="all">Все стримы</option>${DATASETS.standard.streams.map(s=>`<option value="${esc(s.id)}" ${s.id===d.streamId?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><label class="field" for="ga-team">Команда<select id="ga-team" ${readonly?'disabled':''}><option value="all">Все команды</option>${teams.map(t=>`<option value="${esc(t.id)}" ${t.id===d.teamId?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label></div>
        <div class="ga-list-tools"><span>Найдено ${candidates.length}</span><div><button class="btn small" data-action="ga-select-visible" ${readonly||!candidates.length?'disabled':''}>Выбрать найденных</button><button class="btn small" data-action="ga-clear-visible" ${readonly||!candidates.some(p=>selected.has(p.id))?'disabled':''}>Снять найденных</button></div></div>
        <div class="ga-people-list" role="group" aria-label="Кандидаты в исполнители">${candidates.map(p=>`<label class="ga-person ${selected.has(p.id)?'selected':''}" for="ga-person-${esc(p.id)}"><input type="checkbox" id="ga-person-${esc(p.id)}" data-ga-person="${esc(p.id)}" aria-label="Назначить ${esc(p.name)}" ${selected.has(p.id)?'checked':''} ${readonly?'disabled':''}>${avatar(p.name)}<span><strong>${esc(p.name)}</strong><small>${goalAssignmentPreviewName(p)}</small></span>${p.id===d.ownerId?badge('Владелец','blue'):''}</label>`).join('') || '<div class="empty"><h3>Сотрудники не найдены</h3><p>Измените поиск или фильтр команды. Выбранные исполнители сохранены справа.</p></div>'}</div>
      </section>
      <section class="panel ga-selected"><div class="panel-heading"><div><h2>Исполнители <span class="ga-count" id="ga-selected-count">${selected.size}</span></h2><p class="mini muted">Полный состав, включая скрытых фильтром</p></div></div><div class="ga-selected-list">${picked.map(p=>`<div class="ga-picked">${avatar(p.name)}<div><strong>${esc(p.name)}</strong><small>${goalAssignmentPreviewName(p)}</small>${g.contributions?.[p.id]?.workExpected===false && (g.participants||[]).includes(p.id)?'<span class="ga-declined">Отказ от вклада зафиксирован</span>':''}</div>${readonly?'':`<button class="iconbtn" data-action="ga-remove" data-id="${esc(p.id)}" aria-label="Убрать ${esc(p.name)} из исполнителей">${icon('close')}</button>`}</div>`).join('') || '<div class="ga-empty-selection">Исполнители еще не выбраны. Отметьте людей в списке слева.</div>'}</div><div class="ga-selected-note">Можно назначить 10 исполнителей и больше. Один сотрудник учитывается один раз; его прежние обновления сохраняются.</div></section>
    </div>
    ${!readonly ? `<section class="ga-save-panel panel"><div class="ga-change-summary"><strong>${dirty?'Есть несохраненные назначения':'Назначения сохранены'}</strong><span>Добавляется: ${changes.added.length} · снимается: ${changes.removed.length}${changes.ownerChanged?' · меняется владелец':''}</span></div><label class="field" for="ga-note">${changes.removed.length||changes.ownerChanged?'Причина изменения *':'Комментарий к назначению'}<textarea id="ga-note" rows="2" placeholder="Зачем меняется состав и что передать новым участникам">${esc(d.note)}</textarea></label>${changes.ownerChanged?'<label class="check-label" for="ga-owner-confirm"><input id="ga-owner-confirm" type="checkbox" '+(d.ownerConfirmed?'checked':'')+'>Новый владелец подтвердил ответственность за общий результат</label>':''}${!selected.size?'<label class="check-label" for="ga-empty-confirm"><input id="ga-empty-confirm" type="checkbox" '+(d.emptyConfirmed?'checked':'')+'>Сохранить без исполнителей; владелец результата остается назначен</label>':''}<div class="ga-save-actions"><p>Прогресс и статус цели сохранятся. Снятые назначения остаются в истории.</p><div>${btn('Отменить изменения','ga-cancel','','') }<button class="btn primary" data-action="ga-save" ${!dirty?'disabled':''}>Сохранить назначения</button></div></div></section>` : ''}
    ${g.assignmentHistory?.length?`<details class="ga-history panel"><summary>История назначений · ${g.assignmentHistory.length}</summary>${g.assignmentHistory.slice().reverse().map(e=>`<div><strong>${esc(e.at.slice(0,10))} · ${esc(goalAssignmentPerson(e.owner).name)}</strong><p>Добавлены: ${e.added.map(id=>esc(goalAssignmentPerson(id).name)).join(', ')||'—'}. Сняты: ${e.removed.map(id=>esc(goalAssignmentPerson(id).name)).join(', ')||'—'}.</p>${e.reason?`<p>${esc(e.reason)}</p>`:''}</div>`).join('')}</details>`:''}`;
}
function goalAssignmentsRenderFocus() {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  const id = active?.id, start = active?.selectionStart, end = active?.selectionEnd;
  render();
  if (id) {
    const next = document.getElementById?.(id);
    next?.focus?.({preventScroll:true});
    if (typeof start === 'number' && typeof next?.setSelectionRange === 'function') next.setSelectionRange(start,end);
  }
}
function handleGoalAssignmentAction(action,id) {
  if (action === 'goal-assignments' || action === 'goal-assignments-open') { openGoalAssignments(id); return true; }
  if (!action || !action.startsWith('ga-')) return false;
  const d = getGoalAssignmentDraft(), g = goals.find(g => g.id === d?.goalId);
  if (action === 'ga-back') { if (guardGoalAssignmentsLeave()) location.hash='#/goals'; return true; }
  if (!d || !g) return true;
  if (action === 'ga-reload') { if (guardGoalAssignmentsLeave()) { resetGoalAssignmentDraft(); render(); } return true; }
  if (action === 'ga-cancel') { if (guardGoalAssignmentsLeave('Отменить несохраненные назначения и вернуть сохраненный состав?')) { resetGoalAssignmentDraft(); render(); } return true; }
  if (terminalGoal(g)) return true;
  d.error='';
  if (action === 'ga-remove') d.selected=d.selected.filter(pid=>pid!==id);
  if (action === 'ga-select-visible') d.selected=[...new Set([...d.selected,...visibleGoalAssignmentCandidates(d).map(p=>p.id)])];
  if (action === 'ga-clear-visible') { const ids=new Set(visibleGoalAssignmentCandidates(d).map(p=>p.id));d.selected=d.selected.filter(pid=>!ids.has(pid)); }
  if (action === 'ga-save') {
    const result=goalAssignmentCommit(d);
    if (!result.ok) d.error=result.error;
    else {
      const keep={query:d.query,streamId:d.streamId,teamId:d.teamId};
      state.goalAssignments=Object.assign(createGoalAssignmentDraft(g),keep);
      toast(`Назначения сохранены: ${g.participants.length} исполнителей.`);
    }
  }
  goalAssignmentsRenderFocus();
  return true;
}
function handleGoalAssignmentChange(e) {
  const el=e.target;
  if (!el?.id?.startsWith('ga-') && !el?.dataset?.gaPerson) return false;
  const d=getGoalAssignmentDraft(), g=goals.find(g=>g.id===d?.goalId);
  if (!d || !g) return true;
  if (el.id==='ga-goal') {
    const next=goals.find(g=>g.id===el.value);
    if (!next || next.id===d.goalId) return true;
    if (!guardGoalAssignmentsLeave()) { el.value=d.goalId;return true; }
    state.goalAssignments=createGoalAssignmentDraft(next);render();return true;
  }
  if (terminalGoal(g)) return true;
  d.error='';
  if (el.id==='ga-owner') { d.ownerId=el.value;d.ownerConfirmed=false; }
  if (el.id==='ga-stream') { d.streamId=el.value;d.teamId='all'; }
  if (el.id==='ga-team') { d.teamId=el.value;if(el.value!=='all')d.streamId=DATASETS.standard.teams.find(t=>t.id===el.value)?.streamId||'all'; }
  if (el.id==='ga-owner-confirm') d.ownerConfirmed=el.checked;
  if (el.id==='ga-empty-confirm') d.emptyConfirmed=el.checked;
  if (el.dataset?.gaPerson) { const id=el.dataset.gaPerson;d.selected=el.checked?[...new Set([...d.selected,id])]:d.selected.filter(pid=>pid!==id);d.emptyConfirmed=false; }
  goalAssignmentsRenderFocus();return true;
}
function handleGoalAssignmentInput(e) {
  const el=e.target;
  if (!['ga-search','ga-note'].includes(el?.id)) return false;
  const d=getGoalAssignmentDraft(), g=goals.find(g=>g.id===d?.goalId);
  if (!d || !g || terminalGoal(g)) return true;
  if (el.id==='ga-search') d.query=el.value;
  if (el.id==='ga-note') d.note=el.value;
  d.error='';goalAssignmentsRenderFocus();return true;
}
