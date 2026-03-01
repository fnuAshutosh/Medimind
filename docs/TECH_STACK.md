# MediMind — Technology Stack
**Version:** 1.0  
**Last Updated:** 2026-02-28  
**Owner:** Platform Engineering

---

## Table of Contents

1. [Stack Overview](#1-stack-overview)
2. [Frontend](#2-frontend)
3. [Backend Services](#3-backend-services)
4. [AI & Machine Learning](#4-ai--machine-learning)
5. [Data Infrastructure](#5-data-infrastructure)
6. [AWS Core Services](#6-aws-core-services)
7. [Security & Compliance](#7-security--compliance)
8. [DevOps & CI/CD](#8-devops--cicd)
9. [Observability](#9-observability)
10. [Developer Tooling](#10-developer-tooling)
11. [External Integrations](#11-external-integrations)
12. [Version Matrix](#12-version-matrix)
13. [Decision Log (ADRs)](#13-decision-log-adrs)

---

## 1. Stack Overview

```
╔═══════════════════════════════════════════════════════════════════╗
║                    MEDIMIND TECH STACK                            ║
╠═══════════════════════════════════════════════════════════════════╣
║                                                                   ║
║  PRESENTATION      React 18 + TypeScript + Tailwind + Amplify    ║
║  ─────────────────────────────────────────────────────────────── ║
║  API GATEWAY       AWS API Gateway (REST + WebSocket)            ║
║  ─────────────────────────────────────────────────────────────── ║
║  BACKEND           Node.js 20 (Lambda) + Python 3.12 (Lambda)   ║
║  ─────────────────────────────────────────────────────────────── ║
║  AGENT LAYER       NVIDIA AgentIQ + NeMo on EKS GPU             ║
║  LLM INFERENCE     NVIDIA NIM (Llama 3.1 70B + Meditron-70B)    ║
║  ML MODELS         AWS SageMaker (XGBoost + BioBERT + PyTorch)  ║
║  ─────────────────────────────────────────────────────────────── ║
║  PRIMARY DB        Amazon RDS PostgreSQL 16 (Multi-AZ)          ║
║  CLINICAL DATA     AWS HealthLake (FHIR R4)                      ║
║  VECTOR STORE      Amazon OpenSearch 2.11 (k-NN + NVIDIA cuVS)  ║
║  CACHE/SESSION     Amazon ElastiCache Redis 7.2                  ║
║  OBJECT STORAGE    Amazon S3                                      ║
║  ─────────────────────────────────────────────────────────────── ║
║  EVENTS            Amazon EventBridge + SQS + SNS               ║
║  AUTH              AWS Cognito + IAM + KMS                       ║
║  INFRA AS CODE     Terraform 1.7 + AWS CDK v2                   ║
║  OBSERVABILITY     CloudWatch + X-Ray + Grafana                  ║
╚═══════════════════════════════════════════════════════════════════╝
```

---

## 2. Frontend

### Core Framework

| Technology | Version | Purpose | Notes |
|---|---|---|---|
| **React** | 18.3 | UI framework | Concurrent mode, Suspense |
| **TypeScript** | 5.4 | Type safety | strict mode enforced |
| **Vite** | 5.x | Build tool | Replaces CRA — faster HMR |
| **AWS Amplify Gen 2** | Latest | Hosting, CI/CD, Auth UI | HIPAA-eligible hosting |

### UI & Styling

| Technology | Version | Purpose |
|---|---|---|
| **Tailwind CSS** | 3.4 | Utility-first styling |
| **shadcn/ui** | Latest | Component primitives (Radix UI based) |
| **Framer Motion** | 11 | Animations and transitions |
| **Lucide React** | 0.368 | Icon library |
| **Recharts** | 2.12 | Clinical data visualizations |
| **React Flow** | 11 | Agent trace diagram rendering |

### State & Data

| Technology | Version | Purpose |
|---|---|---|
| **TanStack Query (React Query)** | 5 | Server state, caching, background refresh |
| **Zustand** | 4 | Lightweight client state |
| **React Hook Form** | 7 | Form state, validation |
| **Zod** | 3 | Schema validation (shared with backend) |
| **AWS SDK v3 (JS)** | Latest | Direct S3/Cognito calls from browser |

### Real-time & Communication

| Technology | Purpose |
|---|---|
| **Native WebSocket API** | Live agent session updates, queue changes |
| **Amazon Amplify DataStore** | Offline support (future phase) |

### Testing (Frontend)

| Technology | Purpose |
|---|---|
| **Vitest** | Unit tests (Vite-native) |
| **Testing Library** | Component tests |
| **Playwright** | End-to-end browser tests |
| **MSW (Mock Service Worker)** | API mocking in tests |
| **Storybook** | Component documentation and visual testing |

---

## 3. Backend Services

### Runtime Environments

| Environment | Version | Used For |
|---|---|---|
| **Node.js** | 20 LTS | API handlers, event processors, WebSocket server |
| **Python** | 3.12 | ML preprocessing, Glue ETL, SageMaker containers |

### API Layer

| Technology | Version | Purpose |
|---|---|---|
| **AWS API Gateway** | v2 (HTTP API) | REST endpoints, JWT auth via Cognito authorizer |
| **AWS API Gateway** | v2 (WebSocket) | Real-time bidirectional communication |
| **AWS Lambda** | — | Serverless compute for all handlers |
| **AWS Lambda Powertools** | 2.x (Python + TS) | Logging, tracing, metrics in Lambda |

### Service Framework (Lambda)

| Technology | Version | Purpose |
|---|---|---|
| **Middy** | 5 (Node.js) | Lambda middleware (auth, validation, error handling) |
| **Zod** | 3 | Request/response validation |
| **Prisma** | 5 | PostgreSQL ORM (in Lambda — connection pooling via RDS Proxy) |
| **AWS RDS Proxy** | — | Connection pooling for Lambda→PostgreSQL |
| **ioredis** | 5 | Redis client |
| **@aws-sdk/client-*` | v3 | All AWS service calls |

### Agent Services (EKS)

| Technology | Version | Purpose |
|---|---|---|
| **NVIDIA AgentIQ** | Latest | Agent orchestration framework |
| **NVIDIA NeMo Guardrails** | 0.9 | Input/output safety filters |
| **FastAPI** | 0.110 (Python) | Agent service HTTP interface |
| **Pydantic** | 2 | Data validation for agent payloads |
| **httpx** | 0.27 | Async HTTP client for tool calls |
| **redis-py** | 5 | Redis client for session memory |

### Testing (Backend)

| Technology | Purpose |
|---|---|
| **Jest** | Unit tests for Node.js Lambda handlers |
| **pytest** | Unit tests for Python services |
| **pytest-asyncio** | Async test support |
| **LocalStack** | Local AWS services for integration testing |
| **testcontainers** | PostgreSQL + Redis containers in CI |
| **Locust** | Load testing agent pipeline |

---

## 4. AI & Machine Learning

### NVIDIA Stack

| Component | Version | Purpose | Deployment |
|---|---|---|---|
| **NVIDIA NIM** | Latest | Optimized LLM inference microservice | EKS GPU pods (p4d.24xlarge) |
| **Llama 3.1 70B Instruct** | Meta via NIM | SOAP notes, prior auth, general clinical text | NIM microservice |
| **Meditron-70B** | EPFL via NIM | Medical reasoning, differential diagnosis | NIM microservice |
| **NV-EmbedQA-E5-v5** | NVIDIA via NIM | Medical text embeddings for RAG (4096-dim) | NIM microservice |
| **NVIDIA AgentIQ** | Latest | Multi-agent orchestration, tool-use framework | EKS pods |
| **NVIDIA NeMo Guardrails** | 0.9 | LLM safety: PII scrub, hallucination detection | Sidecar container |
| **NVIDIA cuVS** | 24.x | GPU-accelerated vector similarity search | OpenSearch plugin |
| **NVIDIA Triton** | 24.x | Model serving (fallback for custom models) | EKS GPU pods |
| **TensorRT-LLM** | Latest | LLM quantization + optimization | Build-time NIM optimization |

### AWS SageMaker

| Component | Framework | Instance | Purpose |
|---|---|---|---|
| **SageMaker Pipelines** | Python SDK v2 | — | MLOps pipeline orchestration |
| **SageMaker Feature Store** | Online + Offline | — | Shared patient feature vectors |
| **SageMaker Model Registry** | — | — | Model versioning, approval gates, lineage |
| **SageMaker Clarify** | — | — | Model explainability (SHAP), bias detection |
| **SageMaker Model Monitor** | — | — | Data drift, quality monitoring |
| **Risk Model** | XGBoost 1.7 | ml.m5.xlarge | 30-day readmission risk scoring |
| **Radiology NLP** | HuggingFace / BioBERT | ml.g4dn.xlarge | Radiology report finding extraction |
| **Drug Interaction** | PyTorch 2.1 | ml.m5.large | Multi-label drug interaction classifier |

### ML Libraries

| Library | Version | Purpose |
|---|---|---|
| **scikit-learn** | 1.4 | Feature preprocessing, metrics, model selection |
| **XGBoost** | 2.0 | Gradient boosting risk model |
| **PyTorch** | 2.2 | Drug interaction deep learning model |
| **Transformers** (HuggingFace) | 4.39 | BioBERT fine-tuning and inference |
| **Datasets** (HuggingFace) | 2.18 | Medical dataset loading (MIMIC-III) |
| **SHAP** | 0.45 | Model explainability for risk factors |
| **pandas** | 2.2 | Data preprocessing |
| **numpy** | 1.26 | Numerical operations |
| **boto3** | Latest | SageMaker SDK interactions |

### AWS Bedrock

| Component | Purpose |
|---|---|
| **Amazon Bedrock** | Secondary LLM endpoint (Claude Sonnet fallback if NIM unavailable) |
| **Bedrock Knowledge Bases** | Managed RAG alternative (future phase) |

---

## 5. Data Infrastructure

### Databases

| System | Version | Purpose | Instance |
|---|---|---|---|
| **Amazon RDS PostgreSQL** | 16 (Multi-AZ) | Operational database | r6g.xlarge |
| **AWS HealthLake** | FHIR R4 | Clinical records (PHI boundary) | Managed |
| **Amazon ElastiCache Redis** | 7.2 Cluster | Session memory, API cache, queues | cache.r7g.large |
| **Amazon OpenSearch** | 2.11 | Vector store + full-text search | r6g.2xlarge.search (3 nodes) |

### Data Pipeline

| Technology | Version | Purpose |
|---|---|---|
| **AWS Glue** | 4.0 (Spark 3.3) | ETL: HealthLake → Feature Store, S3 → Parquet |
| **Amazon Athena** | 3 (Trino) | Ad-hoc analytics over S3 data lake |
| **AWS Step Functions** | Standard | ML retraining pipeline orchestration |
| **Amazon Kinesis** | Data Firehose | Real-time log streaming to S3 |
| **Apache Parquet** | — | Columnar storage format in data lake |
| **Apache Avro** | — | Event schema serialization |

### Storage

| Service | Tier | Purpose |
|---|---|---|
| **Amazon S3 Standard** | — | Active documents, model artifacts, uploads |
| **Amazon S3 Intelligent Tiering** | — | Data lake (auto-tiers based on access) |
| **Amazon S3 Glacier Instant** | — | Compliance archive (7-year retention) |

---

## 6. AWS Core Services

### Compute & Networking

| Service | Configuration | Purpose |
|---|---|---|
| **Amazon EKS** | 1.29 (managed node groups) | NVIDIA NIM + Agent containers |
| **AWS Lambda** | Node.js 20 / Python 3.12 | Event handlers, API logic, ETL |
| **Amazon EC2** | p4d.24xlarge (GPU) | EKS GPU node group for NIM |
| **Amazon EC2** | r6g.xlarge (ARM) | EKS standard node group |
| **VPC** | 10.0.0.0/16 | Network isolation |
| **Application Load Balancer** | — | EKS ingress, API Gateway origin |
| **Amazon CloudFront** | — | CDN, DDoS protection, HTTPS |
| **AWS WAF** | Managed Rules v2 | OWASP top 10, rate limiting |
| **Amazon Route 53** | Latency routing | DNS, health-check failover |
| **AWS PrivateLink** | — | PHI services never on public internet |
| **NAT Gateway** | — | Outbound internet for private subnets |

### Messaging & Events

| Service | Configuration | Purpose |
|---|---|---|
| **Amazon EventBridge** | Custom bus: `medimind-prod` | Event routing, FHIR subscription bridge |
| **Amazon SQS** | Standard + FIFO queues | Agent invocation queue, DLQ handling |
| **Amazon SNS** | Standard topics | Physician notifications, alert fanout |
| **Amazon SQS** | FIFO: `agent-priority.fifo` | STAT/urgent encounter priority ordering |

### Auth & Identity

| Service | Purpose |
|---|---|
| **AWS Cognito User Pools** | Auth, RBAC, SAML federation with hospital IdP |
| **AWS IAM** | Service-to-service permissions (least privilege) |
| **AWS IAM Roles Anywhere** | On-prem EHR system auth |
| **AWS Secrets Manager** | All credentials, API keys, DB passwords |
| **AWS KMS** | CMKs for all encryption (HealthLake, S3, RDS) |

---

## 7. Security & Compliance

| Tool/Service | Purpose | Standard |
|---|---|---|
| **AWS Security Hub** | Aggregated security findings | CIS, HIPAA, NIST |
| **Amazon GuardDuty** | Threat detection (ML-based) | Continuous |
| **Amazon Inspector** | Vulnerability scanning (Lambda + containers) | Continuous |
| **AWS Config** | Compliance rules, drift detection | HIPAA, SOC 2 |
| **AWS CloudTrail** | Full API audit trail (immutable) | HIPAA §164.312 |
| **AWS Macie** | PHI/PII detection in S3 | HIPAA §164.310 |
| **NVIDIA NeMo Guardrails** | LLM-layer PHI scrubbing | HIPAA §164.514 |
| **AWS Encryption SDK** | Application-layer encryption | HIPAA §164.312(a) |
| **AWS Certificate Manager** | TLS certificates | TLS 1.3 enforced |
| **Snyk** | Dependency vulnerability scanning | CI/CD gate |
| **Trivy** | Container image scanning | CI/CD gate |
| **OWASP ZAP** | API security testing | Pre-release |
| **Checkov** | Terraform IaC security scanning | CI/CD gate |

---

## 8. DevOps & CI/CD

### Infrastructure as Code

| Tool | Version | Purpose |
|---|---|---|
| **Terraform** | 1.7 | All AWS infrastructure (primary IaC) |
| **AWS CDK** | v2 (TypeScript) | Complex patterns: EKS, SageMaker pipelines |
| **Helm** | 3.14 | Kubernetes package management (NIM, agents) |
| **Terragrunt** | 0.55 | Terraform DRY pattern for multi-env |

### CI/CD Pipeline

| Tool | Purpose |
|---|---|
| **GitHub Actions** | All CI/CD pipelines |
| **AWS CodeBuild** | SageMaker pipeline builds (ML-specific) |
| **AWS ECR** | Container image registry |
| **ArgoCD** | GitOps continuous deployment for EKS |
| **Flyway** | Database migration management |

### Pipeline Stages

```
Pull Request:
  lint → typecheck → unit tests → security scan (Snyk + Trivy + Checkov)
  → integration tests (LocalStack) → PR status check

Merge to main (staging deploy):
  build → push ECR → Flyway migrate (staging) → deploy EKS (staging)
  → deploy Lambda (staging) → smoke tests → Playwright E2E

Release tag (prod deploy):
  prod Flyway migrate → deploy EKS (canary 10%) → health checks
  → promote 100% → deploy Lambda → smoke tests → notify

ML Model Pipeline (scheduled monthly):
  data validation → preprocessing → training → evaluation
  → model registry → A/B endpoint → promote if metrics pass
```

### Container Strategy

```dockerfile
# Base images used
node:20-alpine          → Lambda Node.js functions
python:3.12-slim        → Lambda Python functions
nvcr.io/nvidia/nim/*    → NVIDIA NIM inference servers
nvidia/cuda:12.3        → Custom ML containers
```

---

## 9. Observability

### Metrics & Logging

| Tool | Purpose |
|---|---|
| **Amazon CloudWatch** | Metrics, logs, alarms, dashboards |
| **AWS X-Ray** | Distributed tracing across Lambda + EKS |
| **Amazon CloudWatch Logs Insights** | Log analytics |
| **Grafana** | Custom dashboards (agent performance, ML metrics) |
| **Grafana Loki** | Log aggregation from EKS pods |
| **Prometheus** | EKS pod metrics (scraped by CloudWatch agent) |

### Key Dashboards

```
1. Clinical Operations   — Active sessions, queue depth, resolution time
2. Agent Performance     — Per-agent latency, tool call counts, error rates
3. ML Model Health       — AUC, drift, endpoint latency per model
4. Infrastructure        — Lambda cold starts, RDS connections, cache hit rate
5. Security              — Auth failures, PHI access patterns, GuardDuty findings
6. RLHF Feedback         — Approval rates, edit rates, top rejection reasons
```

### Alerting

| Alert | Threshold | Channel |
|---|---|---|
| Session error rate | > 5% in 5 min | PagerDuty (P1) |
| NIM endpoint latency p99 | > 30s | PagerDuty (P2) |
| SageMaker endpoint error | > 1% | Slack #ml-alerts |
| RDS CPU | > 80% for 5 min | CloudWatch alarm |
| Auth failures | > 10/min per user | Security alert |
| PHI access anomaly | Macie finding | Security team |

---

## 10. Developer Tooling

### Local Development

| Tool | Version | Purpose |
|---|---|---|
| **Docker Desktop** | Latest | Local containers |
| **docker-compose** | 2.x | Local service orchestration |
| **LocalStack** | 3.x | Local AWS services (SQS, SNS, S3, Lambda) |
| **pgAdmin 4** | Latest | PostgreSQL GUI |
| **Redis Insight** | Latest | Redis GUI |
| **Postman / Bruno** | Latest | API testing |

### Code Quality

| Tool | Purpose |
|---|---|
| **ESLint** | TypeScript/JavaScript linting |
| **Prettier** | Code formatting (auto on save) |
| **Ruff** | Python linting + formatting (replaces flake8/black) |
| **mypy** | Python type checking |
| **Husky** | Git hooks (pre-commit: lint + test) |
| **commitlint** | Conventional commit message enforcement |
| **lint-staged** | Run linters only on staged files |

### IDE Setup (Recommended: VS Code)

```json
// .vscode/extensions.json
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "ms-python.python",
    "ms-python.vscode-pylance",
    "charliermarsh.ruff",
    "hashicorp.terraform",
    "ms-kubernetes-tools.vscode-kubernetes-tools",
    "amazonwebservices.aws-toolkit-vscode",
    "bradlc.vscode-tailwindcss",
    "prisma.prisma",
    "streetsidesoftware.code-spell-checker"
  ]
}
```

---

## 11. External Integrations

### Clinical Standards & Terminology

| Standard | Usage | Source |
|---|---|---|
| **FHIR R4** | All clinical data exchange | hl7.org |
| **HL7 v2.x** | Legacy EHR integration (converted → FHIR) | hl7.org |
| **ICD-10-CM** | Diagnosis coding | CDC |
| **SNOMED CT** | Clinical terminology | IHTSDO |
| **LOINC** | Lab and clinical observation codes | Regenstrief |
| **RxNorm** | Drug coding | NLM |
| **CPT** | Procedure codes | AMA |
| **NDC** | Drug product codes | FDA |

### External Data Sources

| Source | Data | Frequency | Method |
|---|---|---|---|
| **PubMed API** | Medical literature (RAG corpus) | Weekly delta | Lambda batch job |
| **FDA Drug DB** | Drug interaction reference | Monthly | S3 + Glue |
| **DrugBank** | Extended drug interaction data | Monthly | Licensed API |
| **CMS Coverage DB** | Insurance coverage rules | Quarterly | S3 ingestion |
| **UMLS** | Unified Medical Language System | Quarterly | Licensed API |

### EHR Integrations

| System | Integration Method | Auth |
|---|---|---|
| **Epic** | SMART on FHIR R4 | OAuth 2.0 |
| **Cerner (Oracle Health)** | FHIR R4 REST API | OAuth 2.0 |
| **Meditech** | FHIR R4 (via middleware) | API key |
| **Allscripts** | HL7 v2 → FHIR converter | Mutual TLS |

---

## 12. Version Matrix

| Component | Current Version | Min Supported | Upgrade Policy |
|---|---|---|---|
| React | 18.3 | 18.0 | Minor: monthly. Major: quarterly |
| TypeScript | 5.4 | 5.0 | Minor: monthly |
| Node.js (Lambda) | 20 LTS | 20 | At AWS EOL + 3 months |
| Python (Lambda) | 3.12 | 3.11 | At AWS EOL + 3 months |
| PostgreSQL | 16 | 15 | Major: annual with migration |
| Redis | 7.2 | 7.0 | Minor: quarterly |
| OpenSearch | 2.11 | 2.9 | Minor: quarterly |
| Terraform | 1.7 | 1.5 | Patch: monthly |
| EKS | 1.29 | 1.28 | Quarterly (before AWS EOL) |
| NVIDIA NIM | Latest | — | Monthly (rolling) |

---

## 13. Decision Log (ADRs)

### ADR-001: PostgreSQL over DynamoDB for operational data

**Decision:** Use Amazon RDS PostgreSQL for the operational database.  
**Reason:** Complex relational queries between encounters, sessions, recommendations, and care plans. PostgreSQL's JSONB support gives flexibility for AI output schemas while maintaining relational integrity. DynamoDB would require complex global secondary index patterns for our access patterns.  
**Trade-off:** Higher ops overhead vs. DynamoDB. Mitigated by Multi-AZ + RDS Proxy for Lambda connections.

### ADR-002: NVIDIA NIM over AWS Bedrock as primary LLM

**Decision:** Use NVIDIA NIM running on EKS GPU nodes as primary LLM inference.  
**Reason:** 3-5x lower latency than API-based LLMs for the 46-second SLA. GPU co-location with agents eliminates network hop. Meditron-70B (medical-specialized) only available via NIM.  
**Trade-off:** Higher infrastructure complexity. AWS Bedrock (Claude Sonnet) kept as hot standby.

### ADR-003: AWS HealthLake as FHIR store (not custom PostgreSQL FHIR)

**Decision:** AWS HealthLake as the FHIR R4 store, not a custom FHIR server.  
**Reason:** HIPAA BAA available. Native FHIR Subscription → EventBridge integration. SMART on FHIR for Epic/Cerner. Managed scaling. $0 operational overhead vs. custom HAPI FHIR server.  
**Trade-off:** Vendor lock-in to AWS. Accepted — AWS is the primary cloud.

### ADR-004: NVIDIA AgentIQ over LangChain for agent orchestration

**Decision:** Use NVIDIA AgentIQ as the multi-agent framework.  
**Reason:** Native NIM integration, GPU-optimized tool calling, built-in session memory patterns. LangChain adds abstraction overhead without benefit when NIM is the exclusive LLM runtime.  
**Trade-off:** Less ecosystem tooling than LangChain. Mitigated by NVIDIA enterprise support.

### ADR-005: Flyway over Liquibase for DB migrations

**Decision:** Flyway for database migrations.  
**Reason:** SQL-first (not XML/YAML), simpler mental model, strong PostgreSQL support, easy CI/CD integration. Team familiarity.  
**Trade-off:** Fewer rollback features than Liquibase. Mitigated by blue-green deployments.

### ADR-006: Serverless Lambda over persistent containers for API

**Decision:** AWS Lambda for all REST API handlers.  
**Reason:** Zero idle cost, auto-scaling, no container management. Cold start < 500ms acceptable for all non-session endpoints. Agents on EKS (need persistent GPU).  
**Trade-off:** Cold starts. Mitigated by provisioned concurrency on critical paths (queue + care package endpoints).
