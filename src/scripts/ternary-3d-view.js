/**
 * Visor WebGL 3D del Laboratorio de Diagramas de Fase.
 * Construye superficies y volúmenes esquemáticos a partir del modelo A-B-C.
 * No representa cálculos CALPHAD ni microestructura física real.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  TEMPERATURE_MIN,
  TEMPERATURE_MAX,
  VOLUME_HEIGHT,
  PHASE_COLORS,
  TERNARY_MODELS,
  normalizeComposition,
  liquidusTemperature,
  solidusTemperature,
  phaseState,
  terminalSolvusThreshold,
  temperatureToHeight
} from './ternary-model.js';

const COMP_SUBDIVISIONS = 28;
const TEMP_LAYERS = 36;
const PHASE_ORDER = ['L', 'α', 'β', 'γ'];

const WORLD = {
  A: new THREE.Vector3(-1, 0, -0.58),
  B: new THREE.Vector3(1, 0, -0.58),
  C: new THREE.Vector3(0, 0, 1.16)
};

const PALETTE = {
  liquidus: 0xf4bc68,
  solidus: 0x67c8bc,
  solvusAlpha: 0x43b8c4,
  solvusBeta: 0xa88bdd,
  solvusGamma: 0xe78d67,
  interface: 0xdceaf1,
  frame: 0xa9c4d4,
  selected: 0xffdf8a
};

function compositionToVector(composition, temperature) {
  const [a, b, c] = normalizeComposition(...composition);
  return new THREE.Vector3(
    -a + b,
    temperatureToHeight(temperature) * VOLUME_HEIGHT,
    -0.58 * (a + b) + 1.16 * c
  );
}

function canonicalPhaseKey(phases) {
  const selected = new Set(phases);
  return PHASE_ORDER.filter((phase) => selected.has(phase)).join('+');
}

function phaseColor(key) {
  return PHASE_COLORS[key] ?? '#8593a0';
}

function edgeKey(a, b) {
  const first = `${a[0]},${a[1]}`;
  const second = `${b[0]},${b[1]}`;
  return first < second ? `${first}|${second}` : `${second}|${first}`;
}

function buildCompositionCells(subdivisions) {
  const cells = [];
  const edgeMap = new Map();
  const compositionAt = ([i, j]) => normalizeComposition(subdivisions - i - j, i, j);

  function addCell(gridVertices) {
    const index = cells.length;
    const compositions = gridVertices.map(compositionAt);
    const center = normalizeComposition(
      compositions.reduce((sum, comp) => sum + comp[0], 0),
      compositions.reduce((sum, comp) => sum + comp[1], 0),
      compositions.reduce((sum, comp) => sum + comp[2], 0)
    );
    const cell = { index, gridVertices, compositions, center, neighbors: [null, null, null] };
    cells.push(cell);

    for (let edge = 0; edge < 3; edge += 1) {
      const next = (edge + 1) % 3;
      const key = edgeKey(gridVertices[edge], gridVertices[next]);
      const records = edgeMap.get(key) ?? [];
      records.push({ cellIndex: index, edgeIndex: edge });
      edgeMap.set(key, records);
    }
  }

  for (let i = 0; i < subdivisions; i += 1) {
    for (let j = 0; j < subdivisions - i; j += 1) {
      addCell([[i, j], [i + 1, j], [i, j + 1]]);
      if (i + j < subdivisions - 1) {
        addCell([[i + 1, j], [i + 1, j + 1], [i, j + 1]]);
      }
    }
  }

  for (const records of edgeMap.values()) {
    if (records.length === 2) {
      const [first, second] = records;
      cells[first.cellIndex].neighbors[first.edgeIndex] = second.cellIndex;
      cells[second.cellIndex].neighbors[second.edgeIndex] = first.cellIndex;
    }
  }
  return cells;
}

function appendTriangle(target, a, b, c, offset = 0) {
  const pa = a.clone();
  const pb = b.clone();
  const pc = c.clone();
  if (offset !== 0) {
    const normal = pb.clone().sub(pa).cross(pc.clone().sub(pa)).normalize();
    pa.addScaledVector(normal, offset);
    pb.addScaledVector(normal, offset);
    pc.addScaledVector(normal, offset);
  }
  target.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z, pc.x, pc.y, pc.z);
}

function appendQuad(target, points, offset = 0) {
  appendTriangle(target, points[0], points[1], points[2], offset);
  appendTriangle(target, points[0], points[2], points[3], offset);
}

function makeGeometry(positionArray) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positionArray, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeLine(points, material) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const line = new THREE.Line(geometry, material);
  return line;
}

function makeTextSprite(text, color = '#edf5f8') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '700 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,.7)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 48);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.42, 0.16, 1);
  return sprite;
}

function makeTriangleSurface(modelId, kind, subdivisions = 34) {
  const positions = [];
  const indices = [];
  const vertexIndex = new Map();
  const indexFor = (i, j) => {
    const key = `${i},${j}`;
    if (vertexIndex.has(key)) return vertexIndex.get(key);
    const composition = normalizeComposition(subdivisions - i - j, i, j);
    const temperature = kind === 'liquidus'
      ? liquidusTemperature(modelId, composition)
      : solidusTemperature(modelId, composition);
    const point = compositionToVector(composition, temperature);
    const index = positions.length / 3;
    positions.push(point.x, point.y, point.z);
    vertexIndex.set(key, index);
    return index;
  };

  for (let i = 0; i < subdivisions; i += 1) {
    for (let j = 0; j < subdivisions - i; j += 1) {
      const a = indexFor(i, j);
      const b = indexFor(i + 1, j);
      const c = indexFor(i, j + 1);
      indices.push(a, b, c);
      if (i + j < subdivisions - 1) {
        const d = indexFor(i + 1, j + 1);
        indices.push(b, d, c);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeSolvusGeometry(modelId, phase, temperatureSteps = 28) {
  const positions = [];
  const indices = [];
  const thresholdFor = (temperature) => terminalSolvusThreshold(modelId, temperature);
  const endpointsFor = (label, threshold) => {
    if (label === 'α') return [[threshold, 1 - threshold, 0], [threshold, 0, 1 - threshold]];
    if (label === 'β') return [[1 - threshold, threshold, 0], [0, threshold, 1 - threshold]];
    return [[1 - threshold, 0, threshold], [0, 1 - threshold, threshold]];
  };
  const model = TERNARY_MODELS[modelId] ?? TERNARY_MODELS.partial;
  const endTemperature = model.baseLiquidus - model.mushyRange - 22;
  const start = TEMPERATURE_MIN + 1;
  const end = Math.max(start + 1, endTemperature);

  for (let step = 0; step <= temperatureSteps; step += 1) {
    const temperature = start + (end - start) * step / temperatureSteps;
    const threshold = thresholdFor(temperature);
    const endpoints = endpointsFor(phase, threshold);
    for (const composition of endpoints) {
      const p = compositionToVector(composition, temperature);
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let step = 0; step < temperatureSteps; step += 1) {
    const a = step * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addPhaseVolumes(group, modelId) {
  const cells = buildCompositionCells(COMP_SUBDIVISIONS);
  const boundaries = Array.from({ length: TEMP_LAYERS + 1 }, (_, index) =>
    TEMPERATURE_MIN + (TEMPERATURE_MAX - TEMPERATURE_MIN) * index / TEMP_LAYERS
  );
  const keys = Array.from({ length: TEMP_LAYERS }, (_, layer) =>
    cells.map((cell) => canonicalPhaseKey(phaseState(modelId, cell.center, (boundaries[layer] + boundaries[layer + 1]) / 2).phases))
  );

  const phaseFaces = new Map();
  const interfaceFaces = [];
  const interfaceLines = [];
  const faceList = (key) => {
    const list = phaseFaces.get(key) ?? [];
    phaseFaces.set(key, list);
    return list;
  };
  const addPhaseTriangle = (key, a, b, c, offset = 0) => appendTriangle(faceList(key), a, b, c, offset);
  const addPhaseQuad = (key, points, offset = 0) => appendQuad(faceList(key), points, offset);
  const addInterfaceTriangle = (a, b, c) => appendTriangle(interfaceFaces, a, b, c);
  const addInterfaceQuad = (points) => appendQuad(interfaceFaces, points);
  const addLine = (a, b) => interfaceLines.push(a.x, a.y, a.z, b.x, b.y, b.z);

  for (let layer = 0; layer < TEMP_LAYERS; layer += 1) {
    const t0 = boundaries[layer];
    const t1 = boundaries[layer + 1];
    for (const cell of cells) {
      const cellKey = keys[layer][cell.index];
      const lower = cell.compositions.map((comp) => compositionToVector(comp, t0));
      const upper = cell.compositions.map((comp) => compositionToVector(comp, t1));

      // Cierre inferior del volumen y fronteras horizontales entre campos de fase.
      if (layer === 0) {
        addPhaseTriangle(cellKey, lower[0], lower[1], lower[2]);
      } else {
        const belowKey = keys[layer - 1][cell.index];
        if (belowKey !== cellKey) {
          const belowHasLiquid = belowKey.split('+').includes('L');
          const currentHasLiquid = cellKey.split('+').includes('L');
          const boundaryPoints = cell.compositions.map((comp) => {
            let boundaryTemperature = (t0 + t1) / 2;
            if (!belowHasLiquid && currentHasLiquid) boundaryTemperature = solidusTemperature(modelId, comp);
            else if (belowHasLiquid && cellKey === 'L') boundaryTemperature = liquidusTemperature(modelId, comp);
            return compositionToVector(comp, boundaryTemperature);
          });
          addPhaseTriangle(belowKey, boundaryPoints[0], boundaryPoints[1], boundaryPoints[2], -0.0025);
          addPhaseTriangle(cellKey, boundaryPoints[2], boundaryPoints[1], boundaryPoints[0], -0.0025);
          addInterfaceTriangle(boundaryPoints[0], boundaryPoints[1], boundaryPoints[2]);
          addLine(boundaryPoints[0], boundaryPoints[1]);
          addLine(boundaryPoints[1], boundaryPoints[2]);
          addLine(boundaryPoints[2], boundaryPoints[0]);
        }
      }
      if (layer === TEMP_LAYERS - 1) {
        addPhaseTriangle(cellKey, upper[0], upper[2], upper[1]);
      }

      // Caras laterales: borde exterior del prisma o frontera entre dos campos.
      for (let edge = 0; edge < 3; edge += 1) {
        const next = (edge + 1) % 3;
        const neighborIndex = cell.neighbors[edge];
        const quad = [lower[edge], lower[next], upper[next], upper[edge]];
        if (neighborIndex === null) {
          addPhaseQuad(cellKey, quad);
          continue;
        }
        if (cell.index < neighborIndex) {
          const neighborKey = keys[layer][neighborIndex];
          if (neighborKey !== cellKey) {
            // Dos pieles ligeramente separadas hacen legible cada lado de la interfaz.
            addPhaseQuad(cellKey, quad, 0.0025);
            addPhaseQuad(neighborKey, [...quad].reverse(), 0.0025);
            addInterfaceQuad(quad);
            addLine(quad[0], quad[1]);
            addLine(quad[1], quad[2]);
            addLine(quad[2], quad[3]);
            addLine(quad[3], quad[0]);
          }
        }
      }
    }
  }

  for (const [key, positions] of phaseFaces) {
    const material = new THREE.MeshPhysicalMaterial({
      color: phaseColor(key),
      roughness: 0.46,
      metalness: 0.02,
      transparent: true,
      opacity: 0.43,
      side: THREE.DoubleSide,
      depthWrite: false,
      clearcoat: 0.12
    });
    const mesh = new THREE.Mesh(makeGeometry(positions), material);
    mesh.name = `Volumen de fase ${key}`;
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  const interfaceMaterial = new THREE.MeshStandardMaterial({
    color: 0xe4edf2,
    roughness: 0.38,
    metalness: 0.04,
    transparent: true,
    opacity: 0.30,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const interfaceMesh = new THREE.Mesh(makeGeometry(interfaceFaces), interfaceMaterial);
  interfaceMesh.name = 'Interfaces volumétricas entre campos';
  interfaceMesh.renderOrder = 2;
  group.add(interfaceMesh);

  const lineMaterial = new THREE.LineBasicMaterial({ color: 0x223e52, transparent: true, opacity: 0.78 });
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(interfaceLines, 3));
  group.add(new THREE.LineSegments(lineGeometry, lineMaterial));
}


function addPrismFrame(scene) {
  const bottom = [WORLD.A, WORLD.B, WORLD.C];
  const top = bottom.map((point) => point.clone().add(new THREE.Vector3(0, VOLUME_HEIGHT, 0)));
  const sidePositions = [];
  for (let index = 0; index < 3; index += 1) {
    const next = (index + 1) % 3;
    appendQuad(sidePositions, [bottom[index], bottom[next], top[next], top[index]]);
  }
  const sideGeometry = makeGeometry(sidePositions);
  const sideMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x8faebe,
    transparent: true,
    opacity: 0.055,
    roughness: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const sides = new THREE.Mesh(sideGeometry, sideMaterial);
  sides.name = 'Envolvente transparente del prisma ternario';
  scene.add(sides);

  const edgePoints = [];
  for (let index = 0; index < 3; index += 1) {
    const next = (index + 1) % 3;
    edgePoints.push(bottom[index], bottom[next], top[index], top[next], bottom[index], top[index]);
  }
  edgePoints.push(top[0], top[1], top[1], top[2], top[2], top[0]);
  const edgeGeometry = new THREE.BufferGeometry().setFromPoints(edgePoints);
  const edgeMaterial = new THREE.LineBasicMaterial({ color: PALETTE.frame, transparent: true, opacity: 0.78 });
  scene.add(new THREE.LineSegments(edgeGeometry, edgeMaterial));

  const baseGridPoints = [];
  for (const fraction of [0.25, 0.5, 0.75]) {
    const lines = [
      [[fraction, 1 - fraction, 0], [fraction, 0, 1 - fraction]],
      [[1 - fraction, fraction, 0], [0, fraction, 1 - fraction]],
      [[1 - fraction, 0, fraction], [0, 1 - fraction, fraction]]
    ];
    for (const [from, to] of lines) {
      baseGridPoints.push(compositionToVector(from, TEMPERATURE_MIN), compositionToVector(to, TEMPERATURE_MIN));
    }
  }
  const gridGeometry = new THREE.BufferGeometry().setFromPoints(baseGridPoints);
  const gridMaterial = new THREE.LineBasicMaterial({ color: 0x89a5b6, transparent: true, opacity: 0.23 });
  scene.add(new THREE.LineSegments(gridGeometry, gridMaterial));

  const labelEntries = [
    ['A', WORLD.A.clone().add(new THREE.Vector3(-0.16, -0.11, -0.08))],
    ['B', WORLD.B.clone().add(new THREE.Vector3(0.16, -0.11, -0.08))],
    ['C', WORLD.C.clone().add(new THREE.Vector3(0, -0.1, 0.17))],
    ['T', new THREE.Vector3(-1.18, VOLUME_HEIGHT + 0.13, -0.58)]
  ];
  for (const [label, position] of labelEntries) {
    const sprite = makeTextSprite(label, '#f1f7fb');
    sprite.position.copy(position);
    scene.add(sprite);
  }

  const tickPoints = [];
  const tickLabels = [];
  for (const temperature of [300, 600, 900, 1200, 1500]) {
    const point = compositionToVector([1, 0, 0], temperature);
    tickPoints.push(point.clone().add(new THREE.Vector3(-0.035, 0, 0)), point.clone().add(new THREE.Vector3(0.035, 0, 0)));
    const label = makeTextSprite(`${temperature}°`, '#c9dce7');
    label.scale.set(0.38, 0.14, 1);
    label.position.copy(point).add(new THREE.Vector3(-0.23, 0, -0.03));
    tickLabels.push(label);
  }
  const ticksGeometry = new THREE.BufferGeometry().setFromPoints(tickPoints);
  const ticksMaterial = new THREE.LineBasicMaterial({ color: 0xaac1cf, transparent: true, opacity: 0.5 });
  scene.add(new THREE.LineSegments(ticksGeometry, ticksMaterial));
  tickLabels.forEach((label) => scene.add(label));
}

function addSurface(group, modelId, kind) {
  const geometry = makeTriangleSurface(modelId, kind);
  const color = kind === 'liquidus' ? PALETTE.liquidus : PALETTE.solidus;
  const material = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.42,
    transparent: true,
    opacity: kind === 'liquidus' ? 0.78 : 0.72,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `Superficie ${kind}`;
  mesh.renderOrder = kind === 'liquidus' ? 4 : 3;
  group.add(mesh);

  const wire = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 18), new THREE.LineBasicMaterial({
    color: kind === 'liquidus' ? 0xffe0aa : 0xb4f0e3,
    transparent: true,
    opacity: 0.32
  }));
  wire.name = `Contorno de ${kind}`;
  wire.renderOrder = 5;
  group.add(wire);
}

function addSolvus(group, modelId) {
  if (modelId === 'complete') return;
  const phases = [
    { phase: 'α', color: PALETTE.solvusAlpha },
    { phase: 'β', color: PALETTE.solvusBeta },
    { phase: 'γ', color: PALETTE.solvusGamma }
  ];
  for (const item of phases) {
    const geometry = makeSolvusGeometry(modelId, item.phase);
    const material = new THREE.MeshPhysicalMaterial({
      color: item.color,
      transparent: true,
      opacity: 0.66,
      roughness: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `Superficie solvus ${item.phase}`;
    mesh.renderOrder = 4;
    group.add(mesh);
  }
}

function buildIsothermalSlice(modelId, temperature, composition, group) {
  const cells = buildCompositionCells(22);
  const positionsByKey = new Map();
  const linePositions = [];
  const materialFor = (key) => {
    const list = positionsByKey.get(key) ?? [];
    positionsByKey.set(key, list);
    return list;
  };
  const yOffset = 0.018;

  for (const cell of cells) {
    const state = phaseState(modelId, cell.center, temperature);
    const key = canonicalPhaseKey(state.phases);
    const points = cell.compositions.map((comp) => compositionToVector(comp, temperature));
    points.forEach((point) => { point.y += yOffset; });
    appendTriangle(materialFor(key), points[0], points[1], points[2]);
    for (let edge = 0; edge < 3; edge += 1) {
      const neighbor = cell.neighbors[edge];
      if (neighbor !== null && cell.index < neighbor) {
        const other = phaseState(modelId, cells[neighbor].center, temperature);
        if (canonicalPhaseKey(other.phases) !== key) {
          const next = (edge + 1) % 3;
          linePositions.push(points[edge].x, points[edge].y + 0.003, points[edge].z, points[next].x, points[next].y + 0.003, points[next].z);
        }
      }
    }
  }

  for (const [key, positions] of positionsByKey) {
    const material = new THREE.MeshStandardMaterial({
      color: phaseColor(key),
      roughness: 0.48,
      transparent: true,
      opacity: 0.83,
      side: THREE.DoubleSide,
      depthWrite: true
    });
    const mesh = new THREE.Mesh(makeGeometry(positions), material);
    mesh.name = `Corte isotérmico ${key}`;
    mesh.renderOrder = 8;
    group.add(mesh);
  }

  const edgePoints = [WORLD.A, WORLD.B, WORLD.C].map((point) => point.clone().setY(temperatureToHeight(temperature) * VOLUME_HEIGHT + yOffset + 0.005));
  const borderGeometry = new THREE.BufferGeometry().setFromPoints([...edgePoints, edgePoints[0]]);
  const borderMaterial = new THREE.LineBasicMaterial({ color: 0xf4f8fb, transparent: true, opacity: 0.98 });
  group.add(new THREE.Line(borderGeometry, borderMaterial));

  if (linePositions.length) {
    const boundaryGeometry = new THREE.BufferGeometry();
    boundaryGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    group.add(new THREE.LineSegments(boundaryGeometry, new THREE.LineBasicMaterial({ color: 0x172f41, transparent: true, opacity: 0.95 })));
  }

  const selected = compositionToVector(composition, temperature);
  selected.y += yOffset + 0.027;
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 18, 12),
    new THREE.MeshStandardMaterial({ color: PALETTE.selected, emissive: 0x5b3d08, emissiveIntensity: 0.28, roughness: 0.28 })
  );
  marker.position.copy(selected);
  group.add(marker);

  const bottom = compositionToVector(composition, TEMPERATURE_MIN);
  const guide = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([bottom, selected]),
    new THREE.LineDashedMaterial({ color: PALETTE.selected, dashSize: 0.075, gapSize: 0.045, transparent: true, opacity: 0.9 })
  );
  guide.computeLineDistances();
  group.add(guide);
}

export function createTernary3DView(canvas) {
  if (!canvas) throw new Error('No se encontró el lienzo del diagrama ternario.');

  const host = canvas.parentElement ?? canvas;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(0x10283b, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10283b);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  const target = new THREE.Vector3(0, VOLUME_HEIGHT * 0.52, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = true;
  controls.minDistance = 3.5;
  controls.maxDistance = 13;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.88;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xdceeff, 0x26384a, 1.7));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
  keyLight.position.set(-4, 7, 5);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x88c5e8, 1.2);
  fillLight.position.set(5, 3, -4);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xffffff, 1.15);
  rimLight.position.set(0, 5, -6);
  scene.add(rimLight);

  const floorGrid = new THREE.GridHelper(5.5, 22, 0x66859a, 0x365368);
  floorGrid.position.y = -0.085;
  floorGrid.material.transparent = true;
  floorGrid.material.opacity = 0.24;
  scene.add(floorGrid);

  const staticFrame = new THREE.Group();
  scene.add(staticFrame);
  addPrismFrame(staticFrame);

  const volumeGroup = new THREE.Group();
  const surfaceGroup = new THREE.Group();
  const sliceGroup = new THREE.Group();
  scene.add(volumeGroup, surfaceGroup, sliceGroup);

  let currentModel = null;
  let currentOptions = { showLiquidus: true, showSolidus: true, showSolvus: true };
  let animationFrame = 0;
  let disposed = false;
  let lastWidth = 0;
  let lastHeight = 0;

  function clearGroup(group) {
    while (group.children.length) {
      const child = group.children[0];
      group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => {
          if (material.map) material.map.dispose();
          material.dispose();
        });
      }
    }
  }

  function fitCamera() {
    const rect = host.getBoundingClientRect();
    const width = Math.max(280, rect.width || 760);
    const height = Math.max(300, rect.height || 510);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const radius = Math.sqrt(1.18 * 1.18 + (VOLUME_HEIGHT * 0.5) ** 2 + 1.2 * 1.2);
    const halfFov = THREE.MathUtils.degToRad(camera.fov * 0.5);
    const distance = radius / Math.sin(halfFov) * (camera.aspect < 1 ? 1.48 : 1.28);
    const direction = new THREE.Vector3(4.5, 3.25, 5.7).normalize();
    camera.position.copy(target).addScaledVector(direction, distance);
    controls.target.copy(target);
    controls.update();
  }

  function resize() {
    const rect = host.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || 760));
    const height = Math.max(1, Math.round(rect.height || 510));
    if (width === lastWidth && height === lastHeight) return;
    lastWidth = width;
    lastHeight = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fitCamera();
  }

  function buildModel(modelId) {
    clearGroup(volumeGroup);
    clearGroup(surfaceGroup);
    addPhaseVolumes(volumeGroup, modelId);
    addSurface(surfaceGroup, modelId, 'liquidus');
    addSurface(surfaceGroup, modelId, 'solidus');
    addSolvus(surfaceGroup, modelId);
    currentModel = modelId;
    applyVisibility();
  }

  function applyVisibility() {
    volumeGroup.visible = currentOptions.showPhaseVolumes !== false;
    for (const child of surfaceGroup.children) {
      if (child.name.includes('liquidus')) child.visible = currentOptions.showLiquidus;
      else if (child.name.includes('solidus')) child.visible = currentOptions.showSolidus;
      else if (child.name.includes('solvus')) child.visible = currentOptions.showSolvus;
      else child.visible = true;
    }
  }

  function updateSlice(modelId, temperature, composition) {
    clearGroup(sliceGroup);
    buildIsothermalSlice(modelId, temperature, composition, sliceGroup);
  }

  function render() {
    if (disposed) return;
    controls.update();
    renderer.render(scene, camera);
    animationFrame = window.requestAnimationFrame(render);
  }

  function update({ modelId, temperature, composition, showLiquidus = true, showSolidus = true, showSolvus = true, showPhaseVolumes = true }) {
    currentOptions = { showLiquidus, showSolidus, showSolvus, showPhaseVolumes };
    if (currentModel !== modelId) buildModel(modelId);
    applyVisibility();
    updateSlice(modelId, temperature, composition);
    renderer.render(scene, camera);
  }

  function resetView() {
    fitCamera();
    renderer.render(scene, camera);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();
  buildModel('partial');
  render();

  return {
    update,
    resetView,
    dispose() {
      disposed = true;
      if (animationFrame) cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      controls.dispose();
      clearGroup(volumeGroup);
      clearGroup(surfaceGroup);
      clearGroup(sliceGroup);
      clearGroup(staticFrame);
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
