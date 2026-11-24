import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class GestorDocumentalService {
  private readonly base = environment.GESTOR_DOCUMENTAL_MID_URL;

  constructor(private readonly http: HttpClient) {}

  uploadDocument(body: unknown) {
    return this.http.post<unknown>(`${this.base}/document/upload`, body);
  }
}
