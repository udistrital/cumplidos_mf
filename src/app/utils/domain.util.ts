/**
 * Trunca un campo de ejecutor/cargo a 69 caracteres.
 * El CRUD limita CargoEjecutor y DocumentoEjecutor a esta longitud.
 */
export function truncateExecutorField(value: string): string {
  return value.substring(0, 69);
}
