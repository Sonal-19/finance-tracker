import { load } from "./load";

type Token = { idToken: string; code?: string; name?: string };

export type FtSocialModule = {
  /** @platform ios */
  appleSignIn(nonce: string): Promise<Token | null>;
  googleSignIn(clientId: string, nonce: string): Promise<Token | null>;
};

export const FtSocial = load<FtSocialModule>("FtSocial");
