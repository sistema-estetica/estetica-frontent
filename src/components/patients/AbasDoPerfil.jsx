import React from 'react';

/**
 * Faixa de abas do perfil do paciente.
 *
 * Responde à largura da PRÓPRIA faixa (container `abas-perfil`), não à da janela: assim vale igual
 * com a sidebar aberta, no celular e no painel lateral da consulta.
 * - estreita (< 680px): ícone em cima do nome curto, abas dividem a largura;
 * - média (680–879px): ícone ao lado do nome curto;
 * - larga (≥ 880px): ícone ao lado do nome completo.
 * Sempre UMA linha, sem rolagem e sem quebra: nenhuma aba (Documentos inclusive) some ou desce;
 * no limite o nome encolhe com reticências, nunca empurra a última aba para fora.
 * As classes ficam escritas por extenso (o Tailwind só gera o que lê literalmente no arquivo).
 */
const FAIXA =
  'flex w-full min-w-0 flex-nowrap items-stretch px-0.5 [@container_abas-perfil_(min-width:680px)]:gap-1 [@container_abas-perfil_(min-width:680px)]:px-3';

const BOTAO =
  'flex min-h-[52px] min-w-0 flex-1 basis-auto flex-col items-center justify-center gap-1 px-0.5 py-2 text-[10.5px] font-semibold leading-tight transition-colors ' +
  '[@container_abas-perfil_(min-width:680px)]:min-h-[44px] [@container_abas-perfil_(min-width:680px)]:flex-initial [@container_abas-perfil_(min-width:680px)]:flex-row [@container_abas-perfil_(min-width:680px)]:gap-1.5 [@container_abas-perfil_(min-width:680px)]:px-3 [@container_abas-perfil_(min-width:680px)]:py-2.5 [@container_abas-perfil_(min-width:680px)]:text-[12.5px]';

const NOME_CURTO = 'max-w-full truncate whitespace-nowrap [@container_abas-perfil_(min-width:880px)]:hidden';
const NOME_COMPLETO = 'hidden max-w-full truncate whitespace-nowrap [@container_abas-perfil_(min-width:880px)]:block';

export function AbasDoPerfil({ abas, ativa, embutido, onTrocar }) {
  return (
    <div data-abas-do-perfil={embutido ? '' : undefined} className="sticky top-0 z-10 w-full min-w-0 border-b border-[#e2e8f0] bg-white [container-name:abas-perfil] [container-type:inline-size]">
      <div className={FAIXA}>
        {abas.map(({ key, label, curto, title, icon }) => {
          const TabIcon = icon;
          const active = ativa === key;
          const nomeCurto = curto || label;
          return (
            <button
              key={key}
              type="button"
              title={title}
              aria-label={title}
              aria-pressed={embutido ? active : undefined}
              onClick={() => onTrocar(key)}
              className={`${BOTAO} ${active
                ? '-mb-px border-b-2 border-[#00a88e] text-[#00a88e]'
                : 'border-b-2 border-transparent text-[#64748b] hover:text-[#0f172a]'
                }`}
            >
              <TabIcon className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />
              {nomeCurto === label ? (
                <span className="max-w-full truncate whitespace-nowrap">{label}</span>
              ) : (
                <>
                  <span className={NOME_CURTO}>{nomeCurto}</span>
                  <span className={NOME_COMPLETO}>{label}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
