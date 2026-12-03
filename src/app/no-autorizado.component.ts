import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-no-autorizado',
  standalone: true,
  template: `
    <div class="flex flex-col items-center justify-center min-h-[60vh] gap-6 px-4">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="w-16 h-16 text-gray-400"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
          d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
        />
      </svg>
      <div class="text-center">
        <h2 class="text-xl font-semibold text-gray-800">Acceso no permitido</h2>
        <p class="mt-2 text-gray-500">
          No tiene permisos para acceder a esta sección.
        </p>
      </div>
      <button
        (click)="volver()"
        class="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        Volver al inicio
      </button>
    </div>
  `,
})
export class NoAutorizadoComponent {
  private router = inject(Router);

  volver(): void {
    this.router.navigate(['/']);
  }
}
