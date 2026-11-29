# Mejora 3D y representación volumétrica — v0.3.2

## Qué cambió

La vista espacial ya no es una proyección 2D dibujada a mano sobre un lienzo. Ahora utiliza Three.js y WebGL para construir una escena 3D con cámara perspectiva, iluminación, orbitación, zoom y reajuste de encuadre.

### Geometría representada

1. **Prisma ternario A–B–C:** envolvente transparente, aristas, retícula basal y escala vertical de temperatura.
2. **Superficie liquidus:** malla triangular 3D calculada a partir de la función esquemática `liquidusTemperature`.
3. **Superficie solidus:** malla triangular 3D calculada a partir de `solidusTemperature`.
4. **Superficies solvus:** bandas regladas a partir de los límites terminales del modelo parcial o limitado.
5. **Campos volumétricos:** el prisma se subdivide en triángulos de composición y capas de temperatura. Cada celda se clasifica mediante `phaseState`. Las caras exteriores y las interfaces donde cambia el conjunto de fases se ensamblan en geometrías 3D agrupadas por campo.
6. **Plano isotérmico:** malla triangular paralela a la base, coloreada según el conjunto de fases presente a la temperatura seleccionada.
7. **Composición seleccionada:** marcador esférico y línea guía vertical.

## Interacción

- Arrastrar: orbitar la cámara.
- Rueda: acercar y alejar.
- Mayús + arrastre: desplazar la vista.
- Restablecer: devolver la cámara al centro del prisma.
- Casilla «Volúmenes de campos de fase»: mostrar u ocultar los campos volumétricos.
- Casillas liquidus, solidus y solvus: mostrar u ocultar cada superficie.

## Dependencia

Se incorpora `three@0.187.0` en `package.json`. No se requieren variables de entorno ni cambios en `astro.config.mjs`.

## Alcance científico

La discretización volumétrica representa campos definidos por el modelo didáctico actual. La malla hace visibles los volúmenes y sus interfaces, pero no convierte las reglas genéricas en un cálculo termodinámico real. Las superficies son esquemáticas y deben reemplazarse por datos de equilibrio cuando se integre CALPHAD. La vista de microestructura permanece esquemática y separada de estos campos termodinámicos.

## Archivos modificados

- `package.json`
- `src/pages/herramientas/diagramas-de-fase/index.astro`
- `src/scripts/ternary-lab.js`
- `src/styles/ternary-lab.css`

## Archivo nuevo

- `src/scripts/ternary-3d-view.js`
