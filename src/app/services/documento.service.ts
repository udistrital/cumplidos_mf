import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

/**
 * Acceso a documento_crud para observaciones per-documento.
 *
 * Dev (VPN v1): respuesta sin envelope — bare object/array.
 * Prod (gateway v2): respuesta con envelope Beego { Data: {...}, Status: "200" }.
 * Este servicio normaliza ambos formatos.
 */
@Injectable({ providedIn: 'root' })
export class DocumentoService {
  private readonly base = environment.DOCUMENTO_CRUD_URL;

  constructor(private readonly http: HttpClient) {}

  getDocumento(id: number) {
    return this.http
      .get<unknown>(`${this.base}/documento/${id}`)
      .pipe(map((r) => this.normalize<Record<string, unknown>>(r)));
  }

  updateDocumento(id: number, body: unknown) {
    return this.http.put<unknown>(`${this.base}/documento/${id}`, body);
  }

  /** Normaliza envelope Beego { Data: X } y bare X al mismo tipo. */
  private normalize<T>(response: unknown): T {
    const r = response as { Data?: unknown };
    if (r !== null && r !== undefined && 'Data' in r && r.Data !== undefined) {
      return r.Data as T;
    }
    return response as T;
  }
}
