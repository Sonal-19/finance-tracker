import { Text, TextInput } from "react-native";

import { PasswordInput } from "@/components/password-input";

import { styles } from "./styles";
import type { LoginState } from "./use-login";

export function LoginFields({
  mode,
  field,
  login,
  setLogin,
  passwordRef,
  lastField,
  password,
  setPassword,
  submit,
  signupsOpen,
  c,
  codeSent,
  email,
  otp,
  setOtp,
  name,
  setName,
  username,
  setUsername,
  setEmail,
}: Pick<
  LoginState,
  | "mode"
  | "field"
  | "login"
  | "setLogin"
  | "passwordRef"
  | "lastField"
  | "password"
  | "setPassword"
  | "submit"
  | "signupsOpen"
  | "c"
  | "codeSent"
  | "email"
  | "otp"
  | "setOtp"
  | "name"
  | "setName"
  | "username"
  | "setUsername"
  | "setEmail"
>) {
  return (
    <>
      {mode === "signin" ? (
        <>
          <TextInput
            {...field}
            placeholder="Email or username"
            autoCapitalize="none"
            autoComplete="username"
            textContentType="username"
            keyboardType="email-address"
            returnKeyType="next"
            value={login}
            onChangeText={setLogin}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <PasswordInput
            {...field}
            {...lastField}
            ref={passwordRef}
            placeholder="Password"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
          />
        </>
      ) : !signupsOpen ? (
        <Text style={[styles.note, { color: c.muted }]}>
          New sign-ups are closed right now. You can keep using SpentOwl without
          an account and move your entries over later.
        </Text>
      ) : codeSent ? (
        <>
          <Text style={[styles.note, { color: c.muted }]}>
            We emailed a 6-digit code to {email.trim()}.
          </Text>
          <TextInput
            {...field}
            placeholder="Code"
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            {...lastField}
            maxLength={6}
            value={otp}
            onChangeText={setOtp}
            onSubmitEditing={submit}
          />
        </>
      ) : (
        <>
          <TextInput
            {...field}
            placeholder="Your name"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            value={name}
            onChangeText={setName}
          />
          <TextInput
            {...field}
            placeholder="Username (friends tag you with it)"
            autoCapitalize="none"
            autoComplete="username-new"
            textContentType="username"
            maxLength={20}
            value={username}
            onChangeText={(v) =>
              setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, ""))
            }
          />
          <TextInput
            {...field}
            placeholder="Email"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <PasswordInput
            {...field}
            {...lastField}
            placeholder="Password (8+ characters)"
            autoComplete="new-password"
            textContentType="newPassword"
            passwordRules="minlength: 8;"
            returnKeyType="go"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
          />
        </>
      )}
    </>
  );
}
