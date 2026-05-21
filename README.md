# LinguaManager

Monorepo `NestJS + Next.js` pour la gestion d'ecoles de langues.

## Applications

- `apps/api`: API NestJS
- `apps/web`: interface Next.js

## Ports locaux

- `API`: `http://localhost:3100`
- `Web`: `http://localhost:3000`

## Demarrage local rapide

1. Installer les dependances:

```powershell
npm install
```

2. Generer les variables locales:

```powershell
npm run setup:local
```

3. Verifier si besoin dans `.env`:

- `DATABASE_URL`
- `JWT_SECRET`
- `FRONTEND_URL=http://localhost:3000`
- `NEXT_PUBLIC_API_URL=http://localhost:3100`

Par defaut, `npm run setup:local` genere maintenant un `DATABASE_URL`
pointant vers une base PostgreSQL locale autonome sur `127.0.0.1:55432`.
Le script `npm run start:local` initialise et demarre cette base si besoin.

4. Lancer la stack locale:

```powershell
npm run start:local
```

Cela ouvre l'API en dev avec `DISABLE_BULLMQ=true` et le Web en dev.
Ouvre ensuite le navigateur sur `http://localhost:3000/login`.

Si tu veux juste preparer la base locale:

```powershell
npm run db:local:start
```

Pour l'arreter:

```powershell
npm run db:local:stop
```

## Verification locale rapide

Apres avoir lance `npm run start:local`:

```powershell
npm run verify:local
```

## Validation repo

```powershell
npm.cmd run build --workspace=api
npm.cmd run test:e2e --workspace=api -- --runInBand
npm.cmd run build --workspace=web
```

## Smoke test Super Admin

Variables:

- `API_BASE_URL`
- `SUPERADMIN_EMAIL`
- `SUPERADMIN_PASSWORD`

Commande:

```powershell
npm run smoke:superadmin
```

Smoke local autonome avec base PostgreSQL workspace-local:

```powershell
npm run smoke:local
```

Le seed par defaut cree:

- `admin@lingua.com`
- `Admin123!`

## Docker Compose

Le `docker-compose.yml` expose:

- `web` sur `3000`
- `api` sur `3100`
- `redis` sur `6379`

Avant `docker compose up -d --build`, definir les variables du fichier `.env` a la racine.

## Documentation utile

- [docs/SUPERADMIN_GO_LIVE.md](docs/SUPERADMIN_GO_LIVE.md)
- [docs/CI_CD_AUTOMATION.md](docs/CI_CD_AUTOMATION.md)
