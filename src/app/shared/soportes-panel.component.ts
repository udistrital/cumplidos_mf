import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { EstadoChipComponent } from './estado-chip.component';
import { CumplidosMidService } from '../services/cumplidos-mid.service';
import { DocumentoService } from '../services/documento.service';
import { ConfirmDialogService } from './confirm-dialog.service';
import { extractData } from '../utils/api.util';

export interface SoporteDocRevisable {
  id: number;
  nombre: string;
  descripcion: string;
  enlace: string;
  archivoFile: string; // base64 PDF; vacío si aún no se subió
}

export interface PanelCumplidoData {
  pagoMensualId: number;
  nombreContratista?: string;  // solo disponible en respuestas de bandeja
  documento: string;
  numeroContrato: string;
  vigencia: string;
  mes: string;    // "Julio"
  ano: number;
  estado: string; // CodigoAbreviacion
  /** undefined = campo no aplica; null = cargando; string = valor o 'No disponible' */
  dependencia?: string | null;
}

interface DocumentoSoporteRaw {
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
  selector: 'app-soportes-panel',
  standalone: true,
  imports: [EstadoChipComponent, TranslateModule],
  templateUrl: './soportes-panel.component.html',
})
export class SoportesPanelComponent {
  readonly item = input<PanelCumplidoData | null>(null);
  readonly actionableEstados = input<string[]>(['PRS']);
  readonly panelReadonly = input<boolean>(false);
  readonly showObservaciones = input<boolean>(true);

  readonly cerrar = output<void>();
  readonly aprobar = output<number>();
  readonly rechazar = output<number>();

  readonly abierto = computed(() => this.item() !== null);
  readonly esAccionable = computed(() => {
    const est = this.item()?.estado;
    return est !== undefined && this.actionableEstados().includes(est);
  });

  readonly soportes = signal<SoporteDocRevisable[]>([]);
  readonly soportesCargando = signal(false);
  readonly soportesError = signal(false);

  // Observaciones locales por soporte id
  readonly observaciones = signal<Partial<Record<number, string>>>({});
  // Estado de envío por soporte id
  readonly enviandoObs = signal<Partial<Record<number, boolean>>>({});
  readonly obsEnviada = signal<Partial<Record<number, boolean>>>({});
  readonly obsError = signal<Partial<Record<number, string>>>({});

  readonly visorDocAbierto = signal(false);
  readonly visorDocUrl = signal<SafeResourceUrl>('');

  readonly panelTransformCls = computed(() =>
    this.abierto() ? 'translate-x-0' : 'translate-x-full',
  );

  private readonly midSvc = inject(CumplidosMidService);
  private readonly docSvc = inject(DocumentoService);
  private readonly confirmSvc = inject(ConfirmDialogService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly translate = inject(TranslateService);

  // Literal class strings — TW scanner must see these
  readonly closeBtnCls =
    'shrink-0 rounded p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#731514]';
  readonly verDocBtnCls =
    'shrink-0 rounded text-xs font-medium text-[#731514] hover:text-[#5e1212] hover:underline underline-offset-2 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#731514] disabled:text-gray-300 disabled:cursor-not-allowed disabled:no-underline';
  readonly textareaCls =
    'block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm resize-none transition-colors duration-150 focus:border-[#731514] focus:outline-none focus:ring-2 focus:ring-[#731514]/30';
  readonly enviarObsBtnCls =
    'rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors duration-150 hover:bg-gray-50 hover:border-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#731514] disabled:opacity-40 disabled:cursor-not-allowed';
  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md bg-[#731514] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly dangerOutlineBtnCls =
    'inline-flex items-center justify-center gap-2 rounded-md border border-[#930E10] bg-white px-4 py-2.5 text-sm font-semibold text-[#930E10] transition-colors duration-150 hover:bg-[#930E10]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#930E10]';
  readonly visorCerrarBtnCls =
    'inline-flex items-center justify-center rounded-md border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-600 transition-colors duration-150 hover:bg-gray-50 hover:border-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  constructor() {
    effect(() => {
      const data = this.item();
      if (!data) {
        this.cerrarVisorDoc();
        return;
      }
      this.cargarSoportes(data.pagoMensualId);
    });
  }

  private cargarSoportes(pagoMensualId: number): void {
    this.soportes.set([]);
    this.observaciones.set({});
    this.enviandoObs.set({});
    this.obsEnviada.set({});
    this.obsError.set({});
    this.soportesCargando.set(true);
    this.soportesError.set(false);

    this.midSvc.getDocumentosPagoMensual(pagoMensualId).subscribe({
      next: (res) => {
        const docs = extractData<DocumentoSoporteRaw[]>(res) ?? [];
        this.soportes.set(
          docs.map((d) => ({
            id: d.Documento.Id,
            nombre: d.Documento.Nombre,
            descripcion: d.Documento.Descripcion,
            enlace: d.Documento.Enlace,
            archivoFile: d.Archivo?.file ?? '',
          })),
        );
        // Pre-poblar observaciones guardadas desde Metadatos del MID
        const obsInicial: Partial<Record<number, string>> = {};
        docs.forEach((d) => {
          const obs = parseObservaciones(d.Documento.Metadatos);
          if (obs) obsInicial[d.Documento.Id] = obs;
        });
        this.observaciones.set(obsInicial);
        this.soportesCargando.set(false);
      },
      error: () => {
        this.soportesCargando.set(false);
        this.soportesError.set(true);
      },
    });
  }

  onObservacionInput(soporteId: number, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.observaciones.update((obs) => ({ ...obs, [soporteId]: value }));
    // Reset per-soporte sent/error state when user types again
    this.obsEnviada.update((s) => ({ ...s, [soporteId]: false }));
    this.obsError.update((s) => ({ ...s, [soporteId]: undefined }));
  }

  async enviarObservacion(soporteId: number): Promise<void> {
    const texto = this.observaciones()[soporteId] ?? '';
    const result = await this.confirmSvc.confirm({
      title: this.translate.instant('SOPORTES_PANEL.CONFIRM_TITLE'),
      message: this.translate.instant('SOPORTES_PANEL.CONFIRM_MSG'),
      confirmLabel: this.translate.instant('SOPORTES_PANEL.CONFIRM_OK'),
      cancelLabel: this.translate.instant('SOPORTES_PANEL.CONFIRM_CANCEL'),
    });
    if (!result.confirmed) return;

    this.enviandoObs.update((s) => ({ ...s, [soporteId]: true }));
    this.obsError.update((s) => ({ ...s, [soporteId]: undefined }));

    this.docSvc.getDocumento(soporteId).subscribe({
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

        this.docSvc.updateDocumento(soporteId, updated).subscribe({
          next: () => {
            this.enviandoObs.update((s) => ({ ...s, [soporteId]: false }));
            this.obsEnviada.update((s) => ({ ...s, [soporteId]: true }));
          },
          error: () => {
            this.enviandoObs.update((s) => ({ ...s, [soporteId]: false }));
            this.obsError.update((s) => ({
              ...s,
              [soporteId]: this.translate.instant('SOPORTES_PANEL.ERROR_GUARDAR_OBS'),
            }));
          },
        });
      },
      error: () => {
        this.enviandoObs.update((s) => ({ ...s, [soporteId]: false }));
        this.obsError.update((s) => ({
          ...s,
          [soporteId]: this.translate.instant('SOPORTES_PANEL.ERROR_OBTENER_DOC'),
        }));
      },
    });
  }

  verDocumento(soporte: SoporteDocRevisable): void {
    if (!soporte.archivoFile) return;
    const url = `data:application/pdf;base64,${soporte.archivoFile}`;
    this.visorDocUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
    this.visorDocAbierto.set(true);
  }

  cerrarVisorDoc(): void {
    this.visorDocAbierto.set(false);
    this.visorDocUrl.set('');
  }

  onCerrar(): void {
    this.cerrar.emit();
  }

  onAprobar(): void {
    const id = this.item()?.pagoMensualId;
    if (id !== undefined) this.aprobar.emit(id);
  }

  onRechazar(): void {
    const id = this.item()?.pagoMensualId;
    if (id !== undefined) this.rechazar.emit(id);
  }
}
