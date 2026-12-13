# 🛡️ VECTRIX OS

### Autonomous RevOps & Self-Healing MCP Governance Engine

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Natively.ai-06B6D4?style=for-the-badge)](https://6yg3uaq2lro4mcfd0r0idaxja.nativelyai.app/)
[![Hackathon](https://img.shields.io/badge/Hackathon-Agent%20Stack%2048-8B5CF6?style=for-the-badge)](https://lablab.build)
[![Architecture](https://img.shields.io/badge/Pipeline-INGEST%20%E2%86%92%20REASON%20%E2%86%92%20CONNECT%20%E2%86%92%20ACT-10B981?style=for-the-badge)](#architecture--execution-pipeline)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](LICENSE)

> **Autonomous RevOps & Self-Healing MCP Governance Engine powered by Gemini, Wellknown MCP, Sandcovery sandboxes, Human-in-the-Loop gates, and SHA-256 proofs.**[span_4](start_span)[span_4](end_span)

* **Live Deployed Application:** [https://6yg3uaq2lro4mcfd0r0idaxja.nativelyai.app/](https://6yg3uaq2lro4mcfd0r0idaxja.nativelyai.app/)
* **Repository:** `brysyl/Vectrix-OS-RevOps`[span_5](start_span)[span_5](end_span)[span_6](start_span)[span_6](end_span)

---

## 🎯 Problem & Motivation

Revenue Operations (RevOps) pipelines rely on continuous webhook and API synchronization across billing providers (such as Stripe), CRMs (such as HubSpot), internal ledgers, and alert channels. When an upstream payload drifts silently—such as a numeric amount arriving as a decimal string, a currency code arriving in lowercase, a metadata key changing names, or a required boolean flag being omitted—downstream automations fail or corrupt ledger state.

**Vectrix OS** solves this by combining **autonomous schema/payload diagnosis**, **MCP & registry connector awareness**, **isolated sandbox verification**, **Human-in-the-Loop (HITL) approval gates**, and **client-verifiable SHA-256 cryptographic proofs** inside a single executive control center[span_7](start_span)[span_7](end_span)[span_8](start_span)[span_8](end_span)[span_9](start_span)[span_9](end_span)[span_10](start_span)[span_10](end_span).

---

## ⚡ Core Capabilities

* **4-Stage Autonomous Pipeline (`01 INGEST` → `02 REASON` → `03 CONNECT` → `04 ACT`):** Tracks each run from initial webhook/event ingestion through anomaly diagnosis, connector/capability resolution, and isolated sandbox verification[span_11](start_span)[span_11](end_span)[span_12](start_span)[span_12](end_span).
* **Gemini-Powered Drift Diagnosis & Patch Synthesis:** Inspects incoming payloads, identifies field/type/schema drifts, assigns confidence/risk telemetry, and proposes structured patch operations (`REPLACE`, `ADD`, `REMOVE`, `RENAME`) when `GEMINI_API_KEY` is configured in Supabase Edge Function secrets (with deterministic simulation fallback when unconfigured)[span_13](start_span)[span_13](end_span)[span_14](start_span)[span_14](end_span)[span_15](start_span)[span_15](end_span).
* **Sandcovery Isolated Sandbox Execution:** Executes payload validation and patch checks in an isolated sandbox environment (`sandcovery-execute` / `SANDCOVERY_API_KEY`) and captures exit codes, execution duration, and stdout/stderr logs[span_16](start_span)[span_16](end_span)[span_17](start_span)[span_17](end_span)[span_18](start_span)[span_18](end_span).
* **Wellknown MCP Registry & Connector Hub:** Displays connector health and execution modes (`Gemini reasoning`, `Sandcovery sandbox`, `Wellknown registry`, `MCP gateway`, and `Ingest webhook`) alongside MCP discovery and governance tooling[span_19](start_span)[span_19](end_span)[span_20](start_span)[span_20](end_span).
* **Human-in-the-Loop (HITL) Approval Gate & Diff Inspector:** Provides `Received`, `Proposed`, and `Diff` JSON views plus approval/rejection controls so operators retain explicit oversight over payload mutations before sealing[span_21](start_span)[span_21](end_span)[span_22](start_span)[span_22](end_span)[span_23](start_span)[span_23](end_span).
* **SHA-256 Cryptographic Proof Ledger:** Generates canonical JSON proof receipts hashed with `SHA-256` and independently re-derived in the browser (`crypto.subtle.digest`) with one-click copy and `.json` certificate export[span_24](start_span)[span_24](end_span).
* **One-Click Scenario Triggers & Custom Payloads:** Includes `Clean charge`, `Mutated charge`, `Wellknown Tool Discovery`, and `Custom JSON Payload` triggers plus an external webhook `ingest` endpoint[span_25](start_span)[span_25](end_span)[span_26](start_span)[span_26](end_span)[span_27](start_span)[span_27](end_span).

---

## 🏗️ Architecture & Execution Pipeline

```text
  ┌──────────────────────────┐
  │   Incoming Webhook /     │
  │   Scenario Trigger       │
  │ (Clean / Mutated / JSON) │
  └────────────┬─────────────┘
               │
               ▼
  ┌──────────────────────────┐
  │       01 · INGEST        │
  │  Payload & Envelope      │
  │  Capture + Schema Target │
  └────────────┬─────────────┘
               │
               ▼
  ┌──────────────────────────┐
  │       02 · REASON        │
  │  Gemini Drift Diagnosis  │
  │  & Patch Proposal        │
  └────────────┬─────────────┘
               │
               ▼
  ┌──────────────────────────┐
  │      03 · CONNECT        │
  │  Wellknown Registry,     │
  │  MCP Gateway & Routing   │
  └────────────┬─────────────┘
               │
               ▼
  ┌──────────────────────────┐
  │        04 · ACT          │
  │  Sandcovery Sandbox      │
  │  Verification & Logs     │
  └────────────┬─────────────┘
               │
               ▼
  ┌─────────────────────────────────────────────────────────┐
  │        HUMAN-IN-THE-LOOP GATE  ──▶  SHA-256 PROOF LEDGER│
  │  Approve / Reject + Diff  ──▶  Canonical JSON + Digest  │
  └─────────────────────────────────────────────────────────┘



```



-----


## 📁 Project Structure
Vectrix-OS-RevOps/
├── index.html          # Application entry HTML
├── package.json        # Project dependencies & npm scripts
├── tsconfig.json       # TypeScript compiler configuration
├── vite.config.ts      # Vite build & dev server configuration
├── vite-env.d.ts       # Vite client environment type declarations
├── public/             # Static public assets
├── src/                # Frontend UI, pipeline views, diff inspector & proof ledger
├── .gitignore          # Git ignore rules
└── LICENSE             # MIT License



----- 

## 🚀 Local Development & Deployment
Prerequisites
 * Node.js (v18+ or v20+ recommended) and npm
 * Optional API keys configured server-side in Supabase Secret Manager (read via Deno.env.get(...) inside Edge Functions so secret keys are never exposed in client bundles):
   * GEMINI_API_KEY
   * SANDCOVERY_API_KEY
   * WELLKNOWN_API_KEY (when enabling live Wellknown registry integration)
Run Locally
git clone [https://github.com/brysyl/Vectrix-OS-RevOps.git](https://github.com/brysyl/Vectrix-OS-RevOps.git)
cd Vectrix-OS-RevOps
npm install
npm run dev

Build for Production
npm run build
npm run preview

Live Cloud Deployment
The live build is hosted on Natively.ai at:
 * https://6yg3uaq2lro4mcfd0r0idaxja.nativelyai.app/


## 🧪 Quick Judge Walkthrough
 * Open https://6yg3uaq2lro4mcfd0r0idaxja.nativelyai.app/.
 * Inspect the top KPI strip (Runs, Auto-Repaired, Verified Proofs, Avg Sandbox Time, HITL Approval Rate) and the Registry & Connectors panel.
 * Trigger Mutated charge (or supply a custom JSON payload) to step through INGEST, REASON, CONNECT, and ACT.
 * Inspect the Received / Proposed / Diff tabs and execution log, complete the Human Approval Gate decision, and verify the SHA-256 proof hash (PROOF VERIFIED).


-----

## 📄 License
This project is licensed under the MIT License — see the LICENSE file for details.

