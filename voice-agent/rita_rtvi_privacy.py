"""What the browser hears on the voice worker's RTVI channel.

RTVI metrics messages name the processor (the service class) and the model behind every number,
so the browser gets none of them. The server still logs every metric (MetricsLogObserver).
"""

from __future__ import annotations

import inspect
from typing import Any

from loguru import logger


def browser_safe_rtvi_options(task_class: Any = None) -> dict[str, Any]:
    """PipelineTask options that keep metrics off the browser's RTVI channel.

    With a Pipecat that has no such option the task is built exactly as before (a warning says
    so): hiding a name is never worth a call that cannot start.
    """

    try:
        if task_class is None:
            from pipecat.pipeline.task import PipelineTask as task_class
        accepts = "rtvi_observer_params" in inspect.signature(task_class).parameters
        from pipecat.processors.frameworks.rtvi import RTVIObserverParams

        params = RTVIObserverParams(metrics_enabled=False)
    except (ImportError, TypeError, ValueError) as error:
        logger.warning(f"RTVI metrics still go to the browser: {type(error).__name__}")
        return {}
    if not accepts:
        logger.warning("RTVI metrics still go to the browser: no rtvi_observer_params")
        return {}
    return {"rtvi_observer_params": params}
