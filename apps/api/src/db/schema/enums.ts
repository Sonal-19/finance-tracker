import { pgEnum } from "drizzle-orm/pg-core";

export const txnTypes = ["credit", "debit"] as const;
export type TxnType = (typeof txnTypes)[number];
export const txnTypeEnum = pgEnum("txn_type", txnTypes);

export const frequencies = ["daily", "weekly", "monthly", "yearly"] as const;
export type Frequency = (typeof frequencies)[number];
export const frequencyEnum = pgEnum("frequency", frequencies);

export const userRoles = ["user", "admin"] as const;

export type UserRole = (typeof userRoles)[number];

export const userRoleEnum = pgEnum("user_role", userRoles);

export const taggedExpenseModes = ["manual", "auto"] as const;

export type TaggedExpenseMode = (typeof taggedExpenseModes)[number];

export const taggedExpenseModeEnum = pgEnum(
  "tagged_expense_mode",
  taggedExpenseModes,
);

export const userStatuses = ["active", "suspended"] as const;

export type UserStatus = (typeof userStatuses)[number];

export const userStatusEnum = pgEnum("user_status", userStatuses);

export const authStates = ["active", "revoked", "expired"] as const;

export type AuthState = (typeof authStates)[number];

export const authStateEnum = pgEnum("auth_state", authStates);

export const socialProviders = ["apple", "google"] as const;

export type SocialProvider = (typeof socialProviders)[number];

export const socialProviderEnum = pgEnum("social_provider", socialProviders);

export const otpPurposes = ["register", "reset_password"] as const;

export type OtpPurpose = (typeof otpPurposes)[number];

export const otpPurposeEnum = pgEnum("otp_purpose", otpPurposes);

export const pushProviders = ["apns", "fcm"] as const;

export type PushProvider = (typeof pushProviders)[number];

export const pushProviderEnum = pgEnum("push_provider", pushProviders);

export const apnsEnvironments = ["sandbox", "production"] as const;

export type ApnsEnvironment = (typeof apnsEnvironments)[number];

export const apnsEnvironmentEnum = pgEnum("apns_environment", apnsEnvironments);

export const adminPermissions = [
  "users.view",
  "users.create",
  "users.edit",
  "users.delete",
  "users.suspend",
  "users.password",
  "sessions.view",
  "sessions.revoke",
  "activity.view",
  "system_config.edit",
] as const;

export type AdminPermission = (typeof adminPermissions)[number];

export const adminPermissionEnum = pgEnum("admin_permission", adminPermissions);

export const adminActionTypes = [
  "create_user",
  "revoke_session",
  "revoke_all_sessions",
  "change_role",
  "suspend",
  "reactivate",
  "reset_password",
  "edit_user",
  "delete_user",
  "change_permissions",
  "transfer_master",
] as const;

export type AdminActionType = (typeof adminActionTypes)[number];

export const adminActionTypeEnum = pgEnum(
  "admin_action_type",
  adminActionTypes,
);

export const accountTypes = [
  "bank",
  "cash",
  "credit_card",
  "wallet",
  "other",
] as const;

export type AccountType = (typeof accountTypes)[number];

export const accountTypeEnum = pgEnum("account_type", accountTypes);

export const accountStatuses = ["active", "archived"] as const;

export type AccountStatus = (typeof accountStatuses)[number];

export const accountStatusEnum = pgEnum("account_status", accountStatuses);

export const bookTotals = ["included", "separate"] as const;

export type BookTotals = (typeof bookTotals)[number];

export const bookTotalsEnum = pgEnum("book_totals", bookTotals);

export const bookStatuses = ["active", "archived"] as const;

export type BookStatus = (typeof bookStatuses)[number];

export const bookStatusEnum = pgEnum("book_status", bookStatuses);

export const categoryOrigins = ["system", "custom"] as const;

export type CategoryOrigin = (typeof categoryOrigins)[number];

export const categoryOriginEnum = pgEnum("category_origin", categoryOrigins);

export const recurringStatuses = ["active", "paused", "completed"] as const;

export type RecurringStatus = (typeof recurringStatuses)[number];

export const recurringStatusEnum = pgEnum(
  "recurring_status",
  recurringStatuses,
);

export const recurringReminderModes = ["default", "custom", "off"] as const;

export type RecurringReminderMode = (typeof recurringReminderModes)[number];

export const recurringReminderModeEnum = pgEnum(
  "recurring_reminder_mode",
  recurringReminderModes,
);

export const reminderCadences = ["daily", "once"] as const;

export type ReminderCadence = (typeof reminderCadences)[number];

export const reminderCadenceEnum = pgEnum("reminder_cadence", reminderCadences);

export const recurringShareStatuses = [
  "pending",
  "accepted",
  "declined",
] as const;

export type RecurringShareStatus = (typeof recurringShareStatuses)[number];

export const recurringShareStatusEnum = pgEnum(
  "recurring_share_status",
  recurringShareStatuses,
);

export const reminderRepeats = [
  "once",
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;

export type ReminderRepeat = (typeof reminderRepeats)[number];

export const reminderRepeatEnum = pgEnum("reminder_repeat", reminderRepeats);

export const reminderStatuses = ["active", "paused", "done"] as const;

export type ReminderStatus = (typeof reminderStatuses)[number];

export const reminderStatusEnum = pgEnum("reminder_status", reminderStatuses);

export const notificationKinds = [
  "recurring",
  "reminder",
  "payment",
  "shared",
  "agent",
  "test",
] as const;

export type NotificationKind = (typeof notificationKinds)[number];

export const notificationKindEnum = pgEnum(
  "notification_kind",
  notificationKinds,
);

export const personRelations = ["friend", "office", "family", "other"] as const;

export type Relation = (typeof personRelations)[number];

export const relationEnum = pgEnum("relation", personRelations);

export const splitModes = ["trusted", "agree"] as const;

export type SplitMode = (typeof splitModes)[number];

export const splitModeEnum = pgEnum("split_mode", splitModes);

export const splitMethods = ["equal", "exact", "percent", "shares"] as const;

export type SplitMethod = (typeof splitMethods)[number];

export const splitMethodEnum = pgEnum("split_method", splitMethods);

export const ownShareModes = ["recorded", "skipped"] as const;

export type OwnShareMode = (typeof ownShareModes)[number];

export const ownShareModeEnum = pgEnum("own_share_mode", ownShareModes);

export const disputeStatuses = ["open", "resolved", "withdrawn"] as const;

export type DisputeStatus = (typeof disputeStatuses)[number];

export const disputeStatusEnum = pgEnum("dispute_status", disputeStatuses);

export const sharedSplitDecisions = ["added", "skipped", "awaiting"] as const;

export type SharedSplitDecision = (typeof sharedSplitDecisions)[number];

export const sharedSplitDecisionEnum = pgEnum(
  "shared_split_decision",
  sharedSplitDecisions,
);

export const settlementDirections = ["received", "paid"] as const;

export type SettlementDirection = (typeof settlementDirections)[number];

export const settlementDirectionEnum = pgEnum(
  "settlement_direction",
  settlementDirections,
);

export const settlementStatuses = ["confirmed", "pending", "rejected"] as const;

export type SettlementStatus = (typeof settlementStatuses)[number];

export const settlementStatusEnum = pgEnum(
  "settlement_status",
  settlementStatuses,
);

export const shareAttachmentModes = ["hidden", "shown"] as const;

export type ShareAttachmentMode = (typeof shareAttachmentModes)[number];

export const shareAttachmentModeEnum = pgEnum(
  "share_attachment_mode",
  shareAttachmentModes,
);

export const sharePayButtonModes = ["hidden", "shown"] as const;

export type SharePayButtonMode = (typeof sharePayButtonModes)[number];

export const sharePayButtonModeEnum = pgEnum(
  "share_pay_button_mode",
  sharePayButtonModes,
);

export const paymentClaimStatuses = [
  "pending",
  "confirmed",
  "dismissed",
] as const;

export type PaymentClaimStatus = (typeof paymentClaimStatuses)[number];

export const paymentClaimStatusEnum = pgEnum(
  "payment_claim_status",
  paymentClaimStatuses,
);

export const shareParticipantModes = ["shown", "hidden"] as const;

export type ShareParticipantMode = (typeof shareParticipantModes)[number];

export const shareParticipantModeEnum = pgEnum(
  "share_participant_mode",
  shareParticipantModes,
);

export const chatRoomKinds = ["direct", "group"] as const;

export type ChatRoomKind = (typeof chatRoomKinds)[number];

export const chatRoomKindEnum = pgEnum("chat_room_kind", chatRoomKinds);

export const chatMessageKinds = [
  "text",
  "attachment",
  "split",
  "settlement",
  "dispute",
  "system",
] as const;

export type ChatMessageKind = (typeof chatMessageKinds)[number];

export const chatMessageKindEnum = pgEnum(
  "chat_message_kind",
  chatMessageKinds,
);

export const agentKinds = [
  "claude",
  "chatgpt",
  "muse",
  "nixi",
  "custom",
] as const;

export type AgentKind = (typeof agentKinds)[number];

export const agentKindEnum = pgEnum("agent_kind", agentKinds);

export const agentStates = [
  "invited",
  "pending",
  "approved",
  "denied",
  "revoked",
] as const;

export type AgentState = (typeof agentStates)[number];

export const agentStateEnum = pgEnum("agent_state", agentStates);

export const agentAccessLevels = [
  "read",
  "add",
  "edit",
  "ask",
  "full",
] as const;

export type AgentAccess = (typeof agentAccessLevels)[number];

export const agentAccessEnum = pgEnum("agent_access", agentAccessLevels);

export const agentActivityActions = [
  "add",
  "change",
  "delete",
  "denied",
] as const;

export type AgentActivityAction = (typeof agentActivityActions)[number];

export const agentActivityActionEnum = pgEnum(
  "agent_activity_action",
  agentActivityActions,
);

export const agentApprovalStates = [
  "pending",
  "approved",
  "denied",
  "used",
] as const;

export type AgentApprovalState = (typeof agentApprovalStates)[number];

export const agentApprovalStateEnum = pgEnum(
  "agent_approval_state",
  agentApprovalStates,
);
