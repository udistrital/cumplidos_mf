/**
 * Constantes de estado del flujo pago_mensual.
 * Lookup por CodigoAbreviacion — nunca por el Id numérico.
 *
 * Estados: CD → PRS → AS → AP; rechazos: RS (supervisor) · RO (ordenador).
 * Colores: GAIA color rules — no cambiar sin actualizar los chips.
 */
export interface EstadoConfig {
  label: string;
  chipClass: string;
}

export const ESTADO_CONFIG: Record<string, EstadoConfig> = {
  CD:  { label: 'Cargando documentos',     chipClass: 'bg-gray-100 text-gray-700'    },
  PRS: { label: 'En revisión – supervisor',chipClass: 'bg-[#0369A1] text-white'      },
  AS:  { label: 'En revisión – ordenador', chipClass: 'bg-[#0369A1] text-white'      },
  AP:  { label: 'Aprobado',                chipClass: 'bg-[#218B22] text-white'       },
  RS:  { label: 'Rechazado supervisor',    chipClass: 'bg-[#930E10] text-white'      },
  RO:  { label: 'Rechazado ordenador',     chipClass: 'bg-[#930E10] text-white'      },
};

export const SORT_PRIORITY: Record<string, number> = {
  CD: 1, RS: 2, PRS: 3, AS: 4, AP: 5, RO: 6,
};
