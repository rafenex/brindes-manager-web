import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { ImageService } from '../../../../shared/services/image.service';
import { Company, CompanyService } from '../../services/company.service';
import { CompanySettings } from './company-settings';

describe('CompanySettings', () => {
  let companyService: jasmine.SpyObj<CompanyService>;
  let messageService: jasmine.SpyObj<MessageService>;

  const baseCompany: Company = {
    id: 1,
    name: 'Brindes Corp',
    address: 'Rua A, 123',
    email: 'contato@brindes.test',
    phone: '(11) 99999-0000',
    hasLogo: true,
    logoUrl: 'https://pub.r2.dev/companies/1/logo.png',
  };

  beforeEach(async () => {
    companyService = jasmine.createSpyObj<CompanyService>('CompanyService', [
      'findCurrent',
      'update',
      'updateLogoUrl',
      'deleteLogo',
    ]);
    messageService = jasmine.createSpyObj<MessageService>('MessageService', ['add']);
    companyService.findCurrent.and.returnValue(of(baseCompany));

    await TestBed.configureTestingModule({
      imports: [CompanySettings],
      providers: [
        provideNoopAnimations(),
        { provide: CompanyService, useValue: companyService },
        { provide: MessageService, useValue: messageService },
        { provide: ImageService, useValue: { upload: () => of() } },
      ],
    }).compileComponents();
  });

  it('loads current company logoUrl into the reusable image input', () => {
    const fixture = TestBed.createComponent(CompanySettings);
    fixture.detectChanges();

    expect(fixture.componentInstance.logoUrl).toBe('https://pub.r2.dev/companies/1/logo.png');
    expect(fixture.nativeElement.querySelector('app-image-input')).not.toBeNull();
  });

  it('saves uploaded logo URL immediately via CompanyService.updateLogoUrl', () => {
    const updated: Company = {
      ...baseCompany,
      logoUrl: 'https://pub.r2.dev/companies/1/new-logo.png',
    };
    companyService.updateLogoUrl.and.returnValue(of(updated));

    const fixture = TestBed.createComponent(CompanySettings);
    fixture.detectChanges();

    fixture.componentInstance.onLogoUploaded('https://pub.r2.dev/companies/1/new-logo.png');
    expect(companyService.updateLogoUrl).toHaveBeenCalledOnceWith('https://pub.r2.dev/companies/1/new-logo.png');
    expect(fixture.componentInstance.logoUrl).toBe('https://pub.r2.dev/companies/1/new-logo.png');
  });

  it('deletes persisted logo via CompanyService.deleteLogo and clears logoUrl', () => {
    companyService.deleteLogo.and.returnValue(of(void 0));

    const fixture = TestBed.createComponent(CompanySettings);
    fixture.detectChanges();

    fixture.componentInstance.deleteLogo();
    expect(companyService.deleteLogo).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.logoUrl).toBe('');
    expect(fixture.componentInstance.company?.hasLogo).toBeFalse();
    expect(fixture.componentInstance.company?.logoUrl).toBeNull();
  });
});
