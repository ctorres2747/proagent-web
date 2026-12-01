# Ciclo de vida del inventario (ProAgent Web)

Fuente canónica (decisiones + API):
[`agente-inmobiliario/docs/ciclo-vida-inventario.md`](https://github.com/ctorres2747/agente-inmobiliario/blob/develop/docs/ciclo-vida-inventario.md).

Resumen UI:

- Chips **Activas / Inactivas / Papelera** en `/properties` (`?ciclo_vida=`).
- Completitud (Incompleto / Casi listo / Completo) es otro eje.
- **Eliminar** → papelera 6 meses + quitar canales *conectados*. Canales
  inactivos no bloquean (caso Nataly / solo Drive).
- **Inactiva** no despublica; bloquea publicar hasta reactivar.
- Toast si el DELETE falla (antes el 502 se perdía al cerrar el diálogo).
