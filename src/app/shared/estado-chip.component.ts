import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { ESTADO_CONFIG } from './estado.constants';

@Component({
  selector: 'app-estado-chip',
  standalone: true,
  host: { class: 'contents' },
  template: ` <span [class]="cls()" [attr.aria-label]="'Estado: ' + lbl()">{{ lbl() }}</span> `,
})
export class EstadoChipComponent {
  readonly estado = input.required<string>();
  /**
   * Si true, el chip ajusta su ancho al texto (sin min-w fijo).
   * Usar en tarjetas y vistas de detalle donde todos los chips
   * no necesitan alinearse en una columna.
   * En tablas dejar en false (por defecto) para alineación uniforme.
   */
  readonly compact = input<boolean>(false);

  private readonly translate = inject(TranslateService);
  private readonly translateLang = signal(this.translate.currentLang ?? 'es');

  constructor() {
    this.translate.onLangChange
      .pipe(takeUntilDestroyed())
      .subscribe((e) => this.translateLang.set(e.lang));
  }

  protected readonly lbl = computed(() => {
    this.translateLang();
    const key = 'ESTADOS.' + this.estado();
    const translated = this.translate.instant(key);
    return translated !== key ? translated : (ESTADO_CONFIG[this.estado()]?.label ?? this.estado());
  });

  protected readonly cls = computed(() => {
    const color = ESTADO_CONFIG[this.estado()]?.chipClass ?? 'bg-gray-300 text-gray-800';
    const width = this.compact() ? '' : 'min-w-[7.5rem] justify-center ';
    return `${color} ${width}inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold`;
  });
}
