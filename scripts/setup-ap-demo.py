#!/usr/bin/env python3
"""
setup-ap-demo.py — Mueve pagos de 305/2025 a estado AP para demo de reversión.
Solo para testing local en pgtst. No commitear.

Uso:
  source ~/go/src/github.com/udistrital/cumplidos_crud/.env
  python3 scripts/setup-ap-demo.py           # muestra qué cambiará, sin tocar nada
  python3 scripts/setup-ap-demo.py --apply   # aplica el cambio
"""
import os, sys
import psycopg2

PAGO_IDS      = (94263, 94264, 94265, 94267, 94268)
ORDENADOR_DOC = '79671115'
REFERENCIA_AP = 94269   # pago ya en AP con este ordenador — de aquí tomamos cargo_responsable

REQUIRED_VARS = (
    "CUMPLIDOS_CRUD_PGHOST",
    "CUMPLIDOS_CRUD_PGPORT",
    "CUMPLIDOS_CRUD_PGDB",
    "CUMPLIDOS_CRUD_PGUSER",
    "CUMPLIDOS_CRUD_PGPASS",
)


def connect():
    missing = [v for v in REQUIRED_VARS if v not in os.environ]
    if missing:
        sys.exit(
            "ERROR: variables de entorno no encontradas: "
            + ", ".join(missing)
            + "\nEjecuta primero: source ~/go/src/github.com/udistrital/cumplidos_crud/.env"
        )
    return psycopg2.connect(
        host=os.environ["CUMPLIDOS_CRUD_PGHOST"],
        port=int(os.environ["CUMPLIDOS_CRUD_PGPORT"]),
        dbname=os.environ["CUMPLIDOS_CRUD_PGDB"],
        user=os.environ["CUMPLIDOS_CRUD_PGUSER"],
        password=os.environ["CUMPLIDOS_CRUD_PGPASS"],
        options="-c search_path=cumplidos,public",
    )


def main():
    apply_mode = "--apply" in sys.argv
    conn = connect()
    cur = conn.cursor()

    # ── 1. Guard: estado AP debe existir exactamente una vez ──────────────────
    cur.execute(
        "SELECT id FROM estado_pago_mensual WHERE codigo_abreviacion = 'AP'"
    )
    rows = cur.fetchall()
    if len(rows) != 1:
        conn.close()
        sys.exit(
            f"ERROR: se esperaba exactamente 1 fila para estado 'AP', "
            f"se encontraron {len(rows)}. Abortando."
        )
    ap_id = rows[0][0]
    print(f"Estado AP resuelto: id={ap_id}")

    # ── 2. Guard: leer cargo_responsable del pago de referencia ───────────────
    cur.execute(
        "SELECT cargo_responsable, documento_responsable_id "
        "FROM pago_mensual WHERE id = %s",
        (REFERENCIA_AP,),
    )
    ref = cur.fetchone()
    if ref is None:
        conn.close()
        sys.exit(
            f"ERROR: pago de referencia {REFERENCIA_AP} no existe. Abortando."
        )
    cargo_ref, doc_ref = ref
    if doc_ref != ORDENADOR_DOC:
        conn.close()
        sys.exit(
            f"ERROR: pago {REFERENCIA_AP} tiene documento_responsable_id={doc_ref!r}, "
            f"esperaba {ORDENADOR_DOC!r}. Abortando."
        )
    if not cargo_ref:
        conn.close()
        sys.exit(
            f"ERROR: cargo_responsable del pago {REFERENCIA_AP} está vacío. Abortando."
        )
    print(f"Cargo de referencia (pago {REFERENCIA_AP}): {cargo_ref!r}")

    # ── 3. Verificar estado actual de los pagos a modificar ───────────────────
    cur.execute(
        """
        SELECT pm.id, pm.numero_contrato, pm.vigencia_contrato,
               pm.mes, pm.ano, pm.documento_persona_id,
               pm.documento_responsable_id, e.codigo_abreviacion,
               pm.cargo_responsable
        FROM pago_mensual pm
        JOIN estado_pago_mensual e ON e.id = pm.estado_pago_mensual_id
        WHERE pm.id IN %s
        ORDER BY pm.id
        """,
        (PAGO_IDS,),
    )
    pagos = cur.fetchall()

    print(f"\n{'='*72}")
    print(f"VERIFICACIÓN — {len(pagos)} de {len(PAGO_IDS)} pagos encontrados")
    print(f"{'Id':<8} {'Contrato':<10} {'Vig':<6} {'Mes':<4} {'Año':<6} "
          f"{'Contratista':<14} {'Responsable':<13} {'Est':<5} Cargo actual")
    print("-" * 72)
    for r in pagos:
        print(
            f"{r[0]:<8} {r[1]:<10} {int(r[2]):<6} {int(r[3]):<4} {int(r[4]):<6} "
            f"{r[5]:<14} {r[6]:<13} {r[7]:<5} {r[8]}"
        )

    if len(pagos) != len(PAGO_IDS):
        conn.close()
        sys.exit(
            f"\nERROR: se esperaban {len(PAGO_IDS)} pagos, "
            f"se encontraron {len(pagos)}. Abortando."
        )

    ya_ap = [r for r in pagos if r[7] == "AP"]
    if ya_ap:
        print(f"\nNota: {len(ya_ap)} pago(s) ya en AP — no se modificarán.")

    pendientes = [r for r in pagos if r[7] != "AP"]
    if not pendientes:
        print("\nTodos los pagos ya están en AP. Nada que hacer.")
        conn.close()
        return

    print(f"\nCambios que se aplicarán ({len(pendientes)} filas):")
    print(f"  estado_pago_mensual_id  → {ap_id} (AP)")
    print(f"  documento_responsable_id → {ORDENADOR_DOC}")
    print(f"  cargo_responsable        → {cargo_ref!r}")
    print(f"  fecha_modificacion       → NOW() - random() * 10 days")

    if not apply_mode:
        print(f"\n{'='*72}")
        print("SIMULACIÓN completada. Para aplicar:")
        print("  python3 scripts/setup-ap-demo.py --apply")
        conn.close()
        return

    # ── 4. Aplicar ────────────────────────────────────────────────────────────
    print(f"\n{'='*72}")
    print("Aplicando...")
    cur.execute(
        """
        UPDATE pago_mensual
        SET estado_pago_mensual_id   = %s,
            documento_responsable_id = %s,
            cargo_responsable        = %s,
            fecha_modificacion       = NOW() - (random() * INTERVAL '10 days')
        WHERE id IN %s
          AND estado_pago_mensual_id != %s
        """,
        (ap_id, ORDENADOR_DOC, cargo_ref, PAGO_IDS, ap_id),
    )
    n = cur.rowcount
    conn.commit()
    print(f"Filas actualizadas: {n}")

    # ── 5. Confirmar ──────────────────────────────────────────────────────────
    cur.execute(
        """
        SELECT pm.id, pm.numero_contrato, pm.mes,
               pm.documento_responsable_id, e.codigo_abreviacion,
               pm.cargo_responsable, pm.fecha_modificacion
        FROM pago_mensual pm
        JOIN estado_pago_mensual e ON e.id = pm.estado_pago_mensual_id
        WHERE pm.id IN %s
        ORDER BY pm.id
        """,
        (PAGO_IDS,),
    )
    print(f"\n{'='*72}")
    print("RESULTADO FINAL:")
    print(f"{'Id':<8} {'Contrato':<10} {'Mes':<4} {'Responsable':<13} "
          f"{'Est':<5} {'Cargo':<12} Fecha mod")
    print("-" * 72)
    for r in cur.fetchall():
        print(
            f"{r[0]:<8} {r[1]:<10} {int(r[2]):<4} {r[3]:<13} "
            f"{r[4]:<5} {str(r[5]):<12} {r[6]}"
        )

    conn.close()


if __name__ == "__main__":
    main()
