import { test, expect } from '@playwright/test';

// Sem backend: a sessão responde 401 (visitante) e o resto da API devolve um objeto vazio.
// O 401 também libera o "Conectando ao servidor" (BackendGate), que aceita qualquer resposta HTTP.
const simularApiDeslogada = (rota) => {
  const semSessao = rota.request().url().includes('/api/auth/me');
  return rota.fulfill({
    status: semSessao ? 401 : 200,
    json: semSessao ? { message: 'Unauthorized' } : {},
  });
};

const tituloEntrar = (page) => page.getByRole('heading', { name: 'Entrar', exact: true });

test.describe('Procedi Login (Smoke Tests)', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/**', simularApiDeslogada);
    await page.goto('/');
    // Espera passar do "Conectando ao servidor" para a tela de login.
    await expect(tituloEntrar(page)).toBeVisible({ timeout: 30_000 });
  });

  test('deve renderizar a tela de login', async ({ page }) => {
    await expect(page.getByText('Conectando ao servidor')).toBeHidden();
    await expect(page.getByLabel('E-mail')).toHaveAttribute('placeholder', 'nome@clinica.com.br');
    await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  });

  test('deve alternar entre entrar e criar conta', async ({ page }) => {
    await page.getByRole('button', { name: 'Cadastre-se' }).click();
    await expect(page.getByRole('heading', { name: 'Crie sua conta' })).toBeVisible();
    await expect(page.getByLabel('Nome completo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Criar conta' })).toBeVisible();

    await page.getByRole('button', { name: 'Voltar para entrar' }).click();
    await expect(tituloEntrar(page)).toBeVisible();
    await expect(page.getByLabel('Nome completo')).toBeHidden();
  });

  test('deve mostrar e ocultar a senha', async ({ page }) => {
    const senha = page.getByLabel('Senha', { exact: true });
    await expect(senha).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Mostrar senha' }).click();
    await expect(senha).toHaveAttribute('type', 'text');

    await page.getByRole('button', { name: 'Ocultar senha' }).click();
    await expect(senha).toHaveAttribute('type', 'password');
  });
});
