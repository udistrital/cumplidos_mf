import { Component, OnInit, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  DataTableComponent,
  TableColumn,
  TableCardDirective,
  TableRowDirective,
} from '../shared/data-table.component';
import { EmptyStateComponent } from '../shared/empty-state.component';
import { SearchInputComponent } from '../shared/search-input.component';
import {
  MultiSelectDropdownComponent,
  MultiSelectOption,
} from '../shared/multi-select-dropdown.component';
import { SoportesPanelComponent, PanelCumplidoData } from '../shared/soportes-panel.component';
import { CumplidosCrudService } from '../services/cumplidos-crud.service';
import { CumplidosMidService } from '../services/cumplidos-mid.service';
import { extractData } from '../utils/api.util';
import { MAIN_WIDE } from '../shared/layout';

const MES_NOMBRES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const THIS_YEAR = new Date().getFullYear();

const MESES_OPTIONS: MultiSelectOption[] = MES_NOMBRES.map((label, i) => ({
  value: String(i + 1),
  label,
}));

const RANGO_ANIOS_OPTIONS: MultiSelectOption[] = Array.from({ length: 4 }, (_, i) => THIS_YEAR - i)
  .map((y) => ({ value: String(y), label: String(y) }));

// ── Interfaces ────────────────────────────────────────────────────────────────

interface PagoAprobadoRaw {
  Id: number;
  NumeroContrato: string;
  VigenciaContrato: number;
  NumeroCDP?: string;
  VigenciaCDP?: number;
  DocumentoPersonaId: string;
  Mes: number;
  Ano: number;
  EstadoPagoMensualId?: { CodigoAbreviacion?: string };
}

interface ContratoDisponibilidadRp {
  NumeroContratoSuscrito: string;
  Vigencia: string;
  NombreDependencia: string;
}

interface CumplidoAprobadoItem {
  pagoMensualId: number;
  documento: string;
  numeroContrato: string;
  vigencia: number;
  mes: number;
  mesNombre: string;
  ano: number;
}

type SortCol = 'contrato' | 'vigencia' | 'ano' | 'mes';

function mapRaw(p: PagoAprobadoRaw): CumplidoAprobadoItem {
  return {
    pagoMensualId: p.Id,
    documento: p.DocumentoPersonaId,
    numeroContrato: p.NumeroContrato,
    vigencia: p.VigenciaContrato,
    mes: p.Mes,
    mesNombre: MES_NOMBRES[p.Mes - 1] ?? String(p.Mes),
    ano: p.Ano,
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-cumplidos-aprobados',
  standalone: true,
  imports: [
    DataTableComponent,
    TableRowDirective,
    TableCardDirective,
    EmptyStateComponent,
    SearchInputComponent,
    MultiSelectDropdownComponent,
    SoportesPanelComponent,
  ],
  templateUrl: './cumplidos-aprobados.component.html',
})
export class CumplidosAprobadosComponent implements OnInit {
  readonly mainCls = MAIN_WIDE;

  // ── State ─────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly cumplidos = signal<CumplidoAprobadoItem[]>([]);
  readonly busqueda = signal('');
  readonly filtroVigencias = signal<string[]>([]);
  readonly filtroAnios = signal<string[]>([]);
  readonly filtroMeses = signal<string[]>([]);
  readonly sortColumn = signal<SortCol | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly selectedItem = signal<CumplidoAprobadoItem | null>(null);
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // Dependencia: null=cargando, string=valor o 'No disponible'
  readonly panelDependencia = signal<string | null | undefined>(undefined);

  private apEstadoId = 0;

  // Cache: undefined=no consultado, null=consultado pero falló/vacío, array=contratos
  private readonly depCache = new Map<string, ContratoDisponibilidadRp[] | null>();

  // ── Static filter options ─────────────────────────────────────────────────
  readonly mesesOptions = MESES_OPTIONS;
  readonly vigenciasOptions = RANGO_ANIOS_OPTIONS;
  readonly aniosOptions = RANGO_ANIOS_OPTIONS;

  // ── Computed ──────────────────────────────────────────────────────────────
  readonly hayFiltrosActivos = computed(
    () =>
      this.busqueda() !== '' ||
      this.filtroVigencias().length > 0 ||
      this.filtroAnios().length > 0 ||
      this.filtroMeses().length > 0 ||
      Object.values(this.colFilterValues()).some((v) => v.length > 0),
  );

  readonly cumplidosFiltrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    let list = this.cumplidos();

    if (q) {
      list = list.filter(
        (c) =>
          c.documento.toLowerCase().includes(q) ||
          c.numeroContrato.toLowerCase().includes(q),
      );
    }
    if (this.filtroVigencias().length > 0) {
      list = list.filter((c) => this.filtroVigencias().includes(String(c.vigencia)));
    }
    if (this.filtroAnios().length > 0) {
      list = list.filter((c) => this.filtroAnios().includes(String(c.ano)));
    }
    if (this.filtroMeses().length > 0) {
      list = list.filter((c) => this.filtroMeses().includes(String(c.mes)));
    }

    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;

    if (col === 'contrato') {
      list = [...list].sort((a, b) => a.numeroContrato.localeCompare(b.numeroContrato) * dir);
    } else if (col === 'vigencia') {
      list = [...list].sort((a, b) => (a.vigencia - b.vigencia) * dir);
    } else if (col === 'ano') {
      list = [...list].sort((a, b) => (a.ano - b.ano) * dir);
    } else if (col === 'mes') {
      list = [...list].sort((a, b) => (a.mes - b.mes) * dir);
    }

    return list;
  });

  readonly footerText = computed(() => {
    const n = this.cumplidosFiltrados().length;
    const total = this.cumplidos().length;
    if (n === total) return `${n} cumplido${n !== 1 ? 's' : ''} aprobado${n !== 1 ? 's' : ''}`;
    return `${n} de ${total} cumplidos aprobados`;
  });

  readonly panelData = computed((): PanelCumplidoData | null => {
    const item = this.selectedItem();
    if (!item) return null;
    return {
      pagoMensualId: item.pagoMensualId,
      documento: item.documento,
      numeroContrato: item.numeroContrato,
      vigencia: String(item.vigencia),
      mes: item.mesNombre,
      ano: item.ano,
      estado: 'AP',
      dependencia: this.panelDependencia(),
    };
  });

  // ── Table columns ─────────────────────────────────────────────────────────
  readonly tableColumns: TableColumn[] = [
    {
      key: 'documento',
      header: 'Documento',
      sortable: false,
      thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'contrato',
      header: 'N\u00b0 Contrato',
      sortable: true,
      thClass: 'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-20 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'vigencia',
      header: 'Vigencia',
      sortable: true,
      thClass: 'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 lg:block',
    },
    {
      key: 'ano',
      header: 'A\u00f1o',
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
      key: 'accion',
      header: '',
      sortable: false,
      thClass: 'py-3.5 pl-3 pr-5',
      skHdr: 'h-2.5 w-8 animate-pulse rounded bg-gray-200',
      skCell: 'h-7 w-24 animate-pulse rounded-md bg-gray-100 mx-auto',
    },
  ];

  // ── Literal class strings ─────────────────────────────────────────────────
  readonly labelCls =
    'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-400';
  readonly limpiarBtnCls =
    'inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-500 transition-colors duration-150 hover:border-gray-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly verBtnCls =
    'inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-[#731514]/30 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  constructor(
    private readonly crudSvc: CumplidosCrudService,
    private readonly midSvc: CumplidosMidService,
  ) {}

  ngOnInit(): void {
    firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('AP'))
      .then((res) => {
        const data = extractData<{ Id: number }[]>(res);
        this.apEstadoId = data?.[0]?.Id ?? 0;
        this.cargar();
      })
      .catch(() => {
        this.error.set('No se pudo obtener el estado AP. Intente recargar la página.');
        this.cargando.set(false);
      });
  }

  private cargar(): void {
    if (!this.apEstadoId) {
      this.cargando.set(false);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    firstValueFrom(
      this.crudSvc.getPagosMensualesByQuery(
        `EstadoPagoMensualId.Id:${this.apEstadoId}`,
        'Ano,Mes',
        'desc,desc',
        100,
      ),
    )
      .then((res) => {
        const data = extractData<PagoAprobadoRaw[]>(res);
        this.cumplidos.set((data ?? []).map(mapRaw));
      })
      .catch(() => {
        this.error.set('Error al cargar los cumplidos. Intente recargar la página.');
      })
      .finally(() => this.cargando.set(false));
  }

  // ── Sorting & Filtering ───────────────────────────────────────────────────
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

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtroVigencias.set([]);
    this.filtroAnios.set([]);
    this.filtroMeses.set([]);
    this.colFilterValues.set({});
  }

  // ── Panel ─────────────────────────────────────────────────────────────────
  abrirPanel(item: CumplidoAprobadoItem): void {
    this.selectedItem.set(item);
    this.resolverDependencia(item);
  }

  cerrarPanel(): void {
    this.selectedItem.set(null);
    this.panelDependencia.set(undefined);
  }

  private resolverDependencia(item: CumplidoAprobadoItem): void {
    const doc = item.documento;

    if (this.depCache.has(doc)) {
      const contratos = this.depCache.get(doc)!;
      this.panelDependencia.set(this.buscarDependencia(contratos, item));
      return;
    }

    // Primera vez — mostrar spinner
    this.panelDependencia.set(null);

    firstValueFrom(this.midSvc.getContratosContratista(doc))
      .then((res) => {
        const contratos = extractData<ContratoDisponibilidadRp[]>(res) ?? null;
        this.depCache.set(doc, contratos);
        // Solo actualizar si el panel sigue abierto para el mismo documento
        if (this.selectedItem()?.documento === doc) {
          this.panelDependencia.set(this.buscarDependencia(contratos, item));
        }
      })
      .catch(() => {
        this.depCache.set(doc, null);
        if (this.selectedItem()?.documento === doc) {
          this.panelDependencia.set('No disponible');
        }
      });
  }

  private buscarDependencia(
    contratos: ContratoDisponibilidadRp[] | null,
    item: CumplidoAprobadoItem,
  ): string {
    if (!contratos || contratos.length === 0) return 'No disponible';
    const match = contratos.find(
      (c) =>
        c.NumeroContratoSuscrito === item.numeroContrato &&
        c.Vigencia === String(item.vigencia),
    );
    return match?.NombreDependencia || 'No disponible';
  }
}
