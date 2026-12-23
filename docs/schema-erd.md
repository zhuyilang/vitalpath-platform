# VitalPath Database Schema & ERD

## Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ ASSESSMENT_SESSIONS : "starts"
    USERS ||--o{ ASSESSMENT_RESULTS : "owns"
    USERS ||--o| SUBSCRIPTIONS : "has_current"
    USERS ||--o{ PAYMENT_TRANSACTIONS : "makes"
    ASSESSMENT_SESSIONS ||--o{ ASSESSMENT_STEP_ANSWERS : "records_steps"
    ASSESSMENT_SESSIONS ||--o| ASSESSMENT_RESULTS : "produces"
    ASSESSMENT_SESSIONS ||--o{ PAYMENT_TRANSACTIONS : "attributed_to"

    USERS {
        string id PK
        string anonymous_token UK "Anonymous browser/session identity"
        string email UK "Optional captured email"
        SubscriptionStatus subscription_status "FREE | ACTIVE | EXPIRED | CANCELED"
        datetime created_at
        datetime updated_at
    }

    ASSESSMENT_SESSIONS {
        string id PK
        string user_id FK
        AssessmentStatus status "IN_PROGRESS | COMPLETED"
        string current_step
        string[] completed_steps
        Gender gender "Nullable until step saved"
        FitnessGoal goal
        int age
        float height_cm
        float weight_kg
        float target_weight_kg
        ExerciseFrequency exercise_frequency
        jsonb extra_metadata "Extensible funnel/lifestyle/UTM fields"
        int version "Optimistic lock counter"
        datetime started_at
        datetime completed_at
        datetime updated_at
    }

    ASSESSMENT_STEP_ANSWERS {
        string id PK
        string session_id FK
        string step_key "Unique with session_id"
        jsonb payload "Sanitized step snapshot"
        int revision "Increments on re-submission"
        datetime answered_at
        datetime updated_at
    }

    ASSESSMENT_RESULTS {
        string id PK
        string session_id FK,UK
        string user_id FK
        string algorithm_version
        float bmi
        BmiCategory bmi_category
        int bmr_kcal "Protected paid field"
        int tdee_kcal "Protected paid field"
        int recommended_calories "Protected paid field"
        int daily_calorie_delta "Protected paid field"
        float weekly_weight_change_kg "Protected paid field"
        int estimated_weeks "Protected paid field"
        datetime target_date "Protected paid field"
        jsonb forecast_curve "Protected paid field"
        jsonb macro_plan "Protected paid field"
        jsonb action_plan "Protected paid field"
        string[] warnings
        datetime calculated_at
        datetime updated_at
    }

    SUBSCRIPTIONS {
        string id PK
        string user_id FK,UK
        SubscriptionStatus status "FREE | ACTIVE | EXPIRED | CANCELED"
        string plan_code "monthly_pro | quarterly_pro | annual_pro"
        datetime started_at
        datetime expires_at "Enforced at read time by SubscriptionService"
        datetime created_at
        datetime updated_at
    }

    PAYMENT_TRANSACTIONS {
        string id PK
        string user_id FK
        string session_id FK
        string idempotency_key UK "Prevents double-processing callbacks"
        int amount_cents
        string currency
        string plan_code
        string provider
        PaymentStatus status "PENDING | SUCCEEDED | FAILED | REFUNDED"
        datetime paid_at
        jsonb raw_payload
        datetime created_at
    }
```

## Modeling Highlights

1. **Typed Core Columns + JSONB Extension (`assessment_sessions`)**: Core biometric fields (`age`, `height_cm`, `weight_kg`, `target_weight_kg`, enums) use strongly typed PostgreSQL columns for indexing, analytics, and strict integrity, while marketing/experimentation attributes (`flow=2117`, unit preference, sleep/stress) live in `extra_metadata` JSONB without requiring schema migrations for funnel A/B tests.
2. **Normalized Step Audit Table (`assessment_step_answers`)**: Unique index `(session_id, step_key)` guarantees idempotent re-submissions, out-of-order step saving, revision tracking, and prevents lost updates under concurrent multi-step requests.
3. **Optimistic Locking (`version`)**: Supports atomic `WHERE id = ? AND version = ?` updates to detect stale concurrent tabs cleanly (`409 Conflict`).
4. **Transactional Subscription & Payment Ledger (`subscriptions` + `payment_transactions`)**: Separates current subscription state from append-only payment history, protected by a unique `idempotency_key` constraint.
