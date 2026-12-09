// 互動式台灣 22 縣市地圖模組（等比例地理投影 SVG + 離島視窗 + 縣市快選）

export const REGIONS = [
  {
    name: '北區',
    counties: ['基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣']
  },
  {
    name: '中區',
    counties: ['苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣']
  },
  {
    name: '南區',
    counties: ['嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣']
  },
  {
    name: '東區',
    counties: ['宜蘭縣', '花蓮縣', '臺東縣']
  },
  {
    name: '離島',
    counties: ['澎湖縣', '金門縣', '連江縣']
  }
];

// 以台灣經緯度地理比例繪製之 22 縣市向量路徑（viewBox: 0 0 430 560）
// 投影基準：x = 120 + (lon - 120.0) * 135, y = 22 + (25.35 - lat) * 147
export const TAIWAN_COUNTY_PATHS = [
  {
    county: '基隆市',
    region: '北區',
    labelX: 356,
    labelY: 46,
    d: 'M347,53 L355,48 L363,52 L364,61 L356,66 L347,62 Z'
  },
  {
    county: '臺北市',
    region: '北區',
    labelX: 325,
    labelY: 64,
    d: 'M321,54 L334,52 L341,60 L338,73 L325,75 L319,65 Z'
  },
  {
    county: '新北市',
    region: '北區',
    labelX: 332,
    labelY: 96,
    d: 'M316,32 L334,34 L348,45 L366,53 L389,73 L384,84 L365,86 L354,100 L337,114 L320,104 L305,88 L295,69 L307,50 Z M321,54 L319,65 L325,75 L338,73 L341,60 L334,52 Z M347,53 L347,62 L356,66 L364,61 L363,52 L355,48 Z'
  },
  {
    county: '桃園市',
    region: '北區',
    labelX: 286,
    labelY: 88,
    d: 'M271,69 L295,69 L305,88 L320,104 L322,126 L305,127 L294,108 L272,96 L259,82 Z'
  },
  {
    county: '新竹縣',
    region: '北區',
    labelX: 282,
    labelY: 126,
    d: 'M253,89 L259,82 L272,96 L294,108 L305,127 L303,146 L284,151 L266,138 L256,122 L263,111 L262,99 Z'
  },
  {
    county: '新竹市',
    region: '北區',
    labelX: 242,
    labelY: 108,
    d: 'M243,96 L253,89 L262,99 L263,111 L252,119 L241,110 Z'
  },
  {
    county: '苗栗縣',
    region: '中區',
    labelX: 256,
    labelY: 158,
    d: 'M241,110 L252,119 L256,122 L266,138 L284,151 L293,167 L279,182 L254,181 L229,173 L219,154 L228,131 Z'
  },
  {
    county: '臺中市',
    region: '中區',
    labelX: 252,
    labelY: 204,
    d: 'M219,173 L254,181 L279,182 L293,167 L315,176 L317,199 L297,212 L272,216 L248,224 L214,225 L200,206 L207,184 Z'
  },
  {
    county: '彰化縣',
    region: '中區',
    labelX: 205,
    labelY: 248,
    d: 'M197,213 L214,225 L234,234 L235,256 L225,274 L196,276 L177,264 L182,237 Z'
  },
  {
    county: '南投縣',
    region: '中區',
    labelX: 266,
    labelY: 266,
    d: 'M234,234 L248,224 L272,216 L297,212 L308,224 L300,256 L293,294 L277,315 L254,307 L237,285 L225,274 L235,256 Z'
  },
  {
    county: '雲林縣',
    region: '中區',
    labelX: 194,
    labelY: 294,
    d: 'M177,264 L196,276 L225,274 L237,285 L238,303 L217,312 L182,316 L162,306 L165,281 Z'
  },
  {
    county: '嘉義縣',
    region: '南區',
    labelX: 215,
    labelY: 332,
    d: 'M162,306 L182,316 L217,312 L238,303 L254,307 L260,334 L244,352 L212,352 L176,350 L158,334 Z M194,322 L193,335 L209,336 L211,323 Z'
  },
  {
    county: '嘉義市',
    region: '南區',
    labelX: 202,
    labelY: 330,
    d: 'M194,322 L211,323 L209,336 L193,335 Z'
  },
  {
    county: '臺南市',
    region: '南區',
    labelX: 184,
    labelY: 382,
    d: 'M158,334 L176,350 L212,352 L228,366 L224,394 L203,412 L174,414 L152,395 L146,367 Z'
  },
  {
    county: '高雄市',
    region: '南區',
    labelX: 214,
    labelY: 422,
    d: 'M203,412 L224,394 L228,366 L244,352 L260,334 L277,336 L274,368 L258,399 L244,432 L224,462 L198,468 L178,444 L174,414 Z'
  },
  {
    county: '屏東縣',
    region: '南區',
    labelX: 235,
    labelY: 486,
    d: 'M198,468 L224,462 L244,432 L259,432 L263,465 L259,500 L264,528 L249,540 L235,532 L232,508 L215,491 Z'
  },
  {
    county: '宜蘭縣',
    region: '東區',
    labelX: 344,
    labelY: 138,
    d: 'M320,104 L337,114 L354,100 L365,86 L384,84 L375,112 L372,140 L365,168 L345,180 L315,176 L303,146 L305,127 L322,126 Z'
  },
  {
    county: '花蓮縣',
    region: '東區',
    labelX: 325,
    labelY: 266,
    d: 'M315,176 L345,180 L365,168 L359,205 L350,248 L338,295 L322,340 L297,344 L277,336 L277,315 L293,294 L300,256 L308,224 L317,199 Z'
  },
  {
    county: '臺東縣',
    region: '東區',
    labelX: 294,
    labelY: 405,
    d: 'M277,336 L297,344 L322,340 L317,378 L302,418 L280,456 L263,465 L259,432 L244,432 L258,399 L274,368 Z'
  },
  // 離島專區（左側獨立框）
  {
    county: '連江縣',
    region: '離島',
    isInset: true,
    insetBox: { x: 18, y: 28, w: 94, h: 64 },
    labelX: 65,
    labelY: 81,
    d: 'M42,46 L56,42 L61,51 L48,57 Z M68,40 L84,41 L82,53 L69,51 Z M58,59 L70,57 L71,65 L59,66 Z'
  },
  {
    county: '金門縣',
    region: '離島',
    isInset: true,
    insetBox: { x: 18, y: 112, w: 94, h: 68 },
    labelX: 65,
    labelY: 169,
    d: 'M34,136 L44,131 L48,144 L36,147 Z M52,131 L76,125 L94,133 L91,148 L72,146 L56,151 L49,141 Z'
  },
  {
    county: '澎湖縣',
    region: '離島',
    isInset: true,
    insetBox: { x: 18, y: 204, w: 94, h: 86 },
    labelX: 65,
    labelY: 279,
    d: 'M56,220 L70,217 L75,229 L63,234 Z M47,236 L60,235 L62,248 L48,251 Z M66,238 L81,236 L83,253 L68,255 Z M56,257 L68,257 L66,268 L54,266 Z'
  }
];

/**
 * 渲染互動式台灣 SVG 地圖
 */
export function renderTaiwanMap(container, { hospitalCounts, selectedCounty, onSelectCounty }) {
  const ns = 'http://www.w3.org/2000/svg';
  container.innerHTML = '';

  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 430 560');
  svg.setAttribute('class', 'taiwan-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '台灣 22 縣市互動醫院查詢地圖');

  // 離島標題說明
  const insetGroup = document.createElementNS(ns, 'g');
  insetGroup.setAttribute('class', 'inset-boxes');

  TAIWAN_COUNTY_PATHS.filter((c) => c.isInset).forEach((item) => {
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', item.insetBox.x);
    rect.setAttribute('y', item.insetBox.y);
    rect.setAttribute('width', item.insetBox.w);
    rect.setAttribute('height', item.insetBox.h);
    rect.setAttribute('rx', '12');
    rect.setAttribute('class', `inset-frame${selectedCounty === item.county ? ' is-selected' : ''}`);
    rect.dataset.county = item.county;
    rect.addEventListener('click', () => onSelectCounty(item.county));
    insetGroup.appendChild(rect);
  });
  svg.appendChild(insetGroup);

  const mapGroup = document.createElementNS(ns, 'g');
  mapGroup.setAttribute('class', 'counties-layer');

  const labelsGroup = document.createElementNS(ns, 'g');
  labelsGroup.setAttribute('class', 'labels-layer');

  // Tooltip 元素
  const tooltip = document.createElement('div');
  tooltip.className = 'map-tooltip';
  tooltip.setAttribute('aria-hidden', 'true');

  TAIWAN_COUNTY_PATHS.forEach((item) => {
    const count = hospitalCounts[item.county] || 0;
    const isSelected = selectedCounty === item.county;

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', item.d);
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute(
      'class',
      `county-shape${isSelected ? ' is-selected' : ''}${count > 0 ? ' has-hospitals' : ' no-hospitals'}`
    );
    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    path.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    path.setAttribute('aria-label', `${item.county}，目前篩選符合 ${count} 間醫院`);
    path.dataset.county = item.county;

    const showTip = (evt) => {
      tooltip.innerHTML = `<strong>${item.county}</strong><span>符合 ${count} 間醫院（點擊篩選）</span>`;
      tooltip.classList.add('visible');
      if (evt && evt.clientX) {
        const rect = container.getBoundingClientRect();
        const x = Math.min(Math.max(evt.clientX - rect.left + 14, 12), rect.width - 170);
        const y = Math.max(evt.clientY - rect.top - 52, 8);
        tooltip.style.left = `${x}px`;
        tooltip.style.top = `${y}px`;
      } else {
        tooltip.style.left = '16px';
        tooltip.style.top = '16px';
      }
    };

    const hideTip = () => {
      tooltip.classList.remove('visible');
    };

    path.addEventListener('mouseenter', showTip);
    path.addEventListener('mousemove', showTip);
    path.addEventListener('mouseleave', hideTip);
    path.addEventListener('focus', () => showTip(null));
    path.addEventListener('blur', hideTip);

    path.addEventListener('click', () => onSelectCounty(item.county));
    path.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectCounty(item.county);
      }
    });

    mapGroup.appendChild(path);

    // 離島與主要大縣市加上精簡標記
    const showLabelCounties = new Set([
      '臺北市', '新北市', '桃園市', '臺中市', '臺南市', '高雄市',
      '宜蘭縣', '花蓮縣', '臺東縣', '南投縣', '屏東縣',
      '澎湖縣', '金門縣', '連江縣'
    ]);
    if (showLabelCounties.has(item.county)) {
      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', item.labelX);
      text.setAttribute('y', item.labelY);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', `map-label${isSelected ? ' is-selected' : ''}${item.isInset ? ' is-inset-label' : ''}`);
      text.textContent = item.county.replace(/[縣市]$/, '');
      labelsGroup.appendChild(text);
    }
  });

  svg.appendChild(mapGroup);
  svg.appendChild(labelsGroup);
  container.appendChild(svg);
  container.appendChild(tooltip);
}
