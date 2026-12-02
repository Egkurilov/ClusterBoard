/* Marketplace dates. The reference clock matches the visible demo date. */
function marketReferenceNowISO() { return '2026-12-03T09:00:00+03:00'; }
function marketTimestamp(value) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return null;
  const y=Number(value.slice(0,4)),m=Number(value.slice(5,7)),d=Number(value.slice(8,10));
  if(m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate()||Number(value.slice(11,13))>23||Number(value.slice(14,16))>59||Number(value.slice(17,19))>59)return null;
  const parsed=Date.parse(value);return Number.isFinite(parsed)?parsed:null;
}
function marketDayCount(since, now=marketReferenceNowISO()) {
  const begin=marketTimestamp(since),end=marketTimestamp(now);
  return begin===null||end===null||begin>end?null:Math.floor((end-begin)/86400000);
}
function marketDateLabel(value, withYear=false) {
  const at=marketTimestamp(value);if(at===null)return 'Дата не указана';
  return new Date(at).toLocaleDateString('ru-RU',{day:'numeric',month:'short',...(withYear?{year:'numeric'}:{}),timeZone:'Europe/Moscow'}).replace(/\./g,'');
}
function marketPeriodLabel(days) {
  return days===null?'Срок неизвестен':days===0?'менее дня':`${days} ${plural(days,'день','дня','дней')}`;
}
function marketAgeInfo(t, now=marketReferenceNowISO()) {
  const available=t.status==='open'&&!t.assignee,created=marketTimestamp(t.createdAt),since=marketTimestamp(t.openSince),end=marketTimestamp(now);
  const inconsistent=end===null||(created!==null&&created>end)||(available&&since!==null&&(since>end||(created!==null&&since<created)));
  const days=available&&!inconsistent?marketDayCount(t.openSince,now):null;
  return {available,days,inconsistent,returned:marketTimestamp(t.returnedAt)!==null,
    label:available?(inconsistent?'Проверьте даты ожидания':days===null?'Без исполнителя · срок неизвестен':`Без исполнителя ${marketPeriodLabel(days)}`):null};
}
function marketTimeHTML(value, withYear=false) {
  return marketTimestamp(value)===null?'Дата не указана':`<time datetime="${esc(value)}">${esc(marketDateLabel(value,withYear))}</time>`;
}
function marketAgeCard(t) {
  const age=marketAgeInfo(t),at=marketTimestamp(t.createdAt);
  return `<div class="market-dates"><span class="market-created">${icon('calendar')}<span>Создана ${at===null?'· дата не указана':marketTimeHTML(t.createdAt)}</span></span>${age.available?`<span class="market-wait ${age.days!==null&&age.days>=7?'waiting':''} ${age.inconsistent?'invalid-date':''}">${icon('clock')}<strong>${esc(age.label)}</strong></span>`:''}${age.returned?`<span class="market-returned">Возвращена ${marketTimeHTML(t.returnedAt)}${age.available?' · снова доступна':''}</span>`:''}</div>`;
}
function marketAgeDetails(t) {
  const age=marketAgeInfo(t),history=(t.returnHistory||[]).filter(r=>marketTimestamp(r.at||r.returnedAt)!==null);
  return `<section class="market-age-details" aria-label="Даты задачи"><div><span>Дата создания</span><strong>${marketTimeHTML(t.createdAt,true)}</strong></div>${age.available?`<div><span>Текущий период без исполнителя</span><strong>${esc(age.label)}</strong><small>${marketTimestamp(t.openSince)===null?'Дата начала ожидания не указана':'С '+marketDateLabel(t.openSince,true)}</small></div>`:`<div><span>Ответственность</span><strong>${t.status==='done'?'Задача завершена':t.assignee?'Исполнитель назначен':'Нет активного ожидания'}</strong>${marketTimestamp(t.assignedAt)!==null?`<small>Назначена ${marketDateLabel(t.assignedAt,true)}</small>`:''}</div>`}${age.returned?`<div><span>Последний возврат на биржу</span><strong>${marketTimeHTML(t.returnedAt,true)}</strong></div>`:''}</section>${age.available?'<p class="market-date-explainer">Счетчик показывает непрерывное время без исполнителя с публикации или последнего возврата. Время выполнения сюда не входит.</p>':''}${history.length?`<details class="detail-section market-return-history"><summary>История возвратов · ${history.length}</summary>${history.map(r=>`<div class="market-history-row"><strong>${marketTimeHTML(r.at||r.returnedAt,true)}</strong><p>${esc(r.reason||'Возврат согласован')}</p>${r.decision?`<p class="mini muted">Остаток работы: ${esc(r.decision)}</p>`:''}${r.from?`<small>Предыдущий исполнитель: ${esc(person(r.from).name)}</small>`:''}</div>`).join('')}</details>`:''}`;
}
function marketTaskPublished(t, at=marketReferenceNowISO()) {
  if(marketTimestamp(at)===null)return false;
  if(!Object.prototype.hasOwnProperty.call(t,'createdAt'))t.createdAt=at;
  t.openSince=at;t.returnedAt=null;t.assignedAt=null;
  t.availabilityHistory||=[];t.availabilityHistory.push({type:'published',at});return true;
}
function marketTaskAssigned(t, at=marketReferenceNowISO()) {
  if(marketTimestamp(at)===null)return false;
  t.availabilityHistory||=[];t.availabilityHistory.push({type:'assigned',at,openSince:t.openSince||null,assignee:t.assignee||null});
  t.assignedAt=at;t.openSince=null;return true;
}
function marketTaskReturned(t, at=marketReferenceNowISO(), previousAssignee=null) {
  if(marketTimestamp(at)===null)return false;
  t.openSince=at;t.returnedAt=at;
  t.availabilityHistory||=[];t.availabilityHistory.push({type:'returned',at,previousAssignee});
  t.returnHistory||=[];
  const previous=t.returnHistory[t.returnHistory.length-1];
  if(previous&&!previous.at&&!previous.returnedAt)previous.at=at;
  else t.returnHistory.push({at,from:previousAssignee,reason:t.returnReason||'',decision:t.remainingWork||'',identityVerified:false});
  return true;
}
function initializeMarketDates() {
  /* Exact seeded IDs only. Imported/missing dates are never inferred from age. */
  const seeds={
    'B-012':{createdAt:'2026-11-25T09:00:00+03:00',openSince:'2026-11-25T09:00:00+03:00'},
    'B-014':{createdAt:'2026-11-18T09:00:00+03:00',openSince:'2026-11-30T09:00:00+03:00',returnedAt:'2026-11-30T09:00:00+03:00',assignedAt:'2026-11-20T09:00:00+03:00'},
    'B-016':{createdAt:'2026-12-03T08:30:00+03:00',openSince:'2026-12-03T08:30:00+03:00'},
    'B-018':{createdAt:'2026-11-12T09:00:00+03:00',openSince:'2026-11-12T09:00:00+03:00'},
    'B-020':{createdAt:'2026-11-16T09:00:00+03:00',openSince:null,assignedAt:'2026-11-23T09:00:00+03:00'},
    'B-021':{createdAt:'2026-11-20T09:00:00+03:00',openSince:null,assignedAt:'2026-11-23T09:00:00+03:00'}
  };
  market.forEach(t=>{
    if(!seeds[t.id]||Object.prototype.hasOwnProperty.call(t,'createdAt'))return;
    Object.assign(t,seeds[t.id]);
    if(t.id==='B-014') {
      t.returnReason='Исполнитель переключен на восстановление расчетов; возврат согласован владельцем.';
      t.remainingWork='Шаблон тестов готов. Осталось покрыть несовместимые изменения схемы и подключить CI.';
      t.returnHistory=[{at:t.returnedAt,from:'p055',reason:t.returnReason,decision:t.remainingWork,recordedFor:'p051',identityVerified:false}];
      t.availabilityHistory=[{type:'published',at:t.createdAt},{type:'assigned',at:t.assignedAt,assignee:'p055'},{type:'returned',at:t.returnedAt,previousAssignee:'p055'}];
    }
  });
  state.marketSort=state.marketSort||'waiting';
}
function sortedMarketTasks(list, mode=state.marketSort||'waiting', now=marketReferenceNowISO()) {
  const dated=value=>marketTimestamp(value);
  return [...list].sort((a,b)=>{
    if(mode==='waiting') {
      const aa=marketAgeInfo(a,now),bb=marketAgeInfo(b,now);
      if(aa.available!==bb.available)return aa.available?-1:1;
      if(aa.available&&bb.available){if(aa.days===null&&bb.days!==null)return 1;if(bb.days===null&&aa.days!==null)return -1;if(aa.days!==null&&bb.days!==null&&aa.days!==bb.days)return bb.days-aa.days;}
    }
    const av=dated(a.createdAt),bv=dated(b.createdAt);
    if(av===null&&bv!==null)return 1;if(bv===null&&av!==null)return -1;
    return av!==null&&bv!==null&&av!==bv?bv-av:String(a.id).localeCompare(String(b.id));
  });
}
function handleMarketAgeChange(e) {
  if(e.target.id!=='market-sort')return false;
  if(['waiting','newest'].includes(e.target.value))state.marketSort=e.target.value;
  if(typeof persistPreferences==='function')persistPreferences();render();return true;
}
function marketPage() {
  const list=sortedMarketTasks(visibleMarket()),pid=selectedPersonId(),budget=pid?personBudget(pid):null,pending=visibleRequests().filter(r=>r.type==='market'&&r.status==='pending');
  const openCount=visibleMarket('open').length,waitingCount=visibleMarket('open').filter(t=>{const a=marketAgeInfo(t);return a.available&&a.days!==null&&a.days>=7;}).length;
  return `${pageHead('Биржа задач','Понятная постановка, согласованное время и приемка результата.',btn('Создать задачу','task-new','','primary','plus'))}
    <div class="toolbar"><div class="tabs" style="margin:0">${[['open','Можно взять'],['in_progress','В работе'],['review','На приемке'],['requests','Заявки'],['all','Все задачи']].map(([key,title])=>`<button data-action="market-tab" data-id="${key}" class="${state.marketTab===key?'active':''}">${title}<span>${key==='requests'?pending.length:visibleMarket(key).length}</span></button>`).join('')}</div>${pid?btn('Бюджет сотрудника','budget',pid,'small'):''}</div>
    <div class="subtle-bar"><span>${pid?`<strong>${esc(person(pid).name)}</strong> · ${budget===null?'бюджет не подтвержден':`бюджет ${budget} ч/нед · занято ${actorReserved(pid)} · доступно ${Math.max(0,budget-actorReserved(pid))}`}`:'Открытые задачи кластера. Исполнитель выбирается при принятии ответственности.'}</span><span>${state.marketTab==='open'&&pid?'Свободные задачи показаны для выбора':'Назначения и заявки учитывают выбранные фильтры'}</span></div>
    ${state.marketTab==='requests'?`<section class="panel">${pending.map(r=>requestCard(r)).join('')||emptyScope('Ожидающих заявок нет.')}</section>`:`<div class="market-list-toolbar"><p>${state.marketTab==='open'?`<strong>${openCount}</strong> без исполнителя${waitingCount?` · <span class="market-attention">${waitingCount} ожидают неделю и больше</span>`:''}`:`Показано <strong>${list.length}</strong>`}</p><label for="market-sort">Порядок<select id="market-sort" aria-label="Порядок задач на бирже"><option value="waiting" ${(state.marketSort||'waiting')==='waiting'?'selected':''}>Сначала долго без исполнителя</option><option value="newest" ${state.marketSort==='newest'?'selected':''}>Сначала новые</option></select></label></div>
    <div class="task-grid">${list.map(t=>`<article class="task-card"><div class="summary-line"><span class="fine">${esc(t.id)} · ${esc(stream(t.stream).name)}</span>${statusPill(t.status)}</div><h3><button class="table-btn" data-action="task-detail" data-id="${esc(t.id)}">${esc(t.title)}</button></h3>${marketAgeCard(t)}<p class="desc">${esc(t.result)}</p><div class="task-meta"><div><small>Оценка участия</small><strong>${t.weekly} ч/нед × ${t.weeks} нед.</strong></div><div><small>Готовность результата</small><strong>до ${dateLabel(t.end)}</strong></div></div><div class="task-tags">${t.skills.map(s=>`<span>${esc(s)}</span>`).join('')}</div><div class="task-owner"><div class="person-inline">${avatar(person(t.acceptor).name)}<div><small>Принимает результат</small><strong>${esc(person(t.acceptor).name)}</strong></div></div>${t.priority==='Высокий'?badge('Приоритет','amber'):''}</div>${t.assignee?`<p class="mini muted" style="margin-top:10px">Исполнитель: ${esc(person(t.assignee).name)}</p>`:''}${btn('Условия и результат','task-detail',t.id,'soft')}</article>`).join('')||emptyScope(state.marketTab==='open'?'Свободных задач по выбранным фильтрам нет.':'Задач в этом статусе по выбранным фильтрам нет.')}</div>`}
    <p class="screen-note">Дата создания сохраняется при возврате. Счетчик «Без исполнителя» начинается заново после согласованного возврата и прекращается при назначении. Демо-время: 3 декабря 2026, 09:00 МСК.</p>`;
}
function taskDetail(id) {
  const t=market.find(x=>x.id===id); if(!t)return;
  const pendingReturn=taskReturnPending(t),acceptReady=t.status==='review'&&t.assignee&&t.acceptor!==t.assignee;
  const primary=t.status==='open'?btn('Назначить ответственность','task-claim',id,'primary'):t.status==='in_progress'&&!pendingReturn?btn('Передать на приемку','task-submit',id,'primary'):acceptReady?btn('Отметить приемку','task-accept',id,'primary'):'';
  const secondary=t.status==='in_progress'&&!pendingReturn?btn('Запросить возврат','task-return',id,'small'):acceptReady?btn('Вернуть на доработку','task-rework',id,'small'):btn('Закрыть','close-modal');
  showModal(esc(t.title),`<div class="summary-line" style="margin-bottom:20px">${statusPill(t.status)}${badge(stream(t.stream).name,'blue')}<span class="mini muted">До ${dateLabel(t.end)}</span></div>${marketAgeDetails(t)}<div class="detail-grid"><div><span class="label">Оценка времени</span><strong>${t.hours} ч · ${t.weekly} ч/нед × ${t.weeks} нед.</strong></div><div><span class="label">Период</span><strong>${dateLabel(t.start)} — ${dateLabel(t.end)}</strong></div><div><span class="label">Владелец задачи</span><strong>${esc(person(t.sponsor).name)}</strong></div><div><span class="label">Принимает результат</span><strong>${esc(person(t.acceptor).name)}</strong></div></div><div class="detail-section"><h3>Контекст · зачем это нужно</h3><p>${esc(t.desc)}</p></div><div class="detail-section"><h3>Что сделать</h3><p>${esc(t.result)}</p>${t.remainingWork?`<div class="callout amber"><p><b>После возврата.</b> ${esc(t.remainingWork)}</p></div>`:''}</div><div class="detail-section"><h3>Как сделать · подход и ограничения</h3><p>${esc(t.approach)}</p></div><div class="detail-section"><h3>Критерии приемки</h3><ul class="checklist">${t.criteria.map(x=>`<li>${icon('check')}<span>${esc(x)}</span></li>`).join('')}</ul></div>${t.resultNote?`<div class="detail-section"><h3>Переданный результат</h3><p>${esc(t.resultNote)}</p><p class="fine" style="margin-top:8px">${t.status==='done'?'Принято по критериям задачи.':'Ожидает проверки принимающим.'}</p></div>`:''}${t.goal||t.initiative?`<div class="detail-section"><h3>Связано с</h3><div class="summary-line">${t.goal?btn(esc(t.goal),'goal-detail',t.goal,'small'):''}${t.initiative?btn(esc(t.initiative),'initiative-detail',t.initiative,'small'):''}<span class="fine">Связь не дублирует прогресс</span></div></div>`:''}${t.assignee?`<div class="callout"><p>Ответственный: <b>${esc(person(t.assignee).name)}</b>. ${pendingReturn?'Возврат ожидает решения владельца; назначение и бюджет сохранены.':t.status==='review'?'Результат на приемке; задача еще не закрыта.':t.status==='done'?'Результат принят.':''}</p></div>`:'<div class="callout"><p>Для принятия ответственности выберите исполнителя. Его бюджет и период проверяются перед назначением.</p></div>'}`,`<div>${secondary}</div><div>${primary}</div>`,{drawer:true,label:`<span class="fine">${esc(t.id)} · Постановка по принципу ADR</span>`});
}
