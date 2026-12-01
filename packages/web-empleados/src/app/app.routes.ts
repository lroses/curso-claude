import { Routes } from '@angular/router';
import { LoginComponent } from '@resttek/web-shared';
import { ShellComponent } from './core/layout/shell.component';
import { authGuard } from '@resttek/web-shared';
import { mesasGuard } from './core/guards/mesas.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('@resttek/web-shared').then(m => m.LoginComponent)
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'cocina',
        pathMatch: 'full'
      },
      {
        path: 'cocina',
        loadComponent: () => import('./features/orders/pages/cocina/cocina.component').then(m => m.CocinaComponent),
      },
      {
        path: 'barra',
        loadComponent: () => import('./features/orders/pages/barra/barra.component').then(m => m.BarraComponent),
      },
      {
        path: 'salon',
        loadComponent: () => import('./features/orders/pages/salon/salon.component').then(m => m.SalonComponent),
      },
      {
        path: 'mesas',
        canActivate: [mesasGuard],
        loadComponent: () => import('./features/tables/pages/mesas/mesas.component').then(m => m.MesasComponent),
      }
    ]
  },
  {
    path: '**',
    loadComponent: () => import('./core/layout/not-found.component').then(m => m.NotFoundComponent)
  }
];
