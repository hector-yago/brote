# brote

- perfil: web-spa (excepción: sin build ni dependencias, JS plano) · estándares: v0.3.0
- Tipo: nuevo · Contexto: **personal** · Propósito: cumplir los propósitos de año nuevo, con un jardín que crece.

## Comandos
- tests: `npm test` · e2e: `npm run e2e` (capturas: `node tests/e2e/e2e.mjs --shots=carpeta`)
- arrancar: `npm start` (puerto 8103) o `abrir-brote.ps1` (My Tools; `-Parar`, `-SoloComprobar`)
- iconos: `npm run icons` · versión: `package.json` + `npm run version:sync`

## Particularidades
- Lógica pura (sin DOM ni reloj): `js/dates.js`, `goals.js`, `pace.js`, `achievements.js`, `catalog.js`, `migrations.js`. La interfaz vive en `js/app.js`.
- Dos señales por planta: tamaño = avance del año; aspecto = ritmo. La planta nunca muere (ADR 0001).
- Cada módulo nuevo se añade a `SHELL` en `sw.js`.
- `?hoy=AAAA-MM-DD`, `window.__setToday` y `__store` solo en `localhost`.
- Publicación: GitHub Pages (`hector-yago/brote`, `main`); commits con la identidad noreply del repo.

## Excepciones a los estándares
- Iconos: SVG en línea tomados del catálogo (`js/icons.js`), sin componente `app-ic`. Las plantas son ilustración propia.

## Más información
- Diseño y reglas de ritmo: `docs/diseno.md` · datos: `docs/datos-y-migraciones.md` · decisiones: `docs/adr/` · pruebas en iPhone: `docs/pruebas.md`.
