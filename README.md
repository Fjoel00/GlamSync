# AlmeriaBeauty — Sistema PWA Offline-First de Pedidos y Cuentas Corrientes

Sistema ERP/POS ligero optimizado para **tablets**, diseñado bajo una arquitectura **Offline-First resiliente** con sincronización automática por lotes (Outbox Pattern), motor de bonificaciones (mecánica 3+3 y combos multiproducto), libro mayor contable (Ledger Debe/Haber auditable), y generación de comprobantes en PDF con envío por Email y WhatsApp.

---

## 🚀 Despliegue Rápido con Docker

El proyecto incluye una configuración Docker para pruebas locales. Todavía se deben revisar la seguridad, los respaldos y los flujos de pedidos y cobros antes de usar datos reales o desplegarlo en producción.

```bash
# 1. Levantar todos los servicios con build automático
docker compose up --build
```

Una vez levantado:
* **Aplicación Web / PWA:** [http://localhost:8080](http://localhost:8080)
* **API REST Backend:** `http://localhost:8080/api/v1`

Por defecto no se cargan usuarios ni productos de demostración. Para explorar la aplicación con una base de datos exclusivamente de prueba, se puede habilitar `LOAD_DEMO_DATA=true` en un archivo `.env` local antes de iniciar los servicios. El script de demostración actualiza productos y promociones existentes: nunca lo habilites en una base con datos reales. Tras la carga inicial, vuelve a establecer `LOAD_DEMO_DATA=false` y reinicia el backend.

---

## 👥 Credenciales de demostración

Estas cuentas solo se crean cuando se habilita explícitamente la carga de datos de demostración. Son públicas y no deben usarse para datos reales ni en producción. El sistema incluye botones de **Acceso Rápido Demo** en la pantalla de inicio de sesión:

| Rol | Usuario / Email | Contraseña | Prefijo Terminal | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| **Vendedor (Tablet 01)** | `vendedor1@almeriabeauty.es` | `Vendedor123!` | `T01` | Operación táctil en calle/salón (Notas, Bonificaciones 3+3, Cobros). |
| **Vendedor (Tablet 02)** | `vendedor2@almeriabeauty.es` | `Vendedor123!` | `T02` | Segunda tablet para verificar sincronización simultánea sin colisión. |
| **Administrador** | `admin@almeriabeauty.es` | `Admin123!` | `ADM` | Gestión de precios base, altas de productos y reporte gerencial global. |

---

## 📱 Características Principales y Flujo de Uso

### 1. Sincronización sin conexión (pendiente de validación integral)
* El catálogo de productos, promociones, saldos de clientes y cuentas corrientes se almacenan localmente en la tablet mediante **IndexedDB (Dexie.js v4)**.
* Si la tablet pierde cobertura en el salón o en la calle, el vendedor puede seguir creando notas de pedido y registrando cobros sin interrupción.
* Al confirmar una nota offline:
  * Se genera un correlativo provisional determinístico (ej: `PROV-T01-261123-001`).
  * Se recalcula el saldo optimista del cliente al instante.
  * Se genera una vista previa del comprobante en PDF con **jsPDF** para visualización o impresión Bluetooth inmediata.
  * La operación se guarda en la cola local `sync_outbox`.
* Al recuperar conexión, el servicio `SyncManager` envía la cola al endpoint `/api/v1/sync/batch`:
  * El servidor procesa el lote con **idempotencia estricta** (UUID v4).
  * Asigna el número correlativo oficial de albarán (`ALB-0001-XXXXXXXX`) y de recibo (`REC-0001-XXXXXXXX`) bloqueando filas con `FOR UPDATE`.
  * Genera el PDF oficial en servidor con **PDFKit** y dispara el envío automático del comprobante por Email vía **Nodemailer**.
  * Actualiza la tablet con el saldo real consolidado y habilita el botón de envío directo por **WhatsApp Click-to-Chat**.

### 2. Bonificaciones Táctiles (Mecánica "3+3")
* En cualquier línea de producto del constructor de pedidos, pulsar el botón verde **`[🎁 + Bonificar (3+3)]`** inserta inmediatamente una línea vinculada con:
  * Precio cobrado: **$0.00** (`es_bonificado = true`).
  * Sugerencia automática de la misma cantidad vendida (ej: si vendes 3, bonifica 3 en 1 toque).
  * Píldoras táctiles rápidas `[1] [2] [3] [6]` para ajustar combinaciones tipo 3+1 o 6+2.
  * Cálculo en vivo del ahorro del cliente y desglose en el comprobante.

### 3. Promociones Multiproducto (Combos / Kits)
* En la pestaña **`⭐ COMBOS`**, se despliegan packs como el *Pack Hidratación Salón (3 Champús + 1 Mascarilla Regalo)* por precio fijo ($48.00).
* Al pulsar **`[+ Agregar Combo]`**, se despliegan todos los ítems asociados en la nota congelando sus precios promocionales y dejando el regalo en $0.00.

### 4. Cuentas Corrientes y Libro Mayor (Ledger)
* Al cerrar una nota, el vendedor elige entre 3 tarjetas táctiles:
  1. **No Pagó (Cuenta Corriente):** 100% a deuda del cliente.
  2. **Pago Total:** Cobro completo en el momento.
  3. **Entrega Parcial:** Abono a cuenta con atajos de monto (`50%`, `$20`, `$50`) y medio de pago (Efectivo, Transferencia, Tarjeta, Cheque).
* El sistema muestra en pantalla y en el comprobante la ecuación auditable:
  `Saldo Anterior + Saldo de esta Nota - Monto Abonado = NUEVO SALDO TOTAL ACUMULADO`.
* En la sección **Clientes**, se puede consultar la ficha de cada salón y su **Libro Mayor** con todos los movimientos históricos (Debe / Haber) y descargar los PDFs de compras anteriores.
* Módulo de **Cobro Posterior:** Permite registrar pagos a cuenta de clientes de forma independiente a una venta, tanto online como offline.

### 5. Reporte Gerencial: Ventas vs. Bonificaciones
* Pestaña **Reportes 3+3**: Muestra tarjetas KPI y desglose por producto consultando la vista analítica PostgreSQL `vw_sales_vs_bonifications_by_product`.
* Permite conocer con precisión cuántas unidades se cobraron, cuántas se regalaron y el valor económico de las bonificaciones comerciales.

---

## 🛠️ Estructura del Monorepo

```text
.
├── docker-compose.yml              # Orquestación de contenedores (Postgres, Backend, Frontend, Caddy, Backups)
├── Caddyfile                       # Reverse Proxy con TLS automático y ruteo /api/*
├── .env / .env.example             # Variables de entorno preconfiguradas
├── scripts/
│   └── backup-postgres.sh          # Script de backup diario pg_dump comprimido con rotación
├── backend/                        # API NestJS 10 + TypeScript + Prisma ORM + PDFKit + Nodemailer
│   ├── prisma/
│   │   ├── schema.prisma           # Esquema relacional con Decimal(12,2) y UUIDs
│   │   ├── seed.ts                 # Datos iniciales (Usuarios, Productos, Combos, Clientes)
│   │   └── seed-migration.ts       # Constraints SQL CHECK y Vistas analíticas
│   ├── src/
│   │   ├── auth/                   # Autenticación JWT de 30 días para tablets
│   │   ├── catalog/                # Productos y Combos multiproducto
│   │   ├── customers/              # Salones de belleza y cuentas corrientes
│   │   ├── ledger/                 # Libro mayor transaccional (Row Locks FOR UPDATE)
│   │   ├── orders/                 # Motor de notas de pedido (3+3 y combos)
│   │   ├── payments/               # Motor de cobros iniciales y posteriores
│   │   ├── sync/                   # Sincronización offline (/sync/bootstrap y /sync/batch)
│   │   ├── pdf/                    # Generador de comprobantes PDF y descarga pública
│   │   ├── notifications/          # Email transaccional y links Click-to-Chat de WhatsApp
│   │   └── reports/                # Reportes analíticos de ventas vs bonificaciones
│   └── Dockerfile
└── frontend/                       # PWA React 18 + Vite + Tailwind CSS + Dexie.js + Zustand + jsPDF
    ├── src/
    │   ├── db/                     # IndexedDB local con Dexie.js (Outbox Pattern)
    │   ├── sync/                   # SyncManager y hook de estado online/offline
    │   ├── store/                  # Stores Zustand (auth, carrito de ventas)
    │   ├── services/               # Cliente API y generador PDF offline
    │   ├── components/             # Componentes táctiles para tablet (steppers, badges, modales)
    │   └── pages/                  # Vistas (POS, Clientes, Cta Cte, Reportes, Catálogo)
    └── Dockerfile
```
