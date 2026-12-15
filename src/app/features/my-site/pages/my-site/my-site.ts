import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { finalize } from 'rxjs';
import { ImageService } from '../../../../shared/services/image.service';
import {
  MySiteBanner,
  MySiteCategoryHighlight,
  MySiteProductHighlight,
  MySiteService,
} from '../../services/my-site.service';

@Component({
  selector: 'app-my-site',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule, CheckboxModule, InputTextModule, TagModule],
  templateUrl: './my-site.html',
  styleUrl: './my-site.scss',
})
export class MySitePage implements OnInit {
  loading = true;
  loadFailed = false;
  savingAppearance = false;
  savingBanners = false;
  savingHighlights = false;
  uploadingLogo = false;
  uploadingBanner = false;

  companyName = '';
  publicDomain: string | null = null;
  logoUrl = '';
  primaryColor = '#1E3A5F';
  secondaryColor = '#F59E0B';
  tagline = '';
  phone = '';
  email = '';
  address = '';
  businessHours = '';
  whatsapp = '';
  instagramUrl = '';
  facebookUrl = '';
  linkedinUrl = '';
  websiteUrl = '';

  banners: MySiteBanner[] = [];
  newBannerTitle = '';
  newBannerLink = '';
  newBannerImageUrl = '';
  newBannerActive = true;

  categories: MySiteCategoryHighlight[] = [];
  products: MySiteProductHighlight[] = [];
  productFilter = '';

  constructor(
    private readonly mySiteService: MySiteService,
    private readonly imageService: ImageService,
    private readonly messageService: MessageService,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  get filteredProducts(): MySiteProductHighlight[] {
    const term = this.productFilter.trim().toLowerCase();
    if (!term) {
      return this.products;
    }
    return this.products.filter(
      p =>
        p.name.toLowerCase().includes(term) ||
        p.reference.toLowerCase().includes(term) ||
        (p.categoryName || '').toLowerCase().includes(term)
    );
  }

  load(): void {
    this.loading = true;
    this.loadFailed = false;
    this.mySiteService
      .getConfig()
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: res => {
          const a = res.appearance;
          this.companyName = a.companyName;
          this.publicDomain = a.publicDomain;
          this.logoUrl = a.logoUrl || '';
          this.primaryColor = a.primaryColor || '#1E3A5F';
          this.secondaryColor = a.secondaryColor || '#F59E0B';
          this.tagline = a.tagline || '';
          this.phone = a.phone || '';
          this.email = a.email || '';
          this.address = a.address || '';
          this.businessHours = a.businessHours || '';
          this.whatsapp = a.whatsapp || '';
          this.instagramUrl = a.instagramUrl || '';
          this.facebookUrl = a.facebookUrl || '';
          this.linkedinUrl = a.linkedinUrl || '';
          this.websiteUrl = a.websiteUrl || '';
          this.banners = (res.banners ?? []).map((b, idx) => ({ ...b, sortOrder: idx }));
          this.categories = (res.categories ?? []).map((c, idx) => ({ ...c, sortOrder: idx }));
          this.products = (res.products ?? []).map((p, idx) => ({ ...p, featuredOrder: idx }));
        },
        error: () => {
          this.loadFailed = true;
        },
      });
  }

  onLogoFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.uploadingLogo = true;
    this.imageService
      .upload(file)
      .pipe(finalize(() => (this.uploadingLogo = false)))
      .subscribe({
        next: res => {
          this.logoUrl = res.url;
          this.messageService.add({
            severity: 'success',
            summary: 'Logo enviada',
            detail: 'Clique em Salvar aparência para aplicar no site público.',
          });
        },
        error: err => {
          this.messageService.add({
            severity: 'error',
            summary: 'Erro no upload',
            detail: err?.error?.messages?.[0] || 'Não foi possível enviar a logo.',
          });
        },
      });
  }

  removeLogo(): void {
    this.logoUrl = '';
  }

  saveAppearance(): void {
    if (this.savingAppearance) return;
    this.savingAppearance = true;
    this.mySiteService
      .updateAppearance({
        logoUrl: this.trimOrNull(this.logoUrl),
        primaryColor: this.trimOrNull(this.primaryColor),
        secondaryColor: this.trimOrNull(this.secondaryColor),
        tagline: this.trimOrNull(this.tagline),
        phone: this.trimOrNull(this.phone),
        email: this.trimOrNull(this.email),
        address: this.trimOrNull(this.address),
        businessHours: this.trimOrNull(this.businessHours),
        whatsapp: this.trimOrNull(this.whatsapp),
        instagramUrl: this.trimOrNull(this.instagramUrl),
        facebookUrl: this.trimOrNull(this.facebookUrl),
        linkedinUrl: this.trimOrNull(this.linkedinUrl),
        websiteUrl: this.trimOrNull(this.websiteUrl),
      })
      .pipe(finalize(() => (this.savingAppearance = false)))
      .subscribe({
        next: () => {
          this.messageService.add({
            severity: 'success',
            summary: 'Aparência salva',
            detail: 'Identidade visual, contato e redes sociais atualizados no site público.',
          });
        },
        error: err => {
          this.messageService.add({
            severity: 'error',
            summary: 'Erro ao salvar',
            detail: err?.error?.messages?.[0] || 'Verifique os campos informados (cores #RRGGBB e URLs http/https).',
          });
        },
      });
  }

  onBannerFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.uploadingBanner = true;
    this.imageService
      .upload(file)
      .pipe(finalize(() => (this.uploadingBanner = false)))
      .subscribe({
        next: res => {
          this.newBannerImageUrl = res.url;
        },
        error: err => {
          this.messageService.add({
            severity: 'error',
            summary: 'Erro no upload',
            detail: err?.error?.messages?.[0] || 'Não foi possível enviar a imagem do banner.',
          });
        },
      });
  }

  addBanner(): void {
    const img = this.newBannerImageUrl.trim();
    if (!img) {
      this.messageService.add({
        severity: 'warn',
        summary: 'Imagem obrigatória',
        detail: 'Envie ou informe a URL da imagem do banner antes de adicionar.',
      });
      return;
    }
    this.banners = [
      ...this.banners,
      {
        imageUrl: img,
        title: this.trimOrNull(this.newBannerTitle),
        linkUrl: this.trimOrNull(this.newBannerLink),
        sortOrder: this.banners.length,
        active: this.newBannerActive,
      },
    ];
    this.newBannerImageUrl = '';
    this.newBannerTitle = '';
    this.newBannerLink = '';
    this.newBannerActive = true;
  }

  moveBanner(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.banners.length) return;
    const copy = [...this.banners];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    this.banners = copy.map((b, idx) => ({ ...b, sortOrder: idx }));
  }

  removeBanner(index: number): void {
    this.banners = this.banners.filter((_, i) => i !== index).map((b, idx) => ({ ...b, sortOrder: idx }));
  }

  saveBanners(): void {
    if (this.savingBanners) return;
    this.savingBanners = true;
    this.mySiteService
      .updateBanners(
        this.banners.map(b => ({
          imageUrl: b.imageUrl.trim(),
          title: this.trimOrNull(b.title || ''),
          linkUrl: this.trimOrNull(b.linkUrl || ''),
          active: b.active,
        }))
      )
      .pipe(finalize(() => (this.savingBanners = false)))
      .subscribe({
        next: saved => {
          this.banners = saved;
          this.messageService.add({
            severity: 'success',
            summary: 'Banners salvos',
            detail: 'A lista de banners da página inicial foi atualizada.',
          });
        },
        error: err => {
          this.messageService.add({
            severity: 'error',
            summary: 'Erro ao salvar banners',
            detail: err?.error?.messages?.[0] || 'Verifique as URLs dos banners.',
          });
        },
      });
  }

  moveCategory(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.categories.length) return;
    const copy = [...this.categories];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    this.categories = copy.map((c, idx) => ({ ...c, sortOrder: idx }));
  }

  moveProduct(product: MySiteProductHighlight, delta: -1 | 1): void {
    const index = this.products.findIndex(p => p.productId === product.productId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= this.products.length) return;
    const copy = [...this.products];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    this.products = copy.map((p, idx) => ({ ...p, featuredOrder: idx }));
  }

  saveHighlights(): void {
    if (this.savingHighlights) return;
    this.savingHighlights = true;
    const catInputs = this.categories.map((c, idx) => ({
      id: c.id,
      featured: c.featured,
      sortOrder: idx,
    }));
    const prodInputs = this.products.map((p, idx) => ({
      id: p.productId,
      featured: p.featured,
      sortOrder: idx,
    }));
    this.mySiteService
      .updateHighlights(catInputs, prodInputs)
      .pipe(finalize(() => (this.savingHighlights = false)))
      .subscribe({
        next: res => {
          this.categories = res.categories;
          this.products = res.products;
          this.messageService.add({
            severity: 'success',
            summary: 'Destaques salvos',
            detail: 'Ordem das categorias e produtos em destaque atualizada no site público.',
          });
        },
        error: err => {
          this.messageService.add({
            severity: 'error',
            summary: 'Erro ao salvar destaques',
            detail: err?.error?.messages?.[0] || 'Não foi possível salvar os destaques.',
          });
        },
      });
  }

  private trimOrNull(val: string | null | undefined): string | null {
    const trimmed = (val ?? '').trim();
    return trimmed ? trimmed : null;
  }
}
