# Diseño y reglas

## Plantas
- Tamaño (`stageOf`): semilla (sin avance), brote, hojas (25 %), capullo (60 %), flor (100 %; 90 % en hábitos y «dejar de hacer»).
- Aspecto: lozana, con sed o mustia. Siempre acompañado de texto e icono.

## Ritmo (`js/pace.js`)
| Tipo | Con sed | Mustia |
|---|---|---|
| Hábito | 1 riego por detrás en la semana, o la semana anterior floja y aún sin regar | 2 o más, o dos semanas vacías |
| Meta con cifra | más de 7 días de retraso sobre la línea recta | más de 45 |
| Hitos | un paso vencido | vencido hace más de 30 días |
| Dejar de hacer | 1 recaída en 7 días | 3 en 14 días |

- Hábito: la primera y la última semana piden la parte proporcional. El día en curso no cuenta como retraso.
- En diciembre los propósitos nuevos empiezan el 1 de enero siguiente.

## Pantallas
- Modo ejemplo (`js/demo.js`, `?demo`): almacén en memoria aparte; no lee ni escribe los datos reales.
- Pestañas: Jardín, Revisión y Ajustes. Logros es una subpantalla del Jardín (contrato de gamificación).
- Revisión: desde el día 25 se revisa el mes en curso; antes, el anterior.
- Detalle y asistente salen en hoja inferior.
