# Usuarios de prueba por rol — cumplidos_mf

Resultado de consultar `pgtst.udistritaloas.edu.co` → base `udistrital_administrativa`, schema `cumplidos`.
Actualizar cada vez que cambien contratos o pagos relevantes en el entorno de pruebas.

---

## Resumen rápido

| Rol | Documento | Por qué es el mejor candidato |
|---|---|---|
| CONTRATISTA (amplio) | `1014294957` | 6 estados: AP, AS, CD, PRS, RO, RS; vigencia 2024 — contratos filtrados por 2 años (ver §7) |
| CONTRATISTA (seguro) | `1023026828` | 4 estados: AP, AS, CD, RO; contratos vigencia 2025 (pasa filtro sin duda) |
| CONTRATISTA (conocido) | `1030672927` | 3 estados: CD, PRS, AS; contrato 302/2025 — pagos 94271 CD, 94269 AS, 94270 PRS |
| SUPERVISOR | `79777053` | `dependencias_supervisor` devuelve DEP626 (OAS); pago 94270 está en PRS esperando a este supervisor |
| ORDENADOR DEL GASTO | `79777053` | `dependencias_sic` devuelve 14 dependencias — ES el ordenador del gasto en SIC |

> `79671115` es **solo supervisor** (PRO196 Maestría en Ing. Industrial) — ver nota de roles.

---

## Conexión a la base

```bash
# No hay psql instalado en la máquina de desarrollo.
# Usar psycopg2 con Python (disponible en el entorno).
# Credenciales en cumplidos_crud/.env — cargar antes: source ~/go/src/github.com/udistrital/cumplidos_crud/.env
python3 - <<'EOF'
import psycopg2, os

conn = psycopg2.connect(
    host="pgtst.udistritaloas.edu.co",
    port=5432,
    dbname="udistrital_administrativa",
    user="desarrollooas",
    password=os.environ["CUMPLIDOS_CRUD_PGPASS"]
)
cur = conn.cursor()
# --- queries aquí ---
conn.close()
EOF
```

> El MCP postgres integrado en Claude Code apunta a `udistrital_academica` (base del SGA),
> no a `udistrital_administrativa`. Usar Python para estas consultas.

---

## Consultas usadas

### 1 — Estados disponibles por contratista

```sql
SELECT
    pm.documento_persona_id,
    epm.codigo_abreviacion AS estado,
    COUNT(*) AS pagos,
    MIN(pm.vigencia_contrato) AS vig_min,
    MAX(pm.vigencia_contrato) AS vig_max
FROM cumplidos.pago_mensual pm
JOIN cumplidos.estado_pago_mensual epm ON epm.id = pm.estado_pago_mensual_id
GROUP BY pm.documento_persona_id, epm.codigo_abreviacion
ORDER BY COUNT(*) DESC, pm.documento_persona_id;
```

**Resultado parcial (contratistas con más variedad de estados):**

```
documento        estado  pagos  vig_min  vig_max
1014294957       AP          2    2024     2024
1014294957       AS         12    2024     2024
1014294957       CD          1    2024     2024
1014294957       PRS         3    2024     2024
1014294957       RO          1    2024     2024
1014294957       RS          3    2024     2024

1023026828       AP          1    2025     2025
1023026828       AS          2    2025     2025
1023026828       CD          1    2025     2025
1023026828       RO          1    2025     2025

1030672927       AS          1    2025     2025
1030672927       CD          1    2025     2025
1030672927       PRS         1    2025     2025
```

### 2 — Pagos en PRS con supervisor identificable

```sql
SELECT
    pm.id AS pago_id,
    pm.documento_persona_id,
    pm.documento_responsable_id,
    epm.codigo_abreviacion AS estado,
    pm.vigencia_contrato AS vigencia
FROM cumplidos.pago_mensual pm
JOIN cumplidos.estado_pago_mensual epm ON epm.id = pm.estado_pago_mensual_id
WHERE epm.codigo_abreviacion = 'PRS'
ORDER BY pm.vigencia_contrato DESC
LIMIT 20;
```

**Resultado relevante (vigencia 2025):**

```
pago_id  contratista    responsable  estado  vigencia
94270    1030672927     79777053     PRS     2025
```

### 3 — Pagos en AS con responsable identificable

```sql
SELECT
    pm.documento_responsable_id,
    epm.codigo_abreviacion AS estado,
    COUNT(*) AS pagos,
    MIN(pm.vigencia_contrato) AS vig_min,
    MAX(pm.vigencia_contrato) AS vig_max
FROM cumplidos.pago_mensual pm
JOIN cumplidos.estado_pago_mensual epm ON epm.id = pm.estado_pago_mensual_id
WHERE epm.codigo_abreviacion IN ('AS', 'AP')
GROUP BY pm.documento_responsable_id, epm.codigo_abreviacion
ORDER BY MAX(pm.vigencia_contrato) DESC, COUNT(*) DESC;
```

**Nota**: `documento_responsable_id` en estado AS es el SUPERVISOR que aprobó,
NO el ordenador del gasto. El ordenador se determina por `dependencias_sic`.

**Resultado relevante (vigencia 2024-2025):**

```
responsable   estado  pagos  vig_min  vig_max
79671115      AS          2    2025     2025
265313        AP          4    2024     2024
265313        AS         18    2024     2024
79777053      PRS         1    2025     2025
```

### 4 — Verificación de persona multi-rol

```sql
SELECT
    pm.documento_persona_id AS doc,
    COUNT(DISTINCT pm.id) AS pagos_propios,
    (SELECT COUNT(*) FROM cumplidos.pago_mensual pm2
     WHERE pm2.documento_responsable_id = pm.documento_persona_id) AS pagos_donde_es_responsable
FROM cumplidos.pago_mensual pm
GROUP BY pm.documento_persona_id
HAVING (SELECT COUNT(*) FROM cumplidos.pago_mensual pm2
        WHERE pm2.documento_responsable_id = pm.documento_persona_id) > 0;
```

**Resultado:**

```
doc           pagos_propios  pagos_donde_es_responsable
1014294957              22                           25
```

`1014294957` es contratista EN sus propios pagos Y figura como responsable en 25 pagos de otros.

### 5 — Filtro de 2 años (resultado ejecutado 2026-11-18)

**Hallazgo**: la tabla `gestion_contractual.contrato_general` en pgtst no tiene
`fecha_fin` poblada (campo = NULL en casi todos los registros). La fecha de fin de
contrato la obtiene el MID desde el CRUD de `gestion_contractual` vía API, no desde
esta tabla directamente.

Pagos de 1014294957 en `cumplidos.pago_mensual`:

```
Contrato  Vig   Meses con pagos
3022      2024  5, 6, 7, 8, 9, 10, 11, 12  ← actividad hasta dic-2024
3023      2024  4, 5, 6, 7, 8, 9, 10, 11, 12
3024      2024  4, 9, 10, 11, 12
3028      2024  9 (duplicado), 9
3029      2024  4
```

**Resultado real** (ver §7): `contratos_contratista/1014294957` devuelve `Data: null`
— todos los contratos de 2024 tienen `fecha_fin` anterior al corte 2024-11-18 según
los datos que reporta `administrativa_jbpm`. Este contratista NO sirve para probar
la lista de contratos; sí sirve para acceder directamente a pagos por id.

**Recomendación**: para pruebas que necesiten certeza en la lista de contratos,
usar `1023026828` (vigencia 2025, siempre pasa). Usar `1014294957` para cobertura
de estados en la pantalla de detalle.

### 7 — Resultado real de contratos_contratista (ejecutado 2026-11-18, MID local/entorno-pruebas)

```bash
curl http://localhost:8101/v1/contratos_contratista/1014294957
curl http://localhost:8101/v1/contratos_contratista/1023026828
curl http://localhost:8101/v1/contratos_contratista/1030672927
curl http://localhost:8101/v1/solicitudes_ordenador_contratistas/informacion_ordenador/302/2025
```

**Resultados:**

```
1014294957  → Data: null  (contratos 2024 filtrados — fecha_fin < 2024-11-18 en administrativa_jbpm)

1023026828  → 2 entradas (contrato 305/2025, dos CDPs):
              CDP 10/2025  FechaFin: 2026-02-02  Supervisor: 79777053  DEP: OAS
              CDP 350/2025 FechaFin: 2025-10-02  Supervisor: 79777053  DEP: OAS
              NumeroRp: "" (pasa con fix local del MID)

1030672927  → 1 entrada (contrato 302/2025):
              CDP 371/2025 FechaFin: 2025-10-06  Supervisor: 79777053  DEP: OAS
              NumeroRp: "" (pasa con fix local del MID)

informacion_ordenador/302/2025  → 502 (contrato_elaborado devuelve XML vacío en pruebas →
                                  panic en index de slice de FechaRegistro → 502)
```

**Notas:**
- El fix local (`cumplidos_mid/local/entorno-pruebas`) incluye contratos con `NumeroRp=""`
  en lugar de descartarlos. Sin este fix, los tres contratistas devuelven vacío.
- `informacion_ordenador/302/2025` falla porque `contrato_elaborado/302/2025` devuelve XML
  vacío en el WSO2 bus de pruebas — no es un problema de token.
- El ordenador sí es resolvible vía `contrato/302/2025` (funciona) + `agora/ordenadores`:
  **12550145 (ELVERTH SANTOS ROMERO, Vicerrector Administrativo y Financiero)** (ver §8).

---

### 6 — Verificación de supervisor y ordenador (ejecutado 2026-11-18)

```bash
BASE="http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services/administrativa_pruebas"

# Supervisor: qué dependencias supervisa cada documento
curl "${BASE}/dependencias_supervisor/79777053"
curl "${BASE}/dependencias_supervisor/79671115"
curl "${BASE}/dependencias_supervisor/99999999"   # doc inexistente

# Ordenador: qué dependencias puede ordenar (SIC)
curl "${BASE}/dependencias_sic/79777053"
curl "${BASE}/dependencias_sic/79671115"
curl "${BASE}/dependencias_sic/99999999"
```

**Resultados:**

```
dependencias_supervisor/79777053 → DEP626 (OFICINA ASESORA DE TECNOLOGÍAS E INFORMACIÓN)
dependencias_supervisor/79671115 → PRO196 (MAESTRIA EN INGENIERIA INDUSTRIAL)
dependencias_supervisor/99999999 → <dependencias/> (vacío — discrimina correctamente)

dependencias_sic/79777053 → 14 dependencias, incluye VICERECTORIA ADMINISTRATIVA Y
                             FINANCIERA, FACULTAD DE INGENIERIA, BIENESTAR UNIVERSITARIO...
dependencias_sic/79671115 → <DependenciasSic/> (vacío — NO es ordenador del gasto en SIC)
dependencias_sic/99999999 → <DependenciasSic/> (vacío)
```

---

## Detalle por rol (actualizado 2026-11-18)

### CONTRATISTA

**Mejor para cobertura de estados: `1014294957`**
- Pagos en AP, AS, CD, PRS, RO, RS (6 estados)
- Vigencia 2024 — contratos filtrados (resultado real: Data: null — ver §7); útil solo para acceder a pagos por id

**Mejor para estabilidad: `1023026828`**
- Estados: AP, AS, CD, RO; vigencia 2025 — siempre pasa el filtro 2 años

**Contratista conocido del entorno local: `1030672927`**
- Pagos 94271 (CD) y 94269 (AS) documentados; 94270 en PRS esperando revisión
- DEV_DOCUMENTO_OVERRIDE apunta a este por defecto

### SUPERVISOR

**Documento: `79777053`** — Jefe de Oficina Asesora de Tecnologías e Información
- Supervisiona DEP626 (OAS) según `dependencias_supervisor`
- Pago 94270 en PRS, contrato 302/2025, contratista 1030672927 — lo está esperando

### ORDENADOR DEL GASTO

**Ordenador del contrato 302/2025: `12550145`** — ELVERTH SANTOS ROMERO, Vicerrector Administrativo y Financiero
- Obtenido de `administrativa_pruebas/contrato/302/2025` → OrdenadorGasto.Id=97919 →
  `agora/ordenadores/?query=IdOrdenador:97919` → Documento=12550145 (ver §8)
- Período vigente: 2024-10-26 a 2026-12-31

**Documento: `79777053`** — acreditado como ordenador en SIC, pero NO ordenador de 302/2025
- `dependencias_sic` devuelve 14 dependencias — puede actuar como ordenador para sus dependencias
- Para probar flujos independientes de supervisor y ordenador se necesitarían dos sesiones

**Documento: `79671115`** — Vicerrector Administrativo y Financiero
- ES supervisor (PRO196 en `dependencias_supervisor`) — 2 pagos AS vigencia 2025
- NO es ordenador del gasto (`dependencias_sic` devuelve vacío)
- Útil para probar el rol SUPERVISOR por una dependencia diferente a OAS

**Por qué el CLAUDE.md anterior decía que 79671115 "sirve ambos roles":**
Ese candidato se seleccionó porque aparecía como `documento_responsable_id` en pagos
en estado AS. Ese campo registra al supervisor que APROBÓ el pago, no al ordenador.
La verificación real del rol ordenador usa `/dependencias_sic`, y para 79671115 ese
endpoint devuelve vacío.

---

## Estado de los endpoints con estos datos

| Endpoint | Documento | Resultado esperado |
|---|---|---|
| `GET contratos_contratista/:doc` | `1030672927` | Lista con contrato 302/2025 — requiere fix local MID (`local/entorno-pruebas`, NumeroRp="") |
| `GET contratos_contratista/:doc` | `1023026828` | Lista con 2 entradas de contrato 305/2025 (FechaFin 2026-02-02 y 2025-10-02) |
| `GET contratos_contratista/:doc` | `1014294957` | Vacío — contratos 2024 filtrados por fecha_fin < 2024-11-18 |
| `GET pago_mensual/:id` | id=94271 | Pago en CD (editable) |
| `GET pago_mensual/:id` | id=94269 | Pago en AS (solo lectura) |
| `GET pago_mensual/:id` | id=94270 | Pago en PRS (esperando a supervisor 79777053) |
| `administrativa_jbpm/dependencias_supervisor/:doc` | `79777053` | `[DEP626]` OFICINA ASESORA DE TECNOLOGÍAS E INFORMACIÓN |
| `administrativa_jbpm/dependencias_supervisor/:doc` | `79671115` | `[PRO196]` MAESTRIA EN INGENIERIA INDUSTRIAL |
| `administrativa_jbpm/dependencias_supervisor/:doc` | `99999999` | vacío — discrimina correctamente |
| `administrativa_jbpm/dependencias_sic/:doc` | `79777053` | 14 dependencias — es ordenador en SIC |
| `administrativa_jbpm/dependencias_sic/:doc` | `79671115` | vacío — no es ordenador en SIC |
| `informacion_ordenador/302/2025` | — | 502 — `contrato_elaborado/302/2025` devuelve vacío en pruebas |

---

### 8 — Ordenador del gasto de 302/2025 (ejecutado 2026-11-18)

```bash
BASE_WSO2="http://busservicios.intranetoas.udistrital.edu.co:8282/wso2eiserver/services/administrativa_pruebas"
BASE_AGORA="http://pruebasapi.intranetoas.udistrital.edu.co:8104/v1"

curl "${BASE_WSO2}/contrato/302/2025"
# → <ordenador_gasto><id>97919</id><nombre_ordenador>ELVERTH SANTOS ROMERO</nombre_ordenador>
#     <rol_ordenador>VICERRECTOR ADMINISTRATIVO Y FINANCIERO</rol_ordenador></ordenador_gasto>

curl "${BASE_AGORA}/ordenadores/?query=IdOrdenador:97919"
# → Documento: 12550145, Nombre: ELVERTH SANTOS ROMERO
#   Período vigente: 2024-10-26 → 2026-12-31
```

**Resultado:** el ordenador del gasto del contrato 302/2025 es **`12550145`** (Vicerrector A&F).
`79777053` (supervisor/jefe OAS) no es el ordenador de este contrato.

**Por qué `informacion_ordenador/302/2025` da 502:**
El endpoint llama a `contrato_elaborado/302/2025` (WSO2 bus) → retorna XML vacío en pruebas →
el MID intenta `strings.Split(FechaRegistro, "+")` sobre string vacío → index out of range → panic → 502.
No es un problema de token; es un dato ausente en `contrato_elaborado` para este contrato en pgtst.

**Estado de financiera_jbpm (verificado con token 2026-11-18):**
- Gateway `autenticacion.../apioas/administrativa_jbpm/v1/contrato/302/2025` → **504 timeout**
  (el MID usa correctamente el bus WSO2 directo para administrativa_jbpm).
- Gateway `autenticacion.../apioas/financiera_jbpm/v1/cdprp/371/2025/01` → **404 "No matching resource"**
  (el servicio no está publicado con esa ruta en el gateway).
- WSO2 bus `financiera_pruebas/cdprp/371/2025/01` → ORA-00942 (tabla ausente en schema pgtst).
- El MID no reenvía el Bearer del usuario: `getJsonWSO2Test()` solo añade `Accept: application/json`.
  Pasarle el token al MID no resuelve nada.
- **Acción real pendiente**: solicitar a la oficina la URL correcta del servicio financiero, o
  arreglar el schema de pruebas en WSO2 bus.
