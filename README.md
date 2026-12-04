# omk-core

Core of OMK, an open source FiveM suite written in TypeScript: typed network events, convars, commands, players, payload shape guard and test fakes.

## Status

Version 0.4.1. Nothing is usable in game yet. Not published to npm: other OMK repositories depend on it through a Git tag.

## Layout

- `src/shared`: pure code shared by both sides (events, convars, command line, player identifiers, payload shape), every module reachable from `@openmemorykit/core/shared`:
  - `kvp`: `createKvpStore`, a typed KVP store over injected natives (non string values read as `null`, prefix search refused when empty and bounded to 10,000 keys, search always ended; `keysWithPrefix` stops at `KVP_KEYS_MAX` (10,000) keys, so a list of exactly that length may be cut)
  - `printable`: `printable`, makes a text safe for the console (control and invisible characters replaced by a space, unpaired surrogate halves removed, `^0` to `^9` colour codes neutralised, length bounded)
  - `rate-limit`: `createOperationLimiter` (one line per operation per minute) and the token bucket (`fullBucket`, `takeTokens`)
  - `rejection-log`: `createRejectionLog`, one console line per rejected event name per minute
- `src/client`: client side (events transport, convars, commands, ticks, KVP store); without a handler, rejected events are written to the console by `createRejectionLog`
- `src/server`: server side (events transport, convars, commands, players, KVP store)
- `src/testing`: test fakes (event bus, exports, KVP with prefix search and a switch that makes `FindKvp` throw, manual clock, natives, serialization)
- `test/`: unit tests, one folder per source folder
- `tools/`: typecheck script

Exports: `@openmemorykit/core/shared`, `/client`, `/server`, `/testing`, all served as TypeScript sources.

## Commands

Node and npm are not required on the host. Run everything in Docker:

```sh
docker run --rm -v "$PWD":/app -w /app -e HOME=/tmp node:22-alpine sh -c 'npx -y npm@11.21.3 ci && npm run check'
```

Or step by step inside the container: `npx -y npm@11.21.3 ci`, then `npm run check` (lint, typecheck, tests with coverage).

## Dependencies on other OMK repositories

None. Other repositories (`omk-ui-sdk`, `omk_ui`) depend on this one.

## License

MIT, see `LICENSE`. Third-party notices: `THIRD_PARTY.md`.

---

# omk-core (français)

Coeur d'OMK, une suite FiveM open source écrite en TypeScript : évènements réseau typés, convars, commandes, joueurs, garde de forme des données et faux de test.

## État

Version 0.4.1. Rien n'est encore utilisable en jeu. Non publié sur npm : les autres dépôts OMK en dépendent par une étiquette Git.

## Arborescence

- `src/shared` : code pur partagé par les deux côtés (évènements, convars, ligne de commande, identifiants de joueur, forme des données), chaque module atteignable par `@openmemorykit/core/shared` :
  - `kvp` : `createKvpStore`, un stockage KVP typé sur des natives injectées (valeur non chaîne lue comme `null`, recherche par préfixe refusée si le préfixe est vide et bornée à 10 000 clés, recherche toujours terminée ; `keysWithPrefix` s'arrête à `KVP_KEYS_MAX` (10 000) clés, donc une liste d'exactement cette longueur peut être coupée)
  - `printable` : `printable`, rend un texte sûr pour la console (contrôles et caractères invisibles remplacés par une espace, demi-paires de substitution orphelines retirées, codes couleur `^0` à `^9` neutralisés, longueur bornée)
  - `rate-limit` : `createOperationLimiter` (une ligne par opération et par minute) et le seau à jetons (`fullBucket`, `takeTokens`)
  - `rejection-log` : `createRejectionLog`, une ligne de console par nom d'évènement rejeté et par minute
- `src/client` : côté client (transport d'évènements, convars, commandes, ticks, stockage KVP) ; sans gestionnaire, les évènements rejetés sont écrits en console par `createRejectionLog`
- `src/server` : côté serveur (transport d'évènements, convars, commandes, joueurs, stockage KVP)
- `src/testing` : faux de test (bus d'évènements, exports, KVP avec recherche par préfixe et un réglage qui fait lever `FindKvp`, horloge manuelle, natives, sérialisation)
- `test/` : tests unitaires, un dossier par dossier source
- `tools/` : script de vérification des types

Exports : `@openmemorykit/core/shared`, `/client`, `/server`, `/testing`, tous servis en sources TypeScript.

## Commandes

Node et npm ne sont pas nécessaires sur la machine hôte. Tout se lance dans Docker :

```sh
docker run --rm -v "$PWD":/app -w /app -e HOME=/tmp node:22-alpine sh -c 'npx -y npm@11.21.3 ci && npm run check'
```

Ou pas à pas dans le conteneur : `npx -y npm@11.21.3 ci`, puis `npm run check` (lint, types, tests avec couverture).

## Dépendances vers les autres dépôts OMK

Aucune. Les autres dépôts (`omk-ui-sdk`, `omk_ui`) dépendent de celui-ci.

## Licence

MIT, voir `LICENSE`. Mentions des logiciels tiers : `THIRD_PARTY.md`.
