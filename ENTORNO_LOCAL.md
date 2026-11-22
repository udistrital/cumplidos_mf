# ENTORNO_LOCAL.md

Procedimiento para levantar el entorno de desarrollo de cumplidos desde cero.
Actualizado: 22 de noviembre de 2026. Requiere acceso VPN a la intranet de la UD.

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
# Puerto del servidor Beego
export CUMPLIDOS_MID_ADMIN_PORT=8101

# CRUD de cumplidos — local
export CUMPLIDOS_MID_CUMPLIDOS_CRUD_URL=http://localhost:8100/v1/

# Ágora (datos de personas, ordenadores del gasto) — VPN directa, sin token
export CUMPLIDOS_MID_AGORA_URL=http://pruebasapi.intranetoas.udistrital.edu.co:8104/v1/

# administrativa_jbpm — WSO2 EI bus (VPN requerida), sin token de gateway
# Servicio administrativa_pruebas: contratos, dependencias, contrato_elaborado
export CUMPLIDOS_MID_JBPM_ADMINISTRATIVA_URL=http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services/administrativa_pruebas
export CUMPLIDOS_MID_JBPM_ADMINISTRATIVA_CONTRATOS_DEPENDENCIA=http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services/administrativa_pruebas

# financiera_jbpm — BLOQUEADO (ver Estado de bloqueos)
# La URL del gateway da 404 (ruta no publicada). El bus WSO2 da ORA-00942 en pruebas.
# El fix local de la rama local/entorno-pruebas evita que el bloqueo vacíe la lista.
export CUMPLIDOS_MID_JBPM_FINANCIERA_URL=https://autenticacion.portaloas.udistrital.edu.co/apioas/financiera_jbpm/v1/

# gestor_documental_mid — VPN directa (pruebasapi2), sin token
# Maneja upload a Nuxeo Y creación del registro en documento_crud en un solo POST
export CUMPLIDOS_MID_GESTOR_DOCUMENTAL_URL=http://pruebasapi2.intranetoas.udistrital.edu.co:8199/v1/

# documento_crud — VPN directa (pruebasapi), sin token
# NOTA: responde array bare [{...}], no el envelope Beego {"Data":[...]}
export CUMPLIDOS_MID_DOCUMENTOS_CRUD_URL=http://pruebasapi.intranetoas.udistrital.edu.co:8094/v1/

# Servicios del gateway — el MID los llama solo cuando hay un flujo activo
export CUMPLIDOS_MID_CORE_URL=https://autenticacion.portaloas.udistrital.edu.co/apioas/core_api/v1/
export CUMPLIDOS_MID_OIKOS_URL=https://autenticacion.portaloas.udistrital.edu.co/apioas/oikos_crud_api/v1/
export CUMPLIDOS_MID_NOVEDADES_MID_URL=https://autenticacion.portaloas.udistrital.edu.co/apioas/novedades_mid/v1/
export CUMPLIDOS_MID_TITAN_MID_URL=https://autenticacion.portaloas.udistrital.edu.co/apioas/titan_api_mid/v2/
export CUMPLIDOS_MID_JBPM_HOMOLOGACION_DEPS=https://autenticacion.portaloas.udistrital.edu.co/apioas/homologacion/v1/
```

Las credenciales de base de datos van en `conf/app.conf` (gitignoreado), no en `.env`.
Pedir al responsable del proyecto las credenciales del schema `pgtst`.

Para aplicar los cambios del `.env`, reiniciar todos los procesos del MID.
**En WSL1 `lsof -ti:8101` siempre devuelve vacío** — usar kill por directorio de trabajo:
```bash
# Desde ~/go/src/github.com/udistrital/cumplidos_mid
DIR="$(pwd)"
kill $(for pid in $(ls /proc | grep -E '^[0-9]+$'); do
  [ "$(readlink -f /proc/$pid/cwd 2>/dev/null)" = "$DIR" ] && echo $pid
done) 2>/dev/null
source .env && go run main.go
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
source .env && go run main.go
# Confirmar: GET http://localhost:8100/v1/pago_mensual/94269 → 200

# 2. MID (Go/Beego) — requiere VPN activa
cd ~/go/src/github.com/udistrital/cumplidos_mid
source .env && go run main.go
# Confirmar: GET http://localhost:8101/v1/contratos_contratista/1030672927

# 3. MF (Angular 22)
cd ~/go/src/github.com/udistrital/cumplidos_mf
npm start
# Confirmar: http://localhost:4210/gestion-contratista/detalle-soporte/94271
```

### Opción B: con Root (para probar la integración completa)

Requiere que el MF esté registrado en el Root. Consultar INTEGRACION.md § 5.

```bash
# 4. Root (además de los tres anteriores) — MF con serve:single-spa, no npm start
cd ~/go/src/github.com/udistrital/cumplidos_mf
npm run serve:single-spa   # UMD — necesario para montarse en el Root

cd ~/go/src/github.com/udistrital/cumplidos_root_mf
npm start
# Abrir http://localhost:4200 con VPN activa
# Cargar Core desde pruebas vía import-map-overrides en el browser:
#   @udistrital/core-mf → https://pruebascoreclientes.portaloas.udistrital.edu.co/main.js
```

---

## Rutas disponibles

| URL | Componente | Notas |
|---|---|---|
| `http://localhost:4210/gestion-contratista/contratos` | ContratosComponent | Empty state hasta desbloquear financiera_jbpm |
| `http://localhost:4210/gestion-contratista/detalle-soporte/94271` | DetalleSoporteComponent | Estado CD — modo editable |
| `http://localhost:4210/gestion-contratista/detalle-soporte/94269` | DetalleSoporteComponent | Estado AS — solo lectura |

---

## Problemas conocidos en WSL1

### Cache Angular

Si después de crear o modificar un componente la ruta muestra contenido viejo:

```bash
rm -rf .angular/cache && npm start
```

Causa: `angular-compiler.db` conserva el output compilado incluso cuando el fuente
cambió, porque los timestamps de inotify son poco confiables en WSL1.

### lsof no ve sockets de red

`lsof -ti:PORT` siempre devuelve vacío en WSL1 — no puede listar sockets de red.
`kill $(lsof -ti:8101)` **no mata** el servidor Go; solo mata el proceso `go run`
padre, dejando el binario compilado hijo (`/tmp/go-buildXXX/b001/exe/main`) corriendo.

Para matar todos los procesos de un servicio Go, usar el directorio de trabajo:

```bash
# Reemplazar /ruta/al/servicio con el path absoluto
kill $(for pid in $(ls /proc | grep -E '^[0-9]+$'); do
  [ "$(readlink -f /proc/$pid/cwd 2>/dev/null)" = "/ruta/al/servicio" ] && echo $pid
done) 2>/dev/null
```

`levantar-entorno.sh` ya implementa esta lógica con `kill_by_cwd`.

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
- MID responde para `documentos_pago_mensual` (fix `Documento==0` aplicado en rama
  `local/entorno-pruebas`). `documento_crud` se llama via VPN directa (`pruebasapi:8094`) sin token.
- Pago sin soportes (ej. 94271 vacío) → 200 con `Data:null`. Pago con soportes → 200 con lista.

---

## Servicios del bus WSO2 relevantes

Bus: `http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services`

Servicios confirmados (al 2024-10):
- `administrativa_pruebas` — contratos y dependencias sin auth; funciona con VPN
- `financiera` — existe pero `ORA-00942` en pruebas
- `financiera_produccion` — timeout
- (hay más servicios; consultar la raíz `/services` para la lista completa)
