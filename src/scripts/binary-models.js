/**
 * Diagramas binarios genéricos ubicados en las tres caras verticales del prisma
 * ternario A-B-C. No son datos experimentales ni resultados CALPHAD.
 *
 * Las tres caras heredan SIEMPRE el modelo ternario global seleccionado.
 *   AB: A -> B, BC: B -> C, CA: C -> A.
 */
export const BINARY_EDGE_DEFINITIONS = Object.freeze({
  AB: Object.freeze({ id: 'AB', start: 'A', end: 'B', startIndex: 0, endIndex: 1, startPhase: 'α', endPhase: 'β' }),
  BC: Object.freeze({ id: 'BC', start: 'B', end: 'C', startIndex: 1, endIndex: 2, startPhase: 'β', endPhase: 'γ' }),
  CA: Object.freeze({ id: 'CA', start: 'C', end: 'A', startIndex: 2, endIndex: 0, startPhase: 'γ', endPhase: 'α' })
});

export const BINARY_MODEL_OPTIONS = Object.freeze([
  Object.freeze({ value: 'complete', label: 'Solubilidad total (isomorfo)' }),
  Object.freeze({ value: 'partial', label: 'Solubilidad parcial (eutéctico)' }),
  Object.freeze({ value: 'insoluble', label: 'Insoluble en estado sólido' })
]);

export const DEFAULT_BINARY_MODELS = Object.freeze({ AB: 'partial', BC: 'partial', CA: 'partial' });

export function binaryModelForTernary(modelId) {
  return modelId === 'limited' ? 'insoluble' : (['complete', 'partial', 'insoluble'].includes(modelId) ? modelId : 'partial');
}

export function uniformBinaryModels(modelId) {
  const mode = binaryModelForTernary(modelId);
  return Object.freeze({ AB: mode, BC: mode, CA: mode });
}

export const BINARY_MELTING_TEMPERATURES = Object.freeze({ A: 1450, B: 1260, C: 1375 });
export const BINARY_TEMPERATURE_MIN = 300;

const EDGE_PARAMETERS = Object.freeze({
  AB: Object.freeze({ eutecticTemperature: 965, insolubleEutecticTemperature: 930, eutecticComposition: 0.5, alphaLimit: 0.22, betaLimit: 0.82 }),
  BC: Object.freeze({ eutecticTemperature: 885, insolubleEutecticTemperature: 850, eutecticComposition: 0.5, alphaLimit: 0.22, betaLimit: 0.82 }),
  CA: Object.freeze({ eutecticTemperature: 925, insolubleEutecticTemperature: 895, eutecticComposition: 0.5, alphaLimit: 0.22, betaLimit: 0.82 })
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export function normalizeBinaryComposition(value) {
  return clamp(finite(value), 0, 1);
}

export function getBinaryEdgeForComposition(composition, tolerance = 1e-5) {
  const values = Array.isArray(composition) ? composition.map((value) => Math.max(0, finite(value))) : [1, 0, 0];
  const sum = values.reduce((total, value) => total + value, 0) || 1;
  const [a, b, c] = values.map((value) => value / sum);
  // Los vértices puros pertenecen a dos caras; se reservan al sistema ternario.
  if (Math.max(a, b, c) >= 1 - tolerance) return null;
  if (c <= tolerance && a > tolerance && b > tolerance) return { edge: 'AB', x: b / (a + b) };
  if (a <= tolerance && b > tolerance && c > tolerance) return { edge: 'BC', x: c / (b + c) };
  if (b <= tolerance && c > tolerance && a > tolerance) return { edge: 'CA', x: a / (c + a) };
  return null;
}

export function binaryEutecticParameters(edgeId, mode = 'partial') {
  mode = binaryModelForTernary(mode);
  const edge = BINARY_EDGE_DEFINITIONS[edgeId];
  if (!edge) throw new Error(`Cara binaria desconocida: ${edgeId}`);
  const base = EDGE_PARAMETERS[edgeId];
  if (mode === 'insoluble') {
    return { ...base, eutecticTemperature: base.insolubleEutecticTemperature, alphaLimit: 0.002, betaLimit: 0.998 };
  }
  return { ...base };
}

function meltingPoints(edgeId) {
  const edge = BINARY_EDGE_DEFINITIONS[edgeId];
  return [BINARY_MELTING_TEMPERATURES[edge.start], BINARY_MELTING_TEMPERATURES[edge.end]];
}

export function binaryLiquidusTemperature(edgeId, mode, composition) {
  mode = binaryModelForTernary(mode);
  const x = normalizeBinaryComposition(composition);
  const [tmStart, tmEnd] = meltingPoints(edgeId);
  if (mode === 'complete') {
    const baseline = tmStart + (tmEnd - tmStart) * x;
    const bow = 0.10 * Math.abs(tmEnd - tmStart) * Math.sin(Math.PI * x);
    return baseline + bow;
  }
  const { eutecticTemperature: te, eutecticComposition: xe } = binaryEutecticParameters(edgeId, mode);
  if (x <= xe) {
    const progress = xe > 0 ? (xe - x) / xe : 0;
    return te + (tmStart - te) * Math.pow(clamp(progress, 0, 1), 1.28);
  }
  const progress = (x - xe) / (1 - xe);
  // La rama derecha sigue la parametrización de la frontera del parche ternario.
  return te + (tmEnd - te) * Math.pow(clamp(progress, 0, 1), 1.22);
}

export function binarySolidusTemperature(edgeId, mode, composition) {
  mode = binaryModelForTernary(mode);
  const x = normalizeBinaryComposition(composition);
  const [tmStart, tmEnd] = meltingPoints(edgeId);
  if (mode === 'complete') {
    const baseline = tmStart + (tmEnd - tmStart) * x;
    const bow = 0.10 * Math.abs(tmEnd - tmStart) * Math.sin(Math.PI * x);
    return baseline - bow;
  }
  const { eutecticTemperature: te, alphaLimit, betaLimit } = binaryEutecticParameters(edgeId, mode);
  if (mode === 'insoluble') {
    // Límite ideal: los componentes puros funden en sus Tm; toda composición
    // estrictamente binaria mixta termina de solidificar en la isoterma eutéctica.
    if (x <= 1e-8) return tmStart;
    if (x >= 1 - 1e-8) return tmEnd;
    return te;
  }
  if (x <= alphaLimit) {
    const progress = (alphaLimit - x) / alphaLimit;
    return te + (tmStart - te) * Math.pow(clamp(progress, 0, 1), 1.18);
  }
  if (x >= betaLimit) {
    const progress = (x - betaLimit) / (1 - betaLimit);
    return te + (tmEnd - te) * Math.pow(clamp(progress, 0, 1), 1.18);
  }
  return te;
}

export function binarySolvusLimits(edgeId, mode, temperature) {
  mode = binaryModelForTernary(mode);
  if (mode !== 'partial') return null;
  const { eutecticTemperature: te, alphaLimit, betaLimit } = binaryEutecticParameters(edgeId, mode);
  const progress = clamp((finite(temperature) - BINARY_TEMPERATURE_MIN) / (te - BINARY_TEMPERATURE_MIN), 0, 1);
  const scale = 0.08 + 0.92 * Math.pow(progress, 0.62);
  return {
    alpha: alphaLimit * scale,
    beta: 1 - (1 - betaLimit) * scale
  };
}

function canonicalBinaryPhases(phases) {
  const order = ['L', 'A', 'B', 'C', 'α', 'β', 'γ'];
  return order.filter((phase) => phases.includes(phase));
}

export function binaryPhaseState(edgeId, mode, composition, temperature) {
  mode = binaryModelForTernary(mode);
  const edge = BINARY_EDGE_DEFINITIONS[edgeId];
  if (!edge) throw new Error(`Cara binaria desconocida: ${edgeId}`);
  const x = normalizeBinaryComposition(composition);
  const t = finite(temperature, BINARY_TEMPERATURE_MIN);
  const [tmStart, tmEnd] = meltingPoints(edgeId);
  const te = mode === 'complete' ? null : binaryEutecticParameters(edgeId, mode).eutecticTemperature;
  const liquidus = binaryLiquidusTemperature(edgeId, mode, x);
  const solidus = Math.min(binarySolidusTemperature(edgeId, mode, x), liquidus);
  // En el modelo insoluble no se forman soluciones sólidas α/β: se representan
  // explícitamente los sólidos puros de los componentes que definen la arista.
  const startPhase = mode === 'insoluble' ? edge.start : mode === 'complete' ? 'α' : edge.startPhase;
  const endPhase = mode === 'insoluble' ? edge.end : mode === 'complete' ? 'α' : edge.endPhase;
  const params = mode === 'complete' ? null : binaryEutecticParameters(edgeId, mode);
  let phases = [];
  let invariantState = false;
  let solidFraction = 0;
  let regionDescription = '';

  const nearEutectic = mode !== 'complete' && Math.abs(t - te) <= 0.75;
  const insideEutecticRange = mode === 'insoluble'
    ? x > 1e-6 && x < 1 - 1e-6
    : mode === 'partial' && x >= params.alphaLimit && x <= params.betaLimit;

  if (x <= 1e-8) {
    phases = t >= tmStart ? ['L'] : [startPhase];
    solidFraction = t >= tmStart ? 0 : 1;
  } else if (x >= 1 - 1e-8) {
    phases = t >= tmEnd ? ['L'] : [endPhase];
    solidFraction = t >= tmEnd ? 0 : 1;
  } else if (nearEutectic && insideEutecticRange) {
    phases = ['L', startPhase, endPhase];
    invariantState = true;
    solidFraction = 0.5; // Indicador didáctico; la fracción exacta requiere balance de masa.
  } else if (t >= liquidus) {
    phases = ['L'];
    solidFraction = 0;
  } else if (mode === 'complete') {
    if (t > solidus) {
      phases = ['L', 'α'];
      solidFraction = clamp((liquidus - t) / Math.max(1e-6, liquidus - solidus), 0, 1);
    } else {
      phases = ['α'];
      solidFraction = 1;
    }
  } else if (mode === 'partial' || mode === 'insoluble') {
    if (t > te) {
      const primary = x < params.eutecticComposition ? startPhase : endPhase;
      if (t > solidus) {
        phases = ['L', primary];
        solidFraction = clamp((liquidus - t) / Math.max(1e-6, liquidus - solidus), 0, 1);
      } else {
        phases = [x < params.eutecticComposition ? startPhase : endPhase];
        solidFraction = 1;
      }
    } else if (mode === 'partial') {
      const limits = binarySolvusLimits(edgeId, mode, t);
      if (x < limits.alpha) phases = [startPhase];
      else if (x > limits.beta) phases = [endPhase];
      else phases = [startPhase, endPhase];
      solidFraction = 1;
    } else {
      phases = [startPhase, endPhase];
      solidFraction = 1;
    }
  } else {
    throw new Error(`Modelo binario desconocido: ${mode}`);
  }

  phases = canonicalBinaryPhases(phases);
  if (phases.length === 1 && phases[0] === 'L') regionDescription = 'Líquido: la temperatura supera la línea liquidus del sistema binario.';
  else if (phases.includes('L') && phases.length === 2) regionDescription = `Campo de coexistencia líquido + ${phases[1]} entre las curvas de equilibrio.`;
  else if (invariantState) regionDescription = `Reacción eutéctica esquemática: L → ${startPhase} + ${endPhase}. La fracción exacta requiere la regla de la palanca.`;
  else if (phases.length === 1) regionDescription = mode === 'insoluble'
    ? `Sólido puro ${phases[0]}: no se considera solubilidad sólida mutua.`
    : `Solución sólida terminal ${phases[0]} estable para esta composición y temperatura.`;
  else regionDescription = mode === 'insoluble'
    ? `Región sólida con dos componentes separados: ${startPhase} + ${endPhase}.`
    : `Región sólida bifásica ${startPhase} + ${endPhase}.`;

  return {
    edge: edgeId,
    binaryMode: mode,
    binaryComposition: x,
    temperature: t,
    liquidus,
    solidus,
    solidFraction,
    liquidFraction: 1 - solidFraction,
    phases,
    solidPhases: phases.filter((phase) => phase !== 'L'),
    phaseLabel: phases.join(' + '),
    regionDescription,
    isMushy: phases.includes('L') && solidFraction > 0 && solidFraction < 1,
    invariantState,
    primaryPhase: x < (params?.eutecticComposition ?? 0.5) ? startPhase : endPhase
  };
}
