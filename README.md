# MediMind

MediMind is an **Agentic Clinical Intelligence Platform** built for hospital physicians. It ingests patient admission events from AWS HealthLake (FHIR R4), processes them through a chain of NVIDIA AI agents (Triage → Diagnosis → Care Coordination), and delivers physician-reviewed care packages in under 60 seconds. The system is designed to keep PHI within HIPAA boundaries: AI suggests, physicians approve.

---

## 🚀 Quickstart

This monorepo contains frontend, backend, agent services and infrastructure code. To get a local development environment running:

```bash
# clone repository
git clone git@github.com:medimind/medimind.git
cd medimind

# install dependencies
npm install           # installs all workspaces
pip install -e apps/agents  # python packages for agents

# copy env file and adjust credentials
cp .env.example .env.local
# set AWS_PROFILE, LocalStack endpoints, etc.

# start local services using the provided compose file
# (runs PostgreSQL 16, Redis 7 and LocalStack with common AWS stubs)
docker-compose up -d

# migrate & seed DB
npm run db:migrate
npm run db:seed

# start dev servers
npm run dev:web    # frontend on http://localhost:3000
npm run dev:api    # API via SAM local on http://localhost:4000
npm run dev:agents # agent service on http://localhost:5000
```

Unit tests:

```bash
npm run test            # Node/TS tests (Jest/Vitest)
pytest apps/agents/tests/  # Python agent tests
npm run e2e              # Playwright end-to-end tests
```

---

## 📁 Repository Layout

```
apps/                # React frontend and agent Python packages
services/            # Lambda handlers (Node.js & Python)
packages/            # shared-types, validators, audit-logger
infrastructure/      # Terraform + CDK
migrations/          # Flyway SQL migrations
docs/                # Project documentation & rules
stitch/              # design diagrams (UML flows)
.github/             # Copilot instructions and workflows
```

---

## 🧠 Architecture Overview

![Architecture Diagram](stitch/medimind_uml.html_1.html)

1. **Data Ingestion** – AWS HealthLake emits FHIR R4 Admission events.
2. **API Layer** – Node/Python Lambdas process requests, apply business rules, and store metadata in PostgreSQL. RSA computations via Prisma or direct SQL. JWT via Cognito.
3. **AI/ML Agents** – NVIDIA AgentIQ orchestrates multi-stage reasoning on EKS GPUs. Agents call tools (Python Lambdas) and LLMs (via NVIDIA NIM) to generate risk scores, SOAP notes, and prior‑auth letters.
4. **Data Stores** – Postgres (operational), HealthLake (clinical PHI), Redis (agent sessions), OpenSearch (vectors), S3 (documents), SageMaker Feature Store (ML features).
5. **Eventing** – EventBridge drives asynchronous workflows; WebSocket for real-time UI updates.

Detailed sequence and component diagrams available under `stitch/`.

---

## 🛠 Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind, shadcn/ui
- **API:** Node.js 20 (Middy + Prisma), Python 3.12 (AWS Lambda Powertools)
- **AI/ML:** NVIDIA AgentIQ + NIM (Llama 3.1 70B, Meditron‑70B), SageMaker (XGBoost, BioBERT)
- **Database:** PostgreSQL 16 (RDS, multiple schemas with RLS)
- **Clinical Data:** AWS HealthLake (FHIR R4)
- **Cache/Session:** Redis 7.2 (ElastiCache)
- **Search:** OpenSearch 2.11 with NVIDIA cuVS
- **Infra:** Terraform + AWS CDK, EventBridge, SQS/SNS, Cognito, CloudWatch/X‑Ray
- **Testing:** Jest, Vitest, pytest, Playwright, MSW

---

## 🔒 Security & HIPAA Compliance

- PHI is never logged, stored in env vars, or included in test fixtures.
- All PHI stored only in HealthLake; Postgres holds UUIDs and hashed MRNs.
- LLM context is de‑identified before sending to NVIDIA NIM; NeMo Guardrails enforce PII scrubbing.
- Audit logs capture every PHI access.

See `docs/PROJECT_RULES.md` for full restrictions.

---

## 🧩 Project Conventions

- **Branching:** main, staging, dev, feature/*, fix/*, hotfix/*, chore/*, docs/*
- **Commit messages:** Conventional Commits with scopes (api, ui, agents, db, ml, infra, etc.)
- **GSD workflow:** Use `/plan`, `/discuss`, `@workspace /explain`, `/refactor` in Copilot Chat.
- **Templates:** see `docs/AGENT_RULES.md` for handler/component/tool templates.

---

## 🔗 Integration Points

- **Auth:** Cognito JWT authorizer. Roles encoded in `custom:role` claims.
- **Agents:** State persisted in Redis under `session:{session_id}`.
- **EventBridge:** Subscriptions for FHIR events, agent handoffs, and external webhooks.

---

## 🤝 Contributing

1. Fork the repo and create a feature branch.
2. Run tests locally; ensure linting and Ruff checks pass.
3. Submit a PR against `dev` (or `staging` for urgent fixes).
4. Include description, issue link, and follow the GSD checklist.

Security or PHI changes require a security reviewer.

---

## 📞 Contacts & Support

- On-call engineer: PagerDuty
- ML platform issues: #ml-platform Slack
- Clinical questions: #clinical-review Slack
- Architecture decisions: GitHub Discussions

---

For more detailed design docs, browse the `docs/` folder or open the HTML diagrams in `stitch/`.

Happy coding! 🚀