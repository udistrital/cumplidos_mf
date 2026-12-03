import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { MAIN_WIDE } from '../../shared/layout';
import { SearchInputComponent } from '../../shared/search-input.component';
import { EmptyStateComponent } from '../../shared/empty-state.component';
import {
  DataTableComponent,
  TableCardDirective,
  TableColumn,
  TableRowDirective,
} from '../../shared/data-table.component';
import { CumplidosMidService } from '../../services/cumplidos-mid.service';
import { extractData } from '../../utils/api.util';
import { getDocumento } from '../../utils/auth.util';

// ── Domain interface ──────────────────────────────────────────────────────────

interface ContratoDisponibilidadRp {
  NumeroContratoSuscrito: string;
  Vigencia: string;
  NumeroCdp: string;
  VigenciaCdp: string;
  NumeroRp: string;
  VigenciaRp: string;
  NombreDependencia: string;
  NumDocumentoSupervisor: string;
  FechaInicio: string;
  FechaFin: string;
}

type SortCol = 'numero' | 'vigencia' | 'dependencia';

@Component({
  selector: 'app-contratos',
  standalone: true,
  imports: [
    TranslateModule,
    SearchInputComponent,
    EmptyStateComponent,
    DataTableComponent,
    TableRowDirective,
    TableCardDirective,
  ],
  templateUrl: './contratos.component.html',
})
export class ContratosComponent implements OnInit {
  // ── Layout ────────────────────────────────────────────────────────────────
  readonly mainCls = MAIN_WIDE;

  // ── Literal class strings — TW scanner must see these at build time ────────
  readonly primaryBtnCls =
    'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#731514] bg-white px-3 py-1.5 text-xs font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly primaryBtnFullCls =
    'w-full inline-flex justify-center items-center gap-1.5 rounded-md border border-[#731514] bg-white px-4 py-2.5 text-sm font-semibold text-[#731514] transition-colors duration-150 hover:bg-[#731514]/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#731514]';
  readonly rowNormalCls = 'transition-colors duration-100 hover:bg-[#731514]/5';

  // ── i18n ──────────────────────────────────────────────────────────────────
  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  constructor(private readonly router: Router) {
    this.translate.onLangChange
      .pipe(takeUntilDestroyed())
      .subscribe((e) => this.translateLang.set(e.lang));
  }

  // ── Services ───────────────────────────────────────────────────────────────
  private readonly midSvc = inject(CumplidosMidService);

  // ── State ──────────────────────────────────────────────────────────────────
  readonly cargando = signal(true);
  readonly errorCarga = signal(false);
  readonly contratos = signal<ContratoDisponibilidadRp[]>([]);
  readonly busqueda = signal('');
  readonly sortColumn = signal<SortCol | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly colFilterValues = signal<Record<string, string[]>>({});

  // ── Column definitions — computed so filter options reference loaded data ──
  readonly tableColumns = computed((): TableColumn[] => {
    this.translateLang();
    return [
      {
        key: 'numero',
        header: this.translate.instant('CONTRATOS.COL_CONTRATO'),
        sortable: true,
        thClass: 'w-36 py-3 pl-5 pr-3 text-center',
        skHdr: 'h-2.5 w-28 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-24 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'vigencia',
        header: this.translate.instant('CONTRATOS.COL_VIGENCIA'),
        sortable: true,
        filterable: true,
        filterKey: 'Vigencia',
        filterSort: 'numeric-desc',
        thClass: 'w-20 px-3 py-3 text-center',
        skHdr: 'h-2.5 w-14 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 w-12 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'rp',
        header: this.translate.instant('CONTRATOS.COL_RP'),
        sortable: false,
        thClass:
          'hidden w-24 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'cdp',
        header: this.translate.instant('CONTRATOS.COL_CDP'),
        sortable: false,
        thClass:
          'hidden w-24 px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500 lg:table-cell',
        skHdr: 'hidden h-2.5 w-14 animate-pulse rounded bg-gray-200 lg:block',
        skCell: 'hidden h-4 w-14 animate-pulse rounded bg-gray-100 lg:block',
      },
      {
        key: 'dependencia',
        header: this.translate.instant('CONTRATOS.COL_DEPENDENCIA'),
        sortable: true,
        thClass: 'w-56 px-3 py-3 text-center',
        skHdr: 'h-2.5 flex-1 animate-pulse rounded bg-gray-200',
        skCell: 'h-4 flex-1 animate-pulse rounded bg-gray-100',
      },
      {
        key: 'accion',
        header: this.translate.instant('CONTRATOS.COL_ACCION'),
        sortable: false,
        thClass:
          'w-44 py-3 px-3 text-center text-xs font-semibold uppercase tracking-wider text-gray-500',
        skHdr: 'h-2.5 w-28 animate-pulse rounded bg-gray-200',
        skCell: 'h-8 w-36 animate-pulse rounded-md bg-gray-100',
      },
    ];
  });

  readonly contratosFiltrados = computed(() => {
    const q = this.busqueda().toLowerCase().trim();
    let list = this.contratos();
    if (q) {
      list = list.filter(
        (c) =>
          c.NumeroContratoSuscrito.toLowerCase().includes(q) ||
          c.NombreDependencia.toLowerCase().includes(q),
      );
    }
    const filters = this.colFilterValues();
    if (filters['vigencia']?.length) {
      list = list.filter((c) => filters['vigencia'].includes(c.Vigencia));
    }
    const col = this.sortColumn();
    const dir = this.sortDirection() === 'asc' ? 1 : -1;
    if (col === 'numero') {
      list = [...list].sort(
        (a, b) => a.NumeroContratoSuscrito.localeCompare(b.NumeroContratoSuscrito) * dir,
      );
    } else if (col === 'vigencia') {
      list = [...list].sort((a, b) => a.Vigencia.localeCompare(b.Vigencia) * dir);
    } else if (col === 'dependencia') {
      list = [...list].sort(
        (a, b) => a.NombreDependencia.localeCompare(b.NombreDependencia) * dir,
      );
    }
    return list;
  });

  readonly footerText = computed(() => {
    this.translateLang();
    const n = this.contratosFiltrados().length;
    const key = n === 1 ? 'CONTRATOS.FOOTER_UNO' : 'CONTRATOS.FOOTER_VARIOS';
    let txt = this.translate.instant(key, { count: n });
    if (this.busqueda().trim()) {
      txt += ' ' + this.translate.instant('CONTRATOS.FOOTER_FILTRANDO', { total: this.contratos().length });
    }
    return txt;
  });

  readonly mobileFooterText = computed(() => {
    this.translateLang();
    const n = this.contratosFiltrados().length;
    const key = n === 1 ? 'CONTRATOS.FOOTER_UNO' : 'CONTRATOS.FOOTER_VARIOS';
    return this.translate.instant(key, { count: n });
  });

  readonly contratoRowClass = (_row: ContratoDisponibilidadRp): string => this.rowNormalCls;

  ngOnInit(): void {
    const doc = getDocumento();
    if (!doc) {
      this.cargando.set(false);
      return;
    }
    this.midSvc.getContratosContratista(doc).subscribe({
      next: (res) => {
        const data = extractData<ContratoDisponibilidadRp[]>(res);
        this.contratos.set(data ?? []);
        this.cargando.set(false);
      },
      error: () => {
        this.errorCarga.set(true);
        this.cargando.set(false);
      },
    });
  }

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

  solicitarCumplido(contrato: ContratoDisponibilidadRp): void {
    this.router.navigate(
      ['/gestion-contratista/contratos', contrato.NumeroContratoSuscrito, 'solicitudes'],
      {
        queryParams: {
          vigencia: contrato.Vigencia,
          dependencia: contrato.NombreDependencia,
          cdp: contrato.NumeroCdp,
          vigenciaCdp: contrato.VigenciaCdp,
        },
      },
    );
  }
}
