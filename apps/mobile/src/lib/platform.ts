/** Platform words for copy: "this iPhone" / "this phone". */
export const ANDROID = process.env.EXPO_OS === "android";
export const IOS = process.env.EXPO_OS === "ios";
export const PHONE = ANDROID ? "phone" : "iPhone";
