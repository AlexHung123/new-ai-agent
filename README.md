# iTMS AI

Next.js chat app for iTMS, served at `/itms/ai`.

Agents: SFC, Survey, Knowledge, HTML, and Voice.

## Develop

```bash
npm install
npm run dev
```

Open `http://localhost:3000/itms/ai`. In development, `GET /itms/ai/test-login` issues a test JWT.

## Test

```bash
npm test
```

## Deploy

- UAT Docker: `docs/installation/UAT-DOCKER.md`
- SQLite to Postgres: `docs/installation/SQLITE-TO-POSTGRES-PRODUCTION.md`
- Updates: `docs/installation/UPDATING.md`
