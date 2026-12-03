/* v0.12 integration. The existing v3 data key stays the source of local data. */
window.CB12 = {
  version: '0.12', preferencesKey: STORAGE + '-preferences-v012',
  preferencesAvailable: true, importing: false, lastPreferenceJSON: '',
  initialHash: location.hash, previousRoute: '',
  guard(next) { if (!UX11.bypass && UX11.dirty()) UX11.ask(next); else next(); },
  eventIds: new Set(),
  trackEvents() {
    for (const list of [data.goalEvents, data.transferEvents])
      for (const event of list || []) if (event.id) this.eventIds.add(event.id);
  },
  markNewEvents() {
    for (const list of [data.goalEvents, data.transferEvents])
      for (const event of list || []) if (event.id && !this.eventIds.has(event.id)) {
        if (event.actor === 'Егор К.') event.actor = 'Локальная запись';
        event.identityVerified = false;
      }
  },
  normalize(d) {
    if (this.market) this.market.normalize(d);
    if (this.assignments && this.assignments.normalize) this.assignments.normalize(d);
    return d;
  },
  validate(d) {
    if (this.market) this.market.validate(d);
    if (this.assignments && this.assignments.validate) this.assignments.validate(d);
    return d;
  },
  snapshotPreferences() {
    const pick = (obj, keys) => Object.fromEntries(keys.map(k => [k, obj[k]]));
    return {
      version: 1, route: routeFor5(),
      ui: pick(ui, ['version','perspective','scopeStream','scopeTeam','scopeLinks','goalQuarter','goalStream','goalTeam','goalPerson','goalFilter','goalQuery','goalTab','disc','query']),
      initiatives: pick(c9, ['page','query','stage','priority','owner','system','stream','metric','sort','filters']),
      market: this.market ? pick(this.market.state, ['tab','query','sort','streamId','personId']) : {},
      structure: {peopleView:v5.peopleView, goalView:v5.goalView,goalKind:v5.goalKind},
      gantt: {scale:c10.scale,group:c10.group}
    };
  },
  persistPreferences() {
    if (this.restoring || !this.started) return;
    const text = JSON.stringify(this.snapshotPreferences());
    if (text === this.lastPreferenceJSON) return;
    try { CBStorage.setItem(this.preferencesKey, text); this.lastPreferenceJSON=text; this.preferencesAvailable=true; }
    catch (_e) { this.preferencesAvailable=false; }
  },
  restorePreferences() {
    this.restoring=true;
    let p={};
    try { p=JSON.parse(CBStorage.getItem(this.preferencesKey)||'{}'); }
    catch (_e) { this.preferencesAvailable=false; }
    const one=(value,allowed,fallback)=>allowed.includes(value)?value:fallback;
    const str=(value,fallback='')=>typeof value==='string'?value.slice(0,240):fallback;
    if (p && p.version===1) {
      const u=p.ui||{}, streams=data.current.streams.map(s=>s.id), teams=data.current.teams.map(t=>t.id), people=data.people.map(p=>p.id);
      ui.version=one(u.version,['current','future'],'current');
      ui.perspective=one(u.perspective,['cluster','stream','team'],'cluster');
      const scopeStreams=data[ui.version].streams.map(s=>s.id);
      ui.scopeStream=one(u.scopeStream,scopeStreams,scopeStreams[0]||'');
      const scopeTeams=data[ui.version].teams.filter(t=>t.streamId===ui.scopeStream).map(t=>t.id);
      ui.scopeTeam=one(u.scopeTeam,scopeTeams,scopeTeams[0]||'');
      ui.scopeLinks=!!u.scopeLinks;
      ui.goalQuarter=/^\d{4}-Q[1-4]$/.test(u.goalQuarter)?u.goalQuarter:qKey();
      ui.goalStream=one(u.goalStream,['all','none',...streams],'all');
      const goalTeams=data.current.teams.filter(t=>ui.goalStream==='all'||t.streamId===ui.goalStream).map(t=>t.id);
      ui.goalTeam=one(u.goalTeam,['all',...goalTeams],'all');
      ui.goalPerson=one(u.goalPerson,['',...people],'');
      ui.goalFilter=one(u.goalFilter,['all','active','done','attention','unassigned','nostream','nogGoals','no-main','cancelled'],'all');
      ui.goalQuery=str(u.goalQuery); ui.query=str(u.query); ui.goalTab=one(u.goalTab,['streams','assign','people','summary'],'streams');
      ui.disc=one(u.disc,['Все направления',...data.disciplines],'Все направления');
      const i=p.initiatives||{};
      c9.page=one(i.page,Object.keys(C9_PAGES),'registry'); c9.query=str(i.query);
      c9.stage=one(i.stage,['all',...Object.keys(C9_STATUS)],'all'); c9.priority=one(i.priority,['all',...Object.keys(C9_PRIORITY)],'all');
      c9.owner=one(i.owner,['all','none',...people],'all'); c9.stream=one(i.stream,['all','',...streams],'all');
      c9.system=one(i.system,['all',...new Set(data.initiatives.flatMap(x=>x.systems||[]))],'all');
      c9.metric=one(i.metric,['all','active','attention','upcoming','stale','owner'],'active');
      c9.sort=one(i.sort,['urgency','deadline','priority','updated'],'urgency'); c9.filters=!!i.filters;
      const m=p.market||{};
      if(this.market) Object.assign(this.market.state,{
        tab:one(m.tab,['open','in_progress','review','done','all'],'open'),query:str(m.query),
        sort:one(m.sort,['waiting','newest'],'waiting'),streamId:one(m.streamId,['all','cluster',...streams],'all'),personId:one(m.personId,['all',...people],'all')
      });
      const s=p.structure||{};
      v5.peopleView=one(s.peopleView,['structure','transfers','people','products','responsibilities','analytics','settings'],'structure');
      v5.goalView=one(s.goalView,['streams','assign','people','summary'],'streams');
      v5.goalKind=one(s.goalKind,['all','main','additional'],'all');
      const gantt=p.gantt||{};c10.scale=one(gantt.scale,['fit','days','weeks','months'],'fit');c10.group=one(gantt.group,['stream','owner','none'],'stream');
      this.savedRoute=typeof p.route==='string' && /^#\/(people|goals|initiatives|market)(\/[-a-z]+)?$/.test(p.route)?p.route:'';
    }
    this.restoring=false;
  },
  exportObject() {
    const out=this.baseExport(); out.uiVersion=this.version;
    out.data.marketTasks=clone(data.marketTasks||[]);
    return out;
  },
  async importFile(input) {
    const file=input.files&&input.files[0]; if(!file||this.importing)return;
    this.importing=true;
    try {
      if(file.size>15*1024*1024)throw Error('Файл больше 15 МБ.');
      const next=validateImport5(JSON.parse(await file.text()));
      if(!confirm('Импорт заменит рабочие данные этого браузера, включая биржу задач. Продолжить?'))return;
      if(v5.storageConflict)throw Error('Данные изменились в другой вкладке. Сначала обнови страницу.');
      CBStorage.setItem(STORAGE+'-before-import-v012',JSON.stringify(data));
      if(!UX11.commit(()=>{data=next;},'Данные импортированы вместе с целями, назначениями и биржей.'))return;
      if(this.assignments)this.assignments.discard();
      closeModal(); c9CloseDrawer(true); ui.inspectorOpen=false; ui.goalSelected=null; ui.selection=null;
      ui.version='current'; ui.view='structure'; v5.module='people'; v5.peopleView='structure'; v5.focus=false;
      this.trackEvents(); this.reconcilePreferences(); render();
    } catch(e) { toast('Импорт не выполнен: '+e.message); }
    finally { input.value='';this.importing=false; }
  },
  reconcilePreferences() {
    const streams=new Set(data.current.streams.map(s=>s.id)),teams=new Set(data.current.teams.map(t=>t.id)),people=new Set(data.people.map(p=>p.id));
    if(!['all','none'].includes(ui.goalStream)&&!streams.has(ui.goalStream))ui.goalStream='all';
    if(ui.goalTeam!=='all'&&!teams.has(ui.goalTeam))ui.goalTeam='all';
    if(ui.goalPerson&&!people.has(ui.goalPerson))ui.goalPerson='';
    if(c9.stream!=='all'&&c9.stream!==''&&!streams.has(c9.stream))c9.stream='all';
    if(!['all','none'].includes(c9.owner)&&!people.has(c9.owner))c9.owner='all';
    if(this.market){const m=this.market.state;if(!['all','cluster'].includes(m.streamId)&&!streams.has(m.streamId))m.streamId='all';if(m.personId!=='all'&&!people.has(m.personId))m.personId='all';}
  },
  decorate() {
    document.body.classList.add('cb12');
    document.querySelectorAll('.left-bottom .user-mini').forEach(n=>n.remove());
    document.querySelectorAll('.portal-version-tag').forEach(n=>n.textContent='v0.12 · Данные в этом браузере');
    document.querySelectorAll('.v5-phone-brand small').forEach(n=>n.textContent='v0.12');
    document.querySelectorAll('.c10-count[title]').forEach(n=>{if(n.title.startsWith('Версия реально загруженного'))n.textContent='v0.12';});
    document.title='ClusterBoard 0.12 · '+(WORKSPACES6[v5.module]||WORKSPACES6.people).title;
    const title=document.querySelector('[data-v5="nav"][data-page="assign"] span');if(title)title.textContent='Назначение целей';
    this.persistPreferences(); window.CBRecovery.showStorage();
  },
  marketShell() {
    const title=WORKSPACES6.market.title;
    return `<div class="app v05 v06 c9-app module-market inspector-collapsed"><aside class="left" aria-label="Разделы портала"><div class="brand"><span class="brand-mark">${ico('layers',21)}</span><div>ClusterBoard<small>Управление кластером</small></div></div><div class="workspace-switcher"><div class="workspace-switcher-label">РАБОЧИЕ РАЗДЕЛЫ</div>${portalModules5()}</div><nav class="nav"><div class="nav-label">БИРЖА ЗАДАЧ</div><button class="nav-btn active" data-cb12="market-home">${ico('briefcase',18)}<span>Задачи и ответственность</span></button><button class="nav-btn" data-v5="export">${ico('download',18)}<span>Экспорт JSON</span></button></nav><div class="left-bottom"><div class="portal-version-tag">v0.12 · Данные в этом браузере</div></div></aside><header class="topbar">${isMobile()?`<div class="v5-phone-brand"><span class="brand-mark">${ico('layers',17)}</span>ClusterBoard <small>v0.12</small></div>${portalModules5()}`:`<div class="section-location"><span class="section-location-icon">${ico('briefcase',17)}</span><span class="section-location-text"><b>${title}</b><span>Задачи, исполнители и результат</span></span></div>`}<div class="portal-save-state"><i></i> Сохранено в этом браузере</div><div class="top-actions"><button class="btn icon-only" data-v5="menu" aria-label="Действия и данные">${ico('more',18)}</button></div></header><main class="workspace" id="cb12-market-workspace"><div class="workspace-inner">${this.market.render()}</div></main><nav class="mobile-nav cb12-market-bottom" aria-label="Действия биржи"><button data-cb12="market-home">${ico('briefcase',21)}<span>Биржа</span></button><button data-cb12="market-new">${ico('plus',21)}<span>Новая задача</span></button><button data-v5="menu">${ico('menu',21)}<span>Данные</span></button></nav></div>`;
  }
};
