# MediMind — Database Design Document
**Version:** 1.0  
**Last Updated:** 2026-02-28  
**Owner:** Platform Engineering  
**Classification:** Internal — Confidential

---

## Table of Contents

1. [Overview & Strategy](#1-overview--strategy)
2. [Database Architecture](#2-database-architecture)
3. [Entity Relationship Diagram](#3-entity-relationship-diagram)
4. [PostgreSQL Schema — Full DDL](#4-postgresql-schema--full-ddl)
5. [Table Relationships](#5-table-relationships)
6. [Indexes & Performance](#6-indexes--performance)
7. [Row-Level Security (RLS)](#7-row-level-security-rls)
8. [AWS HealthLake FHIR Schema](#8-aws-healthlake-fhir-schema)
9. [OpenSearch Vector Schema](#9-opensearch-vector-schema)
10. [Redis Session Schema](#10-redis-session-schema)
11. [SageMaker Feature Store Schema](#11-sagemaker-feature-store-schema)
12. [Migration Strategy](#12-migration-strategy)
13. [Backup & Recovery](#13-backup--recovery)
14. [Data Retention Policies](#14-data-retention-policies)

---

## 1. Overview & Strategy

### Database Topology

MediMind uses a **polyglot persistence** strategy — each data type is stored in the system best suited for it:

```
┌─────────────────────────────────────────────────────────────────┐
│                   MEDIMIND DATA STORES                          │
│                                                                 │
│  Clinical Records     ──►  AWS HealthLake (FHIR R4)            │
│  Operational Data     ──►  Amazon RDS PostgreSQL 16            │
│  AI Sessions/Cache    ──►  Amazon ElastiCache Redis 7.2        │
│  Vector Embeddings    ──►  Amazon OpenSearch 2.11 (k-NN)       │
│  ML Feature Store     ──►  SageMaker Feature Store             │
│  Documents / Blobs    ──►  Amazon S3                           │
│  Analytics / Lake     ──►  S3 + Glue + Athena (Parquet)        │
└─────────────────────────────────────────────────────────────────┘
```

### Design Principles

- **PHI Separation:** Patient-identifying data lives exclusively in HealthLake (FHIR). PostgreSQL stores UUIDs + references only — never raw PHI fields like full names or SSNs.
- **Append-Only Audit:** The `audit_logs` table is insert-only. No application role has UPDATE or DELETE permissions on it.
- **Soft Deletes:** No hard deletes in clinical tables. All records use `is_deleted` flag + `deleted_at` timestamp.
- **Encryption at Rest:** All tables use AWS RDS encryption (KMS CMK). Application-layer encryption via AWS Encryption SDK on any PHI-adjacent fields.
- **Immutable Events:** EventBridge events + CloudTrail logs are the source-of-truth for what happened. Database reflects current state.

---

## 2. Database Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                 Amazon RDS PostgreSQL 16                      │
│                 Multi-AZ (Primary + Standby)                  │
│                 Instance: r6g.xlarge                          │
│                 Storage: gp3, 500GB, autoscaling to 2TB       │
│                                                              │
│  DATABASE: medimind_prod                                      │
│                                                              │
│  SCHEMAS:                                                    │
│  ├── public          (default — not used)                    │
│  ├── clinical        (encounters, sessions, recommendations) │
│  ├── users           (physician_users, roles, preferences)   │
│  ├── ai              (model_runs, feedback, rlhf)           │
│  └── audit           (audit_logs — append-only)             │
│                                                              │
│  ROLES:                                                      │
│  ├── app_rw          (API service — read/write on clinical)  │
│  ├── app_ro          (Read replicas, analytics queries)      │
│  ├── audit_insert    (Audit service — INSERT only on audit)  │
│  ├── migration       (Schema migrations only)               │
│  └── superuser       (DBA only — no app access)             │
└──────────────────────────────────────────────────────────────┘

READ REPLICA (us-east-1b) ──► Analytics queries, reporting
AUTOMATED BACKUPS: 7-day PITR, daily snapshots to S3
PARAMETER GROUP: custom — enable pg_stat_statements, pgaudit
```

---

## 3. Entity Relationship Diagram

```
╔══════════════════╗         ╔══════════════════════════╗
║  users.           ║         ║  clinical.               ║
║  physician_users  ║         ║  patients                ║
║                  ║         ║                          ║
║ PK user_id       ║◄────────║ (no FK — PHI boundary)   ║
║    cognito_id    ║    ref  ║  patient_id (UUID)        ║
║    email         ║         ║  fhir_patient_id          ║
║    full_name     ║         ║  mrn_hash (SHA-256)       ║
║    role          ║         ║  created_at               ║
║    npi_number    ║         ╚═══════════╦══════════════╝
║    department    ║                     ║ 1
║    is_active     ║                     ║
╚══════╦═══════════╝                     ║ N
       ║                    ╔════════════▼═════════════╗
       ║                    ║  clinical.               ║
       ║                    ║  encounters              ║
       ║                    ║                          ║
       ╚───────────────────►║ PK encounter_id          ║
         assigned_physician  ║ FK patient_id            ║
                            ║    fhir_encounter_id      ║
                            ║    encounter_type         ║
                            ║    status                 ║
                            ║    admitted_at            ║
                            ║    discharged_at          ║
                            ║    department             ║
                            ║    priority_level         ║
                            ╚═══════════╦══════════════╝
                                        ║ 1
                          ┌─────────────╬──────────────────────┐
                          ║ N           ║ 1                ║ 1  ║
           ╔══════════════▼═╗    ╔══════▼══════════╗   ╔═══▼══╗║
           ║clinical.       ║    ║clinical.         ║   ║      ║║
           ║agent_sessions  ║    ║care_plans        ║   ║audit.║║
           ║                ║    ║                  ║   ║audit_║║
           ║PK session_id   ║    ║PK care_plan_id   ║   ║logs  ║║
           ║FK encounter_id ║    ║FK session_id     ║   ║      ║║
           ║   session_status║   ║FK encounter_id   ║   ║PK    ║║
           ║   triage_start ║    ║FK approved_by ───╫───╫►user ║║
           ║   diag_start   ║    ║   soap_note_text  ║   ║      ║║
           ║   care_start   ║    ║   prior_auth_text ║   ║      ║║
           ║   total_latency║    ║   status          ║   ║      ║║
           ║   error_state  ║    ║   fhir_doc_ref    ║   ║      ║║
           ╚══════╦═════════╝    ╚══════════════════╝   ╚══════╝║
                  ║ 1                                             ║
                  ║ N                                             ║
           ╔══════▼══════════╗    ╔═══════════════════════╗      ║
           ║clinical.        ║    ║ai.                    ║      ║
           ║ai_recommendations║   ║ml_model_runs          ║      ║
           ║                 ║    ║                       ║      ║
           ║PK recommendation║    ║PK run_id              ║      ║
           ║FK session_id    ║◄───║FK session_id          ║      ║
           ║FK encounter_id  ║    ║   model_name          ║      ║
           ║   type          ║    ║   model_version       ║      ║
           ║   content_json  ║    ║   input_hash          ║      ║
           ║   confidence    ║    ║   output_json         ║      ║
           ║   model_name    ║    ║   latency_ms          ║      ║
           ║   physician_act ║    ╚═══════════════════════╝      ║
           ╚══════╦══════════╝                                    ║
                  ║ 1                                             ║
                  ║ N                                             ║
           ╔══════▼══════════╗                                    ║
           ║ai.              ║                                    ║
           ║feedback_rlhf    ║                                    ║
           ║                 ║                                    ║
           ║PK feedback_id   ║                                    ║
           ║FK recommendation║                                    ║
           ║FK user_id ──────╫────────────────────────────────────╝
           ║   original_text ║
           ║   edited_text   ║
           ║   edit_type     ║
           ║   submitted_at  ║
           ╚═════════════════╝
```

---

## 4. PostgreSQL Schema — Full DDL

### Schema Setup

```sql
-- Create schemas
CREATE SCHEMA IF NOT EXISTS clinical;
CREATE SCHEMA IF NOT EXISTS users;
CREATE SCHEMA IF NOT EXISTS ai;
CREATE SCHEMA IF NOT EXISTS audit;

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";
CREATE EXTENSION IF NOT EXISTS "pgaudit";

-- Set search path
ALTER DATABASE medimind_prod SET search_path TO clinical, users, ai, audit, public;
```

---

### `users.physician_users`

```sql
CREATE TABLE users.physician_users (
    user_id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    cognito_user_id     VARCHAR(128)    NOT NULL UNIQUE,
    email               VARCHAR(255)    NOT NULL UNIQUE,
    full_name           VARCHAR(255)    NOT NULL,
    role                VARCHAR(32)     NOT NULL DEFAULT 'PHYSICIAN'
                            CHECK (role IN ('PHYSICIAN', 'NURSE', 'ADMIN', 'RESIDENT', 'ATTENDING')),
    npi_number          VARCHAR(10)     UNIQUE,
    department          VARCHAR(64),
    specialty           VARCHAR(64),
    is_active           BOOLEAN         NOT NULL DEFAULT TRUE,
    last_login_at       TIMESTAMPTZ,
    notification_prefs  JSONB           NOT NULL DEFAULT '{"critical":true,"session_complete":true,"daily_digest":false}',
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    is_deleted          BOOLEAN         NOT NULL DEFAULT FALSE,
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX idx_physician_users_cognito      ON users.physician_users(cognito_user_id);
CREATE INDEX idx_physician_users_department   ON users.physician_users(department);
CREATE INDEX idx_physician_users_role         ON users.physician_users(role);
CREATE INDEX idx_physician_users_is_active    ON users.physician_users(is_active) WHERE is_active = TRUE;
```

---

### `clinical.patients`

```sql
-- NOTE: This table stores NO raw PHI.
-- All PHI (name, DOB, address) lives in AWS HealthLake FHIR.
-- This table exists solely to map our internal UUIDs to FHIR IDs.

CREATE TABLE clinical.patients (
    patient_id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    fhir_patient_id     VARCHAR(64)     NOT NULL UNIQUE,    -- HealthLake Patient resource ID
    mrn_hash            VARCHAR(64)     NOT NULL UNIQUE,    -- SHA-256 of MRN (for lookups, not PHI)
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    is_deleted          BOOLEAN         NOT NULL DEFAULT FALSE,
    deleted_at          TIMESTAMPTZ
);

CREATE INDEX idx_patients_fhir_id    ON clinical.patients(fhir_patient_id);
CREATE INDEX idx_patients_mrn_hash   ON clinical.patients(mrn_hash);
```

---

### `clinical.encounters`

```sql
CREATE TABLE clinical.encounters (
    encounter_id            UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    fhir_encounter_id       VARCHAR(64)     NOT NULL UNIQUE,
    patient_id              UUID            NOT NULL REFERENCES clinical.patients(patient_id),
    assigned_physician_id   UUID            REFERENCES users.physician_users(user_id),

    encounter_type          VARCHAR(32)     NOT NULL
                                CHECK (encounter_type IN ('emergency','inpatient','outpatient','observation')),
    status                  VARCHAR(32)     NOT NULL DEFAULT 'arrived'
                                CHECK (status IN ('arrived','in-progress','finished','cancelled','on-leave')),
    priority_level          VARCHAR(16)     NOT NULL DEFAULT 'routine'
                                CHECK (priority_level IN ('stat','urgent','routine')),

    admitted_at             TIMESTAMPTZ,
    discharged_at           TIMESTAMPTZ,
    department              VARCHAR(64),
    bed_number              VARCHAR(16),
    primary_diagnosis_code  VARCHAR(16),                    -- ICD-10-CM code
    chief_complaint_text    TEXT,                           -- Free text — NOT a PHI identifier

    eventbridge_event_id    VARCHAR(128),                   -- Traceability to originating event
    created_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    is_deleted              BOOLEAN         NOT NULL DEFAULT FALSE,
    deleted_at              TIMESTAMPTZ,

    CONSTRAINT chk_discharge_after_admit
        CHECK (discharged_at IS NULL OR discharged_at > admitted_at)
);

CREATE INDEX idx_encounters_patient_id          ON clinical.encounters(patient_id);
CREATE INDEX idx_encounters_physician_id        ON clinical.encounters(assigned_physician_id);
CREATE INDEX idx_encounters_status              ON clinical.encounters(status);
CREATE INDEX idx_encounters_priority            ON clinical.encounters(priority_level);
CREATE INDEX idx_encounters_admitted_at         ON clinical.encounters(admitted_at DESC);
CREATE INDEX idx_encounters_department          ON clinical.encounters(department);
CREATE INDEX idx_encounters_active              ON clinical.encounters(status, admitted_at DESC)
                                                   WHERE status IN ('arrived', 'in-progress');
```

---

### `clinical.agent_sessions`

```sql
CREATE TABLE clinical.agent_sessions (
    session_id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    encounter_id            UUID            NOT NULL REFERENCES clinical.encounters(encounter_id),

    session_status          VARCHAR(32)     NOT NULL DEFAULT 'initiated'
        CHECK (session_status IN (
            'initiated',
            'triage_running',
            'triage_completed',
            'diagnosis_running',
            'diagnosis_completed',
            'care_coord_running',
            'care_coord_completed',
            'awaiting_review',
            'physician_approved',
            'physician_rejected',
            'error',
            'timeout'
        )),

    -- Stage timestamps
    triage_started_at       TIMESTAMPTZ,
    triage_completed_at     TIMESTAMPTZ,
    diagnosis_started_at    TIMESTAMPTZ,
    diagnosis_completed_at  TIMESTAMPTZ,
    care_coord_started_at   TIMESTAMPTZ,
    care_coord_completed_at TIMESTAMPTZ,
    physician_reviewed_at   TIMESTAMPTZ,

    -- Performance
    triage_latency_ms       INTEGER,
    diagnosis_latency_ms    INTEGER,
    care_coord_latency_ms   INTEGER,
    total_latency_ms        INTEGER,

    -- Infrastructure
    redis_session_key       VARCHAR(128),                   -- Redis TTL key for agent memory
    agent_trace_id          VARCHAR(128),                   -- AWS X-Ray trace ID
    sqs_message_id          VARCHAR(128),                   -- Originating SQS message
    nim_inference_server    VARCHAR(64),                    -- Which NIM pod served this session

    -- Error handling
    error_state             JSONB,                          -- NULL unless status = 'error'
    retry_count             INTEGER         NOT NULL DEFAULT 0,

    created_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_encounter_id      ON clinical.agent_sessions(encounter_id);
CREATE INDEX idx_sessions_status            ON clinical.agent_sessions(session_status);
CREATE INDEX idx_sessions_created_at        ON clinical.agent_sessions(created_at DESC);
CREATE INDEX idx_sessions_awaiting_review   ON clinical.agent_sessions(session_status, created_at DESC)
                                               WHERE session_status = 'awaiting_review';
CREATE INDEX idx_sessions_trace_id          ON clinical.agent_sessions(agent_trace_id);
```

---

### `clinical.ai_recommendations`

```sql
CREATE TABLE clinical.ai_recommendations (
    recommendation_id   UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id          UUID            NOT NULL REFERENCES clinical.agent_sessions(session_id),
    encounter_id        UUID            NOT NULL REFERENCES clinical.encounters(encounter_id),

    type                VARCHAR(64)     NOT NULL
        CHECK (type IN (
            'differential_diagnosis',
            'drug_interaction',
            'risk_score',
            'radiology_finding',
            'medication_suggestion',
            'specialist_referral',
            'lab_abnormality',
            'follow_up_order'
        )),

    content_json        JSONB           NOT NULL,           -- Structured AI output (type-specific schema)
    confidence_score    DECIMAL(5,4)    CHECK (confidence_score BETWEEN 0.0000 AND 1.0000),
    model_name          VARCHAR(64)     NOT NULL,
    model_version       VARCHAR(32)     NOT NULL,
    evidence_sources    JSONB,                              -- [{source, citation_id, relevance_score}]
    rank_order          SMALLINT,                           -- For ranked lists (differential dx)

    -- Physician response
    physician_action    VARCHAR(32)
        CHECK (physician_action IN ('approved','edited_minor','edited_major','rejected',NULL)),
    physician_notes     TEXT,
    reviewed_at         TIMESTAMPTZ,
    reviewed_by         UUID            REFERENCES users.physician_users(user_id),

    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recommendations_session_id     ON clinical.ai_recommendations(session_id);
CREATE INDEX idx_recommendations_encounter_id   ON clinical.ai_recommendations(encounter_id);
CREATE INDEX idx_recommendations_type           ON clinical.ai_recommendations(type);
CREATE INDEX idx_recommendations_action         ON clinical.ai_recommendations(physician_action);
CREATE INDEX idx_recommendations_content        ON clinical.ai_recommendations USING GIN (content_json);
```

---

### `clinical.care_plans`

```sql
CREATE TABLE clinical.care_plans (
    care_plan_id        UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id          UUID            NOT NULL REFERENCES clinical.agent_sessions(session_id),
    encounter_id        UUID            NOT NULL REFERENCES clinical.encounters(encounter_id),
    approved_by         UUID            REFERENCES users.physician_users(user_id),

    -- AI-generated content (stored here post-generation, pre-approval)
    soap_note_text      TEXT,
    soap_note_version   SMALLINT        NOT NULL DEFAULT 1,
    prior_auth_text     TEXT,
    prior_auth_version  SMALLINT        NOT NULL DEFAULT 1,

    -- Referral details
    referral_specialty  VARCHAR(64),
    referral_urgency    VARCHAR(16)     CHECK (referral_urgency IN ('STAT','URGENT','ROUTINE', NULL)),
    referral_reason     TEXT,
    follow_up_date      DATE,

    -- Orders
    additional_orders   JSONB,                              -- Lab orders, imaging, procedures

    -- Status lifecycle
    status              VARCHAR(32)     NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','under_review','approved','rejected','amended','signed')),

    -- Post-approval
    approved_at         TIMESTAMPTZ,
    physician_signature TEXT,                               -- "Dr. Jane Smith, MD — NPI: 1234567890"
    fhir_document_ref   VARCHAR(64),                        -- HealthLake DocumentReference resource ID
    fhir_service_request_id VARCHAR(64),                    -- Referral order in HealthLake

    -- Versioning for edits
    edit_history        JSONB,                              -- [{version, edited_by, edited_at, diff}]

    created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_care_plans_session_id      ON clinical.care_plans(session_id);
CREATE INDEX idx_care_plans_encounter_id    ON clinical.care_plans(encounter_id);
CREATE INDEX idx_care_plans_approved_by     ON clinical.care_plans(approved_by);
CREATE INDEX idx_care_plans_status          ON clinical.care_plans(status);
CREATE UNIQUE INDEX idx_care_plans_one_per_session ON clinical.care_plans(session_id)
    WHERE status NOT IN ('rejected');
```

---

### `ai.ml_model_runs`

```sql
CREATE TABLE ai.ml_model_runs (
    run_id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id          UUID            NOT NULL REFERENCES clinical.agent_sessions(session_id),
    encounter_id        UUID            NOT NULL REFERENCES clinical.encounters(encounter_id),

    model_name          VARCHAR(64)     NOT NULL,           -- xgboost-risk | bioBERT-radiology | drug-interaction
    model_version       VARCHAR(32)     NOT NULL,
    endpoint_name       VARCHAR(128)    NOT NULL,           -- SageMaker endpoint name
    invocation_type     VARCHAR(32)     NOT NULL            -- real_time | batch
        CHECK (invocation_type IN ('real_time','batch','async')),

    input_hash          VARCHAR(64)     NOT NULL,           -- SHA-256 of input (for dedup/caching)
    input_size_bytes    INTEGER,
    output_json         JSONB,
    output_size_bytes   INTEGER,

    latency_ms          INTEGER         NOT NULL,
    was_cached          BOOLEAN         NOT NULL DEFAULT FALSE,
    http_status         SMALLINT,
    error_message       TEXT,

    invoked_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_model_runs_session_id   ON ai.ml_model_runs(session_id);
CREATE INDEX idx_model_runs_model_name   ON ai.ml_model_runs(model_name);
CREATE INDEX idx_model_runs_invoked_at   ON ai.ml_model_runs(invoked_at DESC);
CREATE INDEX idx_model_runs_input_hash   ON ai.ml_model_runs(input_hash);  -- For cache lookup
```

---

### `ai.feedback_rlhf`

```sql
CREATE TABLE ai.feedback_rlhf (
    feedback_id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    recommendation_id       UUID            NOT NULL REFERENCES clinical.ai_recommendations(recommendation_id),
    session_id              UUID            NOT NULL REFERENCES clinical.agent_sessions(session_id),
    submitted_by            UUID            NOT NULL REFERENCES users.physician_users(user_id),

    original_content        TEXT            NOT NULL,           -- AI-generated original
    edited_content          TEXT,                               -- NULL if approved without edit
    edit_type               VARCHAR(32)     NOT NULL
        CHECK (edit_type IN ('approved','edited_minor','edited_major','rejected')),

    rejection_reason        VARCHAR(128)
        CHECK (rejection_reason IN (
            'factually_incorrect',
            'incomplete',
            'not_relevant',
            'drug_safety_concern',
            'formatting_issue',
            'other',
            NULL
        )),
    rejection_notes         TEXT,

    -- For ML retraining pipeline
    processed_for_training  BOOLEAN         NOT NULL DEFAULT FALSE,
    training_batch_id       VARCHAR(64),

    submitted_at            TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rlhf_recommendation_id     ON ai.feedback_rlhf(recommendation_id);
CREATE INDEX idx_rlhf_submitted_by          ON ai.feedback_rlhf(submitted_by);
CREATE INDEX idx_rlhf_edit_type             ON ai.feedback_rlhf(edit_type);
CREATE INDEX idx_rlhf_unprocessed           ON ai.feedback_rlhf(processed_for_training, submitted_at)
                                               WHERE processed_for_training = FALSE;
```

---

### `audit.audit_logs`

```sql
-- CRITICAL: INSERT ONLY. No UPDATE or DELETE ever.
-- Enforced at DB role level: audit_insert role has INSERT only.

CREATE TABLE audit.audit_logs (
    log_id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Context (all nullable — some events have no user/encounter)
    user_id             UUID,                               -- No FK — users can be deleted, logs must persist
    encounter_id        UUID,
    session_id          UUID,
    care_plan_id        UUID,

    -- Event classification
    action_type         VARCHAR(64)     NOT NULL,
    -- PHI_ACCESS | RECORD_VIEW | RECORD_CREATE | RECORD_UPDATE
    -- CARE_PLAN_APPROVED | CARE_PLAN_REJECTED | CARE_PLAN_EDITED
    -- AI_SESSION_STARTED | AI_SESSION_COMPLETED | AI_SESSION_ERROR
    -- DOCUMENT_SIGNED | PRIOR_AUTH_SUBMITTED | REFERRAL_CREATED
    -- AUTH_LOGIN | AUTH_LOGOUT | AUTH_FAILED | AUTH_MFA
    -- ADMIN_ROLE_CHANGE | ADMIN_USER_DEACTIVATED | API_KEY_CREATED

    resource_type       VARCHAR(64),                        -- encounter | care_plan | patient | session
    resource_id         VARCHAR(128),

    -- Request metadata
    ip_address          INET,
    user_agent          TEXT,
    request_id          VARCHAR(128),                       -- API Gateway request ID
    aws_region          VARCHAR(32),

    -- Payload
    details_json        JSONB,                              -- Action-specific details
    before_state        JSONB,                              -- For update actions
    after_state         JSONB,                              -- For update actions

    -- HIPAA-required fields
    outcome             VARCHAR(16)     NOT NULL DEFAULT 'success'
        CHECK (outcome IN ('success','failure','partial')),
    phi_accessed        BOOLEAN         NOT NULL DEFAULT FALSE,

    timestamp           TIMESTAMPTZ     NOT NULL DEFAULT NOW()

    -- NO updated_at, NO is_deleted, NO soft delete — this table is immutable
);

-- Partial indexes for common audit queries
CREATE INDEX idx_audit_user_id          ON audit.audit_logs(user_id, timestamp DESC);
CREATE INDEX idx_audit_encounter_id     ON audit.audit_logs(encounter_id, timestamp DESC);
CREATE INDEX idx_audit_action_type      ON audit.audit_logs(action_type, timestamp DESC);
CREATE INDEX idx_audit_timestamp        ON audit.audit_logs(timestamp DESC);
CREATE INDEX idx_audit_phi_access       ON audit.audit_logs(phi_accessed, timestamp DESC)
                                           WHERE phi_accessed = TRUE;

-- Prevent any modification
REVOKE UPDATE, DELETE ON audit.audit_logs FROM app_rw;
REVOKE UPDATE, DELETE ON audit.audit_logs FROM app_ro;
```

---

### Triggers

```sql
-- Auto-update updated_at on all clinical/users tables
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_physician_users_updated_at
    BEFORE UPDATE ON users.physician_users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_encounters_updated_at
    BEFORE UPDATE ON clinical.encounters
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_agent_sessions_updated_at
    BEFORE UPDATE ON clinical.agent_sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER trg_care_plans_updated_at
    BEFORE UPDATE ON clinical.care_plans
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Auto-calculate total_latency_ms on session completion
CREATE OR REPLACE FUNCTION calculate_session_latency()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.care_coord_completed_at IS NOT NULL AND OLD.care_coord_completed_at IS NULL THEN
        NEW.triage_latency_ms = EXTRACT(EPOCH FROM (NEW.triage_completed_at - NEW.triage_started_at)) * 1000;
        NEW.diagnosis_latency_ms = EXTRACT(EPOCH FROM (NEW.diagnosis_completed_at - NEW.diagnosis_started_at)) * 1000;
        NEW.care_coord_latency_ms = EXTRACT(EPOCH FROM (NEW.care_coord_completed_at - NEW.care_coord_started_at)) * 1000;
        NEW.total_latency_ms = EXTRACT(EPOCH FROM (NEW.care_coord_completed_at - NEW.triage_started_at)) * 1000;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_session_latency
    BEFORE UPDATE ON clinical.agent_sessions
    FOR EACH ROW EXECUTE FUNCTION calculate_session_latency();
```

---

## 5. Table Relationships

| Parent Table | Child Table | FK Column | Cardinality | On Delete |
|---|---|---|---|---|
| `clinical.patients` | `clinical.encounters` | `patient_id` | 1:N | RESTRICT |
| `clinical.encounters` | `clinical.agent_sessions` | `encounter_id` | 1:N | RESTRICT |
| `clinical.encounters` | `clinical.care_plans` | `encounter_id` | 1:1 (active) | RESTRICT |
| `clinical.agent_sessions` | `clinical.ai_recommendations` | `session_id` | 1:N | RESTRICT |
| `clinical.agent_sessions` | `clinical.care_plans` | `session_id` | 1:1 | RESTRICT |
| `clinical.agent_sessions` | `ai.ml_model_runs` | `session_id` | 1:N | CASCADE |
| `clinical.ai_recommendations` | `ai.feedback_rlhf` | `recommendation_id` | 1:N | RESTRICT |
| `users.physician_users` | `clinical.encounters` | `assigned_physician_id` | 1:N | SET NULL |
| `users.physician_users` | `clinical.care_plans` | `approved_by` | 1:N | RESTRICT |
| `users.physician_users` | `ai.feedback_rlhf` | `submitted_by` | 1:N | RESTRICT |

---

## 6. Indexes & Performance

### Query Performance Targets

| Query Pattern | Target p99 Latency | Index Strategy |
|---|---|---|
| Load physician dashboard (active encounters) | < 50ms | Partial index on `status IN ('arrived','in-progress')` |
| Fetch care package for encounter | < 30ms | Composite on `(session_id, type)` |
| Audit log lookup by user | < 100ms | Index on `(user_id, timestamp DESC)` |
| RLHF unprocessed feedback batch | < 200ms | Partial index `WHERE processed_for_training = FALSE` |
| Session trace by X-Ray ID | < 20ms | Index on `agent_trace_id` |

### JSONB Indexing

```sql
-- GIN index for content_json queries on recommendations
CREATE INDEX idx_recommendations_content_gin
    ON clinical.ai_recommendations USING GIN (content_json jsonb_path_ops);

-- Example fast query:
SELECT * FROM clinical.ai_recommendations
WHERE content_json @> '{"risk_level": "HIGH"}';

-- GIN index for audit details
CREATE INDEX idx_audit_details_gin
    ON audit.audit_logs USING GIN (details_json jsonb_path_ops);
```

---

## 7. Row-Level Security (RLS)

```sql
-- Physicians can only see encounters assigned to them or their department
ALTER TABLE clinical.encounters ENABLE ROW LEVEL SECURITY;

CREATE POLICY encounters_physician_access ON clinical.encounters
    FOR SELECT
    USING (
        assigned_physician_id = current_setting('app.current_user_id')::UUID
        OR EXISTS (
            SELECT 1 FROM users.physician_users u
            WHERE u.user_id = current_setting('app.current_user_id')::UUID
              AND u.role IN ('ADMIN', 'ATTENDING')
        )
    );

-- Set at connection time (from JWT claims via Lambda authorizer):
-- SET LOCAL app.current_user_id = '<uuid-from-cognito-token>';
-- SET LOCAL app.current_role = '<role>';
```

---

## 8. AWS HealthLake FHIR Schema

### FHIR Resources Used

```
Resource            | Usage                                    | Key Fields
--------------------|------------------------------------------|---------------------------
Patient             | Demographics (source of truth for PHI)  | id, name, birthDate, gender
Encounter           | Admission / visit record                 | id, status, period, class
Observation         | Vitals + Lab results                     | code(LOINC), value, status
Condition           | Diagnoses (active + historical)          | code(ICD-10), clinicalStatus
MedicationRequest   | Active prescriptions                     | medicationCodeableConcept(RxNorm)
DiagnosticReport    | Radiology reports                        | code(LOINC), presentedForm
DocumentReference   | AI SOAP notes (post-approval)            | type, content, author
AllergyIntolerance  | Drug/food allergies                      | code, criticality
Procedure           | Ordered/performed procedures             | code(CPT/SNOMED)
ServiceRequest      | Referral orders                          | code, intent, priority
ClinicalImpression  | AI differential (post-approval only)     | finding, note
Provenance          | Who did what (AI vs human)               | agent, target, recorded
AuditEvent          | FHIR-level access audit                  | agent, entity, outcome
```

### FHIR Subscription Config (EventBridge Trigger)

```json
{
  "resourceType": "Subscription",
  "status": "active",
  "criteria": "Encounter?status=arrived",
  "channel": {
    "type": "rest-hook",
    "endpoint": "https://events.medimind.internal/fhir-webhook",
    "payload": "application/fhir+json",
    "header": ["Authorization: Bearer <internal-token>"]
  }
}
```

---

## 9. OpenSearch Vector Schema

### Index: `medimind-medical-knowledge`

```json
{
  "settings": {
    "index": {
      "number_of_shards": 3,
      "number_of_replicas": 1,
      "knn": true,
      "knn.algo_param.ef_search": 512
    },
    "analysis": {
      "analyzer": {
        "medical_analyzer": {
          "type": "custom",
          "tokenizer": "standard",
          "filter": ["lowercase", "medical_synonyms", "stop"]
        }
      }
    }
  },
  "mappings": {
    "properties": {
      "doc_id":           { "type": "keyword" },
      "source":           { "type": "keyword" },
      "source_type":      { "type": "keyword" },
      "title":            { "type": "text", "analyzer": "medical_analyzer" },
      "content":          { "type": "text", "analyzer": "medical_analyzer" },
      "embedding": {
        "type": "knn_vector",
        "dimension": 4096,
        "method": {
          "name": "hnsw",
          "space_type": "cosine",
          "engine": "nmslib",
          "parameters": { "ef_construction": 512, "m": 16 }
        }
      },
      "icd_codes":        { "type": "keyword" },
      "mesh_terms":       { "type": "keyword" },
      "snomed_codes":     { "type": "keyword" },
      "loinc_codes":      { "type": "keyword" },
      "publication_date": { "type": "date" },
      "evidence_level":   { "type": "keyword" },
      "specialty":        { "type": "keyword" },
      "indexed_at":       { "type": "date" },
      "chunk_index":      { "type": "integer" },
      "parent_doc_id":    { "type": "keyword" }
    }
  }
}
```

### Index: `medimind-insurance-policies`

```json
{
  "mappings": {
    "properties": {
      "policy_id":        { "type": "keyword" },
      "payer_name":       { "type": "keyword" },
      "payer_id":         { "type": "keyword" },
      "policy_type":      { "type": "keyword" },
      "content":          { "type": "text" },
      "embedding":        { "type": "knn_vector", "dimension": 4096 },
      "procedure_codes":  { "type": "keyword" },
      "diagnosis_codes":  { "type": "keyword" },
      "effective_date":   { "type": "date" },
      "expiry_date":      { "type": "date" },
      "state":            { "type": "keyword" },
      "indexed_at":       { "type": "date" }
    }
  }
}
```

---

## 10. Redis Session Schema

```
Key Pattern: session:{session_id}
Type: Hash
TTL: 14400 seconds (4 hours — max encounter processing window)

Fields:
  encounter_id          string
  patient_id            string
  fhir_patient_id       string
  urgency_level         string   CRITICAL | HIGH | MODERATE | LOW
  risk_score            float
  risk_factors          json     Array of strings
  chief_complaint       string
  vitals                json     {bp, hr, temp, o2sat, rr, recorded_at}
  recent_labs           json     Array of {code, display, value, unit, isAbnormal}
  active_medications    json     Array of RxNorm codes
  active_conditions     json     Array of ICD-10 codes
  allergies             json     Array of strings
  triage_output         json     Full triage agent output
  diagnosis_output      json     Full diagnosis agent output
  current_stage         string   triage | diagnosis | care_coord | complete
  started_at            timestamp
  last_updated          timestamp
```

```
Key Pattern: session:{session_id}:tool_cache:{tool_name}:{input_hash}
Type: String (JSON)
TTL: 300 seconds (5 min — tool result cache within session)

Used to avoid duplicate FHIR queries and SageMaker invocations
within the same agent session.
```

```
Key Pattern: physician:queue:{physician_id}
Type: Sorted Set
Score: risk_score (0.0 - 1.0, higher = higher urgency)
Members: encounter_id strings
TTL: None (persistent, updated on encounter state changes)

Used for real-time dashboard queue ordering.
```

---

## 11. SageMaker Feature Store Schema

### Feature Group: `medimind-patient-features`

```python
feature_group_config = {
    "FeatureGroupName": "medimind-patient-features",
    "RecordIdentifierFeatureName": "patient_id",
    "EventTimeFeatureName": "event_time",
    "FeatureDefinitions": [
        {"FeatureName": "patient_id",               "FeatureType": "String"},
        {"FeatureName": "event_time",               "FeatureType": "String"},  # ISO 8601
        {"FeatureName": "age",                      "FeatureType": "Integral"},
        {"FeatureName": "gender_encoded",           "FeatureType": "Integral"},  # 0/1/2
        {"FeatureName": "diabetes",                 "FeatureType": "Integral"},  # 0/1
        {"FeatureName": "hypertension",             "FeatureType": "Integral"},
        {"FeatureName": "ckd",                      "FeatureType": "Integral"},
        {"FeatureName": "heart_failure",            "FeatureType": "Integral"},
        {"FeatureName": "prior_admissions_12mo",    "FeatureType": "Integral"},
        {"FeatureName": "prior_admissions_6mo",     "FeatureType": "Integral"},
        {"FeatureName": "num_medications",          "FeatureName": "Integral"},
        {"FeatureName": "num_icd_codes",            "FeatureType": "Integral"},
        {"FeatureName": "bmi",                      "FeatureType": "Fractional"},
        {"FeatureName": "systolic_bp_latest",       "FeatureType": "Fractional"},
        {"FeatureName": "diastolic_bp_latest",      "FeatureType": "Fractional"},
        {"FeatureName": "heart_rate_latest",        "FeatureType": "Fractional"},
        {"FeatureName": "troponin_i_latest",        "FeatureType": "Fractional"},
        {"FeatureName": "bnp_latest",               "FeatureType": "Fractional"},
        {"FeatureName": "creatinine_latest",        "FeatureType": "Fractional"},
        {"FeatureName": "hba1c_latest",             "FeatureType": "Fractional"},
        {"FeatureName": "readmitted_30d",           "FeatureType": "Integral"}  # Label (training only)
    ],
    "OnlineStoreConfig": {"EnableOnlineStore": True},
    "OfflineStoreConfig": {
        "S3StorageConfig": {"S3Uri": "s3://medimind-feature-store/patient-features/"}
    }
}
```

---

## 12. Migration Strategy

```
Tool: Flyway (PostgreSQL migrations)
Location: /migrations/
Naming: V{version}__{description}.sql  (e.g., V001__initial_schema.sql)

Migration Rules:
  - NEVER modify an existing migration file
  - Breaking changes require a new migration + backward-compatible transition period
  - All migrations run in CI/CD pipeline (GitHub Actions) before deploy
  - Schema changes require DBA review for tables > 10M rows (use online schema change)
  - Test migrations against production-size data snapshot in staging first

Migration Order:
  V001 — Create schemas and extensions
  V002 — users.physician_users
  V003 — clinical.patients
  V004 — clinical.encounters
  V005 — clinical.agent_sessions
  V006 — clinical.ai_recommendations
  V007 — clinical.care_plans
  V008 — ai.ml_model_runs
  V009 — ai.feedback_rlhf
  V010 — audit.audit_logs
  V011 — Triggers and functions
  V012 — Row-level security policies
  V013 — Seed reference data (departments, roles)
```

---

## 13. Backup & Recovery

| Backup Type | Frequency | Retention | Storage | RTO | RPO |
|---|---|---|---|---|---|
| RDS Automated Backup | Continuous PITR | 7 days | S3 (encrypted) | 30 min | 5 min |
| RDS Manual Snapshot | Daily (02:00 UTC) | 35 days | S3 (cross-region) | 1 hour | 24 hours |
| HealthLake Export | Weekly | 90 days | S3 (encrypted) | 4 hours | 1 week |
| OpenSearch Snapshot | Daily | 14 days | S3 | 2 hours | 24 hours |
| Redis Backup (RDB) | Every 6 hours | 48 hours | S3 | 15 min | 6 hours |

---

## 14. Data Retention Policies

| Data Type | Active Retention | Archive | Delete |
|---|---|---|---|
| FHIR Patient Records | Indefinite | — | Never (HIPAA: 6 years minimum) |
| Encounter Records | 10 years active | Glacier after 2 years | Per state law |
| AI Recommendations | 10 years | Glacier after 2 years | Never (clinical record) |
| Audit Logs | 7 years active | Glacier after 3 years | Never (HIPAA requirement) |
| RLHF Feedback | 3 years | — | After training batch processed |
| Redis Sessions | 4 hours TTL | — | Auto-expired |
| ML Model Artifacts | 5 versions kept | — | Pruned after 5 |
| CloudTrail Logs | 1 year active | S3 Glacier 6 years | Per compliance schedule |
