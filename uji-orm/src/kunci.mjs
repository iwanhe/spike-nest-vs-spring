// Penyedia kunci induk. Kunci induk tidak pernah disimpan di database.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** AES-256-GCM. `terikat` (AAD) mengikat ciphertext ke baris asalnya. Hasil: iv + tag + ciphertext. */
export function sandikan(kunci, isi, terikat) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', kunci, iv);
  c.setAAD(Buffer.from(terikat));
  const data = Buffer.concat([c.update(isi), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]);
}

export function bukaSandi(kunci, paket, terikat) {
  const b = Buffer.from(paket);
  const d = createDecipheriv('aes-256-gcm', kunci, b.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(terikat));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}

/** Pengganti KMS untuk uji cepat: kunci induk berversi di memori. */
export class KunciMemori {
  #versi = [randomBytes(32)];

  async bungkus(kunciData) {
    const v = this.#versi.length;
    return `v${v}:${sandikan(this.#versi[v - 1], kunciData, `kek-v${v}`).toString('base64')}`;
  }

  async buka(terbungkus) {
    const [, v, isi] = /^v(\d+):(.+)$/.exec(terbungkus) ?? [];
    const induk = this.#versi[Number(v) - 1];
    if (!induk) throw new Error('Versi kunci induk tidak dikenal');
    return bukaSandi(induk, Buffer.from(isi, 'base64'), `kek-v${v}`);
  }

  async bungkusUlang(terbungkus) {
    return this.bungkus(await this.buka(terbungkus));
  }

  async putar() {
    this.#versi.push(randomBytes(32));
  }
}

/** OpenBao Transit: kunci induk tidak pernah keluar dari OpenBao. */
export class KunciOpenBao {
  constructor(alamat, token, nama = 'uji-orm') {
    Object.assign(this, { alamat, token, nama });
  }

  async #panggil(jalur, isi = {}) {
    const res = await fetch(`${this.alamat}/v1/${jalur}`, {
      method: 'POST',
      headers: { 'X-Vault-Token': this.token, 'content-type': 'application/json' },
      body: JSON.stringify(isi),
      signal: AbortSignal.timeout(5000),
    });
    const teks = await res.text();
    if (!res.ok) throw new Error(`OpenBao ${jalur}: HTTP ${res.status}`);
    return teks ? JSON.parse(teks).data : null;
  }

  async siapkan() {
    await this.#panggil('sys/mounts/transit', { type: 'transit' }).catch(() => {}); // sudah ada
    await this.#panggil(`transit/keys/${this.nama}`);
  }

  // OpenBao memberi awalan "vault:v1:"; disimpan sebagai "v1:" supaya format kolom sama.
  async bungkus(kunciData) {
    const d = await this.#panggil(`transit/encrypt/${this.nama}`, { plaintext: kunciData.toString('base64') });
    return d.ciphertext.replace(/^vault:/, '');
  }

  async buka(terbungkus) {
    const d = await this.#panggil(`transit/decrypt/${this.nama}`, { ciphertext: `vault:${terbungkus}` });
    return Buffer.from(d.plaintext, 'base64');
  }

  async bungkusUlang(terbungkus) {
    const d = await this.#panggil(`transit/rewrap/${this.nama}`, { ciphertext: `vault:${terbungkus}` });
    return d.ciphertext.replace(/^vault:/, '');
  }

  async putar() {
    await this.#panggil(`transit/keys/${this.nama}/rotate`);
  }
}
