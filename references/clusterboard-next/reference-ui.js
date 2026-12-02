/* Entry points for everyday editing. Business mutations live in the editors. */
function goalAssigneeCount(g) {
  return new Set(g.participants || []).size;
}
function goalAssigneeButton(g) {
  const count = goalAssigneeCount(g);
  return btn(count ? count+' '+plural(count,'исполнитель','исполнителя','исполнителей') : 'Назначить исполнителей', 'goal-assignments-open', g.id, 'link assignment-link', 'people');
}
function goalEditActions(g) {
  return terminalGoal(g)
    ? btn('Открыть историю','goal-detail',g.id,'small')
    : btn('Обновить прогресс','goal-update',g.id,'small soft')+btn('Редактировать','goal-edit',g.id,'small');
}
function goalCard(g) {
  const pid=selectedPersonId(), c=pid&&g.participants.includes(pid)?contributionFor(g,pid):null;
  return `<article class="goal-row">
    <div class="summary-line"><span class="fine">${g.id} · IV квартал</span>${originPill(g)}${statusPill(g.status)}</div>
    <h3><button class="table-btn" data-action="goal-detail" data-id="${g.id}">${esc(g.title)}</button></h3>
    <p class="mini muted">Ответственный: ${esc(person(g.owner).name)} · до ${dateLabel(g.due)}</p>
    ${goalAssigneeButton(g)}${progress(g.progress,g.status==='risk'?'amber':'')}
    <div class="reference-card-actions">${goalEditActions(g)}</div>
    ${c?`<p class="mini muted" style="margin-top:12px">Вклад ${esc(person(pid).name)}: ${c.workExpected===false?'отказ сообщен':({on_track:'В работе',blocked:'Нужна помощь',done:'Вклад готов'}[c.status]||'Участник')}${c.coveragePending?' · нужна передача':''}</p>`:''}
  </article>`;
}
function goalsPage() {
  const list=visibleGoals(), all=scopedGoals(), base=all.filter(g=>g.kind==='plan').length;
  return `${pageHead('Цели квартала','Общий результат, ответственный и команда исполнения.',btn('Назначить исполнителей','goal-assignments-open','','','people')+btn('Добавить цель','goal-new','','primary','plus'))}
    <div class="toolbar"><div class="tabs" style="margin:0">${[['active','Действующие'],['completed','Завершенные'],['history','Изменения плана']].map(([key,title])=>`<button data-action="goal-tab" data-id="${key}" class="${state.goalTab===key?'active':''}">${title}</button>`).join('')}</div><span class="mini muted">IV квартал 2026</span></div>
    <div class="subtle-bar"><span>В выбранной области: <strong>${base} исходных обязательств</strong> · ${all.filter(g=>g.kind==='replacement').length} замен · ${all.filter(g=>g.kind==='additional').length} вне плана</span><span>История сохраняется</span></div>
    <div class="toolbar"><span class="mini muted">Показано ${list.length}</span><label class="switch"><input id="goal-attention" type="checkbox" ${state.onlyAttention?'checked':''}>Только с риском</label></div>
    <section class="panel">${list.length?`<div class="table-wrap hide-phone"><table class="reference-goal-table"><thead><tr><th>Цель</th><th>Ответственный / исполнители</th><th>Прогресс и статус</th><th>Срок</th><th>Действия</th></tr></thead><tbody>${list.map(g=>`<tr>
      <td class="table-title"><button class="table-btn" data-action="goal-detail" data-id="${g.id}"><strong>${esc(g.title)}</strong></button><div class="summary-line"><span class="fine">${g.id}</span>${originPill(g)}${g.replaces?`<span class="fine">вместо ${g.replaces}</span>`:''}</div></td>
      <td>${esc(person(g.owner).name)}<small>${esc(stream(g.stream).name)}</small>${goalAssigneeButton(g)}</td>
      <td>${statusPill(g.status)}${progress(g.progress,g.status==='risk'?'amber':'')}<small>Обновлено ${g.updated}</small></td>
      <td class="nowrap">${dateLabel(g.due)}</td><td><div class="reference-row-actions">${goalEditActions(g)}</div></td>
    </tr>`).join('')}</tbody></table></div><div class="phone-goals">${list.map(goalCard).join('')}</div>`:emptyScope()}</section>
    <p class="screen-note">«Обновить прогресс» — общий результат или вклад участника. «Редактировать» — ответственный, формулировка и срок. Состав команды меняется в назначениях.</p>`;
}
function initiativeRegistry(list) {
  return `<section class="panel"><div class="table-wrap hide-phone"><table class="reference-initiative-table"><thead><tr><th>Инициатива / системы</th><th>Ответственный от ИТ</th><th>Прогресс и статус</th><th>Следующий шаг / срок</th><th>Действия</th></tr></thead><tbody>${list.map(i=>`<tr>
    <td class="table-title"><button class="table-btn" data-action="initiative-detail" data-id="${i.id}"><strong>${esc(i.title)}</strong></button><small>${esc(i.systems.join(', '))}</small></td>
    <td>${esc(person(i.owner).name)}<small>Заказчик: ${esc(i.customer)}</small></td>
    <td>${statusPill(i.status)}${progress(i.progress,['risk','blocked'].includes(i.status)?'amber':'')}<small>Обновлено ${i.updated}</small></td>
    <td>${esc(i.next)}<small>Следующий шаг: ${dateLabel(i.nextDate)}</small><small>Результат: ${dateLabel(i.end)}</small></td>
    <td>${btn('Редактировать','initiative-edit',i.id,'small soft')}</td></tr>`).join('')}</tbody></table></div>
    <div class="phone-goals">${list.map(i=>`<article class="goal-row"><div class="summary-line">${badge(i.priority,'blue')}${statusPill(i.status)}</div><h3><button class="table-btn" data-action="initiative-detail" data-id="${i.id}">${esc(i.title)}</button></h3><p class="mini muted">Ответственный: ${esc(person(i.owner).name)}</p><p class="mini muted">Результат до ${dateLabel(i.end)}</p>${progress(i.progress,['risk','blocked'].includes(i.status)?'amber':'')}<p class="mini muted">Далее: ${esc(i.next)}</p><div class="reference-card-actions">${btn('Редактировать','initiative-edit',i.id,'small soft')}${btn('Подробнее','initiative-detail',i.id,'small')}</div></article>`).join('')}</div></section>`;
}
function initiativeTimeline(list) {
  const scheduled=list.filter(i=>i.start&&i.end),undated=list.filter(i=>!i.start||!i.end);
  return `<section class="panel"><div class="timeline-top"><span>9 ноября — 3 января · недельный обзор</span><span>Сегодня · 3 дек</span></div><div class="table-wrap"><div class="gantt-head"><div class="gantt-label">Инициатива / ответственный</div><div class="gantt-month">${['9 ноя','16 ноя','23 ноя','30 ноя','7 дек','14 дек','21 дек','28 дек'].map(x=>`<span>${x}</span>`).join('')}</div></div>${scheduled.map(i=>`<div class="gantt-row"><div class="gantt-label"><button class="table-btn" data-action="initiative-edit" data-id="${i.id}"><strong>${esc(i.title)}</strong></button><div class="fine" style="margin-top:7px">${esc(person(i.owner).name)} · ${i.progress}% · редактировать</div></div><div class="gantt-track"><div class="gantt-today"></div><button class="gantt-bar ${['risk','blocked'].includes(i.status)?'amber':''}" style="left:${ganttLeft(i)}%;width:${ganttWidth(i)}%" data-action="initiative-edit" data-id="${i.id}" aria-label="Редактировать ${esc(i.title)}: ${dateLabel(i.start)} — ${dateLabel(i.end)}"><i style="width:${i.progress}%"></i>${dateLabel(i.start)} — ${dateLabel(i.end)}</button></div></div>`).join('')||'<div class="panel-content"><p>Период еще не задан ни для одной инициативы.</p></div>'}</div></section>
    ${undated.length?`<section class="panel section-gap"><div class="panel-heading"><h2>Период еще не задан</h2>${badge(String(undated.length))}</div>${undated.map(i=>`<div class="decision-card"><div><h3>${esc(i.title)}</h3><p>${i.end?'Есть срок '+dateLabel(i.end)+', нет даты начала':'Нужны дата начала и срок реализации'} · ${esc(person(i.owner).name)}</p></div>${btn('Редактировать','initiative-edit',i.id,'small')}</div>`).join('')}</section>`:''}`;
}
function initiativesPage() {
  const list=visibleInitiatives(),undated=list.filter(i=>!i.start||!i.end);
  return `${pageHead('Инициативы','Прогресс, ответственные и сроки ключевых изменений.',btn('Режим презентации','presentation','','','play'))}<div class="toolbar"><div class="segments"><button data-action="initiative-view" data-id="registry" class="${state.initiativeView==='registry'?'active':''}">${icon('list')}Реестр</button><button data-action="initiative-view" data-id="gantt" class="${state.initiativeView==='gantt'?'active':''}">${icon('chart')}Гант</button></div><div class="summary-line">${badge(list.length+' инициатив','blue')}${badge(list.filter(i=>i.status==='blocked').length+' блокеров','red')}${badge(list.filter(i=>i.status==='risk').length+' с риском','amber')}${badge(undated.length+' без периода')}</div></div>
    ${!list.length?`<section class="panel">${emptyScope()}</section>`:state.initiativeView==='gantt'?initiativeTimeline(list):initiativeRegistry(list)}
    <p class="screen-note">«Редактировать» открывает прогресс, статус, ответственного от ИТ, описание и сроки. На Ганте редактор открывается нажатием на полосу.</p>`;
}
