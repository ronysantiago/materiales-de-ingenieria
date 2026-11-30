# Modelos ternarios uniformes A–B–C · v0.7.0

## Decisión de arquitectura

El laboratorio ofrece tres diagramas ternarios genéricos independientes. Cada uno tiene un único modelo global de solubilidad que se aplica al interior del prisma y a las tres caras binarias AB, BC y CA. No se combinan comportamientos distintos por cara.

## Modelo 1 — Solubilidad sólida total

- A–B, B–C y C–A presentan solubilidad sólida completa.
- En cada cara binaria se representa un sistema isomorfo: L, L+α y α.
- El interior ternario contiene una fase sólida α continua.
- La superficie liquidus y la superficie solidus interpolan las tres curvas binarias y coinciden exactamente con ellas en los bordes AB, BC y CA.

## Modelo 2 — Solubilidad sólida parcial

- Las tres parejas A–B, B–C y C–A presentan solubilidad sólida parcial.
- En AB se emplean las soluciones terminales α y β; en BC, β y γ; en CA, γ y α.
- Cada cara tiene su propio eutéctico binario, dos curvas terminales de solidus y dos ramas solvus.
- El interior muestra tres campos primarios curvos, tres valles eutécticos que conectan los eutécticos binarios y un eutéctico ternario genérico Q.

## Modelo 3 — Insolubilidad sólida mutua

- A y B no forman solución sólida mutua; lo mismo ocurre con B–C y C–A.
- El líquido se trata como miscible.
- Las caras AB, BC y CA muestran eutécticos binarios con fases sólidas componentes A+B, B+C y C+A.
- En el interior ternario, el estado sólido se representa mediante A+B+C y el punto Q mediante L → A+B+C.
- No se dibujan superficies solvus porque no se modela solubilidad sólida terminal.

## Coherencia de las aristas

Para las composiciones situadas exactamente en una arista, el estado de fases se evalúa con el submodelo binario que forma esa misma arista. Las superficies ternarias de liquidus y solidus reproducen las temperaturas de las curvas binarias en los tres bordes del triángulo composicional.

## Qué no representa todavía

Los parámetros son genéricos e ilustrativos. La coincidencia de las superficies en las aristas garantiza coherencia geométrica y de estado en este modelo didáctico, pero no equivale a un cálculo termodinámico CALPHAD ni demuestra que exista un sistema químico real con esos parámetros.
