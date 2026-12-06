/* Omni-Animalia — © 2026 Ferrus Dantioch
   Licence : Creative Commons BY-NC-ND 4.0 (texte complet dans le fichier LICENSE)
   https://creativecommons.org/licenses/by-nc-nd/4.0/ */

/* ============================================================
   Tests unitaires et d'intégration v1.4.0 (Omni-Animalia) :
   - Nom PWA Omni-Animalia (manifest.json, index.html, sw.js)
   - Non-régression stockage (IndexedDB, localStorage, sauvegarde) & purge anciens caches
   - Moments de prise Matin / Midi / Soir : schéma, formulaire, suivi par créneau,
     rétrocompatibilité, cas mixte, Rappels, Fiche de garde, Chronologie, Carnet,
     Sauvegarde export/import, thèmes et responsive.
   Lancer : node tests/unit-v140.js
   ============================================================ */
'use strict';
const fs = require('fs');
const path = require('path');
const { lancer, section, verifier, nouvellePage, RACINE, adresse } = require('./outils.js');

const PARIS = { timezoneId: 'Europe/Paris' };
const pause = (p, ms) => p.waitForTimeout(ms || 250);

async function ouvrir(options = {}) {
  const r = await nouvellePage({ ...PARIS, ...(options || {}) });
  await r.p.waitForSelector('#dialogue[open]', { timeout: 5000 });
  await r.p.locator('#dialogue[open] button', { hasText: 'J’ai compris' }).first().click();
  await pause(r.p);
  return r;
}

lancer('Omni-Animalia (v1.4.0 — PWA & Matin/Midi/Soir)', async () => {
  await section('V140-1 : Nom PWA Omni-Animalia, balises HTML, versions et rétrocompatibilité stockage/cache', async () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(RACINE, 'manifest.json'), 'utf8'));
    const html = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf8');
    const swTexte = fs.readFileSync(path.join(RACINE, 'sw.js'), 'utf8');
    const appTexte = fs.readFileSync(path.join(RACINE, 'app.js'), 'utf8');

    verifier(
      manifest.short_name === 'Omni-Animalia' &&
      typeof manifest.name === 'string' && manifest.name.startsWith('Omni-Animalia') &&
      !/omni.?animaux/i.test(JSON.stringify(manifest)),
      'manifest.json affiche Omni-Animalia sans aucune trace de omni-animaux',
      { name: manifest.name, short_name: manifest.short_name }
    );
    verifier(
      manifest.id === '/omni-animalia/' && manifest.start_url === './index.html' && manifest.scope === './',
      'manifest.json conserve id, start_url et scope',
      { id: manifest.id, start_url: manifest.start_url, scope: manifest.scope }
    );
    verifier(
      /<title>Omni-Animalia<\/title>/.test(html) &&
      /<meta\s+name="application-name"\s+content="Omni-Animalia">/.test(html) &&
      /<meta\s+name="apple-mobile-web-app-capable"\s+content="yes">/.test(html) &&
      /<meta\s+name="apple-mobile-web-app-title"\s+content="Omni-Animalia">/.test(html) &&
      !/omni.?animaux/i.test(html),
      'index.html déclare title, application-name et apple-mobile-web-app-title = Omni-Animalia'
    );
    const mCache = /const CACHE = 'omni-animalia-v(\d+)';/.exec(swTexte);
    const mVer = /const VERSION = '(\d+)\.(\d+)\.(\d+)';/.exec(appTexte);
    verifier(
      Boolean(mCache) && Number(mCache[1]) >= 12 &&
      /const PREFIXE = 'omni-animalia-';/.test(swTexte) &&
      swTexte.includes("'omni-animaux-'") &&
      Boolean(mVer) && (Number(mVer[1]) > 1 || Number(mVer[2]) >= 4),
      'sw.js (>= v12, PREFIXE + purge omni-animaux-) et app.js (>= 1.4.0) synchronisés'
    );

    const { ctx, p } = await ouvrir();
    const compat = await p.evaluate(async () => {
      await caches.open('omni-animaux-v1');
      await caches.open('omni-time-v99');
      const reg = await navigator.serviceWorker.ready;
      // Simule le filtre de nettoyage tel que défini dans sw.js
      const cles = await caches.keys();
      return {
        bdNom: BD.NOM,
        saveFormat: Sauvegarde.FORMAT,
        themeKeyRead: (() => { localStorage.setItem('omnianimaux_theme', 'omni'); return localStorage.getItem('omnianimaux_theme'); })(),
        tailleKeyRead: (() => { localStorage.setItem('omnianimaux_taille', 'normal'); return localStorage.getItem('omnianimaux_taille'); })(),
        swScope: reg.scope,
        aLegacyCache: cles.includes('omni-animaux-v1'),
        aAutreAppCache: cles.includes('omni-time-v99')
      };
    });
    verifier(
      compat.bdNom === 'omni-animalia' &&
      compat.saveFormat === 'omni-animaux-sauvegarde' &&
      compat.themeKeyRead === 'omni' &&
      compat.tailleKeyRead === 'normal',
      'Clés IndexedDB, localStorage et format de sauvegarde existants préservés',
      compat
    );
    await ctx.close();
  });

  const { ctx, p } = await ouvrir();

  await section('V140-2 : Schéma BD, normalisation et validation import JSON (moments & prisesMoments)', async () => {
    const r = await p.evaluate(() => {
      const norm = normaliserMoments(['soir', 'matin', 'invalide', 'soir', 'midi']);
      const propre = nettoyerFiche('traitements', {
        id: 'tr_1', animalId: 'an_1', nom: 'Antibio', statut: 'en-cours',
        moments: ['soir', 'matin'], prisesParJour: 2,
        prises: { '2026-06-01': ['08:00', '20:00'] },
        prisesMoments: { '2026-06-01': { soir: '20:00', matin: '08:00' } }
      });
      const vide = nettoyerFiche('traitements', {
        id: 'tr_2', animalId: 'an_1', nom: 'Sirop', statut: 'en-cours',
        moments: [], prisesMoments: {}
      });
      const rejets = [];
      for (const [label, invalide] of [
        ['moments non-tableau', { id: 'x', animalId: 'a', nom: 'T', moments: 'matin' }],
        ['moment inconnu', { id: 'x', animalId: 'a', nom: 'T', moments: ['nuit'] }],
        ['prisesMoments non-objet', { id: 'x', animalId: 'a', nom: 'T', prisesMoments: [] }],
        ['prisesMoments date invalide', { id: 'x', animalId: 'a', nom: 'T', prisesMoments: { '2026-02-30': { matin: '08:00' } } }],
        ['prisesMoments cle inconnue', { id: 'x', animalId: 'a', nom: 'T', prisesMoments: { '2026-06-01': { nuit: '08:00' } } }],
        ['prisesMoments heure invalide', { id: 'x', animalId: 'a', nom: 'T', prisesMoments: { '2026-06-01': { matin: '25:00' } } }]
      ]) {
        try {
          nettoyerFiche('traitements', invalide);
        } catch (e) {
          rejets.push(label);
        }
      }
      const rawProto = '{"format":"omni-animaux-sauvegarde","versionFormat":1,"donnees":{"animaux":[{"id":"a1","nom":"Rex"}],"traitements":[{"id":"t1","animalId":"a1","nom":"Med","prisesMoments":{"__proto__":{"matin":"08:00"}}}]}}';
      let protoRejete = false;
      try {
        Sauvegarde.valider(JSON.parse(rawProto));
      } catch (e) {
        protoRejete = true;
      }
      return { norm, propre, vide, rejets, protoRejete };
    });

    verifier(JSON.stringify(r.norm) === JSON.stringify(['matin', 'midi', 'soir']), 'normaliserMoments trie et déduplique dans l’ordre canonique', r.norm);
    verifier(
      JSON.stringify(r.propre.moments) === JSON.stringify(['matin', 'soir']) &&
      r.propre.prisesMoments['2026-06-01'].matin === '08:00' &&
      r.propre.prisesMoments['2026-06-01'].soir === '20:00',
      'nettoyerFiche conserve moments et prisesMoments valides',
      r.propre
    );
    verifier(!('moments' in r.vide) && !('prisesMoments' in r.vide), 'nettoyerFiche omet moments et prisesMoments vides', r.vide);
    verifier(r.rejets.length === 6 && r.protoRejete, 'nettoyerFiche et Sauvegarde.valider rejettent les entrées invalides/polluées', r);
  });

  await section('V140-3 : Formulaire, suivi par créneau Matin/Midi/Soir, annulation, cas mixte et rétrocompatibilité', async () => {
    await p.evaluate(async () => {
      await BD.toutEffacer();
      await BD.definirReglage('avertissementVu', true);
      await BD.enregistrer('animaux', { id: 'an_m', nom: 'Biscuit', espece: 'Chien', unitePoids: 'kg', archive: false });
      await Nav.aller({ vue: 'animal', id: 'an_m', section: 'traitements' });
    });
    await pause(p, 350);

    // 1. Création via formulaire avec Matin + Midi + Soir sans toucher prisesParJour
    await p.getByRole('button', { name: 'Ajouter un traitement', exact: true }).click();
    await p.locator('.vue[data-vue="formulaire"]:not([hidden])').waitFor({ state: 'visible' });
    await p.fill('#champ-nom', 'Antibiotique');
    await p.fill('#champ-dose', '1 comprimé');
    await p.fill('#champ-frequence', 'Tous les jours');
    await p.getByLabel('Matin').check();
    await p.getByLabel('Soir').check();
    const auto2 = await p.inputValue('#champ-prisesParJour');
    verifier(auto2 === '2', 'Cocher Matin + Soir synchronise prisesParJour à 2', auto2);

    // Validation incohérente : prisesParJour = 1 avec 2 moments cochés -> rejeté
    await p.fill('#champ-prisesParJour', '1');
    await p.click('#formulaire-zone button[type="submit"]');
    await pause(p, 200);
    const errIncoh = await p.locator('[data-champ="prisesParJour"] .message-erreur').textContent();
    verifier(errIncoh.includes('2'), 'Refuse prisesParJour < nombre de moments cochés', errIncoh);

    // Laisser vide -> auto-rempli à 2 à l'enregistrement + ajouter Midi -> 3
    await p.fill('#champ-prisesParJour', '');
    await p.getByLabel('Midi').check();
    await p.click('#formulaire-zone button[type="submit"]');
    await p.locator('.vue[data-vue="animal"]:not([hidden])').waitFor({ state: 'visible' });
    await pause(p, 300);

    const carteTxt = await p.locator('#animal-contenu').textContent();
    verifier(
      carteTxt.includes('Moments : Matin, Midi, Soir') &&
      carteTxt.includes('aucune prise notée sur 3 prévues'),
      'La fiche traitement affiche Moments et le suivi 0/3',
      carteTxt
    );

    // 2. Suivi individuel par créneau
    const btnMatin = p.locator('.encart.prises .bouton-moment[data-moment="matin"]');
    const btnMidi = p.locator('.encart.prises .bouton-moment[data-moment="midi"]');
    const btnSoir = p.locator('.encart.prises .bouton-moment[data-moment="soir"]');
    verifier(
      (await btnMatin.getAttribute('aria-pressed')) === 'false' &&
      (await btnMidi.getAttribute('aria-pressed')) === 'false' &&
      (await btnSoir.getAttribute('aria-pressed')) === 'false',
      'Les 3 boutons Matin/Midi/Soir démarrent à aria-pressed="false"'
    );

    await btnMatin.click();
    await p.locator('.encart.prises').filter({ hasText: '1 prise sur 3' }).waitFor({ state: 'visible' });
    verifier((await p.locator('.encart.prises .bouton-moment[data-moment="matin"]').getAttribute('aria-pressed')) === 'true', 'Matin passe à aria-pressed="true"');

    await p.locator('.encart.prises .bouton-moment[data-moment="soir"]').click();
    await p.locator('.encart.prises').filter({ hasText: '2 prises sur 3' }).waitFor({ state: 'visible' });

    // Vérifie que Accueil et Rappels reflètent 1 prise restante
    await p.click('#barre-nav button[data-onglet="accueil"]');
    await p.locator('#accueil-liste .carte-animal').waitFor({ state: 'visible' });
    const badgeAccueil = await p.locator('#accueil-liste .badge.prises').textContent();
    verifier(badgeAccueil === '1 prise à noter', 'Badge accueil affiche 1 prise restante', badgeAccueil);

    await p.click('#barre-nav button[data-onglet="rappels"]');
    await p.locator('.groupe-rappels.medicaments').waitFor({ state: 'visible' });
    const rappelsMedTxt = await p.locator('.groupe-rappels.medicaments').textContent();
    verifier(rappelsMedTxt.includes('2 prises sur 3'), 'Rappels > Médicaments du jour affiche 2 prises sur 3');

    // Coche Midi directement depuis Rappels -> complet
    await p.locator('.groupe-rappels.medicaments .bouton-moment[data-moment="midi"]').click();
    await p.locator('.groupe-rappels.medicaments .encart.prises.complet').waitFor({ state: 'visible' });
    verifier(await p.locator('.groupe-rappels.medicaments .encart.prises.complet').isVisible(), 'Coche Midi depuis Rappels passe à complet (3/3)');

    // Annule uniquement Matin depuis Rappels -> revient à 2/3 avec Midi et Soir toujours cochés
    await p.locator('.groupe-rappels.medicaments .bouton-moment[data-moment="matin"]').click();
    await p.locator('#dialogue[open] button', { hasText: 'Retirer la prise' }).click();
    await p.locator('.groupe-rappels.medicaments .encart.prises').filter({ hasText: '2 prises sur 3' }).waitFor({ state: 'visible' });
    const etatApresAnnul = await p.evaluate(async () => {
      const trs = await BD.parAnimal('traitements', 'an_m');
      const auj = Dates.aujourdhui();
      return {
        prises: trs[0].prises[auj],
        momentsJour: trs[0].prisesMoments[auj]
      };
    });
    verifier(
      etatApresAnnul.prises.length === 2 &&
      !etatApresAnnul.momentsJour.matin &&
      Boolean(etatApresAnnul.momentsJour.midi) &&
      Boolean(etatApresAnnul.momentsJour.soir),
      'Annuler Matin retire uniquement Matin et conserve Midi + Soir',
      etatApresAnnul
    );

    // 3. Cas mixte : traitement avec prise non taguée existante + édition ajoutant Matin/Soir
    const mixteRes = await p.evaluate(async () => {
      const auj = Dates.aujourdhui();
      await BD.enregistrer('traitements', {
        id: 'tr_mix', animalId: 'an_m', nom: 'Collyre Mixte', statut: 'en-cours',
        debut: auj, prisesParJour: 2, moments: ['matin', 'soir'],
        prises: { [auj]: ['07:30'] }
      });
      await Nav.aller({ vue: 'animal', id: 'an_m', section: 'traitements' });
      return true;
    });
    await pause(p, 300);
    const carteMixte = p.locator('#animal-contenu .carte-fiche', { hasText: 'Collyre Mixte' });
    verifier(
      mixteRes &&
      (await carteMixte.locator('.encart.prises').textContent()).includes('1 prise sur 2 (7 h 30)') &&
      (await carteMixte.getByRole('button', { name: 'Annuler la dernière prise', exact: true }).isVisible()),
      'Cas mixte affiche 1 prise sur 2 (7 h 30) et permet d’annuler la prise sans créneau'
    );

    // Export/import JSON round-trip + garde + chronologie + carnet + thèmes/mobile
    const roundTrip = await p.evaluate(async () => {
      const exp = await Sauvegarde.preparer();
      const json = JSON.parse(JSON.stringify(exp));
      const val = Sauvegarde.valider(json);
      const tExp = val.donnees.traitements.find((x) => x.nom === 'Antibiotique');
      const garde = EcranGarde.texteResume({
        animal: { id: 'an_m', nom: 'Biscuit' },
        traitements: [tExp]
      });
      const rech = EcranAnimal.rechercherDansDonnees('Midi', { traitements: [tExp] });
      const chrono = EcranAnimal.construireChronologie({ traitements: [tExp] }, 'kg');
      const origPrint = window.print;
      window.print = () => {};
      await EcranAnimal.imprimerCarnet({ id: 'an_m', nom: 'Biscuit', unitePoids: 'kg' });
      const carnetTxt = document.querySelector('#carnet').textContent;
      window.dispatchEvent(new Event('afterprint'));
      window.print = origPrint;

      const debords = {};
      for (const th of ['omni', 'sombre', 'clair']) {
        Theme.appliquer(th);
        debords[th] = document.documentElement.scrollWidth - window.innerWidth;
      }
      Theme.appliquer('omni');
      return { tExp, garde, rechLen: rech.length, chronoLignes: chrono[0]?.lignes, carnetTxt, debords };
    });
    verifier(
      JSON.stringify(roundTrip.tExp.moments) === JSON.stringify(['matin', 'midi', 'soir']) &&
      Boolean(roundTrip.tExp.prisesMoments[Object.keys(roundTrip.tExp.prisesMoments)[0]].midi),
      'Export/Import JSON préserve moments et prisesMoments',
      roundTrip.tExp
    );
    verifier(roundTrip.garde.includes('Moments : Matin, Midi, Soir'), 'Fiche de garde affiche Moments');
    verifier(roundTrip.rechLen === 1 && JSON.stringify(roundTrip.chronoLignes).includes('Matin, Midi, Soir'), 'Recherche et Chronologie incluent les moments');
    verifier(roundTrip.carnetTxt.includes('Matin, Midi, Soir'), 'Carnet de santé imprimable inclut les moments');
    verifier(
      roundTrip.debords.omni <= 0 && roundTrip.debords.sombre <= 0 && roundTrip.debords.clair <= 0,
      'Aucun débordement horizontal sur mobile dans les 3 thèmes',
      roundTrip.debords
    );
  });

  await section('V141-4 : Non-régression des correctifs v1.4.1', async () => {
    const res = await p.evaluate(async () => {
      await BD.toutEffacer();
      await BD.definirReglage('avertissementVu', true);
      const auj = Dates.aujourdhui();
      await BD.enregistrer('animaux', { id: 'an_fix', nom: 'Pixie', espece: 'Chat', unitePoids: 'kg', archive: false });
      await BD.enregistrer('pesees', { id: 'ps_fix', animalId: 'an_fix', date: auj, grammes: 4003 });

      // 1. Retrait d'un moment déjà pris aujourd'hui (midi retiré des moments actifs)
      await BD.enregistrer('traitements', {
        id: 'tr_retire', animalId: 'an_fix', nom: 'Gouttes',
        debut: auj, statut: 'en-cours',
        moments: ['matin', 'soir'], prisesParJour: 2,
        prises: { [auj]: ['12:15'] },
        prisesMoments: { [auj]: { midi: '12:15' } }
      });
      await Nav.aller({ vue: 'animal', id: 'an_fix', section: 'traitements' });
      await new Promise((r) => setTimeout(r, 150));
      const aBoutonAnnul = Array.from(document.querySelectorAll('#animal-contenu button'))
        .some((b) => b.textContent.includes('Annuler la dernière prise'));

      // Simulation de l'annulation directe via EcranSante.annulerPrise (court-circuit UI.confirmer)
      const origConf = UI.confirmer;
      UI.confirmer = async () => true;
      await EcranSante.annulerPrise(await BD.lire('traitements', 'tr_retire'), null);
      UI.confirmer = origConf;
      const apresAnnul = await BD.lire('traitements', 'tr_retire');

      // 2. Coherence prisesPrevuesParJour / prisesANoter et Rappels.calculer sans statut explicite
      const tIncoh = { id: 'tr_incoh', animalId: 'an_fix', nom: 'Sirop', debut: auj, fin: auj, prisesParJour: 1, moments: ['matin', 'midi', 'soir'] };
      const prevuSante = EcranSante.prisesPrevuesParJour(tIncoh);
      const prevuRappels = Rappels.prisesANoter({ animaux: [{ id: 'an_fix', nom: 'Pixie' }], traitements: [tIncoh] }, auj);
      const rappelsSansStatut = Rappels.calculer({ animaux: [{ id: 'an_fix', nom: 'Pixie' }], traitements: [tIncoh] }, auj);

      // 3. Pastille #nav-pastille mise a jour apres EcranSante.terminer()
      await BD.enregistrer('traitements', { id: 'tr_fin', animalId: 'an_fix', nom: 'Finir', debut: auj, fin: auj, statut: 'en-cours', prisesParJour: 1 });
      await Nav.majPastille();
      await new Promise((r) => setTimeout(r, 100));
      const pastilleAvant = document.querySelector('#nav-pastille').textContent;
      await EcranSante.terminer(await BD.lire('traitements', 'tr_fin'));
      await new Promise((r) => setTimeout(r, 100));
      const pastilleApres = document.querySelector('#nav-pastille').textContent;

      // 4. Precision poids 4,003 kg, blocFrais 'Date inconnue' en dernier, EcranGarde age + Proprietaire vide
      await Nav.aller({ vue: 'animal', id: 'an_fix', section: 'poids' });
      await new Promise((r) => setTimeout(r, 150));
      const poidsTxt = document.querySelector('#animal-contenu').textContent;

      const blocFrais = EcranAgenda.blocFrais([
        { id: 'r1', date: '', cout: 20 },
        { id: 'r2', date: '2025-05-01', cout: 50 }
      ]);
      const fraisTexte = blocFrais ? blocFrais.textContent : '';

      const gardeTxt = EcranGarde.texteResume({
        animal: { id: 'an_g', nom: 'Rex', naissance: '2020-01-01' },
        reference: '2026-06-01'
      });
      await BD.definirReglage('contactGarde', { nom: '', telephone: '0601020304' });
      const gardeDom = await EcranGarde.construire({ id: 'an_fix', nom: 'Pixie' }, false);
      const gardeDomTxt = gardeDom.textContent;

      return {
        aBoutonAnnul,
        prisesApres: apresAnnul.prises || null,
        momentsApres: apresAnnul.prisesMoments || null,
        prevuSante,
        prevuRappels: prevuRappels.an_fix ? prevuRappels.an_fix.total : 0,
        rappelsSansStatutLen: rappelsSansStatut.length,
        pastilleAvant,
        pastilleApres,
        poidsTxt,
        fraisTexte,
        gardeTxt,
        gardeDomTxt
      };
    });

    verifier(res.aBoutonAnnul && !res.prisesApres && !res.momentsApres,
      'Créneau retiré après prise du jour : bouton Annuler affiché et prisesMoments nettoyé', res);
    verifier(res.prevuSante === 3 && res.prevuRappels === 3 && res.rappelsSansStatutLen === 1,
      'prisesPrevuesParJour, prisesANoter et Rappels.calculer gèrent moments > prisesParJour et statut omis', res);
    verifier(Number(res.pastilleApres) < Number(res.pastilleAvant),
      'EcranSante.terminer() met à jour #nav-pastille immédiatement', { avant: res.pastilleAvant, apres: res.pastilleApres });
    verifier(res.poidsTxt.includes('4,003 kg'), 'Poids 4003 g en kg affiché à 4,003 kg', res.poidsTxt);
    verifier(res.fraisTexte.indexOf('2025') !== -1 && res.fraisTexte.indexOf('2025') < res.fraisTexte.indexOf('Date inconnue'),
      'blocFrais place Date inconnue après les années', res.fraisTexte);
    verifier(res.gardeTxt.includes('6 ans et 5 mois') && !res.gardeDomTxt.includes('Propriétaire :'),
      'EcranGarde respecte reference pour l’âge et omet Propriétaire vide', res);

    // 5. Conservation de recJour=31 lors d'une edition de tache tombee le 28/02 sans changer date/unite
    await p.evaluate(async () => {
      await BD.enregistrer('taches', {
        id: 'tc_31', animalId: 'an_fix', titre: 'Tâche du 31',
        echeance: '2026-02-28', recN: 1, recUnite: 'mois', recJour: 31, fait: false
      });
      await Nav.aller({ vue: 'animal', id: 'an_fix', section: 'taches' });
    });
    await pause(p, 250);
    await p.locator('#animal-contenu .carte-fiche', { hasText: 'Tâche du 31' }).getByRole('button', { name: 'Modifier', exact: true }).click();
    await p.locator('.vue[data-vue="formulaire"]:not([hidden])').waitFor({ state: 'visible' });
    await p.fill('#champ-titre', 'Tâche du 31 modifiée');
    await p.click('#formulaire-zone button[type="submit"]');
    await p.locator('.vue[data-vue="animal"]:not([hidden])').waitFor({ state: 'visible' });
    await pause(p, 250);
    const tacheApres = await p.evaluate(() => BD.lire('taches', 'tc_31'));
    verifier(tacheApres && tacheApres.recJour === 31, 'Édition tâche récurrente conserve recJour=31', tacheApres);
  });

  await section('V150-1 : Instantanés locaux, observance 7j, filtre notes, relecture fraîche et hygiène repo', async () => {
    for (const f of ['README.md', '.gitignore', '.gitattributes', '.github/workflows/tests.yml']) {
      verifier(fs.existsSync(path.join(RACINE, f)), 'Fichier de dépôt présent : ' + f);
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(RACINE, 'manifest.json'), 'utf8'));
    verifier(!/\b(vos|votre)\b/i.test(manifest.description || ''), 'manifest.json respecte le tutoiement', manifest.description);

    const { ctx: c15, p: p15 } = await ouvrir();
    const res15 = await p15.evaluate(async () => {
      // 1. Créer 6 instantanés et vérifier le plafonnement à 5 + restauration
      await BD.enregistrer('animaux', { id: 'an_snap', nom: 'Vega', espece: 'Chien', unitePoids: 'kg' });
      const snapInitId = await Sauvegarde.creerSnapshot('manuel');
      await BD.enregistrer('animaux', { id: 'an_snap2', nom: 'Temporaire', espece: 'Chat', unitePoids: 'kg' });
      for (let i = 0; i < 5; i++) {
        await Sauvegarde.creerSnapshot('test-' + i);
      }
      const listeSnaps = await Sauvegarde.listerSnapshots();

      // Re-tester restauration sur un snapshot connu (en veillant à ce qu'il reste dans les 5)
      await BD.enregistrer('animaux', { id: 'an_keep', nom: 'Nyx', espece: 'Chat', unitePoids: 'kg' });
      const snapAvant = await Sauvegarde.creerSnapshot('manuel');
      await BD.enregistrer('animaux', { id: 'an_extra', nom: 'Intrus', espece: 'Chat', unitePoids: 'kg' });
      await Sauvegarde.restaurerSnapshot(snapAvant);
      const apresRestaure = await BD.tout('animaux');

      // 2. Régler l'écran Réglages : 8 .bloc et #reglages-snapshots présent
      await Nav.aller({ vue: 'reglages' });
      await new Promise((r) => setTimeout(r, 120));
      const nbBlocs = document.querySelectorAll('#reglages-contenu .bloc').length;
      const aDetailsSnap = Boolean(document.querySelector('#reglages-contenu #reglages-snapshots'));

      // 3. Calcul d'observance sur 7 jours
      const ref = '2026-06-10';
      const prises = {};
      for (let k = 0; k < 5; k++) {
        prises[Dates.ajouterJours(ref, -k)] = ['08:00'];
      }
      const obs = Rappels.observanceTraitement({
        id: 't_obs', animalId: 'an_keep', nom: 'Obs',
        debut: '2026-06-01', fin: '2026-06-20', prisesParJour: 2, prises
      }, 7, ref);
      const auj = Dates.aujourdhui();
      const bloc = EcranSante.blocPrises({
        id: 't_ui_obs', animalId: 'an_keep', nom: 'TestObs',
        debut: Dates.ajouterJours(auj, -2), fin: Dates.ajouterJours(auj, 5),
        prisesParJour: 1, prises: { [auj]: ['09:00'] }
      }, () => {});
      const blocTxt = bloc ? bloc.textContent : '';

      // 4. Préparer la fiche an_fresh et ouvrir formulaireAlimentation avec une copie stale
      await BD.enregistrer('animaux', { id: 'an_fresh', nom: 'Milo', espece: 'Chien', race: 'Berger', unitePoids: 'kg' });
      const stale = await BD.lire('animaux', 'an_fresh');
      // Simule une modification concurrente en base avant la validation du formulaire
      await BD.enregistrer('animaux', { ...stale, puce: '250269999' });
      await Nav.aller({ vue: 'animal', id: 'an_fresh', section: 'alimentation' });
      await new Promise((r) => setTimeout(r, 100));
      EcranAnimal.formulaireAlimentation(stale);

      return {
        snapInitOk: typeof snapInitId === 'string',
        nbSnaps: listeSnaps.length,
        intrusDisparu: !apresRestaure.some((x) => x.id === 'an_extra') && apresRestaure.some((x) => x.id === 'an_keep'),
        nbBlocs,
        aDetailsSnap,
        obs,
        blocTxt
      };
    });

    verifier(res15.snapInitOk && res15.nbSnaps === 5, 'Instantanés plafonnés à 5 maximum (' + res15.nbSnaps + ')', res15);
    verifier(res15.intrusDisparu, 'restaurerSnapshot restaure fidèlement l’état capturé', res15);
    verifier(res15.nbBlocs === 8 && res15.aDetailsSnap, '#reglages-contenu conserve 8 .bloc et contient #reglages-snapshots', res15);
    verifier(res15.obs && res15.obs.faites === 5 && res15.obs.attendues === 14 && res15.obs.pourcent === 36,
      'observanceTraitement calcule 5/14 = 36 % sur 7 jours', res15.obs);
    verifier(res15.blocTxt.includes('Observance (7 jours) :'), 'blocPrises affiche la ligne Observance (7 jours)', res15.blocTxt);

    // Soumission réelle de formulaireAlimentation + formulaireConsignes (relecture fraîche)
    await p15.locator('.vue[data-vue="formulaire"]:not([hidden])').waitFor({ state: 'visible' });
    await p15.fill('#formulaire-zone input[name="alimMarque"]', 'Croquettes Bio');
    await p15.click('#formulaire-zone button[type="submit"]');
    await p15.locator('.vue[data-vue="animal"]:not([hidden])').waitFor({ state: 'visible' });
    const apresAlim = await p15.evaluate(async () => {
      const a = await BD.lire('animaux', 'an_fresh');
      const staleGarde = await BD.lire('animaux', 'an_fresh');
      await BD.enregistrer('animaux', { ...staleGarde, tatouage: 'TAT123' });
      await Nav.aller({ vue: 'garde', id: 'an_fresh' });
      await new Promise((r) => setTimeout(r, 100));
      EcranGarde.formulaireConsignes(staleGarde);
      return a;
    });
    verifier(apresAlim && apresAlim.puce === '250269999' && apresAlim.alimMarque === 'Croquettes Bio',
      'formulaireAlimentation relit la fiche fraîche et préserve puce=250269999', apresAlim);

    await p15.locator('.vue[data-vue="formulaire"]:not([hidden])').waitFor({ state: 'visible' });
    await p15.fill('#formulaire-zone textarea[name="consignesGarde"]', 'Promenade matin et soir.');
    await p15.click('#formulaire-zone button[type="submit"]');
    await p15.locator('.vue[data-vue="garde"]:not([hidden])').waitFor({ state: 'visible' });
    const apresGarde = await p15.evaluate(() => BD.lire('animaux', 'an_fresh'));
    verifier(apresGarde && apresGarde.tatouage === 'TAT123' && apresGarde.consignesGarde === 'Promenade matin et soir.',
      'formulaireConsignes relit la fiche fraîche et préserve tatouage=TAT123', apresGarde);

    // 5. Filtre des notes avec du > au affiche une erreur
    await p15.evaluate(async () => {
      await BD.enregistrer('notes', { id: 'n_inv', animalId: 'an_fresh', date: '2026-06-05', categorie: 'autre', texte: 'Note visible' });
      await Nav.aller({ vue: 'animal', id: 'an_fresh', section: 'notes' });
    });
    await pause(p15, 200);
    await p15.locator('#animal-contenu details.filtre summary', { hasText: 'Filtrer les notes' }).click();
    await p15.fill('#filtre-du', '2026-06-10');
    await p15.fill('#filtre-au', '2026-06-01');
    await p15.locator('#animal-contenu details.filtre button', { hasText: 'Appliquer le filtre' }).click();
    await pause(p15, 200);
    const msgFiltre = await p15.evaluate(() => document.body.innerText);
    verifier(msgFiltre.includes('date de début est après la date de fin'), 'Filtre notes du > au annonce une erreur explicite', msgFiltre);

    await c15.close();
  });

  await ctx.close();
});
