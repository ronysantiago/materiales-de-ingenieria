/**
 * Modelos ternarios genéricos A-B-C para el Laboratorio de Diagramas de Fase.
 *
 * Los tres modelos representan un sistema ternario COMPLETO. El comportamiento
 * elegido se aplica de forma uniforme al interior y a sus tres caras binarias:
 * AB, BC y CA. Son modelos didácticos, no datos experimentales ni CALPHAD.
 */
import {
  BINARY_EDGE_DEFINITIONS,
  BINARY_MELTING_TEMPERATURES,
  binaryLiquidusTemperature,
  binarySolidusTemperature,
  binaryPhaseState,
  getBinaryEdgeForComposition
} from './binary-models.js';

export const TEMPERATURE_MIN = 300;
export const TEMPERATURE_MAX = 1600;
export const TEMPERATURE_SPAN = TEMPERATURE_MAX - TEMPERATURE_MIN;
export const VOLUME_HEIGHT = 2.55;

export const PARTIAL_SYSTEM = Object.freeze({
  eutectic: Object.freeze({ temperature: 720, composition: Object.freeze([1 / 3, 1 / 3, 1 / 3]) }),
  melting: Object.freeze({ α: 1450, β: 1260, γ: 1375 }),
  binaryEutectics: Object.freeze({ AB: 965, BC: 885, CA: 925 }),
  edgeEutecticCompositions: Object.freeze({
    AB: Object.freeze([0.5, 0.5, 0]),
    BC: Object.freeze([0, 0.5, 0.5]),
    CA: Object.freeze([0.5, 0, 0.5])
  }),
  solvus: Object.freeze({ thresholdLow: 0.82, thresholdHigh: 0.64, upperTemperature: 720 })
});

export const INSOLUBLE_SYSTEM = Object.freeze({
  eutectic: Object.freeze({ temperature: 650, composition: Object.freeze([1 / 3, 1 / 3, 1 / 3]) }),
  melting: Object.freeze({ A: 1450, B: 1260, C: 1375 }),
  binaryEutectics: Object.freeze({ AB: 930, BC: 850, CA: 895 }),
  edgeEutecticCompositions: Object.freeze({
    AB: Object.freeze([0.5, 0.5, 0]),
    BC: Object.freeze([0, 0.5, 0.5]),
    CA: Object.freeze([0.5, 0, 0.5])
  })
});

export const TERNARY_MODELS = Object.freeze({
  complete: Object.freeze({
    label: 'Solubilidad sólida total',
    shortLabel: 'Total',
    baseLiquidus: 1320,
    mushyRange: 176,
    description: 'A, B y C son completamente solubles entre sí en estado sólido. Las tres caras AB, BC y CA son sistemas isomorfos y el sólido es una única solución α.',
    note: 'Modelo ternario genérico con una solución sólida continua α.'
  }),
  partial: Object.freeze({
    label: 'Solubilidad sólida parcial',
    shortLabel: 'Parcial',
    baseLiquidus: 1260,
    mushyRange: 165,
    description: 'A-B, B-C y C-A presentan solubilidad sólida parcial. Las tres caras muestran soluciones terminales, campos bifásicos α+β y sus propias curvas solvus.',
    note: 'Modelo ternario eutéctico genérico con solubilidad sólida parcial en las tres parejas.'
  }),
  insoluble: Object.freeze({
    label: 'Insolubilidad en estado sólido',
    shortLabel: 'Insolubles',
    baseLiquidus: 1190,
    mushyRange: 130,
    description: 'A, B y C son miscibles en estado líquido, pero no presentan solubilidad sólida mutua. Las tres caras son eutécticos binarios con sólidos A, B y C separados.',
    note: 'Modelo ternario genérico con insolubilidad sólida mutua.'
  })
});

export const PHASE_COLORS = Object.freeze({
  L: '#efb83f',
  α: '#269aa8', β: '#8768c5', γ: '#e1784e',
  'α+β': '#4e79b9', 'α+γ': '#5e9b70', 'β+γ': '#b96491', 'α+β+γ': '#788493',
  'L+α': '#d99d37', 'L+β': '#a986bd', 'L+γ': '#d97948',
  'L+α+β': '#987d9e', 'L+α+γ': '#a08d4c', 'L+β+γ': '#a96d7d', 'L+α+β+γ': '#817b6d',
  A: '#269aa8', B: '#8768c5', C: '#e1784e',
  'A+B': '#4e79b9', 'A+C': '#5e9b70', 'B+C': '#b96491', 'A+B+C': '#788493',
  'L+A': '#d99d37', 'L+B': '#a986bd', 'L+C': '#d97948',
  'L+A+B': '#987d9e', 'L+A+C': '#a08d4c', 'L+B+C': '#a96d7d', 'L+A+B+C': '#817b6d'
});

const PARTIAL_PHASES = ['α', 'β', 'γ'];
const COMPONENT_PHASES = ['A', 'B', 'C'];
const PHASE_INDEX = { α: 0, β: 1, γ: 2, A: 0, B: 1, C: 2 };
const MELTING_BY_COMPONENT = BINARY_MELTING_TEMPERATURES;
const EDGE_ORDER = ['AB', 'BC', 'CA'];

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeComposition(a, b, c) {
  const values = [a, b, c].map((value) => Math.max(0, Number(value) || 0));
  const total = values.reduce((sum, value) => sum + value, 0) || 1;
  return values.map((value) => value / total);
}

function modelIdOf(value) {
  return value === 'limited' ? 'insoluble' : (TERNARY_MODELS[value] ? value : 'partial');
}

function systemFor(modelId) {
  return modelIdOf(modelId) === 'insoluble' ? INSOLUBLE_SYSTEM : PARTIAL_SYSTEM;
}

function phaseNamesFor(modelId) {
  return modelIdOf(modelId) === 'insoluble' ? COMPONENT_PHASES : PARTIAL_PHASES;
}

function phaseIndex(phase) {
  return typeof phase === 'number' ? phase : (PHASE_INDEX[phase] ?? 0);
}

function toLocalComposition(index, composition) {
  const [a, b, c] = composition;
  if (index === 0) return [a, b, c];
  if (index === 1) return [b, c, a];
  return [c, a, b];
}

function fromLocalComposition(index, local) {
  const [m, n, p] = local;
  if (index === 0) return [m, n, p];
  if (index === 1) return [p, m, n];
  return [n, p, m];
}

/** Mapea un cuadrado paramétrico a uno de los tres campos primarios del triángulo. */
export function ternaryPatchComposition(modelId, phase, u, v) {
  const index = phaseIndex(phase);
  const U = clamp(Number(u), 0, 1);
  const V = clamp(Number(v), 0, 1);
  const uv = U * V;
  const local = [
    1 - 0.5 * U - 0.5 * V + uv / 3,
    0.5 * U - uv / 6,
    0.5 * V - uv / 6
  ];
  return normalizeComposition(...fromLocalComposition(index, local));
}

export function partialPatchComposition(phase, u, v) {
  return ternaryPatchComposition('partial', phase, u, v);
}

export function partialPatchCoordinates(phase, composition) {
  const index = phaseIndex(phase);
  const [, n, p] = toLocalComposition(index, normalizeComposition(...composition));
  const difference = 2 * (n - p);
  const discriminant = Math.max(0, 9 - 12 * (n + p) + difference * difference);
  const sum = 3 - Math.sqrt(discriminant);
  return { u: clamp((sum + difference) / 2, 0, 1), v: clamp((sum - difference) / 2, 0, 1) };
}

function pairKey(i, j) {
  const names = ['A', 'B', 'C'];
  const pair = [names[i], names[j]].sort().join('');
  return pair === 'AC' ? 'CA' : pair;
}

function edgeCompositionFor(modelId, pair) {
  const system = systemFor(modelId);
  return [...(system.edgeEutecticCompositions[pair] ?? [1 / 3, 1 / 3, 1 / 3])];
}

function coonsTemperature(modelId, index, u, v) {
  const id = modelIdOf(modelId);
  const system = systemFor(id);
  const phaseNames = phaseNamesFor(id);
  const phase = phaseNames[index];
  const nextPair = pairKey(index, (index + 1) % 3);
  const prevPair = pairKey(index, (index + 2) % 3);
  const tm = system.melting[phase];
  const tNext = system.binaryEutectics[nextPair];
  const tPrev = system.binaryEutectics[prevPair];
  const tq = system.eutectic.temperature;

  const bottom = tNext + (tm - tNext) * Math.pow(1 - u, 1.28);
  const left = tPrev + (tm - tPrev) * Math.pow(1 - v, 1.22);
  const right = tq + (tNext - tq) * Math.pow(1 - v, 1.34);
  const top = tq + (tPrev - tq) * Math.pow(1 - u, 1.34);
  const bilinear = (1 - u) * (1 - v) * tm
    + u * (1 - v) * tNext
    + (1 - u) * v * tPrev
    + u * v * tq;
  const dome = 54 * 16 * u * (1 - u) * v * (1 - v);
  const twist = 14 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * (u - v);
  return (1 - v) * bottom + v * top + (1 - u) * left + u * right - bilinear + dome + twist;
}

export function ternaryPatchTemperature(modelId, phase, u, v) {
  const index = phaseIndex(phase);
  return coonsTemperature(modelId, index, clamp(Number(u), 0, 1), clamp(Number(v), 0, 1));
}

export function partialPatchTemperature(phase, u, v) {
  return ternaryPatchTemperature('partial', phase, u, v);
}

export function ternaryPrimaryPhase(modelId, composition) {
  if (modelIdOf(modelId) === 'complete') return 'α';
  const values = normalizeComposition(...composition);
  const index = values.indexOf(Math.max(...values));
  return phaseNamesFor(modelId)[index];
}

export function partialPrimaryPhase(composition) {
  return ternaryPrimaryPhase('partial', composition);
}

export function ternaryValleyTemperature(modelId, pair, progress) {
  const system = systemFor(modelId);
  const key = String(pair).toUpperCase();
  const binaryTemperature = system.binaryEutectics[key];
  if (binaryTemperature === undefined) return system.eutectic.temperature;
  const s = clamp(Number(progress), 0, 1);
  return system.eutectic.temperature + (binaryTemperature - system.eutectic.temperature) * Math.pow(1 - s, 1.34);
}

export function partialValleyTemperature(pair, progress) {
  return ternaryValleyTemperature('partial', pair, progress);
}

export function ternaryBinaryEutecticComposition(modelId, pair) {
  return edgeCompositionFor(modelId, String(pair).toUpperCase());
}

export function partialBinaryEutecticComposition(pair) {
  return ternaryBinaryEutecticComposition('partial', pair);
}

export function ternaryEutectic(modelId) {
  const eutectic = systemFor(modelId).eutectic;
  return { composition: [...eutectic.composition], temperature: eutectic.temperature };
}

export function partialTernaryEutectic() {
  return ternaryEutectic('partial');
}

/**
 * Interpolación ternaria que reproduce exactamente cada curva binaria en su
 * arista. La corrección de cada pareja se anula en los otros dos vértices.
 */
function pairwiseBinarySurface(modelId, kind, composition) {
  const [a, b, c] = normalizeComposition(...composition);
  const values = [a, b, c];
  const base = a * MELTING_BY_COMPONENT.A + b * MELTING_BY_COMPONENT.B + c * MELTING_BY_COMPONENT.C;
  const pairs = [
    { key: 'AB', start: 0, end: 1 },
    { key: 'BC', start: 1, end: 2 },
    { key: 'CA', start: 2, end: 0 }
  ];
  let correction = 0;
  for (const pair of pairs) {
    const sum = values[pair.start] + values[pair.end];
    if (sum <= 1e-12) continue;
    const x = values[pair.end] / sum;
    const tmStart = MELTING_BY_COMPONENT[['A', 'B', 'C'][pair.start]];
    const tmEnd = MELTING_BY_COMPONENT[['A', 'B', 'C'][pair.end]];
    const linear = tmStart * (1 - x) + tmEnd * x;
    const curve = kind === 'liquidus'
      ? binaryLiquidusTemperature(pair.key, modelId, x)
      : binarySolidusTemperature(pair.key, modelId, x);
    correction += sum * sum * (curve - linear);
  }
  return base + correction;
}

function correctedEutecticSolidus(modelId, composition) {
  const system = systemFor(modelId);
  const raw = pairwiseBinarySurface(modelId, 'solidus', composition);
  const q = system.eutectic.composition;
  const rawAtQ = pairwiseBinarySurface(modelId, 'solidus', q);
  const [a, b, c] = normalizeComposition(...composition);
  const interiorWeight = 27 * a * b * c;
  return raw + interiorWeight * (system.eutectic.temperature - rawAtQ);
}

export function terminalSolvusThreshold(modelId, temperature) {
  const id = modelIdOf(modelId);
  if (id !== 'partial') return null;
  const { thresholdLow, thresholdHigh, upperTemperature } = PARTIAL_SYSTEM.solvus;
  const hotness = clamp((temperature - TEMPERATURE_MIN) / (upperTemperature - TEMPERATURE_MIN), 0, 1);
  return thresholdLow + (thresholdHigh - thresholdLow) * hotness;
}

export function liquidusTemperature(modelId, composition) {
  const id = modelIdOf(modelId);
  const safe = normalizeComposition(...composition);
  if (id === 'complete') return pairwiseBinarySurface('complete', 'liquidus', safe);
  const phase = ternaryPrimaryPhase(id, safe);
  const { u, v } = partialPatchCoordinates(phase, safe);
  return ternaryPatchTemperature(id, phase, u, v);
}

export function solidusTemperature(modelId, composition) {
  const id = modelIdOf(modelId);
  const safe = normalizeComposition(...composition);
  if (id === 'complete') return pairwiseBinarySurface('complete', 'solidus', safe);
  return correctedEutecticSolidus(id, safe);
}

function solidPhaseSet(modelId, composition, temperature) {
  const id = modelIdOf(modelId);
  const values = normalizeComposition(...composition);
  if (id === 'complete') return ['α'];
  if (id === 'insoluble') return COMPONENT_PHASES.filter((_, index) => values[index] > 1e-7);

  const sorted = values.map((value, index) => ({ value, label: PARTIAL_PHASES[index] })).sort((x, y) => y.value - x.value);
  const threshold = terminalSolvusThreshold(id, temperature);
  if (sorted[0].value >= threshold) return [sorted[0].label];
  if (sorted[2].value < 0.115) return sorted.slice(0, 2).map((item) => item.label).sort((x, y) => PARTIAL_PHASES.indexOf(x) - PARTIAL_PHASES.indexOf(y));
  return PARTIAL_PHASES;
}

function partialMushySolids(composition) {
  const values = normalizeComposition(...composition);
  const order = [0, 1, 2].sort((i, j) => values[j] - values[i]);
  const [first, second, third] = order.map((index) => values[index]);
  if (first - second < 0.035 && second - third > 0.045) return [PARTIAL_PHASES[order[0]], PARTIAL_PHASES[order[1]]];
  if (first - third < 0.045) return [...PARTIAL_PHASES];
  return [PARTIAL_PHASES[order[0]]];
}

function canonicalPhases(phases, modelId) {
  const order = modelId === 'insoluble' ? ['L', 'A', 'B', 'C'] : ['L', 'α', 'β', 'γ'];
  const set = new Set(phases);
  return order.filter((phase) => set.has(phase));
}

export function phaseState(modelId, composition, temperature) {
  const id = modelIdOf(modelId);
  const safeComposition = normalizeComposition(...composition);
  const t = Number(temperature);

  // Las tres caras binarias usan exactamente el mismo modelo global elegido.
  const edgeInfo = getBinaryEdgeForComposition(safeComposition, 1e-7);
  if (edgeInfo) return binaryPhaseState(edgeInfo.edge, id, edgeInfo.x, t);

  const liquidus = liquidusTemperature(id, safeComposition);
  const rawSolidus = solidusTemperature(id, safeComposition);
  const solidus = Math.min(rawSolidus, liquidus - 0.25);
  const solidFraction = clamp((liquidus - t) / Math.max(0.25, liquidus - solidus), 0, 1);
  const liquidFraction = 1 - solidFraction;
  let phases;
  let invariantState = false;

  if (id === 'partial' || id === 'insoluble') {
    const system = systemFor(id);
    const q = system.eutectic.composition;
    const nearQ = safeComposition.every((value, index) => Math.abs(value - q[index]) < 0.004);
    if (nearQ && Math.abs(t - system.eutectic.temperature) < 0.75) {
      phases = id === 'partial' ? ['L', 'α', 'β', 'γ'] : ['L', 'A', 'B', 'C'];
      invariantState = true;
    }
  }

  if (!phases) {
    if (t >= liquidus) phases = ['L'];
    else if (t > solidus) {
      const primary = id === 'complete'
        ? 'α'
        : id === 'insoluble'
          ? ternaryPrimaryPhase(id, safeComposition)
          : partialMushySolids(safeComposition);
      phases = ['L', ...(Array.isArray(primary) ? primary : [primary])];
    } else phases = solidPhaseSet(id, safeComposition, t);
  }

  let solid = solidFraction;
  let liquid = liquidFraction;
  if (invariantState) { solid = 0.5; liquid = 0.5; }
  phases = canonicalPhases(phases, id);
  const phaseLabel = phases.join(' + ');
  let regionDescription;
  if (invariantState) {
    regionDescription = id === 'partial'
      ? 'Reacción eutéctica ternaria esquemática: L → α + β + γ.'
      : 'Reacción eutéctica ternaria esquemática: L → A + B + C.';
  } else if (solid <= 0) {
    regionDescription = 'Líquido: la temperatura supera la superficie liquidus de la composición seleccionada.';
  } else if (solid >= 1) {
    regionDescription = id === 'complete'
      ? 'Solución sólida α única: A, B y C permanecen solubles en estado sólido.'
      : id === 'partial'
        ? `Estado sólido: ${phaseLabel}. Las soluciones terminales presentan solubilidad limitada.`
        : 'Estado sólido: los componentes A, B y C permanecen como fases sólidas separadas.';
  } else {
    regionDescription = `Intervalo de solidificación: coexisten ${phaseLabel}. La fracción se interpola didácticamente.`;
  }

  return {
    composition: safeComposition,
    temperature: t,
    liquidus,
    solidus,
    solidFraction: solid,
    liquidFraction: liquid,
    solidPhases: phases.filter((phase) => phase !== 'L'),
    phases,
    phaseLabel,
    regionDescription,
    isMushy: solid > 0 && solid < 1,
    invariantState,
    primaryPhase: ternaryPrimaryPhase(id, safeComposition)
  };
}

export function phaseColor(modelId, composition, temperature) {
  const result = phaseState(modelId, composition, temperature);
  const solids = result.solidPhases;
  if (result.solidFraction >= 1) return PHASE_COLORS[solids.join('+')] ?? PHASE_COLORS[solids[0]] ?? '#8795a2';
  const key = ['L', ...solids].join('+');
  return PHASE_COLORS[key] ?? (solids.length ? PHASE_COLORS[solids[0]] : PHASE_COLORS.L);
}

export function compositionToWorld(composition, normalizedTemperature = 0) {
  const [a, b, c] = normalizeComposition(...composition);
  return {
    x: -a + b,
    y: clamp(normalizedTemperature, 0, 1) * VOLUME_HEIGHT,
    z: -0.58 * (a + b) + 1.16 * c
  };
}

export function compositionFromBasalCoordinates(x, z, tolerance = 0.018) {
  const c = (Number(z) + 0.58) / 1.74;
  const remainder = 1 - c;
  const b = (remainder + Number(x)) / 2;
  const a = (remainder - Number(x)) / 2;
  if (a < -tolerance || b < -tolerance || c < -tolerance || a > 1 + tolerance || b > 1 + tolerance || c > 1 + tolerance) return null;
  return normalizeComposition(clamp(a, 0, 1), clamp(b, 0, 1), clamp(c, 0, 1));
}

export function temperatureToHeight(temperature) {
  return clamp((temperature - TEMPERATURE_MIN) / TEMPERATURE_SPAN, 0, 1);
}

export function sampleTriangle(subdivisions, callback) {
  const n = Math.max(2, Math.floor(subdivisions));
  const triangles = [];
  const compositionAt = (i, j) => normalizeComposition(n - i - j, i, j);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n - i; j += 1) {
      const p1 = compositionAt(i, j);
      const p2 = compositionAt(i + 1, j);
      const p3 = compositionAt(i, j + 1);
      triangles.push(callback([p1, p2, p3]));
      if (i + j < n - 1) {
        const p4 = compositionAt(i + 1, j + 1);
        triangles.push(callback([p2, p4, p3]));
      }
    }
  }
  return triangles;
}
