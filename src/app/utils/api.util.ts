/**
 * Normaliza un timestamp del CRUD a ISO-8601 universal (Z).
 *
 * El ORM de Beego toma el reloj de pared almacenado en disco y lo etiqueta
 * como hora local (-05:00), pero el instante absoluto que esa cadena representa
 * ya es el valor correcto. Date.parse lo decodifica correctamente; esta función
 * solo lo vuelve a emitir en Z para que todos los consumidores lean en UTC.
 *
 * ELIMINAR junto con time.Now().Add(-time.Hour*5) del MID
 * (helpers/validacion_fecha_carga_cumplido.go) cuando el CRUD corrija su zona:
 * RegisterDataBase(..., "...?timezone=America%2FBogota") o
 * ALTER DATABASE ... SET timezone = 'America/Bogota'.
 */
export function corregirDesfaseCRUD(isoDate: string | null | undefined): string | null | undefined {
  if (!isoDate || isoDate.startsWith('0001')) return isoDate;
  const ms = Date.parse(isoDate);
  if (isNaN(ms)) return isoDate;
  return new Date(ms).toISOString();
}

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
