/**
 * generar-certificado.ts
 *
 * Genera el PDF "Certificado de Cumplimiento e Informe de Gestión" (PEI-PR-003-FR-009)
 * con pdfmake 0.3.x. Replica la estructura del legacy cumplidos_cliente.
 */

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import pdfMake from 'pdfmake';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import RobotoFontContainer from 'pdfmake/build/fonts/Roboto';
import { LOGO_UD, LOGO_SIGUD } from './logos';

// ── Tipos exportados ──────────────────────────────────────────────────────────

export type EvidenciaTipo = 'texto' | 'enlace' | 'ruta';

export interface EvidenciaItem {
  tipo: EvidenciaTipo;
  valor: string;
}

/** Detecta automáticamente el tipo de evidencia a partir del valor. */
export function detectarTipoEvidencia(v: string): EvidenciaTipo {
  if (/^(https?:\/\/|www\.)/i.test(v)) return 'enlace';
  if (/^([A-Za-z]:\\|\\\\)/i.test(v)) return 'ruta';
  return 'texto';
}

export interface ActividadRealizadaItem {
  crudId?: number;
  fechaCreacion?: string;
  actividad: string;
  productoAsociado: string;
  evidencias: EvidenciaItem[];
  activo: boolean;
}

export interface ActividadItem {
  crudId?: number;
  fechaCreacion?: string;
  actividadEspecifica: string;
  avance: number;
  activo: boolean;
  expandida: boolean;
  actividadesRealizadas: ActividadRealizadaItem[];
}

/** Novedades postcontractuales del contrato (de informacion_informe.Novedades). */
export interface NovEdad {
  TipoNovedad: string;   // NP_ADPRO | NP_CES | NP_SUS | NP_TER
  FechaInicio: string;
  FechaFin?: string;
  FechaFinSus?: string;
  NumeroCdp?: string;
  VigenciaCdp?: string;
  NombreCedente?: string;
  NombreCesionario?: string;
}

/** Preliquidación de TITAN. null cuando el servicio no respondió. */
export interface Preliquidacion {
  TotalDevengado: number;
  TotalDevengadoConFormato: string;
  TotalDescuentos: number;
  TotalDescuentosConFormato: string;
  TotalPago: number;
  TotalPagoConFormato: string;
}

export interface CertificadoParams {
  // Identificación del documento
  pagoMensualId: number;
  numeroContrato: string;
  mes: string;
  ano: number;
  // Datos del contratista (de sesión OAuth2 / InformacionContratista)
  nombreContratista: string;
  tipoIdentificacion: string;
  documentoContratista: string;
  ciudadExpedicion: string;
  // Fechas y lugar
  fechaInicio: string;      // YYYY-MM-DD
  fechaFin: string;
  fechaCPS: string;
  dependencia: string;
  sede: string;
  // Presupuesto
  cdpLabel: string;         // "NRO del DD/MM/YYYY"
  rpLabel: string;
  // Contrato
  objeto: string;
  supervisor: string;
  // Novedades
  novedades: NovEdad[];
  // Ejecución (calculada)
  porcTiempoEjecutado: string;    // "75"
  porcTiempoPendiente: string;    // "25"
  // Financiero (de informacion_informe — disponible sin TITAN)
  valorTotalContrato: string;     // formateado; '—' si no disponible
  ejecutadoDinero: string;
  pendienteDinero: string;
  // Párrafo de aportes (de preliquidacion — puede ser null)
  preliquidacion: Preliquidacion | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(fechaIso: string): string {
  if (!fechaIso) return '—';
  const p = fechaIso.split('-');
  return `${p[2]}/${p[1]}/${p[0]}`;
}

function fmtLargo(fechaIso: string): string {
  const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  if (!fechaIso) return '—';
  const p = fechaIso.split('-');
  return `del ${parseInt(p[2],10)} de ${MESES[parseInt(p[1],10)-1]} de ${p[0]}`;
}

function hdr(text: string): object {
  return { text, bold: true, fillColor: '#CCCCCC', fontSize: 11, margin: [0, 3, 0, 0] };
}

function cel(text: string, fontSize = 11): object {
  return { text, fontSize, margin: [0, 5, 0, 0] };
}

// ── Tabla de actividades ──────────────────────────────────────────────────────

function construirTablaActividades(actividades: ActividadItem[]): object[][] {
  const body: object[][] = [];

  body.push([
    { text: 'No.',                                               style: 'actividadesHeader' },
    { text: 'ACTIVIDADES ESPECÍFICAS DEL VÍNCULO CONTRACTUAL',  style: 'actividadesHeader' },
    { text: 'PORCENTAJE DE AVANCE',                             style: 'actividadesHeader' },
    { text: 'ACTIVIDADES REALIZADAS EN EL PERÍODO',             style: 'actividadesHeader' },
    { text: 'PRODUCTO ASOCIADO',                                style: 'actividadesHeader' },
    { text: 'EVIDENCIAS',                                       style: 'actividadesHeader' },
  ]);

  let rowIdx = 1;

  for (let i = 0; i < actividades.length; i++) {
    const act = actividades[i];
    const realizadas = act.actividadesRealizadas.filter((ar) => ar.activo);
    const count = Math.max(realizadas.length, 1);

    for (let j = 0; j < count; j++) {
      const ar = realizadas[j];
      const evidenciasStack = ar
        ? ar.evidencias.map((ev, evIdx) => {
            if (ev.tipo === 'enlace') {
              return { text: '\u2022 ' + `Evidencia ${evIdx + 1}`, link: ev.valor,
                color: '#0645AD', decoration: 'underline', bold: true,
                margin: [4,0,0,2], style: 'actividadesText' };
            }
            if (ev.tipo === 'ruta') {
              return { text: '\u2022 ' + ev.valor, decoration: 'underline',
                italics: true, color: '#0645AD', margin: [4,0,0,2], style: 'actividadesText' };
            }
            return { text: '\u2022 ' + ev.valor, italics: true,
              margin: [4,0,0,2], style: 'actividadesText' };
          })
        : [];

      body.push([
        {},
        {},
        {},
        ar ? { text: ar.actividad,        style: 'actividadesText' } : { text: '' },
        ar ? { text: ar.productoAsociado, style: 'actividadesText' } : { text: '' },
        ar ? { stack: evidenciasStack }                              : { text: '' },
      ]);
    }

    body[rowIdx][0] = { rowSpan: count, text: String(i + 1), bold: true, alignment: 'center', style: 'actividadesText' };
    body[rowIdx][1] = { rowSpan: count, text: act.actividadEspecifica || '—',                 style: 'actividadesText' };
    body[rowIdx][2] = { rowSpan: count, text: `${act.avance}%`, alignment: 'center',          style: 'actividadesText' };

    rowIdx += count;
  }

  return body;
}

// ── Tabla de novedades (replica tablaNovedades() del legacy) ─────────────────

function construirTablaNovedades(novedades: NovEdad[]): object[] {
  const items: object[] = [];

  const nHdr = (text: string) => ({ text, bold: true, fillColor: '#CCCCCC', fontSize: 10, margin: [0,2,0,0] });
  const nCel = (text: string) => ({ text: text || '—', fontSize: 10, margin: [0,3,0,0] });

  let cont = 1;

  for (const nov of novedades) {
    if (nov.TipoNovedad === 'NP_ADPRO') {
      items.push({
        style: 'novedadesTabla',
        table: {
          dontBreakRows: true,
          widths: ['2%','10%','5%','auto','auto','auto','auto','auto','*'],
          body: [[
            nHdr(String(cont)),
            nHdr('TIPO NOVEDAD:'), nCel('Otrosí'),
            nHdr('FECHA INICIO:'), nCel(fmt(nov.FechaInicio)),
            nHdr('FECHA FIN:'), nCel(fmt(nov.FechaFin ?? '')),
            nHdr('DISPONIBILIDAD PRESUPUESTAL:'),
            nCel(nov.NumeroCdp ? `${nov.NumeroCdp} de ${nov.VigenciaCdp ?? ''}` : '—'),
          ]],
          layout: 'noBorders',
        },
      });
      cont++;
    } else if (nov.TipoNovedad === 'NP_CES') {
      items.push({
        style: 'novedadesTabla',
        table: {
          dontBreakRows: true,
          widths: ['2%','10%','5%','auto','auto','auto','*','auto','*'],
          body: [[
            nHdr(String(cont)),
            nHdr('TIPO NOVEDAD:'), nCel('Cesión'),
            nHdr('FECHA INICIO:'), nCel(fmt(nov.FechaInicio)),
            nHdr('CEDENTE:'), nCel(nov.NombreCedente ?? '—'),
            nHdr('CESIONARIO:'), nCel(nov.NombreCesionario ?? '—'),
          ]],
          layout: 'noBorders',
        },
      });
      cont++;
    } else if (nov.TipoNovedad === 'NP_SUS') {
      items.push({
        style: 'novedadesTabla',
        table: {
          dontBreakRows: true,
          widths: ['2%','10%','14%','auto','auto','auto','auto','auto','*'],
          body: [[
            nHdr(String(cont)),
            nHdr('TIPO NOVEDAD:'), nCel('Suspensión'),
            nHdr('FECHA INICIO SUSPENSIÓN:'), nCel(fmt(nov.FechaInicio)),
            nHdr('FECHA FIN SUSPENSIÓN:'), nCel(fmt(nov.FechaFinSus ?? '')),
            nHdr('NUEVA FECHA FIN:'), nCel(fmt(nov.FechaFin ?? '')),
          ]],
          layout: 'noBorders',
        },
      });
      cont++;
    } else if (nov.TipoNovedad === 'NP_TER') {
      items.push({
        style: 'novedadesTabla',
        table: {
          dontBreakRows: true,
          widths: ['2%','10%','*','auto','*'],
          body: [[
            nHdr(String(cont)),
            nHdr('TIPO NOVEDAD:'), nCel('Terminación anticipada'),
            nHdr('FECHA FINALIZACIÓN:'), nCel(fmt(nov.FechaFin ?? '')),
          ]],
          layout: 'noBorders',
        },
      });
      cont++;
    }
  }

  return items;
}

// ── Nombre del archivo ────────────────────────────────────────────────────────

export function buildFilename(p: { numeroContrato: string; mes: number; ano: number }): string {
  return `Informe Gestión y Certificado de Cumplimiento_${p.numeroContrato}_${p.mes}_${p.ano}.pdf`;
}

// ── Función principal ─────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function crearCertificadoPDF(
  params: CertificadoParams,
  proceso: string,
  periodoInicio: string,
  periodoFin: string,
  actividades: ActividadItem[],
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): any {
  pdfMake.addFontContainer(RobotoFontContainer);

  const p = params;
  const preliq = p.preliquidacion;

  // Párrafo de aportes — igual al legacy texto_aportes() simplificado
  const textoCertifica = preliq
    ? `Viene cumpliendo a satisfacción con el objeto establecido en el contrato de prestación de servicios No. ${p.numeroContrato} ${fmtLargo(p.fechaCPS)}, que el valor causado por este concepto, es la suma de: (${preliq.TotalDevengadoConFormato}), que está realizando los aportes a seguridad social de conformidad con lo establecido por la Ley.`
    : `Viene cumpliendo a satisfacción con el objeto establecido en el contrato de prestación de servicios No. ${p.numeroContrato} ${fmtLargo(p.fechaCPS)}.`;

  const novedadesItems = construirTablaNovedades(p.novedades);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const docDefinition: any = {
    pageSize:        'FOLIO',
    pageOrientation: 'landscape',
    pageMargins:     [10, 10, 10, 10],
    defaultStyle:    { font: 'Roboto', fontSize: 10 },

    content: [

      // 1. Encabezado institucional
      {
        style: 'tableHeader',
        table: {
          widths: ['*', 'auto', 'auto', '*'],
          heights: 19,
          headerRows: 1,
          body: [
            [
              { rowSpan: 3, image: 'logo_ud',    width: 70,  height: 60 },
              { text: 'CERTIFICADO DE CUMPLIMIENTO E INFORME DE GESTIÓN', bold: true, margin: [0,2,0,0] },
              { text: 'Código: PEI-PR-003-FR-009', margin: [0,3,0,0] },
              { rowSpan: 3, image: 'logo_sigud', width: 150, height: 60 },
            ],
            ['', { text: 'Macroproceso: Direccionamiento Estratégico',                     margin: [0,3,0,0] }, { text: 'Versión: 02',                      margin: [0,3,0,0] }, ''],
            ['', { text: 'Proceso: Planeación Estratégica e Institucional', margin: [22,3,0,0] }, { text: 'Fecha de Aprobación: 14/03/2022', margin: [35,3,0,0] }, ''],
          ],
        },
      },

      // 2. Número de contrato
      {
        columns: [
          { width: 125, text: '' },
          {
            style: 'tableContractInfo',
            width: '*',
            table: {
              widths: ['auto','auto','auto','*'],
              heights: 19,
              body: [[
                hdr('CONTRATO DE PRESTACIÓN DE SERVICIOS'),
                hdr('C.P.S. No.'),
                cel(p.numeroContrato),
                cel(fmtLargo(p.fechaCPS || p.fechaInicio)),
              ]],
            },
          },
          { width: 152, text: '' },
        ],
      },

      // 3. Información contractual
      {
        style: 'tableContractInfo',
        table: {
          widths: ['auto','auto','auto','auto','auto','auto','*'],
          body: [
            [
              hdr('NOMBRE CONTRATISTA:'),
              { colSpan: 2, ...cel(p.nombreContratista || '—') }, {},
              hdr('FECHA DE INICIO'), cel(fmt(p.fechaInicio)),
              hdr('FECHA FINALIZACIÓN:'), cel(fmt(p.fechaFin)),
            ],
            [
              hdr('PROCESO:'),
              { colSpan: 6, ...cel(proceso || '—') },
              {},{},{},{},{}
            ],
            [
              hdr('UNIDAD ACADÉMICA Y/O ADMINISTRATIVA:'),
              { colSpan: 6, ...cel(p.dependencia || '—') },
              {},{},{},{},{}
            ],
            [
              hdr('SEDE:'), cel(p.sede || '—'),
              hdr('PERÍODO INFORME:'), hdr('DESDE:'),
              cel(fmt(periodoInicio)),
              hdr('HASTA:'), cel(fmt(periodoFin)),
            ],
            [
              hdr('DISPONIBILIDAD PRESUPUESTAL'), cel(p.cdpLabel || '—'),
              { colSpan: 2, ...hdr('CERTIFICADO REGISTRO PRESUPUESTAL:') }, {},
              { colSpan: 3, ...cel(p.rpLabel || '—') }, {}, {},
            ],
          ],
        },
      },

      // 4. Objeto del contrato
      {
        style: 'tableContractInfo',
        table: {
          widths: ['auto','*'],
          heights: 40,
          body: [[ hdr('OBJETO DEL CONTRATO:'), { text: p.objeto, alignment: 'justify', fontSize: 10 } ]],
        },
      },

      // 5. Tabla de actividades
      {
        style: 'tableContractInfo',
        table: {
          dontBreakRows: true,
          widths: [28, '*', 70, 165, 110, 175],
          body: construirTablaActividades(actividades),
        },
      },

      // 6. Novedades postcontractuales (encabezado siempre presente)
      {
        style: 'tableContractInfo',
        table: {
          dontBreakRows: true,
          widths: ['*'],
          body: [[ { text: 'NOVEDADES POSTCONTRACTUALES', style: 'actividadesHeader' } ]],
        },
      },
      ...novedadesItems,

      // 7. Sección de certificación
      {
        style: 'tableContractInfo',
        table: {
          dontBreakRows: true,
          widths: ['*','auto','auto','auto','auto','auto','auto','auto'],
          body: [
            [
              {
                colSpan: 8,
                text: `EL JEFE DE ${p.dependencia ? p.dependencia.toUpperCase() : '(DEPENDENCIA)'} DE LA UNIVERSIDAD DISTRITAL "FRANCISCO JOSÉ DE CALDAS" CERTIFICA QUE EL/LA CONTRATISTA:`,
                alignment: 'center', bold: true, fontSize: 11, margin: [0,5,0,0],
              },
              {},{},{},{},{},{},{}
            ],
            [
              { text: 'NOMBRE DEL CONTRATISTA:',    bold: true, fontSize: 11, margin: [0,5,0,0] },
              { text: p.nombreContratista || '—',   fontSize: 11, margin: [0,5,0,0] },
              { text: 'TIPO DE IDENTIFICACIÓN:',    bold: true, fontSize: 11, margin: [0,5,0,0] },
              { text: p.tipoIdentificacion || '—',  alignment: 'center', fontSize: 11, margin: [0,5,0,0] },
              { text: 'No.',                        bold: true, fontSize: 11, margin: [0,5,0,0] },
              { text: p.documentoContratista || '—', alignment: 'center', fontSize: 11, margin: [0,5,0,0] },
              { text: 'De',                         bold: true, fontSize: 11, margin: [0,5,0,0] },
              { text: p.ciudadExpedicion || '—',    alignment: 'center', fontSize: 11, margin: [0,5,0,0] },
            ],
            [
              { colSpan: 8, text: textoCertifica, alignment: 'justify', fontSize: 11, margin: [0,5,0,0] },
              {},{},{},{},{},{},{}
            ],
            [
              { text: 'VALOR DEL CONTRATO',                               bold: true, fontSize: 11, margin: [0,5,0,0] },
              { colSpan: 2, text: 'EJECUTADO EN TIEMPO (%)',               bold: true, fontSize: 11, margin: [0,5,0,0] }, {},
              { text: p.porcTiempoEjecutado ? `${p.porcTiempoEjecutado}%` : '—', alignment: 'center', bold: true, fontSize: 11, margin: [0,5,0,0] },
              { colSpan: 3, text: 'PENDIENTE POR EJECUTAR EN TIEMPO (%)', bold: true, fontSize: 11, margin: [0,5,0,0] }, {}, {},
              { text: p.porcTiempoPendiente ? `${p.porcTiempoPendiente}%` : '—', alignment: 'center', fontSize: 11, margin: [0,5,0,0] },
            ],
            [
              { text: p.valorTotalContrato || '—',                        alignment: 'center', bold: true, fontSize: 11, margin: [0,5,0,0] },
              { colSpan: 2, text: 'EJECUTADO EN DINERO ($)',               bold: true, fontSize: 11, margin: [0,5,0,0] }, {},
              { text: p.ejecutadoDinero || '—',                           alignment: 'center', bold: true, fontSize: 11, margin: [0,5,0,0] },
              { colSpan: 3, text: 'PENDIENTE POR EJECUTAR EN DINERO ($)', bold: true, fontSize: 11, margin: [0,5,0,0] }, {}, {},
              { text: p.pendienteDinero || '—',                           alignment: 'center', fontSize: 11, margin: [0,5,0,0] },
            ],
            [
              {
                colSpan: 8,
                text: `Nota: Yo, ${p.nombreContratista || '(contratista)'}, autorizo a la Universidad Distrital para hacer el abono de mis pagos a la cuenta bancaria relacionada. Bajo gravedad del juramento, certifico que estoy realizando los aportes a seguridad social, de conformidad con lo establecido por la Ley.`,
                alignment: 'justify', bold: true, fontSize: 11, margin: [0,5,0,0],
              },
              {},{},{},{},{},{},{}
            ],
          ],
        },
      },

      // 8. Firmas
      {
        margin: [0, 20, 0, 0],
        columns: [
          { width: '*', text: '' },
          {
            width: 'auto',
            table: {
              body: [
                [{ border: [false,false,false,true], text: p.nombreContratista || '(Contratista)', alignment: 'center' }],
                [{ border: [false,true,false,false], text: 'CONTRATISTA', bold: true, alignment: 'center' }],
              ],
            },
          },
          { width: '*', text: '' },
          {
            width: 'auto',
            table: {
              body: [
                [{ border: [false,false,false,true], text: p.supervisor || '(Supervisor)', alignment: 'center' }],
                [{ border: [false,true,false,false], text: 'SUPERVISOR', bold: true, alignment: 'center' }],
              ],
            },
          },
          { width: '*', text: '' },
        ],
      },

    ],

    styles: {
      tableHeader: { margin: [0,0,0,0], alignment: 'center', color: 'black', fontSize: 10 },
      tableContractInfo: { margin: [0,15,0,0], color: 'black', fontSize: 10 },
      actividadesHeader: { bold: true, fontSize: 11, fillColor: '#CCCCCC', alignment: 'center', margin: [0,3,0,0] },
      actividadesText: { fontSize: 8, alignment: 'left', margin: [0,3,0,3] },
      novedadesTabla: { margin: [0,5,0,0] },
    },

    images: { logo_ud: LOGO_UD, logo_sigud: LOGO_SIGUD },
  };

  return pdfMake.createPdf(docDefinition);
}
