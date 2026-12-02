// Contact details are self-reported; formatting does not verify ownership.
export function normalizeContactPhone(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 40) return null;
  const input = value.trim();
  if (!/^\+?[\d\s()-]+$/.test(input)) return null;
  let digits = input.replace(/[\s()-]/g, '');
  if (digits.startsWith('08')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('+')) digits = digits.slice(1);
  else if (!digits.startsWith('62')) return null;
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  if (digits.startsWith('62') && !/^628\d{8,11}$/.test(digits)) return null;
  return '+' + digits;
}

export function whatsappLink(phone: unknown, message: string): string | null {
  const normalized = normalizeContactPhone(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized.slice(1)}?text=${encodeURIComponent(message)}`;
}
