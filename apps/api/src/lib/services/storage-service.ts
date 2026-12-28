import { mkdir, unlink } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";

import {
  LOCAL_STORAGE_DIR,
  S3_ACCESS_KEY_ID,
  S3_BUCKET,
  S3_CONFIGURED,
  S3_ENDPOINT,
  S3_REGION,
  S3_SECRET_ACCESS_KEY,
} from "$/env";
import { S3Client } from "bun";

const SAFE_KEY = /^[a-zA-Z0-9][a-zA-Z0-9/_\-.]*$/;

const SIGNED_URL_SECONDS = 5 * 60;

class StorageService {
  readonly backend: "s3" | "local" = S3_CONFIGURED ? "s3" : "local";
  #s3: S3Client | null = S3_CONFIGURED
    ? new S3Client({
        accessKeyId: S3_ACCESS_KEY_ID,
        secretAccessKey: S3_SECRET_ACCESS_KEY,
        bucket: S3_BUCKET,
        endpoint: S3_ENDPOINT,
        region: S3_REGION,
      })
    : null;
  readonly localDir = resolve(LOCAL_STORAGE_DIR);

  assertKey(key: string) {
    if (!SAFE_KEY.test(key) || key.includes("..") || key.length > 512)
      throw new Error(`invalid storage key: ${key}`);
    return key;
  }

  #localPath(key: string) {
    const p = resolve(this.localDir, this.assertKey(key));
    const rel = relative(this.localDir, p);
    if (rel.startsWith("..") || rel.split(sep).includes(".."))
      throw new Error(`invalid storage key: ${key}`);
    return p;
  }

  async put(
    key: string,
    data: Uint8Array,
    meta: { contentType: string; fileName: string },
  ) {
    this.assertKey(key);
    if (this.#s3) {
      await this.#s3.write(key, data, {
        type: meta.contentType,
        contentDisposition: contentDisposition(meta.fileName),
      });
      return;
    }
    const path = this.#localPath(key);
    await mkdir(dirname(path), { recursive: true });
    await Bun.write(path, data);
  }

  async delete(key: string) {
    this.assertKey(key);
    if (this.#s3) {
      await this.#s3.delete(key);
      return;
    }
    await unlink(this.#localPath(key)).catch(() => {});
  }

  async read(key: string) {
    this.assertKey(key);
    if (this.#s3) return this.#s3.file(key).bytes();
    return Bun.file(this.#localPath(key)).bytes();
  }

  signedUrl(key: string) {
    this.assertKey(key);
    return (
      this.#s3?.presign(key, {
        expiresIn: SIGNED_URL_SECONDS,
        method: "GET",
      }) ?? null
    );
  }

  async serve(
    key: string,
    meta: { contentType: string; fileName: string },
    proxy = false,
  ): Promise<Response> {
    const headers = { "Cache-Control": "private, no-store" };
    // A browser fetch with a bearer header cannot follow the redirect to the bucket (no CORS).
    const url = proxy ? null : this.signedUrl(key);
    if (proxy && this.#s3)
      return new Response(await this.read(key), {
        headers: {
          ...headers,
          "Content-Type": meta.contentType,
          "Content-Disposition": contentDisposition(meta.fileName),
          "X-Content-Type-Options": "nosniff",
        },
      });
    if (url)
      return new Response(null, {
        status: 302,
        headers: { ...headers, Location: url },
      });
    const file = Bun.file(this.#localPath(key));
    if (!(await file.exists())) return new Response(null, { status: 404 });
    return new Response(file, {
      headers: {
        ...headers,
        "Content-Type": meta.contentType,
        "Content-Disposition": contentDisposition(meta.fileName),
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  async probe() {
    const key = `probes/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`;
    const body = new TextEncoder().encode(`storage probe ${Date.now()}`);
    try {
      await this.put(key, body, {
        contentType: "text/plain",
        fileName: "probe.txt",
      });
      const res = await this.serve(key, {
        contentType: "text/plain",
        fileName: "probe.txt",
      });
      const location = res.headers.get("Location");
      const back = new Uint8Array(
        await (location ? await fetch(location) : res).arrayBuffer(),
      );
      await this.delete(key);
      const ok = Buffer.compare(Buffer.from(back), Buffer.from(body)) === 0;
      return { ok, backend: this.backend, error: ok ? null : "mismatch" };
    } catch (e) {
      return {
        ok: false,
        backend: this.backend,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }
}

function contentDisposition(fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export const storageService = new StorageService();
