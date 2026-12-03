import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import {
  DataTableComponent,
  TableColumn,
  TableRowDirective,
  TableCardDirective,
} from '../shared/data-table.component';
import { firstValueFrom } from 'rxjs';
import { CumplidosMidService } from '../services/cumplidos-mid.service';
import { CumplidosCrudService } from '../services/cumplidos-crud.service';
import { getDocumento, getRolesUsuario } from '../utils/auth.util';
import { extractData, corregirDesfaseCRUD } from '../utils/api.util';
import { MAIN_WIDE } from '../shared/layout';

interface DependenciaSimple {
  Codigo: string;
  Nombre: string;
}

interface FechaCargaCumplido {
  Id: number;
  DocumentoSupervisor: number;
  Activo: boolean;
  FechaCreacion: string;
  FechaModificacion: string;
  FechaInicio: string;
  FechaFin: string;
  Anio: number;
  Mes: number;
  Dependencia: string;
}

interface FechaVista {
  id: number;
  anio: number;
  mes: number;
  mesNombre: string;
  tipo: 'no_periodo' | 'periodo';
  tipoLabel: string;
  fechaInicioIso: string | null;
  fechaFinIso: string | null;
  _raw: FechaCargaCumplido;
}

const SIN_LIMITE_DATE = '0001-01-01T00:00:00Z';
const THIS_YEAR = new Date().getFullYear();
const ANIOS = [THIS_YEAR, THIS_YEAR - 1];

function isSinLimite(isoDate: string | null | undefined): boolean {
  return !isoDate || isoDate.startsWith('0001-01-01');
}


@Component({
  selector: 'app-parametrizacion-fechas',
  standalone: true,
  imports: [DataTableComponent, TableRowDirective, TableCardDirective, TranslateModule],
  templateUrl: './parametrizacion-fechas.component.html',
})
export class ParametrizacionFechasComponent implements OnInit {
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  readonly mainCls = MAIN_WIDE;

  // ── Static options ──────────────────────────────────────────────────────
  readonly anios = ANIOS;
  readonly meses = computed(() => {
    this.translateLang();
    return Array.from({ length: 12 }, (_, i) => ({
      value: String(i + 1),
      label: this.translate.instant(`MESES.${i + 1}`),
    }));
  });

  // ── Dependencias ────────────────────────────────────────────────────────
  readonly loadingDeps = signal(true);
  readonly depsLoadError = signal<string | null>(null);
  readonly dependencias = signal<DependenciaSimple[]>([]);
  readonly selectedDepCodigo = signal('');

  readonly selectedDepNombre = computed(() => {
    const dep = this.dependencias().find((d) => d.Codigo === this.selectedDepCodigo());
    return dep?.Nombre ?? '';
  });

  // ── Parametrizaciones ───────────────────────────────────────────────────
  readonly loadingParams = signal(false);
  readonly parametrizaciones = signal<FechaCargaCumplido[]>([]);

  readonly fechasVista = computed((): FechaVista[] => {
    this.translateLang();
    return this.parametrizaciones().map((f) => ({
      id: f.Id,
      anio: f.Anio,
      mes: f.Mes,
      mesNombre: this.translate.instant(`MESES.${f.Mes}`),
      tipo: isSinLimite(f.FechaInicio) ? 'no_periodo' : 'periodo',
      tipoLabel: isSinLimite(f.FechaInicio)
        ? this.translate.instant('PARAM.BADGE_SIN_LIMITE')
        : this.translate.instant('PARAM.BADGE_PERIODO'),
      fechaInicioIso: isSinLimite(f.FechaInicio) ? null : f.FechaInicio,
      fechaFinIso: isSinLimite(f.FechaFin) ? null : f.FechaFin,
      _raw: f,
    }));
  });

  // ── Table state ──────────────────────────────────────────────────────────
  readonly sortColumn = signal<string | null>('anio');
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly colFilterValues = signal<Record<string, string[]>>({});

  readonly tableColumns = computed((): TableColumn[] => {
    this.translateLang();
    return [
      {
        key: 'anio', header: this.translate.instant('PARAM.COL_ANIO'), sortable: true,
        filterable: true, filterSort: 'numeric-desc',
        thClass: 'w-20 px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'mx-auto h-3 w-10 rounded bg-gray-200',
        skCell: 'mx-auto h-3 w-12 rounded bg-gray-100',
      },
      {
        key: 'mes', header: this.translate.instant('PARAM.COL_MES'), sortable: true,
        filterable: true, filterKey: 'mes', filterLabelKey: 'mesNombre', filterSort: 'numeric',
        thClass: 'w-32 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'mx-auto h-3 w-14 rounded bg-gray-200',
        skCell: 'mx-auto h-3 w-16 rounded bg-gray-100',
      },
      {
        key: 'tipoLabel', header: this.translate.instant('PARAM.COL_TIPO'), filterable: true,
        thClass: 'w-28 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'mx-auto h-3 w-10 rounded bg-gray-200',
        skCell: 'mx-auto h-3 w-14 rounded bg-gray-100',
      },
      {
        key: 'desde', header: this.translate.instant('PARAM.COL_DESDE'),
        thClass: 'w-36 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'mx-auto h-3 w-20 rounded bg-gray-200',
        skCell: 'mx-auto h-3 w-24 rounded bg-gray-100',
      },
      {
        key: 'hasta', header: this.translate.instant('PARAM.COL_HASTA'),
        thClass: 'w-36 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'mx-auto h-3 w-20 rounded bg-gray-200',
        skCell: 'mx-auto h-3 w-24 rounded bg-gray-100',
      },
      {
        key: 'accion', header: this.translate.instant('PARAM.COL_ACCION'),
        thClass: 'w-24 py-3 pr-5 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'mx-auto h-3 w-12 rounded bg-gray-200',
        skCell: 'mx-auto h-3 w-14 rounded bg-gray-100',
      },
    ];
  });

  readonly fechasVistaFiltradas = computed((): FechaVista[] => {
    const filters = this.colFilterValues();
    let list = this.fechasVista();
    for (const [key, values] of Object.entries(filters)) {
      if (!values.length) continue;
      list = list.filter((item) => {
        const v = (item as unknown as Record<string, unknown>)[key];
        return values.includes(String(v));
      });
    }
    const col = this.sortColumn();
    const dir = this.sortDirection();
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (!col || col === 'anio') {
        cmp = a.anio - b.anio || a.mes - b.mes;
      } else if (col === 'mes') {
        cmp = a.mes - b.mes || a.anio - b.anio;
      } else {
        const av = (a as unknown as Record<string, unknown>)[col];
        const bv = (b as unknown as Record<string, unknown>)[col];
        if (typeof av === 'number' && typeof bv === 'number') {
          cmp = av - bv;
        } else {
          cmp = String(av ?? '').localeCompare(String(bv ?? ''), 'es');
        }
      }
      return dir === 'asc' ? cmp : -cmp;
    });
    return list;
  });

  readonly footerText = computed(() => {
    this.translateLang();
    const total = this.fechasVista().length;
    const shown = this.fechasVistaFiltradas().length;
    if (total === 0) return '';
    if (shown === total) return this.translate.instant('PARAM.FOOTER_VARIOS', { count: total });
    return this.translate.instant('PARAM.FOOTER_FILTRADO', { n: shown, total });
  });

  // ── Selection form ──────────────────────────────────────────────────────
  readonly selectedAnio = signal('');
  readonly selectedMes = signal('');

  readonly puedeCargar = computed(
    () => !!this.selectedDepCodigo() && !!this.selectedAnio() && !!this.selectedMes(),
  );

  // ── Config panel ────────────────────────────────────────────────────────
  readonly mostrar = signal(false);
  readonly fechaExiste = signal(false);
  readonly fechaId = signal<number | null>(null);
  readonly fechaCreacion = signal<string | null>(null);

  readonly opcion = signal<'no_periodo' | 'periodo' | ''>('');
  readonly fechaInicio = signal('');
  readonly fechaFin = signal('');
  readonly horaInicio = signal('00:00');
  readonly horaFin = signal('23:59');

  readonly periodoValido = computed(() => {
    if (this.opcion() !== 'periodo') return true;
    const fi = this.fechaInicio();
    const ff = this.fechaFin();
    if (!fi || !ff) return true;
    return `${fi}T${this.horaInicio()}` <= `${ff}T${this.horaFin()}`;
  });

  readonly selAnioLabel = computed(() => this.selectedAnio() || null);
  readonly selMesLabel = computed(() => {
    this.translateLang();
    const v = this.selectedMes();
    return v ? this.translate.instant(`MESES.${parseInt(v, 10)}`) : null;
  });

  // ── Save state ──────────────────────────────────────────────────────────
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly guardadoOk = signal(false);
  readonly saveError = signal<string | null>(null);

  // ── CSS class literals ──────────────────────────────────────────────────
  readonly labelCls =
    'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-gray-400';
  readonly selectCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';
  readonly inputCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors duration-150 focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';
  readonly cargarBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#731514] bg-white px-3 py-2 text-sm font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514] disabled:opacity-40 disabled:cursor-not-allowed';
  readonly guardarBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#731514] bg-white px-4 py-2 text-sm font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514] disabled:opacity-40 disabled:cursor-not-allowed';
  readonly opcionActivaCls =
    'flex flex-col items-start gap-0.5 rounded-lg border-2 border-[#731514] bg-[#731514]/5 px-4 py-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly opcionInactivaCls =
    'flex flex-col items-start gap-0.5 rounded-lg border border-gray-200 bg-white px-4 py-3 text-left transition-colors duration-150 cursor-pointer hover:border-gray-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly editarFilaBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#731514] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly tipoBadgeSinLimiteCls =
    'inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600';
  readonly tipoBadgePeriodoCls =
    'inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700';

  private doc = '';
  private esSupervisor = false;

  constructor(
    private readonly midSvc: CumplidosMidService,
    private readonly crudSvc: CumplidosCrudService,
  ) {
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe((e) => this.translateLang.set(e.lang));
  }

  ngOnInit(): void {
    this.doc = getDocumento() ?? '';
    const roles = getRolesUsuario();
    this.esSupervisor = roles.includes('SUPERVISOR');
    const esOrdenador = roles.includes('ORDENADOR_DEL_GASTO');

    if (!this.esSupervisor && !esOrdenador) {
      this.depsLoadError.set(this.translate.instant('PARAM.ERROR_NO_ROL'));
      this.loadingDeps.set(false);
      return;
    }

    const obs$ = this.esSupervisor
      ? this.midSvc.getDependenciasSupervisor(this.doc)
      : this.midSvc.getDependenciasOrdenador(this.doc);

    firstValueFrom(obs$)
      .then((res) => {
        const deps = extractData<DependenciaSimple[]>(res);
        if (!deps || deps.length === 0) {
          this.depsLoadError.set(this.translate.instant('PARAM.ERROR_NO_DEPS'));
        } else {
          this.dependencias.set(deps);
          if (deps.length === 1) {
            this.selectedDepCodigo.set(deps[0].Codigo);
            this.loadParametrizaciones();
          }
        }
      })
      .catch(() => {
        this.depsLoadError.set(this.translate.instant('PARAM.ERROR_CARGA_DEPS'));
      })
      .finally(() => {
        this.loadingDeps.set(false);
      });
  }

  // ── Dependencia selector (>1 deps) ──────────────────────────────────────
  onDepChange(codigo: string): void {
    this.selectedDepCodigo.set(codigo);
    this.mostrar.set(false);
    this.parametrizaciones.set([]);
    if (codigo) this.loadParametrizaciones();
  }

  // ── Selection form ──────────────────────────────────────────────────────
  cargarFechas(): void {
    if (!this.puedeCargar()) return;
    this.formError.set(null);
    this.guardadoOk.set(false);
    this.saveError.set(null);

    const anio = Number(this.selectedAnio());
    const mes = Number(this.selectedMes());
    const existente = this.parametrizaciones().find((f) => f.Anio === anio && f.Mes === mes);

    if (existente) {
      this.fechaExiste.set(true);
      this.fechaId.set(existente.Id);
      this.fechaCreacion.set(existente.FechaCreacion ?? null);
      if (isSinLimite(existente.FechaInicio)) {
        this.opcion.set('no_periodo');
        this.fechaInicio.set('');
        this.fechaFin.set('');
        this.horaInicio.set('00:00');
        this.horaFin.set('23:59');
      } else {
        const [di, ti] = (corregirDesfaseCRUD(existente.FechaInicio) ?? existente.FechaInicio).split('T');
        const [df, tf] = (corregirDesfaseCRUD(existente.FechaFin) ?? existente.FechaFin).split('T');
        this.opcion.set('periodo');
        this.fechaInicio.set(di ?? '');
        this.fechaFin.set(df ?? '');
        this.horaInicio.set((ti ?? '00:00:00').substring(0, 5));
        this.horaFin.set((tf ?? '23:59:00').substring(0, 5));
      }
    } else {
      this.fechaExiste.set(false);
      this.fechaId.set(null);
      this.fechaCreacion.set(null);
      this.opcion.set('');
      this.fechaInicio.set('');
      this.fechaFin.set('');
      this.horaInicio.set('00:00');
      this.horaFin.set('23:59');
    }

    this.mostrar.set(true);
  }

  // ── Config panel ────────────────────────────────────────────────────────
  guardarFechas(): void {
    this.formError.set(null);
    this.guardadoOk.set(false);
    this.saveError.set(null);

    if (!this.opcion()) {
      this.formError.set(this.translate.instant('PARAM.ERROR_NO_OPCION'));
      return;
    }
    if (this.opcion() === 'periodo') {
      if (!this.fechaInicio() || !this.fechaFin()) {
        this.formError.set(this.translate.instant('PARAM.ERROR_FECHAS_VACIAS'));
        return;
      }
      if (!this.periodoValido()) {
        this.formError.set(this.translate.instant('PARAM.ERROR_FECHAS_INV'));
        return;
      }
    }

    const dep = this.selectedDepCodigo();
    const anio = Number(this.selectedAnio());
    const mes = Number(this.selectedMes());
    const esPeriodo = this.opcion() === 'periodo';

    if (anio === 0 || mes === 0) {
      this.formError.set(this.translate.instant('PARAM.ERROR_ANIO_MES'));
      return;
    }

    const body: Record<string, unknown> = {
      DocumentoSupervisor: parseInt(this.doc, 10),
      Activo: true,
      Anio: anio,
      Mes: mes,
      Dependencia: dep,
      FechaInicio: esPeriodo ? `${this.fechaInicio()}T${this.horaInicio()}:00-05:00` : null,
      FechaFin: esPeriodo ? `${this.fechaFin()}T${this.horaFin()}:00-05:00` : null,
    };

    this.saving.set(true);

    if (this.fechaExiste() && this.fechaId() !== null) {
      if (this.fechaCreacion()) body['FechaCreacion'] = this.fechaCreacion();
      firstValueFrom(this.crudSvc.updateFechaCargaCumplidos(this.fechaId()!, body))
        .then(() => {
          this.guardadoOk.set(true);
          this.reloadAndResync();
        })
        .catch(() => {
          this.saveError.set(this.translate.instant('PARAM.ERROR_UPDATE'));
        })
        .finally(() => {
          this.saving.set(false);
        });
    } else {
      firstValueFrom(this.crudSvc.createFechaCargaCumplidos(body))
        .then(() => {
          this.guardadoOk.set(true);
          this.reloadAndResync();
        })
        .catch(() => {
          this.saveError.set(this.translate.instant('PARAM.ERROR_CREATE'));
        })
        .finally(() => {
          this.saving.set(false);
        });
    }
  }

  // Cargar un registro desde la tabla directamente al formulario
  cargarDesdeTabla(f: FechaVista): void {
    this.selectedAnio.set(String(f.anio));
    this.selectedMes.set(String(f.mes));
    this.opcion.set(f.tipo);
    this.fechaExiste.set(true);
    this.fechaId.set(f.id);
    this.fechaCreacion.set(f._raw.FechaCreacion ?? null);
    if (f.tipo === 'no_periodo') {
      this.fechaInicio.set('');
      this.fechaFin.set('');
      this.horaInicio.set('00:00');
      this.horaFin.set('23:59');
    } else {
      const [di, ti] = (corregirDesfaseCRUD(f.fechaInicioIso) ?? f.fechaInicioIso ?? '').split('T');
      const [df, tf] = (corregirDesfaseCRUD(f.fechaFinIso) ?? f.fechaFinIso ?? '').split('T');
      this.fechaInicio.set(di ?? '');
      this.fechaFin.set(df ?? '');
      this.horaInicio.set((ti ?? '00:00:00').substring(0, 5));
      this.horaFin.set((tf ?? '23:59:00').substring(0, 5));
    }
    this.formError.set(null);
    this.guardadoOk.set(false);
    this.saveError.set(null);
    this.mostrar.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  fmtDateTime(isoDate: string | null): string {
    if (!isoDate) return '—';
    const corrected = corregirDesfaseCRUD(isoDate) ?? isoDate;
    const datePart = corrected.split('T')[0];
    if (!datePart) return '—';
    const [y, m, d] = datePart.split('-');
    const timePart = corrected.split('T')[1]?.substring(0, 5);
    return timePart ? `${d}/${m}/${y} ${timePart}` : `${d}/${m}/${y}`;
  }

  // ── Table events ─────────────────────────────────────────────────────────
  sortBy(col: string): void {
    if (this.sortColumn() === col) {
      this.sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortColumn.set(col);
      this.sortDirection.set('asc');
    }
  }

  onColFilterChange(e: { column: string; values: string[] }): void {
    this.colFilterValues.update((prev) => ({ ...prev, [e.column]: e.values }));
  }

  // ── Private helpers ──────────────────────────────────────────────────────
  private loadParametrizaciones(): void {
    const dep = this.selectedDepCodigo();
    if (!dep) return;
    this.loadingParams.set(true);
    firstValueFrom(this.crudSvc.getFechasCargaCumplidos(dep))
      .then((res) => {
        const data = extractData<FechaCargaCumplido[]>(res);
        this.parametrizaciones.set(data ?? []);
      })
      .catch(() => {
        this.parametrizaciones.set([]);
      })
      .finally(() => {
        this.loadingParams.set(false);
      });
  }

  private reloadAndResync(): void {
    const dep = this.selectedDepCodigo();
    const anio = Number(this.selectedAnio());
    const mes = Number(this.selectedMes());
    firstValueFrom(this.crudSvc.getFechasCargaCumplidos(dep))
      .then((res) => {
        const data = extractData<FechaCargaCumplido[]>(res);
        const list = data ?? [];
        this.parametrizaciones.set(list);
        // Sync form state so next save uses PUT instead of POST
        const rec = list.find((f) => f.Anio === anio && f.Mes === mes);
        if (rec && !this.fechaExiste()) {
          this.fechaExiste.set(true);
          this.fechaId.set(rec.Id);
          this.fechaCreacion.set(rec.FechaCreacion ?? null);
        }
      })
      .catch(() => {
        // Non-critical — table may be stale but form state is unaffected
      });
  }
}
