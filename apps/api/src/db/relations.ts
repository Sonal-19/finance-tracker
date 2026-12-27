import { defineRelations } from "drizzle-orm";

import * as schema from "./schema";

export const relations = defineRelations(schema, (r) => ({
  accountsTable: {
    user: r.one.usersTable({
      from: r.accountsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    recurringRules: r.many.recurringRulesTable(),
    splits: r.many.splitsTable(),
    transactions: r.many.transactionsTable(),
    transfersOut: r.many.transfersTable({ alias: "transfers_fromAccountId" }),
    transfersIn: r.many.transfersTable({ alias: "transfers_toAccountId" }),
  },
  adminActionsTable: {
    admin: r.one.usersTable({
      from: r.adminActionsTable.adminId,
      to: r.usersTable.id,
    }),
    targetUser: r.one.usersTable({
      from: r.adminActionsTable.targetUserId,
      to: r.usersTable.id,
    }),
  },
  adminGrantsTable: {
    user: r.one.usersTable({
      from: r.adminGrantsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    granter: r.one.usersTable({
      from: r.adminGrantsTable.grantedBy,
      to: r.usersTable.id,
    }),
  },
  attachmentsTable: {
    user: r.one.usersTable({
      from: r.attachmentsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    transaction: r.one.transactionsTable({
      from: r.attachmentsTable.transactionId,
      to: r.transactionsTable.id,
    }),
  },
  authsTable: {
    user: r.one.usersTable({
      from: r.authsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  bookSharesTable: {
    user: r.one.usersTable({
      from: r.bookSharesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    book: r.one.booksTable({
      from: r.bookSharesTable.bookId,
      to: r.booksTable.id,
      optional: false,
    }),
    paymentClaims: r.many.paymentClaimsTable(),
  },
  booksTable: {
    bookShares: r.many.bookSharesTable(),
    user: r.one.usersTable({
      from: r.booksTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    paymentClaims: r.many.paymentClaimsTable(),
    recurringRules: r.many.recurringRulesTable(),
    splits: r.many.splitsTable(),
    transactions: r.many.transactionsTable(),
  },
  budgetsTable: {
    user: r.one.usersTable({
      from: r.budgetsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    category: r.one.categoriesTable({
      from: r.budgetsTable.categoryId,
      to: r.categoriesTable.id,
      optional: false,
    }),
  },
  categoriesTable: {
    budgets: r.many.budgetsTable(),
    user: r.one.usersTable({
      from: r.categoriesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    recurringRules: r.many.recurringRulesTable(),
    sharedRulesFrom: r.many.sharedCategoryRulesTable({
      alias: "sharedCategoryRules_sourceCategoryId",
    }),
    sharedRulesTo: r.many.sharedCategoryRulesTable({
      alias: "sharedCategoryRules_categoryId",
    }),
    sharedSplitPrefs: r.many.sharedSplitPrefsTable(),
    splits: r.many.splitsTable(),
    transactions: r.many.transactionsTable(),
  },
  chatMessageHidesTable: {
    message: r.one.chatMessagesTable({
      from: r.chatMessageHidesTable.messageId,
      to: r.chatMessagesTable.id,
      optional: false,
    }),
    user: r.one.usersTable({
      from: r.chatMessageHidesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  chatMessagesTable: {
    chatMessageHides: r.many.chatMessageHidesTable(),
    room: r.one.chatRoomsTable({
      from: r.chatMessagesTable.roomId,
      to: r.chatRoomsTable.id,
      optional: false,
    }),
    sender: r.one.usersTable({
      from: r.chatMessagesTable.senderId,
      to: r.usersTable.id,
    }),
    split: r.one.splitsTable({
      from: r.chatMessagesTable.splitId,
      to: r.splitsTable.id,
    }),
    settlement: r.one.settlementsTable({
      from: r.chatMessagesTable.settlementId,
      to: r.settlementsTable.id,
    }),
    replyTo: r.one.chatMessagesTable({
      from: r.chatMessagesTable.replyToId,
      to: r.chatMessagesTable.id,
      alias: "chatMessages_replyToId",
    }),
    replies: r.many.chatMessagesTable({ alias: "chatMessages_replyToId" }),
  },
  chatPresenceTable: {
    user: r.one.usersTable({
      from: r.chatPresenceTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  chatReadsTable: {
    room: r.one.chatRoomsTable({
      from: r.chatReadsTable.roomId,
      to: r.chatRoomsTable.id,
      optional: false,
    }),
    user: r.one.usersTable({
      from: r.chatReadsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  chatRoomsTable: {
    chatMessages: r.many.chatMessagesTable(),
    chatReads: r.many.chatReadsTable(),
    group: r.one.splitGroupsTable({
      from: r.chatRoomsTable.groupId,
      to: r.splitGroupsTable.id,
    }),
    lowUser: r.one.usersTable({
      from: r.chatRoomsTable.userLo,
      to: r.usersTable.id,
    }),
    highUser: r.one.usersTable({
      from: r.chatRoomsTable.userHi,
      to: r.usersTable.id,
    }),
  },
  devicePushTokensTable: {
    user: r.one.usersTable({
      from: r.devicePushTokensTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  eventsTable: {
    user: r.one.usersTable({
      from: r.eventsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    splits: r.many.splitsTable(),
    transactions: r.many.transactionsTable(),
  },
  goalContributionsTable: {
    goal: r.one.goalsTable({
      from: r.goalContributionsTable.goalId,
      to: r.goalsTable.id,
      optional: false,
    }),
  },
  goalsTable: {
    goalContributions: r.many.goalContributionsTable(),
    user: r.one.usersTable({
      from: r.goalsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  notificationsTable: {
    user: r.one.usersTable({
      from: r.notificationsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    recurring: r.one.recurringRulesTable({
      from: r.notificationsTable.recurringId,
      to: r.recurringRulesTable.id,
    }),
    reminder: r.one.remindersTable({
      from: r.notificationsTable.reminderId,
      to: r.remindersTable.id,
    }),
  },
  socialAccountsTable: {
    user: r.one.usersTable({
      from: r.socialAccountsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  passkeysTable: {
    user: r.one.usersTable({
      from: r.passkeysTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  paymentClaimsTable: {
    user: r.one.usersTable({
      from: r.paymentClaimsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    book: r.one.booksTable({
      from: r.paymentClaimsTable.bookId,
      to: r.booksTable.id,
      optional: false,
    }),
    share: r.one.bookSharesTable({
      from: r.paymentClaimsTable.shareId,
      to: r.bookSharesTable.id,
    }),
    transaction: r.one.transactionsTable({
      from: r.paymentClaimsTable.transactionId,
      to: r.transactionsTable.id,
    }),
  },
  peopleTable: {
    user: r.one.usersTable({
      from: r.peopleTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    linkedUser: r.one.usersTable({
      from: r.peopleTable.linkedUserId,
      to: r.usersTable.id,
    }),
    personShares: r.many.personSharesTable(),
    recurringShares: r.many.recurringSharesTable(),
    settlementClaims: r.many.settlementClaimsTable(),
    settlements: r.many.settlementsTable(),
    splitGroupMembers: r.many.splitGroupMembersTable(),
    splitShares: r.many.splitSharesTable(),
    splits: r.many.splitsTable(),
  },
  personSharesTable: {
    user: r.one.usersTable({
      from: r.personSharesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    person: r.one.peopleTable({
      from: r.personSharesTable.personId,
      to: r.peopleTable.id,
      optional: false,
    }),
    settlementClaims: r.many.settlementClaimsTable(),
  },
  pushSubscriptionsTable: {
    user: r.one.usersTable({
      from: r.pushSubscriptionsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  recurringRulesTable: {
    notifications: r.many.notificationsTable(),
    user: r.one.usersTable({
      from: r.recurringRulesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    category: r.one.categoriesTable({
      from: r.recurringRulesTable.categoryId,
      to: r.categoriesTable.id,
      optional: false,
    }),
    account: r.one.accountsTable({
      from: r.recurringRulesTable.accountId,
      to: r.accountsTable.id,
      optional: false,
    }),
    book: r.one.booksTable({
      from: r.recurringRulesTable.bookId,
      to: r.booksTable.id,
      optional: false,
    }),
    shares: r.many.recurringSharesTable({ alias: "recurringShares_ruleId" }),
    copiedFrom: r.many.recurringSharesTable({
      alias: "recurringShares_copyRuleId",
    }),
    transactions: r.many.transactionsTable(),
  },
  recurringSharesTable: {
    rule: r.one.recurringRulesTable({
      from: r.recurringSharesTable.ruleId,
      to: r.recurringRulesTable.id,
      optional: false,
      alias: "recurringShares_ruleId",
    }),
    owner: r.one.usersTable({
      from: r.recurringSharesTable.ownerId,
      to: r.usersTable.id,
      optional: false,
    }),
    person: r.one.peopleTable({
      from: r.recurringSharesTable.personId,
      to: r.peopleTable.id,
      optional: false,
    }),
    user: r.one.usersTable({
      from: r.recurringSharesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    copyRule: r.one.recurringRulesTable({
      from: r.recurringSharesTable.copyRuleId,
      to: r.recurringRulesTable.id,
      alias: "recurringShares_copyRuleId",
    }),
  },
  remindersTable: {
    notifications: r.many.notificationsTable(),
    user: r.one.usersTable({
      from: r.remindersTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  settlementClaimsTable: {
    user: r.one.usersTable({
      from: r.settlementClaimsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    person: r.one.peopleTable({
      from: r.settlementClaimsTable.personId,
      to: r.peopleTable.id,
      optional: false,
    }),
    share: r.one.personSharesTable({
      from: r.settlementClaimsTable.shareId,
      to: r.personSharesTable.id,
    }),
    settlement: r.one.settlementsTable({
      from: r.settlementClaimsTable.settlementId,
      to: r.settlementsTable.id,
    }),
  },
  settlementsTable: {
    chatMessages: r.many.chatMessagesTable(),
    settlementClaims: r.many.settlementClaimsTable(),
    user: r.one.usersTable({
      from: r.settlementsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    person: r.one.peopleTable({
      from: r.settlementsTable.personId,
      to: r.peopleTable.id,
      optional: false,
    }),
    group: r.one.splitGroupsTable({
      from: r.settlementsTable.groupId,
      to: r.splitGroupsTable.id,
    }),
  },
  sharedCategoryRulesTable: {
    user: r.one.usersTable({
      from: r.sharedCategoryRulesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    sourceCategory: r.one.categoriesTable({
      from: r.sharedCategoryRulesTable.sourceCategoryId,
      to: r.categoriesTable.id,
      optional: false,
      alias: "sharedCategoryRules_sourceCategoryId",
    }),
    category: r.one.categoriesTable({
      from: r.sharedCategoryRulesTable.categoryId,
      to: r.categoriesTable.id,
      optional: false,
      alias: "sharedCategoryRules_categoryId",
    }),
  },
  sharedSplitPrefsTable: {
    split: r.one.splitsTable({
      from: r.sharedSplitPrefsTable.splitId,
      to: r.splitsTable.id,
      optional: false,
    }),
    user: r.one.usersTable({
      from: r.sharedSplitPrefsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    category: r.one.categoriesTable({
      from: r.sharedSplitPrefsTable.categoryId,
      to: r.categoriesTable.id,
    }),
  },
  splitDisputesTable: {
    split: r.one.splitsTable({
      from: r.splitDisputesTable.splitId,
      to: r.splitsTable.id,
      optional: false,
    }),
    user: r.one.usersTable({
      from: r.splitDisputesTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  splitGroupMembersTable: {
    group: r.one.splitGroupsTable({
      from: r.splitGroupMembersTable.groupId,
      to: r.splitGroupsTable.id,
      optional: false,
    }),
    person: r.one.peopleTable({
      from: r.splitGroupMembersTable.personId,
      to: r.peopleTable.id,
      optional: false,
    }),
  },
  splitGroupsTable: {
    chatRooms: r.many.chatRoomsTable(),
    settlements: r.many.settlementsTable(),
    splitGroupMembers: r.many.splitGroupMembersTable(),
    user: r.one.usersTable({
      from: r.splitGroupsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    splits: r.many.splitsTable(),
  },
  splitSharesTable: {
    split: r.one.splitsTable({
      from: r.splitSharesTable.splitId,
      to: r.splitsTable.id,
      optional: false,
    }),
    person: r.one.peopleTable({
      from: r.splitSharesTable.personId,
      to: r.peopleTable.id,
    }),
  },
  splitsTable: {
    chatMessages: r.many.chatMessagesTable(),
    sharedSplitPrefs: r.many.sharedSplitPrefsTable(),
    splitDisputes: r.many.splitDisputesTable(),
    splitShares: r.many.splitSharesTable(),
    user: r.one.usersTable({
      from: r.splitsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    group: r.one.splitGroupsTable({
      from: r.splitsTable.groupId,
      to: r.splitGroupsTable.id,
    }),
    paidByPerson: r.one.peopleTable({
      from: r.splitsTable.paidByPersonId,
      to: r.peopleTable.id,
    }),
    category: r.one.categoriesTable({
      from: r.splitsTable.categoryId,
      to: r.categoriesTable.id,
    }),
    account: r.one.accountsTable({
      from: r.splitsTable.accountId,
      to: r.accountsTable.id,
    }),
    event: r.one.eventsTable({
      from: r.splitsTable.eventId,
      to: r.eventsTable.id,
    }),
    book: r.one.booksTable({ from: r.splitsTable.bookId, to: r.booksTable.id }),
    ownShares: r.many.transactionsTable({ alias: "transactions_splitId" }),
    sharedCopies: r.many.transactionsTable({
      alias: "transactions_sharedSplitId",
    }),
  },
  systemConfigHistoryTable: {
    modifier: r.one.usersTable({
      from: r.systemConfigHistoryTable.modifiedBy,
      to: r.usersTable.id,
    }),
  },
  transactionsTable: {
    attachments: r.many.attachmentsTable(),
    paymentClaims: r.many.paymentClaimsTable(),
    user: r.one.usersTable({
      from: r.transactionsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    category: r.one.categoriesTable({
      from: r.transactionsTable.categoryId,
      to: r.categoriesTable.id,
      optional: false,
    }),
    account: r.one.accountsTable({
      from: r.transactionsTable.accountId,
      to: r.accountsTable.id,
      optional: false,
    }),
    book: r.one.booksTable({
      from: r.transactionsTable.bookId,
      to: r.booksTable.id,
      optional: false,
    }),
    event: r.one.eventsTable({
      from: r.transactionsTable.eventId,
      to: r.eventsTable.id,
    }),
    split: r.one.splitsTable({
      from: r.transactionsTable.splitId,
      to: r.splitsTable.id,
      alias: "transactions_splitId",
    }),
    sharedSplit: r.one.splitsTable({
      from: r.transactionsTable.sharedSplitId,
      to: r.splitsTable.id,
      alias: "transactions_sharedSplitId",
    }),
    recurring: r.one.recurringRulesTable({
      from: r.transactionsTable.recurringId,
      to: r.recurringRulesTable.id,
    }),
    agent: r.one.agentsTable({
      from: r.transactionsTable.agentId,
      to: r.agentsTable.id,
    }),
  },
  transfersTable: {
    user: r.one.usersTable({
      from: r.transfersTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    fromAccount: r.one.accountsTable({
      from: r.transfersTable.fromAccountId,
      to: r.accountsTable.id,
      optional: false,
      alias: "transfers_fromAccountId",
    }),
    toAccount: r.one.accountsTable({
      from: r.transfersTable.toAccountId,
      to: r.accountsTable.id,
      optional: false,
      alias: "transfers_toAccountId",
    }),
  },
  userBlocksTable: {
    user: r.one.usersTable({
      from: r.userBlocksTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    blockedUser: r.one.usersTable({
      from: r.userBlocksTable.blockedUserId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  userConfigTable: {
    user: r.one.usersTable({
      from: r.userConfigTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  usersTable: {
    config: r.one.userConfigTable({
      from: r.usersTable.id,
      to: r.userConfigTable.userId,
    }),
  },
}));
