import type { PriceProto } from "../../../fintekkers/models/price/price_pb";
import { PriceTypeProto } from "../../../fintekkers/models/price/price_type_pb";
import { TransactionType } from "./transaction_type";
import { StrategyAllocationProto } from "../../../fintekkers/models/strategy/strategy_allocation_pb";
import { TransactionProto } from "../../../fintekkers/models/transaction/transaction_pb";
import type { SettlementStatusProto } from "../../../fintekkers/models/transaction/settlement_status_pb";
import { FieldProto } from "../../../fintekkers/models/position/field_pb";
import { PositionStatusProto } from "../../../fintekkers/models/position/position_status_pb";
import Security from "../security/security";
import Portfolio from "../portfolio/portfolio";
import { ZonedDateTime } from "../utils/datetime";
import { UUID } from "../utils/uuid";
import { Decimal } from "decimal.js";
import LinkResolver from "../../util/link-resolver";
/** LM-646: the settlement status setter refuses a link transaction, the same in Python, JS and Rust. */
export declare const SETTLEMENT_STATUS_ON_LINK = "settlement_status cannot be set on a link transaction";
interface TransactionConstructorParams {
    tradeDate: Date;
    settlementDate: Date;
    asOfDate: Date;
    price: Decimal;
    security: Security;
    transactionType: TransactionType;
    portfolio: Portfolio;
    quantity: Decimal;
    /**
     * The trade price's type, passed through unchanged. When omitted (or
     * UNKNOWN_PRICE_TYPE) it is the default for the security's product_type in
     * hierarchy.json default_price_types (LM-461); a product with no default
     * throws NoDefaultPriceTypeError and nothing is built.
     */
    priceType?: PriceTypeProto;
}
declare class Transaction {
    proto: TransactionProto;
    /** A link keeps refusing writes after it hydrates: `proto` is then the LinkCache's shared copy. */
    private readonly fromLink;
    constructor(protoOrParams: TransactionProto | TransactionConstructorParams);
    /**
     * Nested Price defaults, filled once at construction (parity with Java
     * Transaction(TransactionProto) and Python Transaction.__init__): a non-link
     * price with no UUID (unset or empty raw_uuid) gets UUID.random(); a non-link
     * price with no as_of gets the transaction's as_of, the same rule
     * buildProtoFromParams uses via Price.create. Set values are never
     * overwritten; link prices pass through as sent. The nested security has
     * its own fill: fillSecurityDefaults. Returns a clone when filling, so the
     * caller's message is not mutated.
     */
    private static fillPriceDefaults;
    /**
     * Nested Security defaults, filled once at construction (LM-276, parity
     * with Java Transaction(TransactionProto), Python Transaction.__init__ and
     * Rust): a non-link security with no UUID (unset or empty raw_uuid) gets
     * UUID.random(), and so does its non-link settlement_currency. Without
     * this, getSecurity().getID() has no stable ID. Set UUIDs are never
     * overwritten; a link security (and anything inside it) and a link
     * currency pass through as sent. Applies to the wrapped proto only, not to
     * a proto hydrated later. Returns a clone when filling, so the caller's
     * message is not mutated.
     */
    private static fillSecurityDefaults;
    private static hasUsableUuid;
    /**
     * Builds a complete TransactionProto from constructor parameters
     */
    private buildProtoFromParams;
    toString(): string;
    getFields(): FieldProto[];
    getField(field: FieldProto): any;
    isLink(): boolean;
    /**
     * Async hydration via `LinkResolver`. Mirrors `Security.hydrate()` and
     * `Portfolio.hydrate()`. Returns `this` so it can be chained:
     *
     *   const t = await new Transaction(linkProto).hydrate();
     *   console.log(t.getPortfolio().getPortfolioName());
     */
    hydrate(resolver?: LinkResolver): Promise<this>;
    /**
     * Lazy hydration. On a link-mode proto, swap in the resolved proto from
     * LinkCache. On cache miss, throws — caller must pre-warm via
     * `await transaction.hydrate()` or LinkResolver. Cache-only by design
     * (sync getter API mirrors Security/Portfolio).
     * See docs/adr/lazy-link-hydration.md.
     */
    private ensureHydrated;
    getID(): UUID;
    getAsOf(): ZonedDateTime;
    getPortfolio(): Portfolio;
    getSecurity(): Security;
    getStrategyAllocation(): StrategyAllocationProto;
    getPrice(): PriceProto;
    getQuantity(): Decimal;
    getIssuerName(): string;
    getDirectedQuantity(): Decimal;
    getTradeDate(): Date | null;
    getSettlementDate(): Date | null;
    /** LM-646: the settlement status; UNSPECIFIED when it is unset. */
    getSettlementStatus(): SettlementStatusProto;
    /**
     * LM-646: sets the settlement status here and on each cash child, as Java
     * Transaction.setSettlementStatus does. A link transaction, hydrated or
     * not, throws ModelValidationError on settlement_status: writing would
     * change the LinkCache copy every other wrapper of that UUID reads.
     */
    setSettlementStatus(status: SettlementStatusProto): void;
    getTransactionType(): TransactionType;
    getTradeName(): string;
    getPositionStatus(): PositionStatusProto;
    /**
     * LM-690: the Pub 550 premium carried into this leg's cost or proceeds
     * (premium_basis_adjustment), or null when unset. Cost or proceeds =
     * price x quantity + this. Only an option event's underlier leg carries it.
     */
    getPremiumBasisAdjustment(): Decimal | null;
    getChildrenTransactions(): TransactionProto[];
    /**
     * Adds a child transaction to this transaction's proto
     * @param child - The child transaction to add
     */
    addChildTransaction(child: Transaction): void;
    /**
     * Checks if this transaction's security is cash
     * @returns true if the security is cash, false otherwise
     */
    isCashSecurity(): boolean;
    /**
     * Searches child transactions for a cash transaction
     * @returns The cash transaction if found, null otherwise
     */
    getCashTransaction(): Transaction | null;
    equals(other: Transaction): boolean;
    /**
     * Creates a cash transaction associated with a parent transaction.
     * The cash transaction represents the cash impact of the parent transaction.
     * @param cashSecurity - The cash security (e.g., USD)
     * @param parentTransaction - The parent transaction for which to create the cash transaction
     * @returns The created cash transaction
     */
    static createCashTransaction(cashSecurity: Security, parentTransaction: Transaction): Transaction;
    /**
     * Creates a maturation transaction for a bond.
     * @param transaction - The parent transaction (must be for a bond security)
     * @param transactionType - The transaction type (MATURATION or MATURATION_OFFSET)
     * @param cashSecurity - The cash security to use for the cash impact
     */
    static addMaturationTransaction(transaction: Transaction, transactionType: TransactionType, cashSecurity: Security): void;
    /**
     * Generates additional transactions associated with this transaction.
     * For instance, a Buy transaction on a bond will also create the maturation transaction.
     * @param transaction - The parent transaction
     * @param cashSecurity - The cash security to use for cash impacts
     */
    static addDerivedTransactions(transaction: Transaction, cashSecurity: Security): void;
    /**
     * Adds a cash impact transaction to this transaction.
     * If the transaction's security is not cash, creates a cash transaction.
     * @param transaction - The transaction to add cash impact to
     * @param cashSecurity - The cash security (e.g., USD) to use for the cash transaction
     */
    static addCashImpact(transaction: Transaction, cashSecurity: Security): void;
}
/**
 * Adds a `cashTransactionType` cash child of `bookAmount` to the parent, copying its dates,
 * as_of, portfolio, position status, settlement status, strategy allocation
 * and trade name, and returns it. The one cash child builder:
 * Transaction.createCashTransaction and buildExerciseChildren (LM-690, the
 * option event's cash leg) call it. Not part of the public API: Java's
 * addCashChild is package-private.
 * @internal
 */
export declare function addCashChild(cashSecurity: Security, parentTransaction: Transaction, cashTransactionType: TransactionType, bookAmount: Decimal): Transaction;
export default Transaction;
