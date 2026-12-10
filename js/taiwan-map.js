// 就醫一路通 — 內政部標準圖資（TopoJSON）台灣 22 縣市與 368 鄉鎮市區大尺寸可放大互動地圖
// 零外部相依，專為長輩加大台灣本島比例與字體清晰度，支援點擊縣市放大至各行政區

export const REGIONS = [
  { name: '北區', counties: ['基隆市', '臺北市', '新北市', '桃園市', '新竹市', '新竹縣'] },
  { name: '中區', counties: ['苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣'] },
  { name: '南區', counties: ['嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣'] },
  { name: '東區', counties: ['宜蘭縣', '花蓮縣', '臺東縣'] },
  { name: '離島', counties: ['澎湖縣', '金門縣', '連江縣'] }
];

const INSET_COUNTIES = ['連江縣', '金門縣', '澎湖縣'];

// 政府地圖常用之「第二層都會核心區放大」設定（解決山海幅員廣大導致市中心擠壓問題）
export const METRO_SUBZONES = {
  '新北市': {
    title: '新北都會核心區（五股～中永和 10 區）',
    btnText: '🔍 開啟第二層放大：五股・三重・板橋・中永和 10 區',
    towns: ['五股區', '泰山區', '蘆洲區', '三重區', '新莊區', '板橋區', '中和區', '永和區', '土城區', '樹林區']
  },
  '臺中市': {
    title: '臺中市中心都會區（8 區）',
    btnText: '🔍 開啟第二層放大：臺中市中心 8 區（中西南北屯）',
    towns: ['中區', '東區', '南區', '西區', '北區', '西屯區', '南屯區', '北屯區']
  },
  '高雄市': {
    title: '高雄市中心都會區（12 區）',
    btnText: '🔍 開啟第二層放大：高雄市區 12 區（左營・三民・苓雅・鳳山）',
    towns: ['鹽埕區', '鼓山區', '左營區', '楠梓區', '三民區', '新興區', '前金區', '苓雅區', '前鎮區', '旗津區', '小港區', '鳳山區']
  }
};

function normalizeCounty(name = '') {
  return String(name).trim().replace(/^台/, '臺');
}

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
      if (ring.length > 0 && i === 0) continue;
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

    if (countyName === '高雄市' && lat < 21.8) return false;
    if (countyName === '宜蘭縣' && lon > 122.15) return false;
    if (countyName === '基隆市' && lat > 25.32) return false;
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

function getChoroplethClass(count) {
  if (count <= 0) return 'choropleth-0';
  if (count <= 10) return 'choropleth-1';
  if (count <= 30) return 'choropleth-2';
  if (count <= 60) return 'choropleth-3';
  return 'choropleth-4';
}

let cachedAtlas = null;

function collectArcIds(geom) {
  const ids = new Set();
  const addRings = (rings) => {
    for (const ring of rings) {
      for (const idx of ring) {
        ids.add(idx < 0 ? ~idx : idx);
      }
    }
  };
  if (geom.type === 'Polygon') addRings(geom.arcs);
  if (geom.type === 'MultiPolygon') {
    for (const poly of geom.arcs) addRings(poly);
  }
  return ids;
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygons(lon, lat, polygons) {
  for (const poly of polygons) {
    if (!poly[0] || !pointInRing(lon, lat, poly[0])) continue;
    let inHole = false;
    for (let h = 1; h < poly.length; h++) {
      if (pointInRing(lon, lat, poly[h])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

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
  const allTowns = [];
  const arcToTownKeys = new Map();

  for (const g of topo.objects.towns.geometries) {
    const county = normalizeCounty(g.properties.COUNTYNAME);
    const town = String(g.properties.TOWNNAME || '').trim();
    const key = `${county}-${town}`;
    const rawPolys = geometryToPolygons(g, decodedArcs);
    const polygons = filterRemoteIslets(county, rawPolys);
    const entry = { county, town, key, polygons };

    if (!townsByCounty[county]) townsByCounty[county] = [];
    townsByCounty[county].push(entry);
    allTowns.push(entry);

    // 記錄每條 TopoJSON 邊界弧段所屬行政區，精準推導「地理相鄰行政區」
    const arcIds = collectArcIds(g);
    for (const aid of arcIds) {
      if (!arcToTownKeys.has(aid)) arcToTownKeys.set(aid, new Set());
      arcToTownKeys.get(aid).add(key);
    }
  }

  // 建立 368 行政區精準相鄰表（支援跨縣市相鄰，例如 新北市新店區 ↔ 臺北市文山區）
  const adjacency = new Map();
  for (const keysSet of arcToTownKeys.values()) {
    if (keysSet.size < 2) continue;
    const arr = Array.from(keysSet);
    for (let i = 0; i < arr.length; i++) {
      for (let j = i + 1; j < arr.length; j++) {
        if (!adjacency.has(arr[i])) adjacency.set(arr[i], new Set());
        if (!adjacency.has(arr[j])) adjacency.set(arr[j], new Set());
        adjacency.get(arr[i]).add(arr[j]);
        adjacency.get(arr[j]).add(arr[i]);
      }
    }
  }

  function findTownByCoords(lat, lng) {
    // 1. 精準多邊形內點判定（Point-in-Polygon）
    for (const t of allTowns) {
      if (pointInPolygons(lng, lat, t.polygons)) {
        return { county: t.county, town: t.town, key: t.key };
      }
    }
    // 2. 若落在河道／海岸線邊緣，退回找最接近的行政區
    let best = null;
    let bestDist = Infinity;
    for (const t of allTowns) {
      const outer = t.polygons[0]?.[0];
      if (!outer || outer.length === 0) continue;
      const cx = outer.reduce((s, p) => s + p[0], 0) / outer.length;
      const cy = outer.reduce((s, p) => s + p[1], 0) / outer.length;
      const d2 = (cx - lng) ** 2 + (cy - lat) ** 2;
      if (d2 < bestDist) {
        bestDist = d2;
        best = { county: t.county, town: t.town, key: t.key };
      }
    }
    return best;
  }

  function getAdjacentTownKeys(key) {
    const neighbors = adjacency.get(key) || new Set();
    return new Set([key, ...neighbors]);
  }

  cachedAtlas = { counties, townsByCounty, adjacency, findTownByCoords, getAdjacentTownKeys };
  return cachedAtlas;
}

export function renderTaiwanGeoMap(container, {
  atlas,
  selectedCounty,
  selectedTown,
  isSubZoom = false,
  countyCounts,
  townCounts,
  onSelectCounty,
  onSelectTown,
  onEnterSubZoom,
  onHoverInfo
}) {
  const ns = 'http://www.w3.org/2000/svg';
  container.innerHTML = '';

  const canHover = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: hover)').matches;

  const svg = document.createElementNS(ns, 'svg');
  // 放大比例的寬敞畫布（540 x 650），讓台灣本島超大、長輩看字更清楚
  svg.setAttribute('viewBox', '0 0 540 650');
  svg.setAttribute('class', 'taiwan-svg');
  svg.setAttribute('role', 'img');

  /* ===== 模式 B / C：縣市放大地圖（或第二層都會核心區放大地圖） ===== */
  if (selectedCounty && atlas.townsByCounty[selectedCounty]) {
    const allCountyTowns = atlas.townsByCounty[selectedCounty];
    const subzoneCfg = METRO_SUBZONES[selectedCounty];
    const activeSubZoom = Boolean(isSubZoom && subzoneCfg);
    const towns = activeSubZoom
      ? allCountyTowns.filter((t) => subzoneCfg.towns.includes(t.town))
      : allCountyTowns;

    svg.setAttribute(
      'aria-label',
      activeSubZoom ? `${selectedCounty} ${subzoneCfg.title} 第二層放大地圖` : `${selectedCounty} 各行政區放大地圖`
    );

    const bounds = getPolygonsBounds(towns.map((t) => t.polygons));
    const project = createProjector(bounds, { x: 24, y: 24, w: 492, h: 602 });

    const shapesGroup = document.createElementNS(ns, 'g');
    const overlayGroup = document.createElementNS(ns, 'g');
    const labelsGroup = document.createElementNS(ns, 'g');

    let focusRectEl = null;
    const subzoneTownSet = subzoneCfg ? new Set(subzoneCfg.towns) : null;

    towns.forEach((t) => {
      const count = townCounts[t.town] || 0;
      const isSelected = selectedTown === t.town;
      const isDenseCoreInLevel1 = Boolean(!activeSubZoom && subzoneTownSet && subzoneTownSet.has(t.town));
      const d = polygonsToSvgPath(t.polygons, project);
      const center = getLargestPolygonCenter(t.polygons, project);

      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute(
        'class',
        `map-shape town-shape ${getChoroplethClass(count)}${isSelected ? ' is-selected' : ''}${isDenseCoreInLevel1 ? ' is-dense-core' : ''}`
      );
      path.setAttribute('tabindex', '0');
      path.setAttribute('role', 'button');
      path.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      path.setAttribute(
        'aria-label',
        isDenseCoreInLevel1
          ? `${selectedCounty}${t.town}（都會密集區），點擊直接放大顯示此密集區域`
          : `${selectedCounty}${t.town}，符合 ${count} 間醫療院所`
      );

      const notifyHover = () => {
        if (isDenseCoreInLevel1) {
          if (focusRectEl) focusRectEl.classList.add('is-hovered');
          const subTotal = subzoneCfg.towns.reduce((sum, name) => sum + (townCounts[name] || 0), 0);
          onHoverInfo({
            title: `${subzoneCfg.title}（含 ${t.town}）`,
            detail: `共 ${subTotal} 間院所・點擊直接放大此密集區域`
          });
        } else {
          onHoverInfo({
            title: `${selectedCounty}・${t.town}`,
            detail: count > 0 ? `符合 ${count} 間院所（點擊篩選此行政區）` : '此行政區目前無符合條件院所'
          });
        }
      };

      const clearHover = () => {
        if (focusRectEl) focusRectEl.classList.remove('is-hovered');
        onHoverInfo(null);
      };

      const handleActivate = () => {
        if (isDenseCoreInLevel1 && typeof onEnterSubZoom === 'function') {
          onEnterSubZoom();
        } else {
          onSelectTown(t.town);
        }
      };

      if (canHover) {
        path.addEventListener('mouseenter', notifyHover);
        path.addEventListener('focus', notifyHover);
        path.addEventListener('mouseleave', clearHover);
        path.addEventListener('blur', clearHover);
      }
      path.addEventListener('click', handleActivate);
      path.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate();
        }
      });

      shapesGroup.appendChild(path);

      // 第一層中密集核心區的細碎小字不在框內互相重疊，改由放大提示標籤取代；第二層放大後全部清晰顯示大字區名＋家數！
      const shouldShowLabel = activeSubZoom
        ? Boolean(center)
        : Boolean(!isDenseCoreInLevel1 && center && (center.w >= 34 || isSelected || (count > 0 && center.w >= 26)));

      if (shouldShowLabel) {
        const text = document.createElementNS(ns, 'text');
        text.setAttribute('x', center.x.toFixed(1));
        text.setAttribute('y', (center.y + 4).toFixed(1));
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute(
          'class',
          `map-label ${activeSubZoom ? 'subzoom-town-label' : 'town-label'}${isSelected ? ' is-selected' : ''}`
        );
        text.textContent = t.town;
        labelsGroup.appendChild(text);

        if (count > 0 && (activeSubZoom || center.h >= 30)) {
          const countText = document.createElementNS(ns, 'text');
          countText.setAttribute('x', center.x.toFixed(1));
          countText.setAttribute('y', (center.y + (activeSubZoom ? 22 : 19)).toFixed(1));
          countText.setAttribute('text-anchor', 'middle');
          countText.setAttribute(
            'class',
            `map-count-label${activeSubZoom ? ' subzoom-count-label' : ''}${isSelected ? ' is-selected' : ''}`
          );
          countText.textContent = `${count}間`;
          labelsGroup.appendChild(countText);
        }
      }
    });

    // 在第一層縣市地圖上，替「都會密集區」畫出可直接點擊放大的互動虛線框與清楚提示標籤
    if (!activeSubZoom && subzoneCfg) {
      const subTowns = allCountyTowns.filter((t) => subzoneCfg.towns.includes(t.town));
      if (subTowns.length > 0) {
        let minPx = Infinity, maxPx = -Infinity, minPy = Infinity, maxPy = -Infinity;
        for (const t of subTowns) {
          for (const poly of t.polygons) {
            for (const ring of poly) {
              for (const pt of ring) {
                const [px, py] = project(pt);
                if (px < minPx) minPx = px;
                if (px > maxPx) maxPx = px;
                if (py < minPy) minPy = py;
                if (py > maxPy) maxPy = py;
              }
            }
          }
        }
        const pad = 7;
        const boxX = minPx - pad;
        const boxY = minPy - pad;
        const boxW = maxPx - minPx + pad * 2;
        const boxH = maxPy - minPy + pad * 2;

        focusRectEl = document.createElementNS(ns, 'rect');
        focusRectEl.setAttribute('x', boxX.toFixed(1));
        focusRectEl.setAttribute('y', boxY.toFixed(1));
        focusRectEl.setAttribute('width', boxW.toFixed(1));
        focusRectEl.setAttribute('height', boxH.toFixed(1));
        focusRectEl.setAttribute('rx', '12');
        focusRectEl.setAttribute('class', 'subzone-focus-box');
        overlayGroup.appendChild(focusRectEl);

        // 在虛線框中央加上醒目的「🔍 點此放大密集區」互動膠囊標籤
        const pillW = 132;
        const pillH = 28;
        const pillX = boxX + (boxW - pillW) / 2;
        const pillY = boxY + (boxH - pillH) / 2;

        const pillGroup = document.createElementNS(ns, 'g');
        pillGroup.setAttribute('class', 'subzone-click-pill');
        pillGroup.setAttribute('role', 'button');
        pillGroup.setAttribute('tabindex', '0');
        pillGroup.setAttribute('aria-label', `點擊放大檢視 ${subzoneCfg.title}`);

        const pillRect = document.createElementNS(ns, 'rect');
        pillRect.setAttribute('x', pillX.toFixed(1));
        pillRect.setAttribute('y', pillY.toFixed(1));
        pillRect.setAttribute('width', String(pillW));
        pillRect.setAttribute('height', String(pillH));
        pillRect.setAttribute('rx', '14');
        pillRect.setAttribute('class', 'subzone-pill-bg');

        const pillText = document.createElementNS(ns, 'text');
        pillText.setAttribute('x', (pillX + pillW / 2).toFixed(1));
        pillText.setAttribute('y', (pillY + 18.5).toFixed(1));
        pillText.setAttribute('text-anchor', 'middle');
        pillText.setAttribute('class', 'subzone-pill-text');
        pillText.textContent = '🔍 點擊放大密集區';

        pillGroup.appendChild(pillRect);
        pillGroup.appendChild(pillText);
        if (canHover) {
          pillGroup.addEventListener('mouseenter', () => {
            if (focusRectEl) focusRectEl.classList.add('is-hovered');
            const subTotal = subzoneCfg.towns.reduce((sum, name) => sum + (townCounts[name] || 0), 0);
            onHoverInfo({
              title: subzoneCfg.title,
              detail: `共 ${subTotal} 間院所・點擊直接放大檢視各行政區`
            });
          });
          pillGroup.addEventListener('mouseleave', () => {
            if (focusRectEl) focusRectEl.classList.remove('is-hovered');
            onHoverInfo(null);
          });
        }
        pillGroup.addEventListener('click', () => {
          if (typeof onEnterSubZoom === 'function') onEnterSubZoom();
        });
        pillGroup.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (typeof onEnterSubZoom === 'function') onEnterSubZoom();
          }
        });

        labelsGroup.appendChild(pillGroup);
      }
    }

    svg.appendChild(shapesGroup);
    svg.appendChild(overlayGroup);
    svg.appendChild(labelsGroup);
    container.appendChild(svg);
    return;
  }

  /* ===== 模式 A：全台灣 22 縣市大尺寸總覽地圖 ===== */
  svg.setAttribute('aria-label', '全台灣 22 縣市大尺寸標準互動地圖');

  const mainCounties = atlas.counties.filter((c) => !INSET_COUNTIES.includes(c.county));
  const mainBounds = getPolygonsBounds(mainCounties.map((c) => c.polygons));
  // 台灣本島大幅放大，佔據主要視覺空間
  const mainProject = createProjector(mainBounds, { x: 118, y: 12, w: 412, h: 626 });

  const insetFramesGroup = document.createElementNS(ns, 'g');
  const shapesGroup = document.createElementNS(ns, 'g');
  const labelsGroup = document.createElementNS(ns, 'g');

  const labelOffsets = {
    '臺北市': { dx: 0, dy: -2 },
    '新北市': { dx: 8, dy: 20 },
    '基隆市': { dx: 20, dy: -10 },
    '新竹市': { dx: -18, dy: -2 },
    '嘉義市': { dx: -18, dy: -2 }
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
    path.setAttribute('aria-label', `${c.county}，符合 ${count} 間醫療院所，點擊放大顯示各行政區`);

    const notifyHover = () => {
      onHoverInfo({
        title: c.county,
        detail: `符合 ${count} 間醫療院所（點擊放大查看各行政區）`
      });
    };

    if (canHover) {
      path.addEventListener('mouseenter', notifyHover);
      path.addEventListener('focus', notifyHover);
      path.addEventListener('mouseleave', () => onHoverInfo(null));
      path.addEventListener('blur', () => onHoverInfo(null));
    }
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
      text.setAttribute('y', (center.y + off.dy + 4).toFixed(1));
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', 'map-label county-label');
      text.textContent = c.county.replace(/[縣市]$/, '');
      labelsGroup.appendChild(text);
    }
  });

  // 左側離島視窗（緊湊俐落配置於台灣海峽留白處，不擠壓本島大小）
  const insetSpecs = [
    { county: '連江縣', title: '連江', box: { x: 10, y: 24, w: 106, h: 104 } },
    { county: '金門縣', title: '金門', box: { x: 10, y: 146, w: 106, h: 108 } },
    { county: '澎湖縣', title: '澎湖', box: { x: 10, y: 274, w: 106, h: 136 } }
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
        detail: `符合 ${count} 間醫療院所（點擊放大查看各鄉鎮）`
      });
    };

    if (canHover) {
      frame.addEventListener('mouseenter', notifyHover);
      frame.addEventListener('mouseleave', () => onHoverInfo(null));
    }
    frame.addEventListener('click', () => onSelectCounty(spec.county));
    insetFramesGroup.appendChild(frame);

    const innerBounds = getPolygonsBounds([item.polygons]);
    const insetProject = createProjector(innerBounds, {
      x: spec.box.x + 12,
      y: spec.box.y + 10,
      w: spec.box.w - 24,
      h: spec.box.h - 38
    });

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', polygonsToSvgPath(item.polygons, insetProject));
    path.setAttribute('class', `map-shape county-shape ${getChoroplethClass(count)}`);
    path.setAttribute('tabindex', '0');
    path.setAttribute('role', 'button');
    path.setAttribute('aria-label', `${spec.county}，符合 ${count} 間醫療院所，點擊放大`);
    if (canHover) {
      path.addEventListener('mouseenter', notifyHover);
      path.addEventListener('focus', notifyHover);
      path.addEventListener('mouseleave', () => onHoverInfo(null));
      path.addEventListener('blur', () => onHoverInfo(null));
    }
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
    lbl.setAttribute('y', (spec.box.y + spec.box.h - 10).toFixed(1));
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
