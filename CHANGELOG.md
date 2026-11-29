# Registro de cambios

## 0.3.1 — Claridad visual y encuadre

- Ajuste automático de cámara según las dimensiones visibles del prisma y el ángulo de observación.
- Centrado del diagrama en el lienzo y márgenes de seguridad para evitar recortes.
- Superficies liquidus y solidus con mayor contraste y curvas de nivel composicionales.
- Superficies solvus con rellenos y bordes más definidos.
- Campos del corte isotérmico con paleta categórica de mayor contraste.
- Trazado explícito de las fronteras entre regiones de distinta combinación de fases.
- Leyenda dinámica que muestra únicamente las regiones presentes a la temperatura seleccionada.
- Ajustes de tamaño y distribución para pantallas pequeñas.

## 0.3.0

- Primera versión del Laboratorio de Diagramas de Fase con modelos ternarios genéricos A–B–C.
- Prisma tridimensional, superficies esquemáticas, plano isotérmico, corte 2D y microestructura ilustrativa.
- Controles de composición, calentamiento y enfriamiento.

## v0.3.2 — Renderizador 3D WebGL y campos volumétricos

- Se reemplazó la proyección pseudo-3D sobre Canvas 2D por una escena WebGL con Three.js 0.187.0 y OrbitControls.
- Se construyen superficies trianguladas independientes para liquidus y solidus, además de superficies solvus para los modelos con solubilidad parcial o muy limitada.
- Se discretiza el prisma A–B–C en celdas triangulares apiladas en temperatura. Las fronteras entre celdas con distintos conjuntos de fases generan envolventes volumétricas semitransparentes e interfaces visibles.
- El corte isotérmico se representa como una malla 3D horizontal que se actualiza con la temperatura.
- Se centra la cámara en el centro geométrico del prisma y se reajusta al cambiar el tamaño del visor.
- Se incorpora el control «Volúmenes de campos de fase».
- Se conserva la distinción científica: los campos y superficies siguen siendo esquemáticos, no datos CALPHAD ni resultados experimentales.
