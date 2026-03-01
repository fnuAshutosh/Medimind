# MediMind — Project Roadmap

## Phases

- [ ] **Phase 1: Foundations** - Establish clinical data foundation and real-time patient queue.
- [ ] **Phase 2: Core Reasoning** - Automate clinical synthesis and reasoning using NVIDIA agents.
- [ ] **Phase 3: Clinical Coordination** - Enable actionable clinical decision support and coordination.
- [ ] **Phase 4: Optimization** - Refine clinical accuracy and scale across hospital systems.

## Phase Details

### Phase 1: Foundations
**Goal**: Establish the clinical data foundation and real-time patient queue.
**Depends on**: Nothing
**Requirements**: FDN-01, FDN-02, FDN-03, FDN-04, FDN-05
**Success Criteria** (what must be TRUE):
  1. User can see a real-time list of all admitted patients from HealthLake.
  2. User can view a calculated risk score (XGBoost) for every new patient in the queue.
  3. Queue is automatically sorted by clinical risk level (Critical, High, etc.).
  4. System logs internal patient UUIDs for all admission events, with zero PHI in PostgreSQL.
**Plans**: TBD

### Phase 2: Core Reasoning
**Goal**: Automate clinical synthesis and reasoning using NVIDIA agents.
**Depends on**: Phase 1
**Requirements**: CORE-01, CORE-02, CORE-03, CORE-04, CORE-05
**Success Criteria** (what must be TRUE):
  1. User can trigger a multi-agent workflow (Triage → Diagnosis → Care Coordination) for a selected patient.
  2. User can view a generated differential diagnosis and a drafted SOAP note for an encounter.
  3. Every AI-generated note includes grounding citations from the PubMed RAG corpus.
  4. All LLM inputs/outputs are scrubbed by NeMo Guardrails to prevent PHI leakage.
**Plans**: TBD

### Phase 3: Clinical Coordination
**Goal**: Enable actionable clinical decision support and coordination.
**Depends on**: Phase 2
**Requirements**: COORD-01, COORD-02, COORD-03, COORD-04, COORD-05
**Success Criteria** (what must be TRUE):
  1. User receives an automated alert if a patient's current medications have drug-drug interactions.
  2. User can view and edit a pre-drafted prior-authorization letter for the patient.
  3. User can approve a care plan with a single click, triggering a write-back to HealthLake (FHIR R4).
  4. Interface displays clear AI attribution badges (model name, version, confidence) for all recommendations.
**Plans**: TBD

### Phase 4: Optimization
**Goal**: Refine clinical accuracy and scale across hospital systems.
**Depends on**: Phase 3
**Requirements**: OPT-01, OPT-02, OPT-03, OPT-04
**Success Criteria** (what must be TRUE):
  1. System captures and stores every physician edit or rejection of AI output in the RLHF database.
  2. User can view a performance dashboard showing per-agent latency and model drift metrics.
  3. Physicians can access the tool via SMART on FHIR directly within an external EHR (Epic/Cerner).
  4. Compliance logs show full provenance (temperature, seed, input hash) for 100% of LLM invocations.
**Plans**: TBD

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundations | 0/5 | Not started | - |
| 2. Core Reasoning | 0/5 | Not started | - |
| 3. Clinical Coordination | 0/5 | Not started | - |
| 4. Optimization | 0/4 | Not started | - |
