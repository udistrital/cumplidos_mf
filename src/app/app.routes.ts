import { Routes } from '@angular/router';
import { EmptyRouteComponent } from './empty-route.component';
import { NoAutorizadoComponent } from './no-autorizado.component';
import { roleGuard } from './guards/role.guard';

export const routes: Routes = [
  {
    path: 'gestion-contratista/contratos',
    loadComponent: () =>
      import('./gestion-contratista/contratos/contratos.component').then(
        (m) => m.ContratosComponent,
      ),
    canActivate: [roleGuard],
    data: { roles: ['CONTRATISTA'] },
  },
  {
    path: 'gestion-contratista/detalle-soporte/:pagoMensualId',
    loadComponent: () =>
      import('./gestion-contratista/detalle-soporte/detalle-soporte.component').then(
        (m) => m.DetalleSoporteComponent,
      ),
    canActivate: [roleGuard],
    data: { roles: ['CONTRATISTA'] },
  },
  {
    path: 'gestion-supervisor/bandeja',
    loadComponent: () =>
      import('./gestion-supervisor/bandeja/bandeja-supervisor.component').then(
        (m) => m.BandejaSupervisorComponent,
      ),
    canActivate: [roleGuard],
    data: { roles: ['SUPERVISOR'] },
  },
  {
    path: 'gestion-ordenador/bandeja',
    loadComponent: () =>
      import('./gestion-ordenador/bandeja/bandeja-ordenador.component').then(
        (m) => m.BandejaOrdenadorComponent,
      ),
    canActivate: [roleGuard],
    data: { roles: ['ORDENADOR_DEL_GASTO'] },
  },
  { path: 'no-autorizado', component: NoAutorizadoComponent },
  { path: '**', component: EmptyRouteComponent },
];
