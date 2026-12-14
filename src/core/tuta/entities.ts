/**
 * Type-model definitions for the `sys` app, model version 150.
 *
 * Ported from tutao/tutanota (GPL-3.0) via tdwgm/tuta-alias. Each entity maps
 * friendly field names to the numeric field ids used on the wire.
 */

export type ScalarKind = "String" | "Number" | "Boolean" | "Bytes" | "Date" | "GeneratedId" | "CustomId";
export type AssocKind =
  | "ELEMENT_ASSOCIATION"
  | "LIST_ELEMENT_ASSOCIATION_GENERATED"
  | "LIST_ELEMENT_ASSOCIATION_CUSTOM"
  | "LIST_ASSOCIATION"
  | "AGGREGATION";
export type FieldKind = ScalarKind | AssocKind;
export type Cardinality = "One" | "ZeroOrOne" | "Any";

export interface FieldSpec {
  id: string;
  kind: FieldKind;
  card: Cardinality;
}

export type EntitySpec = Record<string, FieldSpec>;
export type EntityMap = Record<string, EntitySpec>;

export function isScalarKind(kind: FieldKind): kind is ScalarKind {
  return (
    kind === "String" ||
    kind === "Number" ||
    kind === "Boolean" ||
    kind === "Bytes" ||
    kind === "Date" ||
    kind === "GeneratedId" ||
    kind === "CustomId"
  );
}

export function isAssocKind(kind: FieldKind): kind is AssocKind {
  return !isScalarKind(kind);
}

const scalar = (id: string, kind: ScalarKind, card: Cardinality = "One"): FieldSpec => ({
  id,
  kind,
  card,
});
const assoc = (id: string, kind: AssocKind, card: Cardinality = "One"): FieldSpec => ({
  id,
  kind,
  card,
});

export const ENTITIES: EntityMap = {
  SaltData: {
    _format: scalar("418", "Number"),
    mailAddress: scalar("419", "String"),
  },
  SaltReturn: {
    _format: scalar("421", "Number"),
    salt: scalar("422", "Bytes"),
    kdfVersion: scalar("2133", "Number"),
  },
  CreateSessionData: {
    _format: scalar("1212", "Number"),
    mailAddress: scalar("1213", "String", "ZeroOrOne"),
    authVerifier: scalar("1214", "String", "ZeroOrOne"),
    clientIdentifier: scalar("1215", "String"),
    accessKey: scalar("1216", "Bytes", "ZeroOrOne"),
    authToken: scalar("1217", "String", "ZeroOrOne"),
    recoverCodeVerifier: scalar("1417", "String", "ZeroOrOne"),
    user: assoc("1218", "ELEMENT_ASSOCIATION", "ZeroOrOne"),
  },
  CreateSessionReturn: {
    _format: scalar("1220", "Number"),
    accessToken: scalar("1221", "String"),
    challenges: assoc("1222", "AGGREGATION", "Any"),
    user: assoc("1223", "ELEMENT_ASSOCIATION", "One"),
  },
  SecondFactorAuthData: {
    _format: scalar("542", "Number"),
    type: scalar("1230", "Number", "ZeroOrOne"),
    otpCode: scalar("1243", "Number", "ZeroOrOne"),
    u2f: assoc("1231", "AGGREGATION", "ZeroOrOne"),
    session: assoc("1232", "LIST_ELEMENT_ASSOCIATION_CUSTOM", "ZeroOrOne"),
    webauthn: assoc("1905", "AGGREGATION", "ZeroOrOne"),
  },
  SecondFactorAuthGetData: {
    _format: scalar("1234", "Number"),
    accessToken: scalar("1235", "String"),
  },
  SecondFactorAuthGetReturn: {
    _format: scalar("1237", "Number"),
    secondFactorPending: scalar("1238", "Boolean"),
  },
  MailAddressAliasServiceData: {
    _format: scalar("689", "Number"),
    mailAddress: scalar("690", "String"),
    group: assoc("691", "ELEMENT_ASSOCIATION", "One"),
  },
  MailAddressAliasServiceDataDelete: {
    _format: scalar("786", "Number"),
    mailAddress: scalar("787", "String"),
    restore: scalar("788", "Boolean"),
    group: assoc("789", "ELEMENT_ASSOCIATION", "One"),
  },
  MailAddressAliasGetIn: {
    _format: scalar("2096", "Number"),
    targetGroup: assoc("2097", "ELEMENT_ASSOCIATION", "One"),
  },
  MailAddressAliasServiceReturn: {
    _format: scalar("693", "Number"),
    nbrOfFreeAliases: scalar("694", "Number"),
    totalAliases: scalar("1069", "Number"),
    usedAliases: scalar("1070", "Number"),
    enabledAliases: scalar("1071", "Number"),
  },
  User: {
    _id: scalar("86", "GeneratedId"),
    _format: scalar("88", "Number"),
    salt: scalar("90", "Bytes", "ZeroOrOne"),
    accountType: scalar("92", "Number"),
    enabled: scalar("93", "Boolean"),
    kdfVersion: scalar("2132", "Number"),
    userGroup: assoc("95", "AGGREGATION", "One"),
    memberships: assoc("96", "AGGREGATION", "Any"),
    customer: assoc("99", "ELEMENT_ASSOCIATION", "ZeroOrOne"),
  },
  Customer: {
    _id: scalar("33", "GeneratedId"),
    _format: scalar("35", "Number"),
    type: scalar("36", "Number"),
    customerInfo: assoc("160", "LIST_ELEMENT_ASSOCIATION_GENERATED", "One"),
  },
  CustomerInfo: {
    _id: scalar("150", "GeneratedId"),
    _format: scalar("152", "Number"),
    domain: scalar("154", "String"),
    domainInfos: assoc("726", "AGGREGATION", "Any"),
  },
  GroupInfo: {
    _id: scalar("16", "GeneratedId"),
    _format: scalar("18", "Number"),
    mailAddress: scalar("22", "String", "ZeroOrOne"),
    group: assoc("20", "ELEMENT_ASSOCIATION", "One"),
    mailAddressAliases: assoc("687", "AGGREGATION", "Any"),
  },
  DomainInfo: {
    _id: scalar("697", "CustomId"),
    domain: scalar("698", "String"),
  },
  MailAddressAlias: {
    _id: scalar("685", "CustomId"),
    mailAddress: scalar("686", "String"),
    enabled: scalar("784", "Boolean"),
  },
  GroupMembership: {
    _id: scalar("26", "CustomId"),
    admin: scalar("28", "Boolean"),
    groupType: scalar("1030", "Number", "ZeroOrOne"),
    group: assoc("29", "ELEMENT_ASSOCIATION", "One"),
    groupInfo: assoc("30", "LIST_ELEMENT_ASSOCIATION_GENERATED", "One"),
  },
};

/** Nested aggregations need to know which entity each item is. */
export const AGGREGATION_REFS: Record<string, string> = {
  "CustomerInfo.domainInfos": "DomainInfo",
  "GroupInfo.mailAddressAliases": "MailAddressAlias",
  "User.memberships": "GroupMembership",
  "User.userGroup": "GroupMembership",
};
