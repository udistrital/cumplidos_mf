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
# lsof -ti:PORT no funciona en WSL1. Se mata por inode de socket en /proc/net/tcp,
# que es una lectura de texto puro y sí funciona en WSL1.
# Esto también mata el binario compilado que Go crea en /tmp/go-buildXXX,
# que kill_by_cwd no podía alcanzar (su cwd es el directorio temporal, no el repo).
echo ""
echo "→ Liberando servicios previos (por puerto)..."

# Puerto decimal → hex uppercase 4 dígitos (formato columna local_address de /proc/net/tcp)
_port_hex() { printf '%04X' "$1"; }

# Inodes de sockets en estado LISTEN (código 0A) en el puerto dado.
_listening_inodes() {
  local hex=":$(_port_hex "$1")"
  awk -v p="$hex" '$2 ~ p && $4 == "0A" {print $10}' \
    /proc/net/tcp /proc/net/tcp6 2>/dev/null | sort -u
}

# Mata todos los PIDs que poseen un socket escuchando en el puerto.
# Nunca mata el propio script ($$) ni su shell padre ($PPID).
kill_by_port() {
  local port="$1" label="$2"
  local inodes
  inodes=$(_listening_inodes "$port")
  [ -z "$inodes" ] && return 0
  for pid in $(ls /proc 2>/dev/null | grep -E '^[0-9]+$'); do
    [ "$pid" -eq "$$" ]    && continue
    [ "$pid" -eq "$PPID" ] && continue
    local fddir="/proc/$pid/fd"
    [ -d "$fddir" ] || continue
    for fd in "$fddir"/*; do
      local link
      link=$(readlink "$fd" 2>/dev/null) || continue
      [[ "$link" == socket:* ]] || continue
      local sock_inode="${link#socket:[}"
      sock_inode="${sock_inode%]}"
      for inode in $inodes; do
        if [ "$sock_inode" = "$inode" ]; then
          kill "$pid" 2>/dev/null
          echo "  $label :$port — PID $pid terminado"
          break 2
        fi
      done
    done
  done
}

# Bloquea hasta que el puerto no tenga ningún socket LISTEN (o timeout segundos).
wait_port_free() {
  local port="$1" timeout="${2:-12}" elapsed=0
  while [ -n "$(_listening_inodes "$port")" ]; do
    sleep 1; elapsed=$((elapsed + 1))
    if [ "$elapsed" -ge "$timeout" ]; then
      echo "  ADVERTENCIA: :$port sigue ocupado después de ${timeout}s — puede haber conflicto al arrancar"
      return 1
    fi
  done
}

for port_label in "8100:cumplidos_crud" "8101:cumplidos_mid" "4210:cumplidos_mf" "4200:cumplidos_root"; do
  kill_by_port "${port_label%%:*}" "${port_label##*:}"
done

printf "  Verificando que los puertos quedaron libres..."
all_free=true
for port in 8100 8101 4210 4200; do
  wait_port_free "$port" 12 || all_free=false
done
$all_free && echo " OK" || true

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
