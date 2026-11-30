# Registro de cambios

## 0.4.0 — Geometría consistente e interacción composicional restaurada

- Se reemplazó la construcción por prismas triangulares apilados por una extracción de envolventes basada en tetraedros conformantes.
- Cada campo de fase obtiene una superficie de contorno cerrada mediante caras exteriores e interfaces con otros campos; se eliminan caras internas entre tetraedros de la misma región.
- Se corrigió la triangulación de las paredes transparentes del prisma.
- Se aumentó la resolución de las superficies liquidus y solidus y se mantuvieron las superficies solvus.
- Se incorporó selección manual de composición mediante arrastre continuo en el corte isotérmico 2D.
- Se restauró la selección directa sobre el plano basal 3D mediante un modo que alterna entre seleccionar composición y orbitar la escena.
- Se añadió un marcador basal y una guía vertical hasta el corte isotérmico.
- Se consolidó la hoja CSS del laboratorio para eliminar reglas superpuestas acumuladas entre parches anteriores.
- Se incorporaron pruebas de composición, transiciones térmicas y topología de la malla tetraédrica.
- Los campos siguen siendo esquemáticos; no son resultados CALPHAD ni microestructura física.

## 0.3.2 — Renderizador 3D WebGL y campos volumétricos

- Se reemplazó la proyección pseudo-3D sobre Canvas 2D por una escena WebGL con Three.js y OrbitControls.
- Se añadieron superficies trianguladas para liquidus, solidus y solvus.
- Se incorporó un corte isotérmico horizontal en el prisma.

## 0.3.1 — Claridad visual y encuadre

- Se ajustó el encuadre de la cámara y la presentación de los campos de fase.
- Se reforzaron las fronteras y leyendas del corte isotérmico.

## 0.3.0 — Primera versión

- Prisma ternario genérico A–B–C.
- Modelos didácticos de solubilidad completa, parcial y muy limitada.
- Controles de temperatura, composición, calentamiento y enfriamiento.
