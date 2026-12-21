from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        self.status = status
        self.code = code
        self.message = message


def conflict(message: str) -> ApiError:
    return ApiError(409, "invalid_transition", message)


def not_found() -> ApiError:
    return ApiError(404, "not_found", "Resource not found.")


def api_error(request: Request, error: ApiError) -> JSONResponse:
    return JSONResponse({"code": error.code, "message": error.message}, status_code=error.status)


def validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
    # Validation errors may contain a password or other raw input.
    return api_error(request, ApiError(422, "invalid_input", "Check the request fields."))
