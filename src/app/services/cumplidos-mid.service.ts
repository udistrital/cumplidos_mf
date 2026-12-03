import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class CumplidosMidService {
  private readonly base = environment.CUMPLIDOS_MID_URL;

  constructor(private readonly http: HttpClient) {}

  getContratosContratista(documento: string) {
    return this.http.get<unknown>(`${this.base}/contratos_contratista/${documento}`);
  }

  getDocumentosPagoMensual(pagoMensualId: number) {
    return this.http.get<unknown>(
      `${this.base}/contratos_contratista/documentos_pago_mensual/${pagoMensualId}`,
    );
  }

  getSolicitudesSupervisor(documento: string) {
    return this.http.get<unknown>(
      `${this.base}/solicitudes_supervisor_contratistas/${documento}`,
    );
  }

  getSolicitudesOrdenador(documento: string) {
    return this.http.get<unknown>(
      `${this.base}/solicitudes_ordenador_contratistas/solicitudes/${documento}`,
    );
  }

  getInfoOrdenador(numeroContrato: string, vigencia: string) {
    return this.http.get<unknown>(
      `${this.base}/solicitudes_ordenador_contratistas/informacion_ordenador/${numeroContrato}/${vigencia}`,
    );
  }

  getDependenciasSupervisor(documento: string) {
    return this.http.get<unknown>(
      `${this.base}/solicitudes_supervisor_contratistas/dependencias/${documento}`,
    );
  }

  getDependenciasOrdenador(documento: string) {
    return this.http.get<unknown>(
      `${this.base}/solicitudes_ordenador_contratistas/dependencias/${documento}`,
    );
  }

  getCumplidosRevertibles(documento: string) {
    return this.http.get<unknown>(
      `${this.base}/solicitudes_ordenador_contratistas/cumplidos_revertibles/${documento}`,
    );
  }

  validarPeriodoCarga(dependencia: string, anio: string, mes: string) {
    return this.http.get<unknown>(
      `${this.base}/validacion_periodo_carga_cumplido/${dependencia}/${anio}/${mes}`,
    );
  }

  getInformacionInforme(pagoMensualId: number) {
    return this.http.get<unknown>(`${this.base}/informacion_informe/${pagoMensualId}`);
  }

  getInformacionInformePreliquidacion(pagoMensualId: number) {
    return this.http.get<unknown>(
      `${this.base}/informacion_informe/preliquidacion/${pagoMensualId}`,
    );
  }

  getInforme(pagoMensualId: number) {
    return this.http.get<unknown>(`${this.base}/informe/${pagoMensualId}`);
  }

  getUltimoInforme(pagoMensualId: number) {
    return this.http.get<unknown>(`${this.base}/informe/ultimo_informe/${pagoMensualId}`);
  }

  getDependenciasHistorico(documento: string) {
    return this.http.get<unknown>(`${this.base}/historicos/dependencias/${documento}`);
  }

  getDependenciasGenerales() {
    return this.http.get<unknown>(`${this.base}/historicos/dependencias_generales/`);
  }

  buscarHistorico(body: {
    dependencias: string;
    vigencias: string;
    documentos_persona_id: string;
    numeros_contratos: string;
    meses: string;
    anios: string;
    estados_pagos: string;
  }) {
    return this.http.post<unknown>(`${this.base}/solicitudes_pagos`, body);
  }

  getCambioEstadoPago(pagoMensualId: number) {
    return this.http.get<unknown>(`${this.base}/historicos/cambio_estado_pago/${pagoMensualId}`);
  }

  getDownloadDocumentos(pagoMensualId: number) {
    return this.http.get<unknown>(`${this.base}/download_documents/${pagoMensualId}`);
  }

  getCertificacionCumplidos(dependencia: string, mes: number, anio: number, fechaInicio?: string) {
    let url = `${this.base}/solicitudes_ordenador_contratistas/certificaciones?dependencia=${encodeURIComponent(dependencia)}&mes=${mes}&anio=${anio}`;
    if (fechaInicio) url += `&fechaInicio=${encodeURIComponent(fechaInicio)}`;
    return this.http.get<unknown>(url);
  }

  actualizarInforme(id: number, body: object) {
    return this.http.put<unknown>(`${this.base}/informe/${id}`, body);
  }
}
