import { REGIONS, METRO_SUBZONES, loadTaiwanAtlas, renderTaiwanGeoMap } from './taiwan-map.js?v=34';
import {
  SYMPTOM_CATEGORIES,
  PRESET_SYMPTOMS,
  DEPARTMENT_INFO,
  evaluateSymptoms
} from './triage-engine.js?v=34';

const SENIOR_FEATURE_OPTIONS = [
  '高齡整合門診',
  '失智共照中心',
  '復健物理治療',
  '居家照護服務',
  '無障礙友善',
  '免費接駁車'
];

const PAGE_SIZE = 24;

const state = {
  activeTab: 'home', // 'home' | 'triage' | 'explorer'
  atlas: null,
  meta: null,
  hospitals: [],
  scrapeLogs: [],

  // AI 症狀評估狀態
  activeSymptomCategory: 'all',
  selectedSymptoms: new Set(),
  lastEvaluation: null,

  // 醫院地圖與篩選狀態
  selectedCounty: null, // null = 全台灣總覽；有值 = 該縣市行政區放大地圖
  selectedTown: null,   // null = 該縣市全區；有值 = 指定鄉鎮市區
  isSubZoom: false,     // true = 開啟第二層都會核心區放大（如新北五股～中永和 10 區）
  mobileExplorerMode: 'map', // 手機窄螢幕視圖：'map'（互動地圖）| 'list'（醫院清單）
  mobileFiltersOpen: false,
  ownership: '全部',
  level: '全部',
  department: '全部',
  departmentFromAI: false,
  seniorFeatures: new Set(),
  keyword: '',
  displayLimit: PAGE_SIZE,

  // 定位推薦狀態
  userLocation: null, // { lat, lng, county, town, key, adjacentKeys, neighborNames }
  sortByDistance: false,
  geoScope: 'adjacent', // 'adjacent'（所在區＋相鄰區） | '5km' | '10km'

  // 專屬類別統計頁狀態
  statsCategory: '全部', // '全部' | '醫學中心' | '區域醫院' | '地區醫院' | '衛生所'
  statsRegion: '全部',
  statsCounty: '全部',
  statsOwnership: '全部',
  statsKeyword: '',
  statsDisplayLimit: 30
};

const el = {
  // 首頁統計
  liveMetaText: document.getElementById('liveMetaText'),
  lastUpdatedBadge: document.getElementById('lastUpdatedBadge'),
  statTotalHosp: document.getElementById('statTotalHosp'),
  statCenterCount: document.getElementById('statCenterCount'),
  statRegionalCount: document.getElementById('statRegionalCount'),
  statDistrictCount: document.getElementById('statDistrictCount'),
  statHealthCenterCount: document.getElementById('statHealthCenterCount'),
  homeLinkHealthText: document.getElementById('homeLinkHealthText'),
  homeLastSyncText: document.getElementById('homeLastSyncText'),
  homeOpenCrawlerBtn: document.getElementById('homeOpenCrawlerBtn'),
  toastNotice: document.getElementById('toastNotice'),

  // 開場歡迎動畫
  splashScreen: document.getElementById('splashScreen'),
  skipSplashBtn: document.getElementById('skipSplashBtn'),
  splashBarFill: document.getElementById('splashBarFill'),
  splashProgressBar: document.getElementById('splashProgressBar'),
  splashPercent: document.getElementById('splashPercent'),

  // AI 症狀評估
  symptomCategoryTabs: document.getElementById('symptomCategoryTabs'),
  symptomChipsContainer: document.getElementById('symptomChipsContainer'),
  symptomInput: document.getElementById('symptomInput'),
  voiceInputBtn: document.getElementById('voiceInputBtn'),
  selectedSummaryBar: document.getElementById('selectedSummaryBar'),
  selectedCountNum: document.getElementById('selectedCountNum'),
  quickClearTagsBtn: document.getElementById('quickClearTagsBtn'),
  selectedTagsList: document.getElementById('selectedTagsList'),
  evaluateBtn: document.getElementById('evaluateBtn'),
  clearTriageBtn: document.getElementById('clearTriageBtn'),

  triageResultBox: document.getElementById('triageResultBox'),
  resultConfidence: document.getElementById('resultConfidence'),
  resultPrimaryDept: document.getElementById('resultPrimaryDept'),
  resultReasoning: document.getElementById('resultReasoning'),
  resultDeptSummary: document.getElementById('resultDeptSummary'),
  secondaryDeptsWrap: document.getElementById('secondaryDeptsWrap'),
  secondaryDeptsList: document.getElementById('secondaryDeptsList'),
  resultLevelAdvice: document.getElementById('resultLevelAdvice'),
  resultPrepTips: document.getElementById('resultPrepTips'),
  applyDeptToMapBtn: document.getElementById('applyDeptToMapBtn'),
  applyDeptNearMeBtn: document.getElementById('applyDeptNearMeBtn'),
  shareTriageLineBtn: document.getElementById('shareTriageLineBtn'),
  copyTriageBtn: document.getElementById('copyTriageBtn'),
  ctaDeptName: document.getElementById('ctaDeptName'),
  ctaNearDeptName: document.getElementById('ctaNearDeptName'),
  speakResultBtn: document.getElementById('speakResultBtn'),
  homeLocateBtn: document.getElementById('homeLocateBtn'),
  geoRecommendBar: document.getElementById('geoRecommendBar'),
  geoStatusText: document.getElementById('geoStatusText'),
  geoScopePills: document.getElementById('geoScopePills'),
  locateNearestBtn: document.getElementById('locateNearestBtn'),
  clearGeoBtn: document.getElementById('clearGeoBtn'),

  // 地圖與醫院探索
  mapPanelTitle: document.getElementById('mapPanelTitle'),
  selectedCountyStatus: document.getElementById('selectedCountyStatus'),
  backToTaiwanBtn: document.getElementById('backToTaiwanBtn'),
  mapHoverBanner: document.getElementById('mapHoverBanner'),
  mapHoverContent: document.getElementById('mapHoverContent'),
  mapSubZoomBar: document.getElementById('mapSubZoomBar'),
  toggleSubZoomBtn: document.getElementById('toggleSubZoomBtn'),
  explorerLayout: document.getElementById('explorerLayout'),
  mobileModeMapBtn: document.getElementById('mobileModeMapBtn'),
  mobileModeListBtn: document.getElementById('mobileModeListBtn'),
  mobileModeCount: document.getElementById('mobileModeCount'),
  mobileCountySelect: document.getElementById('mobileCountySelect'),
  mobileTownSelect: document.getElementById('mobileTownSelect'),
  filterCard: document.getElementById('filterCard'),
  toggleMobileFiltersBtn: document.getElementById('toggleMobileFiltersBtn'),
  mobileActiveFilterBadge: document.getElementById('mobileActiveFilterBadge'),
  mobileJumpListBtn: document.getElementById('mobileJumpListBtn'),
  mobileJumpCount: document.getElementById('mobileJumpCount'),
  taiwanMapContainer: document.getElementById('taiwanMapContainer'),
  quickRegionTitle: document.getElementById('quickRegionTitle'),
  regionButtonsContainer: document.getElementById('regionButtonsContainer'),

  ownershipFilter: document.getElementById('ownershipFilter'),
  levelFilter: document.getElementById('levelFilter'),
  departmentSelect: document.getElementById('departmentSelect'),
  aiAppliedBadge: document.getElementById('aiAppliedBadge'),
  searchKeywordInput: document.getElementById('searchKeywordInput'),
  seniorFeatureFilters: document.getElementById('seniorFeatureFilters'),

  resultsCountText: document.getElementById('resultsCountText'),
  backToMapFromListBtn: document.getElementById('backToMapFromListBtn'),
  resetAllFiltersBtn: document.getElementById('resetAllFiltersBtn'),
  hospitalListContainer: document.getElementById('hospitalListContainer'),
  paginationBar: document.getElementById('paginationBar'),
  loadMoreBtn: document.getElementById('loadMoreBtn'),
  showAllBtn: document.getElementById('showAllBtn'),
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
  modalShareLineBtn: document.getElementById('modalShareLineBtn'),
  modalCopyInfoBtn: document.getElementById('modalCopyInfoBtn'),
  modalMapLink: document.getElementById('modalMapLink'),
  modalWebsiteLink: document.getElementById('modalWebsiteLink'),
  modalRegLink: document.getElementById('modalRegLink'),

  openNhiaInfoBtn: document.getElementById('openNhiaInfoBtn'),
  openHealthInfoBtn: document.getElementById('openHealthInfoBtn'),
  statusInfoModal: document.getElementById('statusInfoModal'),
  statusInfoBadge: document.getElementById('statusInfoBadge'),
  statusInfoTitle: document.getElementById('statusInfoTitle'),
  statusInfoBody: document.getElementById('statusInfoBody'),
  statusInfoOpenCrawlerBtn: document.getElementById('statusInfoOpenCrawlerBtn'),

  crawlerModal: document.getElementById('crawlerModal'),
  crawlerStatsGrid: document.getElementById('crawlerStatsGrid'),
  crawlerLogTableBody: document.getElementById('crawlerLogTableBody'),
  openCrawlerModalBtn: document.getElementById('openCrawlerModalBtn'),
  footerCrawlerBtn: document.getElementById('footerCrawlerBtn'),

  contrastToggleBtn: document.getElementById('contrastToggleBtn'),
  stopSpeechBtn: document.getElementById('stopSpeechBtn'),
  backToTopBtn: document.getElementById('backToTopBtn'),

  // 專屬類別統計頁
  statsBackHomeBtn: document.getElementById('statsBackHomeBtn'),
  statsGoMapBtn: document.getElementById('statsGoMapBtn'),
  statsPageTitle: document.getElementById('statsPageTitle'),
  statsPageDesc: document.getElementById('statsPageDesc'),
  statsCategoryTabs: document.getElementById('statsCategoryTabs'),
  statsKpiGrid: document.getElementById('statsKpiGrid'),
  statsRegionBars: document.getElementById('statsRegionBars'),
  statsCountyBars: document.getElementById('statsCountyBars'),
  statsClearRegionBtn: document.getElementById('statsClearRegionBtn'),
  statsClearCountyBtn: document.getElementById('statsClearCountyBtn'),
  statsCountySelect: document.getElementById('statsCountySelect'),
  statsOwnershipFilter: document.getElementById('statsOwnershipFilter'),
  statsSearchInput: document.getElementById('statsSearchInput'),
  statsListCount: document.getElementById('statsListCount'),
  statsTableBody: document.getElementById('statsTableBody'),
  statsPaginationBar: document.getElementById('statsPaginationBar'),
  statsLoadMoreBtn: document.getElementById('statsLoadMoreBtn'),
  statsShowAllBtn: document.getElementById('statsShowAllBtn')
};

/* ---------- 分頁切換（首頁 / AI 症狀評估 / 全台醫院地圖 / 類別統計頁 / 安心就醫小幫手獨立頁） ---------- */
function switchTab(tabName, { updateHash = true, scrollToTop = true } = {}) {
  const validTabs = ['home', 'triage', 'explorer', 'stats', 'guide'];
  const next = validTabs.includes(tabName) ? tabName : 'home';
  state.activeTab = next;

  document.querySelectorAll('.primary-tab').forEach((btn) => {
    const active = btn.dataset.tab === next;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    if (active) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  document.querySelectorAll('.tab-panel').forEach((panel) => {
    const active = panel.id === `panel-${next}`;
    panel.hidden = !active;
    panel.classList.toggle('is-active', active);
  });

  if (updateHash && window.location.hash !== `#${next}`) {
    history.replaceState(null, '', `#${next}`);
  }
  if (next === 'explorer') {
    ensureAtlasLoaded();
  }
  if (scrollToTop) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

/* ---------- 語音朗讀 ---------- */
function speakText(text) {
  if (!('speechSynthesis' in window)) {
    alert('您目前的瀏覽器不支援語音朗讀功能。');
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'zh-TW';
  utter.rate = 0.92;
  utter.onstart = () => { el.stopSpeechBtn.hidden = false; };
  utter.onend = () => { el.stopSpeechBtn.hidden = true; };
  utter.onerror = () => { el.stopSpeechBtn.hidden = true; };
  window.speechSynthesis.speak(utter);
}

function stopSpeech() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  el.stopSpeechBtn.hidden = true;
}

/* ---------- 輕量 Toast 與「傳給家人（LINE 分享／複製資訊）」 ---------- */
let toastTimer = null;
function showToast(msg) {
  if (!el.toastNotice) return;
  el.toastNotice.textContent = msg;
  el.toastNotice.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toastNotice.hidden = true;
  }, 2800);
}

function shareViaLine(text) {
  const url = `https://line.me/R/msg/text/?${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

async function copyShareText(text, successMsg = '✓ 已複製資訊，可直接貼到 LINE 傳給家人！') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(successMsg);
  }
}

function buildHospitalShareMessage(h) {
  const lines = [
    '【就醫一路通・請家人協助掛號】',
    `🏥 院所：${h.name}（${h.level}／${h.ownership}）`,
    `📍 地址：${h.address}`,
    `📞 掛號專線：${h.registrationPhone}`,
    `🌐 掛號／官網：${h.registrationUrl}`
  ];
  if (state.department && state.department !== '全部') {
    lines.push(`🩺 預計掛號科別：${state.department}`);
  }
  return lines.join('\n');
}

function buildTriageShareMessage(r) {
  const symptoms = r.matchedLabels?.length
    ? r.matchedLabels.join('、')
    : (el.symptomInput.value.trim() || '身體不適');
  return [
    '【就醫一路通・AI 症狀科別評估】',
    `📝 目前不適：${symptoms}`,
    `🩺 建議掛號科別：${r.primaryDept}${r.secondaryDepts?.length ? `（另可參考：${r.secondaryDepts.join('、')}）` : ''}`,
    `🏥 就醫建議：${r.info.levelAdvice}`,
    `🔗 立即查詢附近醫院：https://kanghsin.github.io/silver-medical-guide/`
  ].join('\n');
}

/* ---------- 高齡友善顯示工具（✅ 正確套用於 document.documentElement <html>） ---------- */
function applyFontSize(size) {
  const root = document.documentElement;
  root.classList.remove('font-normal', 'font-large', 'font-xlarge');
  root.classList.add(`font-${size}`);
  document.querySelectorAll('.a11y-btn[data-font]').forEach((b) => {
    const active = b.dataset.font === size;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  localStorage.setItem('silver_font_size', size);
}

function setupAccessibilityControls() {
  document.querySelectorAll('.a11y-btn[data-font]').forEach((btn) => {
    btn.addEventListener('click', () => applyFontSize(btn.dataset.font));
  });

  const savedFont = localStorage.getItem('silver_font_size');
  if (savedFont && ['normal', 'large', 'xlarge'].includes(savedFont)) {
    applyFontSize(savedFont);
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

/* ---------- 載入全台醫院資料與延遲背景預載標準地理圖資（極速首屏載入） ---------- */
let atlasLoadingPromise = null;
let scrapeLogsLoaded = false;

function ensureAtlasLoaded() {
  if (state.atlas) return Promise.resolve(state.atlas);
  if (atlasLoadingPromise) return atlasLoadingPromise;
  atlasLoadingPromise = loadTaiwanAtlas()
    .then((atlas) => {
      state.atlas = atlas;
      if (state.hospitals.length > 0) {
        updateExplorerView();
      }
      return atlas;
    })
    .catch((err) => {
      console.error('載入台灣地圖圖資失敗：', err);
      atlasLoadingPromise = null;
      return null;
    });
  return atlasLoadingPromise;
}

async function ensureScrapeLogsLoaded() {
  if (scrapeLogsLoaded) return state.scrapeLogs;
  try {
    const res = await fetch('./data/scrape-log.json');
    if (res.ok) {
      state.scrapeLogs = await res.json();
      scrapeLogsLoaded = true;
    }
  } catch (err) {
    console.warn('讀取爬蟲紀錄失敗：', err);
  }
  return state.scrapeLogs;
}

function hydrateCachedMetaImmediately() {
  try {
    const cached = localStorage.getItem('silver_meta_cache_v1');
    if (!cached) return;
    const parsed = JSON.parse(cached);
    if (parsed && parsed.totalHospitals) {
      state.meta = parsed;
      renderMetaBadges();
    }
  } catch {
    // 忽略快取異常
  }
}

async function loadData() {
  hydrateCachedMetaImmediately();
  try {
    // 使用瀏覽器標準 HTTP ETag 快取（資料有更新時自動抓取新版，未更新時 304 秒讀）
    const hospRes = await fetch('./data/hospitals.json');
    if (!hospRes.ok) throw new Error(`HTTP ${hospRes.status}`);
    const data = await hospRes.json();
    state.meta = data.meta || {};
    state.hospitals = data.hospitals || [];

    try {
      localStorage.setItem('silver_meta_cache_v1', JSON.stringify(state.meta));
    } catch {
      // 忽略儲存空間限制
    }

    renderMetaBadges();
    populateDepartmentSelect();
    renderSeniorFeatureFilters();
    updateExplorerView();
    if (state.activeTab === 'stats') {
      renderStatsPage();
    }

    // 在瀏覽器空閒時於背景靜默預載 500KB 台灣地圖圖資，不卡首頁開啟速度
    if (state.activeTab === 'explorer') {
      ensureAtlasLoaded();
    } else if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => ensureAtlasLoaded(), { timeout: 2000 });
    } else {
      setTimeout(() => ensureAtlasLoaded(), 1200);
    }
  } catch (err) {
    console.error('載入資料失敗：', err);
    if (el.liveMetaText) el.liveMetaText.textContent = '醫院資料載入失敗，請重新整理頁面。';
    el.resultsCountText.textContent = '無法讀取資料（請透過本地伺服器或 GitHub Pages 開啟）';
  }
}

function renderMetaBadges() {
  const m = state.meta || {};
  const total = m.totalHospitals || state.hospitals.length;
  const counties = m.countiesCovered || 22;
  const towns = m.townsCovered || 363;
  const lc = m.levelCounts || {};
  const updatedText = m.lastUpdatedTaipei || '已同步';

  if (el.liveMetaText) {
    el.liveMetaText.textContent = `衛福部健保署即時名冊・涵蓋全台 ${counties} 縣市 ${towns} 行政區・共 ${total} 間醫療院所・每 6 小時自動更新（最新：${updatedText}）`;
  }
  if (el.lastUpdatedBadge) {
    el.lastUpdatedBadge.textContent = updatedText;
  }

  el.statTotalHosp.textContent = `${total} 間`;
  el.statCenterCount.textContent = `${lc['醫學中心'] ?? state.hospitals.filter((h) => h.level === '醫學中心').length} 間`;
  el.statRegionalCount.textContent = `${lc['區域醫院'] ?? state.hospitals.filter((h) => h.level === '區域醫院').length} 間`;
  el.statDistrictCount.textContent = `${lc['地區醫院'] ?? state.hospitals.filter((h) => h.level === '地區醫院').length} 間`;
  if (el.statHealthCenterCount) {
    el.statHealthCenterCount.textContent = `${lc['衛生所'] ?? state.hospitals.filter((h) => h.level === '衛生所').length} 間`;
  }

  // 三-2：更新首頁自動巡檢品質視覺化數據
  const lh = m.linkHealth;
  if (el.homeLinkHealthText) {
    el.homeLinkHealthText.textContent = lh
      ? `實測 ${lh.totalUniqueChecked} 個官方網址・${lh.healthyCount + lh.protectedCount} 個連線可用（${lh.autoHealedCount} 間異常已自動保護）`
      : `涵蓋全台 ${counties} 縣市 ${towns} 行政區・零 Google 搜尋連結`;
  }
  if (el.homeLastSyncText) {
    el.homeLastSyncText.textContent = `最新同步：${updatedText}（每 6 小時自動巡檢）`;
  }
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
  el.selectedCountNum.textContent = String(ids.length);
  if (ids.length === 0) {
    el.selectedSummaryBar.hidden = true;
    el.selectedTagsList.innerHTML = '';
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

// ✅ 完整清除所有已選症狀、文字輸入、分類狀態與評估結果
function clearAllTriageState() {
  state.selectedSymptoms.clear();
  state.activeSymptomCategory = 'all';
  state.lastEvaluation = null;
  el.symptomInput.value = '';
  el.selectedTagsList.innerHTML = '';
  el.selectedCountNum.textContent = '0';
  el.selectedSummaryBar.hidden = true;
  el.triageResultBox.hidden = true;
  stopSpeech();
  renderSymptomCategoryTabs();
  renderSymptomChips();
}

function setupVoiceInput() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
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
  el.resultConfidence.textContent = result.confidenceLabel;
  el.resultPrimaryDept.textContent = result.primaryDept;
  el.resultReasoning.textContent = result.reasoning;
  el.resultDeptSummary.textContent = result.info.summary;
  el.resultLevelAdvice.textContent = result.info.levelAdvice;
  el.ctaDeptName.textContent = result.primaryDept;
  if (el.ctaNearDeptName) el.ctaNearDeptName.textContent = result.primaryDept;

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
      btn.textContent = `改查【${dept}】醫院 →`;
      btn.addEventListener('click', () => applyDepartmentFilterAndGoMap(dept));
      el.secondaryDeptsList.appendChild(btn);
    });
  } else {
    el.secondaryDeptsWrap.hidden = true;
  }

  el.triageResultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function isMobileExplorerViewport() {
  return window.matchMedia('(max-width: 1080px)').matches;
}

function scrollMobileToHospitalListFirstItem() {
  if (!isMobileExplorerViewport()) return;
  requestAnimationFrame(() => {
    const target = el.resultsCountText || el.hospitalListContainer;
    if (!target) return;
    const stickyBar = document.querySelector('.primary-tabs-bar');
    const offset = stickyBar ? stickyBar.getBoundingClientRect().height + 10 : 76;
    const targetY = Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset);
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  });
}

function scrollMobileToMap() {
  if (!isMobileExplorerViewport()) return;
  requestAnimationFrame(() => {
    const target = document.querySelector('#panel-explorer .map-panel') || el.taiwanMapContainer;
    if (!target) return;
    const stickyBar = document.querySelector('.primary-tabs-bar');
    const offset = stickyBar ? stickyBar.getBoundingClientRect().height + 8 : 74;
    const targetY = Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset);
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  });
}

function setMobileExplorerMode(mode, { scrollTop = false, scrollToListFirst = false, scrollToMap = false } = {}) {
  state.mobileExplorerMode = mode === 'list' ? 'list' : 'map';
  if (el.explorerLayout) {
    el.explorerLayout.classList.toggle('mobile-mode-map', state.mobileExplorerMode === 'map');
    el.explorerLayout.classList.toggle('mobile-mode-list', state.mobileExplorerMode === 'list');
  }
  if (el.mobileModeMapBtn) {
    const active = state.mobileExplorerMode === 'map';
    el.mobileModeMapBtn.classList.toggle('is-active', active);
    el.mobileModeMapBtn.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  if (el.mobileModeListBtn) {
    const active = state.mobileExplorerMode === 'list';
    el.mobileModeListBtn.classList.toggle('is-active', active);
    el.mobileModeListBtn.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  if (scrollToListFirst && isMobileExplorerViewport()) {
    scrollMobileToHospitalListFirstItem();
  } else if (scrollToMap && isMobileExplorerViewport()) {
    scrollMobileToMap();
  } else if (scrollTop && isMobileExplorerViewport()) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function syncMobileAreaSelects(countyCounts, townCounts) {
  if (!el.mobileCountySelect || !el.mobileTownSelect) return;

  // 縣市下拉選單
  const allCounties = REGIONS.flatMap((r) => r.counties);
  el.mobileCountySelect.innerHTML = '<option value="">全台灣 22 縣市</option>';
  allCounties.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c;
    opt.textContent = `${c} (${countyCounts[c] || 0})`;
    el.mobileCountySelect.appendChild(opt);
  });
  el.mobileCountySelect.value = state.selectedCounty || '';

  // 行政區下拉選單
  if (state.selectedCounty && state.atlas?.townsByCounty[state.selectedCounty]) {
    el.mobileTownSelect.disabled = false;
    const towns = [...state.atlas.townsByCounty[state.selectedCounty]].sort((a, b) => {
      const diff = (townCounts[b.town] || 0) - (townCounts[a.town] || 0);
      return diff !== 0 ? diff : a.town.localeCompare(b.town, 'zh-Hant');
    });
    el.mobileTownSelect.innerHTML = `<option value="">全${state.selectedCounty} (${countyCounts[state.selectedCounty] || 0})</option>`;
    towns.forEach((t) => {
      const cnt = townCounts[t.town] || 0;
      const opt = document.createElement('option');
      opt.value = t.town;
      opt.textContent = cnt > 0 ? `${t.town} (${cnt})` : t.town;
      el.mobileTownSelect.appendChild(opt);
    });
    el.mobileTownSelect.value = state.selectedTown || '';
  } else {
    el.mobileTownSelect.disabled = true;
    el.mobileTownSelect.innerHTML = '<option value="">請先選縣市</option>';
  }
}

function updateMobileFilterBadge() {
  if (!el.mobileActiveFilterBadge) return;
  let count = 0;
  if (state.ownership !== '全部') count++;
  if (state.level !== '全部') count++;
  if (state.department !== '全部') count++;
  count += state.seniorFeatures.size;

  el.mobileActiveFilterBadge.textContent = String(count);
  el.mobileActiveFilterBadge.hidden = count === 0;
}

function scrollToHospitalListTop() {
  requestAnimationFrame(() => {
    const toolbar = el.resultsCountText?.closest('.results-toolbar') || el.resultsCountText || el.hospitalListContainer;
    if (!toolbar) return;
    const stickyBar = document.querySelector('.primary-tabs-bar');
    const offset = stickyBar ? stickyBar.getBoundingClientRect().height + 10 : 76;

    if (isMobileExplorerViewport()) {
      const targetY = Math.max(0, window.scrollY + toolbar.getBoundingClientRect().top - offset);
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    } else {
      // 桌機版：先將地圖與清單雙欄區對齊置頂列下方，再把右側清單欄內部精準捲至「地址篩選結果＋定位／重設功能列」頂端
      const layoutEl = el.explorerLayout || document.querySelector('.explorer-layout');
      if (layoutEl) {
        const layoutY = Math.max(0, window.scrollY + layoutEl.getBoundingClientRect().top - offset);
        window.scrollTo({ top: layoutY, behavior: 'smooth' });
      }
      const resultsPanel = toolbar.closest('.results-panel');
      if (resultsPanel) {
        const panelTop = Math.max(
          0,
          resultsPanel.scrollTop + toolbar.getBoundingClientRect().top - resultsPanel.getBoundingClientRect().top
        );
        resultsPanel.scrollTo({ top: panelTop, behavior: 'smooth' });
      }
    }

    if (el.resultsCountText) {
      el.resultsCountText.classList.remove('results-flash');
      void el.resultsCountText.offsetWidth;
      el.resultsCountText.classList.add('results-flash');
    }
  });
}

function applyDepartmentFilterAndGoMap(dept) {
  // 確認下拉選單中有此科別
  const hasOption = Array.from(el.departmentSelect.options).some((o) => o.value === dept);
  state.department = hasOption ? dept : '全部';
  state.departmentFromAI = hasOption;
  state.displayLimit = PAGE_SIZE;
  el.departmentSelect.value = state.department;
  el.aiAppliedBadge.hidden = !hasOption;
  if (isMobileExplorerViewport()) {
    setMobileExplorerMode('list');
  }
  switchTab('explorer', { scrollToTop: false });
  updateExplorerView();
  scrollToHospitalListTop();
}

/* ---------- 篩選與地圖渲染（支援縣市放大與行政區篩選） ---------- */
function populateDepartmentSelect() {
  const deptSet = new Set();
  state.hospitals.forEach((h) => h.departments.forEach((d) => deptSet.add(d)));
  const priority = ['高齡醫學科', '內科', '家醫科', '骨科', '復健科', '神經內科', '心臟內科', '胸腔內科', '腸胃肝膽科', '新陳代謝科', '腎臟內科', '眼科', '耳鼻喉科', '泌尿科', '皮膚科', '精神科', '牙科', '中醫科'];
  const ordered = [
    ...priority.filter((d) => deptSet.has(d)),
    ...Array.from(deptSet).filter((d) => !priority.includes(d)).sort((a, b) => a.localeCompare(b, 'zh-Hant'))
  ];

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
      state.displayLimit = PAGE_SIZE;
      renderSeniorFeatureFilters();
      updateExplorerView();
    });
    el.seniorFeatureFilters.appendChild(btn);
  });
}

function updateHoverBanner(info) {
  if (info) {
    el.mapHoverBanner.classList.add('is-hovering');
    el.mapHoverContent.innerHTML = `<strong>${info.title}</strong>：${info.detail}`;
  } else {
    el.mapHoverBanner.classList.remove('is-hovering');
    if (state.selectedCounty) {
      el.mapHoverContent.textContent = `目前放大檢視【${state.selectedCounty}】，滑鼠移到各行政區查看醫院數，點擊區域即可精準篩選`;
    } else {
      el.mapHoverContent.textContent = '將滑鼠移至地圖縣市查看醫院家數，點擊縣市可放大顯示各行政區';
    }
  }
}

function renderQuickAreaButtons(countyCounts, townCounts) {
  el.regionButtonsContainer.innerHTML = '';

  // 縣市放大模式（含第二層都會核心區放大）
  if (state.selectedCounty && state.atlas?.townsByCounty[state.selectedCounty]) {
    const subzoneCfg = METRO_SUBZONES[state.selectedCounty];
    const activeSubZoom = Boolean(state.isSubZoom && subzoneCfg);
    const allTowns = state.atlas.townsByCounty[state.selectedCounty];
    const towns = activeSubZoom
      ? allTowns.filter((t) => subzoneCfg.towns.includes(t.town))
      : allTowns;

    el.quickRegionTitle.textContent = activeSubZoom
      ? `${subzoneCfg.title} 快選（括號為符合院所數）：`
      : `${state.selectedCounty} 各行政區快選（括號為符合院所數）：`;
    const wrap = document.createElement('div');
    wrap.className = 'region-btn-wrap';

    // 「全縣市」按鈕
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `region-county-btn${!state.selectedTown ? ' is-selected' : ''}`;
    allBtn.textContent = `全${state.selectedCounty} (${countyCounts[state.selectedCounty] || 0})`;
    allBtn.addEventListener('click', () => {
      state.selectedTown = null;
      state.displayLimit = PAGE_SIZE;
      updateExplorerView();
      scrollResultsListToTop();
    });
    wrap.appendChild(allBtn);

    const sortedTowns = [...towns].sort((a, b) => {
      const ca = townCounts[a.town] || 0;
      const cb = townCounts[b.town] || 0;
      if (cb !== ca) return cb - ca;
      return a.town.localeCompare(b.town, 'zh-Hant');
    });

    sortedTowns.forEach((t) => {
      const cnt = townCounts[t.town] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `region-county-btn${state.selectedTown === t.town ? ' is-selected' : ''}`;
      btn.textContent = cnt > 0 ? `${t.town} (${cnt})` : t.town;
      btn.addEventListener('click', () => handleSelectTown(t.town));
      wrap.appendChild(btn);
    });

    el.regionButtonsContainer.appendChild(wrap);
    return;
  }

  // 全台灣總覽模式：列出北中南東離島 22 縣市大按鈕
  el.quickRegionTitle.textContent = '或直接點選縣市按鈕進入放大地圖（手機／長輩好操作）：';
  REGIONS.forEach((group) => {
    const row = document.createElement('div');
    row.className = 'region-group';

    const tag = document.createElement('span');
    tag.className = 'region-name-tag';
    tag.textContent = group.name;

    const wrap = document.createElement('div');
    wrap.className = 'region-btn-wrap';

    group.counties.forEach((county) => {
      const cnt = countyCounts[county] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `region-county-btn${state.selectedCounty === county ? ' is-selected' : ''}`;
      btn.textContent = `${county} (${cnt})`;
      btn.addEventListener('click', () => handleSelectCounty(county));
      wrap.appendChild(btn);
    });

    row.appendChild(tag);
    row.appendChild(wrap);
    el.regionButtonsContainer.appendChild(row);
  });
}

/* ---------- 定位與距離計算（Haversine 公里計算） ---------- */
function calcDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistanceLabel(km) {
  if (km == null || Number.isNaN(km)) return '';
  if (km < 1) return `約 ${Math.max(50, Math.round((km * 1000) / 50) * 50)} 公尺`;
  if (km < 10) return `約 ${km.toFixed(1)} 公里`;
  return `約 ${Math.round(km)} 公里`;
}

function updateGeoBannerUI(mode = 'idle', detailText = '') {
  if (!el.geoRecommendBar || !el.geoStatusText) return;
  el.geoRecommendBar.classList.remove('is-active', 'is-error');

  if (mode === 'loading') {
    el.geoRecommendBar.hidden = false;
    el.geoStatusText.innerHTML = '<strong>📡 正在取得您的目前定位…</strong><span>若瀏覽器跳出定位權限視窗，請點選「允許」以推薦離您最近的醫院。</span>';
    el.locateNearestBtn.disabled = true;
    el.locateNearestBtn.textContent = '📡 定位中…';
    return;
  }

  el.locateNearestBtn.disabled = false;

  if (mode === 'active' && state.userLocation) {
    const loc = state.userLocation;
    el.geoRecommendBar.hidden = false;
    el.geoRecommendBar.classList.add('is-active');
    const neighborText = loc.neighborNames?.length
      ? `（含相鄰：${loc.neighborNames.slice(0, 6).join('、')}${loc.neighborNames.length > 6 ? '等' : ''}）`
      : '';
    const scopeHint =
      state.geoScope === 'adjacent'
        ? `僅顯示「${loc.town}」與周圍相鄰區域${neighborText}，依距離由近到遠排序。`
        : state.geoScope === '5km'
          ? '僅顯示距離您 5 公里以內的醫療院所，依距離由近到遠排序。'
          : '僅顯示距離您 10 公里以內的醫療院所，依距離由近到遠排序。';

    el.geoStatusText.innerHTML = `<strong>📍 目前定位：${loc.county} ${loc.town}</strong><span>${scopeHint}</span>`;
    el.locateNearestBtn.textContent = '🔄 重新定位';
    el.clearGeoBtn.hidden = false;
    if (el.geoScopePills) {
      el.geoScopePills.hidden = false;
      el.geoScopePills.querySelectorAll('.geo-scope-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.geoScope === state.geoScope);
      });
    }
    return;
  }

  if (mode === 'error') {
    el.geoRecommendBar.hidden = false;
    el.geoRecommendBar.classList.add('is-error');
    el.geoStatusText.innerHTML = `<strong>⚠️ 無法取得目前定位</strong><span>${detailText || '請確認已允許瀏覽器定位權限，或直接點選地圖選擇縣市與行政區。'}</span>`;
    el.locateNearestBtn.textContent = '📍 定位最近';
    el.clearGeoBtn.hidden = true;
    if (el.geoScopePills) el.geoScopePills.hidden = true;
    return;
  }

  // idle：隱藏橫幅不佔版面，按鈕維持精簡顯示於工具列
  el.geoRecommendBar.hidden = true;
  el.geoStatusText.innerHTML = '';
  el.locateNearestBtn.textContent = '📍 定位最近';
  el.clearGeoBtn.hidden = true;
  if (el.geoScopePills) el.geoScopePills.hidden = true;
}

function requestLocationAndRecommend({ deptOverride = null, switchToExplorer = false } = {}) {
  if (deptOverride) {
    const hasOption = Array.from(el.departmentSelect.options).some((o) => o.value === deptOverride);
    state.department = hasOption ? deptOverride : '全部';
    state.departmentFromAI = hasOption;
    el.departmentSelect.value = state.department;
    el.aiAppliedBadge.hidden = !hasOption;
  }

  if (switchToExplorer) {
    if (isMobileExplorerViewport()) {
      setMobileExplorerMode('list');
    }
    switchTab('explorer', { scrollToTop: false });
  }

  if (!('geolocation' in navigator)) {
    updateGeoBannerUI('error', '您目前的瀏覽器不支援定位功能，請改由左側台灣地圖選擇地區。');
    return;
  }

  updateGeoBannerUI('loading');
  // 預先啟動地圖圖資載入，確保取得座標時立即具備 368 區多邊形與相鄰區資料
  const atlasPromise = ensureAtlasLoaded();

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      const atlas = state.atlas || (await atlasPromise);

      // 使用內政部 TopoJSON 精準 Point-in-Polygon 判定目前所在縣市與行政區
      const locatedTown = atlas?.findTownByCoords(lat, lng);
      const county = locatedTown?.county || '新北市';
      const town = locatedTown?.town || '新店區';
      const key = `${county}-${town}`;
      const adjacentKeys = atlas?.getAdjacentTownKeys(key) || new Set([key]);
      const neighborNames = Array.from(adjacentKeys)
        .filter((k) => k !== key)
        .map((k) => k.split('-')[1]);

      state.userLocation = { lat, lng, county, town, key, adjacentKeys, neighborNames };
      state.sortByDistance = true;
      state.geoScope = 'adjacent';
      // 保留跨縣市相鄰區域（例如新店區相鄰臺北市文山區），不鎖死單一縣市
      state.selectedCounty = null;
      state.selectedTown = null;
      state.isSubZoom = false;
      state.displayLimit = PAGE_SIZE;

      if (isMobileExplorerViewport()) {
        setMobileExplorerMode('list');
      }
      updateGeoBannerUI('active');
      updateExplorerView();
      scrollToHospitalListTop();
    },
    (err) => {
      const msgMap = {
        1: '您拒絕了定位權限，請在瀏覽器網址列左側開啟「位置」權限後再試，或直接點選左側地圖。',
        2: '目前無法偵測您的裝置位置，請確認裝置已開啟定位服務，或直接點選左側地圖。',
        3: '定位請求逾時，請稍後再試或直接點選左側台灣地圖選擇縣市。'
      };
      updateGeoBannerUI('error', msgMap[err.code] || '定位失敗，請直接點選左側台灣地圖查詢。');
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
}

// 點擊地圖區域後：僅讓「右側院所清單欄」在自身容器內平滑捲至「地址篩選結果＋定位／重設功能列」最上方，整個頁面與左側地圖完全不動！
function scrollResultsListToTop() {
  if (!el.resultsCountText) return;
  const toolbar = el.resultsCountText.closest('.results-toolbar') || el.resultsCountText;
  const resultsPanel = toolbar.closest('.results-panel');
  if (resultsPanel) {
    requestAnimationFrame(() => {
      const targetTop = Math.max(
        0,
        resultsPanel.scrollTop + toolbar.getBoundingClientRect().top - resultsPanel.getBoundingClientRect().top
      );
      resultsPanel.scrollTo({ top: targetTop, behavior: 'smooth' });
    });
  }

  el.resultsCountText.classList.remove('results-flash');
  void el.resultsCountText.offsetWidth;
  el.resultsCountText.classList.add('results-flash');
}

function handleSelectCounty(county) {
  state.selectedCounty = county;
  state.selectedTown = null;
  state.isSubZoom = false;
  state.displayLimit = PAGE_SIZE;
  updateExplorerView();
  // 手機版點完縣市後保持在地圖模式檢視該縣市各行政區，並精準捲到地圖區域方便選區
  if (isMobileExplorerViewport()) {
    setMobileExplorerMode('map', { scrollToMap: true });
  } else {
    scrollResultsListToTop();
  }
}

function handleSelectTown(town) {
  const isMobile = isMobileExplorerViewport();
  // 手機版點選行政區一律直接選取並精準定位到該區醫院清單第一欄！
  state.selectedTown = isMobile ? town : (state.selectedTown === town ? null : town);
  state.displayLimit = PAGE_SIZE;
  updateExplorerView();
  if (isMobile && state.selectedTown) {
    setMobileExplorerMode('list', { scrollToListFirst: true });
  } else {
    scrollResultsListToTop();
  }
}

// 智慧中文醫院搜尋比對：自動將「台→臺」、支援俗稱簡稱與依序模糊比對（如「台北聯合醫院」可命中「臺北市立聯合醫院」）
function normalizeSearchStr(str = '') {
  return String(str)
    .toLowerCase()
    .replace(/台/g, '臺')
    .replace(/[\s\-（）()【】「」、，,。·・]/g, '');
}

function isOrderedSubsequence(needle, haystack) {
  if (!needle) return true;
  let j = 0;
  for (let i = 0; i < haystack.length && j < needle.length; i++) {
    if (haystack[i] === needle[j]) j++;
  }
  return j === needle.length;
}

function matchesHospitalKeyword(h, rawKeyword) {
  const trimmed = String(rawKeyword || '').trim();
  if (!trimmed) return true;

  const fullText = normalizeSearchStr(
    `${h.name} ${h.shortName || ''} ${h.aliases || ''} ${h.county} ${h.town || ''} ${h.address} ${(h.departments || []).join(' ')} ${(h.seniorFeatures || []).join(' ')}`
  );
  const nameAndAlias = normalizeSearchStr(`${h.name} ${h.shortName || ''} ${h.aliases || ''}`);

  // 支援空白分隔多關鍵字（如「台北 骨科」）
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => {
    const normTok = normalizeSearchStr(tok);
    if (!normTok) return true;
    if (fullText.includes(normTok)) return true;
    // 若關鍵字長度 2~10 字，支援名稱依序模糊匹配（例如「台北聯合醫院」→「臺北市立聯合醫院」）
    if (normTok.length >= 2 && normTok.length <= 10 && isOrderedSubsequence(normTok, nameAndAlias)) {
      return true;
    }
    return false;
  });
}

function matchesNonGeoFilters(h) {
  if (state.ownership !== '全部' && h.ownership !== state.ownership) return false;
  if (state.level !== '全部' && h.level !== state.level) return false;
  if (state.department !== '全部' && !h.departments.includes(state.department)) return false;

  if (state.seniorFeatures.size > 0) {
    for (const feat of state.seniorFeatures) {
      if (!h.seniorFeatures.includes(feat)) return false;
    }
  }

  if (state.keyword && !matchesHospitalKeyword(h, state.keyword)) return false;
  return true;
}

function updateExplorerView() {
  if (!state.hospitals.length) return;

  const baseMatched = state.hospitals.filter(matchesNonGeoFilters);
  const countyCounts = {};
  baseMatched.forEach((h) => {
    countyCounts[h.county] = (countyCounts[h.county] || 0) + 1;
  });

  const countyMatched = state.selectedCounty
    ? baseMatched.filter((h) => h.county === state.selectedCounty)
    : baseMatched;

  const townCounts = {};
  if (state.selectedCounty) {
    countyMatched.forEach((h) => {
      if (h.town) townCounts[h.town] = (townCounts[h.town] || 0) + 1;
    });
  }

  // 更新地圖標題、返回按鈕與「第二層都會核心區放大」切換列
  const subzoneCfg = state.selectedCounty ? METRO_SUBZONES[state.selectedCounty] : null;
  const activeSubZoom = Boolean(state.isSubZoom && subzoneCfg);

  if (state.selectedCounty) {
    el.mapPanelTitle.textContent = activeSubZoom
      ? `${state.selectedCounty}・第二層放大（都會核心區）`
      : `${state.selectedCounty}・各行政區放大地圖`;
    el.selectedCountyStatus.innerHTML = state.selectedTown
      ? `目前篩選：<strong>${state.selectedCounty} ${state.selectedTown}</strong>`
      : activeSubZoom
        ? `目前放大：<strong>${subzoneCfg.title}</strong>（點擊區域可精準篩選）`
        : `目前檢視：<strong>${state.selectedCounty}全區</strong>（點選任一行政區可再細篩）`;

    // 地圖右上角逐層返回鈕
    el.backToTaiwanBtn.hidden = false;
    el.backToTaiwanBtn.textContent = activeSubZoom
      ? `⬅️ 返回${state.selectedCounty}全區`
      : '⬅️ 返回全台地圖';

    // 第一層有都會核心區設定時顯示「開啟第二層放大」鈕；進入第二層時隱藏（直接用右上角返回鍵回上一層）
    if (subzoneCfg && !activeSubZoom && el.mapSubZoomBar && el.toggleSubZoomBtn) {
      el.mapSubZoomBar.hidden = false;
      el.toggleSubZoomBtn.textContent = subzoneCfg.btnText;
    } else if (el.mapSubZoomBar) {
      el.mapSubZoomBar.hidden = true;
    }
  } else {
    el.mapPanelTitle.textContent = '全台灣 22 縣市標準地圖';
    el.selectedCountyStatus.innerHTML = '目前檢視：<strong>全台灣 22 縣市</strong>（點擊縣市可放大）';
    el.backToTaiwanBtn.hidden = true;
    if (el.mapSubZoomBar) el.mapSubZoomBar.hidden = true;
  }

  updateHoverBanner(null);

  // 渲染標準地理 SVG 地圖（全台 / 縣市全區 / 第二層都會核心區；若圖資尚在背景載入中則先跳過，載完自動補畫）
  if (state.atlas) {
    renderTaiwanGeoMap(el.taiwanMapContainer, {
      atlas: state.atlas,
      selectedCounty: state.selectedCounty,
      selectedTown: state.selectedTown,
      isSubZoom: activeSubZoom,
      countyCounts,
      townCounts,
      onSelectCounty: handleSelectCounty,
      onSelectTown: handleSelectTown,
      onEnterSubZoom: () => {
        state.isSubZoom = true;
        updateExplorerView();
        scrollResultsListToTop();
      },
      onHoverInfo: updateHoverBanner
    });
  }

  renderQuickAreaButtons(countyCounts, townCounts);
  syncMobileAreaSelects(countyCounts, townCounts);
  updateMobileFilterBadge();

  // 最終篩選醫院名單（若開啟定位推薦，僅保留「所在區＋相鄰區」或指定公里內院所，並依距離由近到遠排序）
  let filtered = (state.selectedTown
    ? countyMatched.filter((h) => h.town === state.selectedTown)
    : countyMatched
  ).map((h) => {
    if (state.sortByDistance && state.userLocation && typeof h.lat === 'number' && typeof h.lng === 'number') {
      return { ...h, _distanceKm: calcDistanceKm(state.userLocation.lat, state.userLocation.lng, h.lat, h.lng) };
    }
    return { ...h, _distanceKm: null };
  });

  if (state.sortByDistance && state.userLocation && !state.selectedCounty) {
    const loc = state.userLocation;
    if (state.geoScope === 'adjacent') {
      filtered = filtered.filter((h) => {
        const key = `${h.county}-${h.town}`;
        return loc.adjacentKeys.has(key) || (h._distanceKm != null && h._distanceKm <= 4.0);
      });
    } else if (state.geoScope === '5km') {
      filtered = filtered.filter((h) => h._distanceKm != null && h._distanceKm <= 5.0);
    } else if (state.geoScope === '10km') {
      filtered = filtered.filter((h) => h._distanceKm != null && h._distanceKm <= 10.0);
    }
  }

  const levelRank = { '醫學中心': 1, '區域醫院': 2, '地區醫院': 3, '衛生所': 4 };
  if (state.sortByDistance && state.userLocation) {
    filtered.sort((a, b) => {
      const da = a._distanceKm ?? Infinity;
      const db = b._distanceKm ?? Infinity;
      if (Math.abs(da - db) > 0.05) return da - db;
      return (levelRank[a.level] || 9) - (levelRank[b.level] || 9);
    });
  } else {
    filtered.sort((a, b) => {
      const lr = (levelRank[a.level] || 9) - (levelRank[b.level] || 9);
      if (lr !== 0) return lr;
      return (b.hasDirectRegUrl ? 1 : 0) - (a.hasDirectRegUrl ? 1 : 0) || a.name.localeCompare(b.name, 'zh-Hant');
    });
  }

  const hasActiveFilter =
    Boolean(state.selectedCounty) ||
    Boolean(state.selectedTown) ||
    state.ownership !== '全部' ||
    state.level !== '全部' ||
    state.department !== '全部' ||
    state.seniorFeatures.size > 0 ||
    Boolean(state.keyword) ||
    Boolean(state.sortByDistance);

  if (el.resetAllFiltersBtn) {
    el.resetAllFiltersBtn.disabled = !hasActiveFilter;
  }

  const areaLabel = state.selectedCounty
    ? (state.selectedTown ? `${state.selectedCounty} ${state.selectedTown}` : state.selectedCounty)
    : (state.sortByDistance && state.userLocation
      ? (state.geoScope === 'adjacent'
        ? `${state.userLocation.town}及周圍相鄰區域`
        : `${state.userLocation.town}周邊 ${state.geoScope === '5km' ? '5 公里內' : '10 公里內'}`)
      : '全台灣');
  const deptLabel = state.department !== '全部' ? `・科別【${state.department}】` : '';
  el.resultsCountText.textContent = `${areaLabel}${deptLabel}：共找到 ${filtered.length} 間符合院所`;
  if (el.mobileJumpCount) {
    el.mobileJumpCount.textContent = String(filtered.length);
  }
  if (el.mobileModeCount) {
    el.mobileModeCount.textContent = String(filtered.length);
  }

  renderHospitalCards(filtered);
}

function getLevelBadgeClass(level) {
  if (level === '醫學中心') return 'badge-level-center';
  if (level === '區域醫院') return 'badge-level-regional';
  if (level === '衛生所') return 'badge-level-hc';
  return 'badge-level-district';
}

let lastFilteredList = [];

function getOfficialLinkLabel(h) {
  if (h.urlType === 'direct_reg') return '🌐 前往官方網路掛號 ↗';
  if (h.urlType === 'official_home') return '🏛️ 前往醫院官網首頁 ↗';
  if (h.urlType === 'health_bureau') return '🏛️ 前往縣市衛生局官網 ↗';
  return '🏥 健保署官方院所頁 ↗';
}

function renderHospitalCards(list) {
  lastFilteredList = list;
  el.hospitalListContainer.innerHTML = '';

  if (list.length === 0) {
    el.emptyStateBox.hidden = false;
    el.paginationBar.hidden = true;
    return;
  }
  el.emptyStateBox.hidden = true;

  const slice = list.slice(0, state.displayLimit);

  slice.forEach((h) => {
    const card = document.createElement('article');
    card.className = 'hospital-card';

    const sortedDepts = [...h.departments];
    if (state.department !== '全部') {
      sortedDepts.sort((a, b) => (a === state.department ? -1 : b === state.department ? 1 : 0));
    }
    const previewDepts = sortedDepts.slice(0, 8);
    const remainCount = Math.max(sortedDepts.length - previewDepts.length, 0);

    const regBtnLabel = getOfficialLinkLabel(h);
    const isUnreachable = h.crawler?.linkStatus === 'unreachable';
    const statusPillHtml =
      h._distanceKm != null
        ? `<span class="distance-pill" title="與目前位置之估算距離">📍 ${formatDistanceLabel(h._distanceKm)}</span>`
        : isUnreachable
          ? '<span class="crawler-pill is-warn" title="最近一次每 6 小時自動巡檢發現院所網站連線異常，已暫改連健保署專頁，建議可先電話掛號">⚠️ 官網暫異常・建議電話掛號</span>'
          : '<span class="crawler-pill">✓ 巡檢正常</span>';

    card.innerHTML = `
      <div class="card-top-row">
        <div>
          <div class="card-badges">
            <span class="badge ${getLevelBadgeClass(h.level)}">${h.level}</span>
            <span class="badge ${h.ownership === '公立' ? 'badge-public' : 'badge-private'}">${h.level === '衛生所' ? '公立機關' : `${h.ownership}醫院`}</span>
            <span class="badge badge-county">${h.county}${h.town ? `・${h.town}` : ''}</span>
          </div>
          <h3 class="hospital-name">${h.name}</h3>
        </div>
        ${statusPillHtml}
      </div>

      <div class="hospital-meta">
        <span>📍 ${h.address}</span>
        <span>📞 <a href="tel:${String(h.registrationPhone || '').replace(/[^0-9]/g, '')}">${h.registrationPhone}</a></span>
      </div>

      ${h.seniorFeatures && h.seniorFeatures.length > 0 ? `
        <div class="senior-tags-row">
          ${h.seniorFeatures.slice(0, 5).map((f) => `<span class="senior-tag">★ ${f}</span>`).join('')}
        </div>
      ` : ''}

      <div class="dept-preview" aria-label="開設科別預覽">
        ${previewDepts
          .map((d) => `<span class="dept-chip${d === state.department ? ' is-matched' : ''}">${d}</span>`)
          .join('')}
        ${remainCount > 0 ? `<span class="dept-chip">+ 另有 ${remainCount} 科</span>` : ''}
      </div>

      <div class="card-actions">
        <button type="button" class="btn btn-outline view-detail-btn">📋 查看科系與資訊</button>
        <button type="button" class="btn btn-line btn-share-compact share-line-btn" title="透過 LINE 傳給家人協助掛號">💬 傳給家人</button>
        <a href="${h.registrationUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
          ${regBtnLabel}
        </a>
      </div>
    `;

    card.querySelector('.view-detail-btn').addEventListener('click', () => openHospitalModal(h));
    card.querySelector('.share-line-btn').addEventListener('click', () => shareViaLine(buildHospitalShareMessage(h)));
    el.hospitalListContainer.appendChild(card);
  });

  // 分頁載入按鈕
  if (list.length > state.displayLimit) {
    el.paginationBar.hidden = false;
    el.loadMoreBtn.textContent = `載入更多醫院（已顯示 ${slice.length} / ${list.length} 間）`;
  } else {
    el.paginationBar.hidden = true;
  }
}

/* ---------- 醫院詳情 Modal ---------- */
let currentModalHospital = null;

function openHospitalModal(h) {
  currentModalHospital = h;
  el.modalHospitalName.textContent = h.name;
  el.modalBadges.innerHTML = `
    <span class="badge ${getLevelBadgeClass(h.level)}">${h.level}</span>
    <span class="badge ${h.ownership === '公立' ? 'badge-public' : 'badge-private'}">${h.level === '衛生所' ? '公立機關' : `${h.ownership}醫院`}</span>
    <span class="badge badge-county">${h.county} ${h.town || ''}（${h.region}）</span>
  `;

  el.modalAddress.textContent = h.address;
  const cleanPhone = String(h.phone || '').replace(/[^0-9]/g, '');
  const cleanRegPhone = String(h.registrationPhone || '').replace(/[^0-9]/g, '');
  el.modalPhones.innerHTML =
    h.phone === h.registrationPhone
      ? `<a href="tel:${cleanPhone}">${h.phone}</a>`
      : `總機：<a href="tel:${cleanPhone}">${h.phone}</a> ／ 掛號專線：<a href="tel:${cleanRegPhone}">${h.registrationPhone}</a>`;

  el.modalTransit.textContent = h.transitNote;

  const features = h.seniorFeatures && h.seniorFeatures.length > 0 ? h.seniorFeatures : ['健保特約醫療服務'];
  el.modalSeniorFeatures.innerHTML = features.map((f) => `<span class="senior-tag">★ ${f}</span>`).join('');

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
        : `<strong>【${dept}】</strong>提供專科門診與檢查服務，建議前往掛號官網確認最新門診時刻表。`;
    });
    el.modalDepartments.appendChild(btn);
  });

  if (state.department !== '全部' && h.departments.includes(state.department)) {
    const activeBtn = el.modalDepartments.querySelector('.modal-dept-btn.is-active');
    if (activeBtn) activeBtn.click();
  }

  el.modalCrawlerInfo.innerHTML = `
    <strong>🔄 每 6 小時巡檢狀態：</strong>${h.crawler?.statusLabel || '衛福部健保署開放資料'}
    ${h.code ? `｜ 醫事機構代碼：${h.code}` : ''}
    ｜ 最新檢測：${state.meta?.lastUpdatedTaipei || '每 6 小時同步'}
    ${h.crawler?.originalRegUrl ? `<br /><small>原院所掛號網址（待院方伺服器恢復後下一次巡檢自動切回）：<a href="${h.crawler.originalRegUrl}" target="_blank" rel="noopener noreferrer">${h.crawler.originalRegUrl}</a></small>` : ''}
  `;

  el.modalMapLink.href = state.userLocation
    ? `https://www.google.com/maps/dir/?api=1&origin=${state.userLocation.lat},${state.userLocation.lng}&destination=${encodeURIComponent(`${h.name} ${h.address}`)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} ${h.address}`)}`;
  el.modalWebsiteLink.href = h.websiteUrl || h.nhiDetailUrl;
  el.modalRegLink.href = h.registrationUrl || h.websiteUrl || h.nhiDetailUrl;
  el.modalRegLink.textContent = getOfficialLinkLabel(h);

  el.hospitalModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

/* ---------- 爬蟲紀錄 Modal（點擊時才按需載入 scrape-log.json） ---------- */
function renderCrawlerLogRows() {
  el.crawlerLogTableBody.innerHTML = '';
  if (!state.scrapeLogs || state.scrapeLogs.length === 0) {
    el.crawlerLogTableBody.innerHTML = '<tr><td colspan="5">尚無執行紀錄</td></tr>';
    return;
  }
  state.scrapeLogs.slice(0, 10).forEach((log) => {
    const tr = document.createElement('tr');
    const triggerMap = {
      schedule: '排程（每 6 小時）',
      workflow_dispatch: '雲端定時排程',
      'local-nhia-sync': '健保署同步',
      local: '初始化同步'
    };
    const lc = log.levelCounts;
    const dist = lc
      ? `醫中 ${lc['醫學中心']} / 區域 ${lc['區域醫院']} / 地區 ${lc['地區醫院']}${lc['衛生所'] ? ` / 衛生所 ${lc['衛生所']}` : ''}`
      : `${log.onlineCount} 間`;
    const healthNote = log.linkHealth
      ? `<br /><small>連結巡檢：${log.linkHealth.healthyCount + log.linkHealth.protectedCount}/${log.linkHealth.totalUniqueChecked} 可用（自動修復 ${log.linkHealth.autoHealedCount} 筆）</small>`
      : '';
    tr.innerHTML = `
      <td>${log.runAtTaipei}</td>
      <td>${log.totalHospitals} 間</td>
      <td>${dist}${healthNote}</td>
      <td>${(log.durationMs / 1000).toFixed(2)} 秒</td>
      <td>${triggerMap[log.trigger] || log.trigger}</td>
    `;
    el.crawlerLogTableBody.appendChild(tr);
  });
}

function openCrawlerModal() {
  const m = state.meta || {};
  const lh = m.linkHealth;
  el.crawlerStatsGrid.innerHTML = `
    <div class="stat-box">
      <span>全台營業中院所</span>
      <strong>${m.totalHospitals || state.hospitals.length} 間</strong>
    </div>
    <div class="stat-box">
      <span>官網與掛號連結巡檢</span>
      <strong>${lh ? `正常 ${lh.healthyCount + lh.protectedCount} / ${lh.totalUniqueChecked}` : '每 6 小時自動檢測'}</strong>
    </div>
    <div class="stat-box">
      <span>異常偵測與自動保護</span>
      <strong>${lh ? `${lh.autoHealedCount} 間已保護` : '—'}</strong>
    </div>
    <div class="stat-box">
      <span>最新同步時間</span>
      <strong>${m.lastUpdatedTaipei || '—'}</strong>
    </div>
  `;

  // 若有偵測到暫時無法連線的院所，清楚列出並說明系統已啟動自動降級保護
  const existingHealedBox = document.getElementById('crawlerHealedListBox');
  if (existingHealedBox) existingHealedBox.remove();
  if (lh?.unreachableSamples && lh.unreachableSamples.length > 0) {
    const box = document.createElement('div');
    box.id = 'crawlerHealedListBox';
    box.className = 'healed-list-box';
    box.innerHTML = `
      <h4>⚠️ 本次巡檢偵測到連線異常並已自動保護的醫院</h4>
      <ul>
        ${lh.unreachableSamples.map((s) => `<li><strong>${s.name}</strong>（${s.reason}）→ ${s.action}</li>`).join('')}
      </ul>
    `;
    el.crawlerStatsGrid.insertAdjacentElement('afterend', box);
  }

  el.crawlerModal.hidden = false;
  document.body.style.overflow = 'hidden';

  if (scrapeLogsLoaded) {
    renderCrawlerLogRows();
  } else {
    el.crawlerLogTableBody.innerHTML = '<tr><td colspan="5">正在載入最近執行紀錄…</td></tr>';
    ensureScrapeLogsLoaded().then(renderCrawlerLogRows);
  }
}

function openStatusInfoModal(kind = 'nhia') {
  if (!el.statusInfoModal || !el.statusInfoBody) return;
  const m = state.meta || {};
  const total = m.totalHospitals || state.hospitals.length;
  const counties = m.countiesCovered || 22;
  const towns = m.townsCovered || 364;
  const lc = m.levelCounts || {};
  const centers = lc['醫學中心'] ?? state.hospitals.filter((h) => h.level === '醫學中心').length;
  const regionals = lc['區域醫院'] ?? state.hospitals.filter((h) => h.level === '區域醫院').length;
  const districts = lc['地區醫院'] ?? state.hospitals.filter((h) => h.level === '地區醫院').length;
  const healthCenters = lc['衛生所'] ?? state.hospitals.filter((h) => h.level === '衛生所').length;
  const updatedText = m.lastUpdatedTaipei || '已同步';
  const lh = m.linkHealth;

  if (kind === 'health') {
    const checked = lh?.totalUniqueChecked ?? '—';
    const available = lh ? lh.healthyCount + lh.protectedCount : '—';
    const autoHealed = lh?.autoHealedCount ?? 0;
    const deadLinks = lh?.brokenCount ?? 0;

    el.statusInfoBadge.textContent = '官方掛號連結品質巡檢';
    el.statusInfoTitle.textContent = '🛡️ 最近自動巡檢報告';
    el.statusInfoBody.innerHTML = `
      <div class="status-info-banner is-ok">
        <strong>🛡️ 最近巡檢：${deadLinks} 個 404 死連・零 Google 搜尋連結</strong><br />
        最新同步時間：<strong>${updatedText}</strong>（透過雲端排程每 6 小時：每日 00:00、06:00、12:00、18:00 自動巡檢）
      </div>
      <div class="status-info-grid">
        <div class="status-info-card">
          <strong>${checked} 個</strong>
          <span>實測官方網址總數</span>
        </div>
        <div class="status-info-card">
          <strong>${available} 個</strong>
          <span>連線可用官網與掛號頁</span>
        </div>
        <div class="status-info-card">
          <strong>${autoHealed} 間</strong>
          <span>異常網址自動防護降級</span>
        </div>
        <div class="status-info-card">
          <strong>${deadLinks} 個</strong>
          <span>404 死連數</span>
        </div>
      </div>
      <p class="status-info-note">
        系統每次排程均會逐一檢測全台醫療院所的官方網路掛號連結；若院所網站臨時維護、改版或逾時，將自動啟動三層防護（網路掛號頁 → 醫院官網首頁 → 健保署官方院所專頁），確保長輩與家屬點開不會遇到 404 錯誤頁面。
      </p>
    `;
  } else {
    el.statusInfoBadge.textContent = '衛福部健保署開放資料';
    el.statusInfoTitle.textContent = '📋 健保署即時名冊資訊';
    el.statusInfoBody.innerHTML = `
      <div class="status-info-banner">
        完整同步<strong>衛福部健保署特約醫事機構開放資料</strong>，涵蓋全台灣 <strong>${counties} 縣市 ${towns} 行政區</strong>、共 <strong>${total} 間</strong>營業中醫院與在地公立衛生所。<br />
        最新更新時間：<strong>${updatedText}</strong>
      </div>
      <div class="status-info-grid">
        <div class="status-info-card">
          <strong>${centers} 間</strong>
          <span>醫學中心（100% 直連官方掛號）</span>
        </div>
        <div class="status-info-card">
          <strong>${regionals} 間</strong>
          <span>區域醫院（含聯合醫院各院區）</span>
        </div>
        <div class="status-info-card">
          <strong>${districts} 間</strong>
          <span>地區醫院</span>
        </div>
        <div class="status-info-card">
          <strong>${healthCenters} 間</strong>
          <span>在地公立衛生所</span>
        </div>
      </div>
      <p class="status-info-note">
        資料來源：衛福部健保署開放資料集（醫學中心 <code>D21001-003</code>、區域醫院 <code>D21002-005</code>、地區醫院 <code>D21003-003</code>、公立衛生所 <code>D2100G-001</code>），並每日定時 4 次自動同步更新。
      </p>
    `;
  }

  el.statusInfoModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.hidden = true;
  document.body.style.overflow = '';
}

/* ---------- 專屬類別統計與清單頁（從首頁數據卡點擊進入） ---------- */
const STATS_CATEGORY_COPY = {
  '全部': {
    title: '全台灣醫療院所總覽與統計清單',
    desc: '完整統整衛福部健保署全台灣營業中醫學中心、區域醫院、地區醫院與在地公立衛生所之分布與名冊。'
  },
  '醫學中心': {
    title: '全台灣「醫學中心」統計與完整清單',
    desc: '專精急重症、罕見疾病、高階檢驗與大型手術，全台灣共 29 間評鑑合格醫學中心。'
  },
  '區域醫院': {
    title: '全台灣「區域醫院」統計與完整清單',
    desc: '專科與影像檢查設備齊全，常設有高齡整合門診與失智共照中心，適合長輩進階檢查與跨科整合照護。'
  },
  '地區醫院': {
    title: '全台灣「地區醫院」統計與完整清單',
    desc: '離家近、部分負擔省、候診時間短，是長輩日常慢性病回診、復健物理治療與初診最便利的好鄰居。'
  },
  '衛生所': {
    title: '全台灣「在地公立衛生所」統計與完整清單',
    desc: '深入全台 22 縣市各鄉鎮市區，提供長輩在地慢性病處方箋、公費疫苗接種、成人健檢與長照轉介服務。'
  }
};

let lastStatsFiltered = [];

function openStatsPage(category = '全部') {
  state.statsCategory = category;
  state.statsRegion = '全部';
  state.statsCounty = '全部';
  state.statsOwnership = '全部';
  state.statsKeyword = '';
  state.statsDisplayLimit = 30;

  if (el.statsSearchInput) el.statsSearchInput.value = '';
  if (el.statsOwnershipFilter) {
    el.statsOwnershipFilter.querySelectorAll('.seg-btn').forEach((b) => {
      const active = b.dataset.value === '全部';
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  renderStatsPage();
  switchTab('stats');
}

function renderStatsPage() {
  const cat = state.statsCategory;
  const copy = STATS_CATEGORY_COPY[cat] || STATS_CATEGORY_COPY['全部'];
  el.statsPageTitle.textContent = copy.title;
  el.statsPageDesc.textContent = copy.desc;

  // 切換類別按鈕高亮
  el.statsCategoryTabs.querySelectorAll('.stats-cat-btn').forEach((btn) => {
    const active = btn.dataset.statsTab === cat;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  // 依類別取出該類別全部院所
  const catList = cat === '全部'
    ? state.hospitals
    : state.hospitals.filter((h) => h.level === cat);

  const total = catList.length;
  const publicCount = catList.filter((h) => h.ownership === '公立').length;
  const privateCount = catList.filter((h) => h.ownership === '私立').length;
  const publicPct = total > 0 ? Math.round((publicCount / total) * 100) : 0;
  const privatePct = total > 0 ? Math.round((privateCount / total) * 100) : 0;
  const countySet = new Set(catList.map((h) => h.county));
  const townSet = new Set(catList.map((h) => `${h.county}-${h.town}`));

  // 4 張核心 KPI 統計卡
  el.statsKpiGrid.innerHTML = `
    <div class="kpi-card">
      <span>${cat === '全部' ? '全台收錄總數' : `${cat}總家數`}</span>
      <strong>${total} 間</strong>
      <small>資料來源：衛福部健保署開放資料</small>
    </div>
    <div class="kpi-card">
      <span>公立院所數</span>
      <strong>${publicCount} 間</strong>
      <small>佔此類別 ${publicPct}%</small>
    </div>
    <div class="kpi-card">
      <span>私立院所數</span>
      <strong>${privateCount} 間</strong>
      <small>佔此類別 ${privatePct}%</small>
    </div>
    <div class="kpi-card">
      <span>地理涵蓋範圍</span>
      <strong>${countySet.size} 縣市</strong>
      <small>遍布 ${townSet.size} 個鄉鎮市區</small>
    </div>
  `;

  // 五大分區統計長條圖（依真實占比呈現條狀長度與百分比）
  const regionOrder = ['北區', '中區', '南區', '東區', '離島'];
  const regionCounts = {};
  regionOrder.forEach((r) => { regionCounts[r] = 0; });
  catList.forEach((h) => {
    regionCounts[h.region] = (regionCounts[h.region] || 0) + 1;
  });

  el.statsClearRegionBtn.hidden = state.statsRegion === '全部';
  el.statsRegionBars.innerHTML = '';
  regionOrder.forEach((reg) => {
    const cnt = regionCounts[reg] || 0;
    const pctNum = total > 0 ? (cnt / total) * 100 : 0;
    const pct = pctNum.toFixed(1);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `bar-row-btn${state.statsRegion === reg ? ' is-active' : ''}`;
    btn.innerHTML = `
      <span class="bar-label">${reg}</span>
      <span class="bar-track"><span class="bar-fill${cnt > 0 ? ' has-val' : ''}" style="width:${pctNum.toFixed(2)}%"></span></span>
      <span class="bar-val">${cnt} 間 (${pct}%)</span>
    `;
    btn.addEventListener('click', () => {
      state.statsRegion = state.statsRegion === reg ? '全部' : reg;
      state.statsCounty = '全部';
      state.statsDisplayLimit = 30;
      renderStatsPage();
    });
    el.statsRegionBars.appendChild(btn);
  });

  // 各縣市排行長條圖（依家數由高到低，依真實占比呈現條狀長度與百分比）
  const countyCounts = {};
  catList.forEach((h) => {
    countyCounts[h.county] = (countyCounts[h.county] || 0) + 1;
  });
  const sortedCounties = Object.entries(countyCounts).sort((a, b) => b[1] - a[1]);

  el.statsClearCountyBtn.hidden = state.statsCounty === '全部';
  el.statsCountyBars.innerHTML = '';
  sortedCounties.forEach(([county, cnt]) => {
    const pctNum = total > 0 ? (cnt / total) * 100 : 0;
    const pct = pctNum.toFixed(1);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `bar-row-btn${state.statsCounty === county ? ' is-active' : ''}`;
    btn.innerHTML = `
      <span class="bar-label">${county}</span>
      <span class="bar-track"><span class="bar-fill${cnt > 0 ? ' has-val' : ''}" style="width:${pctNum.toFixed(2)}%"></span></span>
      <span class="bar-val">${cnt} 間 (${pct}%)</span>
    `;
    btn.addEventListener('click', () => {
      state.statsCounty = state.statsCounty === county ? '全部' : county;
      state.statsRegion = '全部';
      state.statsDisplayLimit = 30;
      renderStatsPage();
    });
    el.statsCountyBars.appendChild(btn);
  });

  // 縣市下拉選單同步
  el.statsCountySelect.innerHTML = '<option value="全部">全部縣市</option>';
  sortedCounties.forEach(([county, cnt]) => {
    const opt = document.createElement('option');
    opt.value = county;
    opt.textContent = `${county} (${cnt}間)`;
    el.statsCountySelect.appendChild(opt);
  });
  el.statsCountySelect.value = state.statsCounty;

  // 篩選下方清單表格
  const filtered = catList.filter((h) => {
    if (state.statsRegion !== '全部' && h.region !== state.statsRegion) return false;
    if (state.statsCounty !== '全部' && h.county !== state.statsCounty) return false;
    if (state.statsOwnership !== '全部' && h.ownership !== state.statsOwnership) return false;
    if (state.statsKeyword && !matchesHospitalKeyword(h, state.statsKeyword)) return false;
    return true;
  });

  lastStatsFiltered = filtered;
  renderStatsTable(filtered);
}

function renderStatsTable(list) {
  const scopeLabel = [
    state.statsRegion !== '全部' ? state.statsRegion : '',
    state.statsCounty !== '全部' ? state.statsCounty : '',
    state.statsOwnership !== '全部' ? state.statsOwnership : ''
  ].filter(Boolean).join('・');

  el.statsListCount.textContent = scopeLabel
    ? `目前篩選（${scopeLabel}）：共 ${list.length} 間`
    : `共 ${list.length} 間符合院所`;

  el.statsTableBody.innerHTML = '';
  if (list.length === 0) {
    el.statsTableBody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:28px;">目前篩選條件下沒有符合的院所</td></tr>';
    el.statsPaginationBar.hidden = true;
    return;
  }

  const slice = list.slice(0, state.statsDisplayLimit);
  slice.forEach((h, idx) => {
    const tr = document.createElement('tr');
    const cleanPhone = String(h.registrationPhone || '').replace(/[^0-9]/g, '');
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>
        <div class="stats-hosp-title">${h.name}</div>
        <div class="stats-hosp-addr">${h.address}</div>
      </td>
      <td><strong>${h.county}</strong><br /><small>${h.town || ''}</small></td>
      <td>
        <span class="badge ${getLevelBadgeClass(h.level)}">${h.level}</span>
        <span class="badge ${h.ownership === '公立' ? 'badge-public' : 'badge-private'}">${h.level === '衛生所' ? '公立機關' : `${h.ownership}醫院`}</span>
      </td>
      <td><a href="tel:${cleanPhone}">${h.registrationPhone}</a></td>
      <td>
        <div class="stats-row-actions">
          <button type="button" class="btn btn-outline btn-sm stats-detail-btn">科系詳情</button>
          <a href="${h.registrationUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">${h.urlType === 'direct_reg' ? '官方掛號 ↗' : h.urlType === 'nhi_official' ? '健保官方頁 ↗' : '官方網站 ↗'}</a>
        </div>
      </td>
    `;
    tr.querySelector('.stats-detail-btn').addEventListener('click', () => openHospitalModal(h));
    el.statsTableBody.appendChild(tr);
  });

  if (list.length > state.statsDisplayLimit) {
    el.statsPaginationBar.hidden = false;
    el.statsLoadMoreBtn.textContent = `載入更多清單（已顯示 ${slice.length} / ${list.length} 間）`;
  } else {
    el.statsPaginationBar.hidden = true;
  }
}

/* ---------- 綁定互動事件 ---------- */
function bindEvents() {
  // 主分頁切換按鈕
  document.querySelectorAll('.primary-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // 首頁入口卡片與 Logo 點擊切換分頁
  document.querySelectorAll('[data-tab-trigger]').forEach((node) => {
    node.addEventListener('click', (e) => {
      e.preventDefault();
      switchTab(node.dataset.tabTrigger);
    });
  });

  // 首頁 5 張統計數據卡 → 跳轉專屬類別統計與清單頁
  document.querySelectorAll('[data-stats-category]').forEach((card) => {
    card.addEventListener('click', () => openStatsPage(card.dataset.statsCategory));
  });

  // 類別統計頁互動事件
  if (el.statsBackHomeBtn) {
    el.statsBackHomeBtn.addEventListener('click', () => switchTab('home'));
  }

  if (el.statsGoMapBtn) {
    el.statsGoMapBtn.addEventListener('click', () => {
      state.level = state.statsCategory;
      state.selectedCounty = state.statsCounty !== '全部' ? state.statsCounty : null;
      state.selectedTown = null;
      state.displayLimit = PAGE_SIZE;
      el.levelFilter.querySelectorAll('.seg-btn').forEach((b) => {
        const active = b.dataset.value === state.level;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (isMobileExplorerViewport()) {
        setMobileExplorerMode('list');
      }
      updateExplorerView();
      switchTab('explorer');
    });
  }

  if (el.statsCategoryTabs) {
    el.statsCategoryTabs.querySelectorAll('.stats-cat-btn').forEach((btn) => {
      btn.addEventListener('click', () => openStatsPage(btn.dataset.statsTab));
    });
  }

  if (el.statsClearRegionBtn) {
    el.statsClearRegionBtn.addEventListener('click', () => {
      state.statsRegion = '全部';
      state.statsDisplayLimit = 30;
      renderStatsPage();
    });
  }

  if (el.statsClearCountyBtn) {
    el.statsClearCountyBtn.addEventListener('click', () => {
      state.statsCounty = '全部';
      state.statsDisplayLimit = 30;
      renderStatsPage();
    });
  }

  if (el.statsCountySelect) {
    el.statsCountySelect.addEventListener('change', (e) => {
      state.statsCounty = e.target.value;
      state.statsRegion = '全部';
      state.statsDisplayLimit = 30;
      renderStatsPage();
    });
  }

  if (el.statsOwnershipFilter) {
    el.statsOwnershipFilter.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.statsOwnership = btn.dataset.value;
        state.statsDisplayLimit = 30;
        el.statsOwnershipFilter.querySelectorAll('.seg-btn').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        renderStatsPage();
      });
    });
  }

  if (el.statsSearchInput) {
    el.statsSearchInput.addEventListener('input', (e) => {
      state.statsKeyword = e.target.value.trim();
      state.statsDisplayLimit = 30;
      renderStatsPage();
    });
  }

  if (el.statsLoadMoreBtn) {
    el.statsLoadMoreBtn.addEventListener('click', () => {
      state.statsDisplayLimit += 30;
      renderStatsTable(lastStatsFiltered);
    });
  }

  if (el.statsShowAllBtn) {
    el.statsShowAllBtn.addEventListener('click', () => {
      state.statsDisplayLimit = lastStatsFiltered.length;
      renderStatsTable(lastStatsFiltered);
    });
  }

  // URL Hash 切換同步
  window.addEventListener('hashchange', () => {
    const hash = window.location.hash.replace('#', '');
    if (['home', 'triage', 'explorer', 'guide'].includes(hash)) {
      switchTab(hash, { updateHash: false });
    }
  });

  // AI 症狀評估事件
  el.evaluateBtn.addEventListener('click', runTriageEvaluation);
  el.clearTriageBtn.addEventListener('click', clearAllTriageState);
  el.quickClearTagsBtn.addEventListener('click', clearAllTriageState);

  el.applyDeptToMapBtn.addEventListener('click', () => {
    if (state.lastEvaluation?.primaryDept) {
      applyDepartmentFilterAndGoMap(state.lastEvaluation.primaryDept);
    }
  });

  if (el.applyDeptNearMeBtn) {
    el.applyDeptNearMeBtn.addEventListener('click', () => {
      const dept = state.lastEvaluation?.primaryDept || null;
      requestLocationAndRecommend({ deptOverride: dept, switchToExplorer: true });
    });
  }

  if (el.shareTriageLineBtn) {
    el.shareTriageLineBtn.addEventListener('click', () => {
      if (!state.lastEvaluation) return;
      shareViaLine(buildTriageShareMessage(state.lastEvaluation));
    });
  }

  if (el.copyTriageBtn) {
    el.copyTriageBtn.addEventListener('click', () => {
      if (!state.lastEvaluation) return;
      copyShareText(buildTriageShareMessage(state.lastEvaluation), '✓ 已複製 AI 評估建議，可直接貼到 LINE 傳給家人！');
    });
  }

  if (el.homeOpenCrawlerBtn) {
    el.homeOpenCrawlerBtn.addEventListener('click', openCrawlerModal);
  }

  if (el.mobileJumpListBtn) {
    el.mobileJumpListBtn.addEventListener('click', () => {
      setMobileExplorerMode('list', { scrollToListFirst: true });
    });
  }

  if (el.backToMapFromListBtn) {
    el.backToMapFromListBtn.addEventListener('click', () => {
      setMobileExplorerMode('map', { scrollToMap: true });
    });
  }

  // 手機版雙模式切換（地圖選區｜醫院清單）
  [el.mobileModeMapBtn, el.mobileModeListBtn].forEach((btn) => {
    if (!btn) return;
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mobileMode;
      setMobileExplorerMode(mode, mode === 'list' ? { scrollToListFirst: true } : { scrollToMap: true });
    });
  });

  // 手機版快速縣市／行政區下拉選單
  if (el.mobileCountySelect) {
    el.mobileCountySelect.addEventListener('change', (e) => {
      const val = e.target.value;
      state.selectedCounty = val || null;
      state.selectedTown = null;
      state.isSubZoom = false;
      state.displayLimit = PAGE_SIZE;
      updateExplorerView();
    });
  }

  if (el.mobileTownSelect) {
    el.mobileTownSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      state.selectedTown = val || null;
      state.displayLimit = PAGE_SIZE;
      updateExplorerView();
      if (val && isMobileExplorerViewport()) {
        setMobileExplorerMode('list', { scrollToListFirst: true });
      }
    });
  }

  // 手機版進階篩選收合切換
  if (el.toggleMobileFiltersBtn && el.filterCard) {
    el.toggleMobileFiltersBtn.addEventListener('click', () => {
      state.mobileFiltersOpen = !state.mobileFiltersOpen;
      el.filterCard.classList.toggle('is-filters-open', state.mobileFiltersOpen);
      el.toggleMobileFiltersBtn.setAttribute('aria-expanded', state.mobileFiltersOpen ? 'true' : 'false');
      el.toggleMobileFiltersBtn.innerHTML = state.mobileFiltersOpen
        ? `🎛️ 收合篩選<span id="mobileActiveFilterBadge" class="filter-count-dot" hidden>0</span> ▴`
        : `🎛️ 進階篩選<span id="mobileActiveFilterBadge" class="filter-count-dot" hidden>0</span> ▾`;
      el.mobileActiveFilterBadge = document.getElementById('mobileActiveFilterBadge');
      updateMobileFilterBadge();
    });
  }

  if (el.homeLocateBtn) {
    el.homeLocateBtn.addEventListener('click', () => {
      requestLocationAndRecommend({ switchToExplorer: true });
    });
  }

  if (el.locateNearestBtn) {
    el.locateNearestBtn.addEventListener('click', () => {
      requestLocationAndRecommend({ switchToExplorer: false });
    });
  }

  if (el.clearGeoBtn) {
    el.clearGeoBtn.addEventListener('click', () => {
      state.sortByDistance = false;
      state.userLocation = null;
      updateGeoBannerUI('idle');
      updateExplorerView();
    });
  }

  if (el.geoScopePills) {
    el.geoScopePills.querySelectorAll('.geo-scope-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.geoScope = btn.dataset.geoScope;
        state.displayLimit = PAGE_SIZE;
        updateGeoBannerUI('active');
        updateExplorerView();
        scrollToHospitalListTop();
      });
    });
  }

  el.speakResultBtn.addEventListener('click', () => {
    if (!state.lastEvaluation) return;
    const r = state.lastEvaluation;
    const msg = `AI 症狀評估建議您優先掛號 ${r.primaryDept}。${r.reasoning}。${r.info.levelAdvice}`;
    speakText(msg);
  });

  // 地圖右上角逐層返回：第二層 → 返回縣市全區；第一層 → 返回全台灣地圖
  el.backToTaiwanBtn.addEventListener('click', () => {
    if (state.isSubZoom) {
      state.isSubZoom = false;
    } else {
      state.selectedCounty = null;
      state.selectedTown = null;
    }
    state.displayLimit = PAGE_SIZE;
    updateExplorerView();
  });

  // 切換第二層都會核心區放大（新北市五股～中永和、臺中市中心、高雄市區）
  if (el.toggleSubZoomBtn) {
    el.toggleSubZoomBtn.addEventListener('click', () => {
      state.isSubZoom = true;
      updateExplorerView();
      scrollResultsListToTop();
    });
  }

  // 公私立篩選
  el.ownershipFilter.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ownership = btn.dataset.value;
      state.displayLimit = PAGE_SIZE;
      el.ownershipFilter.querySelectorAll('.seg-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      updateExplorerView();
    });
  });

  // 醫院層級篩選
  el.levelFilter.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.level = btn.dataset.value;
      state.displayLimit = PAGE_SIZE;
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
    state.displayLimit = PAGE_SIZE;
    el.aiAppliedBadge.hidden = true;
    updateExplorerView();
  });

  // 關鍵字搜尋
  el.searchKeywordInput.addEventListener('input', (e) => {
    state.keyword = e.target.value.trim();
    state.displayLimit = PAGE_SIZE;
    updateExplorerView();
  });

  // 分頁載入更多
  el.loadMoreBtn.addEventListener('click', () => {
    state.displayLimit += PAGE_SIZE;
    renderHospitalCards(lastFilteredList);
  });

  el.showAllBtn.addEventListener('click', () => {
    state.displayLimit = lastFilteredList.length;
    renderHospitalCards(lastFilteredList);
  });

  // 重設全部篩選（含取消定位排序）
  const resetAll = () => {
    state.selectedCounty = null;
    state.selectedTown = null;
    state.isSubZoom = false;
    state.ownership = '全部';
    state.level = '全部';
    state.department = '全部';
    state.departmentFromAI = false;
    state.seniorFeatures.clear();
    state.keyword = '';
    state.sortByDistance = false;
    state.userLocation = null;
    state.displayLimit = PAGE_SIZE;

    updateGeoBannerUI('idle');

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

  // Modal 朗讀、LINE 分享、複製與開關
  el.modalSpeakBtn.addEventListener('click', () => {
    if (!currentModalHospital) return;
    const h = currentModalHospital;
    speakText(
      `${h.name}，位於${h.address}，屬於${h.ownership}${h.level}。掛號專線為${h.registrationPhone}。${h.transitNote}`
    );
  });

  if (el.modalShareLineBtn) {
    el.modalShareLineBtn.addEventListener('click', () => {
      if (!currentModalHospital) return;
      shareViaLine(buildHospitalShareMessage(currentModalHospital));
    });
  }

  if (el.modalCopyInfoBtn) {
    el.modalCopyInfoBtn.addEventListener('click', () => {
      if (!currentModalHospital) return;
      copyShareText(buildHospitalShareMessage(currentModalHospital));
    });
  }

  if (el.openNhiaInfoBtn) {
    el.openNhiaInfoBtn.addEventListener('click', () => openStatusInfoModal('nhia'));
  }
  if (el.openHealthInfoBtn) {
    el.openHealthInfoBtn.addEventListener('click', () => openStatusInfoModal('health'));
  }
  if (el.statusInfoOpenCrawlerBtn) {
    el.statusInfoOpenCrawlerBtn.addEventListener('click', () => {
      closeModal('statusInfoModal');
      openCrawlerModal();
    });
  }

  el.openCrawlerModalBtn.addEventListener('click', openCrawlerModal);
  if (el.footerCrawlerBtn) {
    el.footerCrawlerBtn.addEventListener('click', openCrawlerModal);
  }

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  [el.hospitalModal, el.crawlerModal, el.statusInfoModal].forEach((backdrop) => {
    if (!backdrop) return;
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal('hospitalModal');
      closeModal('crawlerModal');
      closeModal('statusInfoModal');
    }
  });

  // 右下角回到最上方小圓圈按鈕（整個頁面或右側院所清單往下滑動時浮現）
  const resultsPanelEl = document.querySelector('.results-panel');
  const updateBackToTopVisibility = () => {
    if (!el.backToTopBtn) return;
    const pageScrolled = window.scrollY > 120;
    const panelScrolled = Boolean(resultsPanelEl && resultsPanelEl.scrollTop > 120);
    el.backToTopBtn.classList.toggle('is-visible', pageScrolled || panelScrolled);
  };

  window.addEventListener('scroll', updateBackToTopVisibility, { passive: true });
  if (resultsPanelEl) {
    resultsPanelEl.addEventListener('scroll', updateBackToTopVisibility, { passive: true });
  }
  updateBackToTopVisibility();

  if (el.backToTopBtn) {
    el.backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (resultsPanelEl) resultsPanelEl.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
}

/* ---------- 開場歡迎畫面：就醫一路通 + 0%~100% 進度條 → 跑完直接跳到首頁 ---------- */
function runWelcomeSplashAnimation() {
  const splash = el.splashScreen;
  if (!splash) {
    document.body.classList.remove('splash-active');
    return;
  }

  let cancelled = false;
  let rafId = null;
  const timers = [];

  const finishSplash = () => {
    if (cancelled) return;
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
    timers.forEach((t) => clearTimeout(t));
    splash.classList.add('phase-exit');
    splash.style.display = 'none';
    document.body.classList.remove('splash-active');
  };

  if (el.skipSplashBtn) {
    el.skipSplashBtn.addEventListener('click', finishSplash);
  }

  // 下方進度條從 0% 跑到 100%，完成後直接切換顯示首頁（0.75 秒輕快節奏）
  const loadDuration = 750;
  const startTime = performance.now();

  const tick = (now) => {
    if (cancelled) return;
    const raw = Math.min((now - startTime) / loadDuration, 1);
    const eased = 1 - Math.pow(1 - raw, 2.2);
    const pct = Math.round(eased * 100);

    if (el.splashBarFill) el.splashBarFill.style.width = `${pct}%`;
    if (el.splashPercent) el.splashPercent.textContent = `${pct}%`;
    if (el.splashProgressBar) el.splashProgressBar.setAttribute('aria-valuenow', String(pct));

    if (raw < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      const doneTimer = setTimeout(finishSplash, 60);
      timers.push(doneTimer);
    }
  };

  rafId = requestAnimationFrame(tick);
}

function init() {
  // 關閉瀏覽器自動記憶捲動位置，確保每次重新整理都回到首頁最上方
  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }

  setupAccessibilityControls();
  renderSymptomCategoryTabs();
  renderSymptomChips();
  setupVoiceInput();
  bindEvents();

  // 重新整理頁面一律回到「首頁」最上方
  switchTab('home', {
    updateHash: true,
    scrollToTop: false
  });
  window.scrollTo(0, 0);

  runWelcomeSplashAnimation();
  loadData();
}

init();
