/* Omni-Animalia — © 2026 Ferrus Dantioch
   Licence : Creative Commons BY-NC-ND 4.0 (texte complet dans le fichier LICENSE)
   https://creativecommons.org/licenses/by-nc-nd/4.0/ */

/* Opaque-box E2E Tier 1 tests for v1.4.0 (PWA naming & Matin/Midi/Soir) */
'use strict';

const fs = require('fs');
const path = require('path');
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const {
  assert,
  assertEqual,
  assertIncludes,
  isoDateOffset,
  createPet,
  openPet,
  addTreatment,
  confirmDialog,
  goTab,
  reloadApp,
  submitAnimalForm,
} = require('./helpers');

const tests = [
  {
    id: 'E2E-V140-01',
    feature: 'E2E-V140',
    title: 'Verify PWA title Omni-Animalia across manifest.json, index.html, and sw.js v11',
    run: async ({ page, baseUrl, assertNoRuntimeErrors }) => {
      const title = await page.title();
      assertEqual(title, 'Omni-Animalia', 'Document title');

      const meta = await page.evaluate(() => ({
        appName: document.querySelector('meta[name="application-name"]')?.getAttribute('content'),
        appleTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content'),
        appleCapable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute('content'),
      }));
      assertEqual(meta.appName, 'Omni-Animalia');
      assertEqual(meta.appleTitle, 'Omni-Animalia');
      assertEqual(meta.appleCapable, 'yes');

      const manifestRes = await page.request.get(`${baseUrl}manifest.json`);
      assertEqual(manifestRes.status(), 200);
      const manifest = await manifestRes.json();
      assertEqual(manifest.short_name, 'Omni-Animalia');
      assert(manifest.name.startsWith('Omni-Animalia'), 'Manifest name starts with Omni-Animalia');
      assertEqual(manifest.id, '/omni-animalia/');
      assert(!/omni.?animaux/i.test(JSON.stringify(manifest)), 'No omni-animaux in manifest.json');

      const swText = fs.readFileSync(path.join(REPO_ROOT, 'sw.js'), 'utf8');
      const mCache = /const CACHE = 'omni-animalia-v(\d+)'/.exec(swText);
      assert(mCache && Number(mCache[1]) >= 11, 'sw.js CACHE >= omni-animalia-v11');
      assertIncludes(swText, "const PREFIXE = 'omni-animalia-'");
      assertIncludes(swText, "'omni-animaux-'");

      await assertNoRuntimeErrors();
    },
  },
  {
    id: 'E2E-V140-02',
    feature: 'E2E-V140',
    title: 'Create treatment with Matin/Midi/Soir slots, toggle doses separately, undo one slot, and persist across reload',
    run: async ({ page, assertNoRuntimeErrors }) => {
      await createPet(page, { nom: 'Laska', espece: 'Chien' });
      await openPet(page, 'Laska', 'traitements');

      await page.locator('#animal-contenu').getByRole('button', { name: 'Ajouter un traitement', exact: true }).click();
      await page.locator('.vue[data-vue="formulaire"]:not([hidden])').waitFor({ state: 'visible' });
      await page.locator('#champ-nom').fill('Antibio');
      await page.locator('#champ-frequence').fill('Tous les jours');
      await page.locator('input[name="moments"][value="matin"]').check();
      await page.locator('input[name="moments"][value="soir"]').check();
      assertEqual(await page.locator('#champ-prisesParJour').inputValue(), '2');

      await submitAnimalForm(page, 'Traitements et médicaments');
      await page.locator('.encart.prises').filter({ hasText: 'aucune prise notée sur 2 prévues' }).waitFor({ state: 'visible' });

      // Log Matin
      await page.locator('.encart.prises .bouton-moment[data-moment="matin"]').click();
      await page.locator('.encart.prises').filter({ hasText: '1 prise sur 2' }).waitFor({ state: 'visible' });
      assertEqual(await page.locator('.encart.prises .bouton-moment[data-moment="matin"]').getAttribute('aria-pressed'), 'true');
      assertEqual(await page.locator('.encart.prises .bouton-moment[data-moment="soir"]').getAttribute('aria-pressed'), 'false');

      // Log Soir -> complete
      await page.locator('.encart.prises .bouton-moment[data-moment="soir"]').click();
      await page.locator('.encart.prises.complet').waitFor({ state: 'visible' });

      // Reload & verify persistence
      await reloadApp(page);
      await openPet(page, 'Laska', 'traitements');
      await page.locator('.encart.prises.complet').waitFor({ state: 'visible' });
      assertEqual(await page.locator('.encart.prises .bouton-moment[data-moment="matin"]').getAttribute('aria-pressed'), 'true');
      assertEqual(await page.locator('.encart.prises .bouton-moment[data-moment="soir"]').getAttribute('aria-pressed'), 'true');

      // Undo Matin only
      await page.locator('.encart.prises .bouton-moment[data-moment="matin"]').click();
      await confirmDialog(page, 'Retirer la prise');
      await page.locator('.encart.prises').filter({ hasText: '1 prise sur 2' }).waitFor({ state: 'visible' });
      assertEqual(await page.locator('.encart.prises .bouton-moment[data-moment="matin"]').getAttribute('aria-pressed'), 'false');
      assertEqual(await page.locator('.encart.prises .bouton-moment[data-moment="soir"]').getAttribute('aria-pressed'), 'true');

      // Check Rappels reflects 1 remaining slot
      await goTab(page, 'rappels');
      await page.locator('.groupe-rappels.medicaments .bouton-moment[data-moment="matin"]').waitFor({ state: 'visible' });

      await assertNoRuntimeErrors();
    },
  },
  {
    id: 'E2E-V140-03',
    feature: 'E2E-V140',
    title: 'Backward compatibility: treatment without Matin/Midi/Soir keeps classic dose buttons',
    run: async ({ page, assertNoRuntimeErrors }) => {
      await createPet(page, { nom: 'Milo', espece: 'Chat' });
      await openPet(page, 'Milo', 'traitements');
      await addTreatment(page, { nom: 'Sirop', prisesParJour: 2, debut: isoDateOffset(0), statut: 'en-cours' });

      assertEqual(await page.locator('.encart.prises .bouton-moment').count(), 0);
      await page.locator('.encart.prises').getByRole('button', { name: 'Noter une prise maintenant', exact: true }).click();
      await page.locator('.encart.prises').filter({ hasText: '1 prise sur 2' }).waitFor({ state: 'visible' });
      await assertNoRuntimeErrors();
    },
  },
];

module.exports = {
  tier: 1,
  name: 'Tier 1 — v1.4.0 PWA Name & Matin/Midi/Soir',
  tests,
};
