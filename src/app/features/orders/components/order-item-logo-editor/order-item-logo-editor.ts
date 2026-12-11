import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';

import { ImageService } from '../../../../shared/services/image.service';
import { OrderItemLogoPersonalization } from '../../services/order.service';
import {
  createWhiteBackgroundRemovedCanvas,
  DEFAULT_LOGO_TRANSFORM,
  exportComposedImageFile,
  isAcceptedLogoFile,
  LogoTransform,
  renderLogoComposition,
} from '../../utils/logo-canvas.util';

type DragMode = 'move' | 'scale' | 'rotate' | null;

const HANDLE_RADIUS = 8;
const ROTATE_HANDLE_OFFSET = 28;
const MIN_SCALE = 0.05;
const MAX_SCALE = 2.0;

@Component({
  selector: 'app-order-item-logo-editor',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonModule],
  templateUrl: './order-item-logo-editor.html',
  styleUrl: './order-item-logo-editor.scss',
})
export class OrderItemLogoEditor implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) variantId!: number;
  @Input() productLabel = '';
  @Input() initialPersonalization: OrderItemLogoPersonalization | null = null;

  @Output() confirmed = new EventEmitter<OrderItemLogoPersonalization | null>();
  @Output() cancelled = new EventEmitter<void>();

  @ViewChild('stageCanvas') canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

  loadingBase = true;
  loadingLogo = false;
  saving = false;
  errorMessage = '';

  baseImage: HTMLImageElement | null = null;
  originalLogoImage: HTMLImageElement | null = null;
  cutoutLogoCanvas: HTMLCanvasElement | null = null;

  selectedLogoFile: File | null = null;
  persistedLogoUrl: string | null = null;
  removeWhiteBg = false;

  transform: LogoTransform = { ...DEFAULT_LOGO_TRANSFORM };
  canvasWidth = 520;
  canvasHeight = 420;

  private readonly objectUrls: string[] = [];
  private dragMode: DragMode = null;
  private activePointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartTransform: LogoTransform = { ...DEFAULT_LOGO_TRANSFORM };
  private dragStartDistance = 1;
  private dragStartAngle = 0;

  constructor(private readonly imageService: ImageService) {}

  ngOnInit(): void {
    if (this.initialPersonalization) {
      this.persistedLogoUrl = this.initialPersonalization.logoImageUrl;
      this.removeWhiteBg = !!this.initialPersonalization.logoRemoveWhiteBg;
      this.transform = {
        posX: this.initialPersonalization.logoPosX ?? DEFAULT_LOGO_TRANSFORM.posX,
        posY: this.initialPersonalization.logoPosY ?? DEFAULT_LOGO_TRANSFORM.posY,
        scale: this.initialPersonalization.logoScale ?? DEFAULT_LOGO_TRANSFORM.scale,
        rotation: this.initialPersonalization.logoRotation ?? DEFAULT_LOGO_TRANSFORM.rotation,
      };
    }
    void this.loadInitialImages();
  }

  ngAfterViewInit(): void {
    this.redraw();
  }

  ngOnDestroy(): void {
    for (const url of this.objectUrls) {
      URL.revokeObjectURL(url);
    }
    this.objectUrls.length = 0;
  }

  get hasLogo(): boolean {
    return this.originalLogoImage !== null;
  }

  get scalePercent(): number {
    return Math.round(this.transform.scale * 100);
  }

  get rotationDegrees(): number {
    return Math.round(this.transform.rotation);
  }

  get canConfirm(): boolean {
    if (this.loadingBase || this.loadingLogo || this.saving || !this.baseImage) {
      return false;
    }
    // Allow confirming either a positioned logo or confirming removal when an initial personalization existed
    return this.hasLogo || this.initialPersonalization !== null;
  }

  triggerFilePicker(): void {
    if (this.saving) return;
    this.fileInputRef?.nativeElement.click();
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (!isAcceptedLogoFile(file)) {
      this.errorMessage = 'Selecione uma imagem PNG ou JPG válida.';
      return;
    }

    this.errorMessage = '';
    this.loadingLogo = true;
    try {
      const img = await this.loadImageFromBlob(file);
      this.originalLogoImage = img;
      this.selectedLogoFile = file;
      this.persistedLogoUrl = null;
      this.cutoutLogoCanvas = null;
      this.removeWhiteBg = false;
      this.transform = { ...DEFAULT_LOGO_TRANSFORM };
      this.redraw();
    } catch {
      this.errorMessage = 'Não foi possível ler a imagem selecionada. Verifique o arquivo.';
    } finally {
      this.loadingLogo = false;
    }
  }

  toggleRemoveWhiteBackground(): void {
    if (!this.originalLogoImage || this.saving) {
      return;
    }
    this.errorMessage = '';
    if (this.removeWhiteBg) {
      this.removeWhiteBg = false;
      this.redraw();
      return;
    }

    try {
      if (!this.cutoutLogoCanvas) {
        this.cutoutLogoCanvas = createWhiteBackgroundRemovedCanvas(this.originalLogoImage);
      }
      this.removeWhiteBg = true;
      this.redraw();
    } catch {
      this.errorMessage = 'Não foi possível remover o fundo branco desta imagem.';
    }
  }

  removeArtwork(): void {
    if (this.saving) return;
    this.originalLogoImage = null;
    this.cutoutLogoCanvas = null;
    this.selectedLogoFile = null;
    this.persistedLogoUrl = null;
    this.removeWhiteBg = false;
    this.transform = { ...DEFAULT_LOGO_TRANSFORM };
    this.errorMessage = '';
    this.redraw();
  }

  onScaleSliderChange(percent: number): void {
    const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, percent / 100));
    this.transform = { ...this.transform, scale: next };
    this.redraw();
  }

  onRotationSliderChange(degrees: number): void {
    const next = Math.max(-180, Math.min(180, degrees));
    this.transform = { ...this.transform, rotation: next };
    this.redraw();
  }

  resetRotation(): void {
    this.transform = { ...this.transform, rotation: 0 };
    this.redraw();
  }

  cancel(): void {
    if (this.saving) return;
    this.cancelled.emit();
  }

  async confirm(): Promise<void> {
    if (!this.canConfirm || !this.baseImage) {
      return;
    }

    if (!this.originalLogoImage) {
      this.confirmed.emit(null);
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    try {
      let logoUrl = this.persistedLogoUrl;
      if (this.selectedLogoFile) {
        const uploadedLogo = await firstValueFrom(this.imageService.upload(this.selectedLogoFile));
        logoUrl = uploadedLogo.url;
      }
      if (!logoUrl) {
        throw new Error('URL da arte original não disponível.');
      }

      const activeLogo = this.activeLogoSource!;
      const composedFile = await exportComposedImageFile(
        this.baseImage,
        activeLogo,
        this.originalLogoImage.naturalWidth,
        this.originalLogoImage.naturalHeight,
        this.transform,
      );
      const uploadedComposed = await firstValueFrom(this.imageService.upload(composedFile));

      this.confirmed.emit({
        composedImageUrl: uploadedComposed.url,
        logoImageUrl: logoUrl,
        logoPosX: roundMetric(this.transform.posX),
        logoPosY: roundMetric(this.transform.posY),
        logoScale: roundMetric(this.transform.scale),
        logoRotation: roundMetric(this.transform.rotation),
        logoRemoveWhiteBg: this.removeWhiteBg,
      });
    } catch {
      this.errorMessage = 'Não foi possível salvar a personalização da logo. Tente novamente.';
    } finally {
      this.saving = false;
    }
  }

  onPointerDown(event: PointerEvent): void {
    if (!this.originalLogoImage || !this.baseImage || this.saving) {
      return;
    }
    const point = this.canvasPoint(event);
    const hit = this.hitTestLogo(point.x, point.y);
    if (!hit) {
      return;
    }

    this.dragMode = hit;
    this.activePointerId = event.pointerId;
    this.dragStartX = point.x;
    this.dragStartY = point.y;
    this.dragStartTransform = { ...this.transform };

    const center = this.logoCenter();
    this.dragStartDistance = Math.max(8, Math.hypot(point.x - center.x, point.y - center.y));
    this.dragStartAngle = Math.atan2(point.y - center.y, point.x - center.x);

    const canvas = this.canvasRef?.nativeElement;
    canvas?.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.dragMode || event.pointerId !== this.activePointerId) {
      return;
    }
    const point = this.canvasPoint(event);
    const center = this.logoCenter();

    if (this.dragMode === 'move') {
      const dx = (point.x - this.dragStartX) / this.canvasWidth;
      const dy = (point.y - this.dragStartY) / this.canvasHeight;
      this.transform = {
        ...this.transform,
        posX: clamp(this.dragStartTransform.posX + dx, -0.25, 1.25),
        posY: clamp(this.dragStartTransform.posY + dy, -0.25, 1.25),
      };
    } else if (this.dragMode === 'scale') {
      const currentDistance = Math.max(8, Math.hypot(point.x - center.x, point.y - center.y));
      const ratio = currentDistance / this.dragStartDistance;
      this.transform = {
        ...this.transform,
        scale: clamp(this.dragStartTransform.scale * ratio, MIN_SCALE, MAX_SCALE),
      };
    } else if (this.dragMode === 'rotate') {
      const currentAngle = Math.atan2(point.y - center.y, point.x - center.x);
      const deltaDeg = ((currentAngle - this.dragStartAngle) * 180) / Math.PI;
      let next = this.dragStartTransform.rotation + deltaDeg;
      while (next > 180) next -= 360;
      while (next < -180) next += 360;
      this.transform = { ...this.transform, rotation: next };
    }

    this.redraw();
  }

  onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    const canvas = this.canvasRef?.nativeElement;
    canvas?.releasePointerCapture?.(event.pointerId);
    this.dragMode = null;
    this.activePointerId = null;
  }

  private get activeLogoSource(): HTMLImageElement | HTMLCanvasElement | null {
    if (!this.originalLogoImage) {
      return null;
    }
    return this.removeWhiteBg && this.cutoutLogoCanvas
      ? this.cutoutLogoCanvas
      : this.originalLogoImage;
  }

  private async loadInitialImages(): Promise<void> {
    this.loadingBase = true;
    this.errorMessage = '';
    try {
      const photoBlob = await firstValueFrom(this.imageService.fetchVariantPhoto(this.variantId));
      const baseImg = await this.loadImageFromBlob(photoBlob);
      this.baseImage = baseImg;
      this.computeStageDimensions(baseImg.naturalWidth, baseImg.naturalHeight);
    } catch {
      this.errorMessage = 'Não foi possível carregar a foto da variação para edição.';
      this.loadingBase = false;
      return;
    } finally {
      this.loadingBase = false;
    }

    if (this.persistedLogoUrl) {
      this.loadingLogo = true;
      try {
        const logoBlob = await firstValueFrom(this.imageService.fetchManagedContent(this.persistedLogoUrl));
        const logoImg = await this.loadImageFromBlob(logoBlob);
        this.originalLogoImage = logoImg;
        if (this.removeWhiteBg) {
          this.cutoutLogoCanvas = createWhiteBackgroundRemovedCanvas(logoImg);
        }
      } catch {
        this.errorMessage = 'Não foi possível restaurar a arte original salva. Você pode enviar uma nova logo.';
      } finally {
        this.loadingLogo = false;
      }
    }

    setTimeout(() => this.redraw());
  }

  private computeStageDimensions(naturalWidth: number, naturalHeight: number): void {
    const maxWidth = 540;
    const maxHeight = 420;
    const ratio = Math.min(maxWidth / Math.max(1, naturalWidth), maxHeight / Math.max(1, naturalHeight));
    this.canvasWidth = Math.max(220, Math.round(naturalWidth * ratio));
    this.canvasHeight = Math.max(220, Math.round(naturalHeight * ratio));
  }

  private loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      this.objectUrls.push(url);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Falha ao decodificar imagem'));
      img.src = url;
    });
  }

  private redraw(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.baseImage) {
      return;
    }
    if (canvas.width !== this.canvasWidth || canvas.height !== this.canvasHeight) {
      canvas.width = this.canvasWidth;
      canvas.height = this.canvasHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const activeLogo = this.activeLogoSource;
    const logoW = this.originalLogoImage?.naturalWidth ?? 0;
    const logoH = this.originalLogoImage?.naturalHeight ?? 0;

    renderLogoComposition(
      ctx,
      this.baseImage,
      this.canvasWidth,
      this.canvasHeight,
      activeLogo,
      logoW,
      logoH,
      this.transform,
    );

    if (activeLogo && logoW > 0 && logoH > 0) {
      this.drawSelectionOverlay(ctx, logoW, logoH);
    }
  }

  private drawSelectionOverlay(ctx: CanvasRenderingContext2D, logoW: number, logoH: number): void {
    const drawW = this.canvasWidth * this.transform.scale;
    const drawH = drawW * (logoH / logoW);
    const center = this.logoCenter();

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate((this.transform.rotation * Math.PI) / 180);

    // Dashed bounding box
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.setLineDash([]);

    // Rotation stem & handle
    ctx.beginPath();
    ctx.moveTo(0, -drawH / 2);
    ctx.lineTo(0, -drawH / 2 - ROTATE_HANDLE_OFFSET);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -drawH / 2 - ROTATE_HANDLE_OFFSET, HANDLE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4 proportional resize corner handles
    const corners = [
      [-drawW / 2, -drawH / 2],
      [drawW / 2, -drawH / 2],
      [drawW / 2, drawH / 2],
      [-drawW / 2, drawH / 2],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 5, cy - 5, 10, 10);
      ctx.strokeRect(cx - 5, cy - 5, 10, 10);
    }

    ctx.restore();
  }

  private hitTestLogo(x: number, y: number): DragMode {
    if (!this.originalLogoImage) {
      return null;
    }
    const drawW = this.canvasWidth * this.transform.scale;
    const drawH = drawW * (this.originalLogoImage.naturalHeight / this.originalLogoImage.naturalWidth);
    const center = this.logoCenter();

    // Transform pointer into logo-local coordinates
    const dx = x - center.x;
    const dy = y - center.y;
    const rad = (-this.transform.rotation * Math.PI) / 180;
    const localX = dx * Math.cos(rad) - dy * Math.sin(rad);
    const localY = dx * Math.sin(rad) + dy * Math.cos(rad);

    // Rotation handle
    const rotDist = Math.hypot(localX, localY - (-drawH / 2 - ROTATE_HANDLE_OFFSET));
    if (rotDist <= HANDLE_RADIUS + 8) {
      return 'rotate';
    }

    // Corner resize handles
    const corners = [
      [-drawW / 2, -drawH / 2],
      [drawW / 2, -drawH / 2],
      [drawW / 2, drawH / 2],
      [-drawW / 2, drawH / 2],
    ];
    for (const [cx, cy] of corners) {
      if (Math.hypot(localX - cx, localY - cy) <= 14) {
        return 'scale';
      }
    }

    // Inside logo bounding box -> move
    if (Math.abs(localX) <= drawW / 2 + 6 && Math.abs(localY) <= drawH / 2 + 6) {
      return 'move';
    }
    return null;
  }

  private logoCenter(): { x: number; y: number } {
    return {
      x: this.canvasWidth * this.transform.posX,
      y: this.canvasHeight * this.transform.posY,
    };
  }

  private canvasPoint(event: PointerEvent): { x: number; y: number } {
    const canvas = this.canvasRef!.nativeElement;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundMetric(value: number): number {
  return Math.round(value * 10000) / 10000;
}
