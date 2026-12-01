# ProofLine dashboard

React + TypeScript + Vite. See the [main README](../README.md) for what ProofLine does.

```bash
npm ci
npm run dev        # http://localhost:5174 (proxies /api to the backend on :8002)
npm test           # unit tests (Vitest)
npm run lint       # Oxlint
npx playwright test  # end-to-end (needs: npm i --no-save @playwright/test)
```

- `src/pages`, `src/components`, `src/layout`: screens and building blocks
- `src/styles`: CSS split by feature, imported in cascade order from `App.css`
- `src/ar.json`: Arabic translations
