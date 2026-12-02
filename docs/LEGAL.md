# Cadre légal et règles d'usage

> Ce n'est pas un avis juridique. C'est ce qu'on a constaté le 2026-12-02 et les règles qu'on s'impose.

## Constats

- **Pas d'API publique** CGR, et aucun accord d'utilisation.
- **CGU du site, §4 Propriété intellectuelle** : toute reproduction totale ou partielle du contenu du site est interdite. Ça vise surtout un **site public** qui republierait la programmation, les affiches et les textes.
- **Droit des bases de données** (Code de la propriété intellectuelle, art. L342-1) : l'extraction d'une partie substantielle d'une base est interdite sans autorisation.
- **robots.txt** : `Disallow: /theaters/`. `/api/` n'est pas interdit. Le fichier n'est pas contraignant juridiquement, mais on le respecte : on ne crawle pas `/theaters/`.
- Le tunnel d'achat (`achat.cgrcinemas.fr`) a **ses propres CGU** (`/<cinema>/cgu/`), **à lire pendant la phase 0**.

## Règles qu'on s'impose

1. **Usage personnel.** Repo privé, pas de mise en ligne publique sans en reparler (voire sans contacter CGR ou Webedia).
2. **Appels à la demande seulement**, avec cache (voir ARCHITECTURE.md). Pas de crawl de tout le réseau, pas d'archivage.
3. **User-Agent honnête**, par exemple `cgr-seances (usage personnel)`. On ne se fait pas passer pour un humain à des fins d'évasion.
4. **Jamais de contournement** : pas de captcha résolu, pas de protection anti-bot contournée, pas de rotation d'IP.
5. **Ne jamais bloquer de sièges** et ne jamais créer de panier pour lire un plan de salle.
6. **L'achat reste sur CGR** : on renvoie toujours vers le lien officiel.
7. Pas de logo ni de marque CGR dans l'interface, au-delà du nom des cinémas.
8. Si CGR demande l'arrêt, on arrête.
