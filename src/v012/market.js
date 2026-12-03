/* ClusterBoard 0.12: a persisted, shared task marketplace. No identity is inferred from filters. */
(function () {
  'use strict';
  const M = CB12.market = {};
  const STATUSES = {open:'Можно взять',in_progress:'В работе',review:'На приёмке',done:'Завершена'};
  const PRIORITIES = {P1:'Высокий',P2:'Обычный',P3:'Низкий'};
  const DAY = 86400000;
  M.state = {tab:'open',query:'',sort:'waiting',streamId:'all',personId:'all'};
  M.context = null;
  const now = () => new Date().toISOString();
  const text = v => typeof v === 'string' ? v : '';
  const byId = taskId => (data.marketTasks || []).find(t => t.id === taskId);
  const name = pid => (data.people.find(p => p.id === pid) || {}).name || 'Сотрудник недоступен';
  const streamName = sid => (data.current.streams.find(s => s.id === sid) || {}).name || 'Кластер';
  const parse = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) && c9ValidDate(v.slice(0,10)) ? Date.parse(v) : null;
  const safeArray = v => Array.isArray(v) ? v : [];
  const date = v => { const n=parse(v); return n===null ? 'Дата не указана' : new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:new Date(n).getFullYear()!==new Date().getFullYear()?'numeric':undefined,timeZone:'Europe/Moscow'}).format(new Date(n)); };
  const dateFull = v => {const n=parse(v);return n===null?'Дата не указана':new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(n));};
  const due = v => !v ? 'Не согласован' : !c9ValidDate(v) ? 'Проверьте срок' : new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Moscow'}).format(new Date(v+'T12:00:00Z'));
  const val = key => {const n=document.getElementById('cb12m-'+key);return n?String(n.value).trim():'';};
  const checked = key => !!document.getElementById('cb12m-'+key)?.checked;
  const btn = (label,action,taskId='',cls='') => `<button type="button" class="btn ${cls}" data-cb12="market-${action}" data-id="${esc(taskId)}">${esc(label)}</button>`;
  const opts = (list,chosen,first) => `${first===undefined?'':`<option value="">${esc(first)}</option>`}${list.map(x=>`<option value="${esc(x.id)}" ${x.id===chosen?'selected':''}>${esc(x.name)}</option>`).join('')}`;
  const field = (key,label,value='',kind='text',extra='') => `<label class="cb12m-field" for="cb12m-${key}"><span>${esc(label)}</span>${kind==='textarea'?`<textarea id="cb12m-${key}" rows="3" maxlength="6000" ${extra}>${esc(value)}</textarea>`:`<input id="cb12m-${key}" type="${kind}" value="${esc(value)}" ${extra}>`}</label>`;
  const select = (key,label,html) => `<label class="cb12m-field" for="cb12m-${key}"><span>${esc(label)}</span><select id="cb12m-${key}">${html}</select></label>`;
  function error(message,key) { const root=document.getElementById('cb12m-form');if(root&&typeof UX11.errors==='function'){UX11.errors(root,[{selector:key?'#cb12m-'+key:'#cb12m-error',message}]);}else toast(message);return false; }
  function start(mode,t,title,body,buttons,description) {
    M.context={mode,id:t?.id||null,revision:t?JSON.stringify(t):null};
    modal(esc(title),esc(description||'Изменения сохраняются в этом браузере. Выбранные сотрудники обозначают ответственность; личность посетителя не проверяется.'),`<form id="cb12m-form" class="cb12m-form"><div id="cb12m-error" tabindex="-1"></div>${body}</form>`,buttons);
    document.querySelector('#modal-layer .modal')?.classList.add('cb12m-modal');
  }
  function currentTask() {
    const ctx=M.context,t=ctx&&byId(ctx.id);
    if(!t){error('Задача больше недоступна. Закройте форму и обновите список.');return null;}
    if(JSON.stringify(t)!==ctx.revision){error('Задача уже изменилась. Закройте форму и откройте её заново.');return null;}
    return t;
  }
  function saveTransition(t,fn,message) {
    const taskId=t.id,expected=JSON.stringify(t);
    const ok=UX11.commit(()=>{const live=byId(taskId);if(!live||JSON.stringify(live)!==expected)throw Error('Задача изменилась. Откройте её заново.');fn(live);live.version=(Number(live.version)||0)+1;live.updatedAt=now();},message);
    if(!ok){error('Не удалось сохранить. Черновик оставлен открытым; проверьте хранилище или конфликт вкладок.');return false;}
    closeModal();M.context=null;render();return true;
  }
  function event(t,kind,personId,note,extra={}) { t.events=safeArray(t.events);t.events.push(Object.assign({id:id('market_event'),kind,at:now(),recordedFor:personId||null,identityVerified:false,note:text(note)},extra));t.events=t.events.slice(-200); }
  M.age = function(t,clock=Date.now()) {
    if(t.status!=='open'||t.assigneeId)return {active:false,days:null,label:'',invalid:false};
    const since=parse(t.openSince),created=parse(t.createdAt),returned=parse(t.returnedAt);
    const invalid=(t.openSince&&since===null)||(t.createdAt&&created===null)||(t.returnedAt&&returned===null)||(since!==null&&since>clock)||(created!==null&&created>clock)||(since!==null&&created!==null&&since<created)||(returned!==null&&since!==null&&returned>since);
    if(invalid)return {active:true,days:null,label:'Проверьте даты ожидания',invalid:true};
    if(since===null)return {active:true,days:null,label:'Срок без исполнителя неизвестен',invalid:false};
    const days=Math.floor((clock-since)/DAY),word=days%10===1&&days%100!==11?'день':days%10>=2&&days%10<=4&&(days%100<12||days%100>14)?'дня':'дней';
    return {active:true,days,label:days?`Без исполнителя ${days} ${word}`:'Без исполнителя менее дня',invalid:false};
  };
  M.normalize = function(d) {
    if(d.marketTasks===undefined)d.marketTasks=[];
    if(!Array.isArray(d.marketTasks))throw Error('Биржа задач: ожидается массив marketTasks.');
    for(const t of d.marketTasks){if(!t||typeof t!=='object'||Array.isArray(t))throw Error('Биржа задач: некорректная запись.');if(t.events===undefined)t.events=[];if(t.returnHistory===undefined)t.returnHistory=[];if(t.version===undefined)t.version=1;}
    return d;
  };
  M.validate = function(d) {
    if(d.marketTasks===undefined)return true;
    if(!Array.isArray(d.marketTasks)||d.marketTasks.length>10000)throw Error('Биржа задач: неверный массив или больше 10 000 записей.');
    const people=new Set(d.people.map(p=>p.id)),streams=new Set(d.current.streams.map(s=>s.id)),ids=new Set();
    for(const t of d.marketTasks){
      if(!t||typeof t!=='object'||Array.isArray(t)||typeof t.id!=='string'||!t.id||ids.has(t.id))throw Error('Биржа задач: отсутствует или повторяется ID.');ids.add(t.id);
      if(!Object.hasOwn(STATUSES,t.status)||!Object.hasOwn(PRIORITIES,t.priority))throw Error('Биржа задач: неизвестный статус или приоритет.');
      for(const k of ['code','title','context','what','how','result'])if(typeof t[k]!=='string'||t[k].length>(k==='title'?240:6000))throw Error('Биржа задач: неверное поле '+k+'.');
      if(!t.title.trim()||!t.what.trim()||!t.result.trim())throw Error('Биржа задач: нужны название, что сделать и ожидаемый результат.');
      for(const k of ['requesterId','acceptingOwnerId'])if(!people.has(t[k]))throw Error('Биржа задач: постановщик или принимающий отсутствует в справочнике.');
      if(t.createdById!=null&&!people.has(t.createdById))throw Error('Биржа задач: автор отсутствует в справочнике.');
      if(t.assigneeId!=null&&!people.has(t.assigneeId))throw Error('Биржа задач: исполнитель отсутствует в справочнике.');
      if(t.streamId!=null&&!streams.has(t.streamId))throw Error('Биржа задач: стрим отсутствует в структуре.');
      if(t.status==='open'&&t.assigneeId||t.status!=='open'&&!t.assigneeId)throw Error('Биржа задач: статус не согласован с исполнителем.');
      if(t.status!=='open'&&t.openSince)throw Error('Биржа задач: назначенная задача не может продолжать ожидание.');
      for(const k of ['createdAt','updatedAt','openSince','assignedAt','returnedAt','completedAt'])if(t[k]!=null&&t[k]!==''&&parse(t[k])===null)throw Error('Биржа задач: неверная дата '+k+'.');
      if(t.dueDate!==undefined&&(typeof t.dueDate!=='string'||!c9ValidDate(t.dueDate)))throw Error('Биржа задач: неверный срок.');
      if(t.estimateHours!=null&&(!Number.isFinite(t.estimateHours)||t.estimateHours<=0||t.estimateHours>10000))throw Error('Биржа задач: неверная оценка трудоёмкости.');
      for(const k of ['events','returnHistory'])if(t[k]!==undefined&&(!Array.isArray(t[k])||t[k].some(x=>!x||typeof x!=='object'||Array.isArray(x))))throw Error('Биржа задач: неверная история.');
      if(t.version!==undefined&&(!Number.isInteger(t.version)||t.version<1))throw Error('Биржа задач: неверная версия записи.');
      if(t.submission!=null&&(typeof t.submission!=='object'||Array.isArray(t.submission)||typeof t.submission.evidence!=='string'||!t.submission.evidence.trim()||parse(t.submission.submittedAt)===null||t.submission.submittedFor!==t.assigneeId))throw Error('Биржа задач: неверная запись приёмки.');
      if(t.pendingReturn!=null){const p=t.pendingReturn;if(typeof p!=='object'||Array.isArray(p)||typeof p.reason!=='string'||!p.reason.trim()||typeof p.remainingWork!=='string'||!p.remainingWork.trim()||parse(p.requestedAt)===null||p.requestedFor!==t.assigneeId||t.status!=='in_progress')throw Error('Биржа задач: неверный запрос возврата.');}
    }
    return true;
  };
  // Publishing a valid future structure must also preserve the new marketplace references.
  const publishIssuesBefore = publishIssues5;
  publishIssues5 = function() {
    const issues=publishIssuesBefore(),futureStreams=new Set((data.future.streams||[]).map(s=>s.id)),missing=new Map();
    for(const t of data.marketTasks||[])if(t.streamId&&!futureStreams.has(t.streamId)){if(!missing.has(t.streamId))missing.set(t.streamId,[]);missing.get(t.streamId).push(t);}
    for(const [sid,tasks] of missing){const codes=tasks.slice(0,3).map(t=>t.code||t.title).join(', ');issues.push(`Биржа задач: стрим «${streamName(sid)}» отсутствует в будущем плане. Задачи: ${codes}${tasks.length>3?' и ещё '+(tasks.length-3):''}. Сначала согласуйте структуру и привязки задач.`);}
    return issues;
  };
  M.filtered = function(clock=Date.now()) {
    const q=M.state.query.toLocaleLowerCase('ru-RU');
    return (data.marketTasks||[]).filter(t=>(M.state.tab==='all'||t.status===M.state.tab)&&(M.state.streamId==='all'||(t.streamId||'cluster')===M.state.streamId)&&(M.state.personId==='all'||t.status==='open'||[t.assigneeId,t.acceptingOwnerId,t.requesterId].includes(M.state.personId))&&(!q||[t.code,t.title,t.context,t.what,t.how,t.result,name(t.assigneeId)].join(' ').toLocaleLowerCase('ru-RU').includes(q))).sort((a,b)=>{
      if(M.state.sort==='newest')return (parse(b.createdAt)||-Infinity)-(parse(a.createdAt)||-Infinity)||text(a.id).localeCompare(text(b.id));
      const x=M.age(a,clock),y=M.age(b,clock),ax=x.active&&x.days!==null?x.days:-1,by=y.active&&y.days!==null?y.days:-1;
      return by-ax||(Number(y.active)-Number(x.active))||(parse(a.openSince)||Infinity)-(parse(b.openSince)||Infinity)||text(a.id).localeCompare(text(b.id));
    });
  };
  function ageHTML(t) {const a=M.age(t);return `<div class="cb12m-age"><div title="${esc(dateFull(t.createdAt))}">${ico('history',15)} <span>${parse(t.createdAt)===null?'Дата создания не указана':'Создана '+esc(date(t.createdAt))}</span></div>${a.active?`<strong class="${a.invalid?'invalid':a.days>=7?'waiting':''}">${esc(a.label)}</strong>`:t.assignedAt?`<span>Назначена ${esc(date(t.assignedAt))}</span>`:''}${t.returnedAt?`<small>Возвращена ${esc(date(t.returnedAt))}${t.status==='open'?' · снова доступна':''}</small>`:''}</div>`;}
  function card(t) {return `<article class="cb12m-card"><div class="cb12m-card-top"><span>${esc(t.code)} · ${esc(streamName(t.streamId))}</span><span class="cb12m-status ${esc(t.status)}">${esc(STATUSES[t.status]||'Неизвестно')}</span></div><h3><button data-cb12="market-detail" data-id="${esc(t.id)}">${esc(t.title)}</button></h3>${ageHTML(t)}<p class="cb12m-result">${esc(t.result)}</p><dl class="cb12m-facts"><div><dt>Срок реализации</dt><dd>${esc(due(t.dueDate))}</dd></div><div><dt>Оценка участия</dt><dd>${t.estimateHours?esc(t.estimateHours)+' ч':'Не указана'}</dd></div><div><dt>Принимает результат</dt><dd>${esc(name(t.acceptingOwnerId))}</dd></div>${t.assigneeId?`<div><dt>Исполнитель</dt><dd>${esc(name(t.assigneeId))}</dd></div>`:''}</dl>${t.pendingReturn?'<p class="cb12m-pending">Запрошен возврат · ответственность сохраняется до согласования</p>':''}<div class="cb12m-card-foot">${btn('Условия и результат','detail',t.id)}${t.status==='open'?btn('Взять задачу','claim',t.id,'primary'):''}<span class="cb12m-priority ${t.priority==='P1'?'high':''}">${esc(PRIORITIES[t.priority]||t.priority)}</span></div></article>`;}
  function filtersHTML() {
    const active=[];
    if(M.state.streamId!=='all')active.push('Стрим: '+streamName(M.state.streamId==='cluster'?null:M.state.streamId));
    if(M.state.personId!=='all')active.push('Сотрудник: '+name(M.state.personId));
    if(M.state.sort==='newest')active.push('Сначала новые');
    const compact=typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(max-width:680px)').matches;
    const open=!compact||!!document.getElementById('cb12m-filter-details')?.open;
    return `<div class="cb12m-filters"><label for="cb12m-search">Поиск<input id="cb12m-search" type="search" value="${esc(M.state.query)}" placeholder="Задача, результат или исполнитель" maxlength="200"></label><details id="cb12m-filter-details" class="cb12m-filter-details" ${open?'open':''}><summary>Фильтры и порядок${active.length?` <span>${active.length}</span>`:''}</summary><div class="cb12m-filter-fields"><label for="cb12m-filter-stream">Стрим<select id="cb12m-filter-stream"><option value="all">Все стримы</option><option value="cluster" ${M.state.streamId==='cluster'?'selected':''}>Кластер</option>${opts(data.current.streams,M.state.streamId)}</select></label><label for="cb12m-filter-person">Сотрудник в назначенных задачах<select id="cb12m-filter-person"><option value="all">Все сотрудники</option>${opts(data.people,M.state.personId)}</select></label><label for="cb12m-filter-sort">Порядок<select id="cb12m-filter-sort"><option value="waiting" ${M.state.sort==='waiting'?'selected':''}>Сначала долго без исполнителя</option><option value="newest" ${M.state.sort==='newest'?'selected':''}>Сначала новые</option></select></label></div></details><div class="cb12m-filter-status"><div class="cb12m-active-filters" aria-label="Активные фильтры">${active.length?active.map(label=>`<span>${esc(label)}</span>`).join(''):'<small>Все стримы · все сотрудники</small>'}</div>${btn('Сбросить фильтры','reset','','small')}</div></div>`;
  }
  M.render = function() {
    M.normalize(data);
    M.state.query=text(M.state.query).slice(0,200);
    if(!Object.hasOwn(STATUSES,M.state.tab)&&M.state.tab!=='all')M.state.tab='open';
    if(!['waiting','newest'].includes(M.state.sort))M.state.sort='waiting';
    if(!['all','cluster',...data.current.streams.map(s=>s.id)].includes(M.state.streamId))M.state.streamId='all';
    if(M.state.personId!=='all'&&!data.people.some(p=>p.id===M.state.personId))M.state.personId='all';
    const tasks=M.filtered(),scope=(data.marketTasks||[]).filter(t=>M.state.streamId==='all'||(t.streamId||'cluster')===M.state.streamId),open=scope.filter(t=>t.status==='open'&&!t.assigneeId),old=open.filter(t=>M.age(t).days>=7);
    return `<section class="cb12m-workspace"><header class="cb12m-head"><div><h1>Биржа задач</h1><p>Понятная постановка, явная ответственность и приёмка результата.</p></div>${btn('Создать задачу','new','','primary')}</header><nav class="cb12m-tabs" aria-label="Состояние задач">${[['open','Можно взять'],['in_progress','В работе'],['review','На приёмке'],['done','Завершённые'],['all','Все задачи']].map(([key,label])=>`<button data-cb12="market-tab" data-id="${key}" class="${M.state.tab===key?'active':''}" aria-pressed="${M.state.tab===key}">${label} <span>${key==='all'?scope.length:scope.filter(t=>t.status===key).length}</span></button>`).join('')}</nav>${filtersHTML()}<div class="cb12m-summary"><span>${open.length} без исполнителя${old.length?` · <strong>${old.length} ожидают неделю и больше</strong>`:''}</span><span>Показано ${tasks.length}</span></div>${M.state.personId!=='all'?'<p class="cb12m-hint">Открытые задачи доступны всем в выбранном стриме. Фильтр сотрудника применяется к задачам с назначенным исполнителем.</p>':''}<div id="cb12m-results">${tasks.length?`<div class="cb12m-grid">${tasks.map(card).join('')}</div>`:`<div class="cb12m-empty"><h2>${data.marketTasks.length?'В этом срезе задач нет':'Биржа готова к первой задаче'}</h2><p>${data.marketTasks.length?'Измените состояние или фильтры.':'Опишите контекст, что сделать, подход и ожидаемый результат. Укажите постановщика и того, кто примет результат.'}</p>${btn(data.marketTasks.length?'Сбросить фильтры':'Создать задачу',data.marketTasks.length?'reset':'new','','primary')}</div>`}</div><p class="cb12m-hint">Дата создания сохраняется при возврате. Срок «Без исполнителя» считается с публикации или последнего согласованного возврата и прекращается при назначении.</p></section>`;
  };
  M.detail = function(taskId) {
    const t=byId(taskId);if(!t)return toast('Задача недоступна.');
    const events=safeArray(t.events).slice(-12).reverse();
    const content=`<div class="cb12m-detail-head"><span class="cb12m-status ${esc(t.status)}">${esc(STATUSES[t.status])}</span><span>${esc(t.code)} · ${esc(PRIORITIES[t.priority])}</span></div>${ageHTML(t)}<dl class="cb12m-facts"><div><dt>Постановщик</dt><dd>${esc(name(t.requesterId))}</dd></div><div><dt>Принимает результат</dt><dd>${esc(name(t.acceptingOwnerId))}</dd></div><div><dt>Исполнитель</dt><dd>${t.assigneeId?esc(name(t.assigneeId)):'Не назначен'}</dd></div><div><dt>Срок</dt><dd>${esc(due(t.dueDate))}</dd></div></dl>${[['Контекст и проблема',t.context],['Что сделать',t.what],['Как сделать',t.how],['Ожидаемый результат',t.result]].map(([label,value])=>`<section class="cb12m-prose"><h3>${label}</h3><p>${esc(value||'Не указано')}</p></section>`).join('')}${t.submission?`<section class="cb12m-prose"><h3>Передано на приёмку</h3><p>${esc(t.submission.evidence)}</p><small>${esc(dateFull(t.submission.submittedAt))}</small></section>`:''}${t.status==='in_progress'&&t.reworkNote?`<section class="cb12m-return-note"><h3>Требуется доработка</h3><p>${esc(t.reworkNote)}</p></section>`:''}${t.pendingReturn?`<section class="cb12m-return-note"><h3>Запрос возврата на биржу</h3><p><b>Причина:</b> ${esc(t.pendingReturn.reason)}</p><p><b>Осталось:</b> ${esc(t.pendingReturn.remainingWork)}</p><p>До согласования исполнителем остаётся ${esc(name(t.assigneeId))}.</p>${btn('Согласовать возврат','approve-return',t.id)} ${btn('Отклонить возврат','reject-return',t.id)}</section>`:''}${t.remainingWork?`<section class="cb12m-prose"><h3>Остаток работы после возврата</h3><p>${esc(t.remainingWork)}</p></section>`:''}${safeArray(t.returnHistory).length?`<details class="cb12m-history"><summary>Возвраты на биржу · ${t.returnHistory.length}</summary>${t.returnHistory.slice().reverse().map(x=>`<div><b>${esc(dateFull(x.at))}</b><p>${esc(name(x.previousAssigneeId))} · ${esc(x.reason)}</p><small>Осталось: ${esc(x.remainingWork)}</small></div>`).join('')}</details>`:''}<details class="cb12m-history"><summary>История · ${safeArray(t.events).length}</summary>${events.length?events.map(x=>`<div><b>${esc(dateFull(x.at))}</b><p>${esc(x.note)}</p><small>Участник: ${esc(name(x.recordedFor))} · личность не проверялась</small></div>`).join(''):'<p>История ещё не записана.</p>'}</details>`;
    const actions=t.status==='open'?btn('Взять задачу','claim',t.id,'primary')+btn('Редактировать','edit',t.id):t.status==='in_progress'?btn('Передать на приёмку','submit',t.id,'primary')+(!t.pendingReturn?btn('Вернуть на биржу','return',t.id):'')+btn('Редактировать','edit',t.id):t.status==='review'?btn('Принять результат','accept',t.id,'primary')+btn('Вернуть на доработку','rework',t.id):'';
    start('detail',t,t.title,content,actions,'Постановка, исполнение и приёмка. Изменения ответственности записываются в историю.');
    const cancel=document.querySelector('#modal-host [data-modal-action="cancel"]');if(cancel)cancel.textContent='Закрыть';
  };
  function editor(taskId) {
    const t=taskId?byId(taskId):null;if(taskId&&!t)return toast('Задача недоступна.');if(t?.status==='done')return toast('Завершённая задача доступна для просмотра.');
    if(!data.people.length)return toast('Сначала добавьте постановщика и принимающего в справочник сотрудников.');
    const x=t||{title:'',context:'',what:'',how:'',result:'',requesterId:'',acceptingOwnerId:'',streamId:'',priority:'P2',dueDate:'',estimateHours:''};
    start('edit',t,t?'Редактирование задачи':'Новая задача на бирже',field('title','Название задачи *',x.title,'text','maxlength="240" required')+`<div class="cb12m-pair">${select('requester','Постановщик *',opts(data.people,x.requesterId,'Выберите сотрудника'))}${select('owner','Принимает результат *',opts(data.people,x.acceptingOwnerId,'Выберите сотрудника'))}</div><div class="cb12m-pair">${select('stream','Стрим',opts(data.current.streams,x.streamId,'Кластер'))}${select('priority','Приоритет',Object.entries(PRIORITIES).map(([v,n])=>`<option value="${v}" ${v===x.priority?'selected':''}>${esc(n)}</option>`).join(''))}</div>`+field('context','Контекст и проблема',x.context,'textarea')+field('what','Что сделать *',x.what,'textarea','required')+field('how','Как сделать / ограничения',x.how,'textarea')+field('result','Какой результат должен быть достигнут *',x.result,'textarea','required')+`<div class="cb12m-pair">${field('due','Срок реализации',x.dueDate,'date')}${field('estimate','Оценка участия, часов',x.estimateHours||'','number','min="0.5" max="10000" step="0.5"')}</div>`+(t?field('reason','Причина изменения ответственного, стрима или срока', '', 'textarea'):'')+`<p class="cb12m-hint">${t?'Дата создания и история ожидания сохраняются.':'Публикация сразу делает задачу доступной для выбора исполнителя.'} Оценка часов не резервирует FTE и не изменяет структуру команд.</p>`,btn(t?'Сохранить изменения':'Опубликовать задачу','save',t?.id||'','primary'));
  }
  function saveEditor() {
    const ctx=M.context;if(!ctx||ctx.mode!=='edit')return false;const t=ctx.id?currentTask():null;if(ctx.id&&!t)return false;
    const x={title:val('title'),requesterId:val('requester'),acceptingOwnerId:val('owner'),streamId:val('stream')||null,priority:val('priority'),context:val('context'),what:val('what'),how:val('how'),result:val('result'),dueDate:val('due'),estimateHours:val('estimate')===''?null:Number(val('estimate'))};
    if(!x.title||x.title.length>240)return error('Укажите название до 240 символов.','title');
    if(!data.people.some(p=>p.id===x.requesterId))return error('Выберите постановщика.','requester');
    if(!data.people.some(p=>p.id===x.acceptingOwnerId))return error('Выберите принимающего результат.','owner');
    if(x.streamId&&!data.current.streams.some(s=>s.id===x.streamId))return error('Выберите существующий стрим.','stream');
    if(!Object.hasOwn(PRIORITIES,x.priority))return error('Выберите приоритет.','priority');
    if(!x.what)return error('Опишите, что необходимо сделать.','what');if(!x.result)return error('Укажите проверяемый результат.','result');
    if(!c9ValidDate(x.dueDate))return error('Укажите корректный срок или оставьте поле пустым.','due');
    if(x.estimateHours!==null&&(!Number.isFinite(x.estimateHours)||x.estimateHours<=0||x.estimateHours>10000))return error('Оценка — положительное число до 10 000 часов.','estimate');
    for(const k of ['context','what','how','result'])if(x[k].length>6000)return error('Сократите текст до 6000 символов.',k);
    const reason=val('reason');if(t&&['acceptingOwnerId','streamId','dueDate'].some(k=>x[k]!==t[k])&&!reason)return error('Поясните изменение ответственного, стрима или срока.','reason');
    if(t)return saveTransition(t,live=>{const before={};for(const k of Object.keys(x))before[k]=live[k];Object.assign(live,x);event(live,'edited',x.requesterId,reason||'Постановка задачи обновлена',{before,after:clone(x)});},'Задача сохранена.');
    const at=now(),n=(data.marketTasks||[]).reduce((m,a)=>Math.max(m,Number(text(a.code).replace(/\D/g,''))||0),0)+1,newTask=Object.assign({id:id('market'),code:'БЗ-'+String(n).padStart(3,'0'),status:'open',assigneeId:null,createdById:x.requesterId,createdAt:at,updatedAt:at,openSince:at,assignedAt:null,returnedAt:null,completedAt:null,returnHistory:[],events:[],pendingReturn:null,submission:null,version:1},x);
    event(newTask,'published',x.requesterId,'Задача опубликована на бирже.');
    if(!UX11.commit(()=>{M.normalize(data);data.marketTasks.push(newTask);},'Задача опубликована.'))return error('Не удалось записать задачу. Введённые данные оставлены в форме.');
    M.state.tab='open';M.state.query='';if(M.state.streamId!=='all'&&M.state.streamId!==(x.streamId||'cluster'))M.state.streamId='all';closeModal();M.context=null;persist();render();return true;
  }
  function operation(taskId,mode) {
    const t=byId(taskId);if(!t)return toast('Задача недоступна.');
    const acceptor=`<p class="cb12m-hint">Принимает решение: <b>${esc(name(t.acceptingOwnerId))}</b>. В портале без входа подтверждение фиксируется со слов участника.</p>`;
    if(mode==='claim') {
      if(t.status!=='open'||t.assigneeId)return toast('Задача уже назначена.');
      start(mode,t,'Принять ответственность',`<h3>${esc(t.title)}</h3>${select('assignee','Исполнитель *',opts(data.people,'','Выберите сотрудника'))}${field('note','Первый шаг / договорённость','','textarea')}<label class="cb12m-check"><input type="checkbox" id="cb12m-confirm">Выбранный сотрудник согласовал участие и принимает ответственность</label><p class="cb12m-hint">Назначение не меняет FTE, команду или цели сотрудника.</p>`,btn('Назначить исполнителя','claim-save',taskId,'primary'));return;
    }
    if(mode==='return') {
      if(t.status!=='in_progress'||t.pendingReturn)return toast('Возврат сейчас недоступен.');
      start(mode,t,'Запрос возврата на биржу',`<p>Исполнитель: <b>${esc(name(t.assigneeId))}</b></p>${field('reason','Почему задача возвращается *','','textarea','required')}${field('remaining','Что осталось сделать *','','textarea','required')}<p class="cb12m-hint">Исполнитель сохранится до подтверждения возврата принимающим результат.</p>`,btn('Отправить на согласование','return-save',taskId,'primary'));return;
    }
    if(mode==='approve-return'||mode==='reject-return') {
      if(!t.pendingReturn)return toast('Нет ожидающего запроса возврата.');
      start(mode,t,mode==='approve-return'?'Согласовать возврат':'Отклонить возврат',`${acceptor}<div class="cb12m-prose"><b>Причина</b><p>${esc(t.pendingReturn.reason)}</p><b>Остаток работы</b><p>${esc(t.pendingReturn.remainingWork)}</p></div>${field('decision','Комментарий к решению'+(mode==='reject-return'?' *':''),'','textarea')}<label class="cb12m-check"><input type="checkbox" id="cb12m-confirm">${esc(name(t.acceptingOwnerId))} подтвердил${mode==='approve-return'?' возврат задачи':' продолжение работы'}</label>`,btn(mode==='approve-return'?'Вернуть на биржу':'Продолжить работу',mode+'-save',taskId,'primary'));return;
    }
    if(mode==='submit') {
      if(t.status!=='in_progress'||t.pendingReturn)return toast(t.pendingReturn?'Сначала завершите согласование возврата.':'Задача не находится в работе.');
      start(mode,t,'Передать результат на приёмку',`<p>Исполнитель: <b>${esc(name(t.assigneeId))}</b></p><div class="cb12m-prose"><b>Ожидалось</b><p>${esc(t.result)}</p></div>${field('evidence','Что сделано и где проверить результат *','','textarea','required')}`,btn('Передать на приёмку','submit-save',taskId,'primary'));return;
    }
    if(mode==='accept'||mode==='rework') {
      if(t.status!=='review')return toast('Задача не находится на приёмке.');
      start(mode,t,mode==='accept'?'Принять результат':'Вернуть на доработку',`${acceptor}<div class="cb12m-prose"><b>Результат исполнителя</b><p>${esc(t.submission?.evidence||'Не описан')}</p></div>${field('decision',mode==='accept'?'Комментарий к приёмке':'Что необходимо доработать *','','textarea')}${mode==='accept'?`<label class="cb12m-check"><input type="checkbox" id="cb12m-confirm">${esc(name(t.acceptingOwnerId))} подтвердил достижение результата</label>`:''}`,btn(mode==='accept'?'Завершить задачу':'Вернуть исполнителю',mode+'-save',taskId,'primary'));return;
    }
  }
  M.transition = function(t,kind,payload={},at=now()) {
    if(kind==='claim') {
      if(t.status!=='open'||t.assigneeId)throw Error('Задача уже назначена.');
      if(!payload.personId||!data.people.some(p=>p.id===payload.personId)||!payload.confirmed)throw Error('Нужны исполнитель из справочника и подтверждение ответственности.');
      t.assigneeId=payload.personId;t.status='in_progress';t.assignedAt=at;t.openSince=null;t.pendingReturn=null;t.submission=null;t.reworkNote=null;
      event(t,'assigned',payload.personId,'Исполнитель назначен: '+name(payload.personId)+(payload.note?' · '+payload.note:''));
    } else if(kind==='request-return') {
      if(t.status!=='in_progress'||!t.assigneeId||t.pendingReturn)throw Error('Возврат сейчас недоступен.');
      if(!text(payload.reason).trim()||!text(payload.remainingWork).trim())throw Error('Нужны причина возврата и остаток работы.');
      t.pendingReturn={requestedAt:at,requestedFor:t.assigneeId,reason:payload.reason,remainingWork:payload.remainingWork};event(t,'return_requested',t.assigneeId,'Запрошен возврат: '+payload.reason);
    } else if(kind==='approve-return') {
      if(!t.pendingReturn||t.status!=='in_progress'||!t.assigneeId||!payload.confirmed)throw Error('Нужны действующий запрос и подтверждение возврата.');
      const p=t.pendingReturn,previous=t.assigneeId;
      t.returnHistory=safeArray(t.returnHistory);t.returnHistory.push({at,previousAssigneeId:previous,acceptedById:t.acceptingOwnerId,identityVerified:false,reason:p.reason,remainingWork:p.remainingWork,decision:text(payload.note)});
      t.remainingWork=p.remainingWork;t.returnedAt=at;t.openSince=at;t.assigneeId=null;t.status='open';t.pendingReturn=null;t.submission=null;
      event(t,'returned',t.acceptingOwnerId,'Возврат согласован: '+p.reason,{previousAssigneeId:previous,remainingWork:p.remainingWork});
    } else if(kind==='reject-return') {
      if(!t.pendingReturn||t.status!=='in_progress'||!t.assigneeId||!payload.confirmed||!text(payload.note).trim())throw Error('Нужны запрос, подтверждение и причина решения.');
      event(t,'return_rejected',t.acceptingOwnerId,'Возврат отклонён: '+payload.note);t.pendingReturn=null;
    } else if(kind==='submit') {
      if(t.status!=='in_progress'||t.pendingReturn||!text(payload.evidence).trim())throw Error('Опишите результат; запрос возврата должен быть закрыт.');
      t.status='review';t.reworkNote=null;t.submission={submittedAt:at,evidence:payload.evidence,submittedFor:t.assigneeId};event(t,'submitted',t.assigneeId,'Результат передан на приёмку: '+payload.evidence);
    } else if(kind==='accept') {
      if(t.status!=='review'||!payload.confirmed)throw Error('Подтвердите приёмку результата.');
      t.status='done';t.completedAt=at;event(t,'accepted',t.acceptingOwnerId,'Результат принят'+(payload.note?': '+payload.note:'.'));
    } else if(kind==='rework') {
      if(t.status!=='review'||!text(payload.note).trim())throw Error('Укажите, что необходимо доработать.');
      t.status='in_progress';event(t,'rework',t.acceptingOwnerId,'Возвращено на доработку: '+payload.note);t.reworkNote=payload.note;
    } else throw Error('Неизвестное действие с задачей.');
    return t;
  };
  function operationSave(action) {
    const t=currentTask();if(!t)return false;const mode=M.context.mode;
    if(action!==mode+'-save')return false;
    let kind=mode,payload={};
    if(mode==='claim'){payload={personId:val('assignee'),confirmed:checked('confirm'),note:val('note')};if(!data.people.some(p=>p.id===payload.personId))return error('Выберите исполнителя.','assignee');if(!payload.confirmed)return error('Подтвердите согласие сотрудника.','confirm');}
    if(mode==='return'){kind='request-return';payload={reason:val('reason'),remainingWork:val('remaining')};if(!payload.reason)return error('Укажите причину возврата.','reason');if(!payload.remainingWork)return error('Опишите остаток работы.','remaining');}
    if(['approve-return','reject-return','accept','rework'].includes(mode)){payload={note:val('decision'),confirmed:checked('confirm')};if(mode!=='rework'&&!payload.confirmed)return error('Подтвердите решение принимающего результат.','confirm');if(['reject-return','rework'].includes(mode)&&!payload.note)return error('Поясните решение.','decision');}
    if(mode==='submit'){payload={evidence:val('evidence')};if(!payload.evidence)return error('Опишите результат и способ проверки.','evidence');}
    for(const value of Object.values(payload))if(typeof value==='string'&&value.length>6000)return error('Сократите текст до 6000 символов.');
    const messages={claim:'Исполнитель назначен.',return:'Запрос возврата сохранён. Ответственность пока остаётся у исполнителя.','approve-return':'Задача возвращена на биржу. Ожидание начинается заново.','reject-return':'Возврат отклонён. Исполнитель сохранён.',submit:'Результат передан на приёмку.',accept:'Результат принят. Задача завершена.',rework:'Задача возвращена исполнителю на доработку.'};
    return saveTransition(t,live=>M.transition(live,kind,payload),messages[mode]);
  }
  function persist(){if(typeof CB12.persistPreferences==='function')CB12.persistPreferences();}
  M.action = function(action,taskId,el) {
    if(!action.startsWith('market-'))return false;
    const a=action.slice(7);
    if(a==='new'){editor(null);return true;}if(a==='detail'){M.detail(taskId);return true;}if(a==='edit'){editor(taskId);return true;}if(a==='save'){saveEditor();return true;}
    if(a==='tab'){if(Object.hasOwn(STATUSES,taskId)||taskId==='all')M.state.tab=taskId;persist();render();return true;}
    if(a==='reset'){Object.assign(M.state,{tab:'all',query:'',sort:'waiting',streamId:'all',personId:'all'});persist();render();return true;}
    if(['claim','return','approve-return','reject-return','submit','accept','rework'].includes(a)){operation(taskId,a);return true;}
    if(a.endsWith('-save')){operationSave(a);return true;}
    return true;
  };
  M.change = function(e) {
    const target=e.target;
    if(target.id==='cb12m-filter-stream'){M.state.streamId=['all','cluster',...data.current.streams.map(s=>s.id)].includes(target.value)?target.value:'all';}
    else if(target.id==='cb12m-filter-person'){M.state.personId=data.people.some(p=>p.id===target.value)?target.value:'all';}
    else if(target.id==='cb12m-filter-sort'){M.state.sort=target.value==='newest'?'newest':'waiting';}
    else return false;
    persist();render();return true;
  };
  M.input = function(e) {
    if(e.target.id!=='cb12m-search')return false;
    M.state.query=e.target.value.slice(0,200);persist();
    const root=document.getElementById('cb12m-results'),tasks=M.filtered();
    if(root)root.innerHTML=tasks.length?`<div class="cb12m-grid">${tasks.map(card).join('')}</div>`:'<div class="cb12m-empty"><h2>Задач не найдено</h2><p>Измените поиск или фильтры.</p></div>';
    const shown=document.querySelector('.cb12m-summary > span:last-child');if(shown)shown.textContent='Показано '+tasks.length;return true;
  };
  M.dirty = () => !!document.getElementById('cb12m-form') && UX11.modalDirty();
  M.time = {parse,date,dateFull};
})();
