// 銀齡醫路通 — 內政部標準圖資（TopoJSON）台灣 22 縣市與 368 鄉鎮市區可放大互動地圖模組
// 零外部相依，內建精準 TopoJSON 解碼與等比例麥卡托自動投影，支援「全台灣總覽」與「縣市行政區放大檢視」

export const REGIONS = [
  { name: '北區', counties: ['基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣'] },
  { name: '中區', counties: ['苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣'] },
  { name: '南區', counties: ['嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣'] },
  { name: '東區', counties: ['宜蘭縣', '花蓮縣', '臺東縣'] },
  { name: '離島', counties: ['澎湖縣', '金門縣', '連江縣'] }
];

const INSET_COUNTIES = ['連江縣', '金門縣', '澎湖縣'];

function normalizeCounty(name = '') {
  return String(name).trim().replace(/^台/, '臺');
}

/* ---------- 輕量級 TopoJSON 解碼器 ---------- */
function decodeArcs(topology) {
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

function stitchRing(arcIndices, decodedArcs) {
  const ring = [];
  for (const idx of arcIndices) {
    const pts = idx < 0 ? [...decodedArcs[~idx]].reverse() : decodedArcs[idx];
    for (let i = 0; i < pts.length; i++) {
      if (ring.length > 0 && i === 0) continue; // 避免接合點重複
      ring.push(pts[i]);
    }
  }
  return ring;
}

function geometryToPolygons(geom, decodedArcs) {
  if (geom.type === 'Polygon') {
    return [geom.arcs.map((ringIdx) => stitchRing(ringIdx, decodedArcs))];
  }
  if (geom.type === 'MultiPolygon') {
    return geom.arcs.map((poly) => poly.map((ringIdx) => stitchRing(ringIdx, decodedArcs)));
  }
  return [];
}

/**
 * 過濾遠離本島極端外礁（例如高雄市東沙／南沙、宜蘭釣魚台、基隆彭佳嶼），
 * 讓本島縣市放大時能漂亮佔滿畫布，不會被數百公里外的小島拉遠視角。
 */
function filterRemoteIslets(countyName, polygons) {
  const filtered = polygons.filter((poly) => {
    const outer = poly[0];
    if (!outer || outer.length === 0) return false;
    let lonSum = 0;
    let latSum = 0;
    for (const [lon, lat] of outer) {
      lonSum += lon;
      latSum += lat;
    }
    const lon = lonSum / outer.length;
    const lat = latSum / outer.length;

    if (countyName === '高雄市' && lat < 21.8) return false; // 排除東沙／南沙群島
    if (countyName === '宜蘭縣' && lon > 122.15) return false; // 排除釣魚台列嶼
    if (countyName === '基隆市' && lat > 25.32) return false; // 排除北方三島極遠外礁
    if (countyName === '屏東縣' && lat < 21.8) return false;
    return true;
  });
  return filtered.length > 0 ? filtered : polygons;
}

function mercatorY(lat) {
  const rad = (lat * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function getPolygonsBounds(polygonsList) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const polygons of polygonsList) {
    for (const poly of polygons) {
      for (const ring of poly) {
        for (const [lon, lat] of ring) {
          const x = (lon * Math.PI) / 180;
          const y = mercatorY(lat);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

function createProjector(bounds, box) {
  const { minX, maxX, minY, maxY } = bounds;
  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min(box.w / spanX, box.h / spanY);
  const offsetX = box.x + (box.w - spanX * scale) / 2;
  const offsetY = box.y + (box.h - spanY * scale) / 2;

  return ([lon, lat]) => {
    const mx = (lon * Math.PI) / 180;
    const my = mercatorY(lat);
    const px = offsetX + (mx - minX) * scale;
    const py = offsetY + (maxY - my) * scale;
    return [px, py];
  };
}

function polygonsToSvgPath(polygons, project) {
  const parts = [];
  for (const poly of polygons) {
    for (const ring of poly) {
      if (ring.length < 2) continue;
      let d = '';
      for (let i = 0; i < ring.length; i++) {
        const [x, y] = project(ring[i]);
        d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      }
      d += 'Z';
      parts.push(d);
    }
  }
  return parts.join(' ');
}

// 取得最大多邊形（主區塊）的中心點與寬度，用於安放精準文字標籤
function getLargestPolygonCenter(polygons, project) {
  let best = null;
  let bestArea = -1;

  for (const poly of polygons) {
    const ring = poly[0];
    if (!ring || ring.length < 3) continue;
    const pts = ring.map(project);

    let area = 0;
    let cx = 0;
    let cy = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      const cross = x0 * y1 - x1 * y0;
      area += cross;
      cx += (x0 + x1) * cross;
      cy += (y0 + y1) * cross;
      if (x0 < minX) minX = x0;
      if (x0 > maxX) maxX = x0;
      if (y0 < minY) minY = y0;
      if (y0 > maxY) maxY = y0;
    }

    const absArea = Math.abs(area) / 2;
    if (absArea > bestArea) {
      bestArea = absArea;
      const validCentroid = Math.abs(area) > 1e-4;
      best = {
        x: validCentroid ? cx / (3 * area) : (minX + maxX) / 2,
        y: validCentroid ? cy / (3 * area) : (minY + maxY) / 2,
        w: maxX - minX,
        h: maxY - minY,
        area: absArea
      };
    }
  }
  return best;
}

// 依據醫院數量回傳溫和的淺藍漸層色
function getChoroplethClass(count) {
  if (count <= 0) return 'choropleth-0';
  if (count <= 5) return 'choropleth-1';
  if (count <= 15) return 'choropleth-2';
  if (count <= 35) return 'choropleth-3';
  return 'choropleth-4';
}

/* ---------- 載入並快取內政部圖資 ---------- */
let cachedAtlas = null;

export async function loadTaiwanAtlas() {
  if (cachedAtlas) return cachedAtlas;
  const res = await fetch('./data/geo/towns-10t.json');
  if (!res.ok) throw new Error(`無法載入台灣地圖圖資 (HTTP ${res.status})`);
  const topo = await res.json();
  const decodedArcs = decodeArcs(topo);

  const counties = topo.objects.counties.geometries.map((g) => {
    const county = normalizeCounty(g.properties.COUNTYNAME);
    const rawPolys = geometryToPolygons(g, decodedArcs);
    return {
      county,
      polygons: filterRemoteIslets(county, rawPolys)
    };
  });

  const townsByCounty = {};
  for (const g of topo.objects.towns.geometries) {
    const county = normalizeCounty(g.properties.COUNTYNAME);
    const town = String(g.properties.TOWNNAME || '').trim();
    const rawPolys = geometryToPolygons(g, decodedArcs);
    const polygons = filterRemoteIslets(county, rawPolys);
    if (!townsByCounty[county]) townsByCounty[county] = [];
    townsByCounty[county].push({ county, town, polygons });
  }

  cachedAtlas = { counties, townsByCounty };
  return cachedAtlas;
}

/**
 * 渲染全台灣 22 縣市地圖（或已選縣市的行政區放大地圖）
 * 注意：所有懸停資訊都透過 onHoverInfo 回呼更新在「地圖外獨立資訊列」，絕不遮擋地圖！
 */
export function renderTaiwanGeoMap(container, {
  atlas,
  selectedCounty,
  selectedTown,
  countyCounts,
  townCounts,
  onSelectCounty,
  onSelectTown,
  onHoverInfo
}) {
  const ns = 'http://www.w3.org/2000/svg';
  container.innerHTML = '';

  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 460 560');
  svg.setAttribute('class', 'taiwan-svg');
  svg.setAttribute('role', 'img');

  /* ===== 模式 B：縣市放大地圖（顯示各鄉鎮市區） ===== */
  if (selectedCounty && atlas.townsByCounty[selectedCounty]) {
    const towns = atlas.townsByCounty[selectedCounty];
    svg.setAttribute('aria-label', `${selectedCounty} 各行政區放大地圖`);

    const bounds = getPolygonsBounds(towns.map((t) => t.polygons));
    const project = createProjector(bounds, { x: 24, y: 24, w: 412, h: 512 });

    const shapesGroup = document.createElementNS(ns, 'g');
    const labelsGroup = document.createElementNS(ns, 'g');

    // 依面積決定哪些行政區直接顯示常駐文字（避免極密區域文字重疊）
    towns.forEach((t) => {
      const count = townCounts[t.town] || 0;
      const isSelected = selectedTown === t.town;
      const d = polygonsToSvgPath(t.polygons, project);
      const center = getLargestPolygonCenter(t.polygons, project);

      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute(
        'class',
        `map-shape town-shape ${getChoroplethClass(count)}${isSelected ? ' is-selected' : ''}`
      );
      path.setAttribute('tabindex', '0');
      path.setAttribute('role', 'button');
      path.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      path.setAttribute('aria-label', `${selectedCounty}${t.town}，符合 ${count} 間醫院`);

      const notifyHover = () => {
        onHoverInfo({
          title: `${selectedCounty}・${t.town}`,
          detail: count > 0 ? `符合 ${count} 間醫院（點擊篩選此行政區）` : '此行政區目前無符合條件醫院'
        });
      };

      path.addEventListener('mouseenter', notifyHover);
      path.addEventListener('focus', notifyHover);
      path.addEventListener('mouseleave', () => onHoverInfo(null));
      path.addEventListener('blur', () => onHoverInfo(null));
      path.addEventListener('click', () => onSelectTown(t.town));
      path.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectTown(t.town);
        }
      });

      shapesGroup.appendChild(path);

      // 在面積足夠或有醫院／已選取的行政區顯示清楚區名
      if (center && (center.w >= 26 || isSelected || (count > 0 && center.w >= 18))) {
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', center.x.toFixed(1));
        text.setAttribute('y', (center.y + 3).toFixed(1));
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('class', `map-label town-label${isSelected ? ' is-selected' : ''}`);
        text.textContent = t.town;
        labelsGroup.appendChild(text);

        if (count > 0 && center.h >= 28) {
          const countText = document.createElementNS(ns, 'text');
          countText.setAttribute('x', center.x.toFixed(1));
          countText.setAttribute('y', (center.y + 15).toFixed(1));
          countText.setAttribute('text-anchor', 'middle');
          countText.setAttribute('class', `map-count-label${isSelected ? ' is-selected' : ''}`);
          countText.textContent = `${count}間`;
          labelsGroup.appendChild(countText);
        }
      }
    });

    svg.appendChild(shapesGroup);
    svg.appendChild(labelsGroup);
    container.appendChild(svg);
    return;
  }

  /* ===== 模式 A：全台灣 22 縣市總覽地圖 ===== */
  svg.setAttribute('aria-label', '全台灣 22 縣市標準互動地圖');

  const mainCounties = atlas.counties.filter((c) => !INSET_COUNTIES.includes(c.county));
  const mainBounds = getPolygonsBounds(mainCounties.map((c) => c.polygons));
  const mainProject = createProjector(mainBounds, { x: 130, y: 18, w: 314, h: 524 });

  const insetFramesGroup = document.createElementNS(ns, 'g');
  const shapesGroup = document.createElementNS(ns, 'g');
  const labelsGroup = document.createElementNS(ns, 'g');

  // 本島 19 縣市
  const labelOffsets = {
    '臺北市': { dx: 0, dy: -2 },
    '新北市': { dx: 6, dy: 16 },
    '基隆市': { dx: 14, dy: -8 },
    '新竹市': { dx: -14, dy: -2 },
    '嘉義市': { dx: -14, dy: -2 }
  };

  mainCounties.forEach((c) => {
    const count = countyCounts[c.county] || 0;
    const d = polygonsToSvgPath(c.polygons, mainProject);
    const center = getLargestPolygonCenter(c.polygons, mainProject);

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', `map-shape county-shape ${getChoroplethClass(count)}`);
    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    path.setAttribute('aria-label', `${c.county}，符合 ${count} 間醫院，點擊放大顯示各行政區`);

    const notifyHover = () => {
      onHoverInfo({
        title: c.county,
        detail: `符合 ${count} 間醫院（點擊放大查看各行政區）`
      });
    };

    path.addEventListener('mouseenter', notifyHover);
    path.addEventListener('focus', notifyHover);
    path.addEventListener('mouseleave', () => onHoverInfo(null));
    path.addEventListener('blur', () => onHoverInfo(null));
    path.addEventListener('click', () => onSelectCounty(c.county));
    path.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectCounty(c.county);
      }
    });

    shapesGroup.appendChild(path);

    if (center) {
      const off = labelOffsets[c.county] || { dx: 0, dy: 0 };
      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', (center.x + off.dx).toFixed(1));
      text.setAttribute('y', (center.y + off.dy + 3).toFixed(1));
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', 'map-label county-label');
      text.textContent = c.county.replace(/[縣市]$/, '');
      labelsGroup.appendChild(text);
    }
  });

  // 左側離島標準圖資視窗（連江、金門、澎湖）
  const insetSpecs = [
    { county: '連江縣', title: '連江 (馬祖)', box: { x: 14, y: 30, w: 102, h: 92 } },
    { county: '金門縣', title: '金門縣', box: { x: 14, y: 140, w: 102, h: 96 } },
    { county: '澎湖縣', title: '澎湖縣', box: { x: 14, y: 254, w: 102, h: 122 } }
  ];

  insetSpecs.forEach((spec) => {
    const item = atlas.counties.find((c) => c.county === spec.county);
    if (!item) return;
    const count = countyCounts[spec.county] || 0;

    const frame = document.createElementNS(ns, 'rect');
    frame.setAttribute('x', spec.box.x);
    frame.setAttribute('y', spec.box.y);
    frame.setAttribute('width', spec.box.w);
    frame.setAttribute('height', spec.box.h);
    frame.setAttribute('rx', '12');
    frame.setAttribute('class', 'inset-frame');

    const notifyHover = () => {
      onHoverInfo({
        title: spec.county,
        detail: `符合 ${count} 間醫院（點擊放大查看各鄉鎮）`
      });
    };

    frame.addEventListener('mouseenter', notifyHover);
    frame.addEventListener('mouseleave', () => onHoverInfo(null));
    frame.addEventListener('click', () => onSelectCounty(spec.county));
    insetFramesGroup.appendChild(frame);

    const innerBounds = getPolygonsBounds([item.polygons]);
    const insetProject = createProjector(innerBounds, {
      x: spec.box.x + 12,
      y: spec.box.y + 10,
      w: spec.box.w - 24,
      h: spec.box.h - 34
    });

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', polygonsToSvgPath(item.polygons, insetProject));
    path.setAttribute('class', `map-shape county-shape ${getChoroplethClass(count)}`);
    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    path.setAttribute('aria-label', `${spec.county}，符合 ${count} 間醫院，點擊放大`);
    path.addEventListener('mouseenter', notifyHover);
    path.addEventListener('focus', notifyHover);
    path.addEventListener('mouseleave', () => onHoverInfo(null));
    path.addEventListener('blur', () => onHoverInfo(null));
    path.addEventListener('click', () => onSelectCounty(spec.county));
    path.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectCounty(spec.county);
      }
    });
    shapesGroup.appendChild(path);

    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('x', (spec.box.x + spec.box.w / 2).toFixed(1));
    lbl.setAttribute('y', (spec.box.y + spec.box.h - 8).toFixed(1));
    lbl.setAttribute('text-anchor', 'middle');
    lbl.setAttribute('class', 'map-label inset-title-label');
    lbl.textContent = `${spec.title} (${count})`;
    labelsGroup.appendChild(lbl);
  });

  svg.appendChild(insetFramesGroup);
  svg.appendChild(shapesGroup);
  svg.appendChild(labelsGroup);
  container.appendChild(svg);
}
