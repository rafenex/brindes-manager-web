import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface InstagramPostCatalogPhoto {
  url: string;
  label: string;
  source: 'PRODUCT_GALLERY' | 'VARIANT' | string;
}

export interface InstagramPostScenario {
  id: number;
  name: string;
  description: string;
  isDefault: boolean;
}

export interface InstagramPostQuota {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  usageDate: string;
  resetsAt: string;
  paidGenerationEnabled: boolean;
  unlimited?: boolean;
}

export interface InstagramPostContext {
  productId: number;
  productName: string;
  productReference: string;
  companyName: string;
  catalogPhotos: InstagramPostCatalogPhoto[];
  scenarios: InstagramPostScenario[];
  quota: InstagramPostQuota;
}

export interface GenerateInstagramPostRequest {
  referenceImageUrl: string;
  scenarioId?: number | null;
  postDetails?: string | null;
  postDescription?: string | null;
}

export interface GenerateInstagramPostResponse {
  imageBase64: string;
  imageContentType: string;
  width: number;
  height: number;
  caption: string;
  captionGenerated: boolean;
  captionWarning: string | null;
  scenarioId: number;
  scenarioName: string;
  referenceImageUrl: string;
  quota: InstagramPostQuota;
}

export interface RegenerateInstagramImageResponse {
  imageBase64: string;
  imageContentType: string;
  width: number;
  height: number;
  quota: InstagramPostQuota;
}

export interface SaveInstagramPostRequest {
  imageBase64: string;
  imageContentType: string;
  caption: string;
  scenarioId?: number | null;
  scenarioName?: string | null;
  referenceImageUrl: string;
  postDetails?: string | null;
}

export interface ProductInstagramPost {
  id: number;
  productId: number;
  imageUrl: string;
  caption: string;
  scenarioName: string;
  referenceImageUrl: string;
  postDetails: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface InstagramPostScenarioRequest {
  name: string;
  description: string;
}

@Injectable({ providedIn: 'root' })
export class InstagramPostService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly apiUrl = '/api';

  getContext(productId: number): Observable<InstagramPostContext> {
    return this.http!.get<InstagramPostContext>(
      `${this.apiUrl}/products/${productId}/instagram-posts/context`
    );
  }

  generate(productId: number, request: GenerateInstagramPostRequest): Observable<GenerateInstagramPostResponse> {
    return this.http!.post<GenerateInstagramPostResponse>(
      `${this.apiUrl}/products/${productId}/instagram-posts/generate`,
      request
    );
  }

  regenerateImage(productId: number, request: GenerateInstagramPostRequest): Observable<RegenerateInstagramImageResponse> {
    return this.http!.post<RegenerateInstagramImageResponse>(
      `${this.apiUrl}/products/${productId}/instagram-posts/regenerate-image`,
      request
    );
  }

  listSavedPosts(productId: number): Observable<ProductInstagramPost[]> {
    if (!this.http) {
      return new Observable(sub => {
        sub.next([]);
        sub.complete();
      });
    }
    return this.http.get<ProductInstagramPost[]>(
      `${this.apiUrl}/products/${productId}/instagram-posts`
    );
  }

  savePost(productId: number, request: SaveInstagramPostRequest): Observable<ProductInstagramPost> {
    return this.http!.post<ProductInstagramPost>(
      `${this.apiUrl}/products/${productId}/instagram-posts`,
      request
    );
  }

  deleteSavedPost(productId: number, postId: number): Observable<void> {
    return this.http!.delete<void>(
      `${this.apiUrl}/products/${productId}/instagram-posts/${postId}`
    );
  }

  listScenarios(): Observable<InstagramPostScenario[]> {
    return this.http!.get<InstagramPostScenario[]>(`${this.apiUrl}/instagram-post-scenarios`);
  }

  createScenario(request: InstagramPostScenarioRequest): Observable<InstagramPostScenario> {
    return this.http!.post<InstagramPostScenario>(`${this.apiUrl}/instagram-post-scenarios`, request);
  }

  updateScenario(scenarioId: number, request: InstagramPostScenarioRequest): Observable<InstagramPostScenario> {
    return this.http!.put<InstagramPostScenario>(
      `${this.apiUrl}/instagram-post-scenarios/${scenarioId}`,
      request
    );
  }

  deleteScenario(scenarioId: number): Observable<void> {
    return this.http!.delete<void>(`${this.apiUrl}/instagram-post-scenarios/${scenarioId}`);
  }
}
