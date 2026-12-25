from fintekkers.models.position import position_util_pb2 as _position_util_pb2
from fintekkers.models.security.bond import call_schedule_pb2 as _call_schedule_pb2
from fintekkers.models.util import decimal_value_pb2 as _decimal_value_pb2
from fintekkers.models.util import local_date_pb2 as _local_date_pb2
from fintekkers.models.valuation import cashflow_pb2 as _cashflow_pb2
from fintekkers.requests.valuation import product_inputs_pb2 as _product_inputs_pb2
from fintekkers.requests.valuation import valuation_request_pb2 as _valuation_request_pb2
from fintekkers.requests.util.errors import summary_pb2 as _summary_pb2
from fintekkers.models.util import object_type_pb2 as _object_type_pb2
from fintekkers.models.util import version_pb2 as _version_pb2
from google.protobuf.internal import containers as _containers
from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from collections.abc import Iterable as _Iterable, Mapping as _Mapping
from typing import ClassVar as _ClassVar, Optional as _Optional, Union as _Union

DESCRIPTOR: _descriptor.FileDescriptor

class CallYieldProto(_message.Message):
    __slots__ = ("redemption_date", "price", "call_type", "redemption_yield")
    REDEMPTION_DATE_FIELD_NUMBER: _ClassVar[int]
    PRICE_FIELD_NUMBER: _ClassVar[int]
    CALL_TYPE_FIELD_NUMBER: _ClassVar[int]
    REDEMPTION_YIELD_FIELD_NUMBER: _ClassVar[int]
    redemption_date: _local_date_pb2.LocalDateProto
    price: _decimal_value_pb2.DecimalValueProto
    call_type: _call_schedule_pb2.CallTypeProto
    redemption_yield: _decimal_value_pb2.DecimalValueProto
    def __init__(self, redemption_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., price: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., call_type: _Optional[_Union[_call_schedule_pb2.CallTypeProto, str]] = ..., redemption_yield: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class LotCostBasisProto(_message.Message):
    __slots__ = ("lot_index", "adjusted_cost_basis", "unadjusted_cost_basis")
    LOT_INDEX_FIELD_NUMBER: _ClassVar[int]
    ADJUSTED_COST_BASIS_FIELD_NUMBER: _ClassVar[int]
    UNADJUSTED_COST_BASIS_FIELD_NUMBER: _ClassVar[int]
    lot_index: int
    adjusted_cost_basis: _decimal_value_pb2.DecimalValueProto
    unadjusted_cost_basis: _decimal_value_pb2.DecimalValueProto
    def __init__(self, lot_index: _Optional[int] = ..., adjusted_cost_basis: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., unadjusted_cost_basis: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ...) -> None: ...

class OptionInputsUsedProto(_message.Message):
    __slots__ = ("dividends", "price_date")
    DIVIDENDS_FIELD_NUMBER: _ClassVar[int]
    PRICE_DATE_FIELD_NUMBER: _ClassVar[int]
    dividends: _containers.RepeatedCompositeFieldContainer[_product_inputs_pb2.OptionDividendInput]
    price_date: _local_date_pb2.LocalDateProto
    def __init__(self, dividends: _Optional[_Iterable[_Union[_product_inputs_pb2.OptionDividendInput, _Mapping]]] = ..., price_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ...) -> None: ...

class ValuationResponseProto(_message.Message):
    __slots__ = ("object_type", "version", "valuation_request", "measure_results", "summary", "cashflows", "settlement_date", "measure_asof_date", "call_yields", "yield_to_worst_date", "lot_cost_basis", "psa_speed_used", "option_inputs_used")
    OBJECT_TYPE_FIELD_NUMBER: _ClassVar[int]
    VERSION_FIELD_NUMBER: _ClassVar[int]
    VALUATION_REQUEST_FIELD_NUMBER: _ClassVar[int]
    MEASURE_RESULTS_FIELD_NUMBER: _ClassVar[int]
    SUMMARY_FIELD_NUMBER: _ClassVar[int]
    CASHFLOWS_FIELD_NUMBER: _ClassVar[int]
    SETTLEMENT_DATE_FIELD_NUMBER: _ClassVar[int]
    MEASURE_ASOF_DATE_FIELD_NUMBER: _ClassVar[int]
    CALL_YIELDS_FIELD_NUMBER: _ClassVar[int]
    YIELD_TO_WORST_DATE_FIELD_NUMBER: _ClassVar[int]
    LOT_COST_BASIS_FIELD_NUMBER: _ClassVar[int]
    PSA_SPEED_USED_FIELD_NUMBER: _ClassVar[int]
    OPTION_INPUTS_USED_FIELD_NUMBER: _ClassVar[int]
    object_type: _object_type_pb2.ObjectTypeProto
    version: _version_pb2.VersionProto
    valuation_request: _valuation_request_pb2.ValuationRequestProto
    measure_results: _containers.RepeatedCompositeFieldContainer[_position_util_pb2.MeasureMapEntry]
    summary: _summary_pb2.SummaryProto
    cashflows: _containers.RepeatedCompositeFieldContainer[_cashflow_pb2.CashflowProto]
    settlement_date: _local_date_pb2.LocalDateProto
    measure_asof_date: _local_date_pb2.LocalDateProto
    call_yields: _containers.RepeatedCompositeFieldContainer[CallYieldProto]
    yield_to_worst_date: _local_date_pb2.LocalDateProto
    lot_cost_basis: _containers.RepeatedCompositeFieldContainer[LotCostBasisProto]
    psa_speed_used: _decimal_value_pb2.DecimalValueProto
    option_inputs_used: OptionInputsUsedProto
    def __init__(self, object_type: _Optional[_Union[_object_type_pb2.ObjectTypeProto, str]] = ..., version: _Optional[_Union[_version_pb2.VersionProto, _Mapping]] = ..., valuation_request: _Optional[_Union[_valuation_request_pb2.ValuationRequestProto, _Mapping]] = ..., measure_results: _Optional[_Iterable[_Union[_position_util_pb2.MeasureMapEntry, _Mapping]]] = ..., summary: _Optional[_Union[_summary_pb2.SummaryProto, _Mapping]] = ..., cashflows: _Optional[_Iterable[_Union[_cashflow_pb2.CashflowProto, _Mapping]]] = ..., settlement_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., measure_asof_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., call_yields: _Optional[_Iterable[_Union[CallYieldProto, _Mapping]]] = ..., yield_to_worst_date: _Optional[_Union[_local_date_pb2.LocalDateProto, _Mapping]] = ..., lot_cost_basis: _Optional[_Iterable[_Union[LotCostBasisProto, _Mapping]]] = ..., psa_speed_used: _Optional[_Union[_decimal_value_pb2.DecimalValueProto, _Mapping]] = ..., option_inputs_used: _Optional[_Union[OptionInputsUsedProto, _Mapping]] = ...) -> None: ...
