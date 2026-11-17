import { environment } from '../../environments/environment';

export function getToken(): string | null {
  return localStorage.getItem('access_token');
}

export function getDocumento(): string | null {
  // En desarrollo, DEV_DOCUMENTO_OVERRIDE toma precedencia sobre la sesión real.
  // En producción, environment.prod.ts no tiene esta propiedad y el cast
  // devuelve undefined, por lo que la condición es falsa.
  if ((environment as { DEV_DOCUMENTO_OVERRIDE?: string }).DEV_DOCUMENTO_OVERRIDE) {
    return (environment as { DEV_DOCUMENTO_OVERRIDE?: string }).DEV_DOCUMENTO_OVERRIDE!;
  }
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const parsed = JSON.parse(atob(raw));
    return parsed?.userService?.documento ?? parsed?.user?.documento ?? null;
  } catch {
    return null;
  }
}

export function getRolesUsuario(): string[] {
  // En desarrollo, DEV_ROLES_OVERRIDE toma precedencia sobre la sesión real.
  // En producción, environment.prod.ts no tiene esta propiedad.
  if ((environment as { DEV_ROLES_OVERRIDE?: string[] }).DEV_ROLES_OVERRIDE?.length) {
    return (environment as { DEV_ROLES_OVERRIDE?: string[] }).DEV_ROLES_OVERRIDE!;
  }
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return [];
    const parsed = JSON.parse(atob(raw));
    const roles = parsed?.userService?.role
      || parsed?.user?.role
      || parsed?.role
      || [];
    if (Array.isArray(roles)) return roles;
    if (typeof roles === 'string') return [roles];
    return [];
  } catch {
    return [];
  }
}

export function getCorreoSesion(): string | null {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const parsed = JSON.parse(atob(raw));
    return parsed?.user?.email ?? null;
  } catch {
    return null;
  }
}

export function getNombreUsuario(): string | null {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const parsed = JSON.parse(atob(raw));
    return parsed?.user?.nombre ?? parsed?.userService?.nombre ?? null;
  } catch {
    return null;
  }
}
