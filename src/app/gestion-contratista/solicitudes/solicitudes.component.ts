import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { MAIN_WIDE } from '../../shared/layout';
import { CumplidosCrudService } from '../../services/cumplidos-crud.service';
import { EstadoChipComponent } from '../../shared/estado-chip.component';
import { EmptyStateComponent } from '../../shared/empty-state.component';
import {
  DataTableComponent,
  TableCardDirective,
  TableColumn,
  TableRowDirective,
} from '../../shared/data-table.component';
import { TabBarComponent, TabItem } from '../../shared/tab-bar.component';
import {
  SingleSelectDropdownComponent,
  SingleSelectOption,
} from '../../shared/single-select-dropdown.component';
import { extractData, corregirDesfaseCRUD } from '../../utils/api.util';
import { getDocumento } from '../../utils/auth.util';
import { SORT_PRIORITY } from '../../shared/estado.constants';

// ── Static ────────────────────────────────────────────────────────────────────

const THIS_YEAR = new Date().getFullYear();
const ANIOS = Array.from({ length: 4 }, (_, i) => THIS_YEAR + 1 - i);

// ── Domain interfaces ─────────────────────────────────────────────────────────

type EstadoCode = 'CD' | 'PRS' | 'AS' | 'AP' | 'RS' | 'RO';
type FiltroTab  = 'accion' | 'todos';
type SortCol    = 'ano' | 'mes' | 'estado';

interface SolicitudRaw {
  pagoMensualId: number;
  mes: number;
  ano: number;
  estado: EstadoCode;
  fechaMs: number | null;
}

interface SolicitudItem extends SolicitudRaw {
  mesNombre: string;
  estadoNombre: string;
  fechaCreacion: string;
}

interface PagoMensualRaw {
  Id: number;
  Mes: number;
  Ano: number;
  NumeroContrato: string;
  VigenciaContrato: number;
  NumeroCDP: string;
  VigenciaCDP: number;
  EstadoPagoMensualId: { Id: number; CodigoAbreviacion: string; Nombre: string };
  DocumentoPersonaId: string;
  FechaCreacion: string;
}

interface EstadoRaw {
  Id: number;
  CodigoAbreviacion: string;
}

@Component({
  selector: 'app-solicitudes',
  standalone: true,
  imports: [
    TranslateModule,
    EstadoChipComponent,
    EmptyStateComponent,
    DataTableComponent,
    TableRowDirective,
    TableCardDirective,
    TabBarComponent,
    SingleSelectDropdownComponent,
  ],
  templateUrl: './solicitudes.component.html',
})
export class SolicitudesComponent implements OnInit {
  readonly mainCls = MAIN_WIDE;

  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  // ── Route params ───────────────────────────────────────────────────────────
  readonly numeroContrato: string;
  readonly cdp: string;
  readonly vigenciaCdp: string;
  readonly vigencia: string;
  readonly dependencia: string;

  // ── State ──────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  private readonly _solicitudes = signal<SolicitudRaw[]>([]);

  readonly filtroActivo = signal<FiltroTab>('accion');
  readonly sortColumn = signal<SortCol | null>('ano');
  readonly sortDirection = signal<'asc' | 'desc'>('desc');
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // Form nueva solicitud
  readonly formAnio = signal<number | null>(null);
  readonly formMes = signal<number | null>(null);
  readonly formError = signal<string | null>(null);
  readonly creando = signal(false);
  readonly duplicadoModal = signal<number | null>(null);

  // ── Static options ─────────────────────────────────────────────────────────
  readonly aniosOptions: SingleSelectOption[] = ANIOS.map((a) => ({ value: String(a), label: String(a) }));

  readonly mesesOptions = computed<SingleSelectOption[]>(() => {
    this.translateLang();
    return Array.from({ length: 12 }, (_, i) => ({
      value: String(i + 1),
      label: this.translate.instant(`MESES.${i + 1}`),
    }));
  });

  readonly formAnioStr = computed(() => (this.formAnio() != null ? String(this.formAnio()) : ''));
  readonly formMesStr = computed(() => (this.formMes() != null ? String(this.formMes()) : ''));

  // ── Column definitions ─────────────────────────────────────────────────────
  readonly tableColumns = computed<TableColumn[]>(() => {
    this.translateLang();
    return [
      {
        key: 'numContrato',
        header: this.translate.instant('SOLICITUDES.COL_CONTRATO'),
        sortable: false,
        thClass: 'w-32 py-3 pl-5 pr-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-10 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'cdp',
        header: this.translate.instant('SOLICITUDES.COL_CDP'),
        sortable: false,
        thClass: 'hidden w-24 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-16 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-16 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'vigenciaCdp',
        header: this.translate.instant('SOLICITUDES.COL_VIG_CDP'),
        sortable: false,
        thClass: 'hidden w-24 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-24 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'ano',
        header: this.translate.instant('SOLICITUDES.COL_ANIO'),
        sortable: true,
        filterable: true,
        filterSort: 'numeric-desc',
        thClass: 'w-16 px-3 py-3 text-center',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-10 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'mes',
        header: this.translate.instant('SOLICITUDES.COL_MES'),
        sortable: true,
        filterable: true,
        filterLabelKey: 'mesNombre',
        filterSort: 'numeric',
        thClass: 'w-28 px-3 py-3 text-center',
        skHdr: 'h-2.5 w-16 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-16 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'fechaCreacion',
        header: this.translate.instant('SOLICITUDES.COL_FECHA'),
        sortable: false,
        thClass: 'w-28 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'h-2.5 w-24 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'estado',
        header: this.translate.instant('SOLICITUDES.COL_ESTADO'),
        sortable: true,
        filterable: true,
        filterLabelKey: 'estadoNombre',
        filterSort: 'flow',
        thClass: 'w-36 px-3 py-3 text-center',
        skHdr: 'h-2.5 flex-1 animate-pulse rounded bg-gray-200',
        skCell: 'h-5 w-24 animate-pulse rounded-full bg-gray-100',
      },
      {
        key: 'accion',
        header: this.translate.instant('SOLICITUDES.COL_ACCION'),
        sortable: false,
        thClass: 'w-44 py-3 px-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'h-2.5 w-28 animate-pulse rounded bg-gray-200',
        skCell: 'h-8 w-28 animate-pulse rounded-md bg-gray-100',
      },
    ];
  });

  // ── Computed ───────────────────────────────────────────────────────────────

  readonly solicitudesFiltradas = computed<SolicitudItem[]>(() => {
    const _lang = this.translateLang();
    let list: SolicitudRaw[] = this._solicitudes();
    if (this.filtroActivo() === 'accion') {
      list = list.filter((s) => s.estado === 'CD' || s.estado === 'RS' || s.estado === 'RO');
    }
    const filters = this.colFilterValues();
    if (filters['ano']?.length) {
      list = list.filter((s) => filters['ano'].includes(String(s.ano)));
    }
    if (filters['mes']?.length) {
      list = list.filter((s) => filters['mes'].includes(String(s.mes)));
    }
    if (filters['estado']?.length) {
      list = list.filter((s) => filters['estado'].includes(s.estado));
    }
    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;
    if (col === 'ano') {
      list = [...list].sort((a, b) => ((a.ano - b.ano) || (a.mes - b.mes)) * dir);
    } else if (col === 'mes') {
      list = [...list].sort((a, b) => ((a.mes - b.mes) || (a.ano - b.ano)) * dir);
    } else if (col === 'estado') {
      list = [...list].sort((a, b) => (SORT_PRIORITY[a.estado] - SORT_PRIORITY[b.estado]) * dir);
    }
    return list.map((s) => ({
      ...s,
      mesNombre: this.translate.instant(`MESES.${s.mes}`),
      estadoNombre: this.translate.instant(`ESTADOS.${s.estado}`),
      fechaCreacion: s.fechaMs != null ? this.formatFechaDisplay(s.fechaMs) : '—',
    }));
  });

  readonly accionCount = computed(() =>
    this._solicitudes().filter((s) => s.estado === 'CD' || s.estado === 'RS' || s.estado === 'RO').length,
  );

  readonly tabItems = computed<TabItem[]>(() => {
    this.translateLang();
    return [
      { id: 'accion', label: this.translate.instant('SOLICITUDES.TAB_ATENCION'), count: this.accionCount() },
      { id: 'todos', label: this.translate.instant('SOLICITUDES.TAB_TODOS') },
    ];
  });

  readonly footerText = computed(() => {
    const n = this.solicitudesFiltradas().length;
    if (n === 1) return this.translate.instant('SOLICITUDES.FOOTER_UNA');
    return this.translate.instant('SOLICITUDES.FOOTER_VARIAS', { count: n });
  });

  readonly emptyTitle = computed(() => {
    this.translateLang();
    return this.translate.instant(
      this.filtroActivo() === 'accion' ? 'SOLICITUDES.VACIA_TITULO_ACCION' : 'SOLICITUDES.VACIA_TITULO',
    );
  });

  readonly emptyDesc = computed(() => {
    this.translateLang();
    return this.translate.instant(
      this.filtroActivo() === 'accion' ? 'SOLICITUDES.VACIA_DESC_ACCION' : 'SOLICITUDES.VACIA_DESC',
    );
  });

  // ── Literal class strings (TW scanner) ────────────────────────────────────
  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md bg-[#731514] px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly verSoporteBtnCls =
    'inline-flex items-center justify-center gap-1.5 min-w-[10.5rem] rounded-md border border-[#731514] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly verEstadoBtnCls =
    'inline-flex items-center justify-center gap-1.5 min-w-[10.5rem] rounded-md border border-gray-900 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-900 transition-colors duration-150 hover:bg-gray-900/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly verSoporteFullBtnCls =
    'w-full inline-flex justify-center items-center gap-1.5 rounded-md border border-[#731514] bg-white px-4 py-2.5 text-sm font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly verEstadoFullBtnCls =
    'w-full inline-flex justify-center items-center gap-1.5 rounded-md border border-gray-900 bg-white px-4 py-2.5 text-sm font-medium text-gray-900 transition-colors duration-150 hover:bg-gray-900/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  constructor() {
    const snap = inject(ActivatedRoute).snapshot;
    this.numeroContrato = snap.paramMap.get('numeroContrato') ?? '';
    this.cdp = snap.queryParamMap.get('cdp') ?? '';
    this.vigenciaCdp = snap.queryParamMap.get('vigenciaCdp') ?? '';
    this.vigencia = snap.queryParamMap.get('vigencia') ?? snap.queryParamMap.get('vigenciaCdp') ?? '';
    this.dependencia = snap.queryParamMap.get('dependencia') ?? '';

    this.translate.onLangChange
      .pipe(takeUntilDestroyed())
      .subscribe((e) => this.translateLang.set(e.lang));
  }

  ngOnInit(): void {
    const doc = getDocumento();
    if (!doc || !this.numeroContrato || !this.vigencia) {
      this.cargando.set(false);
      return;
    }
    this.crudSvc.getPagosMensualesPorContrato(this.numeroContrato, this.vigencia, doc).subscribe({
      next: (res) => {
        const data = extractData<PagoMensualRaw[]>(res) ?? [];
        this._solicitudes.set(
          data.map((p) => ({
            pagoMensualId: p.Id,
            mes: p.Mes,
            ano: p.Ano,
            estado: (p.EstadoPagoMensualId?.CodigoAbreviacion ?? 'CD') as EstadoCode,
            fechaMs: p.FechaCreacion
              ? new Date(corregirDesfaseCRUD(p.FechaCreacion)!).getTime()
              : null,
          })),
        );
        this.cargando.set(false);
      },
      error: () => {
        this.errorCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private formatFechaDisplay(ms: number): string {
    const d = new Date(ms);
    const day = d.getUTCDate();
    const mon = this.translate.instant(`MESES_ABREV.${d.getUTCMonth() + 1}`);
    const year = d.getUTCFullYear();
    return `${day} ${mon} ${year}`;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  onColFilterChange(event: { column: string; values: string[] }): void {
    this.colFilterValues.update((v) => ({ ...v, [event.column]: event.values }));
  }

  sortBy(col: string): void {
    const sortCol = col as SortCol;
    if (this.sortColumn() === sortCol) {
      this.sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortColumn.set(sortCol);
      this.sortDirection.set('asc');
    }
  }

  accionBtnClass(estado: EstadoCode): string {
    return estado === 'CD' || estado === 'RS' || estado === 'RO' ? this.verSoporteBtnCls : this.verEstadoBtnCls;
  }

  accionBtnFullClass(estado: EstadoCode): string {
    return estado === 'CD' || estado === 'RS' || estado === 'RO' ? this.verSoporteFullBtnCls : this.verEstadoFullBtnCls;
  }

  accionBtnLabel(estado: EstadoCode): string {
    if (estado === 'CD') return this.translate.instant('SOLICITUDES.BTN_CARGAR');
    if (estado === 'RS' || estado === 'RO') return this.translate.instant('SOLICITUDES.BTN_CORREGIR');
    return this.translate.instant('SOLICITUDES.BTN_VER');
  }

  // ── Form ──────────────────────────────────────────────────────────────────

  setFormAnio(val: string): void {
    this.formAnio.set(val ? parseInt(val, 10) : null);
    this.formError.set(null);
  }

  setFormMes(val: string): void {
    this.formMes.set(val ? parseInt(val, 10) : null);
    this.formError.set(null);
  }

  async crearSolicitud(): Promise<void> {
    const mes = this.formMes();
    const ano = this.formAnio();
    if (!mes || !ano) {
      this.formError.set(this.translate.instant('SOLICITUDES.ERROR_SELECCIONA'));
      return;
    }
    const existente = this._solicitudes().find((s) => s.mes === mes && s.ano === ano);
    if (existente) {
      this.duplicadoModal.set(existente.pagoMensualId);
      return;
    }
    const doc = getDocumento();
    if (!doc) {
      this.formError.set(this.translate.instant('SOLICITUDES.ERROR_NO_DOC'));
      return;
    }

    this.creando.set(true);
    this.formError.set(null);

    try {
      // 1. Lookup ID del estado CD
      const estadoRes = await firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('CD'));
      const estadoData = extractData<EstadoRaw[]>(estadoRes);
      const idEstadoCD = estadoData?.[0]?.Id;
      if (!idEstadoCD) {
        this.formError.set(this.translate.instant('SOLICITUDES.ERROR_NO_ESTADO'));
        this.creando.set(false);
        return;
      }

      // 2. Crear el pago_mensual
      const body = {
        Pago: {
          CargoResponsable: 'CONTRATISTA',
          EstadoPagoMensualId: { Id: idEstadoCD },
          Mes: mes,
          Ano: ano,
          Activo: true,
          NumeroContrato: this.numeroContrato,
          DocumentoPersonaId: doc,
          DocumentoResponsableId: doc,
          VigenciaContrato: parseInt(this.vigencia, 10),
          NumeroCDP: this.cdp,
          VigenciaCDP: parseInt(this.vigenciaCdp, 10),
        },
        CargoEjecutor: 'CONTRATISTA',
        DocumentoEjecutor: doc,
      };

      await firstValueFrom(this.crudSvc.crearPagoMensual(body));

      // POST /pago_mensual devuelve Data:"OK" sin el Id — consultarlo con los datos exactos.
      const pagoRes = await firstValueFrom(
        this.crudSvc.getPagosMensualesByQuery(
          `NumeroContrato:${this.numeroContrato},VigenciaContrato:${this.vigencia},DocumentoPersonaId:${doc},Mes:${mes},Ano:${ano}`,
          'Id', 'desc', 1,
        ),
      );
      const newId = extractData<PagoMensualRaw[]>(pagoRes)?.[0]?.Id;
      if (!newId) {
        this.formError.set(this.translate.instant('SOLICITUDES.ERROR_NO_ID'));
        return;
      }

      const rawNueva: SolicitudRaw = {
        pagoMensualId: newId,
        mes,
        ano,
        estado: 'CD',
        fechaMs: Date.now(),
      };
      this._solicitudes.update((list) => [rawNueva, ...list]);
      this.formMes.set(null);
      this.formAnio.set(null);
    } catch {
      this.formError.set(this.translate.instant('SOLICITUDES.ERROR_CREAR'));
    } finally {
      this.creando.set(false);
    }
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  volverAContratos(): void {
    this.router.navigate(['/gestion-contratista/contratos']);
  }

  verSoporte(pagoMensualId: number): void {
    this.router.navigate(
      ['/gestion-contratista/detalle-soporte', pagoMensualId],
      { queryParams: this.dependencia ? { dependencia: this.dependencia } : {} },
    );
  }
}
