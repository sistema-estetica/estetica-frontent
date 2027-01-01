import React, { useCallback, useMemo } from 'react';
import ReactQuill from 'react-quill-new';
import DOMPurify from 'dompurify';
import { Shield } from 'lucide-react';
import { formatarCpf, formatarTelefone } from '../../utils/formatters';
import { normalizeTermHtml, replaceTermVariables } from '../../utils/replaceTermVariables';
import { normalizarEspacosHtml } from './modelosTermo.js';
import 'react-quill-new/dist/quill.snow.css';

const TOOLBAR_ID = 'termo-folha-toolbar';
const PLACEHOLDER_TITULO = 'Ex: Termo de Consentimento — Toxina Botulínica';

// Memoização module-level: referências estáveis entre renders (Quill re-inicializa se modules mudar).
const EDIT_MODULES = { toolbar: { container: `#${TOOLBAR_ID}` } };
const VIEW_MODULES = { toolbar: false };

/**
 * Folha A4 unificada dos termos (view/edit). A folha é o wrapper React
 * (.termo-folha); o Quill é apenas a área de texto dentro dela. Banner teal
 * e faixa de título ficam DENTRO do papel (papel timbrado). A única
 * diferença entre modos é a toolbar + editabilidade.
 *
 * No edit a toolbar fica FORA do canvas cinza (barra própria acima), mas
 * continua dentro deste componente para remontar junto com o Quill (key) —
 * evita pickers duplicados. `quillRef` expõe o ReactQuill ao pai (insert no cursor).
 *
 * `previaModelo`: leitura do modelo em Configurações, sem paciente nem
 * atendimento. Os campos ficam visíveis como no edit ([NOME DO PACIENTE]), em
 * vez de sumirem e deixarem buracos no texto.
 */
export function TermoFolha({
  editavel = false,
  previaModelo = false,
  titulo,
  conteudo,
  onChangeConteudo,
  onChangeTitulo,
  tituloError = false,
  pacienteCtx,
  clinicaCtx,
  profissionalCtx,
  procedimentoCtx,
  procedimentos,
  nomeProcedimento,
  quillRef,
}) {
  const tituloExibicao = titulo || 'Termo de Consentimento LGPD';

  const mostrarCampos = editavel || previaModelo;

  // Fallbacks para quando os contextos não são passados (ex: preview do manager)
  const clinica = clinicaCtx || {};
  const prof = profissionalCtx || {};
  const pac = pacienteCtx || {};

  const clinicaNome = String(clinica.nome || '').trim();
  const clinicaEndereco = String(clinica.endereco || '').trim();
  const clinicaTelefone = formatarTelefone(clinica.telefone);
  const profNome = String(prof.nome || '').trim();
  const profRegistro = formatarCpf(prof.cpf || prof.crm);
  const pacNome = String(pac.nome || pac.nomeCompleto || '').trim();
  const pacCpf = formatarCpf(pac.cpf);
  const pacTelefone = formatarTelefone(pac.telefone);

  const textoClinica = mostrarCampos
    ? `${clinicaNome || '[Nome da Clínica]'} — ${clinicaEndereco || '[Endereço da Clínica]'} — Contato: ${clinicaTelefone || '[Telefone da Clínica]'}`
    : [clinicaNome, clinicaEndereco, clinicaTelefone ? `Contato: ${clinicaTelefone}` : '']
        .filter(Boolean)
        .join(' — ');

  const textoProfissional = mostrarCampos
    ? `${profNome || '[Nome do Profissional]'} — Registro/CPF: ${profRegistro || '[CPF/CRM do Profissional]'}`
    : [profNome, profRegistro ? `Registro/CPF: ${profRegistro}` : '']
        .filter(Boolean)
        .join(' — ');

  const textoPaciente = mostrarCampos
    ? `${pacNome || '[Nome do Paciente]'} — CPF: ${pacCpf || '[CPF do Paciente]'} — Contato: ${pacTelefone || '[Telefone do Paciente]'}`
    : [pacNome, pacCpf ? `CPF: ${pacCpf}` : '', pacTelefone ? `Contato: ${pacTelefone}` : '']
        .filter(Boolean)
        .join(' — ');

  // View: placeholders substituídos (ou mantidos, na prévia do modelo) + sanitização. Edit: conteúdo cru (placeholders visíveis).
  const conteudoView = useMemo(() => {
    if (editavel) return '';
    const textoCru = normalizarEspacosHtml(conteudo).trim();
    const preservarHtml = /<\/?(p|div|ul|ol|li|h[1-6]|br)\b/i.test(textoCru);
    if (previaModelo) {
      const modelo = preservarHtml ? textoCru : normalizeTermHtml(textoCru);
      return DOMPurify.sanitize(modelo, { ADD_ATTR: ['class'] });
    }
    const substituido = replaceTermVariables(
      textoCru,
      {
        pac: pacienteCtx || {},
        clinica: clinicaCtx || {},
        prof: profissionalCtx || {},
        procedimento: procedimentoCtx,
        procedimentos,
        nomeProcedimento,
      },
      { omitirVazios: true, ...(preservarHtml ? { preservarHtml: true } : {}) }
    );
    return DOMPurify.sanitize(substituido, { ADD_ATTR: ['class'] });
  }, [
    editavel,
    previaModelo,
    conteudo,
    pacienteCtx,
    clinicaCtx,
    profissionalCtx,
    procedimentoCtx,
    procedimentos,
    nomeProcedimento,
  ]);

  const valorExibido = editavel ? conteudo : conteudoView;

  const handleQuillChange = useCallback(
    (val, _delta, origem) => {
      onChangeConteudo?.(normalizarEspacosHtml(val), origem);
    },
    [onChangeConteudo],
  );

  const folha = (
    <div className={editavel ? 'termo-folha termo-folha--edit' : 'termo-folha'}>
        {/* Cabeçalho de Qualificação (Teal Banner) — dentro do papel, full-bleed */}
        <div className="flex flex-col gap-3 bg-[#00a88e] px-5 py-3 sm:flex-row sm:items-center">
          <div className="flex shrink-0 items-center justify-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white shadow-sm">
              <Shield className="h-5 w-5" strokeWidth={2.5} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-white">
            {textoClinica ? (
              <div className="text-[11px] leading-snug">
                <span className="mr-1 font-bold text-emerald-100">CLÍNICA:</span>
                {textoClinica}
              </div>
            ) : null}
            {textoProfissional ? (
              <div className="text-[11px] leading-snug">
                <span className="mr-1 font-bold text-emerald-100">PROFISSIONAL:</span>
                {textoProfissional}
              </div>
            ) : null}
            {textoPaciente ? (
              <div className="text-[11px] leading-snug">
                <span className="mr-1 font-bold text-emerald-100">PACIENTE:</span>
                {textoPaciente}
              </div>
            ) : null}
          </div>
        </div>

        {/* Faixa de título — dentro do papel (campo editável que quebra linha no edit, texto puro no view) */}
        <div
          className={`bg-[#f0fdfa] px-6 py-4 text-center ${
            editavel && tituloError
              ? 'border-b-2 border-[#dc2626]'
              : 'border-b border-[#e2e8f0]'
          }`}
        >
          {editavel ? (
            // O ::after repete o texto na mesma célula do grid e dá a altura: o título longo quebra linha.
            <div
              data-texto={titulo || PLACEHOLDER_TITULO}
              className={`grid grid-cols-1 text-[16px] leading-6 tracking-wide after:invisible after:whitespace-pre-wrap after:break-words after:content-[attr(data-texto)] after:[grid-area:1/1] ${
                titulo ? 'after:font-bold after:uppercase' : ''
              }`}
            >
              <textarea
                rows={1}
                value={titulo ?? ''}
                onChange={(e) => onChangeTitulo?.(e.target.value.replace(/[\r\n]+/g, ' '))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
                placeholder={PLACEHOLDER_TITULO}
                aria-label="Nome do termo"
                className="block w-full resize-none overflow-hidden break-words border-none bg-transparent p-0 text-center font-bold uppercase leading-6 tracking-wide text-[#0f172a] outline-none [grid-area:1/1] placeholder:font-normal placeholder:normal-case placeholder:text-[#94a3b8]"
              />
            </div>
          ) : (
            <h3 className="text-[16px] font-bold uppercase tracking-wide text-[#0f172a]">
              {tituloExibicao}
            </h3>
          )}
        </div>
        {editavel && tituloError ? (
          <p className="bg-[#f0fdfa] px-6 pb-2 text-center text-[12px] text-[#dc2626]">
            Título obrigatório
          </p>
        ) : null}

        <ReactQuill
          key={editavel ? 'edit' : 'view'}
          ref={editavel ? quillRef : undefined}
          theme="snow"
          readOnly={!editavel}
          modules={editavel ? EDIT_MODULES : VIEW_MODULES}
          value={valorExibido}
          onChange={editavel ? handleQuillChange : undefined}
          bounds=".termo-folha"
        />
      </div>
  );

  if (!editavel) {
    return <div className="a4-canvas a4-canvas--static">{folha}</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div id={TOOLBAR_ID}>
        <span className="ql-formats">
          <select className="ql-header" defaultValue="">
            <option value="1" />
            <option value="2" />
            <option value="3" />
            <option value="4" />
            <option value="5" />
            <option value="6" />
            <option value="" />
          </select>
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-bold" aria-label="Negrito" />
          <button type="button" className="ql-italic" aria-label="Itálico" />
          <button type="button" className="ql-underline" aria-label="Sublinhado" />
          <button type="button" className="ql-strike" aria-label="Tachado" />
        </span>
        <span className="ql-formats">
          <select className="ql-align" defaultValue="">
            <option value="" />
            <option value="center" />
            <option value="right" />
            <option value="justify" />
          </select>
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-list" value="ordered" aria-label="Lista numerada" />
          <button type="button" className="ql-list" value="bullet" aria-label="Lista com marcadores" />
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-blockquote" aria-label="Citação" />
          <button type="button" className="ql-link" aria-label="Link" />
        </span>
        <span className="ql-formats">
          <button type="button" className="ql-clean" aria-label="Limpar formatação" />
        </span>
      </div>
      <div className="a4-canvas a4-canvas--scroll min-h-0 flex-1">{folha}</div>
    </div>
  );
}
