# 🎧 Statisfy

[![CI](https://github.com/lolo1580/statisfy/actions/workflows/ci.yml/badge.svg)](https://github.com/lolo1580/statisfy/actions/workflows/ci.yml)
[![Docker](https://github.com/lolo1580/statisfy/actions/workflows/docker.yml/badge.svg)](https://github.com/lolo1580/statisfy/actions/workflows/docker.yml)

[English](README.md) · **Français**

> 🎨 **Aperçu statique (maquette, données fictives)** : <https://lolo1580.github.io/statisfy/>

Tableau de bord **auto-hébergé** pour explorer vos statistiques d'écoute Spotify.
Réécriture libre et moderne, inspirée de l'idée de *Your Spotify*, mais pensée
pour être **simple à déployer**, **rapide** et **agréable à explorer**.

> Statisfy n'est pas affilié à Spotify. Les marques citées appartiennent à
> leurs propriétaires respectifs.
> Voir le [journal des modifications](CHANGELOG.md).

## ✨ Fonctionnalités

- **Source Spotify** : connexion OAuth (écoutes récentes + genres) et import de
  vos exports de données (privacy / extended streaming history).
- **Multi-utilisateur** : chaque personne crée son compte et connecte **son**
  propre compte Spotify ; les données sont isolées par compte. Les
  **inscriptions publiques** se ferment d'un clic et un administrateur gère les
  **comptes**, les **invitations** et valide les **demandes d'accès Spotify**.
- **Pochettes automatiques** : les visuels manquants (surtout après un import)
  sont complétés via le **catalogue Spotify**.
- **Statistiques riches** : temps d'écoute, top titres / artistes / albums,
  genres pondérés, écoute quotidienne, répartition horaire, dernières écoutes.
  Une écoute ne compte que si **au moins 3/4 de la piste** a été écouté (durée
  inconnue → comptée) ; **seuil réglable** dans l'administration.
- **Bascule « écoutes / temps »** : sur les panneaux de classement (Tableau de
  bord et Comparateur), un switch par panneau change l'affichage **et le tri**,
  instantanément.
- **Graphiques interactifs** : grille, axes (durées) et infobulle au survol
  (date complète + temps d'écoute).
- **Tableau de bord et historique personnalisables** : disposition propre à
  chaque compte — masquer/afficher les panneaux, les réordonner par
  glisser-déposer ou avec des flèches, et choisir le style du graphique temporel
  (aire, barres ou ligne). Enregistrée sur le compte et réinitialisable à tout
  moment.
- **Thèmes automatiques** : palettes propres à chaque compte, guidées par la
  saison locale, la famille musicale dominante sur 30 jours, ou les deux. Trois
  modes (Saison, Style musical, Mixte), six familles dont rock et metal,
  recalcul hebdomadaire, thème figé ou choisi manuellement, page `/studio`.
- **Exploration** : pages détail **artiste** et **titre**, **recherche** dans la
  bibliothèque.
- **Récapitulatif (« Wrapped »)** : synthèse par année ou par mois avec
  comparaison à la période précédente, jour/heure les plus actifs et artistes
  découverts. Les liens partagés exposent un **aperçu social**
  (Open Graph/Twitter) avec une image générée 1200×630.
- **Comparateur de périodes** : comparaison de deux périodes côte à côte, avec
  temps d'écoute superposé, écarts par indicateur et classements (artistes,
  titres, genres) en parallèle.
- **Export** : récapitulatif en **image PNG** (carré 1080×1080 ou story
  1080×1920, depuis un menu déroulant unique) et **CSV** de tout l'historique.
  L'image peut être envoyée vers **Instagram** via la feuille de partage du
  système (ou téléchargée et copiée quand le partage natif de fichiers n'est pas
  disponible). Le récapitulatif peut aussi être partagé via un **lien public en
  lecture seule** (activation/désactivation dans les Réglages).
- **Profil public** : page en lecture seule (opt-in) avec sections au choix
  (top artistes/titres, dernières écoutes, heatmap annuelle) et sélecteur de
  période.
- **Webhooks sortants** : notification Discord, ntfy, Home Assistant ou n8n à la
  fin d'une synchronisation ou d'un import, avec signature HMAC-SHA256
  facultative.
- **API publique & carte SVG** : statistiques en lecture seule protégées par
  jeton (`/api/public/stats`), badge SVG intégrable et référence Swagger/OpenAPI
  sur `/api-docs`.
- **Statut** : santé de l'instance (totaux d'écoute, dernière synchro, uptime,
  taille de la base, sauvegardes, activité récente) intégrée à **l'espace
  d'administration** (`/admin`).
- **Administration & journal d'événements** : des pages dédiées `/admin`
  (vue d'ensemble, utilisateurs, invitations, accès Spotify, instance) et un
  **journal d'événements** persistant (authentification, actions admin,
  connexions OAuth Spotify, échecs de sync/import) filtrable par niveau, origine
  et dates, exportable en **CSV ou JSON**, vidable, et transmissible en option à
  un serveur de logs externe (Graylog via GELF HTTP/UDP ou syslog).
- **Filtres** : par période (aujourd'hui, semaine, mois, année, tout — calendaire,
  dans le fuseau du compte). La dernière période choisie est mémorisée entre les
  pages (aujourd'hui par défaut).
- **Multilingue** : anglais (par défaut) et français, avec sélecteur de langue
  dans l'interface (dates et nombres localisés).
- **Palette de commandes** : `⌘K` / `Ctrl+K` pour aller à n'importe quelle page,
  ouvrir l'administration ou rechercher dans la bibliothèque.
- **PWA** : manifeste installable et icônes générées (192/512/apple), affichage
  `standalone`. Pas de cache hors ligne, pour ne jamais stocker de pages privées
  localement.
- **Réglages « Données » en onglets** : export, partage, API et zone de danger
  sont séparés ; les liens publics disposent aussi d'un **QR code** généré côté
  serveur.
- **Heatmap** : activité annuelle façon GitHub (écoutes par jour sur 12 mois).
- **Heatmap 7×24** : répartition des écoutes par jour de la semaine et heure
  locale, sur la page Historique.
- **Redécouvertes & records** : section « Redécouvertes » qui classe les coups
  de cœur délaissés selon les écoutes, l'ancienneté de la dernière écoute, la
  longévité et la diversité des genres, et « Records & séries » (jours
  d'affilée, meilleure série, jours actifs, journée la plus intense) sur le
  tableau de bord.
- **Habitudes d'écoute** : quand l'historique Spotify **étendu** a été importé,
  la page Historique affiche le taux d'écoutes **zappées**, l'usage du **mode
  aléatoire**, l'écoute **hors ligne** et les **appareils** les plus utilisés.
- **Sauvegardes** : copie automatique de la base (rotation configurable) +
  endpoint dédié.
- **Déduplication robuste** : une écoute n'est jamais comptée deux fois.
- **Sessions sécurisées** : mots de passe `scrypt`, sessions JWT révocables,
  identifiants de sources chiffrés (AES-256-GCM).
- **Déploiement Docker** en une commande et **synchronisation automatique**.

## 🧱 Stack

| Élément | Choix |
| --- | --- |
| Framework | Next.js 16 (App Router, React 19, Server Actions) |
| Langage | TypeScript |
| Base de données | PostgreSQL 18 via Prisma 7 + driver adapter `@prisma/adapter-pg` |
| UI | Tailwind CSS v4, composants maison, graphiques SVG sans dépendance |
| Auth | `jose` (JWT), `node:crypto` (scrypt, AES-GCM) |
| Image | `next/og` (récapitulatif PNG) |
| Tests | Vitest |

## 🚀 Démarrage rapide (local)

Prérequis : **Node.js 22+**, **pnpm** et un serveur **PostgreSQL 18** (le
service Docker `db` ci-dessous convient aussi).

```bash
# 1. Dépendances
pnpm install

# 2. Configuration
cp .env.example .env
openssl rand -base64 32   # -> SESSION_SECRET
openssl rand -base64 32   # -> CREDENTIALS_KEY
# Renseignez POSTGRES_PASSWORD (et DATABASE_URL) dans .env — voir Configuration.

# 3. Base de données : démarrez PostgreSQL (ou utilisez la vôtre)
docker compose up -d db        # PostgreSQL sur localhost:$POSTGRES_PORT (5432 par défaut)

# 4. Application du schéma
pnpm db:migrate

# 5. (optionnel) jeu de données de démonstration
pnpm db:seed

# 6. Développement
pnpm dev        # http://localhost:3000
```

Le **premier compte créé devient administrateur**. En local, `pnpm db:seed`
crée un compte de démo (`demo@statisfy.local`) avec un mot de passe **généré
aléatoirement** et affiché à l'exécution (ou défini via `SEED_PASSWORD`) — à ne
pas conserver sur une instance publique.

Statisfy est **multi-utilisateur** : chaque personne crée son compte et connecte
son **propre** compte Spotify (Réglages → Connecter Spotify) ; les écoutes, les
statistiques et les connexions sont isolées par compte. Depuis **l'espace
d'administration** (`/admin`), un administrateur peut nommer d'autres admins,
réinitialiser un mot de passe ou supprimer un compte, gérer les **utilisateurs**,
les **invitations** et valider les **demandes d'accès Spotify** — utile pour
garder les inscriptions fermées tout en invitant au cas par cas.

### Production locale

```bash
pnpm build
pnpm start
```

## 🐳 Docker (recommandé)

```bash
cp .env.example .env
# Renseignez SESSION_SECRET, CREDENTIALS_KEY et POSTGRES_PASSWORD

docker compose up -d --build
```

- L'application est servie sur `http://localhost:3000`.
- La base PostgreSQL est persistée dans le volume **`pgdata`** (service `db`).
- Le schéma Prisma est appliqué automatiquement au démarrage.
- Un service **`cron`** appelle `POST /api/sync` **toutes les 2 minutes**
  (nécessite `SYNC_TOKEN`).

```bash
docker compose ps                  # état des services
docker compose logs -f statisfy    # journaux
docker compose up -d --build       # reconstruire après une modification du code
docker compose up -d               # recréer après une modification du .env
```

### Optionnel : image préconstruite (GHCR)

Par défaut, `docker compose` **construit depuis les sources** — aucun accès à
GitHub nécessaire. L'image Docker est publiée sur le GitHub Container Registry
**manuellement** (Actions → *Docker* → *Run workflow*) ; rien n'est poussé lors
des commits courants.

Pour déployer l'image publiée au lieu du build local, décommentez la ligne
`image:` du `docker-compose.yml` (et éventuellement `STATISFY_IMAGE` dans `.env`
pour épingler un tag), puis :

```bash
docker compose pull
docker compose up -d
```

> Avec un **dépôt public** (comme ici), l'image est publique : `docker pull`
> fonctionne sans authentification. Pour un dépôt/paquet privé, authentifiez-vous
> une fois avec un jeton ayant le scope `read:packages` :
> ```bash
> echo "$CR_PAT" | docker login ghcr.io -u <utilisateur> --password-stdin
> ```

### Production (sans build)

Pour un vrai déploiement, un fichier compose dédié utilise l'**image publiée**
(aucun build), laisse la base **non exposée**, lie l'app à **localhost**
(derrière votre reverse proxy) et borne la taille des logs :

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

Épinglez une autre version avec `STATISFY_IMAGE` (ex.
`ghcr.io/lolo1580/statisfy:1.3.0`) et réglez `STATISFY_BIND` si votre proxy est
sur un autre réseau.

## ⚙️ Configuration

Toutes les variables sont documentées dans [`.env.example`](.env.example).

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | Chaîne de connexion PostgreSQL. |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | Identifiants du service `db` ; servent à construire `DATABASE_URL` en Docker. |
| `SESSION_SECRET` | Secret de signature des sessions (`openssl rand -base64 32`). |
| `CREDENTIALS_KEY` | Clé AES-256 (32 octets base64) pour chiffrer les identifiants. |
| `ALLOW_REGISTRATION` | `true`/`false` (surchargée depuis l'UI admin). |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` | Application Spotify. |
| `SPOTIFY_REDIRECT_URI` | Doit correspondre à une URL autorisée dans Spotify. |
| `APP_URL` | URL publique de l'interface (redirections derrière un proxy). |
| `COOKIE_DOMAIN` | Domaine partagé des cookies si UI et callback sont sur des sous-domaines distincts. |
| `SMTP_*` | E-mails transactionnels : `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_REQUIRE_TLS`, `SMTP_REJECT_UNAUTHORIZED`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_FROM_NAME`, `SMTP_REPLY_TO`. Configurable aussi dans **Administration → Instance**. |
| `SYNC_TOKEN` | Jeton protégeant `POST /api/sync` (utilisé par le cron). |
| `SYNC_MIN_INTERVAL_MS` | Intervalle minimal entre deux synchros déclenchées par l'API (défaut `120000`). |
| `BACKUP_KEEP` | Nombre de sauvegardes de la base conservées (défaut `7`). |
| `LOG_RETENTION_DAYS` | Rétention du journal d'événements en jours (défaut `90`, `0` = illimité). |
| `LOG_SINK` | Envoi des événements vers un serveur de logs externe : `gelf-http`, `gelf-udp`, `gelf-tcp`, `syslog-udp`, `syslog-tcp`, `json-http`, `loki`, `elasticsearch`, `otlp-http` ou `file` (vide = désactivé). |
| `LOG_SINK_URL` | URL de l'endpoint HTTP (GELF HTTP, JSON générique, push Loki, Elasticsearch/OpenSearch, OTLP). |
| `LOG_SINK_HEADERS` | En-têtes HTTP additionnels au format JSON, ex. `{"Authorization":"Bearer …"}`. |
| `LOG_SINK_INDEX` | Index Elasticsearch/OpenSearch (défaut `statisfy-logs`). |
| `LOG_SINK_LABELS` | Labels Loki statiques supplémentaires (JSON), ex. `{"env":"prod"}`. |
| `LOG_SINK_FILE` / `LOG_SINK_FILE_MAX_MB` / `LOG_SINK_FILE_FORMAT` | Fichier de sortie (agent Wazuh), taille de rotation en Mo (défaut `10`) et format de ligne `json` (défaut) ou `raw`. |
| `LOG_SINK_HOST` / `LOG_SINK_PORT` | Hôte/port cible (défauts `12201` en GELF, `514` en syslog). |
| `LOG_SINK_TLS` | Active TLS sur les transports TCP (`true`/`false`, défaut `false`). |
| `LOG_SINK_TLS_REJECT_UNAUTHORIZED` | Vérifie le certificat du serveur (défaut `true` ; `false` réservé aux certificats auto-signés). |
| `LOG_SINK_TLS_CA` | Chemin d'un bundle CA PEM (autorité de certification privée). |
| `LOG_SINK_MIN_LEVEL` | Niveau minimal transmis : `debug` / `info` / `warn` / `error` (défaut `info`). |
| `LOG_SINK_HOSTNAME` | Nom d'hôte signalé au serveur de logs (défaut : nom de l'application). |

### E-mails transactionnels (SMTP)

SMTP se configure dans **Administration → Instance** (recommandé) ou via les
variables `SMTP_*`. Le mot de passe est chiffré avec `CREDENTIALS_KEY` et n’est
jamais renvoyé au navigateur. Un e-mail de test est disponible dans le même
formulaire.

Une fois configuré, Statisfy l’utilise pour :

- la vérification de l’adresse à l’inscription (un rappel reste affiché tant
  qu’elle n’est pas vérifiée) ;
- l’envoi direct des invitations à l’adresse invitée ;
- la réinitialisation du mot de passe en autonomie, avec des liens à usage
  unique et expirants ;
- les notifications d’échec de sync, d’import et de sauvegarde, avec un
  désabonnement par compte dans **Réglages → Compte**.

`APP_URL` doit contenir l’URL publique pour que les liens des e-mails soient
absolus et utilisables hors du serveur.

### Rediriger les logs (Graylog, GELF, syslog)

En plus du journal en base, chaque entrée peut être transmise — en *best-effort*
et sans bloquer les requêtes — à un serveur de logs externe. Le sink est
**basé sur des protocoles** (indépendant d'un produit) : GELF (Graylog,
Logstash, Fluent Bit…), syslog (rsyslog, syslog-ng, ELK…), JSON générique via
HTTP, Grafana Loki, Elasticsearch/OpenSearch, OpenTelemetry/OTLP (SigNoz…), ou
un fichier NDJSON local (agent Wazuh). Sélection via `LOG_SINK` :

```bash
# GELF via HTTP (recommandé : fiable, compatible proxy)
LOG_SINK="gelf-http"
LOG_SINK_URL="http://graylog:12201/gelf"

# GELF via UDP (natif Graylog, port par défaut 12201)
LOG_SINK="gelf-udp"
LOG_SINK_HOST="graylog"
LOG_SINK_PORT="12201"

# GELF via TCP (délimité par un octet nul), TLS optionnel
LOG_SINK="gelf-tcp"
LOG_SINK_HOST="graylog"
LOG_SINK_PORT="12201"
LOG_SINK_TLS="true"                 # ou LOG_SINK="gelf-tcp-tls"
LOG_SINK_TLS_REJECT_UNAUTHORIZED="true"
# LOG_SINK_TLS_CA="/etc/ssl/private/ca.pem"   # autorité privée

# Syslog RFC 5424 via UDP (port par défaut 514)
LOG_SINK="syslog-udp"
LOG_SINK_HOST="graylog"
LOG_SINK_PORT="514"
LOG_SINK_FACILITY="local0"

# Syslog RFC 5424 via TCP (délimité par un saut de ligne), TLS optionnel
LOG_SINK="syslog-tcp"
LOG_SINK_HOST="graylog"
LOG_SINK_PORT="514"
LOG_SINK_TLS="true"                 # ou LOG_SINK="syslog-tcp-tls"

# JSON générique via HTTP (Logstash, Fluent Bit, Vector, SaaS, endpoint maison…)
LOG_SINK="json-http"
LOG_SINK_URL="https://logs.example/ingest"
LOG_SINK_HEADERS='{"Authorization":"Bearer xxx"}'

# Grafana Loki (API push ; /loki/api/v1/push ajouté si absent)
LOG_SINK="loki"
LOG_SINK_URL="http://loki:3100"
LOG_SINK_LABELS='{"env":"prod"}'

# Elasticsearch / OpenSearch (API bulk ; /_bulk ajouté si absent)
LOG_SINK="elasticsearch"
LOG_SINK_URL="http://es:9200"
LOG_SINK_INDEX="statisfy-logs"
LOG_SINK_HEADERS='{"Authorization":"ApiKey xxx"}'

# OpenTelemetry / OTLP HTTP (SigNoz, otel-collector ; /v1/logs ajouté si absent)
LOG_SINK="otlp-http"
LOG_SINK_URL="http://signoz-otel-collector:4318"

# Fichier NDJSON local (lu par un agent Wazuh via `localfile`, log_format: json)
LOG_SINK="file"
LOG_SINK_FILE="/logs/statisfy-events.ndjson"
LOG_SINK_FILE_MAX_MB="10"
```

Les entrées sont mises en file d'attente en mémoire (bornée) et envoyées de
façon asynchrone : un serveur de logs lent ou injoignable ne ralentit jamais
l'application. Les transports TCP maintiennent une connexion persistante
(rétablie en cas d'échec). Les trames GELF/TCP sont délimitées par un octet nul,
celles de syslog/TCP par un saut de ligne. Le bouton **« Tester l'envoi »** dans
`/admin/logs` permet de valider la configuration. Quand `LOG_SINK` est vide
(défaut), rien n'est transmis.

> **Wazuh** : avec `LOG_SINK=file`, pointez `LOG_SINK_FILE` vers un volume monté
> (ex. `/logs/statisfy-events.ndjson`) et déclarez-le dans la config de l'agent :
> `<localfile><log_format>json</log_format><location>/logs/statisfy-events.ndjson</location></localfile>`.
> **SigNoz** : avec `LOG_SINK=otlp-http`, ciblez l'endpoint OTLP HTTP (`:4318`) ;
> passez la clé d'ingestion via `LOG_SINK_HEADERS` pour SigNoz Cloud.

## ♻️ Migration depuis SQLite

Les versions antérieures stockaient tout en SQLite (`prisma/dev.db`). Pour
basculer une base existante vers PostgreSQL :

```bash
docker compose up -d db     # ou pointez DATABASE_URL vers votre PostgreSQL
pnpm db:migrate             # crée le schéma
pnpm migrate:sqlite         # copie utilisateurs, connexions, écoutes… (idempotent)
pnpm db:backfill-counted    # recalcule le seuil des 3/4 sur les écoutes copiées
pnpm db:backfill-daily-stats # (re)construit les agrégats quotidiens
```

Options : `--sqlite <chemin>` pour un autre fichier, `--dry-run` pour
prévisualiser. Les identifiants sont conservés, les identifiants de sources
chiffrés copiés tels quels et les lignes déjà présentes ignorées : la commande
peut être relancée sans risque.

## 🎵 Source Spotify

### Connexion OAuth

1. Créez une application sur le
   [tableau de bord développeur Spotify](https://developer.spotify.com/dashboard).
2. Ajoutez une URL de redirection. Le chemin `/oauth/spotify/callback` est
   accepté (ainsi que `/api/sources/spotify/callback`), par exemple :
   - en local : `http://127.0.0.1:3000/oauth/spotify/callback` (pas « localhost »)
   - en production : `https://statisfy.mondomaine.org/oauth/spotify/callback`
3. Renseignez `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` et
   `SPOTIFY_REDIRECT_URI`, puis redémarrez.
4. Dans **Réglages → Connecter Spotify**, cliquez sur *Connecter mon compte*.
5. Cliquez sur **Synchroniser** : écoutes récentes **et genres** sont récupérés.

> **Mode Development Spotify (≤ 25 comptes)** : chaque utilisateur doit d'abord
> **demander l'accès** (Réglages → Connecter Spotify, en indiquant son compte
> Spotify). Un administrateur **approuve** la demande après avoir ajouté le
> compte dans le tableau de bord Spotify, via la section **Demandes d'accès
> Spotify** des Réglages. Les administrateurs sont autorisés d'office et
> l'import d'historique reste possible en attendant la validation.

> L'API Spotify ne renvoie que les 50 derniers morceaux. La synchronisation
> automatique (cron) évite d'en perdre ; pour l'historique complet, utilisez
> l'import ci-dessous.

### Importer l'historique Spotify

1. Demandez vos données sur
   [Spotify → Confidentialité](https://www.spotify.com/account/privacy/)
   (« Extended streaming history » recommandé).
2. Dans **Réglages → Importer un historique Spotify**, déposez l'archive `.zip`
   reçue de Spotify, ou les fichiers `Streaming_History_Audio_*.json`
   (jusqu'à 128 Mo par requête). Les pochettes manquantes sont ensuite
   complétées automatiquement.
3. L'import est **idempotent** : relancer un même fichier ne crée pas de doublon.

Pour les gros historiques (plusieurs années), préférez la ligne de commande ou
l'API HTTP (pas de limite navigateur) :

```bash
# en ligne de commande, sur le serveur où se trouve l'export
pnpm import:spotify-history ~/Téléchargements/my_spotify_data.zip --email vous@exemple.com

# via l'API (voir « POST /api/import/spotify-history » plus bas)
curl --user 'vous@exemple.com:motdepasse' \
  --data-binary @my_spotify_data.zip \
  https://mon-domaine/api/import/spotify-history
```

### Migration depuis *Your Spotify*

Deux méthodes pour récupérer l'historique de *Your Spotify* (MongoDB).

**A. Depuis l'interface (recommandé)** — via un dump :

1. Faites un dump de la base :
   ```bash
   mongodump --uri="mongodb://localhost:27017/your_spotify" --out=./ys-dump
   ```
2. Compressez le dossier en `.zip` (facultatif).
3. Dans **Réglages → Import from Your Spotify**, déposez les fichiers du dump
   (`infos`, `tracks`, `albums`, `artists`, en `.bson` ou `.json`) **ou** le
   `.zip`. Les genres et pochettes sont repris, l'import est idempotent.

**B. En ligne de commande** (connexion directe à MongoDB) :

```bash
MONGO_URL="mongodb://localhost:27017/your_spotify" \
  pnpm import:your-spotify --email vous@exemple.com
```

- `--mongo <url>` : URL MongoDB (sinon variable `MONGO_URL`).
- `--email <mail>` : compte Statisfy cible (sinon le plus ancien compte).
- `--limit <n>` : limiter aux n premières écoutes (test).

Dans les deux cas, l'import est **idempotent** (relancer ne crée pas de doublon).

> MongoDB 8 refuse de démarrer sur les noyaux Linux ≥ 6.19 (bug connu) : utilisez
> une image MongoDB 6 ou 7 si nécessaire.

## 🔌 API

| Route | Description |
| --- | --- |
| `GET /api/sync` | Synchronise les connexions dues. Auth : `Bearer $SYNC_TOKEN` ou session admin. |
| `GET /api/public/stats` | Statistiques en lecture seule du compte (`?range=30`, `Authorization: Bearer` ou `?token=`). Jeton à activer dans **Réglages → Données personnelles**. |
| `GET /api/public/stats/card.svg` | Carte SVG (badge) pour un README ou un site (`?theme=light\|dark&locale=en\|fr`). |
| `GET /api-docs` | Swagger UI interactive (fichiers servis par l'instance, sans CDN). |
| `GET /api/docs/openapi.json` | Spécification OpenAPI 3.1. |
| `POST /api/backup` | Sauvegarde la base PostgreSQL (`pg_dump`). Auth : `Bearer $SYNC_TOKEN` ou session admin. |
| `POST /api/restore` | Restaure un dump PostgreSQL (`.dump`), en remplaçant les données actuelles. Auth : `Bearer $SYNC_TOKEN` ou session admin. CLI : `pnpm db:restore <fichier>`. |
| `POST /api/import/spotify-history` | Importe un export Spotify (`.zip` « Extended streaming history » ou `.json`). Auth : `Bearer $SYNC_TOKEN`, HTTP Basic ou session admin. |
| `POST /api/import/your-spotify` | Importe un dump *Your Spotify* (archive `.zip`) depuis un serveur. Auth : `Bearer $SYNC_TOKEN`, HTTP Basic (`-u email:motdepasse`) ou session admin. |
| `GET /api/export` | Export CSV de l'historique de l'utilisateur connecté. |
| `GET /api/export/db` | Dump complet de la base PostgreSQL (`.dump`). Auth : `Bearer $SYNC_TOKEN` ou session admin. |
| `GET /api/admin/logs/export` | Export du journal d'événements (`?format=csv\|json` + `level`, `source`, `q`, `from`, `to`). Auth : `Bearer $SYNC_TOKEN` ou session admin. |
| `GET /api/wrapped/image` | Image PNG du récapitulatif (`?year=2026&month=10`). |
| `GET /api/wrapped/og` | Image Open Graph publique 1200×630 d'un récap partagé (`?token=…&year=…&month=…&locale=fr`). |
| `GET /manifest.webmanifest` | Manifeste PWA (application installable). |
| `GET /api/icon?size=192\|512` | Icône PWA générée (PNG). |
| `GET /oauth/spotify/callback` | Retour OAuth Spotify (à déclarer côté Spotify). |
| `GET /api/sources/spotify/start` | Démarre l'OAuth Spotify. |

Exemple de cron externe :

```bash
curl -X POST -H "Authorization: Bearer $SYNC_TOKEN" https://mon-domaine/api/sync
```

Importer un dump *Your Spotify* sans passer par le navigateur (utile quand le
serveur source n'est joignable qu'en SSH) :

```bash
# avec un compte standard (le plus simple)
curl -u 'vous@exemple.com:motdepasse' \
  --data-binary @ys-dump.zip \
  https://mon-domaine/api/import/your-spotify

# ou avec le jeton global
curl -X POST -H "Authorization: Bearer $SYNC_TOKEN" \
  --data-binary @ys-dump.zip \
  https://mon-domaine/api/import/your-spotify
```

Avec un compte standard, le dump est attribué à ce compte. Avec le jeton (ou une
session admin), il est attribué au premier administrateur ; utilisez
`?email=vous@exemple.com` pour cibler un autre compte. L'import est idempotent.

### 📊 Widget de tableau de bord (Homepage)

Activez l'API dans **Réglages → Données personnelles**, puis pointez un widget
[`customapi` de Homepage](https://gethomepage.dev/widgets/services/customapi/)
vers l'endpoint de statistiques :

```yaml
- Statisfy:
    widget:
      type: customapi
      url: https://mon-domaine/api/public/stats?range=30&token={{HOMEPAGE_VAR_STATISFY_TOKEN}}
      refreshInterval: 60000
      mappings:
        - field: allTimeHours
          label: Heures
        - field: weekPlays
          label: Écoutes (7 j)
        - field: topArtist
          label: Artiste top
        - field: todayHours
          label: Aujourd'hui
```

Avec curl :

```bash
curl -H "Authorization: Bearer $STATS_API_TOKEN" \
  "https://mon-domaine/api/public/stats?range=30"
```

Le contrat complet (toutes les routes, paramètres et schémas) est disponible sur
`/api-docs` (Swagger UI) et `/api/docs/openapi.json` (OpenAPI 3.1). L'API est en
lecture seule, propre au compte et révocable à tout moment.

Une carte SVG peut être intégrée dans un README ou un site :

```markdown
![Statisfy](https://mon-domaine/api/public/stats/card.svg?token=VOTRE_JETON&theme=dark)
```

### 🔔 Webhooks sortants

Dans **Administration → Instance**, renseignez une URL de webhook pour être
notifié à la fin d'une synchronisation ou d'un import. Discord, ntfy, Home
Assistant et n8n sont détectés automatiquement ; les autres URLs reçoivent un
JSON générique. Un secret facultatif signe le corps brut
(`X-Statisfy-Signature: sha256=…`).

> La requête est faite par le **serveur Statisfy**, pas par le navigateur du
> visiteur. Cela permet de cibler le réseau local (Home Assistant, n8n interne),
> mais un compte admin compromis peut aussi atteindre des services internes :
> protégez les comptes admin en conséquence.

### 📈 Real User Monitoring (SDK OpenObserve)

Statisfy peut charger le SDK navigateur officiel d'OpenObserve
(`@openobserve/browser-rum`) pour envoyer les sessions, les vues et les Core Web
Vitals dans le flux `_rumdata` d'OpenObserve.

Configurez-le dans **Administration → Instance** : URL, organisation, jeton
client RUM, ID d'application, service, échantillonnage, confidentialité et
trackers optionnels. Le formulaire propose un bouton **Tester la connexion**
(envoie un petit événement et indique le statut HTTP), garde le jeton enregistré
masqué (laisser le champ vide pour le conserver) et regroupe les options
avancées dans une section repliable. La configuration est stockée en base ; les
variables `.env` ci-dessous ne servent que de valeurs par défaut.

```bash
# .env (valeurs de secours facultatives)
OPENOBSERVE_RUM_ENABLED="true"          # false force la désactivation
OPENOBSERVE_URL="https://openobserve.example.com"
OPENOBSERVE_ORG="default"
OPENOBSERVE_RUM_TOKEN="votre-jeton-client-rum"  # Ingestion → RUM
# OPENOBSERVE_RUM_APPLICATION_ID="statisfy"
# OPENOBSERVE_RUM_SERVICE="statisfy"
# OPENOBSERVE_RUM_ENV="production"
# OPENOBSERVE_RUM_SAMPLE_RATE="100"     # 0–100
# OPENOBSERVE_RUM_PRIVACY="mask-user-input"
# OPENOBSERVE_RUM_PERSISTENCE="memory"  # memory = aucun cookie durable
# OPENOBSERVE_RUM_TRACK_RESOURCES="false"
# OPENOBSERVE_RUM_TRACK_LONG_TASKS="false"
# OPENOBSERVE_RUM_TRACK_INTERACTIONS="false"
# OPENOBSERVE_RUM_LOGS="true"            # logs et erreurs navigateur
# OPENOBSERVE_RUM_FORWARD_ERRORS="true"
# OPENOBSERVE_RUM_REPLAY_SAMPLE_RATE="0"
# OPENOBSERVE_RUM_START_REPLAY="false"
```

- Le SDK est chargé **après hydratation**, dans un chunk séparé.
- `OPENOBSERVE_RUM_ENABLED=false`, ou une URL/un jeton vide, empêche tout
  chargement.
- Les événements passent par `/api/rum` (même origine) puis sont relayés par
  Statisfy : le jeton RUM reste côté serveur et le CSP demeure
  `connect-src 'self'`. Les charges RUM, logs et replay passent par ce relais.
- Le SDK n'est chargé que dans l'**espace authentifié** : les pages publiques
  (connexion, récaps/profils partagés, docs API) ne sont pas suivies.
- Les URLs sont normalisées (query/hash supprimés, IDs Spotify et jetons de
  partage remplacés) ; les URLs `/settings` et `/admin` sont rédigées, leurs logs
  ignorés et le replay y est automatiquement mis en pause.
- Le relais refuse les requêtes cross-origin (`Origin`/`Sec-Fetch-Site`) et
  limite les corps RUM/logs à 256 Ko (5 Mo pour le replay).
- Gardez `mask-user-input` et le replay désactivé sur une instance partagée ou
  en production.
- OpenObserve voit donc l'**IP du serveur**, pas celle du visiteur (l'IP client
  n'est pas transmise).
- Les logs et erreurs navigateur sont activés par défaut ; décochez
  **Collecter les logs et erreurs navigateur** pour les couper.
- Le session replay est **désactivé par défaut**. Renseignez un taux
  d'échantillonnage et cochez **Démarrer l'enregistrement de sessions** pour
  l'activer ; c'est intrusif.
- Les défauts sont orientés vie privée : aucune identité utilisateur, masquage
  des saisies, persistance en mémoire (pas de cookie durable),
  ressources/interactions/tâches longues désactivées.
- `Do Not Track` et `Global Privacy Control` empêchent l'initialisation.
- Mettez `OPENOBSERVE_RUM_PERSISTENCE=cookie` pour conserver une session entre
  les pages (cookie first-party géré par le SDK).
- L'URL accepte `https://host[:port]`, `http://host[:port]` ou `host[:port]`
  (HTTP supposé sans protocole).

Les données sont disponibles dans OpenObserve → **RUM** (`_rumdata`) ; filtrez
les événements navigateur avec `WHERE source = 'browser'`.

## 🗂️ Structure du projet

```
prisma/
  schema.prisma        # Modèles (User, Play, Track, Artist, Album, Job, ...)
  seed.ts              # Données de démonstration
src/
  app/                 # Routes : login, dashboard, compare, wrapped, history,
                       # status, search, artist/[id], track/[id], settings, api
  components/          # UI (cartes, graphiques SVG, navigation, formulaires)
  i18n/                # Dictionnaires (EN par défaut, FR) + helpers serveur
  lib/
    auth/              # Sessions, DAL, actions d'authentification
    sources/           # Adaptateur Spotify, import, enrichissement, état OAuth
    sync/              # Moteur d'ingestion idempotent + orchestration
    stats.ts           # Requêtes d'agrégation
    backup.ts          # Sauvegardes PostgreSQL (pg_dump + rotation)
    period.ts          # Périodes du récapitulatif
    crypto.ts          # Chiffrement des identifiants
    db.ts              # Client Prisma
```

### Ajouter une source

1. Implémentez `SourceAdapter` dans `src/lib/sources/`.
2. Enregistrez-la dans `src/lib/sources/registry.ts`.
3. Ajoutez le formulaire correspondant dans `src/app/(app)/settings`.

Le moteur (`src/lib/sync/`) gère le reste : déduplication, résolution des
entités, métadonnées et genres.

## 🧪 Tests

Des tests unitaires couvrent les helpers purs (formats, périodes, plages,
comparaison, hachage de mots de passe et chiffrement des identifiants) :

```bash
pnpm test        # exécution unique
pnpm test:watch  # mode watch
```

Les tests de bout en bout (Playwright) couvrent l'inscription, l'API publique, la
carte SVG et le profil public. Ils recréent une base dédiée `statisfy_e2e` et
lancent le serveur de développement automatiquement :

```bash
pnpm exec playwright install --with-deps chromium  # une fois
pnpm test:e2e
```

Le schéma est géré par **Prisma Migrate** (`prisma/migrations`). Utilisez
`pnpm db:migrate` pour appliquer les migrations, ou `pnpm db:migrate:dev` après
une modification de `schema.prisma` (`db push` reste disponible pour un
prototype local rapide).

## ⚖️ Licence et note légale

Statisfy est une **réécriture indépendante** : aucun code de *Your Spotify*
n'a été copié. Le projet est distribué sous **GNU General Public License v3.0**
(voir [`LICENSE`](LICENSE)) : vous pouvez le modifier et le redistribuer, à
condition que les œuvres dérivées restent sous la même licence (copyleft) et
que leur code source soit fourni.

Les conditions d'utilisation de l'API Spotify et le respect de ses marques
restent de votre responsabilité.
