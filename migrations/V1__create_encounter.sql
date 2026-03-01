-- File: migrations/V1__create_encounter.sql
-- Description: initial encounter table
-- Author: auto-generated
-- Date: 2026-03-01

BEGIN;

CREATE TABLE IF NOT EXISTS clinical.encounters (
    encounter_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL,
    department VARCHAR(64),
    encounter_type VARCHAR(32) NOT NULL CHECK (encounter_type IN ('emergency','inpatient','outpatient','observation')),
    status VARCHAR(32) NOT NULL DEFAULT 'arrived' CHECK (status IN ('arrived','in-progress','finished','cancelled','on-leave')),
    priority_level VARCHAR(16) CHECK (priority_level IN ('stat','urgent','routine')),
    admitted_at TIMESTAMPTZ,
    bed_number VARCHAR(16),
    chief_complaint_text TEXT,
    risk_score DOUBLE PRECISION,
    risk_level VARCHAR(16),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
