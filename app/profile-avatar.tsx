'use client';
import { useState } from 'react';
import Image from 'next/image';

export function avatarSource(userId: string, version?: string | null) {
  return version
    ? `/api/avatar?user=${encodeURIComponent(userId)}&v=${encodeURIComponent(version)}`
    : null;
}

export default function ProfileAvatar({
  userId,
  name,
  version,
  large = false,
}: {
  userId: string;
  name: string;
  version?: string | null;
  large?: boolean;
}) {
  const source = avatarSource(userId, version);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  return (
    <span className={'avatar' + (large ? ' large' : '')}>
      {source && failedSource !== source ? (
        <Image
          unoptimized
          src={source}
          alt={`Foto profil ${name}`}
          width={large ? 64 : 32}
          height={large ? 64 : 32}
          loading="lazy"
          onError={() => setFailedSource(source)}
        />
      ) : (
        <span aria-label={`Profil ${name}`}>
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}
