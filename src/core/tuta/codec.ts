/**
 * Pack/unpack Tuta's numeric-field-id wire format.
 *
 * Ported from tutao/tutanota (GPL-3.0) via tdwgm/tuta-alias
 * (internal/typemodel/codec.go). Values are sent as strings and associations
 * as arrays of ids or [listId, elementId] pairs.
 */
import { bytesToBase64, base64ToBytes } from "./bytes";
import {
  AGGREGATION_REFS,
  ENTITIES,
  isScalarKind,
  type Cardinality,
  type FieldKind,
  type ScalarKind,
} from "./entities";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type WireObject = Record<string, JsonValue>;
export type DecodedObject = Record<string, unknown>;

function encScalar(value: unknown, kind: ScalarKind): JsonValue {
  if (value === null || value === undefined) return null;
  switch (kind) {
    case "Boolean":
      return value ? "1" : "0";
    case "Number":
    case "Date":
      return String(value);
    case "Bytes":
      if (value instanceof Uint8Array) return bytesToBase64(value);
      return String(value);
    default:
      return String(value);
  }
}

function encAssoc(value: unknown, kind: FieldKind, card: Cardinality): JsonValue[] {
  if (value === null || value === undefined) return [];
  switch (kind) {
    case "AGGREGATION":
      if (Array.isArray(value)) return value as JsonValue[];
      if (typeof value === "object") return [value as JsonValue];
      return [value as JsonValue];
    case "LIST_ELEMENT_ASSOCIATION_GENERATED":
    case "LIST_ELEMENT_ASSOCIATION_CUSTOM": {
      if (Array.isArray(value)) {
        if (value.length === 2 && typeof value[0] === "string" && typeof value[1] === "string") {
          return [[value[0], value[1]]];
        }
        return value as JsonValue[];
      }
      throw new Error(`list-element association: expected a pair, got ${typeof value}`);
    }
    default:
      if (Array.isArray(value)) return value as JsonValue[];
      return [value as JsonValue];
  }
}

/** Convert a friendly object into the envelope Tuta expects. */
export function pack(entityName: string, data: Record<string, unknown>): WireObject {
  const spec = ENTITIES[entityName];
  if (!spec) throw new Error(`unknown entity "${entityName}"`);

  const out: WireObject = {};
  for (const [name, field] of Object.entries(spec)) {
    const present = Object.prototype.hasOwnProperty.call(data, name);
    const value = data[name];

    if (isScalarKind(field.kind)) {
      if (!present && field.card === "One") {
        throw new Error(`${entityName}.${name} is required`);
      }
      out[field.id] = present ? encScalar(value, field.kind) : null;
      continue;
    }

    if (!present && field.card === "One") {
      throw new Error(`${entityName}.${name} is required`);
    }
    out[field.id] = present ? encAssoc(value, field.kind, field.card) : [];
  }
  return out;
}

function decScalar(raw: JsonValue | undefined, kind: ScalarKind): unknown {
  if (raw === null || raw === undefined) return null;
  switch (kind) {
    case "Boolean":
      if (typeof raw === "boolean") return raw;
      return raw === "1";
    case "Number":
      if (typeof raw === "string") {
        const parsed = Number.parseInt(raw, 10);
        return Number.isNaN(parsed) ? null : parsed;
      }
      return raw;
    case "Bytes":
      if (typeof raw === "string") return raw === "" ? new Uint8Array() : base64ToBytes(raw);
      return raw;
    case "Date":
      if (typeof raw === "string") {
        const parsed = Number.parseInt(raw, 10);
        return Number.isNaN(parsed) ? null : parsed;
      }
      return raw;
    default:
      return raw;
  }
}

function decAssoc(
  parent: string,
  fieldName: string,
  raw: JsonValue | undefined,
  kind: FieldKind,
  card: Cardinality,
): unknown {
  if (raw === null || raw === undefined) return card === "ZeroOrOne" ? null : [];
  if (!Array.isArray(raw)) return raw;
  if (raw.length === 0) return card === "ZeroOrOne" ? null : [];

  switch (kind) {
    case "AGGREGATION": {
      const ref = AGGREGATION_REFS[`${parent}.${fieldName}`];
      if (!ref) return raw;
      return raw.map((item) => {
        if (item === null || typeof item !== "object" || Array.isArray(item)) {
          throw new Error(`${parent}.${fieldName}: aggregation item is not an object`);
        }
        return unpack(ref, item as WireObject);
      });
    }
    case "LIST_ELEMENT_ASSOCIATION_GENERATED":
    case "LIST_ELEMENT_ASSOCIATION_CUSTOM": {
      const first = raw[0];
      if (card === "One" && raw.length === 1 && Array.isArray(first) && first.length === 2) {
        return [String(first[0]), String(first[1])];
      }
      return raw;
    }
    case "ELEMENT_ASSOCIATION":
      if (raw.length === 1) return raw[0];
      return raw;
    default:
      return raw;
  }
}

/** Convert a wire envelope into a friendly object. */
export function unpack(entityName: string, raw: WireObject): DecodedObject {
  const spec = ENTITIES[entityName];
  if (!spec) throw new Error(`unknown entity "${entityName}"`);

  const out: DecodedObject = {};
  for (const [name, field] of Object.entries(spec)) {
    const value = raw[field.id];
    out[name] = isScalarKind(field.kind)
      ? decScalar(value, field.kind)
      : decAssoc(entityName, name, value, field.kind, field.card);
  }
  return out;
}
