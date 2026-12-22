import { AppError } from '../shared/errors';
import { calculerColonnes } from '../shared/layout';
import { urlMedia } from '../shared/media-url';
import { TEXTES } from '../shared/text';
import type {
  CatalogItem,
  Category,
  CategoryCoverDraft,
  ClickSoundApi,
  DraftInfo
} from '../shared/types';
import { LIMITES } from '../shared/validation';
import { LecteurAudio, verifierLisibiliteAudio } from './audio';

const api: ClickSoundApi = window.clickSound;
const titre = requis<HTMLElement>('#titre');
const retour = requis<HTMLButtonElement>('#retour');
const action = requis<HTMLButtonElement>('#action');
const message = requis<HTMLElement>('#message');
const contenu = requis<HTMLElement>('#contenu');
const modale = requis<HTMLElement>('#modale');
const modaleTitre = requis<HTMLElement>('#modale-titre');
const modaleCorps = requis<HTMLElement>('#modale-corps');

let categorieActive: string | null = null;
let nomCategorieActive = '';
let grilleActuelle: HTMLElement | null = null;
let annulationModale: (() => void | Promise<void>) | null = null;

const lecteur = new LecteurAudio(
  (identifiant) => surChangementLecture(identifiant),
  () => afficherMessage(TEXTES.lectureErreur, true)
);

const observateur = new ResizeObserver(() => {
  if (grilleActuelle !== null) {
    grilleActuelle.dataset.colonnes = String(calculerColonnes(contenu.clientWidth));
  }
});
observateur.observe(contenu);

retour.addEventListener('click', () => {
  void afficherAccueil();
});

action.addEventListener('click', () => {
  if (categorieActive === null) {
    ouvrirFormulaireCategorie();
  } else {
    void demarrerAjout(categorieActive);
  }
});

window.addEventListener('keydown', (evenement) => {
  if (evenement.key !== 'Escape') {
    return;
  }

  if (!modale.hidden) {
    evenement.preventDefault();
    void fermerModale();
    return;
  }

  if (categorieActive !== null) {
    evenement.preventDefault();
    void afficherAccueil();
  }
});

void afficherAccueil();

async function afficherAccueil(): Promise<void> {
  try {
    await fermerModale();
    lecteur.arreter();
    grilleActuelle = null;
    categorieActive = null;
    nomCategorieActive = '';
    titre.textContent = TEXTES.accueilTitre;
    retour.hidden = true;
    action.textContent = '+';
    action.setAttribute('aria-label', TEXTES.nouvelleCategorie);
    afficherMessage('');

    const categories = await api.listerCategories();
    contenu.replaceChildren();

    if (categories.length === 0) {
      contenu.append(creerElement('div', { classe: 'etat-vide', texte: TEXTES.accueilVide }));
      return;
    }

    const liste = creerElement('div', { classe: 'liste-categories' });
    for (const categorie of categories) {
      liste.append(creerBoutonCategorie(categorie));
    }

    contenu.append(liste);
  } catch (erreur) {
    afficherErreur(erreur);
  }
}

async function afficherCategorie(categorie: Category): Promise<void> {
  try {
    lecteur.arreter();
    categorieActive = categorie.id;
    nomCategorieActive = categorie.name;
    titre.textContent = categorie.name;
    retour.hidden = false;
    action.textContent = '+';
    action.setAttribute('aria-label', TEXTES.ajouterElement);
    afficherMessage('');

    const elements = await api.listerElements(categorie.id);
    contenu.replaceChildren();

    if (elements.length === 0) {
      contenu.append(creerElement('div', { classe: 'etat-vide', texte: TEXTES.categorieVide }));
      return;
    }

    const grille = creerElement('div', { classe: 'grille' });
    grille.dataset.colonnes = String(calculerColonnes(contenu.clientWidth));

    for (const element of elements) {
      grille.append(creerTuile(element));
    }

    grilleActuelle = grille;
    contenu.append(grille);
  } catch (erreur) {
    afficherErreur(erreur);
  }
}

function creerBoutonCategorie(categorie: Category): HTMLElement {
  const ligne = creerElement('div', { classe: 'ligne-categorie' });
  const bouton = creerElement('button', { classe: 'bouton categorie', texte: '' });
  bouton.type = 'button';

  const cheminImage = categorie.coverPath;
  const vignette =
    cheminImage === null
      ? creerElement('span', {
          classe: 'categorie-badge',
          texte: categorie.name.slice(0, 1).toLocaleUpperCase('fr')
        })
      : creerElement('img', { classe: 'categorie-image' });
  if (cheminImage !== null) {
    const image = vignette as HTMLImageElement;
    image.src = urlMedia(cheminImage);
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
  }

  const libelle = creerElement('span', { texte: categorie.name });
  const fleche = creerElement('span', { texte: '›', classe: 'categorie-badge' });

  bouton.append(vignette, libelle, fleche);
  bouton.addEventListener('click', () => {
    void afficherCategorie(categorie);
  });

  const supprimer = creerElement('button', {
    classe: 'bouton bouton-danger categorie-supprimer',
    texte: '×'
  });
  supprimer.type = 'button';
  supprimer.title = TEXTES.supprimerCategorie;
  supprimer.setAttribute('aria-label', `${TEXTES.supprimerCategorie} : ${categorie.name}`);
  supprimer.addEventListener('click', () => {
    ouvrirConfirmationSuppressionCategorie(categorie);
  });

  ligne.addEventListener('contextmenu', (evenement) => {
    evenement.preventDefault();
    ouvrirMenuCategorie(categorie);
  });
  ligne.addEventListener('keydown', (evenement) => {
    if (evenement.key === 'ContextMenu' || (evenement.shiftKey && evenement.key === 'F10')) {
      evenement.preventDefault();
      ouvrirMenuCategorie(categorie);
    }
  });

  ligne.append(bouton, supprimer);
  return ligne;
}

function ouvrirMenuCategorie(categorie: Category): void {
  const actions = creerElement('div', { classe: 'actions empilees' });
  const changerImage = creerBouton(
    TEXTES.changerImageCategorie,
    'bouton',
    () => void modifierImageCategorie(categorie)
  );
  const supprimer = creerBouton(TEXTES.supprimerCategorie, 'bouton bouton-danger', () => {
    void (async () => {
      await fermerModale();
      ouvrirConfirmationSuppressionCategorie(categorie);
    })();
  });
  const annuler = creerBouton(TEXTES.annuler, 'bouton bouton-secondaire', () => {
    void fermerModale();
  });
  actions.append(changerImage, supprimer, annuler);
  ouvrirModale(categorie.name, actions);
}

async function modifierImageCategorie(categorie: Category): Promise<void> {
  try {
    const brouillon: CategoryCoverDraft = await api.preparerCouvertureCategorie();
    await api.modifierCouvertureCategorie(categorie.id, brouillon.draftId);
    await fermerModale();
    await afficherAccueil();
    afficherMessage(TEXTES.imageCategorieModifiee);
  } catch (erreur) {
    if (erreur instanceof AppError && erreur.code === 'ANNULATION') {
      return;
    }

    await fermerModale();
    afficherErreur(erreur);
  }
}

function ouvrirConfirmationSuppressionCategorie(categorie: Category): void {
  const panneau = creerElement('div', { classe: 'formulaire' });
  panneau.append(
    creerElement('p', { texte: TEXTES.confirmerSuppressionCategorie }),
    creerElement('p', { classe: 'indice', texte: categorie.name }),
    creerElement('p', { classe: 'indice', texte: TEXTES.confirmerSuppressionCategorieDetail })
  );

  const actions = creerElement('div', { classe: 'actions' });
  const annuler = creerBouton(TEXTES.annuler, 'bouton bouton-secondaire', () => {
    void fermerModale();
  });
  const supprimer = creerBouton(TEXTES.supprimer, 'bouton bouton-danger', () => {
    void (async () => {
      try {
        lecteur.arreter();
        await api.supprimerCategorie(categorie.id);
        await fermerModale();
        await afficherAccueil();
      } catch (erreur) {
        afficherErreurModale(erreur, panneau);
      }
    })();
  });
  actions.append(annuler, supprimer);
  panneau.append(actions);
  ouvrirModale(TEXTES.supprimerCategorie, panneau);
}

function creerTuile(element: CatalogItem): HTMLButtonElement {
  const tuile = creerElement('button', { classe: 'tuile' });
  tuile.type = 'button';
  tuile.dataset.itemId = element.id;
  tuile.setAttribute(
    'aria-label',
    element.caption.length > 0
      ? `${element.caption}. ${TEXTES.gestionAudio}`
      : TEXTES.gestionAudio
  );

  if (element.missingPhoto) {
    tuile.classList.add('manquante');
    tuile.append(
      creerElement('div', {
        classe: 'vignette-indisponible',
        texte: TEXTES.photoManquante
      })
    );
  } else {
    const image = creerElement('img', { classe: 'vignette' });
    image.src = urlMedia(element.thumbnailPath);
    image.alt = element.caption;
    image.loading = 'lazy';
    image.decoding = 'async';
    tuile.append(image);
  }

  const legende = creerElement('span', {
    classe: element.caption.length === 0 ? 'legende vide' : 'legende',
    texte: element.caption
  });
  tuile.append(legende);

  tuile.addEventListener('click', () => {
    if (element.missingAudio) {
      afficherMessage(TEXTES.sonManquant, true);
      return;
    }

    afficherMessage('');
    void lecteur.lire(element.id, urlMedia(element.audioPath));
  });

  tuile.addEventListener('keydown', (evenement) => {
    if (evenement.key === 'Enter' || evenement.key === ' ') {
      evenement.preventDefault();
      tuile.click();
      return;
    }

    if (evenement.key === 'ContextMenu' || (evenement.shiftKey && evenement.key === 'F10')) {
      evenement.preventDefault();
      ouvrirMenuElement(element);
    }
  });

  tuile.addEventListener('contextmenu', (evenement) => {
    evenement.preventDefault();
    ouvrirMenuElement(element);
  });

  return tuile;
}

function surChangementLecture(identifiant: string | null): void {
  for (const tuile of contenu.querySelectorAll<HTMLElement>('.tuile')) {
    tuile.classList.toggle('lecture', identifiant !== null && tuile.dataset.itemId === identifiant);
  }
}

function ouvrirFormulaireCategorie(): void {
  const formulaire = creerElement('form', { classe: 'formulaire' });
  const label = creerElement('label', { texte: TEXTES.nomCategorie });
  const champ = creerElement('input', { classe: 'champ' });
  champ.type = 'text';
  champ.maxLength = LIMITES.nomCategorie;
  champ.required = true;
  champ.autocomplete = 'off';
  label.append(champ);

  const apercu = creerElement('img', { classe: 'apercu apercu-categorie' });
  apercu.hidden = true;
  const indiceImage = creerElement('p', { classe: 'indice', texte: TEXTES.choisirImageCategorie });
  let brouillonImage: CategoryCoverDraft | null = null;

  const choisirImage = creerBouton(
    TEXTES.choisirImageCategorie,
    'bouton bouton-secondaire',
    () => {
      void (async () => {
        try {
          const nouveau = await api.preparerCouvertureCategorie();
          if (brouillonImage !== null) {
            await api.annulerCouvertureCategorie(brouillonImage.draftId).catch(() => undefined);
          }
          brouillonImage = nouveau;
          apercu.src = nouveau.previewUrl;
          apercu.hidden = false;
          indiceImage.textContent = TEXTES.imageCategorieChoisie;
          annulationModale = () => api.annulerCouvertureCategorie(nouveau.draftId);
        } catch (erreur) {
          if (erreur instanceof AppError && erreur.code === 'ANNULATION') {
            return;
          }
          afficherErreurModale(erreur, formulaire);
        }
      })();
    }
  );

  const actions = creerElement('div', { classe: 'actions' });
  const annuler = creerBouton(TEXTES.annuler, 'bouton bouton-secondaire', () => {
    void fermerModale();
  });
  const valider = creerBouton(TEXTES.creer, 'bouton bouton-primaire', () => {
    formulaire.requestSubmit();
  });

  actions.append(annuler, valider);
  formulaire.append(label, choisirImage, apercu, indiceImage, actions);
  formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    void (async () => {
      try {
        await api.creerCategorie(champ.value, brouillonImage?.draftId);
        annulationModale = null;
        await fermerModale();
        await afficherAccueil();
      } catch (erreur) {
        afficherErreurModale(erreur, formulaire);
      }
    })();
  });

  ouvrirModale(TEXTES.nouvelleCategorie, formulaire);
  champ.focus();
}

async function demarrerAjout(categoryId: string): Promise<void> {
  try {
    afficherMessage(TEXTES.charger);
    const brouillon = await api.demarrerAjout(categoryId);
    afficherMessage(TEXTES.verifierAudio);

    const lisible = await verifierLisibiliteAudio(brouillon.audioUrl);
    if (!lisible) {
      await api.annulerAjout(brouillon.draftId);
      afficherMessage(TEXTES.audioIllisible, true);
      return;
    }

    afficherMessage('');
    ouvrirFormulaireAjout(brouillon, categoryId);
  } catch (erreur) {
    if (erreur instanceof AppError && erreur.code === 'ANNULATION') {
      afficherMessage('');
      return;
    }

    afficherErreur(erreur);
  }
}

function ouvrirFormulaireAjout(brouillon: DraftInfo, categoryId: string): void {
  const formulaire = creerElement('form', { classe: 'formulaire' });
  const apercu = creerElement('img', { classe: 'apercu' });
  apercu.src = brouillon.previewUrl;
  apercu.alt = TEXTES.photo;

  const label = creerElement('label', { texte: TEXTES.legende });
  const champ = creerElement('textarea', { classe: 'champ' });
  champ.rows = 3;
  champ.maxLength = LIMITES.legende;
  label.append(champ);
  const indice = creerElement('p', { classe: 'indice', texte: TEXTES.legendeIndice });

  const actions = creerElement('div', { classe: 'actions' });
  const annuler = creerBouton(TEXTES.annuler, 'bouton bouton-secondaire', () => {
    void fermerModale();
  });
  const valider = creerBouton(TEXTES.ajouter, 'bouton bouton-primaire', () => {
    formulaire.requestSubmit();
  });
  actions.append(annuler, valider);
  formulaire.append(apercu, label, indice, actions);

  formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    void (async () => {
      try {
        await api.validerAjout(brouillon.draftId, categoryId, champ.value);
        annulationModale = null;
        await fermerModale();
        if (categorieActive === categoryId) {
          await afficherCategorie({
            id: categoryId,
            name: nomCategorieActive,
            createdAt: '',
            coverPath: null
          });
        }
      } catch (erreur) {
        afficherErreurModale(erreur, formulaire);
      }
    })();
  });

  annulationModale = async () => {
    await api.annulerAjout(brouillon.draftId);
  };
  ouvrirModale(TEXTES.ajouterElement, formulaire);
  champ.focus();
}

function ouvrirMenuElement(element: CatalogItem): void {
  const actions = creerElement('div', { classe: 'actions empilees' });
  const modifier = creerBouton(TEXTES.modifierLegende, 'bouton', () => {
    void (async () => {
      await fermerModale();
      ouvrirFormulaireLegende(element);
    })();
  });
  const supprimer = creerBouton(TEXTES.supprimer, 'bouton bouton-danger', () => {
    void (async () => {
      await fermerModale();
      ouvrirConfirmationSuppression(element);
    })();
  });
  const annuler = creerBouton(TEXTES.annuler, 'bouton bouton-secondaire', () => {
    void fermerModale();
  });
  actions.append(modifier, supprimer, annuler);
  ouvrirModale(element.caption || TEXTES.gestionAudio, actions);
}

function ouvrirFormulaireLegende(element: CatalogItem): void {
  const formulaire = creerElement('form', { classe: 'formulaire' });
  const label = creerElement('label', { texte: TEXTES.legende });
  const champ = creerElement('textarea', { classe: 'champ' });
  champ.rows = 3;
  champ.maxLength = LIMITES.legende;
  champ.value = element.caption;
  label.append(champ);
  const indice = creerElement('p', { classe: 'indice', texte: TEXTES.legendeIndice });

  const actions = creerElement('div', { classe: 'actions' });
  const annuler = creerBouton(TEXTES.annuler, 'bouton bouton-secondaire', () => {
    void fermerModale();
  });
  const valider = creerBouton(TEXTES.enregistrer, 'bouton bouton-primaire', () => {
    formulaire.requestSubmit();
  });
  actions.append(annuler, valider);
  formulaire.append(label, indice, actions);

  formulaire.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    void (async () => {
      try {
        await api.modifierLegende(element.id, champ.value);
        await fermerModale();
        if (categorieActive !== null) {
          await rechargerGrille(categorieActive);
        }
      } catch (erreur) {
        afficherErreurModale(erreur, formulaire);
      }
    })();
  });

  ouvrirModale(TEXTES.modifierLegende, formulaire);
  champ.focus();
}

function ouvrirConfirmationSuppression(element: CatalogItem): void {
  const panneau = creerElement('div', { classe: 'formulaire' });
  panneau.append(
    creerElement('p', { texte: TEXTES.confirmerSuppression }),
    creerElement('p', { classe: 'indice', texte: TEXTES.confirmerSuppressionDetail })
  );

  const actions = creerElement('div', { classe: 'actions' });
  const annuler = creerBouton(TEXTES.annuler, 'bouton bouton-secondaire', () => {
    void fermerModale();
  });
  const supprimer = creerBouton(TEXTES.supprimer, 'bouton bouton-danger', () => {
    void (async () => {
      try {
        lecteur.arreter();
        await api.supprimerElement(element.id);
        await fermerModale();
        if (categorieActive !== null) {
          await rechargerGrille(categorieActive);
        }
      } catch (erreur) {
        afficherErreurModale(erreur, panneau);
      }
    })();
  });
  actions.append(annuler, supprimer);
  panneau.append(actions);
  ouvrirModale(TEXTES.confirmerSuppression, panneau);
}

async function rechargerGrille(categoryId: string): Promise<void> {
  try {
    const elements = await api.listerElements(categoryId);
    const grille = creerElement('div', { classe: 'grille' });
    grille.dataset.colonnes = String(calculerColonnes(contenu.clientWidth));

    if (elements.length === 0) {
      grilleActuelle = null;
      contenu.replaceChildren(
        creerElement('div', { classe: 'etat-vide', texte: TEXTES.categorieVide })
      );
      return;
    }

    for (const element of elements) {
      grille.append(creerTuile(element));
    }

    grilleActuelle = grille;
    contenu.replaceChildren(grille);
    surChangementLecture(lecteur.actif);
  } catch (erreur) {
    afficherErreur(erreur);
  }
}

function ouvrirModale(titreModale: string, corps: HTMLElement): void {
  annulationModale = null;
  modaleTitre.textContent = titreModale;
  modaleCorps.replaceChildren(corps);
  modale.hidden = false;
}

async function fermerModale(): Promise<void> {
  if (modale.hidden) {
    return;
  }

  const aAnnuler = annulationModale;
  annulationModale = null;
  modale.hidden = true;
  modaleCorps.replaceChildren();

  if (aAnnuler !== null) {
    await aAnnuler();
  }
}

function afficherErreurModale(erreur: unknown, parent: HTMLElement): void {
  const existante = parent.querySelector('.modale-erreur');
  if (existante !== null) {
    existante.remove();
  }

  parent.prepend(
    creerElement('p', {
      classe: 'modale-erreur',
      texte: erreur instanceof Error ? erreur.message : TEXTES.chargementImpossible
    })
  );
}

function afficherErreur(erreur: unknown): void {
  afficherMessage(erreur instanceof Error ? erreur.message : TEXTES.chargementImpossible, true);
}

function afficherMessage(texte: string, estErreur = false): void {
  message.textContent = texte;
  message.classList.toggle('erreur', estErreur);
}

function creerBouton(
  libelle: string,
  classe: string,
  actionClic: () => void
): HTMLButtonElement {
  const bouton = creerElement('button', { classe, texte: libelle });
  bouton.type = 'button';
  bouton.addEventListener('click', actionClic);
  return bouton;
}

interface OptionsElement {
  readonly classe?: string;
  readonly texte?: string;
}

function creerElement<K extends keyof HTMLElementTagNameMap>(
  balise: K,
  options: OptionsElement = {}
): HTMLElementTagNameMap[K] {
  const element = document.createElement(balise);
  if (options.classe !== undefined) {
    element.className = options.classe;
  }

  if (options.texte !== undefined) {
    element.textContent = options.texte;
  }

  return element;
}

function requis<T extends Element>(selecteur: string): T {
  const element = document.querySelector<T>(selecteur);
  if (element === null) {
    throw new Error(`Élément d'interface introuvable : ${selecteur}`);
  }

  return element;
}
