package fintekkers.services.security_service;

import static io.grpc.MethodDescriptor.generateFullMethodName;

/**
 */
@io.grpc.stub.annotations.GrpcGenerated
public final class SecurityGrpc {

  private SecurityGrpc() {}

  public static final java.lang.String SERVICE_NAME = "fintekkers.services.security_service.Security";

  // Static method descriptors that strictly reflect the proto.
  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.CreateSecurityRequestProto,
      fintekkers.requests.security.CreateSecurityResponseProto> getCreateOrUpdateMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "CreateOrUpdate",
      requestType = fintekkers.requests.security.CreateSecurityRequestProto.class,
      responseType = fintekkers.requests.security.CreateSecurityResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.CreateSecurityRequestProto,
      fintekkers.requests.security.CreateSecurityResponseProto> getCreateOrUpdateMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.CreateSecurityRequestProto, fintekkers.requests.security.CreateSecurityResponseProto> getCreateOrUpdateMethod;
    if ((getCreateOrUpdateMethod = SecurityGrpc.getCreateOrUpdateMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getCreateOrUpdateMethod = SecurityGrpc.getCreateOrUpdateMethod) == null) {
          SecurityGrpc.getCreateOrUpdateMethod = getCreateOrUpdateMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.CreateSecurityRequestProto, fintekkers.requests.security.CreateSecurityResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "CreateOrUpdate"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.CreateSecurityRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.CreateSecurityResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("CreateOrUpdate"))
              .build();
        }
      }
    }
    return getCreateOrUpdateMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.security.QuerySecurityResponseProto> getGetByIdsMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "GetByIds",
      requestType = fintekkers.requests.security.QuerySecurityRequestProto.class,
      responseType = fintekkers.requests.security.QuerySecurityResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.security.QuerySecurityResponseProto> getGetByIdsMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.security.QuerySecurityResponseProto> getGetByIdsMethod;
    if ((getGetByIdsMethod = SecurityGrpc.getGetByIdsMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getGetByIdsMethod = SecurityGrpc.getGetByIdsMethod) == null) {
          SecurityGrpc.getGetByIdsMethod = getGetByIdsMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.security.QuerySecurityResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "GetByIds"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QuerySecurityRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QuerySecurityResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("GetByIds"))
              .build();
        }
      }
    }
    return getGetByIdsMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.security.QuerySecurityResponseProto> getSearchMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "Search",
      requestType = fintekkers.requests.security.QuerySecurityRequestProto.class,
      responseType = fintekkers.requests.security.QuerySecurityResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.SERVER_STREAMING)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.security.QuerySecurityResponseProto> getSearchMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.security.QuerySecurityResponseProto> getSearchMethod;
    if ((getSearchMethod = SecurityGrpc.getSearchMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getSearchMethod = SecurityGrpc.getSearchMethod) == null) {
          SecurityGrpc.getSearchMethod = getSearchMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.security.QuerySecurityResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.SERVER_STREAMING)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "Search"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QuerySecurityRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QuerySecurityResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("Search"))
              .build();
        }
      }
    }
    return getSearchMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.security.QuerySecurityResponseProto> getListIdsMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "ListIds",
      requestType = fintekkers.requests.security.QuerySecurityRequestProto.class,
      responseType = fintekkers.requests.security.QuerySecurityResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.security.QuerySecurityResponseProto> getListIdsMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.security.QuerySecurityResponseProto> getListIdsMethod;
    if ((getListIdsMethod = SecurityGrpc.getListIdsMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getListIdsMethod = SecurityGrpc.getListIdsMethod) == null) {
          SecurityGrpc.getListIdsMethod = getListIdsMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.security.QuerySecurityResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "ListIds"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QuerySecurityRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QuerySecurityResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("ListIds"))
              .build();
        }
      }
    }
    return getListIdsMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.util.DeleteRequestProto,
      fintekkers.requests.util.DeleteResponseProto> getDeleteMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "Delete",
      requestType = fintekkers.requests.util.DeleteRequestProto.class,
      responseType = fintekkers.requests.util.DeleteResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.util.DeleteRequestProto,
      fintekkers.requests.util.DeleteResponseProto> getDeleteMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.util.DeleteRequestProto, fintekkers.requests.util.DeleteResponseProto> getDeleteMethod;
    if ((getDeleteMethod = SecurityGrpc.getDeleteMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getDeleteMethod = SecurityGrpc.getDeleteMethod) == null) {
          SecurityGrpc.getDeleteMethod = getDeleteMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.util.DeleteRequestProto, fintekkers.requests.util.DeleteResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "Delete"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.util.DeleteRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.util.DeleteResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("Delete"))
              .build();
        }
      }
    }
    return getDeleteMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.CreateSecurityRequestProto,
      fintekkers.requests.util.errors.Summary.SummaryProto> getValidateCreateOrUpdateMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "ValidateCreateOrUpdate",
      requestType = fintekkers.requests.security.CreateSecurityRequestProto.class,
      responseType = fintekkers.requests.util.errors.Summary.SummaryProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.CreateSecurityRequestProto,
      fintekkers.requests.util.errors.Summary.SummaryProto> getValidateCreateOrUpdateMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.CreateSecurityRequestProto, fintekkers.requests.util.errors.Summary.SummaryProto> getValidateCreateOrUpdateMethod;
    if ((getValidateCreateOrUpdateMethod = SecurityGrpc.getValidateCreateOrUpdateMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getValidateCreateOrUpdateMethod = SecurityGrpc.getValidateCreateOrUpdateMethod) == null) {
          SecurityGrpc.getValidateCreateOrUpdateMethod = getValidateCreateOrUpdateMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.CreateSecurityRequestProto, fintekkers.requests.util.errors.Summary.SummaryProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "ValidateCreateOrUpdate"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.CreateSecurityRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.util.errors.Summary.SummaryProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("ValidateCreateOrUpdate"))
              .build();
        }
      }
    }
    return getValidateCreateOrUpdateMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.util.errors.Summary.SummaryProto> getValidateQueryRequestMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "ValidateQueryRequest",
      requestType = fintekkers.requests.security.QuerySecurityRequestProto.class,
      responseType = fintekkers.requests.util.errors.Summary.SummaryProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto,
      fintekkers.requests.util.errors.Summary.SummaryProto> getValidateQueryRequestMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.util.errors.Summary.SummaryProto> getValidateQueryRequestMethod;
    if ((getValidateQueryRequestMethod = SecurityGrpc.getValidateQueryRequestMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getValidateQueryRequestMethod = SecurityGrpc.getValidateQueryRequestMethod) == null) {
          SecurityGrpc.getValidateQueryRequestMethod = getValidateQueryRequestMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.QuerySecurityRequestProto, fintekkers.requests.util.errors.Summary.SummaryProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "ValidateQueryRequest"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QuerySecurityRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.util.errors.Summary.SummaryProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("ValidateQueryRequest"))
              .build();
        }
      }
    }
    return getValidateQueryRequestMethod;
  }

  private static volatile io.grpc.MethodDescriptor<com.google.protobuf.Empty,
      fintekkers.requests.security.GetFieldsResponseProto> getGetFieldsMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "GetFields",
      requestType = com.google.protobuf.Empty.class,
      responseType = fintekkers.requests.security.GetFieldsResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<com.google.protobuf.Empty,
      fintekkers.requests.security.GetFieldsResponseProto> getGetFieldsMethod() {
    io.grpc.MethodDescriptor<com.google.protobuf.Empty, fintekkers.requests.security.GetFieldsResponseProto> getGetFieldsMethod;
    if ((getGetFieldsMethod = SecurityGrpc.getGetFieldsMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getGetFieldsMethod = SecurityGrpc.getGetFieldsMethod) == null) {
          SecurityGrpc.getGetFieldsMethod = getGetFieldsMethod =
              io.grpc.MethodDescriptor.<com.google.protobuf.Empty, fintekkers.requests.security.GetFieldsResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "GetFields"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  com.google.protobuf.Empty.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.GetFieldsResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("GetFields"))
              .build();
        }
      }
    }
    return getGetFieldsMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.GetFieldValuesRequestProto,
      fintekkers.requests.security.GetFieldValuesResponseProto> getGetFieldValuesMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "GetFieldValues",
      requestType = fintekkers.requests.security.GetFieldValuesRequestProto.class,
      responseType = fintekkers.requests.security.GetFieldValuesResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.GetFieldValuesRequestProto,
      fintekkers.requests.security.GetFieldValuesResponseProto> getGetFieldValuesMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.GetFieldValuesRequestProto, fintekkers.requests.security.GetFieldValuesResponseProto> getGetFieldValuesMethod;
    if ((getGetFieldValuesMethod = SecurityGrpc.getGetFieldValuesMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getGetFieldValuesMethod = SecurityGrpc.getGetFieldValuesMethod) == null) {
          SecurityGrpc.getGetFieldValuesMethod = getGetFieldValuesMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.GetFieldValuesRequestProto, fintekkers.requests.security.GetFieldValuesResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "GetFieldValues"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.GetFieldValuesRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.GetFieldValuesResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("GetFieldValues"))
              .build();
        }
      }
    }
    return getGetFieldValuesMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.CreateCorporateActionsRequestProto,
      fintekkers.requests.security.CreateCorporateActionsResponseProto> getCreateOrUpdateCorporateActionsMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "CreateOrUpdateCorporateActions",
      requestType = fintekkers.requests.security.CreateCorporateActionsRequestProto.class,
      responseType = fintekkers.requests.security.CreateCorporateActionsResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.CreateCorporateActionsRequestProto,
      fintekkers.requests.security.CreateCorporateActionsResponseProto> getCreateOrUpdateCorporateActionsMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.CreateCorporateActionsRequestProto, fintekkers.requests.security.CreateCorporateActionsResponseProto> getCreateOrUpdateCorporateActionsMethod;
    if ((getCreateOrUpdateCorporateActionsMethod = SecurityGrpc.getCreateOrUpdateCorporateActionsMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getCreateOrUpdateCorporateActionsMethod = SecurityGrpc.getCreateOrUpdateCorporateActionsMethod) == null) {
          SecurityGrpc.getCreateOrUpdateCorporateActionsMethod = getCreateOrUpdateCorporateActionsMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.CreateCorporateActionsRequestProto, fintekkers.requests.security.CreateCorporateActionsResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "CreateOrUpdateCorporateActions"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.CreateCorporateActionsRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.CreateCorporateActionsResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("CreateOrUpdateCorporateActions"))
              .build();
        }
      }
    }
    return getCreateOrUpdateCorporateActionsMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.QueryCorporateActionsRequestProto,
      fintekkers.requests.security.QueryCorporateActionsResponseProto> getSearchCorporateActionsMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "SearchCorporateActions",
      requestType = fintekkers.requests.security.QueryCorporateActionsRequestProto.class,
      responseType = fintekkers.requests.security.QueryCorporateActionsResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.QueryCorporateActionsRequestProto,
      fintekkers.requests.security.QueryCorporateActionsResponseProto> getSearchCorporateActionsMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.QueryCorporateActionsRequestProto, fintekkers.requests.security.QueryCorporateActionsResponseProto> getSearchCorporateActionsMethod;
    if ((getSearchCorporateActionsMethod = SecurityGrpc.getSearchCorporateActionsMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getSearchCorporateActionsMethod = SecurityGrpc.getSearchCorporateActionsMethod) == null) {
          SecurityGrpc.getSearchCorporateActionsMethod = getSearchCorporateActionsMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.QueryCorporateActionsRequestProto, fintekkers.requests.security.QueryCorporateActionsResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "SearchCorporateActions"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QueryCorporateActionsRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.QueryCorporateActionsResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("SearchCorporateActions"))
              .build();
        }
      }
    }
    return getSearchCorporateActionsMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.price.PriceSeriesRequestProto,
      fintekkers.requests.price.PriceSeriesResponseProto> getGetPriceSeriesMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "GetPriceSeries",
      requestType = fintekkers.requests.price.PriceSeriesRequestProto.class,
      responseType = fintekkers.requests.price.PriceSeriesResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.price.PriceSeriesRequestProto,
      fintekkers.requests.price.PriceSeriesResponseProto> getGetPriceSeriesMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.price.PriceSeriesRequestProto, fintekkers.requests.price.PriceSeriesResponseProto> getGetPriceSeriesMethod;
    if ((getGetPriceSeriesMethod = SecurityGrpc.getGetPriceSeriesMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getGetPriceSeriesMethod = SecurityGrpc.getGetPriceSeriesMethod) == null) {
          SecurityGrpc.getGetPriceSeriesMethod = getGetPriceSeriesMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.price.PriceSeriesRequestProto, fintekkers.requests.price.PriceSeriesResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "GetPriceSeries"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.price.PriceSeriesRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.price.PriceSeriesResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("GetPriceSeries"))
              .build();
        }
      }
    }
    return getGetPriceSeriesMethod;
  }

  private static volatile io.grpc.MethodDescriptor<fintekkers.requests.security.SecurityValuationRequestProto,
      fintekkers.requests.security.SecurityValuationResponseProto> getGetValuationMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "GetValuation",
      requestType = fintekkers.requests.security.SecurityValuationRequestProto.class,
      responseType = fintekkers.requests.security.SecurityValuationResponseProto.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<fintekkers.requests.security.SecurityValuationRequestProto,
      fintekkers.requests.security.SecurityValuationResponseProto> getGetValuationMethod() {
    io.grpc.MethodDescriptor<fintekkers.requests.security.SecurityValuationRequestProto, fintekkers.requests.security.SecurityValuationResponseProto> getGetValuationMethod;
    if ((getGetValuationMethod = SecurityGrpc.getGetValuationMethod) == null) {
      synchronized (SecurityGrpc.class) {
        if ((getGetValuationMethod = SecurityGrpc.getGetValuationMethod) == null) {
          SecurityGrpc.getGetValuationMethod = getGetValuationMethod =
              io.grpc.MethodDescriptor.<fintekkers.requests.security.SecurityValuationRequestProto, fintekkers.requests.security.SecurityValuationResponseProto>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "GetValuation"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.SecurityValuationRequestProto.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  fintekkers.requests.security.SecurityValuationResponseProto.getDefaultInstance()))
              .setSchemaDescriptor(new SecurityMethodDescriptorSupplier("GetValuation"))
              .build();
        }
      }
    }
    return getGetValuationMethod;
  }

  /**
   * Creates a new async stub that supports all call types for the service
   */
  public static SecurityStub newStub(io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<SecurityStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<SecurityStub>() {
        @java.lang.Override
        public SecurityStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new SecurityStub(channel, callOptions);
        }
      };
    return SecurityStub.newStub(factory, channel);
  }

  /**
   * Creates a new blocking-style stub that supports all types of calls on the service
   */
  public static SecurityBlockingV2Stub newBlockingV2Stub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<SecurityBlockingV2Stub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<SecurityBlockingV2Stub>() {
        @java.lang.Override
        public SecurityBlockingV2Stub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new SecurityBlockingV2Stub(channel, callOptions);
        }
      };
    return SecurityBlockingV2Stub.newStub(factory, channel);
  }

  /**
   * Creates a new blocking-style stub that supports unary and streaming output calls on the service
   */
  public static SecurityBlockingStub newBlockingStub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<SecurityBlockingStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<SecurityBlockingStub>() {
        @java.lang.Override
        public SecurityBlockingStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new SecurityBlockingStub(channel, callOptions);
        }
      };
    return SecurityBlockingStub.newStub(factory, channel);
  }

  /**
   * Creates a new ListenableFuture-style stub that supports unary calls on the service
   */
  public static SecurityFutureStub newFutureStub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<SecurityFutureStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<SecurityFutureStub>() {
        @java.lang.Override
        public SecurityFutureStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new SecurityFutureStub(channel, callOptions);
        }
      };
    return SecurityFutureStub.newStub(factory, channel);
  }

  /**
   */
  public interface AsyncService {

    /**
     */
    default void createOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.CreateSecurityResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getCreateOrUpdateMethod(), responseObserver);
    }

    /**
     */
    default void getByIds(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getGetByIdsMethod(), responseObserver);
    }

    /**
     */
    default void search(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getSearchMethod(), responseObserver);
    }

    /**
     */
    default void listIds(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getListIdsMethod(), responseObserver);
    }

    /**
     */
    default void delete(fintekkers.requests.util.DeleteRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.util.DeleteResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getDeleteMethod(), responseObserver);
    }

    /**
     */
    default void validateCreateOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.util.errors.Summary.SummaryProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getValidateCreateOrUpdateMethod(), responseObserver);
    }

    /**
     */
    default void validateQueryRequest(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.util.errors.Summary.SummaryProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getValidateQueryRequestMethod(), responseObserver);
    }

    /**
     */
    default void getFields(com.google.protobuf.Empty request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.GetFieldsResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getGetFieldsMethod(), responseObserver);
    }

    /**
     */
    default void getFieldValues(fintekkers.requests.security.GetFieldValuesRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.GetFieldValuesResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getGetFieldValuesMethod(), responseObserver);
    }

    /**
     * <pre>
     * LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
     * Creates or updates DividendProto and SplitProto records, keyed by uuid.
     * A record's own as_of wins over the request's; see
     * CreateCorporateActionsRequestProto.as_of.
     * </pre>
     */
    default void createOrUpdateCorporateActions(fintekkers.requests.security.CreateCorporateActionsRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.CreateCorporateActionsResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getCreateOrUpdateCorporateActionsMethod(), responseObserver);
    }

    /**
     * <pre>
     * Unary and paged (docs/adr/query_paging.md): one page per call, the next
     * through next_page_token. Records are as stored: amounts are never
     * split-adjusted and prices are not returned. ABSOLUTE prices are the
     * traded close and raw rows are MARKET/CLOSE; adjusted series come only
     * from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
     * </pre>
     */
    default void searchCorporateActions(fintekkers.requests.security.QueryCorporateActionsRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QueryCorporateActionsResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getSearchCorporateActionsMethod(), responseObserver);
    }

    /**
     * <pre>
     * LM-592: price series. See docs/adr/price_series.md. Unary, not a
     * stream. The closes, dividends and splits are gathered and passed to
     * Valuation.RunPriceSeries, which computes the series; this RPC does no
     * maths of its own.
     * </pre>
     */
    default void getPriceSeries(fintekkers.requests.price.PriceSeriesRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.price.PriceSeriesResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getGetPriceSeriesMethod(), responseObserver);
    }

    /**
     * <pre>
     * LM-704: value one security at a date-time, whether or not anyone holds
     * it. See docs/adr/security_valuation_request.md. Unary. The stored
     * prices and market data are gathered and passed to
     * Valuation.RunValuation; this RPC does no maths of its own. The
     * response returns the stored prices used.
     * </pre>
     */
    default void getValuation(fintekkers.requests.security.SecurityValuationRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.SecurityValuationResponseProto> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getGetValuationMethod(), responseObserver);
    }
  }

  /**
   * Base class for the server implementation of the service Security.
   */
  public static abstract class SecurityImplBase
      implements io.grpc.BindableService, AsyncService {

    @java.lang.Override public final io.grpc.ServerServiceDefinition bindService() {
      return SecurityGrpc.bindService(this);
    }
  }

  /**
   * A stub to allow clients to do asynchronous rpc calls to service Security.
   */
  public static final class SecurityStub
      extends io.grpc.stub.AbstractAsyncStub<SecurityStub> {
    private SecurityStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected SecurityStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new SecurityStub(channel, callOptions);
    }

    /**
     */
    public void createOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.CreateSecurityResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getCreateOrUpdateMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void getByIds(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getGetByIdsMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void search(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncServerStreamingCall(
          getChannel().newCall(getSearchMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void listIds(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getListIdsMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void delete(fintekkers.requests.util.DeleteRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.util.DeleteResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getDeleteMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void validateCreateOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.util.errors.Summary.SummaryProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getValidateCreateOrUpdateMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void validateQueryRequest(fintekkers.requests.security.QuerySecurityRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.util.errors.Summary.SummaryProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getValidateQueryRequestMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void getFields(com.google.protobuf.Empty request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.GetFieldsResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getGetFieldsMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void getFieldValues(fintekkers.requests.security.GetFieldValuesRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.GetFieldValuesResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getGetFieldValuesMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     * <pre>
     * LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
     * Creates or updates DividendProto and SplitProto records, keyed by uuid.
     * A record's own as_of wins over the request's; see
     * CreateCorporateActionsRequestProto.as_of.
     * </pre>
     */
    public void createOrUpdateCorporateActions(fintekkers.requests.security.CreateCorporateActionsRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.CreateCorporateActionsResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getCreateOrUpdateCorporateActionsMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     * <pre>
     * Unary and paged (docs/adr/query_paging.md): one page per call, the next
     * through next_page_token. Records are as stored: amounts are never
     * split-adjusted and prices are not returned. ABSOLUTE prices are the
     * traded close and raw rows are MARKET/CLOSE; adjusted series come only
     * from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
     * </pre>
     */
    public void searchCorporateActions(fintekkers.requests.security.QueryCorporateActionsRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.QueryCorporateActionsResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getSearchCorporateActionsMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     * <pre>
     * LM-592: price series. See docs/adr/price_series.md. Unary, not a
     * stream. The closes, dividends and splits are gathered and passed to
     * Valuation.RunPriceSeries, which computes the series; this RPC does no
     * maths of its own.
     * </pre>
     */
    public void getPriceSeries(fintekkers.requests.price.PriceSeriesRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.price.PriceSeriesResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getGetPriceSeriesMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     * <pre>
     * LM-704: value one security at a date-time, whether or not anyone holds
     * it. See docs/adr/security_valuation_request.md. Unary. The stored
     * prices and market data are gathered and passed to
     * Valuation.RunValuation; this RPC does no maths of its own. The
     * response returns the stored prices used.
     * </pre>
     */
    public void getValuation(fintekkers.requests.security.SecurityValuationRequestProto request,
        io.grpc.stub.StreamObserver<fintekkers.requests.security.SecurityValuationResponseProto> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getGetValuationMethod(), getCallOptions()), request, responseObserver);
    }
  }

  /**
   * A stub to allow clients to do synchronous rpc calls to service Security.
   */
  public static final class SecurityBlockingV2Stub
      extends io.grpc.stub.AbstractBlockingStub<SecurityBlockingV2Stub> {
    private SecurityBlockingV2Stub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected SecurityBlockingV2Stub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new SecurityBlockingV2Stub(channel, callOptions);
    }

    /**
     */
    public fintekkers.requests.security.CreateSecurityResponseProto createOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getCreateOrUpdateMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.QuerySecurityResponseProto getByIds(fintekkers.requests.security.QuerySecurityRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getGetByIdsMethod(), getCallOptions(), request);
    }

    /**
     */
    @io.grpc.ExperimentalApi("https://github.com/grpc/grpc-java/issues/10918")
    public io.grpc.stub.BlockingClientCall<?, fintekkers.requests.security.QuerySecurityResponseProto>
        search(fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingV2ServerStreamingCall(
          getChannel(), getSearchMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.QuerySecurityResponseProto listIds(fintekkers.requests.security.QuerySecurityRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getListIdsMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.util.DeleteResponseProto delete(fintekkers.requests.util.DeleteRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getDeleteMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.util.errors.Summary.SummaryProto validateCreateOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getValidateCreateOrUpdateMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.util.errors.Summary.SummaryProto validateQueryRequest(fintekkers.requests.security.QuerySecurityRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getValidateQueryRequestMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.GetFieldsResponseProto getFields(com.google.protobuf.Empty request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getGetFieldsMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.GetFieldValuesResponseProto getFieldValues(fintekkers.requests.security.GetFieldValuesRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getGetFieldValuesMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
     * Creates or updates DividendProto and SplitProto records, keyed by uuid.
     * A record's own as_of wins over the request's; see
     * CreateCorporateActionsRequestProto.as_of.
     * </pre>
     */
    public fintekkers.requests.security.CreateCorporateActionsResponseProto createOrUpdateCorporateActions(fintekkers.requests.security.CreateCorporateActionsRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getCreateOrUpdateCorporateActionsMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * Unary and paged (docs/adr/query_paging.md): one page per call, the next
     * through next_page_token. Records are as stored: amounts are never
     * split-adjusted and prices are not returned. ABSOLUTE prices are the
     * traded close and raw rows are MARKET/CLOSE; adjusted series come only
     * from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
     * </pre>
     */
    public fintekkers.requests.security.QueryCorporateActionsResponseProto searchCorporateActions(fintekkers.requests.security.QueryCorporateActionsRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getSearchCorporateActionsMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * LM-592: price series. See docs/adr/price_series.md. Unary, not a
     * stream. The closes, dividends and splits are gathered and passed to
     * Valuation.RunPriceSeries, which computes the series; this RPC does no
     * maths of its own.
     * </pre>
     */
    public fintekkers.requests.price.PriceSeriesResponseProto getPriceSeries(fintekkers.requests.price.PriceSeriesRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getGetPriceSeriesMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * LM-704: value one security at a date-time, whether or not anyone holds
     * it. See docs/adr/security_valuation_request.md. Unary. The stored
     * prices and market data are gathered and passed to
     * Valuation.RunValuation; this RPC does no maths of its own. The
     * response returns the stored prices used.
     * </pre>
     */
    public fintekkers.requests.security.SecurityValuationResponseProto getValuation(fintekkers.requests.security.SecurityValuationRequestProto request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getGetValuationMethod(), getCallOptions(), request);
    }
  }

  /**
   * A stub to allow clients to do limited synchronous rpc calls to service Security.
   */
  public static final class SecurityBlockingStub
      extends io.grpc.stub.AbstractBlockingStub<SecurityBlockingStub> {
    private SecurityBlockingStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected SecurityBlockingStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new SecurityBlockingStub(channel, callOptions);
    }

    /**
     */
    public fintekkers.requests.security.CreateSecurityResponseProto createOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getCreateOrUpdateMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.QuerySecurityResponseProto getByIds(fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getGetByIdsMethod(), getCallOptions(), request);
    }

    /**
     */
    public java.util.Iterator<fintekkers.requests.security.QuerySecurityResponseProto> search(
        fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingServerStreamingCall(
          getChannel(), getSearchMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.QuerySecurityResponseProto listIds(fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getListIdsMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.util.DeleteResponseProto delete(fintekkers.requests.util.DeleteRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getDeleteMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.util.errors.Summary.SummaryProto validateCreateOrUpdate(fintekkers.requests.security.CreateSecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getValidateCreateOrUpdateMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.util.errors.Summary.SummaryProto validateQueryRequest(fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getValidateQueryRequestMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.GetFieldsResponseProto getFields(com.google.protobuf.Empty request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getGetFieldsMethod(), getCallOptions(), request);
    }

    /**
     */
    public fintekkers.requests.security.GetFieldValuesResponseProto getFieldValues(fintekkers.requests.security.GetFieldValuesRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getGetFieldValuesMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
     * Creates or updates DividendProto and SplitProto records, keyed by uuid.
     * A record's own as_of wins over the request's; see
     * CreateCorporateActionsRequestProto.as_of.
     * </pre>
     */
    public fintekkers.requests.security.CreateCorporateActionsResponseProto createOrUpdateCorporateActions(fintekkers.requests.security.CreateCorporateActionsRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getCreateOrUpdateCorporateActionsMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * Unary and paged (docs/adr/query_paging.md): one page per call, the next
     * through next_page_token. Records are as stored: amounts are never
     * split-adjusted and prices are not returned. ABSOLUTE prices are the
     * traded close and raw rows are MARKET/CLOSE; adjusted series come only
     * from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
     * </pre>
     */
    public fintekkers.requests.security.QueryCorporateActionsResponseProto searchCorporateActions(fintekkers.requests.security.QueryCorporateActionsRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getSearchCorporateActionsMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * LM-592: price series. See docs/adr/price_series.md. Unary, not a
     * stream. The closes, dividends and splits are gathered and passed to
     * Valuation.RunPriceSeries, which computes the series; this RPC does no
     * maths of its own.
     * </pre>
     */
    public fintekkers.requests.price.PriceSeriesResponseProto getPriceSeries(fintekkers.requests.price.PriceSeriesRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getGetPriceSeriesMethod(), getCallOptions(), request);
    }

    /**
     * <pre>
     * LM-704: value one security at a date-time, whether or not anyone holds
     * it. See docs/adr/security_valuation_request.md. Unary. The stored
     * prices and market data are gathered and passed to
     * Valuation.RunValuation; this RPC does no maths of its own. The
     * response returns the stored prices used.
     * </pre>
     */
    public fintekkers.requests.security.SecurityValuationResponseProto getValuation(fintekkers.requests.security.SecurityValuationRequestProto request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getGetValuationMethod(), getCallOptions(), request);
    }
  }

  /**
   * A stub to allow clients to do ListenableFuture-style rpc calls to service Security.
   */
  public static final class SecurityFutureStub
      extends io.grpc.stub.AbstractFutureStub<SecurityFutureStub> {
    private SecurityFutureStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected SecurityFutureStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new SecurityFutureStub(channel, callOptions);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.CreateSecurityResponseProto> createOrUpdate(
        fintekkers.requests.security.CreateSecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getCreateOrUpdateMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.QuerySecurityResponseProto> getByIds(
        fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getGetByIdsMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.QuerySecurityResponseProto> listIds(
        fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getListIdsMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.util.DeleteResponseProto> delete(
        fintekkers.requests.util.DeleteRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getDeleteMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.util.errors.Summary.SummaryProto> validateCreateOrUpdate(
        fintekkers.requests.security.CreateSecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getValidateCreateOrUpdateMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.util.errors.Summary.SummaryProto> validateQueryRequest(
        fintekkers.requests.security.QuerySecurityRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getValidateQueryRequestMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.GetFieldsResponseProto> getFields(
        com.google.protobuf.Empty request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getGetFieldsMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.GetFieldValuesResponseProto> getFieldValues(
        fintekkers.requests.security.GetFieldValuesRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getGetFieldValuesMethod(), getCallOptions()), request);
    }

    /**
     * <pre>
     * LM-591: dividends and splits. See docs/adr/corporate_action_requests.md.
     * Creates or updates DividendProto and SplitProto records, keyed by uuid.
     * A record's own as_of wins over the request's; see
     * CreateCorporateActionsRequestProto.as_of.
     * </pre>
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.CreateCorporateActionsResponseProto> createOrUpdateCorporateActions(
        fintekkers.requests.security.CreateCorporateActionsRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getCreateOrUpdateCorporateActionsMethod(), getCallOptions()), request);
    }

    /**
     * <pre>
     * Unary and paged (docs/adr/query_paging.md): one page per call, the next
     * through next_page_token. Records are as stored: amounts are never
     * split-adjusted and prices are not returned. ABSOLUTE prices are the
     * traded close and raw rows are MARKET/CLOSE; adjusted series come only
     * from Valuation.RunPriceSeries, served by Security.GetPriceSeries.
     * </pre>
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.QueryCorporateActionsResponseProto> searchCorporateActions(
        fintekkers.requests.security.QueryCorporateActionsRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getSearchCorporateActionsMethod(), getCallOptions()), request);
    }

    /**
     * <pre>
     * LM-592: price series. See docs/adr/price_series.md. Unary, not a
     * stream. The closes, dividends and splits are gathered and passed to
     * Valuation.RunPriceSeries, which computes the series; this RPC does no
     * maths of its own.
     * </pre>
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.price.PriceSeriesResponseProto> getPriceSeries(
        fintekkers.requests.price.PriceSeriesRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getGetPriceSeriesMethod(), getCallOptions()), request);
    }

    /**
     * <pre>
     * LM-704: value one security at a date-time, whether or not anyone holds
     * it. See docs/adr/security_valuation_request.md. Unary. The stored
     * prices and market data are gathered and passed to
     * Valuation.RunValuation; this RPC does no maths of its own. The
     * response returns the stored prices used.
     * </pre>
     */
    public com.google.common.util.concurrent.ListenableFuture<fintekkers.requests.security.SecurityValuationResponseProto> getValuation(
        fintekkers.requests.security.SecurityValuationRequestProto request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getGetValuationMethod(), getCallOptions()), request);
    }
  }

  private static final int METHODID_CREATE_OR_UPDATE = 0;
  private static final int METHODID_GET_BY_IDS = 1;
  private static final int METHODID_SEARCH = 2;
  private static final int METHODID_LIST_IDS = 3;
  private static final int METHODID_DELETE = 4;
  private static final int METHODID_VALIDATE_CREATE_OR_UPDATE = 5;
  private static final int METHODID_VALIDATE_QUERY_REQUEST = 6;
  private static final int METHODID_GET_FIELDS = 7;
  private static final int METHODID_GET_FIELD_VALUES = 8;
  private static final int METHODID_CREATE_OR_UPDATE_CORPORATE_ACTIONS = 9;
  private static final int METHODID_SEARCH_CORPORATE_ACTIONS = 10;
  private static final int METHODID_GET_PRICE_SERIES = 11;
  private static final int METHODID_GET_VALUATION = 12;

  private static final class MethodHandlers<Req, Resp> implements
      io.grpc.stub.ServerCalls.UnaryMethod<Req, Resp>,
      io.grpc.stub.ServerCalls.ServerStreamingMethod<Req, Resp>,
      io.grpc.stub.ServerCalls.ClientStreamingMethod<Req, Resp>,
      io.grpc.stub.ServerCalls.BidiStreamingMethod<Req, Resp> {
    private final AsyncService serviceImpl;
    private final int methodId;

    MethodHandlers(AsyncService serviceImpl, int methodId) {
      this.serviceImpl = serviceImpl;
      this.methodId = methodId;
    }

    @java.lang.Override
    @java.lang.SuppressWarnings("unchecked")
    public void invoke(Req request, io.grpc.stub.StreamObserver<Resp> responseObserver) {
      switch (methodId) {
        case METHODID_CREATE_OR_UPDATE:
          serviceImpl.createOrUpdate((fintekkers.requests.security.CreateSecurityRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.CreateSecurityResponseProto>) responseObserver);
          break;
        case METHODID_GET_BY_IDS:
          serviceImpl.getByIds((fintekkers.requests.security.QuerySecurityRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto>) responseObserver);
          break;
        case METHODID_SEARCH:
          serviceImpl.search((fintekkers.requests.security.QuerySecurityRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto>) responseObserver);
          break;
        case METHODID_LIST_IDS:
          serviceImpl.listIds((fintekkers.requests.security.QuerySecurityRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.QuerySecurityResponseProto>) responseObserver);
          break;
        case METHODID_DELETE:
          serviceImpl.delete((fintekkers.requests.util.DeleteRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.util.DeleteResponseProto>) responseObserver);
          break;
        case METHODID_VALIDATE_CREATE_OR_UPDATE:
          serviceImpl.validateCreateOrUpdate((fintekkers.requests.security.CreateSecurityRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.util.errors.Summary.SummaryProto>) responseObserver);
          break;
        case METHODID_VALIDATE_QUERY_REQUEST:
          serviceImpl.validateQueryRequest((fintekkers.requests.security.QuerySecurityRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.util.errors.Summary.SummaryProto>) responseObserver);
          break;
        case METHODID_GET_FIELDS:
          serviceImpl.getFields((com.google.protobuf.Empty) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.GetFieldsResponseProto>) responseObserver);
          break;
        case METHODID_GET_FIELD_VALUES:
          serviceImpl.getFieldValues((fintekkers.requests.security.GetFieldValuesRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.GetFieldValuesResponseProto>) responseObserver);
          break;
        case METHODID_CREATE_OR_UPDATE_CORPORATE_ACTIONS:
          serviceImpl.createOrUpdateCorporateActions((fintekkers.requests.security.CreateCorporateActionsRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.CreateCorporateActionsResponseProto>) responseObserver);
          break;
        case METHODID_SEARCH_CORPORATE_ACTIONS:
          serviceImpl.searchCorporateActions((fintekkers.requests.security.QueryCorporateActionsRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.QueryCorporateActionsResponseProto>) responseObserver);
          break;
        case METHODID_GET_PRICE_SERIES:
          serviceImpl.getPriceSeries((fintekkers.requests.price.PriceSeriesRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.price.PriceSeriesResponseProto>) responseObserver);
          break;
        case METHODID_GET_VALUATION:
          serviceImpl.getValuation((fintekkers.requests.security.SecurityValuationRequestProto) request,
              (io.grpc.stub.StreamObserver<fintekkers.requests.security.SecurityValuationResponseProto>) responseObserver);
          break;
        default:
          throw new AssertionError();
      }
    }

    @java.lang.Override
    @java.lang.SuppressWarnings("unchecked")
    public io.grpc.stub.StreamObserver<Req> invoke(
        io.grpc.stub.StreamObserver<Resp> responseObserver) {
      switch (methodId) {
        default:
          throw new AssertionError();
      }
    }
  }

  public static final io.grpc.ServerServiceDefinition bindService(AsyncService service) {
    return io.grpc.ServerServiceDefinition.builder(getServiceDescriptor())
        .addMethod(
          getCreateOrUpdateMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.CreateSecurityRequestProto,
              fintekkers.requests.security.CreateSecurityResponseProto>(
                service, METHODID_CREATE_OR_UPDATE)))
        .addMethod(
          getGetByIdsMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.QuerySecurityRequestProto,
              fintekkers.requests.security.QuerySecurityResponseProto>(
                service, METHODID_GET_BY_IDS)))
        .addMethod(
          getSearchMethod(),
          io.grpc.stub.ServerCalls.asyncServerStreamingCall(
            new MethodHandlers<
              fintekkers.requests.security.QuerySecurityRequestProto,
              fintekkers.requests.security.QuerySecurityResponseProto>(
                service, METHODID_SEARCH)))
        .addMethod(
          getListIdsMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.QuerySecurityRequestProto,
              fintekkers.requests.security.QuerySecurityResponseProto>(
                service, METHODID_LIST_IDS)))
        .addMethod(
          getDeleteMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.util.DeleteRequestProto,
              fintekkers.requests.util.DeleteResponseProto>(
                service, METHODID_DELETE)))
        .addMethod(
          getValidateCreateOrUpdateMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.CreateSecurityRequestProto,
              fintekkers.requests.util.errors.Summary.SummaryProto>(
                service, METHODID_VALIDATE_CREATE_OR_UPDATE)))
        .addMethod(
          getValidateQueryRequestMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.QuerySecurityRequestProto,
              fintekkers.requests.util.errors.Summary.SummaryProto>(
                service, METHODID_VALIDATE_QUERY_REQUEST)))
        .addMethod(
          getGetFieldsMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              com.google.protobuf.Empty,
              fintekkers.requests.security.GetFieldsResponseProto>(
                service, METHODID_GET_FIELDS)))
        .addMethod(
          getGetFieldValuesMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.GetFieldValuesRequestProto,
              fintekkers.requests.security.GetFieldValuesResponseProto>(
                service, METHODID_GET_FIELD_VALUES)))
        .addMethod(
          getCreateOrUpdateCorporateActionsMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.CreateCorporateActionsRequestProto,
              fintekkers.requests.security.CreateCorporateActionsResponseProto>(
                service, METHODID_CREATE_OR_UPDATE_CORPORATE_ACTIONS)))
        .addMethod(
          getSearchCorporateActionsMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.QueryCorporateActionsRequestProto,
              fintekkers.requests.security.QueryCorporateActionsResponseProto>(
                service, METHODID_SEARCH_CORPORATE_ACTIONS)))
        .addMethod(
          getGetPriceSeriesMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.price.PriceSeriesRequestProto,
              fintekkers.requests.price.PriceSeriesResponseProto>(
                service, METHODID_GET_PRICE_SERIES)))
        .addMethod(
          getGetValuationMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              fintekkers.requests.security.SecurityValuationRequestProto,
              fintekkers.requests.security.SecurityValuationResponseProto>(
                service, METHODID_GET_VALUATION)))
        .build();
  }

  private static abstract class SecurityBaseDescriptorSupplier
      implements io.grpc.protobuf.ProtoFileDescriptorSupplier, io.grpc.protobuf.ProtoServiceDescriptorSupplier {
    SecurityBaseDescriptorSupplier() {}

    @java.lang.Override
    public com.google.protobuf.Descriptors.FileDescriptor getFileDescriptor() {
      return fintekkers.services.security_service.SecurityService.getDescriptor();
    }

    @java.lang.Override
    public com.google.protobuf.Descriptors.ServiceDescriptor getServiceDescriptor() {
      return getFileDescriptor().findServiceByName("Security");
    }
  }

  private static final class SecurityFileDescriptorSupplier
      extends SecurityBaseDescriptorSupplier {
    SecurityFileDescriptorSupplier() {}
  }

  private static final class SecurityMethodDescriptorSupplier
      extends SecurityBaseDescriptorSupplier
      implements io.grpc.protobuf.ProtoMethodDescriptorSupplier {
    private final java.lang.String methodName;

    SecurityMethodDescriptorSupplier(java.lang.String methodName) {
      this.methodName = methodName;
    }

    @java.lang.Override
    public com.google.protobuf.Descriptors.MethodDescriptor getMethodDescriptor() {
      return getServiceDescriptor().findMethodByName(methodName);
    }
  }

  private static volatile io.grpc.ServiceDescriptor serviceDescriptor;

  public static io.grpc.ServiceDescriptor getServiceDescriptor() {
    io.grpc.ServiceDescriptor result = serviceDescriptor;
    if (result == null) {
      synchronized (SecurityGrpc.class) {
        result = serviceDescriptor;
        if (result == null) {
          serviceDescriptor = result = io.grpc.ServiceDescriptor.newBuilder(SERVICE_NAME)
              .setSchemaDescriptor(new SecurityFileDescriptorSupplier())
              .addMethod(getCreateOrUpdateMethod())
              .addMethod(getGetByIdsMethod())
              .addMethod(getSearchMethod())
              .addMethod(getListIdsMethod())
              .addMethod(getDeleteMethod())
              .addMethod(getValidateCreateOrUpdateMethod())
              .addMethod(getValidateQueryRequestMethod())
              .addMethod(getGetFieldsMethod())
              .addMethod(getGetFieldValuesMethod())
              .addMethod(getCreateOrUpdateCorporateActionsMethod())
              .addMethod(getSearchCorporateActionsMethod())
              .addMethod(getGetPriceSeriesMethod())
              .addMethod(getGetValuationMethod())
              .build();
        }
      }
    }
    return result;
  }
}
