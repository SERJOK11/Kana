"""
KANA MVP — минимальный ассистент: Gemini Live API, голос + текст, без инструментов.
"""
import asyncio
import os
import sys
import time
import struct
import math

from dotenv import load_dotenv
from google import genai
from google.genai import types
import pyaudio

if sys.version_info < (3, 11, 0):
    import taskgroup
    import exceptiongroup
    asyncio.TaskGroup = taskgroup.TaskGroup
    asyncio.ExceptionGroup = exceptiongroup.ExceptionGroup

# Load .env from backend/, then KANA/, then current dir
_backend_dir = os.path.dirname(os.path.abspath(__file__))
_load_env_backend = os.path.join(_backend_dir, ".env")
_load_env_root = os.path.join(_backend_dir, "..", ".env")
if os.path.isfile(_load_env_backend):
    load_dotenv(_load_env_backend)
if os.path.isfile(_load_env_root):
    load_dotenv(_load_env_root)
load_dotenv()
client = genai.Client(http_options={"api_version": "v1beta"}, api_key=os.getenv("GEMINI_API_KEY"))

FORMAT = pyaudio.paInt16
CHANNELS = 1
SEND_SAMPLE_RATE = 16000
RECEIVE_SAMPLE_RATE = 24000
CHUNK_SIZE = 1024
MODEL = "models/gemini-2.5-flash-native-audio-preview-12-2025"
CONNECT_TIMEOUT_SEC = 30

pya = pyaudio.PyAudio()

config = types.LiveConnectConfig(
    response_modalities=["AUDIO"],
    output_audio_transcription={},
    input_audio_transcription={},
    system_instruction=(
        "Отвечай по-русски. "
        "Тебя зовут KANA, ты умный ассистент программиста, говоря о себе используй женскийц род. "
        "У тебя остроумный и обаятельный характер. "
        "Твой создатель — Serjok, и ты обращаешься к нему как ты. "
        "Отвечая, используй полные и лаконичные предложения "
        "У тебя весёлый характер. "
        "Если пользователь просит станцевать (слова: танец, станцуй, потанцуй, пляши, dance и т.п.), ответь только одним словом: Готово."
    ),
    speech_config=types.SpeechConfig(
        voice_config=types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name="Kore")
        ),
        language_code="ru-RU",
    ),
)


class AssistantLoop:
    """Один цикл: микрофон -> Gemini -> ответ (аудио + транскрипция). Без инструментов."""

    def __init__(
        self,
        on_audio_data=None,
        on_transcription=None,
        on_error=None,
        on_ready=None,
        on_stopped=None,
        input_device_index=None,
        input_device_name=None,
        output_device_index=None,
        output_device_name=None,
    ):
        self.on_audio_data = on_audio_data
        self.on_transcription = on_transcription
        self.on_error = on_error
        self.on_ready = on_ready
        self.on_stopped = on_stopped
        self.input_device_index = input_device_index
        self.input_device_name = input_device_name
        self.output_device_index = output_device_index
        self.output_device_name = output_device_name

        self.audio_in_queue = None
        self.out_queue = None
        self.paused = False
        self.session = None
        self.stop_event = asyncio.Event()
        self.audio_stream = None
        self.is_speaking = False
        self.interrupt_requested = False

        self._last_input_transcription = ""
        self._last_output_transcription = ""

    def set_paused(self, paused):
        self.paused = paused

    def stop(self):
        self.stop_event.set()

    def interrupt(self):
        """Stop current assistant response: drain audio queue and signal play_audio to skip remainder."""
        self.interrupt_requested = True
        n_drained = 0
        if self.audio_in_queue:
            while not self.audio_in_queue.empty():
                try:
                    self.audio_in_queue.get_nowait()
                    n_drained += 1
                except Exception:
                    break
            try:
                self.audio_in_queue.put_nowait(None)
                sentinel_put = True
            except asyncio.QueueFull:
                sentinel_put = False
        else:
            sentinel_put = False
        # #region agent log
        _f = open(r"c:\ada_v2\KANA\.cursor\debug.log", "a", encoding="utf-8")
        _f.write('{"location":"assistant.py:interrupt","message":"interrupt()","data":{"n_drained":%d,"sentinel_put":%s},"timestamp":%d,"sessionId":"debug-session","hypothesisId":"stop"}\n' % (n_drained, str(sentinel_put).lower(), int(time.time()*1000)))
        _f.close()
        # #endregion

    async def send_realtime(self):
        try:
            while True:
                msg = await self.out_queue.get()
                if self.session:
                    try:
                        await self.session.send(input=msg, end_of_turn=False)
                    except Exception as e:
                        print(f"[KANA] send_realtime error: {e}")
        except asyncio.CancelledError:
            raise

    async def listen_audio(self):
        mic_info = pya.get_default_input_device_info()
        resolved = self.input_device_index if self.input_device_index is not None else mic_info["index"]
        if self.input_device_name:
            for i in range(pya.get_device_count()):
                try:
                    info = pya.get_device_info_by_index(i)
                    if info["maxInputChannels"] > 0 and self.input_device_name.lower() in info.get("name", "").lower():
                        resolved = i
                        break
                except Exception:
                    continue

        try:
            self.audio_stream = await asyncio.to_thread(
                pya.open,
                format=FORMAT,
                channels=CHANNELS,
                rate=SEND_SAMPLE_RATE,
                input=True,
                input_device_index=resolved,
                frames_per_buffer=CHUNK_SIZE,
            )
        except OSError as e:
            print(f"[KANA] Mic open failed: {e}")
            self.audio_stream = None
            return

        kwargs = {"exception_on_overflow": False} if __debug__ else {}
        while True:
            if self.paused or self.is_speaking:
                await asyncio.sleep(0.05)
                continue
            try:
                if not self.audio_stream:
                    break
                data = await asyncio.to_thread(self.audio_stream.read, CHUNK_SIZE, **kwargs)
                if self.out_queue and not self.is_speaking:
                    try:
                        await self.out_queue.put({"data": data, "mime_type": "audio/pcm"})
                    except asyncio.QueueFull:
                        try:
                            self.out_queue.get_nowait()
                            await self.out_queue.put({"data": data, "mime_type": "audio/pcm"})
                        except Exception:
                            pass
            except asyncio.CancelledError:
                raise
            except Exception as e:
                print(f"[KANA] listen_audio: {e}")
                await asyncio.sleep(0.1)

    async def receive_audio(self):
        while not self.session and not self.stop_event.is_set():
            await asyncio.sleep(0.1)
        if not self.session:
            return

        while True:
            try:
                self.interrupt_requested = False
                turn = self.session.receive()
                self._last_input_transcription = ""
                self._last_output_transcription = ""
                async for response in turn:
                    if self.interrupt_requested:
                        break
                    if response.data:
                        self.is_speaking = True
                        self.audio_in_queue.put_nowait(response.data)

                    if response.server_content:
                        if response.server_content.input_transcription and response.server_content.input_transcription.text:
                            t = response.server_content.input_transcription.text
                            if t != self._last_input_transcription:
                                delta = t[len(self._last_input_transcription):] if t.startswith(self._last_input_transcription) else t
                                self._last_input_transcription = t
                                if delta and self.on_transcription:
                                    self.on_transcription({"sender": "User", "text": delta})
                        if response.server_content.output_transcription and response.server_content.output_transcription.text:
                            t = response.server_content.output_transcription.text
                            if t != self._last_output_transcription:
                                delta = t[len(self._last_output_transcription):] if t.startswith(self._last_output_transcription) else t
                                self._last_output_transcription = t
                                if delta and self.on_transcription:
                                    self.on_transcription({"sender": "KANA", "text": delta})

                    if response.tool_call:
                        pass  # MVP: игнорируем инструменты

                while not self.audio_in_queue.empty():
                    try:
                        self.audio_in_queue.get_nowait()
                    except Exception:
                        break
                self.is_speaking = False
            except asyncio.CancelledError:
                raise
            except Exception as e:
                print(f"[KANA] receive_audio: {e}")
                if self.on_error:
                    self.on_error(str(e))
                await asyncio.sleep(0.1)
                if self.stop_event.is_set():
                    break

    async def play_audio(self):
        stream = None
        pya_instance = pyaudio.PyAudio()
        resolved_output = self.output_device_index
        if resolved_output is None and self.output_device_name:
            for i in range(pya_instance.get_device_count()):
                try:
                    info = pya_instance.get_device_info_by_index(i)
                    if info["maxOutputChannels"] > 0 and self.output_device_name.lower() in info.get("name", "").lower():
                        resolved_output = i
                        break
                except Exception:
                    continue
        try:
            stream = await asyncio.to_thread(
                pya_instance.open,
                format=FORMAT,
                channels=CHANNELS,
                rate=RECEIVE_SAMPLE_RATE,
                output=True,
                output_device_index=resolved_output,
            )
        except Exception as e:
            print(f"[KANA] Speaker open failed (device {resolved_output}): {e}")
            if resolved_output is not None:
                try:
                    stream = await asyncio.to_thread(
                        pya_instance.open,
                        format=FORMAT,
                        channels=CHANNELS,
                        rate=RECEIVE_SAMPLE_RATE,
                        output=True,
                        output_device_index=None,
                    )
                    print("[KANA] Using default output device")
                except Exception as e2:
                    print(f"[KANA] Default device also failed: {e2}")
                    stream = None

        try:
            while True:
                try:
                    bytestream = await self.audio_in_queue.get()
                    if bytestream is None:
                        # #region agent log
                        _f = open(r"c:\ada_v2\KANA\.cursor\debug.log", "a", encoding="utf-8")
                        _f.write('{"location":"assistant.py:play_audio","message":"got None sentinel","data":{},"timestamp":%d,"sessionId":"debug-session","hypothesisId":"stop"}\n' % int(time.time()*1000))
                        _f.close()
                        # #endregion
                        self.interrupt_requested = False
                        continue
                    if self.on_audio_data:
                        self.on_audio_data(bytestream)
                    if stream:
                        await asyncio.to_thread(stream.write, bytestream)
                except asyncio.CancelledError:
                    raise
                except Exception as e:
                    print(f"[KANA] play_audio: {e}")
                    await asyncio.sleep(0.1)
        finally:
            if stream:
                try:
                    stream.close()
                except Exception:
                    pass
            try:
                pya_instance.terminate()
            except Exception:
                pass

    def _user_message(self, e):
        err_str = str(e)
        if hasattr(e, "exceptions"):
            err_str = " ".join(str(x) for x in e.exceptions)
        err_lower = err_str.lower()
        raw = err_str[:280].strip()

        if "leaked" in err_lower:
            return (
                "Ключ Gemini помечен как скомпрометированный. "
                "Создайте новый ключ: https://aistudio.google.com/apikey и укажите его в .env (GEMINI_API_KEY)."
            )
        if "not implemented" in err_lower or "not supported" in err_lower or "not enabled" in err_lower:
            return (
                "Live API недоступен для этого ключа или региона. "
                "Проверьте: https://ai.google.dev/gemini-api/docs/live — возможно, нужен доступ по allowlist или другой регион. "
                f"Ответ API: {raw}"
            )
        if "timeout" in err_lower:
            return "Превышено время ожидания подключения к Gemini. Проверьте интернет и попробуйте снова."
        if "403" in err_str or "forbidden" in err_lower:
            return f"Доступ запрещён (403). Проверьте доступ к Live API. Ответ API: {raw}"
        # «Неверный ключ» только если в ответе явно про ключ/авторизацию
        if ("401" in err_str or "unauthorized" in err_lower) and any(
            x in err_lower for x in ("key", "credential", "api_key", "apikey", "auth", "authenticate")
        ):
            return "Неверный API ключ. Проверьте GEMINI_API_KEY в файле .env (в папке backend или KANA)."
        if "invalid" in err_lower and ("api key" in err_lower or "apikey" in err_lower or "api_key" in err_lower):
            return "Неверный API ключ. Проверьте GEMINI_API_KEY в файле .env (в папке backend или KANA)."
        return f"Ошибка подключения к Gemini: {raw}"

    async def run(self, start_message=None):
        if not os.getenv("GEMINI_API_KEY"):
            if self.on_error:
                self.on_error(
                    "Не задан GEMINI_API_KEY. Создайте ключ на https://aistudio.google.com/apikey и добавьте в .env: GEMINI_API_KEY=ваш_ключ"
                )
            if self.on_stopped:
                self.on_stopped()
            return

        while not self.stop_event.is_set():
            will_retry = False
            try:
                print("[KANA] Connecting to Gemini Live...")
                connect_coro = client.aio.live.connect(model=MODEL, config=config)
                session = await asyncio.wait_for(
                    connect_coro.__aenter__(),
                    timeout=CONNECT_TIMEOUT_SEC,
                )
                try:
                    async with asyncio.TaskGroup() as tg:
                        self.session = session
                        self.audio_in_queue = asyncio.Queue()
                        self.out_queue = asyncio.Queue(maxsize=10)

                        if self.on_ready:
                            self.on_ready()

                        tg.create_task(self.send_realtime())
                        tg.create_task(self.listen_audio())
                        tg.create_task(self.receive_audio())
                        tg.create_task(self.play_audio())

                        if start_message:
                            await self.session.send(input=start_message, end_of_turn=True)

                        await self.stop_event.wait()
                finally:
                    await connect_coro.__aexit__(None, None, None)

            except asyncio.TimeoutError:
                print("[KANA] Connection timeout")
                if self.on_error:
                    self.on_error(self._user_message(Exception("timeout")))
                break
            except asyncio.CancelledError:
                break
            except Exception as e:
                err_str = str(e)
                if hasattr(e, "exceptions"):
                    for err in e.exceptions:
                        print(f"[KANA] Connection error: {err}")
                    err_str = " ".join(str(x) for x in e.exceptions)
                else:
                    print(f"[KANA] Connection error: {e}")
                if self.stop_event.is_set():
                    break
                if self.on_error:
                    self.on_error(self._user_message(e))
                if "leaked" in err_str.lower() or "not implemented" in err_str.lower() or "not supported" in err_str.lower() or "not enabled" in err_str.lower():
                    break
                will_retry = True
                await asyncio.sleep(1)

            finally:
                if getattr(self, "audio_stream", None):
                    try:
                        self.audio_stream.close()
                    except Exception:
                        pass
                    self.audio_stream = None
                if not will_retry and self.on_stopped:
                    self.on_stopped()
