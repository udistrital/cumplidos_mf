import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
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
import { extractData } from '../../utils/api.util';
import { getDocumento } from '../../utils/auth.util';
import { ESTADO_CONFIG, SORT_PRIORITY } from '../../shared/estado.constants';

// ── Static helpers ────────────────────────────────────────────────────────────

const MES_NOMBRES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const MES_ABREV = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const MESES = MES_NOMBRES.map((label, i) => ({ value: i + 1, label }));

const THIS_YEAR = new Date().getFullYear();
const ANIOS = Array.from({ length: 4 }, (_, i) => THIS_YEAR + 1 - i);

function formatFecha(date: Date): string {
  return `${date.getDate()} ${MES_ABREV[date.getMonth()]} ${date.getFullYear()}`;
}

// ── Domain interfaces ─────────────────────────────────────────────────────────

type EstadoCode = 'CD' | 'PRS' | 'AS' | 'AP' | 'RS' | 'RO';
type FiltroTab  = 'accion' | 'todos';
type SortCol    = 'ano' | 'mes' | 'estado';

interface SolicitudItem {
  pagoMensualId: number;
  mes: number;
  mesNombre: string;
  ano: number;
  estado: EstadoCode;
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
  private readonly router = inject(Router);
  private readonly crudSvc = inject(CumplidosCrudService);

  // ── Route params ───────────────────────────────────────────────────────────
  readonly numeroContrato: string;
  readonly cdp: string;
  readonly vigenciaCdp: string;
  readonly vigencia: string;
  readonly dependencia: string;

  // ── State ──────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  private readonly _solicitudes = signal<SolicitudItem[]>([]);

  readonly filtroActivo = signal<FiltroTab>('accion');
  readonly sortColumn = signal<SortCol | null>('ano');
  readonly sortDirection = signal<'asc' | 'desc'>('desc');
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // Form nueva solicitud
  readonly formAnio = signal<number | null>(null);
  readonly formMes = signal<number | null>(null);
  readonly formError = signal<string | null>(null);
  readonly creando = signal(false);

  // ── Static options ─────────────────────────────────────────────────────────
  readonly aniosOptions: SingleSelectOption[] = ANIOS.map((a) => ({ value: String(a), label: String(a) }));
  readonly mesesOptions: SingleSelectOption[] = MESES.map((m) => ({ value: String(m.value), label: m.label }));

  readonly formAnioStr = computed(() => (this.formAnio() != null ? String(this.formAnio()) : ''));
  readonly formMesStr = computed(() => (this.formMes() != null ? String(this.formMes()) : ''));

  // ── Column definitions ─────────────────────────────────────────────────────
  readonly tableColumns: TableColumn[] = [
    {
      key: 'numContrato',
      header: 'N° Contrato',
      sortable: false,
      thClass: 'w-32 py-3 pl-5 pr-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
      skHdr: 'h-2.5 w-10 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-10 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'cdp',
      header: 'CDP',
      sortable: false,
      thClass: 'hidden w-24 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 w-16 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-4 w-16 animate-pulse rounded bg-gray-100 lg:block',
    },
    {
      key: 'vigenciaCdp',
      header: 'Vigencia CDP',
      sortable: false,
      thClass: 'hidden w-24 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-4 w-24 animate-pulse rounded bg-gray-100 lg:block',
    },
    {
      key: 'ano',
      header: 'Año',
      sortable: true,
      filterable: true,
      filterSort: 'numeric-desc',
      thClass: 'w-16 px-3 py-3 text-center',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-10 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'mes',
      header: 'Mes',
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
      header: 'Fecha creación',
      sortable: false,
      thClass: 'w-28 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
      skHdr: 'h-2.5 w-24 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'estado',
      header: 'Estado',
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
      header: 'Acción',
      sortable: false,
      thClass: 'w-44 py-3 px-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
      skHdr: 'h-2.5 w-28 animate-pulse rounded bg-gray-200',
      skCell: 'h-8 w-28 animate-pulse rounded-md bg-gray-100',
    },
  ];

  // ── Computed ───────────────────────────────────────────────────────────────

  readonly solicitudesFiltradas = computed(() => {
    let list = this._solicitudes();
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
    return list;
  });

  readonly accionCount = computed(() =>
    this._solicitudes().filter((s) => s.estado === 'CD' || s.estado === 'RS' || s.estado === 'RO').length,
  );

  readonly tabItems = computed<TabItem[]>(() => [
    { id: 'accion', label: 'Requieren atención', count: this.accionCount() },
    { id: 'todos', label: 'Todos' },
  ]);

  readonly footerText = computed(() => {
    const n = this.solicitudesFiltradas().length;
    return `${n} ${n === 1 ? 'solicitud' : 'solicitudes'}`;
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
            mesNombre: MES_NOMBRES[p.Mes - 1] ?? String(p.Mes),
            ano: p.Ano,
            estado: (p.EstadoPagoMensualId?.CodigoAbreviacion ?? 'CD') as EstadoCode,
            estadoNombre: ESTADO_CONFIG[p.EstadoPagoMensualId?.CodigoAbreviacion]?.label ?? p.EstadoPagoMensualId?.CodigoAbreviacion ?? 'CD',
            fechaCreacion: p.FechaCreacion
              ? formatFecha(new Date(p.FechaCreacion))
              : '—',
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
    if (estado === 'CD') return 'Cargar soportes';
    if (estado === 'RS' || estado === 'RO') return 'Corregir soportes';
    return 'Ver detalle';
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
      this.formError.set('Selecciona el mes y el año antes de crear.');
      return;
    }
    const duplicado = this._solicitudes().some((s) => s.mes === mes && s.ano === ano);
    if (duplicado) {
      this.formError.set('Ya existe una solicitud para ese período.');
      return;
    }
    const doc = getDocumento();
    if (!doc) {
      this.formError.set('No se pudo obtener el documento del usuario.');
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
        this.formError.set('No se pudo obtener el estado inicial. Intente de nuevo.');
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
        this.formError.set('El pago se creó pero no se pudo leer su identificador. Recarga la página.');
        return;
      }

      const nueva: SolicitudItem = {
        pagoMensualId: newId,
        mes,
        mesNombre: MES_NOMBRES[mes - 1],
        ano,
        estado: 'CD',
        estadoNombre: ESTADO_CONFIG['CD'].label,
        fechaCreacion: formatFecha(new Date()),
      };
      this._solicitudes.update((list) => [nueva, ...list]);
      this.formMes.set(null);
      this.formAnio.set(null);
    } catch {
      this.formError.set('Error al crear la solicitud. Intente de nuevo.');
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
