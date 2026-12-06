# Omni-Animalia

**Omni-Animalia** (v1.5.0) est un carnet de santé PWA dédié aux animaux de compagnie, fonctionnant à **100 % hors ligne** sans compte ni serveur. Toutes les fiches, photos, mesures et sauvegardes restent localement sur l'appareil dans IndexedDB.

## Voir et installer l'application

- **Dépôt** : https://github.com/FerrusDantioch/omni-animalia
- **Version hébergée** : https://ferrusdantioch.github.io/omni-animalia/
- **Guide détaillé** : voir [LISEZMOI.md](LISEZMOI.md)

Pour l'utiliser hors ligne sur smartphone ou tablette, ouvre l'adresse ci-dessus une première fois dans le navigateur puis choisis « Ajouter à l'écran d'accueil » (ou « Installer l'application »).

## Fonctionnalités principales

- **Fiches multi-animaux & archives** : identité complète (espèce, race, identification, assurance, photo compressée localement, alimentation, consignes de garde, motif d'archivage).
- **Suivi santé complet** :
  - **Poids** avec graphique d'évolution SVG et plage idéale.
  - **Vaccins & antiparasitaires** avec rappels et dates de validité.
  - **Traitements médicamenteux** : durée, fréquence par jour, créneaux optionnels **Matin / Midi / Soir**, historique et **observance calculée sur 7 jours**.
  - **Notes & journal de bord** filtrables par dates et catégorie, plus comptes rendus.
- **Agenda, dépenses vétérinaires & rappels** : échéances à venir, récurrences automatiques, total des frais vétérinaires, export `.ics` et ajout à Google Agenda.
- **Carnet imprimable & fiche de garde** : impression / export PDF du carnet de santé et fiche de garde prête à partager ou imprimer.
- **Sécurité & sauvegarde locale** :
  - Verrouillage optionnel par mot de passe (`PBKDF2-SHA256`, 210 000 itérations, reverrouillage après 5 min en arrière-plan, temporisation anti-force-brute).
  - Export/import JSON complet, avec **chiffrement optionnel par mot de passe (`AES-GCM`)**.
  - **Instantanés locaux automatiques** (quotidiens et avant import/suppression, jusqu'à 5 conservés dans IndexedDB et restaurables depuis les Réglages).
- **Trois thèmes et polices locales** : `Omni-système` (défaut), `Sombre`, `Clair` + tailles de texte réglables ; polices embarquées localement (`Oxanium`, `Literata`, `JetBrains Mono`) sous licence SIL Open Font License 1.1 ([POLICES-OFL.txt](POLICES-OFL.txt)).

## Tests

- Suite principale (Playwright) : `node tests/tester.js` (nécessite Playwright / Chromium).
- Suites unitaires, Tier 5 & E2E (Playwright) : voir [.github/workflows/tests.yml](.github/workflows/tests.yml).

## Droits et licence

- **Auteur** : Ferrus Dantioch
- **Licence** : **Creative Commons Attribution - Pas d'Utilisation Commerciale - Pas de Modification 4.0 International (`CC BY-NC-ND 4.0` / `Attribution-NonCommercial-NoDerivatives 4.0 International`)** — © 2026 Ferrus Dantioch ([résumé en français](https://creativecommons.org/licenses/by-nc-nd/4.0/deed.fr)).
  En français : l'œuvre peut être partagée à condition d'en attribuer la paternité à **Ferrus Dantioch**, sans utilisation commerciale et sans modification ni création d'œuvres dérivées sans autorisation.
- **Texte complet** : voir le fichier [LICENSE](LICENSE), aligné sur les autres dépôts [omni-systeme](https://github.com/FerrusDantioch/omni-systeme).
- **Contact** : `omni-systeme.choking513@passmail.net`

Omni-Animalia a été développée par **Ferrus Dantioch** avec l'aide de l'IA.
Découvrir les autres projets de l'auteur : https://ferrusdantioch.github.io/omni-systeme/
