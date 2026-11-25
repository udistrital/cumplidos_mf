# CLAUDE.md — cumplidos_mf

Microfrontend Angular 22 + Single-SPA para la gestión de cumplidos de contratistas
en Universidad Distrital. Reemplaza `cumplidos_cliente` (AngularJS 1.7).

Roles de negocio: `CONTRATISTA`, `SUPERVISOR`, `ORDENADOR_DEL_GASTO`, `CONTROL_INTERNO`.

---

## Referencia de actas de pasantía

| Acta | Fechas |
|---|---|
| 12 | 19 al 23 de octubre |
| 13 | 26 al 30 de octubre |
| 14 | 16 al 20 de noviembre |
| 15 | 23 al 27 de noviembre |

Entre las actas 13 y 14 hubo una suspensión de dos semanas (2 al 13 de noviembre)
por motivos ajenos al proyecto; la numeración de actas no coincide con el conteo
de semanas del calendario.

---

## Estado al 25 de noviembre de 2026

Scaffold completo y pantallas conectadas al backend real:

| Pantalla | Ruta | Estado |
|---|---|---|
| Lista de contratos | `gestion-contratista/contratos` | Compilada; muestra empty state por bloqueo en financiera_jbpm (ver abajo) |
| Detalle de soporte | `gestion-contratista/detalle-soporte/:pagoMensualId` | Conectada al CRUD y al MID; documentos y soportes funcionales |
| Informe de gestión | `gestion-contratista/informe/:pagoMensualId` | Conectado al CRUD y al MID; guardado, clonado, certificado PDF y subida como soporte funcionales |
| Histórico de cumplidos | `historico` | Conectado al MID; roles: SUPERVISOR, ORDENADOR_DEL_GASTO, CONTROL_INTERNO |

---

## Stack y convenciones

- **Angular 22** (22.2.6) + standalone components + signals (`signal`, `computed`) + nuevo `@if`/`@for`
- **Tailwind v4** — `@import 'tailwindcss'` en `src/styles.css`; sin Angular Material
- **single-spa-angular** — entry point `src/main.single-spa.ts`; builder `@angular-builders/custom-webpack`; UMD en `extra-webpack.config.js`
- **Dos modos de ejecución:**
  - `npm start` → config `standalone`; entry `src/main.ts`; webpack `extra-webpack.standalone.config.js`
  - `npm run serve:single-spa` → config `local`; entry `src/main.single-spa.ts`; webpack `extra-webpack.config.js` (UMD)
- **Puerto dev**: 4210 (4200=Root, 4204=sandbox propuestas-interfaz)
- **`historyApiFallback: true`** en ambas configs webpack — sin esto las rutas profundas dan "Cannot GET"
- Sin NgModules; sin NgRx; sin i18n por ahora

---

## Límites de actualización del stack (verificado 2026-11-17)

No plantear las siguientes migraciones sin releer esta sección.

**Angular 22 — techo actual de single-spa-angular**
`single-spa-angular@22.0.1` declara `peerDependencies: { "@angular/core": ">=22.0.0 < 23.0.0" }`.
No existe versión compatible con Angular 23 al momento de verificación. La migración a 23 está bloqueada
hasta que el ecosistema single-spa la soporte.

**El builder nativo (`@angular/build:application`) es incompatible con nuestro Root**
`cumplidos_root_mf` y `sga_cliente_root` cargan los microfrontends vía SystemJS 6.8.3
(`extras/amd.js`, sin `transform.js`), que requiere formato UMD o AMD.
`@angular/build:application` emite módulos ES nativos; cambiar a él implica cambiar también
el mecanismo de carga del Root — no es un ajuste de configuración, es otro esquema.
No hacer sin coordinación con la oficina.

Nota sobre diplomas_mf (referencia de la oficina):
- **Observado**: el bundle desplegado en producción arranca con una factory UMD estándar
  (`!function(dc,kt){"object"==typeof exports&&"object"==typeof module?module.exports=kt():"function"==typeof define&&define.amd?...`)
- **No verificado**: si `@angular/build:application` produce ese formato. `diplomas_mf` usa
  ese builder en su `angular.json`, pero el despliegue observado puede ser anterior a ese cambio.
  `@angular/build:application` emite ES modules por defecto; para producir UMD requeriría
  configuración adicional que no está visible en el `angular.json` del repo.
- **Prueba pendiente**: construir `diplomas_mf` localmente (`ng build`) y verificar el
  formato del `dist/main.js` resultante antes de sacar conclusiones sobre compatibilidad.

**Angular 22 requiere Node.js ≥ 22.22.3**
El entorno local corre Node.js 22.23.5 (instalado via `nvm`). Usar `nvm use 22.23.5` antes de `npm install` o `ng build`.

---

## Archivos clave

```
src/environments/environment.ts          URLs locales CRUD :8100, MID :8101
src/environments/environment.prod.ts     URLs de producción (sin overrides)
src/app/utils/auth.util.ts               getToken, getDocumento, getRoles, getCorreo, getNombre
src/app/utils/auth.interceptor.ts        Bearer automático vía HttpInterceptorFn
src/app/utils/api.util.ts                extractData<T>: normaliza Data:[{}] → null
src/app/services/cumplidos-crud.service.ts
src/app/services/cumplidos-mid.service.ts
src/app/shared/estado.constants.ts       ESTADO_CONFIG por CodigoAbreviacion (NUNCA id numérico)
src/app/shared/layout.ts                 MAIN_WIDE, MAIN_NARROW
```

---

## Regla de seguridad

Las credenciales van **exclusivamente por variable de entorno**.

---

## Regla sobre el servicio de configuración institucional

`configuracion_crud_api` es un servicio **compartido sin separación de ambientes**.
Escribir en él afecta el sistema en producción.

- **Consultar** (GET): libre — no tiene efectos secundarios.
- **Crear, modificar o eliminar** aplicaciones, opciones de menú o perfiles:
  solo cuando el responsable del proyecto lo pida de forma explícita para un
  cambio concreto. Nunca por iniciativa propia.

--- Nunca escribir
contraseñas, tokens ni secretos en archivos versionados, ni siquiera en comentarios
o ejemplos de documentación. En scripts de ejemplo usar `os.environ["VARIABLE"]`,
nunca el valor literal.

---

## Regla de migración de pantallas

Al migrar cualquier pantalla, la referencia de interfaz es **siempre**
`propuestas-interfaz-spa`. El sistema actual (`cumplidos_cliente`) sirve únicamente
para entender el comportamiento y los servicios que consume, **nunca** para la interfaz.

Proceso obligatorio antes de construir:
1. Leer el componente correspondiente en `propuestas-interfaz-spa`.
2. Inventario explícito: estructura, columnas, controles, filtros, textos y estados.
3. Mapear qué datos entrega el servicio y cuáles faltan.

Proceso obligatorio después de construir:
- Comparar lo construido contra el prototipo y reportar las diferencias sin que se pidan.
- Si un dato no lo entrega el servicio: dejar la columna con marcador (`'—'`) y reportarlo.
  **Nunca eliminar una columna por falta de dato.**

---

## Limitaciones de datos conocidas (confirmadas en entorno local)

- **Nombre del contratista** solo viene empaquetado dentro de respuestas de bandeja
  (`solicitudes_supervisor_contratistas`, `solicitudes_ordenador_contratistas`).
  No existe un endpoint accesible desde el frontend que resuelva nombre por número
  de documento. Ágora tiene `informacion_proveedor`, pero solo lo consume el MID internamente.
  En vistas sin bandeja (p. ej. `cumplidos-aprobados`) el nombre no se puede mostrar en tabla.

- **Filtro de 2 años en `contratos_contratista`** (`contratos_contratista.go` línea 30):
  en producción solo devuelve contratos con `FechaFin` dentro de los últimos 2 años.
  Golpea con más fuerza a **cumplidos aprobados** que a cualquier otra pantalla, porque
  es la vista histórica y los pagos AP más antiguos no encontrarán su dependencia vía
  `getContratosContratista`. En dev este filtro está desactivado (`if true ||...`).

---

## Comportamiento del CRUD Beego: FKs expandidas vs no expandidas

El ORM Beego expande las FK relacionadas (joins) en las consultas de **listado** (`?query=...`),
pero NO en la consulta directa por ID (`GET /recurso/{id}` → `ReadById`). Consecuencia práctica:

| Endpoint | FK expandida | Ejemplo |
|---|---|---|
| `GET /pago_mensual/?query=Id:X` | Sí — `CodigoAbreviacion` poblado | `"CD"` |
| `GET /pago_mensual/{id}` | No — solo `Id` numérico, resto en blanco | `CodigoAbreviacion: ""` |

**Regla**: cuando el componente necesite campos de una FK (como `CodigoAbreviacion` del estado),
usar siempre el endpoint de query, no el de ID directo.
En el MF: `getPagoMensualExpandido(id)` en vez de `getPagoMensual(id)`.

---

## Reglas de dominio (NO cambiar sin revisar DIAGNOSTICO_ARQUITECTURA.md)

- Estado: siempre por `CodigoAbreviacion` (`CD`, `PRS`, `AS`, `AP`, `RS`, `RO`), nunca por Id numérico
- `Data: [{}]` del backend equivale a sin datos → `extractData` devuelve `null`
- `CargoEjecutor` / `DocumentoEjecutor`: truncar a 69 chars en cualquier transición de estado
- Sin headers crimson en los componentes — el Core del shell los provee

---

## Patrón sistémico del MID: descarte silencioso en bucles de enriquecimiento

El MID construye sus respuestas enriqueciendo cada item de una lista con datos de
servicios externos (Ágora, financiera_jbpm, WSO2). El patrón recurrente es:

```go
for _, item := range items {
    resultado, err = servicioExterno(item)
    if err == nil {
        lista = append(lista, resultado)  // si falla → item descartado sin log
    }
}
```

Cuando cualquier servicio externo falla, el item se descarta silenciosamente.
La lista resultante puede quedar vacía aunque el CRUD devuelva datos, y el MID
responde `200 Data: null`. **Esta es la causa de todos los "Data: null" aparentes.**

### Instancias conocidas

| Helper / función | Servicio que falla | Estado |
|---|---|---|
| `contratos_contratista.go` → bucle GetRP | `financiera_jbpm` (ORA-00942 en pgtst) | **Fix** en `local/entorno-pruebas` — incluye con `NumeroRp=""` |
| `contratos_contratista_dep_y_sup.go` → `getInfoPagoMensual` GetRP | `financiera_jbpm` (misma causa) | **Fix** en `local/entorno-pruebas` — incluye con `NumeroRp=""`. Afecta bandeja supervisor, bandeja ordenador y cumplidos revertibles |
| `contratistas.go` `SolicitudesOrdenadorContratistas` → `getInfoPagoMensual` | `financiera_jbpm` | **Latente** — se activará al integrar bandeja ordenador (ya cubierto por el fix de `getInfoPagoMensual`) |
| `contratos_contratista_dep_y_sup.go` `ContratosContratistaDependencia` → GetRP inline | `financiera_jbpm` | **Latente** — `return nil, outputError` (hard fail); afecta vista ordenador-dependencia |
| `contratistas.go` `CertificacionCumplidosContratistas` → GetContrato | `administrative_pruebas` | **Latente** — `return nil, outputError` dentro del bucle |
| `filtros_pagos_mensuales.go` línea 201 | Varias | **Latente** — sin activar aún |

### Regla de corrección

- Si el dato que falta es de `financiera_jbpm`: **ajuste de ambiente**, va en
  `local/entorno-pruebas`, NO subir a master. Incluir con campo vacío (`NumeroRp=""`).
- Si el dato que falta produce un panic por `Data:[{}]` → campo cero:
  **defecto ofrecible a la oficina**, corregir con guard (`if Id == 0 { continue }`).

---

## Defecto del CRUD ofrecible a la oficina

| Componente | Defecto | Evidencia | Impacto |
|---|---|---|---|
| `cumplidos_crud` — Beego ORM timezone | El ORM no reconoce el formato POSIX de la zona horaria del servidor PG. Log de arranque: `[ORM] Detect DB timezone: <-05>+05 unknown time zone <-05>+05`. Al no reconocerla, las conversiones internas desplazan toda escritura de `timestamp without time zone` en −5 h. | Consola de arranque del CRUD en entorno local. | Toda marca de tiempo que el sistema escribe en tablas con `timestamp without time zone` queda almacenada 5 h antes de lo que el usuario ingresó. Workaround activo: `compensarDesfaseORM()` en `parametrizacion-fechas.component.ts` suma +5 h antes de enviar. **Corrección**: configurar la zona en PostgreSQL como `America/Bogota` en lugar del formato POSIX `<-05>+05`, o bien via `ALTER DATABASE udistrital_administrativa SET timezone TO 'America/Bogota'`. |

---

## Defectos del MID ofrecibles a la oficina

Defectos confirmados en el MID que no son ajustes de ambiente — afectan producción.
Documentar con detalle para facilitar la corrección por la oficina.

| Componente | Defecto | Descripción técnica | Impacto |
|---|---|---|---|
| `helpers/contratistas.go` → `TraerInfoOrdenador` | Panic cuando `contrato_elaborado` devuelve FechaRegistro vacía | `strings.Split(FechaRegistro, "+")` sobre cadena vacía → panic → 502. **Fix** en `local/entorno-pruebas`: guard + fallback a `GetContrato`. | Bandeja del ordenador revienta para contratos sin fecha en el elaborado |
| `helpers/informacion_informe.go` → `InformacionInforme` / consulta `ciudad` | Consulta accesoria de ciudad bloquea el informe completo | `getJsonTest(UrlcrudCore+"/ciudad/"+id)` panics si el CRUD no responde 200. `err` puede ser `nil` (gateway alcanzable pero devuelve 404) → `logs.Error(nil)` imprime `<nil>` → `panic`. La ciudad es un dato decorativo del certificado, no impide construir el informe. **Fix aplicado** en `local/entorno-pruebas`: (a) URL directa `pruebasapi:8106/v1/` en `.env` (gateway `apioas/core_api/v1/` no registrado, mismo patrón que financiera); (b) guarda de tolerancia: si falla, `logs.Error` + continuar con campo vacío (`ciudadExpedicion=""`). En el PDF: `ciudadExpedicion \|\| '—'`. | Pantalla de informe inutilizable completa por fallo en un campo del certificado |
| `controllers/solicitudes_ordenador_contratistas.go` → `AprobarMultiplesPagosContratistas` | Cuerpo incorrecto al llamar al CRUD | El handler llama a `helpers.AprobacionPagosContratistas(v)` que hace `sendJson(CRUD+"/tr_aprobacion_masiva_pagos", "POST", &response, pagos_mensuales)` donde `pagos_mensuales` es `[]*models.PagoMensual`. El CRUD espera `models.ArregloPagoMensualAuditoria` (`{Pagos: [...], CargoEjecutor: string, DocumentoEjecutor: string}`). El deserializador del CRUD recibe un array donde espera un objeto → `400 Bad Request` o bien json unmarshal silencioso con campos a cero. El endpoint `/aprobar_pagos` del MID está efectivamente roto. El legacy llama al CRUD directo; nuestro MF también. | La aprobación masiva de la bandeja del ordenador no puede usarse vía MID. Workaround: llamar al CRUD directamente desde el MF. |

---

## Riesgo conocido: patrón Data:[{}] en el MID

`LimpiezaRespuestaRefactor` no tiene guarda contra respuesta vacía de Beego (`[{}]`).
Cuando el CRUD no encuentra registros devuelve `{"Data":[{}]}`, que deserializa como
un slice de un elemento con todos los campos en valor cero.

- **Corregido** en `helpers/contratistas.go` (guard `Documento==0` para soportes).
- **Riesgo latente** en `helpers/informe.go` (~líneas 243 y 281): si `informe[0].Id == 0`
  la consulta a `/actividad_especifica/?query=InformeId:0` devolvería actividades de otro
  informe o una respuesta vacía. En la práctica el endpoint `GET /informe/ultimo_informe/`
  incluye un guard explícito `if len([0]) != 0` antes de procesar, así que no llega a
  ese punto. Monitorear si aparecen errores 502 desde la pantalla del informe.

---

## Comportamiento del CRUD: informe y actividades

### POST /pago_mensual — no devuelve el Id

`AddPagoMensualAuditoria` crea el pago y devuelve `Data: "OK"` sin el objeto creado.
Para obtener el Id real hay que consultar inmediatamente después con los datos exactos:
```
GET /pago_mensual/?query=NumeroContrato:X,VigenciaContrato:Y,DocumentoPersonaId:Z,Mes:M,Ano:A
  &sortby=Id&order=desc&limit=1
```
**Nunca usar `Date.now()` como Id provisional** — `verSoporte(id)` navega inmediatamente
con ese número y el backend no encontrará el pago.

### POST /informe — transacción completa con rollback total

`AddInformeCompleto` envuelve todo (informe + actividades + actividades realizadas) en una
sola transacción. Si cualquier INSERT falla, el informe padre también se revierte. El pago
no queda con informe huérfano. Consecuencia: si se envían IDs de actividades de otro informe
(`pk;auto` PK conflict), el informe también desaparece y el MF lo sigue tratando como nuevo
→ ciclo infinito de creaciones fallidas.

**Regla**: en el POST (creación), `actividadesToCrud(acts, true)` omite todos los Ids.
El CRUD asigna nuevos por secuencia. En el PUT (actualización), `actividadesToCrud(acts, false)`
incluye los crudIds para actualizar filas existentes e insertar las nuevas (Id=0 → secuencia).

### Clonado desde último informe: strip de crudIds obligatorio

`GET /informe/ultimo_informe/{pago_id}` devuelve el informe **más reciente de cualquier mes**
del mismo contratista, no el del mes anterior. Los crudIds de sus actividades pertenecen a ese
informe — si se reutilizan en un POST nuevo causan PK conflict.
`aplicarInforme(informe, esClonado=true)` elimina todos los crudIds antes de poblar el signal.

### Tras un POST exitoso: recargar para obtener crudIds

El CRUD no devuelve los IDs asignados a las actividades en la respuesta del POST (el struct
no se actualiza con `LastInsertId`). Sin recargar, el primer PUT enviaría actividades sin Id
→ el CRUD las trataría como nuevas → duplicación. Después de `informeId.set(X)`:
```typescript
const informeRes = await this.midSvc.getInforme(pagoMensualId).pipe(catchError(…)).toPromise();
this.actividades.set(crudToActividades(informeCargado.ActividadesEspecificas));
```

### UpdateInformeCompletoById — lógica por actividad

Para cada actividad en el body del PUT:
- `o.Read({Id: crudId})` existe → `o.Update` (actualiza)
- `o.Read({Id: 0})` falla + `activo=true` → `o.Insert` (inserta nueva con Id por secuencia)
- `o.Read({Id: crudId})` existe + `activo=false` → `o.Update` con activo=false (soft-delete)

### Orden de actividades — fecha_creacion como campo de orden

`actividad_especifica` / `actividad_realizada` no tienen columna `orden`. El MID las devuelve
ordenadas por `fecha_creacion asc` (`GetActividadesEspecificas`, `GetActividadesRealizadas`).

**Mecanismo de persistencia del orden (implementado):** se usa `fecha_creacion` como campo
de orden sustituto. En cada PUT, `asignarFechasOrden()` recalcula el timestamp de todas las
actividades activas usando la `FechaCreacion` del informe como ancla y sumando 1 minuto por
posición. Esto se envía vía `midSvc.actualizarInforme` (MID PUT → DELETE+INSERT), porque
INSERT respeta valores no-cero en `fecha_creacion`. El CRUD PUT (`crudSvc.actualizarInforme`
→ `o.Update`) no sirve para este propósito: Beego 1.x excluye `fecha_creacion` del SQL de
UPDATE por el tag `auto_now_add`.

**Diferencia deliberada respecto al sistema actual:** el guardado del informe en este MF pasa
por el MID, no directamente por el CRUD como hace el legacy. Motivo: la ruta directa al CRUD
no puede reescribir `fecha_creacion` porque su capa de persistencia la excluye de las
actualizaciones — sin el MID, el orden no se puede persistir.

**Garantías del PUT vía MID — hallazgo de fondo:**
`UpdateInformeById` (MID) realiza cinco o más llamadas HTTP independientes al CRUD sin
transacción envolvente: (1) PUT cabecera del informe, (2) GET actividades actuales,
(3) INSERT actividades nuevas, (4) DELETE actividades antiguas. Cada llamada abre y cierra
su propia transacción en PostgreSQL.

Contrasta con `AddInformeCompleto` (POST), que ejecuta todo en una única transacción dentro
del CRUD con rollback total ante cualquier fallo. **Dos operaciones equivalentes con
garantías distintas en el mismo servicio.**

Para reducir el riesgo de pérdida de datos se sigue el orden **insert-first / delete-last**
(paso 3 antes de paso 4): si falla el DELETE, el informe queda con duplicados (viejos + nuevos),
que el siguiente guardado limpia. Duplicados son recuperables; datos borrados sin respaldo no.
El cliente refuerza este comportamiento: en caso de error HTTP no recarga desde el servidor
(preserva el estado en memoria) y muestra un mensaje explícito al usuario.

### Gestor documental — dos campos de nombre distintos

`uploadDocument` recibe `{nombre, metadatos: {NombreArchivo, …}}`.
El campo `nombre` es el que aparece en la **lista de documentos del detalle-soporte**.
El campo `NombreArchivo` dentro de metadatos es solo metadata interna.
Ambos deben usar el nombre legible:
`Informe Gestión y Certificado de Cumplimiento_{contrato}_{mes}_{año}`.

### TITAN: HTTP 400 ≠ fallo del servicio

Cuando no existe preliquidación para un pago, TITAN responde 400 (no 404 ni 5xx).
Distinguir en el `catchError`:
```typescript
catchError((err: HttpErrorResponse) => {
  if (err.status === 400) this.preliqSinDatos.set(true);  // sin datos, servicio OK
  return of(null);  // cualquier error → preliquidacion=null
})
```
Mostrar mensajes distintos según `preliqSinDatos()`.

---

## Bloqueos de ambiente resueltos en local/entorno-pruebas

Patrón recurrente: el `app.conf` del MID apunta a rutas del gateway WSO2
(`autenticacion.portaloas.udistrital.edu.co/apioas/...`) que devuelven
`"No matching resource found"` porque no están registradas en ese gateway.
La URL directa al servidor de pruebas (`pruebasapi.intranetoas.udistrital.edu.co:PUERTO`)
funciona sin token.

| Servicio | URL gateway (no funciona) | URL directa (funciona) | Variable en `.env` |
|---|---|---|---|
| `financiera_jbpm` | `apioas/financiera_jbpm/v1/` → 404 no matching | `busservicios/.../financiera_produccion` (VPN) | `CUMPLIDOS_MID_JBPM_FINANCIERA_URL` |
| `core_crud` | `apioas/core_api/v1/` → 404 no matching | `pruebasapi:8106/v1/` (VPN) | `CUMPLIDOS_MID_CORE_URL` |
| `titan_api_mid` | `apioas/titan_api_mid/v2/` → `Missing Credentials` (exige Bearer) | `api.intranetoas.udistrital.edu.co:8082/v1` (VPN; `/v2/` → 404 en ese host) | `CUMPLIDOS_MID_TITAN_MID_URL` |

Ambos fixes están en `.env` (rama `local/entorno-pruebas`, NO subir a master).
Pasarle el token del usuario al MID no resuelve nada — el MID no lo propaga a llamadas salientes.

### TITAN — mismo patrón que core_crud (confirmado 2026-11-24)

El gateway devuelve `Missing Credentials` (ruta registrada pero exige Bearer), pero existe URL interna
que responde sin token: `http://api.intranetoas.udistrital.edu.co:8082/v1` (encontrada en git history de
`app.conf` como env Kubernetes comentado). `/v2/` en ese host devuelve 404; solo `/v1/` responde.
Fix aplicado en `.env` (rama `local/entorno-pruebas`, NO subir a master): `CUMPLIDOS_MID_TITAN_MID_URL=http://api.intranetoas.udistrital.edu.co:8082/v1`.
Nota: el helper `GetPreliquidacion` verifica `response == 201` para éxito. Si en pruebas el endpoint
devuelve 200 con datos (no 201), la preliquidación seguirá sin cargarse — a verificar con pago real.

---

## Datos de prueba (pgtst)

| Id pago | Contrato | Mes | Vigencia | Estado | Contratista |
|---|---|---|---|---|---|
| 94269 | 302-2025 | Julio (7) | 2025 | AS (solo lectura) | 1030672927 |
| 94270 | 302-2025 | — | 2025 | PRS (esperando supervisor) | 1030672927 |
| 94271 | 302-2025 | Marzo (3) | 2025 | CD (editable) | 1030672927 |

- **Supervisor**: `79777053` (DEP626 OAS; supervisa contrato 302/2025; pago 94270 en PRS esperando su revisión)
- **Ordenador del contrato 302/2025**:
  - Quién **firmó el contrato**: `12550145` (ELVERTH SANTOS ROMERO) — IdOrdenador=97919 en Ágora, RolId=3
  - Quién **ocupa el cargo ahora** (resultado de `informacion_ordenador/302/2025`): **`79671115`** (JOSE IGNACIO RODRIGUEZ MOLANO, VICERRECTOR ADMINISTRATIVO Y FINANCIERO)
  - Ágora usa dos pasos (RFC 45758): paso 1 obtiene el RolId del ordenador que firmó; paso 2 busca quién ocupa ese rol *actualmente*. El endpoint siempre devuelve el titular vigente, no quién firmó. En pgtst hay fila de prueba (`FechaInicio:2025-10-03`) que coloca a 79671115 como VICERRECTOR actual.
  - Consecuencia: la bandeja del ordenador filtra por `pago_mensual.DocumentoResponsableId`, que se escribe con el resultado del endpoint (`79671115`), no con quién firmó (`12550145`). **El usuario de prueba del ordenador es `79671115`**.
  - `dependencias_sic` NO es el criterio de filtrado de la bandeja — es irrelevante para esta decisión.
- **Contratista de prueba**: `1030672927` — con fix local del MID (rama `local/entorno-pruebas`) aparece en lista
- Ver `USUARIOS_PRUEBA.md` para tabla completa con cédulas por rol y queries de verificación

---

## Cómo levantar localmente

Ver `ENTORNO_LOCAL.md` en este mismo directorio para el procedimiento completo.

Inicio rápido:
```bash
# Terminal 1 — CRUD
cd ~/go/src/github.com/udistrital/cumplidos_crud && go run main.go

# Terminal 2 — MID (requiere VPN para administrativa_pruebas)
cd ~/go/src/github.com/udistrital/cumplidos_mid && source .env && go run main.go

# Terminal 3 — MF
cd ~/go/src/github.com/udistrital/cumplidos_mf && npm start
```

---

## Propuestas para reunión con la oficina

| Propuesta | Detalle |
|---|---|
| `orden integer` en `actividad_especifica` y `actividad_realizada` | Sin esta columna el orden que el contratista define en pantalla no persiste. El MID ordena por `fecha_creacion asc`. Necesita migración de esquema en pgtst y producción. |
| Reenvío sin corrección tras rechazo | El legacy solo verifica `if (self.documentos)`. El contratista puede reenviar sin modificar nada. Mejora: exigir al menos un documento nuevo para reenviar desde estado RS/RO. |
| Ausencia de parametrización habilita la carga (igual que "período sin límite") | Cuando no hay ningún registro en `fechas_carga_cumplidos` para la dependencia/mes/año, el MID devuelve `CargaHabilitada: true` — mismo resultado que el período sin límite explícito (`FechaInicio=0001-01-01`). El legacy se comporta igual (`carga_documentos_contratista.js:696-698`). Ambos son correctos por diseño: sin decisión del supervisor → no bloquear. Pero la pantalla de parametrización ofrece los dos estados como opciones distintas ("sin límite" vs. ninguna fila), y hoy son indistinguibles en tiempo de ejecución. Decisión pendiente: ¿debe la ausencia de configuración bloquear o habilitar? Cambiar el comportamiento rompe todas las solicitudes de prueba existentes que no tienen parametrización. |

---

## Documentos de referencia

| Archivo | Cuándo consultarlo |
|---|---|
| `DIAGNOSTICO_ARQUITECTURA.md` | Punto de partida de cualquier sesión — flujos, decisiones, inventario de pantallas |
| `INTEGRACION.md` | Single-SPA, auth, Root, puertos, overrides, historyApiFallback |
| `MIGRATION_MAP.md` | Endpoints reales del backend, legacy AngularJS, mapa de rutas |
| `ENTORNO_LOCAL.md` | Levantar el entorno desde cero — branches, puertos, variables, DB |
| `USUARIOS_PRUEBA.md` | Cédulas por rol para pgtst — queries SQL, estados disponibles, 2-year filter |
