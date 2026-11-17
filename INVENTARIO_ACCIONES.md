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
