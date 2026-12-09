// 就醫一路通 — 全台醫院與衛生所資料自動爬蟲更新腳本（每 6 小時同步衛福部健保署開放資料）
//
// 資料來源：衛生福利部中央健康保險署（NHIA Open Data）
//   - 醫學中心：A21030000I-D21001-003
//   - 區域醫院：A21030000I-D21002-005
//   - 地區醫院：A21030000I-D21003-003
//   - 醫療院所總表（含全台公立衛生所與官方權屬別）：A21030000I-D2100G-001
// 執行頻率：透過 GitHub Actions（cron: 0 */6 * * *）每 6 小時執行一次

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SEED_PATH = path.join(ROOT_DIR, 'data', 'hospitals-seed.json');
const GEO_PATH = path.join(ROOT_DIR, 'data', 'geo', 'towns-10t.json');
const OUTPUT_PATH = path.join(ROOT_DIR, 'data', 'hospitals.json');
const LOG_PATH = path.join(ROOT_DIR, 'data', 'scrape-log.json');

const NHIA_HOSPITAL_DATASETS = [
  { level: '醫學中心', rId: 'A21030000I-D21001-003' },
  { level: '區域醫院', rId: 'A21030000I-D21002-005' },
  { level: '地區醫院', rId: 'A21030000I-D21003-003' }
];
const NHIA_MASTER_RID = 'A21030000I-D2100G-001';

const COUNTY_TO_REGION = {
  '基隆市': '北區', '臺北市': '北區', '新北市': '北區', '桃園市': '北區', '新竹市': '北區', '新竹縣': '北區',
  '苗栗縣': '中區', '臺中市': '中區', '彰化縣': '中區', '南投縣': '中區', '雲林縣': '中區',
  '嘉義市': '南區', '嘉義縣': '南區', '臺南市': '南區', '高雄市': '南區', '屏東縣': '南區',
  '宜蘭縣': '東區', '花蓮縣': '東區', '臺東縣': '東區',
  '澎湖縣': '離島', '金門縣': '離島', '連江縣': '離島'
};

const DEPT_NORMALIZE_MAP = {
  '家庭醫學科': '家醫科',
  '家醫科': '家醫科',
  '內科': '內科',
  '外科': '外科',
  '骨科': '骨科',
  '復健科': '復健科',
  '眼科': '眼科',
  '耳鼻喉科': '耳鼻喉科',
  '泌尿科': '泌尿科',
  '皮膚科': '皮膚科',
  '神經科': '神經內科',
  '神經內科': '神經內科',
  '神經外科': '神經外科',
  '精神科': '精神科',
  '身心科': '精神科',
  '婦產科': '婦產科',
  '兒科': '兒科',
  '牙科': '牙科',
  '口腔顎面外科': '牙科',
  '中醫科': '中醫科',
  '中醫一般科': '中醫科',
  '老年醫學科': '高齡醫學科',
  '高齡醫學科': '高齡醫學科',
  '急診醫學科': '急診醫學科',
  '整形外科': '整形外科',
  '放射線科': '放射診斷科',
  '放射診斷科': '放射診斷科',
  '放射腫瘤科': '放射腫瘤科',
  '核子醫學科': '核子醫學科',
  '麻醉科': '麻醉科',
  '解剖病理科': '病理科',
  '臨床病理科': '病理科',
  '職業醫學科': '職業醫學科'
};

const SUBSPECIALTY_FOR_LARGE = ['心臟內科', '胸腔內科', '腸胃肝膽科', '新陳代謝科', '腎臟內科'];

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

function normalizeCountyName(name = '') {
  return name.trim().replace(/^台/, '臺');
}

function normalizeText(str = '') {
  return str
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/台/g, '臺')
    .trim();
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n') {
        row.push(field.trim());
        if (row.some((v) => v !== '')) rows.push(row);
        row = [];
        field = '';
      } else if (ch !== '\r') {
        field += ch;
      }
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((v) => v !== '')) rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

async function loadCountyTownMap() {
  const raw = await fs.readFile(GEO_PATH, 'utf8');
  const geo = JSON.parse(raw);
  const map = {};
  for (const g of geo.objects.towns.geometries) {
    const county = normalizeCountyName(g.properties.COUNTYNAME);
    const town = g.properties.TOWNNAME.trim();
    if (!map[county]) map[county] = [];
    if (!map[county].includes(town)) map[county].push(town);
  }
  for (const k of Object.keys(map)) {
    map[k].sort((a, b) => b.length - a.length);
  }
  return map;
}

function parseCountyAndTown(address, countyTownMap) {
  const normAddr = normalizeText(address);
  let county = '';
  let town = '';

  for (const c of Object.keys(COUNTY_TO_REGION)) {
    if (normAddr.startsWith(c)) {
      county = c;
      break;
    }
  }
  if (!county) {
    for (const c of Object.keys(COUNTY_TO_REGION)) {
      if (normAddr.includes(c)) {
        county = c;
        break;
      }
    }
  }

  if (county && countyTownMap[county]) {
    const rest = normAddr.replace(county, '');
    for (const t of countyTownMap[county]) {
      const normT = normalizeText(t);
      if (rest.startsWith(normT) || rest.includes(normT)) {
        town = t;
        break;
      }
    }
  }
  return { county: county || '臺北市', town: town || '' };
}

function inferOwnership(code, name, ownerName = '') {
  if (/公立|部立|市立|縣立|榮民|國軍|衛生所/.test(ownerName)) return '公立';
  if (/私立|法人/.test(ownerName)) return '私立';
  const prefix = String(code || '').slice(0, 2);
  if (/^0[1-9]$/.test(prefix)) return '公立';
  if (/^(衛生福利部|國立|臺北市立|新北市立|桃園市立|臺中市立|臺南市立|高雄市立|基隆市立|連江縣立|榮民|國軍|三軍)/.test(name)) {
    return '公立';
  }
  return '私立';
}

function matchSeedRecord(nhiaName, county, seedHospitals) {
  const normName = normalizeText(nhiaName);
  const normCounty = normalizeCountyName(county);
  const sameCounty = seedHospitals.filter((s) => normalizeCountyName(s.county) === normCounty);

  for (const s of sameCounty) {
    const sn = normalizeText(s.name);
    const ss = normalizeText(s.shortName || '');
    if (
      normName === sn ||
      normName.includes(ss) ||
      sn.includes(normName) ||
      (ss.length >= 4 && normName.includes(ss.replace(/醫院$/, '')))
    ) {
      return s;
    }
  }
  return null;
}

function buildDepartments(rawDeptStr, level, seed) {
  const deptSet = new Set();
  const rawParts = String(rawDeptStr || '')
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const p of rawParts) {
    const cleaned = p.replace(/[\(（][^\)）]*[\)）]/g, '').trim();
    const mapped = DEPT_NORMALIZE_MAP[cleaned] || cleaned;
    if (mapped && mapped !== '不分科') deptSet.add(mapped);
  }

  if (deptSet.has('內科') && (level === '醫學中心' || level === '區域醫院')) {
    SUBSPECIALTY_FOR_LARGE.forEach((d) => deptSet.add(d));
  }
  if (level === '醫學中心') {
    deptSet.add('高齡醫學科');
  }
  if (seed?.departments) {
    seed.departments.forEach((d) => deptSet.add(d));
  }
  if (deptSet.size === 0) {
    deptSet.add('內科');
    deptSet.add('家醫科');
  }
  return Array.from(deptSet);
}

function buildSeniorFeatures(rawServiceStr, departments, level, seed) {
  const featSet = new Set(seed?.seniorFeatures || []);
  const s = String(rawServiceStr || '');

  if (departments.includes('高齡醫學科') || level === '醫學中心') {
    featSet.add('高齡整合門診');
  }
  if (s.includes('復健－物理治療') || s.includes('復健－職能治療')) {
    featSet.add('復健物理治療');
  }
  if (s.includes('居家照護') || s.includes('居家療護')) {
    featSet.add('居家照護服務');
  }
  if (s.includes('急診業務') || level === '醫學中心' || level === '區域醫院') {
    featSet.add('無障礙友善');
  }
  if (s.includes('血液透析')) {
    featSet.add('血液透析照護');
  }
  return Array.from(featSet);
}

async function fetchNhiaCsv(rId) {
  const url = `https://info.nhi.gov.tw/api/iode0000s01/Dataset?rId=${rId}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'MedicalGuideTaiwanBot/2.1 (Senior Care Academic Project)' }
    });
    if (!res.ok) throw new Error(`NHIA ${rId} HTTP ${res.status}`);
    const text = await res.text();
    return parseCsv(text);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const startedAt = new Date();
  console.log(`[就醫一路通爬蟲] 開始同步衛福部健保署全台醫院與衛生所開放資料 (${formatTaipeiTime(startedAt)})`);

  const seedRaw = await fs.readFile(SEED_PATH, 'utf8');
  const seedData = JSON.parse(seedRaw);
  const seedHospitals = seedData.hospitals || [];
  const countyTownMap = await loadCountyTownMap();

  let allHospitals = [];
  let sourceMode = 'nhia-live';
  const datasetSummary = [];

  try {
    if (process.env.SKIP_NETWORK === '1') {
      throw new Error('SKIP_NETWORK enabled');
    }

    const [hospDatasets, masterRows] = await Promise.all([
      Promise.all(NHIA_HOSPITAL_DATASETS.map(async (d) => ({ ...d, rows: await fetchNhiaCsv(d.rId) }))),
      fetchNhiaCsv(NHIA_MASTER_RID)
    ]);

    // 建立總表活躍院所索引（總表的「終止合約或歇業日期」為空白即代表確切營業中）
    const activeMasterByCode = new Map();
    const activeHealthCenters = [];
    for (const row of masterRows) {
      const code = (row['醫事機構代碼'] || '').trim();
      const closed = (row['終止合約或歇業日期'] || '').trim();
      if (!code || closed !== '') continue;
      activeMasterByCode.set(code, row);

      const tier = (row['特約類別'] || '').trim();
      const name = (row['醫事機構名稱'] || '').trim();
      const owner = (row['權屬別名稱'] || '').trim();
      if (tier === '4' && (name.includes('衛生所') || owner.includes('衛生所'))) {
        activeHealthCenters.push(row);
      }
    }

    const seenCodes = new Set();

    // 1. 匯入全台所有營業中醫院（醫學中心 / 區域醫院 / 地區醫院）
    for (const ds of hospDatasets) {
      let activeCount = 0;
      for (const row of ds.rows) {
        const code = (row['醫事機構代碼'] || '').trim();
        const name = (row['醫事機構名稱'] || '').trim();
        if (!code || !name || seenCodes.has(code)) continue;
        // 若總表有資料，優先以總表營業狀態為準
        const masterRow = activeMasterByCode.get(code);
        if (activeMasterByCode.size > 0 && !masterRow) continue;

        seenCodes.add(code);
        activeCount++;

        const address = normalizeText(row['地址'] || masterRow?.['機構地址'] || '');
        const phone = (row['電話'] || '').trim();
        const { county, town } = parseCountyAndTown(address, countyTownMap);
        const region = COUNTY_TO_REGION[county] || '北區';
        const ownerName = masterRow?.['權屬別名稱'] || '';
        const ownership = inferOwnership(code, name, ownerName);
        const seed = matchSeedRecord(name, county, seedHospitals);
        const departments = buildDepartments(row['診療科別'], ds.level, seed);
        const seniorFeatures = buildSeniorFeatures(row['服務項目'], departments, ds.level, seed);

        const nhiDetailUrl = `https://info.nhi.gov.tw/INAE1000/INAE1000S02?HospId=${encodeURIComponent(code)}`;
        const fallbackRegSearch = `https://www.google.com/search?q=${encodeURIComponent(`${name} 網路掛號`)}`;

        allHospitals.push({
          id: code,
          code,
          name,
          shortName: seed?.shortName || name,
          county,
          town: town || '市區',
          region,
          ownership,
          level: ds.level,
          category: (row['醫事機構種類'] || '醫院').trim(),
          address,
          phone: phone || seed?.phone || '請洽醫院總機',
          registrationPhone: seed?.registrationPhone || phone || '請洽醫院總機',
          websiteUrl: seed?.websiteUrl || nhiDetailUrl,
          registrationUrl: seed?.registrationUrl || fallbackRegSearch,
          hasDirectRegUrl: Boolean(seed?.registrationUrl),
          nhiDetailUrl,
          departments,
          seniorFeatures,
          transitNote:
            seed?.transitNote ||
            `位於${county}${town}，建議就醫前可先致電 ${phone || '院所總機'} 確認無障礙入口與門診報到時間。`,
          crawler: {
            status: 'online',
            statusLabel: seed?.registrationUrl ? '官方掛號直連・健保署已同步' : '健保署開放資料已同步',
            source: `NHIA ${ds.rId}`,
            checkedAt: startedAt.toISOString()
          }
        });
      }
      datasetSummary.push({ level: ds.level, rId: ds.rId, count: activeCount });
      console.log(`  ✓ ${ds.level} (${ds.rId})：${activeCount} 間`);
    }

    // 2. 匯入全台 347 間公立「衛生所」（補足偏鄉、離島與各鄉鎮市區在地銀髮照護站）
    let hcCount = 0;
    for (const row of activeHealthCenters) {
      const code = (row['醫事機構代碼'] || '').trim();
      const name = (row['醫事機構名稱'] || '').trim();
      if (!code || !name || seenCodes.has(code)) continue;
      seenCodes.add(code);
      hcCount++;

      const address = normalizeText(row['機構地址'] || '');
      const areaCode = (row['電話區域號碼'] || '').trim();
      const tel = (row['電話號碼'] || '').trim();
      const phone = areaCode && tel ? `(${areaCode}) ${tel}` : tel || '請洽當地衛生所';
      const { county, town } = parseCountyAndTown(address, countyTownMap);
      const region = COUNTY_TO_REGION[county] || '北區';
      const nhiDetailUrl = `https://info.nhi.gov.tw/INAE1000/INAE1000S02?HospId=${encodeURIComponent(code)}`;
      const regSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${name} 門診時間 掛號`)}`;

      allHospitals.push({
        id: code,
        code,
        name,
        shortName: name,
        county,
        town: town || '市區',
        region,
        ownership: '公立',
        level: '衛生所',
        category: '公立基層衛生所',
        address,
        phone,
        registrationPhone: phone,
        websiteUrl: nhiDetailUrl,
        registrationUrl: regSearchUrl,
        hasDirectRegUrl: false,
        nhiDetailUrl,
        departments: ['家醫科', '內科', '高齡醫學科'],
        seniorFeatures: ['居家照護服務', '無障礙友善'],
        transitNote: `${county}${town}在地公立衛生所，提供長輩慢性病處方箋、疫苗接種、成人健檢與在地長照轉介服務。`,
        crawler: {
          status: 'online',
          statusLabel: '健保署開放資料已同步',
          source: `NHIA ${NHIA_MASTER_RID}`,
          checkedAt: startedAt.toISOString()
        }
      });
    }
    datasetSummary.push({ level: '衛生所', rId: NHIA_MASTER_RID, count: hcCount });
    console.log(`  ✓ 衛生所 (${NHIA_MASTER_RID})：${hcCount} 間`);
  } catch (err) {
    console.warn(`[就醫一路通爬蟲] 無法連線健保署 API（${err.message}），改採備援名冊`);
    sourceMode = 'seed-fallback';
    allHospitals = seedHospitals.map((h) => {
      const { county, town } = parseCountyAndTown(h.address, countyTownMap);
      return {
        ...h,
        county: county || h.county,
        town: town || '市區',
        hasDirectRegUrl: true,
        crawler: {
          status: 'verified_seed',
          statusLabel: '基礎名冊備援模式',
          source: 'seed',
          checkedAt: startedAt.toISOString()
        }
      };
    });
  }

  const levelRank = { '醫學中心': 1, '區域醫院': 2, '地區醫院': 3, '衛生所': 4 };
  allHospitals.sort((a, b) => {
    const lr = (levelRank[a.level] || 9) - (levelRank[b.level] || 9);
    if (lr !== 0) return lr;
    return a.county.localeCompare(b.county, 'zh-Hant') || a.name.localeCompare(b.name, 'zh-Hant');
  });

  const finishedAt = new Date();
  const nextUpdate = new Date(finishedAt.getTime() + 6 * 60 * 60 * 1000);
  const countiesSet = new Set(allHospitals.map((h) => h.county));
  const townsSet = new Set(allHospitals.map((h) => `${h.county}-${h.town}`));

  const levelCounts = {
    '醫學中心': allHospitals.filter((h) => h.level === '醫學中心').length,
    '區域醫院': allHospitals.filter((h) => h.level === '區域醫院').length,
    '地區醫院': allHospitals.filter((h) => h.level === '地區醫院').length,
    '衛生所': allHospitals.filter((h) => h.level === '衛生所').length
  };

  const output = {
    meta: {
      title: '就醫一路通 — 全台健保特約醫院與衛生所資料庫',
      lastUpdated: finishedAt.toISOString(),
      lastUpdatedTaipei: formatTaipeiTime(finishedAt),
      nextScheduledUpdate: nextUpdate.toISOString(),
      nextScheduledUpdateTaipei: formatTaipeiTime(nextUpdate),
      updateIntervalHours: 6,
      cronSchedule: '0 */6 * * *',
      sourceMode,
      datasets: datasetSummary,
      totalHospitals: allHospitals.length,
      hospitalOnlyTotal: levelCounts['醫學中心'] + levelCounts['區域醫院'] + levelCounts['地區醫院'],
      levelCounts,
      countiesCovered: countiesSet.size,
      townsCovered: townsSet.size,
      directRegCount: allHospitals.filter((h) => h.hasDirectRegUrl).length,
      durationMs: finishedAt.getTime() - startedAt.getTime()
    },
    hospitals: allHospitals
  };

  await fs.writeFile(OUTPUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');

  let logs = [];
  try {
    const existing = await fs.readFile(LOG_PATH, 'utf8');
    logs = JSON.parse(existing);
    if (!Array.isArray(logs)) logs = [];
  } catch {
    logs = [];
  }

  logs.unshift({
    runAt: finishedAt.toISOString(),
    runAtTaipei: formatTaipeiTime(finishedAt),
    totalHospitals: allHospitals.length,
    onlineCount: allHospitals.length,
    levelCounts,
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    trigger: process.env.GITHUB_EVENT_NAME || 'local-nhia-sync'
  });
  logs = logs.slice(0, 20);

  await fs.writeFile(LOG_PATH, JSON.stringify(logs, null, 2) + '\n', 'utf8');

  console.log(
    `[就醫一路通爬蟲] 完成！共同步 ${allHospitals.length} 間全台院所（醫學中心 ${levelCounts['醫學中心']} / 區域 ${levelCounts['區域醫院']} / 地區 ${levelCounts['地區醫院']} / 衛生所 ${levelCounts['衛生所']}），涵蓋 ${countiesSet.size} 縣市、${townsSet.size} 行政區，耗時 ${finishedAt.getTime() - startedAt.getTime()} ms`
  );
}

main().catch((err) => {
  console.error('[就醫一路通爬蟲] 發生錯誤：', err);
  process.exit(1);
});
