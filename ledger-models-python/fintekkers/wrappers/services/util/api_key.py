"""LM-637: sends the API key as ``x-api-key`` metadata on every call.

``EnvConfig.channel_for`` wraps a channel with ``ApiKeyInterceptor`` when
``$FINTEKKERS_API_KEY`` is set, so every wrapper built on that channel sends
the key; with no key the channel is left as it is. Same header as the JS
``apiKeyInterceptor`` (``ledger-models-javascript/node/wrappers/services/price-service/PriceService.ts``).

The key is held only here and never printed: ``repr`` is redacted.
"""
import collections

import grpc

API_KEY_HEADER = "x-api-key"


class _CallDetails(
    collections.namedtuple(
        "_CallDetails",
        ("method", "timeout", "metadata", "credentials", "wait_for_ready", "compression"),
    ),
    grpc.ClientCallDetails,
):
    pass


class ApiKeyInterceptor(
    grpc.UnaryUnaryClientInterceptor,
    grpc.UnaryStreamClientInterceptor,
    grpc.StreamUnaryClientInterceptor,
    grpc.StreamStreamClientInterceptor,
):
    """Adds ``x-api-key: <key>`` to each call's metadata, after any metadata
    the caller set."""

    def __init__(self, api_key: str):
        self.__key = api_key

    def __repr__(self) -> str:
        return "ApiKeyInterceptor(<redacted>)"

    __str__ = __repr__

    def _with_key(self, details: grpc.ClientCallDetails) -> grpc.ClientCallDetails:
        metadata = list(details.metadata or [])
        metadata.append((API_KEY_HEADER, self.__key))
        return _CallDetails(
            details.method,
            details.timeout,
            metadata,
            details.credentials,
            getattr(details, "wait_for_ready", None),
            getattr(details, "compression", None),
        )

    def intercept_unary_unary(self, continuation, client_call_details, request):
        return continuation(self._with_key(client_call_details), request)

    def intercept_unary_stream(self, continuation, client_call_details, request):
        return continuation(self._with_key(client_call_details), request)

    def intercept_stream_unary(self, continuation, client_call_details, request_iterator):
        return continuation(self._with_key(client_call_details), request_iterator)

    def intercept_stream_stream(self, continuation, client_call_details, request_iterator):
        return continuation(self._with_key(client_call_details), request_iterator)
