#!/usr/bin/env bash
# levantar-entorno.sh — arranca los cuatro servicios de cumplidos
# Logs en /tmp/cumplidos-{servicio}.log
# Uso: bash levantar-entorno.sh

BASE="$HOME/go/src/github.com/udistrital"
LOG="/tmp"

echo "=== cumplidos — arranque del entorno ==="
echo ""

# 1. Verificar VPN
echo "→ Verificando VPN (intranetoas.udistrital.edu.co)..."
if nc -zw3 busservicios.intranetoas.udistrital.edu.co 8282 2>/dev/null; then
  echo "  OK — VPN activa"
else
  echo ""
  echo "  ADVERTENCIA: no se puede alcanzar busservicios.intranetoas.udistrital.edu.co:8282"
  echo "  El MID necesita VPN para administrativa_jbpm."
  echo "  El CRUD necesita VPN para la base de datos de pruebas."
  echo "  Continúa bajo tu propio riesgo (Ctrl+C para cancelar)..."
  sleep 4
fi

# 2. Cargar nvm y activar Node 22
echo ""
echo "→ Activando Node.js 22.23.5 vía nvm..."
export NVM_DIR="$HOME/.nvm"
# shellcheck source=/dev/null
source "$NVM_DIR/nvm.sh"
nvm use 22.23.5
echo "  Node: $(node --version)  |  npm: $(npm --version)"

# 3. Liberar servicios previos
# lsof -ti:PORT no funciona en WSL1 (no ve sockets de red).
# Se mata por directorio de trabajo — cubre tanto el proceso go run como el
# binario compilado hijo que Beego/Go spawean en /tmp/go-buildXXX.
echo ""
echo "→ Liberando servicios previos (por directorio)..."
kill_by_cwd() {
  local dir="$1" label="$2"
  local pids
  pids=$(for pid in $(ls /proc 2>/dev/null | grep -E '^[0-9]+$'); do
    cwd=$(readlink -f /proc/"$pid"/cwd 2>/dev/null) || continue
    [ "$cwd" = "$dir" ] && echo "$pid"
  done)
  if [ -n "$pids" ]; then
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null && echo "  $label: PIDs $pids terminados" || true
  fi
}
kill_by_cwd "$BASE/cumplidos_crud"     "cumplidos_crud"
kill_by_cwd "$BASE/cumplidos_mid"      "cumplidos_mid"
kill_by_cwd "$BASE/cumplidos_mf"       "cumplidos_mf"
kill_by_cwd "$BASE/cumplidos_root_mf"  "cumplidos_root_mf"
sleep 2

# 4. cumplidos_crud — puerto 8100
echo ""
echo "→ cumplidos_crud (8100)..."
if [ ! -f "$BASE/cumplidos_crud/.env" ]; then
  echo "  ADVERTENCIA: no existe $BASE/cumplidos_crud/.env"
fi
(cd "$BASE/cumplidos_crud" && source .env && go run main.go) >"$LOG/cumplidos-crud.log" 2>&1 &
echo "  PID: $!  |  log: $LOG/cumplidos-crud.log"

# 5. cumplidos_mid — puerto 8101
echo ""
echo "→ cumplidos_mid (8101)..."
if [ ! -f "$BASE/cumplidos_mid/.env" ]; then
  echo "  ADVERTENCIA: no existe $BASE/cumplidos_mid/.env"
fi
(cd "$BASE/cumplidos_mid" && source .env && go run main.go) >"$LOG/cumplidos-mid.log" 2>&1 &
echo "  PID: $!  |  log: $LOG/cumplidos-mid.log"

# 6. cumplidos_mf — puerto 4210 (UMD para single-spa)
echo ""
echo "→ cumplidos_mf (4210, serve:single-spa)..."
(cd "$BASE/cumplidos_mf" && npm run serve:single-spa) >"$LOG/cumplidos-mf.log" 2>&1 &
echo "  PID: $!  |  log: $LOG/cumplidos-mf.log"

# 7. cumplidos_root_mf — puerto 4200
echo ""
echo "→ cumplidos_root_mf (4200)..."
(cd "$BASE/cumplidos_root_mf" && npm start) >"$LOG/cumplidos-root.log" 2>&1 &
echo "  PID: $!  |  log: $LOG/cumplidos-root.log"

# 8. Esperar a que respondan
echo ""
echo "→ Esperando que los servicios arranquen..."

wait_port() {
  local port=$1 path=$2 label=$3 max=${4:-120} i=0
  printf "  %-30s" "$label..."
  while ! curl -sf "http://localhost:${port}${path}" -o /dev/null 2>/dev/null; do
    sleep 3; i=$((i+3))
    if [ "$i" -ge "$max" ]; then echo " TIMEOUT (${max}s)"; return 1; fi
  done
  echo " OK"
}

wait_port 8100 "/v1/"       "cumplidos_crud :8100"   90
wait_port 8101 "/v1/"       "cumplidos_mid  :8101"   90
wait_port 4210 "/main.js"   "cumplidos_mf   :4210"  180
wait_port 4200 "/"          "cumplidos_root :4200"  180

# 9. Verificación final con códigos HTTP
echo ""
echo "=== Estado final ==="
printf "  CRUD  :8100/v1/        → "; curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8100/v1/
printf "  MID   :8101/v1/        → "; curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8101/v1/
printf "  MF    :4210/main.js    → "; curl -s -o /dev/null -w '%{http_code}\n' http://localhost:4210/main.js
printf "  Root  :4200/           → "; curl -s -o /dev/null -w '%{http_code}\n' http://localhost:4200/

echo ""
echo "  Logs en tiempo real:"
echo "    tail -f /tmp/cumplidos-crud.log"
echo "    tail -f /tmp/cumplidos-mid.log"
echo "    tail -f /tmp/cumplidos-mf.log"
echo "    tail -f /tmp/cumplidos-root.log"
echo ""
echo "  RECUERDA: el Core se carga desde pruebas — ya configurado en el Root."
echo "  No se necesita override manual en el navegador."
echo ""
echo "  Acceso: http://localhost:4200/"
