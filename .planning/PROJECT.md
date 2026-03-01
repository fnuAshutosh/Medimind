# MediMind — Project Overview

## Core Value
MediMind is an Agentic Clinical Intelligence Platform designed to help hospital physicians generate comprehensive care packages (Differential Diagnosis, SOAP Notes, Prior-Auth Letters) in < 60 seconds from patient admission.

## Primary Stakeholders
- **Hospital Physicians:** Primary users who review and approve AI-generated care plans.
- **Clinical Informatics:** Ensure data integrity and FHIR compliance.
- **Security & Compliance:** Ensure HIPAA compliance and PHI protection.

## Success Criteria (v1)
1. **Clinical Speed:** Care package generation in < 60 seconds for 95% of encounters.
2. **Clinical Accuracy:** 90%+ physician approval rate for AI-generated SOAP notes.
3. **Safety First:** 100% of AI outputs pass NeMo Guardrails and include physician review.
4. **Interoperability:** Seamless FHIR R4 ingestion and write-back to AWS HealthLake.

## Tech Stack
- **Frontend:** React 18, TypeScript, Tailwind, shadcn/ui.
- **Backend:** Node.js 20 (Lambda), Python 3.12 (Lambda/EKS).
- **AI/ML:** NVIDIA NIM (Meditron-70B, Llama 3.1 70B), AgentIQ, SageMaker (XGBoost, PyTorch).
- **Data:** Amazon RDS PostgreSQL 16, AWS HealthLake (FHIR R4), OpenSearch (Vector).
- **Infra:** AWS (EventBridge, SQS, SNS, S3, Cognito).

## Constraints & Project Rules
- **PHI-1: No PHI in Logs:** Patient names, DOBs, MRNs must never be logged. Use internal UUIDs only.
- **PHI-2: HealthLake Source of Truth:** No demographics in PostgreSQL. All PHI reads go through HealthLake.
- **PHI-3: De-identification:** LLM context must be de-identified before NIM invocation.
- **Clinical Rule 1:** Physicians approve. AI suggests. Never the other way around.
- **Clinical Rule 2:** No feature ships without tests.
- **Observability:** If it's not logged and traced, it didn't happen. Use AWS X-Ray and Lambda Powertools.
- **Testing:** 80% minimum coverage for Lambda handlers; 90% for agent tools.
- **Security:** NeMo Guardrails mandatory for all NIM prompts.
- **Scalability:** Multi-AZ for all stateful services; RDS Proxy for Lambda.

## Repository Structure
```
.
├── .planning/           # Project management & roadmap
├── apps/
│   ├── web/             # React frontend
│   └── agents/          # NVIDIA AgentIQ orchestration (Python)
├── services/
│   ├── api/             # Lambda REST API (Node.js)
│   ├── fhir-bridge/     # HealthLake event processor
│   └── ml-pipeline/     # SageMaker definitions
├── packages/            # Shared libraries (types, audit-logger)
├── infrastructure/      # Terraform & CDK IaC
├── migrations/          # Flyway SQL migrations
└── docs/                # Architectural & rule documentation
```
