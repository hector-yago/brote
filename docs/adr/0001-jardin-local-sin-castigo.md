# 0001. Jardín local y sin castigo

- Fecha: 2026-12-30 · Estado: aceptada

## Contexto
PWA personal para cumplir propósitos de año nuevo en el iPhone. Los abandonos suelen llegar tras las primeras semanas.

## Decisión
- JS plano sin build ni dependencias, datos solo en el dispositivo, GitHub Pages (como `task-reminder` y `Gym-record`).
- Cada propósito es una planta con dos señales: avance del año (tamaño) y ritmo (aspecto). No muere ni pierde tamaño por una mala racha.
- Sin notificaciones: la app ayuda al abrirla (ritmo, porqué, versión mínima, revisión mensual).
- Logros sin monedas ni tienda; lo concedido se guarda y no se retira.

## Consecuencias
- Sin avisos: depende de que abras la app.
- iPhone y PC no se sincronizan.
