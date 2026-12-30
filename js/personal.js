/* Despesas pessoais: lançamentos (com recorrência mensal, término e alterações por alcance) ligados ao faturamento da Agenda.
   Despesa mensal: `until` = último mês (opcional); `rules` = alterações/exclusões por período, a última vence
   ({ from, to ('' = sem fim), skip | patch: { value, day, desc, category, notes } }); `months` = pago/pendente e ordem por mês. */
const PersonalForm = { editingId: null, editKey: '', pending: null };
const expenses = () => state.personalExpenses ||= [];

function personalBounds() {
  const raw = $('personalFinanceMonth').value || state.ui.personalFinanceMonth || monthKey(state.view.y, state.view.m);
  const m = String(raw).match(/^(\d{4})-(\d{2})$/) || monthKey(state.view.y, state.view.m).match(/^(\d{4})-(\d{2})$/);
  const y = +m[1], mo = +m[2] - 1;
  return { y, m: mo, key: `${m[1]}-${m[2]}`, ...monthRange(y, mo) };
}

const keyAdd = (key, n) => { const [y, m] = key.split('-').map(Number), r = monthAdd(y, m - 1, n); return monthKey(r.y, r.m); };
const keyDiff = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const keyBR = key => `${key.slice(5, 7)}/${key.slice(0, 4)}`;
const rulesAt = (exp, key) => exp.recurrence === 'monthly' ? (exp.rules || []).filter(r => r.from <= key && (!r.to || key <= r.to)) : [];

/* Visão de uma despesa no mês, já com as alterações que valem para ele. */
function expenseView(exp, b) {
  const o = (exp.months && typeof exp.months === 'object' && exp.months[b.key]) || {}, monthly = exp.recurrence === 'monthly';
  const patch = Object.assign({}, ...rulesAt(exp, b.key).map(r => r.patch || {})), base = { ...exp, ...patch };
  const day = Math.max(1, Math.min(31, Number(patch.day || String(exp.date || '').slice(8, 10)) || 1));
  return {
    ...base, _id: exp.id, _key: b.key,
    _date: !exp.date ? '' : monthly ? `${b.key}-${pad2(Math.min(day, new Date(b.y, b.m + 1, 0).getDate()))}` : exp.date,
    _value: Number(o.value ?? base.value ?? 0), _status: String(o.status ?? (monthly ? 'pending' : (exp.status || 'pending'))),
    _notes: String(o.notes ?? base.notes ?? ''), _order: Number(o.order ?? exp.order ?? 0)
  };
}
function occursInMonth(exp, b) {
  if (!exp.date) return false;
  if (exp.recurrence !== 'monthly') return exp.date >= b.from && exp.date <= b.to;
  return exp.date <= b.to && (!exp.until || b.key <= exp.until) && !rulesAt(exp, b.key).some(r => r.skip);
}

function visibleExpenses() {
  const b = personalBounds(), q = $('personalExpenseSearch').value.trim().toLowerCase(), status = $('personalExpenseFilterStatus').value || 'all', sort = $('personalExpenseSort').value || state.ui.personalExpenseSort || 'manual';
  return expenses().filter(e => occursInMonth(e, b)).map(e => expenseView(e, b))
    .filter(e => status === 'all' || e._status === status)
    .filter(e => !q || [e.desc, e.category, e.notes].some(v => String(v || '').toLowerCase().includes(q)))
    .sort((a, c) => {
      const byDate = String(a._date || a.date || '').localeCompare(String(c._date || c.date || '')) || String(a.desc || '').localeCompare(String(c.desc || ''), 'pt-BR');
      return sort === 'date_asc' ? byDate : (a._order - c._order || byDate);
    });
}

function expenseHtml(e) {
  const paid = e._status === 'paid', id = escAttr(e._id);
  return `<details class="personalExpenseItem">
    <summary class="personalExpenseSummary">
      <span><b>${esc(e.desc || 'Despesa sem descrição')}</b><small>${esc(e.category || 'Sem categoria')} · vence ${dateBR(e._date || e.date)}${e.recurrence === 'monthly' ? ` · mensal${e.until ? ` até ${keyBR(e.until)}` : ''} · competência ${keyBR(e._key)}` : ''}</small></span>
      <strong>${fmtMoney(e._value)}</strong><em class="${paid ? 'paid' : 'pending'}">${paid ? 'Pago' : 'Pendente'}</em>
    </summary>
    <div class="personalExpenseDetails"><div class="helper">${esc(e._notes || 'Sem observações.')}</div>
      <div class="personalExpenseActions">
        <button class="smallBtn" type="button" data-pf="up" data-id="${id}">↑ Subir</button>
        <button class="smallBtn" type="button" data-pf="down" data-id="${id}">↓ Descer</button>
        <button class="smallBtn" type="button" data-pf="toggle" data-id="${id}">${paid ? 'Marcar pendente neste mês' : 'Marcar pago neste mês'}</button>
        <button class="smallBtn" type="button" data-pf="edit" data-id="${id}">Editar</button>
        <button class="smallBtn danger" type="button" data-pf="del" data-id="${id}">Excluir</button>
      </div></div></details>`;
}

function renderPersonal() {
  const b = personalBounds();
  if (!$('personalFinanceMonth').value) $('personalFinanceMonth').value = b.key;
  if (!$('personalExpenseSort').value) $('personalExpenseSort').value = state.ui.personalExpenseSort || 'manual';
  const month = expenses().filter(e => occursInMonth(e, b)).map(e => expenseView(e, b));
  const paid = month.filter(x => x._status === 'paid').reduce((a, x) => a + x._value, 0), pending = month.filter(x => x._status !== 'paid').reduce((a, x) => a + x._value, 0);
  const revenue = receivableTotal(b.y, b.m);
  $('personalFinanceDashboard').innerHTML = `
    <div class="personalFinanceKpi income"><span>Faturamento da Agenda</span><b>${fmtMoney(revenue)}</b><small>Receita vinculada ao mês selecionado</small></div>
    <div class="personalFinanceKpi"><span>Despesas pessoais</span><b>${fmtMoney(paid + pending)}</b><small>${month.length} despesa(s) no mês</small></div>
    <div class="personalFinanceKpi paid"><span>Pagas</span><b>${fmtMoney(paid)}</b><small>Já quitadas</small></div>
    <div class="personalFinanceKpi pending"><span>Pendentes</span><b>${fmtMoney(pending)}</b><small>Ainda em aberto</small></div>
    <div class="personalFinanceKpi balance"><span>Saldo estimado</span><b>${fmtMoney(revenue - paid - pending)}</b><small>Faturamento da Agenda - despesas pessoais</small></div>`;
  const list = visibleExpenses();
  $('personalExpenseList').innerHTML = list.length ? list.map(expenseHtml).join('') : '<div class="crmEmpty">Nenhuma despesa encontrada neste mês.</div>';
}

function refreshUntilField() {
  $('personalExpenseUntilBox').hidden = $('personalExpenseRecurrence').value !== 'monthly';
}

function clearExpenseForm() {
  PersonalForm.editingId = null;
  ['personalExpenseDesc', 'personalExpenseCategory', 'personalExpenseDate', 'personalExpenseValue', 'personalExpenseNotes', 'personalExpenseUntil'].forEach(id => { $(id).value = ''; });
  $('personalExpenseStatus').value = 'pending';
  $('personalExpenseRecurrence').value = 'none';
  $('personalExpenseSave').textContent = 'Salvar despesa';
  refreshUntilField();
}

function readExpenseForm() {
  const recurrence = $('personalExpenseRecurrence').value || 'none';
  return {
    desc: $('personalExpenseDesc').value.trim(), category: $('personalExpenseCategory').value.trim(), date: $('personalExpenseDate').value,
    value: Number($('personalExpenseValue').value || 0), status: $('personalExpenseStatus').value || 'pending', recurrence,
    notes: $('personalExpenseNotes').value.trim(), until: recurrence === 'monthly' ? $('personalExpenseUntil').value : ''
  };
}

const finishExpenseForm = () => { save(); clearExpenseForm(); renderPersonal(); };

/* Em despesa mensal já existente, só o que foi mudado no formulário é alterado, no alcance escolhido. */
function saveExpense() {
  const f = readExpenseForm(), list = expenses(), now = nowISO();
  if (!f.desc) return alert('Informe a descrição da despesa.');
  if (!f.date) return alert('Informe o vencimento da despesa.');
  if (!(f.value > 0)) return alert('Informe um valor maior que zero.');
  const prev = PersonalForm.editingId ? list.find(x => x.id === PersonalForm.editingId) : null;
  const scoped = prev && prev.recurrence === 'monthly' && f.recurrence === 'monthly';
  const start = scoped ? String(prev.date).slice(0, 7) : f.date.slice(0, 7);
  if (f.until && f.until < start) return alert(`O término não pode ser antes do início (${keyBR(start)}).`);

  if (!prev) {
    pushHistory();
    const { until, ...data } = f, created = { id: uid(), ...data, order: list.length ? Math.max(...list.map(x => Number(x.order || 0))) + 1 : 1, createdAt: now, updatedAt: now };
    if (f.recurrence === 'monthly') {
      if (until) created.until = until;
      created.months = f.status === 'paid' ? { [start]: { status: 'paid', updatedAt: now } } : {};
      created.status = 'pending';
    }
    list.push(created);
    return finishExpenseForm();
  }

  if (!scoped) {
    pushHistory();
    const i = list.indexOf(prev), { until, ...data } = f, updated = { ...prev, ...data, updatedAt: now };
    delete updated.until;
    delete updated.rules;
    if (f.recurrence === 'monthly') {
      if (until) updated.until = until;
      updated.months = { [start]: { status: f.status, updatedAt: now } };
      updated.status = 'pending';
    }
    list[i] = updated;
    return finishExpenseForm();
  }

  const key = PersonalForm.editKey, [y, m] = key.split('-').map(Number), v = expenseView(prev, { y, m: m - 1, key });
  const changes = {};
  if (f.desc !== String(v.desc || '')) changes.desc = f.desc;
  if (f.category !== String(v.category || '')) changes.category = f.category;
  if (f.value !== v._value) changes.value = f.value;
  if (f.notes !== v._notes) changes.notes = f.notes;
  if (f.date.slice(8, 10) !== v._date.slice(8, 10)) changes.day = f.date.slice(8, 10);
  const pending = { id: prev.id, key, changes, shift: keyDiff(v._date.slice(0, 7), f.date.slice(0, 7)), status: f.status !== v._status ? f.status : '', until: f.until };
  if (Object.keys(changes).length || pending.shift) return openExpenseScope('edit', pending);
  pushHistory();
  applyExpenseBasics(prev, pending);
  finishExpenseForm();
}

/* Término vale para a despesa toda; pago/pendente, só para o mês que estava na tela. */
function applyExpenseBasics(exp, p) {
  if (p.until) exp.until = p.until; else delete exp.until;
  if (p.status) { exp.months ||= {}; Object.assign(exp.months[p.key] ||= {}, { status: p.status, updatedAt: nowISO() }); }
  exp.updatedAt = nowISO();
}

/* Aplica as mudanças de `from` até `to` ('' = sem fim); sem `from`, vale para a despesa toda. */
function applyExpenseChanges(exp, changes, from = '', to = '') {
  const fields = Object.keys(changes);
  if (!fields.length) return;
  const inside = (a, b) => !from || (a >= from && (!to || (!!b && b <= to)));
  for (const [k, month] of Object.entries(exp.months || {})) if (inside(k, k)) fields.forEach(x => delete month[x]);
  exp.rules = (exp.rules || []).filter(r => {
    if (r.skip || !inside(r.from, r.to)) return true;
    fields.forEach(x => delete r.patch[x]);
    return Object.keys(r.patch).length > 0;
  });
  if (from) exp.rules.push({ from, to, patch: { ...changes } });
  else {
    const { day, ...rest } = changes;
    Object.assign(exp, rest);
    if (day) exp.date = exp.date.slice(0, 8) + day;
  }
}

function editExpense(id) {
  const exp = expenses().find(x => x.id === id);
  if (!exp) return;
  const v = expenseView(exp, personalBounds());
  PersonalForm.editingId = id;
  PersonalForm.editKey = v._key;
  $('personalExpenseDesc').value = v.desc || '';
  $('personalExpenseCategory').value = v.category || '';
  $('personalExpenseDate').value = v._date || exp.date || '';
  $('personalExpenseValue').value = v._value;
  $('personalExpenseStatus').value = v._status || 'pending';
  $('personalExpenseRecurrence').value = exp.recurrence || 'none';
  $('personalExpenseNotes').value = v._notes || '';
  $('personalExpenseUntil').value = exp.until || '';
  $('personalExpenseSave').textContent = 'Atualizar despesa';
  refreshUntilField();
  $('personalFinancePageCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- janela de alcance (alterar ou excluir despesa mensal) ---------- */
function openExpenseScope(mode, pending) {
  PersonalForm.pending = { mode, ...pending };
  const del = mode === 'delete';
  $('pfScopeTitle').textContent = del ? 'Excluir despesa mensal' : 'Alterar despesa mensal';
  $('pfScopeHelp').textContent = del
    ? 'Escolha o que excluir. Os meses fora do alcance continuam no histórico.'
    : `Escolha onde a alteração vale. No vencimento muda o dia; para mudar o mês de início, use "Toda a despesa".`;
  $('pfScopeFrom').value = pending.key;
  $('pfScopeTo').value = pending.key;
  $$('[data-pf-scope]').forEach(b => { b.classList.toggle('danger', del); b.classList.toggle('primary', !del && b.dataset.pfScope === 'onward'); });
  refreshScopeLabels();
  openModal('ovExpenseScope');
}

function refreshScopeLabels() {
  const from = $('pfScopeFrom').value || PersonalForm.pending.key, to = $('pfScopeTo').value || from;
  const labels = { one: `Só ${keyBR(from)}`, onward: `De ${keyBR(from)} em diante`, period: `De ${keyBR(from)} até ${keyBR(to)}`, all: 'Toda a despesa' };
  $$('[data-pf-scope]').forEach(b => { b.textContent = labels[b.dataset.pfScope]; });
}

function applyExpenseScope(scope) {
  const p = PersonalForm.pending, exp = p && expenses().find(x => x.id === p.id);
  if (!exp) return closeModal('ovExpenseScope');
  const from = $('pfScopeFrom').value || p.key, to = scope === 'one' ? from : scope === 'onward' ? '' : $('pfScopeTo').value || from;
  if (scope === 'period' && to < from) return alert('O mês final não pode ser antes do mês inicial.');
  if (p.mode === 'delete') {
    const whole = scope === 'all' || (scope === 'onward' && from <= exp.date.slice(0, 7));
    if (whole && !confirm(`Excluir a despesa "${exp.desc || 'sem descrição'}" por completo, com todo o histórico?`)) return;
    pushHistory();
    if (whole) state.personalExpenses = expenses().filter(x => x !== exp);
    else if (scope === 'onward') {
      const last = keyAdd(from, -1);
      exp.until = exp.until && exp.until < last ? exp.until : last;
    } else (exp.rules ||= []).push({ from, to, skip: true });
    exp.updatedAt = nowISO();
    save(); renderPersonal();
    if (PersonalForm.editingId === p.id) clearExpenseForm();
  } else {
    pushHistory();
    applyExpenseBasics(exp, p);
    if (scope === 'all') {
      applyExpenseChanges(exp, p.changes);
      if (p.shift) exp.date = keyAdd(exp.date.slice(0, 7), p.shift) + exp.date.slice(7);
    } else applyExpenseChanges(exp, p.changes, from, to);
    finishExpenseForm();
  }
  closeModal('ovExpenseScope');
}

function toggleExpensePaid(id) {
  const exp = expenses().find(x => x.id === id);
  if (!exp) return;
  pushHistory();
  if (exp.recurrence === 'monthly') {
    exp.months ||= {};
    const o = exp.months[personalBounds().key] ||= {};
    o.status = String(o.status || 'pending') === 'paid' ? 'pending' : 'paid';
    o.updatedAt = nowISO();
  } else exp.status = String(exp.status || 'pending') === 'paid' ? 'pending' : 'paid';
  exp.updatedAt = nowISO();
  save(); renderPersonal();
}

function moveExpense(id, dir) {
  expenses().forEach((e, i) => { if (!(Number(e.order) > 0)) e.order = i + 1; });
  state.ui.personalExpenseSort = 'manual';
  $('personalExpenseSort').value = 'manual';
  const ids = visibleExpenses().map(e => e._id), i = ids.indexOf(id), t = dir === 'up' ? i - 1 : i + 1;
  if (i < 0 || t < 0 || t >= ids.length) return;
  const a = expenses().find(e => e.id === ids[i]), b = expenses().find(e => e.id === ids[t]);
  if (!a || !b) return;
  pushHistory();
  [a.order, b.order] = [Number(b.order || t + 1), Number(a.order || i + 1)];
  save(); renderPersonal();
}

function deleteExpense(id) {
  const exp = expenses().find(x => x.id === id);
  if (exp?.recurrence === 'monthly') return openExpenseScope('delete', { id, key: personalBounds().key });
  if (!exp || !confirm(`Excluir a despesa "${exp.desc || 'sem descrição'}"?`)) return;
  pushHistory();
  state.personalExpenses = expenses().filter(x => x.id !== id);
  save(); renderPersonal();
}

const EXPENSE_ACTIONS = { up: id => moveExpense(id, 'up'), down: id => moveExpense(id, 'down'), toggle: toggleExpensePaid, edit: editExpense, del: deleteExpense };
function onExpenseAction(e) {
  const btn = e.target.closest('[data-pf]');
  if (btn) EXPENSE_ACTIONS[btn.dataset.pf](btn.dataset.id);
}

function useAgendaMonth() {
  const v = monthKey(state.view.y, state.view.m);
  $('personalFinanceMonth').value = v;
  state.ui.personalFinanceMonth = v;
  save(); renderPersonal();
}
