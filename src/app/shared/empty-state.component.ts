import { Component, computed, input } from '@angular/core';

/**
 * EmptyStateComponent — tarjeta de estado vacío con icono, título y descripción.
 *
 * Uso:
 *   <app-empty-state title="Sin solicitudes" description="No hay pagos pendientes.">
 *     <svg ...></svg>  <!-- icono proyectado -->
 *   </app-empty-state>
 */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  host: { class: 'block' },
  template: `
    <div [class]="outerCls()">
      <div class="rounded-full bg-gray-100 p-4">
        <ng-content />
      </div>
      <h2 class="mt-4 text-sm font-semibold text-gray-900">{{ title() }}</h2>
      <p class="mt-1 text-sm text-gray-500">{{ description() }}</p>
    </div>
  `,
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly paddingClass = input<string>('py-16');

  protected readonly outerCls = computed(
    () =>
      `flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-white text-center shadow-sm ${this.paddingClass()}`,
  );
}
