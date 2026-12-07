# Manual de Funcionalidades Completo - TuVenta

**TuVenta** es una solución integral de Punto de Venta (POS), control de inventarios, gestión de clientes, analítica de negocio, recordatorios inteligentes y asistencia con inteligencia artificial, diseñada para operar de forma totalmente local, rápida y offline en dispositivos móviles.

Este documento contiene la especificación exhaustiva de **todas las funcionalidades, módulos, capacidades operativas y especificaciones técnicas** disponibles dentro de la aplicación.

---

## 📌 Resumen de Navegación

La aplicación cuenta con una navegación dividida en dos pilares:
1. **Barra Inferior de Navegación (Tab Bar)**: Permite la conmutación fluida entre las pantallas clave del negocio (Inicio, Productos, Ventas, Clientes, Reportes, Recordatorios, Asistente IA, Ajustes).
2. **Menú Lateral Desplegable (Drawer)**: Acceso directo a todos los módulos y utilidades del sistema desde cualquier pantalla principal.

---

## 🚀 Módulos Detallados de la Aplicación

### 1. Panel de Inicio / Dashboard (`app/(tabs)/index.tsx`)
El centro de control visual del negocio con información en tiempo real del desempeño de la jornada actual:
* **Resumen Financiero Diario**:
  * **Ventas Totales**: Conteo exacto de transacciones con estado `"completado"` procesadas en el día.
  * **Ingresos Totales**: Monto neto recaudado expresado en moneda local (`S/`).
  * **Ticket Promedio**: Cálculo automático del consumo promedio por cliente en el día (`Ingresos Totales / Total Ventas`).
* **Alertas de Stock Crítico**:
  * Identificación inmediata de artículos cuyo inventario se encuentra agotado (stock $\le 0$) o en niveles mínimos.
  * Botón de acción rápida para reabastecimiento o edición directa del producto.
* **Accesos Rápidos Directos**:
  * **Nueva Venta**: Acceso inmediato al módulo de Punto de Venta (POS).
  * **Nuevo Producto**: Apertura instantánea del formulario de alta de mercancía.
* **Cabecera Dinámica**: Muestra el nombre del negocio y la fecha actual formateada en español.

---

### 2. Catálogo de Productos e Inventario (`app/(tabs)/productos.tsx`, `app/producto/`)
Módulo encargado de la gestión comercial de bienes y artículos de la tienda:
* **Listado General Optimizado**:
  * Paginación dinámica por demanda mediante `FlashList` para alto rendimiento con miles de productos.
  * Indicadores visuales de stock, precio de venta, tipo de medida y estado.
* **Buscador en Tiempo Real**:
  * Filtrado instantáneo multi-criterio por **nombre del producto**, **código interno** o **código de barras**.
* **Gestión de Estado (Activo / Inactivo)**:
  * Permite desactivar productos de la lista de ventas sin perder su historial en ventas pasadas.
  * Los productos inactivos se destacan visualmente con menor opacidad y una etiqueta `"Inactivo"`.
* **Creación de Productos (`nuevo.tsx`)**:
  * **Generador de Código Automático**: Asignación secuencial transparente (ej. `P-001`, `P-002`) si el usuario no introduce un código de barras propio.
  * **Propiedades del Producto**: Nombre, código único, precio de venta público, stock inicial, categoría comercial y unidad de medida física (`und`, `kg`, `g`, `L`, `mL`, etc.).
  * **Soporte de Modalidades de Venta**:
    * **Por Unidad**: Ventas en cantidades enteras (1, 2, 3...).
    * **Pesables / Volumétricos**: Ventas en medidas fraccionarias/decimales (ej. `0.250` kg, `1.5` L).
* **Edición y Eliminación Defensiva (`[id].tsx`)**:
  * Actualización de precios, stock, nombres, categorías y tipos de unidad.
  * **Control de Borrado Seguro**:
    * *Producto sin historial*: Eliminación directa con cuadro de diálogo de confirmación estándar.
    * *Producto con ventas registradas*: Exige escribir la frase exacta de seguridad `"ELIMINAR [Nombre del Producto]"` para habilitar el botón de borrado, ejecutando una eliminación limpia atómica en cascada sin corromper registros históricos.

---

### 3. Registro de Nueva Venta - Punto de Venta POS (`app/venta/nueva.tsx`)
Terminal interactivo para el registro rápido y preciso de transacciones comerciales:
* **Carrito de Compras Reactivo**:
  * Despliega únicamente productos en estado **Activo** y con **Stock disponible (> 0)**.
  * Incremento/decremento rápido de unidades para productos unitarios.
  * Teclado numérico decimal para productos de venta al peso o volumen (ej. `0.750` kg).
  * Validación preventiva: Impide añadir o vender más unidades de las disponibles en el inventario actual.
* **Asociación Opcional de Cliente**:
  * Modal integrado para seleccionar clientes registrados o realizar ventas a "Cliente General" (público no registrado).
* **Descuentos Flexibles**:
  * Aplicación de descuentos globales al ticket total en porcentaje (`%`) o en monto directo en soles (`S/`).
* **Múltiples Métodos de Pago**:
  * **Efectivo** (con cálculo visual de cambio/vuelto).
  * **Tarjeta** (Débito / Crédito).
  * **Billeteras Digitales** (Yape / Plin).
* **Procesamiento de Venta Atómico**:
  * Generación automática de número de comprobante correlativo secuencial (`TV-0001`, `TV-0002`...).
  * Descuento en tiempo real del stock de cada producto vendido en la base de datos dentro de una misma transacción SQLite.

---

### 4. Historial de Ventas y Comprobantes PDF (`app/(tabs)/ventas.tsx`, `app/venta/`)
Seguimiento transaccional de compras realizadas y emisión de documentos de venta:
* **Explorador Cronológico de Comprobantes**:
  * Lista ordenada de la venta más reciente a la más antigua.
  * Muestra número de comprobante, fecha/hora, cliente, método de pago, cantidad de productos y monto total.
* **Búsqueda Avanzada**:
  * Filtrado rápido por correlativo de comprobante (`TV-XXX`) o por nombre de cliente.
* **Detalle Completo de Transacción (`[id].tsx`)**:
  * Desglose ítem por ítem: cantidad adquirida, unidad de medida, precio unitario aplicado, subtotal por renglón, descuento global y total final.
* **Generación de Comprobantes en PDF e Impresión**:
  * Conversión nativa a PDF con diseño elegante y profesional del ticket de compra.
  * Integración con el menú nativo del teléfono para **imprimir** o **compartir** el comprobante directamente por WhatsApp, Correo Electrónico o Telegram.
* **Anulación de Ventas con Reintegración de Stock**:
  * Posibilidad de anular comprobantes emitidos por devolución o error.
  * Marca el comprobante como `"Anulado"` y despliega un banner de advertencia en el PDF.
  * **Restauración Automática de Inventario**: Devuelve de forma transparente e inmediata las cantidades de mercancía vendidas al stock del catálogo de productos.

---

### 5. Directorio y Perfil de Clientes (`app/(tabs)/clientes.tsx`, `app/cliente/`)
Módulo enfocado en la fidelización de clientes y cobranza:
* **Ficha de Cliente Integrada**:
  * Registro de Nombre Completo, Tipo y Número de Documento (DNI / RUC), Teléfono de contacto y Dirección física.
* **Historial y Estadísticas de Consumo**:
  * Cálculo acumulativo en tiempo real del **Monto total gastado (`S/`)** y el **Número de compras concretadas**.
* **Acciones Directas de Contacto**:
  * Botón para iniciar llamada telefónica nativa al número del cliente.
  * Botón para abrir chat directo en **WhatsApp** con el cliente en un solo toque.
* **Buscador Multiparámetro**:
  * Búsqueda por nombre, DNI/RUC o teléfono de contacto.
* **Eliminación Protegida**:
  * Bloqueo de borrado si el cliente posee comprobantes históricos asociados para mantener la integridad de los informes contables.

---

### 6. Estadísticas, Reportes y Análisis Comercial (`app/(tabs)/reportes.tsx`)
Herramienta de inteligencia de negocio para evaluación del rendimiento comercial:
* **Filtros de Período Flexibles**:
  * Selección predefinida: Hoy, Ayer, Últimos 7 días, Últimos 30 días, Este mes, Mes anterior.
  * **Rango Personalizado**: Selector interactivo de fechas de inicio y fin (`DateTimePicker`).
* **Indicadores Clave de Desempeño (KPIs)**:
  * Total de ventas concretadas en el período.
  * Monto neto recaudado global (`S/`).
  * Ticket promedio por transacción.
* **Informes Desglosados**:
  * **Producto Estrella (Best Seller)**: Producto con mayor volumen de unidades/kilos vendidos e ingresos generados.
  * **Top 5 Productos**: Ranking de los artículos más demandados.
  * **Ventas por Método de Pago**: Comparativa de ingresos obtenidos en Efectivo vs Tarjeta vs Yape/Plin.
  * **Ventas por Categoría**: Recaudación desglosada según la clasificación de mercancías.
  * **Ranking Top 5 Clientes**: Clientes que aportaron mayor facturación en el período seleccionado.
* **Exportación y Compartición**:
  * Generación y compartición de reportes consolidados del negocio.

---

### 7. Asistente Virtual Inteligente con IA (`app/(tabs)/asistente.tsx`, `aiService.ts`)
Copiloto comercial con inteligencia artificial (Herogoen) integrado al contexto completo del negocio:
* **Consultas en Lenguaje Natural**:
  * El asistente consulta en tiempo real los datos reales de ventas, inventarios, stock crítico y clientes para responder preguntas operativas.
* **Acciones Rápidas de 1-Clic**:
  * *Resumen de hoy*: Análisis financiero inmediato del día.
  * *Alertas de stock*: Informe detallado de productos con bajo inventario.
  * *Clientes Top*: Lista de los clientes que más gastaron en el mes.
  * *Consejos de venta*: Estrategias personalizadas y discursos de venta para incrementar los ingresos.
* **Historial de Chat Persistente**:
  * Conversaciones guardadas localmente en la base de datos `chatMessageRepository` para revisar respuestas pasadas.
* **Configuración del Modelo de IA**:
  * Opción para configurar la API Key de Groq / Llama 3.3 70B y seleccionar entre diferentes modelos de LLM.

---

### 8. Gestión de Recordatorios y Notificaciones Push (`app/(tabs)/recordatorios.tsx`, `notificacionServicio.ts`)
Sistema de gestión de tareas, cobranzas y alertas con notificaciones nativas:
* **Tipos de Recordatorio**:
  * Alertas de cobro a clientes (con vinculación directa a la ficha del cliente).
  * Recordatorios de reabastecimiento de inventario.
  * Tareas administrativas y vencimientos.
* **Modalidad de Frecuencia**:
  * **Una sola vez**: Programación para una fecha y hora específicas.
  * **Recurrente por días**: Selección de días específicos de la semana (Lunes a Domingo) y hora fija de notificación.
* **Notificaciones Push Locales Nativas**:
  * Configuración de notificaciones del sistema operativo con `expo-notifications`, alertando al usuario aun cuando la aplicación esté en segundo plano o cerrada.
* **Control de Cumplimiento Diario**:
  * Marcar recordatorios como cumplidos/pendientes en la jornada con animaciones fluidas (`react-native-reanimated`).

---

### 9. Configuración y Copias de Seguridad (`app/(tabs)/ajustes.tsx`, `backupServicio.ts`)
Herramientas de administración del sistema y resguardo de información:
* **Exportación de Respaldo (Backup)**:
  * Generación de una copia completa de la base de datos SQLite en un archivo `.db` comprimido o compartible.
  * Permite guardar el respaldo en la memoria del dispositivo, Google Drive, WhatsApp o enviarlo por correo.
* **Importación y Restauración**:
  * Permite seleccionar un archivo `.db` guardado previamente y restaurar todo el catálogo, clientes, ventas y recordatorios en un nuevo teléfono o tras un formateo.

---

## 📋 Checklist General de Funcionalidades ("¿Qué se puede hacer?")

| Categoría | Funcionalidad | Descripción corta |
| :--- | :--- | :--- |
| **POS / Ventas** | Registrar venta rápida | Añadir productos por unidad o peso decimal, aplicar descuento y cobrar. |
| **POS / Ventas** | Seleccionar cliente | Asociar la venta a un cliente registrado o vender como Cliente General. |
| **POS / Ventas** | Medios de Pago | Cobrar en Efectivo, Tarjeta o Yape/Plin con cálculo de vuelto. |
| **POS / Ventas** | Anular venta | Cancelar ticket y devolver stock al inventario automáticamente. |
| **POS / Ventas** | Comprobante PDF | Generar PDF elegante y compartirlo por WhatsApp/Correo o imprimirlo. |
| **Inventario** | Crear producto | Asignar código auto/manual, precio, stock, unidad (`kg`, `und`, `L`) y categoría. |
| **Inventario** | Búsqueda por código | Escanear o buscar por código de barra/interno en tiempo real. |
| **Inventario** | Activar / Inactivar | Deshabilitar productos de la lista POS sin perder su historial financiero. |
| **Inventario** | Borrado seguro | Exigir nombre exacto para borrar un producto con ventas previas. |
| **Clientes** | Registro de cliente | Guardar Nombre, DNI/RUC, Teléfono y Dirección. |
| **Clientes** | Contacto directo | Llamar o enviar mensaje por WhatsApp con 1 toque. |
| **Clientes** | Historial de consumo | Ver cuánto ha gastado el cliente y cuántas compras tiene en total. |
| **Reportes** | Filtros de fecha | Analizar ventas por Hoy, Ayer, 7 días, 30 días, Mes o rango custom. |
| **Reportes** | KPIs y Top Productos | Visualizar ingresos netos, ticket promedio y los 5 productos más vendidos. |
| **Reportes** | Métodos y Categorías | Gráficos y tablas de ventas por medio de pago y por categoría. |
| **Asistente IA** | Consulta de negocio | Consultar stock, ventas diarias y clientes top mediante chat interactivo. |
| **Asistente IA** | Consejos de venta | Pedir discursos de venta, promociones sugeridas y análisis financiero. |
| **Recordatorios**| Notificaciones Push | Programar alertas con hora y días recurrentes que suenan en el celular. |
| **Recordatorios**| Cobranzas | Asociar recordatorios a un cliente para gestionar pagos pendientes. |
| **Respaldo** | Exportar / Importar DB | Guardar y restaurar la base de datos completa en archivos `.db`. |

---

## 🛠️ Especificaciones Técnicas y Arquitectura de Datos

* **Base de Datos SQLite Cifrada y Transaccional**:
  * Motor local `expo-sqlite` para respuesta instantánea en microsegundos sin requerir conexión a internet.
  * Habilitación estricta de claves foráneas con `PRAGMA foreign_keys = ON;`.
  * Configuración de concurrencia optimizada `PRAGMA journal_mode = WAL;`.
* **Cálculos Financieros Anti-Error de Flotante**:
  * Redondeo sistemático a dos decimales (`Math.round(valor * 100) / 100`) en toda la lógica financiera para prevenir imprecisiones nativas de punto flotante en JavaScript.
* **Transacciones Atómicas de Seguridad (`withTransactionSync`)**:
  * Las ventas, anulaciones y eliminaciones en cascada se ejecutan como transacciones atómicas de base de datos; si ocurre cualquier interrupción, el estado del sistema vuelve a su origen intacto sin corromper datos.
* **Compatibilidad Multiplataforma**:
  * Diseñado y probado para ejecutar de manera nativa y adaptativa en plataformas Android y iOS.
