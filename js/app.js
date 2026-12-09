import { REGIONS, renderTaiwanMap } from './taiwan-map.js';
import {
  SYMPTOM_CATEGORIES,
  PRESET_SYMPTOMS,
  DEPARTMENT_INFO,
  evaluateSymptoms
} from './triage-engine.js';

const SENIOR_FEATURE_OPTIONS = [
  '高齡整合門診',
  '失智共照中心',
  '無障礙友善',
  '免費接駁車',
  '電話語音掛號'
];

const state = {
  meta: null,
  hospitals: [],
  scrapeLogs: [],

  // AI 症狀評估狀態
  activeSymptomCategory: 'all',
  selectedSymptoms: new Set(),
  lastEvaluation: null,

  // 醫院篩選狀態
  selectedCounty: null, // null = 全台灣
  ownership: '全部',
  level: '全部',
  department: '全部',
  departmentFromAI: false,
  seniorFeatures: new Set(),
  keyword: ''
};

// DOM 參考
const el = {
  liveMetaText: document.getElementById('liveMetaText'),
  lastUpdatedBadge: document.getElementById('lastUpdatedBadge'),

  symptomCategoryTabs: document.getElementById('symptomCategoryTabs'),
  symptomChipsContainer: document.getElementById('symptomChipsContainer'),
  symptomInput: document.getElementById('symptomInput'),
  voiceInputBtn: document.getElementById('voiceInputBtn'),
  selectedSummaryBar: document.getElementById('selectedSummaryBar'),
  selectedTagsList: document.getElementById('selectedTagsList'),
  evaluateBtn: document.getElementById('evaluateBtn'),
  clearTriageBtn: document.getElementById('clearTriageBtn'),

  triageResultBox: document.getElementById('triageResultBox'),
  emergencyBanner: document.getElementById('emergencyBanner'),
  resultConfidence: document.getElementById('resultConfidence'),
  resultPrimaryDept: document.getElementById('resultPrimaryDept'),
  resultReasoning: document.getElementById('resultReasoning'),
  resultDeptSummary: document.getElementById('resultDeptSummary'),
  secondaryDeptsWrap: document.getElementById('secondaryDeptsWrap'),
  secondaryDeptsList: document.getElementById('secondaryDeptsList'),
  resultLevelAdvice: document.getElementById('resultLevelAdvice'),
  resultPrepTips: document.getElementById('resultPrepTips'),
  applyDeptToMapBtn: document.getElementById('applyDeptToMapBtn'),
  ctaDeptName: document.getElementById('ctaDeptName'),
  speakResultBtn: document.getElementById('speakResultBtn'),

  taiwanMapContainer: document.getElementById('taiwanMapContainer'),
  selectedCountyStatus: document.getElementById('selectedCountyStatus'),
  resetCountyBtn: document.getElementById('resetCountyBtn'),
  regionButtonsContainer: document.getElementById('regionButtonsContainer'),

  ownershipFilter: document.getElementById('ownershipFilter'),
  levelFilter: document.getElementById('levelFilter'),
  departmentSelect: document.getElementById('departmentSelect'),
  aiAppliedBadge: document.getElementById('aiAppliedBadge'),
  searchKeywordInput: document.getElementById('searchKeywordInput'),
  seniorFeatureFilters: document.getElementById('seniorFeatureFilters'),

  resultsCountText: document.getElementById('resultsCountText'),
  resetAllFiltersBtn: document.getElementById('resetAllFiltersBtn'),
  hospitalListContainer: document.getElementById('hospitalListContainer'),
  emptyStateBox: document.getElementById('emptyStateBox'),
  emptyResetBtn: document.getElementById('emptyResetBtn'),

  // Modals
  hospitalModal: document.getElementById('hospitalModal'),
  modalBadges: document.getElementById('modalBadges'),
  modalHospitalName: document.getElementById('modalHospitalName'),
  modalAddress: document.getElementById('modalAddress'),
  modalPhones: document.getElementById('modalPhones'),
  modalTransit: document.getElementById('modalTransit'),
  modalSeniorFeatures: document.getElementById('modalSeniorFeatures'),
  modalDepartments: document.getElementById('modalDepartments'),
  modalDeptDetailBox: document.getElementById('modalDeptDetailBox'),
  modalCrawlerInfo: document.getElementById('modalCrawlerInfo'),
  modalSpeakBtn: document.getElementById('modalSpeakBtn'),
  modalMapLink: document.getElementById('modalMapLink'),
  modalWebsiteLink: document.getElementById('modalWebsiteLink'),
  modalRegLink: document.getElementById('modalRegLink'),

  crawlerModal: document.getElementById('crawlerModal'),
  crawlerStatsGrid: document.getElementById('crawlerStatsGrid'),
  crawlerLogTableBody: document.getElementById('crawlerLogTableBody'),
  openCrawlerModalBtn: document.getElementById('openCrawlerModalBtn'),
  footerCrawlerBtn: document.getElementById('footerCrawlerBtn'),

  contrastToggleBtn: document.getElementById('contrastToggleBtn'),
  stopSpeechBtn: document.getElementById('stopSpeechBtn')
};

/* ---------- 語音朗讀（Web Speech API） ---------- */
function speakText(text) {
  if (!('speechSynthesis' in window)) {
    alert('您目前的瀏覽器不支援語音朗讀功能。');
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'zh-TW';
  utter.rate = 0.92; // 略微放慢語速，方便長輩聆聽
  utter.onstart = () => {
    el.stopSpeechBtn.hidden = false;
  };
  utter.onend = () => {
    el.stopSpeechBtn.hidden = true;
  };
  utter.onerror = () => {
    el.stopSpeechBtn.hidden = true;
  };
  window.speechSynthesis.speak(utter);
}

function stopSpeech() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  el.stopSpeechBtn.hidden = true;
}

/* ---------- 載入資料 ---------- */
async function loadData() {
  try {
    const [hospRes, logRes] = await Promise.all([
      fetch('./data/hospitals.json', { cache: 'no-store' }),
      fetch('./data/scrape-log.json', { cache: 'no-store' }).catch(() => null)
    ]);

    if (!hospRes.ok) throw new Error(`HTTP ${hospRes.status}`);
    const data = await hospRes.json();
    state.meta = data.meta || {};
    state.hospitals = data.hospitals || [];

    if (logRes && logRes.ok) {
      state.scrapeLogs = await logRes.json();
    }

    renderMetaBadges();
    populateDepartmentSelect();
    renderSeniorFeatureFilters();
    renderRegionQuickButtons();
    updateExplorerView();
  } catch (err) {
    console.error('載入醫院資料失敗：', err);
    el.liveMetaText.textContent = '醫院資料載入失敗，請重新整理頁面。';
    el.resultsCountText.textContent = '無法讀取 data/hospitals.json（若直接雙擊本機檔案，請使用本地伺服器或 GitHub Pages 開啟）';
  }
}

function renderMetaBadges() {
  const m = state.meta || {};
  const total = m.totalHospitals || state.hospitals.length;
  const counties = m.countiesCovered || 22;
  const updatedText = m.lastUpdatedTaipei || '已同步';
  el.liveMetaText.textContent = `涵蓋全台 ${counties} 縣市・精選 ${total} 間公私立醫院・每 6 小時自動爬蟲更新（最新：${updatedText}）`;
  el.lastUpdatedBadge.textContent = updatedText;
}

/* ---------- 高齡友善工具列 ---------- */
function setupAccessibilityControls() {
  document.querySelectorAll('.a11y-btn[data-font]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = btn.dataset.font;
      document.body.classList.remove('font-normal', 'font-large', 'font-xlarge');
      document.body.classList.add(`font-${size}`);
      document.querySelectorAll('.a11y-btn[data-font]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      localStorage.setItem('silver_font_size', size);
    });
  });

  const savedFont = localStorage.getItem('silver_font_size');
  if (savedFont && ['normal', 'large', 'xlarge'].includes(savedFont)) {
    const targetBtn = document.querySelector(`.a11y-btn[data-font="${savedFont}"]`);
    if (targetBtn) targetBtn.click();
  }

  el.contrastToggleBtn.addEventListener('click', () => {
    const enabled = document.body.classList.toggle('high-contrast');
    el.contrastToggleBtn.classList.toggle('is-active', enabled);
    el.contrastToggleBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    localStorage.setItem('silver_high_contrast', enabled ? '1' : '0');
  });

  if (localStorage.getItem('silver_high_contrast') === '1') {
    el.contrastToggleBtn.click();
  }

  el.stopSpeechBtn.addEventListener('click', stopSpeech);
}

/* ---------- AI 症狀評估介面 ---------- */
function renderSymptomCategoryTabs() {
  el.symptomCategoryTabs.innerHTML = '';
  SYMPTOM_CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cat-tab${state.activeSymptomCategory === cat.id ? ' is-active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', state.activeSymptomCategory === cat.id ? 'true' : 'false');
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      state.activeSymptomCategory = cat.id;
      renderSymptomCategoryTabs();
      renderSymptomChips();
    });
    el.symptomCategoryTabs.appendChild(btn);
  });
}

function renderSymptomChips() {
  const list =
    state.activeSymptomCategory === 'all'
      ? PRESET_SYMPTOMS.slice(0, 12)
      : PRESET_SYMPTOMS.filter((s) => s.category === state.activeSymptomCategory);

  el.symptomChipsContainer.innerHTML = '';
  list.forEach((item) => {
    const selected = state.selectedSymptoms.has(item.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `symptom-chip${selected ? ' is-selected' : ''}`;
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
    btn.innerHTML = `<span class="chip-icon" aria-hidden="true">${item.icon}</span><span>${item.label}</span>`;
    btn.addEventListener('click', () => {
      if (state.selectedSymptoms.has(item.id)) {
        state.selectedSymptoms.delete(item.id);
      } else {
        state.selectedSymptoms.add(item.id);
      }
      renderSymptomChips();
      renderSelectedSummary();
    });
    el.symptomChipsContainer.appendChild(btn);
  });
}

function renderSelectedSummary() {
  const ids = Array.from(state.selectedSymptoms);
  if (ids.length === 0) {
    el.selectedSummaryBar.hidden = true;
    return;
  }
  el.selectedSummaryBar.hidden = false;
  el.selectedTagsList.innerHTML = '';
  ids.forEach((id) => {
    const item = PRESET_SYMPTOMS.find((s) => s.id === id);
    if (!item) return;
    const tag = document.createElement('span');
    tag.className = 'selected-mini-tag';
    tag.innerHTML = `${item.label} <button type="button" aria-label="移除 ${item.label}">×</button>`;
    tag.querySelector('button').addEventListener('click', () => {
      state.selectedSymptoms.delete(id);
      renderSymptomChips();
      renderSelectedSummary();
    });
    el.selectedTagsList.appendChild(tag);
  });
}

function setupVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    el.voiceInputBtn.title = '此瀏覽器不支援語音輸入，請直接打字';
    el.voiceInputBtn.addEventListener('click', () => {
      alert('目前瀏覽器不支援語音辨識（建議使用 Chrome 或 Edge），您可以直接點選上方症狀按鈕或打字描述。');
    });
    return;
  }

  let recognition = null;
  let listening = false;

  el.voiceInputBtn.addEventListener('click', () => {
    if (listening && recognition) {
      recognition.stop();
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = 'zh-TW';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      listening = true;
      el.voiceInputBtn.classList.add('is-listening');
      el.voiceInputBtn.textContent = '🎙️ 聆聽中…（點擊停止）';
    };

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      el.symptomInput.value = el.symptomInput.value
        ? `${el.symptomInput.value}，${transcript}`
        : transcript;
    };

    recognition.onerror = () => {
      alert('無法取得麥克風語音，請確認麥克風權限或改用文字輸入。');
    };

    recognition.onend = () => {
      listening = false;
      el.voiceInputBtn.classList.remove('is-listening');
      el.voiceInputBtn.textContent = '🎙️ 語音輸入';
    };

    recognition.start();
  });
}

function runTriageEvaluation() {
  const selectedSymptomIds = Array.from(state.selectedSymptoms);
  const freeText = el.symptomInput.value.trim();

  if (selectedSymptomIds.length === 0 && !freeText) {
    alert('請先點選至少一項常見症狀，或在輸入框簡單描述不適情形！');
    return;
  }

  const result = evaluateSymptoms({ selectedSymptomIds, freeText });
  state.lastEvaluation = result;

  el.triageResultBox.hidden = false;
  el.emergencyBanner.hidden = !result.isEmergency;
  el.resultConfidence.textContent = result.confidenceLabel;
  el.resultPrimaryDept.textContent = result.primaryDept;
  el.resultReasoning.textContent = result.reasoning;
  el.resultDeptSummary.textContent = result.info.summary;
  el.resultLevelAdvice.textContent = result.info.levelAdvice;
  el.ctaDeptName.textContent = result.primaryDept;

  el.resultPrepTips.innerHTML = '';
  result.info.prepTips.forEach((tip) => {
    const li = document.createElement('li');
    li.textContent = tip;
    el.resultPrepTips.appendChild(li);
  });

  if (result.secondaryDepts && result.secondaryDepts.length > 0) {
    el.secondaryDeptsWrap.hidden = false;
    el.secondaryDeptsList.innerHTML = '';
    result.secondaryDepts.forEach((dept) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'secondary-dept-btn';
      btn.textContent = `改查【${dept}】醫院`;
      btn.addEventListener('click', () => applyDepartmentFilterAndScroll(dept));
      el.secondaryDeptsList.appendChild(btn);
    });
  } else {
    el.secondaryDeptsWrap.hidden = true;
  }

  el.triageResultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function applyDepartmentFilterAndScroll(dept) {
  state.department = dept;
  state.departmentFromAI = true;
  el.departmentSelect.value = dept;
  el.aiAppliedBadge.hidden = false;
  updateExplorerView();
  document.getElementById('hospital-explorer').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- 篩選與地圖渲染 ---------- */
function populateDepartmentSelect() {
  const deptSet = new Set();
  state.hospitals.forEach((h) => h.departments.forEach((d) => deptSet.add(d)));
  const ordered = ['高齡醫學科', ...Array.from(deptSet).filter((d) => d !== '高齡醫學科').sort()];

  el.departmentSelect.innerHTML = '<option value="全部">全部科別（不限）</option>';
  ordered.forEach((dept) => {
    const opt = document.createElement('option');
    opt.value = dept;
    opt.textContent = dept;
    el.departmentSelect.appendChild(opt);
  });
}

function renderSeniorFeatureFilters() {
  el.seniorFeatureFilters.innerHTML = '';
  SENIOR_FEATURE_OPTIONS.forEach((feat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `feature-chip${state.seniorFeatures.has(feat) ? ' is-active' : ''}`;
    btn.setAttribute('aria-pressed', state.seniorFeatures.has(feat) ? 'true' : 'false');
    btn.textContent = feat;
    btn.addEventListener('click', () => {
      if (state.seniorFeatures.has(feat)) {
        state.seniorFeatures.delete(feat);
      } else {
        state.seniorFeatures.add(feat);
      }
      renderSeniorFeatureFilters();
      updateExplorerView();
    });
    el.seniorFeatureFilters.appendChild(btn);
  });
}

function renderRegionQuickButtons() {
  el.regionButtonsContainer.innerHTML = '';
  REGIONS.forEach((group) => {
    const row = document.createElement('div');
    row.className = 'region-group';

    const tag = document.createElement('span');
    tag.className = 'region-name-tag';
    tag.textContent = group.name;

    const wrap = document.createElement('div');
    wrap.className = 'region-btn-wrap';

    group.counties.forEach((county) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `region-county-btn${state.selectedCounty === county ? ' is-selected' : ''}`;
      btn.textContent = county;
      btn.addEventListener('click', () => handleSelectCounty(county));
      wrap.appendChild(btn);
    });

    row.appendChild(tag);
    row.appendChild(wrap);
    el.regionButtonsContainer.appendChild(row);
  });
}

function handleSelectCounty(county) {
  state.selectedCounty = state.selectedCounty === county ? null : county;
  updateExplorerView();
}

function matchesNonCountyFilters(h) {
  if (state.ownership !== '全部' && h.ownership !== state.ownership) return false;
  if (state.level !== '全部' && h.level !== state.level) return false;
  if (state.department !== '全部' && !h.departments.includes(state.department)) return false;

  if (state.seniorFeatures.size > 0) {
    for (const feat of state.seniorFeatures) {
      if (!h.seniorFeatures.includes(feat)) return false;
    }
  }

  if (state.keyword) {
    const kw = state.keyword.toLowerCase();
    const haystack = `${h.name} ${h.shortName} ${h.county} ${h.address} ${h.departments.join(' ')} ${h.seniorFeatures.join(' ')}`.toLowerCase();
    if (!haystack.includes(kw)) return false;
  }
  return true;
}

function updateExplorerView() {
  // 先依非縣市條件計算各縣市符合家數（讓地圖 tooltip 即時反映條件！）
  const baseMatched = state.hospitals.filter(matchesNonCountyFilters);
  const hospitalCounts = {};
  baseMatched.forEach((h) => {
    hospitalCounts[h.county] = (hospitalCounts[h.county] || 0) + 1;
  });

  // 更新地圖與縣市快選按鈕
  renderTaiwanMap(el.taiwanMapContainer, {
    hospitalCounts,
    selectedCounty: state.selectedCounty,
    onSelectCounty: handleSelectCounty
  });
  renderRegionQuickButtons();

  // 更新已選縣市狀態顯示
  if (state.selectedCounty) {
    el.selectedCountyStatus.innerHTML = `目前檢視：<strong>${state.selectedCounty}</strong>（再點一次可取消）`;
    el.resetCountyBtn.hidden = false;
  } else {
    el.selectedCountyStatus.innerHTML = '目前檢視：<strong>全台灣 22 縣市</strong>';
    el.resetCountyBtn.hidden = true;
  }

  // 最終醫院清單
  const filtered = state.selectedCounty
    ? baseMatched.filter((h) => h.county === state.selectedCounty)
    : baseMatched;

  // 排序：醫學中心 > 區域醫院 > 地區醫院
  const levelRank = { '醫學中心': 1, '區域醫院': 2, '地區醫院': 3 };
  filtered.sort((a, b) => (levelRank[a.level] || 9) - (levelRank[b.level] || 9));

  const hasActiveFilter =
    Boolean(state.selectedCounty) ||
    state.ownership !== '全部' ||
    state.level !== '全部' ||
    state.department !== '全部' ||
    state.seniorFeatures.size > 0 ||
    Boolean(state.keyword);

  el.resetAllFiltersBtn.hidden = !hasActiveFilter;

  const areaLabel = state.selectedCounty || '全台灣';
  const deptLabel = state.department !== '全部' ? `・科別【${state.department}】` : '';
  el.resultsCountText.textContent = `${areaLabel}${deptLabel}：共找到 ${filtered.length} 間符合醫院`;

  renderHospitalCards(filtered);
}

function getLevelBadgeClass(level) {
  if (level === '醫學中心') return 'badge-level-center';
  if (level === '區域醫院') return 'badge-level-regional';
  return 'badge-level-district';
}

function renderHospitalCards(list) {
  el.hospitalListContainer.innerHTML = '';
  if (list.length === 0) {
    el.emptyStateBox.hidden = false;
    return;
  }
  el.emptyStateBox.hidden = true;

  list.forEach((h) => {
    const card = document.createElement('article');
    card.className = 'hospital-card';

    // 科別預覽（若目前有篩選科別，優先排最前面並高亮）
    const sortedDepts = [...h.departments];
    if (state.department !== '全部') {
      sortedDepts.sort((a, b) => (a === state.department ? -1 : b === state.department ? 1 : 0));
    }
    const previewDepts = sortedDepts.slice(0, 8);
    const remainCount = Math.max(sortedDepts.length - previewDepts.length, 0);

    const statusLabel = h.crawler?.statusLabel || '定期檢測中';

    card.innerHTML = `
      <div class="card-top-row">
        <div>
          <div class="card-badges">
            <span class="badge ${getLevelBadgeClass(h.level)}">${h.level}</span>
            <span class="badge ${h.ownership === '公立' ? 'badge-public' : 'badge-private'}">${h.ownership}醫院</span>
            <span class="badge badge-county">${h.county}</span>
          </div>
          <h3 class="hospital-name">${h.name}</h3>
        </div>
        <span class="crawler-pill" title="透過每 6 小時自動爬蟲驗證">✓ ${statusLabel}</span>
      </div>

      <div class="hospital-meta">
        <span>📍 ${h.address}</span>
        <span>📞 掛號專線：<a href="tel:${h.registrationPhone.replace(/[^0-9]/g, '')}">${h.registrationPhone}</a></span>
      </div>

      <div class="senior-tags-row">
        ${h.seniorFeatures.map((f) => `<span class="senior-tag">★ ${f}</span>`).join('')}
      </div>

      <div class="dept-preview" aria-label="開設科別預覽">
        ${previewDepts
          .map((d) => `<span class="dept-chip${d === state.department ? ' is-matched' : ''}">${d}</span>`)
          .join('')}
        ${remainCount > 0 ? `<span class="dept-chip">+ 另有 ${remainCount} 科</span>` : ''}
      </div>

      <div class="card-actions">
        <button type="button" class="btn btn-outline view-detail-btn">📋 查看完整科系與交通資訊</button>
        <a href="${h.registrationUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-accent">
          🌐 前往官方網路掛號 ↗
        </a>
      </div>
    `;

    card.querySelector('.view-detail-btn').addEventListener('click', () => openHospitalModal(h));
    el.hospitalListContainer.appendChild(card);
  });
}

/* ---------- 醫院詳情 Modal ---------- */
let currentModalHospital = null;

function openHospitalModal(h) {
  currentModalHospital = h;
  el.modalHospitalName.textContent = h.name;
  el.modalBadges.innerHTML = `
    <span class="badge ${getLevelBadgeClass(h.level)}">${h.level}</span>
    <span class="badge ${h.ownership === '公立' ? 'badge-public' : 'badge-private'}">${h.ownership}醫院</span>
    <span class="badge badge-county">${h.county}（${h.region}）</span>
  `;

  el.modalAddress.textContent = h.address;
  el.modalPhones.innerHTML = `
    總機：<a href="tel:${h.phone.replace(/[^0-9]/g, '')}">${h.phone}</a> ／
    掛號專線：<a href="tel:${h.registrationPhone.replace(/[^0-9]/g, '')}">${h.registrationPhone}</a>
  `;
  el.modalTransit.textContent = h.transitNote;

  el.modalSeniorFeatures.innerHTML = h.seniorFeatures
    .map((f) => `<span class="senior-tag">★ ${f}</span>`)
    .join('');

  el.modalDepartments.innerHTML = '';
  el.modalDeptDetailBox.hidden = true;

  h.departments.forEach((dept) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `modal-dept-btn${dept === state.department ? ' is-active' : ''}`;
    btn.textContent = dept;
    btn.addEventListener('click', () => {
      el.modalDepartments.querySelectorAll('.modal-dept-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      const info = DEPARTMENT_INFO[dept];
      el.modalDeptDetailBox.hidden = false;
      el.modalDeptDetailBox.innerHTML = info
        ? `<strong>【${dept}】看診說明：</strong>${info.summary}<br><small>💡 ${info.levelAdvice}</small>`
        : `<strong>【${dept}】</strong>提供專科門診與檢查服務，建議可點擊下方前往醫院官方掛號網確認醫師診次。`;
    });
    el.modalDepartments.appendChild(btn);
  });

  // 如果目前有篩選科別且該院有開，自動展開該科說明
  if (state.department !== '全部' && h.departments.includes(state.department)) {
    const activeBtn = el.modalDepartments.querySelector('.modal-dept-btn.is-active');
    if (activeBtn) activeBtn.click();
  }

  const crawlerTime = h.crawler?.checkedAt
    ? new Intl.DateTimeFormat('zh-TW', {
        timeZone: 'Asia/Taipei',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date(h.crawler.checkedAt))
    : state.meta?.lastUpdatedTaipei || '定期同步中';

  el.modalCrawlerInfo.innerHTML = `
    <strong>🔄 爬蟲驗證狀態：</strong>${h.crawler?.statusLabel || '已驗證'}
    ｜ 掛號網標題：${h.crawler?.pageTitle || `${h.shortName}網路掛號`}
    ｜ 上次檢測：${crawlerTime}（每 6 小時自動更新）
  `;

  el.modalMapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} ${h.address}`)}`;
  el.modalWebsiteLink.href = h.websiteUrl;
  el.modalRegLink.href = h.registrationUrl;

  el.hospitalModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

/* ---------- 爬蟲紀錄 Modal ---------- */
function openCrawlerModal() {
  const m = state.meta || {};
  el.crawlerStatsGrid.innerHTML = `
    <div class="stat-box">
      <span>收錄醫院總數</span>
      <strong>${m.totalHospitals || state.hospitals.length} 間</strong>
    </div>
    <div class="stat-box">
      <span>涵蓋台灣縣市</span>
      <strong>${m.countiesCovered || 22} / 22 縣市</strong>
    </div>
    <div class="stat-box">
      <span>最新爬蟲更新</span>
      <strong>${m.lastUpdatedTaipei || '—'}</strong>
    </div>
    <div class="stat-box">
      <span>下次排程更新</span>
      <strong>${m.nextScheduledUpdateTaipei || '每 6 小時'}</strong>
    </div>
  `;

  el.crawlerLogTableBody.innerHTML = '';
  if (!state.scrapeLogs || state.scrapeLogs.length === 0) {
    el.crawlerLogTableBody.innerHTML = '<tr><td colspan="5">尚無執行紀錄</td></tr>';
  } else {
    state.scrapeLogs.slice(0, 10).forEach((log) => {
      const tr = document.createElement('tr');
      const triggerMap = {
        schedule: '排程（每6小時）',
        workflow_dispatch: '手動觸發',
        local: '初始化同步'
      };
      tr.innerHTML = `
        <td>${log.runAtTaipei}</td>
        <td>${log.totalHospitals} 間</td>
        <td>${log.onlineCount} 間</td>
        <td>${(log.durationMs / 1000).toFixed(2)} 秒</td>
        <td>${triggerMap[log.trigger] || log.trigger}</td>
      `;
      el.crawlerLogTableBody.appendChild(tr);
    });
  }

  el.crawlerModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.hidden = true;
  document.body.style.overflow = '';
}

/* ---------- 事件綁定 ---------- */
function bindEvents() {
  // AI 症狀評估事件
  el.evaluateBtn.addEventListener('click', runTriageEvaluation);
  el.clearTriageBtn.addEventListener('click', () => {
    state.selectedSymptoms.clear();
    el.symptomInput.value = '';
    el.triageResultBox.hidden = true;
    renderSymptomChips();
    renderSelectedSummary();
    stopSpeech();
  });

  el.applyDeptToMapBtn.addEventListener('click', () => {
    if (state.lastEvaluation?.primaryDept) {
      applyDepartmentFilterAndScroll(state.lastEvaluation.primaryDept);
    }
  });

  el.speakResultBtn.addEventListener('click', () => {
    if (!state.lastEvaluation) return;
    const r = state.lastEvaluation;
    const msg = `${r.isEmergency ? '注意，偵測到緊急警訊症狀，請立即撥打119或前往急診。' : ''}AI 症狀評估建議您優先掛號 ${r.primaryDept}。${r.reasoning}。${r.info.levelAdvice}`;
    speakText(msg);
  });

  // 公私立 segmented control
  el.ownershipFilter.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ownership = btn.dataset.value;
      el.ownershipFilter.querySelectorAll('.seg-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      updateExplorerView();
    });
  });

  // 醫院等級 segmented control
  el.levelFilter.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.level = btn.dataset.value;
      el.levelFilter.querySelectorAll('.seg-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      updateExplorerView();
    });
  });

  // 科別下拉選單
  el.departmentSelect.addEventListener('change', (e) => {
    state.department = e.target.value;
    state.departmentFromAI = false;
    el.aiAppliedBadge.hidden = true;
    updateExplorerView();
  });

  // 關鍵字搜尋
  el.searchKeywordInput.addEventListener('input', (e) => {
    state.keyword = e.target.value.trim();
    updateExplorerView();
  });

  // 重設縣市 / 重設全部
  el.resetCountyBtn.addEventListener('click', () => {
    state.selectedCounty = null;
    updateExplorerView();
  });

  const resetAll = () => {
    state.selectedCounty = null;
    state.ownership = '全部';
    state.level = '全部';
    state.department = '全部';
    state.departmentFromAI = false;
    state.seniorFeatures.clear();
    state.keyword = '';

    el.departmentSelect.value = '全部';
    el.aiAppliedBadge.hidden = true;
    el.searchKeywordInput.value = '';
    el.ownershipFilter.querySelectorAll('.seg-btn').forEach((b) => {
      const active = b.dataset.value === '全部';
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    el.levelFilter.querySelectorAll('.seg-btn').forEach((b) => {
      const active = b.dataset.value === '全部';
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    renderSeniorFeatureFilters();
    updateExplorerView();
  };

  el.resetAllFiltersBtn.addEventListener('click', resetAll);
  el.emptyResetBtn.addEventListener('click', resetAll);

  // Modal 朗讀與開關
  el.modalSpeakBtn.addEventListener('click', () => {
    if (!currentModalHospital) return;
    const h = currentModalHospital;
    speakText(
      `${h.name}，位於${h.address}，屬於${h.ownership}${h.level}。掛號專線為${h.registrationPhone}。交通資訊：${h.transitNote}`
    );
  });

  el.openCrawlerModalBtn.addEventListener('click', openCrawlerModal);
  el.footerCrawlerBtn.addEventListener('click', openCrawlerModal);

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  [el.hospitalModal, el.crawlerModal].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal('hospitalModal');
      closeModal('crawlerModal');
    }
  });
}

/* ---------- 啟動應用 ---------- */
function init() {
  setupAccessibilityControls();
  renderSymptomCategoryTabs();
  renderSymptomChips();
  setupVoiceInput();
  bindEvents();
  loadData();
}

init();
