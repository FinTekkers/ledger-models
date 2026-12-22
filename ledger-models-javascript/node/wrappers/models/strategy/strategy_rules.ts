import { StrategyProto } from '../../../fintekkers/models/strategy/strategy_pb';
import type { FieldViolationProto } from '../../../fintekkers/requests/util/errors/field_violation_pb';
import { ModelValidationError, violation } from '../errors';
import { UUID } from '../utils/uuid';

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

export const UUID_FIELD = 'uuid';
export const AS_OF = 'as_of';
export const STRATEGY_NAME = 'strategy_name';

/** Returns every field-level violation on this strategy, or an empty array when it is valid. */
export function validate(proto: StrategyProto | null | undefined): FieldViolationProto[] {
    const p = proto ?? new StrategyProto();
    const id = objectIdOf(p);
    const out: FieldViolationProto[] = [];
    if (!p.hasUuid()) {
        out.push(violation(UUID_FIELD, id, 'uuid is required'));
    }
    if (!p.hasAsOf()) {
        out.push(violation(AS_OF, id, 'as_of is required'));
    }
    if (!p.getStrategyName()) {
        out.push(violation(STRATEGY_NAME, id, 'strategy_name is required'));
    }
    return out;
}

/** Throws ModelValidationError carrying every violation if `validate` finds any. */
export function requireValid(proto: StrategyProto | null | undefined): void {
    const violations = validate(proto);
    if (violations.length > 0) throw new ModelValidationError(violations);
}

/** The strategy's UUID, or undefined when it has none or it is not 16 bytes. */
function objectIdOf(proto: StrategyProto): UUID | undefined {
    const raw = proto.getUuid()?.getRawUuid_asU8();
    return raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
}
