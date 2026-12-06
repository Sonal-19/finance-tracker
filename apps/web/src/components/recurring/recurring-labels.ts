export const FREQ_LABEL = {
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
} as const;

export const STATUS_LABEL = {
  pending: "Invited",
  accepted: "Accepted",
  declined: "Declined",
} as const;

/** "Asha (@asha)", or just the name without a username. */
export const ownerOf = (x: {
  ownerName: string;
  ownerUsername: string | null;
}) => (x.ownerUsername ? `${x.ownerName} (@${x.ownerUsername})` : x.ownerName);
