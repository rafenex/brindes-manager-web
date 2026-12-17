import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface StoredImageResponse {
  id: number;
  url: string;
  contentType: string;
  sizeBytes: number;
  width: number;
  height: number;
  createdAt: string;
}

export interface StorageUsageResponse {
  usedBytes: number;
  limitBytes: number;
  companyUsedBytes: number;
  companyImageCount: number;
}

@Injectable({
  providedIn: 'root',
})
export class ImageService {
  private readonly apiUrl = '/api/images';

  constructor(private readonly http: HttpClient) {}

  upload(file: File, options?: { scope?: 'public' | 'private' }): Observable<StoredImageResponse> {
    const formData = new FormData();
    formData.append('file', file);
    const params = options?.scope ? { scope: options.scope } : undefined;
    return this.http.post<StoredImageResponse>(`${this.apiUrl}/upload`, formData, params ? { params } : {});
  }

  usage(): Observable<StorageUsageResponse> {
    return this.http.get<StorageUsageResponse>(`${this.apiUrl}/usage`);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  fetchVariantPhoto(variantId: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/variant-photo/${variantId}`, {
      responseType: 'blob',
    });
  }

  fetchManagedContent(url: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/managed-content`, {
      params: { url },
      responseType: 'blob',
    });
  }
}
