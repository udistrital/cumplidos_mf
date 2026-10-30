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
}
