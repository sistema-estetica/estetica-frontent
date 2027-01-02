import React from 'react';
import { Image as ImageIcon, Loader2 } from 'lucide-react';
import {
  buildGaleriaArquivoFallbackPath,
  usePacienteGaleriaArquivoBlobUrl,
} from '../../hooks/usePacienteGaleriaArquivoBlobUrl.js';
import { ProtectedPatientMedia } from '../ui/ProtectedPatientMedia.jsx';

/** Miniatura ou preview: imagem da galeria no servidor (fetch autenticado + blob). */
export function GaleriaArquivoImage({
  url,
  alt = '',
  className = '',
  imgClassName = 'w-full h-full object-cover',
  pacienteId = null,
  fotoId = null,
}) {
  const fallback = buildGaleriaArquivoFallbackPath(pacienteId, fotoId);
  const { src, loading, error, onImgError } = usePacienteGaleriaArquivoBlobUrl(
    url,
    true,
    false,
    fallback,
  );

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-[#e2e8f0] text-[#94a3b8] ${className}`}>
        <ImageIcon className="w-8 h-8" strokeWidth={2} aria-hidden />
      </div>
    );
  }
  if (loading || !src) {
    return (
      <div className={`flex items-center justify-center bg-[#e6f7f5] ${className}`}>
        <Loader2 className="w-6 h-6 animate-spin text-[#00a88e]" aria-label="Carregando imagem" />
      </div>
    );
  }
  return (
    <ProtectedPatientMedia
      src={src}
      alt={alt}
      imgClassName={imgClassName}
      onError={onImgError}
    />
  );
}
