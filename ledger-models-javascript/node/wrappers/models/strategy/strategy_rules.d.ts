import { StrategyProto } from '../../../fintekkers/models/strategy/strategy_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
/**
 * Strategy input rules (LM-652): JS counterpart of Java's StrategyRules
 * (docs/adr/strategy_role.md). Pure: proto in, violations out.
 *
 * Rules, checked in this order: `uuid` is set, `as_of` is set and
 * `strategy_name` is non-empty: the fields Java's Strategy constructor
 * requires. `role` is optional: no rule reads it, so an unset role
 * (UNKNOWN_STRATEGY_ROLE) and every role value pass. The StrategyRoleProto
 * comment defines the roles. Never throws on bad or unset input; null or
 * undefined is checked as an empty StrategyProto. The Strategy wrapper does
 * not call these rules.
 */
export declare const UUID_FIELD = "uuid";
export declare const AS_OF = "as_of";
export declare const STRATEGY_NAME = "strategy_name";
/** Returns every field-level violation on this strategy, or an empty array when it is valid. */
export declare function validate(proto: StrategyProto | null | undefined): FieldViolationProto[];
/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export declare function requireValid(proto: StrategyProto | null | undefined): void;
