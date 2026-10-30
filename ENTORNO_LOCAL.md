# ENTORNO_LOCAL.md

Procedimiento para levantar el entorno de desarrollo de cumplidos desde cero.
Actualizado: semana 12. Requiere acceso VPN a la intranet de la UD.

---

## Repos y ramas

| Repo | Ruta local | Rama de trabajo | Puerto |
|---|---|---|---|
| cumplidos_crud | `~/go/src/github.com/udistrital/cumplidos_crud` | `master` | 8100 |
| cumplidos_mid | `~/go/src/github.com/udistrital/cumplidos_mid` | `local/entorno-pruebas` | 8101 |
| cumplidos_mf | `~/go/src/github.com/udistrital/cumplidos_mf` | `feature/scaffold-inicial` | 4210 |
| cumplidos_root_mf | `~/go/src/github.com/udistrital/cumplidos_root_mf` | `develop` | 4200 |

El Core (`core_mf_cliente`) **nunca se levanta local**. Se carga desde el CDN de pruebas
vía import-map-overrides en el browser. No hay script ni config para ejecutarlo aquí.

---

## Variables de entorno del MID

Archivo: `cumplidos_mid/.env` (gitignoreado — nunca se versiona).

```bash
# Beego
export BEEGO_MODE=dev
export CUMPLIDOS_MID_HTTP_PORT=8101

# administrativa_jbpm — WSO2 EI bus (VPN requerida)
# Servicio: administrativa_pruebas
export CUMPLIDOS_MID_JBPM_ADMINISTRATIVA_URL=http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services/administrativa_pruebas
export CUMPLIDOS_MID_JBPM_ADMINISTRATIVA_CONTRATOS_DEPENDENCIA=http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services/administrativa_pruebas

# financiera_jbpm — BLOQUEADO (ver sección de bloqueos)
# El MID usa el gateway en producción; localmente hay que apuntar al bus WSO2
# pero financiera da ORA-00942 en pruebas. Dejar comentado o con la URL del gateway.
# export CUMPLIDOS_MID_JBPM_FINANCIERA_URL=...
```

Para aplicar los cambios del `.env`, reiniciar el proceso (el `.env` no se recarga en caliente):
```bash
kill $(lsof -ti:8101) 2>/dev/null; source .env && go run main.go
```

---

## Base de datos

- **Host**: Ver variables de beego config en `conf/app.conf` (gitignoreado)
- **Schema de pruebas**: `pgtst` (PostgreSQL)
- **Conexión**: requiere VPN; las credenciales están en el `.env` o en `conf/app.conf`

### Advertencia sobre datos de prueba

Los datos en `pgtst` corresponden a personas reales (contratistas, supervisores).
No incluir documentos de identidad ni nombres en documentación pública, capturas
que vayan a repositorios, ni mensajes de commit.

---

## Orden de arranque

### Opción A: solo MF + backends (sin Root)

Acceder directamente a `http://localhost:4210/<ruta>`.

```bash
# 1. CRUD (Go/Beego) — siempre primero
cd ~/go/src/github.com/udistrital/cumplidos_crud
go run main.go
# Confirmar: GET http://localhost:8100/v1/pago_mensual/94269 → 200

# 2. MID (Go/Beego) — requiere VPN activa
cd ~/go/src/github.com/udistrital/cumplidos_mid
source .env && go run main.go
# Confirmar: GET http://localhost:8101/v1/contratos_contratista/1030672927

# 3. MF (Angular 21)
cd ~/go/src/github.com/udistrital/cumplidos_mf
npm start
# Confirmar: http://localhost:4210/gestion-contratista/detalle-soporte/94271
```

### Opción B: con Root (para probar la integración completa)

Requiere que el MF esté registrado en el Root. Consultar INTEGRACION.md § 5.

```bash
# 4. Root (además de los tres anteriores)
cd ~/go/src/github.com/udistrital/cumplidos_root_mf
npm start
# Abrir http://localhost:4200 con VPN activa
# Cargar Core desde pruebas vía import-map-overrides en el browser:
#   @udistrital/core-mf → https://pruebascoreclientes.portaloas.udistrital.edu.co/main.js
```

---

## DEV_DOCUMENTO_OVERRIDE

Para probar pantallas del contratista sin sesión real, `environment.ts` tiene:
```typescript
DEV_DOCUMENTO_OVERRIDE: '1030672927',
```
Esto sobrescribe el documento que `getDocumento()` devuelve **solo en dev**. El token
y los roles siguen leyéndose de `localStorage` (sesión real si la hay, o vacíos).

Cambiar el valor para probar con otro documento. **No commit a `environment.prod.ts`.**

---

## Rutas disponibles

| URL | Componente | Notas |
|---|---|---|
| `http://localhost:4210/gestion-contratista/contratos` | ContratosComponent | Empty state hasta desbloquear financiera_jbpm |
| `http://localhost:4210/gestion-contratista/detalle-soporte/94271` | DetalleSoporteComponent | Estado CD — modo editable |
| `http://localhost:4210/gestion-contratista/detalle-soporte/94269` | DetalleSoporteComponent | Estado AS — solo lectura |

---

## Problema conocido: cache Angular en WSL1

Si después de crear o modificar un componente la ruta muestra contenido viejo:

```bash
rm -rf .angular/cache && npm start
```

Causa: `angular-compiler.db` conserva el output compilado incluso cuando el fuente
cambió, porque los timestamps de inotify son poco confiables en WSL1.

---

## Estado de bloqueos

### BLOQUEADO: contratos_contratista siempre vacío

- **Causa**: `GetRP` en el MID llama a `financiera_jbpm/cdprp/{cdp}/{vigencia}/{unidad}`
  a través del gateway `autenticacion.portaloas.udistrital.edu.co`, que requiere Bearer token.
  Sin token válido, cada contrato es descartado y el resultado final es `null`.
- **Filtro de 2 años**: `time.Now().AddDate(-2, 0, 0).Before(contrato.FechaFin)` — hardcodeado en
  `cumplidos_mid/helpers/contratos_contratista.go:29`. El contratista `1032490151` tiene solo
  contratos de 2022, todos descartados.
- **Bus WSO2**: `financiera` existe en `busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services`
  pero da `ORA-00942` (tabla no existe en schema de pruebas). `financiera_produccion` da timeout.
- **Acción pendiente**: solicitar a la oficina un endpoint de financiera accesible en pruebas
  sin auth de gateway.

### DISPONIBLE: supervisor y ordenador

- **Supervisor `79671115`**: `GET /v1/contratos_contratista/dependencias_supervisor/79671115`
  → `{"dependencias": {"PRO196": "Maestría en Ingeniería Industrial"}}` — bandeja de supervisor viable.
- **Ordenador candidato `52204982`**: aparece como `DocumentoResponsableId` en pagos con estado AS.
  La bandeja del ordenador no depende de financiera_jbpm.

### DISPONIBLE: detalle de soporte

- CRUD responde sin problemas: `pago_mensual`, `estado_pago_mensual`, `item_informe_tipo_contrato`
- MID da 502 para `documentos_pago_mensual` en local (el endpoint de documentos requiere
  token del gateway para llamar a `documento_crud`). La pantalla lo maneja con mensaje de error.

---

## Servicios del bus WSO2 relevantes

Bus: `http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services`

Servicios confirmados (al 2024-10):
- `administrativa_pruebas` — contratos y dependencias sin auth; funciona con VPN
- `financiera` — existe pero `ORA-00942` en pruebas
- `financiera_produccion` — timeout
- (hay más servicios; consultar la raíz `/services` para la lista completa)
