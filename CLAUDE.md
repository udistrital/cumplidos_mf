# CLAUDE.md — cumplidos_mf

Microfrontend Angular 22 + Single-SPA para la gestión de cumplidos de contratistas
en Universidad Distrital. Reemplaza `cumplidos_cliente` (AngularJS 1.7).

Roles de negocio: `CONTRATISTA`, `SUPERVISOR`, `ORDENADOR_DEL_GASTO`, `CONTROL_INTERNO`.

---

## Estado actual (semana 16)

Scaffold completo y dos pantallas conectadas al backend real:

| Pantalla | Ruta | Estado |
|---|---|---|
| Lista de contratos | `gestion-contratista/contratos` | Compilada; muestra empty state por bloqueo en financiera_jbpm (ver abajo) |
| Detalle de soporte | `gestion-contratista/detalle-soporte/:pagoMensualId` | Conectada al CRUD; documentos del MID dan 502 local |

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
src/environments/environment.ts          URLs locales CRUD :8100, MID :8101 + DEV_DOCUMENTO_OVERRIDE + DEV_ROLES_OVERRIDE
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

## Regla de seguridad

Las credenciales van **exclusivamente por variable de entorno**. Nunca escribir
contraseñas, tokens ni secretos en archivos versionados, ni siquiera en comentarios
o ejemplos de documentación. En scripts de ejemplo usar `os.environ["VARIABLE"]`,
nunca el valor literal.

---

## Reglas de dominio (NO cambiar sin revisar DIAGNOSTICO_ARQUITECTURA.md)

- Estado: siempre por `CodigoAbreviacion` (`CD`, `PRS`, `AS`, `AP`, `RS`, `RO`), nunca por Id numérico
- `Data: [{}]` del backend equivale a sin datos → `extractData` devuelve `null`
- `CargoEjecutor` / `DocumentoEjecutor`: truncar a 69 chars en cualquier transición de estado
- Sin headers crimson en los componentes — el Core del shell los provee

---

## Overrides de desarrollo

`environment.ts` tiene dos overrides de sesión (solo en dev):

- `DEV_DOCUMENTO_OVERRIDE: '1030672927'` — sobrescribe el documento del usuario autenticado.
- `DEV_ROLES_OVERRIDE: ['CONTRATISTA']` — sobrescribe los roles del usuario autenticado.

`environment.prod.ts` no tiene estas propiedades (el cast TypeScript devuelve `undefined`).
Cambiar el valor de `DEV_ROLES_OVERRIDE` para probar otros roles.
**Eliminar ambos cuando ya no sean necesarios.**

---

## Bloqueo activo: financiera_jbpm

El endpoint `contratos_contratista` del MID llama internamente a `financiera_jbpm/cdprp/...`
a través del gateway `autenticacion.portaloas.udistrital.edu.co`, que requiere token de sesión.
Sin token válido, cada contrato que pasa el filtro de 2 años es descartado (`continue` en el loop)
y el resultado final es vacío.

- El servicio `financiera` existe en el bus WSO2 (`busservicios.intranetoas...`) pero da
  `ORA-00942: table or view does not exist` — la tabla no existe en el schema de pruebas.
- `financiera_produccion` en el mismo bus da timeout.
- **Fix local** (rama `cumplidos_mid/local/entorno-pruebas`, NO subir a master): incluye
  contratos con `NumeroRp=""` en lugar de descartar. Con este fix, `contratos_contratista`
  devuelve resultados para 1023026828 (305/2025) y 1030672927 (302/2025).
- **Acción pendiente**: solicitar a la oficina acceso al bus para `financiera` en pruebas,
  o un servicio equivalente sin auth de gateway.

---

## Datos de prueba (pgtst)

| Id pago | Contrato | Mes | Vigencia | Estado | Contratista |
|---|---|---|---|---|---|
| 94269 | 302-2025 | Julio (7) | 2025 | AS (solo lectura) | 1030672927 |
| 94270 | 302-2025 | — | 2025 | PRS (esperando supervisor) | 1030672927 |
| 94271 | 302-2025 | Marzo (3) | 2025 | CD (editable) | 1030672927 |

- **Supervisor**: `79777053` (DEP626 OAS; supervisa contrato 302/2025; pago 94270 en PRS esperando su revisión)
- **Ordenador**: `79777053` también (`dependencias_sic` devuelve 14 deps) — mismo documento para ambos roles en pruebas
- `79671115` es **solo supervisor** (PRO196); `dependencias_sic` devuelve vacío — NO es ordenador del gasto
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

## Documentos de referencia

| Archivo | Cuándo consultarlo |
|---|---|
| `DIAGNOSTICO_ARQUITECTURA.md` | Punto de partida de cualquier sesión — flujos, decisiones, inventario de pantallas |
| `INTEGRACION.md` | Single-SPA, auth, Root, puertos, overrides, historyApiFallback |
| `MIGRATION_MAP.md` | Endpoints reales del backend, legacy AngularJS, mapa de rutas |
| `ENTORNO_LOCAL.md` | Levantar el entorno desde cero — branches, puertos, variables, DB |
| `USUARIOS_PRUEBA.md` | Cédulas por rol para pgtst — queries SQL, estados disponibles, 2-year filter |
