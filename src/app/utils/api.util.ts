/**
 * Normaliza la respuesta envuelta del backend { Success, Status, Data }.
 *
 * El backend devuelve Data: [{}] (array con un objeto vacío) cuando no hay resultados.
 * Esta función normaliza ese caso a null para que el caller no tenga que manejarlo.
 */
export function extractData<T>(response: unknown): T | null {
  const r = response as { Data?: unknown };
  const data = r?.Data;
  if (data === null || data === undefined) return null;
  if (Array.isArray(data) && data.length === 1 && Object.keys(data[0]).length === 0) return null;
  return data as T;
}
