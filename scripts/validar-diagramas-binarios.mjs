import assert from 'node:assert/strict';
import {
  BINARY_EDGE_DEFINITIONS,
  DEFAULT_BINARY_MODELS,
  BINARY_MELTING_TEMPERATURES,
  binaryLiquidusTemperature,
  binarySolidusTemperature,
  binarySolvusLimits,
  binaryPhaseState,
  getBinaryEdgeForComposition,
  uniformBinaryModels
} from '../src/scripts/binary-models.js';
import { liquidusTemperature, solidusTemperature, phaseState, TERNARY_MODELS } from '../src/scripts/ternary-model.js';

const edges = Object.keys(BINARY_EDGE_DEFINITIONS);
const modes = ['complete', 'partial', 'insoluble'];
const close = (a, b, tol = 1e-7) => assert.ok(Math.abs(a - b) <= tol, `${a} no coincide con ${b}`);

assert.deepEqual(DEFAULT_BINARY_MODELS, { AB: 'partial', BC: 'partial', CA: 'partial' });
for (const mode of modes) {
  assert.deepEqual(uniformBinaryModels(mode), { AB: mode, BC: mode, CA: mode }, `${mode}: las tres caras deben usar el mismo modelo`);
}

for (const edge of edges) {
  const definition = BINARY_EDGE_DEFINITIONS[edge];
  const tmStart = BINARY_MELTING_TEMPERATURES[definition.start];
  const tmEnd = BINARY_MELTING_TEMPERATURES[definition.end];
  for (const mode of modes) {
    close(binaryLiquidusTemperature(edge, mode, 0), tmStart);
    close(binaryLiquidusTemperature(edge, mode, 1), tmEnd);
    close(binarySolidusTemperature(edge, mode, 0), tmStart);
    close(binarySolidusTemperature(edge, mode, 1), tmEnd);
    for (let step = 1; step < 100; step += 1) {
      const x = step / 100;
      const liquidus = binaryLiquidusTemperature(edge, mode, x);
      const solidus = binarySolidusTemperature(edge, mode, x);
      assert.ok(liquidus >= solidus - 1e-8, `${edge}/${mode}: liquidus debe estar sobre solidus`);
      assert.ok(Number.isFinite(liquidus) && Number.isFinite(solidus));
      const composition = edge === 'AB' ? [1 - x, x, 0] : edge === 'BC' ? [0, 1 - x, x] : [x, 0, 1 - x];
      // El interior de cada cara ternaria reproduce exactamente su diagrama binario.
      close(liquidusTemperature(mode, composition), liquidus, 1e-6);
      close(solidusTemperature(mode, composition), solidus, 1e-6);
      const tMid = (liquidus + solidus) / 2;
      const binary = binaryPhaseState(edge, mode, x, tMid);
      const ternary = phaseState(mode, composition, tMid);
      assert.equal(ternary.phaseLabel, binary.phaseLabel, `${edge}/${mode}: estado de fases de la cara coherente`);
    }

    if (mode === 'complete') {
      assert.deepEqual(binaryPhaseState(edge, mode, 0.5, 1500).phases, ['L']);
      assert.deepEqual(binaryPhaseState(edge, mode, 0.5, 350).phases, ['α']);
    } else if (mode === 'partial') {
      const limits = binarySolvusLimits(edge, mode, 450);
      assert.ok(limits.alpha > 0 && limits.alpha < limits.beta && limits.beta < 1);
      assert.equal(binaryPhaseState(edge, mode, 0.01, 450).phases.length, 1);
      assert.equal(binaryPhaseState(edge, mode, 0.99, 450).phases.length, 1);
      assert.equal(binaryPhaseState(edge, mode, 0.5, 450).phases.length, 2);
    } else {
      const state = binaryPhaseState(edge, mode, 0.5, 400);
      assert.equal(state.phases.length, 2);
      assert.deepEqual([...state.phases].sort(), [definition.start, definition.end].sort());
      assert.equal(state.solidFraction, 1);
    }
  }
}

assert.deepEqual(getBinaryEdgeForComposition([0.5, 0.5, 0]), { edge: 'AB', x: 0.5 });
assert.deepEqual(getBinaryEdgeForComposition([0, 0.25, 0.75]), { edge: 'BC', x: 0.75 });
assert.deepEqual(getBinaryEdgeForComposition([0.75, 0, 0.25]), { edge: 'CA', x: 0.75 });
assert.equal(getBinaryEdgeForComposition([1, 0, 0]), null);

for (const modelId of Object.keys(TERNARY_MODELS)) {
  for (const composition of [[0.58, 0.22, 0.20], [0.22, 0.58, 0.20], [0.20, 0.22, 0.58], [1 / 3, 1 / 3, 1 / 3]]) {
    const liquidus = liquidusTemperature(modelId, composition);
    const solidus = solidusTemperature(modelId, composition);
    assert.ok(Number.isFinite(liquidus) && Number.isFinite(solidus));
    assert.ok(liquidus >= solidus - 1e-7, `${modelId}: liquidus debe ser mayor o igual al solidus`);
  }
}

assert.equal(phaseState('complete', [0.2, 0.3, 0.5], 900).phaseLabel, 'α');
assert.equal(phaseState('insoluble', [1 / 3, 1 / 3, 1 / 3], 650).phaseLabel, 'L + A + B + C');
assert.equal(phaseState('partial', [1 / 3, 1 / 3, 1 / 3], 720).phaseLabel, 'L + α + β + γ');

console.log('Validación uniforme de caras binarias AB, BC y CA: OK');
console.log('Los tres modelos se aplican de forma idéntica a las tres parejas.');
console.log('Las superficies ternarias reproducen exactamente liquidus y solidus en las tres aristas.');
