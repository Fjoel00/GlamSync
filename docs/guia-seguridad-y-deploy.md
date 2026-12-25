# Guía de Seguridad, GitHub Privado y Despliegue (AlmeriaBeauty / GlamSync)

## 1. Auditoría de Seguridad Aplicada

| Área | Control implementado |
| :--- | :--- |
| **Autenticación y JWT** | `JWT_SECRET` obligatorio en producción (mínimo 32 caracteres y nunca el fallback de desarrollo; el servidor no arranca si falta). |
| **Fuerza bruta en Login** | Límite de 10 intentos fallidos cada 15 min por IP + email en `POST /api/v1/auth/login`. |
| **Accesos Demo** | Ocultos por defecto en frontend (`VITE_SHOW_DEMO_LOGIN=false`) y backend (`LOAD_DEMO_DATA=false`). |
| **Datos de Clientes y Costes** | Todos los endpoints de clientes, pedidos, ledger y reportes requieren JWT válido. Los costes de proveedor (`/api/v1/catalog/costs`) y márgenes en `/reports/business-overview` son **exclusivos de rol `ADMIN`**. |
| **CORS y Cabeceras** | En producción solo se aceptan orígenes declarados en `ALLOWED_ORIGINS`. Cabeceras `X-Robots-Tag: noindex, nofollow, noarchive`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` y `/robots.txt` bloqueando crawlers. |
| **PDFs y WhatsApp** | Descarga interna autenticada (`GET /api/v1/orders/:id/pdf`). Enlace público para WhatsApp protegido por token UUID v4 no enumerable, validado por regex y servido con `Cache-Control: private, no-store`. |
| **Repositorio Git** | `.gitignore` excluye `lcli1.csv`, `lalm2d1.csv`, `LISTA_CLIENTES.TXT`, `PV_001795.pdf`, `datos-privados/` y `.env`. |

---

## 2. Despliegue Recomendado en Producción (VPS + Subdominio `almeriabeauty.es`)

Puedes usar tu dominio `almeriabeauty.es` **sin afectar a Shopify**:

1. **DNS (en tu registrador de `almeriabeauty.es`):**
   - Crea un registro **`A`**:
     - Nombre/Host: `app` (quedará `https://app.almeriabeauty.es`)
     - Valor: IP pública de tu VPS (ej. Hetzner Cloud CX22 ~4,50 €/mes en Europa).
   - No modifiques los registros `@` ni `www` (siguen apuntando a Shopify).

2. **Firewall en el VPS (UFW):**
   ```bash
   ufw allow 22/tcp
   ufw allow 80/tcp
   ufw allow 443/tcp
   ufw enable
   ```
   *(PostgreSQL y NestJS quedan en red Docker privada, jamás expuestos a Internet).*

3. **Configurar `.env` en el servidor (copiando `.env.example`):**
   ```env
   POSTGRES_PASSWORD=<clave_larga_aleatoria>
   JWT_SECRET=<salida de: openssl rand -hex 32>
   CADDY_ADDRESS=app.almeriabeauty.es
   PUBLIC_APP_URL=https://app.almeriabeauty.es
   ALLOWED_ORIGINS=https://app.almeriabeauty.es
   HTTP_PORT=80
   HTTPS_PORT=443
   LOAD_DEMO_DATA=false
   VITE_SHOW_DEMO_LOGIN=false
   ```

4. **Arrancar y aprovisionar usuarios reales:**
   ```bash
   docker compose up -d --build

   # Crear cuentas reales (tu padre y tú como admin)
   docker compose exec backend env \
     ADMIN_EMAIL="admin@almeriabeauty.es" \
     ADMIN_PASSWORD="TuPasswordSegura123!" \
     ADMIN_NAME="Joel Figueroa" \
     SELLER_EMAIL="javier@almeriabeauty.es" \
     SELLER_PASSWORD="PasswordPapa123!" \
     SELLER_NAME="Javier Figueroa" \
     SELLER_PREFIX="76" \
     npm run users:provision
   ```

5. **Importar los 277 clientes reales desde NCS (localmente o copiando los CSV solo de forma temporal al servidor):**
   ```bash
   # Simulación sin escribir en BD
   npm run import:ncs-customers -- --csv ../lcli1.csv --txt ../LISTA_CLIENTES.TXT --dry-run

   # Importación real (idempotente, nunca pisa saldos existentes)
   npm run import:ncs-customers -- --csv ../lcli1.csv --txt ../LISTA_CLIENTES.TXT
   ```

6. **Instalar en la tablet/móvil de tu padre:**
   - Abrir `https://app.almeriabeauty.es` en Chrome (Android) o Safari (iPad/iPhone).
   - Pulsar **Añadir a pantalla de inicio** → queda instalada como app nativa offline-first.
