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
}
