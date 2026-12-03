"""Password verifiers for email-verified accounts. Clear text exists only for the current request."""

import hashlib
import hmac
import re
import secrets

from anyio import CapacityLimiter, to_thread
from pydantic import SecretStr

# The scrypt profile uses 32 MiB per verification. Limit concurrent KDF memory to 64 MiB per worker.
_SCHEME = "scrypt-32768-8-3"
_FORMAT = re.compile(r"scrypt-32768-8-3\$[0-9a-f]{32}\$[0-9a-f]{64}")
_WORKERS = CapacityLimiter(2)
_DUMMY = f"{_SCHEME}${'00' * 16}${'00' * 32}"


def _derive(password: SecretStr, salt: str) -> str:
    key = hashlib.scrypt(
        password.get_secret_value().encode("utf-8"),
        salt=bytes.fromhex(salt),
        n=32768,
        r=8,
        p=3,
        dklen=32,
        maxmem=64 * 1024 * 1024,
    )
    return f"{_SCHEME}${salt}${key.hex()}"


async def hash_password(password: SecretStr) -> str:
    """Store the algorithm, random salt and derived key."""
    return await to_thread.run_sync(_derive, password, secrets.token_hex(16), limiter=_WORKERS)


async def password_matches(password: SecretStr, stored: str | None) -> bool:
    """Perform the same KDF for accounts without a usable verifier."""
    candidate = stored if stored and _FORMAT.fullmatch(stored) else _DUMMY
    _, salt, _ = candidate.split("$")
    derived = await to_thread.run_sync(_derive, password, salt, limiter=_WORKERS)
    return hmac.compare_digest(candidate, derived) and candidate != _DUMMY
