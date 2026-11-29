# Mejoras visuales — Laboratorio de Diagramas de Fase v0.3.1

## Encuadre de la vista 3D

La cámara calcula el volumen proyectado a partir de los seis vértices inferiores y superiores del prisma (ocho esquinas en total). En cada renderizado vuelve a calcular el rectángulo ocupado por el prisma y aplica una escala y una traslación para mantenerlo centrado con márgenes de seguridad. El ajuste se recalcula al rotar, restablecer la cámara y redimensionar la ventana.

La rueda del ratón sigue controlando el zoom. El encuadre inicial y el botón de restablecimiento muestran el volumen completo.

## Regiones del corte isotérmico

La malla del triángulo se clasifica por la combinación de fases que devuelve el modelo didáctico a la temperatura seleccionada. Cada combinación tiene un color categórico propio. Las aristas compartidas por triángulos con campos de fase distintos se dibujan como fronteras, evitando que toda la malla aparezca como una retícula uniforme.

La vista 2D muestra etiquetas en los campos suficientemente extensos y una leyenda dinámica que enumera las regiones presentes a la temperatura actual. La misma paleta se usa en el plano de corte del prisma 3D.

## Superficies

Liquidus y solidus usan rellenos y bordes con contraste mayor. Se añadieron curvas de nivel composicionales para hacer perceptible su curvatura. Las superficies solvus tienen contornos más visibles.

## Alcance científico

Los colores y campos representan las reglas esquemáticas existentes en `ternary-model.js`. Esta mejora visual no introduce nuevos datos termodinámicos, no convierte los campos en un cálculo CALPHAD y no debe interpretarse como una topología universal de sistemas ternarios.
