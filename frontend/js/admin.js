import { api, requireAuth, clearSession, initThemeIcon, getToken } from './auth.js';
import { ACTIVITIES, AREA_OPTIONS, META_OPTIONS, CATEGORY_OPTIONS } from './data.js';
import { showLoading, showStatus, promptText, mountInlineLottie } from './feedback.js';
import { attachAvatar } from './avatar.js';
import { API_BASE_URL } from './config.js';

const user = requireAuth(['admin', 'gestor_fluxo_demandas']);
if (!user) throw new Error('Sessão inválida');
initThemeIcon();
const isAdmin = user.role === 'admin';
const isFlowManager = user.role === 'gestor_fluxo_demandas';
const profileName = isAdmin ? 'Administrador' : 'Gestor de fluxo de demandas';
const profileAvatarName = isAdmin ? 'admin' : 'Gestor de fluxo de demandas';

const state = {
  cards: [],
  statusSummary: {
    finalizadas: 0,
    andamento: 0,
    naoIniciadas: 0,
    paradas: 0
  },
  selectedSolicitacoes: [],
  selectedHistorico: [],
  demandasRegistros: [],
  demandasRegistrosLoaded: false,
  draftSolicitacoesByAtendente: {},
  recentlyAssignedByAtendente: {},
  selectedAtendente: null,
  dashboardUrl: 'https://docs.google.com/spreadsheets/d/16k4heNHfta1LBhSjbmeskHQY-NPAo41pqHwyZT8nSbM/edit?gid=0#gid=0',
  editingId: null,
  demandasRegistrosFilters: {
    dataInicio: '',
    dataFim: '',
    texto: ''
  }
};

const cardsEl = document.getElementById('cards');
const msgEl = document.getElementById('msg');
const modalConfig = document.getElementById('modal-config');
const modalSolicitacao = document.getElementById('modal-solicitacao');
const modalNovoColab = document.getElementById('modal-novo-colab');
const modalConfirmDelete = document.getElementById('modal-confirm-delete');
const modalDemandasRegistros = document.getElementById('modal-demandas-registros');
const demandasRegistrosBody = document.getElementById('tbody-demandas-registros');
const demandasRegistrosCount = document.getElementById('demandas-registros-count');
const dataSearchWrap = document.getElementById('data-search-wrap');
const textSearchWrap = document.getElementById('text-search-wrap');
const slotDataSearch = document.getElementById('slot-data-search');
const slotTextSearch = document.getElementById('slot-text-search');
const dataSearchStart = document.getElementById('data-search-start');
const dataSearchEnd = document.getElementById('data-search-end');
const textSearchInput = document.getElementById('text-search-input');
const drSearchFeedback = document.getElementById('dr-search-feedback');
const drSearchFeedbackText = document.getElementById('dr-search-feedback-text');
const drSearchFeedbackLottie = document.getElementById('dr-search-feedback-lottie');
const btnCloseDrSearchFeedback = document.getElementById('btn-close-dr-search-feedback');
const ADMIN_AVATAR_SRC = './img/admin.png?v=20260226';
const SILENT_REFRESH_MS = 15000;
let refreshInFlight = false;
let realtimeStream = null;
let realtimeRefreshTimer = null;
let demandasRegistrosFilteredCount = 0;
const adminAvatar = document.getElementById('admin-avatar');
const sidebarUserName = document.getElementById('sidebar-user-name');
if (adminAvatar) {
  if (isAdmin) {
    adminAvatar.src = ADMIN_AVATAR_SRC;
    adminAvatar.onerror = () => attachAvatar(adminAvatar, 'admin');
  } else {
    attachAvatar(adminAvatar, profileAvatarName);
  }
}
if (sidebarUserName) sidebarUserName.textContent = profileName;

function showMsg(text) {
  msgEl.textContent = text || '';
}

function getApiBaseUrl() {
  return window.GESTAO_API_URL
    || localStorage.getItem('apiBaseUrl')
    || API_BASE_URL
    || 'https://gestao-caco-backend.onrender.com';
}

function setActiveTab(tabName) {
  document.querySelectorAll('.tab-content').forEach((el) => el.classList.remove('active'));
  document.querySelectorAll('[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
  const target = document.getElementById(`tab-${tabName}`);
  if (target) target.classList.add('active');
}

function setupUiForRole() {
  document.title = `Gestão CACO - ${profileName}`;
  if (isAdmin) return;

  const btnAtividades = document.getElementById('tab-btn-atividades');
  const btnHistorico = document.getElementById('tab-btn-historico');
  const tabAtividades = document.getElementById('tab-atividades');
  const tabHistorico = document.getElementById('tab-historico');
  const btnOpenDemandasRegistros = document.getElementById('btn-open-demandas-registros');

  if (btnAtividades) btnAtividades.hidden = true;
  if (btnHistorico) btnHistorico.hidden = true;
  if (tabAtividades) tabAtividades.classList.remove('active');
  if (tabHistorico) tabHistorico.classList.remove('active');
  if (btnOpenDemandasRegistros) btnOpenDemandasRegistros.hidden = true;

  setActiveTab('solicitacoes');
}

function openModal(el) { el.classList.add('open'); }
function closeModal(el) { el.classList.remove('open'); }

function collapseDemandasRegistrosSearch() {
  if (dataSearchWrap) dataSearchWrap.classList.remove('open');
  if (textSearchWrap) textSearchWrap.classList.remove('open');
  if (slotDataSearch) slotDataSearch.classList.remove('is-open');
  if (slotTextSearch) slotTextSearch.classList.remove('is-open');
}

function clearDemandasRegistrosInputs() {
  state.demandasRegistrosFilters = { dataInicio: '', dataFim: '', texto: '' };
  if (dataSearchStart) dataSearchStart.value = '';
  if (dataSearchEnd) dataSearchEnd.value = '';
  if (textSearchInput) textSearchInput.value = '';
  if (demandasRegistrosCount) {
    demandasRegistrosCount.textContent = '';
    demandasRegistrosCount.classList.add('hidden');
  }
  hideDemandasRegistrosFeedback();
  collapseDemandasRegistrosSearch();
}

function hideDemandasRegistrosFeedback() {
  if (!drSearchFeedback) return;
  drSearchFeedback.classList.add('hidden');
  if (drSearchFeedbackText) drSearchFeedbackText.textContent = '';
  if (drSearchFeedbackLottie) drSearchFeedbackLottie.innerHTML = '';
  if (btnCloseDrSearchFeedback) btnCloseDrSearchFeedback.classList.add('hidden');
}

async function showDemandasRegistrosFeedback(type) {
  if (!drSearchFeedback || !drSearchFeedbackText || !drSearchFeedbackLottie) return;
  drSearchFeedback.classList.remove('hidden');
  drSearchFeedbackLottie.innerHTML = '';

  if (type === 'searching') {
    drSearchFeedbackText.textContent = 'Buscando...';
    if (btnCloseDrSearchFeedback) btnCloseDrSearchFeedback.classList.add('hidden');
    await mountInlineLottie(drSearchFeedbackLottie, 'searching', true);
    return;
  }

  drSearchFeedbackText.textContent = 'A pesquisa não retornou resultado';
  if (btnCloseDrSearchFeedback) btnCloseDrSearchFeedback.classList.remove('hidden');
  await mountInlineLottie(drSearchFeedbackLottie, 'sem_atividade', true);
}

function applyNoHistoryToDemandasRegistrosInputs() {
  const suffix = String(Date.now());
  [
    { el: dataSearchStart, name: `dr_inicio_${suffix}` },
    { el: dataSearchEnd, name: `dr_fim_${suffix}` },
    { el: textSearchInput, name: `dr_texto_${suffix}` }
  ].forEach(({ el, name }) => {
    if (!el) return;
    el.setAttribute('name', name);
    el.setAttribute('autocomplete', 'off');
    el.setAttribute('autocorrect', 'off');
    el.setAttribute('autocapitalize', 'off');
    el.setAttribute('spellcheck', 'false');
  });
}

function clearNovoColabInputs() {
  const form = document.getElementById('form-novo-colab');
  if (form) form.reset();
}

function clearSolicitacaoInputs() {
  const desc = document.getElementById('sol-descricao');
  if (desc) desc.value = '';
}

function normalizeText(value) {
  return String(value || '').trim().toLowerCase();
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightMatch(value, term) {
  const raw = String(value ?? '');
  const cleanTerm = String(term || '').trim();
  if (!cleanTerm) return escapeHtml(raw || '-');
  const pattern = new RegExp(`(${escapeRegex(cleanTerm)})`, 'gi');
  return escapeHtml(raw || '-').replace(pattern, '<mark class="search-hit">$1</mark>');
}

function parseBrDate(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatDateBr(value) {
  const raw = String(value || '').trim();
  if (!raw) return '-';

  const br = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) {
    const day = String(Number(br[1])).padStart(2, '0');
    const month = String(Number(br[2])).padStart(2, '0');
    return `${day}/${month}/${br[3]}`;
  }

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (iso) {
    return `${iso[3]}/${iso[2]}/${iso[1]}`;
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = parsed.getFullYear();
    return `${day}/${month}/${year}`;
  }

  return raw;
}

function parseInputDate(value) {
  const text = String(value || '').trim();
  if (!text) return null;

  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) {
    const day = Number(br[1]);
    const month = Number(br[2]) - 1;
    const year = Number(br[3]);
    const date = new Date(year, month, day);
    if (Number.isNaN(date.getTime())) return null;
    date.setHours(0, 0, 0, 0);
    return date;
  }

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]) - 1;
    const day = Number(iso[3]);
    const date = new Date(year, month, day);
    if (Number.isNaN(date.getTime())) return null;
    date.setHours(0, 0, 0, 0);
    return date;
  }

  return null;
}

function getDraftsForSelected() {
  return state.draftSolicitacoesByAtendente[state.selectedAtendente] || [];
}

function setDraftsForSelected(drafts) {
  state.draftSolicitacoesByAtendente[state.selectedAtendente] = drafts;
}

function getRecentlyAssignedForSelected() {
  return state.recentlyAssignedByAtendente[state.selectedAtendente] || {};
}

function markRecentlyAssigned(id) {
  const now = Date.now();
  const hiddenUntil = now + 120000;
  const current = { ...getRecentlyAssignedForSelected() };
  current[id] = hiddenUntil;
  state.recentlyAssignedByAtendente[state.selectedAtendente] = current;
}

function cleanupRecentlyAssigned() {
  const now = Date.now();
  const current = { ...getRecentlyAssignedForSelected() };
  Object.keys(current).forEach((id) => {
    if (current[id] <= now) {
      delete current[id];
    }
  });
  state.recentlyAssignedByAtendente[state.selectedAtendente] = current;
}

function enabledActivitiesMap(card) {
  if (card.role === 'gestor_fluxo_demandas') {
    return [{ key: 'GestorFluxoDemandas', label: 'Gestor de fluxo de demandas', icon: 'assets/icons/gestor.svg' }];
  }
  return ACTIVITIES.filter((a) => card.atividades?.[a.key] === 'Sim').slice(0, 3);
}

function formatPercent(value) {
  const num = Number(value || 0);
  const fixed = Number.isInteger(num) ? String(num) : num.toFixed(1).replace('.', ',');
  return `${fixed}%`;
}

function inferCategoryFromMeta(meta) {
  const val = Number(meta || 0);
  if (val >= 5) return 'Urgente';
  if (val >= 3) return 'Médio';
  return 'Baixo';
}

function resolveMood(card) {
  const percentual = Number(card.percentual || 0);
  if (percentual < 30) return { label: 'Leve', className: 'mood-leve' };
  if (percentual < 50) return { label: 'Média', className: 'mood-bom' };
  if (percentual < 80) return { label: 'Alta', className: 'mood-atencao' };
  return { label: 'Sobrecarga', className: 'mood-critico' };
}

async function runAction(actionName, loadingText, successType, successText, fn) {
  const started = performance.now();
  const loading = await showLoading(loadingText);
  console.log(`[Admin] ${actionName} iniciado`);

  try {
    const result = await fn();
    console.log(`[Admin] ${actionName} concluído em ${Math.round(performance.now() - started)}ms`);
    if (successText) {
      await showStatus(successType, successText);
    }
    return result;
  } catch (error) {
    console.error(`[Admin] ${actionName} erro:`, error.message);
    showMsg(error.message);
    await showStatus('erro', `Erro: ${error.message}`);
    throw error;
  } finally {
    loading.close();
  }
}

function renderCards() {
  cardsEl.innerHTML = '';
  renderAdminSummary();

  state.cards.forEach((card) => {
    const acts = enabledActivitiesMap(card);
    const mood = isAdmin ? resolveMood(card) : null;
    const percentualRaw = Number(card.percentual || 0);
    const percentualCapped = Math.min(percentualRaw, 100);
    const overLimit = isAdmin && percentualRaw > 100;
    const box = document.createElement('article');
    box.className = 'colab-card';
    box.innerHTML = `
      <div class="colab-head">
        <div class="colab-icon-actions">
          ${isAdmin ? `<button class="icon-btn" data-del="${card.nome}" title="Excluir"><i class="bi bi-trash-fill" aria-hidden="true"></i></button>` : ''}
          <button class="icon-btn" data-edit="${card.nome}" title="Editar"><i class="bi bi-pencil-fill" aria-hidden="true"></i></button>
        </div>
        <img class="colab-avatar" data-avatar-name="${card.nome}" alt="${card.nome}" />
        <div class="colab-name">${card.nome}</div>
        ${isAdmin ? `<div class="mood-badge ${mood.className}" title="Humor baseado no volume de atividades">${mood.label}</div>` : ''}
        ${isAdmin ? `<div class="progress-wrap">
          <div class="progress-green" style="width:${percentualCapped}%"></div>
          <div class="progress-text">${formatPercent(percentualCapped)}</div>
        </div>` : ''}
        ${overLimit ? '<div class="card-limit-warning">Atendente ultrapassou o limite de atividades</div>' : ''}
        ${isAdmin && card.staleOver48h ? '<div class="card-stale-warning">Existem demandas paradas a mais de 48h</div>' : ''}
      </div>
      <div class="colab-body">
        <h5>Atividades</h5>
        <div class="card-acts">${acts.map((a) => `<img src="${a.icon}" alt="${a.label}" />`).join('')}</div>
        ${isAdmin ? '<div class="exec-text">Detalhamento da execução</div>' : ''}
        ${isAdmin ? `<div class="count-row">
          <div class="count-item">
            <b>${card.emAndamento}</b>
            <span>Em andamento</span>
          </div>
          <div class="count-item red">
            <b>${card.naoIniciadas}</b>
            <span>Não iniciadas</span>
          </div>
        </div>` : ''}
      </div>
    `;
    cardsEl.appendChild(box);
  });

  cardsEl.querySelectorAll('img[data-avatar-name]').forEach((img) => {
    attachAvatar(img, img.dataset.avatarName);
  });

  if (isAdmin) {
    const add = document.createElement('article');
    add.className = 'add-colab-card';
    add.innerHTML = `
      <button id="btn-open-new" type="button">
        <img src="assets/icons/btn-adicionar.svg" alt="Adicionar" />
        Adicionar um novo usuário
      </button>
    `;
    cardsEl.appendChild(add);
  }

  cardsEl.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => openConfig(btn.dataset.edit));
  });

  if (isAdmin) {
    cardsEl.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedAtendente = btn.dataset.del;
        document.getElementById('confirm-delete-name').textContent = state.selectedAtendente;
        openModal(modalConfirmDelete);
      });
    });
  }

  const openNewBtn = document.getElementById('btn-open-new');
  if (openNewBtn) {
    openNewBtn.addEventListener('click', () => openModal(modalNovoColab));
  }
}

function renderAdminSummary() {
  const cards = Array.isArray(state.cards) ? state.cards : [];
  const values = {
    'admin-stat-colaboradores': cards.length,
    'admin-stat-andamento': cards.reduce((total, card) => total + Number(card.emAndamento || 0), 0),
    'admin-stat-nao-iniciadas': cards.reduce((total, card) => total + Number(card.naoIniciadas || 0), 0),
    'admin-stat-alertas': cards.filter((card) => card.staleOver48h).length
  };

  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value);
  });
  renderStatusChart();
}

function buildStatusSummary(rows) {
  const summary = { finalizadas: 0, andamento: 0, naoIniciadas: 0, paradas: 0 };
  const now = Date.now();
  const staleLimitMs = 48 * 60 * 60 * 1000;

  (Array.isArray(rows) ? rows : []).forEach((row) => {
    const status = normalizeText(row.finalizado);
    const completed = !!parseBrDate(row.finalizado) || status.startsWith('concluído') || status.startsWith('concluido');
    const registeredAt = parseBrDate(row.dataRegistro);
    const stale = !completed && registeredAt && (now - registeredAt.getTime()) > staleLimitMs;

    if (stale) summary.paradas += 1;
    else if (completed) summary.finalizadas += 1;
    else if (status === 'em andamento') summary.andamento += 1;
    else summary.naoIniciadas += 1;
  });

  return summary;
}

function renderStatusChart() {
  const summary = state.statusSummary || {};
  const total = ['finalizadas', 'andamento', 'naoIniciadas', 'paradas']
    .reduce((sum, key) => sum + Number(summary[key] || 0), 0);
  const percent = (key) => total ? (Number(summary[key] || 0) / total) * 100 : 0;
  const finalizadas = percent('finalizadas');
  const andamento = percent('andamento');
  const naoIniciadas = percent('naoIniciadas');
  const paradas = percent('paradas');
  const donut = document.getElementById('status-donut');

  if (donut) {
    const endFinalizadas = finalizadas;
    const endAndamento = endFinalizadas + andamento;
    const endNaoIniciadas = endAndamento + naoIniciadas;
    donut.style.background = total
      ? `conic-gradient(#00883d 0 ${endFinalizadas}%, #245a91 ${endFinalizadas}% ${endAndamento}%, #a6afb8 ${endAndamento}% ${endNaoIniciadas}%, #dc3545 ${endNaoIniciadas}% 100%)`
      : '#dfe7ef';
    donut.setAttribute(
      'aria-label',
      `${total} demandas: ${Math.round(finalizadas)}% finalizadas, ${Math.round(andamento)}% em andamento, ${Math.round(naoIniciadas)}% não iniciadas e ${Math.round(paradas)}% paradas há mais de 48 horas.`
    );
  }

  const values = {
    'status-total': total,
    'status-finalizadas': `${Math.round(finalizadas)}%`,
    'status-andamento': `${Math.round(andamento)}%`,
    'status-nao-iniciadas': `${Math.round(naoIniciadas)}%`,
    'status-paradas': `${Math.round(paradas)}%`
  };
  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value);
  });
}

function renderAtividades() {
  const target = document.getElementById('atividades-grid');
  if (!target) return;
  if (!isAdmin) {
    target.innerHTML = '';
    return;
  }
  const card = state.cards.find((c) => c.nome === state.selectedAtendente);
  const atividades = card?.atividades || {};
  target.innerHTML = '';

  ACTIVITIES.forEach((item) => {
    const enabled = atividades[item.key] === 'Sim';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `activity-btn ${enabled ? '' : 'disabled'}`;
    btn.innerHTML = `<img src="${item.icon}" alt="${item.label}" /><span>${item.label}</span>`;
    btn.addEventListener('click', async () => {
      try {
        await runAction('toggle atividade', 'Atualizando atividade...', 'salvo', 'Atividade atualizada', async () => {
          await api(`/api/users/${encodeURIComponent(state.selectedAtendente)}/atividades`, {
            method: 'PUT',
            body: JSON.stringify({ atividade: item.key })
          });
          await loadAdminData();
          renderAtividades();
          renderCards();
        });
      } catch (_e) {}
    });
    target.appendChild(btn);
  });
}

function renderSolicitacoesSelecionado() {
  const body = document.getElementById('tbody-solicitacoes');
  const thDataRegistro = document.getElementById('th-data-registro');
  const card = state.cards.find((c) => c.nome === state.selectedAtendente);
  const showDataRegistro = card?.atividades?.Registrosiga === 'Sim';
  body.innerHTML = '';
  thDataRegistro.style.display = showDataRegistro ? '' : 'none';

  if (!state.selectedSolicitacoes.length) {
    body.innerHTML = `<tr><td colspan="${showDataRegistro ? 7 : 6}">Nenhuma solicitação para este atendente. Use "Adicionar solicitação".</td></tr>`;
    return;
  }

  state.selectedSolicitacoes.forEach((row) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.id}</td>
      <td>${row.area}</td>
      ${showDataRegistro ? `<td>${row.dataRegistro || '-'}</td>` : ''}
      <td>${row.categoria || '-'}</td>
      <td>${Number(row.meta).toFixed(2)}%</td>
      <td>${row.descricao}</td>
      <td class="actions-cell">
        <button class="action-edit-btn" data-edit-sol="${row.id}" title="Editar"><i class="bi bi-pencil-fill" aria-hidden="true"></i></button>
        <button class="action-delete-btn" data-del-sol="${row.id}" title="Excluir"><i class="bi bi-trash-fill" aria-hidden="true"></i></button>
        <button data-assign-sol="${row.id}" class="btn-assign-sol" title="Atribuir"><i class="bi bi-send-fill"></i></button>
      </td>
    `;
    body.appendChild(tr);
  });

  body.querySelectorAll('[data-edit-sol]').forEach((btn) => btn.addEventListener('click', () => openSolicitacao(btn.dataset.editSol)));
  body.querySelectorAll('[data-del-sol]').forEach((btn) => btn.addEventListener('click', async () => {
    const row = state.selectedSolicitacoes.find((item) => item.id === btn.dataset.delSol);
    if (row?.isDraft) {
      setDraftsForSelected(getDraftsForSelected().filter((item) => item.id !== row.id));
      await loadSelectedSolicitacoes();
      renderSolicitacoesSelecionado();
      return;
    }
    try {
      await runAction('excluir solicitação', 'Excluindo solicitação...', 'excluido', 'Solicitação excluída', async () => {
        await api(`/api/solicitacoes/${encodeURIComponent(btn.dataset.delSol)}`, { method: 'DELETE' });
        await loadSelectedSolicitacoes();
        await loadAdminData();
        renderSolicitacoesSelecionado();
        renderCards();
      });
    } catch (_e) {}
  }));
  body.querySelectorAll('[data-assign-sol]').forEach((btn) => btn.addEventListener('click', async () => {
    const row = state.selectedSolicitacoes.find((item) => item.id === btn.dataset.assignSol);
    if (row?.isDraft) {
      try {
        await runAction('atribuir solicitação', 'Atribuindo solicitação...', 'atribuido', 'Solicitação atribuída', async () => {
          const created = await api('/api/solicitacoes', {
            method: 'POST',
            body: JSON.stringify({
              area: row.area,
              categoria: row.categoria,
              meta: Number(row.meta),
              descricao: row.descricao,
              atendenteNome: state.selectedAtendente
            })
          });
          if (created?.id) {
            markRecentlyAssigned(created.id);
          }
          setDraftsForSelected(getDraftsForSelected().filter((item) => item.id !== row.id));
          await loadSelectedSolicitacoes();
          await loadAdminData();
          renderSolicitacoesSelecionado();
          renderCards();
        });
      } catch (_e) {}
      return;
    }
    try {
      await runAction('atribuir solicitação', 'Atribuindo solicitação...', 'atribuido', 'Solicitação atribuída', async () => {
        await api(`/api/solicitacoes/${encodeURIComponent(btn.dataset.assignSol)}/atribuir`, {
          method: 'POST',
          body: JSON.stringify({ atendenteNome: state.selectedAtendente })
        });
        markRecentlyAssigned(btn.dataset.assignSol);
        await loadSelectedSolicitacoes();
        await loadAdminData();
        renderSolicitacoesSelecionado();
        renderCards();
      });
    } catch (_e) {}
  }));
}

function setupSolicitacaoForm() {
  const area = document.getElementById('sol-area');
  const meta = document.getElementById('sol-meta');
  const categoria = document.getElementById('sol-categoria');
  area.innerHTML = AREA_OPTIONS.map((item) => `<option value="${item}">${item}</option>`).join('');
  meta.innerHTML = META_OPTIONS.map((m) => `<option value="${m}">${m.toFixed(2)}%</option>`).join('');
  categoria.innerHTML = CATEGORY_OPTIONS.map((c) => `<option value="${c}">${c}</option>`).join('');
  meta.addEventListener('change', () => {
    categoria.value = inferCategoryFromMeta(meta.value);
  });
  categoria.value = inferCategoryFromMeta(meta.value);
}

function openSolicitacao(id = null) {
  state.editingId = id;
  const areaEl = document.getElementById('sol-area');
  const metaEl = document.getElementById('sol-meta');
  const categoriaEl = document.getElementById('sol-categoria');
  document.getElementById('sol-id').value = id || 'Gerado automaticamente no salvar';
  document.getElementById('sol-title').textContent = id ? 'Editar Solicitação' : `Nova Solicitação - ${state.selectedAtendente}`;
  document.getElementById('sol-descricao').value = '';
  if (!id && isFlowManager) {
    metaEl.value = '1';
    categoriaEl.value = 'Baixo';
  } else {
    categoriaEl.value = inferCategoryFromMeta(metaEl.value);
  }

  if (id) {
    const row = state.selectedSolicitacoes.find((p) => p.id === id);
    if (row) {
      areaEl.value = row.area;
      metaEl.value = String(row.meta);
      categoriaEl.value = row.categoria || inferCategoryFromMeta(row.meta);
      document.getElementById('sol-descricao').value = row.descricao;
    }
  }

  openModal(modalSolicitacao);
}

async function loadSelectedSolicitacoes() {
  if (!state.selectedAtendente) {
    state.selectedSolicitacoes = [];
    return;
  }

  const data = await api('/api/solicitacoes?pendentes=true&minhas=true');
  cleanupRecentlyAssigned();
  const recentlyAssigned = getRecentlyAssignedForSelected();
  const persisted = (data.solicitacoes || []).map((item) => ({
    id: item.id,
    area: item.area,
    dataRegistro: item.dataRegistro,
    categoria: item.categoria || '',
    descricao: item.descricao,
    meta: item.meta || 0,
    finalizado: item.finalizado,
    atribuidaPara: item.atribuidaPara,
    isDraft: false
  })).filter((item) => !recentlyAssigned[item.id]);
  state.selectedSolicitacoes = [...getDraftsForSelected(), ...persisted];
  console.log(`[Admin] solicitações do colaborador ${state.selectedAtendente}: ${state.selectedSolicitacoes.length}`);
}

function renderHistoricoSelecionado() {
  const body = document.getElementById('tbody-historico');
  body.innerHTML = '';
  if (!state.selectedHistorico.length) {
    body.innerHTML = '<tr><td colspan="10">Nenhuma demanda concluída para este atendente.</td></tr>';
    return;
  }

  state.selectedHistorico.forEach((row) => {
    const canReopen = Number(row.demandaReabertaQtd || 0) < 1;
    const dataAtribuicao = formatDateBr(row.dataRegistro);
    const dataConclusao = parseBrDate(row.finalizado) ? formatDateBr(row.finalizado) : (row.finalizado || '-');
    const participacaoFluxo = (row.participacaoFluxo || []).map((item) => escapeHtml(item)).join('<br>') || '-';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.id}</td>
      <td>${row.area}</td>
      <td>${row.descricao}</td>
      <td>${participacaoFluxo}</td>
      <td><button data-reopen="${row.id}" title="Reabrir" ${canReopen ? '' : 'disabled'}><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i></button></td>
      <td>${row.medidasAdotadas || '-'}</td>
      <td>${row.motivoReabertura || '-'}</td>
      <td>${row.respostaFinal || '-'}</td>
      <td>${dataAtribuicao}</td>
      <td>${dataConclusao}</td>
    `;
    body.appendChild(tr);
  });

  body.querySelectorAll('[data-reopen]').forEach((btn) => btn.addEventListener('click', async () => {
    const motivo = await promptText({
      title: 'Reabrir demanda',
      message: 'Informe o motivo da reabertura:',
      placeholder: 'Digite o motivo',
      required: true,
      confirmLabel: 'Reabrir'
    });
    if (!motivo || !motivo.trim()) return;
    try {
      await runAction('reabrir demanda', 'Reabrindo demanda...', 'salvo', 'Demanda reaberta', async () => {
        await api(`/api/solicitacoes/${encodeURIComponent(btn.dataset.reopen)}/reabrir`, {
          method: 'POST',
          body: JSON.stringify({ motivoReabertura: motivo.trim() })
        });
        await loadSelectedHistorico();
        await loadAdminData();
        renderHistoricoSelecionado();
        renderCards();
      });
    } catch (_e) {}
  }));
}

async function loadSelectedHistorico() {
  if (!state.selectedAtendente) {
    state.selectedHistorico = [];
    return;
  }
  const data = await api(`/api/solicitacoes?historico=true&atendente=${encodeURIComponent(state.selectedAtendente)}`);
  state.selectedHistorico = data.solicitacoes || [];
}

function isWithinDateRange(dataRegistroBr, finalizadoBr, inicioInput, fimInput) {
  const inicio = parseInputDate(inicioInput);
  const fim = parseInputDate(fimInput);
  const dataRegistro = parseBrDate(dataRegistroBr);
  const dataFinalizado = parseBrDate(finalizadoBr);

  if (inicio) {
    if (!dataRegistro) return false;
    if (dataRegistro < inicio) return false;
  }
  if (fim) {
    if (!dataFinalizado) return false;
    if (dataFinalizado > fim) return false;
  }
  return true;
}

function renderDemandasRegistros() {
  if (!demandasRegistrosBody) return;
  const { dataInicio, dataFim, texto } = state.demandasRegistrosFilters;
  const hasCriteria = !!(String(dataInicio || '').trim() || String(dataFim || '').trim() || String(texto || '').trim());
  if (!hasCriteria) {
    demandasRegistrosBody.innerHTML = '<tr><td colspan="9">Use a busca por data/período ou texto para listar resultados.</td></tr>';
    demandasRegistrosFilteredCount = 0;
    if (demandasRegistrosCount) {
      demandasRegistrosCount.textContent = '';
      demandasRegistrosCount.classList.add('hidden');
    }
    return;
  }

  const termo = normalizeText(texto);
  const hasDateFilter = !!(String(dataInicio || '').trim() || String(dataFim || '').trim());
  const hasTextFilter = !!termo;

  const filtered = state.demandasRegistros.filter((row) => {
    const matchesDate = !hasDateFilter || isWithinDateRange(row.dataRegistro, row.finalizado, dataInicio, dataFim);

    const bag = [
      row.id,
      row.assunto,
      row.descricao,
      row.dataRegistro,
      row.finalizado,
      row.atribuidaPara,
      row.registradorPor,
      row.finalizadoPor,
      row.origem
    ].map(normalizeText).join(' ');
    const matchesText = !hasTextFilter || bag.includes(termo);

    // Se ambos forem informados, os dois precisam casar.
    return matchesDate && matchesText;
  });

  demandasRegistrosBody.innerHTML = '';
  if (demandasRegistrosCount) {
    if (termo) {
      const total = filtered.length;
      demandasRegistrosCount.textContent = `${total} resultado${total === 1 ? '' : 's'} encontrado${total === 1 ? '' : 's'}.`;
      demandasRegistrosCount.classList.remove('hidden');
    } else {
      demandasRegistrosCount.textContent = '';
      demandasRegistrosCount.classList.add('hidden');
    }
  }
  if (!filtered.length) {
    demandasRegistrosBody.innerHTML = '';
    demandasRegistrosFilteredCount = 0;
    return;
  }
  demandasRegistrosFilteredCount = filtered.length;

  filtered.forEach((row) => {
    const dataRegistro = formatDateBr(row.dataRegistro);
    const finalizado = parseBrDate(row.finalizado) ? formatDateBr(row.finalizado) : (row.finalizado || '-');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${highlightMatch(row.id || '-', termo)}</td>
      <td>${highlightMatch(row.assunto || '-', termo)}</td>
      <td>${highlightMatch(row.descricao || '-', termo)}</td>
      <td>${highlightMatch(dataRegistro, termo)}</td>
      <td>${highlightMatch(finalizado, termo)}</td>
      <td>${highlightMatch(row.atribuidaPara || '-', termo)}</td>
      <td>${highlightMatch(row.registradorPor || '-', termo)}</td>
      <td>${highlightMatch(row.finalizadoPor || '-', termo)}</td>
      <td>${highlightMatch(row.origem || '-', termo)}</td>
    `;
    demandasRegistrosBody.appendChild(tr);
  });
}

async function loadDemandasRegistros() {
  const data = await api('/api/solicitacoes');
  state.demandasRegistros = (data.solicitacoes || []).map((row) => ({
    id: row.id,
    assunto: row.area,
    descricao: row.descricao,
    dataRegistro: row.dataRegistro,
    finalizado: row.finalizado,
    atribuidaPara: row.atribuidaPara,
    registradorPor: row.registradoPor,
    finalizadoPor: row.finalizadoPor,
    origem: row.origem
  }));
}

async function openDemandasRegistros() {
  clearDemandasRegistrosInputs();
  applyNoHistoryToDemandasRegistrosInputs();
  state.demandasRegistros = [];
  state.demandasRegistrosLoaded = false;

  try {
    renderDemandasRegistros();
    openModal(modalDemandasRegistros);
  } catch (_e) {}
}

async function applyDemandasRegistrosSearch() {
  const { dataInicio, dataFim, texto } = state.demandasRegistrosFilters;
  const hasCriteria = !!(String(dataInicio || '').trim() || String(dataFim || '').trim() || String(texto || '').trim());
  if (!hasCriteria) {
    hideDemandasRegistrosFeedback();
    renderDemandasRegistros();
    return;
  }

  const inicioInvalido = String(dataInicio || '').trim() && !parseInputDate(dataInicio);
  const fimInvalido = String(dataFim || '').trim() && !parseInputDate(dataFim);
  if (inicioInvalido || fimInvalido) {
    demandasRegistrosBody.innerHTML = '<tr><td colspan="9">Data inválida. Use o formato dd/mm/aaaa.</td></tr>';
    hideDemandasRegistrosFeedback();
    return;
  }
  hideDemandasRegistrosFeedback();

  let shownSearching = false;
  const searchingTimer = window.setTimeout(() => {
    shownSearching = true;
    void showDemandasRegistrosFeedback('searching');
  }, 1000);

  if (!state.demandasRegistrosLoaded) {
    state.demandasRegistrosLoaded = true;
    try {
      await loadDemandasRegistros();
    } catch (error) {
      window.clearTimeout(searchingTimer);
      state.demandasRegistrosLoaded = false;
      showMsg(error.message || 'Falha ao carregar demandas e registros.');
      demandasRegistrosBody.innerHTML = '<tr><td colspan="9">Falha ao carregar dados.</td></tr>';
      hideDemandasRegistrosFeedback();
      return;
    }
  }
  window.clearTimeout(searchingTimer);
  renderDemandasRegistros();
  if (shownSearching) {
    hideDemandasRegistrosFeedback();
  }
  if (demandasRegistrosFilteredCount === 0) {
    await showDemandasRegistrosFeedback('no_result');
  } else {
    hideDemandasRegistrosFeedback();
  }
}

async function openConfig(nome) {
  state.selectedAtendente = nome;
  document.getElementById('cfg-user-name').textContent = nome;

  try {
    await runAction('abrir configurações', 'Carregando configurações...', null, null, async () => {
      await loadSelectedSolicitacoes();
      if (isAdmin) {
        await loadSelectedHistorico();
        renderAtividades();
        renderHistoricoSelecionado();
      } else {
        state.selectedHistorico = [];
      }
      renderSolicitacoesSelecionado();
      setActiveTab(isAdmin ? 'atividades' : 'solicitacoes');
      openModal(modalConfig);
    });
  } catch (_e) {}
}

async function loadAdminData() {
  const started = performance.now();
  const [dashboard, demandasData] = await Promise.all([
    api('/api/dashboard/admin'),
    api('/api/solicitacoes').catch((error) => {
      console.warn('[Admin] não foi possível atualizar o gráfico de status:', error.message);
      return { solicitacoes: [] };
    })
  ]);
  state.cards = (dashboard.cards || []).sort((a, b) =>
    String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' })
  );
  state.statusSummary = buildStatusSummary(demandasData.solicitacoes || []);
  state.dashboardUrl = dashboard.dashboardUrl || state.dashboardUrl;
  console.log(`[Admin] cards carregados: ${state.cards.length}, tempo: ${Math.round(performance.now() - started)}ms`);
}

function scheduleRealtimeRefresh() {
  if (realtimeRefreshTimer) clearTimeout(realtimeRefreshTimer);
  realtimeRefreshTimer = setTimeout(() => {
    realtimeRefreshTimer = null;
    void refreshSilently();
  }, 300);
}

function connectRealtimeStream() {
  if (typeof window.EventSource === 'undefined') return;
  const token = String(getToken() || '').trim();
  if (!token) return;

  if (realtimeStream) {
    realtimeStream.close();
    realtimeStream = null;
  }

  const streamUrl = `${getApiBaseUrl()}/api/events?token=${encodeURIComponent(token)}`;
  realtimeStream = new EventSource(streamUrl);
  realtimeStream.addEventListener('connected', () => {
    console.log('[Admin] stream conectado');
  });
  realtimeStream.addEventListener('demandas:update', () => {
    scheduleRealtimeRefresh();
  });
  realtimeStream.addEventListener('error', () => {});
}

function disconnectRealtimeStream() {
  if (realtimeRefreshTimer) {
    clearTimeout(realtimeRefreshTimer);
    realtimeRefreshTimer = null;
  }
  if (realtimeStream) {
    realtimeStream.close();
    realtimeStream = null;
  }
}

async function refreshSilently() {
  if (document.hidden || refreshInFlight) return;
  refreshInFlight = true;
  try {
    await loadAdminData();
    renderCards();
    if (state.selectedAtendente) {
      const loaders = [loadSelectedSolicitacoes()];
      if (isAdmin) loaders.push(loadSelectedHistorico());
      await Promise.all(loaders);
      renderSolicitacoesSelecionado();
      if (isAdmin) renderHistoricoSelecionado();
    }
  } catch (error) {
    console.error('[Admin] atualização silenciosa com erro:', error.message);
  } finally {
    refreshInFlight = false;
  }
}

document.getElementById('btn-dashboard').addEventListener('click', () => window.open(state.dashboardUrl, '_blank'));

document.getElementById('btn-logout').addEventListener('click', async () => {
  clearSession();
  await showStatus('excluido', 'Sessão encerrada');
  window.location.href = 'login.html';
});

document.getElementById('btn-close-config').addEventListener('click', () => closeModal(modalConfig));
document.getElementById('btn-close-sol').addEventListener('click', () => {
  clearSolicitacaoInputs();
  closeModal(modalSolicitacao);
});
document.getElementById('btn-close-colab').addEventListener('click', () => {
  clearNovoColabInputs();
  closeModal(modalNovoColab);
});
document.getElementById('btn-close-delete').addEventListener('click', () => closeModal(modalConfirmDelete));
document.getElementById('btn-open-demandas-registros').addEventListener('click', () => {
  void openDemandasRegistros();
});
document.getElementById('btn-close-demandas-registros').addEventListener('click', () => {
  clearDemandasRegistrosInputs();
  closeModal(modalDemandasRegistros);
});
if (btnCloseDrSearchFeedback) {
  btnCloseDrSearchFeedback.addEventListener('click', () => hideDemandasRegistrosFeedback());
}
modalDemandasRegistros.addEventListener('click', (event) => {
  if (event.target === modalDemandasRegistros) {
    clearDemandasRegistrosInputs();
  }
});
document.getElementById('btn-toggle-data-search').addEventListener('click', () => {
  dataSearchWrap.classList.toggle('open');
  slotDataSearch.classList.toggle('is-open');
  if (dataSearchWrap.classList.contains('open')) {
    dataSearchStart.focus();
  }
});
document.getElementById('btn-toggle-text-search').addEventListener('click', () => {
  textSearchWrap.classList.toggle('open');
  slotTextSearch.classList.toggle('is-open');
  if (textSearchWrap.classList.contains('open')) {
    textSearchInput.focus();
  }
});
dataSearchStart.addEventListener('change', () => {
  state.demandasRegistrosFilters.dataInicio = dataSearchStart.value || '';
  void applyDemandasRegistrosSearch();
});
dataSearchEnd.addEventListener('change', () => {
  state.demandasRegistrosFilters.dataFim = dataSearchEnd.value || '';
  void applyDemandasRegistrosSearch();
});
dataSearchStart.addEventListener('input', () => {
  state.demandasRegistrosFilters.dataInicio = dataSearchStart.value || '';
  void applyDemandasRegistrosSearch();
});
dataSearchEnd.addEventListener('input', () => {
  state.demandasRegistrosFilters.dataFim = dataSearchEnd.value || '';
  void applyDemandasRegistrosSearch();
});
textSearchInput.addEventListener('input', () => {
  state.demandasRegistrosFilters.texto = textSearchInput.value || '';
  void applyDemandasRegistrosSearch();
});

document.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => {
  setActiveTab(btn.dataset.tab);
}));

document.getElementById('btn-new-solicitacao').addEventListener('click', () => openSolicitacao());
document.getElementById('btn-assign-all').addEventListener('click', async () => {
  if (!state.selectedSolicitacoes.length) return;
  try {
    await runAction('atribuir todas solicitações', 'Atribuindo todas as solicitações...', 'atribuido', 'Solicitações atribuídas', async () => {
      for (const row of state.selectedSolicitacoes) {
        if (row.isDraft) {
          const created = await api('/api/solicitacoes', {
            method: 'POST',
            body: JSON.stringify({
              area: row.area,
              categoria: row.categoria,
              meta: Number(row.meta),
              descricao: row.descricao,
              atendenteNome: state.selectedAtendente
            })
          });
          if (created?.id) markRecentlyAssigned(created.id);
        } else {
          await api(`/api/solicitacoes/${encodeURIComponent(row.id)}/atribuir`, {
            method: 'POST',
            body: JSON.stringify({ atendenteNome: state.selectedAtendente })
          });
          markRecentlyAssigned(row.id);
        }
      }
      setDraftsForSelected([]);
      await loadSelectedSolicitacoes();
      await loadAdminData();
      renderSolicitacoesSelecionado();
      renderCards();
    });
  } catch (_e) {}
});

document.getElementById('form-solicitacao').addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = {
    area: document.getElementById('sol-area').value,
    categoria: document.getElementById('sol-categoria').value,
    meta: Number(document.getElementById('sol-meta').value),
    descricao: document.getElementById('sol-descricao').value.trim()
  };

  try {
    await runAction('salvar solicitação', 'Salvando solicitação...', 'salvo', 'Solicitação salva', async () => {
      if (state.editingId) {
        const draft = getDraftsForSelected().find((item) => item.id === state.editingId);
        if (draft) {
          draft.area = payload.area;
          draft.categoria = payload.categoria;
          draft.meta = payload.meta;
          draft.descricao = payload.descricao;
          setDraftsForSelected([...getDraftsForSelected()]);
        } else {
          await api(`/api/solicitacoes/${encodeURIComponent(state.editingId)}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
        }
      } else {
        const draftId = `RASC-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const drafts = getDraftsForSelected();
        drafts.unshift({
          id: draftId,
          area: payload.area,
          categoria: payload.categoria,
          descricao: payload.descricao,
          meta: payload.meta,
          dataRegistro: '',
          finalizado: '',
          atribuidaPara: '',
          isDraft: true
        });
        setDraftsForSelected(drafts);
        console.log('[Admin] solicitação salva como rascunho local; aguardando atribuição');
      }

      closeModal(modalSolicitacao);
      await loadSelectedSolicitacoes();
      await loadAdminData();
      renderSolicitacoesSelecionado();
      renderCards();
    });
  } catch (_e) {}
});

document.getElementById('form-novo-colab').addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = {
    nome: document.getElementById('colab-nome').value.trim(),
    ramal: document.getElementById('colab-ramal').value.trim(),
    role: document.getElementById('colab-role').value,
    genero: document.getElementById('colab-genero').value
  };

  try {
    await runAction('criar colaborador', 'Criando colaborador...', 'salvo', 'Colaborador criado', async () => {
      await api('/api/users', {
        method: 'POST',
        body: JSON.stringify(body)
      });
      event.target.reset();
      closeModal(modalNovoColab);
      await loadAdminData();
      renderCards();
    });
  } catch (_e) {}
});

document.getElementById('btn-confirm-delete').addEventListener('click', async () => {
  try {
    await runAction('desativar colaborador', 'Desativando colaborador...', 'excluido', 'Colaborador desativado', async () => {
      await api(`/api/users/${encodeURIComponent(state.selectedAtendente)}`, { method: 'DELETE' });
      closeModal(modalConfirmDelete);
      closeModal(modalConfig);
      await loadAdminData();
      renderCards();
    });
  } catch (_e) {}
});

setupSolicitacaoForm();
setupUiForRole();
(async () => {
  try {
    await runAction('carregar dashboard admin', 'Carregando painel admin...', null, null, async () => {
      await loadAdminData();
      renderCards();
      connectRealtimeStream();
    });
    setInterval(() => {
      void refreshSilently();
    }, SILENT_REFRESH_MS);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        void refreshSilently();
      }
    });
    window.addEventListener('focus', () => {
      void refreshSilently();
    });
    window.addEventListener('beforeunload', () => {
      disconnectRealtimeStream();
    });
  } catch (_e) {}
})();



