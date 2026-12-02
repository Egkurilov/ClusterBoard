/* Structure depth: declarations only. Loaded in the same script after app.js. */
function structureDataset() { return data(); }
function structurePerson(id) { return structureDataset().people.find(function(p) { return p.id === id; }) || { id:id, name:'Не назначен', role:'' }; }
function structureScope() { return state.scope || { streamId:'all', teamId:'all', personId:'all' }; }
function structureScopeTeams(ignoreSearch) {
  var d=structureDataset(), scope=structureScope(), q=ignoreSearch?'':String(state.search||'').trim().toLocaleLowerCase('ru');
  return d.teams.filter(function(t) {
    if(scope.streamId!=='all' && t.streamId!==scope.streamId) return false;
    if(scope.teamId!=='all' && t.id!==scope.teamId) return false;
    if(scope.personId!=='all' && !d.positions.some(function(p){return p.teamId===t.id && p.personId===scope.personId;}) && t.leadPersonId!==scope.personId) return false;
    if(!q) return true;
    var s=d.streams.find(function(x){return x.id===t.streamId;});
    if((t.name+' '+(s?s.name:'')).toLocaleLowerCase('ru').includes(q)) return true;
    if(d.positions.some(function(x){var p=structurePerson(x.personId);return x.teamId===t.id && x.personId && (p.name+' '+p.role).toLocaleLowerCase('ru').includes(q);})) return true;
    return d.products.some(function(p){return p.teamIds.includes(t.id) && (p.name+' '+p.ownerIds.map(function(id){return structurePerson(id).name;}).join(' ')).toLocaleLowerCase('ru').includes(q);});
  });
}
function structureDepthContext() {
  var d=structureDataset(), scope=structureScope(), teams=structureScopeTeams(true), team=d.teams.find(function(t){return t.id===scope.teamId;});
  var sid=team?team.streamId:scope.streamId;
  var streamRow=d.streams.find(function(s){return s.id===sid;}) || d.streams.find(function(s){return teams.some(function(t){return t.streamId===s.id;});}) || d.streams[0] || null;
  var teamRow=team || teams.find(function(t){return !streamRow || t.streamId===streamRow.id;}) || null;
  return {depth:['cluster','stream','team'].includes(state.structureDepth)?state.structureDepth:'cluster',stream:streamRow,team:teamRow};
}
function structureVisibleTeams() {
  var c=structureDepthContext(), teams=structureScopeTeams(false);
  if(c.depth==='stream') return teams.filter(function(t){return c.stream && t.streamId===c.stream.id;});
  if(c.depth==='team') return teams.filter(function(t){return c.team && t.id===c.team.id;});
  return teams;
}
function structureTeamPositions(id) { return structureDataset().positions.filter(function(p){return p.teamId===id;}); }
function structureTeamProducts(id) { return structureDataset().products.filter(function(p){return p.teamIds.includes(id);}); }
function structurePeopleInTeams(teams, applyPersonFilter) {
  var ids=new Set(teams.map(function(t){return t.id;})), scope=structureScope();
  var peopleIds=new Set(structureDataset().positions.filter(function(p){return ids.has(p.teamId)&&p.personId;}).map(function(p){return p.personId;}));
  teams.forEach(function(t){if(t.leadPersonId)peopleIds.add(t.leadPersonId);});
  return structureDataset().people.filter(function(p){return peopleIds.has(p.id) && (!applyPersonFilter || scope.personId==='all' || p.id===scope.personId);});
}
function structureStats(teams) {
  var d=structureDataset(), scope=structureScope(), ids=new Set(teams.map(function(t){return t.id;}));
  var positions=d.positions.filter(function(p){return ids.has(p.teamId);});
  var people=structurePeopleInTeams(teams,true);
  var occupied=positions.filter(function(p){return p.personId && (scope.personId==='all'||p.personId===scope.personId);});
  var products=d.products.filter(function(p){return p.teamIds.some(function(id){return ids.has(id);});});
  return {people:people.length,teams:teams.length,products:products.length,vacancies:positions.filter(function(p){return p.vacant;}).length,fte:occupied.reduce(function(n,p){return n+(Number(p.load)||0);},0)/100};
}
function structureFte(n) { return Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2}); }
function structurePersistRender() { if(typeof persistPreferences==='function')persistPreferences(); render(); }
function structureNavigate(depth,id) {
  var d=structureDataset(); state.scope=Object.assign({streamId:'all',teamId:'all',personId:'all'},state.scope||{});
  if(depth==='cluster') { state.scope.streamId='all'; state.scope.teamId='all'; }
  if(depth==='stream') {
    var s=d.streams.find(function(x){return x.id===id;});
    if(!s) { var oldTeam=d.teams.find(function(t){return t.id===state.scope.teamId;}); s=d.streams.find(function(x){return x.id===(oldTeam?oldTeam.streamId:state.scope.streamId);}) || structureDepthContext().stream; }
    if(!s) return false;
    state.scope.streamId=s.id; state.scope.teamId='all';
  }
  if(depth==='team') {
    var t=d.teams.find(function(x){return x.id===id;}) || structureDepthContext().team;
    if(!t) return false;
    state.scope.streamId=t.streamId; state.scope.teamId=t.id;
  }
  state.structureDepth=depth;
  if(typeof closeModal==='function')closeModal(true);
  if(typeof location!=='undefined' && location.hash!=='#/structure')location.hash='#/structure';
  structurePersistRender(); if(typeof window!=='undefined'&&typeof window.scrollTo==='function')window.scrollTo(0,0); return true;
}
function handleStructureAction(action,id) {
  if(action==='structure-depth') { structureNavigate(id); return true; }
  if(action==='structure-open-stream'||action==='structure-back-stream') { structureNavigate('stream',id); return true; }
  if(action==='structure-open-team'||action==='team-detail') { structureNavigate('team',id); return true; }
  if(action==='structure-back-cluster') { structureNavigate('cluster'); return true; }
  if(action==='structure-view') { if(['teams','people','map'].includes(id))state.structureView=id; structurePersistRender(); return true; }
  if(action==='structure-clear-search') { state.search=''; structurePersistRender(); return true; }
  return false;
}
function handleStructureChange(e) {
  if(e.target.id!=='dataset-select') return false;
  if(!['standard','sparse','skewed'].includes(e.target.value)) return true;
  state.dataset=e.target.value; state.search='';
  state.scope=Object.assign({streamId:'all',teamId:'all',personId:'all'},state.scope||{});
  var d=structureDataset();
  if(!d.streams.some(function(s){return s.id===state.scope.streamId;}))state.scope.streamId='all';
  if(!d.teams.some(function(t){return t.id===state.scope.teamId;}))state.scope.teamId='all';
  if(!d.people.some(function(p){return p.id===state.scope.personId;}))state.scope.personId='all';
  var t=d.teams.find(function(t){return t.id===state.scope.teamId;});
  if(t)state.scope.streamId=t.streamId;
  if(state.structureDepth==='stream'&&state.scope.streamId==='all') {
    var nextStream=structureDepthContext().stream;
    if(nextStream)state.scope.streamId=nextStream.id;
  }
  if(state.structureDepth==='team'&&state.scope.teamId==='all') {
    var nextTeam=structureScopeTeams(true)[0];
    if(nextTeam) { state.scope.streamId=nextTeam.streamId; state.scope.teamId=nextTeam.id; }
  }
  structurePersistRender(); return true;
}
function structureBreadcrumb(c) {
  var html='<nav class="structure-breadcrumb" aria-label="Путь в структуре">';
  html+=c.depth==='cluster'?'<strong aria-current="page">Кластер</strong>':btn('Кластер','structure-back-cluster','','link');
  if(c.depth!=='cluster'&&c.stream)html+='<span aria-hidden="true">/</span>'+(c.depth==='stream'?'<strong aria-current="page">'+esc(c.stream.name)+'</strong>':btn(esc(c.stream.name),'structure-back-stream',c.stream.id,'link'));
  if(c.depth==='team'&&c.team)html+='<span aria-hidden="true">/</span><strong aria-current="page">'+esc(c.team.name)+'</strong>';
  return html+'</nav>';
}
function structureDepthBar(c) {
  return '<div class="depth-toolbar"><div class="depth-label">Глубина отображения</div><div class="depth-switch" role="group" aria-label="Глубина отображения">'+[['cluster','Кластер','map'],['stream','Стрим','layers'],['team','Команда','people']].map(function(x){return '<button type="button" data-action="structure-depth" data-id="'+x[0]+'" class="'+(c.depth===x[0]?'active':'')+'" aria-pressed="'+(c.depth===x[0]?'true':'false')+'">'+icon(x[2])+x[1]+'</button>';}).join('')+'<span class="depth-saved scope-save '+(state.persistence==='unavailable'?'unavailable':'')+'">'+icon(state.persistence==='unavailable'?'alert':'check')+(state.persistence==='unavailable'?'Только на время сеанса':'Выбор сохраняется')+'</span></div></div>';
}
function structureSummary(teams,c) {
  var s=structureStats(teams), name=c.depth==='cluster'?'Обзор кластера':c.depth==='stream'?(c.stream?c.stream.name:'Стрим'):(c.team?c.team.name:'Команда');
  return '<section class="depth-summary" aria-label="Сводка выбранного уровня"><div class="depth-summary-title"><span class="depth-node-icon">'+icon(c.depth==='cluster'?'map':c.depth==='stream'?'layers':'people')+'</span><div><strong>'+esc(name)+'</strong><span>Текущий состав'+(structureScope().personId!=='all'?' · выбран сотрудник':'')+'</span></div></div><div class="depth-metrics"><div><strong>'+s.people+'</strong><span>'+plural(s.people,'сотрудник','сотрудника','сотрудников')+'</span></div><div><strong>'+structureFte(s.fte)+'</strong><span>занятых FTE</span></div><div><strong>'+s.teams+'</strong><span>'+plural(s.teams,'команда','команды','команд')+'</span></div><div><strong>'+s.products+'</strong><span>'+plural(s.products,'продукт','продукта','продуктов')+'</span></div><div><strong>'+s.vacancies+'</strong><span>'+plural(s.vacancies,'вакансия','вакансии','вакансий')+'</span></div></div></section>';
}
function structureTeamCard(t,expanded) {
  var positions=structureTeamPositions(t.id), people=structurePeopleInTeams([t],false), products=structureTeamProducts(t.id), vacancies=positions.filter(function(p){return p.vacant;}).length, scope=structureScope();
  var selected=scope.personId!=='all'?people.find(function(p){return p.id===scope.personId;}):null;
  var members=expanded?people:[];
  return '<button class="depth-team-card" type="button" data-action="structure-open-team" data-id="'+esc(t.id)+'"><div class="depth-card-heading"><h3>'+esc(t.name)+'</h3><span class="team-size">'+people.length+' чел.</span></div><div class="depth-team-lead">'+(t.leadPersonId?avatar(structurePerson(t.leadPersonId).name)+'<span>Тимлид · '+esc(structurePerson(t.leadPersonId).name)+'</span>':badge('Тимлид не назначен','amber'))+'</div>'+(members.length?'<div class="depth-members-preview">'+members.map(function(p){return '<div>'+avatar(p.name)+'<span><strong>'+esc(p.name)+'</strong><small>'+esc(p.role)+'</small></span></div>';}).join('')+'</div>':'')+(selected?'<div class="depth-person-match">'+icon('search')+'<span>'+esc(selected.name)+' · '+positions.filter(function(p){return p.personId===selected.id;}).reduce(function(n,p){return n+p.load;},0)+'%</span></div>':'')+'<div class="depth-card-foot"><span>'+icon('layers')+' '+(products.length?products.length+' '+plural(products.length,'продукт','продукта','продуктов'):'Продукты не указаны')+'</span><span>'+(vacancies?badge(vacancies+' '+plural(vacancies,'вакансия','вакансии','вакансий'),'amber'):new Set(products.flatMap(function(p){return p.ownerIds;})).size+' '+plural(new Set(products.flatMap(function(p){return p.ownerIds;})).size,'владелец','владельца','владельцев'))+'</span></div><span class="depth-card-cta">Открыть команду</span></button>';
}
function structureStreamSection(s,teams,expanded) {
  var stats=structureStats(teams);
  return '<section class="depth-stream-column"><header class="depth-stream-header"><button type="button" class="depth-stream-button" data-action="structure-open-stream" data-id="'+esc(s.id)+'"><span><h2>'+esc(s.name)+'</h2><small>'+stats.people+' '+plural(stats.people,'человек','человека','человек')+' · '+teams.length+' '+plural(teams.length,'команда','команды','команд')+'</small></span>'+icon('layers')+'</button><div class="depth-stream-lead">'+(s.leadPersonId?'Лидер · '+esc(structurePerson(s.leadPersonId).name):'Лидер стрима не назначен')+'</div></header><div class="depth-stream-teams">'+teams.map(function(t){return structureTeamCard(t,expanded);}).join('')+'</div></section>';
}
function structureOverview(teams,c) {
  var d=structureDataset();
  if(c.depth==='team')return structureTeamOverview(teams[0]);
  if(c.depth==='stream')return '<div class="depth-stream-intro"><div><h2>Команды стрима</h2><p>'+(c.stream&&c.stream.leadPersonId?'Лидер стрима · '+esc(structurePerson(c.stream.leadPersonId).name):'Лидер стрима пока не назначен')+'</p></div><span class="fine">Выберите команду, чтобы раскрыть состав и продукты</span></div><div class="depth-team-grid">'+teams.map(function(t){return structureTeamCard(t,d.people.length<=20);}).join('')+'</div>';
  return '<div class="depth-streams-grid">'+d.streams.map(function(s){var ts=teams.filter(function(t){return t.streamId===s.id;});return ts.length?structureStreamSection(s,ts,d.people.length<=20):'';}).join('')+'</div>';
}
function structurePersonRow(p,team) {
  var positions=structureDataset().positions.filter(function(x){return x.personId===p.id&&(!team||x.teamId===team.id);}), load=positions.reduce(function(n,x){return n+Number(x.load||0);},0);
  var all=structureDataset().positions.filter(function(x){return x.personId===p.id;});
  return '<div class="depth-person-row"><div class="depth-person-main">'+avatar(p.name,true)+'<div><button class="table-btn" data-action="person-detail" data-id="'+esc(p.id)+'"><strong>'+esc(p.name)+'</strong></button><span>'+esc(p.role)+'</span>'+(all.length>1?'<small>'+all.map(function(x){var t=structureDataset().teams.find(function(t){return t.id===x.teamId;});return esc(t?t.name:'Без команды')+' '+x.load+'%';}).join(' · ')+'</small>':'')+'</div></div><div class="depth-person-tail">'+badge(load+'%','blue')+btn('Карточка','person-detail',p.id,'small')+'</div></div>';
}
function structureProductCard(p) {
  return '<article class="depth-product-card"><div class="depth-product-title">'+icon('layers')+'<h3>'+esc(p.name)+'</h3></div><span class="depth-field-label">'+plural(p.ownerIds.length,'Владелец продукта','Владельцы продукта','Владельцы продукта')+'</span>'+(p.ownerIds.length?'<div class="depth-owner-list">'+p.ownerIds.map(function(id){var personRow=structurePerson(id);return '<button type="button" class="depth-owner" data-action="person-detail" data-id="'+esc(id)+'">'+avatar(personRow.name)+'<span>'+esc(personRow.name)+'</span></button>';}).join('')+'</div>':badge('Владелец не назначен','amber'))+'</article>';
}
function structureTeamOverview(team) {
  if(!team)return structureEmpty();
  var products=structureTeamProducts(team.id), people=structurePeopleInTeams([team],true), all=structurePeopleInTeams([team],false), vacancies=structureTeamPositions(team.id).filter(function(p){return p.vacant;});
  return '<section class="depth-team-context"><div class="depth-team-owner"><span class="depth-field-label">Тимлид команды</span>'+(team.leadPersonId?'<div class="person-inline">'+avatar(structurePerson(team.leadPersonId).name,true)+'<strong>'+esc(structurePerson(team.leadPersonId).name)+'</strong></div>':badge('Не назначен','amber'))+'</div><p>Тимлид отвечает за техническую работу команды. Владельцы продуктов показаны отдельно у каждого продукта.</p></section><div class="depth-team-detail-grid"><section class="panel"><div class="panel-heading"><div><h2>Сотрудники</h2><p>'+people.length+' '+plural(people.length,'человек','человека','человек')+(people.length!==all.length?' по фильтру · '+all.length+' в команде':' в команде')+'</p></div>'+badge('Текущий состав','blue')+'</div><div class="depth-person-list">'+people.map(function(p){return structurePersonRow(p,team);}).join('')+'</div>'+(vacancies.length?'<div class="depth-vacancy-row">'+icon('people')+'<div><strong>'+vacancies.length+' '+plural(vacancies.length,'открытая вакансия','открытые вакансии','открытых вакансий')+'</strong><p>Отдельные позиции в плане команды; не увеличивают число сотрудников.</p></div></div>':'')+'</section><section class="panel"><div class="panel-heading"><div><h2>Продукты и владельцы</h2><p>'+products.length+' '+plural(products.length,'продукт','продукта','продуктов')+'</p></div>'+icon('layers')+'</div><div class="depth-products-list">'+(products.length?products.map(structureProductCard).join(''):'<div class="depth-inline-empty">'+icon('layers')+'<h3>Продукты пока не указаны</h3><p>Состав команды остается доступен. Связи с продуктами можно добавить при уточнении структуры.</p></div>')+'</div></section></div>';
}
function structurePeopleView(teams,c) {
  var d=structureDataset(), scope=structureScope(), ids=new Set(teams.map(function(t){return t.id;})), q=String(state.search||'').trim().toLocaleLowerCase('ru');
  var ps=structurePeopleInTeams(teams,true);
  if(c.depth==='cluster'&&scope.streamId==='all'&&scope.teamId==='all') {
    var present=new Set(ps.map(function(p){return p.id;}));
    d.people.filter(function(p){return !d.positions.some(function(x){return x.personId===p.id;})&&(scope.personId==='all'||p.id===scope.personId);}).forEach(function(p){if(!present.has(p.id))ps.push(p);});
  }
  if(q)ps=ps.filter(function(p){return (p.name+' '+p.role).toLocaleLowerCase('ru').includes(q)||d.positions.some(function(x){var t=d.teams.find(function(t){return t.id===x.teamId;});return x.personId===p.id&&ids.has(x.teamId)&&t&&t.name.toLocaleLowerCase('ru').includes(q);});});
  if(!ps.length)return structureEmpty();
  return '<section class="panel"><div class="panel-heading"><div><h2>Сотрудники выбранного уровня</h2><p>'+ps.length+' '+plural(ps.length,'человек','человека','человек')+' · каждое имя показано один раз</p></div>'+icon('people')+'</div><div class="depth-people-table table-wrap hide-phone"><table><thead><tr><th>Сотрудник</th><th>Роль</th><th>Команда и доля</th><th></th></tr></thead><tbody>'+ps.map(function(p){var positions=d.positions.filter(function(x){return x.personId===p.id&&ids.has(x.teamId);});return '<tr><td><button class="table-btn person-inline" data-action="person-detail" data-id="'+esc(p.id)+'">'+avatar(p.name)+'<strong>'+esc(p.name)+'</strong></button></td><td>'+esc(p.role)+'</td><td>'+(positions.length?positions.map(function(x){var t=d.teams.find(function(t){return t.id===x.teamId;});return '<button class="table-btn depth-assignment" data-action="structure-open-team" data-id="'+esc(x.teamId)+'">'+esc(t?t.name:'Без команды')+' <span>'+x.load+'%</span></button>';}).join(''):badge('Без назначения','amber'))+'</td><td>'+btn('Карточка','person-detail',p.id,'small')+'</td></tr>';}).join('')+'</tbody></table></div><div class="depth-people-mobile">'+ps.map(function(p){return structurePersonRow(p,c.depth==='team'?c.team:null);}).join('')+'</div></section>';
}
function structureMapView(teams,c) {
  if(c.depth==='team') {
    var t=teams[0];
    return '<div class="depth-map-explainer">'+icon('map')+'<span>Команда → сотрудники и продукты. Владение продуктом отделено от технического руководства.</span></div>'+structureTeamOverview(t);
  }
  var d=structureDataset(), groups=c.depth==='stream'?(c.stream?[c.stream]:[]):d.streams.filter(function(s){return teams.some(function(t){return t.streamId===s.id;});});
  return '<div class="depth-map"><div class="depth-map-root">'+icon(c.depth==='cluster'?'map':'layers')+'<strong>'+esc(c.depth==='cluster'?'Кластер цифровых продуктов':c.stream?c.stream.name:'Стрим')+'</strong></div><div class="depth-map-grid '+(groups.length===1?'single':'')+'">'+groups.map(function(s){var ts=teams.filter(function(t){return t.streamId===s.id;});return '<section class="depth-map-branch">'+(c.depth==='cluster'?'<button class="depth-map-stream" data-action="structure-open-stream" data-id="'+esc(s.id)+'">'+icon('layers')+esc(s.name)+'</button>':'')+'<div class="depth-map-children">'+ts.map(function(t){return structureTeamCard(t,false);}).join('')+'</div></section>';}).join('')+'</div></div>';
}
function structureEmpty() {
  return '<section class="panel"><div class="empty">'+icon('search')+'<h3>В этом контексте ничего не найдено</h3><p>Уточните стрим, команду или сотрудника в общих фильтрах.'+(state.search?' Можно также очистить поиск по структуре.':'')+'</p>'+(state.search?btn('Очистить поиск','structure-clear-search','','soft'):'')+'</div></section>';
}
function structurePage() {
  var d=structureDataset(), c=structureDepthContext(), teams=structureVisibleTeams(), title='Люди и команды', sub=c.depth==='cluster'?'Кластер целиком: стримы, команды и ответственность.':c.depth==='stream'?'Команды выбранного стрима. Откройте любую, чтобы увидеть людей и продукты.':'Сотрудники, техническое руководство и владельцы продуктов команды.';
  var views=[['teams','Обзор','grid'],['people','Сотрудники','list'],['map','Связи','map']];
  var anyMissing=teams.some(function(t){return !t.leadPersonId||!structureTeamProducts(t.id).length;});
  return pageHead(title,sub,btn('План изменений','future','','','layers'))+structureDepthBar(c)+structureBreadcrumb(c)+'<div class="toolbar structure-display-toolbar"><div class="segments" role="group" aria-label="Представление структуры">'+views.map(function(x){return '<button type="button" data-action="structure-view" data-id="'+x[0]+'" class="'+(state.structureView===x[0]?'active':'')+'" aria-pressed="'+(state.structureView===x[0]?'true':'false')+'">'+icon(x[2])+x[1]+'</button>';}).join('')+'</div><div class="toolbar-right"><label class="input-search">'+icon('search')+'<input id="structure-search" placeholder="Человек, команда или продукт" value="'+esc(state.search||'')+'" aria-label="Найти в структуре"></label><select class="select" id="dataset-select" aria-label="Синтетический набор"><option value="standard" '+(state.dataset==='standard'?'selected':'')+'>140 человек</option><option value="sparse" '+(state.dataset==='sparse'?'selected':'')+'>12 человек · разреженный</option><option value="skewed" '+(state.dataset==='skewed'?'selected':'')+'>140 · неравномерный</option></select></div></div>'+structureSummary(teams,c)+(anyMissing&&c.depth!=='team'?'<div class="callout amber depth-missing">'+icon('alert')+'<p>В выбранном составе есть команды без тимлида или указанных продуктов. Эти места отмечены в карточках; вакансии учитываются отдельно.</p></div>':'')+(teams.length?(state.structureView==='people'?structurePeopleView(teams,c):state.structureView==='map'?structureMapView(teams,c):structureOverview(teams,c)):state.structureView==='people'?structurePeopleView(teams,c):structureEmpty())+'<p class="screen-note">'+(state.persistence==='unavailable'?'Настройки сохранятся только на время сеанса.':'Уровень и фильтры сохраняются в этом браузере.')+' Сотрудник с несколькими назначениями считается один раз; FTE складываются из долей назначений. Данные демонстрационные.</p>';
}
function teamDetail(id) { structureNavigate('team',id); }
