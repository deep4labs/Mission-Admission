-- Review and run only on approved database. No existing objects modified.
BEGIN;
CREATE SCHEMA aarohi;
REVOKE ALL ON SCHEMA aarohi FROM PUBLIC, anon, authenticated;
CREATE TABLE aarohi.sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 consent_to_store boolean NOT NULL CHECK (consent_to_store)
);
CREATE TABLE aarohi.messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 session_id uuid NOT NULL REFERENCES aarohi.sessions(id) ON DELETE CASCADE,
 role text NOT NULL CHECK (role IN ('user','model')),
 content text NOT NULL CHECK (length(content) <= 4000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON aarohi.messages(session_id,id);
CREATE TABLE aarohi.school_leads (
 call_id text PRIMARY KEY,
 school_name text NOT NULL,
 language text NOT NULL CHECK (language IN ('Hindi','Hinglish','English')),
 parent_name text NOT NULL,
 phone text NOT NULL,
 student_class text NOT NULL,
 locality text NOT NULL,
 tour_booked boolean NOT NULL DEFAULT false,
 tour_date_time timestamptz,
 faq_topic text NOT NULL,
 escalation_needed boolean NOT NULL,
 summary text NOT NULL,
 consent_to_store boolean NOT NULL CHECK (consent_to_store),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (NOT tour_booked OR tour_date_time IS NOT NULL)
);
CREATE TABLE aarohi.knowledge_base (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 school_name text NOT NULL, question text NOT NULL, answer text NOT NULL,
 source text NOT NULL, verified_at timestamptz
);
ALTER TABLE aarohi.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE aarohi.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE aarohi.school_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE aarohi.knowledge_base ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA aarohi FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA aarohi FROM PUBLIC, anon, authenticated;
-- No public policies or runtime grants until restricted backend identity is configured.
COMMIT;
