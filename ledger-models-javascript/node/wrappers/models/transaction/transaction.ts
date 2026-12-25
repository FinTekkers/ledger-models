//Models
import type { PriceProto } from "../../../fintekkers/models/price/price_pb";
import { PriceTypeProto } from "../../../fintekkers/models/price/price_type_pb";
import type { SecurityProto } from "../../../fintekkers/models/security/security_pb";
import { TransactionType } from "./transaction_type";
import { TransactionTypeProto } from "../../../fintekkers/models/transaction/transaction_type_pb";
import { StrategyAllocationProto } from "../../../fintekkers/models/strategy/strategy_allocation_pb";
import { TransactionProto } from "../../../fintekkers/models/transaction/transaction_pb";
import type { SettlementStatusProto } from "../../../fintekkers/models/transaction/settlement_status_pb";
import { FieldProto } from "../../../fintekkers/models/position/field_pb";
import { PositionStatusProto } from "../../../fintekkers/models/position/position_status_pb";
import type { DecimalValueProto } from "../../../fintekkers/models/util/decimal_value_pb";

import Security from "../security/security";
import Portfolio from "../portfolio/portfolio";
import Price, { resolvedPriceDecimal } from "../price/Price";
import { resolveTradePriceType } from "../security/default_price_types";
import { contractMultiplier } from "../security/contract_multiplier";
import { ProductTypeProto } from "../../../fintekkers/models/security/product_type_pb";

//Model Utils
import { ZonedDateTime } from "../utils/datetime";
import { UUID } from "../utils/uuid";
import { dateToLocalDateProto, localDateProtoToDate } from "../utils/date";
import { Decimal } from "decimal.js";
import * as LinkCacheModule from "../../util/link-cache";
import { decodeDecimal, encodeDecimal, fromDecimalJs, isUnsetDecimal, toDecimalJs, withField } from "../utils/decimal";
import LinkResolver from "../../util/link-resolver";
import { ObjectTypeProto } from '../../../fintekkers/models/util/object_type_pb';
import { stamp } from '../../util/object-types';
import { ModelValidationError, violation } from "../errors";
import { PAYDOWN_OFFSET_HAS_NO_CASH_CHILD, SETTLEMENT_STATUS, TRANSACTION_TYPE, isCash } from "./transaction_rules";

/** LM-646: the settlement status setter refuses a link transaction, the same in Python, JS and Rust. */
export const SETTLEMENT_STATUS_ON_LINK = 'settlement_status cannot be set on a link transaction';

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

class Transaction {
  proto: TransactionProto;
  /** A link keeps refusing writes after it hydrates: `proto` is then the LinkCache's shared copy. */
  private readonly fromLink: boolean;

  constructor(protoOrParams: TransactionProto | TransactionConstructorParams) {
    this.fromLink = protoOrParams instanceof TransactionProto && protoOrParams.getIsLink();
    if (protoOrParams instanceof TransactionProto) {
      // A non-link transaction must carry as_of (ModelValidationError naming
      // transaction.as_of); a link stub may omit it. Never defaulted.
      if (!protoOrParams.getIsLink()) {
        ZonedDateTime.fromRequired(protoOrParams.getAsOf(), 'transaction.as_of');
      }
      this.proto = Transaction.fillSecurityDefaults(Transaction.fillPriceDefaults(protoOrParams));
    } else {
      this.proto = this.buildProtoFromParams(protoOrParams);
    }
  }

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
  private static fillPriceDefaults(proto: TransactionProto): TransactionProto {
    const price = proto.getPrice();
    if (!price || price.getIsLink()) return proto;
    const uuid = price.getUuid();
    const missingUuid = !uuid || uuid.getRawUuid_asU8().length === 0;
    const missingAsOf = !price.hasAsOf() && proto.hasAsOf();
    if (!missingUuid && !missingAsOf) return proto;

    const filled = proto.clone();
    const filledPrice = filled.getPrice()!;
    if (missingUuid) filledPrice.setUuid(UUID.random().toUUIDProto());
    if (missingAsOf) filledPrice.setAsOf(filled.getAsOf()!.clone());
    return filled;
  }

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
  private static fillSecurityDefaults(proto: TransactionProto): TransactionProto {
    const security = proto.getSecurity();
    if (!security || security.getIsLink()) return proto;
    const missingSecurityUuid = !Transaction.hasUsableUuid(security);
    const currency = security.getSettlementCurrency();
    const missingCurrencyUuid = !!currency && !currency.getIsLink() && !Transaction.hasUsableUuid(currency);
    if (!missingSecurityUuid && !missingCurrencyUuid) return proto;

    const filled = proto.clone();
    const filledSecurity = filled.getSecurity()!;
    if (missingSecurityUuid) filledSecurity.setUuid(UUID.random().toUUIDProto());
    if (missingCurrencyUuid) filledSecurity.getSettlementCurrency()!.setUuid(UUID.random().toUUIDProto());
    return filled;
  }

  private static hasUsableUuid(security: SecurityProto): boolean {
    const uuid = security.getUuid();
    return !!uuid && uuid.getRawUuid_asU8().length > 0;
  }

  /**
   * Builds a complete TransactionProto from constructor parameters
   */
  private buildProtoFromParams(params: TransactionConstructorParams): TransactionProto {
    // First, so a product with no default builds nothing (LM-461).
    const priceType = resolveTradePriceType(params.security?.proto, params.priceType);

    const transactionProto = new TransactionProto();
    stamp(transactionProto, ObjectTypeProto.OBJECT_TYPE_TRANSACTION);
    transactionProto.setUuid(UUID.random().toUUIDProto());

    // Convert asOfDate to ZonedDateTime and set on transaction
    const asOfZonedDateTime = ZonedDateTime.from(params.asOfDate);
    transactionProto.setAsOf(asOfZonedDateTime.toProto());

    // Convert tradeDate and settlementDate to LocalDateProto
    transactionProto.setTradeDate(dateToLocalDateProto(params.tradeDate));
    transactionProto.setSettlementDate(dateToLocalDateProto(params.settlementDate));

    // Create Price using Price.create() factory method
    const price = Price.create(params.price, params.security, asOfZonedDateTime, priceType);
    transactionProto.setPrice(price.proto);

    // Set security, transaction type, and portfolio from their protos
    transactionProto.setSecurity(params.security.proto);
    transactionProto.setTransactionType(params.transactionType.proto);
    transactionProto.setPortfolio(params.portfolio.proto);

    // Convert quantity to DecimalValueProto
    transactionProto.setQuantity(encodeDecimal(fromDecimalJs(params.quantity)));

    // Create and set an empty StrategyAllocationProto
    const strategyAllocationProto = new StrategyAllocationProto();
    stamp(strategyAllocationProto, ObjectTypeProto.OBJECT_TYPE_STRATEGY_ALLOCATION);
    transactionProto.setStrategyAllocation(strategyAllocationProto);

    // Set default position status
    transactionProto.setPositionStatus(PositionStatusProto.EXECUTED);

    return transactionProto;
  }

  toString(): string {
    try {
      const validTo: string =
        this.proto.getValidTo()?.toString() ?? "NULL";

      const validFrom: string =
        this.proto.getValidFrom()?.toString() ?? "NULL";

      const strategyAllocation =
        this.proto.getStrategyAllocation()?.toString() ?? "NULL";

      return `${/*this.proto.isCancelled()*/ false ? "INVALIDATED: " : ""}TXN[${this.getID().toString()}], ` +
        `TradeDate[${this.getTradeDate()?.toString() ?? "NULL"}], TxnType[${this.getTransactionType()}], Price[${this.getPrice()}], Quantity[${this.getQuantity()}], ` +
        `AsOf[${this.getAsOf().toString()}], Portfolio[${this.getPortfolio().getPortfolioName()}], Issuer[${this.getSecurity().getIssuerName()}], ` +
        `ValidFrom[${validFrom}], ValidTo[${validTo}], Strategy[${strategyAllocation}]`;
    } catch (e) {
      console.error(e);
      return `Transaction toString() serialization failed: ${e}`;
    }
  }

  getFields(): FieldProto[] {
    return [FieldProto.ID, FieldProto.SECURITY_ID, FieldProto.AS_OF, FieldProto.ASSET_CLASS, FieldProto.IDENTIFIER];
  }

  getField(field: FieldProto): any {
    switch (field) {
      case FieldProto.ID:
      case FieldProto.SECURITY_ID:
        return this.getID();
      case FieldProto.AS_OF:
        return this.getAsOf();
      case FieldProto.ASSET_CLASS:
        return this.getSecurity().getAssetClass();
      case FieldProto.PRODUCT_CLASS:
        return this.getSecurity().getProductClass();
      case FieldProto.PRODUCT_TYPE:
        return this.getSecurity().getProductType();
      case FieldProto.IDENTIFIER: {
        const ids = this.getSecurity().getIdentifiers();
        return ids.length > 0 ? ids[0] : null;
      }
      case FieldProto.TENOR:
      case FieldProto.ADJUSTED_TENOR:
        throw new Error('Not implemented yet');
      case FieldProto.MATURITY_DATE:
        throw new Error('Not implemented yet');
      default:
        throw new Error(`Field not mapped in Security wrapper: ${field}`);
    }
  }

  isLink(): boolean {
    return this.proto.getIsLink();
  }

  /**
   * Async hydration via `LinkResolver`. Mirrors `Security.hydrate()` and
   * `Portfolio.hydrate()`. Returns `this` so it can be chained:
   *
   *   const t = await new Transaction(linkProto).hydrate();
   *   console.log(t.getPortfolio().getPortfolioName());
   */
  async hydrate(resolver?: LinkResolver): Promise<this> {
    if (!this.proto.getIsLink()) return this;
    const uuidProto = this.proto.getUuid();
    if (!uuidProto) {
      throw new Error("Cannot hydrate a link-mode Transaction with no UUID set.");
    }
    const uuid = UUID.fromU8Array(uuidProto.getRawUuid_asU8());
    const asOfProto = this.proto.getAsOf() ?? undefined;
    const r = resolver ?? LinkResolver.getDefault();
    const resolved = await r.getTransaction(uuid, asOfProto);
    this.proto = resolved.proto;
    return this;
  }

  /**
   * Lazy hydration. On a link-mode proto, swap in the resolved proto from
   * LinkCache. On cache miss, throws — caller must pre-warm via
   * `await transaction.hydrate()` or LinkResolver. Cache-only by design
   * (sync getter API mirrors Security/Portfolio).
   * See docs/adr/lazy-link-hydration.md.
   */
  private ensureHydrated(): void {
    if (!this.proto.getIsLink()) return;
    const uuidProto = this.proto.getUuid();
    if (!uuidProto) throw new Error("Cannot read fields on link-mode Transaction with no UUID set.");
    const uuidKey = UUID.fromU8Array(uuidProto.getRawUuid_asU8()).toString();
    const asOfProto = this.proto.getAsOf();
    const asOf = asOfProto ? new ZonedDateTime(asOfProto) : null;
    const cached = LinkCacheModule.TRANSACTION.get(uuidKey, asOf);
    if (cached) {
      this.proto = cached;
      return;
    }
    throw new Error(
      `Cannot read fields on link-mode Transaction uuid=${uuidKey} `
      + `— LinkCache miss. Call \`await transaction.hydrate()\` first, `
      + `or pre-warm via LinkResolver. `
      + `See docs/adr/lazy-link-hydration.md.`
    );
  }

  getID(): UUID {
    const uuid = this.proto.getUuid();
    if (!uuid) throw new Error("UUID is required");
    return UUID.fromU8Array(uuid.getRawUuid_asU8());
  }

  getAsOf(): ZonedDateTime {
    return ZonedDateTime.fromRequired(this.proto.getAsOf(), 'transaction.as_of');
  }

  getPortfolio(): Portfolio {
    this.ensureHydrated();
    const portfolio = this.proto.getPortfolio();
    if (!portfolio) throw new Error("Portfolio is required");
    return new Portfolio(portfolio);
  }

  getSecurity(): Security {
    this.ensureHydrated();
    const security = this.proto.getSecurity();
    if (!security) throw new Error("Security is required");
    // A link is resolved (cache-only) before choosing the subclass, so a
    // Treasury link reads as a BondSecurity (LM-440). On a miss, the link
    // wrapper is returned and its field reads hydrate lazily or throw.
    return Security.create(Security.resolveLink(security) ?? security);
  }

  getStrategyAllocation(): StrategyAllocationProto {
    this.ensureHydrated();
    const allocation = this.proto.getStrategyAllocation();
    if (!allocation) throw new Error("StrategyAllocation is required");
    return allocation;
  }

  getPrice(): PriceProto {
    this.ensureHydrated();
    const price = this.proto.getPrice();
    if (!price) throw new Error("Price is required");
    return price;
  }

  getQuantity(): Decimal {
    this.ensureHydrated();
    const quantity = this.proto.getQuantity();
    if (!quantity) throw new Error("Quantity is required");
    return toDecimalJs(withField('quantity', () => decodeDecimal(quantity)));
  }

  getIssuerName(): string {
    return this.getSecurity().getIssuerName();
  }

  getDirectedQuantity(): Decimal {
    return this.getQuantity().mul(this.getTransactionType().getDirectionMultiplier());
  }

  getTradeDate(): Date | null {
    this.ensureHydrated();
    return localDateProtoToDate(this.proto.getTradeDate());
  }

  getSettlementDate(): Date | null {
    this.ensureHydrated();
    return localDateProtoToDate(this.proto.getSettlementDate());
  }

  /** LM-646: the settlement status; UNSPECIFIED when it is unset. */
  getSettlementStatus(): SettlementStatusProto {
    this.ensureHydrated();
    return this.proto.getSettlementStatus();
  }

  /**
   * LM-646: sets the settlement status here and on each cash child, as Java
   * Transaction.setSettlementStatus does. A link transaction, hydrated or
   * not, throws ModelValidationError on settlement_status: writing would
   * change the LinkCache copy every other wrapper of that UUID reads.
   */
  setSettlementStatus(status: SettlementStatusProto): void {
    if (this.fromLink) {
      const raw = this.proto.getUuid()?.getRawUuid_asU8();
      const id = raw && raw.length === 16 ? UUID.fromU8Array(raw) : undefined;
      throw new ModelValidationError([violation(SETTLEMENT_STATUS, id, SETTLEMENT_STATUS_ON_LINK)]);
    }
    this.proto.setSettlementStatus(status);
    for (const child of this.proto.getChildtransactionsList()) {
      if (isCash(child)) child.setSettlementStatus(status);
    }
  }

  getTransactionType(): TransactionType {
    this.ensureHydrated();
    return new TransactionType(this.proto.getTransactionType());
  }

  getTradeName(): string {
    this.ensureHydrated();
    return this.proto.getTradeName();
  }

  getPositionStatus(): PositionStatusProto {
    this.ensureHydrated();
    return this.proto.getPositionStatus();
  }

  /**
   * LM-690: the Pub 550 premium carried into this leg's cost or proceeds
   * (premium_basis_adjustment), or null when unset. Cost or proceeds =
   * price x quantity + this. Only an option event's underlier leg carries it.
   */
  getPremiumBasisAdjustment(): Decimal | null {
    this.ensureHydrated();
    const adjustment = this.proto.getPremiumBasisAdjustment();
    if (!adjustment || isUnsetDecimal(adjustment)) return null;
    return toDecimalJs(withField('premium_basis_adjustment', () => decodeDecimal(adjustment)));
  }

  getChildrenTransactions(): TransactionProto[] {
    this.ensureHydrated();
    return this.proto.getChildtransactionsList();
  }

  /**
   * Adds a child transaction to this transaction's proto
   * @param child - The child transaction to add
   */
  addChildTransaction(child: Transaction): void {
    this.proto.addChildtransactions(child.proto);
  }

  /**
   * Checks if this transaction's security is cash
   * @returns true if the security is cash, false otherwise
   */
  isCashSecurity(): boolean {
    return this.getSecurity().proto.getProductType() === ProductTypeProto.CURRENCY;
  }

  /**
   * Searches child transactions for a cash transaction
   * @returns The cash transaction if found, null otherwise
   */
  getCashTransaction(): Transaction | null {
    const children = this.getChildrenTransactions();
    for (const childProto of children) {
      const child = new Transaction(childProto);
      if (child.isCashSecurity()) {
        return child;
      }
    }
    return null;
  }

  equals(other: Transaction): boolean {
    if (other instanceof Transaction) {
      return this.getID().equals(other.getID());
    } else {
      return false;
    }
  }

  /**
   * Creates a cash transaction associated with a parent transaction.
   * The cash transaction represents the cash impact of the parent transaction.
   * @param cashSecurity - The cash security (e.g., USD)
   * @param parentTransaction - The parent transaction for which to create the cash transaction
   * @returns The created cash transaction
   */
  static createCashTransaction(cashSecurity: Security, parentTransaction: Transaction): Transaction {
    // Determine transaction type based on parent
    let cashTransactionType: TransactionType;
    const parentType = parentTransaction.getTransactionType().proto;

    if (parentType === TransactionTypeProto.BUY || parentType === TransactionTypeProto.MATURATION_OFFSET) {
      cashTransactionType = new TransactionType(TransactionTypeProto.WITHDRAWAL);
    } else if (parentType === TransactionTypeProto.SELL || parentType === TransactionTypeProto.MATURATION) {
      cashTransactionType = new TransactionType(TransactionTypeProto.DEPOSIT);
    } else if (parentType === TransactionTypeProto.PRINCIPAL_PAYDOWN) {
      // LM-603: the paydown's cash child is its PRINCIPAL_PAYDOWN_OFFSET, as in Java.
      cashTransactionType = new TransactionType(TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET);
    } else if (parentType === TransactionTypeProto.PRINCIPAL_PAYDOWN_OFFSET) {
      throw new ModelValidationError([violation(TRANSACTION_TYPE, parentTransaction.getID(),
        PAYDOWN_OFFSET_HAS_NO_CASH_CHILD)]);
    } else {
      throw new Error(`Cannot create cash transaction for transaction type: ${TransactionTypeProto[parentType]}`);
    }

    // Calculate book amount
    let bookAmount: Decimal;
    const securityType = parentTransaction.getSecurity().proto.getProductType();

    if (parentType === TransactionTypeProto.PRINCIPAL_PAYDOWN) {
      // Principal comes back at par: the face returned, whatever the product type.
      bookAmount = parentTransaction.getQuantity();
    } else if (securityType === ProductTypeProto.TREASURY_NOTE ||
      securityType === ProductTypeProto.TIPS ||
      securityType === ProductTypeProto.TREASURY_FRN) {
      // For bond securities
      if (parentType === TransactionTypeProto.MATURATION || parentType === TransactionTypeProto.MATURATION_OFFSET) {
        // For maturation transactions, use quantity directly
        bookAmount = parentTransaction.getQuantity();
      } else {
        // For other bond transactions, calculate: (quantity / faceValue) * (price * priceScaleFactor)
        // Lazy import to avoid circular dependency
        const BondSecurity = require('../security/BondSecurity').default;
        const bondSecurity = new BondSecurity(parentTransaction.getSecurity().proto);

        const priceScaleFactor = bondSecurity.getPriceScaleFactor();
        const faceValue = bondSecurity.getFaceValue();
        if (!faceValue) throw new Error("Face value is required for bond cash impact calculation");

        const priceProto = parentTransaction.getPrice();
        const priceValue = priceOrZero(resolvedPriceDecimal(priceProto));
        const scaledPrice = priceValue.mul(priceScaleFactor);

        const quantity = parentTransaction.getQuantity();
        const numberBondUnits = quantity.div(faceValue);

        bookAmount = numberBondUnits.mul(scaledPrice);
      }
    } else {
      // For other securities: quantity * price * contract multiplier (LM-686;
      // exactly 1 for every non-option).
      const priceProto = parentTransaction.getPrice();
      const priceValue = priceOrZero(resolvedPriceDecimal(priceProto));
      bookAmount = parentTransaction.getQuantity().mul(priceValue)
        .mul(contractMultiplier(parentTransaction.getSecurity().proto));
    }

    return addCashChild(cashSecurity, parentTransaction, cashTransactionType, bookAmount);
  }

  /**
   * Creates a maturation transaction for a bond.
   * @param transaction - The parent transaction (must be for a bond security)
   * @param transactionType - The transaction type (MATURATION or MATURATION_OFFSET)
   * @param cashSecurity - The cash security to use for the cash impact
   */
  static addMaturationTransaction(transaction: Transaction, transactionType: TransactionType, cashSecurity: Security): void {
    // Lazy import to avoid circular dependency
    const BondSecurity = require('../security/BondSecurity').default;

    // Cast security to BondSecurity
    const bondSecurity = new BondSecurity(transaction.getSecurity().proto);

    // Get maturity date
    const maturityDate = bondSecurity.getMaturityDate();
    if (!maturityDate) throw new Error("Maturity date is required to derive a maturation transaction");

    // Calculate settlement date: maturity date + 2 days
    const settlementDate = new Date(maturityDate.getTime());
    settlementDate.setDate(settlementDate.getDate() + 2);

    // Get price as Decimal
    const priceProto = transaction.getPrice();
    const priceValue = priceOrZero(resolvedPriceDecimal(priceProto));

    // Get asOf ZonedDateTime
    const asOf = transaction.getAsOf();

    // Create maturation transaction
    const maturation = new Transaction({
      tradeDate: maturityDate,
      settlementDate,
      asOfDate: asOf.toDateTime().toJSDate(),
      price: priceValue,
      // The parent's type; an untyped parent takes the bond's default.
      priceType: priceProto.getPriceType(),
      security: transaction.getSecurity(),
      transactionType: transactionType,
      portfolio: transaction.getPortfolio(),
      quantity: transaction.getQuantity()
    });

    // Set additional fields from parent
    maturation.proto.setPositionStatus(transaction.getPositionStatus());
    maturation.proto.setStrategyAllocation(transaction.getStrategyAllocation());
    maturation.proto.setTradeName(transaction.getTradeName());

    // Add as child transaction
    transaction.addChildTransaction(maturation);

    // Add cash impact to the maturation transaction
    Transaction.addCashImpact(maturation, cashSecurity);
  }

  /**
   * Generates additional transactions associated with this transaction.
   * For instance, a Buy transaction on a bond will also create the maturation transaction.
   * @param transaction - The parent transaction
   * @param cashSecurity - The cash security to use for cash impacts
   */
  static addDerivedTransactions(transaction: Transaction, cashSecurity: Security): void {
    const securityType = transaction.getSecurity().proto.getProductType();
    const isBond = securityType === ProductTypeProto.TREASURY_NOTE ||
      securityType === ProductTypeProto.TREASURY_FRN ||
      securityType === ProductTypeProto.TIPS;

    const transactionType = transaction.getTransactionType().proto;
    const isABuyTransaction = transactionType === TransactionTypeProto.BUY;
    const isASellTransaction = transactionType === TransactionTypeProto.SELL;
    const isaMaturationTransaction = transactionType !== TransactionTypeProto.MATURATION &&
      transactionType !== TransactionTypeProto.MATURATION_OFFSET;

    if (isBond && isASellTransaction && isaMaturationTransaction) {
      Transaction.addMaturationTransaction(transaction, new TransactionType(TransactionTypeProto.MATURATION_OFFSET), cashSecurity);
    }

    if (isBond && isABuyTransaction && isaMaturationTransaction) {
      Transaction.addMaturationTransaction(transaction, new TransactionType(TransactionTypeProto.MATURATION), cashSecurity);
    }
  }

  /**
   * Adds a cash impact transaction to this transaction.
   * If the transaction's security is not cash, creates a cash transaction.
   * @param transaction - The transaction to add cash impact to
   * @param cashSecurity - The cash security (e.g., USD) to use for the cash transaction
   */
  static addCashImpact(transaction: Transaction, cashSecurity: Security): void {
    // Check if cash transaction already exists
    if (transaction.getCashTransaction() != null) {
      throw new Error("This transaction already has a cash impact");
    }

    // If security is not cash, create cash transaction
    if (!transaction.isCashSecurity()) {
      Transaction.createCashTransaction(cashSecurity, transaction);
    }
  }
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
export function addCashChild(cashSecurity: Security, parentTransaction: Transaction, cashTransactionType: TransactionType,
  bookAmount: Decimal): Transaction {
  // Get asOf ZonedDateTime
  const asOf = parentTransaction.getAsOf();

  const tradeDate = parentTransaction.getTradeDate();
  const settlementDate = parentTransaction.getSettlementDate();
  if (!tradeDate) throw new Error("TradeDate is required to derive a cash transaction");
  if (!settlementDate) throw new Error("SettlementDate is required to derive a cash transaction");

  // Create cash transaction using parameter-based constructor
  const cashTransaction = new Transaction({
    tradeDate,
    settlementDate,
    asOfDate: asOf.toDateTime().toJSDate(),
    price: new Decimal('1.0'), // Cash price is always 1.0
    priceType: PriceTypeProto.ABSOLUTE, // so ABSOLUTE, whatever the cash security's product_type
    security: cashSecurity,
    transactionType: cashTransactionType,
    portfolio: parentTransaction.getPortfolio(),
    quantity: bookAmount
  });

  // Set additional fields from parent
  cashTransaction.proto.setPositionStatus(parentTransaction.getPositionStatus());
  // LM-646: the cash child settles with its parent, as in Java.
  cashTransaction.proto.setSettlementStatus(parentTransaction.getSettlementStatus());
  // LM-653: the cash child keeps a copy of its parent's allocation, never the shared proto,
  // as in Java. A parent with none gives a child with none.
  const parentAllocation = parentTransaction.proto.getStrategyAllocation();
  if (parentAllocation) {
    cashTransaction.proto.setStrategyAllocation(parentAllocation.clone());
  } else {
    cashTransaction.proto.clearStrategyAllocation();
  }
  cashTransaction.proto.setTradeName(parentTransaction.getTradeName());

  // Add as child to parent
  parentTransaction.addChildTransaction(cashTransaction);

  return cashTransaction;
}

/**
 * The price value, or 0 when the price is unset (kept from before LM-306 for
 * the derived cash and maturation transactions only: unset is not zero
 * elsewhere).
 */
function priceOrZero(p: DecimalValueProto | undefined): Decimal {
  if (!p || isUnsetDecimal(p)) return new Decimal(0);
  return toDecimalJs(withField('price', () => decodeDecimal(p)));
}

export default Transaction;


// private static Transaction createCashTransaction(CashSecurity cashSecurity, Transaction parentTransaction) {
//   TransactionType transactionType = null;
//   switch(parentTransaction.getTransactionType()) {
//       case BUY:
//       case MATURATION_OFFSET:
//           transactionType = TransactionType.WITHDRAWAL;
//           break;
//       case SELL:
//       case MATURATION:
//           transactionType = TransactionType.DEPOSIT;
//           break;
//       default:
//           throw new RuntimeException("SHOULDN'T GET HERE");
//   }

//   BigDecimal bookAmount = null;

//   switch(parentTransaction.getSecurity().getProductType()) {
//       case BOND:
//           if(TransactionType.MATURATION.equals(parentTransaction.getTransactionType())
//               || TransactionType.MATURATION_OFFSET.equals(parentTransaction.getTransactionType())) {
//               bookAmount = parentTransaction.getQuantity();
//           } else {
//               //E.g. if you bought 50 bonds with face value of $1000 @ $99.
//               // The face amount is $50k
//               // The book amount is: $49.5k  (i.e. 50 * (99 * scaled price))
//               BigDecimal priceScaleFactor = ((BondSecurity) parentTransaction.getSecurity()).getPriceScaleFactor();
//               BigDecimal faceValue = ((BondSecurity) parentTransaction.getSecurity()).getFaceValue();
//               BigDecimal scaledPrice = parentTransaction.getPrice().getPrice().multiply(priceScaleFactor);
//               BigDecimal numberBondUnits = parentTransaction.getQuantity().divide(faceValue);

//               bookAmount = numberBondUnits.multiply(scaledPrice);
//           }
//           break;
//       default:
//           bookAmount = parentTransaction.getQuantity().multiply(parentTransaction.getPrice().getPrice());
//   }

//   Transaction cashTransaction = new Transaction(
//           UUID.randomUUID(), parentTransaction.getPortfolio(),
//           Price.getCashPrice(),
//           parentTransaction.getTradeDate(),
//           parentTransaction.getSettlementDate(),
//           bookAmount,
//           cashSecurity,
//           transactionType,
//           null,
//           parentTransaction.getAsOf(),
//           parentTransaction,
//           parentTransaction.getTradeName(),
//           parentTransaction.getPositionStatus());
//   cashTransaction.setPositionStatus(parentTransaction.getPositionStatus());

//   //Cash transactions will have the originating transaction ID associated with it.
//   parentTransaction.addChildTransaction(cashTransaction);

//   return  cashTransaction;
// }

// /**
// * Generates additional transactions associated with this transaction. For instance a Buy transaction on
// * a bond will also create the maturation transaction.
// *
// * @param transaction The parent transaction
// */
// public static void addDerivedTransactions(Transaction transaction) {
//   //TODO: Best to co-locate this with the transaction instantiator where we calculate the cash impacts, right?!
//   boolean isBond = ProductTypeProto.TREASURY_NOTE.equals(transaction.getSecurity().getProductType())
//           || ProductTypeProto.TREASURY_FRN.equals(transaction.getSecurity().getProductType())
//           || ProductTypeProto.TIPS.equals(transaction.getSecurity().getProductType());
//   boolean isABuyTransaction = TransactionType.BUY.equals(transaction.getTransactionType());
//   boolean isASellTransaction = TransactionType.SELL.equals(transaction.getTransactionType());
//   boolean isaMaturationTransaction = !TransactionType.MATURATION.equals(transaction.getTransactionType())
//           && !TransactionType.MATURATION_OFFSET.equals(transaction.getTransactionType());


//   if(isBond && isASellTransaction && isaMaturationTransaction) {
//       addMaturationTransaction(transaction, TransactionType.MATURATION_OFFSET);
//   }

//   if(isBond && isABuyTransaction && isaMaturationTransaction) {
//       addMaturationTransaction(transaction, TransactionType.MATURATION);
//       /*
//       Example:

//       (A) Parent transaction BUY bond. Child transaction MATURE bond
//       (B) Parent transaction links to the children (and vice - versa)
//       (C) All transactions indexed in the in-memory layer, so are searchable
//       (D) We create tax lot modifiers at that point in time

//       TODO: We need to create multi-level tax lots, i.e. the ability to have a form of tax lot that are proposed
//       but not concrete. For example, if there is a SELL transaction then the mature transaction needs to be down
//       sized.

//       Buy 100 bond ($100), face value $10k, mature 2032.
//           Mature bond of -100, 'trade date' of 2032

//       Sell 20 bond ($100), face value -$2k, mature 2032
//           Mature bond of -80, trade-date of 2032 needs to be created

//       Do that via modifiers? I.e. there will be a mature of -100, and a mature of 20. Makese, sense right?

//       When un-doing a transaction, we'll need to traverse the parent/child transactions and remove the associated
//       tax lots.

//        */
//   }
// }

// private static void addMaturationTransaction(Transaction transaction, TransactionType transactionType) {
//   BondSecurity bondSecurity = (BondSecurity) transaction.getSecurity();

//   Transaction maturation = new Transaction(
//           UUID.randomUUID(), transaction.getPortfolio(), transaction.getPrice(),
//           bondSecurity.getMaturityDate(),
//           bondSecurity.getMaturityDate().plusDays(2),
//           transaction.getQuantity(), transaction.getSecurity(),
//           transactionType, transaction.getStrategyAllocation(),
//           transaction.getAsOf(),
// //                bondSecurity.getMaturityDate().atStartOfDay(ZonedDateTime.now().getZone()),
//           transaction, transaction.getTradeName(), transaction.getPositionStatus()
//   );

//   transaction.addChildTransaction(maturation);

//   addCashImpact(maturation);
// }

// public static void addCashImpact(Transaction transaction) {
//   if(transaction.getCashTransaction() != null){
//       throw new RuntimeException("This transaction already has a cash impact");
//   }

//   //Probably need to create a higher level transaction concept?
//   if(!transaction.getSecurity().isCash()) {
//       Transaction cashTxn = Transaction.createCashTransaction(CashSecurity.USD, transaction);
// //            assert transaction.getCashTransaction().equals(cashTxn);
//       assert cashTxn.getParentTransaction().equals(transaction);
//   }
// }