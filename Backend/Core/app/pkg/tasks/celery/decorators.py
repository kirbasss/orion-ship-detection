import asyncio
from functools import cache, wraps
from typing import Any, Callable

from app.internal.repository.postgresql import Repositories
from celery.signals import worker_process_init, worker_process_shutdown

__all__ = ["async_to_sync"]


@worker_process_init.connect
def init_celery_worker(**kwargs):
    """Wire packages during worker initialization to inject dependencies."""
    from app.configuration import __containers__
    from app.pkg.models.core import Container

    __containers__.containers.append(Container(container=Repositories))
    __containers__.wire_packages()


@cache
def _worker_runner():
    # aiopg keeps a process-local connection pool tied to the first event loop.
    return asyncio.Runner()


@worker_process_shutdown.connect
def close_runner(**kwargs):
    if _worker_runner.cache_info().currsize:
        _worker_runner().close()
        _worker_runner.cache_clear()


def async_to_sync(task: Any) -> Callable[[Any], Any]:
    @wraps(task)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        return _worker_runner().run(
            task(*args, **kwargs),
        )

    return wrapper
