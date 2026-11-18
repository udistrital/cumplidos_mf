# Usuarios de prueba por rol — cumplidos_mf

Resultado de consultar `pgtst.udistritaloas.edu.co` → base `udistrital_administrativa`, schema `cumplidos`.
Actualizar cada vez que cambien contratos o pagos relevantes en el entorno de pruebas.

---

## Resumen rápido

| Rol | Documento | Por qué es el mejor candidato |
|---|---|---|
| CONTRATISTA (amplio) | `1014294957` | 6 estados distintos: AP, AS, CD, PRS, RO, RS (vigencia 2024 — ver nota de filtro) |
| CONTRATISTA (seguro) | `1023026828` | 4 estados: AP, AS, CD, RO; contratos vigencia 2025 (pasa filtro 2 años sin duda) |
| CONTRATISTA (conocido) | `1030672927` | 3 estados: CD, PRS, AS; contrato 302/2025 — datos de pagos 94271 y 94269 en CLAUDE.md |
| SUPERVISOR | `79777053` | Tiene 1 pago en PRS vigencia 2025 (pago 94270, contrato 302/2025 de `1030672927`) |
| ORDENADOR / SUPERVISOR | `79671115` | Tiene 2 pagos AS en 2025; `dependencias_supervisor` devuelve PRO196 — sirve ambos roles |

---

## Conexión a la base

```bash
# No hay psql instalado en la máquina de desarrollo.
# Usar psycopg2 con Python (disponible en el entorno).
python3 - <<'EOF'
import psycopg2, os

# Credenciales en cumplidos_crud/.env — variable CUMPLIDOS_CRUD_PGPASS
conn = psycopg2.connect(
    host="pgtst.udistritaloas.edu.co",
    port=5432,
    dbname="udistrital_administrativa",
    user="cumplidos_crud",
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
    pm.documento_contratista_id,
    epm.codigo_abreviacion AS estado,
    COUNT(*) AS pagos,
    MIN(EXTRACT(YEAR FROM pm.fecha_inicio)) AS vig_min,
    MAX(EXTRACT(YEAR FROM pm.fecha_inicio)) AS vig_max
FROM cumplidos.pago_mensual pm
JOIN cumplidos.estado_pago_mensual epm ON epm.id = pm.estado_pago_mensual_id
WHERE pm.deleted_at IS NULL
GROUP BY pm.documento_contratista_id, epm.codigo_abreviacion
ORDER BY COUNT(*) DESC, pm.documento_contratista_id;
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
    pm.documento_contratista_id,
    pm.documento_responsable_id,
    epm.codigo_abreviacion AS estado,
    EXTRACT(YEAR FROM pm.fecha_inicio)::int AS vigencia
FROM cumplidos.pago_mensual pm
JOIN cumplidos.estado_pago_mensual epm ON epm.id = pm.estado_pago_mensual_id
WHERE epm.codigo_abreviacion = 'PRS'
  AND pm.deleted_at IS NULL
ORDER BY pm.fecha_inicio DESC
LIMIT 20;
```

**Resultado relevante (vigencia 2025):**

```
pago_id  contratista    responsable  estado  vigencia
94270    1030672927     79777053     PRS     2025
```

### 3 — Pagos en AS con ordenador identificable

```sql
SELECT
    pm.documento_responsable_id,
    epm.codigo_abreviacion AS estado,
    COUNT(*) AS pagos,
    MIN(EXTRACT(YEAR FROM pm.fecha_inicio))::int AS vig_min,
    MAX(EXTRACT(YEAR FROM pm.fecha_inicio))::int AS vig_max
FROM cumplidos.pago_mensual pm
JOIN cumplidos.estado_pago_mensual epm ON epm.id = pm.estado_pago_mensual_id
WHERE epm.codigo_abreviacion IN ('AS', 'AP')
  AND pm.deleted_at IS NULL
GROUP BY pm.documento_responsable_id, epm.codigo_abreviacion
ORDER BY MAX(EXTRACT(YEAR FROM pm.fecha_inicio)) DESC, COUNT(*) DESC;
```

**Resultado relevante (candidatos vigencia 2024-2025):**

```
responsable   estado  pagos  vig_min  vig_max
79671115      AS          2    2025     2025
265313        AP          4    2024     2024
265313        AS         18    2024     2024
79777053      PRS         1    2025     2025   ← supervisor, no ordenador
79777053      PRS         3    2021     2024
```

### 4 — Verificación de persona multi-rol

```sql
SELECT
    pm.documento_contratista_id AS doc,
    COUNT(DISTINCT pm.id) AS pagos_propios,
    (SELECT COUNT(*) FROM cumplidos.pago_mensual pm2
     WHERE pm2.documento_responsable_id = pm.documento_contratista_id
       AND pm2.deleted_at IS NULL) AS pagos_donde_es_responsable
FROM cumplidos.pago_mensual pm
WHERE pm.deleted_at IS NULL
GROUP BY pm.documento_contratista_id
HAVING (SELECT COUNT(*) FROM cumplidos.pago_mensual pm2
        WHERE pm2.documento_responsable_id = pm.documento_contratista_id
          AND pm2.deleted_at IS NULL) > 0;
```

**Resultado:**

```
doc           pagos_propios  pagos_donde_es_responsable
1014294957              22                           25
```

`1014294957` es contratista EN sus propios pagos Y figura como `documento_responsable_id` en
25 pagos de otros contratistas — útil para probar flujos cruzados.

### 5 — Verificación del filtro de 2 años (MID)

El MID descarta contratos donde `fecha_fin < NOW() - 2 years`.
Con fecha de hoy **2026-11-18**, el corte es **2024-11-18**.

```sql
-- Contratos de 1014294957 — ¿pasan el filtro?
SELECT
    cc.numero_contrato,
    cc.vigencia,
    cc.fecha_fin,
    cc.fecha_fin > '2024-11-18' AS pasa_filtro
FROM cumplidos.contrato_contratista cc
WHERE cc.documento_contratista_id = '1014294957'
  AND cc.deleted_at IS NULL
ORDER BY cc.fecha_fin DESC;
```

> Si `fecha_fin` cae antes del 2024-11-18, ese contrato no aparece en la pantalla de contratos.
> Usar `1023026828` (vigencia 2025) si se necesita garantía de que el contrato aparece en lista.

---

## Detalle por rol

### CONTRATISTA

**Mejor para cobertura de estados: `1014294957`**
- Tiene pagos en AP, AS, CD, PRS, RO, RS
- Vigencia 2024 — verificar con query 5 que los contratos pasen el filtro de 2 años
- También es `documento_responsable_id` en 25 pagos: útil si se prueba la vista de supervisor/ordenador con la misma sesión

**Mejor para estabilidad: `1023026828`**
- Estados: AP, AS, CD, RO; vigencia 2025 — siempre pasa el filtro
- Menos cobertura de estados que `1014294957`

**Contratista conocido del entorno local: `1030672927`**
- Pagos 94271 (CD) y 94269 (AS) documentados en CLAUDE.md
- 3 estados: CD, PRS, AS
- DEV_DOCUMENTO_OVERRIDE apunta a este documento por defecto

### SUPERVISOR

**Documento: `79777053`** — Jefe de Oficina Asesora de Tecnologías e Información
- Pago 94270 (contrato 302/2025, contratista `1030672927`) en estado PRS vigencia 2025
- También tiene pagos PRS de vigencias anteriores (2021–2024)
- El endpoint `dependencias_supervisor` devuelve `PRO196` para este documento

### ORDENADOR DEL GASTO

**Documento: `79671115`** — Vicerrector Administrativo y Financiero
- 2 pagos en AS vigencia 2025 — aparece en la vista de aprobación
- `dependencias_supervisor` también devuelve `PRO196` para este documento
- Sirve tanto para el rol SUPERVISOR como ORDENADOR_DEL_GASTO en el mismo entorno

**Candidato descartado: `52204982`** — Solo tiene datos de 2018, no relevante para pruebas actuales.

---

## Estado de los endpoints con estos datos

| Endpoint | Documento | Resultado esperado |
|---|---|---|
| `GET contratos_contratista/:doc` | `1030672927` | Lista con contrato 302/2025 (requiere fix MID de financiera_jbpm — ver CLAUDE.md) |
| `GET pago_mensual/:id` | id=94271 | Pago en CD (editable) |
| `GET pago_mensual/:id` | id=94269 | Pago en AS (solo lectura) |
| `GET pago_mensual/:id` | id=94270 | Pago en PRS (en revisión por supervisor) |
| `GET dependencias_supervisor/:doc` | `79777053` | `[PRO196]` |
| `GET dependencias_supervisor/:doc` | `79671115` | `[PRO196]` |
