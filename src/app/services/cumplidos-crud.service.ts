import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class CumplidosCrudService {
  private readonly base = environment.CUMPLIDOS_CRUD_URL;

  constructor(private readonly http: HttpClient) {}

  getPagoMensual(id: number) {
    return this.http.get<unknown>(`${this.base}/pago_mensual/${id}`);
  }

  // Igual que getPagoMensual pero usando el endpoint de listado con query,
  // que sí expande EstadoPagoMensualId con CodigoAbreviacion.
  // El endpoint directo /pago_mensual/{id} devuelve CodigoAbreviacion vacío.
  getPagoMensualExpandido(id: number) {
    return this.http.get<unknown>(`${this.base}/pago_mensual/?query=Id:${id}&limit=1`);
  }

  getEstadoPagoMensual(id: number) {
    return this.http.get<unknown>(`${this.base}/estado_pago_mensual/${id}`);
  }

  getItemsInformeTipoContrato(tipoContratoId: number) {
    return this.http.get<unknown>(
      `${this.base}/item_informe_tipo_contrato?query=TipoContratoId:${tipoContratoId}&limit=0`,
    );
  }

  getEstadoPagoMensualByCode(codigoAbreviacion: string) {
    return this.http.get<unknown>(
      `${this.base}/estado_pago_mensual/?query=CodigoAbreviacion:${codigoAbreviacion}&limit=1`,
    );
  }

  updatePagoMensualAuditoria(id: number, body: unknown) {
    return this.http.put<unknown>(`${this.base}/pago_mensual/${id}`, body);
  }

  crearPagoMensual(body: unknown) {
    return this.http.post<unknown>(`${this.base}/pago_mensual`, body);
  }

  getPagosMensualesPorContrato(
    numeroContrato: string,
    vigencia: string,
    documentoPersonaId: string,
  ) {
    return this.http.get<unknown>(
      `${this.base}/pago_mensual/?query=NumeroContrato:${numeroContrato},VigenciaContrato:${vigencia},DocumentoPersonaId:${documentoPersonaId}&limit=0`,
    );
  }

  // POST /tr_aprobacion_masiva_pagos — body: ArregloPagoMensualAuditoria
  // { Pagos: PagoMensual[], CargoEjecutor: string, DocumentoEjecutor: string }
  // El CRUD hardcodea el estado a AP (id=5) y solo actualiza estado+fecha_modificacion.
  aprobarMasivoOrdenador(body: unknown) {
    return this.http.post<unknown>(`${this.base}/tr_aprobacion_masiva_pagos`, body);
  }

  getFechasCargaCumplidos(dependencia: string) {
    return this.http.get<unknown>(
      `${this.base}/fechas_carga_cumplidos/?query=Dependencia:${dependencia}&limit=0`,
    );
  }

  createFechaCargaCumplidos(body: unknown) {
    return this.http.post<unknown>(`${this.base}/fechas_carga_cumplidos`, body);
  }

  updateFechaCargaCumplidos(id: number, body: unknown) {
    return this.http.put<unknown>(`${this.base}/fechas_carga_cumplidos/${id}`, body);
  }

  crearSoportePagoMensual(body: unknown) {
    return this.http.post<unknown>(`${this.base}/soporte_pago_mensual`, body);
  }

  eliminarSoportePagoMensual(id: number) {
    return this.http.delete<unknown>(`${this.base}/soporte_pago_mensual/${id}`);
  }

  getSoporteByDocumento(docId: number) {
    return this.http.get<unknown>(
      `${this.base}/soporte_pago_mensual?query=Documento:${docId}&limit=1`,
    );
  }

  crearInforme(body: unknown) {
    return this.http.post<unknown>(`${this.base}/informe`, body);
  }

  actualizarInforme(id: number, body: unknown) {
    return this.http.put<unknown>(`${this.base}/informe/${id}`, body);
  }

  getPagosMensualesByQuery(
    query: string,
    sortby = 'Ano,Mes',
    order = 'desc,desc',
    limit = 50,
  ) {
    const params = new URLSearchParams({ query, sortby, order, limit: String(limit) });
    return this.http.get<unknown>(`${this.base}/pago_mensual/?${params.toString()}`);
  }

  getAllEstadosPagoMensual() {
    return this.http.get<unknown>(
      `${this.base}/estado_pago_mensual/?limit=0&sortby=NumeroOrden&order=asc`,
    );
  }
}
