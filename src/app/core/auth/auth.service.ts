import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  userId: number;
  name: string;
  email: string;
  role: string;
}

export interface RegisterRequest {
  name: string;
  companyName: string;
  email: string;
  password: string;
}

export interface InvitationMetadata {
  email: string;
  companyName: string;
  role: string;
  expiresAt: string;
}

export interface AcceptInvitationRequest {
  name: string;
  password: string;
  confirmPassword: string;
}

export interface AcceptInvitationResponse {
  userId: number;
  name: string;
  email: string;
  role: string;
  companyName: string;
}

interface JwtPayload {
  exp: number;
  userId?: number;
  role: string;
  name: string;
  companyName: string;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly apiUrl = '/api/auth';
  private readonly tokenKey = 'brindes_token';
  private readonly deniedAdminToken = signal<string | null>(null);

  constructor(private readonly http: HttpClient) {}

  forgotPassword(email: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/forgot-password`, { email });
  }

  resetPassword(token: string, password: string, confirmPassword: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/reset-password`, { token, password, confirmPassword });
  }

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, request);
  }

  getInvitation(token: string): Observable<InvitationMetadata> {
    return this.http.get<InvitationMetadata>(`${this.apiUrl}/invitations/${encodeURIComponent(token)}`);
  }

  acceptInvitation(token: string, request: AcceptInvitationRequest): Observable<AcceptInvitationResponse> {
    return this.http.post<AcceptInvitationResponse>(
      `${this.apiUrl}/invitations/${encodeURIComponent(token)}/accept`,
      request
    );
  }

  saveToken(token: string): void {
    localStorage.setItem(this.tokenKey, token);
    this.deniedAdminToken.set(null);
  }

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  logout(): void {
    localStorage.removeItem(this.tokenKey);
    this.deniedAdminToken.set(null);
  }

  isAuthenticated(): boolean {
    const payload = this.getTokenPayload();

    if (!payload) {
      return false;
    }

    const expired = payload.exp * 1000 <= Date.now();

    if (expired) {
      this.logout();
      return false;
    }

    return true;
  }

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/register`, request);
  }

  isSuperAdmin(): boolean {
    const payload = this.getTokenPayload();
    return payload?.role === 'SUPER_ADMIN';
  }

  isAdmin(): boolean {
    const payload = this.getTokenPayload();

    return (
      (payload?.role === 'ADMIN' || payload?.role === 'SUPER_ADMIN') &&
      this.deniedAdminToken() !== this.getToken()
    );
  }

  denyAdminForSession(token: string): void {
    if (this.getToken() === token) {
      this.deniedAdminToken.set(token);
    }
  }

  private getTokenPayload(): JwtPayload | null {
    const token = this.getToken();

    if (!token) {
      return null;
    }

    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');

      return JSON.parse(atob(payload));
    } catch {
      return null;
    }
  }

  getUserId(): number | undefined {
    return this.getTokenPayload()?.userId;
  }

  getUserName(): string {
    return this.getTokenPayload()?.name ?? '';
  }

  getCompanyName(): string {
    return this.getTokenPayload()?.companyName ?? '';
  }

  getRoleLabel(): string {
    const role = this.getTokenPayload()?.role;

    if (role === 'SUPER_ADMIN') {
      return 'Super Administrador';
    }
    return role === 'ADMIN' ? 'Administrador' : 'Usuário';
  }
}
