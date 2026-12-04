import { createSign } from "node:crypto";

/**
 * Google service-account sign-in over plain HTTPS, no Google SDK: sign a JWT
 * with the account's key, swap it for an access token, keep that until
 * shortly before it expires. Used by Document AI and FCM.
 */
type ServiceAccount = {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
};

export class GoogleAuthError extends Error {
  constructor(
    message: string,
    /** Google was busy or unreachable: worth trying again. */
    readonly retryable = false,
  ) {
    super(message);
  }
}

function readKey(b64: string, envName: string): ServiceAccount | null {
  if (!b64) return null;
  try {
    const key = JSON.parse(
      Buffer.from(b64, "base64").toString("utf8"),
    ) as ServiceAccount;
    return key.client_email && key.private_key ? key : null;
  } catch {
    console.error(`${envName} is not base64 JSON`);
    return null;
  }
}

export class GoogleServiceAccount {
  readonly #key: ServiceAccount | null;
  #token: string | null = null;
  #tokenUntil = 0;

  constructor(
    b64: string,
    readonly scope: string,
    envName = "GOOGLE_SERVICE_ACCOUNT_KEY_B64",
  ) {
    this.#key = readKey(b64, envName);
  }

  get configured() {
    return this.#key !== null;
  }

  /** Forget the cached token (after a 401). */
  reset() {
    this.#token = null;
  }

  #jwt(key: ServiceAccount) {
    const b64 = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString("base64url");
    const iat = Math.floor(Date.now() / 1000);
    const header = {
      alg: "RS256",
      typ: "JWT",
      ...(key.private_key_id && { kid: key.private_key_id }),
    };
    const unsigned = `${b64(header)}.${b64({
      iss: key.client_email,
      scope: this.scope,
      aud: key.token_uri ?? "https://oauth2.googleapis.com/token",
      iat,
      exp: iat + 3600,
    })}`;
    const sig = createSign("RSA-SHA256")
      .update(unsigned)
      .sign(key.private_key, "base64url");
    return `${unsigned}.${sig}`;
  }

  /** A valid access token; throws GoogleAuthError when sign-in fails. */
  async accessToken() {
    if (this.#token && this.#tokenUntil > Date.now() + 5 * 60_000)
      return this.#token;
    const key = this.#key;
    if (!key) throw new GoogleAuthError("No Google service account set");
    let res: Response;
    try {
      res = await fetch(
        key.token_uri ?? "https://oauth2.googleapis.com/token",
        {
          method: "POST",
          body: new URLSearchParams({
            grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
            assertion: this.#jwt(key),
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch {
      throw new GoogleAuthError("Couldn't reach Google", true);
    }
    if (!res.ok) {
      console.error(
        `[Google] sign-in for ${this.scope} failed:`,
        res.status,
        await res.text().catch(() => ""),
      );
      throw new GoogleAuthError(
        "Couldn't sign in to Google",
        res.status >= 500,
      );
    }
    const body = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.#token = body.access_token;
    this.#tokenUntil = Date.now() + body.expires_in * 1000;
    return this.#token;
  }
}
