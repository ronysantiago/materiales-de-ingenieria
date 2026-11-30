import assert from 'node:assert/strict';
import {
  TERNARY_MODELS,
  normalizeComposition,
  liquidusTemperature,
  solidusTemperature,
  phaseState,
  compositionFromBasalCoordinates
} from '../src/scripts/ternary-model.js';

function close(actual, expected, tolerance = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} no coincide con ${expected}`);
}

// 1) Normalización y correspondencia de los vértices del plano basal.
for (const composition of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.2, 0.3, 0.5], [34, 33, 33]]) {
  const normalized = normalizeComposition(...composition);
  close(normalized.reduce((sum, value) => sum + value, 0), 1);
}
close(compositionFromBasalCoordinates(-1, -0.58)[0], 1);
close(compositionFromBasalCoordinates(1, -0.58)[1], 1);
close(compositionFromBasalCoordinates(0, 1.16)[2], 1);
const center = compositionFromBasalCoordinates(0, 0);
center.forEach((value) => close(value, 1 / 3));
assert.equal(compositionFromBasalCoordinates(2, 2), null, 'Un punto fuera del triángulo debe rechazarse.');

// 2) Los tres modelos deben dar estados líquido, pastoso y sólido coherentes.
const compositions = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3], [0.2, 0.3, 0.5]];
for (const modelId of Object.keys(TERNARY_MODELS)) {
  for (const composition of compositions) {
    const liquidus = liquidusTemperature(modelId, composition);
    const solidus = solidusTemperature(modelId, composition);
    assert.ok(liquidus > solidus, `${modelId}: liquidus debe ser mayor que solidus.`);
    assert.equal(phaseState(modelId, composition, 1600).phaseLabel, 'L');
    const mushy = phaseState(modelId, composition, (liquidus + solidus) / 2);
    assert.ok(mushy.isMushy, `${modelId}: el punto medio debe estar en el intervalo pastoso.`);
    assert.ok(mushy.solidFraction > 0.45 && mushy.solidFraction < 0.55);
    const solid = phaseState(modelId, composition, 300);
    assert.equal(solid.liquidFraction, 0);
    assert.equal(solid.solidFraction, 1);
    assert.ok(!solid.phases.includes('L'));
  }
}

// 3) Comprueba que la descomposición prismática en tetraedros sea conformante:
//    cada cara pertenece a un tetraedro exterior o a dos tetraedros vecinos, nunca a más.
function verifyTetrahedralTopology(subdivisions, temperatureLayers) {
  const vertexLookup = new Map();
  const vertices = [];
  const getVertex = (i, j) => {
    const key = `${i},${j}`;
    if (vertexLookup.has(key)) return vertexLookup.get(key);
    const id = vertices.length;
    vertices.push({ i, j });
    vertexLookup.set(key, id);
    return id;
  };
  const triangles = [];
  for (let i = 0; i < subdivisions; i += 1) {
    for (let j = 0; j < subdivisions - i; j += 1) {
      triangles.push([getVertex(i, j), getVertex(i + 1, j), getVertex(i, j + 1)]);
      if (i + j < subdivisions - 1) triangles.push([getVertex(i + 1, j), getVertex(i + 1, j + 1), getVertex(i, j + 1)]);
    }
  }
  const faceCounts = new Map();
  const faces = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]];
  let tetraCount = 0;
  const addTetra = (ids) => {
    tetraCount += 1;
    for (const face of faces) {
      const key = face.map((index) => ids[index]).sort((a, b) => a - b).join(':');
      faceCounts.set(key, (faceCounts.get(key) ?? 0) + 1);
    }
  };
  for (let layer = 0; layer < temperatureLayers; layer += 1) {
    const lower = layer * vertices.length;
    const upper = (layer + 1) * vertices.length;
    for (const triangle of triangles) {
      const [p, q, r] = [...triangle].sort((a, b) => a - b);
      const bp = lower + p, bq = lower + q, br = lower + r;
      const tp = upper + p, tq = upper + q, tr = upper + r;
      addTetra([bp, bq, br, tr]);
      addTetra([bp, bq, tq, tr]);
      addTetra([bp, tp, tq, tr]);
    }
  }
  assert.equal(tetraCount, 3 * subdivisions * subdivisions * temperatureLayers);
  for (const count of faceCounts.values()) assert.ok(count === 1 || count === 2, `Cara no conforme: incidencias=${count}`);
  return { vertices: vertices.length, triangles: triangles.length, tetrahedra: tetraCount, faces: faceCounts.size };
}

const topology = verifyTetrahedralTopology(24, 30);
console.log('Validación del Laboratorio de Diagramas de Fase v0.4.0: correcta.');
console.log(`Plano basal: ${topology.vertices} vértices, ${topology.triangles} triángulos.`);
console.log(`Volumen: ${topology.tetrahedra} tetraedros, ${topology.faces} caras únicas; sin caras no conformes.`);
console.log('Composiciones manuales, límites del triángulo y transiciones térmicas: correctos.');
