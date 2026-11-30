# Laboratorio de Diagramas de Fase

## Alcance de la versión 0.7.0

El laboratorio contiene tres modelos ternarios genéricos A–B–C. Cada modelo representa un sistema completo y aplica el mismo comportamiento de solubilidad al interior del prisma y a las tres parejas binarias AB, BC y CA. No se permite configurar cada cara de manera independiente.

### Modelo 1 — Solubilidad sólida total

- A es soluble en B, B en C y C en A, en todas las proporciones en estado sólido.
- Las tres caras binarias son isomorfas.
- El sólido es una única solución sólida continua α.
- Campos representados: L, L+α y α.
- Curvas: liquidus y solidus.

### Modelo 2 — Solubilidad sólida parcial

- A–B, B–C y C–A tienen solubilidad sólida limitada.
- Cada cara contiene dos soluciones sólidas terminales, una región bifásica y sus curvas solvus.
- El interior ternario representa tres campos primarios, valles eutécticos binarios y un eutéctico ternario genérico.
- Fases terminales: α, β y γ.

### Modelo 3 — Insolubilidad en estado sólido

- A no es soluble en B; B no es soluble en C; C no es soluble en A.
- La fase líquida es miscible en el esquema.
- Cada cara binaria muestra un eutéctico con sólidos separados.
- En el interior, los sólidos se representan como A+B+C.
- El eutéctico ternario genérico representa L → A+B+C.

## Relación entre el ternario y sus caras

El prisma tiene tres caras verticales que corresponden a las composiciones binarias: AB (X_C=0), BC (X_A=0) y CA (X_B=0). El modelo seleccionado se aplica a las tres caras al mismo tiempo. Las funciones de liquidus y solidus del modelo ternario reproducen las curvas de los diagramas binarios en los bordes del triángulo de composición.

## Controles

- Selector global del tipo de solubilidad.
- Composición global X_A + X_B + X_C = 1.
- Temperatura del plano de corte isotérmico.
- Calentamiento y enfriamiento.
- Visualización de liquidus, solidus, solvus (solo modelo parcial), volúmenes y caras binarias.
- Selección de composición en el corte 2D o sobre la base del prisma 3D.

## Alcance científico

Los tres modelos son esquemáticos y didácticos. Las temperaturas, límites de solubilidad y geometrías son parámetros genéricos de demostración. No son resultados experimentales ni cálculos CALPHAD. La coherencia implementada garantiza que cada ternario reproduce el tipo de comportamiento elegido en sus tres caras binarias; no implica todavía una base termodinámica validada para un sistema químico real.
