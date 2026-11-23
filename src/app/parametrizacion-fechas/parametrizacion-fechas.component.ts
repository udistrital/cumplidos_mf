import { Component, OnInit, computed, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CumplidosMidService } from '../services/cumplidos-mid.service';
import { CumplidosCrudService } from '../services/cumplidos-crud.service';
import { getDocumento, getRolesUsuario } from '../utils/auth.util';
import { extractData } from '../utils/api.util';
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
  fechaInicioIso: string | null;
  fechaFinIso: string | null;
  _raw: FechaCargaCumplido;
}

const MES_NOMBRES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const SIN_LIMITE_DATE = '0001-01-01T00:00:00Z';
const THIS_YEAR = new Date().getFullYear();
const ANIOS = [THIS_YEAR, THIS_YEAR - 1];
const MESES = MES_NOMBRES.map((label, i) => ({ value: String(i + 1), label }));

function isSinLimite(isoDate: string | null | undefined): boolean {
  return !isoDate || isoDate.startsWith('0001-01-01');
}

/**
 * FIXME — compensa defecto de configuración de zona horaria en cumplidos_crud.
 * El ORM registra en arranque: "[ORM] Detect DB timezone: <-05>+05 unknown time zone <-05>+05".
 * Al no reconocer la zona, desplaza toda escritura de timestamp -5 h.
 * Sumamos +5 h aquí para cancelarlo.
 * Eliminar cuando se corrija la configuración del CRUD (usar 'America/Bogota' en PostgreSQL).
 */
function compensarDesfaseORM(dateStr: string, timeStr: string): string {
  const [hh, mm] = timeStr.split(':').map(Number);
  const totalMins = hh * 60 + mm + 5 * 60;
  const dayOverflow = Math.floor(totalMins / (24 * 60));
  const minsOfDay = totalMins % (24 * 60);
  const newH = String(Math.floor(minsOfDay / 60)).padStart(2, '0');
  const newM = String(minsOfDay % 60).padStart(2, '0');
  if (dayOverflow === 0) return `${dateStr}T${newH}:${newM}:00-05:00`;
  // La hora desborda al día siguiente: avanzar la fecha usando UTC noon para evitar
  // problemas con cambios de horario en el constructor de Date.
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dayOverflow);
  return `${d.toISOString().split('T')[0]}T${newH}:${newM}:00-05:00`;
}

@Component({
  selector: 'app-parametrizacion-fechas',
  standalone: true,
  imports: [],
  templateUrl: './parametrizacion-fechas.component.html',
})
export class ParametrizacionFechasComponent implements OnInit {
  readonly mainCls = MAIN_WIDE;

  // ── Static options ──────────────────────────────────────────────────────
  readonly anios = ANIOS;
  readonly meses = MESES;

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

  readonly fechasVista = computed((): FechaVista[] =>
    [...this.parametrizaciones()]
      .sort((a, b) => b.Anio - a.Anio || b.Mes - a.Mes)
      .map((f) => ({
        id: f.Id,
        anio: f.Anio,
        mes: f.Mes,
        mesNombre: MES_NOMBRES[f.Mes - 1] ?? String(f.Mes),
        tipo: isSinLimite(f.FechaInicio) ? 'no_periodo' : 'periodo',
        fechaInicioIso: isSinLimite(f.FechaInicio) ? null : f.FechaInicio,
        fechaFinIso: isSinLimite(f.FechaFin) ? null : f.FechaFin,
        _raw: f,
      })),
  );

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
    const v = this.selectedMes();
    return v ? MES_NOMBRES[parseInt(v, 10) - 1] : null;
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
  ) {}

  ngOnInit(): void {
    this.doc = getDocumento() ?? '';
    const roles = getRolesUsuario();
    this.esSupervisor = roles.includes('SUPERVISOR');
    const esOrdenador = roles.includes('ORDENADOR_DEL_GASTO');

    if (!this.esSupervisor && !esOrdenador) {
      this.depsLoadError.set('No tiene el rol necesario para acceder a esta funcionalidad.');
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
          this.depsLoadError.set('No tiene dependencias asociadas para este rol.');
        } else {
          this.dependencias.set(deps);
          if (deps.length === 1) {
            this.selectedDepCodigo.set(deps[0].Codigo);
            this.loadParametrizaciones();
          }
        }
      })
      .catch(() => {
        this.depsLoadError.set('Error al cargar las dependencias. Intente nuevamente.');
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
        const [di, ti] = existente.FechaInicio.split('T');
        const [df, tf] = existente.FechaFin.split('T');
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
      this.formError.set('Selecciona una opción: Sin límite o Período.');
      return;
    }
    if (this.opcion() === 'periodo') {
      if (!this.fechaInicio() || !this.fechaFin()) {
        this.formError.set('Completa la fecha de inicio y fin del período.');
        return;
      }
      if (!this.periodoValido()) {
        this.formError.set('La fecha de inicio no puede ser posterior a la fecha de fin.');
        return;
      }
    }

    const dep = this.selectedDepCodigo();
    const anio = Number(this.selectedAnio());
    const mes = Number(this.selectedMes());
    const esPeriodo = this.opcion() === 'periodo';

    if (anio === 0 || mes === 0) {
      this.formError.set('Año y mes son requeridos.');
      return;
    }

    const body: Record<string, unknown> = {
      DocumentoSupervisor: parseInt(this.doc, 10),
      Activo: true,
      Anio: anio,
      Mes: mes,
      Dependencia: dep,
      FechaInicio: esPeriodo ? compensarDesfaseORM(this.fechaInicio(), this.horaInicio()) : null,
      FechaFin: esPeriodo ? compensarDesfaseORM(this.fechaFin(), this.horaFin()) : null,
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
          this.saveError.set('Error al actualizar la configuración. Intente nuevamente.');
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
          this.saveError.set('Error al crear la configuración. Intente nuevamente.');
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
      const [di, ti] = (f.fechaInicioIso ?? '').split('T');
      const [df, tf] = (f.fechaFinIso ?? '').split('T');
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
    const datePart = isoDate.split('T')[0];
    if (!datePart) return '—';
    const [y, m, d] = datePart.split('-');
    const timePart = isoDate.split('T')[1]?.substring(0, 5);
    return timePart ? `${d}/${m}/${y} ${timePart}` : `${d}/${m}/${y}`;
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
