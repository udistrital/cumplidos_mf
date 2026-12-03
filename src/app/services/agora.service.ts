import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AgoraService {
  private readonly base = environment.AGORA_URL;

  constructor(private readonly http: HttpClient) {}

  getInformacionProveedor(documento: string) {
    return this.http.get<{ NomProveedor: string; NumDocumento: string }[]>(
      `${this.base}/informacion_proveedor/?query=NumDocumento:${documento}`,
    );
  }
}
