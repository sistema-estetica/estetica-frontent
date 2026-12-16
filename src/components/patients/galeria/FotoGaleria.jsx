import React from 'react';
import { GaleriaArquivoImage } from '../GaleriaArquivoImage.jsx';
import { GaleriaMapaThumb } from './GaleriaMapaThumb.jsx';
import { temMarcacoes } from './galeriaAba.js';

/** Foto da galeria: com as marcações do mapa (se houver e estiverem ligadas) ou a foto limpa. */
export function FotoGaleria({ foto, pacienteId, marcacoes = true, density = 'thumb', imgClassName = 'h-full w-full object-cover' }) {
  if (marcacoes && temMarcacoes(foto)) {
    return (
      <GaleriaMapaThumb
        url={foto.url}
        mapaOverlay={foto.mapaOverlay}
        alt=""
        className="h-full w-full"
        density={density}
        pacienteId={pacienteId}
        fotoId={foto.serverId}
      />
    );
  }
  return (
    <GaleriaArquivoImage
      url={foto.url}
      alt=""
      className="h-full w-full"
      imgClassName={imgClassName}
      pacienteId={pacienteId}
      fotoId={foto.serverId}
    />
  );
}

export default FotoGaleria;
