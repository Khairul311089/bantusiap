import LegalPage from '../legal-page';
import { TERMS_SECTIONS, TERMS_VERSION } from '../../lib/terms';
export const metadata = { title: 'Syarat dan Ketentuan — BantuSiap' };
export default function TermsPage() {
  return (
    <LegalPage
      eyebrow={`Syarat partisipasi · versi ${TERMS_VERSION}`}
      title="Kesepakatan yang jelas untuk kerja yang saling menghargai."
      intro="Baca aturan sebelum mendaftar atau memberikan persetujuan. Dukungan pengembangan bersifat opsional; hak pengguna serta kewajiban pengelola tetap berlaku."
      sections={TERMS_SECTIONS}
    />
  );
}
