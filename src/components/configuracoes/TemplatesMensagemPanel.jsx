import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { getApiErrorToastMessage, templatesMensagemApi } from '../../services/api.js';
import { useToast } from '../../contexts/useToast.js';
import { ConfigFormSectionsSkeleton } from '../shared/ConfigPanelSkeletons';
import { BarraSalvarConfig } from './BarraSalvarConfig.jsx';
import { useAvisoNaoSalvo } from './useAvisoNaoSalvo.js';

// BUG #19: emoji no template estava virando "diamante interrogação" (U+FFFD) no WhatsApp
// do paciente. Decisão de produto (clínica médica): emoji não cabe nesse contexto e
// também elimina a categoria de bug. Bloqueamos no editor e sanitizamos ao carregar.
//
// Usamos duas regex: uma sem /g para `.test()` (regex global tem `lastIndex` stateful
// que vira bug entre chamadas), outra com /gu para `.replace()`. `\p{Extended_Pictographic}`
// cobre emojis (😊 🎉 etc.) sem afetar acentos latinos (á é ç ã) nem placeholders {x}.
const EMOJI_REGEX = /\p{Extended_Pictographic}/u;
const EMOJI_REGEX_GLOBAL = /\p{Extended_Pictographic}/gu;
const removerEmojis = (s) => String(s ?? '').replace(EMOJI_REGEX_GLOBAL, '');
const temEmoji = (s) => EMOJI_REGEX.test(String(s ?? ''));

const PLACEHOLDERS = ['{paciente_nome}', '{clinica}', '{data}', '{hora}', '{profissional}', '{link}'];

// Os mesmos textos que o servidor usa quando a clínica não salvou o dela
// (ConfirmacaoService.java e OrientacaoEnvioService.TEMPLATE_WHATSAPP_PADRAO).
const DEFAULT_TEMPLATES = {
  confirmacao:
    'Oi {paciente_nome}! Tudo certo? Te lembrando que amanhã ({data}) às {hora} temos seu atendimento. Você pode confirmar sua presença aqui: {link}',
  lembrete:
    'Oi {paciente_nome}! Seu atendimento é HOJE às {hora}. Tô te esperando! Se precisar reagendar, é só clicar: {link}',
  orientacoes_pos:
    'Olá {paciente_nome}! Suas orientações pós-atendimento da clínica {clinica} ({data}) estão disponíveis neste link: {link}',
};

function TemplateEditor({ titulo, descricao, valor, onChange }) {
  // BUG #19: aviso some sozinho 3s apos a ultima tentativa de inserir emoji,
  // ou imediatamente se o proximo onChange chegar com texto valido.
  const [emojiAvisoVisivel, setEmojiAvisoVisivel] = useState(false);
  const timerRef = useRef(null);

  const sinalizarEmoji = useCallback(() => {
    setEmojiAvisoVisivel(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setEmojiAvisoVisivel(false), 3000);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const handleChange = (e) => {
    const bruto = e.target.value.slice(0, 1000);
    if (temEmoji(bruto)) {
      sinalizarEmoji();
      onChange(removerEmojis(bruto));
      return;
    }
    setEmojiAvisoVisivel(false);
    onChange(bruto);
  };

  const handlePaste = (e) => {
    const colado = e.clipboardData?.getData('text') ?? '';
    if (!temEmoji(colado)) return;
    e.preventDefault();
    sinalizarEmoji();
    const limpo = removerEmojis(colado);
    const ta = e.currentTarget;
    const ini = ta.selectionStart ?? valor.length;
    const fim = ta.selectionEnd ?? valor.length;
    const novo = (valor.slice(0, ini) + limpo + valor.slice(fim)).slice(0, 1000);
    onChange(novo);
    queueMicrotask(() => {
      const pos = Math.min(ini + limpo.length, novo.length);
      try {
        ta.setSelectionRange(pos, pos);
      } catch {
        /* ignore */
      }
    });
  };

  return (
    <section>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-[15px] font-bold text-[#0f172a]">
            <MessageCircle className="h-4 w-4" />
            {titulo}
          </h3>
          <p className="text-[12px] text-[#64748b]">{descricao}</p>
        </div>
      </div>
      <textarea
        value={valor}
        onChange={handleChange}
        onPaste={handlePaste}
        maxLength={1000}
        rows={4}
        className="w-full rounded-lg border border-[#e2e8f0] bg-white p-3 text-[13px] focus:border-[#00a88e] focus:outline-none focus:ring-2 focus:ring-[#00a88e]/20"
      />
      {emojiAvisoVisivel ? (
        <p className="mt-1 text-[11px] text-red-500">
          Emojis não são permitidos no template de mensagem
        </p>
      ) : null}
      <p className="mt-1 text-[11px] text-[#94a3b8]">{valor.length}/1000</p>
    </section>
  );
}

export function TemplatesMensagemPanel({ onDirtyChange }) {
  const [textoConfirmacao, setTextoConfirmacao] = useState('');
  const [textoLembrete, setTextoLembrete] = useState('');
  const [textoOrientacoesPos, setTextoOrientacoesPos] = useState('');
  const [loading, setLoading] = useState(true);
  const [salvos, setSalvos] = useState({ confirmacao: '', lembrete: '', orientacoes_pos: '' });
  const [salvando, setSalvando] = useState(false);
  const { success, error: toastError } = useToast();

  useEffect(() => {
    let alive = true;
    templatesMensagemApi
      .listar()
      .then((lista) => {
        if (!alive) return;
        const arr = Array.isArray(lista) ? lista : [];
        const conf = arr.find((t) => t.tipo === 'confirmacao');
        const lemb = arr.find((t) => t.tipo === 'lembrete');
        const orient = arr.find((t) => t.tipo === 'orientacoes_pos');
        // BUG #19: templates antigos no banco podem ter emoji. Limpamos no load
        // pra que o profissional veja o texto ja saneado; salvar depois sobrescreve.
        const confirmacao = removerEmojis(conf?.texto || DEFAULT_TEMPLATES.confirmacao);
        const lembrete = removerEmojis(lemb?.texto || DEFAULT_TEMPLATES.lembrete);
        const orientacoesPos = removerEmojis(orient?.texto || DEFAULT_TEMPLATES.orientacoes_pos);
        setTextoConfirmacao(confirmacao);
        setTextoLembrete(lembrete);
        setTextoOrientacoesPos(orientacoesPos);
        setSalvos({ confirmacao, lembrete, orientacoes_pos: orientacoesPos });
      })
      .catch((e) => toastError(getApiErrorToastMessage(e, 'Erro ao carregar templates')))
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [toastError]);

  // Barra fixa (06/12): um Salvar para a tela toda; grava só o modelo que mudou.
  const atuais = {
    confirmacao: textoConfirmacao,
    lembrete: textoLembrete,
    orientacoes_pos: textoOrientacoesPos,
  };
  const mudados = Object.keys(atuais).filter((tipo) => atuais[tipo] !== salvos[tipo]);
  useAvisoNaoSalvo(mudados.length > 0, onDirtyChange, 'modelos-mensagem');
  const algumVazio = mudados.some((tipo) => !atuais[tipo].trim());

  const handleSalvar = async () => {
    if (!mudados.length || algumVazio) return;
    setSalvando(true);
    try {
      for (const tipo of mudados) {
        await templatesMensagemApi.salvar(tipo, atuais[tipo].trim());
        setSalvos((prev) => ({ ...prev, [tipo]: atuais[tipo] }));
      }
      success(mudados.length === 1 ? `Template "${mudados[0]}" salvo` : 'Templates salvos');
    } catch (e) {
      toastError(getApiErrorToastMessage(e, 'Erro ao salvar'));
    } finally {
      setSalvando(false);
    }
  };

  const handleCancelar = () => {
    setTextoConfirmacao(salvos.confirmacao);
    setTextoLembrete(salvos.lembrete);
    setTextoOrientacoesPos(salvos.orientacoes_pos);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4">
        <p className="mb-2 text-[13px] font-bold text-[#0f172a]">Variáveis disponíveis</p>
        <div className="flex flex-wrap gap-2">
          {PLACEHOLDERS.map((placeholder) => (
            <code key={placeholder} className="rounded bg-white px-2 py-1 text-[11px] text-[#0f766e]">
              {placeholder}
            </code>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-[#64748b]">
          Use as variáveis no texto e elas serão preenchidas automaticamente ao enviar.
        </p>
      </div>

      {loading ? (
        <ConfigFormSectionsSkeleton sections={2} />
      ) : (
        <>
      <TemplateEditor
        titulo="Confirmação (24h antes)"
        descricao="Enviado para confirmar presença do paciente no dia anterior"
        valor={textoConfirmacao}
        onChange={setTextoConfirmacao}
      />

      <TemplateEditor
        titulo="Lembrete (1h antes)"
        descricao="Enviado para lembrar o paciente próximo da hora"
        valor={textoLembrete}
        onChange={setTextoLembrete}
      />

      <TemplateEditor
        titulo="Orientações Pós-Procedimento"
        descricao="Enviado com o link seguro das orientações pós-procedimento (por LGPD, evite expor o nome do procedimento na prévia do WhatsApp)"
        valor={textoOrientacoesPos}
        onChange={setTextoOrientacoesPos}
      />
      <BarraSalvarConfig
        sujo={mudados.length > 0}
        salvando={salvando}
        podeSalvar={!algumVazio}
        tituloBloqueio={algumVazio ? 'O texto do modelo não pode ficar vazio' : undefined}
        onSalvar={handleSalvar}
        onCancelar={handleCancelar}
      />
        </>
      )}
    </div>
  );
}
