import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { SearchInputComponent } from '../../shared/search-input.component';
import { EmptyStateComponent } from '../../shared/empty-state.component';
import {
  DataTableComponent,
  TableCardDirective,
  TableColumn,
  TableRowDirective,
} from '../../shared/data-table.component';
import {
  SoportesPanelComponent,
  PanelCumplidoData,
} from '../../shared/soportes-panel.component';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { CumplidosCrudService } from '../../services/cumplidos-crud.service';
import { getDocumento } from '../../utils/auth.util';
import { extractData, corregirDesfaseCRUD } from '../../utils/api.util';
import { truncateExecutorField } from '../../utils/domain.util';
import { MAIN_WIDE } from '../../shared/layout';

// ── Domain types ──────────────────────────────────────────────────────────────

interface PagoContratistaCdpRpRaw {
  PagoMensual: {
    Id: number;
    NumeroContrato: string;
    VigenciaContrato: number;
    Mes: number;
    Ano: number;
    DocumentoPersonaId: string;
    EstadoPagoMensualId: { Id: number; CodigoAbreviacion: string; Nombre: string };
    DocumentoResponsableId: string;
    CargoResponsable: string;
    FechaModificacion: string;
  };
  NombrePersona: string;
  NombreDependencia: string;
  Rubro: string;
}

interface InformacionOrdenador {
  NumeroDocumento: number;
  Nombre: string;
  Cargo: string;
  IdDependencia: number;
  CargoSupervisor: string;
  DocumentoSupervisor: string;
}

interface CumplidoReversionItem {
  pagoMensualId: number;
  nombreContratista: string;
  documento: string;
  documentoPersonaId: string;
  numeroContrato: string;
  vigencia: number;
  mes: number;
  mesNombre: string;
  ano: number;
  fechaAprobacion: string;
  dependencia: string;
  rubro: string;
  cargoResponsable: string;
}

type SortCol = 'dependencia' | 'contrato' | 'vigencia' | 'mes' | 'ano' | 'fechaAprobacion';

function mapRaw(r: PagoContratistaCdpRpRaw): CumplidoReversionItem {
  const p = r.PagoMensual;
  return {
    pagoMensualId: p.Id,
    nombreContratista: r.NombrePersona ?? '',
    documento: p.DocumentoPersonaId,
    documentoPersonaId: p.DocumentoPersonaId,
    numeroContrato: p.NumeroContrato,
    vigencia: p.VigenciaContrato,
    mes: p.Mes,
    mesNombre: '',
    ano: p.Ano,
    fechaAprobacion: (corregirDesfaseCRUD(p.FechaModificacion) ?? p.FechaModificacion)?.split('T')[0] ?? '',
    dependencia: r.NombreDependencia ?? '',
    rubro: r.Rubro ?? '',
    cargoResponsable: p.CargoResponsable ?? '',
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-reversion-ordenador',
  standalone: true,
  imports: [
    SearchInputComponent,
    EmptyStateComponent,
    DataTableComponent,
    TableRowDirective,
    TableCardDirective,
    SoportesPanelComponent,
    ConfirmDialogComponent,
    TranslateModule,
  ],
  templateUrl: './reversion-ordenador.component.html',
})
export class ReversionOrdenadorComponent implements OnInit {
  readonly mainCls = MAIN_WIDE;

  private readonly midSvc = inject(CumplidosMidService);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly confirmSvc = inject(ConfirmDialogService);
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe((e) => this.translateLang.set(e.lang));
  }

  private readonly miDocumento = getDocumento() ?? '';

  // ── State ───────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  readonly errorReversion = signal<string | null>(null);
  readonly cumplidos = signal<CumplidoReversionItem[]>([]);
  readonly busqueda = signal('');
  readonly sortColumn = signal<SortCol | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly selectedItem = signal<CumplidoReversionItem | null>(null);
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // ── Computed ────────────────────────────────────────────────────────────────
  readonly cumplidosFiltrados = computed(() => {
    const _lang = this.translateLang();
    const q = this.busqueda().toLowerCase().trim();
    let list = this.cumplidos();

    if (q) {
      list = list.filter(
        (c) =>
          c.nombreContratista.toLowerCase().includes(q) ||
          c.documento.toLowerCase().includes(q) ||
          c.numeroContrato.toLowerCase().includes(q) ||
          c.dependencia.toLowerCase().includes(q),
      );
    }

    const filters = this.colFilterValues();
    if (filters['dependencia']?.length) {
      list = list.filter((c) => filters['dependencia'].includes(c.dependencia));
    }
    if (filters['rubro']?.length) {
      list = list.filter((c) => filters['rubro'].includes(c.rubro));
    }
    if (filters['vigencia']?.length) {
      list = list.filter((c) => filters['vigencia'].includes(String(c.vigencia)));
    }
    if (filters['mes']?.length) {
      list = list.filter((c) => filters['mes'].includes(String(c.mes)));
    }
    if (filters['ano']?.length) {
      list = list.filter((c) => filters['ano'].includes(String(c.ano)));
    }

    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;

    if (col === 'dependencia') {
      list = [...list].sort((a, b) => a.dependencia.localeCompare(b.dependencia) * dir);
    } else if (col === 'contrato') {
      list = [...list].sort((a, b) => a.numeroContrato.localeCompare(b.numeroContrato) * dir);
    } else if (col === 'vigencia') {
      list = [...list].sort((a, b) => (a.vigencia - b.vigencia) * dir);
    } else if (col === 'mes') {
      list = [...list].sort((a, b) => (a.mes - b.mes) * dir);
    } else if (col === 'ano') {
      list = [...list].sort((a, b) => (a.ano - b.ano) * dir);
    } else if (col === 'fechaAprobacion') {
      list = [...list].sort((a, b) => a.fechaAprobacion.localeCompare(b.fechaAprobacion) * dir);
    }

    return list.map((c) => ({
      ...c,
      mesNombre: this.translate.instant(`MESES.${c.mes}`),
    }));
  });

  readonly footerText = computed(() => {
    this.translateLang();
    const n = this.cumplidosFiltrados().length;
    const total = this.cumplidos().length;
    if (n === total) {
      return n === 1
        ? this.translate.instant('REVERSION.FOOTER_REVERTIBLE_UNO')
        : this.translate.instant('REVERSION.FOOTER_REVERTIBLES', { count: n });
    }
    return this.translate.instant('REVERSION.FOOTER_FILTRADO', { n, total });
  });

  readonly panelData = computed((): PanelCumplidoData | null => {
    this.translateLang();
    const item = this.selectedItem();
    if (!item) return null;
    return {
      pagoMensualId: item.pagoMensualId,
      nombreContratista: item.nombreContratista,
      documento: item.documento,
      numeroContrato: item.numeroContrato,
      vigencia: String(item.vigencia),
      mes: this.translate.instant(`MESES.${item.mes}`),
      ano: item.ano,
      estado: 'AP',
    };
  });

  // ── Columns ─────────────────────────────────────────────────────────────────
  readonly tableColumns = computed((): TableColumn[] => {
    this.translateLang();
    return [
      {
        key: 'dependencia',
        header: this.translate.instant('REVERSION.COL_DEP'),
        sortable: true,
        filterable: true,
        thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 flex-1 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-40 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'rubro',
        header: this.translate.instant('REVERSION.COL_RUBRO'),
        sortable: false,
        filterable: true,
        thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-5 w-28 animate-pulse rounded-full bg-gray-100 lg:block',
      },
      {
        key: 'documento',
        header: this.translate.instant('REVERSION.COL_DOC'),
        sortable: false,
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'nombre',
        header: this.translate.instant('REVERSION.COL_NOMBRE'),
        sortable: false,
        thClass: 'min-w-[10rem] px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 flex-1 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-36 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'contrato',
        header: this.translate.instant('REVERSION.COL_CONTRATO'),
        sortable: true,
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-20 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'vigencia',
        header: this.translate.instant('REVERSION.COL_VIGENCIA'),
        sortable: true,
        filterable: true,
        thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'mes',
        header: this.translate.instant('REVERSION.COL_MES'),
        sortable: true,
        filterable: true,
        filterKey: 'mes',
        filterLabelKey: 'mesNombre',
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'fechaAprobacion',
        header: this.translate.instant('REVERSION.COL_FECHA_APROBACION'),
        sortable: true,
        thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-24 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'ano',
        header: this.translate.instant('REVERSION.COL_ANIO_SOL'),
        sortable: true,
        filterable: true,
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'accion',
        header: this.translate.instant('REVERSION.COL_ACCIONES'),
        sortable: false,
        thClass: 'py-3.5 pl-3 pr-5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-28 animate-pulse rounded bg-gray-200',
        skCell: 'h-8 w-40 animate-pulse rounded-md bg-gray-100 mx-auto',
      },
    ];
  });

  // ── Literal class strings ────────────────────────────────────────────────────
  readonly soportesBtnCls =
    'inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly revertirBtnCls =
    'inline-flex items-center gap-1.5 rounded-md border border-[#930E10] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#930E10] transition-colors hover:bg-[#930E10]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#930E10]';
  readonly rubroInversionCls =
    'inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700';
  readonly rubroFuncionamientoCls =
    'inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600';

  // ── Lifecycle ────────────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando.set(true);
    this.errorCarga.set(false);
    firstValueFrom(this.midSvc.getCumplidosRevertibles(this.miDocumento))
      .then((res) => {
        const data = extractData<PagoContratistaCdpRpRaw[]>(res);
        this.cumplidos.set((data ?? []).map(mapRaw));
      })
      .catch(() => this.errorCarga.set(true))
      .finally(() => this.cargando.set(false));
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────
  rubroBadgeClass(rubro: string): string {
    return rubro === 'INVERSION' ? this.rubroInversionCls : this.rubroFuncionamientoCls;
  }

  rubroLabel(rubro: string): string {
    if (rubro === 'INVERSION') return this.translate.instant('REVERSION.RUBRO_INVERSION');
    if (rubro === 'FUNCIONAMIENTO') return this.translate.instant('REVERSION.RUBRO_FUNCIONAMIENTO');
    return rubro;
  }

  // ── Sorting & Filtering ──────────────────────────────────────────────────────
  sortBy(col: string): void {
    const sortCol = col as SortCol;
    if (this.sortColumn() === sortCol) {
      this.sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortColumn.set(sortCol);
      this.sortDirection.set('asc');
    }
  }

  onColFilterChange(event: { column: string; values: string[] }): void {
    this.colFilterValues.update((v) => ({ ...v, [event.column]: event.values }));
  }

  // ── Panel ────────────────────────────────────────────────────────────────────
  abrirPanel(item: CumplidoReversionItem): void {
    this.selectedItem.set(item);
  }

  cerrarPanel(): void {
    this.selectedItem.set(null);
  }

  // ── Reversión ────────────────────────────────────────────────────────────────
  async handleRevertir(item: CumplidoReversionItem): Promise<void> {
    const mesNombre = this.translate.instant(`MESES.${item.mes}`);
    const result = await this.confirmSvc.confirm({
      title: this.translate.instant('REVERSION.CONFIRM_TITULO'),
      message: this.translate.instant('REVERSION.CONFIRM_MSG', {
        nombre: item.nombreContratista || item.documento,
        mes: mesNombre,
        ano: item.ano,
      }),
      confirmLabel: this.translate.instant('REVERSION.CONFIRM_BTN'),
      cancelLabel: this.translate.instant('REVERSION.CANCELAR'),
      variant: 'danger',
    });
    if (!result.confirmed) return;

    // 1. Get RO estado id
    let roEstadoId = 0;
    try {
      const estadoRes = await firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('RO'));
      const estadoData = extractData<{ Id: number }[]>(estadoRes);
      roEstadoId = estadoData?.[0]?.Id ?? 0;
    } catch {
      // estado lookup failed — cannot proceed
    }
    if (!roEstadoId) {
      this.errorReversion.set(this.translate.instant('REVERSION.ERROR_RO'));
      return;
    }

    // 2. Try to get cargo ordenador for CargoEjecutor; fallback to cargoResponsable
    let cargoEjecutor = item.cargoResponsable;
    try {
      const infoRes = await firstValueFrom(
        this.midSvc.getInfoOrdenador(item.numeroContrato, String(item.vigencia)),
      );
      const info = extractData<InformacionOrdenador>(infoRes);
      if (info?.Cargo) cargoEjecutor = info.Cargo;
    } catch {
      console.warn('[ReversionOrdenador] getInfoOrdenador falló; usando cargoResponsable como fallback');
    }

    // 3. Build body and PUT
    const body = {
      Pago: {
        CargoResponsable: 'CONTRATISTA',
        EstadoPagoMensualId: { Id: roEstadoId },
        FechaModificacion: new Date(),
        Mes: item.mes,
        Ano: item.ano,
        NumeroContrato: item.numeroContrato,
        DocumentoPersonaId: item.documentoPersonaId,
        DocumentoResponsableId: item.documentoPersonaId,
        VigenciaContrato: item.vigencia,
      },
      CargoEjecutor: truncateExecutorField(cargoEjecutor),
      DocumentoEjecutor: this.miDocumento,
    };

    this.errorReversion.set(null);
    try {
      await firstValueFrom(this.crudSvc.updatePagoMensualAuditoria(item.pagoMensualId, body));
      this.cumplidos.update((list) =>
        list.filter((c) => c.pagoMensualId !== item.pagoMensualId),
      );
      if (this.selectedItem()?.pagoMensualId === item.pagoMensualId) {
        this.selectedItem.set(null);
      }
    } catch {
      this.errorReversion.set(this.translate.instant('REVERSION.ERROR_REVERTIR'));
    }
  }
}
