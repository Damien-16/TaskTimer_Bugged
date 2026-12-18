import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, '../../backend');

function resetTestDatabase() {
  execFileSync(
    'node',
    [
      '-e',
      "import('./tests/setup/testDb.js').then(async (m) => { await m.connectTestDb(); await m.resetTestDb(); await m.disconnectTestDb(); })",
    ],
    { cwd: backendDir, stdio: 'inherit' }
  );
}

test.describe('Tests E2E & Charte UI — TaskTimer (TC-10 à TC-12)', () => {
  test.beforeEach(() => {
    resetTestDatabase();
  });

  test('TC-10 — Parcours CRUD complet et persistance après rechargement', async ({ page }) => {
    await page.goto('/');

    await page.getByPlaceholder('Titre…').fill('Tâche E2E');
    await page.locator('section.card select').selectOption('medium');
    await page.getByPlaceholder('Description…').fill('Test E2E');
    await page.getByRole('button', { name: '+ Ajouter une tâche' }).click();

    const list = page.locator('section.list');
    await expect(list).toContainText('Tâche E2E');
    await expect(list).toContainText('Moyenne');

    await page.reload();
    await expect(list).toContainText('Tâche E2E');

    await page.getByRole('button', { name: 'Modifier' }).click();
    await page.locator('section.list input').fill('Tâche E2E modifiée');
    await page.getByRole('button', { name: 'Enregistrer' }).click();

    await expect(list).toContainText('Tâche E2E modifiée');
    await page.reload();
    await expect(list).toContainText('Tâche E2E modifiée');

    await page.getByRole('button', { name: 'Supprimer' }).click();
    await expect(list).not.toContainText('Tâche E2E modifiée');

    await page.reload();
    await expect(list).not.toContainText('Tâche E2E modifiée');
  });

  test('TC-11 — Parcours erreur (titre vide et erreur 500) conserve la saisie et la liste', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: '+ Ajouter une tâche' }).click();
    await expect(page.locator('#errors')).toBeVisible();
    await expect(page.locator('#errors')).toContainText('Erreur :');
    await expect(page.locator('section.list li')).toHaveCount(0);

    await page.route('**/api/tasks', (route) => {
      if (route.request().method() === 'POST') {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Erreur serveur simulée' }),
        });
      }
      return route.continue();
    });

    const titleInput = page.getByPlaceholder('Titre…');
    await titleInput.fill('Tâche en échec');
    await page.getByRole('button', { name: '+ Ajouter une tâche' }).click();

    await expect(page.locator('#errors')).toContainText('Erreur :');
    await expect(page.locator('section.list li')).toHaveCount(0);
    await expect(titleInput).toHaveValue('Tâche en échec');
  });

  test('TC-12 — Conformité à la charte UI (Annexe A, CR-3, CR-6)', async ({ page }) => {
    await page.goto('/');

    const addBtn = page.getByRole('button', { name: '+ Ajouter une tâche' });
    await expect(addBtn).toBeVisible();

    const btnBg = await addBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(btnBg).toBe('rgb(0, 123, 255)');

    await addBtn.hover();
    const btnHoverBg = await addBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(btnHoverBg).toBe('rgb(0, 86, 179)');

    const containerStyle = await page.locator('.container').evaluate((el) => {
      const s = getComputedStyle(el);
      return { fontFamily: s.fontFamily, fontSize: s.fontSize };
    });
    expect(containerStyle.fontFamily).toMatch(/Arial|Roboto/i);
    expect(containerStyle.fontSize).toBe('14px');

    await page.route('**/api/tasks', (route) => route.abort());
    await page.getByRole('button', { name: /Afficher les tâches|Create task/i }).click();

    const errBox = page.locator('#errors');
    await expect(errBox).toBeVisible();
    const errStyle = await errBox.evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, backgroundColor: s.backgroundColor };
    });
    expect(errStyle.color).toBe('rgb(193, 18, 31)');
    expect(errStyle.backgroundColor).toBe('rgb(255, 238, 240)');
  });
});
