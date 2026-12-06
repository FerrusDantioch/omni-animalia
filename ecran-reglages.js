/* Omni-Animalia — © 2026 Ferrus Dantioch
   Licence : Creative Commons BY-NC-ND 4.0 (texte complet dans le fichier LICENSE)
   https://creativecommons.org/licenses/by-nc-nd/4.0/ */

/* ============================================================
   ECRAN-REGLAGES — thème, unité de poids, sauvegarde et restauration,
   taille du texte, mot de passe, exemple de démonstration, suppression de tout.
   (La page « À propos » est écrite directement dans index.html.)
   ============================================================ */
'use strict';

const EcranReglages = {
  _tour: 0,

  /* Un bloc de réglages avec son titre */
  bloc(titre, ...contenu) {
    return el('section', { class: 'bloc' }, el('h2', { text: titre }), ...contenu);
  },

  /* Un groupe de boutons radio qui agit dès qu'on change */
  radios(nom, legende, options, valeur, action) {
    const groupe = el('fieldset', { class: 'groupe-radios' }, el('legend', { class: 'invisible', text: legende }));
    options.forEach((o, i) => {
      const id = 'reglage-' + nom + '-' + i;
      const r = el('input', { type: 'radio', name: 'reglage-' + nom, id, value: o.valeur, checked: o.valeur === valeur });
      r.addEventListener('change', () => { if (r.checked) action(o.valeur); });
      groupe.append(el('div', { class: 'radio' }, r, el('label', { for: id, text: o.texte })));
    });
    return groupe;
  },

  async afficher() {
    const tour = ++this._tour;
    const theme = await BD.reglage('theme', 'omni');
    if (tour !== this._tour || ($('#verrou') && !$('#verrou').hidden)) return;
    const taille = await BD.reglage('taille', 'normal');
    if (tour !== this._tour || ($('#verrou') && !$('#verrou').hidden)) return;
    const unite = await BD.reglage('unitePoids', 'kg');
    if (tour !== this._tour || ($('#verrou') && !$('#verrou').hidden)) return;
    const derniere = await BD.reglage('derniereSauvegarde', null);
    if (tour !== this._tour || ($('#verrou') && !$('#verrou').hidden)) return;
    const mdp = await Verrou.actif();
    if (tour !== this._tour || ($('#verrou') && !$('#verrou').hidden)) return;
    const exemple = await Sauvegarde.exemplePresent();
    if (tour !== this._tour || ($('#verrou') && !$('#verrou').hidden)) return;
    const snapshots = await Sauvegarde.listerSnapshots().catch(() => []);
    if (tour !== this._tour || ($('#verrou') && !$('#verrou').hidden)) return;

    const frag = document.createDocumentFragment();

    // 1. Apparence
    frag.append(this.bloc('Apparence',
      this.radios('theme', 'Thème', [
        { valeur: 'omni', texte: 'Omni-système (violet sur fond sombre)' },
        { valeur: 'sombre', texte: 'Sombre (bleu-gris)' },
        { valeur: 'clair', texte: 'Clair' }
      ], theme, async (t) => {
        try {
          Theme.appliquer(t);
          await BD.definirReglage('theme', t);
        } catch (e) {
          UI.annoncer(UI.messageErreur(e), 'erreur');
        }
      }),
      el('h3', { class: 'sous-titre', text: 'Taille du texte' }),
      this.radios('taille', 'Taille du texte', [
        { valeur: 'normal', texte: 'Normale' },
        { valeur: 'grand', texte: 'Grande' },
        { valeur: 'tresgrand', texte: 'Très grande' }
      ], taille, async (z) => {
        try {
          Taille.appliquer(z);
          await BD.definirReglage('taille', z);
        } catch (e) {
          UI.annoncer(UI.messageErreur(e), 'erreur');
        }
      })));

    // 2. Unité de poids
    frag.append(this.bloc('Unité de poids par défaut',
      el('p', { class: 'aide', text: 'Proposée pour chaque nouvel animal. Elle peut ensuite être changée animal par animal (dans sa fiche d’identité).' }),
      this.radios('unite', 'Unité de poids', [
        { valeur: 'kg', texte: 'Kilogrammes (kg)' },
        { valeur: 'g', texte: 'Grammes (g)' }
      ], unite, async (u) => {
        try {
          await BD.definirReglage('unitePoids', u);
          UI.annoncer('Unité par défaut : ' + (u === 'g' ? 'grammes' : 'kilogrammes') + '.');
        } catch (e) {
          UI.annoncer(UI.messageErreur(e), 'erreur');
        }
      })));

    // 3. Sauvegarde et restauration
    const choixFichier = el('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', class: 'invisible', tabindex: '-1', 'aria-hidden': 'true', id: 'fichier-import' });
    choixFichier.addEventListener('change', () => {
      const f = choixFichier.files[0];
      choixFichier.value = '';
      if (f) this.restaurer(f);
    });
    const caseChiffrer = el('input', { type: 'checkbox', id: 'sauvegarde-chiffree' });
    const libellesMotifs = {
      quotidien: 'quotidien',
      manuel: 'manuel',
      'avant-import': 'avant restauration',
      'avant-suppression': 'avant suppression',
      'avant-suppression-exemple': 'avant suppression exemple',
      'avant-restauration-snapshot': 'avant retour instantané'
    };
    const blocSnapshots = el('details', { class: 'filtre', id: 'reglages-snapshots' },
      el('summary', { text: 'Instantanés locaux (' + snapshots.length + ')' }),
      el('p', { class: 'aide', text: 'Les 5 instantanés les plus récents (créés chaque jour ou avant import/suppression) sont conservés sur cet appareil.' }),
      bouton('Créer un instantané maintenant', () => this.creerSnapshotManuel(), { classe: 'secondaire', id: 'bouton-creer-snapshot' }),
      snapshots.length
        ? el('div', { class: 'liste-snapshots' }, snapshots.map((s) => {
            const d = typeof s.date === 'string' && s.date.length >= 10 ? Dates.fr(s.date.slice(0, 10)) + (s.date.length >= 16 ? ' · ' + s.date.slice(11, 16) : '') : 'Date inconnue';
            const m = libellesMotifs[s.motif] || s.motif || 'auto';
            return el('div', { class: 'rangee-boutons' },
              el('span', { text: d + ' (' + m + ')' }),
              bouton('Restaurer', () => this.restaurerSnapshot(s), { classe: 'secondaire' }));
          }))
        : el('p', { class: 'discret', text: 'Aucun instantané enregistré pour l’instant.' }));

    frag.append(this.bloc('Sauvegarde et restauration',
      el('div', { class: 'encart attention' },
        el('p', { text: 'Tes données restent uniquement sur cet appareil. Si le téléphone est perdu, réinitialisé, ou si les données du navigateur sont effacées, elles disparaissent.' }),
        el('p', { text: 'Fais une sauvegarde régulièrement, et garde le fichier ailleurs (ordinateur, clé USB, courriel à toi-même…).' })),
      el('p', { text: 'Dernière sauvegarde : ' + (derniere ? Dates.fr(derniere) : 'jamais') }),
      el('div', { class: 'options-sauvegarde' },
        el('div', { class: 'case' }, caseChiffrer, el('label', { for: 'sauvegarde-chiffree', text: 'Protéger la sauvegarde par mot de passe' }))),
      el('div', { class: 'pile-boutons' },
        bouton('Sauvegarder toutes mes données', () => this.sauvegarder(), { classe: 'principal large', icone: 'sauver', id: 'bouton-sauvegarder' }),
        bouton('Restaurer une sauvegarde', () => choixFichier.click(), { classe: 'secondaire large', icone: 'restaurer', id: 'bouton-restaurer' })),
      choixFichier,
      el('p', { class: 'aide', text: 'Le fichier de sauvegarde contient tout, photos et documents compris. Téléchargé, il finit par .json et se retrouve en général dans « Téléchargements » ; partagé, il finit par .txt (c’est normal : « Restaurer » accepte les deux). Si tu coches l’option ci-dessus, le fichier est chiffré avec ton mot de passe ; sinon, il reste lisible tel quel : garde-le en lieu sûr.' }),
      blocSnapshots));

    // 4. Mot de passe
    const blocMdp = this.bloc('Mot de passe',
      el('p', { text: mdp ? 'Le verrouillage par mot de passe est activé.' : 'Le verrouillage par mot de passe est désactivé.' }),
      el('div', { class: 'encart' },
        el('p', { text: 'Ce verrou empêche quelqu’un qui prend ton téléphone d’ouvrir l’application. Il ne chiffre pas les données : une personne qui s’y connaît pourrait les lire autrement. Il protège contre un regard indiscret, pas contre un vol organisé.' }),
        el('p', { text: 'Le mot de passe n’est pas enregistré : seule une empreinte calculée l’est. Il ne peut donc pas être récupéré en cas d’oubli. L’application se verrouille à l’ouverture et après 5 minutes en arrière-plan.' })));
    const boutonsMdp = el('div', { class: 'pile-boutons' });
    if (mdp) {
      boutonsMdp.append(
        bouton('Changer le mot de passe', () => this.formulaireMdp('changer'), { classe: 'secondaire large', icone: 'cadenas' }),
        bouton('Désactiver le mot de passe', () => this.formulaireMdp('desactiver'), { classe: 'secondaire large' }));
    } else {
      boutonsMdp.append(bouton('Activer un mot de passe', () => this.formulaireMdp('activer'), { classe: 'secondaire large', icone: 'cadenas' }));
    }
    blocMdp.append(boutonsMdp);
    frag.append(blocMdp);

    // 5. Exemple de démonstration
    frag.append(this.bloc('Essayer avec un exemple',
      el('p', { class: 'aide', text: 'Ajoute un chien et un chat inventés (avec pesées, vaccins, rappels…) pour découvrir l’application. Tes vraies données ne sont pas touchées, et l’exemple se retire en un clic.' }),
      exemple
        ? bouton('Supprimer l’exemple', () => this.supprimerExemple(), { classe: 'secondaire large', icone: 'poubelle', id: 'bouton-exemple' })
        : bouton('Charger un exemple', () => this.chargerExemple(), { classe: 'secondaire large', icone: 'patte', id: 'bouton-exemple' })));

    // 6. Stockage
    const infoStockage = el('p', { class: 'aide', text: 'Calcul de la place utilisée…' });
    frag.append(this.bloc('Stockage sur l’appareil',
      el('p', { text: App.stockageProtege === true
        ? 'Stockage protégé : oui. Le navigateur ne doit pas effacer tes données pour faire de la place.'
        : 'Stockage protégé : non. En cas de manque de place, le navigateur pourrait effacer les données. Installer l’application sur l’écran d’accueil aide à obtenir cette protection. Dans tous les cas, fais des sauvegardes.' }),
      infoStockage));

    // 7. À propos
    frag.append(this.bloc('Informations',
      bouton('À propos d’Omni-Animalia', () => Nav.aller({ vue: 'apropos' }), { classe: 'secondaire large', icone: 'info' })));

    // 8. Tout supprimer
    frag.append(this.bloc('Zone sensible',
      el('p', { class: 'aide', text: 'Efface tous les animaux, tout leur historique, les vétérinaires et les réglages de ce téléphone.' }),
      bouton('Supprimer toutes les données', () => this.toutSupprimer(), { classe: 'danger large', icone: 'poubelle' })));

    vider($('#reglages-contenu')).append(frag);
    this.majStockage(infoStockage);
  },

  async majStockage(p) {
    try {
      if (!navigator.storage || !navigator.storage.estimate) { if (p.isConnected) p.textContent = ''; return; }
      const e = await navigator.storage.estimate();
      if (!p.isConnected) return;
      const mo = (n) => UI.nombre(n / (1024 * 1024), 1) + ' Mo';
      p.textContent = 'Place utilisée : environ ' + mo(e.usage || 0) + ' (application et données).';
    } catch (err) { if (p.isConnected) p.textContent = ''; }
  },

  afficherApropos() { /* tout est déjà écrit dans index.html */ },

  /* ---------- Sauvegarde ----------
     Si le téléphone sait partager un fichier, on propose :
     - Partager : Drive, messagerie, e-mail à soi-même… (la sauvegarde
       quitte le téléphone : elle survit à sa perte) ;
     - Télécharger : le fichier va dans « Téléchargements ». */
  async sauvegarder() {
    try {
      const chiffrer = !!(typeof Nav !== 'undefined' && Nav.etat && Nav.etat.vue === 'reglages' && $('#sauvegarde-chiffree') && $('#sauvegarde-chiffree').checked);
      let motDePasse = '';
      if (chiffrer) {
        motDePasse = await UI.demanderMotDePasse({
          titre: 'Protéger la sauvegarde',
          message: [
            'Choisis un mot de passe pour chiffrer ce fichier.',
            'Note-le bien : sans lui, la sauvegarde ne pourra pas être restaurée.'
          ],
          aide: 'Au moins 4 caractères.',
          confirmation: true,
          ok: 'Continuer'
        });
        if (!motDePasse) return;
      }
      let mode = 'telecharger';
      if (Partage.possible(new File(['{}'], 'essai.txt', { type: 'text/plain' }))) {
        mode = await UI.choisir({
          titre: 'Sauvegarder toutes mes données',
          message: [
            'Partager : envoie le fichier vers Google Drive, ta messagerie, ou un e-mail à toi-même. Conseillé : la sauvegarde est alors à l’abri, hors du téléphone.',
            'Télécharger : range le fichier dans « Téléchargements », sur ce téléphone.'
          ],
          choix: [
            { valeur: null, texte: 'Annuler' },
            { valeur: 'telecharger', texte: 'Télécharger' },
            { valeur: 'partager', texte: 'Partager', principal: true }
          ]
        });
        if (!mode) return;
      }
      const r = await Sauvegarde.exporter(mode, motDePasse);
      if (r.resultat === 'annule') {
        UI.annoncer('Partage annulé : la sauvegarde n’a été envoyée nulle part.');
        return;
      }
      const taille = r.taille > 1024 * 1024 ? UI.nombre(r.taille / (1024 * 1024), 1) + ' Mo' : UI.nombre(Math.ceil(r.taille / 1024), 0) + ' Ko';
      const prefixe = motDePasse
        ? (r.resultat === 'partage' ? 'Sauvegarde chiffrée envoyée' : 'Sauvegarde chiffrée créée')
        : (r.resultat === 'partage' ? 'Sauvegarde envoyée' : 'Sauvegarde créée');
      UI.annoncer(r.resultat === 'partage'
        ? prefixe + ' : « ' + r.nom + ' » (' + taille + ').'
        : prefixe + ' : « ' + r.nom + ' » (' + taille + '). Elle se trouve en général dans « Téléchargements ».');
      if (Nav.etat && Nav.etat.vue === 'reglages') await this.afficher();
      if (Nav.etat && Nav.etat.vue === 'accueil') await EcranAccueil.afficher();
    } catch (e) {
      UI.annoncer(UI.messageErreur(e), 'erreur');
    }
  },

  /* ---------- Restauration ---------- */
  async restaurer(fichier) {
    let lu;
    try {
      const brut = await Sauvegarde.lireObjet(fichier);
      if (Sauvegarde.estChiffree(brut)) {
        Sauvegarde.verifierEnveloppe(brut);
        let erreur = '';
        while (!lu) {
          const mdp = await UI.demanderMotDePasse({
            titre: 'Sauvegarde chiffrée',
            message: 'Entre le mot de passe utilisé lors de cette sauvegarde.',
            erreur,
            ok: 'Déchiffrer'
          });
          if (!mdp) return;
          try {
            const dechiffre = await Sauvegarde.dechiffrer(brut, mdp);
            lu = Sauvegarde.valider(dechiffre);
          } catch (e) {
            if (e && e.message === 'Mot de passe incorrect ou sauvegarde abîmée.') {
              erreur = UI.messageErreur(e);
            } else {
              throw e;
            }
          }
        }
      } else {
        lu = Sauvegarde.valider(brut);
      }
    } catch (e) {
      await UI.informer({ titre: 'Fichier refusé', message: [UI.messageErreur(e), 'Rien n’a été modifié.'] });
      return;
    }
    const r = lu.resume;
    const mode = await UI.choisir({
      titre: 'Restaurer cette sauvegarde ?',
      message: [
        'Contenu : ' + r.animaux + ' animal(aux), ' + r.veterinaires + ' vétérinaire(s), ' + r.fiches + ' fiche(s) de suivi' + (r.date ? ', sauvegarde du ' + Dates.fr(r.date) : '') + '.',
        'Remplacer : tout ce qui est sur ce téléphone est effacé, puis remplacé par la sauvegarde.',
        'Fusionner : la sauvegarde est ajoutée à ce qui existe. Une fiche présente des deux côtés est remplacée par celle de la sauvegarde.'
      ],
      choix: [
        { valeur: null, texte: 'Annuler' },
        { valeur: 'fusionner', texte: 'Fusionner' },
        { valeur: 'remplacer', texte: 'Remplacer', danger: true }
      ]
    });
    if (!mode) return;
    if (mode === 'remplacer') {
      const ok = await UI.confirmer({
        titre: 'Tout remplacer ?',
        message: 'Les données actuelles de ce téléphone seront effacées et remplacées par la sauvegarde. Cette action ne peut pas être annulée.',
        oui: 'Remplacer', danger: true
      });
      if (!ok) return;
    }
    try {
      await Sauvegarde.creerSnapshot('avant-import').catch(() => {});
      const res = await Sauvegarde.importer(lu, mode);
      if (typeof EcranSante !== 'undefined') EcranSante.reinitialiserFiltre();
      if (mode === 'remplacer' && typeof EcranAnimal !== 'undefined') EcranAnimal.animal = null;
      if (lu.reglages.theme) Theme.appliquer(lu.reglages.theme);
      if (lu.reglages.taille) Taille.appliquer(lu.reglages.taille);
      let message = 'Restauration terminée (' + res.ajoutees + ' fiche(s)).';
      if (res.ecartees) message += ' ' + res.ecartees + ' fiche(s) sans animal ont été ignorées.';
      UI.annoncer(message);
      await this.afficher();
      Nav.majPastille();
    } catch (e) {
      await UI.informer({ titre: 'La restauration a échoué', message: [UI.messageErreur(e), 'Rien n’a été modifié.'] });
    }
  },

  async creerSnapshotManuel() {
    try {
      await Sauvegarde.creerSnapshot('manuel');
      UI.annoncer('Instantané local créé.');
      await this.afficher();
    } catch (e) {
      UI.annoncer(UI.messageErreur(e), 'erreur');
    }
  },

  async restaurerSnapshot(snap) {
    if (!snap || !snap.id) return;
    const ok = await UI.confirmer({
      titre: 'Restaurer cet instantané ?',
      message: 'Les données actuelles seront remplacées par celles de cet instantané. Un instantané de sécurité des données actuelles est créé juste avant.',
      oui: 'Restaurer',
      danger: true
    });
    if (!ok) return;
    try {
      await Sauvegarde.creerSnapshot('avant-restauration-snapshot').catch(() => {});
      const valide = await Sauvegarde.restaurerSnapshot(snap.id);
      if (typeof EcranSante !== 'undefined') EcranSante.reinitialiserFiltre();
      if (typeof EcranAnimal !== 'undefined') EcranAnimal.animal = null;
      if (valide.reglages && valide.reglages.theme) Theme.appliquer(valide.reglages.theme);
      if (valide.reglages && valide.reglages.taille) Taille.appliquer(valide.reglages.taille);
      UI.annoncer('Instantané restauré.');
      await this.afficher();
      Nav.majPastille();
    } catch (e) {
      await UI.informer({ titre: 'La restauration a échoué', message: [UI.messageErreur(e), 'Rien n’a été modifié.'] });
    }
  },

  /* ---------- Mot de passe ---------- */
  formulaireMdp(action) {
    const champsNouveau = [
      { nom: 'nouveau', label: 'Nouveau mot de passe', type: 'motdepasse', requis: true, aide: 'Au moins 4 caractères. Note-le quelque part : il ne peut pas être récupéré.' },
      { nom: 'confirmation', label: 'Retape le nouveau mot de passe', type: 'motdepasse', requis: true }
    ];
    const champActuel = { nom: 'actuel', label: 'Mot de passe actuel', type: 'motdepasse', requis: true, autocomplete: 'current-password' };
    const verifierNouveau = (v) => {
      const e = {};
      if (v.nouveau && !v.nouveau.trim()) e.nouveau = 'Le mot de passe ne peut pas contenir uniquement des espaces.';
      else if (v.nouveau && v.nouveau.length < 4) e.nouveau = 'Le mot de passe doit faire au moins 4 caractères.';
      if (v.nouveau && v.confirmation && v.nouveau !== v.confirmation) e.confirmation = 'Les deux mots de passe ne sont pas identiques.';
      return e;
    };
    const verifierActuel = async (v) => {
      if (!(await Verrou.verifierAvecDelai(v.actuel))) {
        throw BD.erreur('Le mot de passe actuel est incorrect. Rien n’a été modifié.');
      }
    };

    if (action === 'activer') {
      Formulaire.ouvrir({
        titre: 'Activer un mot de passe', texteBouton: 'Activer',
        intro: 'Ce verrou protège contre un regard indiscret, mais ne chiffre pas les données.',
        champs: champsNouveau, valider: verifierNouveau,
        enregistrer: async (v) => { await Verrou.definir(v.nouveau); return 'Mot de passe activé.'; }
      });
    } else if (action === 'changer') {
      Formulaire.ouvrir({
        titre: 'Changer le mot de passe', texteBouton: 'Changer',
        champs: [champActuel, ...champsNouveau], valider: verifierNouveau,
        enregistrer: async (v) => { await verifierActuel(v); await Verrou.definir(v.nouveau); return 'Mot de passe changé.'; }
      });
    } else {
      Formulaire.ouvrir({
        titre: 'Désactiver le mot de passe', texteBouton: 'Désactiver',
        champs: [champActuel],
        enregistrer: async (v) => { await verifierActuel(v); await BD.definirReglage('motDePasse', null); Verrou.reinitialiserEchecs(); return 'Mot de passe désactivé.'; }
      });
    }
  },

  /* ---------- Exemple ---------- */
  async chargerExemple() {
    try {
      await Sauvegarde.chargerExemple();
      UI.annoncer('Exemple chargé : Biscuit et Moka sont dans la liste des animaux.');
      await this.afficher();
      Nav.majPastille();
      $('#bouton-exemple').focus();
    } catch (e) {
      UI.annoncer(UI.messageErreur(e), 'erreur');
    }
  },

  async supprimerExemple() {
    const ok = await UI.confirmer({
      titre: 'Supprimer l’exemple ?',
      message: 'Biscuit, Moka et le vétérinaire d’exemple seront effacés, avec tout leur historique. Tes propres données ne sont pas touchées.',
      oui: 'Supprimer l’exemple', danger: true
    });
    if (!ok) return;
    try {
      await Sauvegarde.creerSnapshot('avant-suppression-exemple').catch(() => {});
      await Sauvegarde.supprimerExemple();
      if (typeof EcranSante !== 'undefined') EcranSante.reinitialiserFiltre();
      if (typeof EcranAnimal !== 'undefined' && EcranAnimal.animal && EcranAnimal.animal.exemple) EcranAnimal.animal = null;
      UI.annoncer('Exemple supprimé.');
      await this.afficher();
      Nav.majPastille();
      $('#bouton-exemple').focus();
    } catch (e) {
      UI.annoncer(UI.messageErreur(e), 'erreur');
    }
  },

  /* ---------- Tout supprimer (double confirmation) ---------- */
  async toutSupprimer() {
    const ok1 = await UI.confirmer({
      titre: 'Supprimer toutes les données ?',
      message: ['Tous les animaux (y compris archivés), leur historique, leurs photos, les vétérinaires et les réglages seront effacés de ce téléphone.',
        'Pense à faire une sauvegarde avant, si tu veux pouvoir revenir en arrière.'],
      oui: 'Continuer', danger: true
    });
    if (!ok1) return;
    const ok2 = await UI.confirmer({
      titre: 'Dernière confirmation',
      message: 'Cette suppression est définitive.',
      saisie: 'SUPPRIMER',
      oui: 'Tout supprimer', danger: true
    });
    if (!ok2) return;
    try {
      await BD.toutEffacer();
      Verrou.reinitialiserEchecs();
      if (typeof EcranSante !== 'undefined') EcranSante.reinitialiserFiltre();
      if (typeof EcranAnimal !== 'undefined') EcranAnimal.animal = null;
      if (typeof EcranAgenda !== 'undefined') EcranAgenda.filtreAnimalId = '';
      if (typeof EcranAccueil !== 'undefined') EcranAccueil.rappelSauvegardeMasque = false;
      await BD.definirReglage('avertissementVu', true);
      await BD.definirReglage('debutSuivi', Dates.aujourdhui());
      Theme.appliquer('omni');
      Taille.appliquer('normal');
      UI.annoncer('Toutes les données ont été supprimées.');
      await this.afficher();
      Nav.majPastille();
    } catch (e) {
      UI.annoncer(UI.messageErreur(e), 'erreur');
    }
  }
};
