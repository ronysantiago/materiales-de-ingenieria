import { createTernary3DView } from './ternary-3d-view.js';
import {
  TEMPERATURE_MIN,
  TEMPERATURE_MAX,
  TERNARY_MODELS,
  PHASE_COLORS,
  clamp,
  normalizeComposition,
  liquidusTemperature,
  solidusTemperature,
  phaseState
} from './ternary-model.js';

const $ = (id) => document.getElementById(id);

export function initTernaryLab() {
  const root = $('ternary-lab');
  if (!root || root.dataset.initialized === 'true') return;
  root.dataset.initialized = 'true';

  const view3d = $('ternary-3d-canvas');
  const sliceCanvas = $('ternary-slice-canvas');
  const microCanvas = $('microstructure-canvas');
  const sliceCtx = sliceCanvas?.getContext('2d');
  const microCtx = microCanvas?.getContext('2d');
  if (!view3d || !sliceCtx || !microCtx) return;
  // El prisma usa WebGL real (Three.js); los cortes 2D y la microestructura
  // didáctica conservan sus lienzos Canvas 2D independientes.
  const threeView = createTernary3DView(view3d);
  const selectCompositionButton = $('select-composition-mode');
  const selectionModeHint = $('selection-mode-hint');

  const state = {
    model: 'partial',
    temperature: 950,
    composition: [0.58, 0.22, 0.20],
    direction: 'cooling',
    speed: 32,
    playing: false,
    lastFrame: 0,
    showLiquidus: true,
    showSolidus: true,
    showSolvus: true,
    showPhaseVolumes: true,
    showBinaryFaces: true
  };

  function stateAtComposition(composition, temperature) {
    // phaseState aplica el modelo ternario seleccionado también en las aristas AB, BC y CA.
    return phaseState(state.model, composition, temperature);
  }

  function currentState() {
    return stateAtComposition(state.composition, state.temperature);
  }

  function resizeCanvas(canvas, ctx, targetHeight) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || 320));
    const height = Math.max(1, Math.round(rect.height || targetHeight || 320));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  function drawPolygon(ctx, points, fill, stroke = null, lineWidth = 1) {
    if (!points.length) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  function phaseHexToRgba(hex, alpha = 1) {
    const value = hex.replace('#', '');
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function latticeEdgeKey(a, b) {
    const first = `${a[0]},${a[1]}`;
    const second = `${b[0]},${b[1]}`;
    return first < second ? `${first}|${second}` : `${second}|${first}`;
  }

  function buildPhaseMesh(subdivisions, pointMapper) {
    const n = subdivisions;
    const triangles = [];
    const edges = new Map();
    const regions = new Map();

    function addTriangle(gridVertices) {
      const compositions = gridVertices.map(([i, j]) => normalizeComposition(n - i - j, i, j));
      const center = normalizeComposition(
        compositions.reduce((sum, value) => sum + value[0], 0),
        compositions.reduce((sum, value) => sum + value[1], 0),
        compositions.reduce((sum, value) => sum + value[2], 0)
      );
      const equilibrium = stateAtComposition(center, state.temperature, 0.025);
      const key = ['L', 'A', 'B', 'C', 'α', 'β', 'γ'].filter((phase) => equilibrium.phases.includes(phase)).join('+');
      const color = PHASE_COLORS[key] ?? '#8c98a5';
      const points = compositions.map(pointMapper);
      triangles.push({ points, key, color, depth: points.reduce((sum, point) => sum + (point.depth ?? 0), 0) / 3 });
      const region = regions.get(key) ?? {
        key, color, label: key.split('+').join(' + '),
        count: 0, sumX: 0, sumY: 0
      };
      region.count += 1;
      region.sumX += points.reduce((sum, point) => sum + point.x, 0) / 3;
      region.sumY += points.reduce((sum, point) => sum + point.y, 0) / 3;
      region.x = region.sumX / region.count;
      region.y = region.sumY / region.count;
      regions.set(key, region);

      for (let index = 0; index < 3; index += 1) {
        const next = (index + 1) % 3;
        const edgeKey = latticeEdgeKey(gridVertices[index], gridVertices[next]);
        if (!edges.has(edgeKey)) edges.set(edgeKey, []);
        edges.get(edgeKey).push({ key, start: points[index], end: points[next] });
      }
    }

    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n - i; j += 1) {
        addTriangle([[i, j], [i + 1, j], [i, j + 1]]);
        if (i + j < n - 1) addTriangle([[i + 1, j], [i + 1, j + 1], [i, j + 1]]);
      }
    }
    return { triangles, edges, regions };
  }

  function drawPhaseMesh(ctx, mesh, { opacity = 1, boundaryColor = 'rgba(22,43,59,.78)', boundaryWidth = 1.3 } = {}) {
    const ordered = [...mesh.triangles].sort((a, b) => a.depth - b.depth);
    for (const triangle of ordered) {
      drawPolygon(ctx, triangle.points, phaseHexToRgba(triangle.color, opacity));
    }

    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = boundaryColor;
    ctx.lineWidth = boundaryWidth;
    ctx.lineJoin = 'round';
    for (const edgeRecords of mesh.edges.values()) {
      if (edgeRecords.length < 2) continue;
      const firstKey = edgeRecords[0].key;
      if (edgeRecords.some((record) => record.key !== firstKey)) {
        const { start, end } = edgeRecords[0];
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function draw3D() {
    threeView.update({
      modelId: state.model,
      temperature: state.temperature,
      composition: state.composition,
      showLiquidus: state.showLiquidus,
      showSolidus: state.showSolidus,
      showSolvus: state.showSolvus,
      showPhaseVolumes: state.showPhaseVolumes,
      showBinaryFaces: state.showBinaryFaces
    });
  }

  function triangleLayout(width, height) {
    const marginX = 34;
    const top = 24;
    const bottom = height - 33;
    const side = Math.min(width - marginX * 2, (bottom - top) * 1.9);
    const left = (width - side) / 2;
    return {
      A: { x: left, y: bottom },
      B: { x: left + side, y: bottom },
      C: { x: left + side / 2, y: top },
      left, top, bottom, side
    };
  }

  function compTo2D(comp, tri) {
    const [a, b, c] = normalizeComposition(...comp);
    return {
      x: a * tri.A.x + b * tri.B.x + c * tri.C.x,
      y: a * tri.A.y + b * tri.B.y + c * tri.C.y
    };
  }

  function barycentricFrom2D(point, tri) {
    const v0 = { x: tri.B.x - tri.A.x, y: tri.B.y - tri.A.y };
    const v1 = { x: tri.C.x - tri.A.x, y: tri.C.y - tri.A.y };
    const v2 = { x: point.x - tri.A.x, y: point.y - tri.A.y };
    const den = v0.x * v1.y - v1.x * v0.y;
    const b = (v2.x * v1.y - v1.x * v2.y) / den;
    const c = (v0.x * v2.y - v2.x * v0.y) / den;
    const a = 1 - b - c;
    if (a < -0.015 || b < -0.015 || c < -0.015) return null;
    return normalizeComposition(Math.max(0, a), Math.max(0, b), Math.max(0, c));
  }

  function drawRegionLegend(regions) {
    const container = $('phase-region-items');
    const caption = $('phase-region-caption');
    if (!container) return;
    const ordered = [...regions.values()].sort((a, b) => a.label.localeCompare(b.label, 'es'));
    container.replaceChildren();
    for (const region of ordered) {
      const item = document.createElement('span');
      item.className = 'phase-region-item';
      const swatch = document.createElement('i');
      swatch.className = 'phase-region-swatch';
      swatch.style.backgroundColor = region.color;
      const label = document.createElement('span');
      label.textContent = region.label;
      item.append(swatch, label);
      container.append(item);
    }
    if (caption) caption.textContent = `${ordered.length} ${ordered.length === 1 ? 'región identificada' : 'regiones identificadas'} · ${Math.round(state.temperature)} °C`;
  }

  function drawRegionLabels(ctx, regions, totalTriangles) {
    const minimumCount = Math.max(24, Math.round(totalTriangles * 0.04));
    const labels = [...regions.values()].filter((region) => region.count >= minimumCount);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 10px system-ui, sans-serif';
    for (const region of labels) {
      const text = region.label;
      const width = Math.ceil(ctx.measureText(text).width) + 14;
      const height = 22;
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      ctx.strokeStyle = 'rgba(26,48,65,.32)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(region.x - width / 2, region.y - height / 2, width, height, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d394d';
      ctx.fillText(text, region.x, region.y + 0.5);
    }
    ctx.restore();
  }

  function draw2DSlice() {
    const dims = resizeCanvas(sliceCanvas, sliceCtx, 320);
    const ctx = sliceCtx;
    ctx.clearRect(0, 0, dims.width, dims.height);
    const bg = ctx.createLinearGradient(0, 0, 0, dims.height);
    bg.addColorStop(0, '#fbfdff');
    bg.addColorStop(1, '#eef3f7');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, dims.width, dims.height);

    const tri = triangleLayout(dims.width, dims.height);
    const mesh = buildPhaseMesh(34, (composition) => compTo2D(composition, tri));
    drawPhaseMesh(ctx, mesh, {
      opacity: 0.97,
      boundaryColor: 'rgba(27, 48, 65, .86)',
      boundaryWidth: 1.35
    });

    // Contorno exterior y guías de composición.
    drawPolygon(ctx, [tri.A, tri.B, tri.C], null, '#203f55', 2.6);
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 62, 81, .20)';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([3, 4]);
    for (const fraction of [0.25, 0.5, 0.75]) {
      const ab = compTo2D([fraction, 1 - fraction, 0], tri);
      const ac = compTo2D([fraction, 0, 1 - fraction], tri);
      const ba = compTo2D([1 - fraction, fraction, 0], tri);
      const bc = compTo2D([0, fraction, 1 - fraction], tri);
      const ca = compTo2D([1 - fraction, 0, fraction], tri);
      const cb = compTo2D([0, 1 - fraction, fraction], tri);
      for (const [from, to] of [[ab, ac], [ba, bc], [ca, cb]]) {
        ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
      }
    }
    ctx.restore();
    drawRegionLabels(ctx, mesh.regions, mesh.triangles.length);

    // Vértices y etiquetas exteriores.
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillStyle = '#203d52';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A · 100 %', tri.A.x - 7, tri.A.y + 21);
    ctx.fillText('B · 100 %', tri.B.x + 7, tri.B.y + 21);
    ctx.fillText('C · 100 %', tri.C.x, tri.C.y - 15);

    const marker = compTo2D(state.composition, tri);
    ctx.beginPath(); ctx.arc(marker.x, marker.y, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fill();
    ctx.strokeStyle = '#17394f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(marker.x, marker.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#17394f'; ctx.fill();

    drawRegionLegend(mesh.regions);
    sliceCanvas._triangle = tri;
    sliceCanvas._dimensions = dims;
  }

  function clipByBisector(poly, site, other) {
    const nx = 2 * (other.x - site.x);
    const ny = 2 * (other.y - site.y);
    const c = other.x * other.x + other.y * other.y - site.x * site.x - site.y * site.y;
    const out = [];
    for (let i = 0; i < poly.length; i += 1) {
      const current = poly[i];
      const previous = poly[(i + poly.length - 1) % poly.length];
      const fc = nx * current.x + ny * current.y - c;
      const fp = nx * previous.x + ny * previous.y - c;
      const currentInside = fc <= 0.0001;
      const previousInside = fp <= 0.0001;
      if (currentInside !== previousInside) {
        const t = fp / (fp - fc);
        out.push({ x: previous.x + (current.x - previous.x) * t, y: previous.y + (current.y - previous.y) * t });
      }
      if (currentInside) out.push(current);
    }
    return out;
  }

  function createSeeds(width, height, count = 66) {
    let seed = 74129;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    return Array.from({ length: count }, () => ({
      x: 9 + rand() * (width - 18),
      y: 9 + rand() * (height - 18),
      phasePick: rand(),
      solidPick: rand()
    }));
  }

  let microCells = null;
  let microSize = '';

  function buildMicroCells(width, height) {
    const seeds = createSeeds(width, height, 66);
    return seeds.map((site) => {
      let polygon = [
        { x: 0, y: 0 }, { x: width, y: 0 },
        { x: width, y: height }, { x: 0, y: height }
      ];
      for (const other of seeds) {
        if (other === site || polygon.length === 0) continue;
        polygon = clipByBisector(polygon, site, other);
      }
      return { ...site, polygon };
    }).filter((site) => site.polygon.length >= 3);
  }

  function drawMicrostructure() {
    const dims = resizeCanvas(microCanvas, microCtx, 250);
    const ctx = microCtx;
    const width = dims.width;
    const height = dims.height;
    const sizeKey = `${width}x${height}`;
    if (!microCells || microSize !== sizeKey) {
      microCells = buildMicroCells(width, height);
      microSize = sizeKey;
    }

    const phase = currentState();
    ctx.clearRect(0, 0, width, height);
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#e4c48f');
    bg.addColorStop(1, '#d2ad75');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height);

    const [a, b, c] = state.composition;
    const componentWeight = { α: a, β: b, γ: c };
    const phaseWeights = phase.solidPhases.map((label) => ({ label, weight: Math.max(0.001, componentWeight[label]) }));
    const total = phaseWeights.reduce((sum, item) => sum + item.weight, 0);

    if (phase.solidFraction <= 0.001) {
      // Líquido continuo: no se dibujan límites de grano inexistentes.
      ctx.save();
      ctx.strokeStyle = 'rgba(149,105,54,.22)';
      ctx.lineWidth = 1.15;
      for (let row = 0; row < 5; row += 1) {
        const y = 52 + row * 37;
        ctx.beginPath();
        ctx.moveTo(12, y);
        ctx.bezierCurveTo(width * 0.28, y - 16, width * 0.62, y + 18, width - 12, y - 5);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(76,62,43,.78)';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillText('LÍQUIDO', 13, height - 12);
      return;
    }

    microCells.forEach((site) => {
      const polygon = site.polygon;
      const isSolid = site.solidPick < phase.solidFraction;
      if (!isSolid) return; // El fondo continuo representa el líquido residual.
      const pick = site.phasePick * total;
      let cumulative = 0;
      const selected = phaseWeights.find((item) => {
        cumulative += item.weight;
        return pick <= cumulative;
      }) ?? phaseWeights[0];
      const phaseLabel = selected.label;
      let grainColor = PHASE_COLORS[selected.label];
      const variation = (site.phasePick - 0.5) * 18;
      grainColor = adjustColor(grainColor, variation);
      drawPolygon(ctx, polygon, grainColor, 'rgba(43,58,66,.66)', 0.9);

      // Ramificaciones esquemáticas para sugerir crecimiento dendrítico en la zona pastosa.
      if (phase.isMushy && site.phasePick > 0.42) {
        ctx.save();
        drawPolygon(ctx, polygon, null, null);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(site.x, site.y);
        for (let branch = 0; branch < 5; branch += 1) {
          const angle = (Math.PI * 2 * branch) / 5 + site.phasePick * 2;
          const length = 7 + 11 * phase.solidFraction;
          ctx.moveTo(site.x, site.y);
          ctx.lineTo(site.x + Math.cos(angle) * length, site.y + Math.sin(angle) * length);
        }
        ctx.strokeStyle = 'rgba(34,65,81,.40)'; ctx.lineWidth = 1.15; ctx.stroke();
        ctx.restore();
      }
    });

    ctx.fillStyle = 'rgba(21,43,59,.78)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SECCIÓN MICROESTRUCTURAL ESQUEMÁTICA', 12, 19);
  }

  function adjustColor(hex, amount) {
    const value = hex.replace('#', '');
    const num = parseInt(value, 16);
    const r = clamp((num >> 16) + amount, 0, 255);
    const g = clamp(((num >> 8) & 0x00ff) + amount, 0, 255);
    const b = clamp((num & 0x0000ff) + amount, 0, 255);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function updateReadouts() {
    const result = currentState();
    $('temperature-output').textContent = `${Math.round(state.temperature)} °C`;
    $('slice-temperature').textContent = `T = ${Math.round(state.temperature)} °C`;
    $('temperature-slider').value = String(Math.round(state.temperature));
    $('composition-a-output').textContent = `${Math.round(state.composition[0] * 100)} %`;
    $('composition-b-output').textContent = `${Math.round(state.composition[1] * 100)} %`;
    $('composition-c-output').textContent = `${Math.round(state.composition[2] * 100)} %`;
    $('composition-a-slider').value = String(Math.round(state.composition[0] * 100));
    $('composition-b-slider').value = String(Math.round(state.composition[1] * 100));
    $('phase-current').textContent = result.phaseLabel;
    $('liquidus-value').textContent = `${Math.round(result.liquidus)} °C`;
    $('solidus-value').textContent = `${Math.round(result.solidus)} °C`;
    $('solid-fraction-value').textContent = `${Math.round(result.solidFraction * 100)} %`;
    $('solid-fraction-bar').style.width = `${result.solidFraction * 100}%`;
    const edgeNote = result.edge
      ? ` Sistema binario ${result.edge}: fracción ${Math.round(result.binaryComposition * 100)} % del componente final de la cara.`
      : '';
    $('phase-explanation').textContent = `${result.regionDescription}${edgeNote}`;
    $('model-description').textContent = `${TERNARY_MODELS[state.model].description} El mismo modelo se aplica al interior y a las tres caras AB, BC y CA.`;
    const uniformSummary = $('binary-uniform-summary');
    if (uniformSummary) uniformSummary.textContent = `AB · BC · CA: ${TERNARY_MODELS[state.model].shortLabel}`;
    $('show-solvus').disabled = state.model !== 'partial';
    $('show-solvus').closest('label').style.opacity = state.model !== 'partial' ? '0.48' : '1';
    $('micro-caption').textContent = result.solidFraction <= 0
      ? 'Estado líquido: no hay granos sólidos; el material se encuentra fundido en el esquema.'
      : result.solidFraction >= 1
        ? `Estado sólido esquemático: ${result.solidPhases.join(' + ')}. La textura representa una sección 2D, no un volumen microestructural 3D.`
        : 'Zona pastosa: los granos ilustrativos crecen al enfriar y se reducen al calentar.';
    $('direction-heating').classList.toggle('is-selected', state.direction === 'heating');
    $('direction-cooling').classList.toggle('is-selected', state.direction === 'cooling');
    $('play-button').textContent = state.playing ? 'Pausar' : (state.direction === 'heating' ? 'Iniciar calentamiento' : 'Iniciar enfriamiento');
    $('play-button').setAttribute('aria-pressed', String(state.playing));
  }

  function renderAll() {
    updateReadouts();
    draw3D();
    draw2DSlice();
    drawMicrostructure();
  }

  function setComposition(a, b, c) {
    state.composition = normalizeComposition(a, b, c);
    renderAll();
  }

  // El visor 3D devuelve composiciones al arrastrar sobre la proyección del plano basal.
  threeView.setCompositionChangeHandler((composition) => setComposition(...composition));

  function onCompositionSlider() {
    let a = Number($('composition-a-slider').value) / 100;
    let b = Number($('composition-b-slider').value) / 100;
    if (a + b > 1) {
      if (document.activeElement === $('composition-a-slider')) b = Math.max(0, 1 - a);
      else a = Math.max(0, 1 - b);
    }
    setComposition(a, b, 1 - a - b);
  }

  $('model-select').addEventListener('change', (event) => {
    state.model = event.target.value;
    const selectedState = currentState();
    state.temperature = (selectedState.liquidus + selectedState.solidus) / 2;
    stopPlayback();
    renderAll();
  });

  $('temperature-slider').addEventListener('input', (event) => {
    state.temperature = Number(event.target.value);
    renderAll();
  });
  $('composition-a-slider').addEventListener('input', onCompositionSlider);
  $('composition-b-slider').addEventListener('input', onCompositionSlider);
  $('show-liquidus').addEventListener('change', (event) => { state.showLiquidus = event.target.checked; draw3D(); });
  $('show-solidus').addEventListener('change', (event) => { state.showSolidus = event.target.checked; draw3D(); });
  $('show-solvus').addEventListener('change', (event) => { state.showSolvus = event.target.checked; draw3D(); });
  $('show-phase-volumes').addEventListener('change', (event) => { state.showPhaseVolumes = event.target.checked; draw3D(); });
  $('show-binary-faces').addEventListener('change', (event) => { state.showBinaryFaces = event.target.checked; draw3D(); });

  $('speed-slider').addEventListener('input', (event) => {
    state.speed = Number(event.target.value);
    $('speed-output').textContent = `${state.speed} °C/s`;
  });

  $('direction-heating').addEventListener('click', () => {
    state.direction = 'heating';
    renderAll();
  });
  $('direction-cooling').addEventListener('click', () => {
    state.direction = 'cooling';
    renderAll();
  });

  let frameHandle = null;
  function stopPlayback() {
    state.playing = false;
    if (frameHandle !== null) cancelAnimationFrame(frameHandle);
    frameHandle = null;
    state.lastFrame = 0;
    updateReadouts();
  }

  function playbackFrame(timestamp) {
    if (!state.playing) return;
    if (!state.lastFrame) state.lastFrame = timestamp;
    const delta = Math.min((timestamp - state.lastFrame) / 1000, 0.08);
    state.lastFrame = timestamp;
    state.temperature += (state.direction === 'heating' ? 1 : -1) * state.speed * delta;
    if (state.temperature >= TEMPERATURE_MAX || state.temperature <= TEMPERATURE_MIN) {
      state.temperature = clamp(state.temperature, TEMPERATURE_MIN, TEMPERATURE_MAX);
      renderAll();
      stopPlayback();
      return;
    }
    renderAll();
    frameHandle = requestAnimationFrame(playbackFrame);
  }

  $('play-button').addEventListener('click', () => {
    if (state.playing) {
      stopPlayback();
      return;
    }
    state.playing = true;
    state.lastFrame = 0;
    updateReadouts();
    frameHandle = requestAnimationFrame(playbackFrame);
  });

  $('reset-temperature').addEventListener('click', () => {
    stopPlayback();
    const current = currentState();
    state.temperature = (current.liquidus + current.solidus) / 2;
    renderAll();
  });

  $('reset-view').addEventListener('click', () => {
    threeView.resetView();
  });

  // Selección manual continua: el marcador puede arrastrarse dentro del triángulo 2D.
  let slicePointerId = null;
  function compositionAtSlicePointer(event) {
    const rect = sliceCanvas.getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    return barycentricFrom2D(point, sliceCanvas._triangle ?? triangleLayout(rect.width, rect.height));
  }
  sliceCanvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const composition = compositionAtSlicePointer(event);
    if (!composition) return;
    event.preventDefault();
    slicePointerId = event.pointerId;
    sliceCanvas.setPointerCapture?.(event.pointerId);
    setComposition(...composition);
  });
  sliceCanvas.addEventListener('pointermove', (event) => {
    if (slicePointerId !== event.pointerId) return;
    event.preventDefault();
    const composition = compositionAtSlicePointer(event);
    if (composition) setComposition(...composition);
  });
  function endSlicePointer(event) {
    if (slicePointerId !== event.pointerId) return;
    slicePointerId = null;
    if (sliceCanvas.hasPointerCapture?.(event.pointerId)) sliceCanvas.releasePointerCapture(event.pointerId);
  }
  sliceCanvas.addEventListener('pointerup', endSlicePointer);
  sliceCanvas.addEventListener('pointercancel', endSlicePointer);

  // En la vista 3D se activa un modo específico para seleccionar sobre el plano basal;
  // en el modo normal OrbitControls conserva la rotación, el paneo y el zoom.
  if (selectCompositionButton) {
    selectCompositionButton.addEventListener('click', () => {
      const enabled = threeView.setSelectionMode(!threeView.isSelectionMode());
      selectCompositionButton.setAttribute('aria-pressed', String(enabled));
      selectCompositionButton.textContent = enabled ? 'Finalizar selección' : 'Seleccionar aleación en la base';
      if (selectionModeHint) selectionModeHint.textContent = enabled
        ? 'Arrastra dentro del triángulo basal para mover el punto de composición.'
        : 'Activa la selección para mover la aleación sobre el plano basal.';
    });
  }

  const resizeObserver = new ResizeObserver(() => renderAll());
  resizeObserver.observe(root);
  window.addEventListener('beforeunload', () => {
    stopPlayback();
    resizeObserver.disconnect();
    threeView.dispose();
  }, { once: true });

  // Iniciar en un estado bifásico/pastoso para mostrar la funcionalidad del plano.
  const initialLiquidus = currentState().liquidus;
  state.temperature = initialLiquidus - 72;
  $('temperature-slider').min = String(TEMPERATURE_MIN);
  $('temperature-slider').max = String(TEMPERATURE_MAX);
  $('temperature-slider').value = String(state.temperature);
  $('speed-output').textContent = `${state.speed} °C/s`;
  renderAll();
}
