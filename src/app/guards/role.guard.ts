import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { getRolesUsuario } from '../utils/auth.util';

/** Guard de conveniencia — no es seguridad, el backend sigue mandando. */
export const roleGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const required: string[] = route.data['roles'] ?? [];
  if (required.length === 0) return true;

  const userRoles = getRolesUsuario();
  if (required.some((r) => userRoles.includes(r))) return true;

  router.navigate(['/no-autorizado']);
  return false;
};
