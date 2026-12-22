import sys
import types

import rita_rtvi_privacy
from rita_rtvi_privacy import browser_safe_rtvi_options


class _Params:
    def __init__(self, **kwargs):
        self.kwargs = kwargs


def _with_fake_rtvi(monkeypatch):
    module = types.ModuleType("pipecat.processors.frameworks.rtvi")
    module.RTVIObserverParams = _Params
    monkeypatch.setitem(sys.modules, "pipecat.processors.frameworks.rtvi", module)


def test_metrics_stay_off_the_browser_when_the_task_takes_observer_params(monkeypatch):
    _with_fake_rtvi(monkeypatch)

    class Task:
        def __init__(self, pipeline, *, params=None, rtvi_observer_params=None):
            pass

    options = browser_safe_rtvi_options(Task)
    assert options["rtvi_observer_params"].kwargs == {"metrics_enabled": False}


def test_a_task_without_the_option_is_built_as_before(monkeypatch):
    _with_fake_rtvi(monkeypatch)

    class Task:
        def __init__(self, pipeline, *, params=None):
            pass

    assert browser_safe_rtvi_options(Task) == {}


def test_bot_builds_its_task_with_the_option():
    source = open(rita_rtvi_privacy.__file__.replace("rita_rtvi_privacy.py", "bot.py")).read()
    assert "**browser_safe_rtvi_options()" in source
    assert "from rita_rtvi_privacy import browser_safe_rtvi_options" in source
