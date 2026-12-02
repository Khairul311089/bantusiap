'use client';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import Image from 'next/image';
import { Camera, Trash2, Upload, X } from 'lucide-react';
import ProfileAvatar from './profile-avatar';

export default function ProfilePhotoEditor({
  userId,
  name,
  version,
  onSaved,
}: {
  userId: string;
  name: string;
  version?: string | null;
  onSaved: (version: string | null) => void;
}) {
  const [selection, setSelection] = useState<{
    file: File;
    url: string;
  } | null>(null);
  const file = selection?.file || null;
  const preview = selection?.url || null;
  const previewUrl = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  useEffect(() => {
    return () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    };
  }, []);
  function clearSelection() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setSelection(null);
    if (input.current) input.current.value = '';
  }
  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0];
    if (!next) return;
    setError('');
    setNotice('');
    setConfirmDelete(false);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type)) {
      clearSelection();
      setError('Pilih foto JPG, PNG, atau WebP.');
      return;
    }
    if (!next.size || next.size > 2 * 1024 * 1024) {
      clearSelection();
      setError('Ukuran foto maksimal 2 MB. Pilih foto yang lebih kecil.');
      return;
    }
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    const url = URL.createObjectURL(next);
    previewUrl.current = url;
    setSelection({ file: next, url });
  }
  async function save(remove = false) {
    if (inFlight.current || (!remove && !file)) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/avatar', {
        method: remove ? 'DELETE' : 'POST',
        credentials: 'same-origin',
        headers: remove ? undefined : { 'Content-Type': file!.type },
        body: remove ? undefined : file,
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          result?.error || 'Foto belum dapat diproses. Coba lagi.',
        );
      if (!result?.ok)
        throw new Error(
          'Hasil penyimpanan belum dapat dipastikan. Muat ulang profil.',
        );
      onSaved(result.avatar_version);
      clearSelection();
      setConfirmDelete(false);
      setNotice(remove ? 'Foto profil dihapus.' : 'Foto profil tersimpan.');
    } catch (e) {
      setError(
        e instanceof Error &&
          e.name !== 'TimeoutError' &&
          e.name !== 'TypeError'
          ? e.message
          : 'Koneksi terputus atau terlalu lama. Muat ulang untuk memeriksa foto, lalu coba lagi.',
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <section
      className="panel photo-editor"
      aria-labelledby="photo-title"
      aria-busy={busy}
    >
      <div className="photo-editor-preview">
        {preview ? (
          <Image
            unoptimized
            src={preview}
            alt="Pratinjau foto profil baru"
            width={96}
            height={96}
            onError={(event) => {
              if (event.currentTarget.src !== previewUrl.current) return;
              clearSelection();
              setError('Foto tidak dapat dibaca. Pilih foto lain.');
            }}
          />
        ) : (
          <ProfileAvatar userId={userId} name={name} version={version} large />
        )}
        <Camera size={18} className="photo-editor-camera" aria-hidden="true" />
      </div>
      <div className="photo-editor-content">
        <h3 id="photo-title">Foto profil</h3>
        <p className="small muted">
          Bantu orang lain mengenali Anda. Gunakan foto diri yang jelas.
        </p>
        <input
          ref={input}
          id="profile-photo-file"
          className="photo-file-input"
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Pilih foto profil"
          aria-describedby="photo-help"
          onChange={choose}
          disabled={busy}
        />
        <div className="actions">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            <Camera size={16} />
            {version || file ? 'Ganti foto' : 'Pilih foto'}
          </button>
          {file && (
            <>
              <button
                type="button"
                className="primary"
                onClick={() => void save()}
                disabled={busy}
              >
                <Upload size={16} />
                {busy ? 'Menyimpan…' : 'Simpan foto'}
              </button>
              <button
                type="button"
                className="quiet"
                onClick={clearSelection}
                disabled={busy}
              >
                <X size={16} />
                Batal
              </button>
            </>
          )}
          {version && !file && !confirmDelete && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                setConfirmDelete(true);
                setNotice('');
                setError('');
              }}
              disabled={busy}
            >
              <Trash2 size={16} />
              Hapus foto
            </button>
          )}
        </div>
        <p id="photo-help" className="small muted">
          JPG, PNG, atau WebP, maksimal 2 MB. Foto dipotong persegi dari tengah
          dan diperkecil otomatis. Foto yang disimpan dapat dilihat orang lain
          bersama profil atau sesi latihan Anda.
        </p>
        {file && (
          <p className="small">
            Pratinjau belum tersimpan. Tekan <strong>Simpan foto</strong> untuk
            menerapkan.
          </p>
        )}
        {confirmDelete && (
          <div className="photo-delete-confirm">
            <p>Hapus foto profil? Huruf awal nama akan tampil kembali.</p>
            <div className="actions">
              <button
                type="button"
                onClick={() => void save(true)}
                disabled={busy}
              >
                {busy ? 'Menghapus…' : 'Ya, hapus foto'}
              </button>
              <button
                type="button"
                className="quiet"
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
              >
                Batal hapus
              </button>
            </div>
          </div>
        )}
        {error && (
          <p className="photo-error" role="alert">
            {error}
          </p>
        )}
        {notice && <output className="photo-notice">{notice}</output>}
      </div>
    </section>
  );
}
