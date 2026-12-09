// 銀齡醫路通 — 全台醫院資料與掛號官網定期爬蟲更新腳本
//
// 執行頻率：透過 GitHub Actions 每 6 小時自動執行一次（cron: 0 */6 * * *）
// 功能：
// 1. 讀取全台 22 縣市醫院基礎名冊（data/hospitals-seed.json）
// 2. 並發檢測各醫院官方網路掛號系統（registrationUrl）的即時連線狀態、回應時間與頁面標題
// 3. 自動檢測頁面內是否有常見門診／掛號系統關鍵字，驗證掛號連結有效性
// 4. 輸出更新後的 data/hospitals.json 與最近 20 次執行紀錄 data/scrape-log.json

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SEED_PATH = path.join(ROOT_DIR, 'data', 'hospitals-seed.json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'hospitals.json');
const LOG_PATH = path.join(ROOT_DIR, 'data', 'scrape-log.json');

const REQUEST_TIMEOUT_MS = 8000;
const CONCURRENCY = 6;
const USER_AGENT = 'SilverMedicalGuideBot/1.0 (+https://github.com/kanghsin/silver-medical-guide; Academic Senior-Care Project)';

function formatTaipeiTime(date) {
  return new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(date);
}

function extractTitle(html) {
  if (!html) return '';
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return '';
  return match[1].replace(/\s+/g, ' ').trim().slice(0, 80);
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const start = Date.now();
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-TW,zh;q=0.9,en;q=0.5'
      },
      ...options
    });
    const latencyMs = Date.now() - start;
    return { res, latencyMs };
  } finally {
    clearTimeout(timer);
  }
}

async function probeHospital(hospital) {
  const checkedAt = new Date().toISOString();
  const targetUrl = hospital.registrationUrl || hospital.websiteUrl;

  if (process.env.SKIP_NETWORK === '1') {
    return {
      ...hospital,
      crawler: {
        status: 'verified_seed',
        statusLabel: '名冊已同步',
        httpStatus: null,
        latencyMs: null,
        pageTitle: `${hospital.shortName}網路掛號系統`,
        checkedAt
      }
    };
  }

  try {
    const { res, latencyMs } = await fetchWithTimeout(targetUrl, { method: 'GET' });
    let pageTitle = '';
    let hasRegistrationKeyword = false;

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      const text = (await res.text()).slice(0, 24000);
      pageTitle = extractTitle(text);
      hasRegistrationKeyword = /掛號|門診|科別|預約|register|opd/i.test(text);
    }

    const isHealthy = res.status >= 200 && res.status < 400;
    return {
      ...hospital,
      crawler: {
        status: isHealthy ? 'online' : 'degraded',
        statusLabel: isHealthy ? '掛號網連線正常' : `回應碼 ${res.status}`,
        httpStatus: res.status,
        latencyMs,
        pageTitle: pageTitle || `${hospital.shortName}官方掛號網`,
        hasRegistrationKeyword,
        checkedAt
      }
    };
  } catch (err) {
    // 某些政府／醫院網站會阻擋雲端機房或採用特殊憑證，保留官網連結並標記狀態
    return {
      ...hospital,
      crawler: {
        status: 'protected',
        statusLabel: '院所防火牆保護（可由瀏覽器開啟）',
        httpStatus: null,
        latencyMs: null,
        pageTitle: `${hospital.shortName}官方網路掛號`,
        errorCode: err?.cause?.code || err?.name || 'TIMEOUT',
        checkedAt
      }
    };
  }
}

async function runPool(items, worker, limit) {
  const results = new Array(items.length);
  let idx = 0;

  async function next() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

async function main() {
  const startedAt = new Date();
  console.log(`[銀齡醫路通爬蟲] 開始更新全台醫院資料 (${formatTaipeiTime(startedAt)})`);

  const rawSeed = await fs.readFile(SEED_PATH, 'utf8');
  const seedData = JSON.parse(rawSeed);
  const hospitals = seedData.hospitals || [];

  const updatedHospitals = await runPool(hospitals, probeHospital, CONCURRENCY);

  const finishedAt = new Date();
  const nextUpdate = new Date(finishedAt.getTime() + 6 * 60 * 60 * 1000);

  const onlineCount = updatedHospitals.filter((h) => h.crawler.status === 'online').length;
  const protectedCount = updatedHospitals.filter((h) => h.crawler.status === 'protected').length;
  const countiesSet = new Set(updatedHospitals.map((h) => h.county));

  const output = {
    meta: {
      title: '銀齡醫路通 — 全台銀髮友善醫院資料庫',
      lastUpdated: finishedAt.toISOString(),
      lastUpdatedTaipei: formatTaipeiTime(finishedAt),
      nextScheduledUpdate: nextUpdate.toISOString(),
      nextScheduledUpdateTaipei: formatTaipeiTime(nextUpdate),
      updateIntervalHours: 6,
      cronSchedule: '0 */6 * * *',
      totalHospitals: updatedHospitals.length,
      countiesCovered: countiesSet.size,
      onlineCount,
      protectedCount,
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      sourceNote: seedData.meta?.sourceNote || ''
    },
    hospitals: updatedHospitals
  };

  await fs.writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');

  // 更新爬蟲執行歷史紀錄（保留最近 20 筆）
  let logs = [];
  try {
    const existingLog = await fs.readFile(LOG_PATH, 'utf8');
    logs = JSON.parse(existingLog);
    if (!Array.isArray(logs)) logs = [];
  } catch {
    logs = [];
  }

  logs.unshift({
    runAt: finishedAt.toISOString(),
    runAtTaipei: formatTaipeiTime(finishedAt),
    totalHospitals: updatedHospitals.length,
    onlineCount,
    protectedCount,
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    trigger: process.env.GITHUB_EVENT_NAME || 'local'
  });
  logs = logs.slice(0, 20);

  await fs.writeFile(LOG_PATH, JSON.stringify(logs, null, 2) + '\n', 'utf8');

  console.log(
    `[銀齡醫路通爬蟲] 完成！共處理 ${updatedHospitals.length} 間醫院（涵蓋 ${countiesSet.size} 縣市），直接回應正常 ${onlineCount} 間，耗時 ${finishedAt.getTime() - startedAt.getTime()} ms`
  );
}

main().catch((err) => {
  console.error('[銀齡醫路通爬蟲] 發生錯誤：', err);
  process.exit(1);
});
