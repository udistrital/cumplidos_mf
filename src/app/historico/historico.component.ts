import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { catchError, EMPTY, of } from 'rxjs';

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

const MESES_NOMBRES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const MESES_OPTIONS: MultiSelectOption[] = MESES_NOMBRES.map((label, i) => ({
  value: String(i + 1),
  label,
}));

const ESTADOS_OPTIONS: MultiSelectOption[] = Object.entries(ESTADO_CONFIG).map(
  ([code, cfg]) => ({ value: code, label: `${cfg.label} (${code})` }),
);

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
  ],
  templateUrl: './historico.component.html',
})
export class HistoricoComponent implements OnInit {
  private readonly midSvc = inject(CumplidosMidService);
  private readonly crudSvc = inject(CumplidosCrudService);

  // ── Layout ─────────────────────────────────────────────────────────────────
  readonly mainCls = MAIN_WIDE;

  // ── Static options ─────────────────────────────────────────────────────────
  readonly mesesOptions = MESES_OPTIONS;
  readonly estadosOptions = ESTADOS_OPTIONS;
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
  readonly formColapsado = signal(false);

  // ── Results state ──────────────────────────────────────────────────────────
  readonly resultados = signal<CumplidoHistoricoItem[]>([]);
  readonly buscado = signal(false);
  readonly loading = signal(false);
  readonly errorBusqueda = signal('');
  readonly selectedItem = signal<CumplidoHistoricoItem | null>(null);

  // ── Sort state ─────────────────────────────────────────────────────────────
  readonly sortColumn = signal<SortCol | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');

  // ── Computed ───────────────────────────────────────────────────────────────
  readonly cumplidosFiltrados = computed(() => {
    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;
    let list = this.resultados();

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
    return list;
  });

  readonly footerText = computed(() => {
    const n = this.resultados().length;
    return `${n} cumplido${n !== 1 ? 's' : ''}`;
  });

  readonly filtroResumen = computed((): Array<{ label: string; valor: string }> => {
    const pills: Array<{ label: string; valor: string }> = [];

    const deps = this.filtroDependencias();
    if (deps.length === 1) {
      const opt = this.dependenciasOptions().find((o) => o.value === deps[0]);
      pills.push({ label: 'Dependencia', valor: opt?.label ?? deps[0] });
    } else if (deps.length > 1) {
      pills.push({ label: 'Dependencia', valor: `${deps.length} seleccionadas` });
    }

    const ests = this.filtroEstados();
    if (ests.length === 1) {
      const cfg = ESTADO_CONFIG[ests[0]];
      pills.push({ label: 'Estado', valor: cfg ? `${cfg.label} (${ests[0]})` : ests[0] });
    } else if (ests.length > 1) {
      pills.push({ label: 'Estado', valor: `${ests.length} seleccionados` });
    }

    const anios = this.filtroAnios();
    if (anios.length === 1) pills.push({ label: 'Año', valor: anios[0] });
    else if (anios.length > 1) pills.push({ label: 'Año', valor: `${anios.length} seleccionados` });

    const meses = this.filtroMeses();
    if (meses.length === 1) {
      const m = MESES_OPTIONS.find((o) => o.value === meses[0]);
      pills.push({ label: 'Mes', valor: m?.label ?? meses[0] });
    } else if (meses.length > 1) {
      pills.push({ label: 'Mes', valor: `${meses.length} seleccionados` });
    }

    const vigs = this.filtroVigencias();
    if (vigs.length === 1) pills.push({ label: 'Vigencia', valor: vigs[0] });
    else if (vigs.length > 1) pills.push({ label: 'Vigencia', valor: `${vigs.length} seleccionadas` });

    const doc = this.filtroDocumento().trim();
    if (doc) pills.push({ label: 'Documento', valor: doc });

    const cont = this.filtroContrato().trim();
    if (cont) pills.push({ label: 'Contrato', valor: cont });

    return pills;
  });

  // ── Columns ────────────────────────────────────────────────────────────────
  readonly tableColumns: TableColumn[] = [
    {
      key: 'dependencia',
      header: 'Dependencia',
      sortable: true,
      thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 flex-1 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-4 w-40 animate-pulse rounded bg-gray-100 lg:block',
    },
    {
      key: 'rubro',
      header: 'Rubro',
      sortable: false,
      thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-5 w-28 animate-pulse rounded-full bg-gray-100 lg:block',
    },
    {
      key: 'documento',
      header: 'Documento',
      sortable: false,
      thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'nombre',
      header: 'Nombre',
      sortable: false,
      thClass: 'px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 flex-1 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-36 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'contrato',
      header: 'Nº Contrato',
      sortable: true,
      thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-20 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'vigencia',
      header: 'Vigencia',
      sortable: false,
      thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 lg:block',
    },
    {
      key: 'ano',
      header: 'Año',
      sortable: true,
      thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'mes',
      header: 'Mes',
      sortable: true,
      thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'estado',
      header: 'Estado',
      sortable: true,
      thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-16 animate-pulse rounded bg-gray-200',
      skCell: 'h-5 w-24 animate-pulse rounded-full bg-gray-100',
    },
    {
      key: 'accion',
      header: 'Acciones',
      sortable: false,
      thClass: 'py-3.5 pl-3 pr-5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-28 animate-pulse rounded bg-gray-200',
      skCell: 'h-8 w-36 animate-pulse rounded-md bg-gray-100',
    },
  ];

  // ── Literal class strings ──────────────────────────────────────────────────
  readonly labelCls =
    'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-400';

  readonly inputCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm transition-colors duration-150 focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';

  readonly buscarBtnCls =
    'inline-flex items-center gap-1.5 rounded-md bg-[#731514] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly limpiarBtnCls =
    'inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 transition-colors duration-150 hover:border-gray-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly editarFiltrosBtnCls =
    'inline-flex items-center gap-1.5 rounded-md bg-[#731514] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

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
      ? 'Inversión'
      : 'Funcionamiento';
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

  // ── Sorting ────────────────────────────────────────────────────────────────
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
      this.formError.set('El campo Dependencia es obligatorio. Selecciona al menos una.');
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
          this.errorBusqueda.set(
            'El servicio no pudo completar la consulta. Verifique los filtros e intente nuevamente.',
          );
          this.loading.set(false);
          return EMPTY;
        }),
      )
      .subscribe((res) => {
        const data = extractData<SolicitudPagoRaw[]>(res);
        this.resultados.set(this.mapResultados(data ?? []));
        this.buscado.set(true);
        this.formColapsado.set(true);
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
        mesNombre: MESES_NOMBRES[mesNum - 1] ?? '—',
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
  editarFiltros(): void {
    this.formColapsado.set(false);
  }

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
    this.formColapsado.set(false);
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
          alert('No hay documentos disponibles para descargar.');
          return;
        }
        const a = document.createElement('a');
        a.href = `data:application/zip;base64,${data.file}`;
        a.download = data.nombre.endsWith('.zip') ? data.nombre : `${data.nombre}.zip`;
        a.click();
      });
  }
}
