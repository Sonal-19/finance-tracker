/** The avatar picker's emoji grid (web and phone). */
export const AVATAR_EMOJIS = [
  "🦉",
  "😀",
  "😎",
  "🤓",
  "🥳",
  "😇",
  "🤠",
  "🧐",
  "🐱",
  "🐶",
  "🦊",
  "🐼",
  "🐯",
  "🦁",
  "🐸",
  "🐵",
  "🌸",
  "🌻",
  "🌈",
  "⭐️",
  "🔥",
  "⚡️",
  "🌙",
  "☀️",
  "🍕",
  "☕️",
  "🍩",
  "🥭",
  "🎧",
  "🎮",
  "📚",
  "🏏",
  "🚀",
  "🏍️",
  "✈️",
  "🏔️",
  "💎",
  "💰",
  "🎯",
  "🪴",
];

/** One whole emoji (flags, skin tones, ZWJ families) of what was typed. */
const EMOJI =
  /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]?(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]?)*/gu;

/** The last emoji typed, or null when there's none. */
export const lastEmoji = (text: string) => text.match(EMOJI)?.at(-1) ?? null;

/** A disc colour the API accepts (`AVATAR.BG`). */
export const isAvatarBg = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);

/** A new account's first face, picked at random from the grid; they can
 * change it any time. */
export const randomAvatarEmoji = () =>
  AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)]!;
