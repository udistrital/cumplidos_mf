import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';

import { MAIN_WIDE } from '../../shared/layout';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { extractData } from '../../utils/api.util';
import { getDocumento } from '../../utils/auth.util';

// ── Domain interface ──────────────────────────────────────────────────────────

interface ContratoDisponibilidadRp {
  NumeroContratoSuscrito: string;
  Vigencia: string;
  NumeroCdp: string;
  VigenciaCdp: string;
  NumeroRp: string;
  VigenciaRp: string;
  NombreDependencia: string;
  NumDocumentoSupervisor: string;
  FechaInicio: string;
  FechaFin: string;
}

@Component({
  selector: 'app-contratos',
  standalone: true,
  imports: [],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './contratos.component.html',
})
export class ContratosComponent implements OnInit {
  // ── Layout ────────────────────────────────────────────────────────────────
  readonly mainCls = MAIN_WIDE;

  // ── Literal class strings — TW scanner must see these at build time ────────
  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#731514] bg-white px-3 py-1.5 text-xs font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly inputCls =
    'block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-[#731514] focus:outline-none focus:ring-1 focus:ring-[#731514]';

  // ── Services ───────────────────────────────────────────────────────────────
  private readonly midSvc = inject(CumplidosMidService);

  // ── State ──────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  readonly contratos = signal<ContratoDisponibilidadRp[]>([]);
  readonly busqueda = signal('');

  readonly contratosFiltrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    if (!q) return this.contratos();
    return this.contratos().filter(
      (c) =>
        c.NumeroContratoSuscrito.toLowerCase().includes(q) ||
        c.NombreDependencia.toLowerCase().includes(q),
    );
  });

  constructor(private readonly router: Router) {}

  ngOnInit(): void {
    const doc = getDocumento();
    if (!doc) {
      this.cargando.set(false);
      return;
    }
    this.midSvc.getContratosContratista(doc).subscribe({
      next: (res) => {
        const data = extractData<ContratoDisponibilidadRp[]>(res);
        this.contratos.set(data ?? []);
        this.cargando.set(false);
      },
      error: () => {
        this.errorCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

  solicitarCumplido(contrato: ContratoDisponibilidadRp): void {
    this.router.navigate(
      ['/gestion-contratista/contratos', contrato.NumeroContratoSuscrito, 'solicitudes'],
      { queryParams: { cdp: contrato.NumeroCdp, vigenciaCdp: contrato.VigenciaCdp } },
    );
  }
}
