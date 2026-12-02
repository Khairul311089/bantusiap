import { MessageCircle, Phone } from 'lucide-react';
import { normalizeContactPhone, whatsappLink } from '../lib/contact';

export default function ContactActions({
  phone,
  message,
}: {
  phone: string | null;
  message: string;
}) {
  const normalized = normalizeContactPhone(phone);
  const whatsapp = whatsappLink(phone, message);
  if (!normalized || !whatsapp)
    return <p className="small muted">Nomor WhatsApp belum ditambahkan.</p>;
  return (
    <div className="contact-actions">
      <p>
        <strong>{normalized}</strong>
      </p>
      <div className="actions">
        <a
          className="button primary"
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
        >
          <MessageCircle size={17} aria-hidden="true" /> Buka WhatsApp
        </a>
        <a className="button" href={`tel:${normalized}`}>
          <Phone size={17} aria-hidden="true" /> Telepon
        </a>
      </div>
      <p className="small muted">
        Nomor diisi oleh pemilik akun dan belum diverifikasi dengan OTP. Pesan
        WhatsApp dikirim sendiri setelah aplikasi WhatsApp terbuka.
      </p>
    </div>
  );
}
