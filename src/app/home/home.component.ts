import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { TabBarComponent, TabItem } from '../shared/tab-bar.component';
import { getRolesUsuario } from '../utils/auth.util';

type IconoClave = 'contratos' | 'bandeja' | 'historico' | 'fechas' | 'reversion' | 'aprobados';
type TipoSeccion = 'accion' | 'consulta' | 'config';

interface TarjetaRuta {
  titulo: string;
  descripcion: string;
  ruta: string;
  icono: IconoClave;
}

interface SeccionRol {
  titulo: string;
  tipo: TipoSeccion;
  tarjetas: TarjetaRuta[];
}

// ── Mapa de rol de negocio → id de tab ───────────────────────────────────────

const ROLE_TAB: Record<string, string> = {
  CONTRATISTA: 'CONTRATISTA',
  SUPERVISOR: 'SUPERVISOR',
  ORDENADOR_DEL_GASTO: 'ORDENADOR',
  CONTROL_INTERNO: 'CONTROL_INTERNO',
};

const ALL_TABS: TabItem[] = [
  { id: 'CONTRATISTA',    label: 'HOME.TAB_CONTRATISTA' },
  { id: 'SUPERVISOR',     label: 'HOME.TAB_SUPERVISOR' },
  { id: 'ORDENADOR',      label: 'HOME.TAB_ORDENADOR' },
  { id: 'CONTROL_INTERNO',label: 'HOME.TAB_CONTROL_INTERNO' },
];

// ── Tarjetas reutilizadas ─────────────────────────────────────────────────────

const REVISION_CUMPLIDOS: TarjetaRuta = {
  titulo: 'HOME.CARD_REVISION_TITULO',
  descripcion: 'HOME.CARD_REVISION_DESC',
  ruta: '/gestion-supervisor/bandeja',
  icono: 'bandeja',
};

const HISTORICO: TarjetaRuta = {
  titulo: 'HOME.CARD_HISTORICO_TITULO',
  descripcion: 'HOME.CARD_HISTORICO_DESC',
  ruta: '/historico',
  icono: 'historico',
};

const CUMPLIDOS_APROBADOS: TarjetaRuta = {
  titulo: 'HOME.CARD_CUMPLIDOS_APROBADOS_TITULO',
  descripcion: 'HOME.CARD_CUMPLIDOS_APROBADOS_DESC',
  ruta: '/cumplidos-aprobados',
  icono: 'aprobados',
};

const PARAMETRIZACION: TarjetaRuta = {
  titulo: 'HOME.CARD_PARAMETRIZACION_TITULO',
  descripcion: 'HOME.CARD_PARAMETRIZACION_DESC',
  ruta: '/parametrizacion-fechas',
  icono: 'fechas',
};

// ── Secciones por tab ─────────────────────────────────────────────────────────

const SECCIONES_POR_TAB: Record<string, SeccionRol[]> = {
  CONTRATISTA: [
    {
      titulo: '',
      tipo: 'accion',
      tarjetas: [
        {
          titulo: 'HOME.CARD_CONTRATOS_TITULO',
          descripcion: 'HOME.CARD_CONTRATOS_DESC',
          ruta: '/gestion-contratista/contratos',
          icono: 'contratos',
        },
      ],
    },
  ],
  SUPERVISOR: [
    { titulo: 'HOME.SEC_BANDEJAS', tipo: 'accion', tarjetas: [REVISION_CUMPLIDOS] },
    { titulo: 'HOME.SEC_CONSULTA', tipo: 'consulta', tarjetas: [HISTORICO] },
    { titulo: 'HOME.SEC_CONFIG',   tipo: 'config',   tarjetas: [PARAMETRIZACION] },
  ],
  ORDENADOR: [
    {
      titulo: 'HOME.SEC_BANDEJAS',
      tipo: 'accion',
      tarjetas: [
        {
          titulo: 'HOME.CARD_BANDEJA_ORD_TITULO',
          descripcion: 'HOME.CARD_BANDEJA_ORD_DESC',
          ruta: '/gestion-ordenador/bandeja',
          icono: 'bandeja',
        },
        {
          titulo: 'HOME.CARD_REVERSION_TITULO',
          descripcion: 'HOME.CARD_REVERSION_DESC',
          ruta: '/gestion-ordenador/reversion',
          icono: 'reversion',
        },
      ],
    },
    { titulo: 'HOME.SEC_CONSULTA', tipo: 'consulta', tarjetas: [CUMPLIDOS_APROBADOS] },
  ],
  CONTROL_INTERNO: [
    { titulo: 'HOME.SEC_CONSULTA', tipo: 'consulta', tarjetas: [CUMPLIDOS_APROBADOS] },
  ],
};

// ── Component ─────────────────────────────────────────────────────────────────

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, TabBarComponent, TranslateModule],
  templateUrl: './home.component.html',
})

export class HomeComponent {

  private readonly translate     = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  // ── Roles reactivos ────────────────────────────────────────────────────────
  // El Core escribe localStorage.user después de completar el flujo de auth.
  // Leer una sola vez en el constructor produce "sin secciones" en la primera
  // carga. Se resuelve con un signal writable y polling de 150 ms.

  readonly userRoles = signal<string[]>(getRolesUsuario());
  /** true cuando ya sabemos si hay roles o no (sesión lista). */
  readonly sesionLista = signal(getRolesUsuario().length > 0);

  /** Tabs visibles para este usuario, con labels traducidos al idioma activo. */
  readonly rolTabs = computed(() => {
    this.translateLang();
    return ALL_TABS
      .filter((tab) => this.userRoles().some((r) => ROLE_TAB[r] === tab.id))
      .map(tab => ({ ...tab, label: this.translate.instant(tab.label) }));
  });

  /** Tab activo; se inicializa en el constructor cuando los tabs están disponibles. */
  readonly rolActivo = signal<string>('');

  readonly secciones = computed(() => SECCIONES_POR_TAB[this.rolActivo()] ?? []);

  constructor() {
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe((e) => this.translateLang.set(e.lang));

    const initTabs = this.rolTabs();
    if (initTabs.length > 0) {
      this.rolActivo.set(initTabs[0].id);
    } else {
      // Roles aún no disponibles: sondear localStorage hasta que el Core los escriba
      const intervalId = setInterval(() => {
        const roles = getRolesUsuario();
        if (roles.length > 0) {
          this.userRoles.set(roles);
          const firstTab = ALL_TABS.find((tab) => roles.some((r) => ROLE_TAB[r] === tab.id));
          if (firstTab) this.rolActivo.set(firstTab.id);
          this.sesionLista.set(true);
          clearInterval(intervalId);
        }
      }, 150);
      // Timeout de seguridad: 5 s → muestra "sin secciones" si de verdad no hay roles
      const timeoutId = setTimeout(() => {
        clearInterval(intervalId);
        this.sesionLista.set(true);
      }, 5000);
      inject(DestroyRef).onDestroy(() => {
        clearInterval(intervalId);
        clearTimeout(timeoutId);
      });
    }
  }

  // ── Literal class strings ───────────────────────────────────────────────────

  readonly gridCardCls =
    'group flex flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all hover:border-gray-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#731514]/30 focus-visible:ring-offset-2';

  readonly iconoClsG: Record<TipoSeccion, string> = {
    accion:
      'mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#731514] text-white transition-colors group-hover:bg-[#5e1212]',
    consulta:
      'mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-gray-900 bg-white text-gray-900 transition-colors group-hover:bg-gray-900/5',
    config:
      'mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-gray-900 bg-white text-gray-900 transition-colors group-hover:bg-gray-900/5',
  };

  // Paths SVG Heroicons outline 24.
  readonly iconPaths: Record<IconoClave, string> = {
    contratos:
      'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
    bandeja:
      'M2.25 13.5h3.86a2.251 2.251 0 0 1 2.012 1.244l.256.512a2.25 2.25 0 0 0 2.013 1.244h3.218a2.25 2.25 0 0 0 2.013-1.244l.256-.512a2.251 2.251 0 0 1 2.012-1.244h3.859m-19.5.338V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18v-4.162c0-.224-.034-.447-.1-.661L19.24 5.338a2.25 2.25 0 0 0-2.15-1.588H6.911a2.25 2.25 0 0 0-2.15 1.588L2.35 13.177a2.25 2.25 0 0 0-.1.661Z',
    historico: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    fechas:
      'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5m-9-6h.008v.008H12v-.008ZM12 15h.008v.008H12V15Zm0 2.25h.008v.008H12v-.008ZM9.75 15h.008v.008H9.75V15Zm0 2.25h.008v.008H9.75v-.008ZM7.5 15h.008v.008H7.5V15Zm0 2.25h.008v.008H7.5v-.008Zm6.75-4.5h.008v.008h-.008v-.008Zm0 2.25h.008v.008h-.008V15Zm0 2.25h.008v.008h-.008v-.008Zm2.25-4.5h.008v.008H16.5v-.008Zm0 2.25h.008v.008H16.5V15Z',
    reversion: 'M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3',
    aprobados: 'M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  };
}
