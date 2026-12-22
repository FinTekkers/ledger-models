import grpc
import os
from enum import Enum
from typing import Optional

from fintekkers.wrappers.services.util.api_key import ApiKeyInterceptor
from fintekkers.wrappers.services.util.service_address import Endpoint, Service, resolve

# Load environment variables from .env file
from dotenv import load_dotenv

load_dotenv()

# LM-637: the API key every wrapper sends as x-api-key when set.
API_KEY_ENV_VAR = "FINTEKKERS_API_KEY"


class ServiceType(Enum):
    # Values are the standard ports, as in Java ServiceAddress. The four
    # ledger names share "8082", so Python makes them aliases of one member.
    BROKER = "8085"
    SECURITY_SERVICE = "8082"
    LEDGER_SERVICE = "8082"
    TRANSACTION_SERVICE = "8082"
    PORTFOLIO_SERVICE = "8082"
    VALUATION_SERVICE = "8080"
    PRICE_SERVICE = "8083"


# ServiceType value -> the lookup's Service. All 8082 names are one member.
_SERVICES = {
    ServiceType.BROKER: Service.BROKER,
    ServiceType.SECURITY_SERVICE: Service.SECURITY,
    ServiceType.VALUATION_SERVICE: Service.VALUATION,
    ServiceType.PRICE_SERVICE: Service.PRICE,
}


def _to_service(service_type: ServiceType) -> Service:
    return _SERVICES[service_type]


class EnvConfig:
    @staticmethod
    def get_env_var(key, default=None):
        value = os.environ.get(key)
        if value is None:
            if default is None:
                raise ValueError(f"Environment variable {key} is not set.")
            return default
        return value

    @staticmethod
    def api_key() -> Optional[str]:
        """The API key from ``$FINTEKKERS_API_KEY``; None when it is unset or
        empty (LM-637). Every channel from ``channel_for`` sends it as
        ``x-api-key``."""
        return os.environ.get(API_KEY_ENV_VAR) or None

    @staticmethod
    def endpoint(service_type: ServiceType = None) -> Endpoint:
        """Where ``service_type`` lives: BROKER_HOST, then
        <SERVICE>_SERVICE_HOST/_PORT, then API_URL, then localhost (see
        service_address). No service type means the broker."""
        if service_type is None:
            service_type = ServiceType.BROKER
        return resolve(_to_service(service_type))

    @staticmethod
    def api_url(service_type: ServiceType = None) -> str:
        """``host:port`` of ``service_type``; the broker when omitted."""
        return EnvConfig.endpoint(service_type).target

    @staticmethod
    def get_channel(service_type: ServiceType = ServiceType.BROKER) -> grpc.Channel:
        return EnvConfig.channel_for(EnvConfig.endpoint(service_type))

    @staticmethod
    def channel_for(endpoint: Endpoint) -> grpc.Channel:
        """A channel to ``endpoint``: plaintext or TLS as it says. When an API
        key is set, every call on it sends ``x-api-key`` (LM-637); with no
        key it is the plain channel."""
        if endpoint.plaintext:
            channel = grpc.insecure_channel(endpoint.target)
        else:
            channel = grpc.secure_channel(endpoint.target, grpc.ssl_channel_credentials())

        key = EnvConfig.api_key()
        if key is None:
            return channel
        return grpc.intercept_channel(channel, ApiKeyInterceptor(key))
