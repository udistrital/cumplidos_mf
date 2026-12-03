import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { catchError, EMPTY, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import {
  DataTableComponent,
  TableCardDirective,
  TableColumn,
  TableRowDirective,
} from '../shared/data-table.component';
import { EstadoChipComponent } from '../shared/estado-chip.component';
import { EmptyStateComponent } from '../shared/empty-state.component';
import {
  MultiSelectDropdownComponent,
  MultiSelectOption,
} from '../shared/multi-select-dropdown.component';
import {
  CumplidoHistoricoItem,
  HistoricoDetallePanelComponent,
} from './historico-detalle-panel.component';
import { CumplidosMidService } from '../services/cumplidos-mid.service';
import { CumplidosCrudService } from '../services/cumplidos-crud.service';
import { extractData } from '../utils/api.util';
import { getDocumento, getRolesUsuario } from '../utils/auth.util';
import { ESTADO_CONFIG, SORT_PRIORITY } from '../shared/estado.constants';
import { MAIN_WIDE } from '../shared/layout';

type SortCol = 'dependencia' | 'contrato' | 'mes' | 'ano' | 'estado';

function generarAniosOptions(): MultiSelectOption[] {
  const actual = new Date().getFullYear();
  const opts: MultiSelectOption[] = [];
  for (let y = actual; y >= 2017; y--) {
    opts.push({ value: String(y), label: String(y) });
  }
  return opts;
}

interface SolicitudPagoRaw {
  NombreDependencia: string;
  Rubro: string;
  DocumentoContratista: string;
  NombreContratista: string;
  Vigencia: string;
  Ano: string;
  Mes: string;
  Estado: string;
  CodigoAbreviacion: string;
  IdPagoMensual: string;
  NumeroContrato: string;
}

interface DependenciaSimple {
  Codigo: string;
  Nombre: string;
}

interface EstadoCrudRaw {
  Id: number;
  Nombre: string;
  CodigoAbreviacion: string;
}

@Component({
  selector: 'app-historico',
  standalone: true,
  imports: [
    DataTableComponent,
    TableRowDirective,
    TableCardDirective,
    EstadoChipComponent,
    EmptyStateComponent,
    HistoricoDetallePanelComponent,
    MultiSelectDropdownComponent,
    TranslateModule,
  ],
  templateUrl: './historico.component.html',
})
export class HistoricoComponent implements OnInit {
  private readonly midSvc = inject(CumplidosMidService);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe((e) => this.translateLang.set(e.lang));
  }

  // ── Layout ─────────────────────────────────────────────────────────────────
  readonly mainCls = MAIN_WIDE;

  // ── Static options ─────────────────────────────────────────────────────────
  readonly mesesOptions = computed<MultiSelectOption[]>(() => {
    this.translateLang();
    return Array.from({ length: 12 }, (_, i) => ({
      value: String(i + 1),
      label: this.translate.instant(`MESES.${i + 1}`),
    }));
  });

  readonly estadosOptions = computed<MultiSelectOption[]>(() => {
    this.translateLang();
    return Object.entries(ESTADO_CONFIG).map(([code]) => ({
      value: code,
      label: `${this.translate.instant(`ESTADOS.${code}`)} (${code})`,
    }));
  });

  readonly aniosOptions = generarAniosOptions();
  readonly vigenciasOptions = generarAniosOptions();

  // ── Dynamic options (loaded on init) ───────────────────────────────────────
  readonly dependenciasOptions = signal<MultiSelectOption[]>([]);
  readonly codeToId = signal<Record<string, number>>({});
  readonly loadingOpciones = signal(true);

  // ── Filter state ───────────────────────────────────────────────────────────
  readonly filtroDependencias = signal<string[]>([]);
  readonly filtroEstados = signal<string[]>([]);
  readonly filtroAnios = signal<string[]>([]);
  readonly filtroMeses = signal<string[]>([]);
  readonly filtroVigencias = signal<string[]>([]);
  readonly filtroDocumento = signal('');
  readonly filtroContrato = signal('');
  readonly formError = signal('');

  // ── Results state ──────────────────────────────────────────────────────────
  readonly resultados = signal<CumplidoHistoricoItem[]>([]);
  readonly buscado = signal(false);
  readonly loading = signal(false);
  readonly errorBusqueda = signal('');
  readonly selectedItem = signal<CumplidoHistoricoItem | null>(null);

  // ── Sort / column-filter state ─────────────────────────────────────────────
  readonly sortColumn = signal<SortCol | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // ── Computed ───────────────────────────────────────────────────────────────
  readonly cumplidosFiltrados = computed(() => {
    const _lang = this.translateLang();
    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;
    const filters = this.colFilterValues();
    let list = this.resultados();

    for (const [key, values] of Object.entries(filters)) {
      if (!values.length) continue;
      list = list.filter((item) => {
        const v = (item as unknown as Record<string, unknown>)[key];
        return values.includes(String(v));
      });
    }

    if (col === 'dependencia') {
      list = [...list].sort((a, b) => a.dependencia.localeCompare(b.dependencia) * dir);
    } else if (col === 'contrato') {
      list = [...list].sort((a, b) => a.numeroContrato.localeCompare(b.numeroContrato) * dir);
    } else if (col === 'mes') {
      list = [...list].sort((a, b) => (a.mes - b.mes) * dir);
    } else if (col === 'ano') {
      list = [...list].sort((a, b) => (a.ano - b.ano) * dir);
    } else if (col === 'estado') {
      list = [...list].sort(
        (a, b) => ((SORT_PRIORITY[a.estado] ?? 99) - (SORT_PRIORITY[b.estado] ?? 99)) * dir,
      );
    }
    return list.map((item) => ({
      ...item,
      mesNombre: this.translate.instant(`MESES.${item.mes}`),
    }));
  });

  readonly footerText = computed(() => {
    this.translateLang();
    const filtered = this.cumplidosFiltrados().length;
    const total = this.resultados().length;
    if (filtered === total) {
      return filtered === 1
        ? this.translate.instant('HISTORICO.FOOTER_UNO')
        : this.translate.instant('HISTORICO.FOOTER_VARIOS', { count: filtered });
    }
    return this.translate.instant('HISTORICO.FOOTER_FILTRADO', { n: filtered, total });
  });

  readonly filtroResumen = computed((): Array<{ label: string; valor: string }> => {
    this.translateLang();
    const pills: Array<{ label: string; valor: string }> = [];

    const deps = this.filtroDependencias();
    if (deps.length === 1) {
      const opt = this.dependenciasOptions().find((o) => o.value === deps[0]);
      pills.push({ label: this.translate.instant('HISTORICO.LABEL_DEP'), valor: opt?.label ?? deps[0] });
    } else if (deps.length > 1) {
      pills.push({ label: this.translate.instant('HISTORICO.LABEL_DEP'), valor: this.translate.instant('HISTORICO.N_SELECCIONADAS', { count: deps.length }) });
    }

    const ests = this.filtroEstados();
    if (ests.length === 1) {
      pills.push({ label: this.translate.instant('HISTORICO.LABEL_ESTADO'), valor: `${this.translate.instant(`ESTADOS.${ests[0]}`)} (${ests[0]})` });
    } else if (ests.length > 1) {
      pills.push({ label: this.translate.instant('HISTORICO.LABEL_ESTADO'), valor: this.translate.instant('HISTORICO.N_SELECCIONADOS', { count: ests.length }) });
    }

    const anios = this.filtroAnios();
    if (anios.length === 1) pills.push({ label: this.translate.instant('HISTORICO.LABEL_ANIO'), valor: anios[0] });
    else if (anios.length > 1) pills.push({ label: this.translate.instant('HISTORICO.LABEL_ANIO'), valor: this.translate.instant('HISTORICO.N_SELECCIONADOS', { count: anios.length }) });

    const meses = this.filtroMeses();
    if (meses.length === 1) {
      pills.push({ label: this.translate.instant('HISTORICO.LABEL_MES'), valor: this.translate.instant(`MESES.${meses[0]}`) });
    } else if (meses.length > 1) {
      pills.push({ label: this.translate.instant('HISTORICO.LABEL_MES'), valor: this.translate.instant('HISTORICO.N_SELECCIONADOS', { count: meses.length }) });
    }

    const vigs = this.filtroVigencias();
    if (vigs.length === 1) pills.push({ label: this.translate.instant('HISTORICO.LABEL_VIGENCIA'), valor: vigs[0] });
    else if (vigs.length > 1) pills.push({ label: this.translate.instant('HISTORICO.LABEL_VIGENCIA'), valor: this.translate.instant('HISTORICO.N_SELECCIONADAS', { count: vigs.length }) });

    const doc = this.filtroDocumento().trim();
    if (doc) pills.push({ label: this.translate.instant('HISTORICO.LABEL_DOC'), valor: doc });

    const cont = this.filtroContrato().trim();
    if (cont) pills.push({ label: this.translate.instant('HISTORICO.LABEL_CONTRATO'), valor: cont });

    return pills;
  });

  // ── Columns ────────────────────────────────────────────────────────────────
  readonly tableColumns = computed((): TableColumn[] => {
    this.translateLang();
    return [
      {
        key: 'dependencia',
        header: this.translate.instant('HISTORICO.COL_DEP'),
        sortable: true, filterable: true,
        thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 flex-1 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-40 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'rubro',
        header: this.translate.instant('HISTORICO.COL_RUBRO'),
        sortable: false, filterable: true,
        thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-5 w-28 animate-pulse rounded-full bg-gray-100 lg:block',
      },
      {
        key: 'documento',
        header: this.translate.instant('HISTORICO.COL_DOC'),
        sortable: false,
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'nombre',
        header: this.translate.instant('HISTORICO.COL_NOMBRE'),
        sortable: false,
        thClass: 'min-w-[10rem] px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 flex-1 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-36 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'contrato',
        header: this.translate.instant('HISTORICO.COL_CONTRATO'),
        sortable: true,
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-20 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'vigencia',
        header: this.translate.instant('HISTORICO.COL_VIGENCIA'),
        sortable: false, filterable: true, filterSort: 'numeric-desc',
        thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'ano',
        header: this.translate.instant('HISTORICO.COL_ANIO_SOL'),
        sortable: true, filterable: true, filterSort: 'numeric-desc',
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'mes',
        header: this.translate.instant('HISTORICO.COL_MES'),
        sortable: true, filterable: true, filterKey: 'mes', filterLabelKey: 'mesNombre', filterSort: 'numeric',
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'estado',
        header: this.translate.instant('HISTORICO.COL_ESTADO'),
        sortable: true, filterable: true, filterSort: 'flow',
        thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-16 animate-pulse rounded bg-gray-200',
        skCell: 'h-5 w-24 animate-pulse rounded-full bg-gray-100',
      },
      {
        key: 'accion',
        header: this.translate.instant('HISTORICO.COL_ACCIONES'),
        sortable: false,
        thClass: 'py-3.5 pl-3 pr-5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
        skHdr: 'h-2.5 w-28 animate-pulse rounded bg-gray-200',
        skCell: 'h-8 w-36 animate-pulse rounded-md bg-gray-100',
      },
    ];
  });

  // ── Literal class strings ──────────────────────────────────────────────────
  readonly labelCls =
    'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-400';

  readonly inputCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm transition-colors duration-150 focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';

  readonly buscarBtnCls =
    'inline-flex items-center gap-1.5 rounded-md bg-[#731514] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly limpiarBtnCls =
    'inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 transition-colors duration-150 hover:border-gray-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';


  readonly verDetalleBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#731514] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly descargarBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md border border-gray-900 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-900 transition-colors duration-150 hover:bg-gray-900/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly rubroInversionCls =
    'inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700';

  readonly rubroFuncionamientoCls =
    'inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600';

  // ── Helpers ────────────────────────────────────────────────────────────────
  rubroBadgeClass(rubro: string): string {
    return rubro?.toUpperCase() === 'INVERSION' || rubro?.toUpperCase() === 'INVERSIÓN'
      ? this.rubroInversionCls
      : this.rubroFuncionamientoCls;
  }

  rubroLabel(rubro: string): string {
    return rubro?.toUpperCase() === 'INVERSION' || rubro?.toUpperCase() === 'INVERSIÓN'
      ? this.translate.instant('HISTORICO.RUBRO_INVERSION')
      : this.translate.instant('HISTORICO.RUBRO_FUNCIONAMIENTO');
  }

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.cargarDependencias();
    this.cargarEstados();
  }

  private cargarDependencias(): void {
    const roles = getRolesUsuario();
    const doc = getDocumento();

    if (roles.includes('CONTROL_INTERNO')) {
      this.midSvc
        .getDependenciasGenerales()
        .pipe(catchError(() => of(null)))
        .subscribe((res) => {
          const data = extractData<DependenciaSimple[]>(res);
          this.dependenciasOptions.set(this.toDependenciasOpts(data ?? []));
          this.loadingOpciones.set(false);
        });
    } else {
      this.midSvc
        .getDependenciasHistorico(doc ?? '')
        .pipe(catchError(() => of(null)))
        .subscribe((res) => {
          const data = extractData<{ 'Dependencias Supervisor': DependenciaSimple[]; 'Dependencias Ordenador': DependenciaSimple[] }>(res);
          const sup = data?.['Dependencias Supervisor'] ?? [];
          const ord = data?.['Dependencias Ordenador'] ?? [];
          const merged = this.deduplicarDependencias([...sup, ...ord]);
          this.dependenciasOptions.set(this.toDependenciasOpts(merged));
          this.loadingOpciones.set(false);
        });
    }
  }

  private cargarEstados(): void {
    this.crudSvc
      .getAllEstadosPagoMensual()
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        const data = extractData<EstadoCrudRaw[]>(res);
        const map: Record<string, number> = {};
        (data ?? []).forEach((e) => {
          if (e.CodigoAbreviacion) map[e.CodigoAbreviacion] = e.Id;
        });
        this.codeToId.set(map);
      });
  }

  private toDependenciasOpts(deps: DependenciaSimple[]): MultiSelectOption[] {
    return deps
      .filter((d) => {
        if (!d.Codigo || !d.Nombre) return false;
        const nombre = d.Nombre.trim().toUpperCase();
        if (nombre === '' || nombre === 'PENDIENTE') return false;
        return true;
      })
      .sort((a, b) => a.Nombre.localeCompare(b.Nombre))
      .map((d) => ({ value: d.Codigo, label: d.Nombre }));
  }

  private deduplicarDependencias(deps: DependenciaSimple[]): DependenciaSimple[] {
    const seen = new Set<string>();
    return deps.filter((d) => {
      if (!d.Codigo || seen.has(d.Codigo)) return false;
      seen.add(d.Codigo);
      return true;
    });
  }

  // ── Sorting / column filtering ─────────────────────────────────────────────
  onColFilterChange(e: { column: string; values: string[] }): void {
    this.colFilterValues.update((cv) => ({ ...cv, [e.column]: e.values }));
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

  // ── Buscar ─────────────────────────────────────────────────────────────────
  buscar(): void {
    if (this.filtroDependencias().length === 0) {
      this.formError.set(this.translate.instant('HISTORICO.ERROR_DEP_REQUERIDA'));
      return;
    }
    this.formError.set('');
    this.errorBusqueda.set('');
    this.loading.set(true);

    const estadosIds = this.filtroEstados()
      .map((code) => {
        const id = this.codeToId()[code];
        return id !== undefined ? String(id) : null;
      })
      .filter((v): v is string => v !== null);

    const body = {
      dependencias: this.filtroDependencias().map((d) => `'${d}'`).join(','),
      vigencias: this.filtroVigencias().join(','),
      documentos_persona_id: this.filtroDocumento().trim(),
      numeros_contratos: this.filtroContrato().trim(),
      meses: this.filtroMeses().join(','),
      anios: this.filtroAnios().join(','),
      estados_pagos: estadosIds.join(','),
    };

    this.midSvc
      .buscarHistorico(body)
      .pipe(
        catchError(() => {
          this.errorBusqueda.set(this.translate.instant('HISTORICO.ERROR_BUSQUEDA'));
          this.loading.set(false);
          return EMPTY;
        }),
      )
      .subscribe((res) => {
        const data = extractData<SolicitudPagoRaw[]>(res);
        this.resultados.set(this.mapResultados(data ?? []));
        this.buscado.set(true);
        this.sortColumn.set(null);
        this.loading.set(false);
      });
  }

  private mapResultados(raw: SolicitudPagoRaw[]): CumplidoHistoricoItem[] {
    return raw.map((item) => {
      const mesNum = parseInt(item.Mes, 10) || 0;
      return {
        pagoMensualId: parseInt(item.IdPagoMensual, 10),
        dependencia: item.NombreDependencia,
        rubro: item.Rubro,
        documento: item.DocumentoContratista,
        nombreContratista: item.NombreContratista,
        numeroContrato: item.NumeroContrato,
        vigencia: item.Vigencia,
        mes: mesNum,
        mesNombre: '',
        ano: parseInt(item.Ano, 10) || 0,
        estado: item.CodigoAbreviacion || item.Estado,
      };
    });
  }

  // ── Panel ──────────────────────────────────────────────────────────────────
  abrirDetalle(item: CumplidoHistoricoItem): void {
    this.selectedItem.set(item);
  }

  cerrarDetalle(): void {
    this.selectedItem.set(null);
  }

  // ── Filtros ────────────────────────────────────────────────────────────────
  limpiarFiltros(): void {
    this.filtroDependencias.set([]);
    this.filtroEstados.set([]);
    this.filtroAnios.set([]);
    this.filtroMeses.set([]);
    this.filtroVigencias.set([]);
    this.filtroDocumento.set('');
    this.filtroContrato.set('');
    this.formError.set('');
    this.resultados.set([]);
    this.buscado.set(false);
    this.errorBusqueda.set('');
    this.sortColumn.set(null);
  }

  // ── Descarga ZIP ───────────────────────────────────────────────────────────
  descargarZip(item: CumplidoHistoricoItem): void {
    this.midSvc
      .getDownloadDocumentos(item.pagoMensualId)
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        const data = extractData<{ nombre: string; file: string }>(res);
        if (!data || !data.nombre || data.nombre === '___0_0') {
          alert(this.translate.instant('HISTORICO.SIN_DOCUMENTOS'));
          return;
        }
        const a = document.createElement('a');
        a.href = `data:application/zip;base64,${data.file}`;
        a.download = data.nombre.endsWith('.zip') ? data.nombre : `${data.nombre}.zip`;
        a.click();
      });
  }
}
