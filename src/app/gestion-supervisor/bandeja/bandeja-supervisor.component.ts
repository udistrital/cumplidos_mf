import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { EstadoChipComponent } from '../../shared/estado-chip.component';
import { SearchInputComponent } from '../../shared/search-input.component';
import { EmptyStateComponent } from '../../shared/empty-state.component';
import {
  SoportesPanelComponent,
  PanelCumplidoData,
} from '../../shared/soportes-panel.component';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { ConfirmDialogService } from '../../shared/confirm-dialog.service';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { CumplidosCrudService } from '../../services/cumplidos-crud.service';
import { getDocumento } from '../../utils/auth.util';
import { extractData } from '../../utils/api.util';
import { MAIN_WIDE } from '../../shared/layout';
import { SORT_PRIORITY } from '../../shared/estado.constants';

// ── Constants ─────────────────────────────────────────────────────────────────

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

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
  mesNombre: string;
  ano: number;
  estado: string;
  dependencia: string;
  rubro: string;
  cargoResponsable: string;
  documentoPersonaId: string;
}

type SortCol = 'dependencia' | 'rubro' | 'contrato' | 'vigencia' | 'mes' | 'estado';

// ── Component ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-bandeja-supervisor',
  standalone: true,
  imports: [
    EstadoChipComponent,
    SearchInputComponent,
    EmptyStateComponent,
    SoportesPanelComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './bandeja-supervisor.component.html',
})
export class BandejaSupervisorComponent implements OnInit {
  readonly mainCls = MAIN_WIDE;

  private readonly midSvc = inject(CumplidosMidService);
  private readonly crudSvc = inject(CumplidosCrudService);
  private readonly confirmSvc = inject(ConfirmDialogService);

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

  // ── Computed ────────────────────────────────────────────────────────────────
  readonly cumplidosFiltrados = computed(() => {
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

    return list;
  });

  readonly footerText = computed(() => {
    const n = this.cumplidosFiltrados().length;
    const sfx = this.busqueda() ? ' encontrado(s)' : '';
    return `${n} cumplido${n !== 1 ? 's' : ''}${sfx}`;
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
    const item = this.selectedItem();
    if (!item) return null;
    return {
      pagoMensualId: item.pagoMensualId,
      nombreContratista: item.nombreContratista,
      documento: item.documento,
      numeroContrato: item.numeroContrato,
      vigencia: String(item.vigencia),
      mes: item.mesNombre,
      ano: item.ano,
      estado: item.estado,
    };
  });

  // ── Literal class strings — TW scanner must see these ──────────────────────
  readonly checkboxCls =
    'h-4 w-4 cursor-pointer rounded border-gray-300 accent-[#731514]';

  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-1.5 min-w-[7rem] rounded-md border border-[#731514] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly ghostBtnCls =
    'inline-flex items-center justify-center gap-1.5 min-w-[7rem] rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition-colors duration-150 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly aprobarSelBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md bg-[#731514] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[#5e1212] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';

  readonly thSortBtnCls =
    'inline-flex items-center gap-1 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#731514] rounded';

  readonly rubroInversionCls =
    'inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700';

  readonly rubroFuncionamientoCls =
    'inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600';

  // ── Lifecycle ───────────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.cargarSolicitudes();
  }

  // ── Data loading ────────────────────────────────────────────────────────────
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
      mesNombre: MESES[mes - 1] ?? String(mes),
      ano: Number(pago.Ano) || 0,
      estado: pago.EstadoPagoMensualId?.CodigoAbreviacion ?? '',
      dependencia: r.NombreDependencia ?? '',
      rubro: r.Rubro ?? '',
      cargoResponsable: pago.CargoResponsable ?? '',
      documentoPersonaId: pago.DocumentoPersonaId ?? '',
    };
  };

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

  // ── Sorting ─────────────────────────────────────────────────────────────────
  sortBy(col: SortCol): void {
    if (this.sortColumn() === col) {
      this.sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortColumn.set(col);
      this.sortDirection.set('asc');
    }
  }

  sortIcon(col: SortCol): string {
    if (this.sortColumn() !== col) return '↕';
    return this.sortDirection() === 'asc' ? '↑' : '↓';
  }

  // ── Panel ───────────────────────────────────────────────────────────────────
  abrirPanel(item: CumplidoBandejaItem): void {
    this.selectedItem.set(item);
  }

  cerrarPanel(): void {
    this.selectedItem.set(null);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────
  accionBtnClass(estado: string): string {
    return estado === 'PRS' ? this.primaryBtnCls : this.ghostBtnCls;
  }

  accionBtnLabel(estado: string): string {
    return estado === 'PRS' ? 'Revisar' : 'Ver detalle';
  }

  rubroBadgeClass(rubro: string): string {
    return rubro === 'Inversión' ? this.rubroInversionCls : this.rubroFuncionamientoCls;
  }

  // ── Approve (single) ────────────────────────────────────────────────────────
  async handleAprobar(pagoMensualId: number): Promise<void> {
    const item = this.cumplidos().find((c) => c.pagoMensualId === pagoMensualId);
    if (!item) return;

    const confirmed = await this.confirmSvc.confirm({
      title: 'Aprobar cumplido',
      message:
        '¿Confirma que los soportes cumplen con los requisitos? El estado cambiará a Aprobado por supervisor.',
      confirmLabel: 'Aprobar',
      cancelLabel: 'Cancelar',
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
        title: 'Error al aprobar',
        message: result.error ?? 'No se pudo aprobar el cumplido. Intente nuevamente.',
        variant: 'info',
        cancelLabel: 'Cerrar',
      });
    }
  }

  // ── Reject ──────────────────────────────────────────────────────────────────
  // Rechazo NO depende de informacion_ordenador — el supervisor puede rechazar
  // aunque ese endpoint falle.
  async handleRechazar(pagoMensualId: number): Promise<void> {
    const item = this.cumplidos().find((c) => c.pagoMensualId === pagoMensualId);
    if (!item) return;

    const confirmed = await this.confirmSvc.confirm({
      title: 'Rechazar cumplido',
      message:
        '¿Confirma el rechazo de los soportes? El contratista deberá corregirlos y reenviarlos.',
      confirmLabel: 'Rechazar',
      cancelLabel: 'Cancelar',
      variant: 'danger',
    });
    if (!confirmed.confirmed) return;

    // Estado RS es obligatorio
    let estadoRsId: number;
    try {
      const estadoRes = await firstValueFrom(this.crudSvc.getEstadoPagoMensualByCode('RS'));
      const estados = extractData<EstadoPagoMensualData[]>(estadoRes);
      if (!estados?.[0]?.Id) throw new Error('Estado RS no encontrado');
      estadoRsId = estados[0].Id;
    } catch {
      await this.confirmSvc.confirm({
        title: 'Error',
        message: 'No se pudo obtener el estado de rechazo. Intente nuevamente.',
        variant: 'info',
        cancelLabel: 'Cerrar',
      });
      return;
    }

    // informacion_ordenador: intento no bloqueante — fallo usa cargoResponsable como fallback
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
        title: 'Error al rechazar',
        message: 'No se pudo rechazar el cumplido. Intente nuevamente.',
        variant: 'info',
        cancelLabel: 'Cerrar',
      });
    }
  }

  // ── Bulk approve ────────────────────────────────────────────────────────────
  async handleAprobarSeleccionados(): Promise<void> {
    const ids = [...this.selectedIds()];
    if (ids.length === 0) return;

    const confirmed = await this.confirmSvc.confirm({
      title: 'Aprobar seleccionados',
      message: `¿Confirma la aprobación de ${ids.length} cumplido${ids.length !== 1 ? 's' : ''}? El estado cambiará a Aprobado por supervisor.`,
      confirmLabel: 'Aprobar',
      cancelLabel: 'Cancelar',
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
        title: 'Resultado de la aprobación masiva',
        message:
          `${succeededIds.length} de ${ids.length} aprobados correctamente. ` +
          `No se pudieron aprobar: ${failed.join(', ')}.`,
        variant: 'info',
        cancelLabel: 'Cerrar',
      });
    }
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  // Ejecuta la aprobación de un item (sin diálogo de confirmación).
  // DocumentoEjecutor = getDocumento() SIEMPRE — campo de auditoría.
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
        return { success: false, error: 'No se pudo obtener el estado AS' };
      }

      const info = extractData<InformacionOrdenador>(infoRes);
      if (!info) {
        return { success: false, error: 'No se pudo obtener información del ordenador' };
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
      return { success: false, error: 'Error al procesar la aprobación' };
    }
  }
}
