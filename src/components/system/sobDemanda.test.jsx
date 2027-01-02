import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { liberar, travar } from '../../pwa/travaAtualizacao.js';
import { baixarTudo, sobDemanda } from './sobDemanda.jsx';

const ARQUIVO_SUMIU = new TypeError('Failed to fetch dynamically imported module: /assets/Tela-antiga.js');
const Tela = ({ nome }) => <p>tela de {nome}</p>;
const SEM_ESPERA = { esperasMs: [] };
const montar = (ui) => act(async () => render(ui));
const clicar = (nome) => act(async () => fireEvent.click(screen.getByRole('button', { name: nome })));

describe('tela baixada sob demanda', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it('arquivo sumiu: só a tela avisa, o que foi digitado fica e "Tentar de novo" abre', async () => {
    const carregar = vi.fn().mockRejectedValueOnce(ARQUIVO_SUMIU).mockResolvedValue(Tela);
    const Sob = sobDemanda(carregar, SEM_ESPERA);
    await montar(
      <>
        <input aria-label="evolução" />
        <Sob nome="termos" />
      </>,
    );
    const campo = screen.getByLabelText('evolução');
    fireEvent.change(campo, { target: { value: 'texto não salvo' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Esta tela não carregou');
    expect(screen.queryByRole('button', { name: 'Atualizar a página' })).toBeNull();

    await clicar('Tentar de novo');
    expect(screen.getByText('tela de termos')).toBeInTheDocument();
    expect(screen.getByLabelText('evolução')).toBe(campo);
    expect(campo).toHaveValue('texto não salvo');
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it('a internet piscou: tenta de novo sozinha, sem aviso', async () => {
    const carregar = vi.fn().mockRejectedValueOnce(ARQUIVO_SUMIU).mockResolvedValue(Tela);
    const Sob = sobDemanda(carregar, { esperasMs: [1] });
    await montar(<Sob nome="plano" />);
    expect(await screen.findByText('tela de plano')).toBeInTheDocument();
  });

  it('continua falhando: oferece atualizar e avisa se há algo sem salvar', async () => {
    const Sob = sobDemanda(vi.fn().mockRejectedValue(ARQUIVO_SUMIU), SEM_ESPERA);
    travar('teste');
    await montar(<Sob />);
    await clicar('Tentar de novo');
    expect(screen.getByRole('button', { name: 'Atualizar a página' })).toBeInTheDocument();
    expect(screen.getByText(/ainda não foi salvo/)).toBeInTheDocument();
    liberar('teste');
  });

  it('erro dentro de uma tela não derruba a do lado', async () => {
    const Quebrada = sobDemanda(async () => () => {
      throw new Error('dado inesperado');
    }, SEM_ESPERA);
    const Boa = sobDemanda(async () => Tela, SEM_ESPERA);
    await montar(
      <>
        <Quebrada />
        <Boa nome="agenda" />
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Esta tela encontrou um erro');
    expect(screen.getByText('tela de agenda')).toBeInTheDocument();
  });

  it('tela sobreposta que falhou pode ser fechada', async () => {
    const aoFechar = vi.fn();
    const Sob = sobDemanda(vi.fn().mockRejectedValue(ARQUIVO_SUMIU), { ...SEM_ESPERA, sobreposta: true });
    await montar(<Sob onClose={aoFechar} />);
    await clicar('Fechar');
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });

  it('já baixada, abre na hora e entrega o ref', async () => {
    const Sob = sobDemanda(async () => ({ ref }) => <input ref={ref} aria-label="campo" />, SEM_ESPERA);
    await baixarTudo();
    const ref = React.createRef();
    render(<Sob ref={ref} />);
    expect(ref.current).toBe(screen.getByLabelText('campo'));
  });
});
