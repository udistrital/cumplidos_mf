import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, forkJoin, of, switchMap } from 'rxjs';

import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { AutoGrowDirective } from './auto-grow.directive';
import { SingleSelectDropdownComponent, SingleSelectOption } from '../../shared/single-select-dropdown.component';

import { CumplidosCrudService } from '../../services/cumplidos-crud.service';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { GestorDocumentalService } from '../../services/gestor-documental.service';
import { extractData, corregirDesfaseCRUD } from '../../utils/api.util';
import { getDocumento, getNombreUsuario } from '../../utils/auth.util';
import { MAIN_WIDE } from '../../shared/layout';

import {
  crearCertificadoPDF,
  buildFilename,
  detectarTipoEvidencia,
  type ActividadItem,
  type ActividadRealizadaItem,
  type EvidenciaItem,
  type NovEdad,
  type Preliquidacion,
  type CertificadoParams,
} from './generar-certificado';

// ── PROCESOS ──────────────────────────────────────────────────────────────────

export const PROCESOS: readonly string[] = [
  'Planeación Estratégica e Institucional',
  'Gestión Integrada',
  'Autoevaluación y Acreditación',
  'Interinstitucionalización e Internacionalización',
  'Comunicaciones',
  'Gestión de Docencia',
  'Gestión de Investigación',
  'Extensión y Proyección Social',
  'Admisiones, Registro y Control',
  'Bienestar Institucional',
  'Gestión de la Información Bibliográfica',
  'Gestión de Laboratorios',
  'Servicio al Ciudadano',
  'Gestión de los Sistemas de Información y las Telecomunicaciones',
  'Gestión y Desarrollo del Talento Humano',
  'Gestión Documental',
  'Gestión de Infraestructura Física',
  'Gestión de Recursos Financieros',
  'Gestión Contractual',
  'Gestión Jurídica',
  'Evaluación y Control',
  'Control Disciplinario',
];

// ── TIPOS INTERNOS ────────────────────────────────────────────────────────────

interface InformacionInforme {
  Objeto: string;
  ActividadesEspecificas: string;
  FechasConNovedades: { FechaInicio: string; FechaFin: string };
  FechaCPS: string;
  FechaInicio: string;
  FechaFin: string;
  Dependencia: string;
  Sede: string;
  CDP: { Consecutivo: string; Fecha: string };
  RP: { Consecutivo: string; Fecha: string };
  Novedades: NovEdad[];
  InformacionContratista: {
    Nombre: string;
    TipoIdentificacion: string;
    CiudadExpedicion: string;
  };
  Supervisor: { Nombre: string };
  ValorTotalContrato: number;
  EjecutadoDinero: { Pagado: number; Faltante: number };
}

interface PagoMensual {
  Id: number;
  Mes: number;
  Ano: number;
  NumeroContrato: string;
  VigenciaContrato: string;
  DocumentoPersonaId: string;
  EstadoPagoMensualId: { Id: number; CodigoAbreviacion: string };
}

interface InformeCrud {
  Id: number;
  FechaCreacion?: string;
  PagoMensualId: { Id: number };
  Proceso: string;
  PeriodoInformeInicio: string;
  PeriodoInformeFin: string;
  ActividadesEspecificas: ActividadEspecificaCrud[];
}

interface ActividadEspecificaCrud {
  Id?: number;
  FechaCreacion?: string;
  ActividadEspecifica: string;
  Avance: number;
  Activo: boolean;
  ActividadesRealizadas: ActividadRealizadaCrud[];
}

interface ActividadRealizadaCrud {
  Id?: number;
  FechaCreacion?: string;
  Actividad: string;
  ProductoAsociado: string;
  Evidencia: string;
  Activo: boolean;
}

interface PreliqConcepto {
  ConceptoNominaId: { NaturalezaConceptoNominaId: number; AliasConcepto: string };
  ValorCalculadoConFormato: string;
}

interface PreliqFull extends Preliquidacion {
  Detalle: PreliqConcepto[];
}

const AUTOGUARDADO_MS = 420_000; // 7 minutos, igual al legacy

function isoDateStr(raw: string | undefined): string {
  if (!raw) return '';
  return raw.split('T')[0] ?? raw;
}

function fmt(fechaIso: string): string {
  if (!fechaIso) return '—';
  const p = fechaIso.split('-');
  return `${p[2]}/${p[1]}/${p[0]}`;
}

function fmtMoneda(val: number): string {
  if (!val && val !== 0) return '—';
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val);
}

/** Serializa evidencias tipadas a string para almacenar en el CRUD. */
function serializeEvidencias(evs: EvidenciaItem[]): string {
  if (evs.length === 0) return '';
  return JSON.stringify(evs);
}

/** Deserializa evidencias desde el CRUD. Fallback: trata el string como texto plano. */
function deserializeEvidencias(raw: string | undefined): EvidenciaItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as EvidenciaItem[];
  } catch { /* legacy string */ }
  return [{ tipo: 'texto', valor: raw }];
}

function crudToActividades(cruds: ActividadEspecificaCrud[]): ActividadItem[] {
  return (cruds ?? [])
    .filter((a) => a.Activo !== false)
    .map((a) => ({
      crudId: a.Id,
      fechaCreacion: a.FechaCreacion,
      actividadEspecifica: a.ActividadEspecifica,
      avance: Math.round(a.Avance ?? 0),
      activo: true,
      expandida: false,
      actividadesRealizadas: (a.ActividadesRealizadas ?? [])
        .filter((ar) => ar.Activo !== false)
        .map((ar) => ({
          crudId: ar.Id,
          fechaCreacion: ar.FechaCreacion,
          actividad: ar.Actividad,
          productoAsociado: ar.ProductoAsociado,
          evidencias: deserializeEvidencias(ar.Evidencia)
            .map((ev) => ({ ...ev, tipo: detectarTipoEvidencia(ev.valor) })),
          activo: true,
        })),
    }));
}

/**
 * Convierte actividades del signal al formato del CRUD.
 *
 * forCreate=false (PUT): incluye crudId para actualizar filas existentes;
 *   incluye inactivas con crudId para desactivarlas (soft-delete).
 *   También incluye FechaCreacion cuando está presente — ver asignarFechasOrden().
 * forCreate=true  (POST): omite todos los IDs y FechaCreacion — el CRUD asigna nuevos
 *   por secuencia y el ORM pone auto_now_add. Enviar id=N de otra fila → PK conflict
 *   → rollback completo incluyendo el informe padre.
 */
function actividadesToCrud(acts: ActividadItem[], forCreate = false): ActividadEspecificaCrud[] {
  return acts
    .filter(a => a.activo || (!forCreate && (a.crudId ?? 0) > 0))
    .map((a) => ({
      ...(!forCreate && a.crudId ? { Id: a.crudId } : {}),
      ...(!forCreate && a.fechaCreacion ? { FechaCreacion: a.fechaCreacion } : {}),
      ActividadEspecifica: a.actividadEspecifica,
      Avance: Math.round(a.avance),
      Activo: a.activo,
      ActividadesRealizadas: (a.actividadesRealizadas ?? [])
        .filter(ar => ar.activo || (!forCreate && (ar.crudId ?? 0) > 0))
        .map((ar) => ({
          ...(!forCreate && ar.crudId ? { Id: ar.crudId } : {}),
          ...(!forCreate && ar.fechaCreacion ? { FechaCreacion: ar.fechaCreacion } : {}),
          Actividad: ar.actividad,
          ProductoAsociado: ar.productoAsociado,
          Evidencia: serializeEvidencias(ar.evidencias),
          Activo: ar.activo,
        })),
    }));
}

/**
 * Asigna FechaCreacion a cada actividad del signal para representar su posición.
 *
 * La tabla actividad_especifica / actividad_realizada no tiene columna de orden.
 * El MID las devuelve siempre ordenadas por fecha_creacion asc (helpers/informe.go).
 * Se aprovecha ese campo como sustituto de orden: se ancla al momento de creación del
 * informe y se suma 1 minuto por posición. Así el orden que el contratista define en
 * pantalla queda persistido sin necesitar un cambio de esquema en la base de datos.
 *
 * Para las actividades realizadas se ancla sobre el timestamp de su actividad específica
 * padre (que ya incorpora el offset de posición de nivel 1), sumando 1 min por posición
 * dentro del padre. Los ordenes de hijos de distintos padres pueden solaparse en valor
 * absoluto, pero el MID los filtra por actividadespecificaid, así que no interfieren.
 *
 * Solo se llama en el path PUT (actualización). En el path POST (creación inicial) el
 * ORM de Beego aplica auto_now_add a cada INSERT del bucle; como el bucle recorre el
 * array en orden de posición, el orden inicial queda correcto sin intervención.
 *
 * Precondición: anchor debe ser un ISO-8601 válido (FechaCreacion del Informe, obtenida
 * del GET después del primer POST). Si no es válido, devuelve el array sin modificar.
 */
function asignarFechasOrden(actividades: ActividadItem[], anchor: string): ActividadItem[] {
  const base = new Date(anchor).getTime();
  if (isNaN(base)) return actividades;
  const STEP_MS = 60_000; // 1 minuto por posición — garantiza unicidad entre actividades
  let actPos = 0;
  return actividades.map((a) => {
    if (!a.activo) return a;
    const actMs    = base + actPos * STEP_MS;
    const actFecha = new Date(actMs).toISOString();
    actPos++;
    let arPos = 0;
    const realizadas = (a.actividadesRealizadas ?? []).map((ar) => {
      if (!ar.activo) return ar;
      const arFecha = new Date(actMs + arPos * STEP_MS).toISOString();
      arPos++;
      return { ...ar, fechaCreacion: arFecha };
    });
    return { ...a, fechaCreacion: actFecha, actividadesRealizadas: realizadas };
  });
}

/**
 * Convierte actividades del signal al formato del MID para PUT /informe/{id}.
 * El MID (helpers.UpdateInformeById) hace DELETE+INSERT de todas las actividades,
 * por lo que no se necesitan IDs (serán reasignados por secuencia) y solo se envían
 * las activas. FechaCreacion se incluye siempre — INSERT la respeta cuando no es cero,
 * preservando así el orden de posición que asignarFechasOrden() calculó.
 */
function actividadesParaMid(acts: ActividadItem[]): ActividadEspecificaCrud[] {
  return acts
    .filter(a => a.activo)
    .map((a) => ({
      ...(a.fechaCreacion ? { FechaCreacion: a.fechaCreacion } : {}),
      ActividadEspecifica: a.actividadEspecifica,
      Avance: Math.round(a.avance),
      Activo: true,
      ActividadesRealizadas: (a.actividadesRealizadas ?? [])
        .filter(ar => ar.activo)
        .map((ar) => ({
          ...(ar.fechaCreacion ? { FechaCreacion: ar.fechaCreacion } : {}),
          Actividad: ar.actividad,
          ProductoAsociado: ar.productoAsociado,
          Evidencia: serializeEvidencias(ar.evidencias),
          Activo: true,
        })),
    }));
}

const TIPO_DOCUMENTO_INFORME = 19; // mismo que soportes de cumplido

@Component({
  selector: 'app-informe-contratista',
  standalone: true,
  imports: [AutoGrowDirective, SingleSelectDropdownComponent, TranslateModule],
  templateUrl: './informe-contratista.component.html',
})
export class InformeContratistaComponent implements OnInit {

  // ── Layout / CSS ──────────────────────────────────────────────────────────
  readonly mainCls = MAIN_WIDE;

  readonly backBtnCls =
    'inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514] rounded';
  readonly ghostBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 transition-colors duration-150 hover:bg-gray-50 hover:border-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md bg-[#731514] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly primaryBtnDisCls =
    'inline-flex items-center justify-center gap-2 rounded-md bg-[#731514] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 opacity-40 cursor-not-allowed';
  readonly inputCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm transition-colors duration-150 focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';
  readonly textareaCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm resize-none overflow-y-auto max-h-[24rem] transition-colors duration-150 focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';
  readonly iconBtnCls =
    'inline-flex items-center justify-center w-7 h-7 rounded border border-gray-200 bg-white text-gray-400 hover:bg-gray-50 hover:text-gray-700 hover:border-gray-300 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#731514] disabled:opacity-30 disabled:cursor-not-allowed';
  readonly deleteBtnCls =
    'inline-flex items-center justify-center w-7 h-7 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#731514]';
  readonly addBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md border border-[#731514]/25 bg-white px-4 py-2.5 text-sm font-medium text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 hover:border-[#731514]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly labelCls = 'block text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1';

  readonly actividadItemCls =
    'relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors duration-200';
  readonly actividadItemExpandidaCls =
    'relative overflow-hidden rounded-xl border border-gray-200 bg-[#731514]/10 shadow-sm transition-colors duration-200';
  readonly actividadItemROCls =
    'overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors duration-200';
  readonly actividadItemROExpandidaCls =
    'overflow-hidden rounded-xl border border-gray-200 bg-gray-50 shadow-sm transition-colors duration-200';

  readonly infoPanelCls    = 'flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 mb-5';
  readonly successPanelCls = 'flex items-start gap-3 rounded-xl border border-[#a5e5a6] bg-[#d6f5d6] p-4 mb-5';
  readonly rsPanelCls      = 'rounded-xl border border-[#edaaab] bg-[#f8d9d9] p-4 mb-5';
  readonly roPanelCls      = 'rounded-xl border border-[#d8dce4] bg-[#f0f2f5] p-4 mb-5';
  readonly errorPanelCls   = 'rounded-xl border border-amber-200 bg-amber-50 p-4 mb-5';
  readonly uploadPanelCls  = 'rounded-xl border border-blue-200 bg-blue-50 p-4 mb-5';

  readonly evidToggleContainerCls      = 'inline-flex shrink-0 rounded-md border border-gray-200 bg-gray-50 p-0.5';
  readonly evidToggleActivoTextoCls    = 'rounded px-2 py-0.5 text-xs font-semibold bg-white text-gray-900 shadow-sm transition-colors duration-100';
  readonly evidToggleActivoEnlaceCls   = 'rounded px-2 py-0.5 text-xs font-semibold bg-white text-[#731514] shadow-sm transition-colors duration-100';
  readonly evidToggleInactivoCls       = 'rounded px-2 py-0.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition-colors duration-100';

  // ── Servicios ─────────────────────────────────────────────────────────────
  private readonly crudSvc      = inject(CumplidosCrudService);
  private readonly midSvc       = inject(CumplidosMidService);
  private readonly gestorDocSvc = inject(GestorDocumentalService);
  private readonly sanitizer    = inject(DomSanitizer);
  private readonly destroyRef   = inject(DestroyRef);
  private readonly translate     = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  /** Texto "sin título" traducido; reactivo al cambio de idioma. */
  readonly sinTituloLabel = computed(() => {
    this.translateLang();
    return this.translate.instant('INFORME.ACT_SIN_TITULO');
  });

  // ── Estado de carga ───────────────────────────────────────────────────────
  readonly cargando       = signal(true);
  readonly errorCarga     = signal<string | null>(null);

  // ── Datos del pago ────────────────────────────────────────────────────────
  readonly pago           = signal<PagoMensual | null>(null);
  readonly infoContrato   = signal<InformacionInforme | null>(null);
  readonly preliquidacion = signal<PreliqFull | null>(null);
  readonly preliqCargando = signal(false);

  // ── Informe guardado ──────────────────────────────────────────────────────
  /** Id del informe en la DB; null = informe nuevo. */
  readonly informeId            = signal<number | null>(null);
  /** FechaCreacion del informe, usada como ancla para el orden de posición vía fecha_creacion. */
  readonly informeFechaCreacion = signal<string>('');

  // ── Formulario ────────────────────────────────────────────────────────────
  readonly proceso        = signal('');
  readonly periodoInicio  = signal('');
  readonly periodoFin     = signal('');
  readonly actividades    = signal<ActividadItem[]>([]);

  // ── Guardado ──────────────────────────────────────────────────────────────
  readonly guardando        = signal(false);
  readonly guardadoOk       = signal(false);
  readonly guardadoError    = signal<string | null>(null);
  readonly ultimoGuardado   = signal<Date | null>(null);
  readonly ultimoGuardadoLabel = computed(() => {
    const d = this.ultimoGuardado();
    if (!d) return '';
    return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  // ── Visor PDF ─────────────────────────────────────────────────────────────
  readonly visorAbierto   = signal(false);
  readonly pdfDataUrl     = signal<SafeResourceUrl>('');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private pdfDoc: any     = null;
  private pdfFilename     = '';

  // ── Upload PDF como soporte ───────────────────────────────────────────────
  readonly subiendo       = signal(false);
  readonly subidaError    = signal<string | null>(null);
  private informeItemId   = 0;

  // ── Modal preliquidación ──────────────────────────────────────────────────
  readonly preliqModalAbierto = signal(false);
  /** true cuando TITAN respondió 400 (sin datos para este pago) vs null por fallo del servicio. */
  readonly preliqSinDatos = signal(false);

  // ── Autoguardado timer ────────────────────────────────────────────────────
  private autoguardadoTimer: ReturnType<typeof setInterval> | null = null;

  // ── Computed ──────────────────────────────────────────────────────────────
  readonly pagoMensualId: number;

  readonly estadoCodigo = computed(() =>
    this.pago()?.EstadoPagoMensualId?.CodigoAbreviacion ?? '',
  );

  readonly esEditable = computed(() => {
    const e = this.estadoCodigo();
    return e === 'CD' || e === 'RS';
  });

  readonly mesNombre = computed(() => {
    this.translateLang();
    const m = this.pago()?.Mes;
    return m ? (this.translate.instant(`MESES.${m}`) || String(m)) : '—';
  });

  readonly fechaMinPeriodo = computed(() =>
    isoDateStr(this.infoContrato()?.FechasConNovedades?.FechaInicio),
  );

  readonly fechaMaxPeriodo = computed(() =>
    isoDateStr(this.infoContrato()?.FechasConNovedades?.FechaFin),
  );

  readonly erroresValidacion = computed((): string[] => {
    this.translateLang();
    const t = (key: string, p?: object) => this.translate.instant(key, p);
    const errs: string[] = [];
    if (!this.proceso().trim()) errs.push(t('INFORME.VALID_PROCESO'));
    if (!this.periodoInicio())  errs.push(t('INFORME.VALID_PERIODO_INICIO'));
    if (!this.periodoFin())     errs.push(t('INFORME.VALID_PERIODO_FIN'));
    const acts = this.actividades().filter(a => a.activo);
    if (acts.length === 0) {
      errs.push(t('INFORME.VALID_SIN_ACT'));
      return errs;
    }
    for (let i = 0; i < acts.length; i++) {
      const act = acts[i];
      const n   = i + 1;
      if (!act.actividadEspecifica.trim())
        errs.push(t('INFORME.VALID_ACT_DESC', { n }));
      const realizadas = act.actividadesRealizadas.filter((ar) => ar.activo);
      // Las actividades realizadas son opcionales. Si cualquier campo está lleno,
      // los otros dos pasan a ser obligatorios.
      for (let j = 0; j < realizadas.length; j++) {
        const ar = realizadas[j];
        const m  = j + 1;
        const hasActividad  = ar.actividad.trim().length > 0;
        const hasProducto   = ar.productoAsociado.trim().length > 0;
        const hasEvidencias = ar.evidencias.some(ev => ev.valor.trim().length > 0);
        if (hasActividad || hasProducto || hasEvidencias) {
          if (!hasActividad)
            errs.push(t('INFORME.VALID_AR_DESC', { n, m }));
          if (!hasProducto)
            errs.push(t('INFORME.VALID_AR_PRODUCTO', { n, m }));
        }
        for (let k = 0; k < ar.evidencias.length; k++) {
          if (!ar.evidencias[k].valor.trim())
            errs.push(t('INFORME.VALID_AR_EVID', { n, m, k: k + 1 }));
        }
      }
    }
    return errs;
  });

  readonly formularioValido = computed(() => this.erroresValidacion().length === 0);

  /** Lista de actividades activas con su índice real en el signal (para el template). */
  readonly actividadesActivas = computed(() => {
    let n = 0;
    return this.actividades()
      .map((item, origIdx) => ({ item, origIdx, displayN: item.activo ? ++n : 0 }))
      .filter(e => e.item.activo);
  });

  readonly procesosOptions: SingleSelectOption[] = PROCESOS.map((p) => ({ value: p, label: p }));

  // ── Constructor ───────────────────────────────────────────────────────────
  constructor(
    private readonly route:  ActivatedRoute,
    private readonly router: Router,
  ) {
    this.pagoMensualId = Number(this.route.snapshot.paramMap.get('pagoMensualId'));

    // Leer item id pasado por detalle-soporte vía router state
    const nav = this.router.getCurrentNavigation();
    this.informeItemId = Number(nav?.extras?.state?.['informeItemId'] ?? 0);

    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe((e) => this.translateLang.set(e.lang));
  }

  // ── Ciclo de vida ─────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.cargarDatos();

    // Autoguardado — solo cuando el informe ya existe (no es nuevo)
    this.autoguardadoTimer = setInterval(() => {
      const idExiste  = this.informeId() !== null;
      const procOk    = !!this.proceso().trim();
      const fecOk     = !!this.periodoInicio() && !!this.periodoFin();
      const editable  = this.esEditable();
      if (idExiste && procOk && fecOk && editable) {
        void this.guardarInformeSilencioso();
      }
    }, AUTOGUARDADO_MS);

    this.destroyRef.onDestroy(() => {
      if (this.autoguardadoTimer !== null) clearInterval(this.autoguardadoTimer);
    });
  }

  // ── Carga de datos ────────────────────────────────────────────────────────
  private cargarDatos(): void {
    forkJoin({
      // getPagoMensualExpandido usa ?query=Id:X que expande CodigoAbreviacion en EstadoPagoMensualId.
      // El endpoint directo /pago_mensual/{id} devuelve CodigoAbreviacion vacío (FK no expandida).
      pago: this.crudSvc.getPagoMensualExpandido(this.pagoMensualId),
      info: this.midSvc.getInformacionInforme(this.pagoMensualId),
    }).pipe(
      switchMap(({ pago, info }) => {
        // pago viene de endpoint de listado (array); info viene del MID (objeto único)
        const pagoData = extractData<PagoMensual[]>(pago)?.[0] ?? null;
        const infoData = extractData<InformacionInforme>(info) ?? null;
        this.pago.set(pagoData);
        this.infoContrato.set(infoData);

        // Cargar preliquidacion en paralelo (puede fallar silenciosamente).
        // 400 = TITAN respondió pero no hay preliquidación para este pago (distinto a fallo del servicio).
        this.preliqSinDatos.set(false);
        this.preliqCargando.set(true);
        this.midSvc.getInformacionInformePreliquidacion(this.pagoMensualId)
          .pipe(catchError((err: HttpErrorResponse) => {
            if (err.status === 400) this.preliqSinDatos.set(true);
            return of(null);
          }))
          .subscribe((res) => {
            const preliqArr = extractData<PreliqFull[]>(res);
            this.preliquidacion.set(preliqArr?.[0] ?? null);
            this.preliqCargando.set(false);
          });

        // Cargar informe existente
        return this.midSvc.getInforme(this.pagoMensualId).pipe(
          catchError(() => of(null)),
        );
      }),
      switchMap((informeRes) => {
        const informe = extractData<InformeCrud[]>(informeRes)?.[0] ?? null;

        if (informe) {
          this.aplicarInforme(informe, false);
          return of(null);
        }

        // Sin informe — intentar clonar del mes anterior
        return this.midSvc.getUltimoInforme(this.pagoMensualId).pipe(
          catchError(() => of(null)),
        );
      }),
    ).subscribe({
      next: (ultimoRes) => {
        if (ultimoRes !== null) {
          const ultimo = extractData<InformeCrud[]>(ultimoRes)?.[0] ?? null;
          if (ultimo) {
            // Clonar: usar proceso y actividades del mes anterior, limpiar fechas
            this.aplicarInforme(ultimo, true);
          }
        }
        this.cargando.set(false);
      },
      error: (err) => {
        console.error('Error cargando informe:', err);
        this.errorCarga.set(this.translate.instant('INFORME.ERROR_CARGA'));
        this.cargando.set(false);
      },
    });
  }

  private aplicarInforme(informe: InformeCrud, esClonado: boolean): void {
    this.informeId.set(esClonado ? null : informe.Id);
    // Ancla para el orden de posición vía fecha_creacion (ver asignarFechasOrden).
    // En clonado no aplica: el nuevo informe aún no existe y el ORM asignará fechas propias.
    this.informeFechaCreacion.set(esClonado ? '' : (informe.FechaCreacion ?? ''));
    this.proceso.set(informe.Proceso ?? '');
    // Para clonado limpiar fechas para que el contratista las ajuste
    this.periodoInicio.set(esClonado ? '' : isoDateStr(corregirDesfaseCRUD(informe.PeriodoInformeInicio) ?? informe.PeriodoInformeInicio));
    this.periodoFin.set(esClonado    ? '' : isoDateStr(corregirDesfaseCRUD(informe.PeriodoInformeFin)   ?? informe.PeriodoInformeFin));
    const acts = crudToActividades(informe.ActividadesEspecificas ?? []);
    if (esClonado) {
      // Los crudIds pertenecen al informe del mes anterior — quitarlos para que el POST
      // no los envíe como IDs explícitos (causaría PK conflict y rollback completo).
      // fechaCreacion también pertenece al informe anterior — limpiarla para que el ORM
      // asigne nuevas durante el POST (auto_now_add aplica cuando el campo es cero).
      acts.forEach(a => {
        a.crudId        = undefined;
        a.fechaCreacion = undefined;
        a.actividadesRealizadas.forEach(ar => {
          ar.crudId        = undefined;
          ar.fechaCreacion = undefined;
        });
      });
    }
    this.actividades.set(acts);
  }

  // ── Guardado ──────────────────────────────────────────────────────────────
  async guardarInforme(): Promise<void> {
    if (this.guardando()) return;
    if (!this.proceso().trim() || !this.periodoInicio() || !this.periodoFin()) {
      this.guardadoError.set(this.translate.instant('INFORME.ERROR_GUARDAR_PREVIO'));
      return;
    }
    this.guardadoError.set(null);
    await this.guardarInformeSilencioso(true);
  }

  private async guardarInformeSilencioso(mostrarOk = false): Promise<void> {
    if (this.guardando()) return;
    this.guardando.set(true);
    // Go time.Time requiere RFC3339; los inputs type="date" devuelven "YYYY-MM-DD".
    // T05:00:00.000Z también compensa el bug de timezone del ORM (ver CLAUDE.md).
    const toRFC3339 = (d: string) => (d ? d + 'T05:00:00.000Z' : '');
    const baseBody = {
      PagoMensualId:        { Id: this.pagoMensualId },
      Proceso:              this.proceso(),
      PeriodoInformeInicio: toRFC3339(this.periodoInicio()),
      PeriodoInformeFin:    toRFC3339(this.periodoFin()),
    };
    try {
      const id = this.informeId();
      if (id === null) {
        // POST: sin IDs en actividades — el CRUD asigna nuevos por secuencia.
        // Enviar IDs de filas de otro informe causa PK conflict y rollback completo.
        const res = await this.crudSvc.crearInforme({
          ...baseBody,
          ActividadesEspecificas: actividadesToCrud(this.actividades(), true),
        }).toPromise();
        // El CRUD devuelve Data: <objeto Informe> (no array) en la respuesta del POST.
        const created = extractData<{ Id: number }>(res);
        if (created?.Id) {
          this.informeId.set(created.Id);
          // El CRUD no devuelve los IDs asignados a las actividades en la respuesta del POST.
          // Recargar desde el MID para obtenerlos; sin ellos el próximo PUT insertaría duplicados.
          const informeRes = await this.midSvc.getInforme(this.pagoMensualId)
            .pipe(catchError(() => of(null))).toPromise();
          const informeCargado = extractData<InformeCrud[]>(informeRes)?.[0] ?? null;
          if (informeCargado) {
            // Capturar la FechaCreacion del informe como ancla para el orden de posición.
            // A partir de aquí los PUT pueden usar asignarFechasOrden().
            if (informeCargado.FechaCreacion) {
              this.informeFechaCreacion.set(informeCargado.FechaCreacion);
            }
            this.actividades.set(crudToActividades(informeCargado.ActividadesEspecificas ?? []));
          }
        }
      } else {
        // PUT vía MID — el MID hace DELETE+INSERT de todas las actividades (helpers.UpdateInformeById).
        // INSERT respeta FechaCreacion cuando no es cero, lo que persiste el orden de pantalla.
        // El CRUD PUT (o.Update) ignora fecha_creacion por auto_now_add → nunca usar crudSvc aquí.
        //
        // Regla sin excepciones: recalcular FechaCreacion a TODAS las actividades activas
        // según su posición en el array, usando la FechaCreacion del informe como ancla.
        const actsConFechas = asignarFechasOrden(this.actividades(), this.informeFechaCreacion());

        // Instrumentación: qué se envía al MID
        console.group('[informe PUT] actividades a enviar');
        actsConFechas.filter(a => a.activo).forEach((a, pos) => {
          console.log(`  esp[${pos}] "${a.actividadEspecifica.slice(0, 40)}" fecha=${a.fechaCreacion}`);
          a.actividadesRealizadas.filter(ar => ar.activo).forEach((ar, arPos) => {
            console.log(`    rea[${arPos}] "${ar.actividad.slice(0, 40)}" fecha=${ar.fechaCreacion}`);
          });
        });
        console.groupEnd();

        await this.midSvc.actualizarInforme(id, {
          ...baseBody,
          Id: id,
          ActividadesEspecificas: actividadesParaMid(actsConFechas),
        }).toPromise();

        // MID DELETE+INSERT → todos los crudIds cambian → siempre recargar para capturarlos.
        const informeRes = await this.midSvc.getInforme(this.pagoMensualId)
          .pipe(catchError(() => of(null))).toPromise();
        const informeCargado = extractData<InformeCrud[]>(informeRes)?.[0] ?? null;
        if (informeCargado) {
          this.actividades.set(crudToActividades(informeCargado.ActividadesEspecificas ?? []));

          // Instrumentación: orden devuelto por el MID tras recargar
          console.group('[informe PUT] orden devuelto por MID');
          (informeCargado.ActividadesEspecificas ?? []).forEach((a, pos) => {
            console.log(`  esp[${pos}] "${a.ActividadEspecifica.slice(0, 40)}" fecha=${a.FechaCreacion}`);
            (a.ActividadesRealizadas ?? []).forEach((ar, arPos) => {
              console.log(`    rea[${arPos}] "${ar.Actividad.slice(0, 40)}" fecha=${ar.FechaCreacion}`);
            });
          });
          console.groupEnd();
        }
      }
      this.ultimoGuardado.set(new Date());
      this.guardadoError.set(null);
      if (mostrarOk) {
        this.guardadoOk.set(true);
        setTimeout(() => this.guardadoOk.set(false), 3000);
      }
    } catch (err) {
      console.error('Error guardando informe:', err);
      // No recargar desde el servidor: el signal conserva lo que el usuario tenía
      // en memoria. Recargar mostraría el estado parcial que quedó en la DB.
      this.guardadoError.set(this.translate.instant('INFORME.ERROR_GUARDAR'));
    } finally {
      this.guardando.set(false);
    }
  }

  // ── Generación del PDF ────────────────────────────────────────────────────
  generarCertificado(): void {
    const info   = this.infoContrato();
    const pago   = this.pago();
    if (!info || !pago) return;

    const params: CertificadoParams = {
      pagoMensualId:         this.pagoMensualId,
      numeroContrato:        `${pago.NumeroContrato}-${pago.VigenciaContrato}`,
      mes:                   this.mesNombre(),
      ano:                   pago.Ano,
      nombreContratista:     info.InformacionContratista?.Nombre   || getNombreUsuario() || '—',
      tipoIdentificacion:    info.InformacionContratista?.TipoIdentificacion || '—',
      documentoContratista:  pago.DocumentoPersonaId || getDocumento() || '—',
      ciudadExpedicion:      info.InformacionContratista?.CiudadExpedicion || '—',
      fechaInicio:           isoDateStr(info.FechaInicio),
      fechaFin:              isoDateStr(info.FechaFin),
      fechaCPS:              isoDateStr(info.FechaCPS),
      dependencia:           info.Dependencia || '—',
      sede:                  info.Sede        || '—',
      cdpLabel:              info.CDP ? `${info.CDP.Consecutivo} ${fmt(isoDateStr(info.CDP.Fecha))}` : '—',
      rpLabel:               info.RP  ? `${info.RP.Consecutivo}  ${fmt(isoDateStr(info.RP.Fecha))}` : '—',
      objeto:                info.Objeto              || '—',
      supervisor:            info.Supervisor?.Nombre  || '—',
      novedades:             info.Novedades            ?? [],
      porcTiempoEjecutado:   this.calcularPorcTiempoEjecutado(),
      porcTiempoPendiente:   this.calcularPorcTiempoPendiente(),
      valorTotalContrato:    info.ValorTotalContrato ? fmtMoneda(info.ValorTotalContrato) : '—',
      ejecutadoDinero:       info.EjecutadoDinero?.Pagado  != null ? fmtMoneda(info.EjecutadoDinero.Pagado)   : '—',
      pendienteDinero:       info.EjecutadoDinero?.Faltante != null ? fmtMoneda(info.EjecutadoDinero.Faltante) : '—',
      preliquidacion:        this.preliquidacion(),
    };

    this.pdfDoc     = crearCertificadoPDF(params, this.proceso(), this.periodoInicio(), this.periodoFin(), this.actividades().filter(a => a.activo));
    this.pdfFilename = buildFilename({ numeroContrato: params.numeroContrato, mes: pago.Mes, ano: params.ano });

    (this.pdfDoc.getDataUrl() as Promise<string>).then((dataUrl: string) => {
      this.pdfDataUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(dataUrl));
      this.visorAbierto.set(true);
    });
  }

  private calcularPorcTiempoEjecutado(): string {
    const info = this.infoContrato();
    if (!info?.FechasConNovedades) return '—';
    const ini    = new Date(info.FechasConNovedades.FechaInicio);
    const fin    = new Date(info.FechasConNovedades.FechaFin);
    const pFin   = this.periodoFin() ? new Date(this.periodoFin()) : fin;
    const total  = Math.max(1, Math.round((fin.getTime()  - ini.getTime())  / 86_400_000));
    const ejec   = Math.max(0, Math.round((pFin.getTime() - ini.getTime())  / 86_400_000));
    return String(Math.min(100, Math.round((ejec / total) * 100)));
  }

  private calcularPorcTiempoPendiente(): string {
    const ejec = parseInt(this.calcularPorcTiempoEjecutado(), 10);
    if (isNaN(ejec)) return '—';
    return String(100 - ejec);
  }

  // ── Visor PDF ─────────────────────────────────────────────────────────────
  cerrarVisor(): void {
    this.visorAbierto.set(false);
    this.pdfDataUrl.set('');
  }

  /** Guarda el informe + sube el PDF como soporte + regresa a detalle-soporte. */
  async guardarCertificado(): Promise<void> {
    if (this.subiendo() || !this.pdfDoc) return;
    this.subiendo.set(true);
    this.subidaError.set(null);

    try {
      // 1. Guardar informe primero
      await this.guardarInformeSilencioso();

      // 2. Obtener base64 del PDF
      const base64: string = await (this.pdfDoc.getBase64() as Promise<string>);

      // 3. Subir a gestor_documental_mid
      const pago = this.pago()!;
      const info = this.infoContrato();
      const nombreArch = this.pdfFilename.replace('.pdf','');

      const uploadRes: unknown = await this.gestorDocSvc.uploadDocument([{
        IdTipoDocumento: TIPO_DOCUMENTO_INFORME,
        nombre:          nombreArch,
        file:            base64,
        metadatos: { NombreArchivo: nombreArch, Tipo: 'Archivo', Observaciones: '' },
        descripcion: 'Informe de Gestión y Certificado de Cumplimiento',
      }]).toPromise();

      const docCrudId = (uploadRes as { res?: { Id?: number } })?.res?.Id;
      if (!docCrudId) throw new Error('El gestor documental no devolvió el Id del documento.');

      // 4. Crear soporte_pago_mensual
      if (this.informeItemId) {
        await this.crudSvc.crearSoportePagoMensual({
          PagoMensualId:            { Id: this.pagoMensualId },
          Documento:                docCrudId,
          ItemInformeTipoContratoId: { Id: this.informeItemId },
          Aprobado: false,
          Activo:   true,
        }).toPromise();
      }

      // 5. Regresar a detalle-soporte
      this.visorAbierto.set(false);
      this.router.navigate(['/gestion-contratista/detalle-soporte', this.pagoMensualId]);

    } catch (err) {
      console.error('Error subiendo certificado:', err);
      this.subidaError.set(this.translate.instant('INFORME.ERROR_CERTIFICADO'));
    } finally {
      this.subiendo.set(false);
    }
  }

  // ── Modal preliquidación ──────────────────────────────────────────────────
  abrirPreliqModal():  void { this.preliqModalAbierto.set(true);  }
  cerrarPreliqModal(): void { this.preliqModalAbierto.set(false); }

  get preliqDevengos(): PreliqConcepto[] {
    return this.preliquidacion()?.Detalle?.filter(
      (c) => c.ConceptoNominaId.NaturalezaConceptoNominaId === 423,
    ) ?? [];
  }

  get preliqDescuentos(): PreliqConcepto[] {
    return this.preliquidacion()?.Detalle?.filter(
      (c) => c.ConceptoNominaId.NaturalezaConceptoNominaId === 424,
    ) ?? [];
  }

  get preliqSeguridadSocial(): PreliqConcepto[] {
    return this.preliquidacion()?.Detalle?.filter(
      (c) => c.ConceptoNominaId.NaturalezaConceptoNominaId === 425,
    ) ?? [];
  }

  // ── Navegación ────────────────────────────────────────────────────────────
  volver(): void {
    this.router.navigate(['/gestion-contratista/detalle-soporte', this.pagoMensualId]);
  }

  // ── Acordeón ──────────────────────────────────────────────────────────────
  toggleExpand(index: number): void {
    this.actividades.update((list) =>
      list.map((a, i) => (i === index ? { ...a, expandida: !a.expandida } : a)),
    );
  }

  // ── Nivel 1 — Reordenar ───────────────────────────────────────────────────
  moverArriba(index: number): void {
    if (index === 0) return;
    this.actividades.update((list) => {
      const r = [...list];
      [r[index - 1], r[index]] = [r[index], r[index - 1]];
      return r;
    });
  }

  moverAbajo(index: number): void {
    this.actividades.update((list) => {
      if (index >= list.length - 1) return list;
      const r = [...list];
      [r[index], r[index + 1]] = [r[index + 1], r[index]];
      return r;
    });
  }

  // ── Nivel 1 — CRUD ────────────────────────────────────────────────────────
  agregarActividad(): void {
    this.actividades.update((list) => [
      ...list,
      { actividadEspecifica: '', avance: 0, activo: true, expandida: true, actividadesRealizadas: [] },
    ]);
    setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
  }

  eliminarActividad(index: number): void {
    this.actividades.update((list) =>
      list.map((a, i) => i === index ? { ...a, activo: false } : a),
    );
  }

  /** Actividades realizadas activas de una actividad dada, con su índice real en el array. */
  getActiveRealizadas(origIdx: number): { ar: ActividadRealizadaItem; origArIdx: number }[] {
    return (this.actividades()[origIdx]?.actividadesRealizadas ?? [])
      .map((ar, i) => ({ ar, origArIdx: i }))
      .filter(e => e.ar.activo);
  }

  // ── Nivel 1 — Campos ─────────────────────────────────────────────────────
  onActividadEspecificaInput(index: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.actividades.update((list) =>
      list.map((a, i) => (i === index ? { ...a, actividadEspecifica: value } : a)),
    );
  }

  onAvanceInput(index: number, event: Event): void {
    const raw     = (event.target as HTMLInputElement).value;
    const clamped = Math.min(100, Math.max(0, isNaN(Number(raw)) ? 0 : Number(raw)));
    const value   = Math.round(clamped);  // sin decimales — petición de la oficina
    this.actividades.update((list) =>
      list.map((a, i) => (i === index ? { ...a, avance: value } : a)),
    );
  }

  // ── Nivel 2 — Reordenar ───────────────────────────────────────────────────
  moverArribaRealizada(actIndex: number, arIndex: number): void {
    if (arIndex === 0) return;
    this.actividades.update((list) =>
      list.map((a, i) => {
        if (i !== actIndex) return a;
        const rs = [...a.actividadesRealizadas];
        [rs[arIndex - 1], rs[arIndex]] = [rs[arIndex], rs[arIndex - 1]];
        return { ...a, actividadesRealizadas: rs };
      }),
    );
  }

  moverAbajoRealizada(actIndex: number, arIndex: number): void {
    this.actividades.update((list) =>
      list.map((a, i) => {
        if (i !== actIndex) return a;
        if (arIndex >= a.actividadesRealizadas.length - 1) return a;
        const rs = [...a.actividadesRealizadas];
        [rs[arIndex], rs[arIndex + 1]] = [rs[arIndex + 1], rs[arIndex]];
        return { ...a, actividadesRealizadas: rs };
      }),
    );
  }

  // ── Nivel 2 — CRUD ────────────────────────────────────────────────────────
  agregarActividadRealizada(actIndex: number): void {
    this.actividades.update((list) =>
      list.map((a, i) =>
        i !== actIndex ? a : {
          ...a,
          actividadesRealizadas: [...a.actividadesRealizadas,
            { actividad: '', productoAsociado: '', evidencias: [], activo: true } as ActividadRealizadaItem,
          ],
        },
      ),
    );
  }

  eliminarActividadRealizada(actIndex: number, arIndex: number): void {
    this.actividades.update((list) =>
      list.map((a, i) =>
        i !== actIndex ? a : {
          ...a,
          actividadesRealizadas: a.actividadesRealizadas.map((ar, j) =>
            j !== arIndex ? ar : { ...ar, activo: false },
          ),
        },
      ),
    );
  }

  // ── Nivel 2 — Campos ─────────────────────────────────────────────────────
  onActividadRealizadaInput(
    actIndex: number,
    arIndex:  number,
    field:    'actividad' | 'productoAsociado',
    event:    Event,
  ): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.actividades.update((list) =>
      list.map((a, i) =>
        i !== actIndex ? a : {
          ...a,
          actividadesRealizadas: a.actividadesRealizadas.map((ar, j) =>
            j !== arIndex ? ar : { ...ar, [field]: value },
          ),
        },
      ),
    );
  }

  // ── Nivel 3 — Evidencias ──────────────────────────────────────────────────
  agregarEvidencia(actIndex: number, arIndex: number): void {
    this.actividades.update((list) =>
      list.map((a, i) => {
        if (i !== actIndex) return a;
        return {
          ...a,
          actividadesRealizadas: a.actividadesRealizadas.map((ar, j) =>
            j !== arIndex ? ar : {
              ...ar,
              evidencias: [...ar.evidencias, { tipo: 'texto' as const, valor: '' }],
            },
          ),
        };
      }),
    );
  }

  eliminarEvidencia(actIndex: number, arIndex: number, evIndex: number): void {
    this.actividades.update((list) =>
      list.map((a, i) => {
        if (i !== actIndex) return a;
        return {
          ...a,
          actividadesRealizadas: a.actividadesRealizadas.map((ar, j) =>
            j !== arIndex ? ar : {
              ...ar,
              evidencias: ar.evidencias.filter((_, k) => k !== evIndex),
            },
          ),
        };
      }),
    );
  }

  onEvidenciaTipo(actIndex: number, arIndex: number, evIndex: number, tipo: 'texto' | 'enlace'): void {
    this.actividades.update((list) =>
      list.map((a, i) => {
        if (i !== actIndex) return a;
        return {
          ...a,
          actividadesRealizadas: a.actividadesRealizadas.map((ar, j) =>
            j !== arIndex ? ar : {
              ...ar,
              evidencias: ar.evidencias.map((ev, k) => k !== evIndex ? ev : { ...ev, tipo }),
            },
          ),
        };
      }),
    );
  }

  onEvidenciaValor(actIndex: number, arIndex: number, evIndex: number, event: Event): void {
    const valor = (event.target as HTMLTextAreaElement).value;
    this.actividades.update((list) =>
      list.map((a, i) => {
        if (i !== actIndex) return a;
        return {
          ...a,
          actividadesRealizadas: a.actividadesRealizadas.map((ar, j) =>
            j !== arIndex ? ar : {
              ...ar,
              evidencias: ar.evidencias.map((ev, k) => k !== evIndex ? ev : { ...ev, valor, tipo: detectarTipoEvidencia(valor) }),
            },
          ),
        };
      }),
    );
  }
}
