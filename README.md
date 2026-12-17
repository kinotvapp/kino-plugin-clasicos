# Kino Clásicos

[Español](#español) · [English](#english)

## Español

Plugin de [Kino](https://github.com/kinotvapp) con cine clásico y de dominio público: miles de películas de Wikimedia Commons con licencia libre, con subtítulos cuando existen y sin anuncios. Trae su propia pantalla («Sala»: función de la noche, seguir viendo, cartelera semanal, décadas, directores y géneros), búsqueda, filas de inicio y «Mi lista».

### Fuentes y licencias

- **Wikidata**: títulos, descripciones, año, duración, directores y géneros (consulta SPARQL).
- **Wikimedia Commons**: los archivos de video, sus fotogramas y los subtítulos (páginas TimedText).
- Solo entran videos con licencia **dominio público, CC0, CC BY o CC BY-SA** (cualquier versión). Se excluyen NC, ND y licencias desconocidas, y también los tráilers y teasers.

### Atribución

Cada película muestra su licencia, su autor y un enlace a su página de Wikimedia Commons. Los datos de Wikidata son CC0. Los autores y licencias de cada archivo son los que figuran en Commons.

### Cómo se reconstruye el catálogo

El catálogo (`catalog/catalog.json.gz` y `catalog/manifest.json`) se genera con `scripts/build-catalog.mjs`. Una GitHub Action (`.github/workflows/catalog.yml`) lo reconstruye cada lunes y hace commit solo si cambió. Para hacerlo en local:

```
npm install
npm run catalog
```

Las respuestas de Wikimedia se guardan en `.cache/`, así que repetirlo es rápido.

### Desarrollo

- `npm run icons`: regenera el icono y las imágenes de la interfaz.
- `npm run build`: empaqueta `src/` en `plugin.js` (nunca se edita a mano).
- `npm test`: ejecuta las pruebas.
- `npm run validate`: compila y valida el plugin con el SDK de Kino.

Versión actual: 1.0.0.

## English

A [Kino](https://github.com/kinotvapp) plugin with classic and public-domain cinema: thousands of freely licensed films from Wikimedia Commons, with subtitles when they exist and no ads. It brings its own screen ("Sala": tonight's film, continue watching, weekly lineup, decades, directors and genres), search, home rows and "My list".

### Sources and licences

- **Wikidata**: titles, descriptions, year, runtime, directors and genres (SPARQL).
- **Wikimedia Commons**: the video files, their frames and the subtitles (TimedText pages).
- Only videos under **public domain, CC0, CC BY or CC BY-SA** (any version) are included. NC, ND and unknown licences are excluded, as are trailers and teasers.

### Attribution

Every film shows its licence, its author and a link to its Wikimedia Commons page. Wikidata data is CC0. Authors and licences of each file are those listed on Commons.

### How the catalog is rebuilt

The catalog (`catalog/catalog.json.gz` and `catalog/manifest.json`) is produced by `scripts/build-catalog.mjs`. A GitHub Action (`.github/workflows/catalog.yml`) rebuilds it every Monday and commits only when it changed. To do it locally:

```
npm install
npm run catalog
```

Wikimedia responses are cached in `.cache/`, so re-running is fast.

### Development

- `npm run icons`: regenerate the icon and the UI images.
- `npm run build`: bundle `src/` into `plugin.js` (never hand-edit it).
- `npm test`: run the tests.
- `npm run validate`: build and validate the plugin with the Kino SDK.

Current version: 1.0.0.
