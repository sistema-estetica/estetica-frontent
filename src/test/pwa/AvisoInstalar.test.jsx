import React from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import AvisoInstalar from '../../pwa/AvisoInstalar.jsx'
import ItemInstalarApp from '../../pwa/ItemInstalarApp.jsx'
import { conviteDispensado, esquecerConviteFechado, iniciarEscutaInstalacao, reiniciarInstalacao } from '../../pwa/instalarApp.js'
import { definirFaixaAtualizacao } from '../../pwa/seloAtualizacao.js'
import { liberar, travar } from '../../pwa/travaAtualizacao.js'
import { avisoDoNavegador, midia, virarIphone } from './apoioInstalar.js'

const CONVITE = /Instale o Esteli neste computador|Coloque o Esteli na tela de início/
const chegar = (e = avisoDoNavegador()) => { act(() => { window.dispatchEvent(e) }); return e }
const montar = (props = {}) => render(<><AvisoInstalar usuarioId="u1" {...props} /><ItemInstalarApp /></>)
const botao = (nome) => screen.getByRole('button', { name: nome })

describe('AvisoInstalar (convite para instalar o app)', () => {
  beforeAll(() => { iniciarEscutaInstalacao() })
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); reiniciarInstalacao() })
  afterEach(() => {
    cleanup()
    liberar('ficha')
    definirFaixaAtualizacao(false)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('sem o navegador avisar, não aparece convite nem item', () => {
    montar()
    expect(screen.queryByText(CONVITE)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Instalar o app' })).toBeNull()
  })

  it('computador: convite com Instalar, Agora não e a caixinha desmarcada', () => {
    montar()
    chegar()
    expect(screen.getByText('Instale o Esteli neste computador')).toBeInTheDocument()
    expect(botao('Instalar')).toBeInTheDocument()
    expect(botao('Agora não')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Não aparecer novamente' })).not.toBeChecked()
    expect(botao('Instalar o app')).toBeInTheDocument()
  })

  it('aparelho de toque: o texto fala da tela de início', () => {
    midia(['coarse'])
    montar()
    chegar()
    expect(screen.getByText('Coloque o Esteli na tela de início')).toBeInTheDocument()
  })

  it('Agora não sem a caixinha: some, o item fica, e volta no próximo login', () => {
    montar()
    chegar()
    fireEvent.click(botao('Agora não'))
    expect(screen.queryByText(CONVITE)).toBeNull()
    expect(botao('Instalar o app')).toBeInTheDocument()
    expect(localStorage.length).toBe(0)
    act(() => { esquecerConviteFechado() })
    expect(screen.getByText(CONVITE)).toBeInTheDocument()
  })

  it('Agora não com a caixinha: não volta nem depois de sair; outra pessoa ainda vê', () => {
    const { unmount } = montar()
    chegar()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Não aparecer novamente' }))
    fireEvent.click(botao('Agora não'))
    act(() => { esquecerConviteFechado() })
    expect(screen.queryByText(CONVITE)).toBeNull()
    expect(conviteDispensado('u1')).toBe(true)
    unmount()
    montar({ usuarioId: 'u2' })
    expect(screen.getByText(CONVITE)).toBeInTheDocument()
  })

  it('Instalar: abre a janela do navegador e o convite sai', async () => {
    montar()
    const e = chegar()
    await act(async () => { fireEvent.click(botao('Instalar')) })
    expect(e.prompt).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(CONVITE)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Instalar o app' })).toBeNull()
  })

  it('tela de atendimento (semConvite): sem convite, com item', () => {
    montar({ semConvite: true })
    chegar()
    expect(screen.queryByText(CONVITE)).toBeNull()
    expect(botao('Instalar o app')).toBeInTheDocument()
  })

  it('trabalho não salvo na tela: o convite espera e volta quando libera', () => {
    montar()
    chegar()
    act(() => { travar('ficha') })
    expect(screen.queryByText(CONVITE)).toBeNull()
    act(() => { liberar('ficha') })
    expect(screen.getByText(CONVITE)).toBeInTheDocument()
  })

  it('aviso de atualização na tela: o convite espera ele sair', () => {
    montar()
    chegar()
    act(() => { definirFaixaAtualizacao(true) })
    expect(screen.queryByText(CONVITE)).toBeNull()
    act(() => { definirFaixaAtualizacao(false) })
    expect(screen.getByText(CONVITE)).toBeInTheDocument()
  })

  it('já instalado (appinstalled): some convite e item', () => {
    montar()
    chegar()
    act(() => { window.dispatchEvent(new Event('appinstalled')) })
    expect(screen.queryByText(CONVITE)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Instalar o app' })).toBeNull()
  })

  it('iPhone: Instalar abre os três toques e Entendi fecha', async () => {
    virarIphone()
    montar()
    expect(screen.getByText('Coloque o Esteli na tela de início')).toBeInTheDocument()
    await act(async () => { fireEvent.click(botao('Instalar')) })
    const folha = await screen.findByRole('dialog')
    expect(folha).toHaveTextContent('Colocar o Esteli na tela de início')
    for (const t of ['Compartilhar', 'Adicionar à Tela de Início', 'Adicionar']) expect(folha).toHaveTextContent(t)
    expect(screen.queryByText('Agora não')).toBeNull()
    fireEvent.click(botao('Entendi'))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('iPhone: o item do menu abre a mesma folha, mesmo com o convite já fechado', async () => {
    virarIphone()
    montar()
    fireEvent.click(botao('Agora não'))
    await act(async () => { fireEvent.click(botao('Instalar o app')) })
    expect(await screen.findByRole('dialog')).toHaveTextContent('Adicionar à Tela de Início')
  })

  it('item no menu recolhido: só o ícone, com nome para leitor de tela', () => {
    render(<ItemInstalarApp variante="trilho" />)
    chegar()
    const b = botao('Instalar o app')
    expect(b).toHaveAttribute('title', 'Instalar o app')
    expect(b).not.toHaveTextContent('Instalar o app')
  })

  it('item avisa quem chamou (a gaveta do celular fecha)', async () => {
    const aoTocar = vi.fn()
    render(<ItemInstalarApp variante="gaveta" aoTocar={aoTocar} />)
    const e = chegar()
    await act(async () => { fireEvent.click(botao('Instalar o app')) })
    expect(e.prompt).toHaveBeenCalledTimes(1)
    expect(aoTocar).toHaveBeenCalledTimes(1)
  })
})
