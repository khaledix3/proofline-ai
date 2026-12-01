# ProofLine

**Evidence-driven data reliability platform.** ProofLine detects incidents in data pipelines, traces their lineage, estimates business impact, and simulates safe recovery. Every finding is backed by evidence.

**🔗 Live demo: [proofline-ai-phi.vercel.app](https://proofline-ai-phi.vercel.app)** (runs on synthetic sample data)

> Built with Python, FastAPI, PostgreSQL, SQLAlchemy/Alembic, React and TypeScript.

### In 30 seconds

Companies move order data from system to system. Along the way, orders can get **lost**, **counted twice**, **arrive late**, or the file **changes shape**, and usually nobody notices until a report is wrong. ProofLine re-checks every step independently, shows exactly which record broke and where, explains it in plain words, and lets you test a fix on a copy without touching the real data. **Try it: open the demo and press “Try with an example”.**

### What I built (for engineers)

- **4 detectors** (duplicates, missing records, schema drift, late arrival) that recompute expected state from raw input and compare it with what each stage persisted, so a disagreement is evidence, not a guess.
- **Record-level lineage** across raw → validated → clean/rejected → reporting, with every finding linked to source rows.
- **Data contracts** (versioned schemas) and **database-level invariants** (e.g. `source = accepted + rejected` enforced by a check constraint).
- **Safe replay**: fixes run on in-memory copies, verified before/after, with tamper-evident (SHA-256) audit records.
- **Reliability Lab**: injects known faults and scores the detectors with precision / recall / F1.
- **Public upload** with per-visitor privacy (24 h) and rate limits; **444 backend tests**, frontend unit tests and Playwright end-to-end tests in CI.

![ProofLine home: plain-language intro, try-your-own-data, and problems explained in simple words](docs/screenshots/home-dark.jpg)

| Try it with your own CSV | Mobile (light mode) |
|---|---|
| ![Upload a CSV and see every rejected line with a plain reason](docs/screenshots/try-your-data.jpg) | ![Mobile layout](docs/screenshots/mobile-light.jpg) |

<details><summary>Technical views (lineage, data health, reliability lab)</summary>

![Investigation workspace](docs/screenshots/investigation.jpg)

| Data Health | Run history | Reliability Lab |
|---|---|---|
| ![Data Health](docs/screenshots/data-health.jpg) | ![Run history](docs/screenshots/run-history.jpg) | ![Reliability Lab](docs/screenshots/reliability-lab.jpg) |

</details>

---

## Why

When a pipeline breaks silently (duplicates, missing records, schema changes, late data), teams find out from wrong dashboards, not from the pipeline itself. ProofLine finds these problems, shows *where* they came from and *what they cost*, and never changes the original data on its own.

## Features

- **Incident detection**: duplicate records, missing downstream identities, schema drift, late-arriving data
- **Data lineage**: confirmed vs. missing/unknown links, each with evidence references
- **Business impact**: checks quantity, price, mapping and currency before computing any value
- **Reliability Lab**: injects reproducible faults and measures **precision / recall / F1** against ground truth
- **Safe Replay**: simulates recovery while keeping the original data unchanged
- **Plain-language mode**: every problem explained as "what happened / why it matters / think of it like", technical evidence one click away
- **Try your own data**: upload a CSV (or one-click example) and see every rejected line with a plain reason. Uploads are private to your browser for 24 h and rate-limited
- **AI assistant (optional)**: Gemini or OpenAI picks and orders evidence from a closed catalog; every sentence must cite a real record, otherwise ProofLine falls back to a deterministic report
- **Unusual-change alerts**: robust z-score (median/MAD) flags files with far fewer orders or far more rejections than usual
- **Dark and light themes**, auto-refreshing data, mobile layout
- **Bilingual dashboard**: Arabic (RTL) and English

## Evaluation

Tested on 1,000 lines of the [UCI Online Retail dataset](https://doi.org/10.24432/C5BW33): **743 accepted, 257 rejected** under the data contract.
Controlled incidents (schema drift, late arrival, missing records) were injected into separate copies and measured in the Reliability Lab. These numbers come from test fixtures and do not claim production accuracy.

## Architecture

```
CSV / dataset ──► Ingestion & validation ──► PostgreSQL (raw / clean / rejected)
                                                  │
              ┌───────────────┬──────────────┬────┴─────────┐
              ▼               ▼              ▼              ▼
          Detectors        Lineage     Business impact   Reliability Lab
              └───────────────┴──────┬───────┴──────────────┘
                                     ▼
                         FastAPI ──► React dashboard
```

## Run with Docker (one command)

```bash
docker compose up --build
```

Open http://localhost:8000. Demo data loads on first visit.
Optional AI assistant: `AI_PROVIDER=gemini GEMINI_API_KEY=... docker compose up --build` (free key at https://aistudio.google.com/apikey).

## Speed

Measured in CI on a standard GitHub runner with PostgreSQL 16 (`benchmarks/pipeline_speed.py`, full pipeline: ingest, validate, store, report and all detectors):

| Orders | Time | Orders / second |
|---:|---:|---:|
| 10,000 | 2.4 s | ~4,100 |
| 100,000 | 29 s | ~3,400 |

Profiling-driven: removing a quadratic lookup in duplicate evidence and switching to batched inserts made 100k orders **3.2x faster** (93 s → 29 s). Every row is still stored at every stage for record-level evidence; moving validation to a columnar engine (DuckDB/Polars) is the next step for million-row files.

## Run locally

**Requirements:** Python 3.13, Node.js 24, PostgreSQL

```bash
# Backend
python -m venv .venv
.venv/bin/pip install -r backend/requirements-lock.txt   # Windows: .venv\Scripts\pip
cp .env.example .env            # set DATABASE_URL
alembic upgrade head
uvicorn app.main:app --app-dir backend --port 8002

# Frontend (second terminal)
cd frontend && npm ci && npm run dev
```

Open http://localhost:5174. API docs are at http://localhost:8002/docs.
To load sample data: `POST /pipeline-runs/test`.

```bash
pytest   # run tests (needs TEST_DATABASE_URL in .env.test)
cd frontend && npm test                     # unit tests
npx playwright test                         # end-to-end (needs: npm i --no-save @playwright/test)
```

## Roadmap

- [x] LLM-assisted investigation (Gemini / OpenAI, evidence-constrained, deterministic fallback)
- [x] Batched inserts (3.2x faster)
- [ ] Columnar validation for million-row files
- [ ] Authentication and a public read-only demo
- [ ] More incident types

## Docs

- [Technical reference](docs/technical-reference.md): setup details, data contracts, count definitions, schema, API
- [UCI dataset guide](docs/uci-retail.md)
- [Data health, impact & evaluation metrics](docs/phase8-data-health.md)

## Dataset attribution

Chen, D. (2015). *Online Retail*. UCI Machine Learning Repository. DOI: 10.24432/C5BW33. CC BY 4.0.
Raw dataset files are not included in this repository. Only synthetic fixtures are included.

---

**Author:** [Khaled Rafid](https://linkedin.com/in/khaled-rafid) · AI & Data Science, Applied Science Private University
