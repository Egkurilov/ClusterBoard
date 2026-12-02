/* Shared workspace actions. A selected person is a business record, not a signed-in identity. */
function sharedPersonExists(id) {
  return DATASETS.standard.people.some(p => p.id === id);
}
function sharedPeopleOptions(selected = '', allowed = null, empty = 'Выберите сотрудника') {
  const ids = allowed ? new Set(allowed) : null;
  return `<option value="">${esc(empty)}</option>` + DATASETS.standard.people
    .filter(p => !ids || ids.has(p.id))
    .map(p => `<option value="${esc(p.id)}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
}
function sharedStreamOptions(selected = '') {
  return '<option value="">Выберите стрим</option>' + DATASETS.standard.streams
    .map(s => `<option value="${esc(s.id)}" ${s.id === selected ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
}
function sharedRequestId() { return 'R-' + Date.now() + '-' + state.requests.length; }
function sharedNextId(prefix, rows) {
  const maximum = rows.reduce((max, r) => Math.max(max, Number(String(r.id).split('-')[1]) || 0), 0);
  return prefix + '-' + String(maximum + 1).padStart(3, '0');
}
function sharedGoalTarget(g, requested = '') {
  const candidate = requested || selectedPersonId();
  return candidate && g.participants.includes(candidate) ? candidate : 'overall';
}
function sharedContribution(g, id) { return g.contributions?.[id] || {}; }
function sharedGoalTargetOptions(g, target) {
  return `<option value="overall" ${target === 'overall' ? 'selected' : ''}>Общий результат — ${esc(person(g.owner).name)}</option>` + g.participants.map(id => `<option value="${esc(id)}" ${target === id ? 'selected' : ''}>Вклад — ${esc(person(id).name)}</option>`).join('');
}
function sharedBudgetLabel(id) {
  const budget = personBudget(id);
  return budget === null ? 'Бюджет не подтвержден' : `${Math.max(0, budget - actorReserved(id))} из ${budget} ч/нед доступно`;
}
function sharedCandidateCanTake(t, id) {
  const p = DATASETS.standard.people.find(p => p.id === id);
  const budget = personBudget(id);
  return !!p && t.acceptor !== id && p.homeStreamId === t.stream && budget !== null && actorReserved(id) + t.weekly <= budget;
}
function sharedFinish(message) { closeModal(true); render(); toast(message); }
function sharedRecord(type, id, subjectId, details = {}) {
  state.history.push({type, id, recordedFor: subjectId || null, identityVerified: false, ...details});
}

function goalDetail(id) {
  const g = goals.find(x => x.id === id); if (!g) return;
  const editable = !terminalGoal(g);
  const contributions = g.participants.map(pid => {
    const c = sharedContribution(g, pid);
    return `<div class="person-row">${avatar(person(pid).name)}<div><strong>${esc(person(pid).name)}</strong><small>${c.workExpected === false ? 'Новый вклад не ожидается' : 'Участник общего результата'}</small>${c.note ? `<p class="mini muted" style="margin-top:7px">${esc(c.note)}</p>` : ''}${c.nextStep ? `<p class="fine">Далее: ${esc(c.nextStep)}</p>` : ''}</div>${badge(c.coveragePending ? 'Нужна передача' : c.workExpected === false ? 'Отказ сообщен' : ({on_track:'В работе',blocked:'Нужна помощь',done:'Вклад готов'}[c.status] || 'Участник'), c.coveragePending || c.status==='blocked' ? 'amber' : '')}</div>`;
  }).join('');
  showModal(esc(g.title), `<div class="summary-line" style="margin-bottom:18px">${statusPill(g.status)}${originPill(g)}<span class="mini muted">До ${dateLabel(g.due)}</span></div><div class="detail-grid"><div><span class="label">Владелец результата</span><strong>${esc(person(g.owner).name)}</strong></div><div><span class="label">Общий прогресс</span>${progress(g.progress)}</div></div><div class="detail-section"><h3>Критерий результата</h3><p>${esc(g.criterion)}</p></div>${g.replaces ? `<div class="callout">${icon('link')}<p><b>Замена ${esc(g.replaces)}.</b> ${esc(g.replacementReason || 'Уточнено исходное обязательство.')} Прежняя цель и ее история сохранены.</p></div>` : ''}${g.status === 'replaced' ? `<div class="callout">${icon('history')}<p>Цель заменена на <b>${esc(g.replacement)}</b>. Прогресс ${g.progress}% сохранен.</p></div>` : ''}<div class="detail-section"><h3>Участники и их вклад</h3>${contributions || '<p>Дополнительные участники не назначены.</p>'}</div>${Object.values(g.contributions || {}).some(c => c.coveragePending) ? '<div class="callout amber"><p>Часть результата не покрыта. Владелец решает передачу или снятие объема; общая цель продолжает действовать.</p></div>' : ''}<div class="detail-section"><h3>Последнее обновление общего результата</h3><p>${esc(g.note || 'Обновление пока не добавлено.')}</p><p class="fine" style="margin-top:8px">${esc(g.updated)} · владелец ${esc(person(g.owner).name)}</p>${g.nextStep ? `<p>Следующий шаг: ${esc(g.nextStep)}</p>` : ''}</div>${editable ? `<div class="detail-section"><h3>Изменение обязательства</h3><p>Отказ участника, отмена общей цели и связанная замена оформляются отдельно.</p><div class="head-actions" style="margin-top:12px">${btn('Отказ / отмена', 'goal-decline', g.id, 'small')}${btn('Предложить замену', 'goal-replace', g.id, 'small')}</div></div>` : '<div class="callout"><p>Обязательство завершено. История доступна для просмотра.</p></div>'}`, `<span class="fine">${esc(g.id)} · IV квартал 2026</span><div>${btn('Закрыть', 'close-modal')}${editable ? btn('Обновить', 'goal-update', g.id, 'primary') : ''}</div>`, {drawer:true,label:badge(g.id,'blue')});
}
function goalUpdate(id, requested = '') {
  const g = goals.find(x => x.id === id);
  if (!g || terminalGoal(g)) { toast('Завершенная цель доступна для просмотра.'); return; }
  const target = sharedGoalTarget(g, requested), overall = target === 'overall', c = overall ? {} : sharedContribution(g, target);
  const statuses = overall ? [['on_track','В работе'],['risk','Есть риск'],['blocked','Заблокирована'],['done','Результат достигнут']] : [['in_progress','В работе'],['blocked','Нужна помощь'],['done','Вклад готов']];
  showModal('Обновление цели', `<h3 style="margin-bottom:18px">${esc(g.title)}</h3><label class="field">Что обновить<select id="g-target" data-goal-id="${esc(id)}" data-previous="${esc(target)}">${sharedGoalTargetOptions(g,target)}</select></label>${!overall ? `<div class="callout" style="margin-bottom:18px"><p>Участник: <b>${esc(person(target).name)}</b>. Общий прогресс ${g.progress}% сохранится.${c.workExpected === false ? ' Новый вклад не ожидается; можно передать готовые материалы.' : ''}</p></div>` : `<p class="mini muted" style="margin-bottom:16px">Владелец общего результата: ${esc(person(g.owner).name)}</p>`}<div id="form-error" class="error" role="alert"></div><label class="field">${overall ? 'Состояние цели' : 'Состояние вклада'}<select id="g-status">${statuses.map(([value,label])=>`<option value="${value}" ${value===(overall?g.status:c.status)?'selected':''}>${label}</option>`).join('')}</select></label>${overall ? `<label class="field">Общий результат · <strong id="progress-value">${g.progress}%</strong><input class="range" type="range" id="g-progress" min="0" max="100" value="${g.progress}" aria-label="Общий прогресс цели"></label>` : ''}<label class="field">${overall ? 'Что изменилось и чем подтверждается *' : 'Что сделано по вкладу *'}<textarea id="g-comment" placeholder="Результат, подтверждение, что мешает"></textarea></label><label class="field">Следующий шаг<input id="g-next" value="${esc(overall?g.nextStep||'':c.nextStep||'')}" placeholder="Что делаем дальше"></label><div class="callout"><p>${overall ? 'Сохранится общий статус цели.' : 'Сохранится вклад выбранного участника; общий статус останется прежним.'} Срок и состав участников здесь не меняются.</p></div>`, `<span class="fine">${overall ? 'Общий результат' : esc(person(target).name)}</span><div>${btn('Отмена','close-modal')}${btn('Сохранить обновление','goal-save',id,'primary')}</div>`, {label:badge(id,'blue')});
}
function goalDecline(id, requested = '') {
  const g = goals.find(x => x.id === id); if (!g || terminalGoal(g)) return;
  const members=[g.owner,...g.participants];
  const selected=members.includes(requested)?requested:members.includes(selectedPersonId())?selectedPersonId():g.owner;
  const owner=selected===g.owner;
  showModal(owner?'Предложить отмену цели':'Отказ от участия', `<h3 style="margin-bottom:17px">${esc(g.title)}</h3><label class="field">Чье обязательство меняется<select id="decline-person" data-goal-id="${esc(id)}" data-previous="${esc(selected)}">${members.map(pid=>`<option value="${esc(pid)}" ${pid===selected?'selected':''}>${esc(person(pid).name)} · ${pid===g.owner?'владелец':'участник'}</option>`).join('')}</select></label><div class="callout amber" style="margin-bottom:18px"><p>${owner?'До решения об отмене или принятой передачи владелец общей цели сохраняется.':'Новый вклад от выбранного участника больше не ожидается. Общая цель сохранится; владелец решит передачу или снятие объема.'}</p></div><div id="form-error" class="error" role="alert"></div><label class="field">Причина<select id="decline-kind"><option>Потребность изменилась</option><option>Нет согласованного времени</option><option>Вклад больше не нужен</option><option>Нужна другая компетенция</option></select></label><label class="field">Что изменилось и что передать *<textarea id="decline-reason" placeholder="Причина, состояние работы и материалы"></textarea></label>`, `<span class="fine">Решение: ${esc(person(owner?(homeLeadFor(g.owner)||g.owner):g.owner).name)}</span><div>${btn('Отмена','close-modal')}${btn('Отправить предложение','decline-send',id,'primary')}</div>`, {label:badge(id,'blue')});
}
function goalReplace(id) {
  const g=goals.find(x=>x.id===id); if(!g||terminalGoal(g))return;
  showModal('Замена цели с сохранением истории', `<div class="lineage"><div><span class="fine">ИСХОДНОЕ ОБЯЗАТЕЛЬСТВО · ${esc(g.id)}</span><strong>${esc(g.title)}</strong><small>Прогресс ${g.progress}% сохранится</small></div><div class="new"><span class="fine">НОВАЯ ЦЕЛЬ</span><strong>${badge('ЗАМЕНА','violet')}</strong><small>Связь с исходной целью · свой результат</small></div></div><div id="form-error" class="error" role="alert"></div><label class="field">Почему нужна замена *<textarea id="replace-reason" style="min-height:70px"></textarea></label><label class="field">Новая формулировка *<input id="replace-title"></label><label class="field">Критерий приемки новой цели *<textarea id="replace-criterion" style="min-height:70px"></textarea></label><div class="form-grid"><label class="field">Ответственный новой цели *<select id="replace-owner">${sharedPeopleOptions(g.owner)}</select></label><label class="field">Срок *<input id="replace-due" type="date" min="2026-10-01" max="2026-12-31" value="${g.due}"></label></div><div class="callout"><p>После подтверждения старая цель получит статус «Заменена», новая — отметку «ЗАМЕНА» и прогресс 0%. Исходный план квартала сохранится.</p></div>`, `<span class="fine">Рассматривает ${esc(person(homeLeadFor(g.owner)||g.owner).name)}</span><div>${btn('Отмена','close-modal')}${btn('Отправить на подтверждение','replace-send',id,'primary')}</div>`, {wide:true});
}
function goalNew() {
  const selected=selectedPersonId()||'';
  const streamId=state.scope.streamId!=='all'?state.scope.streamId:(selected?person(selected).homeStreamId:'');
  showModal('Цель вне исходного плана', `<div class="callout" style="margin-bottom:18px"><p>Новое обязательство получит отметку <b>ВНЕ ПЛАНА</b>. Связанная замена оформляется из исходной цели.</p></div><div id="form-error" class="error" role="alert"></div><label class="field">Результат *<input id="new-title"></label><label class="field">Критерий приемки *<textarea id="new-criterion"></textarea></label><div class="form-grid"><label class="field">Ответственный *<select id="new-owner">${sharedPeopleOptions(selected)}</select></label><label class="field">Стрим *<select id="new-stream">${sharedStreamOptions(streamId)}</select></label></div><label class="field">Срок *<input id="new-due" type="date" min="2026-10-01" max="2026-12-31" value="2026-12-25"></label>`, `<span class="fine">Первое сохранение — черновик</span><div>${btn('Отмена','close-modal')}${btn('Создать черновик','goal-create','','primary')}</div>`);
}

function taskDetail(id) {
  const t=market.find(x=>x.id===id); if(!t)return;
  const pendingReturn=taskReturnPending(t);
  const acceptReady=t.status==='review'&&t.assignee&&t.acceptor!==t.assignee;
  let primary=t.status==='open'?btn('Назначить ответственность','task-claim',id,'primary'):t.status==='in_progress'&&!pendingReturn?btn('Передать на приемку','task-submit',id,'primary'):acceptReady?btn('Отметить приемку','task-accept',id,'primary'):'';
  const secondary=t.status==='in_progress'&&!pendingReturn?btn('Запросить возврат','task-return',id,'small'):acceptReady?btn('Вернуть на доработку','task-rework',id,'small'):btn('Закрыть','close-modal');
  showModal(esc(t.title), `<div class="summary-line" style="margin-bottom:20px">${statusPill(t.status)}${badge(stream(t.stream).name,'blue')}<span class="mini muted">До ${dateLabel(t.end)}</span></div><div class="detail-grid"><div><span class="label">Оценка времени</span><strong>${t.hours} ч · ${t.weekly} ч/нед × ${t.weeks} нед.</strong></div><div><span class="label">Период</span><strong>${dateLabel(t.start)} — ${dateLabel(t.end)}</strong></div><div><span class="label">Владелец задачи</span><strong>${esc(person(t.sponsor).name)}</strong></div><div><span class="label">Принимает результат</span><strong>${esc(person(t.acceptor).name)}</strong></div></div><div class="detail-section"><h3>Контекст · зачем это нужно</h3><p>${esc(t.desc)}</p></div><div class="detail-section"><h3>Что сделать</h3><p>${esc(t.result)}</p>${t.remainingWork?`<div class="callout amber"><p><b>После возврата.</b> ${esc(t.remainingWork)}</p></div>`:''}</div><div class="detail-section"><h3>Как сделать · подход и ограничения</h3><p>${esc(t.approach)}</p></div><div class="detail-section"><h3>Критерии приемки</h3><ul class="checklist">${t.criteria.map(x=>`<li>${icon('check')}<span>${esc(x)}</span></li>`).join('')}</ul></div>${t.resultNote?`<div class="detail-section"><h3>Переданный результат</h3><p>${esc(t.resultNote)}</p><p class="fine" style="margin-top:8px">${t.status==='done'?'Принято по критериям задачи.':'Ожидает проверки принимающим.'}</p></div>`:''}${t.goal||t.initiative?`<div class="detail-section"><h3>Связано с</h3><div class="summary-line">${t.goal?btn(esc(t.goal),'goal-detail',t.goal,'small'):''}${t.initiative?btn(esc(t.initiative),'initiative-detail',t.initiative,'small'):''}<span class="fine">Связь не дублирует прогресс</span></div></div>`:''}${t.assignee?`<div class="callout"><p>Ответственный: <b>${esc(person(t.assignee).name)}</b>. ${pendingReturn?'Возврат ожидает решения владельца; назначение и бюджет сохранены.':t.status==='review'?'Результат на приемке; задача еще не закрыта.':t.status==='done'?'Результат принят.':''}</p></div>`:'<div class="callout"><p>Для принятия ответственности выберите исполнителя. Его бюджет и период проверяются перед назначением.</p></div>'}`, `<div>${secondary}</div><div>${primary}</div>`, {drawer:true,label:`<span class="fine">${esc(t.id)} · Постановка по принципу ADR</span>`});
}
function sharedClaimDetails(t,id) {
  if(!id)return '<div class="callout"><p>Выберите исполнителя, чтобы увидеть бюджет и порядок принятия задачи.</p></div>';
  const can=sharedCandidateCanTake(t,id),p=person(id),lead=homeLeadFor(id);
  return `<div class="detail-grid"><div><span class="label">Бюджет исполнителя</span><strong>${sharedBudgetLabel(id)}</strong></div><div><span class="label">Нагрузка после назначения</span><strong>${actorReserved(id)} + ${t.weekly} = ${actorReserved(id)+t.weekly} ч/нед</strong></div></div><div class="callout ${can?'':'amber'}"><p>${can?'Задачу можно принять в согласованном бюджете. Назначенный принимающий проверит результат.':`Нужно согласование${lead?' тимлида '+esc(person(lead).name):' доступности сотрудника'}. ${p.homeStreamId!==t.stream?'Работа в другом стриме требует также решения владельца задачи.':'Нужно уточнить бюджет или период участия.'}`}</p></div><label class="check-label" style="margin-top:18px"><input type="checkbox" id="claim-check">${can?'Ответственность и период согласованы с исполнителем':'Исполнитель подтвердил предложение об участии'}</label>${can?'':`<label class="field" style="margin-top:18px">Как вписать работу в обязательства *<textarea id="claim-reason" placeholder="Объем, период и что необходимо пересмотреть"></textarea></label>`}`;
}
function taskClaim(id) {
  const t=market.find(x=>x.id===id); if(!t||t.status!=='open'){toast('Задача уже назначена или закрыта.');return;}
  const selected=selectedPersonId()!==t.acceptor?selectedPersonId()||'':'';
  const candidates=DATASETS.standard.people.filter(p=>p.id!==t.acceptor).map(p=>p.id);
  showModal('Принятие ответственности', `<h3 style="margin-bottom:18px">${esc(t.title)}</h3><label class="field">Ответственный исполнитель *<select id="claim-person" data-task-id="${esc(id)}">${sharedPeopleOptions(selected,candidates)}</select></label><div id="form-error" class="error" role="alert"></div><div id="claim-details">${sharedClaimDetails(t,selected)}</div>`, `<span class="fine">Принимает: ${esc(person(t.acceptor).name)}</span><div>${btn('Отмена','close-modal')}<button class="btn primary" data-action="claim-confirm" data-id="${esc(id)}" id="claim-submit">${selected&&sharedCandidateCanTake(t,selected)?'Подтвердить ответственность':'Продолжить'}</button></div>`);
}
function taskNew() {
  const leadIds=[...new Set([...DATASETS.standard.teams.map(t=>t.leadPersonId),...DATASETS.standard.streams.map(s=>s.leadPersonId)].filter(Boolean))];
  const selected=selectedPersonId()||'';
  const sponsor=leadIds.includes(selected)?selected:(selected?homeLeadFor(selected)||'':'');
  showModal('Новая задача на бирже', `<div id="form-error" class="error" role="alert"></div><label class="field">Название *<input id="task-title" placeholder="Короткая формулировка результата"></label><label class="field">Контекст: зачем нужна задача *<textarea id="task-context" style="min-height:65px"></textarea></label><label class="field">Что сделать *<textarea id="task-result" style="min-height:65px"></textarea></label><label class="field">Критерии приемки *<textarea id="task-criteria" placeholder="Один проверяемый критерий на строку" style="min-height:65px"></textarea></label><label class="field">Подход и ограничения *<textarea id="task-approach" style="min-height:65px"></textarea></label><div class="form-grid"><label class="field">Владелец постановки *<select id="task-sponsor">${sharedPeopleOptions(sponsor,leadIds,'Выберите лидера / тимлида')}</select></label><label class="field">Принимающий *<select id="task-acceptor">${sharedPeopleOptions(sponsor)}</select></label><label class="field">Стрим *<select id="task-stream">${sharedStreamOptions(state.scope.streamId!=='all'?state.scope.streamId:(selected?person(selected).homeStreamId:''))}</select></label><label class="field">Приоритет<select id="task-priority"><option>Обычный</option><option>Высокий</option></select></label><label class="field">Часов в неделю *<input id="task-weekly" type="number" min="1" max="40" value="2"></label><label class="field">Количество недель *<input id="task-weeks" type="number" min="1" max="12" value="2"></label><label class="field">Начало *<input id="task-start" type="date" value="2026-12-07"></label><label class="field">Результат до *<input id="task-end" type="date" value="2026-12-18"></label><label class="field">Связь с целью<select id="task-goal"><option value="">Без связи</option>${goals.filter(g=>!terminalGoal(g)).map(g=>`<option value="${esc(g.id)}">${esc(g.id+' · '+g.title)}</option>`).join('')}</select></label><label class="field">Связь с инициативой<select id="task-initiative"><option value="">Без связи</option>${initiatives.map(i=>`<option value="${esc(i.id)}">${esc(i.id+' · '+i.title)}</option>`).join('')}</select></label></div>`, `<span class="fine">Исполнитель выбирается после публикации</span><div>${btn('Отмена','close-modal')}${btn('Опубликовать','task-publish','','primary')}</div>`, {wide:true});
}
function sharedRequestReviewers(r) {
  const t=market.find(t=>t.id===r.taskId);
  if(r.type==='market')return [...new Set([r.homeLeadId,r.crossStream?t?.sponsor:null].filter(Boolean))];
  return [r.reviewOwnerId || (r.type==='task_return'?t?.sponsor:r.type==='withdrawal'?goals.find(g=>g.id===r.goalId)?.owner:homeLeadFor(goals.find(g=>g.id===r.goalId)?.owner)||goals.find(g=>g.id===r.goalId)?.owner)].filter(Boolean);
}
function requestDetail(id) {
  const r=state.requests.find(x=>x.id===id); if(!r)return;
  const reviewers=sharedRequestReviewers(r),t=market.find(t=>t.id===r.taskId),budget=personBudget(r.applicantId),pending=r.status==='pending';
  showModal(requestLabel(r), `<h3>${esc(r.title)}</h3><p class="mini muted" style="margin-top:10px">Участник / ответственный: ${esc(person(r.applicantId).name)} · ${pending?'Ожидает решения':r.status==='approved'?'Подтверждено':'Отклонено'}</p><div class="detail-section"><h3>Обоснование</h3><p>${esc(r.reason)}</p></div>${r.type==='replacement'?`<div class="lineage"><div><span class="fine">БЫЛО · ${esc(r.goalId)}</span><strong>${esc(goals.find(g=>g.id===r.goalId)?.title)}</strong></div><div class="new"><span class="fine">ПРЕДЛОЖЕНА ЗАМЕНА</span><strong>${esc(r.newTitle)}</strong><small>${esc(r.criterion)}</small><small>Владелец: ${esc(person(r.newOwnerId||r.applicantId).name)}</small></div></div>`:r.type==='market'?`<div class="detail-grid"><div><span class="label">Требуется</span><strong>${r.weekly} ч/нед</strong></div><div><span class="label">Бюджет участника</span><strong>${sharedBudgetLabel(r.applicantId)}</strong></div></div><div class="callout amber"><p>Условия повторно проверяются при назначении. Тимлид: ${r.homeApproved?'подтверждено':'ожидается'}.${r.crossStream?` Владелец задачи: ${r.sponsorApproved?'подтверждено':'ожидается'}.`:''}</p></div>`:r.type==='task_return'?'<div class="callout amber"><p>Подтверждение освободит исполнителя и снова откроет задачу. В комментарии нужно зафиксировать остаток работы.</p></div>':r.type==='withdrawal'?'<div class="callout amber"><p>Новый вклад от участника уже не ожидается. Подтверждение означает снятие этого объема. Если объем остается нужен, отклоните снятие и зафиксируйте план перераспределения.</p></div>':'<div class="callout amber"><p>Отмена сохраняет причину, историю и исходный результат цели.</p></div>'}${pending?`${r.type==='replacement'?`<label class="check-label" style="margin-top:18px"><input type="checkbox" id="replacement-owner-confirm">Новый ответственный подтвердил обязательство</label>`:''}<label class="field" style="margin-top:18px">Решение по зоне ответственности<select id="request-reviewer">${reviewers.map(pid=>`<option value="${esc(pid)}">${esc(person(pid).name)}${r.type==='market'?' · '+(pid===r.homeLeadId?'тимлид':'владелец задачи'):''}</option>`).join('')}</select></label><label class="field">Комментарий решения<input id="request-note" placeholder="Основание, остаток работы или решение по объему"></label><div id="form-error" class="error" role="alert"></div>`:`<div class="detail-section"><h3>Зафиксированное решение</h3><p>${esc(r.decisionNote||'Решение сохранено.')}</p></div>`}`, `<span class="fine">${r.type==='market'&&r.crossStream?'Два подтверждения до назначения':'Изменение сохраняется в истории'}</span><div>${btn('Закрыть','close-modal')}${pending&&reviewers.length?btn('Отклонить','request-reject',id,'danger')+btn(r.type==='market'&&r.crossStream?'Подтвердить часть решения':'Подтвердить','request-approve',id,'primary'):''}</div>`);
}

function handleSharedChange(e) {
  const el=e.target;
  if(el.id==='g-target') {
    if($('#g-comment')?.value.trim()&&!confirm('Изменить вид обновления? Введенный текст не будет перенесен.')){el.value=el.dataset.previous;return true;}
    goalUpdate(el.dataset.goalId,el.value);return true;
  }
  if(el.id==='decline-person') {
    if($('#decline-reason')?.value.trim()&&!confirm('Изменить участника? Введенное обоснование не будет перенесено.')){el.value=el.dataset.previous;return true;}
    goalDecline(el.dataset.goalId,el.value);return true;
  }
  if(el.id==='claim-person') {
    const t=market.find(t=>t.id===el.dataset.taskId);
    if(t){$('#claim-details').innerHTML=sharedClaimDetails(t,el.value);$('#claim-submit').textContent=el.value?(sharedCandidateCanTake(t,el.value)?'Подтвердить ответственность':'Отправить заявку'):'Продолжить';}
    return true;
  }
  return false;
}
function handleSharedAction(a,id) {
  const openers={'goal-detail':goalDetail,'goal-update':goalUpdate,'goal-decline':goalDecline,'goal-replace':goalReplace,'goal-new':goalNew,'task-detail':taskDetail,'task-claim':taskClaim,'task-new':taskNew,'request-detail':requestDetail};
  if(openers[a]){openers[a](id);return true;}
  if(a==='goal-save') {
    const g=goals.find(g=>g.id===id); if(!g||terminalGoal(g)){error('Цель уже завершена или заменена.');return true;}
    if(!required(['g-target','g-status','g-comment']))return true;
    const target=$('#g-target').value,overall=target==='overall',subject=overall?g.owner:target;
    if(!overall&&!g.participants.includes(target)){error('Участник больше не назначен на цель.');return true;}
    const status=$('#g-status').value,note=$('#g-comment').value.trim(),nextStep=$('#g-next').value.trim();
    if(overall){const p=Number($('#g-progress').value);if(!Number.isFinite(p)||p<0||p>100){error('Прогресс должен быть от 0 до 100.');return true;}Object.assign(g,{status,progress:status==='done'?100:p,note,nextStep,updated:'3 дек'});g.version++;}
    else{g.contributions||={};g.contributions[target]||={};Object.assign(g.contributions[target],{status,note,nextStep,updated:'3 дек'});}
    sharedRecord(overall?'goal.updated':'contribution.updated',id,subject,{note});sharedFinish(overall?'Общий результат цели обновлен.':'Вклад участника обновлен. Общий прогресс сохранен.');return true;
  }
  if(a==='decline-send') {
    const g=goals.find(g=>g.id===id);if(!g||terminalGoal(g)){error('Цель уже завершена.');return true;}
    if(!required(['decline-person','decline-reason']))return true;
    const subject=$('#decline-person').value,owner=subject===g.owner;
    if(!owner&&!g.participants.includes(subject)){error('Участник больше не назначен.');return true;}
    if(state.requests.some(r=>r.status==='pending'&&r.goalId===id&&r.applicantId===subject&&['withdrawal','cancellation'].includes(r.type))){error('Такой запрос уже ожидает решения.');return true;}
    const reason=$('#decline-reason').value.trim(),kind=$('#decline-kind').value;
    if(!owner){g.contributions||={};g.contributions[subject]||={};Object.assign(g.contributions[subject],{state:'release_requested',workExpected:false,coveragePending:true,releaseReason:reason,releaseKind:kind});}
    state.requests.push({id:sharedRequestId(),type:owner?'cancellation':'withdrawal',goalId:id,title:g.title,reason,reasonKind:kind,status:'pending',applicantId:subject,homeLeadId:homeLeadFor(subject),reviewOwnerId:owner?(homeLeadFor(subject)||g.owner):g.owner,baseVersion:g.version,identityVerified:false});
    sharedFinish(owner?'Отмена предложена. До решения владелец сохраняется.':'Отказ сообщен. Новый вклад не ожидается; владелец решает передачу.');return true;
  }
  if(a==='replace-send') {
    const g=goals.find(g=>g.id===id);if(!g||terminalGoal(g)){error('Исходная цель уже завершена.');return true;}
    if(!required(['replace-reason','replace-title','replace-criterion','replace-owner','replace-due']))return true;
    const due=$('#replace-due').value,newOwnerId=$('#replace-owner').value;
    if(!sharedPersonExists(newOwnerId)||due<'2026-10-01'||due>'2026-12-31'){error('Проверьте владельца и срок в IV квартале 2026.');return true;}
    if(state.requests.some(r=>r.type==='replacement'&&r.goalId===id&&r.status==='pending')){error('Замена уже ожидает решения.');return true;}
    state.requests.push({id:sharedRequestId(),type:'replacement',goalId:id,title:g.title,reason:$('#replace-reason').value.trim(),newTitle:$('#replace-title').value.trim(),criterion:$('#replace-criterion').value.trim(),due,newOwnerId,status:'pending',baseVersion:g.version,applicantId:g.owner,homeLeadId:homeLeadFor(g.owner),reviewOwnerId:homeLeadFor(g.owner)||g.owner,identityVerified:false});
    sharedFinish('Замена предложена. До решения действует исходная цель.');return true;
  }
  if(a==='goal-create') {
    if(!required(['new-title','new-criterion','new-owner','new-stream','new-due']))return true;
    const owner=$('#new-owner').value,due=$('#new-due').value,streamId=$('#new-stream').value;
    if(!sharedPersonExists(owner)||!DATASETS.standard.streams.some(s=>s.id===streamId)||due<'2026-10-01'||due>'2026-12-31'){error('Проверьте владельца, стрим и срок.');return true;}
    goals.push({id:sharedNextId('G',goals),title:$('#new-title').value.trim(),criterion:$('#new-criterion').value.trim(),due,owner,participants:[],kind:'additional',status:'draft',progress:0,stream:streamId,updated:'3 дек',version:1});
    state.goalTab='active';sharedFinish('Черновик создан с отметкой «ВНЕ ПЛАНА».');return true;
  }
  if(a==='claim-confirm') {
    const t=market.find(t=>t.id===id);if(!t||t.status!=='open'){error('Задача уже назначена или закрыта.');return true;}
    if(!required(['claim-person']))return true;
    const candidate=$('#claim-person').value,p=DATASETS.standard.people.find(p=>p.id===candidate);
    if(!p||candidate===t.acceptor){error('Выберите исполнителя, отличного от принимающего.');return true;}
    if(state.requests.some(r=>r.type==='market'&&r.taskId===id&&r.applicantId===candidate&&r.status==='pending')){error('Заявка этого сотрудника уже ожидает решения.');return true;}
    if(!$('#claim-check')?.checked){error('Подтвердите согласие исполнителя с результатом и периодом.');return true;}
    if(sharedCandidateCanTake(t,candidate)) {
      t.assignee=candidate;t.status='in_progress';marketTaskAssigned(t);t.version++;t.reservedHours=t.weekly;adjustReserve(candidate,t.weekly);sharedRecord('task.assigned',id,candidate);sharedFinish('Ответственность принята. Время учтено в бюджете.');
    } else {
      if(!required(['claim-reason']))return true;
      state.requests.push({id:sharedRequestId(),type:'market',taskId:id,title:t.title,reason:$('#claim-reason').value.trim(),weekly:t.weekly,status:'pending',baseVersion:t.version,applicantId:candidate,homeLeadId:homeLeadFor(candidate),crossStream:t.stream!==p.homeStreamId,homeApproved:false,sponsorApproved:false,identityVerified:false});sharedFinish('Заявка отправлена. До согласования время не зарезервировано.');
    }
    return true;
  }
  if(a==='task-publish') {
    if(!required(['task-title','task-context','task-result','task-criteria','task-approach','task-sponsor','task-acceptor','task-stream','task-weekly','task-weeks','task-start','task-end']))return true;
    const weekly=Number($('#task-weekly').value),weeks=Number($('#task-weeks').value),start=$('#task-start').value,end=$('#task-end').value,sponsor=$('#task-sponsor').value,acceptor=$('#task-acceptor').value,streamId=$('#task-stream').value;
    const leads=new Set([...DATASETS.standard.teams.map(t=>t.leadPersonId),...DATASETS.standard.streams.map(s=>s.leadPersonId)]);
    if(!Number.isFinite(weekly)||!Number.isInteger(weeks)||weekly<1||weekly>40||weeks<1||weeks>12||start>end||!leads.has(sponsor)||!sharedPersonExists(acceptor)||!DATASETS.standard.streams.some(s=>s.id===streamId)){error('Проверьте период, оценку и ответственных.');return true;}
    market.push({id:sharedNextId('B',market),title:$('#task-title').value.trim(),desc:$('#task-context').value.trim(),result:$('#task-result').value.trim(),approach:$('#task-approach').value.trim(),criteria:$('#task-criteria').value.split('\n').map(s=>s.trim()).filter(Boolean),hours:weekly*weeks,weekly,weeks,start,end,stream:streamId,sponsor,acceptor,status:'open',priority:$('#task-priority').value,skills:['Командная задача'],goal:$('#task-goal').value||null,initiative:$('#task-initiative').value||null,assignee:null,version:1});marketTaskPublished(market[market.length-1]);state.marketTab='open';sharedFinish('Задача опубликована на бирже.');return true;
  }
  if(a==='task-submit'||a==='task-return'||a==='task-rework'||a==='task-accept') {
    const t=market.find(t=>t.id===id);if(!t)return true;
    const executing=t.status==='in_progress'&&t.assignee&&!taskReturnPending(t),reviewing=t.status==='review'&&t.assignee&&t.acceptor!==t.assignee;
    if((a==='task-submit'||a==='task-return')&&!executing||(a==='task-rework'||a==='task-accept')&&!reviewing){error('Состояние задачи уже изменилось.');return true;}
    if(a==='task-submit')showModal('Передать результат на приемку',`<h3>${esc(t.title)}</h3><p class="mini muted" style="margin-top:10px">Исполнитель: ${esc(person(t.assignee).name)} · принимает ${esc(person(t.acceptor).name)}</p><div id="form-error" class="error" role="alert"></div><label class="field" style="margin-top:18px">Результат и подтверждение критериев *<textarea id="submit-result" placeholder="Что готово, где результат, как проверен">${esc(t.resultNote||'')}</textarea></label><div class="callout"><p>Задача перейдет в «На приемке». Ответственность и бюджет сохраняются до принятия.</p></div>`,`<span></span><div>${btn('Отмена','close-modal')}${btn('Отправить результат','task-submit-confirm',id,'primary')}</div>`);
    else if(a==='task-accept')showModal('Отметить приемку результата',`<h3>${esc(t.title)}</h3><div class="detail-section"><h3>Переданный результат</h3><p>${esc(t.resultNote||'Подтверждение результата отсутствует.')}</p></div><p class="mini muted">Принимающий: <b>${esc(person(t.acceptor).name)}</b></p><div id="form-error" class="error" role="alert"></div><label class="check-label" style="margin-top:18px"><input type="checkbox" id="accept-check">Принимающий подтвердил выполнение критериев</label>`,`<span class="fine">Исполнитель: ${esc(person(t.assignee).name)}</span><div>${btn('Отмена','close-modal')}${btn('Сохранить приемку','task-accept-confirm',id,'primary')}</div>`);
    else showModal(a==='task-return'?'Запросить возврат задачи':'Вернуть на доработку',`<h3>${esc(t.title)}</h3><p class="mini muted" style="margin-top:10px">${a==='task-return'?'Исполнитель: '+esc(person(t.assignee).name):'Принимающий: '+esc(person(t.acceptor).name)}</p><div id="form-error" class="error" role="alert"></div><label class="field" style="margin-top:18px">Причина и состояние результата *<textarea id="return-reason" placeholder="Что готово, что осталось, где материалы"></textarea></label><div class="callout"><p>${a==='task-return'?'До решения владельца исполнитель и бюджет сохраняются.':'Критерии сохраняются; задача возвращается текущему исполнителю.'}</p></div>`,`<span></span><div>${btn('Отмена','close-modal')}${btn(a==='task-return'?'Отправить запрос':'Подтвердить',a+'-confirm',id,'primary')}</div>`);
    return true;
  }
  if(a==='task-submit-confirm') {
    const t=market.find(t=>t.id===id);if(!t||t.status!=='in_progress'||!t.assignee||taskReturnPending(t)){error('Отправка результата сейчас недоступна.');return true;}
    if(!required(['submit-result']))return true;t.resultNote=$('#submit-result').value.trim();t.status='review';t.version++;sharedRecord('task.submitted',id,t.assignee);sharedFinish('Результат передан на приемку.');return true;
  }
  if(a==='task-accept-confirm') {
    const t=market.find(t=>t.id===id);if(!t||t.status!=='review'||!t.assignee||t.assignee===t.acceptor){error('Приемка сейчас недоступна.');return true;}
    if(!t.resultNote?.trim()){error('Сначала необходимо приложить результат.');return true;}
    if(!$('#accept-check')?.checked){error('Подтвердите приемку по указанным критериям.');return true;}
    t.status='done';t.version++;t.acceptedBy=t.acceptor;t.identityVerified=false;t.acceptedAt='3 дек';if(t.reservedHours){adjustReserve(t.assignee,-t.reservedHours);t.reservedHours=0;}sharedRecord('task.accepted',id,t.acceptor);sharedFinish('Приемка сохранена. Задача завершена, бюджет освобожден.');return true;
  }
  if(a==='task-return-confirm'||a==='task-rework-confirm') {
    const t=market.find(t=>t.id===id);if(!t)return true;
    const returning=a==='task-return-confirm';if(returning?(t.status!=='in_progress'||!t.assignee||taskReturnPending(t)):(t.status!=='review'||!t.assignee||t.acceptor===t.assignee)){error('Состояние задачи изменилось.');return true;}
    if(!required(['return-reason']))return true;const reason=$('#return-reason').value.trim();
    if(returning)state.requests.push({id:sharedRequestId(),type:'task_return',taskId:id,title:t.title,reason,status:'pending',applicantId:t.assignee,reviewOwnerId:t.sponsor,baseVersion:t.version,identityVerified:false});
    else{t.returnReason=reason;t.status='in_progress';t.version++;sharedRecord('task.reworked',id,t.acceptor,{reason});}
    sharedFinish(returning?'Возврат ожидает решения владельца. Назначение и бюджет сохранены.':'Задача возвращена исполнителю с причиной.');return true;
  }
  if(a==='request-reject'||a==='request-approve') {
    const r=state.requests.find(r=>r.id===id);if(!r||r.status!=='pending'){error('По запросу уже есть решение.');return true;}
    const reviewer=$('#request-reviewer')?.value;
    if(!sharedRequestReviewers(r).includes(reviewer)){error('Выберите ответственного за эту часть решения.');return true;}
    const note=$('#request-note')?.value.trim()||'';
    if(a==='request-reject'||['withdrawal','cancellation','task_return'].includes(r.type)){if(!required(['request-note'],'Укажите основание и что происходит с объемом работы.'))return true;}
    if(a==='request-reject') {
      r.status='rejected';if(r.type==='withdrawal'){const g=goals.find(g=>g.id===r.goalId);if(g){g.contributions||={};g.contributions[r.applicantId]||={};Object.assign(g.contributions[r.applicantId],{state:'release_reported',workExpected:false,coveragePending:true,decision:note});}}
    } else if(r.type==='market') {
      const t=market.find(t=>t.id===r.taskId);if(!t||t.status!=='open'||t.version!==r.baseVersion){error('Задача изменилась или уже назначена.');return true;}
      if(reviewer===r.homeLeadId)r.homeApproved=true;if(reviewer===t.sponsor)r.sponsorApproved=true;
      if(!r.homeApproved||(r.crossStream&&!r.sponsorApproved)){r.decisionNote=note;sharedRecord('request.partial',id,reviewer,{note});sharedFinish('Часть решения подтверждена. Назначения и резерва пока нет.');return true;}
      const budget=personBudget(r.applicantId);if(budget===null||actorReserved(r.applicantId)+t.weekly>budget){error('Доступного бюджета недостаточно. Сначала согласуйте новый объем или окно участия.');return true;}
      if(t.acceptor===r.applicantId){error('Исполнитель и принимающий должны быть разными людьми.');return true;}
      t.assignee=r.applicantId;t.status='in_progress';marketTaskAssigned(t);t.version++;t.reservedHours=t.weekly;adjustReserve(r.applicantId,t.weekly);r.status='approved';
    } else if(r.type==='replacement') {
      const g=goals.find(g=>g.id===r.goalId);if(!g||g.version!==r.baseVersion||terminalGoal(g)){error('Исходная цель изменилась. Нужен повторный просмотр.');return true;}
      if(!$('#replacement-owner-confirm')?.checked){error('Подтвердите принятие обязательства новым ответственным.');return true;}
      const owner=r.newOwnerId||r.applicantId;if(!sharedPersonExists(owner)){error('Ответственный новой цели отсутствует.');return true;}
      const newId=sharedNextId('G',goals);goals.push({id:newId,title:r.newTitle,criterion:r.criterion,due:r.due,owner,participants:[],kind:'replacement',replaces:g.id,replacementReason:r.reason,status:'on_track',progress:0,stream:g.stream,updated:'3 дек',version:1});g.status='replaced';g.replacement=newId;g.version++;r.status='approved';
    } else if(r.type==='task_return') {
      const t=market.find(t=>t.id===r.taskId);if(!t||t.version!==r.baseVersion||t.assignee!==r.applicantId||t.status!=='in_progress'){error('Задача изменилась. Нужен повторный просмотр.');return true;}
      t.returnHistory||=[];t.returnHistory.push({from:t.assignee,reason:r.reason,decision:note,recordedFor:reviewer,identityVerified:false});if(t.reservedHours){adjustReserve(t.assignee,-t.reservedHours);t.reservedHours=0;}t.assignee=null;t.status='open';t.returnReason=r.reason;t.remainingWork=note;marketTaskReturned(t,marketReferenceNowISO(),r.applicantId);t.version++;r.status='approved';
    } else {
      const g=goals.find(g=>g.id===r.goalId);if(!g||terminalGoal(g)){error('Цель уже завершена или заменена.');return true;}
      if(r.type==='cancellation'){if(g.owner!==r.applicantId){error('Владелец цели изменился.');return true;}g.status='cancelled';g.cancellationReason=r.reason;}
      else{g.contributions||={};g.contributions[r.applicantId]||={};Object.assign(g.contributions[r.applicantId],{state:'released',workExpected:false,coveragePending:false,decision:note});g.participants=g.participants.filter(pid=>pid!==r.applicantId);}
      g.version++;r.status='approved';
    }
    r.decisionNote=note;r.decisionRecordedFor=reviewer;r.identityVerified=false;sharedRecord('request.'+r.status,id,reviewer,{note});sharedFinish(a==='request-reject'?'Решение сохранено с причиной.':'Решение применено; история и связи сохранены.');return true;
  }
  return false;
}
