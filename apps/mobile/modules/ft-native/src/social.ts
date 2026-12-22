import { load } from "./load";

type Token = { idToken: string; code?: string; name?: string };

/** ios/Social, android/…/social. Both resolve null when the person closes
 * the sheet. iOS also has Apple's button as a view, `FtSocial`. */
export type FtSocialModule = {
  /** The system's Sign in with Apple sheet.
   * @platform ios */
  appleSignIn(nonce: string): Promise<Token | null>;
  /** Google's account picker. `clientId`: the iPhone client on iOS, the web
   * client on Android. */
  googleSignIn(clientId: string, nonce: string): Promise<Token | null>;
};

export const FtSocial = load<FtSocialModule>("FtSocial");
