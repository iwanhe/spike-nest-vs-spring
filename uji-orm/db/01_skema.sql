-- Uji RLS dan enkripsi kolom. Dijalankan sekali oleh admin database (di proyek nyata: Flyway).
-- Kata sandi di sini hanya untuk database uji yang dibuat lalu dibuang.
DROP SCHEMA IF EXISTS uji_orm CASCADE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'uji_pemilik') THEN
    CREATE ROLE uji_pemilik LOGIN PASSWORD 'pemilik_dev_only' NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'uji_aplikasi') THEN
    CREATE ROLE uji_aplikasi LOGIN PASSWORD 'aplikasi_dev_only' NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;

-- Pemilik tabel (dipakai migrasi) dipisah dari akun aplikasi: pemilik tabel melewati RLS.
CREATE SCHEMA uji_orm AUTHORIZATION uji_pemilik;
ALTER ROLE uji_pemilik  SET search_path = uji_orm;
ALTER ROLE uji_aplikasi SET search_path = uji_orm;

SET ROLE uji_pemilik;
SET search_path = uji_orm;

CREATE TABLE dokumen (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit           text NOT NULL,
  kode           text NOT NULL,
  nilai          numeric(20,6) NOT NULL,
  isi_tersandi   bytea NOT NULL,   -- iv (12) + tag (16) + ciphertext AES-256-GCM
  kunci_tersandi text  NOT NULL,   -- kunci data yang dibungkus kunci induk; format "v<versi>:<...>"
  UNIQUE (unit, kode),
  UNIQUE (id, unit)                -- sasaran foreign key gabungan dari tabel anak
);

-- Tabel anak menyimpan unit sendiri. Foreign key gabungan menjamin unit anak selalu sama dengan induknya.
-- Tanpa kolom unit di foreign key, unit A bisa menempelkan baris ke dokumen unit B,
-- karena pemeriksaan foreign key tidak tunduk pada RLS.
CREATE TABLE dokumen_baris (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dokumen_id  uuid NOT NULL,
  unit        text NOT NULL,
  nama        text NOT NULL,
  jumlah      numeric(20,6) NOT NULL CHECK (jumlah > 0),
  harga       numeric(20,2) NOT NULL CHECK (harga >= 0),
  FOREIGN KEY (dokumen_id, unit) REFERENCES dokumen (id, unit) ON DELETE CASCADE
);
CREATE INDEX dokumen_baris_induk_idx ON dokumen_baris (dokumen_id, unit);

CREATE TABLE audit_baca (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dokumen_id  uuid NOT NULL,
  unit        text NOT NULL,
  pelaku      text NOT NULL CHECK (pelaku <> ''),
  pada        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (dokumen_id, unit) REFERENCES dokumen (id, unit)
);
CREATE INDEX audit_baca_dokumen_idx ON audit_baca (dokumen_id, unit);

-- Setiap tabel berisi data unit wajib punya policy sendiri; policy induk tidak menular ke tabel anak.
-- Konteks kosong atau belum di-set menghasilkan NULL, sehingga tidak ada baris yang cocok.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['dokumen', 'dokumen_baris', 'audit_baca'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);   -- pemilik tabel ikut tunduk
    EXECUTE format($p$CREATE POLICY per_unit ON %I
      USING      (unit = nullif(current_setting('app.unit', true), ''))
      WITH CHECK (unit = nullif(current_setting('app.unit', true), ''))$p$, t);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA uji_orm TO uji_aplikasi;
GRANT SELECT, INSERT, UPDATE, DELETE ON dokumen, dokumen_baris TO uji_aplikasi;
GRANT INSERT, SELECT ON audit_baca TO uji_aplikasi;   -- tanpa UPDATE dan DELETE
RESET ROLE;
