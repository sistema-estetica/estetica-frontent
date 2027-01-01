import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import SeloAtualizacao from '../../pwa/SeloAtualizacao.jsx'
import { definirSelo } from '../../pwa/seloAtualizacao.js'

describe('SeloAtualizacao (Header 1024px)', () => {
  afterEach(() => {
    act(() => definirSelo(null))
    cleanup()
  })

  it('não renderiza quando não há atualização pendente', () => {
    render(<SeloAtualizacao />)
    expect(screen.queryByRole('button', { name: 'Atualização pendente' })).toBeNull()
  })

  it('renderiza compacto em 1024px (w-10, 2xl:inline, 2xl:hidden) com title acessível e aciona callback', () => {
    const onAplicar = vi.fn()
    act(() => definirSelo(onAplicar))

    render(<SeloAtualizacao />)

    const button = screen.getByRole('button', { name: 'Atualização pendente' })
    expect(button).toHaveAttribute('title', 'Atualização pendente')

    const buttonClasses = button.className.split(/\s+/)
    expect(buttonClasses).toContain('w-10')
    expect(buttonClasses).toContain('px-0')
    expect(buttonClasses).toContain('2xl:w-auto')
    expect(buttonClasses).toContain('2xl:px-3')
    expect(buttonClasses).not.toContain('px-3')

    const labelSpan = screen.getByText('Atualização pendente')
    const labelClasses = labelSpan.className.split(/\s+/)
    expect(labelClasses).toContain('hidden')
    expect(labelClasses).toContain('2xl:inline')
    expect(labelClasses).not.toContain('sm:inline')

    const dotSpan = button.querySelector('span[aria-hidden]')
    expect(dotSpan).not.toBeNull()
    const dotClasses = dotSpan.className.split(/\s+/)
    expect(dotClasses).toContain('2xl:hidden')
    expect(dotClasses).not.toContain('sm:hidden')

    fireEvent.click(button)
    expect(onAplicar).toHaveBeenCalledTimes(1)
  })
})
