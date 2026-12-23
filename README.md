# Eli Print 3D ERP

Version profesional actual: `v6.1.0`

Materiales: importa desde una URL HTTPS oficial de Bambu Lab, SUNLU, eSUN,
ELEGOO, Polymaker (incluido EU Wholesale) o Prusament. Selecciona la variante, revisa las sugerencias y guarda
la ficha manualmente. El importador no cambia existencias. Los datos dependen
de la página; si no se puede leer, usa el texto de la ficha. Solo se proponen
importes en euros. Comprueba los precios locales, el IVA y los derechos de uso
de la imagen antes de compartirla como muestra. La referencia MAT es interna.

Tienda en /tienda y taller en /gestion?tab=taller. En Usuarios, verifica primero la
titularidad de cada correo. Invitar crea una cuenta de la app, no un buzón de Gmail.
Configura SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM y APP_BASE_URL
(origen público HTTPS) para las invitaciones y la recuperación de contraseña.

La V5 parte de la app mas completa (`tienda-publica`) e incluye ERP operativo, tienda publica, usuarios y roles, recuperacion segura de contrasena por email, facturacion, stock, fabricacion, tests y despliegue preparado con Turso/Vercel.

## Estado del proyecto

Version estable base: `v1.0.0`

Ramas activas:

- `main`: V1 estable
- `v2-dev`: evolucion tecnica preparada para despliegue con Turso + Vercel

Incluye:

- ERP completa funcional
- Inventario de materiales y producto terminado
- Sistema de pedidos, fabricacion y facturacion
- Control de impresoras
- UX optimizada
- Diseno visual tipo SaaS
- Tests y validaciones completas

Estado:

Proyecto estable y listo para demostracion. La evolucion V2 vive separada en `v2-dev`.

---

ERP funcional para un negocio de impresion 3D. La base del proyecto permite gestionar clientes, materiales, productos, pedidos, fabricacion, inventario, impresoras, movimientos y facturacion con logica real de negocio sobre una base vacia lista para uso real desde cero.

La version actual queda cerrada como V1 estable:

- sin cambios grandes pendientes
- con logica de negocio centralizada
- con UX consolidada
- con diseno visual estable
- lista para presentacion, validacion con usuarios o evolucion posterior

---

## 1. Descripcion general

Fabriq Flow cubre el flujo principal del negocio desde que entra un pedido hasta que se valida el stock, se decide si sale de inventario terminado o si hay que fabricar, se asigna impresora, se consumen materiales, se entrega y finalmente se factura.

Objetivos de esta V1:

- arranque local sencillo de ejecutar
- logica funcional, no solo pantallas
- trazabilidad visible del proceso
- base clara para evolucionar a una V2

---

## 2. Arquitectura actual

### Stack

- Frontend: Next.js 16 App Router
- Backend: Server Actions de Next.js
- UI: React 19 + Tailwind CSS 4 + estilos propios
- Base de datos:
  - desarrollo local: SQLite compatible via archivo local `data/fabriq-erp.db`
  - despliegue: Turso mediante `@libsql/client`
- Tests: Node test runner + TypeScript

### Principios de arquitectura

- Una sola fuente de verdad de negocio en [`lib/erp-service.ts`](./lib/erp-service.ts)
- Acciones de servidor en [`app/actions.ts`](./app/actions.ts) para disparar operaciones desde la UI
- Persistencia centralizada en [`lib/db.ts`](./lib/db.ts) con creacion y migracion automatica del schema
- Interfaz principal en [`app/page.tsx`](./app/page.tsx)
- Componentes de tabla inline en [`app/components/editable-tables.tsx`](./app/components/editable-tables.tsx)
- Sistema visual y UX en [`app/globals.css`](./app/globals.css) y [`app/components/form-ui.tsx`](./app/components/form-ui.tsx)

### Base de datos

En local, la app usa:

- `data/fabriq-erp.db`

En despliegue, la V2 esta preparada para usar Turso por variables de entorno:

- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`

Si la base remota esta vacia, la app crea el schema pero no inserta datos demo ni seeds.

Documentacion de despliegue:

- [`DEPLOYMENT.md`](./DEPLOYMENT.md)

---

## 3. Modulos principales

La V1 incluye estos modulos:

1. Clientes
2. Materiales / filamentos
3. Productos
4. Pedidos
5. Lineas de pedido
6. Ordenes de fabricacion
7. Inventario de materiales
8. Inventario de productos terminados
9. Impresoras
10. Movimientos de inventario
11. Facturas
12. Dashboard operativo

---

## 4. Flujo principal de negocio

Flujo operativo implementado:

`cliente -> producto -> pedido -> validacion de stock -> uso de stock terminado o fabricacion -> consumo de materiales -> actualizacion de inventario -> entrega -> factura`

### Comportamiento principal

1. Se crea un pedido con una o varias lineas.
2. Al confirmar el pedido:
   - el sistema intenta usar primero stock de producto terminado
   - si no es suficiente, calcula la parte a fabricar
   - si faltan materiales, bloquea el pedido con incidencia
3. Si hay material suficiente:
   - crea ordenes de fabricacion
   - asigna impresoras disponibles
4. Al completar fabricacion:
   - descuenta materiales
   - registra movimientos
   - actualiza producto terminado cuando corresponde
   - acumula horas y coste de impresora
5. Cuando el pedido queda listo:
   - puede entregarse
6. Una vez entregado:
   - puede generarse la factura

## 5. Logica critica implementada

### Inventario

- inventario de materiales en gramos
- inventario de productos terminados en unidades
- movimientos trazables de entrada, salida y ajuste

### Priorizacion de stock

- primero usa stock de productos terminados
- despues fabrica solo lo que falte
- la fabricacion consume materiales

### Impresoras

- una impresora solo puede tener una orden activa
- registro de horas de uso acumuladas
- calculo de coste de impresora por tiempo

### Costes

La V1 usa una logica coherente de coste:

`coste_total = coste_material + coste_electricidad + coste_impresora`

Se evita duplicar el calculo en varias capas.

### Trazabilidad

Se conserva trazabilidad en:

- historial de estados del pedido
- movimientos de inventario
- ordenes de fabricacion
- relacion pedido / linea / fabricacion / factura

---

## 6. Validaciones clave

La V1 incorpora validaciones reales de negocio. Entre las mas importantes:

- no permitir cantidades negativas
- no permitir stock negativo
- no permitir movimientos de inventario con cantidad `0`
- no permitir modificar stock de materiales por fuera de movimientos registrados
- no permitir crear productos sin material principal
- no permitir fabricar sin materiales suficientes
- no permitir completar fabricacion sin haberla iniciado correctamente
- no permitir completar fabricacion sin impresora asignada
- no permitir dos ordenes activas en la misma impresora
- no permitir estados manuales incoherentes en fabricacion
- no permitir editar pedidos que ya estan logicamente cerrados o lanzados a produccion
- no permitir entregar pedidos incompletos
- no permitir facturar pedidos no entregados
- no permitir duplicar salidas netas de stock al reconfirmar pedidos

---

## 7. Tests disponibles

Los tests principales estan en:

- [`tests/erp-flow.test.ts`](./tests/erp-flow.test.ts)

Cobertura actual:

- uso completo de stock terminado sin fabricar
- reconfirmacion sin duplicar salidas netas
- flujo mixto stock terminado + fabricacion
- bloqueo correcto por falta de materiales
- consumo correcto de materiales al fabricar
- registro correcto de movimientos de inventario
- proteccion frente a stock negativo
- proteccion frente a movimientos con cantidad cero
- bloqueo de modificacion manual indebida de stock
- restriccion de una sola orden activa por impresora
- asignacion correcta de impresoras
- acumulacion correcta de horas y coste por impresora
- transiciones correctas de estado del pedido
- facturacion solo cuando procede
- arranque en vacio sin datos de negocio

Comandos de verificacion:

```bash
npm test
npm run lint
npm run build
```

---

## 8. Instrucciones para arrancar el proyecto

### Requisitos

- Node.js 24 recomendado
- npm

### Instalacion

```bash
npm install
```

Si trabajas desde otro PC:

- clona el repo con Git en una carpeta local normal
- no uses OneDrive como carpeta activa del entorno de desarrollo
- deja OneDrive solo para backups o copia de seguridad externa

### Desarrollo local

```bash
npm run dev
```

Abrir:

```text
http://localhost:3000
```

### Build de produccion local

```bash
npm run build
npm start
```

### Flujo multi-PC recomendado

Referencia rapida:

- [`MULTI-PC-WORKFLOW.md`](./MULTI-PC-WORKFLOW.md)

Resumen:

- Git es la fuente de verdad del codigo
- cada PC debe tener su propio `node_modules`, `.next`, caches y logs
- `data/fabriq-erp.db` no se versiona ni se comparte por sincronizacion en vivo
- OneDrive debe usarse solo para backups, no para fusionar cambios de desarrollo

### Que probar rapidamente

- Crear un cliente
- Crear un material
- Crear un producto
- Crear un pedido
- Confirmar, fabricar, entregar y facturar

---

## 9. Estructura de carpetas

Estructura relevante de la V1:

```text
web/
|-- app/
|   |-- actions.ts
|   |-- globals.css
|   |-- layout.tsx
|   |-- page.tsx
|   `-- components/
|       |-- editable-tables.tsx
|       `-- form-ui.tsx
|-- data/
|   `-- fabriq-erp.db
|-- lib/
|   |-- db.ts
|   `-- erp-service.ts
|-- tests/
|   `-- erp-flow.test.ts
|-- types/
|   `-- node-sqlite.d.ts
|-- package.json
|-- tsconfig.json
|-- tsconfig.tests.json
`-- README.md
```

### Notas sobre carpetas auxiliares

- `.next/` y `.test-dist/` son generadas automaticamente
- `node_modules/` contiene dependencias
- `.npm-cache/`, logs y temporales son locales a cada PC
- `data/` contiene la base SQLite local del entorno actual
- `backups/` contiene copias locales y no forma parte del codigo versionado
- `prisma/` puede seguir presente en el repo por arrastre historico, pero no forma parte de la arquitectura activa de esta V1

---

## 10. Decisiones de UX y diseno

La V1 ya incluye una capa de UX y diseno visual estable:

- navegacion orientada a la operativa diaria
- accesos rapidos a tareas frecuentes
- acciones inline en tablas y listas
- estados y badges coherentes
- tablas con scroll interno y cabecera fija
- resaltado visual discreto para incidencias reales
- estilo visual tipo SaaS moderno y profesional

Objetivo: que la herramienta sea clara, rapida y presentable sin sacrificar la logica.

---

## 11. Limitaciones conocidas

Limitaciones actuales de la V1:

- `node:sqlite` sigue siendo experimental en Node 24 y muestra warning, aunque funciona correctamente
- la app esta pensada para uso local, no para despliegue multiusuario real
- no hay autenticacion ni sistema de roles
- no hay exportacion a PDF o CSV
- no hay control avanzado de concurrencia para edicion simultanea
- el dashboard esta orientado a operativa, no a analitica profunda
## 12. Mejoras futuras propuestas para V2

Siguientes pasos recomendados para una V2:

### Producto y negocio

- autenticacion y permisos por rol
- multiusuario real
- clientes, proveedores y contactos mas detallados
- presupuestos previos a pedido
- cobros y vencimientos mas completos

### Operaciones

- planificacion de carga por impresora y calendario
- estimaciones de capacidad y plazos
- compras a proveedor desde alertas de stock
- lotes o trazabilidad mas granular de materiales
- incidencias operativas con seguimiento estructurado

### Datos y reporting

- exportacion PDF/CSV
- informes de rentabilidad
- KPIs historicos
- analitica de produccion, margen y ocupacion de impresoras

### UX y producto

- buscador global
- filtros avanzados
- ordenacion por columna en tablas
- acciones bulk
- vistas especializadas por perfil operativo

### Tecnico

- backend o API separable si se evoluciona fuera de Next Server Actions
- estrategia de migraciones mas formal
- despliegue con persistencia real para entornos compartidos
- auditoria mas avanzada por usuario y accion

---

## 13. Estado actual de esta V1

Esta version se considera:

- V1 estable
- funcional de extremo a extremo
- validada con tests, lint y build
- apta para presentacion o continuacion futura

Ultima verificacion de esta V1:

```bash
npm run lint
npm run build
npm test
```

---

## 14. Resumen rapido

Fabriq Flow ERP V1 es una base local profesional de un ERP para impresion 3D con:

- logica real de negocio
- inventario dual: materiales y producto terminado
- fabricacion con impresoras
- trazabilidad
- facturacion
- UI presentable y estable

Sirve tanto para ensenar el proyecto como para retomarlo mas adelante sin perder contexto.
