"""Cartesia Sonic streaming TTS adapter for Uzywa's live voice pipeline.

The service deliberately uses Cartesia's WebSocket implementation supplied by
Pipecat.  A single socket stays open for the lesson; Pipecat maps an LLM turn
to a Cartesia context and sends a cancel message when the learner interrupts.
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import re
import time
from collections.abc import AsyncGenerator
from typing import ClassVar
from urllib.parse import urlencode
from loguru import logger
from websockets.asyncio.client import connect as websocket_connect
from websockets.protocol import State

from pipecat.frames.frames import Frame, TTSAudioRawFrame, TTSStoppedFrame, TTSTextFrame
from pipecat.processors.frame_processor import FrameDirection, FrameProcessorSetup
from pipecat.services.cartesia.tts import CartesiaTTSService, CartesiaTTSSettings
from pipecat.services.tts_service import TextAggregationMode

from rita_course_language_base import CourseLanguage
from rita_latency import RitaLatencyRecorder
from rita_leading_silence import LeadingSilenceTrimmer
from rita_connection_retry import open_with_retry


_ARABIC_LETTER = re.compile("[\u0621-\u064a]")


class RitaCartesiaTTSService(CartesiaTTSService):
    """Low-latency, interruption-safe Cartesia TTS for the Uzywa worker."""

    SAMPLE_RATE = 24_000
    MODEL = "sonic-3.6"

    # Cartesia accepts base language tags over its current WebSocket API. The
    # conversation state chooses the tag before Groq begins each response.
    _LANGUAGE_CODES: ClassVar[dict[str, str]] = {
        code: code for code in ("ar", "de", "en", "fr", "es", "ja", "ko")
    }

    def __init__(
        self,
        *,
        api_key: str,
        voice_id: str,
        latency_recorder: RitaLatencyRecorder | None = None,
        max_buffer_delay_ms: int | None = 50,
        trim_leading_silence: bool = False,
        trim_preroll_ms: int = 40,
        trim_max_hold_ms: int = 250,
        trim_rms_floor: float = 32.0,
        trim_peak_floor: int = 128,
        course: CourseLanguage | None = None,
        **kwargs,
    ):
        super().__init__(
            api_key=api_key,
            settings=CartesiaTTSSettings(model=self.MODEL, voice=voice_id),
            # Sonic 3.6 and Uzywa's selected voice (uzyra_voice.py) are exercised against the
            # current Cartesia API contract, not Pipecat's older default.
            cartesia_version="2026-08-14",
            sample_rate=self.SAMPLE_RATE,
            encoding="pcm_s16le",
            container="raw",
            # Token streaming lets Cartesia begin speaking while Groq is still
            # generating. Cartesia's contexts preserve continuity across those
            # fragments and Pipecat flushes the context on response completion.
            text_aggregation_mode=TextAggregationMode.TOKEN,
            **kwargs,
        )
        self._latency_recorder = latency_recorder
        self._rita_language = "ar"
        #: the language being learned, when it has its own letters: an answer is then said in the
        #: language its first word is written in (`_language_of`)
        self._course = course if course is not None and course.letters is not None else None
        self._context_language: tuple[str, str] = ("", "")
        self._rita_max_buffer_delay_ms = max_buffer_delay_ms
        self._trim_leading_silence = trim_leading_silence
        self._trim_preroll_ms = trim_preroll_ms
        self._trim_max_hold_ms = trim_max_hold_ms
        self._trim_rms_floor = trim_rms_floor
        self._trim_peak_floor = trim_peak_floor
        self._trim_contexts: dict[str, LeadingSilenceTrimmer] = {}
        self._trim_decisions_logged: set[str] = set()
        self._last_socket_activity_at = time.monotonic()
        self._idle_monitor_task = None

    def set_turn_language(self, language: str) -> None:
        """Choose the synthesis language for the next Uzywa response.

        This is intentionally called only after Uzywa's deterministic session
        state commits a user turn, so one German learning word cannot turn an
        otherwise Jordanian reply into a German Cartesia context.
        """

        self._rita_language = self._LANGUAGE_CODES.get(language, "ar")

    def _language_of(self, context_id: str, text: str) -> str:
        """The language one answer is said in, chosen at its first piece and kept to its end.

        It is the language of the turn. A Japanese or Korean learner can get an Arabic answer while
        the turn still counts as Japanese ("in Arabic, please"), and Arabic read as Japanese is not
        understood: there the letters of the answer's first word decide between the two.
        """

        if self._course is None:
            return self._rita_language
        known, language = self._context_language
        if known == context_id and language:
            return language
        language = self._rita_language
        if _ARABIC_LETTER.search(text):
            language = "ar"
        elif language != "ar" and self._course.letters.search(text):
            language = self._LANGUAGE_CODES.get(self._course.code, language)
        self._context_language = (context_id, language)
        return language

    def _build_msg(self, *args, **kwargs):
        """Pin each Cartesia context to Uzywa's stable response language."""

        message = json.loads(super()._build_msg(*args, **kwargs))
        message["language"] = self._language_of(
            str(message.get("context_id") or ""), str(message.get("transcript") or "")
        )
        if self._rita_max_buffer_delay_ms is not None:
            message["max_buffer_delay_ms"] = self._rita_max_buffer_delay_ms
        return json.dumps(message)

    def _process_word_timestamps_for_language(
        self, words: list[str], starts: list[float]
    ) -> list[tuple[str, float]]:
        """Japanese comes back sign by sign (今, 日, は): the signs of one message are one piece.

        Pipecat reads the language from its own settings, which this class never changes. Korean
        words keep their spaces: only signs that came alone are put together."""

        language = self._context_language[1] if self._course else ""
        if language not in ("ja", "ko") or not words or not starts:
            return list(zip(words, starts))
        alone = all(len(word.strip()) <= 1 for word in words)
        if language == "ja" or alone:
            return [("".join(words), starts[0])]
        return list(zip(words, starts))

    async def push_frame(
        self, frame: Frame, direction: FrameDirection = FrameDirection.DOWNSTREAM
    ):
        # Spoken Japanese pieces go into the chat without a space between them.
        if self._context_language[1] == "ja" and isinstance(frame, TTSTextFrame):
            frame.includes_inter_frame_spaces = True
        await super().push_frame(frame, direction)

    async def setup(self, setup: FrameProcessorSetup):
        await super().setup(setup)
        if self._idle_monitor_task is None:
            self._idle_monitor_task = self.create_task(self._idle_socket_monitor())

    async def cleanup(self):
        if self._idle_monitor_task is not None:
            await self.cancel_task(self._idle_monitor_task)
            self._idle_monitor_task = None
        await super().cleanup()

    async def _connect_websocket(self):
        if self._websocket and self._websocket.state is State.OPEN:
            return
        started_at = time.perf_counter()
        def retry(attempt: int, error_type: str):
            if self._latency_recorder:
                self._latency_recorder.session_mark(
                    "cartesia_ws_retry", attempt=attempt, error_type=error_type
                )
        try:
            query = urlencode({"api_key": self._api_key, "cartesia_version": self._cartesia_version})
            self._websocket = await open_with_retry(
                lambda: websocket_connect(
                    f"{self._url}?{query}", open_timeout=15, close_timeout=5
                ),
                on_retry=retry,
            )
            await self._call_event_handler("on_connected")
        except Exception as error:
            socket = self._websocket
            self._websocket = None
            if socket:
                try:
                    await socket.close()
                except Exception:
                    pass
            # Never forward a provider URL, credential-bearing exception or the provider's name to
            # the client: the text reaches the browser as an RTVI error.
            kind = "timeout" if isinstance(error, TimeoutError) else type(error).__name__
            if self._latency_recorder:
                self._latency_recorder.session_mark("cartesia_ws_failed", error_type=kind)
            await self.push_error(error_msg=f"Voice connection failed ({kind}). Reconnect to retry.")
            await self._call_event_handler("on_connection_error", kind)
            return
        self._last_socket_activity_at = time.monotonic()
        if self._latency_recorder and self._websocket:
            self._latency_recorder.session_mark(
                "cartesia_ws_connected",
                connect_ms=round((time.perf_counter() - started_at) * 1000, 2),
                modal_region=os.environ.get("MODAL_REGION", "unknown"),
                modal_cloud_provider=os.environ.get("MODAL_CLOUD_PROVIDER", "unknown"),
            )

    async def _process_messages(self):
        """Process Cartesia frames with compatibility for ``flush_done``.

        Cartesia's 2026 API sends ``flush_done`` as a boundary acknowledgement
        before the final ``done`` event. Pipecat 0.0.105 predates that message
        type and reports it as a provider error, which can leave Uzywa's audio
        context unfinished. A flush acknowledgement carries no audio and must
        not stop, remove, or otherwise mutate the active context.

        Keep this parser aligned with Pipecat 0.0.105 apart from the explicit
        ``flush_done`` branch. That avoids the wider behavioural changes of a
        Pipecat upgrade while preserving its timestamp, error, and completion
        semantics.
        """

        async for message in self._get_websocket():
            msg = json.loads(message)
            if not msg or not self.audio_context_available(msg["context_id"]):
                continue
            ctx_id = msg["context_id"]
            if msg["type"] == "done":
                await self.stop_ttfb_metrics()
                await self.add_word_timestamps(
                    [("TTSStoppedFrame", 0), ("Reset", 0)], ctx_id
                )
                await self.remove_audio_context(ctx_id)
            elif msg["type"] == "flush_done":
                # Boundary acknowledgement only. The context stays active
                # until Cartesia emits its terminal `done` event.
                continue
            elif msg["type"] == "timestamps":
                processed_timestamps = self._process_word_timestamps_for_language(
                    msg["word_timestamps"]["words"],
                    msg["word_timestamps"]["start"],
                )
                await self.add_word_timestamps(processed_timestamps, ctx_id)
            elif msg["type"] == "chunk":
                frame = TTSAudioRawFrame(
                    audio=base64.b64decode(msg["data"]),
                    sample_rate=self.sample_rate,
                    num_channels=1,
                    context_id=ctx_id,
                )
                await self.append_to_audio_context(ctx_id, frame)
            elif msg["type"] == "error":
                await self.push_frame(TTSStoppedFrame(context_id=ctx_id))
                await self.stop_all_metrics()
                # The provider's own error stays in the server log; the browser gets a plain text.
                logger.bind(context_id=ctx_id).warning(f"Voice output error: {str(msg)[:300]}")
                await self.push_error(error_msg="Voice output error.")
                self.reset_active_audio_context()
            else:
                logger.warning(f"Voice output sent an unknown message: {str(msg)[:300]}")
                await self.push_error(error_msg="Voice output error.")

    async def _idle_socket_monitor(self) -> None:
        """Refresh a quiet socket before Cartesia's five-minute idle timeout."""

        while True:
            await asyncio.sleep(30)
            idle_secs = time.monotonic() - self._last_socket_activity_at
            if idle_secs < 240 or self.get_active_audio_context_id():
                continue
            await self._disconnect()
            await self._connect()
            self._last_socket_activity_at = time.monotonic()
            if self._latency_recorder:
                self._latency_recorder.session_mark(
                    "cartesia_ws_idle_refreshed", idle_secs=round(idle_secs, 2)
                )

    async def append_to_audio_context(self, context_id: str, frame: Frame):
        self._last_socket_activity_at = time.monotonic()
        if isinstance(frame, TTSAudioRawFrame) and self._latency_recorder:
            self._latency_recorder.mark(
                "cartesia_first_chunk_received",
                turn=self._latency_recorder.turn_for_context(context_id),
            )
            self._latency_recorder.cartesia_raw_audio_received(
                context_id, frame.audio, frame.sample_rate
            )
        if self._trim_leading_silence and isinstance(frame, TTSAudioRawFrame):
            trimmer = self._trim_contexts.setdefault(
                context_id,
                LeadingSilenceTrimmer(
                    sample_rate=frame.sample_rate,
                    preroll_ms=self._trim_preroll_ms,
                    max_hold_ms=self._trim_max_hold_ms,
                    low_rms_floor=self._trim_rms_floor,
                    low_peak_floor=self._trim_peak_floor,
                ),
            )
            trimmed_audio = trimmer.process(frame.audio)
            self._record_trim_decision(context_id, trimmer)
            if not trimmed_audio:
                return None
            frame = self._replacement_audio_frame(frame, trimmed_audio)
            if self._latency_recorder:
                self._latency_recorder.mark(
                    "cartesia_first_trimmed_pcm_forwarded",
                    turn=self._latency_recorder.turn_for_context(context_id),
                )
        elif self._trim_leading_silence and isinstance(frame, TTSStoppedFrame):
            trimmer = self._trim_contexts.get(context_id)
            if trimmer:
                final_audio = trimmer.finish()
                self._record_trim_decision(context_id, trimmer)
                if final_audio:
                    await super().append_to_audio_context(
                        context_id,
                        TTSAudioRawFrame(
                            audio=final_audio,
                            sample_rate=self.SAMPLE_RATE,
                            num_channels=1,
                            context_id=context_id,
                        ),
                    )
                self._trim_contexts.pop(context_id, None)
                self._trim_decisions_logged.discard(context_id)
        return await super().append_to_audio_context(context_id, frame)

    @staticmethod
    def _replacement_audio_frame(
        source: TTSAudioRawFrame, audio: bytes
    ) -> TTSAudioRawFrame:
        replacement = TTSAudioRawFrame(
            audio=audio,
            sample_rate=source.sample_rate,
            num_channels=source.num_channels,
            context_id=source.context_id,
        )
        replacement.pts = source.pts
        replacement.metadata = dict(source.metadata)
        replacement.transport_source = source.transport_source
        replacement.transport_destination = source.transport_destination
        return replacement

    def _record_trim_decision(
        self, context_id: str, trimmer: LeadingSilenceTrimmer
    ) -> None:
        decision = trimmer.decision
        if not decision or context_id in self._trim_decisions_logged:
            return
        self._trim_decisions_logged.add(context_id)
        if self._latency_recorder:
            self._latency_recorder.cartesia_trim_decision(
                context_id,
                bypassed=decision.bypassed,
                onset_ms=decision.onset_ms,
                trimmed_ms=decision.trimmed_ms,
                preroll_ms=decision.preroll_ms,
            )

    async def flush_audio(self, context_id: str | None = None):
        flush_id = context_id or self.get_active_audio_context_id()
        if self._latency_recorder and flush_id:
            self._latency_recorder.mark(
                "cartesia_context_flushed",
                turn=self._latency_recorder.turn_for_context(flush_id),
            )
        self._last_socket_activity_at = time.monotonic()
        return await super().flush_audio(context_id)

    async def on_audio_context_interrupted(self, context_id: str):
        trimmer = self._trim_contexts.pop(context_id, None)
        if trimmer:
            trimmer.cancel()
            self._trim_decisions_logged.discard(context_id)
            if self._latency_recorder:
                self._latency_recorder.mark(
                    "cartesia_trim_cancelled",
                    turn=self._latency_recorder.turn_for_context(context_id),
                )
        if self._latency_recorder and context_id:
            self._latency_recorder.mark(
                "cartesia_context_cancelled",
                turn=self._latency_recorder.turn_for_context(context_id),
            )
        self._last_socket_activity_at = time.monotonic()
        return await super().on_audio_context_interrupted(context_id)

    async def run_tts(self, text: str, context_id: str) -> AsyncGenerator[Frame | None, None]:
        self._last_socket_activity_at = time.monotonic()
        if self._latency_recorder:
            self._latency_recorder.tts_requested(context_id, text)
        async for frame in super().run_tts(text, context_id):
            yield frame
