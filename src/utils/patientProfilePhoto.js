/**
 * Foto de perfil: `fotoPerfilUrl` pode ser path na API (GET com X-Org-Id) ou URL presigned (R2) —
 * usePatientProfilePhotoSrc trata os dois casos.
 * Fallback: data URL em localStorage quando não há URL do servidor.
 */

/**
 * Redimensiona e comprime JPEG para caber no localStorage (~centenas de KB).
 * @param {File} file
 * @param {number} maxEdge px no maior lado
 * @param {number} quality 0..1
 */
export async function compressImageFileToJpegDataUrl(file, maxEdge = 480, quality = 0.86) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem.');
  }

  const drawToCanvas = (source) => {
    let w = source.width;
    let h = source.height;
    const scale = Math.min(1, maxEdge / Math.max(w, h, 1));
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível processar a imagem neste navegador.');
    ctx.drawImage(source, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  };

  try {
    const bitmap = await createImageBitmap(file);
    try {
      return drawToCanvas(bitmap);
    } finally {
      bitmap.close();
    }
  } catch {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        try {
          resolve(drawToCanvas(img));
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Não foi possível carregar a imagem.'));
      };
      img.src = objUrl;
    });
  }
}
