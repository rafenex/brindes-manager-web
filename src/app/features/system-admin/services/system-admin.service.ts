import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Invitation } from '../../users/services/user.service';

export interface SystemCompany {
  id: number;
  name: string;
  code?: string | null;
  publicDomain?: string | null;
  userCount: number;
  pendingAdminInvites: number;
  createdAt: string;
}

export interface CreateCompanyWithAdminInviteRequest {
  companyName: string;
  adminEmail: string;
  companyCode?: string | null;
  publicDomain?: string | null;
}

export interface CompanyWithInviteResponse {
  company: SystemCompany;
  invitation: Invitation;
}

@Injectable({
  providedIn: 'root',
})
export class SystemAdminService {
  private readonly apiUrl = '/api/system-admin';

  constructor(private readonly http: HttpClient) {}

  listCompanies(): Observable<SystemCompany[]> {
    return this.http.get<SystemCompany[]>(`${this.apiUrl}/companies`);
  }

  createCompanyAndInviteAdmin(
    request: CreateCompanyWithAdminInviteRequest
  ): Observable<CompanyWithInviteResponse> {
    return this.http.post<CompanyWithInviteResponse>(`${this.apiUrl}/companies`, request);
  }

  updateCompanyCode(companyId: number, code: string | null): Observable<SystemCompany> {
    return this.http.patch<SystemCompany>(`${this.apiUrl}/companies/${companyId}/code`, { code });
  }

  updatePublicDomain(companyId: number, publicDomain: string | null): Observable<SystemCompany> {
    return this.http.patch<SystemCompany>(`${this.apiUrl}/companies/${companyId}/public-domain`, { publicDomain });
  }

  inviteAdminForCompany(companyId: number, email: string): Observable<Invitation> {
    return this.http.post<Invitation>(`${this.apiUrl}/companies/${companyId}/invitations`, { email });
  }

  listAdminInvitations(): Observable<Invitation[]> {
    return this.http.get<Invitation[]>(`${this.apiUrl}/invitations`);
  }

  resendAdminInvitation(invitationId: number): Observable<Invitation> {
    return this.http.post<Invitation>(`${this.apiUrl}/invitations/${invitationId}/resend`, {});
  }
}
