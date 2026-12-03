/* ClusterBoard v0.12: one saved goal, one owner, any number of executors.
 * Uses the existing data model and UX11.commit rollback. No demo migration. */
(function () {
  'use strict';
  const A = window.CB12.assignments = {};
  let draft = null;
  const uniq = values => [...new Set((values || []).filter(Boolean))];
  const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
  const signature = value => JSON.stringify(stable(value));
  const knownPeople = () => { const seen = new Set(); return data.people.filter(p => p && p.id && !seen.has(p.id) && seen.add(p.id)); };
  const findPerson = pid => data.people.find(p => p.id === pid);
  const goal = gid => data.goals.find(g => g.id === gid);
  const closed = g => ['done', 'cancelled', 'replaced', 'archived'].includes(g.status) || !!g.archived || !!g.replacedById || !!g.replacedBy;
  const controlId = pid => 'c12a-person-'+Array.from(String(pid)).map(c=>c.codePointAt(0).toString(16)).join('_');
  const expectedText = value => typeof value === 'string' ? value : value && typeof value === 'object' ? String(value.expected || value.description || '') : '';
  function makeDraft(g) {
    return { goalId:g.id, ownerId:g.ownerId || '', initialOwner:g.ownerId || '', selected:uniq(g.participants).filter(pid => pid !== g.ownerId), contributions:copy(g.contributions || {}), revision:signature(g), baseline:signature({ownerId:g.ownerId || '', selected:uniq(g.participants).filter(pid => pid !== g.ownerId).sort(), contributions:g.contributions || {}}), query:'', streamId:'all', teamId:'all', note:'', ownerConfirmed:false, emptyConfirmed:false, ownerSelectionWasParticipant:false, error:'' };
  }
  function getDraft() {
    if (draft && goal(draft.goalId)) return draft;
    const gs = typeof gFiltered === 'function' ? gFiltered() : data.goals;
    const g = gs.find(g => !closed(g)) || gs[0];
    draft = g ? makeDraft(g) : null;
    return draft;
  }
  A.dirty = function () {
    return !!draft && (signature({ownerId:draft.ownerId,selected:uniq(draft.selected).sort(),contributions:draft.contributions}) !== draft.baseline || !!draft.note.trim());
  };
  A.discard = function () { const g = draft && goal(draft.goalId); draft = g ? makeDraft(g) : null; };
  A.peek = () => draft;
  A.closed = closed;
  function allowDiscard(message) {
    if (!A.dirty() || UX11.bypass) return true;
    if (!confirm(message || 'Назначения не сохранены. Отменить изменения и перейти?')) return false;
    A.discard(); return true;
  }
  function roles(pid) { return uniq(Object.values(data.current.positions || {}).filter(p => p.personId === pid).map(p => p.role)).join(', '); }
  function membership(pid) { return typeof gPersonMembership === 'function' ? gPersonMembership(pid) : ''; }
  A.candidates = function (d = getDraft()) {
    if (!d) return [];
    const q = d.query.trim().toLocaleLowerCase('ru');
    return knownPeople().filter(p => (!q || [p.name,roles(p.id),membership(p.id)].join(' ').toLocaleLowerCase('ru').includes(q)) && ((d.teamId === 'all' && d.streamId === 'all') || c8PersonInTeam(p.id,d.teamId,d.streamId)));
  };
  function changes(d,g) {
    const before = new Set(uniq(g.participants)), after = new Set(uniq(d.selected).filter(pid => pid !== d.ownerId));
    return {added:[...after].filter(pid=>!before.has(pid)),removed:[...before].filter(pid=>!after.has(pid)),ownerChanged:(g.ownerId || '')!==d.ownerId};
  }
  function setError(message) { if (draft) draft.error=message; refresh(); const el=$('#c12a-error');if(el){el.focus({preventScroll:true});el.scrollIntoView({block:'nearest'});}return false; }
  A.validate = function (d) {
    for (const g of d.goals || []) {
      if (g.assignmentArchive !== undefined && (!Array.isArray(g.assignmentArchive) || g.assignmentArchive.some(x => !x || typeof x !== 'object' || typeof x.personId !== 'string'))) throw Error('Некорректная история снятых назначений цели.');
      if (g.assignmentVersion !== undefined && (!Number.isInteger(g.assignmentVersion) || g.assignmentVersion < 0)) throw Error('Некорректная версия назначений цели.');
    }
    return d;
  };
  A.save = function () {
    const d = getDraft(), g = d && goal(d.goalId);
    if (!g) return setError('Цель недоступна. Выберите другую цель.');
    if (closed(g)) return setError('Завершенную, отмененную или замененную цель можно только просматривать.');
    if (signature(g) !== d.revision) return setError('Цель уже изменилась. Нажмите «Обновить данные» и повторите выбор.');
    if (d.ownerId && !findPerson(d.ownerId)) return setError('Выберите ответственного из справочника сотрудников.');
    if (!d.ownerId && g.status !== 'draft') return setError('У действующей цели должен быть один ответственный. Снять владельца можно только у черновика.');
    const selected = uniq(d.selected).filter(pid => pid !== d.ownerId);
    if (selected.some(pid => !findPerson(pid))) return setError('В составе есть сотрудник, которого больше нет в справочнике. Уберите его из выбранных.');
    const delta = changes({...d,selected},g);
    if ((delta.removed.length || delta.ownerChanged) && !d.note.trim()) return setError('Укажите причину снятия исполнителей или смены ответственного.');
    if (d.note.trim().length > 2000) return setError('Комментарий не должен быть длиннее 2000 символов.');
    if (delta.ownerChanged && d.ownerId && !d.ownerConfirmed) return setError('Подтвердите, что новый владелец принял ответственность за общий результат.');
    if (!selected.length && !d.emptyConfirmed && (g.participants || []).length) return setError('Подтвердите сохранение цели без дополнительных исполнителей.');
    if (!A.dirty()) { toast('Назначения не изменились.'); return true; }
    const before = {ownerId:g.ownerId || null,participants:uniq(g.participants)}, after = {ownerId:d.ownerId || null,participants:selected}, at = new Date().toISOString();
    const oldContributions = copy(g.contributions || {}), nextContributions = copy(d.contributions);
    const ok = UX11.commit(() => {
      data.goalUndo = data.goalUndo || []; data.goalUndo.push(copy(data.goals)); if(data.goalUndo.length>20)data.goalUndo.shift();
      g.ownerId = after.ownerId; g.participants = selected; g.contributions = nextContributions;
      g.assignmentArchive = Array.isArray(g.assignmentArchive) ? g.assignmentArchive : [];
      for (const pid of delta.removed) g.assignmentArchive.push({personId:pid,role:'executor',at,reason:d.note.trim(),contribution:copy(oldContributions[pid]) || '',identityVerified:false});
      // Preserve the effective freshness of the last result update.
      if (!g.progressUpdatedAt && g.updatedAt) g.progressUpdatedAt=g.updatedAt;
      g.updatedAt=at; g.assignmentVersion=(g.assignmentVersion || 0)+1;
      data.goalEvents=data.goalEvents || [];
      const details=[delta.ownerChanged?'Ответственный: '+(after.ownerId?labelPerson(after.ownerId):'не назначен'):'',delta.added.length?'Добавлены исполнители: '+delta.added.map(labelPerson).join(', '):'',delta.removed.length?'Сняты исполнители: '+delta.removed.map(labelPerson).join(', '):'',d.note.trim()].filter(Boolean);
      data.goalEvents.unshift({id:id('evt'),goalId:g.id,at,actor:'Участник портала',identityVerified:false,recordedFor:after.ownerId,type:'goal_assignments',text:details.join(' · ') || 'Ожидаемый вклад исполнителей обновлён',before,after,added:delta.added,removed:delta.removed,ownerConfirmed:!!d.ownerConfirmed,from:g.progress,to:g.progress});
      data.goalEvents=data.goalEvents.slice(0,200);
    },'Назначения сохранены в этом браузере.');
    if (!ok) return setError('Не удалось сохранить назначения. Данные не применены, выбор сохранен в форме. Проверьте хранилище или конфликт вкладок.');
    const updated=goal(d.goalId), filters={query:d.query,streamId:d.streamId,teamId:d.teamId};
    draft=Object.assign(makeDraft(updated),filters);render();return true;
  };
  function option(value,label,current) {return `<option value="${esc(value)}" ${current===value?'selected':''}>${esc(label)}</option>`;}
  function personRow(p,d,readonly) {
    const owner=p.id===d.ownerId,selected=d.selected.includes(p.id);
    return `<label class="c12a-person ${selected?'is-selected':''}"><input id="${controlId(p.id)}" type="checkbox" data-cb12-person="${esc(p.id)}" aria-label="Назначить ${esc(p.name)}" ${selected?'checked':''} ${readonly||owner?'disabled':''}>${avatar(p.id,'sm')}<span><b>${esc(p.name)}</b><small>${esc(roles(p.id)||membership(p.id)||'Сотрудник кластера')}</small>${roles(p.id)?`<small>${esc(membership(p.id))}</small>`:''}</span>${owner?'<em>Владелец</em>':''}</label>`;
  }
  function selectedRow(pid,d,readonly) {
    const p=findPerson(pid),name=p?p.name:'Сотрудник отсутствует в справочнике';
    return `<div class="c12a-selected-person"><div class="c12a-selected-top">${p?avatar(pid,'sm'):ico('warning',18)}<span><b>${esc(name)}</b><small>${esc(p?membership(pid):pid)}</small></span>${!readonly?`<button type="button" class="c12a-remove" data-cb12="assign-remove" data-id="${esc(pid)}" aria-label="Убрать ${esc(name)} из исполнителей">${ico('close',16)}</button>`:''}</div><details class="c12a-contribution"><summary>${expectedText(d.contributions[pid])?'Ожидаемый вклад указан':'Добавить ожидаемый вклад'}</summary><label>Ожидаемый вклад · необязательно<input data-cb12-contribution="${esc(pid)}" aria-label="Ожидаемый вклад: ${esc(name)}" maxlength="400" value="${esc(expectedText(d.contributions[pid]))}" ${readonly?'readonly':''} placeholder="Какой результат поручен сотруднику"></label></details></div>`;
  }
  A.render = function () {
    const d=getDraft(),g=d&&goal(d.goalId),visible=typeof gFiltered==='function'?gFiltered():data.goals;
    if(!g)return `<section id="cb12-assignment" class="c12a"><div class="c12a-empty"><h2>Нет целей в выбранном срезе</h2><p>Измените квартал или фильтры сверху, либо создайте новую цель.</p><button class="btn primary" data-cb="new-goal">${ico('plus',16)} Добавить цель</button></div></section>`;
    const outside=!visible.some(x=>x.id===g.id),options=outside?[g,...visible]:visible,readonly=closed(g),delta=changes(d,g),candidates=A.candidates(d),count=uniq(d.selected).length,teams=data.current.teams.filter(t=>d.streamId==='all'||t.streamId===d.streamId),dirty=A.dirty();
    return `<section id="cb12-assignment" class="c12a" aria-label="Назначение цели сотрудникам"><header class="c12a-heading"><p>Одна цель, один владелец результата и несколько исполнителей.</p><button class="btn" data-cb12="assign-back">К списку целей</button></header>
      <div class="c12a-panel c12a-goal-panel"><div class="c12a-assignment-controls"><label class="c12a-field" for="c12a-goal">Цель<select id="c12a-goal" aria-label="Цель для назначения">${options.map(x=>option(x.id,x.title+(closed(x)?' · только просмотр':''),g.id)).join('')}</select></label><label class="c12a-field" for="c12a-owner">Владелец общего результата<select id="c12a-owner" ${readonly?'disabled':''}>${option('','Не назначен · только черновик',d.ownerId)}${knownPeople().map(p=>option(p.id,p.name,d.ownerId)).join('')}</select></label></div>${outside?'<div class="c12a-notice">Открытая цель находится вне текущего фильтра. Ее выбор сохранен; остальные варианты ограничены фильтрами сверху.</div>':'<p class="c12a-help">Цели ограничены фильтрами сверху. Исполнителей можно выбирать из всего кластера.</p>'}<div class="c12a-goal-summary"><div><span class="c12a-state">${esc(G_STATUSES[g.status]||g.status)}${g.isAdditional?' · ДОП':''}</span><h3>${esc(g.title)}</h3><p>${esc(g.criterion||'Критерий результата пока не указан.')}</p><small>${esc(qLabel(g.quarter))} · срок ${esc(g.dueDate||'не указан')}</small>${delta.ownerChanged&&g.ownerId?'<p class="c12a-owner-help">Прежний владелец остается исполнителем, пока вы явно не снимете назначение.</p>':''}</div><div class="c12a-progress"><span>Общий результат</span><strong>${g.progress}%</strong><small>Назначения его не меняют</small></div></div></div>
      ${readonly?'<div class="c12a-notice">Цель закрыта. Состав и история доступны только для просмотра.</div>':''}
      <div class="c12a-columns"><section class="c12a-panel"><div class="c12a-section-head"><h3>Добавить исполнителей</h3><small>Справочник кластера · ${knownPeople().length} человек</small></div><div class="c12a-filters"><label class="c12a-field" for="c12a-search">Поиск сотрудника<input id="c12a-search" type="search" value="${esc(d.query)}" placeholder="Имя, роль или команда"></label><div class="c12a-filter-pair"><label class="c12a-field" for="c12a-stream">Стрим<select id="c12a-stream">${option('all','Все стримы',d.streamId)}${data.current.streams.map(s=>option(s.id,s.name,d.streamId)).join('')}</select></label><label class="c12a-field" for="c12a-team">Команда<select id="c12a-team">${option('all','Все команды',d.teamId)}${teams.map(t=>option(t.id,t.name,d.teamId)).join('')}</select></label></div></div><div class="c12a-bulk"><span>Найдено ${candidates.length}</span>${!readonly?`<div><button class="btn small" data-cb12="assign-select-found">Выбрать найденных</button><button class="btn small" data-cb12="assign-clear-found">Снять найденных</button></div>`:''}</div><div class="c12a-candidates" role="group" aria-label="Кандидаты в исполнители">${candidates.map(p=>personRow(p,d,readonly)).join('')||'<div class="c12a-empty">Сотрудники не найдены. Измените поиск или фильтры.</div>'}</div></section>
      <section class="c12a-panel"><div class="c12a-section-head"><h3>Исполнители <span class="c12a-count">${count}</span></h3><small>Полный состав, включая скрытых поиском</small></div><div class="c12a-selected">${d.selected.map(pid=>selectedRow(pid,d,readonly)).join('')||'<div class="c12a-empty">Дополнительные исполнители не назначены. Владелец результата указан выше.</div>'}</div><p class="c12a-selected-help">Можно назначить 10 исполнителей и больше. Один человек учитывается один раз. Фильтры не снимают назначения.</p></section></div>
      ${!readonly?`<section class="c12a-panel c12a-save"><div class="c12a-save-summary"><strong id="c12a-save-state" role="status">${dirty?'Есть несохраненные назначения':'Назначения сохранены'}</strong><span>Добавляется: ${delta.added.length} · снимается: ${delta.removed.length}${delta.ownerChanged?' · меняется владелец':''}</span></div>${d.error?`<div id="c12a-error" class="c12a-error" role="alert" tabindex="-1">${esc(d.error)} <button class="btn small" data-cb12="assign-reload">Обновить данные</button></div>`:''}<label class="c12a-field" for="c12a-note">${delta.removed.length||delta.ownerChanged?'Причина изменения *':'Комментарий к назначению'}<textarea id="c12a-note" maxlength="2000" rows="2" placeholder="Причина изменения состава и договоренности">${esc(d.note)}</textarea></label>${delta.ownerChanged&&d.ownerId?`<label class="c12a-check"><input id="c12a-owner-confirm" type="checkbox" ${d.ownerConfirmed?'checked':''}>Новый владелец подтвердил ответственность за общий результат</label>`:''}${!count&&(g.participants||[]).length?`<label class="c12a-check"><input id="c12a-empty-confirm" type="checkbox" ${d.emptyConfirmed?'checked':''}>Сохранить без дополнительных исполнителей; владелец результата указан выше</label>`:''}<div class="c12a-save-actions"><p>Срок, статус и общий прогресс сохранятся. Снятые назначения останутся в истории.</p><div><button class="btn" data-cb12="assign-cancel">Отменить изменения</button><button id="c12a-save" class="btn primary" data-cb12="assign-save" ${!dirty?'disabled':''}>${ico('check',16)} Сохранить назначения</button></div></div></section>`:''}</section>`;
  };
  function syncStatus() {const save=$('#c12a-save'),label=$('#c12a-save-state');if(save)save.disabled=!A.dirty();if(label)label.textContent=A.dirty()?'Есть несохраненные назначения':'Назначения сохранены';if(UX11.status)UX11.status();}
  function refresh() {
    const host=$('#cb12-assignment');if(!host){render();return;}
    const focus=document.activeElement,focusId=focus&&focus.id,selection=focus&&focus.selectionStart;
    const list=host.querySelector('.c12a-candidates'),selected=host.querySelector('.c12a-selected'),listTop=list?list.scrollTop:0,selectedTop=selected?selected.scrollTop:0;
    host.outerHTML=A.render();const nextList=$('.c12a-candidates'),nextSelected=$('.c12a-selected');if(nextList)nextList.scrollTop=listTop;if(nextSelected)nextSelected.scrollTop=selectedTop;
    const next=focusId&&$('#'+focusId);if(next){next.focus({preventScroll:true});if(typeof selection==='number'&&typeof next.setSelectionRange==='function'&&['text','search'].includes(next.type))next.setSelectionRange(selection,selection);}
    syncStatus();
  }
  A.open = function (gid) {
    const g=goal(gid);if(!g){toast('Цель недоступна.');return false;}
    if (!UX11.bypass && UX11.dirty()) {UX11.ask(()=>{A.discard();A.open(gid);});return false;}
    if(draft&&draft.goalId!==gid&&!allowDiscard())return false;
    closeModal();if(typeof c9CloseDrawer==='function')c9CloseDrawer(true);
    if(!draft||draft.goalId!==gid)draft=makeDraft(g);
    ui.inspectorOpen=false;ui.goalSelected=gid;ui.goalQuarter=g.quarter;ui.view='goals';ui.goalTab='assign';v5.module='goals';v5.goalView='assign';render();
    const root=$('#cb12-assignment');if(root)root.scrollIntoView({block:'start'});return true;
  };
  A.action = function (action,pid) {
    if(!['assign-open','assign-back','assign-cancel','assign-reload','assign-save','assign-select-found','assign-clear-found','assign-remove'].includes(action))return false;
    if(action==='assign-open'){A.open(pid);return true;}
    const d=getDraft(),g=d&&goal(d.goalId);
    if(action==='assign-back'){if(allowDiscard()){A.discard();navigate5('goals','streams');}return true;}
    if(action==='assign-cancel'||action==='assign-reload'){if(allowDiscard(action==='assign-cancel'?'Отменить несохраненные назначения и вернуть сохраненный состав?':'Обновить данные и отменить несохраненные назначения?')){A.discard();refresh();}return true;}
    if(!g||closed(g))return true;
    if(action==='assign-save'){A.save();return true;}
    if(action==='assign-select-found')d.selected=uniq([...d.selected,...A.candidates(d).map(p=>p.id)]).filter(x=>x!==d.ownerId);
    else if(action==='assign-clear-found'){const found=new Set(A.candidates(d).map(p=>p.id));d.selected=d.selected.filter(x=>!found.has(x));}
    else if(action==='assign-remove')d.selected=d.selected.filter(x=>x!==pid);
    else return false;
    d.error='';refresh();return true;
  };
  A.change = function (e) {
    const el=e.target;if(!el||(!['c12a-goal','c12a-stream','c12a-team','c12a-owner','c12a-owner-confirm','c12a-empty-confirm'].includes(el.id)&&!(el.dataset&&el.dataset.cb12Person)))return false;
    const d=getDraft();if(!d)return false;
    if(el.id==='c12a-goal'){const target=el.value;if(!allowDiscard()){el.value=d.goalId;return true;}const g=goal(target);if(g){draft=makeDraft(g);ui.goalSelected=g.id;refresh();}return true;}
    if(el.id==='c12a-stream'){d.streamId=el.value;if(d.teamId!=='all'&&!data.current.teams.some(t=>t.id===d.teamId&&t.streamId===d.streamId))d.teamId='all';refresh();return true;}
    if(el.id==='c12a-team'){d.teamId=el.value;const t=data.current.teams.find(t=>t.id===d.teamId);if(t)d.streamId=t.streamId;refresh();return true;}
    const g=goal(d.goalId);if(!g||closed(g))return false;
    if(el.id==='c12a-owner'){
      const next=el.value,selected=new Set(d.selected);
      if(d.ownerId!==d.initialOwner&&d.ownerSelectionWasParticipant)selected.add(d.ownerId);
      if(d.initialOwner&&next!==d.initialOwner&&findPerson(d.initialOwner))selected.add(d.initialOwner);
      d.ownerSelectionWasParticipant=selected.has(next);if(next)selected.delete(next);d.selected=[...selected];d.ownerId=next;d.ownerConfirmed=false;d.error='';refresh();return true;
    }
    if(el.dataset&&el.dataset.cb12Person){const pid=el.dataset.cb12Person;if(pid!==d.ownerId&&findPerson(pid))d.selected=el.checked?uniq([...d.selected,pid]):d.selected.filter(x=>x!==pid);d.error='';refresh();return true;}
    if(el.id==='c12a-owner-confirm'){d.ownerConfirmed=el.checked;syncStatus();return true;}
    if(el.id==='c12a-empty-confirm'){d.emptyConfirmed=el.checked;syncStatus();return true;}
    return false;
  };
  A.input = function (e) {
    const el=e.target;if(!el||(!['c12a-search','c12a-note'].includes(el.id)&&!(el.dataset&&el.dataset.cb12Contribution)))return false;
    const d=getDraft();if(!d)return false;
    if(el.id==='c12a-search'){d.query=el.value.slice(0,200);refresh();return true;}
    const g=goal(d.goalId);if(!g||closed(g))return false;
    if(el.id==='c12a-note'){d.note=el.value;syncStatus();return true;}
    if(el.dataset&&el.dataset.cb12Contribution){const pid=el.dataset.cb12Contribution;if(!d.selected.includes(pid))return true;const old=d.contributions[pid];d.contributions[pid]=old&&typeof old==='object'?Object.assign({},old,{expected:el.value.slice(0,400)}):el.value.slice(0,400);syncStatus();return true;}
    return false;
  };
  renderGoalAssignment = function () { return A.render(); };
  c8OpenAssignments = function (gid) { return A.open(gid); };
  mobileAssign = function (gid) { return A.open(gid); };
})();
