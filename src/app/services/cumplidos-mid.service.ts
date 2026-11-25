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
}
