import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '@resttek/web-shared';

/** Solo camarero y gerente ven las mesas (la autorización real es la de la API). */
export const mesasGuard: CanActivateFn = () => {
  const role = inject(AuthStore).userRole();
  if (role === 'camarero' || role === 'manager') return true;
  return inject(Router).createUrlTree(['/']);
};
