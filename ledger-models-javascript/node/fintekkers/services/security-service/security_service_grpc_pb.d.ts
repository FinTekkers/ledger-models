// package: fintekkers.services.security_service
// file: fintekkers/services/security-service/security_service.proto

/* tslint:disable */
/* eslint-disable */

import * as grpc from "@grpc/grpc-js";
import * as fintekkers_services_security_service_security_service_pb from "../../../fintekkers/services/security-service/security_service_pb";
import * as fintekkers_requests_security_query_security_request_pb from "../../../fintekkers/requests/security/query_security_request_pb";
import * as fintekkers_requests_security_query_security_response_pb from "../../../fintekkers/requests/security/query_security_response_pb";
import * as fintekkers_requests_security_create_security_request_pb from "../../../fintekkers/requests/security/create_security_request_pb";
import * as fintekkers_requests_security_create_security_response_pb from "../../../fintekkers/requests/security/create_security_response_pb";
import * as fintekkers_requests_security_get_fields_response_pb from "../../../fintekkers/requests/security/get_fields_response_pb";
import * as fintekkers_requests_security_create_corporate_actions_request_pb from "../../../fintekkers/requests/security/create_corporate_actions_request_pb";
import * as fintekkers_requests_security_create_corporate_actions_response_pb from "../../../fintekkers/requests/security/create_corporate_actions_response_pb";
import * as fintekkers_requests_security_query_corporate_actions_request_pb from "../../../fintekkers/requests/security/query_corporate_actions_request_pb";
import * as fintekkers_requests_security_query_corporate_actions_response_pb from "../../../fintekkers/requests/security/query_corporate_actions_response_pb";
import * as fintekkers_requests_security_get_field_values_request_pb from "../../../fintekkers/requests/security/get_field_values_request_pb";
import * as fintekkers_requests_security_get_field_values_response_pb from "../../../fintekkers/requests/security/get_field_values_response_pb";
import * as fintekkers_requests_price_price_series_request_pb from "../../../fintekkers/requests/price/price_series_request_pb";
import * as fintekkers_requests_price_price_series_response_pb from "../../../fintekkers/requests/price/price_series_response_pb";
import * as fintekkers_requests_security_security_valuation_request_pb from "../../../fintekkers/requests/security/security_valuation_request_pb";
import * as fintekkers_requests_security_security_valuation_response_pb from "../../../fintekkers/requests/security/security_valuation_response_pb";
import * as fintekkers_requests_util_errors_summary_pb from "../../../fintekkers/requests/util/errors/summary_pb";
import * as fintekkers_requests_util_delete_request_pb from "../../../fintekkers/requests/util/delete_request_pb";
import * as google_protobuf_empty_pb from "google-protobuf/google/protobuf/empty_pb";

interface ISecurityService extends grpc.ServiceDefinition<grpc.UntypedServiceImplementation> {
    createOrUpdate: ISecurityService_ICreateOrUpdate;
    getByIds: ISecurityService_IGetByIds;
    search: ISecurityService_ISearch;
    listIds: ISecurityService_IListIds;
    delete: ISecurityService_IDelete;
    validateCreateOrUpdate: ISecurityService_IValidateCreateOrUpdate;
    validateQueryRequest: ISecurityService_IValidateQueryRequest;
    getFields: ISecurityService_IGetFields;
    getFieldValues: ISecurityService_IGetFieldValues;
    createOrUpdateCorporateActions: ISecurityService_ICreateOrUpdateCorporateActions;
    searchCorporateActions: ISecurityService_ISearchCorporateActions;
    getPriceSeries: ISecurityService_IGetPriceSeries;
    getValuation: ISecurityService_IGetValuation;
}

interface ISecurityService_ICreateOrUpdate extends grpc.MethodDefinition<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto> {
    path: "/fintekkers.services.security_service.Security/CreateOrUpdate";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto>;
}
interface ISecurityService_IGetByIds extends grpc.MethodDefinition<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto> {
    path: "/fintekkers.services.security_service.Security/GetByIds";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
}
interface ISecurityService_ISearch extends grpc.MethodDefinition<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto> {
    path: "/fintekkers.services.security_service.Security/Search";
    requestStream: false;
    responseStream: true;
    requestSerialize: grpc.serialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
}
interface ISecurityService_IListIds extends grpc.MethodDefinition<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto> {
    path: "/fintekkers.services.security_service.Security/ListIds";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
}
interface ISecurityService_IDelete extends grpc.MethodDefinition<fintekkers_requests_util_delete_request_pb.DeleteRequestProto, fintekkers_requests_util_delete_request_pb.DeleteResponseProto> {
    path: "/fintekkers.services.security_service.Security/Delete";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_util_delete_request_pb.DeleteRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_util_delete_request_pb.DeleteRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_util_delete_request_pb.DeleteResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_util_delete_request_pb.DeleteResponseProto>;
}
interface ISecurityService_IValidateCreateOrUpdate extends grpc.MethodDefinition<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, fintekkers_requests_util_errors_summary_pb.SummaryProto> {
    path: "/fintekkers.services.security_service.Security/ValidateCreateOrUpdate";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_util_errors_summary_pb.SummaryProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_util_errors_summary_pb.SummaryProto>;
}
interface ISecurityService_IValidateQueryRequest extends grpc.MethodDefinition<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_util_errors_summary_pb.SummaryProto> {
    path: "/fintekkers.services.security_service.Security/ValidateQueryRequest";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_util_errors_summary_pb.SummaryProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_util_errors_summary_pb.SummaryProto>;
}
interface ISecurityService_IGetFields extends grpc.MethodDefinition<google_protobuf_empty_pb.Empty, fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto> {
    path: "/fintekkers.services.security_service.Security/GetFields";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<google_protobuf_empty_pb.Empty>;
    requestDeserialize: grpc.deserialize<google_protobuf_empty_pb.Empty>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto>;
}
interface ISecurityService_IGetFieldValues extends grpc.MethodDefinition<fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto> {
    path: "/fintekkers.services.security_service.Security/GetFieldValues";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto>;
}
interface ISecurityService_ICreateOrUpdateCorporateActions extends grpc.MethodDefinition<fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto> {
    path: "/fintekkers.services.security_service.Security/CreateOrUpdateCorporateActions";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto>;
}
interface ISecurityService_ISearchCorporateActions extends grpc.MethodDefinition<fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto> {
    path: "/fintekkers.services.security_service.Security/SearchCorporateActions";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto>;
}
interface ISecurityService_IGetPriceSeries extends grpc.MethodDefinition<fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto> {
    path: "/fintekkers.services.security_service.Security/GetPriceSeries";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto>;
}
interface ISecurityService_IGetValuation extends grpc.MethodDefinition<fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto> {
    path: "/fintekkers.services.security_service.Security/GetValuation";
    requestStream: false;
    responseStream: false;
    requestSerialize: grpc.serialize<fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto>;
    requestDeserialize: grpc.deserialize<fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto>;
    responseSerialize: grpc.serialize<fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto>;
    responseDeserialize: grpc.deserialize<fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto>;
}

export const SecurityService: ISecurityService;

export interface ISecurityServer extends grpc.UntypedServiceImplementation {
    createOrUpdate: grpc.handleUnaryCall<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto>;
    getByIds: grpc.handleUnaryCall<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    search: grpc.handleServerStreamingCall<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    listIds: grpc.handleUnaryCall<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    delete: grpc.handleUnaryCall<fintekkers_requests_util_delete_request_pb.DeleteRequestProto, fintekkers_requests_util_delete_request_pb.DeleteResponseProto>;
    validateCreateOrUpdate: grpc.handleUnaryCall<fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, fintekkers_requests_util_errors_summary_pb.SummaryProto>;
    validateQueryRequest: grpc.handleUnaryCall<fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, fintekkers_requests_util_errors_summary_pb.SummaryProto>;
    getFields: grpc.handleUnaryCall<google_protobuf_empty_pb.Empty, fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto>;
    getFieldValues: grpc.handleUnaryCall<fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto>;
    createOrUpdateCorporateActions: grpc.handleUnaryCall<fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto>;
    searchCorporateActions: grpc.handleUnaryCall<fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto>;
    getPriceSeries: grpc.handleUnaryCall<fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto>;
    getValuation: grpc.handleUnaryCall<fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto>;
}

export interface ISecurityClient {
    createOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto) => void): grpc.ClientUnaryCall;
    createOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto) => void): grpc.ClientUnaryCall;
    createOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto) => void): grpc.ClientUnaryCall;
    getByIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    getByIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    getByIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    search(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, options?: Partial<grpc.CallOptions>): grpc.ClientReadableStream<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    search(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata?: grpc.Metadata, options?: Partial<grpc.CallOptions>): grpc.ClientReadableStream<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    listIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    listIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    listIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    delete(request: fintekkers_requests_util_delete_request_pb.DeleteRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_delete_request_pb.DeleteResponseProto) => void): grpc.ClientUnaryCall;
    delete(request: fintekkers_requests_util_delete_request_pb.DeleteRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_delete_request_pb.DeleteResponseProto) => void): grpc.ClientUnaryCall;
    delete(request: fintekkers_requests_util_delete_request_pb.DeleteRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_delete_request_pb.DeleteResponseProto) => void): grpc.ClientUnaryCall;
    validateCreateOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    validateCreateOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    validateCreateOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    validateQueryRequest(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    validateQueryRequest(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    validateQueryRequest(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    getFields(request: google_protobuf_empty_pb.Empty, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto) => void): grpc.ClientUnaryCall;
    getFields(request: google_protobuf_empty_pb.Empty, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto) => void): grpc.ClientUnaryCall;
    getFields(request: google_protobuf_empty_pb.Empty, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto) => void): grpc.ClientUnaryCall;
    getFieldValues(request: fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto) => void): grpc.ClientUnaryCall;
    getFieldValues(request: fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto) => void): grpc.ClientUnaryCall;
    getFieldValues(request: fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto) => void): grpc.ClientUnaryCall;
    createOrUpdateCorporateActions(request: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    createOrUpdateCorporateActions(request: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    createOrUpdateCorporateActions(request: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    searchCorporateActions(request: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    searchCorporateActions(request: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    searchCorporateActions(request: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    getPriceSeries(request: fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto) => void): grpc.ClientUnaryCall;
    getPriceSeries(request: fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto) => void): grpc.ClientUnaryCall;
    getPriceSeries(request: fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto) => void): grpc.ClientUnaryCall;
    getValuation(request: fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto) => void): grpc.ClientUnaryCall;
    getValuation(request: fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto) => void): grpc.ClientUnaryCall;
    getValuation(request: fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto) => void): grpc.ClientUnaryCall;
}

export class SecurityClient extends grpc.Client implements ISecurityClient {
    constructor(address: string, credentials: grpc.ChannelCredentials, options?: Partial<grpc.ClientOptions>);
    public createOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto) => void): grpc.ClientUnaryCall;
    public createOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto) => void): grpc.ClientUnaryCall;
    public createOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_security_response_pb.CreateSecurityResponseProto) => void): grpc.ClientUnaryCall;
    public getByIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    public getByIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    public getByIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    public search(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, options?: Partial<grpc.CallOptions>): grpc.ClientReadableStream<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    public search(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata?: grpc.Metadata, options?: Partial<grpc.CallOptions>): grpc.ClientReadableStream<fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto>;
    public listIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    public listIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    public listIds(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_security_response_pb.QuerySecurityResponseProto) => void): grpc.ClientUnaryCall;
    public delete(request: fintekkers_requests_util_delete_request_pb.DeleteRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_delete_request_pb.DeleteResponseProto) => void): grpc.ClientUnaryCall;
    public delete(request: fintekkers_requests_util_delete_request_pb.DeleteRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_delete_request_pb.DeleteResponseProto) => void): grpc.ClientUnaryCall;
    public delete(request: fintekkers_requests_util_delete_request_pb.DeleteRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_delete_request_pb.DeleteResponseProto) => void): grpc.ClientUnaryCall;
    public validateCreateOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    public validateCreateOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    public validateCreateOrUpdate(request: fintekkers_requests_security_create_security_request_pb.CreateSecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    public validateQueryRequest(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    public validateQueryRequest(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    public validateQueryRequest(request: fintekkers_requests_security_query_security_request_pb.QuerySecurityRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_util_errors_summary_pb.SummaryProto) => void): grpc.ClientUnaryCall;
    public getFields(request: google_protobuf_empty_pb.Empty, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto) => void): grpc.ClientUnaryCall;
    public getFields(request: google_protobuf_empty_pb.Empty, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto) => void): grpc.ClientUnaryCall;
    public getFields(request: google_protobuf_empty_pb.Empty, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_fields_response_pb.GetFieldsResponseProto) => void): grpc.ClientUnaryCall;
    public getFieldValues(request: fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto) => void): grpc.ClientUnaryCall;
    public getFieldValues(request: fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto) => void): grpc.ClientUnaryCall;
    public getFieldValues(request: fintekkers_requests_security_get_field_values_request_pb.GetFieldValuesRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_get_field_values_response_pb.GetFieldValuesResponseProto) => void): grpc.ClientUnaryCall;
    public createOrUpdateCorporateActions(request: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    public createOrUpdateCorporateActions(request: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    public createOrUpdateCorporateActions(request: fintekkers_requests_security_create_corporate_actions_request_pb.CreateCorporateActionsRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_create_corporate_actions_response_pb.CreateCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    public searchCorporateActions(request: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    public searchCorporateActions(request: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    public searchCorporateActions(request: fintekkers_requests_security_query_corporate_actions_request_pb.QueryCorporateActionsRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_query_corporate_actions_response_pb.QueryCorporateActionsResponseProto) => void): grpc.ClientUnaryCall;
    public getPriceSeries(request: fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto) => void): grpc.ClientUnaryCall;
    public getPriceSeries(request: fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto) => void): grpc.ClientUnaryCall;
    public getPriceSeries(request: fintekkers_requests_price_price_series_request_pb.PriceSeriesRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_price_price_series_response_pb.PriceSeriesResponseProto) => void): grpc.ClientUnaryCall;
    public getValuation(request: fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto) => void): grpc.ClientUnaryCall;
    public getValuation(request: fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, metadata: grpc.Metadata, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto) => void): grpc.ClientUnaryCall;
    public getValuation(request: fintekkers_requests_security_security_valuation_request_pb.SecurityValuationRequestProto, metadata: grpc.Metadata, options: Partial<grpc.CallOptions>, callback: (error: grpc.ServiceError | null, response: fintekkers_requests_security_security_valuation_response_pb.SecurityValuationResponseProto) => void): grpc.ClientUnaryCall;
}
