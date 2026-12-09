// 銀齡醫路通 — AI 症狀科別評估引擎（銀髮高齡友善分診模型）

export const SYMPTOM_CATEGORIES = [
  { id: 'all', label: '常見症狀' },
  { id: 'head', label: '頭腦與記憶' },
  { id: 'chest', label: '心肺與胸口' },
  { id: 'joint', label: '筋骨與關節' },
  { id: 'sense', label: '眼耳鼻喉' },
  { id: 'digest', label: '腸胃與代謝' },
  { id: 'urinary', label: '泌尿與皮膚' },
  { id: 'multi', label: '高齡多科整合' }
];

export const PRESET_SYMPTOMS = [
  { id: 'dizzy', label: '頭暈目眩、起身眼黑', category: 'head', icon: '💫', weights: { '神經內科': 4, '耳鼻喉科': 3, '心臟內科': 2, '高齡醫學科': 2 } },
  { id: 'memory', label: '記憶力衰退、常忘記剛說的事', category: 'head', icon: '🧠', weights: { '神經內科': 5, '高齡醫學科': 4, '精神科': 3 } },
  { id: 'numbness', label: '手腳發麻、走路不穩', category: 'head', icon: '🦶', weights: { '神經內科': 5, '骨科': 3, '復健科': 3 } },
  { id: 'headache', label: '反覆頭痛、太陽穴緊繃', category: 'head', icon: '🤕', weights: { '神經內科': 4, '家醫科': 3 } },

  { id: 'chest_tight', label: '胸悶、爬樓梯容易喘', category: 'chest', icon: '🫀', weights: { '心臟內科': 5, '胸腔內科': 4 } },
  { id: 'palpitation', label: '心悸、心跳忽快忽慢', category: 'chest', icon: '💓', weights: { '心臟內科': 5, '新陳代謝科': 2 } },
  { id: 'cough', label: '久咳不癒、有痰或氣喘', category: 'chest', icon: '🫁', weights: { '胸腔內科': 5, '耳鼻喉科': 2, '家醫科': 2 } },
  { id: 'bp_high', label: '血壓忽高忽低、控制不穩', category: 'chest', icon: '🩺', weights: { '心臟內科': 4, '家醫科': 4, '高齡醫學科': 3 } },

  { id: 'knee_pain', label: '膝蓋退化痠痛、上下樓無力', category: 'joint', icon: '🦵', weights: { '骨科': 5, '復健科': 4 } },
  { id: 'back_pain', label: '腰痠背痛、坐骨神經抽痛', category: 'joint', icon: '🦴', weights: { '骨科': 4, '復健科': 4, '神經內科': 2 } },
  { id: 'frozen_shoulder', label: '肩膀僵硬抬不起來、五十肩', category: 'joint', icon: '💪', weights: { '復健科': 5, '骨科': 4, '中醫科': 2 } },
  { id: 'fall_risk', label: '肌力下降、最近常差點跌倒', category: 'joint', icon: '🦯', weights: { '高齡醫學科': 5, '復健科': 4, '骨科': 2 } },

  { id: 'blur_vision', label: '視力模糊、畏光（疑似白內障）', category: 'sense', icon: '👁️', weights: { '眼科': 6 } },
  { id: 'dry_eye', label: '眼睛乾澀流淚、看線條扭曲', category: 'sense', icon: '👀', weights: { '眼科': 6 } },
  { id: 'hearing', label: '重聽聽不清楚、耳鳴嗡嗡叫', category: 'sense', icon: '👂', weights: { '耳鼻喉科': 6 } },
  { id: 'tooth', label: '假牙不合、咬東西牙齦痛', category: 'sense', icon: '🦷', weights: { '牙科': 6 } },

  { id: 'stomach', label: '胃食道逆流、脹氣、胃口差', category: 'digest', icon: '🍵', weights: { '腸胃肝膽科': 5, '家醫科': 3 } },
  { id: 'constipation', label: '長期便秘、排便習慣改變', category: 'digest', icon: '🥗', weights: { '腸胃肝膽科': 5, '高齡醫學科': 2 } },
  { id: 'diabetes', label: '血糖偏高、容易口渴疲倦', category: 'digest', icon: '🩸', weights: { '新陳代謝科': 6, '家醫科': 3 } },
  { id: 'edema', label: '雙腳水腫、泡泡尿', category: 'digest', icon: '💧', weights: { '腎臟內科': 6, '心臟內科': 3 } },

  { id: 'nocturia', label: '半夜頻尿、排尿困難或漏尿', category: 'urinary', icon: '🌙', weights: { '泌尿科': 6, '高齡醫學科': 2 } },
  { id: 'skin_itch', label: '皮膚乾燥發癢、長帶狀皰疹（皮蛇）', category: 'urinary', icon: '🧴', weights: { '皮膚科': 6, '家醫科': 2 } },

  { id: 'insomnia', label: '長期失眠、情緒低落或焦慮', category: 'multi', icon: '😴', weights: { '精神科': 5, '高齡醫學科': 3, '神經內科': 2 } },
  { id: 'polypharmacy', label: '同時吃很多科慢性病藥、想整合', category: 'multi', icon: '💊', weights: { '高齡醫學科': 7, '家醫科': 4 } }
];

// 自由輸入關鍵字規則庫
const TEXT_KEYWORDS = [
  { keywords: ['胸痛', '胸悶', '心悸', '心跳', '心律', '高血壓', '血壓'], weights: { '心臟內科': 5, '胸腔內科': 2 } },
  { keywords: ['咳嗽', '氣喘', '喘不過氣', '呼吸', '痰', '肺炎'], weights: { '胸腔內科': 5, '心臟內科': 2 } },
  { keywords: ['頭暈', '暈眩', '中風', '手抖', '巴金森', '失智', '健忘', '忘記', '記憶', '手麻', '腳麻', '頭痛'], weights: { '神經內科': 5, '高齡醫學科': 3 } },
  { keywords: ['膝蓋', '關節', '骨質疏鬆', '骨折', '腰痛', '背痛', '退化', '跌倒'], weights: { '骨科': 5, '復健科': 4 } },
  { keywords: ['復健', '五十肩', '僵硬', '肌肉無力', '肌少症', '拉傷', '痠痛'], weights: { '復健科': 5, '骨科': 3 } },
  { keywords: ['眼睛', '模糊', '白內障', '青光眼', '飛蚊', '黃斑部', '視力'], weights: { '眼科': 6 } },
  { keywords: ['耳朵', '耳鳴', '重聽', '聽力', '鼻塞', '流鼻水', '喉嚨', '吞嚥'], weights: { '耳鼻喉科': 6 } },
  { keywords: ['胃痛', '胃酸', '逆流', '脹氣', '拉肚子', '便秘', '肝', '膽', '食慾', '肚子痛'], weights: { '腸胃肝膽科': 5 } },
  { keywords: ['血糖', '糖尿病', '甲狀腺', '膽固醇', '三高', '體重'], weights: { '新陳代謝科': 6, '家醫科': 3 } },
  { keywords: ['水腫', '腎臟', '洗腎', '泡泡尿', '蛋白尿'], weights: { '腎臟內科': 6 } },
  { keywords: ['頻尿', '夜尿', '攝護腺', '漏尿', '尿失禁', '解尿', '血尿'], weights: { '泌尿科': 6 } },
  { keywords: ['皮膚', '發癢', '疹子', '皮蛇', '帶狀皰疹', '濕疹', '香港腳'], weights: { '皮膚科': 6 } },
  { keywords: ['失眠', '睡不著', '憂鬱', '焦慮', '心情', '幻覺'], weights: { '精神科': 5, '高齡醫學科': 2 } },
  { keywords: ['牙痛', '假牙', '牙周', '口腔', '拔牙'], weights: { '牙科': 6 } },
  { keywords: ['中醫', '針灸', '調理', '體質'], weights: { '中醫科': 5 } },
  { keywords: ['整合', '吃很多藥', '藥袋', '重複用藥', '老人', '高齡', '衰弱'], weights: { '高齡醫學科': 7, '家醫科': 3 } },
  { keywords: ['感冒', '發燒', '打疫苗', '健康檢查', '慢性病'], weights: { '家醫科': 5, '內科': 4 } }
];

// 緊急紅旗警訊關鍵字（建議立即 119 或急診）
const EMERGENCY_KEYWORDS = [
  '劇烈胸痛', '撕裂痛', '無法呼吸', '呼吸困難', '口齒不清', '嘴角歪斜',
  '單側無力', '昏倒', '意識不清', '叫不醒', '大量吐血', '大量出血', '休克'
];

export const DEPARTMENT_INFO = {
  '高齡醫學科': {
    summary: '專為 65 歲以上長輩設立的「整合性門診」，可一次評估多重慢性病、多重用藥、衰弱、跌倒與認知退化，減少跑多科領重複藥的辛苦。',
    levelAdvice: '建議優先選擇設有「高齡整合門診」的區域醫院或醫學中心。',
    prepTips: ['攜帶目前正在服用的所有藥袋或雲端藥歷清單', '記下最近一週的血壓或血糖數值', '建議由家屬陪同並整理最困擾的 2–3 個問題']
  },
  '心臟內科': {
    summary: '負責高血壓、胸悶心悸、心律不整、冠狀動脈疾病與心衰竭等心血管問題評估。',
    levelAdvice: '初診與穩定追蹤可至區域醫院；若需心導管或精密心臟檢查，建議選擇醫學中心。',
    prepTips: ['記錄近 7 天早晚血壓與脈搏', '穿著寬鬆好穿脫上衣，方便進行心電圖檢查', '記錄胸悶或心悸發作的頻率與持續時間']
  },
  '神經內科': {
    summary: '診治頭暈、記憶力衰退（失智症評估）、手腳麻木、步態不穩、巴金森氏症及腦中風預防。',
    levelAdvice: '若有記憶退化評估需求，推薦選擇設有「失智共照中心」的區域醫院或醫學中心。',
    prepTips: ['可請家人記錄長輩忘事或走路不穩的具體實例', '記下頭暈發作時是否伴隨天旋地轉或耳鳴', '攜帶過去曾做過的腦部影像或抽血報告']
  },
  '骨科': {
    summary: '診治退化性膝關節炎、腰椎退化、骨質疏鬆、骨折外傷與關節置換評估。',
    levelAdvice: '一般退化性疼痛可先至地區或區域醫院照 X 光評估；若需複雜關節手術再轉診醫學中心。',
    prepTips: ['穿著寬鬆長褲（方便醫師檢查膝蓋與關節活動度）', '攜帶過去骨質密度或 X 光檢查紀錄', '記下疼痛在「走路、上下樓或夜間」何時最明顯']
  },
  '復健科': {
    summary: '透過物理治療、職能治療、肌力訓練與輔具評估，改善五十肩、痠痛、中風後復健與預防肌少症。',
    levelAdvice: '復健通常需要每週定期回診，最推薦挑選「離家近、交通方便」的地區或區域醫院。',
    prepTips: ['穿著輕便彈性衣物與止滑運動鞋', '可主動向醫師詢問居家安全伸展運動與輔具建議']
  },
  '胸腔內科': {
    summary: '診治慢性咳嗽、氣喘、慢性阻塞性肺病（COPD）、肺部感染與走路易喘問題。',
    levelAdvice: '一般久咳與肺功能檢查可優先掛區域醫院或地區醫院胸腔科。',
    prepTips: ['記錄咳嗽已持續幾週、早晚何時較嚴重及痰液顏色', '若有使用吸入型藥物，請把噴劑帶去給醫師確認用法']
  },
  '腸胃肝膽科': {
    summary: '診治胃食道逆流、胃痛脹氣、消化不良、長期便秘、B/C 肝追蹤及大腸篩檢。',
    levelAdvice: '一般腸胃不適與定期腹部超音波，至區域或地區醫院即可獲得完善檢查。',
    prepTips: ['若預計當天可能做腹部超音波，可先詢問醫院是否需空腹', '觀察近期體重與排便顏色是否異常']
  },
  '新陳代謝科': {
    summary: '專精糖尿病、甲狀腺疾病、高血脂與骨質疏鬆等內分泌代謝慢性病管理。',
    levelAdvice: '慢性病需每 1–3 個月定期拿藥與抽血，建議就近選擇區域醫院或地區醫院穩定追蹤。',
    prepTips: ['攜帶居家血糖機紀錄本', '記下近期飲食習慣與足部是否有傷口']
  },
  '腎臟內科': {
    summary: '評估下肢水腫、泡泡尿、蛋白尿、腎功能衰退保護與電解質平衡。',
    levelAdvice: '建議選擇區域醫院以上腎臟內科，搭配衛教師建立護腎飲食計畫。',
    prepTips: ['務必攜帶所有止痛藥、中草藥或保健食品清單給醫師檢視', '記錄每日尿量變化與血壓']
  },
  '眼科': {
    summary: '診治白內障、青光眼、老花眼、乾眼症與老年性黃斑部病變。',
    levelAdvice: '初篩與點眼藥水追蹤可至鄰近區域／地區醫院；白內障手術兩者皆成熟完善。',
    prepTips: ['若可能需做散瞳眼底檢查，檢查後會暫時畏光模糊，請勿自行騎車開車並建議戴太陽眼鏡與家人陪同']
  },
  '耳鼻喉科': {
    summary: '診治老年性重聽、耳鳴、內耳不平衡暈眩、鼻過敏、咽喉異物感與吞嚥功能評估。',
    levelAdvice: '一般耳鼻喉與聽力檢查在地區或區域醫院即可快速完成。',
    prepTips: ['若有配戴助聽器，就診時請一併攜帶讓醫師與聽力師評估']
  },
  '泌尿科': {
    summary: '診治男性攝護腺肥大、夜尿頻尿、尿路結石、膀胱過動與銀髮漏尿困擾。',
    levelAdvice: '建議先至地區或區域醫院泌尿科檢查，無需因害羞延誤治療。',
    prepTips: ['可先記錄連續 2 天的喝水量與半夜起床上廁所次數（排尿日誌）']
  },
  '皮膚科': {
    summary: '診治冬季皮膚乾癢、濕疹、香港腳、慢性傷口與帶狀皰疹（皮蛇）。',
    levelAdvice: '疑似帶狀皰疹應於發病 72 小時內就近看診，地區或區域醫院即可即時給藥。',
    prepTips: ['可在患處剛出現時先用手機拍下清晰照片，方便醫師對照變化']
  },
  '精神科': {
    summary: '協助改善長期失眠、老年憂鬱、焦慮緊張、情緒波動與失智伴隨之睡眠行為困擾。',
    levelAdvice: '可選擇設有身心科或高齡精神科的區域醫院與醫學中心。',
    prepTips: ['記錄每天大約幾點入睡、半夜醒來幾次以及白天是否嗜睡']
  },
  '家醫科': {
    summary: '最適合「不確定該看哪一科」或「多項輕微症狀、成人健檢、疫苗接種」的第一站守門員！',
    levelAdvice: '依據分級醫療概念，建議優先就近掛號地區或區域醫院家醫科，必要時由醫師協助轉診。',
    prepTips: ['帶著健保卡與慢性病藥單，家醫科醫師會為您做整體初篩與分診']
  },
  '牙科': {
    summary: '處理活動假牙調整、缺牙重建、牙周病治療與高齡口腔照護，維持咀嚼與營養攝取。',
    levelAdvice: '建議選擇具無障礙診間的醫院牙科，特別是服用抗凝血劑或骨鬆藥物的長輩。',
    prepTips: ['務必告知牙醫師目前是否有服用「抗凝血藥」或施打「骨質疏鬆針劑」']
  },
  '中醫科': {
    summary: '透過中藥調理、針灸與推拿輔助改善關節痠痛、睡眠品質、腸胃消化與中風後調養。',
    levelAdvice: '推薦選擇大醫院附設之中醫部，能與西醫病歷互通、避免中西藥交互作用。',
    prepTips: ['請將西醫用藥清單一併提供給中醫師，確保用藥安全']
  },
  '內科': {
    summary: '綜合評估發燒、疲倦、體重減輕及一般內科慢性疾病。',
    levelAdvice: '適合於地區或區域醫院作為初步內科檢查門診。',
    prepTips: ['攜帶近期健康檢查報告與健保卡']
  }
};

/**
 * 執行 AI 症狀評估
 * @param {Object} input
 * @param {string[]} input.selectedSymptomIds
 * @param {string} input.freeText
 */
export function evaluateSymptoms({ selectedSymptomIds = [], freeText = '' }) {
  const cleanText = freeText.trim();
  const scores = {};
  const matchedLabels = [];
  const matchedCategories = new Set();

  // 1. 檢查緊急紅旗警訊
  const emergencyHits = EMERGENCY_KEYWORDS.filter((kw) => cleanText.includes(kw));
  const isEmergency = emergencyHits.length > 0;

  // 2. 累計點選的症狀權重
  selectedSymptomIds.forEach((id) => {
    const item = PRESET_SYMPTOMS.find((s) => s.id === id);
    if (!item) return;
    matchedLabels.push(item.label);
    matchedCategories.add(item.category);
    Object.entries(item.weights).forEach(([dept, w]) => {
      scores[dept] = (scores[dept] || 0) + w;
    });
  });

  // 3. 累計自由輸入文字關鍵字權重
  if (cleanText) {
    TEXT_KEYWORDS.forEach((rule) => {
      const hit = rule.keywords.some((kw) => cleanText.includes(kw));
      if (hit) {
        Object.entries(rule.weights).forEach(([dept, w]) => {
          scores[dept] = (scores[dept] || 0) + w;
        });
      }
    });
  }

  // 4. 銀髮跨系統多重症狀偵測：若涵蓋 >= 3 個不同身體系統，特別加權「高齡醫學科」
  const multiSystemDetected = matchedCategories.size >= 3 || selectedSymptomIds.length >= 4;
  if (multiSystemDetected) {
    scores['高齡醫學科'] = (scores['高齡醫學科'] || 0) + 6;
  }

  // 5. 排序得分
  const ranked = Object.entries(scores)
    .sort((a, b) => b[1] - a[1])
    .map(([dept, score]) => ({ dept, score }));

  // 若使用者輸入文字但未命中特定關鍵字，給予家醫科／高齡醫學科友善預設
  if (ranked.length === 0) {
    return {
      isEmergency,
      emergencyHits,
      primaryDept: '家醫科',
      secondaryDepts: ['高齡醫學科', '內科'],
      confidenceLabel: '初步引導建議',
      multiSystemDetected: false,
      matchedLabels,
      reasoning:
        cleanText
          ? `根據您描述的「${cleanText}」，目前症狀跨度較廣或尚未指向單一專科，建議先由【家醫科】或【高齡醫學科】進行整體初診評估，再由醫師協助安排精準轉診。`
          : '建議先選擇至少一項不適症狀，或簡單輸入身體狀況。',
      info: DEPARTMENT_INFO['家醫科']
    };
  }

  const primaryDept = ranked[0].dept;
  const secondaryDepts = ranked.slice(1, 3).map((r) => r.dept);
  const topScore = ranked[0].score;
  const confidenceLabel = topScore >= 6 ? '高度相符' : topScore >= 4 ? '中度相符' : '參考建議';

  const symptomText =
    matchedLabels.length > 0
      ? matchedLabels.slice(0, 3).join('、') + (matchedLabels.length > 3 ? ` 等 ${matchedLabels.length} 項症狀` : '')
      : `您輸入的「${cleanText.slice(0, 28)}${cleanText.length > 28 ? '…' : ''}」`;

  let reasoning = `綜合分析 ${symptomText}，系統優先建議您掛號【${primaryDept}】進行檢查。`;
  if (multiSystemDetected && primaryDept === '高齡醫學科') {
    reasoning = `您同時選取了跨越多個身體系統的不適（${symptomText}），對長輩來說分開跑多個門診既耗體力又容易重複領藥，強烈建議優先掛號【高齡醫學科（高齡整合門診）】由專科團隊一次整合評估！`;
  } else if (multiSystemDetected) {
    reasoning += ' 因您同時有多項不同部位不適，也建議留意醫院是否設有「高齡整合門診」，一次完成跨科評估更省力。';
  }

  return {
    isEmergency,
    emergencyHits,
    primaryDept,
    secondaryDepts,
    confidenceLabel,
    multiSystemDetected,
    matchedLabels,
    reasoning,
    info: DEPARTMENT_INFO[primaryDept] || DEPARTMENT_INFO['家醫科']
  };
}
