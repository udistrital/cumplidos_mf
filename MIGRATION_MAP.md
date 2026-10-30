# MIGRATION_MAP.md

Mapa de migración de `cumplidos_cliente` (AngularJS 1.7 → Angular 20).
El repositorio original **no debe modificarse**; este archivo es solo referencia.

---

## 1. Inventario de módulos, controladores, servicios y directivas

### Módulo raíz

| Archivo | Nombre Angular | Responsabilidad |
|---------|---------------|-----------------|
| `app/scripts/app.js` | `contractualClienteApp` | Módulo principal: declara todas las dependencias, configura `$routeProvider`, `$httpProvider`, `$mdDateLocaleProvider` y el locale `es` de `moment`. |

### Controladores

| Archivo | Controlador | Rol que lo usa | Responsabilidad |
|---------|------------|----------------|-----------------|
| `controllers/main.js` | `MainCtrl` | Todos | Página de inicio / landing. |
| `controllers/about.js` | `AboutCtrl` | Todos | Página informativa. |
| `controllers/notificaciones.js` | `NotificacionesCtrl` | Todos | Lista de notificaciones internas (cola SQS). |
| `controllers/header.js` | *(header)* | Todos | Barra superior, logo, botón logout. |
| `controllers/footer.js` | *(footer)* | Todos | Pie de página estático. |
| `controllers/menu-lateral.js` | *(menu-lateral)* | Todos | Sidebar con menú de navegación (usa la directiva `opciones`). |
| `controllers/menu-aplicaciones.js` | *(menu-aplicaciones)* | Todos | Menú de aplicaciones del portal OAS. |
| `controllers/manualesSweetModal.js` | *(manualesSweetModal)* | Todos | Abre modal con manuales de usuario vía SweetAlert. |
| `controllers/seguimientoycontrol/tecnico/carga_documentos_contratista.js` | `cargaDocumentosContratistaCtrl` | CONTRATISTA | Listado de contratos del contratista, creación de solicitud de pago mensual (`pago_mensual`), carga de documentos PDF al gestor documental y envío a revisión del supervisor. |
| `controllers/seguimientoycontrol/tecnico/aprobacion_supervisor.js` | `AprobacionSupervisorCtrl` | SUPERVISOR | Lista de cumplidos pendientes bajo su supervisión; da visto bueno (→ estado `AS`) o rechaza (→ `RS`); genera certificado PDF con `pdfMake`. |
| `controllers/seguimientoycontrol/tecnico/aprobacion_ordenador.js` | `AprobacionOrdenadorCtrl` | ORDENADOR_DEL_GASTO | Lista de cumplidos con estado `AS`; aprueba individualmente (→ `AP`) o en masa, o rechaza (→ `RO`); paginación externa con `gridApiService`. |
| `controllers/seguimientoycontrol/tecnico/informe_gestion_y_certificado_cumplimiento.js` | `InformeGyCertificadoCCtrl` | CONTRATISTA | Formulario de informe de gestión y generación del PDF de certificado de cumplimiento (usa `$routeParams.pago_mensual_id`). |
| `controllers/seguimientoycontrol/tecnico/reversion_aprobados.js` | `ReversionAprobadosCtrl` | ORDENADOR_DEL_GASTO | Lista de cumplidos aprobados recientes; permite revertir la aprobación (→ `RO`). |
| `controllers/seguimientoycontrol/tecnico/historico_cumplidos.js` | `HistoricoCumplidosCtrl` | ORDENADOR_DEL_GASTO, SUPERVISOR, CONTROL_INTERNO | Buscador de histórico con múltiples filtros (mes, año, estado, dependencia, etc.); descarga de documentos en ZIP; línea de tiempo de estados. |
| `controllers/parametrizacionfechas/parametrizacion_fechas.js` | `ParametrizacionFechasCtrl` | SUPERVISOR | CRUD de ventanas de carga (`fechas_carga_cumplidos`) por mes/año/dependencia. |
| `controllers/cumplidosaprobadosordenador/visualizacion_cumplidos.js` | `VisualizarCumplidosCtrl` | Todos (lectura) | Búsqueda y visualización de cumplidos en estado `AP` (aprobado por ordenador). |

### Servicios (cada uno es su propio módulo Angular)

| Archivo | Módulo | Factory exportada | Responsabilidad |
|---------|--------|------------------|-----------------|
| `services/implicit_token.js` | `implicitToken` | `token_service` | OAuth2 implicit flow: captura tokens del hash de la URL, los guarda en `localStorage`, provee `getHeader()`, `getPayload()`, `getAppPayload()`, `login()`, `logout()`, timer de expiración. |
| `services/cumplidos_mid_service.js` | `cumplidosMidService` | `cumplidosMidRequest` | Wrapper HTTP hacia `cumplidos_mid/v2`. Endpoints principales del negocio. |
| `services/cumplidos_crud_service.js` | `cumplidosCrudService` | `cumplidosCrudRequest` | Wrapper HTTP hacia `cumplidos_crud/v1`. Entidades CRUD directas (`pago_mensual`, `estado_pago_mensual`, `soporte_pago_mensual`, `fechas_carga_cumplidos`, `item_informe_tipo_contrato`). |
| `services/gestor_documental_mid_service.js` | `gestorDocumentalMidService` | `gestorDocumentalMidRequest` | Upload/delete de archivos PDF base64 al gestor documental (Nuxeo). |
| `services/documento_crud_service.js` | `documentoService` | `documentoRequest` | CRUD de metadatos de documentos en `documento_crud/v2`. |
| `services/administrativa_mid_service.js` | `adminMidService` | `adminMidRequest` | Wrapper hacia `administrativa_mid_api/v1`. |
| `services/administrativa_service.js` | `administrativaService` | `administrativaRequest` | Wrapper hacia `administrativa_crud_api/v1`. |
| `services/administrstiva_jbpm_v2_service.js` | `adminJbpmV2Service` | `adminJbpmV2Request` | Wrapper hacia `administrativa_jbpm/v2`; usado para obtener dependencias SIC del ordenador. |
| `services/contrato_service.js` | `contratoService` | `contratoRequest` | Wrapper hacia `administrativa_jbpm/v1`; retorna detalle de contratos (supervisor, ordenador) y dependencias del supervisor. |
| `services/amazon_administrativa.js` | `amazonAdministrativaService` | `amazonAdministrativaRequest` | Wrapper hacia `administrativa_amazon_api/v1`; obtiene información de proveedores/personas por documento. |
| `services/configuracion_service.js` | `configuracionService` | *(no encontrado en uso)* | Wrapper hacia `configuracion_crud_api/v1`. |
| `services/core_service.js` | `coreService` | `coreRequest` | Wrapper hacia `core_api/v1`. |
| `services/financiera_jbpm_service.js` | `financieraJBPMService` | *(no encontrado en uso)* | Wrapper hacia `financiera_jbpm/v1`. |
| `services/autenticacion_mid_service.js` | `autenticacionMidService` | `autenticacionMidRequest` | Wrapper hacia `autenticacion_mid/v1`; usado por `token_service` para obtener rol/documento cuando el JWT no los incluye. |
| `services/titan_mid_service.js` | `titanMidService` | `titanMidRequest` | Wrapper hacia `titan_api_mid/v2`. |
| `services/notificacion.js` | `notificacionService` | `notificacionRequest` | Notificaciones vía AWS SNS (email) y SQS (colas `ColaSupervisor`, `ColaOrdenador`). |
| `services/funcionalidades_generales.js` | `funcionalidadesGeneralesService` | `funcGen` | Funciones compartidas entre controladores: `obtener_doc(pago_mensual_id)`, `getDocumento(base64)` (abre PDF en ventana), `getZip(fileJson)` (descarga ZIP). |
| `services/utilidades.js` | `utilsService` | `utils` | Utilidades transversales: conversión número→letras (COP), formateo de moneda, manejo de fechas, lista de meses, `getBase64(file)`, `base64ToArrayBuffer(b64)`. |
| `services/grid/gridapi_service.js` | `gridApiService` | `gridApiService` | Abstracción de paginación y filtrado externos para `ui-grid`. |
| `services/role_check_service.js` | *(en main module)* | `RoleCheckService` | Guard de ruta: verifica roles en el JWT antes de activar la ruta `historico_pagos`. |
| `services/theme.js` | `themeService` | `behaviorTheme` | Control del sidebar (abrir/cerrar). |
| `services/utils/colombia_holidays_service.js` | `colombiaHolidaysService` | — | Detecta festivos colombianos para bloquear fechas. |

### Directivas

| Archivo | Selectora | Responsabilidad |
|---------|-----------|-----------------|
| `directives/opciones-component/opciones-directive.js` | `<opciones>` | Renderiza un nivel del menú lateral de forma recursiva; maneja apertura/cierre de submenús y redireccionamiento (interno via `$location.path`, externo via `$window.open`). |

### Decoradores / Configuración global

| Archivo | Qué hace |
|---------|---------|
| `scripts/decorators/text_translate.js` | Configura `$translateProvider` con tablas de traducción ES/EN como objetos JS literales. La app usa ES por defecto. |
| `scripts/environment/environment.js` | Define la constante `CONF` con todas las URLs de backend y la configuración OAuth2. Se sobreescribe en CI con `environment_test.js` o `environment_prod.js`. |

---

## 2. Mapa de rutas (ngRoute)

| Ruta Angular JS | Vista HTML | Controlador | Roles requeridos | Notas |
|-----------------|------------|-------------|-----------------|-------|
| `/` | `views/main.html` | `MainCtrl` | — | Redirige aquí en caso de `otherwise` |
| `/about` | `views/about.html` | `AboutCtrl` | — | |
| `/notificaciones` | `views/notificaciones.html` | `NotificacionesCtrl` | — | |
| `/seguimientoycontrol/tecnico/carga_documentos_contratista` | `views/seguimientoycontrol/tecnico/carga_documentos_contratista.html` | `cargaDocumentosContratistaCtrl` | CONTRATISTA (implícito por contenido) | Flujo principal del contratista |
| `/seguimientoycontrol/tecnico/aprobacion_supervisor` | `views/seguimientoycontrol/tecnico/aprobacion_supervisor.html` | `AprobacionSupervisorCtrl` | SUPERVISOR (implícito) | |
| `/seguimientoycontrol/tecnico/aprobacion_ordenador` | `views/seguimientoycontrol/tecnico/aprobacion_ordenador.html` | `AprobacionOrdenadorCtrl` | ORDENADOR_DEL_GASTO (implícito) | Paginación externa |
| `/seguimientoycontrol/tecnico/InformeG_y_CertificadoC/:pago_mensual_id` | `views/seguimientoycontrol/tecnico/informe_gestion_y_certificado_cumplimiento.html` | `InformeGyCertificadoCCtrl` | CONTRATISTA (implícito) | Única ruta con parámetro |
| `/cumplidos_aprobados_por_ordenador` | `views/cumplidosaprobadosordenador/visualizacion_cumplidos.html` | `VisualizarCumplidosCtrl` | — | Solo lectura |
| `/seguimientoycontrol/supervisor/parametrizacion_fechas` | `views/parametrizacionfechas/parametrizacion_fechas.html` | `ParametrizacionFechasCtrl` | SUPERVISOR (implícito) | CRUD de fechas de carga |
| `/seguimientoycontrol/tecnico/reversion_cumplidos_aprobados` | `views/seguimientoycontrol/tecnico/reversion_aprobados.html` | `ReversionAprobadosCtrl` | ORDENADOR_DEL_GASTO (implícito) | |
| `/seguimientoycontrol/tecnico/historico_pagos` | `views/seguimientoycontrol/tecnico/historico_cumplidos.html` | `HistoricoCumplidosCtrl` | ORDENADOR_DEL_GASTO, SUPERVISOR, CONTROL_INTERNO | **Única ruta con `resolve` guard explícito** |

> **Nota sobre guards**: Solo `historico_pagos` usa `resolve: { checkRole }`. Las demás rutas protegen el acceso mediante la lógica interna del controlador (si el usuario no tiene el rol correcto, no ve datos o es redirigido por `swal`). En la migración **todas las rutas** deben tener guards declarativos.

---

## 3. Dependencias: Bower → equivalente Angular moderno

### Infraestructura Angular

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `angular` | 1.7.9 | `@angular/core` 20.x |
| `angular-route` (`ngRoute`) | 1.7.9 | `@angular/router` |
| `angular-animate` | 1.7.9 | Integrado en `@angular/animations` |
| `angular-cookies` | 1.7.9 | `ngx-cookie-service` o `document.cookie` nativo |
| `angular-resource` | 1.7.9 | `HttpClient` de `@angular/common/http` |
| `angular-messages` | 1.7.9 | Validación reactiva de formularios (`ReactiveFormsModule`) |
| `ngstorage` | 0.3.x | `localStorage`/`sessionStorage` nativos; o `ngx-webstorage` |
| `angular-websocket` | latest | `WebSocket` nativo; o RxJS `webSocket()` |

### UI y diseño

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `bootstrap` | 3.2 | Bootstrap 5 + `ng-bootstrap` 17, o Angular Material 3 |
| `angular-material` | 1.1 | `@angular/material` 20.x (API totalmente distinta) |
| `font-awesome` | 4.7 | Font Awesome 6 Free o `@fortawesome/angular-fontawesome` |
| `font-awesome-animation` | 0.1 | CSS de animaciones propio; o clases de Tailwind / animate.css |
| `bootstrap-select` | 1.12 | `<mat-select>` / `ng-select` |
| `select2` | 3.4 | `ng-select` (`@ng-select/ng-select`) |

### Tablas de datos

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `angular-ui-grid` | 4.6 | **AG Grid Community** (`ag-grid-angular`) o `@angular/material` MatTable + CDK virtual scroll. Es el reemplazo más complejo; ui-grid ya no tiene mantenimiento activo. |

### Formularios y archivos

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `angular-input-masks` | latest | `ngx-mask` |
| `angular-file-model` | 0.3 | Directiva propia (`@HostListener('change')` en `<input type="file">`) |
| `angular-bootstrap-fileinput` | 0.1 | Componente propio; `ngx-dropzone` para drag-and-drop |

### Fechas

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `angular-moment` | latest | `date-fns` o `Day.js`; `@angular/material` datepicker nativo |
| `colombia-holidays` | 0.0.6 | Mantener la lógica del service; la librería es puro JS, se puede wrappear en un servicio Angular |

### i18n

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `angular-translate` (`pascalprecht.translate`) | latest | `@ngx-translate/core` + `@ngx-translate/http-loader`, o el pipe `$localize` de Angular i18n |

### Modales y alertas

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `sweetalert2` | 6.4.4 | **SweetAlert2 v11** (compatible, API muy similar) o `@angular/material` `MatDialog` |

### Documentos PDF

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `pdfmakeoas` (fork interno) | 0.0.2 | `pdfmake` npm oficial (verificar compatibilidad con el fork) |

### Gráficas

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `angular-nvd3` / `nvd3` | 1.0.9 | `ngx-charts` (`@swimlane/ngx-charts`) |
| `chart.js` | 2.6 | `Chart.js 4` + `ng2-charts` |
| `vis` | 4.20 | `vis-network` / `vis-timeline` npm (tienen bindings para Angular) |

### Auth

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `AngularJS-OAuth2` (`afOAuth2`) | 1.2.1 | `angular-oauth2-oidc` (`angular-oauth2-oidc`) con flujo implicit o PKCE |
| `angular-md5` | 0.1.10 | `crypto.subtle.digest` nativo (Web Crypto API) |

### Árbol / knob / Excel

| Bower | Versión | Equivalente Angular 20 |
|-------|---------|------------------------|
| `angular-tree-control` | 0.2 | `@angular/material` MatTree, o `ngx-treeview` |
| `ng-knob` | 0.1.3 | Posiblemente sin uso activo; verificar antes de migrar |
| `excel-builder-js` | 2.0.2 | `xlsx` (SheetJS), o `exceljs` |
| `nuxeo` | 3.5.0 | El SDK de Nuxeo para JS es framework-agnostic; wrappear en un servicio Angular |

### Build (npm devDependencies — se reemplaza en su totalidad)

| Actual | Reemplazo |
|--------|-----------|
| Grunt + Bower | Angular CLI (`ng build`, `ng serve`, `ng test`) |
| Karma + Jasmine | Jest + Angular Testing Library, o Karma + Jasmine vía Angular CLI |
| jshint + jscs | ESLint + Prettier + `@angular-eslint` |

---

## 4. Comunicación con el backend

### Patrón genérico de todos los servicios

Cada servicio es una factory con cuatro métodos idénticos:

```
get(recurso, queryString)   → GET  {BASE_URL}{recurso}?{queryString}
post(recurso, body)         → POST {BASE_URL}{recurso}
put(recurso, id, body)      → PUT  {BASE_URL}{recurso}/{id}
delete(recurso, id)         → DELETE {BASE_URL}{recurso}/{id}
```

Todos inyectan `Authorization: Bearer <token>` en cada request via `token_service.getHeader()`.
Los query strings se construyen con `$.param({query: "Campo:valor", limit: 0, ...})` (jQuery).

### URLs base (CONF.GENERAL)

| Constante | URL producción |
|-----------|---------------|
| `CUMPLIDOS_MID_SERVICE` | `.../apioas/cumplidos_mid/v2/` |
| `CUMPLIDOS_CRUD_SERVICE` | `.../apioas/cumplidos_crud/v1/` |
| `GESTION_DOCUMENTAL_SERVICE` | `.../apioas/gestor_documental_mid/v1` |
| `ADMINISTRATIVA_MID_SERVICE` | `.../apioas/administrativa_mid_api/v1/` |
| `ADMINISTRATIVA_SERVICE` | `.../apioas/administrativa_crud_api/v1/` |
| `ADMINISTRATIVA_JBPM_V2` | `.../apioas/administrativa_jbpm/v2/` |
| `CONTRATO_SERVICE` | `.../apioas/administrativa_jbpm/v1/` |
| `ADMINISTRATIVA_PRUEBAS_SERVICE` | `.../apioas/administrativa_amazon_api/v1/` |
| `DOCUMENTO_CRUD_SERVICE` | `.../apioas/documento_crud/v2/` |
| `CORE_SERVICE` | `.../apioas/core_api/v1/` |
| `CONFIGURACION_SERVICE` | `.../apioas/configuracion_crud_api/v1/` |
| `NOTIFICACION_MID_SERVICE` | `.../apioas/notificacion_mid/v1/` |
| `FINANCIERA_JBPM_SERVICE` | `.../apioas/financiera_jbpm/v1/` |
| `TITAN_MID_SERVICE` | `.../apioas/titan_api_mid/v2/` |
| `AUTENTICATION_MID_SERVICE` | `.../apioas/autenticacion_mid/v1/` |

El prefijo base es `https://autenticacion.portaloas.udistrital.edu.co`.

### Endpoints efectivamente consumidos

#### `cumplidosMidRequest` (los más críticos del negocio)

| Método | Path | Usado en |
|--------|------|----------|
| GET | `contratos_contratista/{doc}` | Listado de contratos del contratista |
| GET | `contratos_contratista/documentos_pago_mensual/{id}` | Ver documentos de un pago (`funcGen.obtener_doc`) |
| GET | `solicitudes_supervisor_contratistas/{doc}` | Cumplidos pendientes para supervisor |
| GET | `solicitudes_ordenador_contratistas/solicitudes/{doc}[?limit&offset]` | Pendientes para ordenador (paginado, sin filtro de dependencia) |
| GET | `solicitudes_ordenador_contratistas/solicitudes_dependencia/{doc}/{dep}[?limit&offset]` | Pendientes filtrados por dependencia |
| GET | `solicitudes_ordenador_contratistas/informacion_ordenador/{contrato}/{vigencia}` | Datos del ordenador para un contrato; usado también por el supervisor al aprobar/rechazar |
| GET | `solicitudes_ordenador_contratistas/cumplidos_revertibles/{doc}` | Aprobados recientes que se pueden revertir |
| GET | `solicitudes_ordenador_contratistas/certificaciones?fechaInicio=&dependencia=&mes=&anio=` | Data para certificado PDF (generado por el supervisor) |
| GET | `informacion_informe/{pago_mensual_id}` | (1) Info completa + novedades de un pago — supervisor/ordenador al ver detalle; (2) en `cargaDocumentosContratistaCtrl.enviar_solicitud()` para verificar novedad `NP_SUS` antes de permitir un segundo pago del mismo mes |
| GET | `informe/{pago_mensual_id}` | Obtiene el informe guardado del contratista (`InformeGyCertificadoCCtrl`) |
| GET | `informe/ultimo_informe/{pago_mensual_id}` | Pre-rellena el informe con datos del mes anterior (`InformeGyCertificadoCCtrl`) |
| GET | `informacion_informe/preliquidacion/{pago_mensual_id}` | Datos financieros del contrato (CDP, RP); si devuelve >1 registro busca el pago correcto por NumeroCDP (`InformeGyCertificadoCCtrl`) |
| GET | `historicos/dependencias/{doc}` | Dependencias como supervisor/ordenador (`HistoricoCumplidosCtrl`) |
| GET | `historicos/dependencias_generales/` | Todas las dependencias (solo `CONTROL_INTERNO`) |
| GET | `historicos/cambio_estado_pago/{id}` | Línea de tiempo de estados de un pago |
| GET | `download_documents/{id}` | Descarga ZIP de documentos |
| POST | `solicitudes_pagos` | Búsqueda histórico (body con filtros: dependencias, vigencias, documentos, meses, anios, estados) |

> ⚠️ **Endpoint dudoso**: el `$scope.$watch` de `AprobacionOrdenadorCtrl` llama a
> `aprobacion_pago/solicitudes_ordenador_contratistas/{doc}` cuando `self.dependencia === undefined`
> (al limpiar el filtro). El init del mismo controlador usa
> `solicitudes_ordenador_contratistas/solicitudes/{doc}`. Son paths distintos — el primero puede
> ser un error de copy-paste o un endpoint retirado. **Confirmar con el backend antes de implementar
> la bandeja del ordenador** (ver § 6.10).

#### `cumplidosCrudRequest`

| Método | Path | Notas |
|--------|------|-------|
| GET | `pago_mensual?query=NumeroContrato:X,...` | Buscar solicitudes por contrato/mes/año/documento |
| GET | `pago_mensual?query=Id:{id}` | Obtener un pago por ID (`InformeGyCertificadoCCtrl`) |
| GET | `pago_mensual?query=EstadoPagoMensualId.Id:5,...` | Cumplidos aprobados (`VisualizarCumplidosCtrl`); ⚠️ ID 5 hardcodeado — asumir que el ID de AP es 5; considerar reemplazar por lookup de `CodigoAbreviacion:AP` |
| POST | `pago_mensual` | Crear nueva solicitud (estado CD); body incluye `CargoResponsable`, `EstadoPagoMensualId`, `NumeroCDP`, `VigenciaCDP` |
| PUT | `pago_mensual/{id}` | Cambiar estado + datos de auditoría (`CargoEjecutor`, `DocumentoEjecutor`, `DocumentoResponsableId`) |
| GET | `estado_pago_mensual?query=CodigoAbreviacion:{X}` | Lookup del ID del estado destino (previo a todo PUT) |
| GET | `estado_pago_mensual` (sin query) | Lista todos los estados para el filtro del histórico |
| GET/POST/PUT | `fechas_carga_cumplidos` | Parametrización de fechas por supervisor; query de búsqueda: `Dependencia:X,Mes.in:Y\|0,Anio.in:Z\|0` |
| GET | `item_informe_tipo_contrato?query=TipoContratoId:{id},Activo:true` | Ítems de informe por tipo de contrato. ⚠️ **Bug en el happy path**: `cargaDocumentosContratistaCtrl` hardcodea `TipoContratoId:6` en lugar de usar el tipo real del contrato; el bloque `catch` sí usa el tipo correcto. |
| GET | `item_informe_tipo_contrato?query=Activo:true,TipoContratoId:6,ItemInformeId.CodigoAbreviacion:IGYCC` | Lookup del ítem informe para registrar el PDF del informe como `soporte_pago_mensual` |
| POST | `soporte_pago_mensual` | Registra un soporte cargado; body: `{ PagoMensualId, Documento, ItemInformeTipoContratoId, Aprobado: false }` |
| POST | `tr_aprobacion_masiva_pagos` | Transacción de aprobación masiva; body: `{ Pagos: [...pagoMensual], CargoEjecutor, DocumentoEjecutor }` |
| POST | `informe` | Crea el informe de gestión del contratista |
| PUT | `informe/{id}` | Actualiza el informe de gestión |

#### `contratoRequest`

| Método | Path | Respuesta (forma diferente al resto) |
|--------|------|--------------------------------------|
| GET | `contrato/{numero}/{vigencia}` | `{ contrato: { supervisor: {...}, ordenador_gasto: {...} } }` |
| GET | `ordenador/{doc}` | `{ ordenador: {...} }` |
| GET | `dependencias_supervisor/{doc}` | `{ dependencias: { dependencia: [...] } }` |

#### `gestorDocumentalMidRequest`

| Método | Path | Body |
|--------|------|------|
| POST | `/document/upload` | `[{IdTipoDocumento: 19, nombre, file: base64, metadatos: {NombreArchivo, Tipo, Observaciones}, descripcion}]` |
| DELETE | `/document/{id}` | — |

#### `notificacionRequest`

| Método | Path | Propósito |
|--------|------|-----------|
| POST | `notificaciones/suscripcion` | Verificar si el contratista ya está suscrito a SNS |
| POST | `notificaciones/suscribir` | Suscribir email del contratista al topic SNS |
| POST | `notificaciones/enviar` | **Dos usos distintos sobre el mismo endpoint:** (1) `enviarCorreo()` → email real al contratista con asunto `[APROBADOS]`/`[RECHAZADOS]`; (2) `enviarNotificacion()` → mensaje a cola SQS con `DestinatarioId: ['ColaSupervisor']` o `['ColaOrdenador']` |
| GET | `colas/mensajes?nombre={cola}&numMax=1` | Leer notificaciones de `ColaSupervisor` o `ColaOrdenador` |
| POST | `colas/mensajes/` | Borrar mensajes de la cola (`NombreCola`, `Filtro.Remitente: [contratistaId]` o `["All"]`) |

> **Nota**: `ARM_AWS_NOTIFICACIONES` en `CONF.GENERAL` es el ARN del topic SNS. Colas SQS usadas:
> `ColaSupervisor` (escribe el contratista al enviar; borra el supervisor al aprobar/rechazar) y
> `ColaOrdenador` (escribe el supervisor al aprobar; borra el ordenador al procesar).

#### `documentoRequest` (`documento_crud/v2`)

| Método | Path | Usado en | Propósito |
|--------|------|----------|-----------|
| GET | `documento/{id}` | `AprobacionSupervisorCtrl` | Obtener metadatos actuales antes de PUT |
| PUT | `documento/{id}` | `AprobacionSupervisorCtrl`, `AprobacionOrdenadorCtrl` | Guardar observación/comentario en metadatos del documento |
| GET | `documento?query=Nombre:{nombre},Activo:true` | `AprobacionOrdenadorCtrl.busqueda_aprobar_documentos_nuxeo()` | Lookup de documentos al aprobar masivamente; ⚠️ el resultado se asigna a `self.documentos` pero luego no se usa para ninguna acción — posible código muerto |

#### `adminJbpmV2Request` (`administrativa_jbpm/v2`)

| Método | Path | Usado en | Propósito |
|--------|------|----------|-----------|
| GET | `dependencias_sic/{doc}` | `AprobacionOrdenadorCtrl` | Lista de dependencias para el filtro de la bandeja del ordenador |

#### `amazonAdministrativaRequest` (`administrativa_amazon_api/v1`)

| Método | Path | Usado en | Propósito |
|--------|------|----------|-----------|
| GET | `informacion_proveedor?query=NumDocumento:{doc}` | `cargaDocumentosContratistaCtrl`, `AprobacionSupervisorCtrl`, `ParametrizacionFechasCtrl` | Solo para obtener `NomProveedor` (nombre del contratista/supervisor); uso puramente presentacional |

> **Nota de migración**: si el Core ya incluye el nombre del usuario en `localStorage['user']`,
> este endpoint podría no ser necesario en `cumplidos_mf`.

### Formato de respuesta estándar

Casi todos los endpoints (CRUD y MID) devuelven:
```json
{ "Status": "200", "Data": [...], "Message": "..." }
```

**Caso especial cuando no hay resultados**: `Data` es `[{}]` (array con un objeto vacío), no `null`. Los controladores detectan esto con `Object.keys(response.data.Data[0]).length === 0`. Esta ambigüedad debe resolverse en la migración (preferiblemente el backend debería devolver `null` o `[]`).

**`contratoRequest`** devuelve una forma diferente (sin `Status`/`Data`), directamente el objeto de dominio.

**`amazonAdministrativaRequest`** devuelve `response.data` como array plano (no envuelto).

### Máquina de estados de `pago_mensual`

```
CD (Creado por contratista)
  → PRS (Pendiente Revisión Supervisor)      [contratista envía]
      → AS (Aprobado Supervisor)             [supervisor aprueba]
          → AP (Aprobado/Pagado)             [ordenador aprueba]
          → RO (Rechazado Ordenador)         [ordenador rechaza o revierte]
      → RS (Rechazado Supervisor)            [supervisor rechaza]
          → PRS                              [contratista reenvía]
```

Todas las transiciones usan el mismo patrón:
1. Lookup del estado destino por `CodigoAbreviacion` vía `cumplidosCrudRequest.get('estado_pago_mensual', ...)`
2. PUT `pago_mensual/{id}` con body `{ Pago: {..., EstadoPagoMensualId: {Id}}, CargoEjecutor: "...", DocumentoEjecutor: doc }`
3. Nota: `CargoEjecutor` y `CargoResponsable` están truncados a **69 caracteres** por restricción del backend.

### Quirks, bugs y notas de implementación confirmados en código fuente

Hallazgos relevantes para la migración, detectados leyendo los controladores legacy:

1. **`TipoContratoId` hardcodeado a `6`** (`carga_documentos_contratista.js`, happy path).
   El código consulta `item_informe_tipo_contrato?query=TipoContratoId:6` en lugar de usar el `TipoContratoId` real del contrato cargado. En la migración, este valor debe obtenerse dinámicamente desde el contrato.

2. **`EstadoPagoMensualId.Id:5` hardcodeado** (`visualizacion_cumplidos.js`, `VisualizarCumplidosCtrl`).
   El filtro de cumplidos aprobados usa `EstadoPagoMensualId.Id:5` directamente en lugar de buscar el estado por `CodigoAbreviacion:'AP'`. Si el Id del estado cambia en la BD, este controlador deja de funcionar.

3. **Endpoint dudoso en `$scope.$watch`** (`aprobacion_ordenador.js`).
   Dentro de un watch de `selectContratista`, el código llama a `cumplidosMidRequest.get('aprobacion_pago/solicitudes_ordenador_contratistas/{doc}')` usando el documento del contratista seleccionado. Esta ruta no aparece documentada en el middleware y puede ser código muerto o un endpoint incorrecto. Verificar contra el backend antes de migrar.

4. **`informacion_informe/{id}` con doble propósito** (`aprobacion_supervisor.js`, `aprobacion_ordenador.js`).
   El mismo endpoint se usa para: (a) cargar el detalle del informe de gestión en la bandeja, y (b) verificar si existe una novedad de suspensión activa (los controladores revisan `response.data.Data[0].Novedad`). Documentar este contrato de respuesta en el nuevo servicio.

5. **`busqueda_aprobar_documentos_nuxeo()` posiblemente código muerto** (`aprobacion_ordenador.js`).
   La función existe pero no se invoca en el flujo principal visible del controlador. Puede ser un flujo alternativo no activo o código residual. No migrar sin confirmar si se usa.

6. **`contratoRequest` sin caché** (`aprobacion_supervisor.js`, `aprobacion_ordenador.js`).
   `contratoRequest.get('contrato', {params: {query: '...'}})` se llama en cada transición de estado para obtener datos del contrato. No hay ninguna capa de caché. En la migración, considerar cachear la respuesta durante el ciclo de vida del componente.

7. **Supervisor usa endpoint del ordenador** (`aprobacion_supervisor.js`).
   El supervisor llama a `cumplidosMidRequest.get('informacion_ordenador/{id}')` para obtener el `DocumentoResponsableId` del ordenador del gasto. Esto crea un acoplamiento no obvio: el supervisor depende de que el endpoint del ordenador esté disponible. Documentarlo explícitamente en la capa de servicios nueva.

---

## 5. Patrones recurrentes a abstraer en el proyecto nuevo

### 5.1 Capa de servicios HTTP

**Problema actual**: 15+ servicios distintos son copias idénticas del mismo wrapper `{get, post, put, delete}` con una URL base diferente. Cada cambio de auth o de manejo de errores debe hacerse en todos.

**Propuesta**: Un único `ApiService` genérico con `HttpClient` que reciba la base URL como parámetro o como token de inyección. Un `HttpInterceptor` centralizado agrega el `Authorization: Bearer` y maneja errores globalmente.

### 5.2 Tablas de datos (ui-grid → AG Grid o MatTable)

**Problema actual**: Cada controlador define un `gridOptions` con `columnDefs`, `cellTemplate` como strings HTML, acción via `grid.appScope.controllerAlias.metodo()`, y paginación externa manual.

**Propuesta**: Componente `<app-data-table [columns]="..." [data]="..." (action)="...">` reutilizable. Las acciones deben pasar como outputs tipados, no como strings de template. La paginación debe usar el sistema de la librería elegida.

### 5.3 Lista de meses

**Problema actual**: El array `[{Id: 1, Nombre: 'Enero'}, ...]` está definido en **5 controladores** y en `utilidades.js`.

**Propuesta**: Constante o método de un servicio compartido (ya existe en `utils.getMeses()`, solo hay que usarlo consistentemente).

### 5.4 Diálogos de confirmación / notificación

**Problema actual**: Todo feedback usa `swal(...)` llamado directamente desde los controladores (acoplamiento fuerte con SweetAlert2 v6).

**Propuesta**: Un servicio `DialogService` que envuelva la librería elegida (SweetAlert2 v11 o MatDialog). Los controladores solo llaman `this.dialog.confirm('...')` o `this.dialog.success('...')`.

### 5.5 Flujo de aprobación / cambio de estado

**Problema actual**: El patrón "obtener estado por abreviación → construir body de auditoría → PUT pago_mensual" aparece en **6 controladores** con código duplicado.

**Propuesta**: Un `PagoMensualService.cambiarEstado(id, codigoEstado, ejecutor, payload)` que encapsule el lookup del estado y el PUT.

### 5.6 Carga de documentos PDF

**Problema actual**: El flujo `getBase64 → POST gestor_documental → POST soporte_pago_mensual` está implementado en `carga_documentos_contratista.js` y parcialmente en `funcionalidades_generales.js`.

**Propuesta**: Un `DocumentoService.subirSoporte(pagoMensualId, itemId, file, observaciones)` que encapsule todo el flujo en una cadena de Observables.

### 5.7 Autenticación y sesión

**Problema actual**: `implicit_token.js` es un servicio "God object" que: parsea el hash de la URL en tiempo de carga (código fuera del módulo Angular), gestiona el timer de expiración con `$interval`, llama a `autenticacion_mid` si el JWT no tiene `role`, y guarda todo en `localStorage` manualmente.

~~**Propuesta (OBSOLETA)**: Usar `angular-oauth2-oidc` con flujo PKCE (implicit está deprecated en OAuth 2.1). La información extra (role, documento) debería venir en los claims del JWT desde el IdP, o ser cargada una sola vez al inicio via `APP_INITIALIZER`.~~

**Propuesta actualizada**: `cumplidos_mf` **no implementa ningún flujo OAuth**. El Core
(`ImplicitAutenticationService`) gestiona el ciclo completo: parseo del hash de
redirección, llamada a `AUTENTICACION_MID` para enriquecer el token con `role` y
`documento`, y persistencia en `localStorage`. `cumplidos_mf` solo consume lo que el
Core ya dejó escrito, a través de helpers tipo `auth.util.ts`:

```ts
getToken()         → localStorage.getItem('access_token')
getRolesUsuario()  → JSON.parse(atob(localStorage.getItem('user'))).userService.role
getDocumento()     → JSON.parse(atob(localStorage.getItem('user'))).userService.documento
```

Ver mecanismo completo en `INTEGRACION.md` § 2.

### 5.8 Acceso basado en roles (route guards)

**Problema actual**: Solo una ruta usa `resolve` guard; las demás simplemente muestran datos vacíos o redirigen con `$window.location.href` si el usuario no tiene el rol correcto.

**Propuesta**: `AuthGuard` Angular con `canActivate` en **todas las rutas protegidas**,
leyendo token y roles desde `localStorage` vía los helpers de `auth.util.ts` (patrón
observado en `seguimiento-comision` y `solicitud-comision`):

```ts
// AuthGuard: verifica que 'id_token' exista en localStorage y no haya expirado
// RoleGuard: llama getRolesUsuario() y compara con route.data['roles']
```

**Advertencia**: los guards de `seguimiento-comision` y `solicitud-comision` tienen
`AuthGuard.canActivate() { return true; }` y `RoleGuard` con `currentRole = 'DOCENTE'`
hardcodeado, ambos marcados con `// TODO`. **No son plantilla lista para copiar.**
`cumplidos_mf` debe implementar los guards completos desde el inicio; ver roles
requeridos en la sección 2 de este documento y el análisis en `INTEGRACION.md` § 2.

### 5.9 Generación de PDF con logo institucional

**Problema actual**: El logo de la Universidad se carga desde `scripts/models/imagen_ud.json`
(objeto JSON con la imagen en base64) con `$http.get()` directamente desde los controladores
que generan PDFs. Solo hay **dos trámites con generación de PDF activa** en el legacy
(ver § 6.5): el informe del contratista y el certificado del supervisor. El botón
"GEN_PDF" del ordenador está comentado en HTML y sin función en el controller —
no tiene comportamiento que replicar.

**Propuesta**: Un `PdfService` que cargue el logo una sola vez (como asset Angular,
no con `$http`), exponiendo métodos `generarInformeGestion(data)` y
`generarCertificadoCumplimiento(data)` reutilizables.

**⚠️ Condición pendiente (§ 6.5)**: usar `pdfmake` npm oficial en lugar de `pdfmakeoas`
(fork interno sin npm). Antes de implementar `PdfService`, validar que `pdfmake` oficial
reproduce el layout de los PDFs actuales (fuentes, imágenes base64, tablas). Si hay
diferencias de rendering, documentarlas como cambio de diseño aceptado.

### 5.10 Manipulación directa del DOM y jQuery

**Problema actual**: Los controladores usan `$('.modal').modal('show')`, `$('.selectpicker').selectpicker('refresh')`, `$(document).ready(...)`, `$.param()` y `$('#input-id').fileinput('clear')`. Esto es incompatible con la detección de cambios de Angular y la estrategia `OnPush`.

**Propuesta**:
- Modales: `MatDialog` o `@ViewChild` con `ElementRef`
- Serialización de query: `new HttpParams()` de `@angular/common/http`
- File input: componente de Angular, sin `fileinput` plugin
- `selectpicker`: `<mat-select>` o `ng-select`

---

## 6. Puntos ambiguos / decisiones de arquitectura pendientes

Las siguientes decisiones necesitan confirmación antes de empezar a generar código.

**6.1 Flujo OAuth2: ¿Implicit o PKCE?** ✅ RESUELTO
El código actual usa el flujo `implicit` (`response_type=id_token token`), que en OAuth 2.1 está deprecated. ¿El IdP (WSO2) del portal OAS soporta PKCE (`response_type=code` con `code_challenge`)? Si no, ¿se actualizará? La respuesta determina toda la implementación de auth.

> **Resolución**: `cumplidos_mf` no implementa OAuth — lo maneja el Core con implicit flow.
> La pregunta es moot desde la perspectiva del MF hijo. Ver `INTEGRACION.md` § 2 y § 3.

**6.2 Claims del JWT: ¿Se añadirán `role` y `documento` al token?** ✅ RESUELTO
`token_service` tiene una rama de contingencia que llama a `autenticacion_mid/token/userRol` cuando el JWT no incluye `role` o `documento`, y los guarda en `localStorage` (`access_code`, `access_role`) como base64 separado. ¿En el sistema nuevo estos claims vendrán siempre en el JWT, o hay que mantener esa rama de contingencia?

> **Resolución**: La rama de contingencia ya existe y está implementada en el Core
> (`ImplicitAutenticationService.updateAuth()`). `cumplidos_mf` consume el resultado
> normalizado desde `localStorage['user']` sin importar cuál rama la pobló. Ver
> `INTEGRACION.md` § 2.

**6.3 Librería de tablas: ¿AG Grid o Angular Material MatTable?** ✅ RESUELTO
`ui-grid 4.6` es el componente más crítico y sin reemplazo directo. AG Grid Community tiene la API más cercana (server-side pagination, column defs, cell renderers). MatTable es más simple pero requiere más código para replicar filtrado/ordenamiento externo. ¿Cuál se prefiere?

> **Resolución**: Angular Material (MatTable) + Tailwind CSS, confirmado como estándar
> de la oficina en `seguimiento-comision` y `solicitud-comision`. La paginación externa
> y la configuración de columnas/acciones por rol se resuelven con `DynamicTableComponent<T>`
> (`ColumnDef[]` + `TableAction[]`) y un archivo `*.table-config.ts` separado por
> componente. Ver `DIAGNOSTICO_ARQUITECTURA.md` § 2.

**6.4 Libro de estilos: ¿Bootstrap 5 o Angular Material 3?** ✅ RESUELTO
El proyecto actual mezcla Bootstrap 3, Angular Material 1 y Font Awesome 4. ¿La app nueva debe seguir el Design System del portal OAS (que parece basarse en Bootstrap), o migrar completamente a Angular Material?

> **Resolución**: **Angular Material MDC v3 + Tailwind CSS**, confirmado como estándar de
> la oficina por lectura directa de los MFs hermanos (`seguimiento-comision`,
> `solicitud-comision`). No se usa Bootstrap. Chips de estado con `<span class="sga-chip">`,
> overrides globales solo en `_*-global.scss`, sin `::ng-deep`.
> Ver `DIAGNOSTICO_ARQUITECTURA.md` § 2 (convenciones heredadas).

**6.5 `pdfmakeoas` vs `pdfmake` oficial** — ⚠️ RESUELTO CON CONDICIÓN PENDIENTE
La dependencia Bower es `pdfmakeoas 0.0.2`, un fork interno. ¿Cuáles son las diferencias con el `pdfmake` oficial? Si el fork no tiene mantenimiento, ¿se puede migrar al paquete npm estándar `pdfmake`?

> **Dirección confirmada**: usar `pdfmake` npm oficial. **Condición pendiente de validación**:
> antes de implementar `PdfService`, confirmar que `pdfmake` oficial reproduce el layout
> exacto de los PDFs actuales (fuentes, imágenes base64, tablas anidadas). Si hay diferencias
> de rendering, documentarlas como cambio de diseño aceptado.
>
> **Trámites con generación de PDF activa en el legacy** (solo dos):
>
> 1. **CONTRATISTA — `InformeGyCertificadoCCtrl`** (`gestion-contratista/informe`):
>    `pdfMake.createPdf(docDefinition).getDataUrl(cb)` → previsualización en iframe →
>    `POST gestor_documental_mid/document/upload`. El único PDF que se persiste en Nuxeo.
>
> 2. **SUPERVISOR — `AprobacionSupervisorCtrl`** (`gestion-supervisor/bandeja`):
>    `pdfMake.createPdf(docDefinition).download(...)` → descarga directa al navegador.
>    Genera el "Certificado de cumplimiento" con datos de
>    `GET solicitudes_ordenador_contratistas/certificaciones?...`
>    (a pesar del nombre del endpoint, el generador es el SUPERVISOR, no el ORDENADOR).
>
> **Trámite mencionado pero inactivo — ORDENADOR**: la vista `aprobacion_ordenador.html`
> tiene un botón `GEN_PDF` que llama `aprobacionOrdenador.generarPDF()`, pero ese bloque
> HTML está completamente **comentado** (`<!-- ... -->`) y el controller **no define
> `self.generarPDF`** en absoluto. El logo de la UD (`imagen_ud.json`) sí se carga en el
> init pero no se usa. La generación de PDF del ordenador está incompleta en el legacy y
> **no tiene comportamiento que replicar**. La condición pendiente aplica solo a los dos
> trámites activos. Ver § 5.9 de este documento (PdfService).

**6.6 i18n: ¿mantener ES+EN o solo ES?** ✅ RESUELTO
`text_translate.js` define tablas en español e inglés, pero la app siempre arranca en español y no parece haber opción de cambio de idioma en la UI. ¿Vale la pena mantener los strings en inglés, o se simplifica a solo español?

> **Resolución**: ES+EN confirmado — el soporte bilingüe se mantiene. La pregunta original
> tenía dos matices y ambos quedan cerrados:
>
> 1. **¿ES o ES+EN?** → ES+EN. El sistema nuevo es bilingüe. Los archivos de traducción
>    serán `src/assets/i18n/es.json` y `src/assets/i18n/en.json`.
>
> 2. **¿Hay opción de cambio de idioma?** → Sí, pero la gestiona el **Core**, no
>    `cumplidos_mf`. El Core emite el idioma activo vía cookie `lang` + `CustomEvent('lang')`.
>    El MF suscribe al evento en `AppComponent` y llama
>    `translateService.use(lang)`. No hay toggle de idioma propio en el MF.
>
> Sistema: `@ngx-translate/core@15` (ya confirmado como estándar de oficina en § 6.3
> y en las convenciones de `DIAGNOSTICO_ARQUITECTURA.md` § 2).

**6.7 Servicios registrados pero sin uso visible: ¿activos o dead code?** ✅ RESUELTO
`configuracionService`, `financieraJBPMService`, `titanMidService`, `ngWebSocket` y `ng-knob` están declarados en el módulo pero no aparecen en ningún controlador analizado. ¿Están usados en las vistas HTML (ej. llamados desde el header o footer) o son herencia del generator scaffold? Confirmar antes de descartar.

> **Resolución**: `cumplidos_mf` es un proyecto nuevo que no hereda el módulo AngularJS;
> estos servicios no se migran. La pregunta no aplica al nuevo proyecto. Ver
> `INTEGRACION.md` § 1 (el MF se construye siguiendo el patrón de `seguimiento-comision`,
> no trasladando el scaffold existente).

**6.8 `nuxeo` SDK: ¿el frontend lo usa directamente o solo a través del gestor documental?** ✅ RESUELTO
`nuxeo ^3.5.0` está en `bower.json` pero todas las operaciones de documentos van a través de `gestor_documental_mid`. ¿El frontend llama directamente a Nuxeo en algún flujo no cubierto por los controladores analizados?

> **Resolución**: no se llama directamente a Nuxeo — se mantiene el enfoque ya planteado
> en `cumplidos_mf`: toda gestión documental va a través de `gestor_documental_mid` vía
> `gestor-documental.service.ts`. No se incluye el SDK de Nuxeo en el nuevo proyecto.
>
> Nota de interpretación: la instrucción "seguir manejándolo como está actualmente en
> el proyecto" se aplica a lo planteado en la arquitectura de `cumplidos_mf` (no al legacy
> donde el SDK estaba en bower.json sin uso). La pregunta 6.8 es sobre la nueva
> arquitectura; "como está" = `gestor-documental.service.ts` sin SDK directo, que es
> también el único comportamiento observable en el legacy (el SDK nunca se usó).

**6.9 Restricción de 69 caracteres en `CargoResponsable`/`CargoEjecutor`** ✅ RESUELTO
En 5 controladores aparece `.substring(0, 69)`. ¿Es una limitación del schema de la base de datos en el backend o del endpoint? ¿El backend ya valida esto, o la validación debe permanecer en el frontend?

> **Resolución**: la restricción se mantiene tal cual. `PagoMensualService.cambiarEstado()`
> en el nuevo proyecto aplicará `.substring(0, 69)` a `CargoEjecutor` y `CargoResponsable`
> antes de cada PUT a `pago_mensual`, independientemente de si el backend valida o no.
> Mantener la validación en la capa de servicio es la opción más segura (previene 500s
> silenciosos si el backend no la tiene).

**6.10 Paginación en `aprobacion_ordenador`: lógica `$scope.$watch` + `validador`** — PENDIENTE DE VALIDACIÓN (no rediseñar)
El controlador del ordenador tiene una lógica compleja: un flag `self.validador` y un `$scope.$watch` que decide cuál de dos endpoints de paginación llamar según si hay dependencia seleccionada. El comportamiento exacto en el edge case de limpiar el filtro no es claro. ¿Se puede simplificar a "siempre filtrar, con dependencia vacía = sin filtro"?

> **Resolución parcial**: no se rediseña el comportamiento — `gestion-ordenador/bandeja`
> replica el comportamiento del legacy. La lógica de selección de endpoint es:
> - Sin dependencia seleccionada → `GET solicitudes_ordenador_contratistas/solicitudes/{doc}`
> - Con dependencia → `GET solicitudes_ordenador_contratistas/solicitudes_dependencia/{doc}/{dep}`
>
> **Pendiente de validación**: en el legacy, la rama `dependencia === undefined` del
> `$scope.$watch` llama a una URL diferente: `aprobacion_pago/solicitudes_ordenador_contratistas/{doc}`
> (distinta del endpoint que usa el init). No está claro si ese endpoint existe o es un
> error de copy-paste. Antes de implementar la bandeja del ordenador, confirmar con el
> backend si `aprobacion_pago/solicitudes_ordenador_contratistas/{doc}` es un endpoint
> válido y activo, o si debe usarse el mismo que el init.

**6.11 Detección de "sin resultados" en CRUD: `[{}]` vs `null`** ✅ RESUELTO
El backend devuelve `Data: [{}]` cuando no hay resultados (un array con un objeto vacío). Varios controladores hacen `Object.keys(...Data[0]).length === 0` para detectarlo. ¿El backend puede corregirse para devolver `null` o `[]`? Si no, hay que mantener este workaround en los interceptores o servicios del nuevo proyecto.

> **Resolución**: el workaround se mantiene. El interceptor HTTP de `cumplidos_mf`
> normalizará `Data: [{}]` → `[]` antes de que la respuesta llegue a los servicios o
> componentes. Ningún componente ni servicio necesitará hacer
> `Object.keys(Data[0]).length === 0` — recibirán siempre `[]` cuando no haya resultados.

**6.12 Notificaciones AWS SNS/SQS: ¿siguen en el alcance?** ✅ RESUELTO
El servicio `notificacionRequest` integra con AWS SNS (email a contratistas) y SQS (colas `ColaSupervisor`, `ColaOrdenador`). ¿Este sistema de notificaciones se mantiene igual en la versión nueva, o hay un sistema diferente planeado?

> **Resolución**: el sistema SNS/SQS se mantiene igual. `notificacion.service.ts` en
> `cumplidos_mf` implementa los mismos dos canales que el legacy:
> - **Email via SNS**: suscripción al init + envío en cada transición de estado
>   (`[APROBADOS]`/`[RECHAZADOS]` al documento del contratista)
> - **Cola SQS**: escritura en `ColaSupervisor` / `ColaOrdenador` y borrado tras procesar
>
> El `notificacion_mid` backend permanece activo y sin cambios.

**6.13 Filtro de roles en `OasComponent` del Core** ✅ RESUELTO — **no es bloqueante**

~~BLOQUEANTE CRÍTICO 🚨~~ — Reclasificado tras investigación directa del código fuente
de `core_mf_cliente`.

**Hallazgos** (lectura de `oas.component.ts` y `app.component.html`):

1. **`tieneRolValido` es código muerto.** El código calcula la variable pero nunca la
   usa para asignar `tienePermiso`:
   ```ts
   const rolesPermitidos = ['ESTUDIANTE', 'DOCENTE', 'DECANO', ...];
   const tieneRolValido = data.userService.role?.some(rol => rolesPermitidos.includes(rol));
   this.tienePermiso = true;  // ← siempre true; tieneRolValido nunca se asigna aquí
   ```
   Para cualquier usuario autenticado, `tienePermiso` es siempre `true`. El filtro de
   roles SGA es código muerto sin efecto en tiempo de ejecución.

2. **El Core no monta MFs hijos.** `app.component.html` solo contiene `<ng-uui-oas>` —
   no hay `<router-outlet>`. Los MFs hijos se montan por el layout engine de single-spa
   en `<main id="container">`, contenedor DOM independiente del `<div id="core">` del
   Core. Aunque `tienePermiso` fuera `false`, el MF hijo se montaría igualmente.

**Resolución**: **Opción C confirmada por código**. `tienePermiso` no bloquea a usuarios
contractuales. No se requiere cambio en el Core ni decisión arquitectural adicional.

Ver análisis completo en `INTEGRACION.md` § 7, gap G6.

---

## 7. Análisis del flujo de carga de soportes: instructivo vs. código real

Contraste entre el `INSTRUCTIVO_SOLICITUD_CUMPLIDOS` (versión 02) y el código de
`cargaDocumentosContratistaCtrl`. Las preguntas 1–5 se investigaron directamente en
`carga_documentos_contratista.js` y su vista HTML.

---

### 7.1 ¿El listado de contratos tiene su propio controlador?

**Respuesta: NO.** El listado de contratos (Número, Vigencia, RP, CDP, Dependencia) y la
pantalla de carga de soportes son **dos vistas dentro del mismo controlador y la misma ruta**
(`/seguimientoycontrol/tecnico/carga_documentos_contratista` →
`cargaDocumentosContratistaCtrl`).

El controlador alterna entre dos paneles con flags booleanos:
```
self.TablaContratos = true  → muestra gridOptions1 (listado de contratos)
self.TablaSoportes  = false → oculta gridOptions2 (solicitudes del contrato)
```

Cuando el contratista hace clic en el ícono de la columna "Acciones" de `gridOptions1`,
se llama a `cargarTablaSoportes(row.entity)` que invierte ambos flags y carga
`gridOptions2`.

**Columnas reales de `gridOptions1`** (las que el instructivo muestra como tabla inicial):

| Campo interno | Etiqueta UI |
|---|---|
| `NumeroContratoSuscrito` | Número Contrato |
| `Vigencia` | Vigencia |
| `TipoContrato` | Tipo Contrato (INICIAL / OTRO SÍ {n}) — campo derivado, no del backend |
| `NumeroRp` | RP |
| `NumeroCdp` | CDP |
| `NombreDependencia` | Dependencia |

> **Para la migración**: no crear un componente separado para el listado de contratos.
> `gestion-contratista/bandeja` ya implementa ambas vistas como pantallas separadas con
> navegación por router — ese es el diseño correcto en Angular (un `ui-grid` por ruta,
> no toggle de flags). No hay ninguna lógica oculta en otro controlador que replicar.

---

### 7.2 ¿"Cargar soportes" y "Enviar a Revisión" son acciones separadas?

**Respuesta: SÍ, son acciones explícitamente separadas.** El instructivo (v02) las
documenta correctamente.

En `gridOptions2` (la tabla de solicitudes de pago), la columna de acciones tiene **dos
íconos** distintos por fila:

| Ícono | Acción | Condición |
|-------|--------|-----------|
| `fa-folder-open-o` | Abre el modal de ver/cargar documentos (`obtener_doc`) | Siempre visible |
| `fa-send-o` | `enviar_revision(row.entity)` → transición CD/RS/RP/RO → PRS | Solo si estado ∈ {CD, RS, RP, RO} |

Dentro del modal, el botón "Cargar Soporte" (`subir_documento()`) sube un archivo por
llamada. "Enviar a revisión" es una acción en la grilla, no dentro del modal.

`enviar_revision` **valida que `self.documentos` sea truthy** antes de hacer el PUT a
`pago_mensual`: si el contratista no ha subido ningún documento, la acción falla con
un `swal` de error. Esta validación debe preservarse en la migración.

> **Punto a validar con la oficina**: `enviar_revision` también está habilitado para el
> estado `RP` (ver § 7.5). Confirmar si `RP` sigue siendo un estado activo en producción
> antes de incluirlo en la migración.

---

### 7.3 ¿Existe el campo "Ítem"? ¿Cómo se relaciona con `IdTipoDocumento`?

**Respuesta: SÍ existe.** En el modal de carga hay un `<select>` "Ítem" que se puebla
desde:
```
GET cumplidos_crud/v1/item_informe_tipo_contrato?query=TipoContratoId:6,Activo:true
```

Cada opción tiene la forma `{ Id, ItemInformeId: { Nombre } }`. El `Nombre` del ítem
seleccionado se envía como campo `descripcion` al `POST /document/upload`.

**Relación con `IdTipoDocumento`**: **ninguna**. El campo `IdTipoDocumento` está
**hardcodeado a `19`** para todos los soportes, sin importar el tipo de ítem elegido:
```js
var data = [{
  IdTipoDocumento: 19,   // fijo siempre
  nombre: nombre_doc,
  file: fileBase64,
  metadatos: { NombreArchivo, Tipo: "Archivo", Observaciones },
  descripcion: self.item.ItemInformeId.Nombre   // único dato del ítem que viaja
}];
```

El ítem seleccionado queda registrado en `soporte_pago_mensual.ItemInformeTipoContratoId`
(`POST cumplidos_crud/v1/soporte_pago_mensual`), pero no altera el `IdTipoDocumento` en
el gestor documental.

**Bug / inconsistencia detectada**: en `cargar_soportes`, el happy path usa
`TipoContratoId: '6'` **hardcodeado** para cargar los ítems, mientras que el bloque
`catch` (error path) usa la variable dinámica `self.tipo_contrato`. Esto significa que
en el flujo normal siempre se cargan los ítems del tipo de contrato 6,
independientemente del contrato real. El catch usa el valor correcto.
**Pendiente de validar con la oficina**: ¿es intencional o es un bug? La migración
debe usar `self.tipo_contrato` (dinámico) en ambos caminos.

---

### 7.4 Límite de 1 MB: ¿validado en código o solo en el instructivo?

**Respuesta: validado en dos lugares del código.**

1. **Directiva de UI** (vista HTML, `angular-bfi`):
   ```html
   angular-bfi="{..., maxFileSize: 1000, ...}"
   ```
   `maxFileSize` en `angular-bootstrap-fileinput` se expresa en KB → 1000 KB = 1 MB.
   Esta validación es **visual** (bloquea la selección en el file input).

2. **Controlador** (`subir_documento`):
   ```js
   if (self.fileModel.type === 'application/pdf' && self.fileModel.size <= 1000000)
   ```
   `size` es en bytes → 1 000 000 bytes = ~1 MB. Esta es la **validación de seguridad**
   real que impide el upload aunque el usuario evada el file input.

> **Para la migración**: replicar ambas capas — la validación de UX (atributo en el
> componente de file input) y la validación de controlador antes del POST al gestor
> documental. Solo PDF; solo ≤ 1 MB.

---

### 7.5 ¿Coexisten dos mecanismos para "Informe de Gestión"?

**Respuesta: coexisten como un único flujo integrado, no como mecanismos competidores.**

La tabla `item_informe_tipo_contrato` incluye un ítem cuyo `ItemInformeId.Nombre` es
**"INFORME DE GESTIÓN Y CERTIFICADO DE CUMPLIMIENTO"**. Cuando el contratista selecciona
ese ítem en el modal de carga, `cambiar_form_doc()` detecta el nombre y activa la flag:
```js
self.generar_documento = true;
```

Con esa flag activa, la vista **oculta el file input** y muestra en su lugar:
```html
<a href="/#/seguimientoycontrol/tecnico/InformeG_y_CertificadoC/{{fila_sol_pago.Id}}">
  GENERAR DOCUMENTO
</a>
```

Es decir: `cargaDocumentosContratistaCtrl` es la **puerta de entrada**; cuando el ítem
seleccionado es "Informe de Gestión", redirige a `InformeGyCertificadoCCtrl` (con el
formulario de 2 niveles, autoguardado, y generación de PDF).

**El instructivo (v02) describe "Informe de Gestión" como un ítem de carga genérica** —
esa descripción es incompleta o corresponde a una versión anterior del sistema.
En el código vigente, seleccionar ese ítem no despliega un file input sino un botón
que navega a un formulario estructurado por separado.

> **Para la migración**: el componente `detalle-soporte` (equivalente al modal de carga)
> debe detectar cuando el ítem seleccionado es "Informe de Gestión" y, en vez de mostrar
> el drag-drop, mostrar un botón que navega a `gestion-contratista/informe/:pagoMensualId`.
> Este comportamiento está **ya implementado en el prototipo** (`detalle-soporte-contratista`)
> — el ítem especial activa la ruta al informe en lugar del upload.

---

### 7.6 Estado `RP` — hallazgo adicional

En `gridOptions2` (y en la vista HTML) aparece el estado `RP` como válido para mostrar
el botón "Enviar a revisión" y para permitir la edición de documentos. Este estado no
está en la máquina de estados documentada en § 4 de este archivo (CD→PRS→AS→AP;
rechazos RS/RO).

`RP` no se menciona en el instructivo. Puede ser un estado legacy (`Rechazado Pendiente`
o similar) que aún existe en la base de datos pero ya no se genera en flujos nuevos, o
puede ser un estado activo no documentado.

**Pendiente de validar con la oficina**: ¿`RP` sigue siendo un estado activo en
producción? ¿Se puede recibir un pago en estado `RP` desde el sistema hoy? Si no se
genera actualmente, la migración puede ignorarlo; si sí, debe incluirse en la máquina
de estados y en las reglas de editabilidad del detalle-soporte.

---

### 7.7 Campo `Evidencia` — separador, lógica PDF y estructura backend

**Fuentes analizadas**: `informe_gestion_y_certificado_cumplimiento.js` + `informe_gestion_y_certificado_cumplimiento.html` en `cumplidos_cliente`.

#### 1. Separador y normalización

`Evidencia` es un `<textarea>` con `ng-model` directo a `actividadRealizada.Evidencia` (string plano). **No hay normalización ni trim antes de guardar** — lo que el usuario escribe se envía tal cual al backend. El trim se aplica solo al generar el PDF, dentro de `crear_lista_evidencias`:

```js
var evidencias = Evidencia.split(',');
// luego: evidencia = evidencias[z].trim()
```

**Separador: coma (`,`).** Si el texto de una evidencia contiene comas, se parte incorrectamente.

#### 2. Lógica del generador PDF (`crear_lista_evidencias`)

La función aplica una distinción de **tres casos**, no dos:

| Condición | Comportamiento en PDF |
|---|---|
| Pasa `urlRegex` (`/^https?:\/\/.../i`) | Bullet azul subrayado + propiedad `link:` en pdfmake → **enlace real clickeable** |
| Pasa `es_ruta_evidencia` (path relativo `./`, `../`, `/`, o ruta Windows `C:\`) | Bullet azul subrayado, **sin** propiedad `link:` → apariencia de enlace pero **no clickeable** |
| Cualquier otro texto | Bullet, texto en cursiva, sin estilo de enlace |

**Conclusión**: NO todo el contenido recibe estilo de enlace. Solo URLs `http/https` generan enlaces clicables. Rutas de sistema reciben visualmente el estilo de enlace pero el PDF no puede abrirlas (bug de UX del sistema legacy — el usuario ingresa una ruta local y parece un enlace pero no lo es). Texto libre recibe cursiva sin estilo de enlace.

#### 3. Estructura en el backend

El campo se guarda en la entidad `informe` vía `cumplidosCrudRequest.post/put('informe', ...)`. Estructura del objeto enviado:

```json
{
  "PagoMensualId": { "Id": 123 },
  "Proceso": "...",
  "PeriodoInformeInicio": "YYYY-MM-DD",
  "PeriodoInformeFin": "YYYY-MM-DD",
  "ActividadesEspecificas": [{
    "ActividadEspecifica": "...",
    "Avance": 80,
    "Activo": true,
    "ActividadesRealizadas": [{
      "Actividad": "...",
      "ProductoAsociado": "...",
      "Evidencia": "texto1, https://url2, C:\\ruta3",
      "Activo": true
    }]
  }]
}
```

`Evidencia` es un **string delimitado por comas**. No existe estructura repetible ni tabla separada en el backend. No hay campo de tipo ni distinción URL/texto a nivel de BD.

#### Implicaciones para la migración (cumplidos_mf)

El nuevo modelo `evidencias: { tipo: 'texto' | 'enlace', valor: string }[]` del prototipo **rompe compatibilidad con el backend actual**. Opciones de transición:

- Serializar el array como JSON en el campo existente `Evidencia` — pero rompe el generador PDF actual que espera CSV.
- Agregar un campo nuevo en el schema de BD + endpoint que lo exponga.

**Decisión pendiente de validación con la oficina de sistemas** antes de implementar en `cumplidos_mf`.
