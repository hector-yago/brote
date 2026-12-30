# Datos entre versiones

Sigue `standards/ingenieria/datos-y-migraciones/almacen-documento.md`: un documento en IndexedDB (`brote`) con `schemaVersion`, migraciones en `js/migrations.js`, copias automáticas y exportar/importar.

Documento: `goals[]`, `reviews{AAAA-MM}`, `unlocked[]` (ids de logros), `settings`, `meta`.

## Historial de esquema
- **v1** (0.1.0): versión inicial. Fixture: `tests/fixtures/v1.json`.
