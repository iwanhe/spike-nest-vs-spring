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
  UNIQUE (unit, kode)
);

CREATE TABLE audit_baca (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dokumen_id  uuid NOT NULL REFERENCES dokumen(id),
  pelaku      text NOT NULL CHECK (pelaku <> ''),
  pada        timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE dokumen ENABLE ROW LEVEL SECURITY;
ALTER TABLE dokumen FORCE ROW LEVEL SECURITY;   -- pemilik tabel ikut tunduk

-- Konteks kosong atau belum di-set: NULL, sehingga tidak ada baris yang cocok.
CREATE POLICY dokumen_per_unit ON dokumen
  USING      (unit = nullif(current_setting('app.unit', true), ''))
  WITH CHECK (unit = nullif(current_setting('app.unit', true), ''));

GRANT USAGE ON SCHEMA uji_orm TO uji_aplikasi;
GRANT SELECT, INSERT, UPDATE, DELETE ON dokumen TO uji_aplikasi;
GRANT INSERT, SELECT ON audit_baca TO uji_aplikasi;   -- tanpa UPDATE dan DELETE
RESET ROLE;
