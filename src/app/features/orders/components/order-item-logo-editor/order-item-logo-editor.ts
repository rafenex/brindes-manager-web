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
  buildCustomizationElementsFromLegacy,
  createProcessedLogoCanvas,
  CustomizationElement,
  DEFAULT_LOGO_TRANSFORM,
  exportMultiElementComposedFile,
  getCustomizationElementBox,
  hitTestTopmostElement,
  isAcceptedLogoFile,
  LogoTextItem,
  LogoTransform,
  MAX_CUSTOMIZATION_IMAGES,
  MAX_CUSTOMIZATION_TEXTS,
  normalizeProductRotation,
  ProductRotation,
  RenderableImageSource,
  renderMultiElementComposition,
  resolveWhiteBgMode,
  rotateCustomizationElementsByStep90,
  rotatedDimensions,
  TEXT_COLOR_SWATCHES,
  WhiteBgRemovalMode,
} from '../../utils/logo-canvas.util';

type DragMode = 'move' | 'scale' | 'rotate' | null;

interface ImageElementAsset {
  originalImage: HTMLImageElement;
  backgroundCutoutCanvas: HTMLCanvasElement | null;
  allWhiteCutoutCanvas: HTMLCanvasElement | null;
  file: File | null;
  persistedUrl: string | null;
}

const HANDLE_RADIUS = 8;
const ROTATE_HANDLE_OFFSET = 28;
const MIN_SCALE = 0.05;
const MAX_SCALE = 2.0;
const MAX_LOGO_BYTES = 10 * 1024 * 1024;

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
  addMenuOpen = false;

  baseImage: HTMLImageElement | null = null;
  elements: CustomizationElement[] = [];
  selectedElementId: string | null = null;
  productRotation: ProductRotation = 0;

  readonly colorSwatches = TEXT_COLOR_SWATCHES;
  readonly maxImages = MAX_CUSTOMIZATION_IMAGES;
  readonly maxTexts = MAX_CUSTOMIZATION_TEXTS;
  canvasWidth = 520;
  canvasHeight = 420;

  private readonly imageAssets = new Map<string, ImageElementAsset>();
  private readonly objectUrls: string[] = [];
  private dragMode: DragMode = null;
  private activePointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartPosX = 0.5;
  private dragStartPosY = 0.5;
  private dragStartScale = 0.35;
  private dragStartFontSize = 0.055;
  private dragStartRotation = 0;
  private dragStartDistance = 1;
  private dragStartAngle = 0;

  constructor(private readonly imageService: ImageService) {}

  ngOnInit(): void {
    if (this.initialPersonalization) {
      this.productRotation = normalizeProductRotation(this.initialPersonalization.productRotation);
      this.elements = buildCustomizationElementsFromLegacy(this.initialPersonalization);
      if (this.elements.length > 0) {
        this.selectedElementId = this.elements[this.elements.length - 1].id;
      }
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

  get imageCount(): number {
    return this.elements.filter((el) => el.type === 'IMAGE').length;
  }

  get textCount(): number {
    return this.elements.filter((el) => el.type === 'TEXT').length;
  }

  get hasLogo(): boolean {
    return this.elements.some((el) => el.type === 'IMAGE' && this.imageAssets.has(el.id));
  }

  get hasTexts(): boolean {
    return this.elements.some((el) => el.type === 'TEXT' && (el.text || '').trim().length > 0);
  }

  get selectedElement(): CustomizationElement | null {
    if (!this.selectedElementId) {
      return null;
    }
    return this.elements.find((el) => el.id === this.selectedElementId) ?? null;
  }

  get isImageSelected(): boolean {
    return this.selectedElement?.type === 'IMAGE';
  }

  get isTextSelected(): boolean {
    return this.selectedElement?.type === 'TEXT';
  }

  get hasSelection(): boolean {
    return this.selectedElement !== null;
  }

  /** Compatibility helpers for existing tests and consumers */
  get selectedImageWhiteBgMode(): WhiteBgRemovalMode {
    const sel = this.selectedElement;
    if (!sel || sel.type !== 'IMAGE') {
      return 'NONE';
    }
    return resolveWhiteBgMode(sel.whiteBgMode, sel.removeWhiteBg);
  }

  get removeWhiteBg(): boolean {
    const target = this.getActiveImageElement();
    if (!target) {
      return false;
    }
    return resolveWhiteBgMode(target.whiteBgMode, target.removeWhiteBg) !== 'NONE';
  }

  get cutoutLogoCanvas(): HTMLCanvasElement | null {
    const target = this.getActiveImageElement();
    if (!target) {
      return null;
    }
    const asset = this.imageAssets.get(target.id);
    if (!asset) {
      return null;
    }
    const mode = resolveWhiteBgMode(target.whiteBgMode, target.removeWhiteBg);
    if (mode === 'BACKGROUND') {
      return asset.backgroundCutoutCanvas;
    }
    if (mode === 'ALL_WHITE') {
      return asset.allWhiteCutoutCanvas;
    }
    return null;
  }

  get transform(): LogoTransform {
    const target = this.getActiveImageElement();
    if (!target) {
      return { ...DEFAULT_LOGO_TRANSFORM };
    }
    return {
      posX: target.posX,
      posY: target.posY,
      scale: target.scale ?? DEFAULT_LOGO_TRANSFORM.scale,
      rotation: target.rotation ?? 0,
    };
  }

  get selectedSizeMin(): number {
    return this.isImageSelected ? 5 : 2;
  }

  get selectedSizeMax(): number {
    return this.isImageSelected ? 200 : 20;
  }

  get selectedSizeStep(): number {
    return this.isImageSelected ? 1 : 0.5;
  }

  get selectedSizeValue(): number {
    const sel = this.selectedElement;
    if (!sel) {
      return 0;
    }
    if (sel.type === 'IMAGE') {
      return Math.round((sel.scale ?? DEFAULT_LOGO_TRANSFORM.scale) * 100);
    }
    return Math.round((sel.fontSize ?? 0.055) * 1000) / 10;
  }

  get selectedRotationValue(): number {
    return Math.round(this.selectedElement?.rotation ?? 0);
  }

  get canConfirm(): boolean {
    return !this.loadingBase && !this.loadingLogo && !this.saving && this.baseImage !== null;
  }

  getElementLabel(el: CustomizationElement, index: number): string {
    if (el.type === 'IMAGE') {
      if (el.fileName?.trim()) {
        return el.fileName.trim();
      }
      const imgIndex = this.elements
        .slice(0, index + 1)
        .filter((item) => item.type === 'IMAGE').length;
      return `Imagem ${imgIndex}`;
    }
    const text = (el.text || '').trim();
    return text.length > 0 ? text : 'Texto vazio';
  }

  toggleAddMenu(): void {
    if (this.loadingBase || this.loadingLogo || this.saving) {
      return;
    }
    this.addMenuOpen = !this.addMenuOpen;
  }

  chooseAddImage(): void {
    this.addMenuOpen = false;
    if (this.imageCount >= this.maxImages) {
      this.errorMessage = `Limite máximo de ${this.maxImages} imagens por personalização.`;
      return;
    }
    this.errorMessage = '';
    this.fileInputRef?.nativeElement.click();
  }

  chooseAddText(): void {
    this.addMenuOpen = false;
    this.addCustomText();
  }

  selectElement(id: string): void {
    if (this.elements.some((el) => el.id === id)) {
      this.selectedElementId = id;
      this.redraw();
    }
  }

  removeElement(id: string): void {
    const idx = this.elements.findIndex((el) => el.id === id);
    if (idx < 0) {
      return;
    }
    this.elements.splice(idx, 1);
    this.imageAssets.delete(id);
    if (this.selectedElementId === id) {
      this.selectedElementId = this.elements.length > 0
        ? this.elements[Math.min(idx, this.elements.length - 1)].id
        : null;
    }
    this.errorMessage = '';
    this.redraw();
  }

  removeSelectedElement(): void {
    if (this.selectedElementId) {
      this.removeElement(this.selectedElementId);
    }
  }

  /** Compatibility helper: removes all artwork elements */
  removeArtwork(): void {
    this.elements = [];
    this.imageAssets.clear();
    this.selectedElementId = null;
    this.errorMessage = '';
    this.redraw();
  }

  addCustomText(): void {
    if (this.textCount >= this.maxTexts) {
      this.errorMessage = `Limite máximo de ${this.maxTexts} textos por personalização.`;
      return;
    }
    const offset = (this.textCount % 5) * 0.06;
    const id = `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next: CustomizationElement = {
      id,
      type: 'TEXT',
      text: 'Seu texto',
      posX: 0.5,
      posY: Math.min(0.88, 0.72 + offset),
      fontSize: 0.055,
      color: '#111827',
      rotation: 0,
    };
    this.elements.push(next);
    this.selectedElementId = id;
    this.errorMessage = '';
    this.redraw();
  }

  updateSelectedTextContent(value: string): void {
    const sel = this.selectedElement;
    if (!sel || sel.type !== 'TEXT') {
      return;
    }
    sel.text = (value ?? '').slice(0, 120);
    this.redraw();
  }

  updateSelectedTextColor(color: string): void {
    const sel = this.selectedElement;
    if (!sel || sel.type !== 'TEXT') {
      return;
    }
    sel.color = color || '#111827';
    this.redraw();
  }

  toggleRemoveWhite(): void {
    const target = this.getActiveImageElement();
    if (!target) {
      return;
    }
    const current = resolveWhiteBgMode(target.whiteBgMode, target.removeWhiteBg);
    const nextMode: WhiteBgRemovalMode = current === 'NONE' ? 'BACKGROUND' : 'NONE';
    this.setImageWhiteBgMode(target, nextMode);
  }

  toggleRemoveWhiteBackground(): void {
    this.toggleRemoveWhite();
  }

  onScaleSliderChange(percent: number): void {
    const target = this.getActiveImageElement();
    if (!target) {
      return;
    }
    const clamped = Math.max(5, Math.min(200, Number(percent) || 35));
    target.scale = clamped / 100;
    this.redraw();
  }

  onRotationSliderChange(deg: number): void {
    const target = this.getActiveImageElement();
    if (!target) {
      return;
    }
    const clamped = Math.max(-180, Math.min(180, Number(deg) || 0));
    target.rotation = clamped;
    this.redraw();
  }

  onSelectedSizeChange(value: number): void {
    const sel = this.selectedElement;
    if (!sel) {
      return;
    }
    if (sel.type === 'IMAGE') {
      const clamped = Math.max(5, Math.min(200, Number(value) || 35));
      sel.scale = clamped / 100;
    } else {
      const clamped = Math.max(2, Math.min(20, Number(value) || 5.5));
      sel.fontSize = clamped / 100;
    }
    this.redraw();
  }

  onSelectedRotationChange(value: number): void {
    const sel = this.selectedElement;
    if (!sel) {
      return;
    }
    sel.rotation = Math.max(-180, Math.min(180, Number(value) || 0));
    this.redraw();
  }

  resetSelectedRotation(): void {
    const sel = this.selectedElement;
    if (!sel) {
      return;
    }
    sel.rotation = 0;
    this.redraw();
  }

  centerSelectedElement(): void {
    const sel = this.selectedElement;
    if (!sel) {
      return;
    }
    sel.posX = 0.5;
    sel.posY = 0.5;
    this.redraw();
  }

  rotateProductLeft(): void {
    this.rotateProductBy(-1);
  }

  rotateProductRight(): void {
    this.rotateProductBy(1);
  }

  resetProductOrientation(): void {
    if (this.productRotation === 0) {
      return;
    }
    const stepsClockwise = ((360 - this.productRotation) / 90) % 4;
    for (let i = 0; i < stepsClockwise; i++) {
      this.rotateProductBy(1);
    }
  }

  private rotateProductBy(direction: 1 | -1): void {
    if (!this.baseImage) {
      return;
    }
    const oldDims = rotatedDimensions(
      this.baseImage.naturalWidth || 800,
      this.baseImage.naturalHeight || 800,
      this.productRotation,
    );
    this.elements = rotateCustomizationElementsByStep90(
      direction,
      oldDims.width,
      oldDims.height,
      this.elements,
    );
    this.productRotation = normalizeProductRotation(this.productRotation + (direction === 1 ? 90 : -90));
    this.syncCanvasDimensions();
    this.redraw();
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (this.imageCount >= this.maxImages) {
      this.errorMessage = `Limite máximo de ${this.maxImages} imagens por personalização.`;
      return;
    }
    if (!isAcceptedLogoFile(file)) {
      this.errorMessage = 'Formato inválido. Selecione uma imagem PNG ou JPG/JPEG.';
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      this.errorMessage = 'A imagem deve ter no máximo 10 MB.';
      return;
    }

    this.errorMessage = '';
    this.loadingLogo = true;
    try {
      const img = await this.loadBlobAsImage(file);
      const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const offset = (this.imageCount % 4) * 0.04;
      const newElement: CustomizationElement = {
        id,
        type: 'IMAGE',
        imageUrl: null,
        fileName: file.name || `imagem-${this.imageCount + 1}.png`,
        posX: Math.min(0.75, DEFAULT_LOGO_TRANSFORM.posX + offset),
        posY: Math.min(0.75, DEFAULT_LOGO_TRANSFORM.posY + offset),
        scale: DEFAULT_LOGO_TRANSFORM.scale,
        rotation: 0,
        removeWhiteBg: false,
        whiteBgMode: 'NONE',
      };
      this.imageAssets.set(id, {
        originalImage: img,
        backgroundCutoutCanvas: null,
        allWhiteCutoutCanvas: null,
        file,
        persistedUrl: null,
      });
      this.elements.push(newElement);
      this.selectedElementId = id;
      this.redraw();
    } catch {
      this.errorMessage = 'Não foi possível ler a imagem selecionada.';
    } finally {
      this.loadingLogo = false;
    }
  }

  onPointerDown(event: PointerEvent): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.baseImage) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const pt = this.getCanvasPoint(event, canvas);
    const imageSources = this.buildImageSourcesMap();

    // 1. Check handles of currently selected element first
    const selected = this.selectedElement;
    if (selected) {
      const selBox = getCustomizationElementBox(ctx, selected, canvas.width, canvas.height, imageSources);
      if (selBox) {
        const local = this.toLocalCoords(pt.x, pt.y, selBox.cx, selBox.cy, selBox.rotationRad);
        const halfW = selBox.width / 2;
        const halfH = selBox.height / 2;

        const rotHandleY = -(halfH + ROTATE_HANDLE_OFFSET);
        if (Math.hypot(local.x, local.y - rotHandleY) <= HANDLE_RADIUS + 5) {
          this.beginDrag(event, canvas, 'rotate', pt, selected, selBox);
          return;
        }

        const corners = [
          { x: -halfW, y: -halfH },
          { x: halfW, y: -halfH },
          { x: halfW, y: halfH },
          { x: -halfW, y: halfH },
        ];
        if (corners.some((c) => Math.hypot(local.x - c.x, local.y - c.y) <= HANDLE_RADIUS + 5)) {
          this.beginDrag(event, canvas, 'scale', pt, selected, selBox);
          return;
        }
      }
    }

    // 2. Hit-test all elements from top layer down to bottom
    const hit = hitTestTopmostElement(ctx, pt.x, pt.y, canvas.width, canvas.height, this.elements, imageSources);
    if (hit) {
      this.selectedElementId = hit.id;
      const box = getCustomizationElementBox(ctx, hit, canvas.width, canvas.height, imageSources);
      if (box) {
        this.beginDrag(event, canvas, 'move', pt, hit, box);
      }
      this.redraw();
      return;
    }

    // 3. Clicked empty space -> deselect
    if (this.selectedElementId !== null) {
      this.selectedElementId = null;
      this.redraw();
    }
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.dragMode || this.activePointerId !== event.pointerId) {
      return;
    }
    const canvas = this.canvasRef?.nativeElement;
    const sel = this.selectedElement;
    if (!canvas || !sel) {
      return;
    }

    const pt = this.getCanvasPoint(event, canvas);
    if (this.dragMode === 'move') {
      const dx = (pt.x - this.dragStartX) / canvas.width;
      const dy = (pt.y - this.dragStartY) / canvas.height;
      sel.posX = Math.max(0.02, Math.min(0.98, this.dragStartPosX + dx));
      sel.posY = Math.max(0.02, Math.min(0.98, this.dragStartPosY + dy));
      this.redraw();
      return;
    }

    const centerX = canvas.width * sel.posX;
    const centerY = canvas.height * sel.posY;

    if (this.dragMode === 'scale') {
      const dist = Math.max(8, Math.hypot(pt.x - centerX, pt.y - centerY));
      const ratio = dist / Math.max(8, this.dragStartDistance);
      if (sel.type === 'IMAGE') {
        sel.scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, this.dragStartScale * ratio));
      } else {
        sel.fontSize = Math.max(0.02, Math.min(0.20, this.dragStartFontSize * ratio));
      }
      this.redraw();
      return;
    }

    if (this.dragMode === 'rotate') {
      const angle = Math.atan2(pt.y - centerY, pt.x - centerX);
      const deltaDeg = ((angle - this.dragStartAngle) * 180) / Math.PI;
      let nextDeg = this.dragStartRotation + deltaDeg;
      while (nextDeg > 180) nextDeg -= 360;
      while (nextDeg < -180) nextDeg += 360;
      sel.rotation = Math.round(nextDeg);
      this.redraw();
    }
  }

  onPointerUp(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) {
      return;
    }
    const canvas = this.canvasRef?.nativeElement;
    if (canvas && canvas.hasPointerCapture?.(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }
    this.dragMode = null;
    this.activePointerId = null;
  }

  async confirm(): Promise<void> {
    if (!this.baseImage || this.saving) {
      return;
    }

    const validElements = this.elements.filter((el) => {
      if (el.type === 'IMAGE') {
        return this.imageAssets.has(el.id);
      }
      return (el.text || '').trim().length > 0;
    });

    if (validElements.length === 0) {
      this.confirmed.emit(null);
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    try {
      const persistedElements: CustomizationElement[] = [];

      for (const el of validElements) {
        if (el.type === 'IMAGE') {
          const asset = this.imageAssets.get(el.id)!;
          let url = asset.persistedUrl;
          if (!url && asset.file) {
            const uploaded = await firstValueFrom(this.imageService.upload(asset.file, { scope: 'private' }));
            url = uploaded.url;
            asset.persistedUrl = url;
          }
          if (!url) {
            throw new Error('Falha ao enviar uma das imagens da personalização.');
          }
          const mode = resolveWhiteBgMode(el.whiteBgMode, el.removeWhiteBg);
          persistedElements.push({
            id: el.id,
            type: 'IMAGE',
            imageUrl: url,
            fileName: el.fileName ?? asset.file?.name ?? null,
            posX: Number(el.posX.toFixed(4)),
            posY: Number(el.posY.toFixed(4)),
            scale: Number((el.scale ?? DEFAULT_LOGO_TRANSFORM.scale).toFixed(4)),
            rotation: Number((el.rotation ?? 0).toFixed(2)),
            removeWhiteBg: mode !== 'NONE',
            whiteBgMode: mode,
          });
        } else {
          persistedElements.push({
            id: el.id,
            type: 'TEXT',
            text: (el.text || '').trim().slice(0, 120),
            posX: Number(el.posX.toFixed(4)),
            posY: Number(el.posY.toFixed(4)),
            fontSize: Number((el.fontSize ?? 0.055).toFixed(4)),
            color: el.color || '#111827',
            rotation: Number((el.rotation ?? 0).toFixed(2)),
          });
        }
      }

      const imageSources = this.buildImageSourcesMap();
      const composedFile = await exportMultiElementComposedFile(
        this.baseImage,
        persistedElements,
        imageSources,
        'item-logo-composto.png',
        this.productRotation,
      );
      const uploadedComposed = await firstValueFrom(this.imageService.upload(composedFile, { scope: 'private' }));

      const firstImage = persistedElements.find((el) => el.type === 'IMAGE') ?? null;
      const derivedTexts: LogoTextItem[] = persistedElements
        .filter((el) => el.type === 'TEXT')
        .map((el) => ({
          id: el.id,
          text: el.text || '',
          posX: el.posX,
          posY: el.posY,
          fontSize: el.fontSize ?? 0.055,
          color: el.color || '#111827',
          rotation: el.rotation ?? 0,
        }));

      const firstMode = firstImage
        ? resolveWhiteBgMode(firstImage.whiteBgMode, firstImage.removeWhiteBg)
        : 'NONE';

      this.confirmed.emit({
        composedImageUrl: uploadedComposed.url,
        logoImageUrl: firstImage?.imageUrl ?? null,
        logoPosX: firstImage ? firstImage.posX : 0.5,
        logoPosY: firstImage ? firstImage.posY : 0.5,
        logoScale: firstImage ? (firstImage.scale ?? 0.35) : 0.35,
        logoRotation: firstImage ? firstImage.rotation : 0,
        logoRemoveWhiteBg: firstMode !== 'NONE',
        logoWhiteBgMode: firstMode,
        customTexts: derivedTexts,
        productRotation: this.productRotation,
        customizationElements: persistedElements,
      });
    } catch {
      this.errorMessage = 'Não foi possível salvar a personalização. Tente novamente.';
    } finally {
      this.saving = false;
    }
  }

  cancel(): void {
    this.cancelled.emit();
  }

  private getActiveImageElement(): CustomizationElement | null {
    if (this.selectedElement?.type === 'IMAGE') {
      return this.selectedElement;
    }
    return this.elements.find((el) => el.type === 'IMAGE') ?? null;
  }

  private setImageWhiteBgMode(el: CustomizationElement, mode: WhiteBgRemovalMode): void {
    const asset = this.imageAssets.get(el.id);
    if (!asset) {
      return;
    }
    el.whiteBgMode = mode;
    el.removeWhiteBg = mode !== 'NONE';
    if (mode === 'BACKGROUND' && !asset.backgroundCutoutCanvas) {
      asset.backgroundCutoutCanvas = createProcessedLogoCanvas(asset.originalImage, 'BACKGROUND');
    } else if (mode === 'ALL_WHITE' && !asset.allWhiteCutoutCanvas) {
      asset.allWhiteCutoutCanvas = createProcessedLogoCanvas(asset.originalImage, 'ALL_WHITE');
    }
    this.redraw();
  }

  private async loadInitialImages(): Promise<void> {
    this.loadingBase = true;
    this.errorMessage = '';
    try {
      const baseBlob = await firstValueFrom(this.imageService.fetchVariantPhoto(this.variantId));
      this.baseImage = await this.loadBlobAsImage(baseBlob);
      this.syncCanvasDimensions();
    } catch {
      this.errorMessage = 'Não foi possível carregar a foto da variação para personalização.';
      this.loadingBase = false;
      return;
    }
    this.loadingBase = false;
    this.redraw();

    const imageElements = this.elements.filter((el) => el.type === 'IMAGE' && !!el.imageUrl);
    if (imageElements.length > 0) {
      this.loadingLogo = true;
      try {
        for (const el of imageElements) {
          const logoBlob = await firstValueFrom(this.imageService.fetchManagedContent(el.imageUrl!));
          const img = await this.loadBlobAsImage(logoBlob);
          const mode = resolveWhiteBgMode(el.whiteBgMode, el.removeWhiteBg);
          const asset: ImageElementAsset = {
            originalImage: img,
            backgroundCutoutCanvas: mode === 'BACKGROUND' ? createProcessedLogoCanvas(img, 'BACKGROUND') : null,
            allWhiteCutoutCanvas: mode === 'ALL_WHITE' ? createProcessedLogoCanvas(img, 'ALL_WHITE') : null,
            file: null,
            persistedUrl: el.imageUrl!,
          };
          this.imageAssets.set(el.id, asset);
        }
      } catch {
        this.errorMessage = 'Não foi possível restaurar todas as imagens originais. Você pode enviá-las novamente.';
      } finally {
        this.loadingLogo = false;
      }
    }

    this.redraw();
  }

  private syncCanvasDimensions(): void {
    if (!this.baseImage) {
      return;
    }
    const maxW = 540;
    const maxH = 440;
    const dims = rotatedDimensions(
      this.baseImage.naturalWidth || 800,
      this.baseImage.naturalHeight || 800,
      this.productRotation,
    );
    const ratio = Math.min(maxW / dims.width, maxH / dims.height);
    this.canvasWidth = Math.max(200, Math.round(dims.width * ratio));
    this.canvasHeight = Math.max(200, Math.round(dims.height * ratio));
  }

  private buildImageSourcesMap(): Map<string, RenderableImageSource> {
    const map = new Map<string, RenderableImageSource>();
    for (const el of this.elements) {
      if (el.type !== 'IMAGE') {
        continue;
      }
      const asset = this.imageAssets.get(el.id);
      if (!asset) {
        continue;
      }
      const mode = resolveWhiteBgMode(el.whiteBgMode, el.removeWhiteBg);
      const source =
        mode === 'BACKGROUND' && asset.backgroundCutoutCanvas
          ? asset.backgroundCutoutCanvas
          : mode === 'ALL_WHITE' && asset.allWhiteCutoutCanvas
            ? asset.allWhiteCutoutCanvas
            : asset.originalImage;
      map.set(el.id, {
        source,
        width: asset.originalImage.naturalWidth,
        height: asset.originalImage.naturalHeight,
      });
    }
    return map;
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

    const imageSources = this.buildImageSourcesMap();
    renderMultiElementComposition(
      ctx,
      this.baseImage,
      canvas.width,
      canvas.height,
      this.elements,
      imageSources,
      this.productRotation,
    );

    const sel = this.selectedElement;
    if (sel) {
      const box = getCustomizationElementBox(ctx, sel, canvas.width, canvas.height, imageSources);
      if (box) {
        this.drawSelectionHandles(ctx, box.cx, box.cy, box.width, box.height, box.rotationRad);
      }
    }
  }

  private drawSelectionHandles(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    width: number,
    height: number,
    rotationRad: number,
  ): void {
    const halfW = width / 2;
    const halfH = height / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotationRad);

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-halfW, -halfH, width, height);
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.moveTo(0, -halfH);
    ctx.lineTo(0, -(halfH + ROTATE_HANDLE_OFFSET));
    ctx.stroke();

    const corners = [
      { x: -halfW, y: -halfH },
      { x: halfW, y: -halfH },
      { x: halfW, y: halfH },
      { x: -halfW, y: halfH },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, HANDLE_RADIUS - 1, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, -(halfH + ROTATE_HANDLE_OFFSET), HANDLE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#2563eb';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  private beginDrag(
    event: PointerEvent,
    canvas: HTMLCanvasElement,
    mode: Exclude<DragMode, null>,
    pt: { x: number; y: number },
    el: CustomizationElement,
    box: { cx: number; cy: number },
  ): void {
    this.dragMode = mode;
    this.activePointerId = event.pointerId;
    this.dragStartX = pt.x;
    this.dragStartY = pt.y;
    this.dragStartPosX = el.posX;
    this.dragStartPosY = el.posY;
    this.dragStartScale = el.scale ?? DEFAULT_LOGO_TRANSFORM.scale;
    this.dragStartFontSize = el.fontSize ?? 0.055;
    this.dragStartRotation = el.rotation ?? 0;
    this.dragStartDistance = Math.hypot(pt.x - box.cx, pt.y - box.cy);
    this.dragStartAngle = Math.atan2(pt.y - box.cy, pt.x - box.cx);
    canvas.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }

  private getCanvasPoint(event: PointerEvent, canvas: HTMLCanvasElement): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  private toLocalCoords(x: number, y: number, cx: number, cy: number, rotationRad: number): { x: number; y: number } {
    const dx = x - cx;
    const dy = y - cy;
    const cos = Math.cos(-rotationRad);
    const sin = Math.sin(-rotationRad);
    return {
      x: dx * cos - dy * sin,
      y: dx * sin + dy * cos,
    };
  }

  private loadBlobAsImage(blob: Blob): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      this.objectUrls.push(url);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = url;
    });
  }
}
