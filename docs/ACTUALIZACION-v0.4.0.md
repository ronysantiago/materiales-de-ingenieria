# Actualización del Laboratorio de Diagramas de Fase — v0.4.0

## Qué se corrige

- La escena 3D conserva la órbita, el paneo y el zoom.
- La envolvente volumétrica ahora se extrae de una malla tetraédrica conformante. Se omiten las caras internas entre tetraedros del mismo campo y se conservan las caras externas y las interfaces entre campos distintos.
- Se corrige la triangulación de las caras laterales del prisma.
- El marcador de aleación se puede arrastrar en el corte 2D y, mediante el modo **Seleccionar aleación en la base**, sobre el plano basal de la escena 3D.
- El marcador basal se sincroniza con la composición, las superficies y el corte isotérmico.
- Se limpian las reglas CSS acumuladas en parches anteriores para evitar cascadas contradictorias.

## Archivos que deben reemplazarse en GitHub

Reemplazar exactamente estos archivos desde la raíz del repositorio:

- `package.json`
- `CHANGELOG.md`
- `docs/LABORATORIO-DE-DIAGRAMAS-DE-FASE.md`
- `src/pages/herramientas/diagramas-de-fase/index.astro`
- `src/scripts/ternary-lab.js`
- `src/scripts/ternary-model.js`
- `src/scripts/ternary-3d-view.js`
- `src/styles/ternary-lab.css`

Agregar:

- `docs/ACTUALIZACION-v0.4.0.md`
- `scripts/validar-laboratorio-ternario.mjs`

No se modifica `boveda/`, `scripts/sync-obsidian.mjs`, `astro.config.mjs` ni el resto del portal. Los documentos de versiones 0.3.1 y 0.3.2 pueden conservarse como historial; no se importan en tiempo de ejecución y no provocan conflictos.

## Commit recomendado

`Consolidar geometría tetraédrica y restaurar selección manual v0.4.0`

## Pruebas

En un entorno con dependencias instaladas:

```bash
npm run validate:lab
npm run build
```

La prueba independiente de la malla no necesita importar Three.js; la compilación de Astro en Vercel comprobará la integración de la escena WebGL.
