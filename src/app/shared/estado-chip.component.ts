import { Component, computed, input } from '@angular/core';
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

  protected readonly lbl = computed(() => ESTADO_CONFIG[this.estado()]?.label ?? this.estado());

  protected readonly cls = computed(() => {
    const color = ESTADO_CONFIG[this.estado()]?.chipClass ?? 'bg-gray-300 text-gray-800';
    const width = this.compact() ? '' : 'min-w-[7.5rem] justify-center ';
    return `${color} ${width}inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold`;
  });
}
