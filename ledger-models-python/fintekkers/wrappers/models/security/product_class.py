"""The product class of a security (LM-634): the Java model class name for its
product type, e.g. BondSecurity or EquitySecurity. Read from the packaged
catalog/fields.json PRODUCT_CLASS entry's product_class_by_product_type alone;
there is no mapping in code. Same map in Java / Rust / Python / JS-TS. See
docs/adr/product_class_mapping.md.

A product type with no row (PRODUCT_TYPE_UNKNOWN, an out-of-range number) raises
UnmappedProductClassError. There is no default label.
"""
import json
from functools import lru_cache
from importlib import resources
from types import MappingProxyType
from typing import Any, Mapping

from fintekkers.models.security.product_type_pb2 import ProductTypeProto
from fintekkers.wrappers.models.errors import InvalidRegistryError, UnmappedProductClassError


def product_class_for(product_type: int) -> str:
    """The product class for the ProductTypeProto value `product_type`. Raises
    UnmappedProductClassError naming the type when it has no row."""
    descriptor = ProductTypeProto.DESCRIPTOR.values_by_number.get(product_type)
    name = descriptor.name if descriptor is not None else str(product_type)
    product_class = product_class_map().get(name)
    if product_class is None:
        raise UnmappedProductClassError(name)
    return product_class


@lru_cache(maxsize=1)
def product_class_map() -> Mapping[str, str]:
    """ProductTypeProto name to product class, from the packaged catalog. Read
    from the package only, with no repo-path fallback."""
    with resources.files("fintekkers.catalog").joinpath("fields.json").open("r", encoding="utf-8") as f:
        return parse_product_class_map(json.load(f))


def parse_product_class_map(catalog: Any) -> Mapping[str, str]:
    """Builds the map from a parsed fields.json."""
    fields = catalog.get("fields") if isinstance(catalog, dict) else None
    entry = next((f for f in fields or [] if isinstance(f, dict) and f.get("name") == "PRODUCT_CLASS"), None)
    if entry is None:
        raise InvalidRegistryError("catalog/fields.json has no PRODUCT_CLASS entry")
    rows = entry.get("product_class_by_product_type")
    if not isinstance(rows, dict):
        raise InvalidRegistryError(
            "catalog/fields.json: PRODUCT_CLASS product_class_by_product_type must be an object")
    for product_type, product_class in rows.items():
        if not isinstance(product_class, str) or not product_class:
            raise InvalidRegistryError(
                f"catalog/fields.json: product class for {product_type} must be a non-empty string")
    return MappingProxyType(dict(rows))
