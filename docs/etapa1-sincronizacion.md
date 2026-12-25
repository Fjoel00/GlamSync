# Etapa 1: entender y proteger la sincronización

## El problema

La tablet muestra el saldo del servidor más las operaciones que todavía tiene pendientes. Por ejemplo, si se crea un pedido de 100 € y un pago de 20 € sin conexión, el cambio pendiente es de 80 €.

Antes, si el servidor aceptaba el pedido pero rechazaba el pago, la tablet ponía a cero todo el cambio pendiente. El pago seguía sin sincronizar, pero desaparecía del cálculo del saldo mostrado.

## Qué se cambió

1. El servidor envía el saldo actual de los clientes afectados al terminar de procesar el lote. Esto evita usar como saldo actual el saldo histórico de una operación repetida.
2. La tablet resta del cambio pendiente solo el efecto de cada operación confirmada: el importe pendiente de un pedido o el importe de un pago. El resto queda pendiente.
3. La actualización de saldos, operaciones y cola ocurre dentro de una única transacción local: se aplican juntas o no se aplica ninguna.
4. Si falta un saldo necesario o la respuesta contiene identificadores duplicados, se conserva la cola para un reintento seguro.

Los dos componentes deben actualizarse juntos: una versión nueva de la tablet no confirma el lote si el servidor antiguo no envía los saldos actuales.

## Cómo comprobarlo

Con Node y las dependencias instaladas, ejecutar `npm run test:sync` en `frontend` y después en `backend`. Las pruebas usan datos ficticios y una base local simulada; no acceden a una base PostgreSQL real.

La prueba cubre un pedido aceptado con un pago fallido, un reintento con saldo histórico distinto del actual, una respuesta sin saldo y la creación de un pago adicional mientras llega la respuesta. El servidor se comprueba con una base simulada.

## Límites pendientes

- Los errores individuales siguen marcados como `ERROR`; esta mejora no añade una forma de reintentarlos desde la pantalla.
- La aplicación actual carga la deuda al confirmar una nota. Aún hay que separar pedido de entrega y registrar la deuda al entregar.
- Las pruebas simuladas no sustituyen una prueba completa con PostgreSQL, cortes de red, reinicios y restauración de copias. Tampoco se ha preparado el sistema para datos reales.
- La copia de seguridad central solo incluye lo sincronizado. Si el dispositivo se pierde antes de sincronizar, pueden perderse operaciones guardadas únicamente allí.
