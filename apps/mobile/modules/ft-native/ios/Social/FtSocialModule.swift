import AuthenticationServices
import CryptoKit
import ExpoModulesCore
import UIKit

/// Continue with Apple / Google. Both end in an ID token the API checks
/// (`/api/auth/social/sign-in`); `nonce` comes from the API and is inside it.
///
/// Apple: the system sheet. Google: its page in the system's sign-in session
/// (what Google's own SDK does too), with PKCE, so there is no secret in the
/// app. Both resolve null when the person closes it.
///
/// JS: `FtSocial` (src/social.ts); the button is `<AppleButton>` in
/// components/social-buttons.tsx.
public class FtSocialModule: Module {
  /// Kept while a sheet is up: nothing else holds on to it.
  private var flow: AnyObject?

  public func definition() -> ModuleDefinition {
    Name("FtSocial")

    AsyncFunction("appleSignIn") { (nonce: String, promise: Promise) in
      let flow = AppleFlow { [weak self] result in
        self?.flow = nil
        promise.settle(with: result)
      }
      self.flow = flow
      flow.start(nonce: nonce)
    }.runOnQueue(.main)

    AsyncFunction("googleSignIn") { (clientId: String, nonce: String, promise: Promise) in
      let flow = GoogleFlow(clientId: clientId, nonce: nonce) { [weak self] result in
        self?.flow = nil
        promise.settle(with: result)
      }
      self.flow = flow
      flow.start()
    }.runOnQueue(.main)

    /// Apple's own "Continue with Apple" button.
    View(FtAppleButtonView.self) {
      Events("onTap")
      /// White on dark backgrounds, black on light ones.
      Prop("dark") { (view: FtAppleButtonView, dark: Bool) in
        view.dark = dark
      }
    }
  }
}

/// The token (and what comes with it), nil = cancelled.
private typealias SocialResult = Result<[String: String]?, SocialError>

private struct SocialError: Error {
  let message: String
}

extension Promise {
  fileprivate func settle(with result: SocialResult) {
    switch result {
    case .success(let value): resolve(value)
    case .failure(let error): reject("ERR_SOCIAL", error.message)
    }
  }
}

private func keyWindow() -> UIWindow {
  let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
  return scenes.flatMap(\.windows).first(where: \.isKeyWindow)
    ?? scenes.first.map { UIWindow(windowScene: $0) } ?? UIWindow()
}

// MARK: Apple

private final class AppleFlow: NSObject, ASAuthorizationControllerDelegate,
  ASAuthorizationControllerPresentationContextProviding
{
  private let done: (SocialResult) -> Void

  init(done: @escaping (SocialResult) -> Void) {
    self.done = done
  }

  func start(nonce: String) {
    let request = ASAuthorizationAppleIDProvider().createRequest()
    request.requestedScopes = [.fullName, .email]
    request.nonce = nonce
    let controller = ASAuthorizationController(authorizationRequests: [request])
    controller.delegate = self
    controller.presentationContextProvider = self
    controller.performRequests()
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    keyWindow()
  }

  func authorizationController(
    controller: ASAuthorizationController,
    didCompleteWithAuthorization authorization: ASAuthorization
  ) {
    guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
      let token = credential.identityToken.flatMap({ String(data: $0, encoding: .utf8) })
    else { return done(.failure(SocialError(message: "Apple sent no sign-in. Try again"))) }
    var result = ["idToken": token]
    result["code"] = credential.authorizationCode.flatMap { String(data: $0, encoding: .utf8) }
    // Only on the very first sign-in; the token never has it.
    if let name = credential.fullName {
      let text = PersonNameComponentsFormatter.localizedString(from: name, style: .default)
      if !text.isEmpty { result["name"] = text }
    }
    done(.success(result))
  }

  func authorizationController(
    controller: ASAuthorizationController, didCompleteWithError error: Error
  ) {
    switch (error as? ASAuthorizationError)?.code {
    case .canceled:
      done(.success(nil))
    case .unknown:
      // Mostly: no Apple Account on this device (iOS has said so itself).
      done(.failure(SocialError(message: "Sign in to your Apple Account in Settings first, then try again")))
    default:
      done(.failure(SocialError(message: "Apple couldn't sign you in. Try again")))
    }
  }
}

/// `ASAuthorizationAppleIDButton` as a capsule, like the app's other
/// buttons. Its style can't change once made, so a new theme makes a new one.
final class FtAppleButtonView: ExpoView {
  let onTap = EventDispatcher()
  private var button: ASAuthorizationAppleIDButton?

  var dark = false {
    didSet { if dark != oldValue || button == nil { rebuild() } }
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    rebuild()
  }

  private func rebuild() {
    button?.removeFromSuperview()
    let made = ASAuthorizationAppleIDButton(type: .continue, style: dark ? .white : .black)
    made.addAction(UIAction { [weak self] _ in self?.onTap() }, for: .touchUpInside)
    addSubview(made)
    button = made
    setNeedsLayout()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button?.frame = bounds
    button?.cornerRadius = bounds.height / 2
  }
}

// MARK: Google

private final class GoogleFlow: NSObject, ASWebAuthenticationPresentationContextProviding {
  private let clientId: String
  private let nonce: String
  private let done: (SocialResult) -> Void
  private let verifier = GoogleFlow.random()
  private let state = GoogleFlow.random()
  private var session: ASWebAuthenticationSession?

  init(clientId: String, nonce: String, done: @escaping (SocialResult) -> Void) {
    self.clientId = clientId
    self.nonce = nonce
    self.done = done
  }

  /// Google's fixed form: the client id backwards. The session catches it
  /// itself, so it isn't in Info.plist.
  private var scheme: String {
    clientId.split(separator: ".").reversed().joined(separator: ".")
  }
  private var redirect: String { "\(scheme):/oauth2redirect" }

  private static func random() -> String {
    base64url(Data((0..<32).map { _ in UInt8.random(in: .min ... .max) }))
  }

  private static func base64url(_ data: Data) -> String {
    data.base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }

  func start() {
    var url = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
    let challenge = Self.base64url(Data(SHA256.hash(data: Data(verifier.utf8))))
    url.queryItems = [
      "client_id": clientId, "redirect_uri": redirect, "response_type": "code",
      "scope": "openid email profile", "state": state, "nonce": nonce,
      "code_challenge": challenge, "code_challenge_method": "S256",
      "prompt": "select_account",
    ].map { URLQueryItem(name: $0.key, value: $0.value) }
    let session = ASWebAuthenticationSession(url: url.url!, callback: .customScheme(scheme)) {
      [weak self] callback, error in
      self?.returned(to: callback, error: error)
    }
    session.presentationContextProvider = self
    self.session = session
    if !session.start() { fail() }
  }

  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
    keyWindow()
  }

  private func fail(_ message: String = "Google couldn't sign you in. Try again") {
    done(.failure(SocialError(message: message)))
  }

  private func returned(to callback: URL?, error: Error?) {
    if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
      return done(.success(nil))
    }
    let items = callback.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false)?.queryItems }
    func item(_ name: String) -> String? { items?.first { $0.name == name }?.value }
    if item("error") == "access_denied" { return done(.success(nil)) }
    guard let code = item("code"), item("state") == state else { return fail() }
    exchange(code)
  }

  /// The code for the ID token. The verifier proves it's this app asking.
  private func exchange(_ code: String) {
    var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
    request.httpMethod = "POST"
    request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
    var allowed = CharacterSet.alphanumerics
    allowed.insert(charactersIn: "-._~")
    request.httpBody = [
      "client_id": clientId, "code": code, "code_verifier": verifier,
      "grant_type": "authorization_code", "redirect_uri": redirect,
    ].map { "\($0.key)=\($0.value.addingPercentEncoding(withAllowedCharacters: allowed) ?? "")" }
      .joined(separator: "&").data(using: .utf8)
    URLSession.shared.dataTask(with: request) { data, _, error in
      let body = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
      DispatchQueue.main.async {
        if let token = body?["id_token"] as? String {
          self.done(.success(["idToken": token]))
        } else if error != nil {
          self.fail("Couldn't reach Google. Check your connection")
        } else {
          self.fail()
        }
      }
    }.resume()
  }
}
