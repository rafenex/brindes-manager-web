import { finalize } from 'rxjs';
import { Component, OnInit, Optional } from '@angular/core';
import { MessageService } from 'primeng/api';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ProductForm } from '../../../products/pages/product-form/product-form';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TooltipModule } from 'primeng/tooltip';
import { TextareaModule } from 'primeng/textarea';

import {
  CustomerDropdown,
  CustomerRequest,
  CustomerService,
} from '../../../customers/services/customer.service';
import { CustomerForm } from '../../../customers/pages/customer-form/customer-form';

import { CreateProductRequest } from '../../../products/services/product.service';
import { CatalogList } from '../../../catalog/pages/catalog-list/catalog-list';
import { CatalogProduct, CatalogVariant } from '../../../catalog/services/catalog.service';

import {
  OrderItemLogoPersonalization,
  OrderItemOptionRequest,
  OrderItemRequest,
  CreateOrderRequest,
  OrderProductDraft,
  OrderRequest,
  OrderService,
  OrderStatus,
  saveOrderPdf,
} from '../../services/order.service';
import { buildWhatsAppUrl } from '../../utils/whatsapp.util';
import { OrderItemLogoEditor } from '../../components/order-item-logo-editor/order-item-logo-editor';
import { ManagedImageSrcDirective } from '../../../../shared/directives/managed-image-src.directive';
import { CurrencyPipe, DatePipe, registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';

registerLocaleData(localePt, 'pt-BR');

interface EditableQuantityOption {
  key: number;
  quantity: number | null;
  unitPrice: number | null;
  selected: boolean;
}

interface OrderItemRow extends Omit<OrderItemRequest, 'productId'> {
  key: number;
  productId: number | string;
  productLabel: string;
  variantImageUrl?: string | null;
  logoPersonalization?: OrderItemLogoPersonalization | null;
  quantityOptions?: OrderItemOptionRequest[] | null;
  saved?: boolean;
}

@Component({
  selector: 'app-order-form',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    DialogModule,
    ProductForm,
    CatalogList,
    CustomerForm,
    InputNumberModule,
    SelectModule,
    TextareaModule,
    TooltipModule,
    CurrencyPipe,
    DatePipe,
    OrderItemLogoEditor,
    ManagedImageSrcDirective,
  ],
  templateUrl: './order-form.html',
  styleUrl: './order-form.scss',
})
export class OrderForm implements OnInit {
  orderId: number | null = null;
  origin: 'MANUAL' | 'LOJA_INTEGRADA' | 'SITE_PROPRIO' = 'MANUAL';
  createdAt: string | null = null;
  original = '';
  orderCode: string | null = null;
  orderStatus: OrderStatus = 'BUDGET';
  customerPhone: string | null = null;
  customerDisplayName: string | null = null;
  sentAt: string | null = null;
  followUpDate: string | null = null;
  followUpCompletedAt: string | null = null;
  followUpDateInput = '';
  followUpBusy = false;
  followUpError = '';
  customerMessage: string | null = null;
  originalVisible = false;
  originalLoading = false;
  originalError = false;
  pdfLoading = false;

  get originLabel(): string {
    if (this.origin === 'SITE_PROPRIO') return 'Site próprio';
    if (this.origin === 'LOJA_INTEGRADA') return 'Loja Integrada';
    return 'Manual';
  }

  get hasOriginalRequest(): boolean {
    return this.origin === 'LOJA_INTEGRADA' || this.origin === 'SITE_PROPRIO';
  }

  get originalButtonLabel(): string {
    return this.origin === 'SITE_PROPRIO' ? 'Ver solicitação original' : 'Ver e-mail original';
  }

  get originalDialogHeader(): string {
    return this.origin === 'SITE_PROPRIO' ? 'Solicitação original' : 'E-mail original';
  }

  exportPdf(): void {
    const id = this.orderId;
    if (id === null || this.pdfLoading || this.loading || this.loadFailed || this.saving) return;
    this.pdfLoading = true;
    this.orderService.downloadPdf(id).pipe(finalize(() => this.pdfLoading = false)).subscribe({
      next: blob => saveOrderPdf(blob, id, this.orderCode),
      error: () => this.messages?.add({ severity: 'error', summary: 'Não foi possível baixar o PDF' }),
    });
  }

  openOriginal(): void {
    if (!this.orderId || this.originalLoading) return;
    this.originalVisible = true;
    this.originalLoading = true;
    this.originalError = false;
    this.orderService.original(this.orderId).pipe(finalize(() => this.originalLoading = false)).subscribe({
      next: ({ original }) => this.original = original,
      error: () => this.originalError = true,
    });
  }
  selectedCustomerAddress: string | null = null;
  customers: CustomerDropdown[] = [];
  readonly newCustomerOption = 'new-customer';
  customerDraft: CustomerRequest | null = null;
  customerDialog: Partial<CustomerRequest> | null = null;
  customerDialogVisible = false;
  customerFilter = '';
  customersReady = false;
  customersError = false;
  loading = false;
  saving = false;
  loadFailed = false;
  customersLoading = false;
  itemEditorVisible = false;
  catalogVisible = false;
  catalogReplacement: OrderItemRow | null = null;
  selectedProduct: { id: number; label: string; imageUrl: string | null } | null = null;
  editorLogoPersonalization: OrderItemLogoPersonalization | null = null;
  logoEditorVisible = false;
  logoEditorVariantId: number | null = null;
  logoEditorProductLabel = '';
  logoEditorInitial: OrderItemLogoPersonalization | null = null;
  logoEditorTargetRow: OrderItemRow | null = null;
  productLookupFailed = false;
  saveError = '';
  draftForm: Partial<CreateProductRequest> | null = null;
  draftVisible = false;
  draftCategories: string[] = [];
  readonly productDrafts = new Map<string, CreateProductRequest>();
  private nextDraftKey = 1;

  readonly form: FormGroup;
  readonly itemForm;

  customerOptions: {
    label: string;
    value: number | string;
    disabled: boolean;
  }[] = [];

  constructor(
    private readonly fb: FormBuilder,
    private readonly orderService: OrderService,
    private readonly customerService: CustomerService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    @Optional() private readonly messages?: MessageService,
  ) {
    this.form = this.fb.group({
      customerId: [null as number | string | null, Validators.required],
      notes: [''],
    });

    this.itemForm = this.fb.group({
      productId: this.fb.control<number | string | null>(null, Validators.required),
      quantity: this.fb.control<number | null>(1, [
        Validators.required,
        Validators.min(1),
        (control) => control.value === null || Number.isInteger(control.value) ? null : { integer: true },
      ]),
      unitPrice: this.fb.control<number | null>(null, Validators.min(0.01)),
      customDescription: this.fb.nonNullable.control('', Validators.maxLength(500)),
    });

    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.orderId = Number(id);
    }
  }

  ngOnInit(): void {
    this.loadCustomers();

    if (this.orderId) {
      this.loadOrder();
    }
  }

  editingItem: OrderItemRow | null = null;
  items: OrderItemRow[] = [];
  editorMessage = '';
  editorQuantityOptions: EditableQuantityOption[] = [];
  private nextItemKey = 1;
  private nextOptionKey = 1;

  private readonly emptyItem = {
    productId: null as number | string | null,
    quantity: 1 as number | null,
    unitPrice: null as number | null,
    customDescription: '',
  };

  private hasUnconfirmedChanges(): boolean {
    const current = this.itemForm.getRawValue();
    const initial = this.editingItem ?? this.emptyItem;
    const initialLogo = this.editingItem?.logoPersonalization ?? null;
    const logoChanged = JSON.stringify(this.editorLogoPersonalization) !== JSON.stringify(initialLogo);
    const initialOpts = this.editingItem?.quantityOptions ?? [];
    const currentOpts = this.editorQuantityOptions.map(({ quantity, unitPrice, selected }) => ({
      quantity, unitPrice, selected,
    }));
    const optionsChanged = JSON.stringify(currentOpts) !== JSON.stringify(initialOpts);
    return current.productId !== initial.productId || current.quantity !== initial.quantity ||
      current.unitPrice !== initial.unitPrice || current.customDescription !== initial.customDescription ||
      logoChanged || optionsChanged;
  }

  private canLeaveEditor(): boolean {
    if (this.hasUnconfirmedChanges()) {
      this.editorMessage = 'Confirme ou descarte as alterações do item antes de continuar.';
      return false;
    }
    return true;
  }

  openItemEditor(): void {
    if (this.loading || this.saving) return;
    this.resetItemEditor();
    this.itemEditorVisible = true;
  }

  resetItemEditor(): void {
    this.itemEditorVisible = false;
    this.editingItem = null;
    this.selectedProduct = null;
    this.editorLogoPersonalization = null;
    this.editorQuantityOptions = [];
    this.itemForm.reset(this.emptyItem);
    this.editorMessage = '';
    this.discardUnusedDrafts();
  }

  get hasMultipleEditorOptions(): boolean {
    return this.editorQuantityOptions.length > 1;
  }

  addQuantityOption(): void {
    if (this.saving || this.loading) return;
    if (this.editorQuantityOptions.length === 0) {
      const current = this.itemForm.getRawValue();
      this.editorQuantityOptions = [
        {
          key: this.nextOptionKey++,
          quantity: current.quantity ?? 1,
          unitPrice: current.unitPrice ?? null,
          selected: false,
        },
        {
          key: this.nextOptionKey++,
          quantity: null,
          unitPrice: null,
          selected: false,
        },
      ];
    } else {
      this.editorQuantityOptions = [
        ...this.editorQuantityOptions,
        {
          key: this.nextOptionKey++,
          quantity: null,
          unitPrice: null,
          selected: false,
        },
      ];
    }
    this.editorMessage = '';
  }

  removeQuantityOption(key: number): void {
    if (this.saving || this.loading) return;
    const remaining = this.editorQuantityOptions.filter((opt) => opt.key !== key);
    if (remaining.length <= 1) {
      const last = remaining[0];
      this.editorQuantityOptions = [];
      if (last) {
        this.itemForm.patchValue({
          quantity: last.quantity ?? 1,
          unitPrice: last.unitPrice ?? null,
        });
      }
    } else {
      this.editorQuantityOptions = remaining;
    }
    this.editorMessage = '';
  }

  toggleEditorOptionSelected(key: number): void {
    this.editorQuantityOptions = this.editorQuantityOptions.map((opt) => ({
      ...opt,
      selected: opt.key === key ? !opt.selected : false,
    }));
  }

  selectRowQuantityOption(item: OrderItemRow, optionIndex: number): void {
    if (this.saving || this.loading || !item.quantityOptions || item.quantityOptions.length <= 1) {
      return;
    }
    const updatedOptions = item.quantityOptions.map((opt, idx) => ({
      ...opt,
      selected: idx === optionIndex ? !opt.selected : false,
    }));
    const chosen = updatedOptions.find((opt) => opt.selected);
    this.items = this.items.map((row) =>
      row.key === item.key
        ? {
            ...row,
            quantityOptions: updatedOptions,
            quantity: chosen ? chosen.quantity : updatedOptions[0].quantity,
            unitPrice: chosen ? chosen.unitPrice : null,
          }
        : row,
    );
  }

  getOptionTotal(quantity: number | null, unitPrice: number | null): number | null {
    if (quantity === null || quantity < 1 || unitPrice === null) {
      return null;
    }
    return quantity * unitPrice;
  }

  confirmItem(): void {
    if (this.saving || this.loading) {
      return;
    }
    this.itemForm.markAllAsTouched();
    const { productId, customDescription } = this.itemForm.getRawValue();
    if (productId === null || this.itemForm.controls.productId.invalid || this.itemForm.controls.customDescription.invalid) {
      return;
    }

    let quantity: number;
    let unitPrice: number | null;
    let quantityOptions: OrderItemOptionRequest[] | null = null;

    if (this.editorQuantityOptions.length > 1) {
      const seen = new Set<number>();
      const normalized: OrderItemOptionRequest[] = [];
      for (const opt of this.editorQuantityOptions) {
        if (opt.quantity === null || !Number.isInteger(opt.quantity) || opt.quantity < 1) {
          this.editorMessage = 'Informe uma quantidade inteira a partir de 1 em todas as opções.';
          return;
        }
        if (opt.unitPrice !== null && opt.unitPrice < 0.01) {
          this.editorMessage = 'O preço unitário das opções deve ser de pelo menos R$ 0,01.';
          return;
        }
        if (seen.has(opt.quantity)) {
          this.editorMessage = 'Não repita a mesma quantidade nas opções alternativas.';
          return;
        }
        seen.add(opt.quantity);
        normalized.push({
          quantity: opt.quantity,
          unitPrice: opt.unitPrice,
          selected: opt.selected,
        });
      }
      quantityOptions = normalized;
      const chosen = normalized.find((opt) => opt.selected);
      quantity = chosen ? chosen.quantity : normalized[0].quantity;
      unitPrice = chosen ? chosen.unitPrice : null;
    } else {
      const raw = this.itemForm.getRawValue();
      if (this.itemForm.invalid || raw.quantity === null) {
        return;
      }
      quantity = raw.quantity;
      unitPrice = raw.unitPrice;
    }

    const values = {
      quantity,
      unitPrice,
      customDescription,
      quantityOptions,
      logoPersonalization: this.editorLogoPersonalization,
    };
    const editing = this.editingItem;
    if (editing) {
      this.items = this.items.map((item) => item.key === editing.key ? { ...item, ...values } : item);
    } else {
      const label = this.selectedProductLabel;
      if (!label) {
        this.editorMessage = 'Selecione um produto ativo.';
        return;
      }
      this.items = [...this.items, {
        key: this.nextItemKey++,
        productId,
        productLabel: label,
        variantImageUrl: this.selectedProduct?.id === productId ? this.selectedProduct.imageUrl : null,
        ...values,
      }];
    }
    this.resetItemEditor();
  }

  editItem(item: OrderItemRow): void {
    if (this.saving || this.loading || !this.canLeaveEditor()) {
      return;
    }
    this.editingItem = item;
    this.editorLogoPersonalization = item.logoPersonalization ? { ...item.logoPersonalization } : null;
    this.editorQuantityOptions = item.quantityOptions && item.quantityOptions.length > 1
      ? item.quantityOptions.map((opt) => ({
          key: this.nextOptionKey++,
          quantity: opt.quantity,
          unitPrice: opt.unitPrice,
          selected: !!opt.selected,
        }))
      : [];
    this.itemEditorVisible = true;
    const { productId, quantity, unitPrice, customDescription } = item;
    this.itemForm.reset({ productId, quantity, unitPrice, customDescription });
    this.editorMessage = '';
  }

  removeItem(key: number): void {
    if (this.saving || this.loading) {
      return;
    }
    this.items = this.items.filter((item) => item.key !== key);
    if (this.editingItem?.key === key) {
      this.resetItemEditor();
    }
    this.discardUnusedDrafts();
  }

  get selectedProductLabel(): string | null {
    const id = this.itemForm.controls.productId.value;
    if (typeof id === 'string') {
      const draft = this.productDrafts.get(id);
      return draft ? `${draft.reference} - ${draft.name}` : null;
    }
    return this.selectedProduct?.id === id ? this.selectedProduct.label : null;
  }

  canReplaceProduct(item: OrderItemRow): boolean {
    return this.productLookupFailed && !item.saved && typeof item.productId === 'number';
  }

  openCatalog(replacement: OrderItemRow | null = null): void {
    if (this.saving || this.loading || (replacement && !this.canLeaveEditor())) return;
    this.catalogReplacement = replacement;
    this.catalogVisible = true;
  }

  selectCatalogVariant({ product, variant }: { product: CatalogProduct; variant: CatalogVariant }): void {
    if (!product.active || !variant.active) return;
    const name = variant.name ?? product.name ?? product.reference;
    const label = this.productLabel(variant.reference, name);
    const imageUrl = variant.imageUrl ?? variant.imageUrls?.[0] ?? product.imageUrls?.[0] ?? null;
    const replacement = this.catalogReplacement;
    if (replacement) {
      if (this.editingItem?.key === replacement.key) this.resetItemEditor();
      this.items = this.items.map(row => row.key === replacement.key
        ? { ...row, productId: variant.id, productLabel: label, variantImageUrl: imageUrl, logoPersonalization: null } : row);
    } else {
      this.selectedProduct = { id: variant.id, label, imageUrl };
      this.editorLogoPersonalization = null;
      this.itemForm.patchValue({ productId: variant.id, unitPrice: variant.salePrice });
      this.discardUnusedDrafts();
    }
    this.catalogVisible = false;
  }

  canApplyLogo(item: OrderItemRow): boolean {
    return typeof item.productId === 'number' && !!item.variantImageUrl;
  }

  get currentEditorVariantId(): number | null {
    const id = this.editingItem ? this.editingItem.productId : this.itemForm.controls.productId.value;
    return typeof id === 'number' ? id : null;
  }

  get currentEditorVariantImageUrl(): string | null {
    if (this.editingItem) {
      return this.editingItem.variantImageUrl ?? null;
    }
    const id = this.itemForm.controls.productId.value;
    return this.selectedProduct?.id === id ? this.selectedProduct.imageUrl : null;
  }

  get currentEditorPreviewUrl(): string | null {
    return this.editorLogoPersonalization?.composedImageUrl ?? this.currentEditorVariantImageUrl;
  }

  openLogoEditorForEditorItem(): void {
    const variantId = this.currentEditorVariantId;
    if (this.loading || this.saving || variantId === null || !this.currentEditorVariantImageUrl) {
      return;
    }
    this.logoEditorTargetRow = null;
    this.logoEditorVariantId = variantId;
    this.logoEditorProductLabel = this.editingItem?.productLabel ?? this.selectedProductLabel ?? '';
    this.logoEditorInitial = this.editorLogoPersonalization ? { ...this.editorLogoPersonalization } : null;
    this.logoEditorVisible = true;
  }

  openLogoEditorForRow(item: OrderItemRow): void {
    if (this.loading || this.saving || !this.canApplyLogo(item)) {
      return;
    }
    this.logoEditorTargetRow = item;
    this.logoEditorVariantId = item.productId as number;
    this.logoEditorProductLabel = item.productLabel;
    this.logoEditorInitial = item.logoPersonalization ? { ...item.logoPersonalization } : null;
    this.logoEditorVisible = true;
  }

  onLogoEditorConfirmed(personalization: OrderItemLogoPersonalization | null): void {
    const targetRow = this.logoEditorTargetRow;
    if (targetRow) {
      this.items = this.items.map(row =>
        row.key === targetRow.key ? { ...row, logoPersonalization: personalization } : row,
      );
      if (this.editingItem?.key === targetRow.key) {
        this.editorLogoPersonalization = personalization ? { ...personalization } : null;
      }
    } else {
      this.editorLogoPersonalization = personalization ? { ...personalization } : null;
    }
    this.closeLogoEditor();
  }

  closeLogoEditor(): void {
    this.logoEditorVisible = false;
    this.logoEditorVariantId = null;
    this.logoEditorProductLabel = '';
    this.logoEditorInitial = null;
    this.logoEditorTargetRow = null;
  }

  clearEditorLogo(): void {
    this.editorLogoPersonalization = null;
  }

  private productLabel(reference: string | null, name: string): string {
    return reference ? `${reference} - ${name}` : name;
  }

  selectProductDraft(key: string): void {
    if (!this.productDrafts.has(key)) return;
    this.itemForm.patchValue({ productId: key, unitPrice: null });
    this.discardUnusedDrafts();
    this.catalogVisible = false;
  }

  openProductDraft(name = ''): void {
    if (this.saving || this.loading || this.editingItem) {
      return;
    }
    this.catalogVisible = false;
    this.draftForm = { name: name.trim() };
    this.draftVisible = true;
  }

  confirmProductDraft(draft: CreateProductRequest): void {
    const key = `product-draft-${this.nextDraftKey++}`;
    this.productDrafts.set(key, draft);
    this.itemForm.controls.productId.setValue(key);
    this.discardUnusedDrafts();
    this.draftVisible = false;
  }

  private discardUnusedDrafts(): void {
    for (const key of this.productDrafts.keys()) {
      if (this.itemForm.controls.productId.value !== key && !this.items.some(item => item.productId === key)) {
        this.productDrafts.delete(key);
      }
    }
    this.draftCategories = Array.from(new Map(Array.from(this.productDrafts.values())
      .flatMap(draft => draft.newCategoryName ? [[draft.newCategoryName.toLowerCase(), draft.newCategoryName] as const] : []))
      .values());
  }

  loadCustomers(): void {
    this.customersReady = false;
    this.customersError = false;
    this.customersLoading = true;
    this.customerService.findAllDropdown().pipe(finalize(() => this.customersLoading = false)).subscribe({
      next: (customers) => {
        this.customers = customers;
        this.onCustomerChange(this.form.controls['customerId'].value);

        this.customersReady = true;
        this.refreshCustomerOptions();
      },
      error: () => {
        this.customersError = true;
      },
    });
  }

  private refreshCustomerOptions(): void {
    this.customerOptions = this.customers.map((customer) => ({
          label: customer.active
            ? customer.companyName
            : `${customer.companyName} (Inativo)`,
          value: customer.id,
          disabled: !customer.active,
    }));
    if (this.customerDraft) {
      this.customerOptions.push({
        label: `${this.customerDraft.companyName} (novo)`,
        value: this.newCustomerOption,
        disabled: false,
      });
    }
  }

  get canCreateCustomer(): boolean {
    const name = this.customerFilter.trim();
    return !this.orderId && !this.loading && this.customersReady && !!name && name.length <= 150 &&
      !this.customers.some(customer => customer.active &&
        customer.companyName.trim().toLowerCase() === name.toLowerCase());
  }

  openCustomerDialog(edit = false): void {
    if (this.orderId || this.loading || (!edit && !this.canCreateCustomer)) return;
    this.customerDialog = edit ? this.customerDraft : { companyName: this.customerFilter.trim() };
    this.customerDialogVisible = this.customerDialog !== null;
  }

  confirmCustomer(draft: CustomerRequest): void {
    this.customerDraft = draft;
    this.refreshCustomerOptions();
    this.form.controls['customerId'].setValue(this.newCustomerOption);
    this.onCustomerChange(this.newCustomerOption);
    this.customerDialogVisible = false;
  }

  loadOrder(): void {
    if (!this.orderId) {
      return;
    }

    this.loading = true;

    this.orderService.findById(this.orderId).subscribe({
      next: (order) => {
        this.origin = order.origin ?? 'MANUAL';
        this.orderCode = order.code ?? null;
        this.orderStatus = order.status;
        this.customerPhone = order.customerPhone ?? null;
        this.customerDisplayName = order.customerName || order.customerCompanyName || null;
        this.sentAt = order.sentAt ?? null;
        this.followUpDate = order.followUpDate ?? null;
        this.followUpCompletedAt = order.followUpCompletedAt ?? null;
        this.followUpDateInput = order.followUpDate ?? '';
        this.customerMessage = order.customerMessage?.trim() || null;
        this.createdAt = order.createdAt;
        this.form.patchValue({
          customerId: order.customerId,
          notes: order.notes ?? '',
        });
        this.onCustomerChange(order.customerId);
        this.items = order.items.map((item) => ({
          key: this.nextItemKey++,
          saved: true,
          productId: item.productId,
          productLabel: this.productLabel(item.productReference, item.productName),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          customDescription: item.customDescription ?? '',
          quantityOptions: item.quantityOptions && item.quantityOptions.length > 1
            ? item.quantityOptions.map((opt) => ({
                quantity: opt.quantity,
                unitPrice: opt.unitPrice,
                selected: !!opt.selected,
              }))
            : null,
          variantImageUrl: item.variantImageUrl ?? null,
          logoPersonalization: item.composedImageUrl && (
            item.logoImageUrl ||
            (item.customTexts && item.customTexts.length > 0) ||
            (item.customizationElements && item.customizationElements.length > 0)
          )
            ? {
                composedImageUrl: item.composedImageUrl,
                logoImageUrl: item.logoImageUrl ?? null,
                logoPosX: item.logoPosX ?? 0.5,
                logoPosY: item.logoPosY ?? 0.5,
                logoScale: item.logoScale ?? 0.35,
                logoRotation: item.logoRotation ?? 0,
                logoRemoveWhiteBg: !!item.logoRemoveWhiteBg,
                logoWhiteBgMode: item.logoWhiteBgMode ?? (item.logoRemoveWhiteBg ? 'BACKGROUND' : 'NONE'),
                customTexts: item.customTexts ?? [],
                productRotation: item.productRotation ?? 0,
                customizationElements: item.customizationElements ?? [],
              }
            : null,
        }));
        this.resetItemEditor();

        this.loading = false;
      },
      error: () => {
        this.loadFailed = true;
        this.saveError = 'Não foi possível carregar o pedido.';
        this.loading = false;
      },
    });
  }

  save(): void {
    if (this.saving || this.loadFailed || this.loading || this.catalogVisible || this.draftVisible || this.customerDialogVisible || this.logoEditorVisible || !this.canLeaveEditor() ||
      this.form.invalid || this.items.length === 0) {
      return;
    }

    const value = this.form.getRawValue();

    const customerId = value.customerId;
    if (typeof customerId !== 'number' &&
      (this.orderId || customerId !== this.newCustomerOption || !this.customerDraft)) {
      return;
    }

    const items: CreateOrderRequest['items'] = this.items.map(
      ({ productId, quantity, unitPrice, customDescription, quantityOptions, logoPersonalization }) => ({
        ...(typeof productId === 'number' ? { productId } : { productDraftKey: productId }),
        quantity,
        unitPrice,
        customDescription,
        ...(quantityOptions && quantityOptions.length > 1 ? { quantityOptions } : {}),
        ...(logoPersonalization ? {
          composedImageUrl: logoPersonalization.composedImageUrl,
          logoImageUrl: logoPersonalization.logoImageUrl,
          logoPosX: logoPersonalization.logoPosX,
          logoPosY: logoPersonalization.logoPosY,
          logoScale: logoPersonalization.logoScale,
          logoRotation: logoPersonalization.logoRotation,
          logoRemoveWhiteBg: logoPersonalization.logoRemoveWhiteBg,
          logoWhiteBgMode: logoPersonalization.logoWhiteBgMode ?? (logoPersonalization.logoRemoveWhiteBg ? 'BACKGROUND' : 'NONE'),
          customTexts: logoPersonalization.customTexts ?? [],
          productRotation: logoPersonalization.productRotation ?? 0,
          customizationElements: logoPersonalization.customizationElements ?? [],
        } : {}),
      }),
    );
    const customer = typeof customerId === 'number' ? { customerId } : { customerDraft: this.customerDraft! };
    const request: Omit<OrderRequest, 'customerId'> = {
      notes: value.notes ?? '',
      items,
      ...this.catalogForSave(),
    };
    this.saving = true;
    this.saveError = '';
    this.productLookupFailed = false;
    const save = this.orderId && typeof customerId === 'number'
      ? this.orderService.update(this.orderId, { ...request, customerId })
      : this.orderService.create({ ...request, ...customer });
    save.pipe(finalize(() => this.saving = false)).subscribe({
      next: () => {
        this.messages?.add({ severity: 'success', summary: 'Pedido salvo' });
        this.router.navigate(['/orders']);
      },
      error: (error: HttpErrorResponse) => {
        const messages = error.error?.messages;
        this.saveError = Array.isArray(messages) && messages.length ? messages.join(' ')
          : 'Não foi possível salvar o pedido.';
        this.productLookupFailed = error.status === 404;
      },
    });
  }

  private catalogForSave(): Pick<CreateOrderRequest, 'productDrafts' | 'categoryDrafts'> {
    const keys = new Set(this.items.map(item => item.productId));
    const categories = new Map<string, { key: string; name: string }>();
    const productDrafts: OrderProductDraft[] = [];
    for (const [key, draft] of this.productDrafts) {
      if (!keys.has(key)) {
        continue;
      }
      const { categoryId, newCategoryName, ...fields } = draft;
      if (categoryId !== undefined) {
        productDrafts.push({ key, ...fields, categoryId });
      } else {
        const nameKey = newCategoryName!.toLowerCase();
        const category = categories.get(nameKey) ?? { key: String(categories.size + 1), name: newCategoryName! };
        categories.set(nameKey, category);
        productDrafts.push({ key, ...fields, categoryDraftKey: category.key });
      }
    }
    return productDrafts.length ? { productDrafts, categoryDrafts: [...categories.values()] } : {};
  }

  get orderWhatsAppUrl(): string | null {
    return buildWhatsAppUrl(this.customerPhone, this.customerDisplayName, this.orderCode);
  }

  get orderStatusLabel(): string {
    const labels: Record<OrderStatus, string> = {
      BUDGET: 'Orçamento',
      SENT: 'Enviado',
      APPROVED: 'Aprovado',
      IN_PRODUCTION: 'Em produção',
      DELIVERED: 'Entregue',
      CANCELED: 'Cancelado',
      PAID: 'Pago',
    };
    return labels[this.orderStatus] ?? this.orderStatus;
  }

  saveFollowUp(markAsSent: boolean): void {
    const id = this.orderId;
    if (id === null || this.followUpBusy) return;
    if (!markAsSent && !this.followUpDateInput) {
      this.followUpError = 'Selecione uma data de retorno.';
      return;
    }
    this.followUpBusy = true;
    this.followUpError = '';
    this.orderService.updateFollowUp(id, {
      ...(markAsSent ? { markAsSent: true } : {}),
      ...(this.followUpDateInput ? { followUpDate: this.followUpDateInput } : {}),
    }).pipe(finalize(() => this.followUpBusy = false)).subscribe({
      next: (updated) => {
        this.orderStatus = updated.status;
        this.sentAt = updated.sentAt ?? null;
        this.followUpDate = updated.followUpDate ?? null;
        this.followUpCompletedAt = updated.followUpCompletedAt ?? null;
        this.followUpDateInput = updated.followUpDate ?? '';
        this.messages?.add({
          severity: 'success',
          summary: markAsSent ? 'Orçamento marcado como enviado' : 'Data de retorno atualizada',
        });
      },
      error: () => {
        this.followUpError = 'Não foi possível atualizar o acompanhamento do orçamento.';
      },
    });
  }

  completeOrderFollowUp(): void {
    const id = this.orderId;
    if (id === null || this.followUpBusy || !this.followUpDate) return;
    this.followUpBusy = true;
    this.followUpError = '';
    this.orderService.completeFollowUp(id)
      .pipe(finalize(() => this.followUpBusy = false))
      .subscribe({
        next: (updated) => {
          this.followUpCompletedAt = updated.followUpCompletedAt ?? null;
          this.messages?.add({ severity: 'success', summary: 'Retorno concluído' });
        },
        error: () => {
          this.followUpError = 'Não foi possível concluir o retorno.';
        },
      });
  }

  cancel(): void {
    this.router.navigate(['/orders']);
  }

  getItemTotal(item: OrderItemRow): number | null {
    if (item.quantityOptions && item.quantityOptions.length > 1) {
      const chosen = item.quantityOptions.find((opt) => opt.selected);
      if (!chosen || chosen.unitPrice === null) {
        return null;
      }
      return chosen.quantity * chosen.unitPrice;
    }
    return item.unitPrice === null ? null : item.quantity * item.unitPrice;
  }

  getOrderTotal(): number | null {
    if (!this.items.length) {
      return null;
    }

    let total = 0;
    for (const item of this.items) {
      const subtotal = this.getItemTotal(item);
      if (subtotal === null) {
        return null;
      }
      total += subtotal;
    }
    return total;
  }

  onCustomerChange(customerId: number | string | null): void {
    if (customerId !== this.newCustomerOption && this.customerDraft) {
      this.customerDraft = null;
      this.refreshCustomerOptions();
    }
    const customer = customerId === this.newCustomerOption ? this.customerDraft : this.customers.find(
      (customer) => customer.id === customerId,
    );

    if (!customer) {
      this.selectedCustomerAddress = null;
      return;
    }
    const text = (value?: string | null) => value?.trim() ?? '';
    const street = [text(customer.street), text(customer.number)].filter(Boolean).join(', ');
    const city = [text(customer.city), text(customer.state)].filter(Boolean).join('/');
    const rawCode = customer.postalCode ?? '';
    const code = /^[0-9]{8}$/.test(rawCode)
      ? `${rawCode.slice(0, 5)}-${rawCode.slice(5)}` : rawCode;
    this.selectedCustomerAddress = [street, text(customer.complement),
      text(customer.neighborhood), city, code ? `CEP ${code}` : '']
      .filter(Boolean).join(' — ') || null;
  }
}
