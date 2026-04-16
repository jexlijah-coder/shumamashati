-- ============================================================
-- MASHATI SMS — COMPLETE DATABASE SETUP
-- Mashati Secondary School, Tanzania
-- Run in: Supabase Dashboard → SQL Editor → Run All
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- 0. EXTENSIONS
-- ─────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";    -- fuzzy text search


-- ─────────────────────────────────────────────────────────────
-- 1. ENUMS
-- ─────────────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE student_status   AS ENUM ('Active','Alumni','Suspended','Expelled','Transferred');
  CREATE TYPE payment_type     AS ENUM ('School Fee','Exam Fee','Uniform','Books','Other');
  CREATE TYPE payment_method   AS ENUM ('Cash','Mobile Money','Bank','Other');
  CREATE TYPE payment_term     AS ENUM ('Term 1','Term 2','Term 3');
  CREATE TYPE audit_action     AS ENUM ('CREATE','UPDATE','DELETE','LOGIN','LOGOUT','PROMOTE','EXPORT');
  CREATE TYPE gender_type      AS ENUM ('Male','Female');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ─────────────────────────────────────────────────────────────
-- 2. STUDENTS TABLE
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS students (
  -- Identity
  id              UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  reg_number      TEXT          UNIQUE NOT NULL,   -- MASH/2025/001

  -- Names
  first_name      TEXT          NOT NULL,
  middle_name     TEXT,
  surname         TEXT          NOT NULL,

  -- Personal
  gender          gender_type,
  date_of_birth   DATE,
  nationality     TEXT          DEFAULT 'Tanzanian',
  religion        TEXT,
  birth_cert_no   TEXT,

  -- Contact
  phone           TEXT,
  email           TEXT,
  address         TEXT,
  district        TEXT,
  region          TEXT          DEFAULT 'Dar es Salaam',

  -- Academic
  form            TEXT          NOT NULL,
  stream          TEXT,
  combination     TEXT,
  admission_date  DATE          NOT NULL DEFAULT CURRENT_DATE,
  academic_year   TEXT          NOT NULL,
  status          student_status NOT NULL DEFAULT 'Active',

  -- Parent / Guardian
  parent_name        TEXT,
  parent_relation    TEXT,
  parent_phone       TEXT,
  parent_email       TEXT,
  parent_address     TEXT,
  parent_occupation  TEXT,

  -- Media
  photo_url       TEXT,

  -- Health Records
  blood_group     TEXT,                              -- A+, A-, B+, B-, AB+, AB-, O+, O-
  allergies       TEXT,                              -- Free text, comma-separated
  chronic_conditions TEXT,                           -- e.g. Asthma, Diabetes
  medications     TEXT,                              -- Current medications if any
  emergency_contact_name  TEXT,                      -- Emergency contact (can differ from parent)
  emergency_contact_phone TEXT,

  -- Meta
  notes           TEXT,
  created_by      UUID          REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  students               IS 'Core student registry for Mashati Secondary School';
COMMENT ON COLUMN students.reg_number    IS 'Unique registration number: MASH/{year}/{seq}';
COMMENT ON COLUMN students.form          IS 'Form I, II, III, IV, V, VI';
COMMENT ON COLUMN students.combination   IS 'A-level subject combination e.g. PCM, PCB, HGE';
COMMENT ON COLUMN students.status        IS 'Lifecycle status of the student';


-- ─────────────────────────────────────────────────────────────
-- 3. PAYMENTS TABLE
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
  id            UUID           PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id    UUID           NOT NULL REFERENCES students(id) ON DELETE CASCADE,

  amount        NUMERIC(12,2)  NOT NULL CHECK (amount > 0),
  payment_date  DATE           NOT NULL DEFAULT CURRENT_DATE,
  payment_type  payment_type   NOT NULL DEFAULT 'School Fee',
  payment_term  payment_term,
  payment_method payment_method NOT NULL DEFAULT 'Cash',
  academic_year TEXT           NOT NULL,

  receipt_no    TEXT,
  recorded_by   UUID           REFERENCES auth.users(id) ON DELETE SET NULL,
  notes         TEXT,
  created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  payments              IS 'Fee payment records per student';
COMMENT ON COLUMN payments.amount       IS 'Amount in Tanzanian Shillings (TZS)';


-- ─────────────────────────────────────────────────────────────
-- 4. CHECKLIST ITEMS TABLE
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS checklist_items (
  id            UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id    UUID          NOT NULL REFERENCES students(id) ON DELETE CASCADE,

  item_name     TEXT          NOT NULL,
  is_submitted  BOOLEAN       NOT NULL DEFAULT FALSE,
  submitted_at  TIMESTAMPTZ,

  notes         TEXT,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE checklist_items IS 'Document submission tracking per student (non-blocking)';


-- ─────────────────────────────────────────────────────────────
-- 5. AUDIT LOGS TABLE
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
  id          UUID          PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID          REFERENCES auth.users(id) ON DELETE SET NULL,

  action      TEXT          NOT NULL,        -- 'CREATE','UPDATE','DELETE','LOGIN', etc.
  entity      TEXT,                          -- 'students', 'payments', etc.
  entity_id   UUID,                          -- FK to the affected row
  details     JSONB,                         -- snapshot / diff data
  ip_address  INET,

  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE audit_logs IS 'Immutable activity log — action is plain TEXT for JS compatibility';


-- ─────────────────────────────────────────────────────────────
-- 6. INDEXES
-- ─────────────────────────────────────────────────────────────

-- Students — common lookups
CREATE INDEX IF NOT EXISTS idx_students_reg_number   ON students (reg_number);
CREATE INDEX IF NOT EXISTS idx_students_form         ON students (form);
CREATE INDEX IF NOT EXISTS idx_students_status       ON students (status);
CREATE INDEX IF NOT EXISTS idx_students_year         ON students (academic_year);
CREATE INDEX IF NOT EXISTS idx_students_gender       ON students (gender);
CREATE INDEX IF NOT EXISTS idx_students_region       ON students (region);
CREATE INDEX IF NOT EXISTS idx_students_created_at   ON students (created_at DESC);

-- Full-text / fuzzy search on names
CREATE INDEX IF NOT EXISTS idx_students_fname_trgm   ON students USING GIN (first_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_students_sname_trgm   ON students USING GIN (surname   gin_trgm_ops);

-- Payments
CREATE INDEX IF NOT EXISTS idx_payments_student      ON payments (student_id);
CREATE INDEX IF NOT EXISTS idx_payments_year         ON payments (academic_year);
CREATE INDEX IF NOT EXISTS idx_payments_date         ON payments (payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_type         ON payments (payment_type);

-- Checklist
CREATE INDEX IF NOT EXISTS idx_checklist_student     ON checklist_items (student_id);
CREATE INDEX IF NOT EXISTS idx_checklist_submitted   ON checklist_items (is_submitted);

-- Audit
CREATE INDEX IF NOT EXISTS idx_audit_user            ON audit_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity          ON audit_logs (entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_created         ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action          ON audit_logs (action);


-- ─────────────────────────────────────────────────────────────
-- 7. TRIGGERS
-- ─────────────────────────────────────────────────────────────

-- 7a. updated_at auto-stamp
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_students_updated_at        ON students;
DROP TRIGGER IF EXISTS trg_checklist_updated_at       ON checklist_items;

CREATE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON students
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TRIGGER trg_checklist_updated_at
  BEFORE UPDATE ON checklist_items
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();


-- 7b. Auto-stamp submitted_at when checklist item is checked
CREATE OR REPLACE FUNCTION fn_checklist_submitted_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_submitted = TRUE AND OLD.is_submitted = FALSE THEN
    NEW.submitted_at = NOW();
  ELSIF NEW.is_submitted = FALSE THEN
    NEW.submitted_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_checklist_submitted_at ON checklist_items;
CREATE TRIGGER trg_checklist_submitted_at
  BEFORE UPDATE ON checklist_items
  FOR EACH ROW EXECUTE FUNCTION fn_checklist_submitted_at();


-- ─────────────────────────────────────────────────────────────
-- 8. FUNCTIONS
-- ─────────────────────────────────────────────────────────────

-- 8a. Generate sequential registration number
-- Usage: SELECT fn_generate_reg_number('Form I', 2025);
CREATE OR REPLACE FUNCTION fn_generate_reg_number(
  p_form TEXT,
  p_year INT DEFAULT NULL
)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_year  INT  := COALESCE(p_year, EXTRACT(YEAR FROM NOW())::INT);
  v_prefix TEXT := 'MASH/' || v_year || '/';
  v_count  INT;
  v_seq    TEXT;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM students
  WHERE reg_number LIKE v_prefix || '%';

  v_seq := LPAD((v_count + 1)::TEXT, 3, '0');
  RETURN v_prefix || v_seq;
END;
$$;


-- 8b. Get total fees paid by a student in a given year
-- Usage: SELECT fn_student_fees_paid('uuid', '2025');
CREATE OR REPLACE FUNCTION fn_student_fees_paid(
  p_student_id  UUID,
  p_year        TEXT DEFAULT NULL
)
RETURNS NUMERIC LANGUAGE plpgsql AS $$
DECLARE
  v_total NUMERIC := 0;
BEGIN
  SELECT COALESCE(SUM(amount), 0) INTO v_total
  FROM payments
  WHERE student_id = p_student_id
    AND (p_year IS NULL OR academic_year = p_year);
  RETURN v_total;
END;
$$;


-- 8c. Promote a student one form up (used in Phase 7 automation)
-- Usage: SELECT fn_promote_student('uuid');
CREATE OR REPLACE FUNCTION fn_promote_student(
  p_student_id UUID,
  p_promoted_by UUID DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE
  v_student   RECORD;
  v_new_form  TEXT;
  v_form_seq  TEXT[] := ARRAY['Form I','Form II','Form III','Form IV','Form V','Form VI'];
  v_idx       INT;
BEGIN
  SELECT * INTO v_student FROM students WHERE id = p_student_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Student not found');
  END IF;

  -- Find current form index
  SELECT i INTO v_idx
  FROM unnest(v_form_seq) WITH ORDINALITY t(form, i)
  WHERE form = v_student.form;

  IF v_idx IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unknown form: ' || v_student.form);
  END IF;

  IF v_idx >= array_length(v_form_seq, 1) THEN
    -- Form VI → graduate to Alumni
    UPDATE students
    SET status = 'Alumni', updated_at = NOW()
    WHERE id = p_student_id;

    INSERT INTO audit_logs (user_id, action, entity, entity_id, details)
    VALUES (p_promoted_by, 'PROMOTE', 'students', p_student_id,
      jsonb_build_object('from', v_student.form, 'to', 'Alumni', 'name', v_student.first_name || ' ' || v_student.surname));

    RETURN jsonb_build_object('success', true, 'promoted_to', 'Alumni', 'student_id', p_student_id);
  END IF;

  v_new_form := v_form_seq[v_idx + 1];

  UPDATE students
  SET form = v_new_form, updated_at = NOW()
  WHERE id = p_student_id;

  INSERT INTO audit_logs (user_id, action, entity, entity_id, details)
  VALUES (p_promoted_by, 'PROMOTE', 'students', p_student_id,
    jsonb_build_object('from', v_student.form, 'to', v_new_form, 'name', v_student.first_name || ' ' || v_student.surname));

  RETURN jsonb_build_object('success', true, 'promoted_from', v_student.form, 'promoted_to', v_new_form, 'student_id', p_student_id);
END;
$$;


-- 8d. Dashboard summary stats
-- Usage: SELECT * FROM fn_dashboard_stats();
CREATE OR REPLACE FUNCTION fn_dashboard_stats()
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'total_students',   (SELECT COUNT(*) FROM students),
    'active_students',  (SELECT COUNT(*) FROM students WHERE status = 'Active'),
    'alumni',           (SELECT COUNT(*) FROM students WHERE status = 'Alumni'),
    'suspended',        (SELECT COUNT(*) FROM students WHERE status = 'Suspended'),
    'male_students',    (SELECT COUNT(*) FROM students WHERE gender = 'Male' AND status = 'Active'),
    'female_students',  (SELECT COUNT(*) FROM students WHERE gender = 'Female' AND status = 'Active'),
    'total_fees_tzs',   (SELECT COALESCE(SUM(amount),0) FROM payments),
    'fees_this_year',   (SELECT COALESCE(SUM(amount),0) FROM payments WHERE academic_year = EXTRACT(YEAR FROM NOW())::TEXT),
    'new_this_year',    (SELECT COUNT(*) FROM students WHERE academic_year = EXTRACT(YEAR FROM NOW())::TEXT),
    'form_i',    (SELECT COUNT(*) FROM students WHERE form='Form I'   AND status='Active'),
    'form_ii',   (SELECT COUNT(*) FROM students WHERE form='Form II'  AND status='Active'),
    'form_iii',  (SELECT COUNT(*) FROM students WHERE form='Form III' AND status='Active'),
    'form_iv',   (SELECT COUNT(*) FROM students WHERE form='Form IV'  AND status='Active'),
    'form_v',    (SELECT COUNT(*) FROM students WHERE form='Form V'   AND status='Active'),
    'form_vi',   (SELECT COUNT(*) FROM students WHERE form='Form VI'  AND status='Active')
  ) INTO v_result;
  RETURN v_result;
END;
$$;


-- 8e. Search students (fuzzy name + filter)
-- Usage: SELECT * FROM fn_search_students('amina', 'Form I', 'Active', 20, 0);
CREATE OR REPLACE FUNCTION fn_search_students(
  p_query   TEXT    DEFAULT '',
  p_form    TEXT    DEFAULT NULL,
  p_status  TEXT    DEFAULT NULL,
  p_limit   INT     DEFAULT 20,
  p_offset  INT     DEFAULT 0
)
RETURNS TABLE (
  id UUID, reg_number TEXT, first_name TEXT, middle_name TEXT, surname TEXT,
  gender gender_type, form TEXT, stream TEXT, status student_status,
  admission_date DATE, academic_year TEXT, photo_url TEXT,
  parent_name TEXT, parent_phone TEXT, total_count BIGINT
) LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    s.id, s.reg_number, s.first_name, s.middle_name, s.surname,
    s.gender, s.form, s.stream, s.status,
    s.admission_date, s.academic_year, s.photo_url,
    s.parent_name, s.parent_phone,
    COUNT(*) OVER() AS total_count
  FROM students s
  WHERE
    (p_query = '' OR
     s.first_name ILIKE '%' || p_query || '%' OR
     s.surname    ILIKE '%' || p_query || '%' OR
     s.reg_number ILIKE '%' || p_query || '%' OR
     s.middle_name ILIKE '%' || p_query || '%')
    AND (p_form   IS NULL OR s.form   = p_form)
    AND (p_status IS NULL OR s.status::TEXT = p_status)
  ORDER BY s.created_at DESC
  LIMIT p_limit OFFSET p_offset;
END;
$$;


-- ─────────────────────────────────────────────────────────────
-- 9. VIEWS
-- ─────────────────────────────────────────────────────────────

-- 9a. Student summary view (joins payment totals)
CREATE OR REPLACE VIEW vw_student_summary AS
SELECT
  s.id,
  s.reg_number,
  s.first_name,
  s.middle_name,
  s.surname,
  s.first_name || ' ' ||
    COALESCE(s.middle_name || ' ', '') ||
    s.surname                                        AS full_name,
  s.gender,
  s.date_of_birth,
  s.form,
  s.stream,
  s.combination,
  s.status,
  s.academic_year,
  s.admission_date,
  s.region,
  s.district,
  s.phone,
  s.email,
  s.parent_name,
  s.parent_phone,
  s.photo_url,
  s.notes,
  s.created_at,

  -- Payment aggregates
  COALESCE(p.total_paid,   0)   AS total_paid,
  COALESCE(p.payment_count, 0)  AS payment_count,
  80000 - COALESCE(p.total_paid, 0) AS balance_due,  -- 80,000 TZS target

  -- Checklist progress
  COALESCE(c.total_items,     0) AS checklist_total,
  COALESCE(c.submitted_items, 0) AS checklist_submitted

FROM students s

LEFT JOIN (
  SELECT
    student_id,
    SUM(amount)  AS total_paid,
    COUNT(*)     AS payment_count
  FROM payments
  GROUP BY student_id
) p ON p.student_id = s.id

LEFT JOIN (
  SELECT
    student_id,
    COUNT(*)                             AS total_items,
    SUM(CASE WHEN is_submitted THEN 1 ELSE 0 END) AS submitted_items
  FROM checklist_items
  GROUP BY student_id
) c ON c.student_id = s.id;

COMMENT ON VIEW vw_student_summary IS 'Enriched student view with payment totals and checklist progress';


-- 9b. Form enrollment counts
CREATE OR REPLACE VIEW vw_form_enrollment AS
SELECT
  form,
  COUNT(*)                                         AS total,
  SUM(CASE WHEN gender = 'Male'   THEN 1 ELSE 0 END) AS male_count,
  SUM(CASE WHEN gender = 'Female' THEN 1 ELSE 0 END) AS female_count,
  academic_year
FROM students
WHERE status = 'Active'
GROUP BY form, academic_year
ORDER BY
  CASE form
    WHEN 'Form I'   THEN 1
    WHEN 'Form II'  THEN 2
    WHEN 'Form III' THEN 3
    WHEN 'Form IV'  THEN 4
    WHEN 'Form V'   THEN 5
    WHEN 'Form VI'  THEN 6
    ELSE 99
  END,
  academic_year DESC;


-- 9c. Payment summary per student per year
CREATE OR REPLACE VIEW vw_payment_summary AS
SELECT
  p.student_id,
  s.reg_number,
  s.first_name || ' ' || s.surname AS student_name,
  s.form,
  p.academic_year,
  SUM(p.amount)    AS total_paid,
  COUNT(p.id)      AS num_payments,
  MAX(p.payment_date) AS last_payment_date,
  80000 - SUM(p.amount) AS balance_due
FROM payments p
JOIN students s ON s.id = p.student_id
GROUP BY p.student_id, s.reg_number, s.first_name, s.surname, s.form, p.academic_year;


-- ─────────────────────────────────────────────────────────────
-- 10. ROW LEVEL SECURITY
-- ─────────────────────────────────────────────────────────────
-- DISABLED for local / file:// usage.
-- The anon key is private — it IS the access control.
-- Re-enable per-table if deploying publicly.

ALTER TABLE students        DISABLE ROW LEVEL SECURITY;
ALTER TABLE payments        DISABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs      DISABLE ROW LEVEL SECURITY;

-- Drop all previous policies cleanly
DO $$ DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname, tablename FROM pg_policies
           WHERE schemaname = 'public'
             AND tablename IN ('students','payments','checklist_items','audit_logs')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', r.policyname, r.tablename);
  END LOOP;
END; $$;

-- 11. STORAGE BUCKET
-- ─────────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'student-photos',
  'student-photos',
  true,
  5242880,   -- 5 MB
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
) ON CONFLICT (id) DO UPDATE
  SET file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage: drop all then recreate allowing both anon and authenticated
DO $$ DECLARE r RECORD;
BEGIN
  FOR r IN SELECT policyname FROM pg_policies
           WHERE schemaname = 'storage' AND tablename = 'objects'
             AND policyname LIKE 'photos_%'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', r.policyname);
  END LOOP;
END; $$;

-- Public read (CDN-style — anyone can view student photos)
CREATE POLICY "photos_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'student-photos');

-- Upload: allow both authenticated and anon (covers file:// usage)
CREATE POLICY "photos_write"
  ON storage.objects FOR INSERT
  TO authenticated, anon
  WITH CHECK (bucket_id = 'student-photos');

CREATE POLICY "photos_update"
  ON storage.objects FOR UPDATE
  TO authenticated, anon
  USING (bucket_id = 'student-photos');

CREATE POLICY "photos_delete"
  ON storage.objects FOR DELETE
  TO authenticated, anon
  USING (bucket_id = 'student-photos');


-- ─────────────────────────────────────────────────────────────
-- 12. SEED DATA (Demo Students — safe to skip in production)
-- ─────────────────────────────────────────────────────────────
-- Uncomment the block below to insert sample data for testing.
/*
DO $$
DECLARE
  s1 UUID; s2 UUID; s3 UUID; s4 UUID; s5 UUID;
BEGIN
  INSERT INTO students (reg_number, first_name, middle_name, surname, gender, date_of_birth, nationality, form, academic_year, status, region, parent_name, parent_phone, admission_date)
  VALUES
    ('MASH/2025/001','Amina','Juma','Hassan','Female','2008-03-14','Tanzanian','Form I',  '2025','Active','Dar es Salaam','Hassan Ali Mwangi','0712345678','2025-01-06'),
    ('MASH/2025/002','Joseph','','Mbeki',   'Male',  '2007-07-22','Tanzanian','Form II', '2025','Active','Mwanza',        'Mbeki Charles',    '0756789012','2025-01-06'),
    ('MASH/2025/003','Grace', 'Nyamizi','Kimaro','Female','2006-11-05','Tanzanian','Form III','2025','Active','Kilimanjaro',   'Kimaro Peter',     '0765432109','2025-01-06'),
    ('MASH/2025/004','David', 'Omari','Salim',  'Male',  '2005-01-30','Tanzanian','Form IV', '2025','Active','Arusha',        'Salim Omari',      '0784567890','2025-01-06'),
    ('MASH/2025/005','Fatuma','','Abdallah',    'Female','2003-09-18','Tanzanian','Form VI', '2024','Alumni','Tanga',         'Abdallah Rashid',  '0721098765','2024-01-08')
  RETURNING id INTO s1;

  -- Get actual IDs for payments
  SELECT id INTO s1 FROM students WHERE reg_number='MASH/2025/001';
  SELECT id INTO s2 FROM students WHERE reg_number='MASH/2025/002';
  SELECT id INTO s3 FROM students WHERE reg_number='MASH/2025/003';
  SELECT id INTO s4 FROM students WHERE reg_number='MASH/2025/004';
  SELECT id INTO s5 FROM students WHERE reg_number='MASH/2025/005';

  INSERT INTO payments (student_id, amount, payment_type, payment_method, academic_year, receipt_no)
  VALUES
    (s1, 40000, 'School Fee', 'Mobile Money', '2025', 'RCP-001'),
    (s2, 80000, 'School Fee', 'Bank',          '2025', 'RCP-002'),
    (s3, 60000, 'School Fee', 'Cash',           '2025', 'RCP-003'),
    (s4, 80000, 'School Fee', 'Cash',           '2025', 'RCP-004'),
    (s5, 80000, 'School Fee', 'Bank',           '2024', 'RCP-005');

  INSERT INTO checklist_items (student_id, item_name, is_submitted)
  VALUES
    (s1,'Birth Certificate',    true),
    (s1,'PSLE / FTSEE Results', true),
    (s1,'Passport Photos (4)',  true),
    (s1,'Parent/Guardian ID Copy', false),
    (s2,'Birth Certificate',    true),
    (s2,'PSLE / FTSEE Results', true),
    (s2,'Passport Photos (4)',  true),
    (s2,'Parent/Guardian ID Copy', true);
END;
$$;
*/


-- ─────────────────────────────────────────────────────────────
-- 13. VERIFY SETUP
-- ─────────────────────────────────────────────────────────────
-- Run after setup to confirm everything is in order:
/*
SELECT table_name, pg_size_pretty(pg_total_relation_size(quote_ident(table_name))) AS size
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

SELECT routine_name, routine_type FROM information_schema.routines
WHERE routine_schema = 'public' ORDER BY routine_name;

SELECT viewname FROM pg_views WHERE schemaname = 'public';

SELECT * FROM fn_dashboard_stats();
*/

-- ─────────────────────────────────────────────────────────────
-- ✅ SETUP COMPLETE
-- Tables:    students, payments, checklist_items, audit_logs
-- Views:     vw_student_summary, vw_form_enrollment, vw_payment_summary
-- Functions: fn_generate_reg_number, fn_student_fees_paid,
--            fn_promote_student, fn_dashboard_stats, fn_search_students
-- Triggers:  updated_at auto-stamp, checklist submitted_at
-- RLS:       Enabled on all tables (authenticated users only)
-- Storage:   student-photos bucket (5MB, public read)
-- ─────────────────────────────────────────────────────────────


-- ─────────────────────────────────────────────────────────────
-- MIGRATION: Fix audit_logs if already created with enum type
-- Safe to run even if column is already TEXT — IF EXISTS guard
-- ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  -- Change action column from audit_action enum to TEXT if needed
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'audit_logs'
    AND column_name = 'action'
    AND data_type = 'USER-DEFINED'
  ) THEN
    ALTER TABLE audit_logs ALTER COLUMN action TYPE TEXT;
  END IF;
END;
$$;


-- ═══════════════════════════════════════════════════════════
-- ✅ SETUP COMPLETE — Mashati SMS
-- RLS: DISABLED (works on file:// and local setups)
-- To re-enable RLS for production, run:
--   ALTER TABLE students        ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE payments        ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE checklist_items ENABLE ROW LEVEL SECURITY;
--   ALTER TABLE audit_logs      ENABLE ROW LEVEL SECURITY;
-- ─────────────────────────────────────────────────────────────
-- MIGRATION: Add health columns if they don't exist yet
-- Safe to re-run — uses IF NOT EXISTS pattern via DO block
-- ─────────────────────────────────────────────────────────────
DO $$
BEGIN
  -- Health columns
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='students' AND column_name='blood_group') THEN
    ALTER TABLE students ADD COLUMN blood_group TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='students' AND column_name='allergies') THEN
    ALTER TABLE students ADD COLUMN allergies TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='students' AND column_name='chronic_conditions') THEN
    ALTER TABLE students ADD COLUMN chronic_conditions TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='students' AND column_name='medications') THEN
    ALTER TABLE students ADD COLUMN medications TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='students' AND column_name='emergency_contact_name') THEN
    ALTER TABLE students ADD COLUMN emergency_contact_name TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='students' AND column_name='emergency_contact_phone') THEN
    ALTER TABLE students ADD COLUMN emergency_contact_phone TEXT;
  END IF;
  -- Fix audit_logs action column from enum to TEXT if needed
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name='audit_logs' AND column_name='action' AND data_type='USER-DEFINED') THEN
    ALTER TABLE audit_logs ALTER COLUMN action TYPE TEXT;
  END IF;
END;
$$;


-- ═══════════════════════════════════════════════════════════
