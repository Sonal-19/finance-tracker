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

const EMOJI =
  /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]?(?:\u200D\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]?)*/gu;

export const lastEmoji = (text: string) => text.match(EMOJI)?.at(-1) ?? null;

export const isAvatarBg = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s);

export const randomAvatarEmoji = () =>
  AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)]!;
