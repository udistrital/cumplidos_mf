# Inventario de acciones por pantalla

Registra cada acción que un usuario puede ejecutar en cada pantalla, con el componente
y el método que la implementa. Se usa para configurar permisos por acción en el core.

Actualizar este archivo cada vez que se conecte o modifique una pantalla.

---

## Pantalla: Lista de contratos

**Ruta:** `gestion-contratista/contratos`
**Componente:** `src/app/gestion-contratista/contratos/contratos.component.ts` — `ContratosComponent`
**Roles que la usan:** `CONTRATISTA`

| Acción | Descripción | Método / mecanismo |
|---|---|---|
| Cargar lista de contratos | Al entrar a la pantalla, carga los contratos activos del contratista autenticado | `ngOnInit()` → `midSvc.getContratosContratista(doc)` |
| Filtrar contratos | Escribe en el buscador y filtra por número de contrato o nombre de dependencia | signal `busqueda` (input event) + computed `contratosFiltrados` |
| Solicitar cumplido | Botón en cada fila — navega al flujo de solicitud para ese contrato | `solicitarCumplido(contrato)` → `router.navigate(['/gestion-contratista/contratos/:id/solicitudes'])` |

---

## Pantalla: Detalle de soporte

**Ruta:** `gestion-contratista/detalle-soporte/:pagoMensualId`
**Componente:** `src/app/gestion-contratista/detalle-soporte/detalle-soporte.component.ts` — `DetalleSoporteComponent`
**Roles que la usan:** `CONTRATISTA`

| Acción | Descripción | Método / mecanismo |
|---|---|---|
| Cargar datos del pago | Al entrar, carga el pago mensual, su estado y los ítems de informe disponibles | `ngOnInit()` → `cargarDatos()` → `crudSvc.getPagoMensual()` + `forkJoin(estado, items)` |
| Ver documentos adjuntos | Carga los documentos de soporte ya enviados para este pago | `cargarDocumentos()` → `midSvc.getDocumentosPagoMensual()` (auto al cargar) |
| Volver a contratos | Botón "Volver" — navega a la lista de contratos | `volver()` → `router.navigate(['/gestion-contratista/contratos'])` |
| Ver informe | Botón "Ver informe" — navega al formulario de informe (disponible si ítem es `IGYCC`) | `verInforme()` → `router.navigate(['/gestion-contratista/informe/:id'])` |
| Seleccionar ítem de soporte | Dropdown — elige el tipo de documento a adjuntar; limpia archivos staged | `setItem(val)` → actualiza signal `itemSeleccionado`, reinicia `archivosStaged` |
| Seleccionar archivo por explorador | Click en la zona drop o botón — abre el selector de archivos del SO | `dispararFileInput()` → `.click()` sobre `<input type="file">` |
| Activar selector por teclado | Enter / Espacio sobre la zona drop | `activateFileInput(event)` → llama `dispararFileInput()` |
| Adjuntar archivo (input) | Selecciona archivo desde el explorador del SO | `onFileSelect(event)` → `processFiles()` — valida PDF y tamaño ≤ 1 MB |
| Adjuntar archivo (drag & drop) | Arrastra un PDF sobre la zona drop | `onDrop(event)` → `processFiles()` |
| Hover visual zona drop | Efecto visual mientras el archivo se arrastra sobre la zona | `onDragOver(event)` / `onDragLeave(event)` → signal `dropZoneActive` |
| Quitar archivo de la lista | Icono ✕ junto a un archivo staged — lo elimina antes de enviar | `removeFile(target)` → `archivosStaged.update(...)` |
| Enviar a revisión | Botón "Enviar a revisión" — confirma y cambia estado CD→PRS | `enviarARevision()` → diálogo de confirmación → (TODO: PUT pago_mensual + POST soporte_pago_mensual) |

### Notas de estado

- `esEditable()` = `true` cuando `estadoCodigo` es `CD` o `RS`; en otro estado la zona de carga y el botón de envío no se muestran.
- `puedeEnviar()` requiere: ítem seleccionado, al menos un archivo válido (excepto en estado `RS`), y que no esté `esInforme()`.
- `enviarARevision()` está parcialmente implementado (el PUT/POST está pendiente — ver TODO en el código).

---

## Pantalla: Bandeja del supervisor

**Ruta:** `gestion-supervisor/bandeja`
**Componente:** `src/app/gestion-supervisor/bandeja/bandeja-supervisor.component.ts` — `BandejaSupervisorComponent`
**Roles que la usan:** `SUPERVISOR`

| Acción | Descripción | Método / mecanismo |
|---|---|---|
| Cargar solicitudes | Al entrar, carga todos los cumplidos asignados al supervisor autenticado | `ngOnInit()` → `cargarSolicitudes()` → `midSvc.getSolicitudesSupervisor(doc)` |
| Buscar | Campo de texto — filtra por nombre, documento, contrato o dependencia | signal `busqueda` (input event) + computed `cumplidosFiltrados` |
| Ordenar por columna | Click en cabecera — alterna asc/desc por: dependencia, rubro, contrato, vigencia, mes, estado | `sortBy(col)` → signals `sortColumn` / `sortDirection` |
| Seleccionar cumplido (checkbox) | Marca un cumplido PRS para aprobación masiva | `toggleSelect(id)` → signal `selectedIds` |
| Seleccionar todos los PRS visibles | Checkbox "Seleccionar todos los pendientes" — marca/desmarca todos los PRS del filtro actual | `toggleSelectAll()` → signal `selectedIds` |
| Abrir panel de soportes | Botón "Revisar" (PRS) o "Ver detalle" (otros estados) | `abrirPanel(item)` → signal `selectedItem` → computed `panelData` |
| Cerrar panel | Botón ✕ del panel o click en el backdrop | `cerrarPanel()` → `selectedItem.set(null)` |
| Ver documento soporte | Botón "Ver" en cada soporte del panel (si tiene archivo) | `SoportesPanelComponent.verDocumento()` → data URL base64 en iframe |
| Enviar observaciones per-documento | Textarea por soporte → botón "Enviar observaciones" (con confirmación previa) | `SoportesPanelComponent.enviarObservacion()` → `docSvc.getDocumento()` + `docSvc.updateDocumento()` |
| Aprobar cumplido (individual) | Botón "Aprobar" en el panel — PRS → AS | `handleAprobar(id)` → confirmación → `aprobarUno()` → `getEstadoPagoMensualByCode('AS')` + `getInfoOrdenador()` + `crudSvc.updatePagoMensualAuditoria()` |
| Rechazar cumplido | Botón "Rechazar" en el panel — PRS → RS (no depende de `informacion_ordenador`) | `handleRechazar(id)` → confirmación (danger) → `getEstadoPagoMensualByCode('RS')` + intento no bloqueante de `getInfoOrdenador()` + `crudSvc.updatePagoMensualAuditoria()` |
| Aprobar seleccionados (masivo) | Botón "Aprobar seleccionados" — aprueba todos los PRS marcados en secuencia | `handleAprobarSeleccionados()` → confirmación → loop `aprobarUno()` → resumen si hay fallos parciales |

### Notas de implementación

- `DocumentoEjecutor` = `getDocumento()` siempre — es un campo de auditoría (quién ejecutó la acción), no quién figura en el contrato. Si difiere de `DocumentoSupervisor` del contrato se emite `console.warn` pero no se bloquea la operación.
- `CargoEjecutor` = `"SUPERVISOR: " + infoOrdenador.CargoSupervisor` truncado a 69 caracteres. En rechazo, si `getInfoOrdenador` falla se usa `item.cargoResponsable` como fallback.
- El rechazo no depende de `informacion_ordenador` — el supervisor puede rechazar aunque ese endpoint falle (patrón de degradación elegante).
- Aprobación masiva: loop secuencial; los items ya aprobados se actualizan en la lista; los fallidos permanecen seleccionados y se muestra resumen al final.
- `vigencia` en `PanelCumplidoData` se pasa como `String(item.vigencia)` para coincidir con la interfaz del panel.

---

## Pantalla: Bandeja del ordenador

**Ruta:** `gestion-ordenador/bandeja`
**Componente:** `src/app/gestion-ordenador/bandeja/bandeja-ordenador.component.ts` — `BandejaOrdenadorComponent`
**Roles que la usan:** `ORDENADOR_DEL_GASTO`

| Acción | Descripción | Método / mecanismo |
|---|---|---|
| Cargar solicitudes | Al entrar, carga todos los cumplidos asignados al ordenador autenticado (estado AS con `DocumentoResponsableId` = documento del ordenador) | `ngOnInit()` → `cargarSolicitudes()` → `midSvc.getSolicitudesOrdenador(doc)` |
| Buscar | Campo de texto — filtra por nombre, documento, contrato o dependencia | signal `busqueda` (input event) + computed `cumplidosFiltrados` |
| Ordenar por columna | Click en cabecera — alterna asc/desc por: dependencia, rubro, contrato, vigencia, mes, estado | `sortBy(col)` → signals `sortColumn` / `sortDirection` |
| Seleccionar cumplido (checkbox) | Marca un cumplido AS para aprobación masiva | `toggleSelect(id)` → signal `selectedIds` |
| Seleccionar todos los AS visibles | Checkbox "Seleccionar todos los pendientes" — marca/desmarca todos los AS del filtro actual | `toggleSelectAll()` → signal `selectedIds` |
| Abrir panel de soportes | Botón "Revisar" (AS) o "Ver detalle" (otros estados) | `abrirPanel(item)` → signal `selectedItem` → computed `panelData` |
| Cerrar panel | Botón ✕ del panel o click en el backdrop | `cerrarPanel()` → `selectedItem.set(null)` |
| Ver documento soporte | Botón "Ver" en cada soporte del panel (si tiene archivo) | `SoportesPanelComponent.verDocumento()` → data URL base64 en iframe |
| Aprobar cumplido (individual) | Botón "Aprobar" en el panel — AS → AP | `handleAprobar(id)` → confirmación → `aprobarUno()` → `getEstadoPagoMensualByCode('AP')` + `getInfoOrdenador()` + `crudSvc.updatePagoMensualAuditoria()` |
| Rechazar cumplido | Botón "Rechazar" en el panel — AS → RO (no depende de `informacion_ordenador`) | `handleRechazar(id)` → confirmación (danger) → `getEstadoPagoMensualByCode('RO')` + intento no bloqueante de `getInfoOrdenador()` + `crudSvc.updatePagoMensualAuditoria()` |
| Aprobar seleccionados (masivo) | Botón "Aprobar seleccionados" — aprueba todos los AS marcados en secuencia | `handleAprobarSeleccionados()` → confirmación → loop `aprobarUno()` → resumen si hay fallos parciales |

### Notas de implementación

- El panel recibe `[actionableEstados]="['AS']"` — las acciones Aprobar/Rechazar solo aparecen en ese estado.
- Filtro de dependencia derivado de `NombreDependencia` de los datos cargados (no llama a `dependencias_sic`). Solo aparece si hay más de una dependencia en la lista.
- En aprobación individual (AS→AP): `DocumentoResponsableId = getDocumento()` (el ordenador autenticado); `CargoResponsable = info.Cargo`; `CargoEjecutor = info.Cargo.substring(0,69)` — sin prefijo (replica el sistema actual). `getInfoOrdenador` es obligatorio para aprobar.
- En rechazo (AS→RO): `DocumentoResponsableId = item.documentoPersonaId` (devuelve al contratista); `CargoResponsable = "CONTRATISTA"`; `CargoEjecutor = info.Cargo.substring(0,69)` — sin prefijo. `getInfoOrdenador` es no bloqueante; fallback a `item.cargoResponsable`.
- `DocumentoEjecutor` = `getDocumento()` siempre.
- **Aprobación masiva**: llama directamente al CRUD `POST /tr_aprobacion_masiva_pagos` con `{Pagos: [...], CargoEjecutor, DocumentoEjecutor}`. El CRUD hardcodea el estado a AP (id=5) y solo actualiza `estado_pago_mensual_id`+`fecha_modificacion`. `CargoEjecutor` se obtiene del primer item seleccionado (igual que el sistema actual). El endpoint del MID `/aprobar_pagos` no se usa — envía cuerpo incorrecto al CRUD.
- Nota: el sistema actual (`aprobacion_ordenador.js`) usa `dependencias_sic` para el dropdown y cambia de endpoint (`solicitudes_dependencia`) al filtrar. Nuestro filtro es client-side, más simple y sin llamadas adicionales.
