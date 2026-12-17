# Kino Clásicos: diseño

## Para qué

Un plugin de Kino con cine de dominio público y licencias libres desde Wikimedia Commons, indexado con Wikidata
(como hace WikiFlix). Es la fuente legal de video que faltaba: unas 4.500 películas con video (cine mudo, Chaplin,
Keaton, Murnau, Lang, Méliès, documentales). Se publica en **kinotvapp/kino-plugin-clasicos** con el nombre
**Kino Clásicos**. El dueño eligió la mezcla «K1 + K2 + K3» del artifact (página «Kino Clásicos»).

## Lo que se probó (2026-12-17)

- Wikidata: 4.496 películas (`P31/P279* Q11424`) con video (`P10`); solo 25 habladas en español (`P364 Q1321`).
- Commons por archivo (`prop=videoinfo&viprop=derivatives|url|mime|size|extmetadata`): licencia (`LicenseShortName`,
  `License`, `AttributionRequired`, `Artist`), y versiones VP9 WebM 240p/480p/1080p, un MPD (DASH) y un `360p.mpeg4.mov`
  (MPEG-4 parte 2, para aparatos viejos).
- Subtítulos: `action=timedtext&title=File:…&lang=es&trackformat=vtt` devuelve WebVTT (Nosferatu tiene español).

## Metas

1. **Catálogo preparado**, no consultas en vivo a Wikidata: un script (`scripts/build-catalog.mjs`, Node) consulta
   Wikidata (SPARQL) y Commons (API por lotes de 50) y escribe `catalog/catalog.json.gz` en el formato v1 de
   `kino.catalog.importFile` (`{ v: 1, upsert: [{ id, title, sort, data }], summary }`) más `catalog/manifest.json`
   (`{ url, sha256, count, builtAt }`). Un GitHub Action lo corre cada semana y hace commit si cambió.
   - Solo entran películas con un archivo de Commons reproducible y licencia libre: dominio público, CC0, CC BY,
     CC BY-SA. Fuera NC y ND (Kino puede tener monedas; nada de dudas).
   - Cada película: id Wikidata, título es/en, año, directores, géneros, duración, archivo de Commons, imagen
     (póster `P3383`, si no `P18`, si no el fotograma de Commons), idiomas de subtítulos, licencia y autor.
   - `summary` (≤ 256 KiB) lleva lo del inicio: lista de destacadas para «Función de esta noche», cortos, décadas,
     directores con conteo y foto, géneros con conteo.
   - User-Agent identificable (`KinoClasicos/<versión> (https://github.com/kinotvapp/kino-plugin-clasicos)`), pausas
     entre lotes, respeta los avisos de Wikimedia.
2. **En Kino**: el plugin importa el catálogo con `kino.catalog.importFile` (Kino 0.9.97+); en un Kino anterior lo baja y
   hace `upsert` por lotes en varios pasos, sin pasarse de 20 s por llamada. Se actualiza cuando cambia `manifest.json`.
3. **Inicio de Kino y búsqueda** (como Archive Video): `home` con filas, `search` sobre `kino.catalog`, `browse` por
   década, director y género, `resolve` con las versiones y los subtítulos.
4. **Pantalla «Sala»** con el diseño elegido, de arriba abajo:
   - tarjeta de pantalla de inicio (teléfono, una vez);
   - **Función de esta noche**: una destacada por día (elegida con la fecha, prefiere subtítulos en español), a todo el
     ancho con su imagen y un degradado (PNG, como MegaVideo), título grande, año · director · género · duración,
     etiquetas «Subtítulos ES» y la licencia, botones **Ver ahora** y **+ Mi lista**;
   - **Seguir viendo**: lo empezado con barra y «Quedan …» (de donde Kino lo deje leer; ver «Para el constructor»);
   - **Cartelera de la semana**: 2–4 tarjetas grandes que cambian cada semana («Estreno en la sala», «Corto del día»);
   - **Por décadas**: chips 1900…1950 (+ «Después» si hay) en una línea con scroll y fila de afiches con el año encima;
   - **Directores**: círculos con foto o iniciales; abre sus películas;
   - **Géneros**: bloques de dos columnas con conteo;
   - barra inferior propia **Sala · Buscar · Mi lista** con íconos propios (como el Lector 2.0.5).
   - **Ficha** de cada película: imagen, datos, sinopsis corta (descripción de Wikidata), licencia y autor con
     «Wikimedia Commons» (atribución), Ver ahora / Mi lista.
5. **Reproducción**: `resolve` ofrece VP9 WebM (1080p en TV, 480p o 1080p en el teléfono según un ajuste de calidad),
   y como respaldo el `360p.mpeg4.mov`; subtítulos de Commons en VTT, español primero.
6. **Tema** del manifiesto: fondo `#140A0C`, superficie `#22121A`, acento `#E8B04A`, sobre el acento `#2A1603`,
   texto `#F3E9E2`. `opensFrom: ["menu","settings"]` y botón «Abrir Kino Clásicos».
7. **TV**: todo con el control; barra de pestañas arriba; sin tarjeta de inicio.

## Reglas que no se pueden romper

- Solo lo que Kino dibuja: letra de Kino, tamaños y espacios en sus escalas, colores por rol, sin degradados (salvo
  imágenes PNG), ≤ 600 nodos, ≤ 10 niveles, estado ≤ 64 KB, 20 s por llamada, sin `setTimeout`. Un test exige que
  `checkScreenTree(...).dropped` quede vacío en teléfono (inmersivo y no) y TV.
- Íconos: SVG → PNG en el build, con test que decodifica cada PNG y exige píxeles visibles.
- Atribución visible en la ficha; nunca el logo de Wikimedia como respaldo.
- Código en `src/` + esbuild, `sdk/` del kit vendorizado, tests con `node --test`.

## Fuera de alcance

Películas con copyright, YouTube, re-alojar videos, descargas, cuentas.

## Enfoques considerados

- **Catálogo preparado + `kino.catalog` (elegido)**: rápido, sin depender de Wikidata en cada apertura, búsqueda local.
- Consultar Wikidata en vivo: SPARQL lento (puede pasar de 20 s) y la investigación pide no enlazar en vivo.
- Mixto (catálogo + consultas en vivo para lo nuevo): más trabajo sin ganancia clara.

## Para el constructor (decisiones abiertas)

- «Seguir viendo»: usar lo que el contrato permita leer del progreso de video (biblioteca/historial de Kino o
  `playerEvent`/seguimiento); si nada lo permite, guardar la posición del plugin con lo que el reproductor informe.
- «Mi lista»: `kino.storage` (ids), o la biblioteca de Kino si el contrato lo permite.
- El ajuste de calidad en teléfono: por defecto 480p con datos móviles no detectables → por defecto 1080p con 480p y
  360p como alternativas que Kino ofrezca en su selector de calidad si el contrato admite varias versiones.

## Publicación

Versión 1.0.0, firmada con la llave de kinotvapp, commits como kinotvapp, validación sobre los bytes de GitHub.
