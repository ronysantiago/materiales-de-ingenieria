> **Documento histórico de la versión 0.6.0.** En la versión 0.7.0 se elimina la configuración independiente de cada cara. El modelo ternario elegido se aplica de forma uniforme a AB, BC y CA. Consulta `LABORATORIO-DE-DIAGRAMAS-DE-FASE.md` para el diseño vigente.

# Subsistemas binarios AB, BC y CA

## Propósito

El diagrama ternario A–B–C contiene tres planos verticales de composición binaria. Cada plano se representa como una cara del prisma y se configura independientemente.

## Coordenadas de cada cara

| Cara | Condición | Composición binaria |
|---|---|---|
| AB | \(X_C=0\) | \(x_B=X_B/(X_A+X_B)\) |
| BC | \(X_A=0\) | \(x_C=X_C/(X_B+X_C)\) |
| CA | \(X_B=0\) | \(x_A=X_A/(X_C+X_A)\) |

El eje vertical de cada cara es temperatura. La coordenada horizontal es la fracción del segundo componente del par, siguiendo el orden indicado en el nombre de la cara.

## Modelos disponibles

### Solubilidad total

Una solución sólida continua. Presenta los campos \(L\), \(L+\alpha\) y \(\alpha\), separados por las líneas liquidus y solidus.

### Solubilidad parcial

Dos soluciones sólidas terminales y una región \(\alpha+\beta\). Presenta dos ramas liquidus, solidus, solvus, eutéctico e isoterma eutéctica. La composición eutéctica por defecto es 0.5 en el modelo genérico.

### Insoluble en estado sólido

Los componentes son miscibles en el líquido y se consideran inmiscibles en el sólido. Aparecen los campos \(L\), \(L+A\), \(L+B\) y \(A+B\) en AB; en BC y CA se utilizan los símbolos de los componentes correspondientes. La solidificación final del líquido residual ocurre en la isoterma eutéctica del modelo.

## Selectores y lectura de composición

Los selectores de la interfaz permiten elegir un modelo distinto para cada cara. Una composición sobre una arista se evalúa mediante su sistema binario; las composiciones interiores se evalúan con el modelo ternario seleccionado. Los extremos puros se identifican por su temperatura de fusión.

## Alcance científico

Todos los parámetros son didácticos. Los tres selectores independientes permiten comparar los tres tipos de solubilidad, pero una combinación distinta en AB, BC y CA no constituye automáticamente un sistema ternario coherente. La consistencia entre las tres caras y las superficies interiores requiere una descripción termodinámica conjunta, por ejemplo una base CALPHAD.
