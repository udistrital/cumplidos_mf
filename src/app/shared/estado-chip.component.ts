import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { ESTADO_CONFIG } from './estado.constants';

@Component({
  selector: 'app-estado-chip',
  standalone: true,
  host: { class: 'contents' },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: ` <span [class]="cls()" [attr.aria-label]="'Estado: ' + lbl()">{{ lbl() }}</span> `,
})
export class EstadoChipComponent {
  readonly estado = input.required<string>();

  protected readonly lbl = computed(() => ESTADO_CONFIG[this.estado()]?.label ?? this.estado());

  protected readonly cls = computed(() => {
    const color = ESTADO_CONFIG[this.estado()]?.chipClass ?? 'bg-gray-300 text-gray-800';
    return `${color} inline-flex items-center justify-center min-w-[7.5rem] rounded-full px-2.5 py-0.5 text-xs font-semibold`;
  });
}
