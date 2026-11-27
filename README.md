# omk-core

Core of OMK, an open source FiveM suite written in TypeScript: typed network events, convars, commands, players, payload shape guard and test fakes.

## Status

Version 0.2.0. Nothing is usable in game yet. Not published to npm: other OMK repositories depend on it through a Git tag.

## Layout

- `src/shared`: pure code shared by both sides (events, convars, command line, player identifiers, payload shape)
- `src/client`: client side (events transport, convars, commands, ticks)
- `src/server`: server side (events transport, convars, commands, players)
- `src/testing`: test fakes (event bus, exports, KVP, manual clock, natives, serialization)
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

Version 0.2.0. Rien n'est encore utilisable en jeu. Non publié sur npm : les autres dépôts OMK en dépendent par une étiquette Git.

## Arborescence

- `src/shared` : code pur partagé par les deux côtés (évènements, convars, ligne de commande, identifiants de joueur, forme des données)
- `src/client` : côté client (transport d'évènements, convars, commandes, ticks)
- `src/server` : côté serveur (transport d'évènements, convars, commandes, joueurs)
- `src/testing` : faux de test (bus d'évènements, exports, KVP, horloge manuelle, natives, sérialisation)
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
