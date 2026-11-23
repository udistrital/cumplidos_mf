import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { SlicePipe } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, firstValueFrom } from 'rxjs';

import { EstadoChipComponent } from '../../shared/estado-chip.component';
import {
  SingleSelectDropdownComponent,
  SingleSelectOption,
} from '../../shared/single-select-dropdown.component';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { MAIN_NARROW } from '../../shared/layout';
import { CumplidosCrudService } from '../../services/cumplidos-crud.service';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { extractData } from '../../utils/api.util';

// ── Domain interfaces ────────────────────────────────────────────────────────

interface PagoMensualData {
  Id: number;
  NumeroContrato: string;
  VigenciaContrato: number;
  Mes: number;
  Ano: number;
  DocumentoPersonaId: string;
  DocumentoResponsableId: string;
  EstadoPagoMensualId: { Id: number; CodigoAbreviacion: string; Nombre: string };
  NumeroCDP: string;
  VigenciaCDP: number;
}

interface EstadoPagoMensualData {
  Id: number;
  CodigoAbreviacion: string;
  Nombre: string;
}

interface ItemInformeTipoContratoData {
  Id: number;
  ItemInformeId: {
    Id: number;
    Nombre: string;
    CodigoAbreviacion: string;
  };
  TipoContratoId: number;
  Activo: boolean;
}

export interface DocumentoSoporte {
  Documento: {
    Id: number;
    Nombre: string;
    Descripcion: string;
    Enlace: string;
    FechaCreacion: string;
  };
  Archivo: { file: string };
}

export interface StagedFile {
  file: File;
  nombre: string;
  sizeMB: number;
  error?: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

// CodigoAbreviacion del ítem que redirige al formulario de informe.
// Para TipoContratoId=6 en pgtst este es el único ítem con informe completo.
const INFORME_ITEM_CODIGO = 'IGYCC';

const MAX_FILE_MB = 1;

export { truncateExecutorField } from '../../utils/domain.util';

@Component({
  selector: 'app-detalle-soporte',
  standalone: true,
  imports: [EstadoChipComponent, SingleSelectDropdownComponent, ConfirmDialogComponent, SlicePipe],
  templateUrl: './detalle-soporte.component.html',
})
export class DetalleSoporteComponent implements OnInit {
  // ── Layout ────────────────────────────────────────────────────────────────
  readonly mainCls = MAIN_NARROW;

  // ── Literal class strings — TW scanner must see these at build time ────────
  readonly backBtnCls =
    'inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514] rounded';

  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md bg-[#731514] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514] disabled:opacity-40 disabled:cursor-not-allowed';

  readonly ghostBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 transition-colors duration-150 hover:bg-gray-50 hover:border-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly rsPanelCls = 'rounded-xl border border-[#edaaab] bg-[#f8d9d9] p-4 mb-5';
  readonly roPanelCls = 'rounded-xl border border-[#d8dce4] bg-[#f0f2f5] p-4 mb-5';

  readonly infoPanelCls =
    'flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 mb-5';
  readonly successPanelCls =
    'flex items-start gap-3 rounded-xl border border-[#a5e5a6] bg-[#d6f5d6] p-4 mb-5';

  readonly dropZoneDefaultCls =
    'relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-10 text-center cursor-pointer transition-colors duration-150 hover:bg-white hover:border-gray-400 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#731514]';
  readonly dropZoneActiveCls =
    'relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[#731514] bg-[#f3e8e8] px-6 py-10 text-center cursor-pointer transition-colors duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#731514]';

  // ── ViewChild ──────────────────────────────────────────────────────────────
  @ViewChild('fileInput') private readonly fileInputEl?: ElementRef<HTMLInputElement>;

  // ── Services ───────────────────────────────────────────────────────────────
  private readonly confirmSvc = inject(ConfirmDialogService);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly midSvc = inject(CumplidosMidService);
  private readonly sanitizer = inject(DomSanitizer);

  // ── State ──────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  readonly pago = signal<PagoMensualData | null>(null);
  readonly estadoCodigo = signal<string>('');
  readonly itemsSelector = signal<SingleSelectOption[]>([]);
  readonly documentos = signal<DocumentoSoporte[]>([]);
  readonly documentosCargando = signal(false);
  readonly documentosError = signal(false);

  readonly dropZoneActive = signal(false);
  readonly archivosStaged = signal<StagedFile[]>([]);
  readonly enviando = signal(false);
  readonly itemSeleccionado = signal<string>('');
  readonly visorDocAbierto = signal(false);
  readonly visorDocUrl = signal<SafeResourceUrl>('');
  readonly periodoCerrado = signal<string | null>(null);

  // ── Computed ───────────────────────────────────────────────────────────────
  readonly mesNombre = computed(() => {
    const m = this.pago()?.Mes;
    return m ? (MESES[m - 1] ?? String(m)) : '—';
  });

  readonly esEditable = computed(() => {
    const c = this.estadoCodigo();
    return c === 'CD' || c === 'RS';
  });

  readonly esInforme = computed(() => this.itemSeleccionado() === INFORME_ITEM_CODIGO);

  readonly dropZoneCls = computed(() =>
    this.dropZoneActive() ? this.dropZoneActiveCls : this.dropZoneDefaultCls,
  );

  readonly puedeEnviar = computed(() => {
    if (this.enviando() || !this.itemSeleccionado() || this.esInforme()) return false;
    if (this.estadoCodigo() === 'RS') return true;
    return this.archivosStaged().some((f) => !f.error);
  });

  // ── Route param ───────────────────────────────────────────────────────────
  readonly pagoMensualId: number;
  private readonly dependencia: string;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {
    this.pagoMensualId = Number(this.route.snapshot.paramMap.get('pagoMensualId'));
    this.dependencia = this.route.snapshot.queryParamMap.get('dependencia') ?? '';
  }

  ngOnInit(): void {
    this.cargarDatos();
  }

  // ── Data loading ──────────────────────────────────────────────────────────

  private cargarDatos(): void {
    this.crudSvc.getPagoMensual(this.pagoMensualId).subscribe({
      next: (res) => {
        const pago = extractData<PagoMensualData>(res);
        if (!pago) {
          this.cargando.set(false);
          return;
        }
        this.pago.set(pago);

        const estadoId = pago.EstadoPagoMensualId.Id;

        // TipoContratoId hardcodeado a 6 provisionalmente.
        // El valor correcto viene de administrativa_jbpm (actualmente no disponible localmente).
        // Ver: bug legacy en carga_documentos_contratista.js que también hardcodeaba 6.
        // TODO: obtener TipoContratoId del contrato una vez disponible administrativa_jbpm.
        const tipoContratoId = 6;

        forkJoin({
          estado: this.crudSvc.getEstadoPagoMensual(estadoId),
          items: this.crudSvc.getItemsInformeTipoContrato(tipoContratoId),
        }).subscribe({
          next: ({ estado, items }) => {
            const e = extractData<EstadoPagoMensualData>(estado);
            if (e) this.estadoCodigo.set(e.CodigoAbreviacion);

            const rawItems = extractData<ItemInformeTipoContratoData[]>(items);
            if (rawItems) {
              this.itemsSelector.set(
                rawItems
                  .filter((i) => i.Activo)
                  .map((i) => ({
                    value: i.ItemInformeId.CodigoAbreviacion,
                    label: this.formatItemLabel(i.ItemInformeId.Nombre),
                  })),
              );
            }
            this.cargando.set(false);
            this.cargarDocumentos();
          },
          error: () => this.cargando.set(false),
        });
      },
      error: () => {
        this.errorCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

  private cargarDocumentos(): void {
    this.documentosCargando.set(true);
    this.midSvc.getDocumentosPagoMensual(this.pagoMensualId).subscribe({
      next: (res) => {
        const docs = extractData<DocumentoSoporte[]>(res);
        this.documentos.set(docs ?? []);
        this.documentosCargando.set(false);
      },
      error: () => {
        this.documentosCargando.set(false);
        this.documentosError.set(true);
      },
    });
  }

  /** Convierte el nombre del ítem a Title Case legible. */
  private formatItemLabel(nombre: string): string {
    return nombre.toLowerCase().replace(/(?:^|\s)\S/g, (c) => c.toUpperCase());
  }

  // ── File handling ─────────────────────────────────────────────────────────

  onFileSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.processFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dropZoneActive.set(true);
  }

  onDragLeave(event: DragEvent): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) {
      this.dropZoneActive.set(false);
    }
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dropZoneActive.set(false);
    this.processFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  activateFileInput(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.dispararFileInput();
    }
  }

  private processFiles(files: File[]): void {
    const esMultiple = this.itemSeleccionado() === 'OTRAS';
    const staged = esMultiple ? [...this.archivosStaged()] : [];
    const filesToProcess = esMultiple ? files : files.slice(0, 1);

    for (const file of filesToProcess) {
      if (staged.some((f) => f.nombre === file.name)) continue;
      const sizeMB = file.size / 1024 / 1024;
      const esPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      let error: string | undefined;
      if (!esPdf) {
        error = 'Solo se permiten archivos PDF';
      } else if (sizeMB > MAX_FILE_MB) {
        error = `Supera el límite de ${MAX_FILE_MB} MB (${sizeMB.toFixed(1)} MB)`;
      }
      staged.push({ file, nombre: file.name, sizeMB, error });
    }
    this.archivosStaged.set(staged);
  }

  removeFile(target: StagedFile): void {
    this.archivosStaged.update((list) => list.filter((f) => f !== target));
  }

  setItem(val: string): void {
    this.itemSeleccionado.set(val);
    this.archivosStaged.set([]);
  }

  dispararFileInput(): void {
    this.fileInputEl?.nativeElement.click();
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  volver(): void {
    const p = this.pago();
    if (!p?.NumeroContrato || !p?.VigenciaContrato) {
      this.router.navigate(['/gestion-contratista/contratos']);
      return;
    }
    this.router.navigate(
      ['/gestion-contratista/contratos', p.NumeroContrato, 'solicitudes'],
      {
        queryParams: {
          vigencia: String(p.VigenciaContrato),
          cdp: p.NumeroCDP,
          vigenciaCdp: String(p.VigenciaCDP),
          ...(this.dependencia ? { dependencia: this.dependencia } : {}),
        },
      },
    );
  }

  verDocumento(doc: DocumentoSoporte): void {
    const url = this.sanitizer.bypassSecurityTrustResourceUrl(
      'data:application/pdf;base64,' + doc.Archivo.file,
    );
    this.visorDocUrl.set(url);
    this.visorDocAbierto.set(true);
  }

  cerrarVisorDoc(): void {
    this.visorDocAbierto.set(false);
    this.visorDocUrl.set('');
  }

  verInforme(): void {
    this.router.navigate(['/gestion-contratista/informe', this.pagoMensualId]);
  }

  async enviarARevision(): Promise<void> {
    if (!this.puedeEnviar()) return;
    const pago = this.pago();
    if (!pago) return;

    this.enviando.set(true);
    this.periodoCerrado.set(null);

    // Lazy validation: getInfoOrdenador → getDependenciasSupervisor → validarPeriodoCarga
    let cargaHabilitada = true;
    let periodoMsgExtra = '';
    try {
      const infoRes = await firstValueFrom(
        this.midSvc.getInfoOrdenador(pago.NumeroContrato, String(pago.VigenciaContrato)),
      );
      const info = extractData<{ DocumentoSupervisor: string }>(infoRes);
      if (info?.DocumentoSupervisor) {
        const depsRes = await firstValueFrom(
          this.midSvc.getDependenciasSupervisor(info.DocumentoSupervisor),
        );
        const deps = extractData<{ Codigo: string }[]>(depsRes);
        if (deps && deps.length > 0) {
          const validRes = await firstValueFrom(
            this.midSvc.validarPeriodoCarga(deps[0].Codigo, String(pago.Ano), String(pago.Mes)),
          );
          const v = extractData<{
            CargaHabilitada: boolean;
            Periodo: { Inicio: string; Fin: string };
          }>(validRes);
          if (v && !v.CargaHabilitada) {
            cargaHabilitada = false;
            if (v.Periodo?.Inicio && v.Periodo?.Fin) {
              periodoMsgExtra = ` El período habilitado es del ${this.fmtDate(v.Periodo.Inicio)} al ${this.fmtDate(v.Periodo.Fin)}.`;
            }
          }
        }
      }
    } catch {
      console.warn(
        '[detalle-soporte] No se pudo validar el período de carga; se permite el envío.',
      );
    }

    if (!cargaHabilitada) {
      this.periodoCerrado.set(
        `La carga de cumplidos no está habilitada para este período.${periodoMsgExtra}`,
      );
      this.enviando.set(false);
      return;
    }

    this.enviando.set(false);

    const result = await this.confirmSvc.confirm({
      title: 'Enviar a revisión',
      message:
        '¿Confirmas el envío de los soportes a revisión del supervisor? No podrás modificar los documentos mientras estén en revisión.',
      confirmLabel: 'Enviar',
      cancelLabel: 'Cancelar',
    });
    if (!result.confirmed) return;
    this.enviando.set(true);
    // TODO: PUT pago_mensual (cambio de estado CD→PRS) + POST soporte_pago_mensual por archivo.
    // CargoEjecutor y DocumentoEjecutor deben truncarse a 69 chars (truncateExecutorField).
    setTimeout(() => {
      this.enviando.set(false);
      this.volver();
    }, 1200);
  }

  private fmtDate(iso: string): string {
    const datePart = iso.split('T')[0];
    if (!datePart) return iso;
    const [y, m, d] = datePart.split('-');
    return `${d}/${m}/${y}`;
  }
}
