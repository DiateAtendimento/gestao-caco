import { api, requireAuth, clearSession, initThemeIcon } from './auth.js';
import { ACTIVITIES, SUBJECT_OPTIONS } from './data.js';
import { showLoading, showStatus, mountInlineLottie, showAtribuicaoRecebida, showMessageDialog, promptText } from './feedback.js';
import { attachAvatar, setCustomAvatar, DEFAULT_AVATAR_MARKER } from './avatar.js';

const user = requireAuth('colaborador');
if (!user) throw new Error('Sessão inválida');
initThemeIcon();

const state = {
  profile: null,
  demandas: [],
  sigaRegistros: [],
  webconfRegistros: [],
  editingWebconfId: null,
  telefoneRegistros: [],
  telefoneTransferGroups: [],
  editingTelefoneId: null,
  selectedTelefoneTransfer: null,
  webconfDraft: {
    qualWebconferencia: '',
    data: '',
    horario: '',
    enteCompareceu: '',
    participants: []
  },
  webconfFilters: {
    dataInicio: '',
    dataFim: '',
    texto: ''
  },
  telefoneFilters: {
    dataInicio: '',
    dataFim: '',
    texto: ''
  },
  redirectReceived: [],
  redirectSent: [],
  redirectContext: null,
  selectedRedirectTarget: '',
  demandSearchTerm: ''
};

const atividadesEl = document.getElementById('atividades');
const demandasEl = document.getElementById('demandas');
const sigaBodyEl = document.getElementById('registros-siga-body');
const sigaBlockEl = document.getElementById('siga-block');
const webconfBlockEl = document.getElementById('webconf-block');
const webconfBodyEl = document.getElementById('webconf-body');
const telefoneBlockEl = document.getElementById('telefone-block');
const telefoneBodyEl = document.getElementById('telefone-body');
const modalWebconfWizard = document.getElementById('modal-webconf-wizard');
const modalWebconfParticipantes = document.getElementById('modal-webconf-participantes');
const modalWebconfEditParticipante = document.getElementById('modal-webconf-edit-participante');
const modalTelefoneForm = document.getElementById('modal-telefone-form');
const modalTelefoneDetalhe = document.getElementById('modal-telefone-detalhe');
const modalDemandaDetalhe = document.getElementById('modal-demanda-detalhe');
const modalDemandaFluxo = document.getElementById('modal-demanda-fluxo');
const modalRedir = document.getElementById('modal-redir');
const modalRedirCriar = document.getElementById('modal-redir-criar');
const demandaDetalheContent = document.getElementById('demanda-detalhe-content');
const demandaFluxoTitleEl = document.getElementById('demanda-fluxo-title');
const demandaFluxoInitialEl = document.getElementById('demanda-fluxo-initial');
const demandaFluxoListEl = document.getElementById('demanda-fluxo-list');
const redirBadgeEl = document.getElementById('redir-badge');
const redirUnificadoBodyEl = document.getElementById('redir-unificado-body');
const redirObservacoesEl = document.getElementById('redir-observacoes');
const redirFromAvatarEl = document.getElementById('redir-from-avatar');
const redirFromNameEl = document.getElementById('redir-from-name');
const redirToAvatarEl = document.getElementById('redir-to-avatar');
const redirToNameEl = document.getElementById('redir-to-name');
const redirToPickerEl = document.getElementById('redir-to-picker');
const redirToListEl = document.getElementById('redir-to-list');
const telefoneTransferInputEl = document.getElementById('telefone-transferido-input');
const telefoneTransferListEl = document.getElementById('telefone-transferido-list');
const webconfRegistrosCountEl = document.getElementById('webconf-registros-count');
const slotWebconfDataSearch = document.getElementById('slot-webconf-data-search');
const slotWebconfTextSearch = document.getElementById('slot-webconf-text-search');
const webconfDataSearchWrap = document.getElementById('webconf-data-search-wrap');
const webconfTextSearchWrap = document.getElementById('webconf-text-search-wrap');
const webconfDataSearchStart = document.getElementById('webconf-data-search-start');
const webconfDataSearchEnd = document.getElementById('webconf-data-search-end');
const webconfTextSearchInput = document.getElementById('webconf-text-search-input');
const telefoneRegistrosCountEl = document.getElementById('telefone-registros-count');
const slotTelefoneDataSearch = document.getElementById('slot-telefone-data-search');
const slotTelefoneTextSearch = document.getElementById('slot-telefone-text-search');
const telefoneDataSearchWrap = document.getElementById('telefone-data-search-wrap');
const telefoneTextSearchWrap = document.getElementById('telefone-text-search-wrap');
const telefoneDataSearchStart = document.getElementById('telefone-data-search-start');
const telefoneDataSearchEnd = document.getElementById('telefone-data-search-end');
const telefoneTextSearchInput = document.getElementById('telefone-text-search-input');
const msgEl = document.getElementById('msg');
const seenDemandasKey = `seenDemandas:${user.nome}`;
const SILENT_REFRESH_MS = 15000;
let refreshInFlight = false;
let realtimeStream = null;
let realtimeConnected = false;
let realtimeRefreshTimer = null;
let webconfStep = 1;
let webconfEditIndex = -1;
const profilePhotoInput = document.getElementById('profile-photo-input');
const btnChangePhoto = document.getElementById('btn-change-photo');
const modalProfilePhoto = document.getElementById('modal-profile-photo');
const profilePhotoPreview = document.getElementById('profile-photo-preview');
const btnCloseProfilePhoto = document.getElementById('btn-close-profile-photo');
const btnReplaceProfilePhoto = document.getElementById('btn-replace-profile-photo');
const btnRemoveProfilePhoto = document.getElementById('btn-remove-profile-photo');
const demandasLocalSearch = document.getElementById('demandas-local-search');
const demandasLocalCount = document.getElementById('demandas-local-count');
const MAX_PROFILE_PHOTO_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_PROFILE_PHOTO_DATA_URL_LENGTH = 44000;
const ACTIVITY_LINKS = {
  Webconferencia: 'https://outlook.office.com/bookings/calendar',
  Registrosiga: 'https://siga-rpps.sistema.gov.br/dashboard-mps/solicitacao/lista',
  Sei: 'https://colaboragov.sei.gov.br/sip/modulos/MF/login_especial/login_especial.php?sigla_orgao_sistema=MGI&sigla_sistema=SEI',
  Gescon: 'https://novogescon.previdencia.gov.br/gescon/',
  Taxigov: 'https://auth.wexp.com.br/account/login?returnUrl=%2Fconnect%2Fauthorize%2Fcallback%3Fclient_id%3Dmvc%26redirect_uri%3Dhttps%253A%252F%252Fmobgov.wexp.com.br%252Fsignin-oidc%26response_type%3Dcode%2520id_token%26scope%3Dopenid%2520profile%2520wExpoPublicAPI%26response_mode%3Dform_post%26nonce%3D639082430395886225.MDc1YzM0Y2EtZmM3OC00ZGRhLWJkYTItZjU0ZjEwZTBjMTcwNjg3MTljMmMtNjQzMi00ZjdiLTljM2UtOWI3ZjMxNjMwNTUy%26state%3DCfDJ8OjS9ljEBdxDjFgdWE_ng_qA7trVo1hWSqhL_-8aV-Ix6SAnKNVBDh8AemhJgzDa0wCIlQB_f4PkkxPqJBlMDXFMIpydFB1MrJ8hqxpct1B1IGjjHYmc0regbOvrChKLLOb_r_PZk7h1FSQqHaJqN54JIZMuMldHGdOalaCPDwvSyF0RgjhOk7Tv6ClSz8RFkaSVX5rF6nygMeS8DtsCQ8ebVXIqV5JigloqU335r8EzTkSbRJBenWSQtnzDsVpixEmCFRPuD7tzhXGmvWF52b_tnTrUq9jwlmqLwfA4GbSfIrTzfTJH-NJvxLzaV56xBdiY8O_SU6HGkFtmDUh5EX0%26x-client-SKU%3DID_NETSTANDARD1_4%26x-client-ver%3D5.2.0.0',
  Phplist: 'https://maillist-listas.trabalho.gov.br/lists/admin/?page=logout&err=1'
};

function populateSubjectSelect(selectEl) {
  if (!selectEl) return;
  selectEl.innerHTML = `
    <option value="">Selecione o assunto</option>
    ${SUBJECT_OPTIONS.map((item) => `<option value="${item}">${item}</option>`).join('')}
  `;
}

function showMsg(text) {
  msgEl.textContent = text || '';
}

function getApiBaseUrl() {
  return window.GESTAO_API_URL
    || localStorage.getItem('apiBaseUrl')
    || 'https://gestao-caco-backend.onrender.com';
}

function getSessionToken() {
  return String(sessionStorage.getItem('token') || '').trim();
}

function openModal(el) {
  if (el) el.classList.add('open');
}

function closeModal(el) {
  if (el) el.classList.remove('open');
}

function isEnabled(value) {
  return String(value || '').trim().toLowerCase() === 'sim';
}

function normalizeTextValue(value) {
  return String(value || '').trim().toLowerCase();
}

function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('O arquivo selecionado não é uma imagem válida.'));
      img.onload = () => resolve(img);
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function prepareProfilePhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  }
  if (file.size > MAX_PROFILE_PHOTO_SOURCE_BYTES) {
    throw new Error('A imagem original deve ter no máximo 8 MB.');
  }

  const img = await loadImageFile(file);
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível processar a imagem.');

  const cropSize = Math.min(img.naturalWidth, img.naturalHeight);
  const sourceX = (img.naturalWidth - cropSize) / 2;
  const sourceY = (img.naturalHeight - cropSize) / 2;
  context.drawImage(img, sourceX, sourceY, cropSize, cropSize, 0, 0, size, size);

  for (const quality of [0.82, 0.7, 0.58, 0.46, 0.34]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_PROFILE_PHOTO_DATA_URL_LENGTH) return dataUrl;
  }
  throw new Error('Não foi possível reduzir a foto para o tamanho permitido.');
}

function setupProfilePhoto() {
  if (!profilePhotoInput || !btnChangePhoto || !modalProfilePhoto) return;

  const syncPhotoPreview = () => {
    attachAvatar(profilePhotoPreview, state.profile?.nome || user.nome);
  };
  const setPhotoActionsDisabled = (disabled) => {
    btnChangePhoto.disabled = disabled;
    if (btnReplaceProfilePhoto) btnReplaceProfilePhoto.disabled = disabled;
    if (btnRemoveProfilePhoto) btnRemoveProfilePhoto.disabled = disabled;
  };

  btnChangePhoto.addEventListener('click', () => {
    syncPhotoPreview();
    openModal(modalProfilePhoto);
  });
  btnCloseProfilePhoto?.addEventListener('click', () => closeModal(modalProfilePhoto));
  btnReplaceProfilePhoto?.addEventListener('click', () => profilePhotoInput.click());
  modalProfilePhoto.addEventListener('click', (event) => {
    if (event.target === modalProfilePhoto) closeModal(modalProfilePhoto);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modalProfilePhoto.classList.contains('open')) {
      closeModal(modalProfilePhoto);
    }
  });

  btnRemoveProfilePhoto?.addEventListener('click', async () => {
    setPhotoActionsDisabled(true);
    try {
      await runAction('remover foto do perfil', 'Removendo foto...', 'salvo', 'Foto removida. Avatar padrão ativado', async () => {
        await api('/api/profile/me/photo', {
          method: 'PUT',
          body: JSON.stringify({ photo: DEFAULT_AVATAR_MARKER })
        });
        state.profile = { ...state.profile, foto: DEFAULT_AVATAR_MARKER };
        setCustomAvatar(user.nome, DEFAULT_AVATAR_MARKER);
        attachAvatar(document.getElementById('me-avatar'), user.nome);
        syncPhotoPreview();
        closeModal(modalProfilePhoto);
      });
    } catch (_error) {
      // runAction já apresenta a mensagem ao usuário.
    } finally {
      setPhotoActionsDisabled(false);
    }
  });

  profilePhotoInput.addEventListener('change', async () => {
    const file = profilePhotoInput.files?.[0];
    profilePhotoInput.value = '';
    if (!file) return;

    setPhotoActionsDisabled(true);
    try {
      await runAction('trocar foto do perfil', 'Atualizando foto...', 'salvo', 'Foto do perfil atualizada', async () => {
        const photo = await prepareProfilePhoto(file);
        await api('/api/profile/me/photo', {
          method: 'PUT',
          body: JSON.stringify({ photo })
        });
        state.profile = { ...state.profile, foto: photo };
        setCustomAvatar(user.nome, photo);
        attachAvatar(document.getElementById('me-avatar'), user.nome);
        syncPhotoPreview();
        closeModal(modalProfilePhoto);
      });
    } catch (_error) {
      // runAction já apresenta a mensagem ao usuário.
    } finally {
      setPhotoActionsDisabled(false);
    }
  });
}

function truncateText(value, size = 90) {
  const text = String(value || '').trim();
  if (text.length <= size) return text;
  return `${text.slice(0, size)}...`;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildDemandFlowStepDescription(step) {
  const parts = [];
  const observacoes = String(step.observacoes || '').trim();
  const motivoDevolucao = String(step.motivoDevolucao || '').trim();
  const status = String(step.status || '').trim();
  const envio = String(step.dataHoraEnvio || '').trim();
  const resposta = String(step.dataHoraResposta || '').trim();

  if (observacoes) parts.push(observacoes);
  if (motivoDevolucao) parts.push(`Motivo da devolução: ${motivoDevolucao}`);
  if (status) parts.push(`Status: ${status}`);
  if (envio) parts.push(`Enviado em: ${envio}`);
  if (resposta) parts.push(`Respondido em: ${resposta}`);
  return parts.join('\n');
}

function renderDemandFlowModal(data) {
  if (!demandaFluxoListEl || !demandaFluxoInitialEl || !demandaFluxoTitleEl) return;
  const demanda = data?.demanda || {};
  const etapas = Array.isArray(data?.etapas) ? data.etapas : [];
  const descricaoInicial = String(demanda.descricao || demanda.detalhamento || '-').trim() || '-';
  demandaFluxoTitleEl.textContent = `Redirecionamentos - ${demanda.id || '-'}${descricaoInicial && descricaoInicial !== '-' ? `, ${truncateText(descricaoInicial, 60)}` : ''}`;
  demandaFluxoInitialEl.textContent = descricaoInicial;
  demandaFluxoListEl.innerHTML = '';

  if (!etapas.length) {
    demandaFluxoListEl.innerHTML = '<div class="empty-state-box"><p>Nenhum redirecionamento registrado para esta demanda.</p></div>';
    return;
  }

  etapas.forEach((step) => {
    const card = document.createElement('article');
    card.className = 'flow-step-card';
    const description = buildDemandFlowStepDescription(step) || 'Sem observações informadas.';
    card.innerHTML = `
      <div class="flow-people-grid">
        <div class="flow-person-card">
          <span class="flow-person-label">De</span>
          <div class="flow-person-box">
            <img data-flow-avatar="${escapeHtml(step.deColaborador || '')}" alt="${escapeHtml(step.deColaborador || 'Origem')}" />
            <strong>${escapeHtml(step.deColaborador || '-')}</strong>
          </div>
        </div>
        <div class="flow-arrow" aria-hidden="true"><i class="bi bi-arrow-right"></i></div>
        <div class="flow-person-card">
          <span class="flow-person-label">Para</span>
          <div class="flow-person-box">
            <img data-flow-avatar="${escapeHtml(step.paraColaborador || '')}" alt="${escapeHtml(step.paraColaborador || 'Destino')}" />
            <strong>${escapeHtml(step.paraColaborador || '-')}</strong>
          </div>
        </div>
      </div>
      <div class="flow-text-block">
        <div class="flow-step-head">
          <span class="flow-step-id">${escapeHtml(step.idRedirecionamento || '-')}</span>
          <span class="flow-step-status">${escapeHtml(step.status || '-')}</span>
        </div>
        <pre class="flow-step-description">${escapeHtml(description)}</pre>
      </div>
    `;
    demandaFluxoListEl.appendChild(card);
    const [fromAvatar, toAvatar] = card.querySelectorAll('[data-flow-avatar]');
    if (fromAvatar) {
      fromAvatar.dataset.flowAvatar = step.deColaborador || '';
      fromAvatar.alt = step.deColaborador || 'Origem';
    }
    if (toAvatar) {
      toAvatar.dataset.flowAvatar = step.paraColaborador || '';
      toAvatar.alt = step.paraColaborador || 'Destino';
    }
  });

  demandaFluxoListEl.querySelectorAll('[data-flow-avatar]').forEach((img) => {
    attachAvatar(img, img.dataset.flowAvatar || '');
  });
}

async function openDemandFlowModal(demandaId, rowIndex = null) {
  try {
    const query = rowIndex ? `?rowIndex=${encodeURIComponent(rowIndex)}` : '';
    const data = await api(`/api/demandas/${encodeURIComponent(demandaId)}/fluxo${query}`);
    renderDemandFlowModal(data);
    openModal(modalDemandaFluxo);
  } catch (error) {
    await showStatus('erro', `Erro ao carregar fluxo: ${error.message}`);
  }
}

function parseBrDate(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function parseInputDate(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!br) return null;
  const date = new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]));
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}

function webconfMatchesDateRange(dateText, startInput, endInput) {
  const date = parseBrDate(dateText);
  const start = parseInputDate(startInput);
  const end = parseInputDate(endInput);
  if (start) {
    if (!date || date < start) return false;
  }
  if (end) {
    if (!date || date > end) return false;
  }
  return true;
}

function getFilteredWebconfRegistros() {
  const { dataInicio, dataFim, texto } = state.webconfFilters;
  const term = normalizeTextValue(texto);
  const hasDateFilter = !!(String(dataInicio || '').trim() || String(dataFim || '').trim());
  const hasTextFilter = !!term;
  const hasCriteria = hasDateFilter || hasTextFilter;

  if (!hasCriteria) {
    return { hasCriteria, filtered: state.webconfRegistros };
  }

  const filtered = state.webconfRegistros.filter((row) => {
    const matchesDate = !hasDateFilter || webconfMatchesDateRange(row.data, dataInicio, dataFim);
    const bag = [
      row.id,
      row.qualWebconferencia,
      row.data,
      row.horario,
      row.atendente,
      row.enteCompareceu,
      row.enteNaoCompareceu,
      row.quantidadeAtendida,
      row.participantes
    ].map(normalizeTextValue).join(' ');
    const matchesText = !hasTextFilter || bag.includes(term);
    return matchesDate && matchesText;
  });
  return { hasCriteria, filtered };
}

function getFilteredTelefoneRegistros() {
  const { dataInicio, dataFim, texto } = state.telefoneFilters;
  const term = normalizeTextValue(texto);
  const hasDateFilter = !!(String(dataInicio || '').trim() || String(dataFim || '').trim());
  const hasTextFilter = !!term;
  const hasCriteria = hasDateFilter || hasTextFilter;

  if (!hasCriteria) {
    return { hasCriteria, filtered: state.telefoneRegistros };
  }

  const filtered = state.telefoneRegistros.filter((row) => {
    const matchesDate = !hasDateFilter || webconfMatchesDateRange(row.dataRegistro, dataInicio, dataFim);
    const bag = [
      row.id,
      row.assunto,
      row.descricao,
      row.dataRegistro,
      row.atendente,
      row.transferidoPara,
      row.coordenacao,
      row.detalhamento
    ].map(normalizeTextValue).join(' ');
    const matchesText = !hasTextFilter || bag.includes(term);
    return matchesDate && matchesText;
  });
  return { hasCriteria, filtered };
}

async function runAction(actionName, loadingText, successType, successText, fn) {
  const started = performance.now();
  let loading = null;
  let loadingShown = false;
  const loadingDelayMs = 450;
  const loadingTimer = window.setTimeout(async () => {
    loadingShown = true;
    loading = await showLoading(loadingText);
  }, loadingDelayMs);
  console.log(`[Colaborador] ${actionName} iniciado`);

  try {
    const result = await fn();
    console.log(`[Colaborador] ${actionName} concluído em ${Math.round(performance.now() - started)}ms`);
    if (successText) {
      await showStatus(successType, successText);
    }
    return result;
  } catch (error) {
    console.error(`[Colaborador] ${actionName} erro:`, error.message);
    showMsg(error.message);
    await showStatus('erro', `Erro: ${error.message}`);
    throw error;
  } finally {
    window.clearTimeout(loadingTimer);
    if (loadingShown && loading?.close) {
      loading.close();
    }
  }
}

function renderAtividades() {
  atividadesEl.innerHTML = '';
  atividadesEl.classList.remove('count-1', 'count-2', 'count-3plus');

  if (!state.profile?.atividades?.length) {
    const box = document.createElement('div');
    box.className = 'empty-state-box';
    box.innerHTML = `
      <div id="lottie-sem-atividade"></div>
      <p>Nenhuma atividade vinculada no momento.</p>
    `;
    atividadesEl.appendChild(box);
    mountInlineLottie('lottie-sem-atividade', 'sem_atividade', true);
    return;
  }

  const totalAtividades = state.profile.atividades.length;
  if (totalAtividades === 1) {
    atividadesEl.classList.add('count-1');
  } else if (totalAtividades === 2) {
    atividadesEl.classList.add('count-2');
  } else {
    atividadesEl.classList.add('count-3plus');
  }

  state.profile.atividades.forEach((key) => {
    const activity = ACTIVITIES.find((a) => a.key === key);
    const link = ACTIVITY_LINKS[key] || '';
    const chip = document.createElement('div');
    chip.className = `activity-chip ${link ? 'linked' : ''}`;
    chip.innerHTML = `
      <img src="${activity?.icon || 'assets/icons/ti.svg'}" alt="${activity?.label || key}" />
      <div>${activity?.label || key}</div>
    `;
    if (link) {
      chip.title = 'Abrir em nova aba';
      chip.tabIndex = 0;
      chip.addEventListener('click', () => window.open(link, '_blank', 'noopener,noreferrer'));
      chip.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          window.open(link, '_blank', 'noopener,noreferrer');
        }
      });
    }
    atividadesEl.appendChild(chip);
  });
}

function renderDemandas() {
  demandasEl.innerHTML = '';
  renderDemandSummary();
  const term = normalizeTextValue(state.demandSearchTerm);
  const abertas = state.demandas
    .filter((d) => !d.concluido)
    .filter((d) => {
      if (!term) return true;
      return [d.id, d.area, d.categoria, d.descricao, d.finalizado]
        .map(normalizeTextValue)
        .join(' ')
        .includes(term);
    });

  if (demandasLocalCount) {
    demandasLocalCount.textContent = `${abertas.length} demanda${abertas.length === 1 ? '' : 's'}`;
  }

  if (!abertas.length) {
    const emptyMessage = term
      ? 'Nenhuma demanda corresponde à busca informada.'
      : 'Nenhuma demanda atribuída para você.';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td colspan="5">
        <div class="empty-state-table">
          <div id="lottie-sem-atribuicao"></div>
          <p>${emptyMessage}</p>
        </div>
      </td>
    `;
    demandasEl.appendChild(tr);
    mountInlineLottie('lottie-sem-atribuicao', 'sem_atribuicao', true);
    return;
  }

  abertas.forEach((d) => {
    const andamentoDot = d.finalizado === 'Em andamento' ? '<span class="status-dot andamento"></span>' : '';
    const categoriaClass = String(d.categoria || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const noteBtn = d.motivoReabertura
      ? `<button class="btn-note" data-note="${d.id}" type="button" title="Motivo da reabertura">🗒</button>`
      : '';
    const tr = document.createElement('tr');
    const descricaoPreview = String(d.descricao || '').trim();
    tr.innerHTML = `
      <td>${andamentoDot}${d.id}</td>
      <td>${d.area}</td>
      <td><span class="cat-badge ${categoriaClass}">${d.categoria || '-'}</span></td>
      <td>
        <div class="demand-desc-wrap">
          <div class="demand-desc-preview">${descricaoPreview || '-'}</div>
        </div>
      </td>
      <td>
        <div class="status-actions">
          <button class="detail-inline-btn" data-detail="${d.id}" data-row-index="${d.rowIndex || ''}" type="button" title="Ver detalhamento">
            <i class="bi bi-eye-fill" aria-hidden="true"></i>
          </button>
          <button class="detail-inline-btn flow-inline-btn" data-flow="${d.id}" data-row-index="${d.rowIndex || ''}" type="button" title="Ver fluxo da demanda">
            <i class="bi bi-file-earmark-text-fill" aria-hidden="true"></i>
          </button>
          <button class="detail-inline-btn redirect-btn" data-redirect="${d.id}" data-row-index="${d.rowIndex || ''}" type="button" title="Redirecionar demanda">
            <i class="bi bi-arrow-left-right" aria-hidden="true"></i>
          </button>
          ${noteBtn}
          <button class="btn-status andamento" data-start="${d.id}" data-row-index="${d.rowIndex || ''}" type="button">Em andamento</button>
          <button class="btn-status concluido" data-done="${d.id}" data-row-index="${d.rowIndex || ''}" type="button">Concluído</button>
        </div>
      </td>
    `;
    demandasEl.appendChild(tr);
  });

  demandasEl.querySelectorAll('[data-start]').forEach((btn) => {
    btn.addEventListener('click', () => updateStatus(btn.dataset.start, 'Em andamento', btn.dataset.rowIndex));
  });
  demandasEl.querySelectorAll('[data-done]').forEach((btn) => {
    btn.addEventListener('click', () => updateStatus(btn.dataset.done, 'Concluído', btn.dataset.rowIndex));
  });
  demandasEl.querySelectorAll('[data-note]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const demanda = abertas.find((d) => d.id === btn.dataset.note);
      if (!demanda) return;
      await showMessageDialog({
        title: 'Motivo da reabertura',
        message: demanda.motivoReabertura,
        closeLabel: 'Fechar'
      });
    });
  });
  demandasEl.querySelectorAll('[data-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.detail;
      const rowIndex = Number(btn.dataset.rowIndex || 0) || null;
      const demanda = abertas.find((d) => d.id === id && (rowIndex ? Number(d.rowIndex) === rowIndex : true))
        || abertas.find((d) => d.id === id);
      if (!demanda || !demandaDetalheContent) return;
      const detalhamento = String(demanda.detalhamento || '').trim();
      const descricao = String(demanda.descricao || '').trim();
      const text = detalhamento || descricao || '-';
      demandaDetalheContent.textContent = text;
      openModal(modalDemandaDetalhe);
    });
  });
  demandasEl.querySelectorAll('[data-redirect]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.redirect;
      const rowIndex = Number(btn.dataset.rowIndex || 0) || null;
      const demanda = abertas.find((d) => d.id === id && (rowIndex ? Number(d.rowIndex) === rowIndex : true))
        || abertas.find((d) => d.id === id);
      if (!demanda) return;
      void openRedirectCreateModal(demanda);
    });
  });
  demandasEl.querySelectorAll('[data-flow]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void openDemandFlowModal(btn.dataset.flow, Number(btn.dataset.rowIndex || 0) || null);
    });
  });
}

function renderDemandSummary() {
  const demandas = Array.isArray(state.demandas) ? state.demandas : [];
  const values = {
    'me-stat-total': demandas.length,
    'me-stat-andamento': demandas.filter((item) => normalizeTextValue(item.finalizado) === 'em andamento').length,
    'me-stat-nao-iniciadas': demandas.filter((item) => !item.concluido && !normalizeTextValue(item.finalizado)).length,
    'me-stat-concluidas': demandas.filter((item) => item.concluido).length
  };

  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value);
  });
}

function setupWorkspaceNavigation() {
  const dateElement = document.getElementById('workspace-date');
  if (dateElement) {
    dateElement.textContent = new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date());
  }

  document.querySelectorAll('.me-navigation [data-scroll-target]').forEach((button) => {
    const target = document.getElementById(button.dataset.scrollTarget || '');
    if (!target || target.classList.contains('hidden')) {
      button.classList.add('hidden');
      return;
    }
    button.classList.remove('hidden');
    button.addEventListener('click', () => {
      document.querySelectorAll('.me-navigation [data-scroll-target]').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  if (demandasLocalSearch && !demandasLocalSearch.dataset.bound) {
    demandasLocalSearch.dataset.bound = 'true';
    demandasLocalSearch.addEventListener('input', () => {
      state.demandSearchTerm = demandasLocalSearch.value || '';
      renderDemandas();
    });
  }
}

function renderRegistrosSiga() {
  sigaBodyEl.innerHTML = '';
  if (!isEnabled(state.profile?.flags?.Registrosiga)) {
    sigaBlockEl.classList.add('hidden');
    return;
  }

  sigaBlockEl.classList.remove('hidden');
  if (!state.sigaRegistros.length) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td colspan="7">
        <div class="empty-state-table">
          <div id="lottie-sem-siga"></div>
          <p>Nenhum registro pendente no SIGA.</p>
        </div>
      </td>
    `;
    sigaBodyEl.appendChild(tr);
    mountInlineLottie('lottie-sem-siga', 'sem_atribuicao', true);
    return;
  }

  state.sigaRegistros.forEach((d, index) => {
    const origem = String(d.origem || '').toLowerCase();
    const origemLabel = origem === 'webconferencia'
      ? 'Webconferência'
      : origem === 'telefone'
        ? 'Telefone'
        : 'WhatsApp';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${index + 1}</td>
      <td>${d.id}</td>
      <td>${origemLabel}</td>
      <td>${d.area}</td>
      <td>${d.dataRegistro || '-'}</td>
      <td>${d.descricao}</td>
      <td><button class="btn-status concluido" data-siga="${d.id}" data-row-index="${d.rowIndex || ''}" type="button">Registrado</button></td>
    `;
    sigaBodyEl.appendChild(tr);
  });

  sigaBodyEl.querySelectorAll('[data-siga]').forEach((btn) => {
    btn.addEventListener('click', () => registrarSiga(btn.dataset.siga, btn.dataset.rowIndex));
  });
}

function renderWebconfRegistros() {
  if (!webconfBlockEl || !webconfBodyEl) return;
  if (!isEnabled(state.profile?.flags?.Webconferencia)) {
    webconfBlockEl.classList.add('hidden');
    return;
  }

  webconfBlockEl.classList.remove('hidden');
  webconfBodyEl.innerHTML = '';
  const { hasCriteria, filtered } = getFilteredWebconfRegistros();
  if (webconfRegistrosCountEl) {
    if (hasCriteria) {
      const total = filtered.length;
      webconfRegistrosCountEl.textContent = `${total} resultado${total === 1 ? '' : 's'} encontrado${total === 1 ? '' : 's'}.`;
      webconfRegistrosCountEl.classList.remove('hidden');
    } else {
      webconfRegistrosCountEl.textContent = '';
      webconfRegistrosCountEl.classList.add('hidden');
    }
  }

  if (!filtered.length) {
    webconfBodyEl.innerHTML = '<tr><td colspan=\"9\">Nenhum registro de webconferência encontrado.</td></tr>';
    return;
  }

  filtered.forEach((row, index) => {
    const webconfKey = row.id || `legacy-${index}`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.id || '-'}</td>
      <td>${row.qualWebconferencia || '-'}</td>
      <td>${row.data || '-'}</td>
      <td>${row.horario || '-'}</td>
      <td>
        <div class=\"webconf-attendente\">
          <img data-webconf-avatar=\"${row.atendente || ''}\" alt=\"${row.atendente || 'Atendente'}\" />
          <span>${row.atendente || '-'}</span>
        </div>
      </td>
      <td>${row.enteCompareceu || row.enteNaoCompareceu || '-'}</td>
      <td>${Number(row.quantidadeAtendida || 0)}</td>
      <td>
        <button class=\"detail-inline-btn table-eye-btn\" data-webconf-participantes=\"${webconfKey}\" type=\"button\" title=\"Ver participantes\">
          <i class=\"bi bi-eye-fill\" aria-hidden=\"true\"></i>
        </button>
      </td>
      <td class="actions-cell">
        <button class="action-edit-btn" data-webconf-registro-edit="${webconfKey}" type="button" title="Editar"><i class="bi bi-pencil-fill" aria-hidden="true"></i></button>
        <button class="action-delete-btn" data-webconf-registro-delete="${webconfKey}" type="button" title="Excluir"><i class="bi bi-trash-fill" aria-hidden="true"></i></button>
      </td>
    `;
    tr.dataset.webconfKey = webconfKey;
    webconfBodyEl.appendChild(tr);
  });

  webconfBodyEl.querySelectorAll('[data-webconf-avatar]').forEach((img) => {
    attachAvatar(img, img.dataset.webconfAvatar || '');
  });

  webconfBodyEl.querySelectorAll('[data-webconf-participantes]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tr = btn.closest('tr');
      const key = tr?.dataset.webconfKey || btn.dataset.webconfParticipantes;
      const row = filtered.find((r, idx) => (r.id || `legacy-${idx}`) === key);
      document.getElementById('webconf-participantes-preview').textContent = row?.participantes || 'Sem participantes';
      openModal(modalWebconfParticipantes);
    });
  });

  webconfBodyEl.querySelectorAll('[data-webconf-registro-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = filtered.find((item, idx) => (item.id || `legacy-${idx}`) === btn.dataset.webconfRegistroEdit);
      if (!row) return;
      openWebconfWizard(row);
    });
  });

  webconfBodyEl.querySelectorAll('[data-webconf-registro-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.webconfRegistroDelete;
      if (!id || !window.confirm(`Excluir o registro ${id}?`)) return;
      try {
        await runAction('excluir registro de webconferência', 'Excluindo registro...', 'excluido', 'Registro de webconferência excluído', async () => {
          await api(`/api/webconferencia/registros/${encodeURIComponent(id)}`, { method: 'DELETE' });
          await loadData();
          renderWebconfRegistros();
        });
      } catch (_e) {}
    });
  });
}

function getTodayBrDate() {
  const today = new Date();
  const day = String(today.getDate()).padStart(2, '0');
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const year = today.getFullYear();
  return `${day}/${month}/${year}`;
}

function renderTelefoneRegistros() {
  if (!telefoneBlockEl || !telefoneBodyEl) return;
  if (!isEnabled(state.profile?.flags?.Telefone)) {
    telefoneBlockEl.classList.add('hidden');
    return;
  }

  telefoneBlockEl.classList.remove('hidden');
  telefoneBodyEl.innerHTML = '';
  const { hasCriteria, filtered } = getFilteredTelefoneRegistros();
  if (telefoneRegistrosCountEl) {
    if (hasCriteria) {
      const total = filtered.length;
      telefoneRegistrosCountEl.textContent = `${total} resultado${total === 1 ? '' : 's'} encontrado${total === 1 ? '' : 's'}.`;
      telefoneRegistrosCountEl.classList.remove('hidden');
    } else {
      telefoneRegistrosCountEl.textContent = '';
      telefoneRegistrosCountEl.classList.add('hidden');
    }
  }

  if (!filtered.length) {
    telefoneBodyEl.innerHTML = '<tr><td colspan="9">Nenhum registro de telefone encontrado.</td></tr>';
    return;
  }

  filtered.forEach((row, index) => {
    const key = row.id || `tel-${index}`;
    const tr = document.createElement('tr');
    tr.dataset.telefoneKey = key;
    tr.innerHTML = `
      <td>${row.id || '-'}</td>
      <td>${row.assunto || '-'}</td>
      <td>${truncateText(row.descricao || '-', 85)}</td>
      <td>${row.dataRegistro || '-'}</td>
      <td>
        <div class="webconf-attendente">
          <img data-telefone-avatar="${row.atendente || ''}" alt="${row.atendente || 'Atendente'}" />
          <span>${row.atendente || '-'}</span>
        </div>
      </td>
      <td>
        <div class="webconf-attendente">
          <img data-telefone-avatar="${row.transferidoPara || ''}" alt="${row.transferidoPara || 'Transferido'}" />
          <span>${row.transferidoPara || '-'}</span>
        </div>
      </td>
      <td>${row.coordenacao || '-'}</td>
      <td>
        <button class="detail-inline-btn table-eye-btn" data-telefone-detail="${key}" type="button" title="Ver detalhamento">
          <i class="bi bi-eye-fill" aria-hidden="true"></i>
        </button>
      </td>
      <td class="actions-cell">
        <button class="action-edit-btn" data-telefone-edit="${key}" type="button" title="Editar"><i class="bi bi-pencil-fill" aria-hidden="true"></i></button>
        <button class="action-delete-btn" data-telefone-delete="${key}" type="button" title="Excluir"><i class="bi bi-trash-fill" aria-hidden="true"></i></button>
      </td>
    `;
    telefoneBodyEl.appendChild(tr);
  });

  telefoneBodyEl.querySelectorAll('[data-telefone-avatar]').forEach((img) => {
    attachAvatar(img, img.dataset.telefoneAvatar || '');
  });

  telefoneBodyEl.querySelectorAll('[data-telefone-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.telefoneDetail;
      const row = filtered.find((item, idx) => (item.id || `tel-${idx}`) === key);
      if (!row) return;

      document.getElementById('telefone-detalhe-assunto').value = row.assunto || '-';
      document.getElementById('telefone-detalhe-descricao').value = row.descricao || '-';
      document.getElementById('telefone-detalhe-data').value = row.dataRegistro || '-';
      document.getElementById('telefone-detalhe-atendente').textContent = row.atendente || '-';
      document.getElementById('telefone-detalhe-transferido').textContent = row.transferidoPara || '-';
      document.getElementById('telefone-detalhe-coordenacao').textContent = row.coordenacao || '-';
      attachAvatar(document.getElementById('telefone-detalhe-atendente-avatar'), row.atendente || '');
      attachAvatar(document.getElementById('telefone-detalhe-transferido-avatar'), row.transferidoPara || '');
      openModal(modalTelefoneDetalhe);
    });
  });

  telefoneBodyEl.querySelectorAll('[data-telefone-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = filtered.find((item, idx) => (item.id || `tel-${idx}`) === btn.dataset.telefoneEdit);
      if (!row) return;
      openTelefoneForm(row);
    });
  });

  telefoneBodyEl.querySelectorAll('[data-telefone-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.telefoneDelete;
      if (!id || !window.confirm(`Excluir o registro ${id}?`)) return;
      try {
        await runAction('excluir registro de telefone', 'Excluindo registro...', 'excluido', 'Registro de telefone excluído', async () => {
          await api(`/api/telefone/registros/${encodeURIComponent(id)}`, { method: 'DELETE' });
          await loadData();
          renderTelefoneRegistros();
        });
      } catch (_e) {}
    });
  });
}

function flattenTransferGroups(groups) {
  return (groups || []).flatMap((group) =>
    (group.nomes || []).map((nome) => ({
      sigla: group.sigla,
      nome
    }))
  );
}

function renderTelefoneTransferList(filterText = '') {
  if (!telefoneTransferListEl) return;
  const term = normalizeTextValue(filterText);
  const groups = (state.telefoneTransferGroups || []).map((group) => ({
    sigla: group.sigla,
    nomes: (group.nomes || []).filter((nome) => !term || normalizeTextValue(nome).includes(term))
  })).filter((group) => group.nomes.length > 0);

  telefoneTransferListEl.innerHTML = '';
  if (!groups.length) {
    telefoneTransferListEl.classList.remove('open');
    return;
  }

  groups.forEach((group) => {
    const title = document.createElement('div');
    title.className = 'telefone-transfer-group';
    title.textContent = group.sigla || '-';
    telefoneTransferListEl.appendChild(title);

    group.nomes.forEach((nome) => {
      const btn = document.createElement('button');
      btn.className = 'telefone-transfer-item';
      btn.type = 'button';
      btn.dataset.telefoneNome = nome;
      btn.dataset.telefoneSigla = group.sigla || '';
      btn.innerHTML = `
        <img data-telefone-candidate-avatar="${nome}" alt="${nome}" />
        <span>${nome}</span>
      `;
      telefoneTransferListEl.appendChild(btn);
    });
  });

  telefoneTransferListEl.querySelectorAll('[data-telefone-candidate-avatar]').forEach((img) => {
    attachAvatar(img, img.dataset.telefoneCandidateAvatar || '');
  });
  telefoneTransferListEl.querySelectorAll('[data-telefone-nome]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nome = btn.dataset.telefoneNome || '';
      const sigla = btn.dataset.telefoneSigla || '';
      state.selectedTelefoneTransfer = { nome, sigla };
      if (telefoneTransferInputEl) telefoneTransferInputEl.value = nome;
      const coordenacaoEl = document.getElementById('telefone-coordenacao');
      if (coordenacaoEl) coordenacaoEl.value = sigla;
      telefoneTransferListEl.classList.remove('open');
    });
  });

  telefoneTransferListEl.classList.add('open');
}

function renderRedirectBadge() {
  if (!redirBadgeEl) return;
  const total = state.redirectReceived.length;
  redirBadgeEl.textContent = String(total);
  redirBadgeEl.classList.toggle('hidden', total <= 0);
}

function renderRedirectUnified() {
  if (!redirUnificadoBodyEl) return;
  redirUnificadoBodyEl.innerHTML = '';

  const receivedRows = (state.redirectReceived || []).map((item) => ({
    tipo: 'Recebida',
    colaboradorNome: item.deColaborador || '-',
    status: item.status || 'Pendente',
    descricao: item.descricaoSnapshot || '-',
    motivoDevolucao: item.motivoDevolucao || '-',
    idDemanda: item.idDemanda || '-',
    idRedirecionamento: item.idRedirecionamento || '',
    actionType: 'recebida'
  }));
  const sentRows = (state.redirectSent || []).map((item) => ({
    tipo: 'Enviada',
    colaboradorNome: item.paraColaborador || '-',
    status: item.status || '-',
    descricao: item.descricaoSnapshot || '-',
    motivoDevolucao: item.motivoDevolucao || '-',
    idDemanda: item.idDemanda || '-',
    idRedirecionamento: item.idRedirecionamento || '',
    actionType: normalizeTextValue(item.status) === 'devolvido' ? 'enviada-devolvida' : 'enviada'
  }));

  const rows = [...receivedRows, ...sentRows];
  if (!rows.length) {
    redirUnificadoBodyEl.innerHTML = '<tr><td colspan="6">Nenhuma demanda redirecionada no momento.</td></tr>';
    return;
  }

  rows.forEach((item) => {
    const tr = document.createElement('tr');
    let actionHtml = '<span>-</span>';
    if (item.actionType === 'recebida') {
      actionHtml = `
        <button class="detail-inline-btn flow-inline-btn" data-redir-flow="${item.idDemanda}" type="button" title="Ver fluxo da demanda">
          <i class="bi bi-file-earmark-text-fill" aria-hidden="true"></i>
        </button>
        <button class="btn-status concluido" data-redir-accept="${item.idRedirecionamento}" type="button">Aceitar</button>
        <button class="btn-status andamento" data-redir-return="${item.idRedirecionamento}" type="button">Devolver</button>
      `;
    } else if (item.actionType === 'enviada-devolvida') {
      actionHtml = `
        <button class="detail-inline-btn flow-inline-btn" data-redir-flow="${item.idDemanda}" type="button" title="Ver fluxo da demanda">
          <i class="bi bi-file-earmark-text-fill" aria-hidden="true"></i>
        </button>
        <button class="btn-status concluido" data-redir-accept-return="${item.idRedirecionamento}" type="button">Aceitar</button>
        <button class="btn-status andamento" data-redir-refuse-return="${item.idRedirecionamento}" type="button">Recusar</button>
      `;
    } else {
      actionHtml = `
        <button class="detail-inline-btn flow-inline-btn" data-redir-flow="${item.idDemanda}" type="button" title="Ver fluxo da demanda">
          <i class="bi bi-file-earmark-text-fill" aria-hidden="true"></i>
        </button>
      `;
    }

    tr.innerHTML = `
      <td>${item.tipo}</td>
      <td>${item.idDemanda}</td>
      <td>
        <div class="redir-mini-person">
          <img data-redir-avatar="${item.colaboradorNome}" alt="${item.colaboradorNome}" />
          <span>${item.colaboradorNome}</span>
        </div>
      </td>
      <td><span class="cat-badge urgente">${item.status}</span></td>
      <td>${truncateText(item.descricao, 95)}</td>
      <td>${item.motivoDevolucao}</td>
      <td><div class="status-actions">${actionHtml}</div></td>
    `;
    redirUnificadoBodyEl.appendChild(tr);
  });

  redirUnificadoBodyEl.querySelectorAll('[data-redir-avatar]').forEach((img) => {
    attachAvatar(img, img.dataset.redirAvatar || '');
  });
  redirUnificadoBodyEl.querySelectorAll('[data-redir-accept]').forEach((btn) => {
    btn.addEventListener('click', () => void acceptRedirect(btn.dataset.redirAccept));
  });
  redirUnificadoBodyEl.querySelectorAll('[data-redir-return]').forEach((btn) => {
    btn.addEventListener('click', () => void returnRedirect(btn.dataset.redirReturn));
  });
  redirUnificadoBodyEl.querySelectorAll('[data-redir-accept-return]').forEach((btn) => {
    btn.addEventListener('click', () => void acceptReturnedRedirect(btn.dataset.redirAcceptReturn));
  });
  redirUnificadoBodyEl.querySelectorAll('[data-redir-refuse-return]').forEach((btn) => {
    btn.addEventListener('click', () => void refuseReturnedRedirect(btn.dataset.redirRefuseReturn));
  });
  redirUnificadoBodyEl.querySelectorAll('[data-redir-flow]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void openDemandFlowModal(btn.dataset.redirFlow);
    });
  });

}

function renderRedirectCandidateList(candidates) {
  if (!redirToListEl) return;
  redirToListEl.innerHTML = '';
  if (!candidates.length) {
    redirToListEl.innerHTML = '<div class="empty-state-box"><p>Nenhum colaborador compatível encontrado.</p></div>';
    return;
  }
  candidates.forEach((colab) => {
    const btn = document.createElement('button');
    btn.className = 'redir-candidate-item';
    btn.type = 'button';
    btn.dataset.redirCandidate = colab.nome;
    btn.innerHTML = `
      <img data-redir-candidate-avatar="${colab.nome}" alt="${colab.nome}" />
      <span>${colab.nome}${colab.ramal ? ` - Ramal ${colab.ramal}` : ''}</span>
    `;
    redirToListEl.appendChild(btn);
  });
  redirToListEl.querySelectorAll('[data-redir-candidate-avatar]').forEach((img) => {
    attachAvatar(img, img.dataset.redirCandidateAvatar || '');
  });
  redirToListEl.querySelectorAll('[data-redir-candidate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nome = String(btn.dataset.redirCandidate || '').trim();
      state.selectedRedirectTarget = nome;
      if (redirToNameEl) redirToNameEl.textContent = nome || 'Selecione';
      attachAvatar(redirToAvatarEl, nome);
      redirToListEl.classList.remove('open');
    });
  });
}

async function openRedirectCreateModal(demanda) {
  try {
    const query = demanda.rowIndex ? `?rowIndex=${encodeURIComponent(demanda.rowIndex)}` : '';
    const data = await api(`/api/demandas/redirecionaveis/${encodeURIComponent(demanda.id)}${query}`);
    const candidates = Array.isArray(data?.colaboradores) ? data.colaboradores : [];
    state.redirectContext = {
      demandaId: demanda.id,
      rowIndex: demanda.rowIndex || null,
      candidates
    };
    state.selectedRedirectTarget = '';
    renderRedirectCandidateList(candidates);
    if (redirObservacoesEl) redirObservacoesEl.value = '';
    if (redirFromNameEl) redirFromNameEl.textContent = user.nome;
    if (redirToNameEl) redirToNameEl.textContent = 'Selecione';
    if (redirToListEl) redirToListEl.classList.remove('open');
    attachAvatar(redirFromAvatarEl, user.nome);
    attachAvatar(redirToAvatarEl, '');
    openModal(modalRedirCriar);
    if (!candidates.length) {
      await showStatus('erro', 'Nenhum colaborador compatível para redirecionar esta demanda');
    }
  } catch (error) {
    await showStatus('erro', `Erro ao carregar colaboradores: ${error.message}`);
  }
}

async function sendRedirect() {
  if (!state.redirectContext) return;
  const paraColaborador = String(state.selectedRedirectTarget || '').trim();
  if (!paraColaborador) {
    await showStatus('erro', 'Selecione o colaborador de destino');
    return;
  }
  try {
    await runAction('redirecionar demanda', 'Enviando redirecionamento...', 'atribuido', 'Demanda redirecionada', async () => {
      await api(`/api/demandas/${encodeURIComponent(state.redirectContext.demandaId)}/redirecionar`, {
        method: 'POST',
        body: JSON.stringify({
          rowIndex: Number(state.redirectContext?.rowIndex || 0) || null,
          paraColaborador,
          observacoes: String(redirObservacoesEl?.value || '').trim()
        })
      });
      closeModal(modalRedirCriar);
      await loadData();
      renderDemandas();
      renderRedirectBadge();
      renderRedirectUnified();
    });
  } catch (_e) {}
}

async function acceptRedirect(redirectId) {
  try {
    await runAction('aceitar redirecionamento', 'Aceitando demanda...', 'atribuido', 'Demanda aceita', async () => {
      await api(`/api/demandas/redirecionadas/${encodeURIComponent(redirectId)}/aceitar`, { method: 'POST' });
      await loadData();
      renderDemandas();
      renderRedirectBadge();
      renderRedirectUnified();
    });
  } catch (_e) {}
}

async function returnRedirect(redirectId) {
  const motivo = await promptText({
    title: 'Motivo da devolução',
    message: 'Informe o motivo para devolver a demanda:',
    placeholder: 'Descreva o motivo',
    required: false,
    confirmLabel: 'Devolver'
  });
  if (motivo === null) return;
  try {
    await runAction('devolver redirecionamento', 'Devolvendo demanda...', 'salvo', 'Demanda devolvida', async () => {
      await api(`/api/demandas/redirecionadas/${encodeURIComponent(redirectId)}/devolver`, {
        method: 'POST',
        body: JSON.stringify({ motivoDevolucao: motivo })
      });
      await loadData();
      renderRedirectBadge();
      renderRedirectUnified();
    });
  } catch (_e) {}
}

async function acceptReturnedRedirect(redirectId) {
  try {
    await runAction('aceitar devolução', 'Confirmando devolução...', 'salvo', 'Devolução aceita', async () => {
      await api(`/api/demandas/redirecionadas/${encodeURIComponent(redirectId)}/aceitar-devolucao`, { method: 'POST' });
      await loadData();
      renderRedirectBadge();
      renderRedirectUnified();
    });
  } catch (_e) {}
}

async function refuseReturnedRedirect(redirectId) {
  try {
    await runAction('recusar devolução', 'Reenviando demanda...', 'atribuido', 'Demanda reenviada', async () => {
      await api(`/api/demandas/redirecionadas/${encodeURIComponent(redirectId)}/recusar-devolucao`, { method: 'POST' });
      await loadData();
      renderRedirectBadge();
      renderRedirectUnified();
    });
  } catch (_e) {}
}

function resetWebconfDraft() {
  state.webconfDraft = {
    qualWebconferencia: '',
    data: '',
    horario: '',
    enteCompareceu: 'Não',
    participants: []
  };
}

function syncWebconfParticipantTable() {
  const body = document.getElementById('webconf-participantes-body');
  body.innerHTML = '';
  if (!state.webconfDraft.participants.length) {
    body.innerHTML = '<tr><td colspan=\"6\">Nenhum participante adicionado.</td></tr>';
    return;
  }

  state.webconfDraft.participants.forEach((p, idx) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>${p.nome || '-'}</td>
      <td>${p.cpf || '-'}</td>
      <td>${p.municipio || '-'}</td>
      <td>${p.uf || '-'}</td>
      <td class="webconf-actions-cell">
        <button class="btn-soft btn-mini" type="button" data-webconf-edit="${idx}">Editar</button>
        <button class="btn-danger btn-mini" type="button" data-webconf-remove="${idx}">Remover</button>
      </td>
    `;
    body.appendChild(tr);
  });

  body.querySelectorAll('[data-webconf-remove]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.webconfRemove);
      if (!Number.isInteger(idx) || idx < 0 || idx >= state.webconfDraft.participants.length) return;
      state.webconfDraft.participants.splice(idx, 1);
      syncWebconfParticipantTable();
      await showStatus('excluido', 'Participante removido');
    });
  });

  body.querySelectorAll('[data-webconf-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.webconfEdit);
      const participant = state.webconfDraft.participants[idx];
      if (!participant) return;
      webconfEditIndex = idx;
      document.getElementById('webconf-edit-nome').value = participant.nome || '';
      document.getElementById('webconf-edit-cpf').value = participant.cpf || '';
      document.getElementById('webconf-edit-municipio').value = participant.municipio || '';
      document.getElementById('webconf-edit-uf').value = participant.uf || '';
      document.getElementById('webconf-edit-descricao').value = participant.descricao || '';
      paintCpfHint(document.getElementById('webconf-edit-cpf-hint'), isCpfLengthValid(participant.cpf || ''));
      openModal(modalWebconfEditParticipante);
    });
  });
}

function setWebconfStep(step) {
  webconfStep = step;
  [1, 2, 3].forEach((n) => {
    const el = document.getElementById(`webconf-step-${n}`);
    if (!el) return;
    el.classList.toggle('hidden', n !== step);
  });
}

function toDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function toLetters(value) {
  return String(value || '').replace(/[^A-Za-zÀ-ÿ\s]/g, '');
}

function isCpfLengthValid(value) {
  return toDigits(value).length === 11;
}

function paintCpfHint(hintEl, isValid) {
  if (!hintEl) return;
  hintEl.textContent = isValid ? 'CPF com 11 dígitos.' : 'CPF deve ter 11 dígitos.';
  hintEl.classList.toggle('ok', isValid);
  hintEl.classList.toggle('error', !isValid);
}

function selectedEnteCompareceuValue() {
  const checked = document.querySelector('input[name="webconf-ente-nao"]:checked');
  return checked?.value || 'Não';
}

async function fillWebconfAgendaDefaults(assunto) {
  try {
    const params = new URLSearchParams();
    if (String(assunto || '').trim()) {
      params.set('assunto', assunto.trim());
    }
    const query = params.toString() ? `?${params.toString()}` : '';
    const data = await api(`/api/webconferencia/agenda${query}`);
    if (data?.horarioInicio) {
      document.getElementById('webconf-horario').value = data.horarioInicio;
      state.webconfDraft.horario = data.horarioInicio;
    }
  } catch (_error) {
    // Mantém o campo de data em branco por definição de UX.
  }
}

function maskDateInput(value) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parseWebconfParticipants(text) {
  return String(text || '')
    .split(/\n\s*-{5,}\s*\n/g)
    .map((block) => {
      const field = (label) => {
        const match = block.match(new RegExp(`^${label}:\\s*(.*)$`, 'mi'));
        const value = String(match?.[1] || '').trim();
        return value === '-' ? '' : value;
      };
      return {
        nome: field('Nome'),
        cpf: field('CPF').replace(/\D/g, ''),
        municipio: field('Município'),
        uf: field('UF').toUpperCase(),
        descricao: field('Descrição')
      };
    })
    .filter((participant) => Object.values(participant).some(Boolean));
}

function openWebconfWizard(row = null) {
  resetWebconfDraft();
  state.editingWebconfId = null;
  webconfEditIndex = -1;
  setWebconfStep(1);
  document.getElementById('webconf-qual').value = '';
  document.getElementById('webconf-data').value = '';
  document.getElementById('webconf-horario').value = '';
  const atendente = row?.atendente || user.nome;
  document.getElementById('webconf-atendente').textContent = atendente;
  attachAvatar(document.getElementById('webconf-atendente-avatar'), atendente);
  document.getElementById('webconf-p-nome').value = '';
  document.getElementById('webconf-p-cpf').value = '';
  document.getElementById('webconf-p-municipio').value = '';
  document.getElementById('webconf-p-uf').value = '';
  document.getElementById('webconf-p-descricao').value = '';
  document.querySelectorAll('input[name="webconf-ente-nao"]').forEach((radio) => {
    radio.checked = radio.value === 'Não';
  });
  const titleEl = document.getElementById('webconf-form-title');
  const saveBtn = document.getElementById('webconf-save');
  if (titleEl) titleEl.textContent = 'Registros Webconferência';
  if (saveBtn) saveBtn.textContent = 'Registrar';

  if (row) {
    state.editingWebconfId = row.id;
    state.webconfDraft = {
      qualWebconferencia: row.qualWebconferencia || '',
      data: row.data || '',
      horario: row.horario || '',
      enteCompareceu: row.enteCompareceu || 'Não',
      participants: parseWebconfParticipants(row.participantes)
    };
    document.getElementById('webconf-qual').value = state.webconfDraft.qualWebconferencia;
    document.getElementById('webconf-data').value = state.webconfDraft.data;
    document.getElementById('webconf-horario').value = state.webconfDraft.horario;
    document.querySelectorAll('input[name="webconf-ente-nao"]').forEach((radio) => {
      radio.checked = radio.value === state.webconfDraft.enteCompareceu;
    });
    if (titleEl) titleEl.textContent = `Editar Webconferência - ${row.id}`;
    if (saveBtn) saveBtn.textContent = 'Salvar alterações';
  }
  paintCpfHint(document.getElementById('webconf-p-cpf-hint'), false);
  paintCpfHint(document.getElementById('webconf-edit-cpf-hint'), false);
  const noHistorySuffix = String(Date.now());
  [
    { id: 'webconf-qual', name: `webconf_qual_${noHistorySuffix}` },
    { id: 'webconf-data', name: `webconf_data_${noHistorySuffix}` },
    { id: 'webconf-horario', name: `webconf_horario_${noHistorySuffix}` },
    { id: 'webconf-p-nome', name: `webconf_part_nome_${noHistorySuffix}` },
    { id: 'webconf-p-cpf', name: `webconf_part_cpf_${noHistorySuffix}` },
    { id: 'webconf-p-municipio', name: `webconf_part_municipio_${noHistorySuffix}` },
    { id: 'webconf-p-uf', name: `webconf_part_uf_${noHistorySuffix}` },
    { id: 'webconf-p-descricao', name: `webconf_part_descricao_${noHistorySuffix}` },
    { id: 'webconf-edit-nome', name: `webconf_edit_nome_${noHistorySuffix}` },
    { id: 'webconf-edit-cpf', name: `webconf_edit_cpf_${noHistorySuffix}` },
    { id: 'webconf-edit-municipio', name: `webconf_edit_municipio_${noHistorySuffix}` },
    { id: 'webconf-edit-uf', name: `webconf_edit_uf_${noHistorySuffix}` },
    { id: 'webconf-edit-descricao', name: `webconf_edit_descricao_${noHistorySuffix}` }
  ].forEach(({ id, name }) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.setAttribute('name', name);
    el.setAttribute('autocomplete', 'off');
    el.setAttribute('autocorrect', 'off');
    el.setAttribute('autocapitalize', 'off');
    el.setAttribute('spellcheck', 'false');
  });
  syncWebconfParticipantTable();
  openModal(modalWebconfWizard);
}

async function updateStatus(id, status, rowIndex) {
  const demanda = state.demandas.find((d) => d.id === id);
  const isConcluding = status === 'Concluído';
  const isReopened = Number(demanda?.demandaReabertaQtd || 0) >= 1;
  let medidasAdotadas = '';
  let respostaFinal = '';

  if (isConcluding && !isReopened) {
    const medidas = await promptText({
      title: 'Concluir demanda',
      message: 'Informe as medidas adotadas para concluir:',
      placeholder: 'Descreva as medidas adotadas',
      required: true,
      confirmLabel: 'Confirmar'
    });
    if (medidas === null) return;
    medidasAdotadas = medidas;
  }

  if (isConcluding && isReopened) {
    const resposta = await promptText({
      title: 'Resposta final',
      message: 'Informe a resposta final da demanda reaberta:',
      placeholder: 'Digite a resposta final',
      required: true,
      confirmLabel: 'Confirmar'
    });
    if (resposta === null) return;
    respostaFinal = resposta;
  }

  if (isConcluding && !isReopened && !String(medidasAdotadas).trim()) {
    await showStatus('erro', 'Medidas adotadas é obrigatório para concluir');
    return;
  }
  if (isConcluding && isReopened && !String(respostaFinal).trim()) {
    await showStatus('erro', 'Resposta final é obrigatória para demanda reaberta');
    return;
  }

  try {
    await runAction('atualizar status', 'Atualizando status...', 'atribuido', 'Status atualizado', async () => {
      await api(`/api/demandas/${encodeURIComponent(id)}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          rowIndex: Number(rowIndex || 0) || null,
          medidasAdotadas: String(medidasAdotadas).trim(),
          respostaFinal: String(respostaFinal).trim()
        })
      });
      await loadData();
      renderDemandas();
    });
  } catch (_e) {}
}

async function registrarSiga(id, rowIndex) {
  try {
    await runAction('registrar no SIGA', 'Finalizando registro...', 'salvo', 'Registro finalizado', async () => {
      await api(`/api/demandas/registros-siga/${encodeURIComponent(id)}/registrado`, {
        method: 'POST',
        body: JSON.stringify({ rowIndex: Number(rowIndex || 0) || null })
      });
      await loadData();
      renderRegistrosSiga();
    });
  } catch (_e) {}
}

function setupWhatsapp() {
  const block = document.getElementById('whatsapp-block');
  if (!isEnabled(state.profile?.flags?.Whatsapp)) {
    block.classList.add('hidden');
    return;
  }

  block.classList.remove('hidden');
  const wppForm = document.getElementById('form-whatsapp');
  if (wppForm) wppForm.reset();
  const assuntoSelect = document.getElementById('wpp-assunto');
  const descricaoInput = document.getElementById('wpp-descricao');
  const noHistorySuffix = String(Date.now());
  if (assuntoSelect) {
    assuntoSelect.setAttribute('name', `wpp_assunto_${noHistorySuffix}`);
    assuntoSelect.setAttribute('autocomplete', 'off');
  }
  if (descricaoInput) {
    descricaoInput.setAttribute('name', `wpp_descricao_${noHistorySuffix}`);
    descricaoInput.setAttribute('autocomplete', 'off');
    descricaoInput.setAttribute('autocorrect', 'off');
    descricaoInput.setAttribute('autocapitalize', 'off');
    descricaoInput.setAttribute('spellcheck', 'false');
  }
  if (assuntoSelect && !assuntoSelect.dataset.ready) {
    populateSubjectSelect(assuntoSelect);
    assuntoSelect.dataset.ready = 'true';
  }

  document.getElementById('form-whatsapp').addEventListener('submit', async (event) => {
    event.preventDefault();

    try {
      await runAction('registrar whatsapp', 'Salvando registro...', 'salvo', 'Registro WhatsApp salvo', async () => {
        await api('/api/demandas/registro-whatsapp', {
          method: 'POST',
          body: JSON.stringify({
            assunto: document.getElementById('wpp-assunto').value.trim(),
            descricao: document.getElementById('wpp-descricao').value.trim()
          })
        });
        event.target.reset();
      });
    } catch (_e) {}
  });
}

function setupWebconfSearch() {
  if (!slotWebconfDataSearch || !slotWebconfTextSearch || !webconfDataSearchWrap || !webconfTextSearchWrap) return;

  const noHistorySuffix = String(Date.now());
  [
    { el: webconfDataSearchStart, name: `webconf_inicio_${noHistorySuffix}` },
    { el: webconfDataSearchEnd, name: `webconf_fim_${noHistorySuffix}` },
    { el: webconfTextSearchInput, name: `webconf_texto_${noHistorySuffix}` }
  ].forEach(({ el, name }) => {
    if (!el) return;
    el.setAttribute('name', name);
    el.setAttribute('autocomplete', 'off');
    el.setAttribute('autocorrect', 'off');
    el.setAttribute('autocapitalize', 'off');
    el.setAttribute('spellcheck', 'false');
  });

  const btnToggleDate = document.getElementById('btn-toggle-webconf-data-search');
  const btnToggleText = document.getElementById('btn-toggle-webconf-text-search');
  if (btnToggleDate && !btnToggleDate.dataset.bound) {
    btnToggleDate.dataset.bound = 'true';
    btnToggleDate.addEventListener('click', () => {
      webconfDataSearchWrap.classList.toggle('open');
      slotWebconfDataSearch.classList.toggle('is-open');
      if (webconfDataSearchWrap.classList.contains('open')) {
        webconfDataSearchStart?.focus();
      }
    });
  }
  if (btnToggleText && !btnToggleText.dataset.bound) {
    btnToggleText.dataset.bound = 'true';
    btnToggleText.addEventListener('click', () => {
      webconfTextSearchWrap.classList.toggle('open');
      slotWebconfTextSearch.classList.toggle('is-open');
      if (webconfTextSearchWrap.classList.contains('open')) {
        webconfTextSearchInput?.focus();
      }
    });
  }

  if (webconfDataSearchStart && !webconfDataSearchStart.dataset.bound) {
    webconfDataSearchStart.dataset.bound = 'true';
    webconfDataSearchStart.addEventListener('input', () => {
      state.webconfFilters.dataInicio = webconfDataSearchStart.value || '';
      renderWebconfRegistros();
    });
  }
  if (webconfDataSearchEnd && !webconfDataSearchEnd.dataset.bound) {
    webconfDataSearchEnd.dataset.bound = 'true';
    webconfDataSearchEnd.addEventListener('input', () => {
      state.webconfFilters.dataFim = webconfDataSearchEnd.value || '';
      renderWebconfRegistros();
    });
  }
  if (webconfTextSearchInput && !webconfTextSearchInput.dataset.bound) {
    webconfTextSearchInput.dataset.bound = 'true';
    webconfTextSearchInput.addEventListener('input', () => {
      state.webconfFilters.texto = webconfTextSearchInput.value || '';
      renderWebconfRegistros();
    });
  }
}

function setupTelefoneSearch() {
  if (!slotTelefoneDataSearch || !slotTelefoneTextSearch || !telefoneDataSearchWrap || !telefoneTextSearchWrap) return;

  const noHistorySuffix = String(Date.now());
  [
    { el: telefoneDataSearchStart, name: `telefone_inicio_${noHistorySuffix}` },
    { el: telefoneDataSearchEnd, name: `telefone_fim_${noHistorySuffix}` },
    { el: telefoneTextSearchInput, name: `telefone_texto_${noHistorySuffix}` }
  ].forEach(({ el, name }) => {
    if (!el) return;
    el.setAttribute('name', name);
    el.setAttribute('autocomplete', 'off');
    el.setAttribute('autocorrect', 'off');
    el.setAttribute('autocapitalize', 'off');
    el.setAttribute('spellcheck', 'false');
  });

  const btnToggleDate = document.getElementById('btn-toggle-telefone-data-search');
  const btnToggleText = document.getElementById('btn-toggle-telefone-text-search');
  if (btnToggleDate && !btnToggleDate.dataset.bound) {
    btnToggleDate.dataset.bound = 'true';
    btnToggleDate.addEventListener('click', () => {
      telefoneDataSearchWrap.classList.toggle('open');
      slotTelefoneDataSearch.classList.toggle('is-open');
      if (telefoneDataSearchWrap.classList.contains('open')) {
        telefoneDataSearchStart?.focus();
      }
    });
  }
  if (btnToggleText && !btnToggleText.dataset.bound) {
    btnToggleText.dataset.bound = 'true';
    btnToggleText.addEventListener('click', () => {
      telefoneTextSearchWrap.classList.toggle('open');
      slotTelefoneTextSearch.classList.toggle('is-open');
      if (telefoneTextSearchWrap.classList.contains('open')) {
        telefoneTextSearchInput?.focus();
      }
    });
  }

  if (telefoneDataSearchStart && !telefoneDataSearchStart.dataset.bound) {
    telefoneDataSearchStart.dataset.bound = 'true';
    telefoneDataSearchStart.addEventListener('input', () => {
      state.telefoneFilters.dataInicio = telefoneDataSearchStart.value || '';
      renderTelefoneRegistros();
    });
  }
  if (telefoneDataSearchEnd && !telefoneDataSearchEnd.dataset.bound) {
    telefoneDataSearchEnd.dataset.bound = 'true';
    telefoneDataSearchEnd.addEventListener('input', () => {
      state.telefoneFilters.dataFim = telefoneDataSearchEnd.value || '';
      renderTelefoneRegistros();
    });
  }
  if (telefoneTextSearchInput && !telefoneTextSearchInput.dataset.bound) {
    telefoneTextSearchInput.dataset.bound = 'true';
    telefoneTextSearchInput.addEventListener('input', () => {
      state.telefoneFilters.texto = telefoneTextSearchInput.value || '';
      renderTelefoneRegistros();
    });
  }
}

function setupWebconfWizard() {
  const openBtn = document.getElementById('btn-open-webconf-modal');
  const closeBtn = document.getElementById('btn-close-webconf-modal');
  const closeParticipantesBtn = document.getElementById('btn-close-webconf-participantes');
  const closeEditBtn = document.getElementById('btn-close-webconf-edit');
  const saveEditBtn = document.getElementById('btn-save-webconf-edit');
  const qualSelect = document.getElementById('webconf-qual');
  const pNome = document.getElementById('webconf-p-nome');
  const webconfDataInput = document.getElementById('webconf-data');
  const pCpf = document.getElementById('webconf-p-cpf');
  const pMunicipio = document.getElementById('webconf-p-municipio');
  const pUf = document.getElementById('webconf-p-uf');
  const pCpfHint = document.getElementById('webconf-p-cpf-hint');
  const editNome = document.getElementById('webconf-edit-nome');
  const editCpf = document.getElementById('webconf-edit-cpf');
  const editMunicipio = document.getElementById('webconf-edit-municipio');
  const editUf = document.getElementById('webconf-edit-uf');
  const editCpfHint = document.getElementById('webconf-edit-cpf-hint');
  if (!openBtn || !closeBtn || !closeParticipantesBtn || !closeEditBtn || !saveEditBtn) return;
  if (qualSelect && !qualSelect.dataset.ready) {
    populateSubjectSelect(qualSelect);
    qualSelect.dataset.ready = 'true';
  }

  openBtn.addEventListener('click', () => openWebconfWizard());
  closeBtn.addEventListener('click', () => closeModal(modalWebconfWizard));
  closeParticipantesBtn.addEventListener('click', () => closeModal(modalWebconfParticipantes));
  closeEditBtn.addEventListener('click', () => {
    webconfEditIndex = -1;
    closeModal(modalWebconfEditParticipante);
  });
  // Não fechar ao clicar fora: fechamento somente no botão X.
  modalWebconfWizard.addEventListener('click', () => {});
  modalWebconfParticipantes.addEventListener('click', () => {});
  modalWebconfEditParticipante.addEventListener('click', () => {});

  if (pNome) {
    pNome.addEventListener('input', () => { pNome.value = toLetters(pNome.value); });
  }
  if (webconfDataInput) {
    webconfDataInput.addEventListener('input', () => {
      webconfDataInput.value = maskDateInput(webconfDataInput.value);
    });
  }
  if (pMunicipio) {
    pMunicipio.addEventListener('input', () => { pMunicipio.value = toLetters(pMunicipio.value); });
  }
  if (pUf) {
    pUf.addEventListener('input', () => { pUf.value = toLetters(pUf.value).toUpperCase().slice(0, 2); });
  }
  if (pCpf) {
    pCpf.addEventListener('input', () => {
      pCpf.value = toDigits(pCpf.value).slice(0, 11);
      paintCpfHint(pCpfHint, isCpfLengthValid(pCpf.value));
    });
  }
  if (editNome) {
    editNome.addEventListener('input', () => { editNome.value = toLetters(editNome.value); });
  }
  if (editMunicipio) {
    editMunicipio.addEventListener('input', () => { editMunicipio.value = toLetters(editMunicipio.value); });
  }
  if (editUf) {
    editUf.addEventListener('input', () => { editUf.value = toLetters(editUf.value).toUpperCase().slice(0, 2); });
  }
  if (editCpf) {
    editCpf.addEventListener('input', () => {
      editCpf.value = toDigits(editCpf.value).slice(0, 11);
      paintCpfHint(editCpfHint, isCpfLengthValid(editCpf.value));
    });
  }

  document.getElementById('webconf-next-1').addEventListener('click', async () => {
    state.webconfDraft.qualWebconferencia = document.getElementById('webconf-qual').value.trim();
    if (!state.webconfDraft.qualWebconferencia) {
      await showStatus('erro', 'Selecione qual é a webconferência');
      return;
    }
    if (!state.editingWebconfId) {
      await fillWebconfAgendaDefaults(state.webconfDraft.qualWebconferencia);
    }
    setWebconfStep(2);
  });
  document.getElementById('webconf-back-2').addEventListener('click', () => setWebconfStep(1));
  document.getElementById('webconf-next-2').addEventListener('click', () => {
    state.webconfDraft.data = document.getElementById('webconf-data').value.trim();
    state.webconfDraft.horario = document.getElementById('webconf-horario').value.trim();
    state.webconfDraft.enteCompareceu = selectedEnteCompareceuValue();
    setWebconfStep(3);
  });
  document.getElementById('webconf-back-3').addEventListener('click', () => setWebconfStep(2));

  document.getElementById('webconf-add-participante').addEventListener('click', () => {
    if (!isCpfLengthValid(pCpf?.value || '')) {
      void showStatus('erro', 'CPF inválido: informe 11 dígitos');
      paintCpfHint(pCpfHint, false);
      return;
    }
    state.webconfDraft.participants.push({
      nome: toLetters(document.getElementById('webconf-p-nome').value).trim(),
      cpf: toDigits(document.getElementById('webconf-p-cpf').value),
      municipio: toLetters(document.getElementById('webconf-p-municipio').value).trim(),
      uf: toLetters(document.getElementById('webconf-p-uf').value).trim().toUpperCase().slice(0, 2),
      descricao: document.getElementById('webconf-p-descricao').value.trim()
    });
    document.getElementById('webconf-p-nome').value = '';
    document.getElementById('webconf-p-cpf').value = '';
    document.getElementById('webconf-p-municipio').value = '';
    document.getElementById('webconf-p-uf').value = '';
    document.getElementById('webconf-p-descricao').value = '';
    paintCpfHint(pCpfHint, false);
    syncWebconfParticipantTable();
  });

  saveEditBtn.addEventListener('click', async () => {
    if (webconfEditIndex < 0 || webconfEditIndex >= state.webconfDraft.participants.length) return;
    if (!isCpfLengthValid(editCpf?.value || '')) {
      await showStatus('erro', 'CPF inválido: informe 11 dígitos');
      paintCpfHint(editCpfHint, false);
      return;
    }
    state.webconfDraft.participants[webconfEditIndex] = {
      nome: toLetters(document.getElementById('webconf-edit-nome').value).trim(),
      cpf: toDigits(document.getElementById('webconf-edit-cpf').value),
      municipio: toLetters(document.getElementById('webconf-edit-municipio').value).trim(),
      uf: toLetters(document.getElementById('webconf-edit-uf').value).trim().toUpperCase().slice(0, 2),
      descricao: document.getElementById('webconf-edit-descricao').value.trim()
    };
    syncWebconfParticipantTable();
    webconfEditIndex = -1;
    closeModal(modalWebconfEditParticipante);
    await showStatus('salvo', 'Participante atualizado');
  });

  document.getElementById('webconf-save').addEventListener('click', async () => {
    state.webconfDraft.qualWebconferencia = document.getElementById('webconf-qual').value.trim();
    if (!state.webconfDraft.qualWebconferencia) {
      await showStatus('erro', 'Selecione qual é a webconferência');
      setWebconfStep(1);
      return;
    }
    state.webconfDraft.data = document.getElementById('webconf-data').value.trim();
    state.webconfDraft.horario = document.getElementById('webconf-horario').value.trim();
    state.webconfDraft.enteCompareceu = selectedEnteCompareceuValue();

    try {
      const editingId = state.editingWebconfId;
      const actionLabel = editingId ? 'editar registro de webconferência' : 'registrar webconferência';
      const successLabel = editingId ? 'Registro de webconferência atualizado' : 'Registro de webconferência salvo';
      await runAction(actionLabel, 'Salvando registro...', 'salvo', successLabel, async () => {
        const endpoint = editingId
          ? `/api/webconferencia/registros/${encodeURIComponent(editingId)}`
          : '/api/webconferencia/registros';
        await api(endpoint, {
          method: editingId ? 'PUT' : 'POST',
          body: JSON.stringify({
            qualWebconferencia: state.webconfDraft.qualWebconferencia,
            data: state.webconfDraft.data,
            horario: state.webconfDraft.horario,
            enteCompareceu: state.webconfDraft.enteCompareceu,
            participants: state.webconfDraft.participants
          })
        });
        state.editingWebconfId = null;
        closeModal(modalWebconfWizard);
        await loadData();
        renderWebconfRegistros();
        renderRegistrosSiga();
      });
    } catch (_e) {}
  });
}

async function loadData() {
  const started = performance.now();
  const profile = await api('/api/profile/me');
  const demandasPromise = api(`/api/demandas?atendente=${encodeURIComponent(user.nome)}`);
  const sigaPromise = isEnabled(profile?.flags?.Registrosiga)
    ? api('/api/demandas/registros-siga')
    : Promise.resolve({ registros: [] });
  const webconfPromise = isEnabled(profile?.flags?.Webconferencia)
    ? api('/api/webconferencia/registros')
    : Promise.resolve({ registros: [] });
  const telefoneRegistrosPromise = isEnabled(profile?.flags?.Telefone)
    ? api('/api/telefone/registros').catch(() => ({ registros: null, __error: true }))
    : Promise.resolve({ registros: [] });
  const telefoneTransferPromise = isEnabled(profile?.flags?.Telefone)
    ? api('/api/telefone/transferencias').catch(() => ({ grupos: [] }))
    : Promise.resolve({ grupos: [] });
  const redirectReceivedPromise = api('/api/demandas/redirecionadas/recebidas').catch(() => ({ registros: [] }));
  const redirectSentPromise = api('/api/demandas/redirecionadas/enviadas').catch(() => ({ registros: [] }));
  const [demandas, siga, webconf, telefoneRegistros, telefoneTransfer, redirectsReceived, redirectsSent] = await Promise.all([
    demandasPromise,
    sigaPromise,
    webconfPromise,
    telefoneRegistrosPromise,
    telefoneTransferPromise,
    redirectReceivedPromise,
    redirectSentPromise
  ]);

  const toTime = (dateText) => {
    const match = String(dateText || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) return null;
    const parsed = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
  };
  const sortByRecent = (items, dateKey) => [...items].sort((a, b) => {
    const tb = toTime(b?.[dateKey]);
    const ta = toTime(a?.[dateKey]);
    if (tb !== null && ta !== null && tb !== ta) return tb - ta;
    if (tb !== null && ta === null) return -1;
    if (tb === null && ta !== null) return 1;
    return String(b?.id || '').localeCompare(String(a?.id || ''), 'pt-BR');
  });

  state.profile = profile;
  setCustomAvatar(profile.nome, profile.foto);
  state.demandas = sortByRecent(demandas.demandas || [], 'dataRegistro');
  state.sigaRegistros = sortByRecent(siga?.registros || [], 'dataRegistro');
  state.webconfRegistros = sortByRecent(webconf?.registros || [], 'data');
  if (telefoneRegistros?.__error) {
    console.warn('[Colaborador] falha temporária ao atualizar Registro de Telefone; mantendo últimos dados.');
  } else {
    state.telefoneRegistros = sortByRecent(telefoneRegistros?.registros || [], 'dataRegistro');
  }
  state.telefoneTransferGroups = telefoneTransfer?.grupos || [];
  state.redirectReceived = redirectsReceived?.registros || [];
  state.redirectSent = redirectsSent?.registros || [];

  const currentIds = state.demandas.map((d) => d.id);
  const previousRaw = localStorage.getItem(seenDemandasKey);
  if (previousRaw) {
    const previousIds = JSON.parse(previousRaw);
    const hasNew = currentIds.some((id) => !previousIds.includes(id));
    if (hasNew) {
      showAtribuicaoRecebida(user.nome, 5000);
      console.log('[Colaborador] nova atribuição detectada');
    }
  }
  localStorage.setItem(seenDemandasKey, JSON.stringify(currentIds));

  document.getElementById('welcome').textContent = user.nome;
  document.getElementById('profile-nome').textContent = `Nome: ${profile.nome}`;
  document.getElementById('profile-ramal').textContent = `Ramal: ${profile.ramal || '-'}`;
  attachAvatar(document.getElementById('me-avatar'), profile.nome);
  console.log(`[Colaborador] perfil e demandas carregados em ${Math.round(performance.now() - started)}ms`);
}

document.getElementById('btn-logout').addEventListener('click', async () => {
  clearSession();
  await showStatus('excluido', 'Sessão encerrada');
  window.location.href = 'login.html';
});
const btnCloseDemandaDetalhe = document.getElementById('btn-close-demanda-detalhe');
if (btnCloseDemandaDetalhe) {
  btnCloseDemandaDetalhe.addEventListener('click', () => closeModal(modalDemandaDetalhe));
}
const btnCloseDemandaFluxo = document.getElementById('btn-close-demanda-fluxo');
if (btnCloseDemandaFluxo) {
  btnCloseDemandaFluxo.addEventListener('click', () => closeModal(modalDemandaFluxo));
}

function resetTelefoneForm() {
  state.editingTelefoneId = null;
  state.selectedTelefoneTransfer = null;
  const assuntoEl = document.getElementById('telefone-assunto');
  const descricaoEl = document.getElementById('telefone-descricao');
  const dataEl = document.getElementById('telefone-data');
  const transferidoEl = document.getElementById('telefone-transferido-input');
  const coordenacaoEl = document.getElementById('telefone-coordenacao');
  const suffix = String(Date.now());
  [
    { el: assuntoEl, name: `telefone_assunto_${suffix}` },
    { el: descricaoEl, name: `telefone_descricao_${suffix}` },
    { el: dataEl, name: `telefone_data_${suffix}` },
    { el: transferidoEl, name: `telefone_transferido_${suffix}` }
  ].forEach(({ el, name }) => {
    if (!el) return;
    el.setAttribute('name', name);
    el.setAttribute('autocomplete', 'off');
    el.setAttribute('autocorrect', 'off');
    el.setAttribute('autocapitalize', 'off');
    el.setAttribute('spellcheck', 'false');
  });
  if (assuntoEl && !assuntoEl.dataset.ready) {
    populateSubjectSelect(assuntoEl);
    assuntoEl.dataset.ready = 'true';
  }
  if (assuntoEl) assuntoEl.value = '';
  if (descricaoEl) descricaoEl.value = '';
  if (dataEl) dataEl.value = getTodayBrDate();
  if (transferidoEl) transferidoEl.value = '';
  if (coordenacaoEl) coordenacaoEl.value = '';
  const titleEl = document.getElementById('telefone-form-title');
  const saveBtn = document.getElementById('btn-save-telefone');
  if (titleEl) titleEl.textContent = 'Registro de Telefone';
  if (saveBtn) saveBtn.textContent = 'Registrar';
  if (telefoneTransferListEl) {
    telefoneTransferListEl.innerHTML = '';
    telefoneTransferListEl.classList.remove('open');
  }
}

function openTelefoneForm(row = null) {
  resetTelefoneForm();
  const atendente = row?.atendente || user.nome;
  const atendenteEl = document.getElementById('telefone-atendente');
  if (atendenteEl) atendenteEl.textContent = atendente;
  attachAvatar(document.getElementById('telefone-atendente-avatar'), atendente);

  if (row) {
    state.editingTelefoneId = row.id;
    document.getElementById('telefone-assunto').value = row.assunto || '';
    document.getElementById('telefone-descricao').value = row.descricao || '';
    document.getElementById('telefone-data').value = row.dataRegistro || '';
    document.getElementById('telefone-transferido-input').value = row.transferidoPara || '';
    document.getElementById('telefone-coordenacao').value = row.coordenacao || '';
    const titleEl = document.getElementById('telefone-form-title');
    const saveBtn = document.getElementById('btn-save-telefone');
    if (titleEl) titleEl.textContent = `Editar Registro de Telefone - ${row.id}`;
    if (saveBtn) saveBtn.textContent = 'Salvar alterações';
  }

  openModal(modalTelefoneForm);
}

function setupTelefoneModule() {
  const openBtn = document.getElementById('btn-open-telefone-modal');
  const closeBtn = document.getElementById('btn-close-telefone-modal');
  const closeDetailBtn = document.getElementById('btn-close-telefone-detalhe');
  const saveBtn = document.getElementById('btn-save-telefone');
  if (!openBtn || !closeBtn || !saveBtn || !closeDetailBtn) return;

  openBtn.addEventListener('click', () => {
    openTelefoneForm();
  });

  closeBtn.addEventListener('click', () => {
    resetTelefoneForm();
    closeModal(modalTelefoneForm);
  });
  closeDetailBtn.addEventListener('click', () => closeModal(modalTelefoneDetalhe));

  if (telefoneTransferInputEl && !telefoneTransferInputEl.dataset.bound) {
    telefoneTransferInputEl.dataset.bound = 'true';
    telefoneTransferInputEl.addEventListener('input', () => {
      const typed = telefoneTransferInputEl.value || '';
      const coordenacaoEl = document.getElementById('telefone-coordenacao');
      const flat = flattenTransferGroups(state.telefoneTransferGroups);
      const exact = flat.find((item) => normalizeTextValue(item.nome) === normalizeTextValue(typed));
      state.selectedTelefoneTransfer = exact || null;
      if (coordenacaoEl) coordenacaoEl.value = exact?.sigla || '';
      renderTelefoneTransferList(typed);
    });
    telefoneTransferInputEl.addEventListener('focus', () => {
      renderTelefoneTransferList(telefoneTransferInputEl.value || '');
    });
  }

  const telefoneDataEl = document.getElementById('telefone-data');
  if (telefoneDataEl && !telefoneDataEl.dataset.bound) {
    telefoneDataEl.dataset.bound = 'true';
    telefoneDataEl.addEventListener('input', () => {
      telefoneDataEl.value = maskDateInput(telefoneDataEl.value);
    });
  }

  document.addEventListener('click', (event) => {
    if (!modalTelefoneForm?.classList.contains('open')) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (telefoneTransferInputEl?.contains(target) || telefoneTransferListEl?.contains(target)) return;
    telefoneTransferListEl?.classList.remove('open');
  });

  saveBtn.addEventListener('click', async () => {
    const assunto = String(document.getElementById('telefone-assunto')?.value || '').trim();
    const descricao = String(document.getElementById('telefone-descricao')?.value || '').trim();
    const dataRegistro = String(document.getElementById('telefone-data')?.value || '').trim();
    const transferidoPara = String(document.getElementById('telefone-transferido-input')?.value || '').trim();
    if (!assunto) {
      await showStatus('erro', 'Assunto é obrigatório');
      return;
    }
    if (!descricao) {
      await showStatus('erro', 'Descrição é obrigatória');
      return;
    }

    try {
      const editingId = state.editingTelefoneId;
      const actionLabel = editingId ? 'editar registro de telefone' : 'registrar telefone';
      const successLabel = editingId ? 'Registro de telefone atualizado' : 'Registro de telefone salvo';
      await runAction(actionLabel, 'Salvando registro...', 'salvo', successLabel, async () => {
        const endpoint = editingId
          ? `/api/telefone/registros/${encodeURIComponent(editingId)}`
          : '/api/telefone/registros';
        await api(endpoint, {
          method: editingId ? 'PUT' : 'POST',
          body: JSON.stringify({
            assunto,
            descricao,
            dataRegistro,
            transferidoPara
          })
        });
        resetTelefoneForm();
        closeModal(modalTelefoneForm);
        await loadData();
        renderTelefoneRegistros();
      });
    } catch (_e) {}
  });
}

function setupRedirectModules() {
  const btnOpenRedir = document.getElementById('btn-open-redir');
  const btnCloseRedir = document.getElementById('btn-close-redir');
  const btnCloseCriar = document.getElementById('btn-close-redir-criar');
  const btnConfirm = document.getElementById('btn-confirm-redir');
  if (!btnOpenRedir || !btnCloseRedir || !btnCloseCriar || !btnConfirm) return;

  btnOpenRedir.addEventListener('click', () => {
    renderRedirectUnified();
    openModal(modalRedir);
  });
  btnCloseRedir.addEventListener('click', () => closeModal(modalRedir));
  btnCloseCriar.addEventListener('click', () => closeModal(modalRedirCriar));
  btnConfirm.addEventListener('click', () => void sendRedirect());
  redirToPickerEl?.addEventListener('click', () => {
    redirToListEl?.classList.toggle('open');
  });
  document.addEventListener('click', (event) => {
    if (!modalRedirCriar?.classList.contains('open')) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (redirToPickerEl?.contains(target) || redirToListEl?.contains(target)) return;
    redirToListEl?.classList.remove('open');
  });
}

function normalizeEventName(value) {
  return normalizeTextValue(value);
}

function shouldRefreshByRealtimeEvent(payload) {
  const myName = normalizeTextValue(user.nome);
  const targetNames = [
    payload?.atribuidaPara,
    payload?.deColaborador,
    payload?.paraColaborador,
    payload?.registradoPor,
    payload?.finalizadoPor,
    payload?.respondidoPor
  ].map(normalizeTextValue).filter(Boolean);

  if (targetNames.includes(myName)) return true;

  const type = normalizeEventName(payload?.type);
  if (!type) return false;
  if (type.includes('registro_') || type.includes('status_')) return true;
  if (type.includes('redirecionamento') || type.includes('devolucao')) return true;
  return false;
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
  const token = getSessionToken();
  if (!token) return;

  if (realtimeStream) {
    realtimeStream.close();
    realtimeStream = null;
  }

  const streamUrl = `${getApiBaseUrl()}/api/events?token=${encodeURIComponent(token)}`;
  realtimeStream = new EventSource(streamUrl);

  realtimeStream.addEventListener('connected', () => {
    realtimeConnected = true;
    console.log('[Colaborador] stream conectado');
  });

  realtimeStream.addEventListener('demandas:update', (event) => {
    let payload = null;
    try {
      payload = JSON.parse(event.data || '{}');
    } catch (_e) {
      payload = null;
    }
    if (!shouldRefreshByRealtimeEvent(payload)) return;
    scheduleRealtimeRefresh();
  });

  realtimeStream.addEventListener('error', () => {
    realtimeConnected = false;
  });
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
  realtimeConnected = false;
}


async function refreshSilently() {
  if (document.hidden || refreshInFlight) return;
  refreshInFlight = true;
  try {
    await loadData();
    renderAtividades();
    renderDemandas();
    renderRegistrosSiga();
    renderWebconfRegistros();
    renderTelefoneRegistros();
    renderRedirectBadge();
    renderRedirectUnified();
  } catch (error) {
    console.error('[Colaborador] atualização silenciosa com erro:', error.message);
  } finally {
    refreshInFlight = false;
  }
}

(async () => {
  try {
    await runAction('carregar painel colaborador', 'Carregando painel colaborador...', null, null, async () => {
      await loadData();
      renderAtividades();
      renderDemandas();
      renderRegistrosSiga();
      renderWebconfRegistros();
      renderTelefoneRegistros();
      renderRedirectBadge();
      renderRedirectUnified();
      setupWhatsapp();
      setupWebconfSearch();
      setupTelefoneSearch();
      setupWebconfWizard();
      setupTelefoneModule();
      setupRedirectModules();
      setupProfilePhoto();
      setupWorkspaceNavigation();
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

