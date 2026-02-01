"""Schema base classes and error types."""

from segrada_commons.schema.base import BaseSchema
from segrada_commons.schema.errors import ErrorCode, ErrorPayload, ServiceError

__all__ = [
    "BaseSchema",
    "ErrorCode",
    "ErrorPayload",
    "ServiceError",
]
