/* Explicit editors for the shared reference. Business owners are not login identities. */
function editorNowISO() {
  return typeof marketReferenceNowISO === 'function' ? marketReferenceNowISO() : '2026-12-03T06:00:00.000Z';
}
function editorDateLabel(value) {
  return new Date(value).toLocaleDateString('ru-RU', {day:'numeric', month:'short', timeZone:'Europe/Moscow'}).replace('.', '');
}
function editorPerson(id) { return DATASETS.standard.people.find(p => p.id === id); }
function editorStream(id) { return DATASETS.standard.streams.find(s => s.id === id); }
function editorDateValid(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T12:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
}
function editorRead(id) { return String($('#'+id)?.value ?? '').trim(); }
function editorStatusOptions(current, allowDraft=true) {
  const values = allowDraft ? ['draft','on_track','risk','blocked','done'] : ['on_track','risk','blocked','done'];
  return values.map(value => `<option value="${value}" ${value === current ? 'selected' : ''}>${value === 'done' ? 'Завершена' : statusNames[value]}</option>`).join('');
}
function editorField(id,label,control,hint='') {
  return `<div class="field"><label for="${esc(id)}">${esc(label)}</label>${control}${hint?`<small>${esc(hint)}</small>`:''}</div>`;
}
function editorError(message,id) {
  const node = id ? $('#'+id) : null;
  node?.closest?.('.field')?.classList?.add('invalid');
  error(message);
  node?.focus?.();
  return false;
}
function editorSnapshot(row,fields) {
  return Object.fromEntries(fields.map(key => [key, Array.isArray(row[key]) ? [...row[key]] : row[key] ?? null]));
}
function editorRecord(type,row,before,after,reason) {
  state.history.push({type,id:row.id,recordedFor:row.owner,identityVerified:false,at:editorNowISO(),before,after,reason});
}
function editorHistory(id) {
  const rows = state.history.filter(h => h.id === id && h.before && h.after).slice(-3).reverse();
  if (!rows.length) return '';
  return `<details class="editor-history"><summary>Последние изменения · ${rows.length}</summary>${rows.map(h => {
    const changed = [];
    if (h.before.owner !== h.after.owner) changed.push(`Ответственный: ${editorPerson(h.before.owner)?.name || 'не указан'} → ${editorPerson(h.after.owner)?.name || 'не указан'}`);
    if (h.before.progress !== h.after.progress) changed.push(`Прогресс: ${h.before.progress ?? 0}% → ${h.after.progress ?? 0}%`);
    if (h.before.due !== h.after.due) changed.push(`Срок: ${dateLabel(h.before.due)} → ${dateLabel(h.after.due)}`);
    if (h.before.start !== h.after.start || h.before.end !== h.after.end) changed.push('Изменен период реализации');
    return `<div class="history-item"><strong>${esc(changed.join(' · ') || 'Обновлены реквизиты')}</strong><p>${esc(h.reason || h.after.note || 'Изменения сохранены.')}</p><small>${h.at?esc(editorDateLabel(h.at)):''} · бизнесответственный: ${esc(editorPerson(h.recordedFor)?.name || 'не указан')}</small></div>`;
  }).join('')}</details>`;
}
function initEntityEditingDemo() {
  const descriptions = {
    'I-001':'Снизить ошибки в клиентском пути и проверить восстановление сессии без потери пользовательских действий.',
    'I-002':'Сократить время подключения торговой точки к чаевым, сохранив обязательные проверки и понятный маршрут поддержки.',
    'I-003':'Подготовить Web SDK и Mobile SDK к новой версии API с подтвержденной обратной совместимостью.',
    'I-004':'Привести события и интеграционные изменения к единым контрактам, понятным владельцам и проверкам в CI.',
    'I-005':'Собрать актуальный каталог сервисов, владельцев и контактов эксплуатации с планом дальнейшего обновления.',
    'I-006':'Уточнить необходимые продуктовые события и показатели подключения перед планированием реализации.'
  };
  initiatives.forEach(i => { if (!i.description && descriptions[i.id]) i.description=descriptions[i.id]; });
}

function goalDetail(id) {
  const g=goals.find(x=>x.id===id); if(!g)return;
  const editable=!terminalGoal(g), participants=Array.isArray(g.participants)?g.participants:[];
  const memberRows=participants.map(pid=>{
    const c=sharedContribution(g,pid),label=c.coveragePending?'Нужна передача':c.workExpected===false?'Отказ сообщен':({on_track:'В работе',in_progress:'В работе',blocked:'Нужна помощь',done:'Вклад готов'}[c.status]||'Назначен');
    return `<div class="person-row">${avatar(person(pid).name)}<div><strong>${esc(person(pid).name)}</strong><small>${c.workExpected===false?'Новый вклад не ожидается':'Исполнитель общего результата'}</small>${c.note?`<p class="mini muted">${esc(c.note)}</p>`:''}${c.nextStep?`<p class="mini muted">Далее: ${esc(c.nextStep)}</p>`:''}</div>${badge(label,c.coveragePending||c.status==='blocked'?'amber':'')}</div>`;
  }).join('');
  const actions=editable?`<div class="editor-actions" aria-label="Действия с целью">${btn('Обновить прогресс','goal-update',g.id,'primary','chart')}${btn('Редактировать цель','goal-edit',g.id)}${btn('Назначить исполнителей','goal-assignments-open',g.id,'','people')}</div>`:'';
  showModal(esc(g.title),`<div class="summary-line">${statusPill(g.status)}${originPill(g)}<span class="mini muted">До ${dateLabel(g.due)}</span></div>${actions}<div class="detail-grid"><div><span class="label">Ответственный за общий результат</span><strong>${esc(person(g.owner).name)}</strong></div><div><span class="label">Общий прогресс</span>${progress(g.progress)}</div></div><div class="detail-section"><h3>Критерий результата</h3><p>${esc(g.criterion||'Критерий пока не указан.')}</p></div>${g.replaces?`<div class="callout">${icon('link')}<p><b>Замена ${esc(g.replaces)}.</b> ${esc(g.replacementReason||'Уточнено исходное обязательство.')} Исходная цель и ее история сохранены.</p></div>`:''}${g.status==='replaced'?`<div class="callout"><p>Цель заменена на <b>${esc(g.replacement||'связанную цель')}</b>. Прогресс ${g.progress}% сохранен.</p></div>`:''}<div class="detail-section"><div class="editor-section-heading"><h3>Исполнители · ${participants.length}</h3>${editable?btn('Изменить состав','goal-assignments-open',g.id,'small'):''}</div><p class="mini muted editor-hint">Общий результат один. Вклад каждого исполнителя обновляется отдельно.</p><details class="editor-participants" ${participants.length<=4?'open':''}><summary>Показать ${participants.length} ${plural(participants.length,'исполнителя','исполнителей','исполнителей')}</summary>${memberRows||'<p class="mini muted">Исполнители пока не назначены.</p>'}</details></div>${Object.values(g.contributions||{}).some(c=>c.coveragePending)?'<div class="callout amber"><p>Для части результата нужна передача. Владелец решает, кто продолжит работу; общая цель продолжает действовать.</p></div>':''}<div class="detail-section"><h3>Последнее обновление</h3><p>${esc(g.note||'Обновление пока не добавлено.')}</p>${g.nextStep?`<p>Следующий шаг: ${esc(g.nextStep)}</p>`:''}<p class="mini muted">${esc(g.updated||'Дата не указана')}</p></div>${editorHistory(id)}${editable?`<details class="editor-history"><summary>Отказ, отмена или замена цели</summary><p class="mini muted editor-hint">Отказ одного исполнителя не отменяет общее обязательство.</p><div class="editor-actions compact">${btn('Отказ / отмена','goal-decline',g.id,'small')}${btn('Предложить замену','goal-replace',g.id,'small')}</div></details>`:'<div class="callout"><p>Завершенная, отмененная или замененная цель доступна для просмотра. Исходная история сохранена.</p></div>'}`,`<span class="fine">${esc(g.id)} · IV квартал 2026</span>${btn('Закрыть','close-modal')}`,{drawer:true,label:badge(g.id,'blue')});
}

function goalEdit(id) {
  const g=goals.find(x=>x.id===id); if(!g)return;
  if(terminalGoal(g)){goalDetail(id);toast('Эта цель доступна только для просмотра.');return;}
  showModal('Редактирование цели',`<div class="editor-context"><span>${badge(g.id,'blue')}${originPill(g)}</span><p>Общий результат и ответственный. Состав исполнителей меняется на экране назначения.</p></div><div id="form-error" class="error" role="alert"></div><form class="entity-editor" id="goal-edit-form" onsubmit="return false">${editorField('ge-title','Формулировка цели *',`<input id="ge-title" maxlength="250" value="${esc(g.title)}">`)}<div class="form-grid">${editorField('ge-owner','Ответственный за общий результат *',`<select id="ge-owner">${sharedPeopleOptions(g.owner)}</select>`)}${editorField('ge-stream','Стрим *',`<select id="ge-stream">${sharedStreamOptions(g.stream)}</select>`)}</div><div class="form-grid">${editorField('ge-status','Состояние',`<select id="ge-status">${editorStatusOptions(g.status)}</select>`)}${editorField('ge-progress','Общий прогресс, % *',`<input id="ge-progress" type="number" min="0" max="100" step="1" value="${g.progress}">`,'Завершенная цель сохраняется с прогрессом 100%.')}</div>${editorField('ge-criterion','Проверяемый результат *',`<textarea id="ge-criterion">${esc(g.criterion||'')}</textarea>`)}${editorField('ge-due','Срок *',`<input id="ge-due" type="date" value="${esc(g.due||'')}">`)}${editorField('ge-note','Текущее состояние / подтверждение результата *',`<textarea id="ge-note">${esc(g.note||'')}</textarea>`)}${editorField('ge-next','Следующий шаг',`<input id="ge-next" value="${esc(g.nextStep||'')}" maxlength="400">`)}${editorField('ge-reason','Причина смены ответственного, стрима или срока',`<textarea id="ge-reason" placeholder="Что изменилось и кому передана ответственность"></textarea>`,'Обязательно, если меняется ответственный, стрим или срок.')}<div class="editor-assignment-summary"><span>${icon('people')} Исполнителей: <b>${g.participants.length}</b></span><small>Процент отражает общий результат, а не среднее по исполнителям.</small></div></form>`,`<span class="fine">${esc(g.id)} · изменения попадут в историю</span><div class="editor-footer-actions">${btn('Отмена','close-modal')}${btn('Сохранить изменения','goal-edit-save',id,'primary')}</div>`,{drawer:true});
}

function saveGoalEdit(id) {
  const g=goals.find(x=>x.id===id);
  if(!g||terminalGoal(g))return editorError('Цель завершена, отменена или заменена. Обновите карточку.');
  const patch={title:editorRead('ge-title'),owner:editorRead('ge-owner'),stream:editorRead('ge-stream'),status:editorRead('ge-status'),progress:Number(editorRead('ge-progress')),criterion:editorRead('ge-criterion'),due:editorRead('ge-due'),note:editorRead('ge-note'),nextStep:editorRead('ge-next')},reason=editorRead('ge-reason');
  if(!patch.title||patch.title.length>250)return editorError('Укажите формулировку цели до 250 символов.','ge-title');
  if(!editorPerson(patch.owner))return editorError('Выберите ответственного из справочника сотрудников.','ge-owner');
  if(!editorStream(patch.stream))return editorError('Выберите действующий стрим.','ge-stream');
  if(!['draft','on_track','risk','blocked','done'].includes(patch.status))return editorError('Выберите допустимое состояние цели.','ge-status');
  if(!editorRead('ge-progress')||!Number.isInteger(patch.progress)||patch.progress<0||patch.progress>100)return editorError('Прогресс должен быть целым числом от 0 до 100.','ge-progress');
  if(!patch.criterion)return editorError('Укажите проверяемый результат.','ge-criterion');
  if(!editorDateValid(patch.due))return editorError('Укажите корректный срок.','ge-due');
  if(!patch.note)return editorError('Опишите текущее состояние или подтверждение результата.','ge-note');
  if((patch.owner!==g.owner||patch.due!==g.due||patch.stream!==g.stream)&&!reason)return editorError('Укажите причину смены ответственного, стрима или срока.','ge-reason');
  if(patch.status==='done')patch.progress=100;
  const fields=Object.keys(patch),before=editorSnapshot(g,fields);
  Object.assign(g,patch,{version:(Number(g.version)||0)+1,updated:editorDateLabel(editorNowISO())});
  editorRecord('goal.edited',g,before,editorSnapshot(g,fields),reason);
  closeModal(true);render();
  const hidden=typeof visibleGoals==='function'&&!visibleGoals().some(row=>row.id===id);
  toast(hidden?'Цель сохранена. Она больше не входит в текущий фильтр или вкладку.':'Цель сохранена: прогресс и ответственный обновлены.');
  return true;
}

function initiativeDetail(id) {
  const i=initiatives.find(x=>x.id===id); if(!i)return;
  showModal(esc(i.title),`<div class="summary-line">${badge(i.priority,'blue')}${statusPill(i.status)}<span class="mini muted">${esc(i.id)}</span></div><div class="editor-actions">${btn('Редактировать инициативу','initiative-edit',id,'primary')}</div><div class="detail-grid"><div><span class="label">Ответственный от ИТ</span><strong>${esc(person(i.owner).name)}</strong></div><div><span class="label">Заказчик</span><strong>${esc(i.customer||'Не указан')}</strong></div><div><span class="label">Общий прогресс</span>${progress(i.progress)}</div><div><span class="label">Период</span><strong>${dateLabel(i.start)} — ${dateLabel(i.end)}</strong></div></div><div class="detail-section"><h3>Описание</h3><p>${esc(i.description||'Описание пока не добавлено.')}</p></div><div class="detail-section"><h3>Дорабатываемые системы</h3><div class="task-tags">${(i.systems||[]).map(name=>`<span>${esc(name)}</span>`).join('')||'<span>Не указаны</span>'}</div></div><div class="detail-section"><h3>Текущий статус</h3><p>${esc(i.note||'Содержательное обновление пока не добавлено.')}</p><p class="mini muted">Последнее обновление: ${esc(i.updated||'дата не указана')}</p></div><div class="detail-section"><h3>Следующий шаг</h3><p>${esc(i.next||'Не указан')}</p>${i.nextDate?`<p class="mini muted">До ${dateLabel(i.nextDate)}</p>`:''}</div>${editorHistory(id)}`,`<span class="fine">${esc(i.id)} · общий результат инициативы</span>${btn('Закрыть','close-modal')}`,{drawer:true});
}

function initiativeEdit(id) {
  const i=initiatives.find(x=>x.id===id); if(!i)return;
  showModal('Редактирование инициативы',`<div class="editor-context"><span>${badge(i.id,'blue')}</span><p>Прогресс, ответственный и содержание инициативы — в одной форме.</p></div><div id="form-error" class="error" role="alert"></div><form class="entity-editor" id="initiative-edit-form" onsubmit="return false">${editorField('ie-title','Название инициативы *',`<input id="ie-title" maxlength="250" value="${esc(i.title)}">`)}<div class="form-grid">${editorField('ie-owner','Ответственный от ИТ *',`<select id="ie-owner">${sharedPeopleOptions(i.owner)}</select>`)}${editorField('ie-customer','Заказчик *',`<input id="ie-customer" maxlength="200" value="${esc(i.customer||'')}">`)}</div><div class="form-grid">${editorField('ie-stream','Стрим *',`<select id="ie-stream">${sharedStreamOptions(i.stream)}</select>`)}${editorField('ie-priority','Приоритет',`<select id="ie-priority">${['P0','P1','P2','P3'].map(p=>`<option value="${p}" ${i.priority===p?'selected':''}>${p} · ${{P0:'Критичный',P1:'Высокий',P2:'Обычный',P3:'Низкий'}[p]}</option>`).join('')}</select>`)}</div><div class="form-grid">${editorField('ie-status','Состояние',`<select id="ie-status">${editorStatusOptions(i.status)}</select>`)}${editorField('ie-progress','Общий прогресс, % *',`<input id="ie-progress" type="number" min="0" max="100" step="1" value="${i.progress}">`,'При завершении будет сохранено 100%.')}</div>${i.status==='done'?'<label class="check-label"><input id="ie-reopen-confirm" type="checkbox">Подтверждаю возврат завершенной инициативы в работу, если меняю ее состояние</label>':''}${editorField('ie-note','Текущее состояние / подтверждение результата *',`<textarea id="ie-note">${esc(i.note||'')}</textarea>`)}${editorField('ie-description','Детальное описание *',`<textarea id="ie-description">${esc(i.description||'')}</textarea>`)}${editorField('ie-systems','Дорабатываемые системы *',`<input id="ie-systems" value="${esc((i.systems||[]).join(', '))}" placeholder="ЕФС, Profile API">`,'Названия через запятую; повторения будут удалены.')}<div class="form-grid">${editorField('ie-start','Начало',`<input id="ie-start" type="date" value="${esc(i.start||'')}">`)}${editorField('ie-end','Окончание',`<input id="ie-end" type="date" value="${esc(i.end||'')}">`)}</div><p class="mini muted editor-hint">Если период еще не согласован, даты можно оставить пустыми. Инициатива останется в блоке «Период еще не задан».</p><div class="form-grid">${editorField('ie-next','Следующий шаг',`<input id="ie-next" maxlength="400" value="${esc(i.next||'')}">`)}${editorField('ie-next-date','Дата следующего шага',`<input id="ie-next-date" type="date" value="${esc(i.nextDate||'')}">`)}</div>${editorField('ie-reason','Причина смены ответственного, стрима или периода',`<textarea id="ie-reason" placeholder="Основание передачи ответственности или изменения дат"></textarea>`,'Обязательно, если меняется ответственный, стрим или ранее заданная дата.')}</form>`,`<span class="fine">${esc(i.id)} · изменения попадут в историю</span><div class="editor-footer-actions">${btn('Отмена','close-modal')}${btn('Сохранить изменения','initiative-edit-save',id,'primary')}</div>`,{drawer:true});
}

function saveInitiativeEdit(id) {
  const i=initiatives.find(x=>x.id===id); if(!i)return editorError('Инициатива больше не существует.');
  const rawSystems=editorRead('ie-systems'),systems=[],seen=new Set();
  rawSystems.split(',').map(s=>s.trim()).filter(Boolean).forEach(name=>{const key=name.toLocaleLowerCase('ru');if(!seen.has(key)){seen.add(key);systems.push(name);}});
  const patch={title:editorRead('ie-title'),owner:editorRead('ie-owner'),customer:editorRead('ie-customer'),stream:editorRead('ie-stream'),priority:editorRead('ie-priority'),status:editorRead('ie-status'),progress:Number(editorRead('ie-progress')),note:editorRead('ie-note'),description:editorRead('ie-description'),systems,start:editorRead('ie-start'),end:editorRead('ie-end'),next:editorRead('ie-next'),nextDate:editorRead('ie-next-date')},reason=editorRead('ie-reason');
  if(!patch.title||patch.title.length>250)return editorError('Укажите название инициативы до 250 символов.','ie-title');
  if(!editorPerson(patch.owner))return editorError('Выберите ответственного от ИТ из справочника.','ie-owner');
  if(!patch.customer)return editorError('Укажите заказчика.','ie-customer');
  if(!editorStream(patch.stream))return editorError('Выберите действующий стрим.','ie-stream');
  if(!['P0','P1','P2','P3'].includes(patch.priority))return editorError('Выберите допустимый приоритет.','ie-priority');
  if(!['draft','on_track','risk','blocked','done'].includes(patch.status))return editorError('Выберите допустимое состояние.','ie-status');
  if(!editorRead('ie-progress')||!Number.isInteger(patch.progress)||patch.progress<0||patch.progress>100)return editorError('Прогресс должен быть целым числом от 0 до 100.','ie-progress');
  if(i.status==='done'&&patch.status!=='done'&&!$('#ie-reopen-confirm')?.checked)return editorError('Подтвердите возврат завершенной инициативы в работу.','ie-reopen-confirm');
  if(!patch.note)return editorError('Опишите текущее состояние или подтверждение результата.','ie-note');
  if(!patch.description)return editorError('Добавьте детальное описание.','ie-description');
  if(!systems.length)return editorError('Укажите хотя бы одну дорабатываемую систему.','ie-systems');
  for(const [key,field] of [['start','ie-start'],['end','ie-end'],['nextDate','ie-next-date']])if(patch[key]&&!editorDateValid(patch[key]))return editorError('Укажите корректную дату.',''+field);
  if(patch.start&&patch.end&&patch.start>patch.end)return editorError('Окончание не может быть раньше начала.','ie-end');
  if(patch.nextDate&&!patch.next)return editorError('Укажите следующий шаг, для которого задана дата.','ie-next');
  if(patch.status==='blocked'&&!patch.next)return editorError('Для заблокированной инициативы укажите следующий шаг по снятию блокера.','ie-next');
  if((patch.owner!==i.owner||patch.stream!==i.stream||(i.start&&patch.start!==i.start)||(i.end&&patch.end!==i.end))&&!reason)return editorError('Укажите причину смены ответственного, стрима или ранее заданного периода.','ie-reason');
  if(patch.status==='done')patch.progress=100;
  const fields=Object.keys(patch),before=editorSnapshot(i,fields);
  Object.assign(i,patch,{version:(Number(i.version)||0)+1,updated:editorDateLabel(editorNowISO()),dateChangeReason:reason||i.dateChangeReason||''});
  editorRecord('initiative.edited',i,before,editorSnapshot(i,fields),reason);
  closeModal(true);render();
  const hidden=typeof visibleInitiatives==='function'&&!visibleInitiatives().some(row=>row.id===id);
  toast(hidden?'Инициатива сохранена. Она больше не входит в текущий фильтр.':'Инициатива сохранена: прогресс, ответственный и реквизиты обновлены.');
  return true;
}

function handleEntityEditorAction(action,id) {
  if(action==='goal-edit'){goalEdit(id);return true;}
  if(action==='goal-edit-save'){saveGoalEdit(id);return true;}
  if(action==='initiative-edit'){initiativeEdit(id);return true;}
  if(action==='initiative-edit-save'){saveInitiativeEdit(id);return true;}
  return false;
}
