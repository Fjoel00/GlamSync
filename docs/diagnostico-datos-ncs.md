# Diagnóstico inicial de datos NCS y Shopify

Revisión local de los archivos disponibles el 25/12/2026. No se ha importado ni modificado ningún dato de negocio. Las cifras son de la copia analizada y deben recalcularse si se actualizan los archivos.

## Fuentes

- `lcli1.csv`: listado de filiaciones de clientes exportado por NCS, 277 registros con 277 códigos diferentes. Incluye información identificativa y de contacto; no es un listado de saldos.
- `LISTA_CLIENTES.TXT`: 161 líneas de contactos. Su relación con el CSV debe validarse por código, sin asumir que todos los números son teléfonos actuales.
- `lalm2d1.csv`: informe de stock global detallado, 1.065 códigos distintos. Incluye movimientos y stock; sus importes están identificados como precio medio y no deben tratarse como tarifas comerciales.
- `PV_001795.pdf`: 563 páginas de documentos comerciales. Puede servir para estudiar precios y operaciones históricas, pero estos no son necesariamente precios vigentes, saldos ni facturas pendientes. Requiere extracción y revisión por documento.
- `Almeriabeauty-Shopify/data/almeriabeauty.db`: 663 productos y 1.595 presentaciones, 1.221 marcadas activas. El identificador `id_pres` es el SKU de presentación usado por el catálogo.

## Cruce de productos

La comparación utiliza los códigos NCS y `id_pres` de Shopify, sin distinguir mayúsculas y quitando espacios exteriores:

- 267 coincidencias exactas de SKU. En 36, ambos códigos de barras están informados pero difieren; conviene revisarlos antes de asociar datos.
- 1 artículo adicional coincide por código de barras, pero tiene un SKU diferente. Es una propuesta para revisión, no una equivalencia confirmada.
- 797 códigos NCS no se relacionan por SKU exacto ni por código de barras. Pueden incluir códigos antiguos, artículos ausentes o artículos con identificadores distintos. No se deben fusionar automáticamente por nombre.
- En la base de Shopify, 1.442 presentaciones tienen el PVP vacío y 153 lo tienen a cero; ninguna tiene PVP positivo. Esto no permite construir una tarifa de venta real.

## Riesgos para la puesta en marcha

- El seed de demostración de GlamSync asigna precios estimados por tipo de producto y contiene usuarios y credenciales de prueba. Se ejecuta únicamente cuando `LOAD_DEMO_DATA=true`; no debe usarse como fuente de tarifas ni para producción.
- El modelo de GlamSync necesita un precio base para cada producto. Es necesario definir una fuente de tarifas comerciales vigente y si sus importes incluyen IVA antes de cargar el catálogo operativo.
- El listado de clientes no acredita deuda. Los saldos iniciales deben proceder de un informe de cuentas pendientes conciliado y con fecha de corte; no se deben inferir de documentos de venta.
- El PDF puede contener nombres, domicilios y otros datos personales. Los archivos originales se han incluido en `.gitignore` para evitar incorporarlos accidentalmente a Git; esto no protege otras copias ni sustituye los controles de acceso y copias de seguridad.

## Siguiente etapa propuesta

1. Obtener una tarifa vigente de NCS para profesionales, con criterio de IVA y fecha.
2. Preparar un fichero local de conciliación por SKU con los 267 cruces y una cola separada para las discrepancias de código de barras y los artículos sin correspondencia.
3. Revisar y confirmar equivalencias y precios antes de generar una importación repetible para una base de pruebas. Conservar códigos originales de NCS junto a las equivalencias aprobadas.
4. Preparar por separado la importación de clientes por código, y solicitar saldos conciliados solo si se van a trasladar cuentas corrientes.
5. Usar el PDF como muestra histórica para validar formatos, precios y bonificaciones, sin generar movimientos contables automáticamente.

## Revisión inicial de correos de proveedores

- ING: correo del 1/12/2026 con hoja de precios de 25/11/2026. Distingue precio bruto de salón, descuento de canal y precio de importador. El archivo no aclara en la cabecera revisada el tratamiento del IVA: confirmar antes de usar. Un correo del 27/1/2026 contiene una tarifa de distribuidor personalizada para Javier; no se ha supuesto que sustituya a la lista posterior.
- Comparación exploratoria de la hoja ING de noviembre con Shopify: 286 filas con referencia IN, 43 con EAN único en Shopify y 243 sin coincidencia por EAN. La comparación no garantiza identidad comercial ni vigencia. Los candidatos están en `datos-privados/tarifas/ing-2026-candidatos.csv`, con número de fila y precios separados. No se han aplicado a la aplicación.
- Fersan: tarifa de distribuidor 2025 con precios sin impuestos. Hay catálogo 2026 y promociones de noviembre de 2026, pero no se ha confirmado una tarifa general posterior en la búsqueda realizada.
- Leemantrade: tarifa de 20/7/2026; indica columnas de distribuidor y peluquería, precios sin IVA y condiciones de pronto pago. El documento NATIVE indica campañas con condiciones concretas hasta el 30/6/2027 y sujetas a revisión.
- Neo Beauty: correo del 8/9/2026 con enlace a lista del 7/9; la lista enlazada no se ha verificado.

Los archivos descargados y el cruce se guardan en `datos-privados/`, excluido de Git. Las tarifas históricas y los precios de compra no son automáticamente precios de venta de Almeriabeauty.

## Fuentes adicionales y primera función de rentabilidad

- Morfose: la hoja local facilitada tiene 76 filas con precio de distribuidor; su nombre apunta a junio de 2024 y el encabezado interno menciona 2023. La vigencia y el IVA están pendientes. Ninguna referencia de esas 76 filas coincide literalmente con el SKU de Shopify. Se ha generado `datos-privados/tarifas/morfose-2024-candidatos.csv` para revisión, sin importarla.
- Egalle: facturas de febrero y julio de 2026 contienen precio unitario, EAN y descuentos; una de ellas incluye transporte. Los cuatro EAN de las líneas revisadas no coinciden con la base Shopify, por lo que requieren conciliación. Una comunicación de enero anuncia tarifas Anea desde febrero de 2026, sin lista adjunta identificada.
- ING: factura de mayo de 2026 con referencias, descuentos y líneas gratuitas. Los importes históricos no deben interpretarse automáticamente como oferta vigente ni como coste cero para futuras compras.
- Lisap ya no es proveedor vigente, según indicó el usuario.

El análisis interno disponible para administración guarda ofertas por SKU en el navegador del dispositivo y calcula usando la menor registrada; permite borrar ofertas caducadas. Es una estimación de ganancia bruta, exige que coste y venta compartan base de IVA, incluye unidades bonificadas y no ofrece un total completo cuando falta algún coste. No sincroniza ofertas entre dispositivos ni mantiene una fotografía histórica de costes al cerrar el pedido. Los documentos de proveedores no se han cargado automáticamente.
