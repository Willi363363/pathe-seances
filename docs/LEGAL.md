# Cadre légal et règles d'usage

> Ce n'est pas un avis juridique : ce sont les constats du 2026-12-02 et les règles qu'on s'impose.

## Constats

**CGU de pathe.fr** (avril 2023, `media.pathe.fr/files/conditions/CGU.pdf`) :
- **§4.1** : reproduction, téléchargement et diffusion du contenu interdits, **« sauf aux fins exclusives d'information pour un usage personnel et privé »**. **L'inclusion du contenu dans un site web ou une application tiers** est interdite sans autorisation.
- **§4.3** : le **framing** (encadrement) du site est interdit.
- **§4.4** : opposition à la fouille de textes et de données par IA générative (`TDM-RESERVATION: 1`). Ça ne nous concerne pas : on ne fait pas d'IA, mais on n'archive rien non plus.
- **§5** : interdit d'utiliser le site à des **fins commerciales**, et de **contourner les mesures de sécurité ou d'authentification**.

**robots.txt :**
- `www.pathe.fr` : interdit `*language=`, `*/reserver/*`, `*/l/*`, `*/filters/*`… mais **pas `/api/`**.
- `s.pathe.fr` : **`Disallow: /`**, donc aucun robot.

**Protection technique :** Akamai Bot Manager sur `www` et `s`. Le plan de salle renvoie **403 à tout client qui n'est pas un navigateur**.

## Pourquoi une extension respecte ce cadre

- Elle s'exécute dans **ton** navigateur, sur **ta** session, quand **tu** la lances : c'est de l'usage personnel et privé (§4.1), pas un robot.
- Elle ne republie rien ailleurs : pas de site tiers (§4.1), pas d'iframe (§4.3).
- Elle **ne contourne pas** Akamai (§5) : elle fait les mêmes appels que la page officielle, depuis la même page, à un rythme limité.

## Règles qu'on s'impose

1. **Usage personnel.** Pas de publication sur le Chrome Web Store ou sur AMO sans en reparler. Rendre le code public ne diffuse rien de Pathé : chacun lit les données dans son propre navigateur, et le dépôt n'en contient aucune (les images et les tests utilisent des séances inventées).
2. **Aucun serveur** ne parle à Pathé. Pas de proxy, pas de crawl, pas de rotation d'IP, pas d'usurpation d'empreinte navigateur, pas de « solveur » Akamai.
   Les tests automatiques utilisent un faux serveur local, jamais le vrai site.
3. **Appels à la demande**, avec un budget et un cache (voir ARCHITECTURE.md). Rien en arrière-plan : le service worker n'agit qu'après un clic, et seulement sur `www.pathe.fr`.
4. Si on reçoit un **403 ou un 429**, on **s'arrête** et on prévient l'utilisateur, sans insister.
5. **Jamais** de sélection de siège ni de création de commande par l'extension : lecture seule.
6. L'achat se fait **toujours sur la page officielle**.
7. Pas d'archivage des données (pas d'historique de remplissage stocké durablement). Le jeton et les places prises restent en mémoire. Sur le disque : le catalogue (24 h au plus), la forme des salles, sans leurs occupants (7 jours), l'adresse d'une page de réservation encore ouverte, et tes préférences.
8. Si Pathé demande l'arrêt, on arrête.
