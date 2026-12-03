import { Routes } from '@angular/router';
import { NoAutorizadoComponent } from './no-autorizado.component';
import { roleGuard } from './guards/role.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'cumplidos-aprobados',
    loadComponent: () =>
      import('./cumplidos-aprobados/cumplidos-aprobados.component').then(
        (m) => m.CumplidosAprobadosComponent,
      ),
  },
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
    path: 'gestion-contratista/contratos/:numeroContrato/solicitudes',
    loadComponent: () =>
      import('./gestion-contratista/solicitudes/solicitudes.component').then(
        (m) => m.SolicitudesComponent,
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
    path: 'gestion-contratista/informe/:pagoMensualId',
    loadComponent: () =>
      import('./gestion-contratista/informe/informe-contratista.component').then(
        (m) => m.InformeContratistaComponent,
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
  {
    path: 'gestion-ordenador/reversion',
    loadComponent: () =>
      import('./gestion-ordenador/reversion/reversion-ordenador.component').then(
        (m) => m.ReversionOrdenadorComponent,
      ),
    canActivate: [roleGuard],
    data: { roles: ['ORDENADOR_DEL_GASTO'] },
  },
  {
    path: 'parametrizacion-fechas',
    loadComponent: () =>
      import('./parametrizacion-fechas/parametrizacion-fechas.component').then(
        (m) => m.ParametrizacionFechasComponent,
      ),
    canActivate: [roleGuard],
    data: { roles: ['SUPERVISOR', 'ORDENADOR_DEL_GASTO'] },
  },
  {
    path: 'historico',
    loadComponent: () =>
      import('./historico/historico.component').then((m) => m.HistoricoComponent),
    canActivate: [roleGuard],
    data: { roles: ['SUPERVISOR', 'ORDENADOR_DEL_GASTO', 'CONTROL_INTERNO'] },
  },
  { path: 'no-autorizado', component: NoAutorizadoComponent },
  { path: '**', redirectTo: '' },
];
