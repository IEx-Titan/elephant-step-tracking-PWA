# Step Monitor

A progressive web app for the veterinarians at the National Elephant Institute (NEI), Lampang, Thailand. Vets use it, mostly on an iPhone or iPad installed to the Home Screen, to check each elephant's step count from a neck collar and to see which elephants need a look. Until real collar data exists, the app serves deterministic dummy data.

## Run

```bash
npm ci
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm run build
```

## Docs

- [CLAUDE.md](CLAUDE.md): stack, structure and rules for every change
- [docs/spec.md](docs/spec.md): screens, behaviour, alert rules, data model
- [docs/TELEMETRY.md](docs/TELEMETRY.md): how collars send data, and setting up the database
- [docs/CLAUDE_WORKFLOW.md](docs/CLAUDE_WORKFLOW.md): how issues and PRs are worked
