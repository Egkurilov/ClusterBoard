/* v0.12: explicit editing actions over the existing persisted goal/initiative models. */
(function () {
  const api = CB12.editors = {
    goalContext: null,
    goalMode: 'update',
    closed: g => !!g && (['done', 'cancelled', 'replaced', 'archived'].includes(g.status) || !!g.archived || !!g.replacedById || !!g.replacedBy),
    button(text, action, gid, cls = '') {
      return `<button type="button" class="btn ${cls}" data-cb12="editor-${action}" data-id="${esc(gid || '')}">${text}</button>`;
    },
    participantIds(g) { return [...new Set(g.participants || [])].filter(pid => pid !== g.ownerId); },
    count(g) {
      const n = api.participantIds(g).length;
      return n ? n + ' ' + c8Plural(n, 'исполнитель', 'исполнителя', 'исполнителей') : 'Назначить исполнителей';
    },
    mergeGoal(old, parsed) {
      const result = Object.assign({}, old ? clone(old) : {}, parsed);
      if (old) {
        // Editing metadata never silently removes an assignment or its expected-work evidence.
        const participants = [...new Set(old.participants || [])];
        if (old.ownerId && old.ownerId !== result.ownerId && !participants.includes(old.ownerId)) participants.push(old.ownerId);
        result.participants = participants.filter(pid => pid !== result.ownerId);
        result.contributions = clone(old.contributions || {});
        if (old.assignmentArchive) result.assignmentArchive = clone(old.assignmentArchive);
      }
      return result;
    },
    goalReasonErrors(g, next, reason) {
      if (!g || reason.trim()) return [];
      const changed = ['ownerId', 'streamId', 'dueDate', 'quarter'].some(k => (g[k] || '') !== (next[k] || ''));
      return changed ? [{selector:'#ge-comment', message:'Укажи причину смены ответственного, стрима, квартала или срока.'}] : [];
    },
    openGoal(gid, mode) {
      const g = gGet(gid); if (!g) return toast('Цель не найдена.');
      const open = () => {
        closeModal(); if (c9.drawer) c9CloseDrawer(true);
        api.goalContext = {id:gid, revision:JSON.stringify(g)};
        api.goalMode = mode;
        if (ui.view !== 'goals') navigate5('goals', 'streams');
        ui.goalQuarter = g.quarter; ui.goalSelected = gid; ui.inspectorOpen = true;
        render();
        const target = mode === 'edit' ? $('#ge-owner') : $('#ge-progress');
        if (target) { target.focus({preventScroll:true}); target.scrollIntoView({block:'nearest'}); }
      };
      if (UX11.dirty() && !UX11.bypass) UX11.ask(open); else open();
    },
    action(action, gid) {
      if (action === 'editor-goal-update' || action === 'editor-goal-edit') { api.openGoal(gid, action.endsWith('edit') ? 'edit' : 'update'); return true; }
      if (action === 'editor-goal-assign') {
        const open = () => { closeModal(); ui.inspectorOpen = false; c8OpenAssignments(gid); };
        if (UX11.dirty() && !UX11.bypass) UX11.ask(open); else open();
        return true;
      }
      if (action === 'editor-initiative-edit' || action === 'editor-initiative-update') {
        const open = () => { closeModal(); c9CloseDrawer(true); c9Open(gid, action.endsWith('edit') ? 'edit' : 'update'); };
        if (UX11.dirty() && !UX11.bypass) UX11.ask(open); else open();
        return true;
      }
      return false;
    },
    change(e) {
      const t = e.target;
      if (t.id === 'ge-status' && t.value === 'done') {
        const p = $('#ge-progress'); if (p) p.value = '100';
        const range = $('#ge-range'); if (range) range.value = '100';
      }
      if (t.id === 'c9f-status' && t.value === 'done') {
        const p = $('#c9f-progress'); if (p) p.value = '100';
        if (c9.drawer) c9.drawer.draft.progress = 100;
      }
      return false;
    },
    input() { return false; },
    decorate() {
      document.querySelectorAll('.goal-gridrow.header').forEach(row => { const last = row.lastElementChild; if (last) last.textContent = 'Действия'; });
      document.querySelectorAll('.c9-table').forEach(table => {
        table.classList.add('cb12-initiative-table');
        const widths = ['3.5%', '22%', '10%', '12%', '18%', '10%', '10%', '14.5%'];
        table.querySelectorAll('col').forEach((col, i) => { if (widths[i]) col.style.width = widths[i]; });
      });
    }
  };

  // Visible owner control. Multiple assignments have their own screen and cannot be lost in this form.
  const fieldsBefore = goalFormFields;
  goalFormFields = function (g) {
    const host = document.createElement('div'); host.innerHTML = fieldsBefore(g);
    const team = host.querySelector('.c8-formteam');
    if (team) {
      const participants = api.participantIds(g);
      team.outerHTML = `<section class="cb12-goal-ownership" data-c8-picker="ge"><div class="field"><label for="ge-owner">Ответственный за общий результат</label><select id="ge-owner"><option value="">Не назначен · только черновик</option>${data.people.map(p => `<option value="${esc(p.id)}" ${p.id === g.ownerId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><small>Один владелец отвечает за результат цели. При передаче прежний владелец остается исполнителем.</small></div><div class="cb12-goal-assignment-line"><span>Команда исполнения</span>${g.id ? api.button(api.count(g), 'goal-assign', g.id, 'small') : '<small>Сначала сохрани цель, затем назначь исполнителей.</small>'}</div><div hidden>${participants.map(pid => `<input type="checkbox" name="ge-participant" value="${esc(pid)}" checked>`).join('')}</div></section>`;
    }
    const comment = host.querySelector('#ge-comment');
    if (comment) {
      const field = comment.closest('.field'), label = field && field.querySelector('label');
      if (label) { label.textContent = 'Обновление / причина изменения'; label.setAttribute('for','ge-comment'); }
      comment.placeholder = 'Что изменилось и почему; при передаче ответственности или изменении срока причина обязательна';
      const hint = field && field.querySelector('small');
      if (hint) hint.textContent = 'Обязательно при изменении прогресса, статуса, ответственного, стрима, квартала или срока.';
    }
    return host.innerHTML;
  };

  const readBefore = readGoalForm;
  readGoalForm = function (gid = null) {
    const out = readBefore(gid); if (out.error) return out;
    const old = gid ? gGet(gid) : null;
    out.goal = api.mergeGoal(old, out.goal);
    // The older picker builds its message before the old owner is retained as an executor.
    // Build the message from the final model so history never claims that person was removed.
    const note = String(($('#ge-comment') || {}).value || '').trim(), changes=[];
    if (old && old.ownerId !== out.goal.ownerId) changes.push('Ответственный: '+(old.ownerId?labelPerson(old.ownerId):'не назначен')+' → '+(out.goal.ownerId?labelPerson(out.goal.ownerId):'не назначен'));
    if (old && old.productId !== out.goal.productId) changes.push('Продукт цели изменён');
    out.comment = [note,...changes].filter(Boolean).join(' · ');
    return out;
  };

  const errorsBefore = UX11.goalErrors;
  UX11.goalErrors = function (gid) {
    const errors = errorsBefore(gid), g = gid ? gGet(gid) : null;
    if (api.closed(g)) errors.push({selector:'#ge-title', message:'Закрытая цель доступна только для просмотра. Для новой работы создай копию.'});
    if (g && api.goalContext && api.goalContext.id === gid && api.goalContext.revision !== JSON.stringify(g)) errors.push({selector:'#ge-title',message:'Цель уже изменилась. Открой её заново перед сохранением.'});
    const read = key => ($('#'+key) || {}).value || '';
    errors.push(...api.goalReasonErrors(g, {ownerId:read('ge-owner'),streamId:read('ge-stream'),dueDate:read('ge-due'),quarter:read('ge-quarter')}, read('ge-comment')));
    return errors;
  };

  saveGoalForm = function (gid = null) {
    const form = $('#g-edit-form'), errors = UX11.goalErrors(gid);
    if (errors.length) { UX11.errors(form, errors); return false; }
    const out = readGoalForm(gid);
    if (out.error) { UX11.errors(form,[{selector:'#ge-title',message:out.error}]); return false; }
    const goal = out.goal, old = gid ? gGet(gid) : null, label = out.comment || (old ? 'Параметры цели обновлены' : 'Цель создана');
    const before = old ? clone(old) : null;
    const ok = UX11.commit(() => {
      data.goalUndo.push(clone(data.goals)); if (data.goalUndo.length > 20) data.goalUndo.shift();
      const index = data.goals.findIndex(g => g.id === goal.id);
      if (index >= 0) data.goals[index] = goal; else data.goals.push(goal);
      data.goalEvents.unshift({id:id('evt'),goalId:goal.id,at:new Date().toISOString(),actor:'Локальная запись',identityVerified:false,recordedFor:goal.ownerId || null,text:label,from:before ? before.progress : undefined,to:goal.progress,before,after:clone(goal)});
      data.goalEvents = data.goalEvents.slice(0,200);
    }, label);
    if (!ok) return false;
    closeModal(); api.goalContext = null;
    ui.goalSelected = goal.id; ui.inspectorOpen = false; ui.goalQuarter = goal.quarter; ui.goalFilter = 'all';
    // Keep filters unless the changed record would be hidden from the person who just saved it.
    if (ui.goalPerson && !c8Assigned(goal).includes(ui.goalPerson)) ui.goalPerson = '';
    if (ui.goalStream !== 'all' && ui.goalStream !== goal.streamId) ui.goalStream = 'all';
    if (ui.goalTeam !== 'all' && ui.goalTeam !== goal.teamId) ui.goalTeam = 'all';
    render(); return true;
  };

  UX11.goalLayout = function (g) {
    const host = document.createElement('div'); host.innerHTML = goalFormFields(g);
    const take = (selector, closest) => { const el=host.querySelector(selector); if(!el)return ''; const node=closest?el.closest(closest):el; node.remove(); return node.outerHTML; };
    const progress=take('.goal-progress-editor'),status=take('#ge-status','.field'),comment=take('#ge-comment','.field'),ownership=take('.cb12-goal-ownership');
    const edit = api.goalContext && api.goalContext.id === g.id && api.goalMode === 'edit';
    if (edit) return `<div class="cb12-goal-edit-layout"><div class="cb12-editor-context">Ответственный, общий прогресс и параметры цели. Состав исполнителей меняется отдельно.</div>${ownership}<div class="cb12-goal-progress-fields">${progress}${status}</div>${comment}${host.innerHTML}</div>`;
    return `<div class="u11-goal-update"><h3>Обновить общий прогресс</h3>${progress}${status}${comment}</div><div class="cb12-editor-linkline">${api.button('Редактировать ответственного и параметры', 'goal-edit', g.id)}${api.button(api.count(g), 'goal-assign', g.id)}</div><details class="u11-details cb12-goal-parameters"><summary>Параметры цели</summary><div>${ownership}${host.innerHTML}</div></details>`;
  };

  const inspectorBefore = renderGoalInspector;
  renderGoalInspector = function () {
    const g = gGet(ui.goalSelected); if (!g) return inspectorBefore();
    if (!api.goalContext || api.goalContext.id !== g.id) { api.goalContext={id:g.id,revision:JSON.stringify(g)}; api.goalMode='update'; }
    const host=document.createElement('div'); host.innerHTML=inspectorBefore();
    const headline=host.querySelector('.inspect-topline');
    if (headline) headline.innerHTML=(api.closed(g)?'Просмотр цели':api.goalMode==='edit'?'Редактирование цели':'Обновление прогресса')+' '+inspectorClose();
    if (api.closed(g)) {
      host.querySelectorAll('input,select,textarea').forEach(el=>el.disabled=true);
      const footer=host.querySelector('.inspector-footer');
      if (footer) footer.innerHTML=`<span class="cb12-closed-note">Цель закрыта. История и состав сохранены.</span>${UX11.btn('Закрыть','goal-cancel')}<button class="btn" data-cb="copy-goal" data-id="${esc(g.id)}">Создать копию</button>`;
    }
    return host.innerHTML;
  };

  renderGoalRow = function (g) {
    const team=data.current.teams.find(t=>t.id===g.teamId),closed=api.closed(g);
    return `<div class="goal-gridrow cb12-goal-row ${ui.goalSelected===g.id?'selected':''} ${g.isAdditional?'goal-additional':''}"><div class="goal-titleline"><div><button class="cb12-goal-title" type="button" data-cb12="editor-goal-edit" data-id="${esc(g.id)}">${goalTitle5(g)}</button><small>${esc(team?team.name:'Цель стрима')}</small></div></div><div class="goal-owner cb12-goal-owner"><span>${g.ownerId?esc(labelPerson(g.ownerId)):'Ответственный не назначен'}</span>${api.button(api.count(g),'goal-assign',g.id,'small cb12-executor-link')}</div>${gProgress(g)}<div class="goal-date ${gLate(g)?'late':''}">${gDate(g.dueDate)}</div><div>${gStatus(g)}</div><div class="cb12-row-actions">${closed?api.button('Просмотр','goal-edit',g.id):api.button('Обновить прогресс','goal-update',g.id,'cb12-soft')+api.button('Редактировать','goal-edit',g.id)}</div></div>`;
  };

  const catalogBefore=c8GoalCatalogCard;
  c8GoalCatalogCard=function(g){const host=document.createElement('div');host.innerHTML=catalogBefore(g);const tools=host.querySelector('.c8-goalcard-tools');if(tools)tools.innerHTML=api.button(api.count(g),'goal-assign',g.id)+api.button('Обновить прогресс','goal-update',g.id)+api.button('Редактировать','goal-edit',g.id);return host.innerHTML;};

  const initRowBefore=c9TableRow;
  c9TableRow=function(x){const host=document.createElement('tbody');host.innerHTML=initRowBefore(x);const row=host.querySelector('tr');if(row){const cell=row.lastElementChild;cell.classList.add('cb12-init-actions');cell.innerHTML=api.button('Обновить прогресс','initiative-update',x.id,'cb12-soft')+api.button('Редактировать','initiative-edit',x.id);}return host.innerHTML;};
  const initCardBefore=c9Card;
  c9Card=function(x,board){const host=document.createElement('div');host.innerHTML=initCardBefore(x,board);const actions=host.querySelector('.c9-actions');if(actions){const old=actions.querySelector('[data-c9="update"]');if(old)old.outerHTML=api.button('Обновить прогресс','initiative-update',x.id,'cb12-soft');actions.insertAdjacentHTML('beforeend',api.button('Редактировать','initiative-edit',x.id));}return host.innerHTML;};

  const initFieldsBefore=c9EditForm;
  c9EditForm=function(quick){
    const host=document.createElement('div');host.innerHTML=initFieldsBefore(quick);
    const fields=host.querySelector('.c9-fields'),owner=host.querySelector('#c9f-itOwnerId'),progress=host.querySelector('#c9f-progress'),title=host.querySelector('#c9f-title');
    if(fields&&owner){const o=owner.closest('label');o.classList.add('cb12-owner-field');const insert=title?title.closest('label').nextSibling:fields.firstChild;fields.insertBefore(o,insert);if(progress)fields.insertBefore(progress.closest('label'),o.nextSibling);}
    const cm=host.querySelector('#c9f-comment');if(cm){const label=cm.closest('label');if(quick&&fields)fields.appendChild(label);cm.placeholder='Причина передачи ответственности, смены стрима или изменения срока';const hint=label.querySelector('small');if(hint)hint.textContent='При смене ответственного, стрима или планового периода причина обязательна.';}
    return host.innerHTML;
  };
  const initErrorsBefore=UX11.c9Errors;
  UX11.c9Errors=function(){const errors=initErrorsBefore(),ctx=c9.drawer;if(!ctx)return errors;const old=ctx.id?c9ById(ctx.id):null;
    if(old&&((old.itOwnerId||'')!==(ctx.draft.itOwnerId||'')||(old.streamId||'')!==(ctx.draft.streamId||''))&&!ctx.comment.trim())errors.push({selector:'#c9f-comment',message:'Укажи причину смены ответственного от ИТ или стрима.'});
    if(!Number.isInteger(ctx.draft.progress))errors.push({selector:'#c9f-progress',message:'Прогресс — целое число от 0 до 100.'});
    const progress=$('#c9f-progress');if(progress&&progress.value==='')errors.push({selector:'#c9f-progress',message:'Укажи прогресс инициативы.'});
    return errors;
  };
  const initiativeSaveBefore=c9Save;
  c9Save=function(){const errors=UX11.c9Errors();if(errors.length){UX11.errors($('#c9-form'),errors);return false;}return initiativeSaveBefore();};
  const initPaintBefore=c9PaintDrawer;
  c9PaintDrawer=function(){initPaintBefore();const root=$('#c9-overlay');if(!root)return;root.querySelectorAll('[data-c9="edit"]').forEach(b=>b.textContent='Редактировать');root.querySelectorAll('[data-c9="quick"]').forEach(b=>b.textContent='Обновить прогресс');if(c9.drawer&&c9.drawer.mode==='update'){const h=root.querySelector('#c9-dialog-title');if(h)h.textContent='Обновить прогресс инициативы';}};

  const decorateBefore=UX11.decorate;
  UX11.decorate=function(){decorateBefore();api.decorate();};
})();
