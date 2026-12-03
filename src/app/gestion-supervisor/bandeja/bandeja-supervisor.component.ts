import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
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
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import {
  SingleSelectDropdownComponent,
  SingleSelectOption,
} from '../../shared/single-select-dropdown.component';
import { TabBarComponent, TabItem } from '../../shared/tab-bar.component';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { CumplidosCrudService } from '../../services/cumplidos-crud.service';
import { AgoraService } from '../../services/agora.service';
import { getDocumento } from '../../utils/auth.util';
import { extractData } from '../../utils/api.util';
import { MAIN_WIDE } from '../../shared/layout';
import { ESTADO_CONFIG, SORT_PRIORITY } from '../../shared/estado.constants';
import { LOGO_UD_ESCUDO } from './logo-escudo-ud';
import {
  crearCertificacionPDF,
  buildCertFilename,
  calcMesSeguridadSocial,
  CertificacionRow,
} from './generar-certificacion';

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

interface EstadoPagoMensualData {
  Id: number;
  CodigoAbreviacion: string;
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
  ano: number;
  estado: string;
  dependencia: string;
  rubro: string;
  cargoResponsable: string;
  documentoPersonaId: string;
}

interface PersonaCert {
  NumDocumento: string;
  Nombre: string;
  NumeroContrato: string;
  Vigencia: number;
  NumeroCdp: string;
  Rubro: string;
}

type SortCol = 'dependencia' | 'rubro' | 'contrato' | 'vigencia' | 'mes' | 'estado';

// ── Cert constants ─────────────────────────────────────────────────────────────

const MES_NOMBRES_CERT = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const THIS_YEAR = new Date().getFullYear();

// ── Component ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-bandeja-supervisor',
  standalone: true,
  imports: [
    TranslateModule,
    EstadoChipComponent,
    SearchInputComponent,
    EmptyStateComponent,
    DataTableComponent,
    TableRowDirective,
    TableCardDirective,
    SoportesPanelComponent,
    ConfirmDialogComponent,
    SingleSelectDropdownComponent,
    TabBarComponent,
  ],
  templateUrl: './bandeja-supervisor.component.html',
})
export class BandejaSupervisorComponent implements OnInit {
  readonly mainCls = MAIN_WIDE;

  private readonly midSvc = inject(CumplidosMidService);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly agoraSvc = inject(AgoraService);
  private readonly confirmSvc = inject(ConfirmDialogService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  constructor() {
    this.translate.onLangChange
      .pipe(takeUntilDestroyed())
      .subscribe((e) => this.translateLang.set(e.lang));
  }

  // ── State ───────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  readonly cumplidos = signal<CumplidoBandejaItem[]>([]);
  readonly busqueda = signal('');
  readonly sortColumn = signal<SortCol | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly selectedItem = signal<CumplidoBandejaItem | null>(null);
  readonly selectedIds = signal<Set<number>>(new Set());
  readonly aprobandoMasivo = signal(false);
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // ── Cert state ───────────────────────────────────────────────────────────────
  readonly certDependenciasOptions = signal<SingleSelectOption[]>([]);
  readonly certMesesOptions = computed<SingleSelectOption[]>(() => {
    this.translateLang();
    return Array.from({ length: 12 }, (_, i) => ({
      value: String(i + 1),
      label: this.translate.instant(`MESES.${i + 1}`),
    }));
  });
  readonly certAniosOptions: SingleSelectOption[] = [THIS_YEAR, THIS_YEAR - 1].map((a) => ({
    value: String(a),
    label: String(a),
  }));

  readonly certDependencia = signal('');
  readonly certMes = signal('');
  readonly certAnio = signal('');
  readonly certFecha = signal('');
  readonly generandoCert = signal(false);

  readonly visorAbierto = signal(false);
  readonly visorTab = signal<string>('inversion');
  readonly visorTabs = signal<TabItem[]>([]);
  readonly pdfDataUrlInversion = signal<SafeResourceUrl>('');
  readonly pdfDataUrlFuncionamiento = signal<SafeResourceUrl>('');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private pdfDocInversion: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private pdfDocFuncionamiento: any = null;
  private pdfFilenameInversion = '';
  private pdfFilenameFuncionamiento = '';

  readonly activePdfUrl = computed(() =>
    this.visorTab() === 'inversion'
      ? this.pdfDataUrlInversion()
      : this.pdfDataUrlFuncionamiento(),
  );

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
      header: this.translate.instant('BANDEJA_SUP.COL_DEPENDENCIA'),
      sortable: true,
      filterable: true,
      thClass:
        'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 flex-1 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-4 w-40 animate-pulse rounded bg-gray-100 lg:block',
    },
    {
      key: 'rubro',
      header: this.translate.instant('BANDEJA_SUP.COL_RUBRO'),
      sortable: true,
      filterable: true,
      thClass:
        'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 lg:table-cell',
      skHdr: 'hidden h-2.5 w-24 animate-pulse rounded bg-gray-200 lg:block',
      skCell: 'hidden h-5 w-28 animate-pulse rounded-full bg-gray-100 lg:block',
    },
    {
      key: 'documento',
      header: this.translate.instant('BANDEJA_SUP.COL_DOCUMENTO'),
      sortable: false,
      thClass:
        'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'nombre',
      header: this.translate.instant('BANDEJA_SUP.COL_NOMBRE'),
      sortable: false,
      thClass:
        'min-w-[10rem] px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 flex-1 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-36 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'contrato',
      header: this.translate.instant('BANDEJA_SUP.COL_CONTRATO'),
      sortable: true,
      thClass:
        'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-20 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'vigencia',
      header: this.translate.instant('BANDEJA_SUP.COL_VIGENCIA'),
      sortable: true,
      filterable: true,
      filterSort: 'numeric-desc',
      thClass:
        'hidden px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500 xl:table-cell',
      skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 xl:block',
      skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 xl:block',
    },
    {
      key: 'mes',
      header: this.translate.instant('BANDEJA_SUP.COL_MES'),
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
      header: this.translate.instant('BANDEJA_SUP.COL_ANIO_SOL'),
      sortable: true,
      filterable: true,
      filterSort: 'numeric-desc',
      thClass:
        'px-3 py-3.5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-14 animate-pulse rounded bg-gray-200',
      skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
    },
    {
      key: 'estado',
      header: this.translate.instant('BANDEJA_SUP.COL_ESTADO'),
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
      header: this.translate.instant('BANDEJA_SUP.COL_ACCIONES'),
      sortable: false,
      thClass:
        'py-3.5 pl-3 pr-5 text-center text-xs font-semibold uppercase tracking-wide text-gray-500',
      skHdr: 'h-2.5 w-20 animate-pulse rounded bg-gray-200',
      skCell: 'h-8 w-28 animate-pulse rounded-md bg-gray-100',
    },
  ];
  });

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
    if (filters['dependencia']?.length)
      list = list.filter((c) => filters['dependencia'].includes(c.dependencia));
    if (filters['rubro']?.length)
      list = list.filter((c) => filters['rubro'].includes(c.rubro));
    if (filters['vigencia']?.length)
      list = list.filter((c) => filters['vigencia'].includes(String(c.vigencia)));
    if (filters['mes']?.length)
      list = list.filter((c) => filters['mes'].includes(String(c.mes)));
    if (filters['estado']?.length)
      list = list.filter((c) => filters['estado'].includes(c.estado));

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
    const base = n === 1
      ? this.translate.instant('BANDEJA_SUP.FOOTER_UNO')
      : this.translate.instant('BANDEJA_SUP.FOOTER_VARIOS', { count: n });
    const sfx = this.busqueda() ? this.translate.instant('BANDEJA_SUP.FOOTER_ENCONTRADO') : '';
    return base + sfx;
  });

  readonly prsCount = computed(
    () => this.cumplidosFiltrados().filter((c) => c.estado === 'PRS').length,
  );

  readonly selectedCount = computed(() => this.selectedIds().size);

  readonly allPrsSelected = computed(() => {
    const visiblePrs = this.cumplidosFiltrados().filter((c) => c.estado === 'PRS');
    if (visiblePrs.length === 0) return false;
    const sel = this.selectedIds();
    return visiblePrs.every((c) => sel.has(c.pagoMensualId));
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

  readonly selectCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors duration-150 focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';

  readonly certBtnCls =
    'inline-flex items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-600 transition-colors duration-150 hover:border-gray-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514] disabled:cursor-not-allowed disabled:opacity-40';

  readonly visorPrimaryBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md bg-[#731514] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly visorGhostBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 transition-colors duration-150 hover:bg-gray-50 hover:border-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  // ── Lifecycle ───────────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.cargarSolicitudes();
    this.cargarDependenciasCert();
  }

  // ── Data loading ────────────────────────────────────────────────────────────
  // ── Cert — cargar dependencias ───────────────────────────────────────────────
  private cargarDependenciasCert(): void {
    const doc = getDocumento();
    if (!doc) return;
    this.midSvc.getDependenciasSupervisor(doc).subscribe({
      next: (res) => {
        const deps = extractData<{ Codigo: string; Nombre: string }[]>(res) ?? [];
        this.certDependenciasOptions.set(
          deps.map((d) => ({ value: d.Codigo, label: d.Nombre })),
        );
      },
      error: () => {
        // Sin dependencias no bloqueamos la pantalla — el dropdown quedará vacío
        console.warn('[BandejaSupervisor] No se pudieron cargar las dependencias del supervisor');
      },
    });
  }

  // ── Cert — generar ────────────────────────────────────────────────────────────
  async generarCertificado(): Promise<void> {
    const depCodigo = this.certDependencia();
    const mesStr = this.certMes();
    const anoStr = this.certAnio();

    if (!depCodigo || !mesStr || !anoStr) {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_SUP.CERT_CAMPOS_TITULO'),
        message: this.translate.instant('BANDEJA_SUP.CERT_CAMPOS_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_SUP.ENTENDIDO'),
      });
      return;
    }

    const mes = parseInt(mesStr, 10);
    const ano = parseInt(anoStr, 10);
    const depNombre =
      this.certDependenciasOptions().find((d) => d.value === depCodigo)?.label ?? depCodigo;

    this.generandoCert.set(true);

    let personas: PersonaCert[];
    try {
      const res = await firstValueFrom(
        this.midSvc.getCertificacionCumplidos(depCodigo, mes, ano, this.certFecha() || undefined),
      );
      personas = extractData<PersonaCert[]>(res) ?? [];
    } catch {
      this.generandoCert.set(false);
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_SUP.CERT_ERROR_TITULO'),
        message: this.translate.instant('BANDEJA_SUP.CERT_ERROR_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_SUP.CERRAR'),
      });
      return;
    }

    this.generandoCert.set(false);

    if (personas.length === 0) {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_SUP.CERT_SIN_TITULO'),
        message: this.translate.instant('BANDEJA_SUP.CERT_SIN_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_SUP.ENTENDIDO'),
      });
      return;
    }

    const inversion = personas.filter((p) => p.Rubro === 'Inversión');
    const funcionamiento = personas.filter((p) => p.Rubro !== 'Inversión');
    const mesNombre = MES_NOMBRES_CERT[mes - 1];
    const ss = calcMesSeguridadSocial(mes, ano);

    const doc = getDocumento() ?? '';
    let nombreSupervisor = doc;
    try {
      const proveedorRes = await firstValueFrom(this.agoraSvc.getInformacionProveedor(doc));
      if (proveedorRes?.[0]?.NomProveedor) {
        nombreSupervisor = proveedorRes[0].NomProveedor;
      }
    } catch {
      console.warn('[BandejaSupervisor] No se pudo obtener nombre del supervisor desde Ágora');
    }

    const toRow = (p: PersonaCert): CertificacionRow => ({
      documento: p.NumDocumento,
      nombre: p.Nombre,
      contrato: p.NumeroContrato,
      cdp: p.NumeroCdp,
      vigencia: p.Vigencia,
      rubro: p.Rubro,
    });

    const tabs: TabItem[] = [];
    this.pdfDocInversion = null;
    this.pdfDocFuncionamiento = null;

    if (inversion.length > 0) {
      this.pdfDocInversion = crearCertificacionPDF({
        rubro: 'Inversión',
        dependencia: depNombre,
        mesNombre,
        ano,
        mesNombreSS: ss.mesNombre,
        anoSS: ss.ano,
        nombreSupervisor,
        rows: inversion.map(toRow),
        logoImage: LOGO_UD_ESCUDO,
      });
      this.pdfFilenameInversion = buildCertFilename('Inversión');
      tabs.push({ id: 'inversion', label: 'Inversión', count: inversion.length });
    }

    if (funcionamiento.length > 0) {
      this.pdfDocFuncionamiento = crearCertificacionPDF({
        rubro: 'Funcionamiento',
        dependencia: depNombre,
        mesNombre,
        ano,
        mesNombreSS: ss.mesNombre,
        anoSS: ss.ano,
        nombreSupervisor,
        rows: funcionamiento.map(toRow),
        logoImage: LOGO_UD_ESCUDO,
      });
      this.pdfFilenameFuncionamiento = buildCertFilename('Funcionamiento');
      tabs.push({ id: 'funcionamiento', label: 'Funcionamiento', count: funcionamiento.length });
    }

    this.visorTabs.set(tabs);
    this.visorTab.set(tabs[0].id);

    const promises: Promise<void>[] = [];
    if (this.pdfDocInversion) {
      promises.push(
        (this.pdfDocInversion.getDataUrl() as Promise<string>).then((url: string) => {
          this.pdfDataUrlInversion.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
        }),
      );
    }
    if (this.pdfDocFuncionamiento) {
      promises.push(
        (this.pdfDocFuncionamiento.getDataUrl() as Promise<string>).then((url: string) => {
          this.pdfDataUrlFuncionamiento.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
        }),
      );
    }

    await Promise.all(promises);
    this.visorAbierto.set(true);
  }

  descargarPDFs(): void {
    if (this.pdfDocInversion) {
      this.pdfDocInversion.download(this.pdfFilenameInversion);
    }
    if (this.pdfDocFuncionamiento) {
      this.pdfDocFuncionamiento.download(this.pdfFilenameFuncionamiento);
    }
  }

  cerrarVisor(): void {
    this.visorAbierto.set(false);
    this.pdfDataUrlInversion.set('');
    this.pdfDataUrlFuncionamiento.set('');
    this.pdfDocInversion = null;
    this.pdfDocFuncionamiento = null;
  }

  // ── Data loading ─────────────────────────────────────────────────────────────
  private cargarSolicitudes(): void {
    const doc = getDocumento();
    if (!doc) {
      this.cargando.set(false);
      this.errorCarga.set(true);
      return;
    }

    this.cargando.set(true);
    this.errorCarga.set(false);

    this.midSvc.getSolicitudesSupervisor(doc).subscribe({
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
      ano: Number(pago.Ano) || 0,
      estado: pago.EstadoPagoMensualId?.CodigoAbreviacion ?? '',
      dependencia: r.NombreDependencia ?? '',
      rubro: r.Rubro ?? '',
      cargoResponsable: pago.CargoResponsable ?? '',
      documentoPersonaId: pago.DocumentoPersonaId ?? '',
    };
  };

  // ── Helpers ─────────────────────────────────────────────────────────────────
  accionBtnClass(estado: string): string {
    return estado === 'PRS' ? this.primaryBtnCls : this.ghostBtnCls;
  }

  accionBtnLabel(estado: string): string {
    return estado === 'PRS'
      ? this.translate.instant('BANDEJA_SUP.BTN_REVISAR')
      : this.translate.instant('BANDEJA_SUP.BTN_VER');
  }

  rubroBadgeClass(rubro: string): string {
    return rubro === 'Inversión' ? this.rubroInversionCls : this.rubroFuncionamientoCls;
  }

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
    const visiblePrs = this.cumplidosFiltrados().filter((c) => c.estado === 'PRS');
    if (this.allPrsSelected()) {
      this.selectedIds.update((set) => {
        const next = new Set(set);
        visiblePrs.forEach((c) => next.delete(c.pagoMensualId));
        return next;
      });
    } else {
      this.selectedIds.update((set) => {
        const next = new Set(set);
        visiblePrs.forEach((c) => next.add(c.pagoMensualId));
        return next;
      });
    }
  }

  // ── Sorting & Filtering ─────────────────────────────────────────────────────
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

  // ── Approve (single) ────────────────────────────────────────────────────────
  async handleAprobar(pagoMensualId: number): Promise<void> {
    const item = this.cumplidos().find((c) => c.pagoMensualId === pagoMensualId);
    if (!item) return;

    const confirmed = await this.confirmSvc.confirm({
      title: this.translate.instant('BANDEJA_SUP.APROBAR_TITULO'),
      message: this.translate.instant('BANDEJA_SUP.APROBAR_MSG'),
      confirmLabel: this.translate.instant('BANDEJA_SUP.APROBAR_CONFIRM'),
      cancelLabel: this.translate.instant('BANDEJA_SUP.CANCELAR'),
    });
    if (!confirmed.confirmed) return;

    const result = await this.aprobarUno(item);
    if (result.success) {
      this.cumplidos.update((list) =>
        list.map((c) => (c.pagoMensualId !== pagoMensualId ? c : { ...c, estado: 'AS' })),
      );
      this.selectedIds.update((set) => {
        const next = new Set(set);
        next.delete(pagoMensualId);
        return next;
      });
      this.selectedItem.set(null);
    } else {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_SUP.APROBAR_ERROR_TITULO'),
        message: result.error ?? this.translate.instant('BANDEJA_SUP.APROBAR_ERROR_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_SUP.CERRAR'),
      });
    }
  }

  // ── Reject ──────────────────────────────────────────────────────────────────
  async handleRechazar(pagoMensualId: number): Promise<void> {
    const item = this.cumplidos().find((c) => c.pagoMensualId === pagoMensualId);
    if (!item) return;

    const confirmed = await this.confirmSvc.confirm({
      title: this.translate.instant('BANDEJA_SUP.RECHAZAR_TITULO'),
      message: this.translate.instant('BANDEJA_SUP.RECHAZAR_MSG'),
      confirmLabel: this.translate.instant('BANDEJA_SUP.RECHAZAR_CONFIRM'),
      cancelLabel: this.translate.instant('BANDEJA_SUP.CANCELAR'),
      variant: 'danger',
    });
    if (!confirmed.confirmed) return;

    let estadoRsId: number;
    try {
      const estadoRes = await firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('RS'));
      const estados = extractData<EstadoPagoMensualData[]>(estadoRes);
      if (!estados?.[0]?.Id) throw new Error('Estado RS no encontrado');
      estadoRsId = estados[0].Id;
    } catch {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_SUP.CERT_ERROR_TITULO'),
        message: this.translate.instant('BANDEJA_SUP.RECHAZAR_ERROR_EST_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_SUP.CERRAR'),
      });
      return;
    }

    let cargoSupervisor = item.cargoResponsable;
    try {
      const infoRes = await firstValueFrom(
        this.midSvc.getInfoOrdenador(item.numeroContrato, String(item.vigencia)),
      );
      const info = extractData<InformacionOrdenador>(infoRes);
      if (info?.CargoSupervisor) {
        cargoSupervisor = info.CargoSupervisor;
      }
    } catch {
      console.warn(
        '[BandejaSupervisor] getInfoOrdenador falló en rechazo; usando cargoResponsable como fallback',
      );
    }

    const docEjecutor = getDocumento();
    const body = {
      Pago: {
        Id: item.pagoMensualId,
        EstadoPagoMensualId: { Id: estadoRsId },
        DocumentoResponsableId: item.documentoPersonaId,
        CargoResponsable: 'CONTRATISTA',
        FechaModificacion: new Date(),
        Mes: item.mes,
        Ano: item.ano,
        NumeroContrato: item.numeroContrato,
        DocumentoPersonaId: item.documentoPersonaId,
        VigenciaContrato: item.vigencia,
      },
      CargoEjecutor: `SUPERVISOR: ${cargoSupervisor}`.substring(0, 69),
      DocumentoEjecutor: docEjecutor,
    };

    try {
      await firstValueFrom(this.crudSvc.updatePagoMensualAuditoria(item.pagoMensualId, body));
      this.cumplidos.update((list) =>
        list.map((c) => (c.pagoMensualId !== pagoMensualId ? c : { ...c, estado: 'RS' })),
      );
      this.selectedIds.update((set) => {
        const next = new Set(set);
        next.delete(pagoMensualId);
        return next;
      });
      this.selectedItem.set(null);
    } catch {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_SUP.RECHAZAR_TITULO'),
        message: this.translate.instant('BANDEJA_SUP.RECHAZAR_ERROR_MSG'),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_SUP.CERRAR'),
      });
    }
  }

  // ── Bulk approve ────────────────────────────────────────────────────────────
  async handleAprobarSeleccionados(): Promise<void> {
    const ids = [...this.selectedIds()];
    if (ids.length === 0) return;

    const confirmed = await this.confirmSvc.confirm({
      title: this.translate.instant('BANDEJA_SUP.MASIVO_TITULO'),
      message: this.translate.instant('BANDEJA_SUP.MASIVO_MSG', { count: ids.length }),
      confirmLabel: this.translate.instant('BANDEJA_SUP.MASIVO_CONFIRM'),
      cancelLabel: this.translate.instant('BANDEJA_SUP.CANCELAR'),
    });
    if (!confirmed.confirmed) return;

    this.aprobandoMasivo.set(true);

    const failed: string[] = [];
    const succeededIds: number[] = [];

    for (const id of ids) {
      const item = this.cumplidos().find((c) => c.pagoMensualId === id && c.estado === 'PRS');
      if (!item) continue;
      const result = await this.aprobarUno(item);
      if (result.success) {
        succeededIds.push(id);
        this.cumplidos.update((list) =>
          list.map((c) => (c.pagoMensualId !== id ? c : { ...c, estado: 'AS' })),
        );
      } else {
        failed.push(item.nombreContratista);
      }
    }

    this.selectedIds.update((set) => {
      const next = new Set(set);
      succeededIds.forEach((id) => next.delete(id));
      return next;
    });

    this.aprobandoMasivo.set(false);

    if (failed.length > 0) {
      await this.confirmSvc.confirm({
        title: this.translate.instant('BANDEJA_SUP.MASIVO_ERROR_TITULO'),
        message: this.translate.instant('BANDEJA_SUP.MASIVO_ERROR_MSG', {
          aprobados: succeededIds.length,
          total: ids.length,
          lista: failed.join(', '),
        }),
        variant: 'info',
        cancelLabel: this.translate.instant('BANDEJA_SUP.CERRAR'),
      });
    }
  }

  // ── Private helpers ─────────────────────────────────────────────────────────
  private async aprobarUno(
    item: CumplidoBandejaItem,
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const [estadoRes, infoRes] = await Promise.all([
        firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('AS')),
        firstValueFrom(this.midSvc.getInfoOrdenador(item.numeroContrato, String(item.vigencia))),
      ]);

      const estados = extractData<EstadoPagoMensualData[]>(estadoRes);
      if (!estados?.[0]?.Id) {
        return { success: false, error: this.translate.instant('BANDEJA_SUP.ERROR_ESTADO_AS') };
      }

      const info = extractData<InformacionOrdenador>(infoRes);
      if (!info) {
        return { success: false, error: this.translate.instant('BANDEJA_SUP.ERROR_INFO_ORDENADOR') };
      }

      const docEjecutor = getDocumento();
      if (docEjecutor !== String(info.DocumentoSupervisor)) {
        console.warn(
          `[BandejaSupervisor] DocumentoEjecutor (${docEjecutor}) difiere de DocumentoSupervisor del contrato (${info.DocumentoSupervisor})`,
        );
      }

      const body = {
        Pago: {
          Id: item.pagoMensualId,
          EstadoPagoMensualId: { Id: estados[0].Id },
          DocumentoResponsableId: String(info.NumeroDocumento),
          CargoResponsable: info.Cargo,
          FechaModificacion: new Date(),
          Mes: item.mes,
          Ano: item.ano,
          NumeroContrato: item.numeroContrato,
          DocumentoPersonaId: item.documentoPersonaId,
          VigenciaContrato: item.vigencia,
        },
        CargoEjecutor: `SUPERVISOR: ${info.CargoSupervisor}`.substring(0, 69),
        DocumentoEjecutor: docEjecutor,
      };

      await firstValueFrom(this.crudSvc.updatePagoMensualAuditoria(item.pagoMensualId, body));
      return { success: true };
    } catch {
      return { success: false, error: this.translate.instant('BANDEJA_SUP.ERROR_PROCESAR') };
    }
  }
}
