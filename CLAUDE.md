# CLAUDE.md — cumplidos_mf

Microfrontend Angular 21 + Single-SPA para la gestión de cumplidos de contratistas
en Universidad Distrital. Reemplaza `cumplidos_cliente` (AngularJS 1.7).

Roles de negocio: `CONTRATISTA`, `SUPERVISOR`, `ORDENADOR_DEL_GASTO`, `CONTROL_INTERNO`.

---

## Estado actual (semana 12)

Scaffold completo y dos pantallas conectadas al backend real:

| Pantalla | Ruta | Estado |
|---|---|---|
| Lista de contratos | `gestion-contratista/contratos` | Compilada; muestra empty state por bloqueo en financiera_jbpm (ver abajo) |
| Detalle de soporte | `gestion-contratista/detalle-soporte/:pagoMensualId` | Conectada al CRUD; documentos del MID dan 502 local |

---

## Stack y convenciones

- **Angular 21** + standalone components + signals (`signal`, `computed`) + nuevo `@if`/`@for`
- **Tailwind v4** — `@import 'tailwindcss'` en `src/styles.css`; sin Angular Material
- **single-spa-angular** — entry point `src/main.single-spa.ts`; builder `@angular-builders/custom-webpack`; UMD en `extra-webpack.config.js`
- **Puerto dev**: 4210 (4200=Root, 4204=sandbox propuestas-interfaz)
- **`historyApiFallback: true`** en `extra-webpack.config.js` — sin esto las rutas profundas dan "Cannot GET"
- Sin NgModules; sin NgRx; sin i18n por ahora

---

## Límites de actualización del stack (verificado 2026-11-17)

No plantear las siguientes migraciones sin releer esta sección.

**Angular 22 — techo actual de single-spa-angular**
`single-spa-angular@22.0.1` declara `peerDependencies: { "@angular/core": ">=22.0.0 < 23.0.0" }`.
No existe versión compatible con Angular 23 al momento de verificación. La migración a 23 está bloqueada
hasta que el ecosistema single-spa la soporte.

**El builder nativo (`@angular/build:application`) es incompatible con nuestro Root**
`@angular/build:application` emite módulos ES (no UMD). `cumplidos_root_mf` y `sga_cliente_root`
cargan los microfrontends vía SystemJS (`System.import`), que requiere formato UMD o System.register.
Cambiar de `@angular-builders/custom-webpack` al builder nativo implica cambiar también el Root —
no es un ajuste de configuración, es otro esquema de carga. No hacer sin coordinación con la oficina.

**Angular 22 requiere Node.js ≥ 22.22.3**
El entorno local tiene Node.js 20.20.2. `ng update @angular/core@22` falla hasta que se actualice Node.
El Camino A (custom-webpack + Angular 22) está técnicamente bloqueado por Node hasta que se migre el entorno.

---

## Archivos clave

```
src/environments/environment.ts          URLs locales CRUD :8100, MID :8101 + DEV_DOCUMENTO_OVERRIDE
src/environments/environment.prod.ts     Sin DEV_DOCUMENTO_OVERRIDE (intencional)
src/app/utils/auth.util.ts               getToken, getDocumento, getRoles, getCorreo, getNombre
src/app/utils/auth.interceptor.ts        Bearer automático vía HttpInterceptorFn
src/app/utils/api.util.ts                extractData<T>: normaliza Data:[{}] → null
src/app/services/cumplidos-crud.service.ts
src/app/services/cumplidos-mid.service.ts
src/app/shared/estado.constants.ts       ESTADO_CONFIG por CodigoAbreviacion (NUNCA id numérico)
src/app/shared/layout.ts                 MAIN_WIDE, MAIN_NARROW
```

---

## Reglas de dominio (NO cambiar sin revisar DIAGNOSTICO_ARQUITECTURA.md)

- Estado: siempre por `CodigoAbreviacion` (`CD`, `PRS`, `AS`, `AP`, `RS`, `RO`), nunca por Id numérico
- `Data: [{}]` del backend equivale a sin datos → `extractData` devuelve `null`
- `CargoEjecutor` / `DocumentoEjecutor`: truncar a 69 chars en cualquier transición de estado
- Sin headers crimson en los componentes — el Core del shell los provee

---

## DEV_DOCUMENTO_OVERRIDE

`environment.ts` tiene `DEV_DOCUMENTO_OVERRIDE: '1030672927'` — sobrescribe el documento
de la sesión solo en dev para pruebas mientras el usuario de prueba no tenga contratos vigentes.
`environment.prod.ts` no tiene esta propiedad (el cast TypeScript devuelve `undefined`).
**Eliminar cuando ya no sea necesario.**

---

## Bloqueo activo: financiera_jbpm

El endpoint `contratos_contratista` del MID llama internamente a `financiera_jbpm/cdprp/...`
a través del gateway `autenticacion.portaloas.udistrital.edu.co`, que requiere token de sesión.
Sin token válido, cada contrato que pasa el filtro de 2 años es descartado (`continue` en el loop)
y el resultado final es vacío.

- El servicio `financiera` existe en el bus WSO2 (`busservicios.intranetoas...`) pero da
  `ORA-00942: table or view does not exist` — la tabla no existe en el schema de pruebas.
- `financiera_produccion` en el mismo bus da timeout.
- **Acción pendiente**: solicitar a la oficina acceso al bus para `financiera` en pruebas,
  o un servicio equivalente sin auth de gateway.

---

## Datos de prueba (pgtst)

| Id pago | Contrato | Mes | Vigencia | Estado | Contratista |
|---|---|---|---|---|---|
| 94269 | 302-2025 | Julio (7) | 2025 | AS (solo lectura) | 1030672927 |
| 94271 | 302-2025 | Marzo (3) | 2025 | CD (editable) | 1030672927 |

- **Supervisor viable**: documento `79671115` → `dependencias_supervisor` devuelve PRO196
- **Contratista de prueba**: `1030672927` tiene contrato 302/2025 en administrativa_pruebas,
  pero no aparece en el endpoint de contratos por el bloqueo de financiera_jbpm
- **Ordenador candidato**: `52204982` aparece como `DocumentoResponsableId` en pagos con estado AS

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

## Documentos de referencia

| Archivo | Cuándo consultarlo |
|---|---|
| `DIAGNOSTICO_ARQUITECTURA.md` | Punto de partida de cualquier sesión — flujos, decisiones, inventario de pantallas |
| `INTEGRACION.md` | Single-SPA, auth, Root, puertos, overrides, historyApiFallback |
| `MIGRATION_MAP.md` | Endpoints reales del backend, legacy AngularJS, mapa de rutas |
| `ENTORNO_LOCAL.md` | Levantar el entorno desde cero — branches, puertos, variables, DB |
