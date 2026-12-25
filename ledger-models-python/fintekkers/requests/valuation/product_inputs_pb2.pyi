from fintekkers.models.portfolio import amortisation_elections_pb2 as _amortisation_elections_pb2
from fintekkers.models.position import tax_lot_pb2 as _tax_lot_pb2
from fintekkers.models.security.corporate_action import dividend_pb2 as _dividend_pb2
from fintekkers.models.security import mbs_program_pb2 as _mbs_program_pb2
from fintekkers.models.security import security_pb2 as _security_pb2
from fintekkers.models.security.index import index_type_pb2 as _index_type_pb2
from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from fintekkers.models.util import local_date_pb2 as _local_date_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf.internal import enum_type_wrapper as _enum_type_wrapper
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class YieldConventionProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    COMPOUNDED: _ClassVar[YieldConventionProto]
    STREET: _ClassVar[YieldConventionProto]

class PrepaymentConventionProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_PREPAYMENT_CONVENTION: _ClassVar[PrepaymentConventionProto]
    PSA: _ClassVar[PrepaymentConventionProto]
    CPR: _ClassVar[PrepaymentConventionProto]

class PrepaymentSourceProto(int, metaclass=_enum_type_wrapper.EnumTypeWrapper):
    __slots__ = ()
    UNKNOWN_PREPAYMENT_SOURCE: _ClassVar[PrepaymentSourceProto]
    DERIVED: _ClassVar[PrepaymentSourceProto]
    USER: _ClassVar[PrepaymentSourceProto]
COMPOUNDED: YieldConventionProto
STREET: YieldConventionProto
UNKNOWN_PREPAYMENT_CONVENTION: PrepaymentConventionProto
PSA: PrepaymentConventionProto
CPR: PrepaymentConventionProto
UNKNOWN_PREPAYMENT_SOURCE: PrepaymentSourceProto
DERIVED: PrepaymentSourceProto
USER: PrepaymentSourceProto

class ProductInput(_message.Message):
    __slots__ = ("bond", "tips", "frn", "mbs", "equity", "cash", "option")
    BOND_FIELD_NUMBER: _ClassVar[int]
    TIPS_FIELD_NUMBER: _ClassVar[int]
    FRN_FIELD_NUMBER: _ClassVar[int]
    MBS_FIELD_NUMBER: _ClassVar[int]
    EQUITY_FIELD_NUMBER: _ClassVar[int]
    CASH_FIELD_NUMBER: _ClassVar[int]
    OPTION_FIELD_NUMBER: _ClassVar[int]
    bond: BondInput
    tips: TipsInput
    frn: FrnInput
    mbs: MbsInput
    equity: EquityInput
    cash: CashInput
    option: OptionInput
    def __init__(self, bond: _Optional[_Union[BondInput, _Mapping]] = ..., tips: _Optional[_Union[TipsInput, _Mapping]] = ..., frn: _Optional[_Union[FrnInput, _Mapping]] = ..., mbs: _Optional[_Union[MbsInput, _Mapping]] = ..., equity: _Optional[_Union[EquityInput, _Mapping]] = ..., cash: _Optional[_Union[CashInput, _Mapping]] = ..., option: _Optional[_Union[OptionInput, _Mapping]] = ...) -> None: ...

class BondInput(_message.Message):
    __slots__ = ("security", "clean_price", "yield_to_maturity", "benchmark_curve", "cost_basis", "yield_convention")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    CLEAN_PRICE_FIELD_NUMBER: _ClassVar[int]
    YIELD_TO_MATURITY_FIELD_NUMBER: _ClassVar[int]
    BENCHMARK_CURVE_FIELD_NUMBER: _ClassVar[int]
    COST_BASIS_FIELD_NUMBER: _ClassVar[int]
    YIELD_CONVENTION_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    clean_price: _decimal_value_pb2.DecimalValueProto
    yield_to_maturity: _decimal_value_pb2.DecimalValueProto
    benchmark_curve: SecurityBasedCurveInput
    cost_basis: CostBasisInput
    yield_convention: YieldConventionProto
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., clean_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., yield_to_maturity: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., benchmark_curve: _Optional[_Union[SecurityBasedCurveInput, _Mapping]] = ..., cost_basis: _Optional[_Union[CostBasisInput, _Mapping]] = ..., yield_convention: _Optional[_Union[YieldConventionProto, str]] = ...) -> None: ...

class TipsInput(_message.Message):
    __slots__ = ("security", "clean_price", "cpi", "assumed_inflation_rate", "cost_basis")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    CLEAN_PRICE_FIELD_NUMBER: _ClassVar[int]
    CPI_FIELD_NUMBER: _ClassVar[int]
    ASSUMED_INFLATION_RATE_FIELD_NUMBER: _ClassVar[int]
    COST_BASIS_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    clean_price: _decimal_value_pb2.DecimalValueProto
    cpi: InflationIndexInput
    assumed_inflation_rate: _decimal_value_pb2.DecimalValueProto
    cost_basis: CostBasisInput
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., clean_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., cpi: _Optional[_Union[InflationIndexInput, _Mapping]] = ..., assumed_inflation_rate: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., cost_basis: _Optional[_Union[CostBasisInput, _Mapping]] = ...) -> None: ...

class CostBasisInput(_message.Message):
    __slots__ = ("elections", "lots", "include_lot_breakdown")
    ELECTIONS_FIELD_NUMBER: _ClassVar[int]
    LOTS_FIELD_NUMBER: _ClassVar[int]
    INCLUDE_LOT_BREAKDOWN_FIELD_NUMBER: _ClassVar[int]
    elections: _amortisation_elections_pb2.AmortisationElectionsProto
    lots: _containers.RepeatedCompositeFieldContainer[_tax_lot_pb2.TaxLotProto]
    include_lot_breakdown: bool
    def __init__(self, elections: _Optional[_Union[_amortisation_elections_pb2.AmortisationElectionsProto, _Mapping]] = ..., lots: _Optional[_Iterable[_Union[_tax_lot_pb2.TaxLotProto, _Mapping]]] = ..., include_lot_breakdown: bool = ...) -> None: ...

class InflationIndexInput(_message.Message):
    __slots__ = ("index", "readings", "reference_cpi")
    INDEX_FIELD_NUMBER: _ClassVar[int]
    READINGS_FIELD_NUMBER: _ClassVar[int]
    REFERENCE_CPI_FIELD_NUMBER: _ClassVar[int]
    index: _security_pb2.SecurityProto
    readings: MonthlyIndexReadings
    reference_cpi: _decimal_value_pb2.DecimalValueProto
    def __init__(self, index: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., readings: _Optional[_Union[MonthlyIndexReadings, _Mapping]] = ..., reference_cpi: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class MonthlyIndexReadings(_message.Message):
    __slots__ = ("readings",)
    READINGS_FIELD_NUMBER: _ClassVar[int]
    readings: _containers.RepeatedCompositeFieldContainer[MonthlyIndexReading]
    def __init__(self, readings: _Optional[_Iterable[_Union[MonthlyIndexReading, _Mapping]]] = ...) -> None: ...

class MonthlyIndexReading(_message.Message):
    __slots__ = ("year", "month", "value")
    YEAR_FIELD_NUMBER: _ClassVar[int]
    MONTH_FIELD_NUMBER: _ClassVar[int]
    VALUE_FIELD_NUMBER: _ClassVar[int]
    year: int
    month: int
    value: _decimal_value_pb2.DecimalValueProto
    def __init__(self, year: _Optional[int] = ..., month: _Optional[int] = ..., value: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class FrnInput(_message.Message):
    __slots__ = ("security", "clean_price", "curve", "fixings", "cost_basis")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    CLEAN_PRICE_FIELD_NUMBER: _ClassVar[int]
    CURVE_FIELD_NUMBER: _ClassVar[int]
    FIXINGS_FIELD_NUMBER: _ClassVar[int]
    COST_BASIS_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    clean_price: _decimal_value_pb2.DecimalValueProto
    curve: YieldCurveInput
    fixings: _containers.RepeatedCompositeFieldContainer[ReferenceRateFixingProto]
    cost_basis: CostBasisInput
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., clean_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., curve: _Optional[_Union[YieldCurveInput, _Mapping]] = ..., fixings: _Optional[_Iterable[_Union[ReferenceRateFixingProto, _Mapping]]] = ..., cost_basis: _Optional[_Union[CostBasisInput, _Mapping]] = ...) -> None: ...

class ReferenceRateFixingProto(_message.Message):
    __slots__ = ("index", "fixing_date", "rate", "bill_maturity_date", "bill_issue_date")
    INDEX_FIELD_NUMBER: _ClassVar[int]
    FIXING_DATE_FIELD_NUMBER: _ClassVar[int]
    RATE_FIELD_NUMBER: _ClassVar[int]
    BILL_MATURITY_DATE_FIELD_NUMBER: _ClassVar[int]
    BILL_ISSUE_DATE_FIELD_NUMBER: _ClassVar[int]
    index: _index_type_pb2.IndexTypeProto
    fixing_date: _local_date_pb2.LocalDateProto
    rate: _decimal_value_pb2.DecimalValueProto
    bill_maturity_date: _local_date_pb2.LocalDateProto
    bill_issue_date: _local_date_pb2.LocalDateProto
    def __init__(self, index: _Optional[_Union[_index_type_pb2.IndexTypeProto, str]] = ..., fixing_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., rate: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., bill_maturity_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., bill_issue_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ...) -> None: ...

class MbsInput(_message.Message):
    __slots__ = ("security", "clean_price", "history", "prepayment", "pass_through_rate", "payment_delay_days", "program", "model_yield", "cost_basis")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    CLEAN_PRICE_FIELD_NUMBER: _ClassVar[int]
    HISTORY_FIELD_NUMBER: _ClassVar[int]
    PREPAYMENT_FIELD_NUMBER: _ClassVar[int]
    PASS_THROUGH_RATE_FIELD_NUMBER: _ClassVar[int]
    PAYMENT_DELAY_DAYS_FIELD_NUMBER: _ClassVar[int]
    PROGRAM_FIELD_NUMBER: _ClassVar[int]
    MODEL_YIELD_FIELD_NUMBER: _ClassVar[int]
    COST_BASIS_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    clean_price: _decimal_value_pb2.DecimalValueProto
    history: _containers.RepeatedCompositeFieldContainer[PoolMonthProto]
    prepayment: PrepaymentAssumptionProto
    pass_through_rate: _decimal_value_pb2.DecimalValueProto
    payment_delay_days: int
    program: _mbs_program_pb2.MbsProgramProto
    model_yield: _decimal_value_pb2.DecimalValueProto
    cost_basis: CostBasisInput
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., clean_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., history: _Optional[_Iterable[_Union[PoolMonthProto, _Mapping]]] = ..., prepayment: _Optional[_Union[PrepaymentAssumptionProto, _Mapping]] = ..., pass_through_rate: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., payment_delay_days: _Optional[int] = ..., program: _Optional[_Union[_mbs_program_pb2.MbsProgramProto, str]] = ..., model_yield: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., cost_basis: _Optional[_Union[CostBasisInput, _Mapping]] = ...) -> None: ...

class PoolMonthProto(_message.Message):
    __slots__ = ("month", "factor", "cpr", "wala")
    MONTH_FIELD_NUMBER: _ClassVar[int]
    FACTOR_FIELD_NUMBER: _ClassVar[int]
    CPR_FIELD_NUMBER: _ClassVar[int]
    WALA_FIELD_NUMBER: _ClassVar[int]
    month: _local_date_pb2.LocalDateProto
    factor: _decimal_value_pb2.DecimalValueProto
    cpr: _decimal_value_pb2.DecimalValueProto
    wala: int
    def __init__(self, month: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., factor: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., cpr: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., wala: _Optional[int] = ...) -> None: ...

class PrepaymentAssumptionProto(_message.Message):
    __slots__ = ("convention", "speed", "source")
    CONVENTION_FIELD_NUMBER: _ClassVar[int]
    SPEED_FIELD_NUMBER: _ClassVar[int]
    SOURCE_FIELD_NUMBER: _ClassVar[int]
    convention: PrepaymentConventionProto
    speed: _decimal_value_pb2.DecimalValueProto
    source: PrepaymentSourceProto
    def __init__(self, convention: _Optional[_Union[PrepaymentConventionProto, str]] = ..., speed: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., source: _Optional[_Union[PrepaymentSourceProto, str]] = ...) -> None: ...

class EquityInput(_message.Message):
    __slots__ = ("security", "unit_price")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    UNIT_PRICE_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    unit_price: _decimal_value_pb2.DecimalValueProto
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., unit_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class CashInput(_message.Message):
    __slots__ = ("security", "unit_price")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    UNIT_PRICE_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    unit_price: _decimal_value_pb2.DecimalValueProto
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., unit_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class OptionInput(_message.Message):
    __slots__ = ("security", "unit_price", "underlier_price", "rate_curve", "dividends")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    UNIT_PRICE_FIELD_NUMBER: _ClassVar[int]
    UNDERLIER_PRICE_FIELD_NUMBER: _ClassVar[int]
    RATE_CURVE_FIELD_NUMBER: _ClassVar[int]
    DIVIDENDS_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    unit_price: _decimal_value_pb2.DecimalValueProto
    underlier_price: _decimal_value_pb2.DecimalValueProto
    rate_curve: SecurityBasedCurveInput
    dividends: OptionDividendsInput
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., unit_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., underlier_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., rate_curve: _Optional[_Union[SecurityBasedCurveInput, _Mapping]] = ..., dividends: _Optional[_Union[OptionDividendsInput, _Mapping]] = ...) -> None: ...

class OptionDividendsInput(_message.Message):
    __slots__ = ("dividends",)
    DIVIDENDS_FIELD_NUMBER: _ClassVar[int]
    dividends: _containers.RepeatedCompositeFieldContainer[OptionDividendInput]
    def __init__(self, dividends: _Optional[_Iterable[_Union[OptionDividendInput, _Mapping]]] = ...) -> None: ...

class OptionDividendInput(_message.Message):
    __slots__ = ("dividend", "projected")
    DIVIDEND_FIELD_NUMBER: _ClassVar[int]
    PROJECTED_FIELD_NUMBER: _ClassVar[int]
    dividend: _dividend_pb2.DividendProto
    projected: bool
    def __init__(self, dividend: _Optional[_Union[_dividend_pb2.DividendProto, _Mapping]] = ..., projected: bool = ...) -> None: ...

class YieldCurveInput(_message.Message):
    __slots__ = ("index", "reference_date", "points")
    INDEX_FIELD_NUMBER: _ClassVar[int]
    REFERENCE_DATE_FIELD_NUMBER: _ClassVar[int]
    POINTS_FIELD_NUMBER: _ClassVar[int]
    index: _index_type_pb2.IndexTypeProto
    reference_date: _local_date_pb2.LocalDateProto
    points: _containers.RepeatedCompositeFieldContainer[CurvePoint]
    def __init__(self, index: _Optional[_Union[_index_type_pb2.IndexTypeProto, str]] = ..., reference_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., points: _Optional[_Iterable[_Union[CurvePoint, _Mapping]]] = ...) -> None: ...

class CurvePoint(_message.Message):
    __slots__ = ("tenor", "rate")
    TENOR_FIELD_NUMBER: _ClassVar[int]
    RATE_FIELD_NUMBER: _ClassVar[int]
    tenor: _decimal_value_pb2.DecimalValueProto
    rate: _decimal_value_pb2.DecimalValueProto
    def __init__(self, tenor: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., rate: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class SecurityBasedCurveInput(_message.Message):
    __slots__ = ("index", "reference_date", "points")
    INDEX_FIELD_NUMBER: _ClassVar[int]
    REFERENCE_DATE_FIELD_NUMBER: _ClassVar[int]
    POINTS_FIELD_NUMBER: _ClassVar[int]
    index: _index_type_pb2.IndexTypeProto
    reference_date: _local_date_pb2.LocalDateProto
    points: _containers.RepeatedCompositeFieldContainer[SecurityCurvePoint]
    def __init__(self, index: _Optional[_Union[_index_type_pb2.IndexTypeProto, str]] = ..., reference_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., points: _Optional[_Iterable[_Union[SecurityCurvePoint, _Mapping]]] = ...) -> None: ...

class SecurityCurvePoint(_message.Message):
    __slots__ = ("security", "clean_price")
    SECURITY_FIELD_NUMBER: _ClassVar[int]
    CLEAN_PRICE_FIELD_NUMBER: _ClassVar[int]
    security: _security_pb2.SecurityProto
    clean_price: _decimal_value_pb2.DecimalValueProto
    def __init__(self, security: _Optional[_Union[_security_pb2.SecurityProto, _Mapping]] = ..., clean_price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...
