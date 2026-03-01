# MediMind — Requirements (v1)

## 1. Foundations (FHIR Ingestion & Risk Scoring)
| ID | Requirement | Category | Priority |
|----|-------------|----------|----------|
| FDN-01 | Ingest patient admission events from AWS HealthLake (FHIR R4) via EventBridge. | Infrastructure | P0 |
| FDN-02 | Map FHIR patient data to operational database (PostgreSQL) using UUIDs (No PHI). | Data | P0 |
| FDN-03 | Implement 30-day readmission risk scoring using XGBoost on SageMaker. | ML | P0 |
| FDN-04 | Calculate and store clinical risk levels (Critical, High, Moderate, Normal). | Clinical | P0 |
| FDN-05 | Real-time physician patient queue with risk-based sorting and STAT/urgent prioritization. | UI/UX | P1 |

## 2. Core Reasoning (AgentIQ & SOAP Gen)
| ID | Requirement | Category | Priority |
|----|-------------|----------|----------|
| CORE-01 | Implement NVIDIA AgentIQ multi-agent orchestration (Triage → Diagnosis → Care Coordination). | Agents | P0 |
| CORE-02 | Generate differential diagnosis recommendations using Meditron-70B (NIM). | AI | P0 |
| CORE-03 | Generate automated SOAP notes using Llama 3.1 70B (NIM). | AI | P0 |
| CORE-04 | Ground all recommendations with evidence citations (PubMed RAG corpus). | AI | P1 |
| CORE-05 | Enforce NeMo Guardrails for input/output safety (PHI scrubbing, clinical alignment). | Security | P0 |

## 3. Clinical Coordination (Drug Interactions & Prior-Auth)
| ID | Requirement | Category | Priority |
|----|-------------|----------|----------|
| COORD-01 | Detect drug-drug and drug-condition interactions using PyTorch classifier. | ML | P1 |
| COORD-02 | Generate drafted prior-authorization letters for physician review. | Clinical | P1 |
| COORD-03 | Interactive care package review interface for physicians with AI attribution badges. | UI/UX | P0 |
| COORD-04 | One-click physician approval/edit workflow for generated care plans. | UI/UX | P0 |
| COORD-05 | Write back approved care plans and orders to AWS HealthLake (FHIR R4). | Data | P0 |

## 4. Optimization (RLHF & EHR Integration)
| ID | Requirement | Category | Priority |
|----|-------------|----------|----------|
| OPT-01 | Capture RLHF feedback on every physician edit or rejection of AI output. | ML | P2 |
| OPT-02 | Real-time performance dashboards (Agent latency, model drift, queue throughput). | Monitoring | P2 |
| OPT-03 | Multi-hospital EHR integration using SMART on FHIR (Epic/Cerner). | Infrastructure | P1 |
| OPT-04 | Log full LLM provenance (model, version, temperature, input/output hash). | Compliance | P1 |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| FDN-01 | Phase 1 | Pending |
| FDN-02 | Phase 1 | Pending |
| FDN-03 | Phase 1 | Pending |
| FDN-04 | Phase 1 | Pending |
| FDN-05 | Phase 1 | Pending |
| CORE-01 | Phase 2 | Pending |
| CORE-02 | Phase 2 | Pending |
| CORE-03 | Phase 2 | Pending |
| CORE-04 | Phase 2 | Pending |
| CORE-05 | Phase 2 | Pending |
| COORD-01 | Phase 3 | Pending |
| COORD-02 | Phase 3 | Pending |
| COORD-03 | Phase 3 | Pending |
| COORD-04 | Phase 3 | Pending |
| COORD-05 | Phase 3 | Pending |
| OPT-01 | Phase 4 | Pending |
| OPT-02 | Phase 4 | Pending |
| OPT-03 | Phase 4 | Pending |
| OPT-04 | Phase 4 | Pending |
