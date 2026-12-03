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

import { EstadoChipComponent } from '../../shared/estado-chip.component';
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
import {
  SingleSelectDropdownComponent,
  SingleSelectOption,
} from '../../shared/single-select-dropdown.component';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { CumplidosCrudService } from '../../services/cumplidos-crud.service';
import { getDocumento } from '../../utils/auth.util';
import { extractData } from '../../utils/api.util';
import { MAIN_WIDE } from '../../shared/layout';
import { SORT_PRIORITY } from '../../shared/estado.constants';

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

interface CumplidoBandejaItem {
  pagoMensualId: number;
  nombreContratista: string;
  documento: string;
  numeroContrato: string;
  vigencia: number;
  mes: number;
  mesNombre: string;
  ano: number;
  estado: string;
  estadoNombre: string;
  dependencia: string;
  rubro: string;
  cargoResponsable: string;
  documentoPersonaId: string;
}

type SortCol = 'dependencia' | 'rubro' | 'contrato' | 'vigencia' | 'mes' | 'estado';

// ── Component ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-bandeja-ordenador',
  standalone: true,
  imports: [
    EstadoChipComponent,
    SearchInputComponent,
    EmptyStateComponent,
    DataTableComponent,
    TableRowDirective,
    TableCardDirective,
    SoportesPanelComponent,
    ConfirmDialogComponent,
    SingleSelectDropdownComponent,
    TranslateModule,
  ],
  templateUrl: './bandeja-ordenador.component.html',
})
export class BandejaOrdenadorComponent implements OnInit {
  readonly mainCls = MAIN_WIDE;

  // El panel muestra las acciones Aprobar/Rechazar solo para items en estado AS
  readonly actionableEstados = ['AS'];

  private readonly midSvc = inject(CumplidosMidService);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly confirmSvc = inject(ConfirmDialogService);
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe((e) => this.translateLang.set(e.lang));
  }

  // ── State ───────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  readonly cumplidos = signal<CumplidoBandejaItem[]>([]);
  readonly busqueda = signal('');
  readonly filtroDependencia = signal('');
  readonly sortColumn = signal<SortCol | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly selectedItem = signal<CumplidoBandejaItem | null>(null);
  readonly selectedIds = signal<Set<number>>(new Set());
  readonly aprobandoMasivo = signal(false);
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // ── Computed ────────────────────────────────────────────────────────────────

  // Dependencias únicas ordenadas, derivadas de los datos cargados
  readonly dependenciasDisponibles = computed(() => {
    const deps = this.cumplidos()
      .map((c) => c.dependencia)
      .filter((d) => !!d);
    return [...new Set(deps)].sort((a, b) => a.localeCompare(b));
  });

  readonly dependenciasOpciones = computed((): SingleSelectOption[] => {
    this.translateLang();
    return [
      { value: '', label: this.translate.instant('BANDEJA_ORDENADOR.PLACEHOLDER_DEP') },
      ...this.dependenciasDisponibles().map((d) => ({ value: d, label: d })),
    ];
  });

  readonly cumplidosFiltrados = computed(() => {
    const _lang = this.translateLang();
    const q = this.busqueda().toLowerCase().trim();
    const dep = this.filtroDependencia();
    let list = this.cumplidos();

    if (dep) {
      list = list.filter((c) => c.dependencia === dep);
    }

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
    if (filters['estado']?.length) {
      list = list.filter((c) => filters['estado'].includes(c.estado));
    }

    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;

    if (col === 'dependencia') {
      list = [...list].sort((a, b) => a.dependencia.localeCompare(b.dependencia) * dir);
    } else if (col === 'rubro') {
      list = [...list].sort((a, b) => a.rubro.localeCompare(b.rubro) * dir);
    } else if (col === 'contrato') {
      list = [...list].sort((a, b) => a.numeroContrato.localeCompare(b.numeroContrato) * dir);
    } else if (col === 'vigencia') {
      list = [...list].sort((a, b) => (a.vigencia - b.vigencia) * dir);
    } else if (col === 'mes') {
      list = [...list].sort((a, b) => (a.mes - b.mes) * dir);
    } else if (col === 'estado') {
      list = [...list].sort(
        (a, b) => ((SORT_PRIORITY[a.estado] ?? 99) - (SORT_PRIORITY[b.estado] ?? 99)) * dir,
      );
    }

    return list.map((c) => ({
      ...c,
      mesNombre: this.translate.instant(`MESES.${c.mes}`),
      estadoNombre: this.translate.instant(`ESTADOS.${c.estado}`),
    }));
  });

  readonly footerText = computed(() => {
    this.translateLang();
    const n = this.cumplidosFiltrados().length;
    const sfx = this.busqueda() || this.filtroDependencia()
      ? this.translate.instant('BANDEJA_ORDENADOR.FOOTER_ENCONTRADO')
      : '';
    if (n === 1) return this.translate.instant('BANDEJA_ORDENADOR.FOOTER_UNO') + sfx;
    return this.translate.instant('BANDEJA_ORDENADOR.FOOTER_VARIOS', { count: n }) + sfx;
  });

  readonly asCount = computed(
    () => this.cumplidosFiltrados().filter((c) => c.estado === 'AS').length,
  );

  readonly selectedCount = computed(() => this.selectedIds().size);

  readonly allAsSelected = computed(() => {
    const visibleAs = this.cumplidosFiltrados().filter((c) => c.estado === 'AS');
    if (visibleAs.length === 0) return false;
    const sel = this.selectedIds();
    return visibleAs.every((c) => sel.has(c.pagoMensualId));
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
      estado: item.estado,
    };
  });

  // ── Column definitions ────────────────────────────────────────────────────
  readonly tableColumns = computed((): TableColumn[] => {
    this.translateLang();
    return [
      {
        key: 'select',
        header: '',
        sortable: false,
        thClass: 'w-10 py-3.5 pl-5 pr-0',
        skHdr: 'h-2.5 w-4 animate-pulse rounded bg-gray-200 ml-1',
        skCell: 'h-4 w-4 animate-pulse rounded bg-gray-100 mx-auto',
      },
      {
        key: 'dependencia',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_DEP'),
        sortable: true,
        thClass:
          'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 flex-1 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-40 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'rubro',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_RUBRO'),
        sortable: true,
        filterable: true,
        thClass:
          'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-5 w-28 animate-pulse rounded-full bg-gray-100 lg:block',
      },
      {
        key: 'documento',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_DOC'),
        sortable: false,
        thClass:
          'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'nombre',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_NOMBRE'),
        sortable: false,
        thClass:
          'min-w-[10rem] px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 flex-1 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-36 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'contrato',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_CONTRATO'),
        sortable: true,
        thClass:
          'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-20 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'vigencia',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_VIGENCIA'),
        sortable: true,
        filterable: true,
        filterSort: 'numeric-desc',
        thClass:
          'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'mes',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_MES'),
        sortable: true,
        filterable: true,
        filterLabelKey: 'mesNombre',
        filterSort: 'numeric',
        thClass:
          'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'ano',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_ANIO_SOL'),
        sortable: true,
        filterable: true,
        filterSort: 'numeric-desc',
        thClass:
          'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'estado',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_ESTADO'),
        sortable: true,
        filterable: true,
        filterLabelKey: 'estadoNombre',
        filterSort: 'flow',
        thClass:
          'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-16 animate-pulse rounded bg-gray-200',
        skCell: 'h-5 w-24 animate-pulse rounded-full bg-gray-100',
      },
      {
        key: 'accion',
        header: this.translate.instant('BANDEJA_ORDENADOR.COL_ACCIONES'),
        sortable: false,
        thClass:
          'py-3.5 pl-3 pr-5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-8 w-28 animate-pulse rounded-md bg-gray-100',
      },
    ];
  });

  // ── Literal class strings — TW scanner must see these ──────────────────────
  readonly checkboxCls =
    'h-4 w-4 cursor-pointer rounded border-gray-300 accent-[#731514]';

  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-1.5 min-w-[8rem] rounded-md border border-[#731514] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly ghostBtnCls =
    'inline-flex items-center justify-center gap-1.5 min-w-[8rem] rounded-md border border-gray-900 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-900 transition-colors duration-150 hover:bg-gray-900/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly aprobarSelBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md bg-[#731514] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly rubroInversionCls =
    'inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700';

  readonly rubroFuncionamientoCls =
    'inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600';

  // ── Lifecycle ───────────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.cargarSolicitudes();
  }

  // ── Data loading ────────────────────────────────────────────────────────────
  private cargarSolicitudes(): void {
    const doc = getDocumento();
    if (!doc) {
      this.cargando.set(false);
      this.errorCarga.set(true);
      return;
    }

    this.cargando.set(true);
    this.errorCarga.set(false);

    this.midSvc.getSolicitudesOrdenador(doc).subscribe({
      next: (res) => {
        const raw = extractData<PagoContratistaCdpRpRaw[]>(res) ?? [];
        this.cumplidos.set(raw.map(this.normalize));
        this.cargando.set(false);
      },
      error: () => {
        this.errorCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

  private readonly normalize = (r: PagoContratistaCdpRpRaw): CumplidoBandejaItem => {
    const pago = r.PagoMensual;
    const mes = Number(pago.Mes) || 0;
    return {
      pagoMensualId: pago.Id,
      nombreContratista: r.NombrePersona ?? '',
      documento: pago.DocumentoPersonaId ?? '',
      numeroContrato: pago.NumeroContrato ?? '',
      vigencia: Number(pago.VigenciaContrato) || 0,
      mes,
      mesNombre: '',
      ano: Number(pago.Ano) || 0,
      estado: pago.EstadoPagoMensualId?.CodigoAbreviacion ?? '',
      estadoNombre: '',
      dependencia: r.NombreDependencia ?? '',
      rubro: r.Rubro ?? '',
      cargoResponsable: pago.CargoResponsable ?? '',
      documentoPersonaId: pago.DocumentoPersonaId ?? '',
    };
  };

  // ── Selection ───────────────────────────────────────────────────────────────
  isSelected(id: number): boolean {
    return this.selectedIds().has(id);
  }

  toggleSelect(id: number): void {
    this.selectedIds.update((set) => {
      const next = new Set(set);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  toggleSelectAll(): void {
    const visibleAs = this.cumplidosFiltrados().filter((c) => c.estado === 'AS');
    if (this.allAsSelected()) {
      this.selectedIds.update((set) => {
        const next = new Set(set);
        visibleAs.forEach((c) => next.delete(c.pagoMensualId));
        return next;
      });
    } else {
      this.selectedIds.update((set) => {
        const next = new Set(set);
        visibleAs.forEach((c) => next.add(c.pagoMensualId));
        return next;
      });
    }
  }

  // ── Sorting ─────────────────────────────────────────────────────────────────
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

  // ── Panel ───────────────────────────────────────────────────────────────────
  abrirPanel(item: CumplidoBandejaItem): void {
    this.selectedItem.set(item);
  }

  cerrarPanel(): void {
    this.selectedItem.set(null);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────
  accionBtnClass(estado: string): string {
    return estado === 'AS' ? this.primaryBtnCls : this.ghostBtnCls;
  }

  accionBtnLabel(estado: string): string {
    return estado === 'AS'
      ? this.translate.instant('BANDEJA_ORDENADOR.BTN_REVISAR')
      : this.translate.instant('BANDEJA_ORDENADOR.BTN_VER');
  }

  rubroBadgeClass(rubro: string): string {
    return rubro === 'Inversión' ? this.rubroInversionCls : this.rubroFuncionamientoCls;
  }

  // ── Approve (single) — AS → AP ──────────────────────────────────────────────
  async handleAprobar(pagoMensualId: number): Promise<void> {
    const item = this.cumplidos().find((c) => c.pagoMensualId === pagoMensualId);
    if (!item) return;

    const confirmed = await this.confirmSvc.confirm({
      title: this.translate.instant('BANDEJA_ORDENADOR.APROBAR_TITULO'),
      message: this.translate.instant('BANDEJA_ORDENADOR.APROBAR_MSG'),
      confirmLabel: this.translate.instant('BANDEJA_ORDENADOR.APROBAR_CONFIRM'),
      cancelLabel: this.translate.instant('BANDEJA_ORDENADOR.CANCELAR'),
    });
    if (!confirmed.confirmed) return;

    const result = await this.aprobarUno(item);
    if (result.success) {
      this.cumplidos.update((list) =>
        list.map((c) => (c.pagoMensualId !== pagoMensualId ? c : { ...c, estado: 'AP' })),
      );
      this.selectedIds.update((set) => {
        const next = new Set(set);
        next.delete(pagoMensualId);
        return next;
      });
      this.selectedItem.set(null);
    } else {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_ORDENADOR.APROBAR_ERROR_TITULO'),
        message: result.error ?? this.translate.instant('BANDEJA_ORDENADOR.APROBAR_ERROR_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_ORDENADOR.CERRAR'),
      });
    }
  }

  // ── Reject — AS → RO ────────────────────────────────────────────────────────
  // Rechazo no depende de informacion_ordenador — puede rechazar aunque ese endpoint falle.
  async handleRechazar(pagoMensualId: number): Promise<void> {
    const item = this.cumplidos().find((c) => c.pagoMensualId === pagoMensualId);
    if (!item) return;

    const confirmed = await this.confirmSvc.confirm({
      title: this.translate.instant('BANDEJA_ORDENADOR.RECHAZAR_TITULO'),
      message: this.translate.instant('BANDEJA_ORDENADOR.RECHAZAR_MSG'),
      confirmLabel: this.translate.instant('BANDEJA_ORDENADOR.RECHAZAR_CONFIRM'),
      cancelLabel: this.translate.instant('BANDEJA_ORDENADOR.CANCELAR'),
      variant: 'danger',
    });
    if (!confirmed.confirmed) return;

    // Estado RO es obligatorio
    let estadoRoId: number;
    try {
      const estadoRes = await firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('RO'));
      const estados = extractData<{ Id: number }[]>(estadoRes);
      if (!estados?.[0]?.Id) throw new Error('Estado RO no encontrado');
      estadoRoId = estados[0].Id;
    } catch {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_ORDENADOR.ERROR_RO_TITULO'),
        message: this.translate.instant('BANDEJA_ORDENADOR.ERROR_RO_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_ORDENADOR.CERRAR'),
      });
      return;
    }

    // informacion_ordenador: intento no bloqueante — fallo usa cargoResponsable como fallback
    let cargoOrdenador = item.cargoResponsable;
    try {
      const infoRes = await firstValueFrom(
        this.midSvc.getInfoOrdenador(item.numeroContrato, String(item.vigencia)),
      );
      const info = extractData<InformacionOrdenador>(infoRes);
      if (info?.Cargo) cargoOrdenador = info.Cargo;
    } catch {
      console.warn(
        '[BandejaOrdenador] getInfoOrdenador falló en rechazo; usando cargoResponsable como fallback',
      );
    }

    const docEjecutor = getDocumento();
    const body = {
      Pago: {
        Id: item.pagoMensualId,
        EstadoPagoMensualId: { Id: estadoRoId },
        DocumentoResponsableId: item.documentoPersonaId,
        CargoResponsable: 'CONTRATISTA',
        FechaModificacion: new Date(),
        Mes: item.mes,
        Ano: item.ano,
        NumeroContrato: item.numeroContrato,
        DocumentoPersonaId: item.documentoPersonaId,
        VigenciaContrato: item.vigencia,
      },
      // Sin prefijo "ORDENADOR: " — replica el comportamiento del sistema actual
      CargoEjecutor: cargoOrdenador.substring(0, 69),
      DocumentoEjecutor: docEjecutor,
    };

    try {
      await firstValueFrom(this.crudSvc.updatePagoMensualAuditoria(item.pagoMensualId, body));
      this.cumplidos.update((list) =>
        list.map((c) => (c.pagoMensualId !== pagoMensualId ? c : { ...c, estado: 'RO' })),
      );
      this.selectedIds.update((set) => {
        const next = new Set(set);
        next.delete(pagoMensualId);
        return next;
      });
      this.selectedItem.set(null);
    } catch {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_ORDENADOR.RECHAZAR_ERROR_TITULO'),
        message: this.translate.instant('BANDEJA_ORDENADOR.RECHAZAR_ERROR_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_ORDENADOR.CERRAR'),
      });
    }
  }

  // ── Bulk approve — tr_aprobacion_masiva_pagos ────────────────────────────────
  // El CRUD hardcodea el estado a AP (id=5) y solo actualiza estado+fecha_modificacion.
  // CargoEjecutor se obtiene del primer item seleccionado (igual que el sistema actual).
  async handleAprobarSeleccionados(): Promise<void> {
    const ids = [...this.selectedIds()];
    if (ids.length === 0) return;

    const confirmed = await this.confirmSvc.confirm({
      title: this.translate.instant('BANDEJA_ORDENADOR.MASIVO_TITULO'),
      message: ids.length === 1
        ? this.translate.instant('BANDEJA_ORDENADOR.MASIVO_MSG_UNO')
        : this.translate.instant('BANDEJA_ORDENADOR.MASIVO_MSG_VARIOS', { count: ids.length }),
      confirmLabel: this.translate.instant('BANDEJA_ORDENADOR.MASIVO_CONFIRM'),
      cancelLabel: this.translate.instant('BANDEJA_ORDENADOR.CANCELAR'),
    });
    if (!confirmed.confirmed) return;

    this.aprobandoMasivo.set(true);

    const items = ids
      .map((id) => this.cumplidos().find((c) => c.pagoMensualId === id && c.estado === 'AS'))
      .filter((item): item is CumplidoBandejaItem => !!item);

    if (items.length === 0) {
      this.aprobandoMasivo.set(false);
      return;
    }

    // CargoEjecutor: informacion_ordenador del primer item (como el sistema actual)
    const docEjecutor = getDocumento();
    let cargoEjecutor = items[0].cargoResponsable;
    try {
      const infoRes = await firstValueFrom(
        this.midSvc.getInfoOrdenador(items[0].numeroContrato, String(items[0].vigencia)),
      );
      const info = extractData<InformacionOrdenador>(infoRes);
      if (info?.Cargo) cargoEjecutor = info.Cargo;
    } catch {
      console.warn(
        '[BandejaOrdenador] getInfoOrdenador falló en aprobación masiva; usando cargoResponsable como fallback',
      );
    }

    const pagos = items.map((item) => ({
      Id: item.pagoMensualId,
      NumeroContrato: item.numeroContrato,
      VigenciaContrato: item.vigencia,
      Mes: item.mes,
      Ano: item.ano,
      DocumentoPersonaId: item.documentoPersonaId,
      // EstadoPagoMensualId debe ser un objeto no nulo; el CRUD lo pisa con 5 (AP)
      // en la línea `v.EstadoPagoMensualId.Id = 5`. Si llega nil → nil pointer dereference → 500.
      EstadoPagoMensualId: { Id: 0 },
    }));

    const body = {
      Pagos: pagos,
      CargoEjecutor: cargoEjecutor.substring(0, 69),
      DocumentoEjecutor: docEjecutor,
    };

    try {
      await firstValueFrom(this.crudSvc.aprobarMasivoOrdenador(body));
      const succeededIds = new Set(ids);
      this.cumplidos.update((list) =>
        list.map((c) => (succeededIds.has(c.pagoMensualId) ? { ...c, estado: 'AP' } : c)),
      );
      this.selectedIds.set(new Set());
    } catch {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_ORDENADOR.MASIVO_ERROR_TITULO'),
        message: this.translate.instant('BANDEJA_ORDENADOR.MASIVO_ERROR_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_ORDENADOR.CERRAR'),
      });
    }

    this.aprobandoMasivo.set(false);
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  // Ejecuta la aprobación individual de un item (sin diálogo de confirmación).
  // DocumentoEjecutor = getDocumento() SIEMPRE — campo de auditoría.
  // DocumentoResponsableId = getDocumento() — el ordenador del gasto autenticado.
  // CargoEjecutor: sin prefijo "ORDENADOR:" — replica el sistema actual.
  private async aprobarUno(
    item: CumplidoBandejaItem,
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const [estadoRes, infoRes] = await Promise.all([
        firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('AP')),
        firstValueFrom(this.midSvc.getInfoOrdenador(item.numeroContrato, String(item.vigencia))),
      ]);

      const estados = extractData<{ Id: number }[]>(estadoRes);
      if (!estados?.[0]?.Id) {
        return { success: false, error: this.translate.instant('BANDEJA_ORDENADOR.ERROR_AP_ESTADO') };
      }

      const info = extractData<InformacionOrdenador>(infoRes);
      if (!info) {
        return { success: false, error: this.translate.instant('BANDEJA_ORDENADOR.ERROR_INFO_ORD') };
      }

      const docEjecutor = getDocumento();
      const body = {
        Pago: {
          Id: item.pagoMensualId,
          EstadoPagoMensualId: { Id: estados[0].Id },
          DocumentoResponsableId: docEjecutor,
          CargoResponsable: info.Cargo,
          FechaModificacion: new Date(),
          Mes: item.mes,
          Ano: item.ano,
          NumeroContrato: item.numeroContrato,
          DocumentoPersonaId: item.documentoPersonaId,
          VigenciaContrato: item.vigencia,
        },
        // Sin prefijo "ORDENADOR:" — replica el comportamiento del sistema actual
        CargoEjecutor: info.Cargo.substring(0, 69),
        DocumentoEjecutor: docEjecutor,
      };

      await firstValueFrom(this.crudSvc.updatePagoMensualAuditoria(item.pagoMensualId, body));
      return { success: true };
    } catch {
      return { success: false, error: this.translate.instant('BANDEJA_ORDENADOR.ERROR_PROCESAR') };
    }
  }
}
