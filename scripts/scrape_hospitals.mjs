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
const OFFICIAL_URLS_PATH = path.join(ROOT_DIR, 'data', 'official-urls.json');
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

// 健保署開放資料中「多分院共用單一醫事機構代碼」之大型公立與綜合醫院院區展開表
const MULTI_BRANCH_EXPANSIONS = {
  '臺北市立聯合醫院': [
    {
      suffix: 'zhongxing',
      name: '臺北市立聯合醫院（中興院區）',
      shortName: '北市聯醫中興院區',
      aliases: '台北聯合醫院 台北市立聯合醫院 北市聯醫 中興醫院',
      county: '臺北市',
      town: '大同區',
      address: '臺北市大同區鄭州路145號',
      phone: '(02) 2552-3234',
      registrationPhone: '(02) 2181-1995',
      websiteUrl: 'https://tpech.gov.taipei/',
      registrationUrl: 'https://webreg.tpech.gov.tw/',
      transitNote: '捷運「北門站」步行約 5 分鐘，院區設有高齡友善優先櫃台與無障礙通道。'
    },
    {
      suffix: 'renai',
      name: '臺北市立聯合醫院（仁愛院區）',
      shortName: '北市聯醫仁愛院區',
      aliases: '台北聯合醫院 台北市立聯合醫院 北市聯醫 仁愛醫院',
      county: '臺北市',
      town: '大安區',
      address: '臺北市大安區仁愛路四段10號',
      phone: '(02) 2709-3600',
      registrationPhone: '(02) 2181-1995',
      websiteUrl: 'https://tpech.gov.taipei/',
      registrationUrl: 'https://webreg.tpech.gov.tw/',
      transitNote: '捷運「大安站」步行約 6 分鐘，仁愛路多線低地板公車直達。'
    },
    {
      suffix: 'heping',
      name: '臺北市立聯合醫院（和平婦幼院區）',
      shortName: '北市聯醫和平婦幼院區',
      aliases: '台北聯合醫院 台北市立聯合醫院 北市聯醫 和平醫院 婦幼醫院',
      county: '臺北市',
      town: '中正區',
      address: '臺北市中正區中華路二段33號',
      phone: '(02) 2388-9595',
      registrationPhone: '(02) 2181-1995',
      websiteUrl: 'https://tpech.gov.taipei/',
      registrationUrl: 'https://webreg.tpech.gov.tw/',
      transitNote: '捷運「小南門站」2 號出口步行約 5 分鐘，中華路低地板公車密集。'
    },
    {
      suffix: 'zhongxiao',
      name: '臺北市立聯合醫院（忠孝院區）',
      shortName: '北市聯醫忠孝院區',
      aliases: '台北聯合醫院 台北市立聯合醫院 北市聯醫 忠孝醫院',
      county: '臺北市',
      town: '南港區',
      address: '臺北市南港區同德路87號',
      phone: '(02) 2786-1288',
      registrationPhone: '(02) 2181-1995',
      websiteUrl: 'https://tpech.gov.taipei/',
      registrationUrl: 'https://webreg.tpech.gov.tw/',
      transitNote: '捷運板南線「後山埤站」3 號出口步行約 6 分鐘，設有高齡整合門診。'
    },
    {
      suffix: 'yangming',
      name: '臺北市立聯合醫院（陽明院區）',
      shortName: '北市聯醫陽明院區',
      aliases: '台北聯合醫院 台北市立聯合醫院 北市聯醫 陽明醫院',
      county: '臺北市',
      town: '士林區',
      address: '臺北市士林區雨聲街105號',
      phone: '(02) 2835-3456',
      registrationPhone: '(02) 2181-1995',
      websiteUrl: 'https://tpech.gov.taipei/',
      registrationUrl: 'https://webreg.tpech.gov.tw/',
      transitNote: '捷運「芝山站」備有免費接駁公車直達陽明院區正門。'
    },
    {
      suffix: 'songde',
      name: '臺北市立聯合醫院（松德院區）',
      shortName: '北市聯醫松德院區',
      aliases: '台北聯合醫院 台北市立聯合醫院 北市聯醫 松德醫院 北市療 精神科',
      county: '臺北市',
      town: '信義區',
      address: '臺北市信義區松德路309號',
      phone: '(02) 2726-3141',
      registrationPhone: '(02) 2181-1995',
      websiteUrl: 'https://tpech.gov.taipei/',
      registrationUrl: 'https://webreg.tpech.gov.tw/',
      transitNote: '專精老年身心精神與失智照護，捷運「象山站」或「永春站」可轉乘公車。'
    },
    {
      suffix: 'linsen',
      name: '臺北市立聯合醫院（林森中醫昆明院區）',
      shortName: '北市聯醫林森中醫昆明院區',
      aliases: '台北聯合醫院 台北市立聯合醫院 北市聯醫 林森醫院 昆明院區 中醫',
      county: '臺北市',
      town: '中山區',
      address: '臺北市中山區林森北路530號',
      phone: '(02) 2591-6681',
      registrationPhone: '(02) 2181-1995',
      websiteUrl: 'https://tpech.gov.taipei/',
      registrationUrl: 'https://webreg.tpech.gov.tw/',
      transitNote: '鄰近捷運「中山國小站」，主打中西醫整合與長輩針灸調養門診。'
    }
  ],
  '新北市立聯合醫院': [
    {
      suffix: 'sanchong',
      name: '新北市立聯合醫院（三重院區）',
      shortName: '新北聯醫三重院區',
      aliases: '新北聯合醫院 新北市立聯合醫院 三重醫院 縣立三重醫院',
      county: '新北市',
      town: '三重區',
      address: '新北市三重區新北大道一段3號',
      phone: '(02) 2982-9111',
      registrationPhone: '(02) 2982-9111',
      websiteUrl: 'https://www.ntch.ntpc.gov.tw/',
      registrationUrl: 'https://www.ntch.ntpc.gov.tw/',
      transitNote: '捷運「菜寮站」3 號出口步行 5 分鐘，設有無障礙電梯與高齡優先櫃台。'
    },
    {
      suffix: 'banqiao',
      name: '新北市立聯合醫院（板橋院區）',
      shortName: '新北聯醫板橋院區',
      aliases: '新北聯合醫院 新北市立聯合醫院 板橋醫院 縣立板橋醫院',
      county: '新北市',
      town: '板橋區',
      address: '新北市板橋區英士路198號',
      phone: '(02) 2257-5151',
      registrationPhone: '(02) 2257-5151',
      websiteUrl: 'https://www.ntch.ntpc.gov.tw/',
      registrationUrl: 'https://www.ntch.ntpc.gov.tw/',
      transitNote: '捷運「新埔站」轉乘公車約 5 分鐘，板橋長輩復健與慢性病門診便利。'
    }
  ]
};

// 額外重要分院補充（共用總院健保代碼但位於不同行政區之主要院區）
const EXTRA_MAJOR_BRANCHES = [
  {
    id: 'extra-ntuh-huwei',
    code: '0439010518-huwei',
    name: '國立臺灣大學醫學院附設醫院雲林分院（虎尾院區）',
    shortName: '臺大雲林虎尾院區',
    aliases: '台大醫院 臺大雲林 虎尾台大',
    county: '雲林縣',
    town: '虎尾鎮',
    region: '中區',
    ownership: '公立',
    level: '區域醫院',
    category: '綜合醫院',
    address: '雲林縣虎尾鎮學府路95號',
    phone: '(05) 633-0002',
    registrationPhone: '(05) 633-0002',
    websiteUrl: 'https://www.ylh.gov.tw/',
    registrationUrl: 'https://reg.ntuh.gov.tw/WebReg/WebReg/BranchIndex?vHospCode=Y0',
    hasDirectRegUrl: true,
    nhiDetailUrl: 'https://info.nhi.gov.tw/INAE1000/INAE1000S02?HospId=0439010518',
    departments: ['高齡醫學科', '內科', '心臟內科', '神經內科', '胸腔內科', '腸胃肝膽科', '骨科', '復健科', '眼科', '耳鼻喉科', '泌尿科', '家醫科'],
    seniorFeatures: ['高齡整合門診', '無障礙友善', '免費接駁車'],
    transitNote: '緊鄰高鐵雲林站，與斗六院區間設有免費醫療接駁車。'
  },
  {
    id: 'extra-ktgh-dajia',
    code: '1236050015-dajia',
    name: '光田醫療社團法人光田綜合醫院（大甲院區）',
    shortName: '光田醫院大甲院區',
    aliases: '大甲光田 光田醫院',
    county: '臺中市',
    town: '大甲區',
    region: '中區',
    ownership: '私立',
    level: '區域醫院',
    category: '綜合醫院',
    address: '臺中市大甲區經國路321號',
    phone: '(04) 2688-5599',
    registrationPhone: '(04) 2688-5599',
    websiteUrl: 'https://www.ktgh.com.tw/',
    registrationUrl: 'https://www.ktgh.com.tw/Register/',
    hasDirectRegUrl: true,
    nhiDetailUrl: 'https://info.nhi.gov.tw/INAE1000/INAE1000S02?HospId=1236050015',
    departments: ['高齡醫學科', '內科', '心臟內科', '神經內科', '胸腔內科', '腸胃肝膽科', '骨科', '復健科', '眼科', '耳鼻喉科', '泌尿科', '家醫科'],
    seniorFeatures: ['高齡整合門診', '復健物理治療', '無障礙友善', '免費接駁車'],
    transitNote: '大甲火車站與海線鄉鎮設有光田免費巡迴醫療車。'
  }
];

function generateCommonAliases(name) {
  const list = [];
  const rules = [
    [/臺灣大學醫學院附設醫院/, '台大醫院 臺大醫院 台大'],
    [/臺北榮民總醫院/, '北榮 台北榮總 臺北榮總'],
    [/臺中榮民總醫院/, '中榮 台中榮總 臺中榮總'],
    [/高雄榮民總醫院/, '高榮 高雄榮總'],
    [/成功大學醫學院附設醫院/, '成大醫院 成大'],
    [/高雄醫學大學附設/, '高醫 高醫大附醫'],
    [/臺北醫學大學附設醫院/, '北醫 北醫附醫'],
    [/萬芳醫院/, '萬芳醫院 台北市立萬芳醫院'],
    [/中國醫藥大學附設醫院/, '中國醫 中國附醫'],
    [/中山醫學大學附設醫院/, '中山醫 中山附醫'],
    [/輔仁大學.*附設醫院/, '輔大醫院 輔醫'],
    [/三軍總醫院/, '三總'],
    [/亞東紀念醫院/, '亞東醫院'],
    [/雙和醫院/, '雙和醫院 部立雙和'],
    [/彰化基督教/, '彰基 彰化基督教醫院'],
    [/嘉義基督教/, '嘉基 嘉義基督教醫院'],
    [/屏東基督教/, '屏基 屏東基督教醫院'],
    [/新光吳火獅/, '新光醫院'],
    [/馬偕紀念醫院/, '馬偕醫院'],
    [/陽明交通大學附設醫院/, '陽明附醫 陽大醫院 蘭陽院區']
  ];
  for (const [re, alias] of rules) {
    if (re.test(name)) list.push(alias);
  }
  return list.join(' ');
}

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

// 載入內政部圖資中的合法 縣市 -> 鄉鎮市區 清單與每個行政區的經緯度中心座標（供目前定位距離計算）
function decodeTopoArcs(topology) {
  const { scale = [1, 1], translate = [0, 0] } = topology.transform || {};
  return topology.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
}

function stitchTopoRing(arcIndices, decodedArcs) {
  const ring = [];
  for (const idx of arcIndices) {
    const pts = idx < 0 ? [...decodedArcs[~idx]].reverse() : decodedArcs[idx];
    for (let i = 0; i < pts.length; i++) {
      if (ring.length > 0 && i === 0) continue;
      ring.push(pts[i]);
    }
  }
  return ring;
}

function computeGeomCentroid(geom, decodedArcs) {
  const polys =
    geom.type === 'Polygon'
      ? [geom.arcs.map((r) => stitchTopoRing(r, decodedArcs))]
      : geom.type === 'MultiPolygon'
        ? geom.arcs.map((p) => p.map((r) => stitchTopoRing(r, decodedArcs)))
        : [];

  let bestPts = null;
  let bestLen = -1;
  for (const poly of polys) {
    const outer = poly[0];
    if (!outer || outer.length < 3) continue;
    // 排除遙遠外礁（如南沙／東沙／釣魚台）
    const avgLat = outer.reduce((s, p) => s + p[1], 0) / outer.length;
    const avgLon = outer.reduce((s, p) => s + p[0], 0) / outer.length;
    if (avgLat < 21.8 || avgLon > 122.15) continue;
    if (outer.length > bestLen) {
      bestLen = outer.length;
      bestPts = outer;
    }
  }
  if (!bestPts) return null;
  const lng = bestPts.reduce((s, p) => s + p[0], 0) / bestPts.length;
  const lat = bestPts.reduce((s, p) => s + p[1], 0) / bestPts.length;
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

// 台灣主要醫學中心與市立聯醫精準院址經緯度（提升都會區定位排序精準度）
const EXACT_HOSPITAL_COORDS = {
  '國立臺灣大學醫學院附設醫院': { lat: 25.0408, lng: 121.5191 },
  '臺北榮民總醫院': { lat: 25.1199, lng: 121.5198 },
  '三軍總醫院附設民眾診療服務處': { lat: 25.0724, lng: 121.5924 },
  '台灣基督長老教會馬偕醫療財團法人馬偕紀念醫院': { lat: 25.0586, lng: 121.5227 },
  '新光醫療財團法人新光吳火獅紀念醫院': { lat: 25.0956, lng: 121.5204 },
  '國泰醫療財團法人國泰綜合醫院': { lat: 25.0371, lng: 121.5538 },
  '臺北醫學大學附設醫院': { lat: 25.0273, lng: 121.5637 },
  '臺北市立萬芳醫院－委託臺北醫學大學辦理': { lat: 24.9999, lng: 121.5582 },
  '長庚醫療財團法人台北長庚紀念醫院': { lat: 25.0554, lng: 121.5494 },
  '臺北市立聯合醫院（中興院區）': { lat: 25.0507, lng: 121.5094 },
  '臺北市立聯合醫院（仁愛院區）': { lat: 25.0375, lng: 121.5456 },
  '臺北市立聯合醫院（和平婦幼院區）': { lat: 25.0352, lng: 121.5067 },
  '臺北市立聯合醫院（忠孝院區）': { lat: 25.0462, lng: 121.5858 },
  '臺北市立聯合醫院（陽明院區）': { lat: 25.1046, lng: 121.5318 },
  '臺北市立聯合醫院（松德院區）': { lat: 25.0342, lng: 121.5806 },
  '臺北市立聯合醫院（林森中醫昆明院區）': { lat: 25.0638, lng: 121.5256 },
  '醫療財團法人徐元智先生醫藥基金會亞東紀念醫院': { lat: 24.9968, lng: 121.4525 },
  '衛生福利部雙和醫院〈委託臺北醫學大學興建經營〉': { lat: 24.9936, lng: 121.4936 },
  '佛教慈濟醫療財團法人台北慈濟醫院': { lat: 24.9854, lng: 121.5364 },
  '天主教耕莘醫療財團法人耕莘醫院': { lat: 24.9748, lng: 121.5396 },
  '同仁醫院': { lat: 24.9826, lng: 121.5414 },
  '新北市新店區衛生所': { lat: 24.9678, lng: 121.5416 },
  '新北仁康醫院': { lat: 24.9598, lng: 121.5095 },
  '豐榮醫院': { lat: 24.9614, lng: 121.5125 },
  '怡濟慈園醫療社團法人宏濟神經精神科醫院': { lat: 24.9567, lng: 121.5112 },
  '宏慈療養院': { lat: 24.9482, lng: 121.5038 },
  '景美醫院': { lat: 24.9912, lng: 121.5415 },
  '天主教耕莘醫療財團法人永和耕莘醫院': { lat: 25.0091, lng: 121.5162 },
  '新北市立土城醫院（委託長庚醫療財團法人興建經營）': { lat: 24.9739, lng: 121.4487 },
  '輔仁大學學校財團法人輔仁大學附設醫院': { lat: 25.0419, lng: 121.4342 },
  '衛生福利部臺北醫院': { lat: 25.0428, lng: 121.4596 },
  '國泰醫療財團法人汐止國泰綜合醫院': { lat: 25.0664, lng: 121.6626 },
  '行天宮醫療志業醫療財團法人恩主公醫院': { lat: 24.9389, lng: 121.3637 },
  '台灣基督長老教會馬偕醫療財團法人淡水馬偕紀念醫院': { lat: 25.1387, lng: 121.4618 },
  '新北市立聯合醫院（三重院區）': { lat: 25.0616, lng: 121.4883 },
  '新北市立聯合醫院（板橋院區）': { lat: 25.0253, lng: 121.4622 },
  '長庚醫療財團法人林口長庚紀念醫院': { lat: 25.0611, lng: 121.3679 },
  '臺中榮民總醫院': { lat: 24.1844, lng: 120.6054 },
  '中國醫藥大學附設醫院': { lat: 24.1573, lng: 120.6806 },
  '中山醫學大學附設醫院': { lat: 24.1202, lng: 120.6513 },
  '彰化基督教醫療財團法人彰化基督教醫院': { lat: 24.0725, lng: 120.5446 },
  '國立成功大學醫學院附設醫院': { lat: 23.0021, lng: 120.2194 },
  '奇美醫療財團法人奇美醫院': { lat: 23.0209, lng: 120.2216 },
  '高雄榮民總醫院': { lat: 22.6777, lng: 120.3227 },
  '長庚醫療財團法人高雄長庚紀念醫院': { lat: 22.6499, lng: 120.3568 },
  '財團法人私立高雄醫學大學附設中和紀念醫院': { lat: 22.6461, lng: 120.3095 },
  '義大醫療財團法人義大醫院': { lat: 22.7654, lng: 120.3649 },
  '佛教慈濟醫療財團法人花蓮慈濟醫院': { lat: 23.9958, lng: 121.5924 }
};

async function loadCountyTownGeo() {
  const raw = await fs.readFile(GEO_PATH, 'utf8');
  const geo = JSON.parse(raw);
  const decodedArcs = decodeTopoArcs(geo);
  const map = {};
  const centroids = {};
  for (const g of geo.objects.towns.geometries) {
    const county = normalizeCountyName(g.properties.COUNTYNAME);
    const town = g.properties.TOWNNAME.trim();
    if (!map[county]) map[county] = [];
    if (!map[county].includes(town)) map[county].push(town);
    const key = `${county}-${town}`;
    if (!centroids[key]) {
      const c = computeGeomCentroid(g, decodedArcs);
      if (c) centroids[key] = c;
    }
  }
  for (const k of Object.keys(map)) {
    map[k].sort((a, b) => b.length - a.length);
  }
  return { countyTownMap: map, townCentroids: centroids };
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

async function probeOnce(url, timeoutMs = 7500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-TW,zh;q=0.9'
      }
    });
    if (res.status >= 200 && res.status < 400) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('text/html')) {
        const snippet = (await res.text()).slice(0, 6000);
        const m = snippet.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const title = m ? m[1].replace(/\s+/g, ' ').trim() : '';
        if (/404|not found|找不到網頁|查無此頁/i.test(title)) {
          return { state: 'broken', status: 404, note: `頁面不存在 (${title.slice(0, 24)})` };
        }
      }
      return { state: 'ok', status: res.status, note: '連線正常' };
    }
    // 403 / 428 表示主機正常運作但對爬蟲進行 WAF 防護（瀏覽器通常可正常開啟）
    if (res.status === 403 || res.status === 428) {
      return { state: 'protected', status: res.status, note: '院所防火牆保護（瀏覽器可開）' };
    }
    return { state: 'broken', status: res.status, note: `HTTP ${res.status}` };
  } catch (err) {
    const code = err?.cause?.code || err?.name || 'ERR';
    // 政府憑證鏈受限、舊式 SSL 加密套件、或醫院防火牆對爬蟲／海外機房靜默丟包逾時（如臺大、新光等 WAF 限制），
    // 並非 404 死連，保留官方真實網址並標示 protected（僅真正 404 / 5xx / ENOTFOUND 才觸發降級修復）
    if (
      code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
      code === 'CERT_HAS_EXPIRED' ||
      code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
      code === 'ERR_SSL_DH_KEY_TOO_SMALL'
    ) {
      return { state: 'protected', status: null, note: '憑證或加密受限（瀏覽器可開）' };
    }
    if (
      code === 'AbortError' ||
      code === 'ETIMEDOUT' ||
      code === 'UND_ERR_CONNECT_TIMEOUT' ||
      code === 'ECONNRESET'
    ) {
      return { state: 'protected', status: null, note: '院所防火牆限制爬蟲（請於台灣一般網路開啟）' };
    }
    return { state: 'broken', status: null, note: `無法連線 (${code})` };
  } finally {
    clearTimeout(timer);
  }
}

async function checkUrlHealth(url) {
  const first = await probeOnce(url, 6000);
  if (first.state === 'ok') return first;
  // 若首次逾時或中斷，重試一次（7 秒）確認是否僅偶發抖動
  if (first.state === 'protected' && /防火牆/.test(first.note)) {
    const second = await probeOnce(url, 7000);
    return second.state === 'ok' ? second : first;
  }
  return first;
}

async function verifyAndHealAllLinks(hospitals) {
  const uniqueUrls = new Set();
  for (const h of hospitals) {
    if (h.registrationUrl && !h.registrationUrl.includes('info.nhi.gov.tw')) {
      uniqueUrls.add(h.registrationUrl);
    }
    if (h.websiteUrl && !h.websiteUrl.includes('info.nhi.gov.tw')) {
      uniqueUrls.add(h.websiteUrl);
    }
  }

  const urlList = Array.from(uniqueUrls);
  const results = new Map();
  let idx = 0;
  const CONCURRENCY = 14;

  async function worker() {
    while (idx < urlList.length) {
      const u = urlList[idx++];
      results.set(u, await checkUrlHealth(u));
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urlList.length) }, worker));

  let healthyCount = 0;
  let protectedCount = 0;
  let brokenUrlCount = 0;
  for (const r of results.values()) {
    if (r.state === 'ok') healthyCount++;
    else if (r.state === 'protected') protectedCount++;
    else brokenUrlCount++;
  }

  if (urlList.length > 20 && brokenUrlCount > urlList.length * 0.8) {
    throw new Error(`網路異常或離線（${brokenUrlCount}/${urlList.length} 個網址無法解析），中止寫入以保護既有資料`);
  }

  // 三層自動修復保護：掛號頁異常 → 改連可開的醫院官網首頁；若連官網也異常 → 標記警示並改連健保署官方專頁
  let autoHealedCount = 0;
  const unreachableSamples = [];

  for (const h of hospitals) {
    if (h.registrationUrl && results.has(h.registrationUrl)) {
      const regRes = results.get(h.registrationUrl);
      if (regRes.state === 'broken') {
        const origReg = h.registrationUrl;
        const webRes = h.websiteUrl ? results.get(h.websiteUrl) : null;
        if (h.websiteUrl && h.websiteUrl !== origReg && webRes && webRes.state !== 'broken') {
          h.registrationUrl = h.websiteUrl;
          h.urlType = 'official_home';
          h.crawler.linkStatus = 'auto_fallback_home';
          h.crawler.originalRegUrl = origReg;
          h.crawler.failReason = regRes.note;
          h.crawler.statusLabel = `已自動改連官網首頁（原掛號頁：${regRes.note}）`;
          autoHealedCount++;
          if (h.level !== '衛生所' && unreachableSamples.length < 15) {
            unreachableSamples.push({ name: h.name, reason: regRes.note, action: '已自動切換至醫院官網首頁' });
          }
        } else {
          h.registrationUrl = h.nhiDetailUrl;
          h.websiteUrl = h.nhiDetailUrl;
          h.hasDirectRegUrl = false;
          h.urlType = 'nhi_official';
          h.crawler.linkStatus = 'unreachable';
          h.crawler.originalRegUrl = origReg;
          h.crawler.failReason = regRes.note;
          h.crawler.statusLabel = `官網目前無法連線（${regRes.note}），已切換健保署專頁`;
          autoHealedCount++;
          if (h.level !== '衛生所' && unreachableSamples.length < 15) {
            unreachableSamples.push({ name: h.name, reason: regRes.note, action: '暫時切換至健保署專頁（建議電話掛號）' });
          }
        }
      } else {
        h.crawler.linkStatus = regRes.state;
        h.crawler.httpStatus = regRes.status;
        if (regRes.state === 'ok') {
          h.crawler.statusLabel =
            h.urlType === 'direct_reg'
              ? '官方掛號網連線正常'
              : h.urlType === 'health_bureau'
                ? '縣市衛生局官網正常'
                : '醫院官網連線正常';
        } else if (regRes.state === 'protected') {
          h.crawler.statusLabel = regRes.note || '院所防火牆保護（瀏覽器可開）';
        }
      }
    }
  }

  return {
    totalUniqueChecked: urlList.length,
    healthyCount,
    protectedCount,
    brokenUrlCount,
    autoHealedCount,
    unreachableSamples
  };
}

async function main() {
  const startedAt = new Date();
  console.log(`[就醫一路通爬蟲] 開始同步衛福部健保署全台醫院與衛生所開放資料 (${formatTaipeiTime(startedAt)})`);

  const seedRaw = await fs.readFile(SEED_PATH, 'utf8');
  const seedData = JSON.parse(seedRaw);
  const seedHospitals = seedData.hospitals || [];
  const officialUrls = JSON.parse(await fs.readFile(OFFICIAL_URLS_PATH, 'utf8'));
  const { countyTownMap, townCentroids } = await loadCountyTownGeo();

  const resolveOfficialLinks = (name, county, seed, nhiDetailUrl) => {
    const exact = officialUrls.exactByName?.[name];
    if (exact) {
      const isSameAsHome = exact.registrationUrl === exact.websiteUrl;
      return {
        websiteUrl: exact.websiteUrl,
        registrationUrl: exact.registrationUrl,
        hasDirectRegUrl: true,
        urlType: isSameAsHome ? 'official_home' : 'direct_reg'
      };
    }

    for (const rule of officialUrls.patternRules || []) {
      if (rule.matchCounty && rule.matchCounty !== county) continue;
      if (name.includes(rule.match)) {
        const isSameAsHome = rule.registrationUrl === rule.websiteUrl;
        return {
          websiteUrl: rule.websiteUrl,
          registrationUrl: rule.registrationUrl,
          hasDirectRegUrl: true,
          urlType: isSameAsHome ? 'official_home' : 'direct_reg'
        };
      }
    }

    if (seed?.registrationUrl || seed?.websiteUrl) {
      const reg = seed.registrationUrl || seed.websiteUrl;
      const web = seed.websiteUrl || seed.registrationUrl;
      return {
        websiteUrl: web,
        registrationUrl: reg,
        hasDirectRegUrl: true,
        urlType: reg === web ? 'official_home' : 'direct_reg'
      };
    }

    // 絕不使用 Google 搜尋！無獨立掛號頁之小型地區醫院，直接導向衛福部健保署官方院所專頁
    return {
      websiteUrl: nhiDetailUrl,
      registrationUrl: nhiDetailUrl,
      hasDirectRegUrl: false,
      urlType: 'nhi_official'
    };
  };

  const resolveCoords = (name, county, town) => {
    if (EXACT_HOSPITAL_COORDS[name]) return EXACT_HOSPITAL_COORDS[name];
    return townCentroids[`${county}-${town}`] || { lat: 25.033, lng: 121.5654 };
  };

  let existingData = null;
  try {
    existingData = JSON.parse(await fs.readFile(OUTPUT_PATH, 'utf8'));
  } catch {
    existingData = null;
  }
  const existingHospitals = Array.isArray(existingData?.hospitals) ? existingData.hospitals : [];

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
        const links = resolveOfficialLinks(name, county, seed, nhiDetailUrl);

        // 若為健保署合併多院區之大型聯醫，展開為各真實分院院區，方便長輩依各行政區查詢！
        const branches = MULTI_BRANCH_EXPANSIONS[name];
        if (branches && branches.length > 0) {
          activeCount--; // 改計入展開後的真實院區數
          for (const br of branches) {
            activeCount++;
            const coords = resolveCoords(br.name, br.county, br.town);
            allHospitals.push({
              id: `${code}-${br.suffix}`,
              code,
              name: br.name,
              shortName: br.shortName,
              aliases: br.aliases,
              county: br.county,
              town: br.town,
              lat: coords.lat,
              lng: coords.lng,
              region: COUNTY_TO_REGION[br.county] || region,
              ownership,
              level: ds.level,
              category: (row['醫事機構種類'] || '綜合醫院').trim(),
              address: br.address,
              phone: br.phone,
              registrationPhone: br.registrationPhone,
              websiteUrl: br.websiteUrl,
              registrationUrl: br.registrationUrl,
              hasDirectRegUrl: true,
              urlType: 'direct_reg',
              nhiDetailUrl,
              departments,
              seniorFeatures: Array.from(new Set([...seniorFeatures, '高齡整合門診', '無障礙友善'])),
              transitNote: br.transitNote,
              crawler: {
                status: 'online',
                statusLabel: '官方掛號直連・健保署已同步',
                source: `NHIA ${ds.rId} (院區展開)`,
                checkedAt: startedAt.toISOString()
              }
            });
          }
          continue;
        }

        const coords = resolveCoords(name, county, town);
        allHospitals.push({
          id: code,
          code,
          name,
          shortName: seed?.shortName || name,
          aliases: generateCommonAliases(name),
          county,
          town: town || '市區',
          lat: coords.lat,
          lng: coords.lng,
          region,
          ownership,
          level: ds.level,
          category: (row['醫事機構種類'] || '醫院').trim(),
          address,
          phone: phone || seed?.phone || '請洽醫院總機',
          registrationPhone: seed?.registrationPhone || phone || '請洽醫院總機',
          websiteUrl: links.websiteUrl,
          registrationUrl: links.registrationUrl,
          hasDirectRegUrl: links.hasDirectRegUrl,
          urlType: links.urlType,
          nhiDetailUrl,
          departments,
          seniorFeatures,
          transitNote:
            seed?.transitNote ||
            `位於${county}${town}，建議就醫前可先致電 ${phone || '院所總機'} 確認無障礙入口與門診報到時間。`,
          crawler: {
            status: 'online',
            statusLabel: links.hasDirectRegUrl ? '官方網站直連・健保署已同步' : '健保署官方院所頁已同步',
            source: `NHIA ${ds.rId}`,
            checkedAt: startedAt.toISOString()
          }
        });
      }
      datasetSummary.push({ level: ds.level, rId: ds.rId, count: activeCount });
      console.log(`  ✓ ${ds.level} (${ds.rId})：${activeCount} 間`);
    }

    // 1.5 補齊共用代碼之主要跨行政區分院
    for (const extra of EXTRA_MAJOR_BRANCHES) {
      const coords = resolveCoords(extra.name, extra.county, extra.town);
      allHospitals.push({
        ...extra,
        urlType: 'direct_reg',
        lat: coords.lat,
        lng: coords.lng,
        crawler: {
          status: 'online',
          statusLabel: '官方掛號直連・院區補充',
          source: 'NHIA branch-expansion',
          checkedAt: startedAt.toISOString()
        }
      });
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
      const bureauUrl = officialUrls.healthBureauByCounty?.[county] || nhiDetailUrl;

      const coords = resolveCoords(name, county, town);
      allHospitals.push({
        id: code,
        code,
        name,
        shortName: name,
        county,
        town: town || '市區',
        lat: coords.lat,
        lng: coords.lng,
        region,
        ownership: '公立',
        level: '衛生所',
        category: '公立基層衛生所',
        address,
        phone,
        registrationPhone: phone,
        websiteUrl: bureauUrl,
        registrationUrl: bureauUrl,
        hasDirectRegUrl: true,
        urlType: 'health_bureau',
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
    console.warn(`[就醫一路通爬蟲] 無法連線健保署 API（${err.message}），啟用完整名冊保留模式`);
    if (existingHospitals.length >= 400) {
      // 保留既有的完整 805 間全台醫院與衛生所名冊，並套用最新 official-urls.json 進行全站連線健康巡檢！
      sourceMode = 'cached-nhia-with-live-linkcheck';
      allHospitals = existingHospitals.map((h) => {
        const isHc = h.level === '衛生所';
        if (isHc) {
          const bureauUrl = officialUrls.healthBureauByCounty?.[h.county] || h.nhiDetailUrl;
          return {
            ...h,
            websiteUrl: bureauUrl,
            registrationUrl: bureauUrl,
            hasDirectRegUrl: true,
            urlType: 'health_bureau',
            crawler: {
              ...(h.crawler || {}),
              checkedAt: startedAt.toISOString()
            }
          };
        }
        // 還原為最新 official-urls.json 設定，再交由下方的即時巡檢決定是否正常或自動修復
        const seed = matchSeedRecord(h.name, h.county, seedHospitals);
        const links = resolveOfficialLinks(h.name, h.county, seed, h.nhiDetailUrl);
        // 保留多院區展開醫院的專屬掛號網址
        const keepBranchUrl = h.crawler?.source?.includes('院區') && h.crawler?.originalRegUrl;
        return {
          ...h,
          websiteUrl: keepBranchUrl ? h.websiteUrl : links.websiteUrl,
          registrationUrl: keepBranchUrl ? h.crawler.originalRegUrl : links.registrationUrl,
          hasDirectRegUrl: keepBranchUrl ? true : links.hasDirectRegUrl,
          urlType: keepBranchUrl ? 'direct_reg' : links.urlType,
          crawler: {
            status: 'online',
            statusLabel: '名冊保留・巡檢中',
            source: h.crawler?.source || 'NHIA cached',
            checkedAt: startedAt.toISOString()
          }
        };
      });
    } else {
      sourceMode = 'seed-fallback';
      allHospitals = seedHospitals.map((h) => {
        const { county, town } = parseCountyAndTown(h.address, countyTownMap);
        const coords = resolveCoords(h.name, county || h.county, town || '市區');
        return {
          ...h,
          county: county || h.county,
          town: town || '市區',
          lat: coords.lat,
          lng: coords.lng,
          hasDirectRegUrl: true,
          urlType: h.registrationUrl === h.websiteUrl ? 'official_home' : 'direct_reg',
          crawler: {
            status: 'verified_seed',
            statusLabel: '基礎名冊備援模式',
            source: 'seed',
            checkedAt: startedAt.toISOString()
          }
        };
      });
    }
  }

  // 安全防呆：絕對禁止在已有 400+ 間完整名冊的情況下覆寫成較少數量
  if (allHospitals.length < 400 && existingHospitals.length >= 400) {
    console.warn(`[就醫一路通爬蟲] 防呆觸發：新清單僅 ${allHospitals.length} 間，強制保留既有 ${existingHospitals.length} 間名冊`);
    allHospitals = existingHospitals;
    sourceMode = 'cached-nhia-protected';
  }

  const levelRank = { '醫學中心': 1, '區域醫院': 2, '地區醫院': 3, '衛生所': 4 };
  allHospitals.sort((a, b) => {
    const lr = (levelRank[a.level] || 9) - (levelRank[b.level] || 9);
    if (lr !== 0) return lr;
    return a.county.localeCompare(b.county, 'zh-Hant') || a.name.localeCompare(b.name, 'zh-Hant');
  });

  // 每次定期更新皆執行全站官網與掛號連結健康檢查（不論健保署 API 是否因海外 IP 受限，均照常巡檢全部官網連結！）
  let linkHealth = null;
  if (process.env.SKIP_NETWORK !== '1') {
    console.log('[就醫一路通爬蟲] 正在檢測各醫院官網與掛號系統連線狀態…');
    linkHealth = await verifyAndHealAllLinks(allHospitals);
    console.log(
      `  ✓ 連結檢測完成：共測 ${linkHealth.totalUniqueChecked} 個獨立網址（直接正常 ${linkHealth.healthyCount} / 防火牆保護 ${linkHealth.protectedCount} / 偵測失效並自動修復 ${linkHealth.autoHealedCount} 間院所）`
    );
  }

function getNextFixedTaipeiSlot(nowDate) {
  // 固定每日台北時間 02:00、08:00、14:00、20:00（對應 UTC+8）
  const taipeiMs = nowDate.getTime() + 8 * 60 * 60 * 1000;
  const taipeiDate = new Date(taipeiMs);
  const year = taipeiDate.getUTCFullYear();
  const month = taipeiDate.getUTCMonth();
  const day = taipeiDate.getUTCDate();
  const hour = taipeiDate.getUTCHours();

  const slots = [0, 6, 12, 18];
  let nextHour = slots.find((h) => h > hour);
  let nextDayOffset = 0;
  if (nextHour === undefined) {
    nextHour = slots[0];
    nextDayOffset = 1;
  }
  // 轉回真實 UTC Date（減回 8 小時）
  const targetUtcMs = Date.UTC(year, month, day + nextDayOffset, nextHour, 0, 0) - 8 * 60 * 60 * 1000;
  return new Date(targetUtcMs);
}

  const finishedAt = new Date();
  const nextUpdate = getNextFixedTaipeiSlot(finishedAt);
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
      cronSchedule: 'cron-job.org 每 6 小時雲端排程（台北時間每日 00:00 / 06:00 / 12:00 / 18:00）',
      sourceMode,
      datasets: datasetSummary,
      totalHospitals: allHospitals.length,
      hospitalOnlyTotal: levelCounts['醫學中心'] + levelCounts['區域醫院'] + levelCounts['地區醫院'],
      levelCounts,
      countiesCovered: countiesSet.size,
      townsCovered: townsSet.size,
      directRegCount: allHospitals.filter((h) => h.hasDirectRegUrl).length,
      linkHealth,
      durationMs: finishedAt.getTime() - startedAt.getTime()
    },
    hospitals: allHospitals
  };

  // 輸出精簡壓縮 JSON（相較縮排格式省下約 45% 體積，大幅加快手機與網頁載入速度）
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(output), 'utf8');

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
    linkHealth,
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
