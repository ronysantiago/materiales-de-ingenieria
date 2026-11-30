/**
 * Construye los tres diagramas binarios sobre las caras verticales AB, BC y CA
 * del prisma ternario. Los campos son modelos genéricos didácticos.
 */
import * as THREE from 'three';
import {
  BINARY_EDGE_DEFINITIONS,
  binaryModelForTernary,
  BINARY_TEMPERATURE_MIN,
  binaryEutecticParameters,
  binaryLiquidusTemperature,
  binarySolidusTemperature,
  binarySolvusLimits,
  binaryPhaseState
} from './binary-models.js';
import { PHASE_COLORS, TEMPERATURE_MAX } from './ternary-model.js';

const PHASE_ORDER = ['L', 'A', 'B', 'C', 'α', 'β', 'γ'];
const PALETTE = {
  liquidus: 0xff744b,
  solidus: 0x37b978,
  eutectic: 0xf5d34e,
  solvus: 0x9875bd,
  boundary: 0xf2f7fb,
  title: '#f6fbff',
  marker: 0xffe18b
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function phaseKey(phases) {
  const set = new Set(phases);
  return PHASE_ORDER.filter((phase) => set.has(phase)).join('+');
}

function hexForPhase(key) {
  return new THREE.Color(PHASE_COLORS[key] ?? '#8594a2');
}

function facePoint(edgeId, x, temperature, world, height, normal, offset = 0.014) {
  const edge = BINARY_EDGE_DEFINITIONS[edgeId];
  const point = world[edge.start].clone().lerp(world[edge.end], clamp(x, 0, 1));
  point.addScaledVector(normal, offset);
  point.y = ((temperature - BINARY_TEMPERATURE_MIN) / (TEMPERATURE_MAX - BINARY_TEMPERATURE_MIN)) * height;
  return point;
}

function outwardNormal(edgeId, world) {
  const edge = BINARY_EDGE_DEFINITIONS[edgeId];
  const center = world.A.clone().add(world.B).add(world.C).multiplyScalar(1 / 3);
  const midpoint = world[edge.start].clone().add(world[edge.end]).multiplyScalar(0.5);
  const normal = midpoint.sub(center);
  normal.y = 0;
  return normal.normalize();
}

function makeLabelSprite(text, color = PALETTE.title, scale = [0.33, 0.12]) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.font = '700 54px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = color;
  context.shadowColor = 'rgba(4, 15, 25, .9)';
  context.shadowBlur = 12;
  context.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(scale[0], scale[1], 1);
  return sprite;
}

function addTube(group, points, color, radius = 0.006, name = 'Curva binaria') {
  if (points.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const geometry = new THREE.TubeGeometry(curve, Math.max(48, points.length * 2), radius, 7, false);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.09,
    roughness: 0.38,
    metalness: 0.02,
    depthTest: true
  }));
  mesh.name = name;
  mesh.renderOrder = 14;
  group.add(mesh);
}

function makeBinaryRegionMesh(edgeId, mode, world, height, normal, nx = 56, ny = 42) {
  const positionsByPhase = new Map();
  const keys = Array.from({ length: nx }, () => Array(ny).fill(''));
  const tAt = (j) => BINARY_TEMPERATURE_MIN + (TEMPERATURE_MAX - BINARY_TEMPERATURE_MIN) * j / ny;
  const xAt = (i) => i / nx;
  const pushTriangle = (target, p0, p1, p2) => {
    target.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  };

  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < ny; j += 1) {
      const x0 = xAt(i), x1 = xAt(i + 1);
      const t0 = tAt(j), t1 = tAt(j + 1);
      const midState = binaryPhaseState(edgeId, mode, (x0 + x1) / 2, (t0 + t1) / 2);
      const key = phaseKey(midState.phases);
      keys[i][j] = key;
      const p00 = facePoint(edgeId, x0, t0, world, height, normal);
      const p10 = facePoint(edgeId, x1, t0, world, height, normal);
      const p11 = facePoint(edgeId, x1, t1, world, height, normal);
      const p01 = facePoint(edgeId, x0, t1, world, height, normal);
      const target = positionsByPhase.get(key) ?? [];
      pushTriangle(target, p00, p10, p11);
      pushTriangle(target, p00, p11, p01);
      positionsByPhase.set(key, target);
    }
  }

  const group = new THREE.Group();
  group.name = `Diagrama binario ${edgeId} · ${mode}`;
  for (const [key, positions] of positionsByPhase) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    const opacity = key === 'L' ? 0.30 : key.includes('L+') ? 0.38 : 0.46;
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: hexForPhase(key),
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    }));
    mesh.name = `Campo ${key} en ${edgeId}`;
    mesh.renderOrder = 2;
    group.add(mesh);
  }

  // Contornos de transición entre celdas etiquetadas con conjuntos de fases distintos.
  const boundaryPositions = [];
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < ny; j += 1) {
      const key = keys[i][j];
      if (i + 1 < nx && key !== keys[i + 1][j]) {
        const x = xAt(i + 1);
        boundaryPositions.push(
          ...facePoint(edgeId, x, tAt(j), world, height, normal, 0.018).toArray(),
          ...facePoint(edgeId, x, tAt(j + 1), world, height, normal, 0.018).toArray()
        );
      }
      if (j + 1 < ny && key !== keys[i][j + 1]) {
        const temperature = tAt(j + 1);
        boundaryPositions.push(
          ...facePoint(edgeId, xAt(i), temperature, world, height, normal, 0.018).toArray(),
          ...facePoint(edgeId, xAt(i + 1), temperature, world, height, normal, 0.018).toArray()
        );
      }
    }
  }
  if (boundaryPositions.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(boundaryPositions, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
      color: PALETTE.boundary, transparent: true, opacity: 0.70, depthTest: true
    }));
    lines.name = `Límites de campos binarios ${edgeId}`;
    lines.renderOrder = 11;
    group.add(lines);
  }
  return group;
}

function addBinaryCurves(group, edgeId, mode, world, height, normal) {
  const point = (x, t, offset = 0.026) => facePoint(edgeId, x, t, world, height, normal, offset);
  const steps = 140;
  const liquidus = [];
  const solidus = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = i / steps;
    liquidus.push(point(x, binaryLiquidusTemperature(edgeId, mode, x)));
    solidus.push(point(x, binarySolidusTemperature(edgeId, mode, x)));
  }
  addTube(group, liquidus, PALETTE.liquidus, 0.008, `Liquidus ${edgeId}`);
  addTube(group, solidus, PALETTE.solidus, 0.008, `Solidus ${edgeId}`);

  if (mode !== 'complete') {
    const params = binaryEutecticParameters(edgeId, mode);
    const eutecticX = params.eutecticComposition;
    const eutecticT = params.eutecticTemperature;
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.035, 18, 14), new THREE.MeshStandardMaterial({
      color: PALETTE.marker, emissive: PALETTE.marker, emissiveIntensity: 0.24, roughness: 0.3
    }));
    marker.position.copy(point(eutecticX, eutecticT, 0.045));
    marker.name = `Punto eutéctico ${edgeId}`;
    group.add(marker);
    const eLabel = makeLabelSprite('E', '#fff1a8', [0.14, 0.075]);
    eLabel.position.copy(point(eutecticX, eutecticT + 58, 0.05));
    group.add(eLabel);

    const xAlpha = mode === 'partial' ? params.alphaLimit : 0.004;
    const xBeta = mode === 'partial' ? params.betaLimit : 0.996;
    addTube(group, [point(xAlpha, eutecticT), point(xBeta, eutecticT)], PALETTE.eutectic, 0.0065, `Isoterma eutéctica ${edgeId}`);

    if (mode === 'partial') {
      const alphaSolvus = [];
      const betaSolvus = [];
      for (let i = 0; i <= 64; i += 1) {
        const temperature = BINARY_TEMPERATURE_MIN + (eutecticT - BINARY_TEMPERATURE_MIN) * i / 64;
        const limits = binarySolvusLimits(edgeId, mode, temperature);
        alphaSolvus.push(point(limits.alpha, temperature));
        betaSolvus.push(point(limits.beta, temperature));
      }
      addTube(group, alphaSolvus, PALETTE.solvus, 0.007, `Solvus ${BINARY_EDGE_DEFINITIONS[edgeId].startPhase} ${edgeId}`);
      addTube(group, betaSolvus, PALETTE.solvus, 0.007, `Solvus ${BINARY_EDGE_DEFINITIONS[edgeId].endPhase} ${edgeId}`);
    }
  }

  const edge = BINARY_EDGE_DEFINITIONS[edgeId];
  const title = makeLabelSprite(`${edge.start}–${edge.end}`, '#f6fbff', [0.34, 0.11]);
  title.position.copy(point(0.5, TEMPERATURE_MAX + 6, 0.06));
  group.add(title);

  const labels = mode === 'complete'
    ? [
        ['L', 0.50, 1510],
        ['L + α', 0.50, (binaryLiquidusTemperature(edgeId, mode, 0.5) + binarySolidusTemperature(edgeId, mode, 0.5)) / 2],
        ['α', 0.50, 540]
      ]
    : mode === 'partial'
      ? [
          ['L', 0.50, 1510],
          [`L + ${edge.startPhase}`, 0.20, 1100],
          [`L + ${edge.endPhase}`, 0.80, 1100],
          [edge.startPhase, 0.045, 520],
          [edge.endPhase, 0.955, 520],
          [`${edge.startPhase} + ${edge.endPhase}`, 0.50, 570]
        ]
      : [
          ['L', 0.50, 1510],
          [`L + ${edge.start}`, 0.20, 1130],
          [`L + ${edge.end}`, 0.80, 1130],
          [`${edge.start} + ${edge.end}`, 0.50, 535]
        ];
  for (const [text, x, temperature] of labels) {
    const sprite = makeLabelSprite(text, '#f8fbfd', text.length > 9 ? [0.40, 0.10] : [0.29, 0.10]);
    sprite.position.copy(point(x, temperature, 0.055));
    group.add(sprite);
  }
}

export function createBinaryDiagramFaces(modelId, world, height) {
  const group = new THREE.Group();
  const mode = binaryModelForTernary(modelId);
  group.name = `Diagramas binarios AB, BC y CA · modelo uniforme ${mode}`;
  for (const edgeId of Object.keys(BINARY_EDGE_DEFINITIONS)) {
    const normal = (() => {
      const edge = BINARY_EDGE_DEFINITIONS[edgeId];
      const center = world.A.clone().add(world.B).add(world.C).multiplyScalar(1 / 3);
      return world[edge.start].clone().add(world[edge.end]).multiplyScalar(0.5).sub(center).setY(0).normalize();
    })();
    group.add(makeBinaryRegionMesh(edgeId, mode, world, height, normal));
    addBinaryCurves(group, edgeId, mode, world, height, normal);
  }
  return group;
}
