/* Omni-Animalia — © 2026 Ferrus Dantioch
   Licence : Creative Commons BY-NC-ND 4.0 (texte complet dans le fichier LICENSE)
   https://creativecommons.org/licenses/by-nc-nd/4.0/ */

/* ============================================================
   ECRAN-SANTE — les parties « santé » de la fiche d'un animal :
   poids, vaccins, vermifuges et antiparasitaires, traitements,
   notes de santé.
   ============================================================ */
'use strict';

/* Noms de vaccins COURANTS proposés pendant la saisie, selon l'espèce.
   Ce ne sont que des propositions pour taper plus vite : aucun
   calendrier n'est jamais rempli à la place de la personne. */
const VACCINS_COURANTS = {
  chien: ['CHPPiL', 'CHPL', 'Maladie de Carré', 'Hépatite de Rubarth', 'Parvovirose', 'Parainfluenza', 'Leptospirose', 'Rage', 'Toux du chenil', 'Piroplasmose', 'Maladie de Lyme', 'Leishmaniose'],
  chat: ['Typhus (panleucopénie)', 'Coryza', 'Typhus et coryza', 'Leucose féline (FeLV)', 'Chlamydiose', 'Rage'],
  lapin: ['Myxomatose', 'Maladie hémorragique virale (VHD)', 'VHD type 2', 'Myxomatose et VHD'],
  furet: ['Maladie de Carré', 'Rage'],
  cheval: ['Grippe équine', 'Rhinopneumonie', 'Tétanos', 'Rage', 'Fièvre du Nil occidental'],
  oiseau: ['Maladie de Newcastle', 'Variole aviaire'],
  autre: ['Rage', 'Tétanos']
};

const EcranSante = {
  NOMS_AP: { vermifuge: 'Vermifuge', 'anti-puces': 'Anti-puces', 'anti-tiques': 'Anti-tiques', autre: 'Autre antiparasitaire' },
  NOMS_NOTES: { symptome: 'Symptôme', observation: 'Observation', examen: 'Résultat d’examen', allergie: 'Allergie', antecedent: 'Antécédent', autre: 'Autre' },
  filtreNotes: { du: '', au: '', categorie: '' },
  _animalNotesId: null,
  _verrousTraitements: new Map(),

  async _avecVerrouTraitement(id, fn) {
    const prec = this._verrousTraitements.get(id) || Promise.resolve();
    let courant;
    courant = prec.catch(() => {}).then(fn).finally(() => {
      if (this._verrousTraitements.get(id) === courant) this._verrousTraitements.delete(id);
    });
    this._verrousTraitements.set(id, courant);
    return courant;
  },

  reinitialiserFiltre() {
    this.filtreNotes = { du: '', au: '', categorie: '' };
    this._animalNotesId = null;
  },

  /* Les propositions de vaccins pour une espèce (saisie libre) */
  suggestionsVaccins(espece) {
    const e = (espece || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/chien|chiot/.test(e)) return VACCINS_COURANTS.chien;
    if (/chat|chaton/.test(e)) return VACCINS_COURANTS.chat;
    if (/lapin/.test(e)) return VACCINS_COURANTS.lapin;
    if (/furet/.test(e)) return VACCINS_COURANTS.furet;
    if (/cheval|poney|ane|mule/.test(e)) return VACCINS_COURANTS.cheval;
    if (/oiseau|poule|perroquet|canard|pigeon/.test(e)) return VACCINS_COURANTS.oiseau;
    return VACCINS_COURANTS.autre;
  },

  /* Les noms des vétérinaires enregistrés (pour la saisie semi-automatique) */
  async nomsVetos() {
    return (await BD.tout('veterinaires'))
      .map((v) => (v && typeof v.nom === 'string' ? v.nom : ''))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'fr'));
  },

  /* Trie du plus récent au plus ancien */
  recentsDabord(liste, champ) {
    return liste.sort((a, b) => {
      const va = (a && a[champ]) || '';
      const vb = (b && b[champ]) || '';
      if (va !== vb) return va < vb ? 1 : -1;
      const ia = String((a && a.id) ?? '');
      const ib = String((b && b.id) ?? '');
      return ia < ib ? 1 : ia > ib ? -1 : 0;
    });
  },

  /* « dans 5 jours », « en retard de 2 jours »… avec la classe de couleur */
  echeance(date) {
    const n = Dates.ecartJours(Dates.aujourdhui(), date);
    const classe = n < 0 ? 'etat retard' : n <= 7 ? 'etat bientot' : 'etat';
    return el('span', { class: classe, text: ' (' + Dates.relatif(date) + ')' });
  },

  /* ---------- Poids ---------- */
  fourchettePoids(a) {
    if (!a || typeof a !== 'object') return null;
    const min = a.poidsIdealMin;
    const max = a.poidsIdealMax;
    if (typeof min === 'number' && Number.isFinite(min) && min > 0 &&
        typeof max === 'number' && Number.isFinite(max) && max >= min) {
      return { minGrammes: min, maxGrammes: max };
    }
    return null;
  },

  async poids(zone, a) {
    const unite = a.unitePoids === 'g' ? 'g' : 'kg';
    const decimales = unite === 'kg' ? 4 : 1;
    const pesees = this.recentsDabord(await BD.parAnimal('pesees', a.id), 'date');
    EcranAnimal.entete(zone, 'Poids', 'Ajouter une pesée', () => this.formulairePesee(a, null));

    const conv = (g) => Graphique.convertir(g, unite);
    const fourchette = this.fourchettePoids(a);
    const aMinSeul = typeof a.poidsIdealMin === 'number' && Number.isFinite(a.poidsIdealMin) && a.poidsIdealMin > 0;
    const aMaxSeul = typeof a.poidsIdealMax === 'number' && Number.isFinite(a.poidsIdealMax) && a.poidsIdealMax > 0;
    const partielle = !fourchette && (aMinSeul || aMaxSeul);

    if (!a.archive || fourchette || partielle) {
      let corpsFourchette;
      if (fourchette) {
        const texteFourchette = fourchette.minGrammes === fourchette.maxGrammes
          ? 'Poids idéal visé : ' + UI.nombre(conv(fourchette.minGrammes), decimales) + ' ' + unite
          : 'De ' + UI.nombre(conv(fourchette.minGrammes), decimales) + ' à ' + UI.nombre(conv(fourchette.maxGrammes), decimales) + ' ' + unite;
        corpsFourchette = el('p', { class: 'ligne' }, el('strong', { class: 'mono', text: texteFourchette }));
      } else if (partielle) {
        const borne = aMinSeul
          ? 'Minimal : ' + UI.nombre(conv(a.poidsIdealMin), decimales) + ' ' + unite
          : 'Maximal : ' + UI.nombre(conv(a.poidsIdealMax), decimales) + ' ' + unite;
        corpsFourchette = el('p', { class: 'ligne discret', text: borne + ' (indique les deux bornes pour afficher la bande sur la courbe).' });
      } else {
        corpsFourchette = el('p', { class: 'discret', text: 'Aucune fourchette définie.' });
      }
      zone.append(el('div', { class: 'encart fourchette-poids' },
        el('p', { class: 'etiquette', text: 'Poids idéal (facultatif)' }),
        corpsFourchette,
        !a.archive ? el('div', { class: 'rangee-boutons' },
          bouton(fourchette || partielle ? 'Modifier le poids idéal' : 'Définir le poids idéal',
            () => this.formulairePoidsIdeal(a),
            { classe: 'secondaire', icone: fourchette || partielle ? 'crayon' : 'plus' }),
          (fourchette || partielle)
            ? bouton('Effacer le poids idéal', () => this.effacerPoidsIdeal(a), { classe: 'secondaire danger-discret', icone: 'poubelle' })
            : null) : null));
    }

    if (!pesees.length) return EcranAnimal.message(zone, 'Aucune pesée enregistrée.');

    const derniere = pesees[0];
    zone.append(el('p', { class: 'chiffre-cle' },
      el('span', { class: 'discret', text: 'Dernier poids : ' }),
      el('strong', { class: 'mono', text: UI.nombre(conv(derniere.grammes), decimales) + ' ' + unite }),
      el('span', { class: 'discret', text: ' le ' + Dates.fr(derniere.date) })));

    const dessin = Graphique.courbePoids(pesees, unite, fourchette);
    const legendeBase = pesees.length > 1 ? 'Évolution du poids (' + unite + ')' : 'Ajoute une deuxième pesée pour voir une courbe.';
    const legendeFourchette = fourchette
      ? (fourchette.minGrammes === fourchette.maxGrammes
        ? ' Bande : poids idéal ' + UI.nombre(conv(fourchette.minGrammes), decimales) + ' ' + unite + '.'
        : ' Bande : poids idéal de ' + UI.nombre(conv(fourchette.minGrammes), decimales) + ' à ' + UI.nombre(conv(fourchette.maxGrammes), decimales) + ' ' + unite + '.')
      : '';
    if (dessin) zone.append(el('figure', { class: 'carte figure-graphique' }, dessin,
      el('figcaption', { class: 'aide', text: legendeBase + legendeFourchette })));

    zone.append(el('h3', { class: 'sous-titre', text: 'Historique des pesées' }));
    pesees.forEach((p, i) => {
      const precedente = pesees[i + 1];
      let variation = null;
      if (precedente) {
        const diff = conv(p.grammes) - conv(precedente.grammes);
        const arrondi = Math.round(diff * 1000) / 1000;
        const texte = arrondi === 0 ? 'inchangé' : (arrondi > 0 ? '+' : '−') + UI.nombre(Math.abs(arrondi), decimales) + ' ' + unite;
        variation = EcranAnimal.ligne('Variation', texte + ' depuis le ' + Dates.fr(precedente.date));
      }
      zone.append(EcranAnimal.carteFiche({
        titre: UI.nombre(conv(p.grammes), decimales) + ' ' + unite + ' — ' + Dates.fr(p.date),
        lignes: [variation, EcranAnimal.ligne('Note', p.note)],
        modifier: a.archive ? null : () => this.formulairePesee(a, p),
        supprimer: a.archive ? null : () => EcranAnimal.supprimerFiche('pesees', p, 'Pesée du ' + Dates.fr(p.date))
      }));
    });
  },

  formulairePesee(a, pesee) {
    const unite = a.unitePoids === 'g' ? 'g' : 'kg';
    const valeurs = pesee
      ? { date: pesee.date, valeur: Graphique.convertir(pesee.grammes, unite), note: pesee.note }
      : { date: Dates.aujourdhui() };
    Formulaire.ouvrir({
      titre: (pesee ? 'Modifier une pesée' : 'Nouvelle pesée') + ' — ' + a.nom,
      valeurs,
      champs: [
        { nom: 'date', label: 'Date de la pesée', type: 'date', requis: true, pasDansFutur: true },
        { nom: 'valeur', label: 'Poids', type: 'nombre', requis: true, positif: true, unite, max: unite === 'kg' ? 3000 : 3000000,
          aide: unite === 'kg' ? 'En kilogrammes. Exemple : 4,5' : 'En grammes. Exemple : 850' },
        { nom: 'note', label: 'Note (facultative)', type: 'texte', long: 300 }
      ],
      enregistrer: async (v) => {
        const grammes = unite === 'kg' ? Math.round(v.valeur * 1000 * 10) / 10 : Math.round(v.valeur * 10) / 10;
        await BD.enregistrer('pesees', { ...(pesee || {}), animalId: a.id, date: v.date, grammes, note: v.note });
        return 'Pesée enregistrée.';
      }
    });
  },

  formulairePoidsIdeal(a) {
    if (!a || !a.id || a.archive) return;
    const unite = a.unitePoids === 'g' ? 'g' : 'kg';
    const max = unite === 'kg' ? 3000 : 3000000;
    const versGrammes = (val) => unite === 'kg' ? Math.round(val * 1000 * 10) / 10 : Math.round(val * 10) / 10;
    const valeurs = {
      poidsIdealMin: typeof a.poidsIdealMin === 'number' && Number.isFinite(a.poidsIdealMin) && a.poidsIdealMin > 0
        ? Graphique.convertir(a.poidsIdealMin, unite) : '',
      poidsIdealMax: typeof a.poidsIdealMax === 'number' && Number.isFinite(a.poidsIdealMax) && a.poidsIdealMax > 0
        ? Graphique.convertir(a.poidsIdealMax, unite) : ''
    };
    Formulaire.ouvrir({
      titre: 'Fourchette de poids idéal — ' + (a.nom || ''),
      intro: 'Facultatif : affiche une bande légère sur la courbe de poids.',
      valeurs,
      champs: [
        { nom: 'poidsIdealMin', label: 'Poids idéal minimal', type: 'nombre', positif: true, unite, max,
          aide: unite === 'kg' ? 'En kilogrammes. Exemple : 4,2' : 'En grammes. Exemple : 800' },
        { nom: 'poidsIdealMax', label: 'Poids idéal maximal', type: 'nombre', positif: true, unite, max,
          aide: 'Laisse les deux champs vides pour retirer la fourchette.' }
      ],
      valider: (v) => {
        const e = {};
        const aMin = typeof v.poidsIdealMin === 'number' && Number.isFinite(v.poidsIdealMin);
        const aMax = typeof v.poidsIdealMax === 'number' && Number.isFinite(v.poidsIdealMax);
        const videMin = v.poidsIdealMin === null;
        const videMax = v.poidsIdealMax === null;
        if (aMin && videMax) e.poidsIdealMax = 'Indique aussi le poids maximal (ou laisse les deux champs vides).';
        if (aMax && videMin) e.poidsIdealMin = 'Indique aussi le poids minimal (ou laisse les deux champs vides).';
        if (aMin && versGrammes(v.poidsIdealMin) <= 0) e.poidsIdealMin = 'Ce poids est trop petit.';
        if (aMax && versGrammes(v.poidsIdealMax) <= 0) e.poidsIdealMax = 'Ce poids est trop petit.';
        if (aMin && aMax && v.poidsIdealMax < v.poidsIdealMin) {
          e.poidsIdealMax = 'Le poids maximal doit être supérieur ou égal au poids minimal.';
        }
        return e;
      },
      enregistrer: async (v) => {
        const frais = await BD.lire('animaux', a.id);
        if (!frais) throw BD.erreur('Cet animal n’existe plus.');
        if (frais.archive) throw BD.erreur('Impossible de modifier un animal archivé.');
        const fiche = { ...frais };
        if (v.poidsIdealMin === null && v.poidsIdealMax === null) {
          delete fiche.poidsIdealMin;
          delete fiche.poidsIdealMax;
          await BD.enregistrer('animaux', fiche);
          return 'Fourchette de poids idéal retirée.';
        }
        fiche.poidsIdealMin = versGrammes(v.poidsIdealMin);
        fiche.poidsIdealMax = versGrammes(v.poidsIdealMax);
        await BD.enregistrer('animaux', fiche);
        return 'Fourchette de poids idéal enregistrée.';
      }
    });
  },

  async effacerPoidsIdeal(a) {
    if (!a || !a.id || a.archive) return;
    const ok = await UI.confirmer({
      titre: 'Effacer le poids idéal ?',
      message: 'La bande de poids idéal sera retirée de la courbe.',
      oui: 'Effacer', danger: true
    });
    if (!ok) return;
    try {
      const frais = await BD.lire('animaux', a.id);
      if (!frais) {
        UI.annoncer('Cet animal n’existe plus.', 'erreur');
        await Nav.remplacer({ vue: 'accueil' });
        return;
      }
      if (frais.archive) return;
      const fiche = { ...frais };
      delete fiche.poidsIdealMin;
      delete fiche.poidsIdealMax;
      await BD.enregistrer('animaux', fiche);
      UI.annoncer('Fourchette de poids idéal retirée.');
      if (EcranAnimal.animal && EcranAnimal.animal.id === a.id) {
        await EcranAnimal.rafraichir();
      }
    } catch (e) {
      UI.annoncer(UI.messageErreur(e), 'erreur');
    }
  },

  /* ---------- Vaccins ---------- */
  async vaccins(zone, a) {
    const liste = this.recentsDabord(await BD.parAnimal('vaccins', a.id), 'date');
    EcranAnimal.entete(zone, 'Vaccins', 'Ajouter un vaccin', () => this.formulaireVaccin(a, null));
    if (!liste.length) return EcranAnimal.message(zone, 'Aucun vaccin enregistré.');

    // Seul le DERNIER vaccin de chaque nom porte le rappel « actif »
    const vus = new Set();
    for (const v of liste) {
      const nom = (v && typeof v.nom === 'string') ? v.nom : '';
      const cle = nom.trim().toLowerCase();
      const actif = !vus.has(cle);
      vus.add(cle);
      const rappel = v.rappel
        ? EcranAnimal.ligne('Prochain rappel', Dates.fr(v.rappel), actif ? this.echeance(v.rappel) : el('span', { class: 'discret', text: ' (déjà renouvelé)' }))
        : null;
      zone.append(EcranAnimal.carteFiche({
        titre: nom,
        lignes: [
          EcranAnimal.ligne('Date', Dates.fr(v.date)), rappel,
          EcranAnimal.ligne('Vétérinaire', v.veterinaire), EcranAnimal.ligne('Numéro de lot', v.lot),
          EcranAnimal.ligne('Note', v.note)],
        autres: actif && v.rappel && !a.archive
          ? bouton('Noter le rappel fait', () => this.formulaireVaccin(a, null, { nom, veterinaire: v.veterinaire, date: Dates.aujourdhui() }), { classe: 'secondaire', icone: 'coche' })
          : null,
        modifier: a.archive ? null : () => this.formulaireVaccin(a, v),
        supprimer: a.archive ? null : () => EcranAnimal.supprimerFiche('vaccins', v, (nom || 'Vaccin') + ' du ' + Dates.fr(v.date))
      }));
    }
  },

  async formulaireVaccin(a, vaccin, depart) {
    try {
      const vetos = await this.nomsVetos();
      Formulaire.ouvrir({
        titre: (vaccin ? 'Modifier un vaccin' : 'Nouveau vaccin') + ' — ' + (a.nom || ''),
        valeurs: vaccin || depart || { date: Dates.aujourdhui() },
        champs: [
          { nom: 'nom', label: 'Nom du vaccin', type: 'texte', requis: true, long: 120, suggestions: this.suggestionsVaccins(a.espece),
            aide: 'Des noms courants sont proposés pendant la saisie. Rien n’est rempli à ta place : reporte ce qui est écrit sur le carnet ou l’ordonnance.' },
          { nom: 'date', label: 'Date de la vaccination', type: 'date', requis: true, pasDansFutur: true },
          { nom: 'rappel', label: 'Date du prochain rappel', type: 'date', aide: 'Celle indiquée par le vétérinaire. Laisse vide si aucun rappel n’est prévu.' },
          { nom: 'veterinaire', label: 'Vétérinaire', type: 'texte', long: 120, suggestions: vetos },
          { nom: 'lot', label: 'Numéro de lot (facultatif)', type: 'texte', long: 60 },
          { nom: 'note', label: 'Note', type: 'zone' }
        ],
        valider: (v) => (v.rappel && v.date && v.rappel <= v.date ? { rappel: 'Le rappel doit être après la date de vaccination.' } : {}),
        enregistrer: async (v) => {
          await BD.enregistrer('vaccins', { ...(vaccin || {}), ...v, animalId: a.id });
          return 'Vaccin enregistré.';
        }
      });
    } catch (e) {
      UI.annoncer(UI.messageErreur(e), 'erreur');
    }
  },

  /* ---------- Vermifuges et antiparasitaires ---------- */
  async antiparasitaires(zone, a) {
    const liste = this.recentsDabord(await BD.parAnimal('antiparasitaires', a.id), 'date');
    EcranAnimal.entete(zone, 'Vermifuges et antiparasitaires', 'Ajouter une prise', () => this.formulaireAP(a, null));
    if (!liste.length) return EcranAnimal.message(zone, 'Aucune prise enregistrée.');
    const vus = new Set();
    for (const x of liste) {
      const nomType = Object.prototype.hasOwnProperty.call(this.NOMS_AP, x.type) ? this.NOMS_AP[x.type] : 'Antiparasitaire';
      const cle = x.type === 'autre' ? 'autre:' + (x.produit || '').trim().toLowerCase() : (x.type || '');
      const actif = !vus.has(cle);
      vus.add(cle);
      const prochaine = x.prochaine
        ? EcranAnimal.ligne('Prochaine prise', Dates.fr(x.prochaine), actif ? this.echeance(x.prochaine) : el('span', { class: 'discret', text: ' (déjà faite)' }))
        : null;
      zone.append(EcranAnimal.carteFiche({
        titre: nomType + (x.produit ? ' — ' + x.produit : ''),
        lignes: [EcranAnimal.ligne('Date', Dates.fr(x.date)), prochaine, EcranAnimal.ligne('Dose', x.dose), EcranAnimal.ligne('Note', x.note)],
        autres: actif && x.prochaine && !a.archive
          ? bouton('Noter la prise suivante', () => this.formulaireAP(a, null, { type: x.type, produit: x.produit, dose: x.dose, date: Dates.aujourdhui() }), { classe: 'secondaire', icone: 'coche' })
          : null,
        modifier: a.archive ? null : () => this.formulaireAP(a, x),
        supprimer: a.archive ? null : () => EcranAnimal.supprimerFiche('antiparasitaires', x, nomType + ' du ' + Dates.fr(x.date))
      }));
    }
  },

  formulaireAP(a, fiche, depart) {
    Formulaire.ouvrir({
      titre: (fiche ? 'Modifier une prise' : 'Nouvelle prise') + ' — ' + a.nom,
      valeurs: fiche || depart || { date: Dates.aujourdhui() },
      champs: [
        { nom: 'type', label: 'Type', type: 'radios', requis: true, options: Object.entries(this.NOMS_AP).map(([valeur, texte]) => ({ valeur, texte })) },
        { nom: 'produit', label: 'Produit', type: 'texte', long: 120 },
        { nom: 'date', label: 'Date de la prise', type: 'date', requis: true, pasDansFutur: true },
        { nom: 'prochaine', label: 'Date de la prochaine prise', type: 'date' },
        { nom: 'dose', label: 'Dose', type: 'texte', long: 100, placeholder: 'exemple : 1 comprimé' },
        { nom: 'note', label: 'Note', type: 'zone' }
      ],
      valider: (v) => (v.prochaine && v.date && v.prochaine <= v.date ? { prochaine: 'La prochaine prise doit être après celle-ci.' } : {}),
      enregistrer: async (v) => {
        await BD.enregistrer('antiparasitaires', { ...(fiche || {}), ...v, animalId: a.id });
        return 'Prise enregistrée.';
      }
    });
  },

  /* ---------- Traitements et médicaments ---------- */
  async traitements(zone, a) {
    const liste = this.recentsDabord(await BD.parAnimal('traitements', a.id), 'debut');
    EcranAnimal.entete(zone, 'Traitements et médicaments', 'Ajouter un traitement', () => this.formulaireTraitement(a, null));
    if (!liste.length) return EcranAnimal.message(zone, 'Aucun traitement enregistré.');
    const enCours = liste.filter((t) => t.statut !== 'termine');
    const finis = liste.filter((t) => t.statut === 'termine');
    const carte = (t) => EcranAnimal.carteFiche({
      titre: t.nom || '',
      classe: t.statut === 'termine' ? 'termine' : '',
      lignes: [
        EcranAnimal.ligne('Statut', t.statut === 'termine' ? 'Terminé' : 'En cours'),
        EcranAnimal.ligne('Dose', t.dose), EcranAnimal.ligne('Fréquence', t.frequence),
        t.moments && t.moments.length ? EcranAnimal.ligne('Moments', this.texteMoments(t.moments)) : null,
        EcranAnimal.ligne('Début', t.debut && Dates.estValide(t.debut) ? Dates.fr(t.debut) : ''),
        EcranAnimal.ligne('Fin', t.fin && Dates.estValide(t.fin) ? Dates.fr(t.fin) : '', t.fin && Dates.estValide(t.fin) && t.statut !== 'termine' ? this.echeance(t.fin) : null),
        t.prisesParJour ? EcranAnimal.ligne('Prises par jour', String(t.prisesParJour)) : null,
        EcranAnimal.ligne('Note', t.note),
        t.statut !== 'termine' && this.prisesPrevuesParJour(t) ? this.blocPrises(t, a.archive ? null : () => EcranAnimal.rafraichir()) : null],
      autres: t.statut !== 'termine' && !a.archive ? bouton('Marquer terminé', () => this.terminer(t), { classe: 'secondaire', icone: 'coche' }) : null,
      modifier: a.archive ? null : () => this.formulaireTraitement(a, t),
      supprimer: a.archive ? null : () => EcranAnimal.supprimerFiche('traitements', t, t.nom || 'Traitement')
    });
    zone.append(el('h3', { class: 'sous-titre', text: 'En cours (' + enCours.length + ')' }));
    if (!enCours.length) zone.append(el('p', { class: 'discret', text: 'Aucun traitement en cours.' }));
    enCours.forEach((t) => zone.append(carte(t)));
    if (finis.length) {
      zone.append(el('h3', { class: 'sous-titre', text: 'Terminés (' + finis.length + ')' }));
      finis.forEach((t) => zone.append(carte(t)));
    }
  },

  /* ---------- Les prises du jour (traitements avec « prises par jour » ou moments) ---------- */

  texteMoments(moments) {
    return normaliserMoments(moments).map((m) => LIBELLES_MOMENTS[m]).join(', ');
  },

  prisesPrevuesParJour(t) {
    if (!t || typeof t !== 'object') return 0;
    const nbPrises = (typeof t.prisesParJour === 'number' && Number.isFinite(t.prisesParJour) && t.prisesParJour > 0)
      ? t.prisesParJour : 0;
    const nbMoments = normaliserMoments(t.moments).length;
    return Math.max(nbPrises, nbMoments);
  },

  prisesDuJour(t, jour) {
    const liste = t && t.prises && Array.isArray(t.prises[jour]) ? t.prises[jour] : [];
    return liste.slice().sort();
  },

  prisesMomentsDuJour(t, jour) {
    const res = Object.create(null);
    const map = t && t.prisesMoments && typeof t.prisesMoments === 'object' && !Array.isArray(t.prisesMoments) &&
      Object.prototype.hasOwnProperty.call(t.prisesMoments, jour)
      ? t.prisesMoments[jour] : null;
    if (!map || typeof map !== 'object' || Array.isArray(map)) return res;
    for (const m of MOMENTS_PRISE) {
      if (Object.prototype.hasOwnProperty.call(map, m) && Dates.heureValide(map[m])) {
        res[m] = map[m];
      }
    }
    return res;
  },

  formaterPrisesJour(t, jour) {
    const heures = this.prisesDuJour(t, jour);
    const mj = this.prisesMomentsDuJour(t, jour);
    const restantes = heures.slice();
    const morceaux = [];
    for (const m of MOMENTS_PRISE) {
      if (mj[m]) {
        const idx = restantes.indexOf(mj[m]);
        if (idx >= 0) restantes.splice(idx, 1);
        morceaux.push(LIBELLES_MOMENTS[m] + ' ' + this.heureLisible(mj[m]));
      }
    }
    for (const h of restantes) morceaux.push(this.heureLisible(h));
    return morceaux.join(', ');
  },

  /* « 08:05 » → « 8 h 05 » */
  heureLisible(h) {
    if (typeof h !== 'string' || !h.includes(':')) return String(h || '');
    const [hh, mm] = h.split(':');
    const nh = Number(hh);
    if (!Number.isFinite(nh)) return h;
    return nh + ' h ' + (mm || '00');
  },

  /* Le petit encadré « Aujourd'hui : 1 prise sur 2 (Matin 8 h 05) » + boutons.
     « apres » : ce qu'il faut redessiner ensuite (null = lecture seule). */
  blocPrises(t, apres) {
    const prevues = this.prisesPrevuesParJour(t);
    if (!prevues) return null;
    const jour = Dates.aujourdhui();
    const hierJour = Dates.ajouterJours(jour, -1);
    const auj = this.prisesDuJour(t, jour);
    const hier = this.prisesDuJour(t, hierJour);
    const moments = normaliserMoments(t.moments);
    const mj = this.prisesMomentsDuJour(t, jour);
    const complet = auj.length >= prevues;
    const detailAuj = this.formaterPrisesJour(t, jour);
    const detailHier = this.formaterPrisesJour(t, hierJour);
    const texte = auj.length
      ? auj.length + ' prise' + (auj.length > 1 ? 's' : '') + ' sur ' + prevues + ' (' + detailAuj + ')'
      : 'aucune prise notée sur ' + prevues + ' prévue' + (prevues > 1 ? 's' : '');
    const obs = typeof Rappels !== 'undefined' && Rappels.observanceTraitement
      ? Rappels.observanceTraitement(t, 7, jour)
      : null;
    const bloc = el('div', { class: 'encart prises' + (complet ? ' complet' : '') },
      el('p', { class: 'ligne' }, el('span', { class: 'ligne-libelle', text: 'Aujourd’hui : ' }), el('strong', { text: texte })),
      complet ? el('p', { class: 'ligne', text: '✓ Toutes les prises du jour sont notées.' }) : null,
      hier.length ? el('p', { class: 'ligne discret', text: 'Hier : ' + hier.length + ' prise' + (hier.length > 1 ? 's' : '') + ' (' + detailHier + ')' }) : null,
      obs ? el('p', { class: 'ligne discret', text: 'Observance (7 jours) : ' + obs.pourcent + ' % (' + obs.faites + '/' + obs.attendues + ')' }) : null);
    if (apres) {
      if (moments.length) {
        const rangeeMoments = el('div', { class: 'prises-moments', role: 'group', 'aria-label': 'Moments de prise du jour' });
        for (const m of moments) {
          const heureMoment = mj[m];
          const pris = Boolean(heureMoment);
          const libelle = LIBELLES_MOMENTS[m];
          rangeeMoments.append(el('button', {
            type: 'button',
            class: 'bouton bouton-moment' + (pris ? ' pris' : ''),
            'data-moment': m,
            'aria-pressed': pris ? 'true' : 'false',
            text: pris ? '✓ ' + libelle + ' (' + this.heureLisible(heureMoment) + ')' : libelle,
            onclick: pris ? () => this.annulerPrise(t, apres, m) : () => this.noterPrise(t, apres, m)
          }));
        }
        bloc.append(rangeeMoments);
        const nbMomentsActifsPris = moments.filter((m) => Boolean(mj[m])).length;
        const aPrisesSansCreneau = auj.length > nbMomentsActifsPris;
        const peutNoterLibre = prevues > moments.length;
        if (peutNoterLibre || aPrisesSansCreneau) {
          bloc.append(el('div', { class: 'rangee-boutons' },
            peutNoterLibre ? bouton('Noter une prise maintenant', () => this.noterPrise(t, apres), { classe: complet ? 'secondaire' : 'principal', icone: 'coche' }) : null,
            aPrisesSansCreneau ? bouton('Annuler la dernière prise', () => this.annulerPrise(t, apres), { classe: 'secondaire', icone: 'restaurer' }) : null));
        }
      } else {
        bloc.append(el('div', { class: 'rangee-boutons' },
          bouton('Noter une prise maintenant', () => this.noterPrise(t, apres), { classe: complet ? 'secondaire' : 'principal', icone: 'coche' }),
          auj.length ? bouton('Annuler la dernière prise', () => this.annulerPrise(t, apres), { classe: 'secondaire', icone: 'restaurer' }) : null));
      }
    }
    return bloc;
  },

  _purgerHistoriquePrises(brut, jour, copierValeur) {
    const res = {};
    if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return res;
    for (const j of Object.keys(brut)) {
      if (!Dates.estValide(j) || j > jour) continue;
      const ec = Dates.ecartJours(j, jour);
      if (!Number.isFinite(ec) || ec > 120) continue;
      const val = copierValeur(brut[j]);
      if (val) res[j] = val;
    }
    return res;
  },

  /* Note une prise à l'heure actuelle (éventuellement associée à un moment matin/midi/soir).
     Si toutes les prises du jour sont déjà notées, on demande confirmation : évite de donner deux fois. */
  async noterPrise(t, apres, moment) {
    if (!t || !t.id) return;
    const momentValide = typeof moment === 'string' && MOMENTS_PRISE.includes(moment) ? moment : null;
    return this._avecVerrouTraitement(t.id, async () => {
      try {
        let frais = await BD.lire('traitements', t.id);      // la version la plus récente
        if (!frais) {
          UI.annoncer('Ce traitement n’existe plus.', 'erreur');
          if (apres) await apres();
          return;
        }
        if (frais.statut === 'termine') {
          UI.annoncer('Ce traitement est déjà terminé.', 'erreur');
          if (apres) await apres();
          return;
        }
        const jour = Dates.aujourdhui();
        if (momentValide && this.prisesMomentsDuJour(frais, jour)[momentValide]) {
          if (apres) await apres();
          return;
        }
        const deja = this.prisesDuJour(frais, jour);
        if (deja.length >= 48) {
          UI.annoncer('Maximum de 48 prises par jour atteint pour ce traitement.', 'erreur');
          return;
        }
        const prevues = this.prisesPrevuesParJour(frais);
        if (prevues && deja.length >= prevues) {
          const ok = await UI.confirmer({
            titre: 'Toutes les prises du jour sont déjà notées',
            message: [
              (frais.nom || 'Traitement') + ' : ' + deja.length + ' prise(s) déjà notée(s) aujourd’hui (' + this.formaterPrisesJour(frais, jour) + '), pour ' + prevues + ' prévue(s).',
              'Vérifie bien avant de redonner une dose. En cas de doute, demande au vétérinaire.'
            ],
            oui: 'Noter une prise de plus', non: 'Ne rien noter'
          });
          if (!ok) return;
          frais = await BD.lire('traitements', t.id);
          if (!frais) {
            UI.annoncer('Ce traitement n’existe plus.', 'erreur');
            if (apres) await apres();
            return;
          }
          if (frais.statut === 'termine') {
            UI.annoncer('Ce traitement est déjà terminé.', 'erreur');
            if (apres) await apres();
            return;
          }
          if (momentValide && this.prisesMomentsDuJour(frais, jour)[momentValide]) {
            if (apres) await apres();
            return;
          }
          if (this.prisesDuJour(frais, jour).length >= 48) {
            UI.annoncer('Maximum de 48 prises par jour atteint pour ce traitement.', 'erreur');
            return;
          }
        }
        const d = new Date();
        const heure = Dates.deuxChiffres(d.getHours()) + ':' + Dates.deuxChiffres(d.getMinutes());
        const prises = this._purgerHistoriquePrises(frais.prises, jour, (arr) => (Array.isArray(arr) && arr.length ? arr.slice() : null));
        prises[jour] = [...(prises[jour] || []), heure].sort();
        const maxJours = typeof MAX_PRISES_JOURS === 'number' ? MAX_PRISES_JOURS : 400;
        const cles = Object.keys(prises).sort();
        while (cles.length > maxJours) {
          const plusVieille = cles.shift();
          if (plusVieille !== jour) delete prises[plusVieille];
        }
        const prisesMoments = this._purgerHistoriquePrises(frais.prisesMoments, jour, (map) => {
          if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
          const propre = {};
          for (const m of MOMENTS_PRISE) {
            if (Object.prototype.hasOwnProperty.call(map, m) && Dates.heureValide(map[m])) propre[m] = map[m];
          }
          return Object.keys(propre).length ? propre : null;
        });
        if (momentValide) {
          prisesMoments[jour] = { ...(prisesMoments[jour] || {}), [momentValide]: heure };
          const clesM = Object.keys(prisesMoments).sort();
          while (clesM.length > maxJours) {
            const plusVieilleM = clesM.shift();
            if (plusVieilleM !== jour) delete prisesMoments[plusVieilleM];
          }
        }
        const maj = { ...frais, prises };
        if (Object.keys(prisesMoments).length) maj.prisesMoments = prisesMoments;
        else delete maj.prisesMoments;
        await BD.enregistrer('traitements', maj);
        const prevuesApres = this.prisesPrevuesParJour(maj);
        const libMoment = momentValide ? ' (' + LIBELLES_MOMENTS[momentValide] + ')' : '';
        UI.annoncer('Prise' + libMoment + ' notée à ' + this.heureLisible(heure) + ' (' + prises[jour].length + ' sur ' + (prevuesApres || '?') + ' aujourd’hui).');
        if (apres) await apres();
      } catch (e) {
        UI.annoncer(UI.messageErreur(e), 'erreur');
      }
    });
  },

  async annulerPrise(t, apres, moment) {
    if (!t || !t.id) return;
    const momentValide = typeof moment === 'string' && MOMENTS_PRISE.includes(moment) ? moment : null;
    return this._avecVerrouTraitement(t.id, async () => {
      try {
        let frais = await BD.lire('traitements', t.id);
        if (!frais) {
          UI.annoncer('Ce traitement n’existe plus.', 'erreur');
          if (apres) await apres();
          return;
        }
        const jour = Dates.aujourdhui();
        const auj = this.prisesDuJour(frais, jour);
        const mj = this.prisesMomentsDuJour(frais, jour);
        const momentsActifs = normaliserMoments(frais.moments);
        let cibleHeure = '';
        if (momentValide) {
          if (!mj[momentValide]) return;
          cibleHeure = mj[momentValide];
        } else {
          if (!auj.length) return;
          const sansCreneau = auj.slice();
          for (const m of momentsActifs) {
            if (mj[m]) {
              const idx = sansCreneau.indexOf(mj[m]);
              if (idx >= 0) sansCreneau.splice(idx, 1);
            }
          }
          cibleHeure = sansCreneau.length ? sansCreneau[sansCreneau.length - 1] : auj[auj.length - 1];
        }
        const libMoment = momentValide ? ' (' + LIBELLES_MOMENTS[momentValide] + ')' : '';
        const ok = await UI.confirmer({
          titre: 'Annuler cette prise ?',
          message: 'La prise' + libMoment + ' notée à ' + this.heureLisible(cibleHeure) + ' aujourd’hui sera retirée.',
          oui: 'Retirer la prise', danger: true
        });
        if (!ok) return;
        frais = await BD.lire('traitements', t.id);
        if (!frais) {
          UI.annoncer('Ce traitement n’existe plus.', 'erreur');
          if (apres) await apres();
          return;
        }
        const auj2 = this.prisesDuJour(frais, jour);
        const mj2 = this.prisesMomentsDuJour(frais, jour);
        const prises = { ...(frais.prises || {}) };
        const prisesMoments = { ...(frais.prisesMoments || {}) };

        if (momentValide) {
          if (!mj2[momentValide]) return;
          const heureRetiree = mj2[momentValide];
          const jourMoments = { ...mj2 };
          delete jourMoments[momentValide];
          if (Object.keys(jourMoments).length) prisesMoments[jour] = jourMoments;
          else delete prisesMoments[jour];

          const restantes = auj2.slice();
          const idx = restantes.indexOf(heureRetiree);
          if (idx >= 0) restantes.splice(idx, 1);
          else if (restantes.length) restantes.pop();
          if (restantes.length) prises[jour] = restantes;
          else delete prises[jour];
        } else {
          if (!auj2.length) return;
          const momentsActifs2 = normaliserMoments(frais.moments);
          const sansCreneau2 = auj2.slice();
          for (const m of momentsActifs2) {
            if (mj2[m]) {
              const idx = sansCreneau2.indexOf(mj2[m]);
              if (idx >= 0) sansCreneau2.splice(idx, 1);
            }
          }
          const restantes = auj2.slice();
          if (sansCreneau2.length) {
            const heureCible2 = sansCreneau2[sansCreneau2.length - 1];
            const idx = restantes.lastIndexOf(heureCible2);
            if (idx >= 0) restantes.splice(idx, 1);
            const jourMoments = { ...mj2 };
            for (const m of MOMENTS_PRISE.slice().reverse()) {
              if (!momentsActifs2.includes(m) && jourMoments[m] === heureCible2) {
                delete jourMoments[m];
                break;
              }
            }
            if (Object.keys(jourMoments).length) prisesMoments[jour] = jourMoments;
            else delete prisesMoments[jour];
          } else {
            const heureCible2 = restantes.pop();
            const jourMoments = { ...mj2 };
            for (const m of MOMENTS_PRISE.slice().reverse()) {
              if (jourMoments[m] === heureCible2) { delete jourMoments[m]; break; }
            }
            if (Object.keys(jourMoments).length) prisesMoments[jour] = jourMoments;
            else delete prisesMoments[jour];
          }
          if (restantes.length) prises[jour] = restantes;
          else delete prises[jour];
        }

        const maj = { ...frais };
        if (Object.keys(prises).length) maj.prises = prises;
        else delete maj.prises;
        if (Object.keys(prisesMoments).length) maj.prisesMoments = prisesMoments;
        else delete maj.prisesMoments;
        await BD.enregistrer('traitements', maj);
        UI.annoncer('Prise retirée.');
        if (apres) await apres();
      } catch (e) {
        UI.annoncer(UI.messageErreur(e), 'erreur');
      }
    });
  },

  async terminer(t) {
    if (!t || !t.id) return;
    return this._avecVerrouTraitement(t.id, async () => {
      try {
        const frais = await BD.lire('traitements', t.id);
        if (!frais) {
          UI.annoncer('Ce traitement n’existe plus.', 'erreur');
          if (EcranAnimal.animal) await EcranAnimal.rafraichir();
          return;
        }
        if (frais.statut === 'termine') return;
        const aujourdhui = Dates.aujourdhui();
        const fiche = { ...frais, statut: 'termine' };
        if (fiche.debut && fiche.debut > aujourdhui) {
          delete fiche.fin;
        } else {
          if (!fiche.fin || fiche.fin > aujourdhui) fiche.fin = aujourdhui;
          if (fiche.debut && fiche.fin < fiche.debut) fiche.fin = fiche.debut;
        }
        await BD.enregistrer('traitements', fiche);
        UI.annoncer('Traitement marqué terminé.');
        if (EcranAnimal.animal) await EcranAnimal.rafraichir();
      } catch (e) {
        UI.annoncer(UI.messageErreur(e), 'erreur');
      }
    });
  },

  formulaireTraitement(a, t) {
    const momentsInit = t ? normaliserMoments(t.moments) : [];
    let dernierAuto = t && momentsInit.length && t.prisesParJour === momentsInit.length ? momentsInit.length : 0;
    Formulaire.ouvrir({
      titre: (t ? 'Modifier un traitement' : 'Nouveau traitement') + ' — ' + a.nom,
      valeurs: t ? { ...t, moments: momentsInit } : { debut: Dates.aujourdhui(), statut: 'en-cours', moments: [] },
      champs: [
        { nom: 'nom', label: 'Nom du médicament ou du traitement', type: 'texte', requis: true, long: 150 },
        { nom: 'dose', label: 'Dose', type: 'texte', long: 100, placeholder: 'exemple : 1/2 comprimé' },
        { nom: 'frequence', label: 'Fréquence', type: 'texte', long: 150, placeholder: 'exemple : tous les jours, ou lundi et jeudi' },
        { nom: 'moments', label: 'Moments de prise (facultatif)', type: 'cases',
          options: MOMENTS_PRISE.map((m) => ({ valeur: m, texte: LIBELLES_MOMENTS[m] })),
          aide: 'Coche Matin, Midi et/ou Soir pour suivre séparément chaque créneau du jour (combinable avec la fréquence).' },
        { nom: 'prisesParJour', label: 'Nombre de prises par jour (facultatif)', type: 'nombre', entier: true, positif: true, max: 24,
          aide: 'Permet de cocher chaque prise, pour ne jamais se demander « est-ce que je lui ai déjà donné ? ».' },
        { nom: 'debut', label: 'Date de début', type: 'date' },
        { nom: 'fin', label: 'Date de fin', type: 'date', aide: 'Si elle est connue. Elle apparaîtra dans les rappels tant que le traitement est en cours.' },
        { nom: 'statut', label: 'Statut', type: 'radios', requis: true, options: [{ valeur: 'en-cours', texte: 'En cours' }, { valeur: 'termine', texte: 'Terminé' }] },
        { nom: 'note', label: 'Note', type: 'zone' }
      ],
      surChangement: (form, ev) => {
        if (!ev || !ev.target) return;
        if (ev.target.name === 'prisesParJour') {
          dernierAuto = 0;
          return;
        }
        if (ev.target.name === 'moments') {
          const nb = $$('input[name="moments"]:checked', form).length;
          const champPrises = $('#champ-prisesParJour', form);
          if (!champPrises) return;
          const val = champPrises.value.trim();
          if (val === '' || (dernierAuto > 0 && val === String(dernierAuto))) {
            champPrises.value = nb > 0 ? String(nb) : '';
            dernierAuto = nb;
          }
        }
      },
      valider: (v) => {
        const e = {};
        if (v.fin && v.debut && v.fin < v.debut) e.fin = 'La fin ne peut pas être avant le début.';
        const mNorm = normaliserMoments(v.moments);
        if (mNorm.length && typeof v.prisesParJour === 'number' && v.prisesParJour < mNorm.length) {
          e.prisesParJour = 'Indique au moins ' + mNorm.length + ' prise(s) par jour pour les moments cochés (ou laisse vide).';
        }
        return e;
      },
      enregistrer: async (v) => {
        const mNorm = normaliserMoments(v.moments);
        const fiche = { ...(t || {}), ...v, animalId: a.id };
        if (mNorm.length) {
          fiche.moments = mNorm;
          if (fiche.prisesParJour === null || fiche.prisesParJour === undefined) fiche.prisesParJour = mNorm.length;
        } else {
          delete fiche.moments;
        }
        await BD.enregistrer('traitements', fiche);
        return 'Traitement enregistré.';
      }
    });
  },

  /* ---------- Notes de santé (journal daté, avec filtre) ---------- */
  async notes(zone, a) {
    if (this._animalNotesId && this._animalNotesId !== a.id) this.reinitialiserFiltre();
    this._animalNotesId = a.id;
    const toutes = this.recentsDabord(await BD.parAnimal('notes', a.id), 'date');
    EcranAnimal.entete(zone, 'Notes de santé', 'Ajouter une note', () => this.formulaireNote(a, null));

    const allergies = toutes.filter((n) => n.categorie === 'allergie');
    if (allergies.length || a.alimEviter) {
      zone.append(el('div', { class: 'encart attention' },
        el('p', { class: 'etiquette', text: 'Allergies connues' }),
        el('ul', {}, allergies.map((n) => el('li', { text: n.texte || 'Allergie notée le ' + Dates.fr(n.date) })),
          a.alimEviter ? el('li', { text: 'Aliments à éviter : ' + a.alimEviter }) : null)));
    }
    if (!toutes.length) return EcranAnimal.message(zone, 'Aucune note pour l’instant : symptômes, observations, résultats d’examens, allergies, antécédents…');

    // Le filtre (par dates et par type)
    const f = this.filtreNotes;
    const du = el('input', { type: 'date', id: 'filtre-du', value: f.du });
    const au = el('input', { type: 'date', id: 'filtre-au', value: f.au });
    const cat = el('select', { id: 'filtre-categorie' },
      el('option', { value: '', text: 'Tous les types' }),
      Object.entries(this.NOMS_NOTES).map(([v, t]) => el('option', { value: v, text: t, selected: f.categorie === v })));
    const appliquer = async () => {
      try {
        const duVal = Dates.estValide(du.value) ? du.value : '';
        const auVal = Dates.estValide(au.value) ? au.value : '';
        if (duVal && auVal && duVal > auVal) {
          UI.annoncer('La date de début est après la date de fin.', 'erreur');
          return;
        }
        this.filtreNotes = { du: duVal, au: auVal, categorie: cat.value };
        await EcranAnimal.rafraichir();
      } catch (e) {
        UI.annoncer(UI.messageErreur(e), 'erreur');
      }
    };
    const toutAfficher = async () => {
      try {
        this.filtreNotes = { du: '', au: '', categorie: '' };
        await EcranAnimal.rafraichir();
      } catch (e) {
        UI.annoncer(UI.messageErreur(e), 'erreur');
      }
    };
    zone.append(el('details', { class: 'filtre', open: !!(f.du || f.au || f.categorie) },
      el('summary', { text: 'Filtrer les notes' }),
      el('div', { class: 'filtre-champs' },
        el('div', { class: 'champ' }, el('label', { for: 'filtre-du', text: 'Du' }), du),
        el('div', { class: 'champ' }, el('label', { for: 'filtre-au', text: 'Au' }), au),
        el('div', { class: 'champ' }, el('label', { for: 'filtre-categorie', text: 'Type' }), cat)),
      el('div', { class: 'rangee-boutons' },
        bouton('Appliquer le filtre', appliquer, { classe: 'principal' }),
        bouton('Tout afficher', toutAfficher, { classe: 'secondaire' }))));

    const visibles = toutes.filter((n) =>
      (!f.du || (n.date && n.date >= f.du)) && (!f.au || (n.date && n.date <= f.au)) && (!f.categorie || n.categorie === f.categorie));
    zone.append(el('p', { class: 'discret', 'aria-live': 'polite', text: visibles.length === toutes.length ? toutes.length + ' note(s).' : visibles.length + ' note(s) sur ' + toutes.length + ' (filtre actif).' }));
    for (const n of visibles) {
      const catNom = Object.prototype.hasOwnProperty.call(this.NOMS_NOTES, n.categorie) ? this.NOMS_NOTES[n.categorie] : 'Note';
      zone.append(EcranAnimal.carteFiche({
        titre: Dates.fr(n.date) + ' — ' + catNom,
        lignes: [
          n.texte ? el('p', { class: 'texte-libre', text: n.texte }) : null,
          n.pieces && n.pieces.length ? this.vignettesDocuments(n.pieces) : null],
        modifier: a.archive ? null : () => this.formulaireNote(a, n),
        supprimer: a.archive ? null : () => EcranAnimal.supprimerFiche('notes', n, 'Note du ' + Dates.fr(n.date))
      }));
    }
  },

  /* Les vignettes des documents d'une note (toucher = voir en grand) */
  vignettesDocuments(pieces) {
    const valides = Array.isArray(pieces) ? pieces.filter((src) => imageValide(src)) : [];
    if (!valides.length) return null;
    return el('div', { class: 'vignettes-documents' }, valides.map((src, i) => {
      const img = el('img', { alt: '' });
      img.src = src;
      return el('button', { type: 'button', class: 'vignette-document', 'aria-label': 'Voir le document ' + (i + 1) + ' en grand', onclick: () => UI.voirImage(src, 'Document ' + (i + 1)) }, img);
    }));
  },

  formulaireNote(a, n) {
    Formulaire.ouvrir({
      titre: (n ? 'Modifier une note' : 'Nouvelle note') + ' — ' + a.nom,
      valeurs: n || { date: Dates.aujourdhui(), categorie: 'observation' },
      champs: [
        { nom: 'date', label: 'Date', type: 'date', requis: true, pasDansFutur: true },
        { nom: 'categorie', label: 'Type de note', type: 'choix', requis: true, options: Object.entries(this.NOMS_NOTES).map(([valeur, texte]) => ({ valeur, texte })) },
        { nom: 'texte', label: 'Note', type: 'zone' },
        { nom: 'pieces', label: 'Documents joints (ordonnance, résultats…)', type: 'photos',
          aide: 'Jusqu’à ' + MAX_PIECES + ' photos. Elles sont gardées assez nettes pour relire le texte, et incluses dans la sauvegarde.' }
      ],
      valider: (v) => (!v.texte && !(v.pieces && v.pieces.length) ? { texte: 'Écris une note ou joins au moins un document.' } : {}),
      enregistrer: async (v) => {
        await BD.enregistrer('notes', { ...(n || {}), ...v, animalId: a.id });
        return 'Note enregistrée.';
      }
    });
  }
};
