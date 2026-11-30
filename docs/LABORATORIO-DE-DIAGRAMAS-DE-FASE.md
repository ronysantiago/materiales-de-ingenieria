# Laboratorio de Diagramas de Fase

**Versión de interfaz:** 0.4.0  
**Entorno:** Astro + Three.js (WebGL)  
**Sistema inicial:** componentes genéricos A–B–C

## Propósito

Explorar la geometría de diagramas ternarios antes de incorporar datos de sistemas químicos reales. El prisma representa composición en el plano basal y temperatura en el eje vertical.

## Coordenadas

La composición satisface:

\[X_A+X_B+X_C=1,\qquad X_A,X_B,X_C\geq 0.\]

El plano isotérmico es \(T=T_0\), paralelo al plano basal de composición.

## Modelos genéricos

1. **Solubilidad sólida completa:** una solución sólida continua \(\alpha\).
2. **Solubilidad sólida parcial:** regiones terminales \(\alpha\), \(\beta\) y \(\gamma\), con campos de coexistencia genéricos.
3. **Solubilidad sólida muy limitada:** campos terminales reducidos y regiones multifásicas más amplias.

Estos son modelos geométricos didácticos. La etiqueta elegida no implica que exista una topología universal para todos los sistemas que se describan informalmente como completos, parciales o limitados.

## Geometría 3D

El prisma se discretiza en una malla triangular de composición y capas de temperatura. Cada prisma triangular entre dos capas se descompone de forma consistente en tres tetraedros. Los tetraedros se clasifican mediante el estado de fase esquemático en su centro.

Se construyen las envolventes de los campos conservando las caras exteriores y las interfaces entre tetraedros con etiquetas de fase diferentes. Las caras internas entre tetraedros con la misma etiqueta se omiten. Las superficies liquidus, solidus y solvus se generan como mallas independientes.

La extracción tetraédrica evita que se dibuje cada celda como una placa aislada; aun así, las fronteras son una aproximación discretizada. No constituyen superficies termodinámicas exactas.

## Interacción composicional

La composición se puede modificar de tres maneras:

- Deslizando los controles de porcentaje A y B; C se obtiene por diferencia.
- Arrastrando dentro del triángulo del corte isotérmico 2D.
- Activando **Seleccionar aleación en la base** y arrastrando sobre la proyección del plano basal en la escena 3D. En ese modo se deshabilita temporalmente OrbitControls; al finalizar la selección se recupera la rotación y el zoom.

El punto basal se transforma a coordenadas baricéntricas. Para la geometría empleada, con vértices A=(-1,-0.58), B=(1,-0.58) y C=(0,1.16) en coordenadas X-Z:

\[X_C=\frac{Z+0.58}{1.74},\qquad X_B=\frac{1-X_C+X}{2},\qquad X_A=1-X_B-X_C.\]

Las coordenadas se aceptan únicamente dentro del triángulo (con una tolerancia pequeña para el borde).

## Recorrido térmico

Para una composición fija, el modelo define temperaturas esquemáticas de liquidus y solidus. Interpola una fracción sólida didáctica:

\[f_s=\operatorname{clamp}\left(\frac{T_L-T}{T_L-T_S},0,1\right).\]

Al enfriar aumenta la fracción sólida; al calentar disminuye. Esta interpolación no es una regla de la palanca general ternaria ni un cálculo de fracciones de equilibrio.

## Microestructura

El mosaico de granos continúa siendo una representación 2D esquemática. No es una simulación tridimensional de crecimiento de grano, dendritas, difusión, segregación ni cinética de solidificación.

## Alcance y limitaciones científicas

- No usar temperaturas ni composiciones del modelo como propiedades de elementos o aleaciones reales.
- No inferir diagramas de equilibrio de sistemas reales a partir de los modelos genéricos.
- Las envolventes tetraédricas representan la clasificación de fase definida por el modelo A–B–C; no son resultados CALPHAD.
- La animación de calentamiento y enfriamiento es didáctica y no representa una velocidad experimental.
- Las superficies solvus y los campos terminales son construcciones ilustrativas.

## Pruebas

Ejecutar:

```bash
npm run validate:lab
```

La prueba verifica la normalización de composiciones, la transformación entre el plano basal y la composición, los estados líquido/pastoso/sólido de los tres modelos y la conformidad topológica de la descomposición tetraédrica.

## Evolución prevista

1. Refinar la geometría de los campos y sus etiquetas.
2. Incorporar equilibrio termodinámico mediante una base de datos y un motor CALPHAD validado.
3. Calcular secciones isotérmicas, tie-lines, tie-triangles y fracciones de fase.
4. Añadir modelos de solidificación en equilibrio y Scheil con hipótesis explícitas.
5. Incorporar simulación microestructural física por separado.
