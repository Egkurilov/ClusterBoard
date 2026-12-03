/* Integrate modules before the original first render and save. */
(function () {
  'use strict';
  WORKSPACES6.market={title:'Биржа задач',icon:'briefcase',subtitle:'Постановка · ответственность · результат',card:'Задачи и исполнители',pages:{market:'Биржа задач'}};
  WORKSPACES6.goals.pages.assign='Назначение целей';
  const routeBase=routeFor5,applyBase=applyRoute5,navigateBase=navigate5,renderBase=render;
  routeFor5=function(){return ui.view==='market'?'#/market/tasks':routeBase();};
  applyRoute5=function(hash){
    if(/^#\/?market(?:\/|$)/.test(hash||'')){ui.view='market';v5.module='market';v5.focus=false;ui.inspectorOpen=false;c9.presentation=null;return;}
    if(ui.view==='market'){ui.view=v5.peopleView||'structure';v5.module='people';}
    applyBase(hash);
  };
  navigate5=function(module,page){
    if(module==='market'){
      CB12.guard(()=>{closeModal();c9CloseDrawer(true);if(v5.module==='people')v5.peopleView=ui.view;if(v5.module==='goals')v5.goalView=ui.goalTab;
        ui.view='market';v5.module='market';v5.focus=false;ui.inspectorOpen=false;c9.presentation=null;render();});return;
    }
    if(ui.view==='market'){closeModal();ui.view=v5.peopleView||'structure';v5.module='people';}
    navigateBase(module,page);
  };
  portalModules5=function(){
    const short={people:'Команды',goals:'Цели',initiatives:'Инициативы',market:'Биржа'};
    return `<div class="portal-modules" role="group" aria-label="Рабочие разделы портала">${Object.entries(WORKSPACES6).map(([key,m])=>`<button class="module-card ${v5.module===key?'active':''}" data-v5="module" data-module="${key}" aria-label="${esc(m.title)}" aria-pressed="${v5.module===key}"><span class="module-card-icon">${ico(m.icon,22)}</span><span class="module-card-copy"><span class="module-card-title"><span class="cb12-long-title">${esc(m.title)}</span><span class="cb12-short-title">${short[key]||esc(m.title)}</span></span><span class="module-card-desc">${esc(m.card)}</span></span></button>`).join('')}</div>`;
  };
  render=function(){
    CB12.normalize(data);
    if(ui.view==='market'){
      v5.module='market';document.body.dataset.workspace='market';syncRoute5();
      const top=document.querySelector('#cb12-market-workspace')?.scrollTop||0;
      document.querySelector('#app').innerHTML=CB12.marketShell();
      const workspace=document.querySelector('#cb12-market-workspace');if(workspace)workspace.scrollTop=top;
      UX11.decorate();
    }else renderBase();
    CB12.previousRoute=routeFor5(); CB12.decorate();
  };
  const refreshBase=c9Refresh;
  c9Refresh=function(){refreshBase();CB12.decorate();};
  const cleanBase=UX11.clean,dirtyBase=UX11.dirty;
  UX11.dirty=function(){return dirtyBase()||!!CB12.assignments?.dirty();};
  UX11.clean=function(){cleanBase();if(CB12.assignments?.dirty())CB12.assignments.discard();};
  const saveBase=save;
  save=function(){if(!CB12.importing)CB12.markNewEvents();const ok=saveBase();if(ok)CB12.trackEvents();return ok;};
  CB12.baseExport=c8ExportObject;
  c8ExportObject=function(){return CB12.exportObject();};
  exportJSON=function(){c9Download('clusterboard-v012-backup.json',JSON.stringify(c8ExportObject(),null,2));toast('Сохранён JSON: структура, продукты, цели, инициативы и биржа задач.');};
  const importBase=validateImport5;
  validateImport5=function(raw){const next=importBase(raw);CB12.normalize(next);CB12.validate(next);return next;};
  const menuBase=menu5;
  menu5=function(){menuBase();const el=document.querySelector('.m-menu-grid');if(!el)return;
    const exp=el.querySelector('[data-v5="export"] small'),imp=el.querySelector('[data-v5="import"] small');
    if(exp)exp.textContent='Структура, продукты, цели, инициативы и биржа задач';
    if(imp)imp.textContent='Экспорт ClusterBoard до v0.12 включительно';
    if(v5.module==='market')el.querySelector('[data-v5="goal-undo"]')?.remove();
    document.querySelectorAll('#modal-layer .transfer-muted').forEach(n=>{if(n.textContent.includes('v0.7'))n.textContent='v0.12 · Данные сохраняются в этом браузере. Серверная синхронизация не подключена.';});
  };
  const gateBase=window.CB11Gate;
  const marketGuardActions=new Set(['market-home','market-new','market-detail','market-edit','market-claim','market-return','market-approve-return','market-reject-return','market-submit','market-accept','market-rework','market-tab','market-reset']);
  function dispatch(action,pid,el){
    if(action==='market-home'){navigate5('market');return;}
    if(action.startsWith('market-'))return CB12.market.action(action,pid,el);
    if(action.startsWith('assign-'))return CB12.assignments.action(action,pid,el);
    if(action.startsWith('editor-'))return CB12.editors.action(action,pid,el);
  }
  window.CB11Gate=function(e){
    const t=e.target;if(!(t instanceof Element))return gateBase(e);
    if(UX11.asking)return gateBase(e);
    if(e.type==='change'&&t.id==='import-file'){UX11.stop(e);void CB12.importFile(t);return;}
    if(e.type==='keydown'&&ui.view==='goals'&&ui.goalTab==='assign'){
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){UX11.stop(e);CB12.assignments.save();return;}
      if(e.key==='Escape'&&CB12.assignments.dirty()){UX11.stop(e);CB12.guard(()=>{CB12.assignments.discard();render();});return;}
    }
    if(e.type==='click'){
      const b=t.closest('[data-cb12]');
      if(b){UX11.stop(e);const a=b.dataset.cb12,invoke=()=>dispatch(a,b.dataset.id||'',b);
        if(marketGuardActions.has(a))CB12.guard(invoke);else invoke();return;}
    }
    if(e.type==='change'||e.type==='input'){
      const name=e.type;
      for(const module of [CB12.assignments,CB12.market,CB12.editors])if(module&&module[name]&&module[name](e)){UX11.stop(e);UX11.status();return;}
    }
    gateBase(e);
    if(e.type==='change'||e.type==='input'||e.type==='click')setTimeout(()=>CB12.persistPreferences(),0);
  };
  window.addEventListener('submit',e=>{
    if(e.target.id!=='cb12m-form')return;e.preventDefault();e.stopImmediatePropagation();
    const button=document.querySelector('#modal-layer .modal-actions .primary[data-cb12]');if(button)button.click();
  },true);
  const decorateBase=UX11.decorate;
  UX11.decorate=function(){decorateBase();if(CB12.started)CB12.decorate();};
  CB12.start=function(){
    CB12.normalize(data);CB12.validate(data);CB12.trackEvents();
    ui.view='structure';ui.version='current';ui.inspectorOpen=false;ui.perspective='cluster';ui.goalCollapsed={};
    CB12.restorePreferences();CB12.started=true;
    applyRoute5(CB12.initialHash||CB12.savedRoute||'#/people/structure');
    render();
    requestAnimationFrame(()=>{
      if(!document.querySelector('#app .app, #app .m7-focus-shell'))throw Error('EMPTY_APP: интерфейс не построен');
      window.CBRecovery.ready();save();CB12.persistPreferences();
    });
  };
})();
