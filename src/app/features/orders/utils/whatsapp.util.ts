export function normalizeWhatsAppPhone(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits;
  }
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  customerName?: string | null,
  orderCode?: string | null,
): string | null {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) {
    return null;
  }
  const greeting = customerName?.trim() ? `Olá ${customerName.trim()}, tudo bem?` : 'Olá, tudo bem?';
  const ref = orderCode?.trim() ? `o orçamento #${orderCode.trim()}` : 'o orçamento enviado';
  const text = `${greeting} Passando para saber se conseguiu analisar ${ref}.`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}
