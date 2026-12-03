import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SlicePipe } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, firstValueFrom } from 'rxjs';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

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
import { GestorDocumentalService } from '../../services/gestor-documental.service';
import { DocumentoService } from '../../services/documento.service';
import { extractData, corregirDesfaseCRUD } from '../../utils/api.util';
import { getDocumento } from '../../utils/auth.util';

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
    Metadatos?: string;
  };
  Archivo: { file: string };
}

export interface StagedFile {
  id: number;
  file: File;
  nombre: string;
  sizeMB: number;
  error?: string;
  obs: string;
  itemCodigoAbreviacion: string;
  itemData: ItemInformeTipoContratoData | null;
  uploading: boolean;
  soporteId?: number;
  docCrudId?: number;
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

import { truncateExecutorField } from '../../utils/domain.util';
export { truncateExecutorField };

/** Id de tipo_documento en documento_crud para soportes de cumplido (hardcodeado en el legacy). */
const TIPO_DOCUMENTO_SOPORTE_CUMPLIDO = 19;

function parseObservaciones(metadatos: string | undefined): string {
  if (!metadatos) return '';
  try {
    const parsed = JSON.parse(metadatos);
    return typeof parsed?.Observaciones === 'string' ? parsed.Observaciones : '';
  } catch {
    return '';
  }
}

@Component({
  selector: 'app-detalle-soporte',
  standalone: true,
  imports: [TranslateModule, EstadoChipComponent, SingleSelectDropdownComponent, ConfirmDialogComponent, SlicePipe],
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

  // ── i18n ──────────────────────────────────────────────────────────────────
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  // ── Services ───────────────────────────────────────────────────────────────
  private readonly confirmSvc = inject(ConfirmDialogService);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly midSvc = inject(CumplidosMidService);
  private readonly gestorDocSvc = inject(GestorDocumentalService);
  private readonly docSvc = inject(DocumentoService);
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
  /** Ítems completos (con Id numérico) para armar el body de soporte_pago_mensual. */
  readonly rawItems = signal<ItemInformeTipoContratoData[]>([]);
  /** Error de envío visible al usuario. */
  readonly envioError = signal<string | null>(null);

  // ── Observaciones por documento (docCrudId → texto guardado en Metadatos) ──
  /** Texto de obs guardado en documento_crud — fuente de verdad para mostrar solo lectura. */
  readonly obsGuardada = signal<Partial<Record<number, string>>>({});
  /** Texto que el usuario está editando (aún no guardado), keyed by docCrudId. */
  readonly obsEditLocal = signal<Partial<Record<number, string>>>({});
  /** Guardando obs en curso, keyed by docCrudId. */
  readonly obsSaving = signal<Partial<Record<number, boolean>>>({});
  /** Guardado con éxito (resetea al abrir nuevo campo), keyed by docCrudId. */
  readonly obsSaved = signal<Partial<Record<number, boolean>>>({});
  /** Error al guardar obs, keyed by docCrudId. */
  readonly obsErr = signal<Partial<Record<number, string>>>({});
  /** Borrado de documento existente en curso, keyed by docCrudId. */
  readonly deletingDoc = signal<Partial<Record<number, boolean>>>({});

  /** Auto-incrementing id for staged file identity across signal updates. */
  private nextFileId = 0;

  // ── Computed ───────────────────────────────────────────────────────────────
  readonly mesNombre = computed(() => {
    this.translateLang();
    const m = this.pago()?.Mes;
    if (!m) return '—';
    const key = 'MESES.' + m;
    const translated = this.translate.instant(key);
    return translated !== key ? translated : (MESES[m - 1] ?? String(m));
  });

  readonly esEditable = computed(() => {
    const c = this.estadoCodigo();
    return c === 'CD' || c === 'RS' || c === 'RO';
  });

  readonly selectedItemData = computed(() =>
    this.rawItems().find(
      (i) => i.ItemInformeId.CodigoAbreviacion === this.itemSeleccionado(),
    ) ?? null,
  );

  readonly esInforme = computed(() => this.itemSeleccionado() === INFORME_ITEM_CODIGO);

  /** CodigoAbreviacion → display label map for staged file rows. */
  readonly itemLabels = computed(() => {
    const map: Record<string, string> = {};
    for (const opt of this.itemsSelector()) {
      map[opt.value] = opt.label;
    }
    return map;
  });

  readonly dropZoneCls = computed(() =>
    this.dropZoneActive() ? this.dropZoneActiveCls : this.dropZoneDefaultCls,
  );

  readonly puedeEnviar = computed(() => {
    if (this.enviando()) return false;
    const hasUploaded = this.archivosStaged().some((f) => !!f.soporteId && !f.error);
    return this.documentos().length > 0 || hasUploaded;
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
    this.translate.onLangChange
      .pipe(takeUntilDestroyed())
      .subscribe((e) => this.translateLang.set(e.lang));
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

            const rawItemsData = extractData<ItemInformeTipoContratoData[]>(items);
            if (rawItemsData) {
              const activos = rawItemsData.filter((i) => i.Activo);
              this.rawItems.set(activos);
              this.itemsSelector.set(
                activos.map((i) => ({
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
        if (docs) {
          const obs: Partial<Record<number, string>> = {};
          for (const d of docs) {
            const o = parseObservaciones(d.Documento.Metadatos);
            if (o) obs[d.Documento.Id] = o;
          }
          this.obsGuardada.set(obs);
        }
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
    const currentItemCode = this.itemSeleccionado();
    const currentItemData = this.selectedItemData();
    const esMultiple = currentItemCode === 'OTRAS';

    let staged = [...this.archivosStaged()];

    // For single-file types: remove any existing staged file for the same item,
    // deleting its soporte from the backend if already uploaded.
    if (!esMultiple) {
      const toReplace = staged.filter((f) => f.itemCodigoAbreviacion === currentItemCode);
      for (const f of toReplace) {
        if (f.soporteId) {
          this.crudSvc.eliminarSoportePagoMensual(f.soporteId).subscribe();
        }
      }
      staged = staged.filter((f) => f.itemCodigoAbreviacion !== currentItemCode);
    }

    const filesToProcess = esMultiple ? files : files.slice(0, 1);
    const newValid: number[] = [];

    for (const file of filesToProcess) {
      const sizeMB = file.size / 1024 / 1024;
      const esPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      let error: string | undefined;
      if (!esPdf) {
        error = this.translate.instant('DETALLE.ERROR_SOLO_PDF');
      } else if (sizeMB > MAX_FILE_MB) {
        error = this.translate.instant('DETALLE.ERROR_SUPERA_MB', { max: MAX_FILE_MB, actual: sizeMB.toFixed(1) });
      }
      const sf: StagedFile = {
        id: ++this.nextFileId,
        file,
        nombre: file.name,
        sizeMB,
        error,
        obs: '',
        itemCodigoAbreviacion: currentItemCode,
        itemData: currentItemData,
        uploading: false,
        soporteId: undefined,
      };
      staged.push(sf);
      if (!error) newValid.push(sf.id);
    }
    this.archivosStaged.set(staged);

    // Trigger immediate upload for valid new files
    for (const id of newValid) {
      void this.uploadStagedFile(id);
    }
  }

  removeFile(target: StagedFile): void {
    this.archivosStaged.update((list) => list.filter((f) => f !== target));
    if (target.soporteId) {
      this.crudSvc.eliminarSoportePagoMensual(target.soporteId).subscribe({
        error: (err) => console.error('[detalle-soporte] No se pudo eliminar el soporte', err),
      });
    }
    // If still uploading, orphan cleanup is handled inside uploadStagedFile
  }

  setItem(val: string): void {
    this.itemSeleccionado.set(val);
    // Files are NOT cleared — each file keeps its own item association
  }

  setObsArchivo(staged: StagedFile, obs: string): void {
    this.archivosStaged.update((list) =>
      list.map((f) => (f.id === staged.id ? { ...f, obs } : f)),
    );
  }

  setObsEditLocal(docId: number, text: string): void {
    this.obsEditLocal.update((m) => ({ ...m, [docId]: text }));
    this.obsSaved.update((m) => ({ ...m, [docId]: false }));
    this.obsErr.update((m) => ({ ...m, [docId]: undefined }));
  }

  async guardarObs(docId: number): Promise<void> {
    const texto = this.obsEditLocal()[docId]?.trim() ?? '';
    if (!texto) return;
    this.obsSaving.update((m) => ({ ...m, [docId]: true }));
    this.obsErr.update((m) => ({ ...m, [docId]: undefined }));

    this.docSvc.getDocumento(docId).subscribe({
      next: (doc) => {
        let metadatos: Record<string, unknown> = {};
        try {
          if (typeof doc['Metadatos'] === 'string') {
            metadatos = JSON.parse(doc['Metadatos'] as string);
          } else if (doc['Metadatos'] && typeof doc['Metadatos'] === 'object') {
            metadatos = doc['Metadatos'] as Record<string, unknown>;
          }
        } catch {
          metadatos = {};
        }
        metadatos['Observaciones'] = texto;
        const updated = { ...doc, Metadatos: JSON.stringify(metadatos) };

        this.docSvc.updateDocumento(docId, updated).subscribe({
          next: () => {
            this.obsGuardada.update((m) => ({ ...m, [docId]: texto }));
            this.obsEditLocal.update((m) => ({ ...m, [docId]: '' }));
            this.obsSaving.update((m) => ({ ...m, [docId]: false }));
            this.obsSaved.update((m) => ({ ...m, [docId]: true }));
          },
          error: () => {
            this.obsSaving.update((m) => ({ ...m, [docId]: false }));
            this.obsErr.update((m) => ({ ...m, [docId]: this.translate.instant('DETALLE.ERROR_GUARDAR_OBS') }));
          },
        });
      },
      error: () => {
        this.obsSaving.update((m) => ({ ...m, [docId]: false }));
        this.obsErr.update((m) => ({ ...m, [docId]: 'Error al guardar la observación.' }));
      },
    });
  }

  async borrarDocumento(doc: DocumentoSoporte): Promise<void> {
    const result = await this.confirmSvc.confirm({
      title: this.translate.instant('DETALLE.CONFIRM_ELIM_TITULO'),
      message: this.translate.instant('DETALLE.CONFIRM_ELIM_MSG'),
      confirmLabel: this.translate.instant('DETALLE.CONFIRM_ELIM_OK'),
      cancelLabel: this.translate.instant('DETALLE.CONFIRM_CANCEL'),
    });
    if (!result.confirmed) return;

    const docId = doc.Documento.Id;
    this.deletingDoc.update((m) => ({ ...m, [docId]: true }));

    try {
      const soporteRes = await firstValueFrom(this.crudSvc.getSoporteByDocumento(docId));
      const soporteArr = extractData<{ Id: number }[]>(soporteRes);
      const soporteId = soporteArr?.[0]?.Id;
      if (!soporteId) throw new Error('Soporte no encontrado');

      await firstValueFrom(this.crudSvc.eliminarSoportePagoMensual(soporteId));

      this.documentos.update((list) => list.filter((d) => d.Documento.Id !== docId));
      this.obsGuardada.update((m) => {
        const copy = { ...m };
        delete copy[docId];
        return copy;
      });
    } catch (err) {
      console.error('[detalle-soporte] No se pudo eliminar el documento', docId, err);
      this.envioError.set(this.translate.instant('DETALLE.ERROR_ELIMINAR_DOC'));
    } finally {
      this.deletingDoc.update((m) => ({ ...m, [docId]: false }));
    }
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

  private fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const bytes = new Uint8Array(reader.result as ArrayBuffer);
        const chunks: string[] = [];
        const CHUNK = 8192;
        for (let i = 0; i < bytes.length; i += CHUNK) {
          chunks.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
        }
        resolve(btoa(chunks.join('')));
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
  }

  verArchivoLocal(staged: StagedFile): void {
    const reader = new FileReader();
    reader.onload = () => {
      const url = this.sanitizer.bypassSecurityTrustResourceUrl(reader.result as string);
      this.visorDocUrl.set(url);
      this.visorDocAbierto.set(true);
    };
    reader.readAsDataURL(staged.file);
  }

  private async uploadStagedFile(id: number): Promise<void> {
    const pago = this.pago();
    if (!pago) return;

    const getFile = () => this.archivosStaged().find((f) => f.id === id);

    // Mark as uploading
    this.archivosStaged.update((list) =>
      list.map((f) => (f.id === id ? { ...f, uploading: true } : f)),
    );

    try {
      const sf = getFile();
      if (!sf) return; // Removed before upload started

      const base64 = await this.fileToBase64(sf.file);

      // Re-read to pick up any obs typed during base64 conversion
      const current = getFile();
      if (!current) return; // Removed during base64

      const uploadBody = [
        {
          IdTipoDocumento: TIPO_DOCUMENTO_SOPORTE_CUMPLIDO,
          nombre: current.nombre,
          file: base64,
          metadatos: {
            NombreArchivo: current.nombre,
            Tipo: 'Archivo',
            Observaciones: current.obs,
          },
          descripcion: current.itemData?.ItemInformeId?.Nombre ?? current.nombre,
        },
      ];

      const uploadRes = await firstValueFrom(this.gestorDocSvc.uploadDocument(uploadBody));
      const docCrudId = (uploadRes as { res?: { Id?: number } })?.res?.Id;
      if (!docCrudId) throw new Error('Respuesta de upload sin Id');

      const soporteRes = await firstValueFrom(
        this.crudSvc.crearSoportePagoMensual({
          PagoMensualId: { Id: pago.Id },
          Documento: docCrudId,
          ItemInformeTipoContratoId: { Id: current.itemData?.Id ?? 0 },
          Aprobado: false,
          Activo: true,
        }),
      );
      const soporteId = (soporteRes as { Data?: { Id?: number } })?.Data?.Id;

      if (getFile()) {
        this.archivosStaged.update((list) =>
          list.map((f) => (f.id === id ? { ...f, uploading: false, soporteId, docCrudId } : f)),
        );
        // Seed obsGuardada so the template knows whether obs was already captured
        if (current.obs && docCrudId) {
          this.obsGuardada.update((obs) => ({ ...obs, [docCrudId]: current.obs }));
        }
      } else if (soporteId) {
        // File was removed while uploading — clean up orphaned soporte
        this.crudSvc.eliminarSoportePagoMensual(soporteId).subscribe();
      }
    } catch (err) {
      console.error('[detalle-soporte] Error al subir archivo automáticamente', err);
      if (getFile()) {
        this.archivosStaged.update((list) =>
          list.map((f) =>
            f.id === id
              ? { ...f, uploading: false, error: this.translate.instant('DETALLE.ERROR_NO_SUBIO') }
              : f,
          ),
        );
      }
    }
  }

  verInforme(): void {
    this.router.navigate(['/gestion-contratista/informe', this.pagoMensualId], {
      state: { informeItemId: this.selectedItemData()?.Id ?? null },
    });
  }

  async enviarARevision(): Promise<void> {
    if (!this.puedeEnviar()) return;
    const pago = this.pago();
    if (!pago) return;

    this.enviando.set(true);
    this.periodoCerrado.set(null);
    this.envioError.set(null);

    // 1. Validación de período + captura de datos del supervisor
    let cargaHabilitada = true;
    let periodoMsgExtra = '';
    let supervisorDoc = '';
    let supervisorCargo = '';
    try {
      const infoRes = await firstValueFrom(
        this.midSvc.getInfoOrdenador(pago.NumeroContrato, String(pago.VigenciaContrato)),
      );
      const info = extractData<{ DocumentoSupervisor: string; CargoSupervisor: string }>(infoRes);
      if (info?.DocumentoSupervisor) {
        supervisorDoc = info.DocumentoSupervisor;
        supervisorCargo = info.CargoSupervisor ?? '';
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
              periodoMsgExtra = ' ' + this.translate.instant('DETALLE.PERIODO_RANGO', {
                inicio: this.fmtDate(v.Periodo.Inicio),
                fin: this.fmtDateTime(v.Periodo.Fin),
              });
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
        this.translate.instant('DETALLE.PERIODO_CERRADO') + periodoMsgExtra,
      );
      this.enviando.set(false);
      return;
    }

    // 2. Guard: reject if any file is still uploading
    const stillUploading = this.archivosStaged().filter((f) => f.uploading);
    if (stillUploading.length > 0) {
      this.envioError.set(this.translate.instant('DETALLE.ERROR_ARCHIVOS_SUB'));
      this.enviando.set(false);
      return;
    }

    this.enviando.set(false);

    const result = await this.confirmSvc.confirm({
      title: this.translate.instant('DETALLE.CONFIRM_ENV_TITULO'),
      message: this.translate.instant('DETALLE.CONFIRM_ENV_MSG'),
      confirmLabel: this.translate.instant('DETALLE.CONFIRM_ENV_OK'),
      cancelLabel: this.translate.instant('DETALLE.CONFIRM_CANCEL'),
    });
    if (!result.confirmed) return;
    this.enviando.set(true);

    // 3. Transición de estado a PRS (archivos ya fueron subidos a medida que se cargaron)
    try {
      const estadoRes = await firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('PRS'));
      const estadoArr = extractData<EstadoPagoMensualData[]>(estadoRes);
      const prsId = estadoArr?.[0]?.Id;
      if (!prsId) throw new Error('No se encontró el estado PRS');

      await firstValueFrom(this.crudSvc.updatePagoMensualAuditoria(pago.Id, {
        Pago: {
          Id: pago.Id,
          EstadoPagoMensualId: { Id: prsId },
          DocumentoResponsableId: supervisorDoc,
          CargoResponsable: truncateExecutorField(supervisorCargo),
          FechaModificacion: new Date(),
          Mes: pago.Mes,
          Ano: pago.Ano,
          NumeroContrato: pago.NumeroContrato,
          DocumentoPersonaId: pago.DocumentoPersonaId,
          VigenciaContrato: pago.VigenciaContrato,
        },
        CargoEjecutor: truncateExecutorField('CONTRATISTA'),
        DocumentoEjecutor: getDocumento(),
      }));
    } catch (err) {
      console.error('[detalle-soporte] Error al cambiar estado a PRS', err);
      this.enviando.set(false);
      this.envioError.set(this.translate.instant('DETALLE.ERROR_ESTADO'));
      return;
    }

    this.enviando.set(false);
    this.volver();
  }

  private fmtDate(iso: string): string {
    const corrected = corregirDesfaseCRUD(iso) ?? iso;
    const datePart = corrected.split('T')[0];
    if (!datePart) return iso;
    const [y, m, d] = datePart.split('-');
    return `${d}/${m}/${y}`;
  }

  private fmtDateTime(iso: string): string {
    const corrected = corregirDesfaseCRUD(iso) ?? iso;
    const datePart = corrected.split('T')[0];
    if (!datePart) return iso;
    const [y, m, d] = datePart.split('-');
    const timePart = corrected.split('T')[1]?.substring(0, 5);
    return timePart ? `${d}/${m}/${y} ${timePart}` : `${d}/${m}/${y}`;
  }
}
