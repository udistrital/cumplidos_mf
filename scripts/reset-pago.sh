#!/bin/bash
# reset-pago.sh — Resetea el estado de un pago mensual (solo para testing local)
#
# Uso:
#   ./scripts/reset-pago.sh <pago_id> <codigo_abreviacion> [responsable_doc]
#   ./scripts/reset-pago.sh --list <codigo_abreviacion>
#
# Estados válidos: CD, PRS, AS, AP, RS, RO
# Para PRS: responsable_doc = documento del supervisor (obligatorio)
# Para AS, AP: responsable_doc = documento del ordenador (obligatorio)
# Para CD, RS, RO: se usa DocumentoPersonaId del pago (contratista)

CRUD_URL="http://localhost:8100/v1"

usage() {
  cat >&2 <<EOF
Uso:
  $0 <pago_id> <codigo_abreviacion> [responsable_doc]
  $0 --list <codigo_abreviacion>

Estados: CD, PRS, AS, AP, RS, RO
  PRS       → responsable_doc = supervisor  (obligatorio)
  AS, AP    → responsable_doc = ordenador   (obligatorio)
  CD, RS, RO → se usa el DocumentoPersonaId del pago
EOF
  exit 1
}

get_json() {
  local url="$1"
  local body
  if ! body=$(curl -sf "$url"); then
    echo "ERROR: GET $url falló" >&2
    exit 1
  fi
  echo "$body"
}

# ── Modo lista ────────────────────────────────────────────────────────────────

list_pagos() {
  local code="$1"
  echo "Pagos en estado ${code}:"
  local body
  body=$(get_json "${CRUD_URL}/pago_mensual/?query=EstadoPagoMensualId.CodigoAbreviacion:${code}&limit=-1")
  echo "$body" | python3 -c "
import sys, json
data = json.load(sys.stdin)
pagos = data['Data'] if isinstance(data, dict) and 'Data' in data else data
if not isinstance(pagos, list):
    pagos = [pagos]
found = [p for p in pagos if p.get('Id')]
if not found:
    print('  (sin resultados)')
    sys.exit(0)
for p in found:
    est = p.get('EstadoPagoMensualId') or {}
    est_code = est.get('CodigoAbreviacion', '?') if isinstance(est, dict) else '?'
    print(f\"  id={p.get('Id'):<8} contrato={p.get('NumeroContrato','?'):<12} mes={int(p.get('Mes') or 0):<4} vig={int(p.get('VigenciaContrato') or 0)}  doc={p.get('DocumentoPersonaId','?')}  estado={est_code}\")
"
}

# ── Modo reset ────────────────────────────────────────────────────────────────

reset_pago() {
  local pago_id="$1"
  local target_code="$2"
  local responsable_doc="$3"
  local cargo_responsable

  case "$target_code" in
    CD|RS|RO) cargo_responsable="CONTRATISTA" ;;
    PRS)      cargo_responsable="SUPERVISOR" ;;
    AS|AP)    cargo_responsable="ORDENADOR" ;;
    *)
      echo "ERROR: código '$target_code' no válido. Usa: CD, PRS, AS, AP, RS, RO" >&2
      exit 1
      ;;
  esac

  case "$target_code" in
    PRS)
      if [ -z "$responsable_doc" ]; then
        echo "ERROR: Para PRS indica el documento del supervisor como tercer argumento." >&2
        exit 1
      fi
      ;;
    AS|AP)
      if [ -z "$responsable_doc" ]; then
        echo "ERROR: Para $target_code indica el documento del ordenador como tercer argumento." >&2
        exit 1
      fi
      ;;
  esac

  # 1. Buscar id numérico del estado
  echo "Buscando estado ${target_code}..."
  local estado_body estado_id
  estado_body=$(get_json "${CRUD_URL}/estado_pago_mensual/?query=CodigoAbreviacion:${target_code}&limit=1")
  estado_id=$(echo "$estado_body" | python3 -c "
import sys, json
data = json.load(sys.stdin)
pagos = data['Data'] if isinstance(data, dict) and 'Data' in data else data
if isinstance(pagos, list): pagos = pagos[0]
val = pagos.get('Id')
if not val:
    print('no encontrado', file=sys.stderr)
    sys.exit(1)
print(val)
") || { echo "ERROR: estado '$target_code' no encontrado" >&2; exit 1; }
  echo "  ${target_code} → id=${estado_id}"

  # 2. Leer el pago actual
  echo "Leyendo pago ${pago_id}..."
  local pago_body pago_data
  pago_body=$(get_json "${CRUD_URL}/pago_mensual/${pago_id}")
  pago_data=$(echo "$pago_body" | python3 -c "
import sys, json
data = json.load(sys.stdin)
pago = data['Data'] if isinstance(data, dict) and 'Data' in data else data
if isinstance(pago, list): pago = pago[0]
if not pago.get('Id'):
    print('no encontrado', file=sys.stderr)
    sys.exit(1)
print(json.dumps(pago))
") || { echo "ERROR: pago ${pago_id} no encontrado" >&2; exit 1; }

  local doc_persona numero_contrato vigencia mes ano numero_cdp vigencia_cdp
  doc_persona=$(echo "$pago_data"     | python3 -c "import sys,json; print(json.load(sys.stdin)['DocumentoPersonaId'])")
  numero_contrato=$(echo "$pago_data" | python3 -c "import sys,json; print(json.load(sys.stdin)['NumeroContrato'])")
  vigencia=$(echo "$pago_data"        | python3 -c "import sys,json; print(int(json.load(sys.stdin)['VigenciaContrato']))")
  mes=$(echo "$pago_data"             | python3 -c "import sys,json; print(int(json.load(sys.stdin)['Mes']))")
  ano=$(echo "$pago_data"             | python3 -c "import sys,json; print(int(json.load(sys.stdin)['Ano']))")
  numero_cdp=$(echo "$pago_data"      | python3 -c "import sys,json; print(json.load(sys.stdin).get('NumeroCDP') or '')")
  vigencia_cdp=$(echo "$pago_data"    | python3 -c "import sys,json; print(int(json.load(sys.stdin).get('VigenciaCDP') or 0))")

  echo "  Contratista: ${doc_persona}, Contrato: ${numero_contrato}/${vigencia}, Mes: ${mes}, Año: ${ano}"

  # Para CD/RS/RO: responsable_doc = contratista
  if [ -z "$responsable_doc" ]; then
    responsable_doc="$doc_persona"
  fi
  echo "  → Estado destino: ${target_code}, Responsable: ${responsable_doc} (${cargo_responsable})"

  # 3. Construir y enviar PUT
  local now
  now=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  local body
  body=$(python3 -c "
import json
print(json.dumps({
  'Pago': {
    'Id': ${pago_id},
    'NumeroContrato': '${numero_contrato}',
    'VigenciaContrato': ${vigencia},
    'Mes': ${mes},
    'Ano': ${ano},
    'DocumentoPersonaId': '${doc_persona}',
    'EstadoPagoMensualId': {'Id': ${estado_id}},
    'DocumentoResponsableId': '${responsable_doc}',
    'CargoResponsable': '${cargo_responsable}',
    'FechaModificacion': '${now}',
    'NumeroCDP': '${numero_cdp}',
    'VigenciaCDP': ${vigencia_cdp}
  },
  'CargoEjecutor': 'SCRIPT_RESET',
  'DocumentoEjecutor': '${responsable_doc}'
}))
")

  echo "Aplicando cambio de estado..."
  if curl -sf -X PUT \
      -H "Content-Type: application/json" \
      -d "$body" \
      "${CRUD_URL}/pago_mensual/${pago_id}" > /dev/null; then
    echo "OK — pago ${pago_id} → ${target_code} (responsable: ${responsable_doc})"
  else
    echo "ERROR: PUT /pago_mensual/${pago_id} falló" >&2
    exit 1
  fi
}

# ── Main ──────────────────────────────────────────────────────────────────────

if [ "$1" = "--list" ]; then
  [ -z "$2" ] && usage
  list_pagos "$2"
elif [ $# -ge 2 ]; then
  if [[ ! "$1" =~ ^[0-9]+$ ]]; then
    echo "ERROR: pago_id debe ser un número entero positivo (recibido: '${1}')" >&2
    exit 1
  fi
  reset_pago "$1" "$2" "$3"
else
  usage
fi
