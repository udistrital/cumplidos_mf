import { Routes } from '@angular/router';
import { EmptyRouteComponent } from './empty-route.component';

export const routes: Routes = [
  {
    path: 'gestion-contratista/contratos',
    loadComponent: () =>
      import('./gestion-contratista/contratos/contratos.component').then(
        (m) => m.ContratosComponent,
      ),
  },
  {
    path: 'gestion-contratista/detalle-soporte/:pagoMensualId',
    loadComponent: () =>
      import('./gestion-contratista/detalle-soporte/detalle-soporte.component').then(
        (m) => m.DetalleSoporteComponent,
      ),
  },
  { path: '**', component: EmptyRouteComponent },
];
