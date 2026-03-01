# MediMind — API Contracts
**Version:** 1.0  
**Last Updated:** 2026-02-28  
**Owner:** Backend Engineering  
**Base URL (Prod):** `https://api.medimind.health/v1`  
**Base URL (Staging):** `https://api.staging.medimind.health/v1`

---

## Table of Contents

1. [Authentication & Authorization](#1-authentication--authorization)
2. [Global Conventions](#2-global-conventions)
3. [Error Schema](#3-error-schema)
4. [REST API — Encounters](#4-rest-api--encounters)
5. [REST API — Patients](#5-rest-api--patients)
6. [REST API — AI Sessions](#6-rest-api--ai-sessions)
7. [REST API — Care Plans](#7-rest-api--care-plans)
8. [REST API — Recommendations](#8-rest-api--recommendations)
9. [REST API — Analytics (Admin)](#9-rest-api--analytics-admin)
10. [WebSocket API — Real-time Events](#10-websocket-api--real-time-events)
11. [Agent Tool Contracts (Internal)](#11-agent-tool-contracts-internal)
12. [SageMaker Endpoint Contracts](#12-sagemaker-endpoint-contracts)
13. [NVIDIA NIM LLM Contracts](#13-nvidia-nim-llm-contracts)
14. [EventBridge Event Contracts](#14-eventbridge-event-contracts)
15. [FHIR Resource Contracts](#15-fhir-resource-contracts)
16. [Webhook Contracts (Outbound)](#16-webhook-contracts-outbound)
17. [Rate Limits & Quotas](#17-rate-limits--quotas)

---

## 1. Authentication & Authorization

### JWT Token Structure

All REST endpoints require a Bearer JWT issued by **AWS Cognito**.

```http
Authorization: Bearer <cognito-jwt>
Content-Type: application/json
X-Request-ID: <client-generated-uuid>  (optional, for tracing)
```

### JWT Claims Used

```json
{
  "sub": "uuid",
  "cognito:username": "jsmith@hospital.org",
  "custom:role": "PHYSICIAN",
  "custom:department": "Emergency Medicine",
  "custom:npi": "1234567890",
  "exp": 1234567890,
  "iss": "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_XXXXX"
}
```

### Role-Based Access Control

| Role | Permissions |
|---|---|
| `PHYSICIAN` | Read/write own encounters, approve care plans, view assigned patients |
| `NURSE` | Read encounters in department, read care plans, no approve |
| `ADMIN` | Full read access, analytics, user management, no clinical approval |
| `RESIDENT` | Read encounters, no approve (care plans go to ATTENDING) |
| `ATTENDING` | Full physician access + can supervise resident submissions |

---

## 2. Global Conventions

### Request Headers

```
Authorization: Bearer <jwt>          required
Content-Type: application/json       required for POST/PUT/PATCH
X-Request-ID: <uuid>                 optional (echoed in response)
X-Idempotency-Key: <uuid>            required for POST that create resources
```

### Response Headers

```
X-Request-ID: <uuid>
X-Correlation-ID: <uuid>             ties to X-Ray trace
Content-Type: application/json
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 87
X-RateLimit-Reset: 1234567890
```

### Pagination

```
GET /encounters?page=1&limit=20&sort=admitted_at:desc

Response:
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 143,
    "totalPages": 8,
    "hasNext": true,
    "hasPrev": false
  }
}
```

### Date/Time Format

All timestamps use **ISO 8601 UTC**: `2026-02-28T10:22:44.123Z`

### Field Naming

All fields use **camelCase** in JSON. Database columns use **snake_case**.

---

## 3. Error Schema

```json
{
  "error": {
    "code": "ENCOUNTER_NOT_FOUND",
    "message": "Encounter with ID abc-123 was not found",
    "details": {},
    "requestId": "uuid",
    "timestamp": "2026-02-28T10:22:44Z",
    "path": "/v1/encounters/abc-123"
  }
}
```

### Error Codes

| HTTP Status | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Request body failed validation |
| 400 | `INVALID_UUID` | Malformed UUID in path/query |
| 401 | `UNAUTHORIZED` | Missing or invalid JWT |
| 401 | `TOKEN_EXPIRED` | JWT has expired |
| 403 | `FORBIDDEN` | Authenticated but lacks permission |
| 403 | `DEPARTMENT_ACCESS_DENIED` | Patient in different department |
| 404 | `ENCOUNTER_NOT_FOUND` | Resource doesn't exist |
| 404 | `SESSION_NOT_FOUND` | Agent session not found |
| 404 | `CARE_PLAN_NOT_FOUND` | Care plan not found |
| 409 | `SESSION_ALREADY_EXISTS` | Active session for encounter exists |
| 409 | `CARE_PLAN_ALREADY_APPROVED` | Cannot modify approved care plan |
| 422 | `UNPROCESSABLE_ENTITY` | Business rule violation |
| 429 | `RATE_LIMIT_EXCEEDED` | Too many requests |
| 503 | `AGENT_UNAVAILABLE` | NIM/AgentIQ service down |
| 503 | `MODEL_ENDPOINT_UNAVAILABLE` | SageMaker endpoint unavailable |

---

## 4. REST API — Encounters

### `GET /encounters`

Returns the physician's active encounter queue, sorted by risk score descending.

**Query Params:**

---

### `POST /encounters`

Creates a new encounter record. Requires physician or admin role. Input is validated against `CreateEncounterSchema`.

**Request Body:**

```json
{
  "patientId": "uuid",
  "department": "Emergency Medicine",
  "encounterType": "emergency",
  "priorityLevel": "stat",           // optional
  "admittedAt": "2026-03-01T12:00:00Z", // optional
  "bedNumber": "ED-12",             // optional
  "chiefComplaintText": "Chest pain" // optional
}
```

**Response 201:**

```json
{
  "data": {
    "encounter_id": "uuid",
    "patient_id": "uuid",
    "department": "Emergency Medicine",
    "encounter_type": "emergency",
    "status": "arrived",
    "risk_score": 0.42,
    "risk_level": "MODERATE",
    // ... other fields ...
  }
}
```

Field names use camelCase in requests/responses; risk scoring is calculated server-side and stored on the encounter record.

**Error Codes:** `VALIDATION_ERROR`, `UNAUTHORIZED`, `DEPARTMENT_ACCESS_DENIED`


### `GET /encounters`

Returns the physician's active encounter queue, sorted by risk score descending.

**Query Params:**

| Param | Type | Default | Description |
|---|---|---|---|
| `status` | string | `arrived,in-progress` | Filter by encounter status |
| `department` | string | User's dept | Filter by department |
| `riskLevel` | string | all | `CRITICAL`, `HIGH`, `MODERATE`, `LOW` |
| `aiStatus` | string | all | Agent session stage filter |
| `page` | int | 1 | Pagination |
| `limit` | int | 20 | Max 100 |
| `sort` | string | `riskScore:desc` | `riskScore:desc`, `admittedAt:desc` |

**Response 200:**

```json
{
  "data": [
    {
      "encounterId": "uuid",
      "patientId": "uuid",
      "patientInitials": "J.S.",
      "patientAge": 67,
      "patientGender": "male",
      "chiefComplaint": "Chest pain, diaphoresis",
      "department": "Emergency Medicine",
      "bedNumber": "ED-12",
      "encounterType": "emergency",
      "priority": "stat",
      "admittedAt": "2026-02-28T09:30:00Z",
      "minutesSinceAdmission": 52,
      "riskScore": 0.87,
      "riskLevel": "HIGH",
      "aiSession": {
        "sessionId": "uuid",
        "status": "awaiting_review",
        "totalLatencyMs": 44210,
        "generatedAt": "2026-02-28T10:14:10Z"
      },
      "assignedPhysician": {
        "userId": "uuid",
        "fullName": "Dr. Jane Smith",
        "initials": "JS"
      }
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 8, "totalPages": 1 }
}
```

---

### `GET /encounters/{encounterId}`

Full encounter detail.

**Response 200:**

```json
{
  "encounterId": "uuid",
  "fhirEncounterId": "string",
  "patientId": "uuid",
  "encounterType": "emergency",
  "status": "in-progress",
  "priority": "stat",
  "department": "Emergency Medicine",
  "bedNumber": "ED-12",
  "admittedAt": "2026-02-28T09:30:00Z",
  "primaryDiagnosisCode": "I20.0",
  "chiefComplaint": "Chest pain, diaphoresis",
  "assignedPhysicianId": "uuid",
  "aiSession": { "sessionId": "uuid", "status": "awaiting_review" },
  "vitals": {
    "bloodPressure": "158/94",
    "heartRate": 102,
    "temperature": 98.6,
    "oxygenSaturation": 97,
    "respiratoryRate": 18,
    "recordedAt": "2026-02-28T09:35:00Z"
  },
  "activeMedications": [
    { "name": "Metformin", "dose": "1000mg", "frequency": "BID", "rxnorm": "6809" }
  ],
  "allergies": [
    { "substance": "Penicillin", "severity": "severe", "reaction": "anaphylaxis" }
  ],
  "recentLabs": [
    { "code": "6598-7", "display": "Troponin-I", "value": 0.45, "unit": "ng/mL",
      "referenceRange": "< 0.04", "isAbnormal": true, "collectedAt": "2026-02-28T09:45:00Z" }
  ],
  "createdAt": "2026-02-28T09:30:00Z",
  "updatedAt": "2026-02-28T10:14:10Z"
}
```

---

### `PATCH /encounters/{encounterId}`

Update encounter metadata (department reassignment, physician assignment).

**Request:**

```json
{
  "assignedPhysicianId": "uuid",
  "department": "Cardiology",
  "priority": "stat",
  "bedNumber": "CICU-3"
}
```

**Response 200:** Updated encounter object.

---

## 5. REST API — Patients

### `GET /patients/{patientId}`

Returns de-identified patient summary (PHI fetched from HealthLake, de-identified for response).

**Response 200:**

```json
{
  "patientId": "uuid",
  "fhirPatientId": "string",
  "age": 67,
  "gender": "male",
  "activeConditions": [
    { "code": "E11", "display": "Type 2 Diabetes Mellitus", "onsetDate": "2014-03-10" }
  ],
  "activeMedications": [
    { "rxnorm": "6809", "display": "Metformin 1000mg", "startDate": "2014-05-01" }
  ],
  "allergies": [
    { "substance": "Penicillin", "criticality": "high" }
  ],
  "llmNarrativeSummary": "67-year-old male with 12-year history of Type 2 Diabetes...",
  "summaryGeneratedAt": "2026-02-28T10:20:00Z"
}
```

---

### `GET /patients/{patientId}/history`

Full 5-year FHIR history, paginated by event type.

**Query Params:** `type` (encounters|labs|medications|radiology|conditions), `from`, `to`, `page`, `limit`

**Response 200:**

```json
{
  "patientId": "uuid",
  "data": [
    {
      "eventId": "fhir-resource-id",
      "eventType": "lab",
      "date": "2025-11-10T08:30:00Z",
      "summary": "HbA1c: 7.8% (above target range)",
      "details": {
        "code": "4548-4",
        "display": "Hemoglobin A1c/Hemoglobin.total",
        "value": 7.8,
        "unit": "%",
        "referenceRange": "< 7.0%",
        "isAbnormal": true
      }
    }
  ],
  "pagination": { "page": 1, "limit": 50, "total": 148 }
}
```

---

## 6. REST API — AI Sessions

### `GET /sessions/{sessionId}`

Current session status + stage timestamps.

**Response 200:**

```json
{
  "sessionId": "uuid",
  "encounterId": "uuid",
  "sessionStatus": "awaiting_review",
  "stages": {
    "triage": {
      "status": "completed",
      "startedAt": "2026-02-28T10:22:02Z",
      "completedAt": "2026-02-28T10:22:10Z",
      "durationMs": 8200
    },
    "diagnosis": {
      "status": "completed",
      "startedAt": "2026-02-28T10:22:10Z",
      "completedAt": "2026-02-28T10:22:32Z",
      "durationMs": 22100
    },
    "careCoordination": {
      "status": "completed",
      "startedAt": "2026-02-28T10:22:32Z",
      "completedAt": "2026-02-28T10:22:46Z",
      "durationMs": 13910
    }
  },
  "totalLatencyMs": 44210,
  "agentTraceId": "1-6a34bf40-abc123",
  "createdAt": "2026-02-28T10:22:00Z"
}
```

---

### `GET /sessions/{sessionId}/trace`

Full agent reasoning trace for audit and debugging.

**Response 200:**

```json
{
  "sessionId": "uuid",
  "xrayTraceId": "1-6a34bf40-abc123",
  "cloudwatchLogGroup": "/medimind/agents/prod",
  "totalLatencyMs": 44210,
  "agentSteps": [
    {
      "stepId": 1,
      "agent": "TriageAgent",
      "tool": "query_fhir_patient",
      "inputSummary": "Fetching 5yr history for patient uuid",
      "input": { "patientId": "uuid", "yearsBack": 5 },
      "outputSummary": "48 records retrieved across 6 categories",
      "output": { "recordCount": 48, "yearsOfHistory": 5.2, "categories": ["encounter","lab","medication"] },
      "durationMs": 210,
      "timestamp": "2026-02-28T10:22:02Z",
      "status": "success"
    },
    {
      "stepId": 2,
      "agent": "TriageAgent",
      "tool": "run_risk_model",
      "inputSummary": "XGBoost risk scoring",
      "input": { "features": { "age": 67, "diabetes": 1, "troponin_delta": 0.45 } },
      "output": { "riskScore": 0.87, "riskLevel": "HIGH" },
      "durationMs": 450,
      "timestamp": "2026-02-28T10:22:05Z",
      "status": "success"
    }
  ],
  "nimInvocations": [
    { "model": "meditron-70b", "purpose": "differential_diagnosis", "tokens": 1842, "latencyMs": 8200 },
    { "model": "llama-3.1-70b", "purpose": "soap_note", "tokens": 1105, "latencyMs": 5400 },
    { "model": "llama-3.1-70b", "purpose": "prior_auth", "tokens": 980, "latencyMs": 4800 }
  ],
  "modelInvocations": [
    { "modelName": "xgboost-risk-v2.1", "latencyMs": 42, "wasCached": false },
    { "modelName": "bioBERT-radiology-v1.3", "latencyMs": 285, "wasCached": false },
    { "modelName": "drug-interaction-v1.2", "latencyMs": 58, "wasCached": false }
  ]
}
```

---

### `POST /sessions/{sessionId}/retry`

Retry a failed or timed-out session. Restarts from last successful stage.

**Request:** `{}` (empty body)

**Response 202:**

```json
{
  "sessionId": "uuid",
  "status": "triage_running",
  "retryCount": 1,
  "message": "Session retry initiated. Restarting from triage stage."
}
```

---

## 7. REST API — Care Plans

### `GET /encounters/{encounterId}/care-package`

Full AI-generated care package for physician review. The primary review screen payload.

**Response 200:**

```json
{
  "encounterId": "uuid",
  "sessionId": "uuid",
  "generatedAt": "2026-02-28T10:22:44Z",
  "totalLatencyMs": 44210,
  "riskAssessment": {
    "score": 0.87,
    "level": "HIGH",
    "modelName": "xgboost-risk-v2.1",
    "topFactors": [
      { "feature": "troponin_delta",       "shapValue": 0.312, "displayName": "Elevated Troponin" },
      { "feature": "prior_admissions_12mo","shapValue": 0.198, "displayName": "2 admissions in 12 months" },
      { "feature": "diabetes",             "shapValue": 0.145, "displayName": "Type 2 Diabetes" }
    ]
  },
  "differentialDiagnosis": [
    {
      "rank": 1,
      "icdCode": "I20.0",
      "description": "Unstable Angina",
      "confidence": 0.82,
      "rationale": "Elevated troponin with chest pain and hemodynamic changes in diabetic patient.",
      "supportingEvidence": [
        { "source": "PubMed", "pmid": "34521234", "title": "ACS in Diabetic Patients", "relevance": 0.94 }
      ]
    },
    {
      "rank": 2,
      "icdCode": "I21.4",
      "description": "Non-ST Elevation Myocardial Infarction (NSTEMI)",
      "confidence": 0.71,
      "supportingEvidence": []
    },
    {
      "rank": 3,
      "icdCode": "I25.110",
      "description": "Atherosclerotic Heart Disease of Native Coronary Artery with Unstable Angina",
      "confidence": 0.44,
      "supportingEvidence": []
    }
  ],
  "drugInteractions": [
    {
      "drug1": "Metformin",
      "drug1Rxnorm": "6809",
      "drug2": "Iodinated Contrast Dye",
      "drug2Rxnorm": "19537",
      "severity": "HIGH",
      "mechanism": "Risk of contrast-induced nephropathy with concurrent metformin use",
      "recommendation": "Hold Metformin 48 hours before and after contrast administration",
      "evidenceLevel": "A",
      "confidence": 0.97
    }
  ],
  "radiologyFindings": [
    {
      "reportId": "fhir-diag-report-uuid",
      "reportDate": "2026-02-28T09:50:00Z",
      "finding": "Mild cardiomegaly noted on chest radiograph",
      "severity": "MODERATE",
      "category": "cardiac",
      "snomedCode": "8186001",
      "requiresFollowup": true,
      "modelVersion": "bioBERT-radiology-v1.3"
    }
  ],
  "soapNote": {
    "text": "S: 67-year-old male presenting with acute onset chest pain and diaphoresis...\nO: BP 158/94...\nA: 1. Unstable Angina / r/o NSTEMI\nP: 1. Cardiology STAT consult...",
    "sections": {
      "subjective": "67-year-old male...",
      "objective": "BP 158/94 mmHg, HR 102 bpm...",
      "assessment": "1. Unstable Angina / r/o NSTEMI (I20.0)...",
      "plan": "1. Cardiology consult STAT\n2. Serial troponins q6h..."
    },
    "modelName": "llama-3.1-70b-instruct",
    "version": 1
  },
  "priorAuthorization": {
    "text": "Dear [Insurance Payer],\nThis letter is to request prior authorization...",
    "procedureCodes": ["93458"],
    "diagnosisCodes": ["I20.0"],
    "modelName": "llama-3.1-70b-instruct",
    "version": 1
  },
  "referral": {
    "specialty": "Cardiology",
    "urgency": "URGENT",
    "reason": "Suspected ACS/NSTEMI — elevated troponin, cardiomegaly, chest pain",
    "suggestedDate": "2026-02-28",
    "preferredProvider": null
  }
}
```

---

### `POST /encounters/{encounterId}/care-package/approve`

Physician approves/edits/rejects the AI care package. Triggers FHIR write and RLHF feedback.

**Request:**

```json
{
  "physicianId": "uuid",
  "idempotencyKey": "uuid",
  "approvalItems": {
    "soapNote": {
      "action": "edited_minor",
      "finalContent": "S: 67-year-old male...\nO: ...\n[Edited by physician]"
    },
    "priorAuth": {
      "action": "approved",
      "finalContent": null
    },
    "differentialDiagnosis": {
      "action": "approved",
      "selectedRank": 1,
      "selectedIcdCode": "I20.0"
    },
    "referral": {
      "action": "approved",
      "modifications": { "urgency": "STAT" }
    },
    "drugInteractions": {
      "action": "approved"
    }
  },
  "physicianNotes": "Upgraded referral to STAT given worsening troponin trend.",
  "signature": "Dr. Jane Smith, MD — NPI: 1234567890",
  "signedAt": "2026-02-28T10:25:17Z"
}
```

**Response 200:**

```json
{
  "carePlanId": "uuid",
  "status": "approved",
  "fhirDocumentRefId": "healthlake-doc-ref-uuid",
  "fhirServiceRequestId": "healthlake-svc-req-uuid",
  "approvedAt": "2026-02-28T10:25:17Z",
  "rlhfFeedbackQueued": true,
  "rlhfFeedbackCount": 1,
  "auditLogId": "uuid"
}
```

---

### `POST /encounters/{encounterId}/care-package/reject`

Physician rejects entire care package and requests re-generation.

**Request:**

```json
{
  "physicianId": "uuid",
  "rejectionReason": "factually_incorrect",
  "rejectionNotes": "Risk score seems too high — patient has no cardiac history.",
  "requestRegeneration": true
}
```

**Response 200:**

```json
{
  "status": "rejected",
  "newSessionId": "uuid",
  "message": "Care package rejected. New AI session initiated.",
  "estimatedCompletionSeconds": 46
}
```

---

### `GET /care-plans/{carePlanId}`

Fetch a specific finalized care plan.

**Response 200:** Care plan object with all fields including `approvedAt`, `fhirDocumentRefId`, `editHistory`.

---

## 8. REST API — Recommendations

### `PATCH /recommendations/{recommendationId}`

Update physician action on a single recommendation (granular approve/reject).

**Request:**

```json
{
  "physicianAction": "edited_minor",
  "finalContent": "Updated recommendation text",
  "physicianNotes": "Adjusted for patient's renal function"
}
```

**Response 200:** Updated recommendation object.

---

## 9. REST API — Analytics (Admin)

### `GET /analytics/sessions`

Session volume and performance metrics. Admin role only.

**Query Params:** `from`, `to`, `department`, `groupBy` (day|week|month)

**Response 200:**

```json
{
  "period": { "from": "2026-02-01", "to": "2026-02-28" },
  "summary": {
    "totalSessions": 847,
    "avgLatencyMs": 43200,
    "p95LatencyMs": 61400,
    "approvalRate": 0.94,
    "editRate": 0.31,
    "rejectionRate": 0.06
  },
  "byDay": [
    { "date": "2026-02-28", "sessions": 38, "avgLatencyMs": 44100, "approvalRate": 0.97 }
  ]
}
```

---

### `GET /analytics/models`

ML model performance metrics. Admin role only.

**Response 200:**

```json
{
  "models": [
    {
      "modelName": "xgboost-risk-v2.1",
      "endpointName": "medimind-risk-xgboost-v2",
      "aucScore": 0.884,
      "precision": 0.81,
      "recall": 0.79,
      "avgLatencyMs": 42,
      "p99LatencyMs": 89,
      "invocations24h": 384,
      "errorRate": 0.001,
      "lastRetrainedAt": "2026-02-01T00:00:00Z",
      "dataDriftStatus": "stable",
      "nextScheduledRetrainAt": "2026-03-01T00:00:00Z"
    }
  ]
}
```

---

### `GET /analytics/rlhf`

RLHF feedback summary for model improvement tracking. Admin role only.

**Response 200:**

```json
{
  "period": "last_30_days",
  "byType": [
    {
      "type": "differential_diagnosis",
      "totalReviewed": 412,
      "approved": 367,
      "editedMinor": 38,
      "editedMajor": 4,
      "rejected": 3,
      "approvalRate": 0.891
    }
  ],
  "unprocessedFeedbackCount": 124,
  "lastBatchProcessedAt": "2026-02-27T02:00:00Z"
}
```

---

## 10. WebSocket API — Real-time Events

**Endpoint:** `wss://ws.medimind.health/v1`  
**Auth:** `?token=<cognito-jwt>` query param  
**Protocol:** JSON messages

### Connection Lifecycle

```
Client → Server: Connect (token in query param)
Server → Client: {"type": "connection.established", "userId": "uuid", "timestamp": "..."}
Client → Server: {"type": "session.subscribe", "sessionId": "uuid"}
Server → Client: [session updates stream]
Client → Server: {"type": "ping"}
Server → Client: {"type": "pong"}
Client → Server: Disconnect
```

### Server → Client Messages

#### `session.update`
```json
{
  "type": "session.update",
  "sessionId": "uuid",
  "encounterId": "uuid",
  "data": {
    "stage": "diagnosis_running",
    "progress": 60,
    "currentStep": "Searching PubMed medical literature (RAG)...",
    "elapsedMs": 22100,
    "estimatedRemainingMs": 15000
  },
  "timestamp": "2026-02-28T10:22:30Z"
}
```

#### `session.completed`
```json
{
  "type": "session.completed",
  "sessionId": "uuid",
  "encounterId": "uuid",
  "data": {
    "totalLatencyMs": 44210,
    "riskLevel": "HIGH",
    "riskScore": 0.87,
    "topDiagnosis": "Unstable Angina",
    "drugWarningCount": 1,
    "hasCriticalWarning": false,
    "requiresAction": true
  },
  "timestamp": "2026-02-28T10:22:44Z"
}
```

#### `session.error`
```json
{
  "type": "session.error",
  "sessionId": "uuid",
  "data": {
    "errorCode": "NIM_TIMEOUT",
    "message": "LLM inference timed out after 30 seconds",
    "canRetry": true,
    "stage": "diagnosis"
  },
  "timestamp": "2026-02-28T10:22:44Z"
}
```

#### `alert.urgent`
```json
{
  "type": "alert.urgent",
  "encounterId": "uuid",
  "data": {
    "alertType": "CRITICAL_DRUG_INTERACTION",
    "severity": "CRITICAL",
    "message": "STAT: Critical drug interaction detected — immediate physician review required",
    "details": { "drug1": "Warfarin", "drug2": "Aspirin", "recommendation": "..." },
    "requiresAcknowledgment": true
  },
  "timestamp": "2026-02-28T10:22:44Z"
}
```

#### `queue.updated`
```json
{
  "type": "queue.updated",
  "data": {
    "action": "add",
    "encounterId": "uuid",
    "riskScore": 0.87,
    "riskLevel": "HIGH",
    "chiefComplaint": "Chest pain",
    "department": "Emergency Medicine",
    "admittedAt": "2026-02-28T10:20:00Z"
  },
  "timestamp": "2026-02-28T10:22:44Z"
}
```

### Client → Server Messages

#### `session.subscribe`
```json
{ "type": "session.subscribe", "sessionId": "uuid" }
```

#### `session.unsubscribe`
```json
{ "type": "session.unsubscribe", "sessionId": "uuid" }
```

#### `alert.acknowledge`
```json
{ "type": "alert.acknowledge", "alertId": "uuid", "acknowledgedBy": "uuid" }
```

---

## 11. Agent Tool Contracts (Internal)

These are the Lambda function interfaces exposed to NVIDIA AgentIQ as tools.

### `query_fhir_patient`

```typescript
// Input
interface QueryFhirPatientInput {
  patientId: string;       // Internal UUID (looked up to FHIR ID)
  yearsBack?: number;      // Default: 5
  resourceTypes?: string[]; // Default: all. Options: Patient,Encounter,Observation,Condition,MedicationRequest,DiagnosticReport,AllergyIntolerance
}

// Output
interface QueryFhirPatientOutput {
  fhirPatientId: string;
  age: number;
  gender: string;
  conditions: { icd10: string; display: string; onsetDate: string; status: string; }[];
  medications: { rxnorm: string; display: string; dose: string; frequency: string; }[];
  allergies: { substance: string; criticality: string; reaction: string; }[];
  recentLabs: { loincCode: string; display: string; value: number; unit: string; isAbnormal: boolean; collectedAt: string; }[];
  recentEncounters: { date: string; type: string; department: string; diagnosis: string; }[];
  radiologyReports: { reportId: string; date: string; type: string; text: string; }[];
  recordCount: number;
  yearsOfHistory: number;
}
```

### `run_risk_model`

```typescript
interface RunRiskModelInput {
  patientFeatures: {
    age: number;
    gender: string;
    diabetes: boolean;
    hypertension: boolean;
    ckd: boolean;
    heartFailure: boolean;
    priorAdmissions12mo: number;
    numMedications: number;
    numIcdCodes: number;
    bmi?: number;
    systolicBpLatest?: number;
    heartRateLatest?: number;
    troponinILatest?: number;
    bnpLatest?: number;
    creatinineLatest?: number;
  };
}

interface RunRiskModelOutput {
  riskScore: number;           // 0.0 – 1.0
  riskLevel: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
  topFactors: { feature: string; shapValue: number; displayName: string; }[];
  modelVersion: string;
  latencyMs: number;
}
```

### `search_pubmed_rag`

```typescript
interface SearchPubmedRagInput {
  query: string;             // Clinical query string
  icdCodes?: string[];       // To narrow embedding search
  topK?: number;             // Default: 5
  minRelevance?: number;     // Default: 0.7
}

interface SearchPubmedRagOutput {
  results: {
    docId: string;
    pmid?: string;
    title: string;
    snippet: string;
    relevanceScore: number;
    publicationDate: string;
    evidenceLevel: string;
    icdCodes: string[];
  }[];
  queryEmbeddingLatencyMs: number;
  searchLatencyMs: number;
}
```

### `check_drug_interactions`

```typescript
interface CheckDrugInteractionsInput {
  currentMedications: string[];  // RxNorm codes
  newDrug?: string;              // RxNorm code (optional — checks all combos if null)
  patientContext?: {
    renalFunction: "normal" | "impaired" | "severe";
    hepaticFunction: "normal" | "impaired";
    age: number;
  };
}

interface CheckDrugInteractionsOutput {
  interactions: {
    drug1Rxnorm: string; drug1Name: string;
    drug2Rxnorm: string; drug2Name: string;
    severity: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
    mechanism: string;
    recommendation: string;
    evidenceLevel: string;
  }[];
  safeToAdminister: boolean;
  hasCriticalInteraction: boolean;
  modelVersion: string;
  latencyMs: number;
}
```

### `scan_radiology_reports`

```typescript
interface ScanRadiologyReportsInput {
  reportTexts: { reportId: string; text: string; loincCode: string; reportDate: string; }[];
}

interface ScanRadiologyReportsOutput {
  findings: {
    reportId: string;
    finding: string;
    severity: "NORMAL" | "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
    category: string;
    snomedCode?: string;
    confidence: number;
    requiresFollowup: boolean;
  }[];
  overallSeverity: string;
  hasCriticalFinding: boolean;
  modelVersion: string;
}
```

### `notify_physician`

```typescript
interface NotifyPhysicianInput {
  physicianId: string;
  encounterId: string;
  sessionId: string;
  notificationType: "session_complete" | "critical_alert" | "care_plan_update";
  title: string;
  message: string;
  priority: "normal" | "high" | "critical";
  metadata?: Record<string, unknown>;
}

interface NotifyPhysicianOutput {
  notificationId: string;
  deliveredVia: ("websocket" | "sns" | "push")[];
  deliveredAt: string;
}
```

---

## 12. SageMaker Endpoint Contracts

### Risk Stratification: `medimind-risk-xgboost-v2`

```
Method: POST
Content-Type: application/json
Endpoint ARN: arn:aws:sagemaker:us-east-1:ACCOUNT:endpoint/medimind-risk-xgboost-v2
```

**Request:**
```json
{
  "age": 67, "gender_encoded": 1, "diabetes": 1, "hypertension": 1,
  "ckd": 0, "heart_failure": 0, "prior_admissions_12mo": 2,
  "prior_admissions_6mo": 1, "num_medications": 6, "num_icd_codes": 3,
  "bmi": 28.4, "systolic_bp_latest": 158, "diastolic_bp_latest": 94,
  "heart_rate_latest": 102, "troponin_i_latest": 0.45,
  "bnp_latest": 380.0, "creatinine_latest": 1.1
}
```

**Response:**
```json
{
  "risk_score": 0.87,
  "risk_level": "HIGH",
  "top_features": [
    { "feature": "troponin_i_latest", "shap_value": 0.312, "direction": "positive" }
  ],
  "model_version": "xgboost-risk-v2.1",
  "model_checksum": "sha256:abc123...",
  "inference_latency_ms": 42
}
```

---

### BioBERT Radiology: `medimind-biobert-radiology-v1`

**Request:**
```json
{
  "report_text": "PA and lateral chest radiograph...",
  "report_date": "2026-02-28",
  "loinc_code": "24627-2",
  "report_id": "fhir-diag-report-uuid"
}
```

**Response:**
```json
{
  "findings": [
    { "finding": "Mild cardiomegaly", "severity": "MODERATE", "category": "cardiac",
      "confidence": 0.94, "snomed_code": "8186001", "requires_followup": true }
  ],
  "overall_severity": "MODERATE",
  "requires_followup": true,
  "model_version": "bioBERT-radiology-v1.3",
  "inference_latency_ms": 285
}
```

---

### Drug Interaction: `medimind-drug-interaction-v1`

**Request:**
```json
{
  "rxnorm_codes": ["6809", "29046"],
  "new_drug_rxnorm": "19537",
  "patient_context": { "renal_function": "normal", "hepatic_function": "normal", "age": 67 }
}
```

**Response:**
```json
{
  "interactions": [
    { "drug1_rxnorm": "6809", "drug1_name": "Metformin",
      "drug2_rxnorm": "19537", "drug2_name": "Iodinated Contrast",
      "severity": "HIGH", "mechanism": "...", "recommendation": "...",
      "evidence_level": "A", "confidence": 0.97 }
  ],
  "safe_to_administer": false,
  "has_critical_interaction": false,
  "model_version": "drug-interaction-pytorch-v1.2",
  "inference_latency_ms": 58
}
```

---

## 13. NVIDIA NIM LLM Contracts

**Base URL:** Internal NIM service (EKS): `http://nim.medimind.internal/v1`

### Differential Diagnosis — Meditron-70B

```json
{
  "model": "meditron-70b",
  "messages": [
    {
      "role": "system",
      "content": "You are a board-certified internal medicine physician. Generate evidence-based differential diagnoses. Always return structured JSON only. Never fabricate citations or PMIDs. If unsure, express uncertainty in the confidence score."
    },
    {
      "role": "user",
      "content": "Generate top 3 differential diagnoses for:\n{{PATIENT_CONTEXT_JSON}}\nReturn JSON matching schema: {differentials:[{rank,icd10,diagnosis,confidence,rationale,supporting_pmids}]}"
    }
  ],
  "max_tokens": 1024,
  "temperature": 0.1,
  "top_p": 0.9,
  "response_format": { "type": "json_object" },
  "seed": 42
}
```

### SOAP Note Generation — Llama 3.1 70B

```json
{
  "model": "llama-3.1-70b-instruct",
  "messages": [
    {
      "role": "system",
      "content": "You are a clinical documentation specialist. Generate a structured SOAP note. Use standard medical terminology. Be precise and factual. Do not include information not provided. Return JSON only matching schema: {soap_note:{subjective,objective,assessment,plan}}"
    },
    {
      "role": "user",
      "content": "Generate SOAP note:\n{{ENCOUNTER_CONTEXT_JSON}}"
    }
  ],
  "max_tokens": 1500,
  "temperature": 0.05,
  "response_format": { "type": "json_object" }
}
```

### Prior Authorization Letter — Llama 3.1 70B

```json
{
  "model": "llama-3.1-70b-instruct",
  "messages": [
    {
      "role": "system",
      "content": "You are a clinical documentation specialist drafting a prior authorization letter. Be factual, cite diagnosis codes and procedure codes. Return JSON: {prior_auth_text, procedure_codes:[], diagnosis_codes:[]}"
    },
    {
      "role": "user",
      "content": "Draft prior auth letter:\nPayer: {{PAYER_NAME}}\nProcedure: {{PROCEDURE}}\nDiagnosis: {{DIAGNOSIS}}\nPatient History: {{HISTORY_SUMMARY}}\nInsurance Policy Excerpt: {{RAG_CONTEXT}}"
    }
  ],
  "max_tokens": 1200,
  "temperature": 0.05,
  "response_format": { "type": "json_object" }
}
```

### NeMo Guardrails Config

```yaml
# guardrails.yaml — applied to ALL NIM calls
models:
  - type: main
    engine: nim
    model: llama-3.1-70b-instruct

rails:
  input:
    flows:
      - check pii in input
      - check phi in input
      - check harmful medical advice request

  output:
    flows:
      - check factual grounding
      - check hallucination risk
      - check pii in output

define flow check pii in input
  user ...
  $has_pii = execute detect_pii(text=$user_message)
  if $has_pii
    bot refuse pii input
    stop

define bot refuse pii input
  "I detected potential PHI in the input. Please de-identify before processing."
```

---

## 14. EventBridge Event Contracts

**Event Bus:** `medimind-prod`  
**Schema Registry:** `medimind-prod-schemas`

### `medimind.encounter.admitted`

```json
{
  "version": "0",
  "id": "uuid",
  "source": "medimind.healthlake-bridge",
  "account": "123456789012",
  "time": "2026-02-28T09:30:00Z",
  "region": "us-east-1",
  "detail-type": "medimind.encounter.admitted",
  "detail": {
    "schemaVersion": "1.0",
    "fhirEncounterId": "string",
    "fhirPatientId": "string",
    "internalEncounterId": "uuid",
    "internalPatientId": "uuid",
    "encounterType": "emergency",
    "priority": "stat",
    "department": "Emergency Medicine",
    "admittedAt": "2026-02-28T09:30:00Z",
    "assignedPhysicianId": "uuid"
  }
}
```

### `medimind.session.stage.updated`

```json
{
  "detail-type": "medimind.session.stage.updated",
  "detail": {
    "schemaVersion": "1.0",
    "sessionId": "uuid",
    "encounterId": "uuid",
    "previousStage": "triage_running",
    "currentStage": "triage_completed",
    "stageDurationMs": 8200,
    "updatedAt": "2026-02-28T10:22:10Z"
  }
}
```

### `medimind.session.completed`

```json
{
  "detail-type": "medimind.session.completed",
  "detail": {
    "schemaVersion": "1.0",
    "sessionId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "assignedPhysicianId": "uuid",
    "totalLatencyMs": 44210,
    "riskScore": 0.87,
    "riskLevel": "HIGH",
    "hasCriticalDrugInteraction": false,
    "topDiagnosis": "Unstable Angina",
    "status": "awaiting_review",
    "completedAt": "2026-02-28T10:22:44Z"
  }
}
```

### `medimind.careplan.approved`

```json
{
  "detail-type": "medimind.careplan.approved",
  "detail": {
    "schemaVersion": "1.0",
    "carePlanId": "uuid",
    "sessionId": "uuid",
    "encounterId": "uuid",
    "approvedBy": "uuid",
    "approvedAt": "2026-02-28T10:25:17Z",
    "fhirDocumentRefId": "string",
    "rlhfFeedbackCount": 1,
    "editTypes": ["edited_minor"]
  }
}
```

### `medimind.alert.critical`

```json
{
  "detail-type": "medimind.alert.critical",
  "detail": {
    "schemaVersion": "1.0",
    "alertId": "uuid",
    "encounterId": "uuid",
    "patientId": "uuid",
    "alertType": "CRITICAL_DRUG_INTERACTION",
    "severity": "CRITICAL",
    "message": "Critical drug interaction requiring immediate physician review",
    "metadata": {},
    "generatedAt": "2026-02-28T10:22:10Z"
  }
}
```

---

## 15. FHIR Resource Contracts

### DocumentReference (AI-Assisted SOAP Note)

```json
{
  "resourceType": "DocumentReference",
  "id": "generated-by-healthlake",
  "status": "current",
  "docStatus": "final",
  "type": {
    "coding": [{ "system": "http://loinc.org", "code": "11506-3", "display": "Progress note" }]
  },
  "subject": { "reference": "Patient/{{fhirPatientId}}" },
  "date": "2026-02-28T10:25:17Z",
  "author": [{ "reference": "Practitioner/{{physicianNpi}}", "display": "{{physicianName}}" }],
  "description": "AI-Assisted Clinical Note — MediMind v1.0",
  "content": [{
    "attachment": {
      "contentType": "text/plain",
      "data": "{{base64EncodedSoapNote}}",
      "title": "SOAP Note"
    }
  }],
  "context": {
    "encounter": [{ "reference": "Encounter/{{fhirEncounterId}}" }]
  },
  "extension": [
    { "url": "https://medimind.health/fhir/extension/ai-session-id",   "valueString": "{{sessionId}}" },
    { "url": "https://medimind.health/fhir/extension/ai-assisted",      "valueBoolean": true },
    { "url": "https://medimind.health/fhir/extension/ai-model",         "valueString": "llama-3.1-70b-instruct" },
    { "url": "https://medimind.health/fhir/extension/physician-edited",  "valueBoolean": true }
  ]
}
```

### ServiceRequest (Referral Order)

```json
{
  "resourceType": "ServiceRequest",
  "status": "active",
  "intent": "order",
  "priority": "urgent",
  "code": {
    "coding": [{ "system": "http://snomed.info/sct", "code": "3457005", "display": "Patient referral" }]
  },
  "subject": { "reference": "Patient/{{fhirPatientId}}" },
  "encounter": { "reference": "Encounter/{{fhirEncounterId}}" },
  "requester": { "reference": "Practitioner/{{physicianNpi}}" },
  "performer": [{ "display": "Cardiology Department" }],
  "reasonCode": [{ "coding": [{ "system": "http://hl7.org/fhir/sid/icd-10-cm", "code": "I20.0", "display": "Unstable Angina" }] }],
  "note": [{ "text": "Urgent cardiology consult for suspected ACS — AI-flagged, physician confirmed." }]
}
```

---

## 16. Webhook Contracts (Outbound)

For EHR systems that need callbacks when care plans are finalized.

**Webhook URL:** Configured per hospital integration  
**Method:** POST  
**Auth:** HMAC-SHA256 signature in `X-MediMind-Signature` header

### `care_plan.finalized`

```json
{
  "event": "care_plan.finalized",
  "version": "1.0",
  "timestamp": "2026-02-28T10:25:17Z",
  "organizationId": "hospital-uuid",
  "data": {
    "encounterId": "uuid",
    "fhirEncounterId": "string",
    "fhirPatientId": "string",
    "fhirDocumentRefId": "string",
    "approvedBy": "physician-npi",
    "approvedAt": "2026-02-28T10:25:17Z",
    "primaryDiagnosis": "I20.0",
    "referralCreated": true,
    "priorAuthSubmitted": false
  }
}
```

---

## 17. Rate Limits & Quotas

| Endpoint Group | Rate Limit | Burst | Notes |
|---|---|---|---|
| `GET /encounters*` | 100 req/min | 200 | Per user |
| `GET /care-package` | 60 req/min | 120 | Per user |
| `POST /approve` | 30 req/min | 60 | Per user — includes FHIR write |
| `POST /reject` | 10 req/min | 20 | Per user |
| `GET /analytics/*` | 20 req/min | 40 | Admin only |
| WebSocket connections | 5 concurrent | — | Per user |
| Agent session triggers | 50/min | 100 | Per org (via SQS) |
| NIM LLM calls | 20 req/min | 40 | Per NIM pod |
| SageMaker endpoints | 100 req/min | 200 | Per endpoint |
