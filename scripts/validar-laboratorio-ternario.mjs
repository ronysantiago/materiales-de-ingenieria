import assert from 'node:assert/strict';
import {
  TERNARY_MODELS,
  PARTIAL_SYSTEM,
  normalizeComposition,
  liquidusTemperature,
  solidusTemperature,
  phaseState,
  compositionFromBasalCoordinates,
  partialPatchComposition,
  partialPatchCoordinates,
  partialPatchTemperature,
  partialValleyTemperature,
  partialBinaryEutecticComposition,
  partialTernaryEutectic
} from '../src/scripts/ternary-model.js';

const close = (actual, expected, tolerance = 1e-7, message = '') => {
  assert.ok(Number.isFinite(actual), `Valor no finito: ${actual}. ${message}`);
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} no coincide con ${expected}. ${message}`);
};

// 1) Normalización y correspondencia entre coordenadas basales y composiciones.
for (const composition of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.2, 0.3, 0.5], [34, 33, 33]]) {
  const normalized = normalizeComposition(...composition);
  close(normalized.reduce((sum, value) => sum + value, 0), 1);
}
close(compositionFromBasalCoordinates(-1, -0.58)[0], 1);
close(compositionFromBasalCoordinates(1, -0.58)[1], 1);
close(compositionFromBasalCoordinates(0, 1.16)[2], 1);
const center = compositionFromBasalCoordinates(0, 0);
center.forEach((value) => close(value, 1 / 3));
assert.equal(compositionFromBasalCoordinates(2, 2), null);

// 2) La topología del modelo parcial: tres parches cuadrilaterales deben teselar
//    el triángulo de composiciones y compartir exactamente sus tres valles.
for (const phase of ['α', 'β', 'γ']) {
  for (let i = 0; i <= 24; i += 1) {
    for (let j = 0; j <= 24; j += 1) {
      const u = i / 24;
      const v = j / 24;
      const composition = partialPatchComposition(phase, u, v);
      close(composition.reduce((sum, value) => sum + value, 0), 1);
      assert.ok(composition.every((value) => value >= -1e-9 && value <= 1 + 1e-9));
      const recovered = partialPatchCoordinates(phase, composition);
      close(recovered.u, u, 1e-7, `${phase}: coordenada u`);
      close(recovered.v, v, 1e-7, `${phase}: coordenada v`);
      assert.ok(Number.isFinite(partialPatchTemperature(phase, u, v)));
    }
  }
}

const valleyTests = [
  { phase: 'α', pair: 'AB' },
  { phase: 'β', pair: 'BC' },
  { phase: 'γ', pair: 'CA' }
];
for (const { phase, pair } of valleyTests) {
  for (let i = 0; i <= 100; i += 1) {
    const s = i / 100;
    close(
      partialPatchTemperature(phase, 1, s),
      partialValleyTemperature(pair, s),
      1e-6,
      `Continuidad del valle ${pair}–Q`
    );
  }
}


// 2b) Las superficies pasan por los puntos de fusión puros, los eutécticos
//     binarios y el eutéctico ternario del modelo genérico.
const surfaceEndpoints = [
  { phase: 'α', u: 0, v: 0, expected: PARTIAL_SYSTEM.melting['α'], label: 'a' },
  { phase: 'α', u: 1, v: 0, expected: PARTIAL_SYSTEM.binaryEutectics.AB, label: 'e1-AB' },
  { phase: 'α', u: 0, v: 1, expected: PARTIAL_SYSTEM.binaryEutectics.CA, label: 'e3-CA' },
  { phase: 'β', u: 0, v: 0, expected: PARTIAL_SYSTEM.melting['β'], label: 'b' },
  { phase: 'β', u: 1, v: 0, expected: PARTIAL_SYSTEM.binaryEutectics.BC, label: 'e2-BC' },
  { phase: 'γ', u: 0, v: 0, expected: PARTIAL_SYSTEM.melting['γ'], label: 'c' },
  { phase: 'γ', u: 1, v: 1, expected: PARTIAL_SYSTEM.eutectic.temperature, label: 'Q' }
];
for (const item of surfaceEndpoints) {
  close(partialPatchTemperature(item.phase, item.u, item.v), item.expected, 1e-6, `Extremo ${item.label}`);
}

const q = partialTernaryEutectic();
close(q.temperature, PARTIAL_SYSTEM.eutectic.temperature);
const qState = phaseState('partial', q.composition, q.temperature);
assert.equal(qState.phaseLabel, 'L + α + β + γ');
assert.equal(phaseState('insoluble', [1 / 3, 1 / 3, 1 / 3], 650).phaseLabel, 'L + A + B + C');
assert.equal(qState.invariantState, true);

for (const pair of ['AB', 'BC', 'CA']) {
  const composition = partialBinaryEutecticComposition(pair);
  const temperature = PARTIAL_SYSTEM.binaryEutectics[pair];
  const state = phaseState('partial', composition, temperature);
  assert.ok(state.invariantState, `Debe reconocerse el eutéctico binario ${pair}.`);
  assert.ok(state.phaseLabel.startsWith('L + '));
}

// 3) Consistencia térmica en composiciones de prueba de los tres modelos.
const samples = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.58, 0.22, 0.20], [0.22, 0.58, 0.20], [0.20, 0.22, 0.58], [0.2, 0.3, 0.5]];
for (const modelId of Object.keys(TERNARY_MODELS)) {
  for (const composition of samples) {
    const liquidus = liquidusTemperature(modelId, composition);
    const solidus = solidusTemperature(modelId, composition);
    assert.ok(liquidus + 1e-7 >= solidus, `${modelId}: liquidus no puede estar bajo solidus.`);
    assert.equal(phaseState(modelId, composition, 1600).phaseLabel, 'L');
    const solid = phaseState(modelId, composition, 300);
    assert.equal(solid.liquidFraction, 0);
    assert.equal(solid.solidFraction, 1);
    assert.ok(!solid.phases.includes('L'));
  }
}

for (const composition of [[0.58, 0.22, 0.20], [0.22, 0.58, 0.20], [0.20, 0.22, 0.58], [0.2, 0.3, 0.5]]) {
  const liquidus = liquidusTemperature('partial', composition);
  const solidus = solidusTemperature('partial', composition);
  assert.ok(liquidus > solidus + 1, 'Debe existir intervalo L + sólido para composiciones interiores no invariantes.');
  const mushy = phaseState('partial', composition, (liquidus + solidus) / 2);
  assert.ok(mushy.isMushy);
  assert.ok(mushy.phases.includes('L'));
}

console.log('Validación del Laboratorio de Diagramas de Fase v0.7.0: correcta.');
console.log('Tres superficies liquidus curvas: parches con coordenadas inversas y extremos puros/binarios/ternarios consistentes.');
console.log('Valles AB–Q, BC–Q y CA–Q: continuidad térmica verificada.');
console.log('Eutécticos binarios y ternario: fases invariantes identificadas.');
console.log('Composiciones, límites térmicos y estados de los tres modelos ternarios uniformes: correctos.');
