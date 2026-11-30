/**
 * Visor tridimensional del Laboratorio de Diagramas de Fase.
 * Los campos son modelos geométricos didácticos A-B-C, no resultados CALPHAD.
 * Three.js/WebGL: mallas, cámara orbital, corte isotérmico y selección composicional.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBinaryDiagramFaces } from './binary-diagrams-3d.js';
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
  temperatureToHeight,
  compositionFromBasalCoordinates,
  ternaryPatchComposition,
  ternaryPatchTemperature,
  ternaryValleyTemperature,
  ternaryBinaryEutecticComposition,
  ternaryEutectic,
  PARTIAL_SYSTEM
} from './ternary-model.js';

const COMPOSITION_SUBDIVISIONS = 24;
const TEMPERATURE_LAYERS = 30;
const PHASE_ORDER = ['L', 'A', 'B', 'C', 'α', 'β', 'γ'];
const WORLD = {
  A: new THREE.Vector3(-1, 0, -0.58),
  B: new THREE.Vector3(1, 0, -0.58),
  C: new THREE.Vector3(0, 0, 1.16)
};

const PALETTE = {
  liquidus: 0xffc36e,
  solidus: 0x54c6b6,
  solvusAlpha: 0x43bdc9,
  solvusBeta: 0xa88bdc,
  solvusGamma: 0xe68a68,
  interface: 0xeaf3f7,
  frame: 0xc6dbe6,
  selected: 0xffdf7d,
  basal: 0x6da9c0
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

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
  return PHASE_COLORS[key] ?? '#8795a2';
}

function colorNumber(key) {
  return new THREE.Color(phaseColor(key));
}

function disposeGroup(group) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    child.traverse?.((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (material.map) material.map.dispose();
          material.dispose();
        }
      }
    });
  }
}

function makeIndexedGeometry(positions, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeTriangleSurface(modelId, kind, subdivisions = 42) {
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
  return makeIndexedGeometry(positions, indices);
}

function makeSolvusGeometry(modelId, phase, temperatureSteps = 42) {
  const positions = [];
  const indices = [];
  const model = TERNARY_MODELS[modelId] ?? TERNARY_MODELS.partial;
  const start = TEMPERATURE_MIN + 1;
  const end = Math.max(start + 1, model.baseLiquidus - model.mushyRange - 22);

  const endpointsFor = (threshold) => {
    if (phase === 'α') return [[threshold, 1 - threshold, 0], [threshold, 0, 1 - threshold]];
    if (phase === 'β') return [[1 - threshold, threshold, 0], [0, threshold, 1 - threshold]];
    return [[1 - threshold, 0, threshold], [0, 1 - threshold, threshold]];
  };

  for (let step = 0; step <= temperatureSteps; step += 1) {
    const temperature = start + (end - start) * step / temperatureSteps;
    const threshold = terminalSolvusThreshold(modelId, temperature);
    for (const composition of endpointsFor(threshold)) {
      const point = compositionToVector(composition, temperature);
      positions.push(point.x, point.y, point.z);
    }
  }
  for (let step = 0; step < temperatureSteps; step += 1) {
    const a = step * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return makeIndexedGeometry(positions, indices);
}

function buildCompositionGrid(subdivisions) {
  const vertices = [];
  const lookup = new Map();
  const vertexId = (i, j) => {
    const key = `${i},${j}`;
    if (lookup.has(key)) return lookup.get(key);
    const composition = normalizeComposition(subdivisions - i - j, i, j);
    const id = vertices.length;
    vertices.push({ id, i, j, composition });
    lookup.set(key, id);
    return id;
  };
  const triangles = [];
  for (let i = 0; i < subdivisions; i += 1) {
    for (let j = 0; j < subdivisions - i; j += 1) {
      triangles.push([vertexId(i, j), vertexId(i + 1, j), vertexId(i, j + 1)]);
      if (i + j < subdivisions - 1) {
        triangles.push([vertexId(i + 1, j), vertexId(i + 1, j + 1), vertexId(i, j + 1)]);
      }
    }
  }
  return { vertices, triangles };
}

function faceKey(ids) {
  return [...ids].sort((a, b) => a - b).join(':');
}

function orientedFace(faceIds, tetraCenter, worldVertices) {
  const ids = [...faceIds];
  const a = worldVertices[ids[0]];
  const b = worldVertices[ids[1]];
  const c = worldVertices[ids[2]];
  const normal = b.clone().sub(a).cross(c.clone().sub(a));
  const faceCenter = a.clone().add(b).add(c).multiplyScalar(1 / 3);
  if (normal.dot(tetraCenter.clone().sub(faceCenter)) > 0) [ids[1], ids[2]] = [ids[2], ids[1]];
  return ids;
}

function pushFace(target, faceIds, worldVertices, offset = 0) {
  const ids = faceIds;
  const a = worldVertices[ids[0]].clone();
  const b = worldVertices[ids[1]].clone();
  const c = worldVertices[ids[2]].clone();
  if (offset) {
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    a.addScaledVector(normal, offset);
    b.addScaledVector(normal, offset);
    c.addScaledVector(normal, offset);
  }
  target.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}

/**
 * Extrae las envolventes de cada campo de fase de una malla tetraédrica.
 * Cada prisma triangular se descompone de forma consistente en 3 tetraedros.
 * Solo se dibujan caras exteriores o caras entre etiquetas de fase distintas;
 * se eliminan las caras internas entre tetraedros pertenecientes al mismo campo.
 */
function addPhaseVolumes(group, modelId) {
  const grid = buildCompositionGrid(COMPOSITION_SUBDIVISIONS);
  const vertexCount = grid.vertices.length;
  const layerTemperatures = Array.from({ length: TEMPERATURE_LAYERS + 1 }, (_, k) =>
    TEMPERATURE_MIN + (TEMPERATURE_MAX - TEMPERATURE_MIN) * k / TEMPERATURE_LAYERS
  );
  const worldVertices = [];
  const compositionVertices = [];
  const temperatureVertices = [];

  for (let layer = 0; layer <= TEMPERATURE_LAYERS; layer += 1) {
    const temperature = layerTemperatures[layer];
    for (const vertex of grid.vertices) {
      worldVertices.push(compositionToVector(vertex.composition, temperature));
      compositionVertices.push(vertex.composition);
      temperatureVertices.push(temperature);
    }
  }

  const faceMap = new Map();
  const tetraFaces = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]];
  const addTetra = (ids) => {
    const points = ids.map((id) => worldVertices[id]);
    const center = points.reduce((sum, point) => sum.add(point), new THREE.Vector3()).multiplyScalar(0.25);
    const composition = ids.reduce((sum, id) => {
      const value = compositionVertices[id];
      sum[0] += value[0] / 4; sum[1] += value[1] / 4; sum[2] += value[2] / 4;
      return sum;
    }, [0, 0, 0]);
    const temperature = ids.reduce((sum, id) => sum + temperatureVertices[id] / 4, 0);
    const key = canonicalPhaseKey(phaseState(modelId, composition, temperature).phases);
    for (const face of tetraFaces) {
      const outward = orientedFace(face.map((index) => ids[index]), center, worldVertices);
      const keyOfFace = faceKey(outward);
      const records = faceMap.get(keyOfFace) ?? [];
      records.push({ phaseKey: key, face: outward });
      faceMap.set(keyOfFace, records);
    }
  };

  for (let layer = 0; layer < TEMPERATURE_LAYERS; layer += 1) {
    const lowerOffset = layer * vertexCount;
    const upperOffset = (layer + 1) * vertexCount;
    for (const baseTriangle of grid.triangles) {
      // El orden global de los vértices hace consistente la diagonal en caras compartidas.
      const [p, q, r] = [...baseTriangle].sort((a, b) => a - b);
      const bp = lowerOffset + p, bq = lowerOffset + q, br = lowerOffset + r;
      const tp = upperOffset + p, tq = upperOffset + q, tr = upperOffset + r;
      addTetra([bp, bq, br, tr]);
      addTetra([bp, bq, tq, tr]);
      addTetra([bp, tp, tq, tr]);
    }
  }

  const phaseFaces = new Map();
  const interfaceEdges = new Map();
  const addPhaseFace = (key, face, offset) => {
    const positions = phaseFaces.get(key) ?? [];
    pushFace(positions, face, worldVertices, offset);
    phaseFaces.set(key, positions);
  };
  const trackInterfaceEdges = (face) => {
    for (let edge = 0; edge < 3; edge += 1) {
      const a = face[edge];
      const b = face[(edge + 1) % 3];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      interfaceEdges.set(key, (interfaceEdges.get(key) ?? 0) + 1);
    }
  };

  for (const records of faceMap.values()) {
    if (records.length === 1) {
      addPhaseFace(records[0].phaseKey, records[0].face, 0);
    } else if (records.length === 2 && records[0].phaseKey !== records[1].phaseKey) {
      // Cada campo recibe su cara orientada hacia fuera; el pequeño offset evita z-fighting.
      addPhaseFace(records[0].phaseKey, records[0].face, 0.0012);
      addPhaseFace(records[1].phaseKey, records[1].face, 0.0012);
      trackInterfaceEdges(records[0].face);
    }
  }

  for (const [key, positions] of phaseFaces) {
    const color = colorNumber(key);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.48,
      metalness: 0.02,
      clearcoat: 0.18,
      transparent: true,
      opacity: key === 'L' ? 0.38 : key.includes('L+') ? 0.46 : 0.54,
      depthWrite: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `Envolvente volumétrica ${key}`;
    mesh.renderOrder = 2;
    group.add(mesh);
  }

  // Se dibujan únicamente los bordes libres de las interfaces para evitar una cuadrícula excesiva.
  const outlinePositions = [];
  for (const [key, count] of interfaceEdges) {
    if (count !== 1) continue;
    const [a, b] = key.split(':').map(Number);
    const p = worldVertices[a], q = worldVertices[b];
    outlinePositions.push(p.x, p.y, p.z, q.x, q.y, q.z);
  }
  if (outlinePositions.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(outlinePositions, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: 0xeaf4f8, transparent: true, opacity: 0.72, depthTest: true
    }));
    lines.name = 'Contornos de las interfaces entre campos';
    lines.renderOrder = 4;
    group.add(lines);
  }
}

function addTrianglePrismFrame(scene) {
  const bottom = [WORLD.A, WORLD.B, WORLD.C];
  const top = bottom.map((point) => point.clone().add(new THREE.Vector3(0, VOLUME_HEIGHT, 0)));

  const basalPositions = [];
  const a = WORLD.A.clone(); const b = WORLD.B.clone(); const c = WORLD.C.clone();
  basalPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  const basalGeometry = new THREE.BufferGeometry();
  basalGeometry.setAttribute('position', new THREE.Float32BufferAttribute(basalPositions, 3));
  basalGeometry.computeVertexNormals();
  const basal = new THREE.Mesh(basalGeometry, new THREE.MeshStandardMaterial({
    color: PALETTE.basal, transparent: true, opacity: 0.10, side: THREE.DoubleSide,
    depthWrite: false, roughness: 0.75
  }));
  basal.name = 'Plano basal de composición';
  scene.add(basal);

  const sidePositions = [];
  const edgePoints = [];
  for (let index = 0; index < 3; index += 1) {
    const next = (index + 1) % 3;
    const p0 = bottom[index], p1 = bottom[next], p2 = top[next], p3 = top[index];
    sidePositions.push(
      p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z,
      p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z
    );
    edgePoints.push(bottom[index], bottom[next], top[index], top[next], bottom[index], top[index]);
  }
  const sideGeometry = new THREE.BufferGeometry();
  sideGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sidePositions, 3));
  sideGeometry.computeVertexNormals();
  scene.add(new THREE.Mesh(sideGeometry, new THREE.MeshPhysicalMaterial({
    color: 0x9ab9c9, transparent: true, opacity: 0.045, roughness: 0.7,
    side: THREE.DoubleSide, depthWrite: false
  })));

  edgePoints.push(top[0], top[1], top[1], top[2], top[2], top[0]);
  const frameGeometry = new THREE.BufferGeometry().setFromPoints(edgePoints);
  scene.add(new THREE.LineSegments(frameGeometry, new THREE.LineBasicMaterial({
    color: PALETTE.frame, transparent: true, opacity: 0.84
  })));

  const gridPoints = [];
  for (const fraction of [0.2, 0.4, 0.6, 0.8]) {
    const lines = [
      [[fraction, 1 - fraction, 0], [fraction, 0, 1 - fraction]],
      [[1 - fraction, fraction, 0], [0, fraction, 1 - fraction]],
      [[1 - fraction, 0, fraction], [0, 1 - fraction, fraction]]
    ];
    for (const [from, to] of lines) {
      gridPoints.push(compositionToVector(from, TEMPERATURE_MIN), compositionToVector(to, TEMPERATURE_MIN));
    }
  }
  scene.add(new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(gridPoints),
    new THREE.LineBasicMaterial({ color: 0xa5c2d0, transparent: true, opacity: 0.38 })
  ));

  const labelEntries = [
    ['A', WORLD.A.clone().add(new THREE.Vector3(-0.18, -0.12, -0.08))],
    ['B', WORLD.B.clone().add(new THREE.Vector3(0.18, -0.12, -0.08))],
    ['C', WORLD.C.clone().add(new THREE.Vector3(0, -0.12, 0.18))],
    ['T', new THREE.Vector3(-1.20, VOLUME_HEIGHT + 0.08, -0.58)]
  ];
  for (const [text, position] of labelEntries) {
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 256; spriteCanvas.height = 96;
    const context = spriteCanvas.getContext('2d');
    context.font = '700 58px system-ui, sans-serif';
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillStyle = '#f5fbff'; context.shadowColor = 'rgba(0,0,0,.55)'; context.shadowBlur = 8;
    context.fillText(text, 128, 48);
    const texture = new THREE.CanvasTexture(spriteCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.position.copy(position); sprite.scale.set(0.35, 0.14, 1); scene.add(sprite);
  }

  const tickPoints = [];
  for (const temperature of [300, 600, 900, 1200, 1500]) {
    const point = compositionToVector([1, 0, 0], temperature);
    tickPoints.push(point.clone().add(new THREE.Vector3(-0.035, 0, 0)), point.clone().add(new THREE.Vector3(0.035, 0, 0)));
    const tickCanvas = document.createElement('canvas'); tickCanvas.width = 256; tickCanvas.height = 80;
    const ctx = tickCanvas.getContext('2d'); ctx.font = '600 42px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#d7e8f0'; ctx.fillText(`${temperature}°`, 128, 40);
    const texture = new THREE.CanvasTexture(tickCanvas); texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
    sprite.scale.set(0.34, 0.105, 1); sprite.position.copy(point).add(new THREE.Vector3(-0.23, 0, -0.04)); scene.add(sprite);
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPoints), new THREE.LineBasicMaterial({ color: 0xaac5d2, transparent: true, opacity: 0.68 })));
}

function addSurface(group, modelId, kind) {
  const geometry = makeTriangleSurface(modelId, kind);
  const isLiquidus = kind === 'liquidus';
  const material = new THREE.MeshPhysicalMaterial({
    color: isLiquidus ? PALETTE.liquidus : PALETTE.solidus,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.34,
    transparent: true,
    opacity: isLiquidus ? 0.78 : 0.76,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `Superficie ${kind}`;
  mesh.renderOrder = 5;
  group.add(mesh);

  const wireGeometry = new THREE.EdgesGeometry(geometry, 28);
  const wire = new THREE.LineSegments(wireGeometry, new THREE.LineBasicMaterial({
    color: isLiquidus ? 0xffe1ad : 0xb7f0e4,
    transparent: true,
    opacity: 0.36,
    depthTest: true
  }));
  wire.name = `Malla de ${kind}`;
  wire.renderOrder = 6;
  group.add(wire);
}

function addSolvus(group, modelId) {
  if (modelId === 'complete') return;
  const items = [
    { phase: 'α', color: PALETTE.solvusAlpha },
    { phase: 'β', color: PALETTE.solvusBeta },
    { phase: 'γ', color: PALETTE.solvusGamma }
  ];
  for (const item of items) {
    const geometry = makeSolvusGeometry(modelId, item.phase);
    const material = new THREE.MeshPhysicalMaterial({
      color: item.color, transparent: true, opacity: 0.72,
      roughness: 0.4, side: THREE.DoubleSide, depthWrite: false
    });
    const surface = new THREE.Mesh(geometry, material);
    surface.name = `Superficie solvus ${item.phase}`;
    surface.renderOrder = 5;
    group.add(surface);
  }
}


const PRIMARY_SURFACE_COLORS = {
  'α': 0x39b7c5, 'β': 0x9b7bd0, 'γ': 0xe7835c,
  A: 0x39b7c5, B: 0x9b7bd0, C: 0xe7835c
};
const PARTIAL_PHASES = ['α', 'β', 'γ'];
const PARTIAL_SYSTEM_SOLVUS_TOP = PARTIAL_SYSTEM.eutectic.temperature;

function primaryPhases(modelId) {
  return modelId === 'insoluble' ? ['A', 'B', 'C'] : PARTIAL_PHASES;
}

function makePrimaryPatchGeometry(modelId, phase, temperatureAt, subdivisions = 42) {
  const positions = [];
  const indices = [];
  const row = subdivisions + 1;
  for (let j = 0; j <= subdivisions; j += 1) {
    const v = j / subdivisions;
    for (let i = 0; i <= subdivisions; i += 1) {
      const u = i / subdivisions;
      const composition = ternaryPatchComposition(modelId, phase, u, v);
      const temperature = temperatureAt(composition, u, v);
      const point = compositionToVector(composition, temperature);
      positions.push(point.x, point.y, point.z);
    }
  }
  for (let j = 0; j < subdivisions; j += 1) {
    for (let i = 0; i < subdivisions; i += 1) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  return makeIndexedGeometry(positions, indices);
}

function makePrimaryVolumeGeometry(modelId, phase, subdivisions = 28) {
  const top = [];
  const bottom = [];
  const indices = [];
  const row = subdivisions + 1;
  const count = row * row;
  for (let j = 0; j <= subdivisions; j += 1) {
    const v = j / subdivisions;
    for (let i = 0; i <= subdivisions; i += 1) {
      const u = i / subdivisions;
      const composition = ternaryPatchComposition(modelId, phase, u, v);
      const liquidus = ternaryPatchTemperature(modelId, phase, u, v);
      const solidus = Math.min(solidusTemperature(modelId, composition), liquidus - 0.35);
      const topPoint = compositionToVector(composition, liquidus);
      const bottomPoint = compositionToVector(composition, solidus);
      top.push(topPoint.x, topPoint.y, topPoint.z);
      bottom.push(bottomPoint.x, bottomPoint.y, bottomPoint.z);
    }
  }
  const positions = [...top, ...bottom];
  const addQuad = (a, b, c, d) => indices.push(a, b, c, b, d, c);
  for (let j = 0; j < subdivisions; j += 1) {
    for (let i = 0; i < subdivisions; i += 1) {
      const a = j * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      addQuad(a, b, c, d);
      addQuad(count + a, count + c, count + b, count + d);
    }
  }
  const addWall = (topA, topB) => {
    const bottomA = count + topA;
    const bottomB = count + topB;
    indices.push(topA, bottomA, topB, topB, bottomA, bottomB);
  };
  for (let i = 0; i < subdivisions; i += 1) {
    addWall(i, i + 1);
    addWall(subdivisions * row + i, subdivisions * row + i + 1);
    addWall(i * row, (i + 1) * row);
    addWall(i * row + subdivisions, (i + 1) * row + subdivisions);
  }
  return makeIndexedGeometry(positions, indices);
}

function addPrimaryVolumes(group, modelId) {
  for (const phase of primaryPhases(modelId)) {
    const geometry = makePrimaryVolumeGeometry(modelId, phase);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
      color: PRIMARY_SURFACE_COLORS[phase], roughness: 0.5, metalness: 0.015,
      transparent: true, opacity: 0.105, depthWrite: false, side: THREE.DoubleSide
    }));
    mesh.name = `Volumen primario de ${phase} · modelo ${modelId}`;
    mesh.renderOrder = 1;
    group.add(mesh);
  }
}

function addPrimaryIsotherms(group, modelId, phase, subdivisions = 36) {
  const systemEutectic = ternaryEutectic(modelId).temperature;
  const levels = [systemEutectic + 70, systemEutectic + 150, systemEutectic + 250, systemEutectic + 350, systemEutectic + 450, systemEutectic + 550, systemEutectic + 650];
  const segmentsByLevel = new Map(levels.map((level) => [level, []]));
  const pointAt = (u, v) => {
    const composition = ternaryPatchComposition(modelId, phase, u, v);
    const temperature = ternaryPatchTemperature(modelId, phase, u, v);
    return { p: compositionToVector(composition, temperature), t: temperature };
  };
  const addCrossings = (level, vertices) => {
    const hits = [];
    for (let edge = 0; edge < 3; edge += 1) {
      const a = vertices[edge];
      const b = vertices[(edge + 1) % 3];
      if ((a.t < level && b.t > level) || (a.t > level && b.t < level)) {
        const denominator = a.t - b.t;
        if (Math.abs(denominator) < 1e-9) continue;
        const ratio = clamp((a.t - level) / denominator, 0, 1);
        hits.push(a.p.clone().lerp(b.p, ratio));
      }
    }
    if (hits.length >= 2) segmentsByLevel.get(level).push(hits[0], hits[1]);
  };
  for (let j = 0; j < subdivisions; j += 1) {
    for (let i = 0; i < subdivisions; i += 1) {
      const u0 = i / subdivisions, u1 = (i + 1) / subdivisions;
      const v0 = j / subdivisions, v1 = (j + 1) / subdivisions;
      const p00 = pointAt(u0, v0), p10 = pointAt(u1, v0);
      const p01 = pointAt(u0, v1), p11 = pointAt(u1, v1);
      for (const level of levels) {
        addCrossings(level, [p00, p10, p01]);
        addCrossings(level, [p10, p11, p01]);
      }
    }
  }
  for (const [level, points] of segmentsByLevel) {
    if (!points.length) continue;
    const lines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0xf5fbff, transparent: true, opacity: 0.24, depthTest: true })
    );
    lines.name = `Isotermas ${phase} · ${level} °C`;
    lines.renderOrder = 7;
    group.add(lines);
  }
}

function addPrimaryLiquidusSurfaces(group, modelId) {
  for (const phase of primaryPhases(modelId)) {
    const geometry = makePrimaryPatchGeometry(modelId, phase, (_composition, u, v) => ternaryPatchTemperature(modelId, phase, u, v), 48);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
      color: PRIMARY_SURFACE_COLORS[phase], roughness: 0.32, metalness: 0.035,
      clearcoat: 0.48, transparent: true, opacity: 0.74, depthWrite: false, side: THREE.DoubleSide
    }));
    mesh.name = `Superficie liquidus primaria ${phase}`;
    mesh.renderOrder = 5;
    group.add(mesh);
    const boundary = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 20), new THREE.LineBasicMaterial({
      color: PRIMARY_SURFACE_COLORS[phase], transparent: true, opacity: 0.85, depthTest: true
    }));
    boundary.name = `Contorno liquidus ${phase}`;
    boundary.renderOrder = 10;
    group.add(boundary);
    addPrimaryIsotherms(group, modelId, phase, 34);
  }
}

function addPrimarySolidusSurfaces(group, modelId) {
  for (const phase of primaryPhases(modelId)) {
    const geometry = makePrimaryPatchGeometry(modelId, phase, (composition) => solidusTemperature(modelId, composition), 38);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
      color: PRIMARY_SURFACE_COLORS[phase], roughness: 0.48, transparent: true,
      opacity: 0.25, depthWrite: false, side: THREE.DoubleSide
    }));
    mesh.name = `Superficie solidus ${phase}`;
    mesh.renderOrder = 4;
    group.add(mesh);
  }
}

function localToGlobalComposition(phase, local) {
  if (phase === 'α') return normalizeComposition(...local);
  if (phase === 'β') return normalizeComposition(local[2], local[0], local[1]);
  return normalizeComposition(local[1], local[2], local[0]);
}

function addPartialSolvusSurfaces(group) {
  const temperatureSteps = 26;
  const ratioSteps = 42;
  for (const phase of PARTIAL_PHASES) {
    const positions = [];
    const indices = [];
    const row = ratioSteps + 1;
    for (let k = 0; k <= temperatureSteps; k += 1) {
      const temperature = TEMPERATURE_MIN + (PARTIAL_SYSTEM_SOLVUS_TOP - TEMPERATURE_MIN) * k / temperatureSteps;
      const threshold = terminalSolvusThreshold('partial', temperature);
      for (let j = 0; j <= ratioSteps; j += 1) {
        const ratio = j / ratioSteps;
        const composition = localToGlobalComposition(phase, [threshold, (1 - threshold) * ratio, (1 - threshold) * (1 - ratio)]);
        const point = compositionToVector(composition, temperature);
        positions.push(point.x, point.y, point.z);
      }
    }
    for (let k = 0; k < temperatureSteps; k += 1) {
      for (let j = 0; j < ratioSteps; j += 1) {
        const a = k * row + j, b = a + 1, c = a + row, d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geometry = makeIndexedGeometry(positions, indices);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({
      color: PRIMARY_SURFACE_COLORS[phase], roughness: 0.4, metalness: 0.02,
      transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide
    }));
    mesh.name = `Superficie solvus ${phase}`;
    mesh.renderOrder = 6;
    group.add(mesh);
  }
}

function makePointMarker(position, color, radius = 0.043) {
  const marker = new THREE.Mesh(new THREE.SphereGeometry(radius, 18, 14), new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.18, roughness: 0.3
  }));
  marker.position.copy(position);
  return marker;
}

function makeSceneLabel(text, color = '#f4f8fb') {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 112;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.font = '700 54px system-ui, sans-serif';
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillStyle = color; context.shadowColor = 'rgba(4, 18, 29, .85)'; context.shadowBlur = 10;
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(0.42, 0.147, 1);
  return sprite;
}

function addPrimaryEutecticValleys(group, modelId) {
  const phases = primaryPhases(modelId);
  const valleys = [
    { pair: 'AB', phase: phases[0], label: 'e₁', color: 0xf7d28c, offset: new THREE.Vector3(0.00, 0.10, -0.06) },
    { pair: 'BC', phase: phases[1], label: 'e₂', color: 0xc7b5ee, offset: new THREE.Vector3(0.08, 0.10, 0.02) },
    { pair: 'CA', phase: phases[2], label: 'e₃', color: 0xf3b09a, offset: new THREE.Vector3(-0.08, 0.10, 0.02) }
  ];
  for (const valley of valleys) {
    const points = [];
    for (let step = 0; step <= 96; step += 1) {
      const s = step / 96;
      const composition = ternaryPatchComposition(modelId, valley.phase, 1, s);
      const temperature = ternaryValleyTemperature(modelId, valley.pair, s);
      points.push(compositionToVector(composition, temperature));
    }
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 112, 0.012, 7, false), new THREE.MeshStandardMaterial({
      color: valley.color, emissive: valley.color, emissiveIntensity: 0.16, roughness: 0.34
    }));
    tube.name = `Valle eutéctico ${valley.label}–Q · ${modelId}`;
    tube.renderOrder = 12;
    group.add(tube);

    const composition = ternaryBinaryEutecticComposition(modelId, valley.pair);
    const binaryPoint = compositionToVector(composition, ternaryValleyTemperature(modelId, valley.pair, 0));
    group.add(makePointMarker(binaryPoint, valley.color, 0.055));
    const binaryLabel = makeSceneLabel(valley.label, '#fff3d8');
    binaryLabel.position.copy(binaryPoint).add(valley.offset);
    binaryLabel.scale.set(0.25, 0.17, 1);
    group.add(binaryLabel);
  }

  const pureLabels = [
    { composition: [1, 0, 0], label: 'a', offset: new THREE.Vector3(-0.13, 0.13, -0.04) },
    { composition: [0, 1, 0], label: 'b', offset: new THREE.Vector3(0.13, 0.13, -0.04) },
    { composition: [0, 0, 1], label: 'c', offset: new THREE.Vector3(0.02, 0.14, 0.12) }
  ];
  for (const item of pureLabels) {
    const temperature = liquidusTemperature(modelId, item.composition);
    const point = compositionToVector(item.composition, temperature);
    group.add(makePointMarker(point, 0xe9f2f7, 0.048));
    const label = makeSceneLabel(item.label, '#f5fbff');
    label.position.copy(point).add(item.offset);
    label.scale.set(0.24, 0.16, 1);
    group.add(label);
  }

  const ternary = ternaryEutectic(modelId);
  const q = compositionToVector(ternary.composition, ternary.temperature);
  const marker = makePointMarker(q, 0xfff0a6, 0.07);
  marker.name = 'Punto eutéctico ternario Q';
  group.add(marker);
  const qLabel = makeSceneLabel('Q', '#fff0a6');
  qLabel.position.copy(q).add(new THREE.Vector3(0.11, 0.16, 0.04));
  qLabel.scale.set(0.28, 0.18, 1);
  group.add(qLabel);
}

function buildCompositionCells(subdivisions) {
  const cells = [];
  const edgeMap = new Map();
  const indexAt = (i, j) => `${i},${j}`;
  const compAt = (i, j) => normalizeComposition(subdivisions - i - j, i, j);
  function addCell(gridVertices) {
    const compositions = gridVertices.map(([i, j]) => compAt(i, j));
    const center = normalizeComposition(
      compositions.reduce((sum, value) => sum + value[0], 0),
      compositions.reduce((sum, value) => sum + value[1], 0),
      compositions.reduce((sum, value) => sum + value[2], 0)
    );
    const index = cells.length;
    cells.push({ index, gridVertices, compositions, center, neighbors: [null, null, null] });
    for (let edge = 0; edge < 3; edge += 1) {
      const next = (edge + 1) % 3;
      const pair = [indexAt(...gridVertices[edge]), indexAt(...gridVertices[next])].sort();
      const key = pair.join('|');
      const records = edgeMap.get(key) ?? [];
      records.push({ cellIndex: index, edgeIndex: edge }); edgeMap.set(key, records);
    }
  }
  for (let i = 0; i < subdivisions; i += 1) {
    for (let j = 0; j < subdivisions - i; j += 1) {
      addCell([[i, j], [i + 1, j], [i, j + 1]]);
      if (i + j < subdivisions - 1) addCell([[i + 1, j], [i + 1, j + 1], [i, j + 1]]);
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

function buildIsothermalSlice(modelId, temperature, composition, group) {
  const cells = buildCompositionCells(25);
  const positionsByKey = new Map();
  const boundaryPositions = [];
  const yOffset = 0.016;
  for (const cell of cells) {
    const cellState = phaseState(modelId, cell.center, temperature);
    const phaseKey = canonicalPhaseKey(cellState.phases);
    const points = cell.compositions.map((comp) => compositionToVector(comp, temperature));
    points.forEach((point) => { point.y += yOffset; });
    const positions = positionsByKey.get(phaseKey) ?? [];
    positions.push(points[0].x, points[0].y, points[0].z, points[1].x, points[1].y, points[1].z, points[2].x, points[2].y, points[2].z);
    positionsByKey.set(phaseKey, positions);

    for (let edge = 0; edge < 3; edge += 1) {
      const neighborIndex = cell.neighbors[edge];
      if (neighborIndex === null || cell.index > neighborIndex) continue;
      const neighborCenter = cells[neighborIndex].center;
      const neighborState = phaseState(modelId, neighborCenter, temperature);
      const neighborKey = canonicalPhaseKey(neighborState.phases);
      if (neighborKey !== phaseKey) {
        const next = (edge + 1) % 3;
        const p = points[edge], q = points[next];
        boundaryPositions.push(p.x, p.y + 0.003, p.z, q.x, q.y + 0.003, q.z);
      }
    }
  }

  for (const [key, positions] of positionsByKey) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      color: phaseColor(key), roughness: 0.54, transparent: true, opacity: 0.88,
      side: THREE.DoubleSide, depthWrite: true
    }));
    mesh.name = `Corte isotérmico ${key}`; mesh.renderOrder = 8; group.add(mesh);
  }

  const baseY = temperatureToHeight(temperature) * VOLUME_HEIGHT + yOffset + 0.004;
  const trianglePoints = [WORLD.A, WORLD.B, WORLD.C].map((point) => point.clone().setY(baseY));
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([...trianglePoints, trianglePoints[0]]),
    new THREE.LineBasicMaterial({ color: 0xf7fbfd, transparent: true, opacity: 0.96 })
  ));
  if (boundaryPositions.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(boundaryPositions, 3));
    group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x172f42, transparent: true, opacity: 0.96 })));
  }

  const selected = compositionToVector(composition, temperature);
  selected.y += yOffset + 0.035;
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), new THREE.MeshStandardMaterial({
    color: PALETTE.selected, emissive: 0x7d4e08, emissiveIntensity: 0.24, roughness: 0.28
  }));
  marker.position.copy(selected); group.add(marker);

  const basal = compositionToVector(composition, TEMPERATURE_MIN);
  const guide = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([basal, selected]),
    new THREE.LineDashedMaterial({ color: PALETTE.selected, dashSize: 0.07, gapSize: 0.045, transparent: true, opacity: 0.9 })
  );
  guide.computeLineDistances(); group.add(guide);
}

function addBasalSelectionMarker(group, composition) {
  const point = compositionToVector(composition, TEMPERATURE_MIN);
  point.y += 0.035;
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.055, 22, 16), new THREE.MeshStandardMaterial({
    color: PALETTE.selected, emissive: 0x7b540b, emissiveIntensity: 0.38,
    roughness: 0.22, metalness: 0.1
  }));
  marker.position.copy(point); marker.name = 'Puntero de composición sobre el plano basal'; group.add(marker);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.092, 32), new THREE.MeshBasicMaterial({
    color: PALETTE.selected, side: THREE.DoubleSide, transparent: true, opacity: 0.95
  }));
  ring.rotation.x = -Math.PI / 2; ring.position.copy(point); ring.position.y += 0.006; group.add(ring);
}

export function createTernary3DView(canvas, options = {}) {
  if (!canvas) throw new Error('No se encontró el lienzo del diagrama ternario.');
  const host = canvas.parentElement ?? canvas;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10283b);
  const camera = new THREE.PerspectiveCamera(39, 1, 0.1, 100);
  const target = new THREE.Vector3(0, VOLUME_HEIGHT * 0.50, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = true;
  controls.minDistance = 3.2;
  controls.maxDistance = 10.5;
  controls.minPolarAngle = 0.16;
  controls.maxPolarAngle = Math.PI * 0.49;

  scene.add(new THREE.HemisphereLight(0xe5f3ff, 0x26384a, 1.55));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.1); keyLight.position.set(-4, 7, 5); scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0x8cc9e8, 1.05); fillLight.position.set(5, 3, -4); scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xffffff, 0.9); rimLight.position.set(0, 5, -6); scene.add(rimLight);
  const floorGrid = new THREE.GridHelper(5.2, 20, 0x66859a, 0x365368);
  floorGrid.position.y = -0.10; floorGrid.material.transparent = true; floorGrid.material.opacity = 0.18; scene.add(floorGrid);

  const staticFrame = new THREE.Group(); scene.add(staticFrame); addTrianglePrismFrame(staticFrame);
  const volumeGroup = new THREE.Group(); const surfaceGroup = new THREE.Group();
  const binaryFaceGroup = new THREE.Group();
  const sliceGroup = new THREE.Group(); const basalMarkerGroup = new THREE.Group();
  scene.add(binaryFaceGroup, volumeGroup, surfaceGroup, sliceGroup, basalMarkerGroup);

  let currentModel = null;
  let currentBinaryModel = null;
  let currentOptions = { showLiquidus: true, showSolidus: true, showSolvus: true, showPhaseVolumes: true, showBinaryFaces: true };
  let compositionHandler = typeof options.onCompositionChange === 'function' ? options.onCompositionChange : () => {};
  let selectionMode = false;
  let selecting = false;
  let animationFrame = 0;
  let disposed = false;
  let lastWidth = 0; let lastHeight = 0;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const basalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();

  function fitCamera(resetOrientation = true) {
    const rect = host.getBoundingClientRect();
    const width = Math.max(280, rect.width || 760);
    const height = Math.max(300, rect.height || 510);
    camera.aspect = width / height; camera.updateProjectionMatrix();
    const direction = resetOrientation
      ? new THREE.Vector3(4.4, 3.15, 5.5).normalize()
      : camera.position.clone().sub(controls.target).normalize();
    const radius = Math.sqrt(1.12 ** 2 + (VOLUME_HEIGHT / 2) ** 2 + 1.25 ** 2);
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
    const limitingFov = Math.min(verticalFov, horizontalFov);
    const distance = radius / Math.sin(limitingFov / 2) * 1.18;
    camera.position.copy(target).addScaledVector(direction, distance);
    controls.target.copy(target); controls.update();
  }

  function resize() {
    const rect = host.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || 760));
    const height = Math.max(1, Math.round(rect.height || 510));
    if (width === lastWidth && height === lastHeight) return;
    const firstSize = lastWidth === 0;
    lastWidth = width; lastHeight = height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height; camera.updateProjectionMatrix();
    if (firstSize) fitCamera(true);
  }

  function applyVisibility() {
    volumeGroup.visible = currentOptions.showPhaseVolumes !== false;
    binaryFaceGroup.visible = currentOptions.showBinaryFaces !== false;
    const applyBinaryCurveVisibility = (object) => {
      if (!object.name) return;
      const name = object.name.toLowerCase();
      if (name.includes('liquidus')) object.visible = currentOptions.showLiquidus;
      else if (name.includes('solidus') || name.includes('eutéctica')) object.visible = currentOptions.showSolidus;
      else if (name.includes('solvus')) object.visible = currentOptions.showSolvus;
    };
    binaryFaceGroup.traverse(applyBinaryCurveVisibility);
    for (const child of surfaceGroup.children) {
      if (child.name.toLowerCase().includes('liquidus')) child.visible = currentOptions.showLiquidus;
      else if (child.name.toLowerCase().includes('solidus')) child.visible = currentOptions.showSolidus;
      else if (child.name.toLowerCase().includes('solvus')) child.visible = currentOptions.showSolvus;
    }
  }

  function buildModel(modelId) {
    disposeGroup(volumeGroup); disposeGroup(surfaceGroup);
    if (modelId === 'partial' || modelId === 'insoluble') {
      // En los modelos eutécticos, las tres superficies primarias se construyen
      // con el mismo tipo de solubilidad en AB, BC y CA.
      addPrimaryVolumes(volumeGroup, modelId);
      addPrimaryLiquidusSurfaces(surfaceGroup, modelId);
      addPrimarySolidusSurfaces(surfaceGroup, modelId);
      if (modelId === 'partial') addPartialSolvusSurfaces(surfaceGroup);
      addPrimaryEutecticValleys(surfaceGroup, modelId);
    } else {
      addPhaseVolumes(volumeGroup, modelId);
      addSurface(surfaceGroup, modelId, 'liquidus');
      addSurface(surfaceGroup, modelId, 'solidus');
    }
    currentModel = modelId;
    disposeGroup(binaryFaceGroup);
    binaryFaceGroup.add(createBinaryDiagramFaces(modelId, WORLD, VOLUME_HEIGHT));
    currentBinaryModel = modelId;
    applyVisibility();
  }

  function updateSlice(modelId, temperature, composition) {
    disposeGroup(sliceGroup);
    buildIsothermalSlice(modelId, temperature, composition, sliceGroup);
    disposeGroup(basalMarkerGroup);
    addBasalSelectionMarker(basalMarkerGroup, composition);
  }

  function render() {
    if (disposed) return;
    controls.update();
    renderer.render(scene, camera);
    animationFrame = window.requestAnimationFrame(render);
  }

  function update({ modelId, temperature, composition, showLiquidus = true, showSolidus = true, showSolvus = true, showPhaseVolumes = true, showBinaryFaces = true }) {
    currentOptions = { showLiquidus, showSolidus, showSolvus, showPhaseVolumes, showBinaryFaces };
    if (currentModel !== modelId || currentBinaryModel !== modelId) buildModel(modelId);
    applyVisibility();
    updateSlice(modelId, temperature, composition);
  }

  function setSelectionMode(enabled) {
    selectionMode = Boolean(enabled);
    selecting = false;
    controls.enabled = !selectionMode;
    canvas.classList.toggle('is-selecting-composition', selectionMode);
    canvas.dataset.selectionMode = selectionMode ? 'true' : 'false';
    canvas.setAttribute('aria-label', selectionMode
      ? 'Modo de selección activo: arrastra sobre la proyección del plano basal para elegir la composición.'
      : 'Escena WebGL 3D. Arrastra para orbitar, usa la rueda para acercar y alejar.');
    return selectionMode;
  }

  function pickCompositionFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (!raycaster.ray.intersectPlane(basalPlane, hitPoint)) return;
    const composition = compositionFromBasalCoordinates(hitPoint.x, hitPoint.z);
    if (composition) compositionHandler(composition);
  }

  function onSelectionPointerDown(event) {
    if (!selectionMode || (event.button !== 0 && event.pointerType === 'mouse')) return;
    event.preventDefault(); event.stopImmediatePropagation();
    selecting = true;
    canvas.setPointerCapture?.(event.pointerId);
    pickCompositionFromEvent(event);
  }
  function onSelectionPointerMove(event) {
    if (!selectionMode || !selecting) return;
    event.preventDefault(); event.stopImmediatePropagation();
    pickCompositionFromEvent(event);
  }
  function onSelectionPointerEnd(event) {
    if (!selectionMode || !selecting) return;
    event.preventDefault(); event.stopImmediatePropagation();
    selecting = false;
    if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  canvas.addEventListener('pointerdown', onSelectionPointerDown, true);
  canvas.addEventListener('pointermove', onSelectionPointerMove, true);
  canvas.addEventListener('pointerup', onSelectionPointerEnd, true);
  canvas.addEventListener('pointercancel', onSelectionPointerEnd, true);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host); resize();
  buildModel('partial');
  render();

  return {
    update,
    resetView() { fitCamera(true); },
    setSelectionMode,
    isSelectionMode() { return selectionMode; },
    setCompositionChangeHandler(handler) { compositionHandler = typeof handler === 'function' ? handler : () => {}; },
    dispose() {
      disposed = true;
      if (animationFrame) cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect(); controls.dispose();
      canvas.removeEventListener('pointerdown', onSelectionPointerDown, true);
      canvas.removeEventListener('pointermove', onSelectionPointerMove, true);
      canvas.removeEventListener('pointerup', onSelectionPointerEnd, true);
      canvas.removeEventListener('pointercancel', onSelectionPointerEnd, true);
      disposeGroup(binaryFaceGroup); disposeGroup(volumeGroup); disposeGroup(surfaceGroup); disposeGroup(sliceGroup); disposeGroup(basalMarkerGroup); disposeGroup(staticFrame);
      renderer.dispose(); renderer.forceContextLoss();
    }
  };
}
