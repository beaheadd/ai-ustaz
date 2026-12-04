"""Распознавание слов Корана моделью Whisper — только слова, без таджвида.

Модель (путь — MUGALIM_SPEECH_WHISPER_DIR, версия закреплена в deploy/setup-speech.sh): с 04.12.2026 —
deepdml/whisper-small-ar-quran-mix-norm@2d0929e (Apache-2.0; whisper-small, дообучен на чтении Корана; пишет без огласовок —
sled.скелет их всё равно снимает). Владелец 04.12.2026 (видео): «Быстро говоришь, быстро читаешь, он не может распознать».
Замер 04.12.2026 потоком по кускам 2 и 4 с (Хусари, Афаси; запись владельца): на быстром чтении владельца узнано 14 слов из 16
против 4 у прежней tarteel-ai/whisper-base-ar-quran@5c3c53f, на кари 353 против 342, ложных на чужом тексте 53 против 59;
кусок считается вдвое дольше (≈ 0,2 с против 0,1 с на 3 потоках машины разработки; сервер BATR медленнее ≈ в 3–5 раз). Код один для обеих моделей.

Владелец 03.12.2026: «в Коране подключи обычный Whisper» (слежение за чтением и чтение по памяти, как в Tarteel);
таджвид — по-прежнему quran-muaalem (core.py) в разделе «Таджвид». sled.py — сопоставление услышанного с Tanzil.

Контракт:
- РаспознавательСлов(путь, потоков, int8=True).слова(волна) -> list[str] — слова, которые услышала модель (арабица
  имляи). Это ВНУТРЕННИЙ результат: наружу (в ответ API, в журнал) не уходит — правило 8.
- Свой жадный цикл декодера с кэшем ключей (EncoderDecoderCache) вместо generate(): на CPU в 3–4 раза быстрее
  (замер 03.12.2026, 3 потока: 12 с чтения — 1,3–1,6 с; с int8 — 0,6–0,7 с); у generate() ≈ 65 мс на токен.
- int8: динамическое квантование линейных слоёв torch (веса не меняем и не сохраняем — только в памяти процесса);
  на чтецах (Хусари, Афаси: 1, 67:1–2, 112) текст тот же, что у fp32.
- Подсказка декодеру: <|startoftranscript|><|ar|><|transcribe|><|notimestamps|> (generation_config модели старый —
  language= в generate() не принимает). Без текстовой подсказки эталоном: иначе Whisper ещё охотнее «дописывает» аят.
- Проверка по эталону (владелец 04.12.2026, видео: «Плохо распознает… улучшить распознавание»): распознать(волна,
  эталоны) кроме жадного текста считает для ожидаемых слов (следующие слова отрывка от якоря, без огласовок) среднюю
  log-вероятность их токенов при подстановке эталона в декодер. Быстрое и неразборчивое чтение Whisper пишет с ошибками
  («في حسابل المتقين»), но «هدى للمتقين» при подстановке получает высокую вероятность, а чужой текст — низкую (замер:
  sled.по_эталону). Эталон — наш текст Tanzil (не выход модели), наружу не уходит.
- Предел токенов — по длительности (≈ 9 токенов на секунду + 16): на шуме модель не уходит в бесконечный повтор.
- Короткий энкодер (владелец 04.12.2026: «Тортиль это сразу распознает, а у нас что-то долго»): Whisper всегда считает
  энкодер на 30 с (3/4 времени куска), мы — только на длину куска + запас 1 с, не меньше 4 с (окно_энкодера(); те же
  слои и веса, позиции — первые N). Замер 04.12.2026 потоком по кускам 2 и 4 с (Хусари, Афаси: 1, 2:255, 67:1, 112 и
  запись владельца): в 3,7 раза быстрее, узнано слов 348 против 327 у полного, ложных на чужом тексте 59 против 56.
  усечь=False — как раньше (полные 30 с). У small окно больше 4 с не лучше (8 с: 345 против 353), а «тишина после» из
  готового прогона энкодера по пустой записи — хуже (343, ложных 67): не вводить.
- Замок: одна запись за раз на процесс (потолок нагрузки, как у core.py).
Приватность: волна только в памяти, на диск и в журнал не пишется.
"""
from __future__ import annotations

import math
import threading

import numpy as np
import torch
from torch import nn

from .audio import ЧАСТОТА

ПОДСКАЗКА = ('<|startoftranscript|>', '<|ar|>', '<|transcribe|>', '<|notimestamps|>')
ЗАПАС_ЭНКОДЕРА_С = 1.0
МИН_ЭНКОДЕРА_С = 4.0


def окно_энкодера(секунд: float) -> int:
    """Сколько кадров мел-спектра (100 в секунду, чётное — свёртка с шагом 2) подаём в энкодер; не больше 3000."""
    return min(3000, 2 * math.ceil(max(МИН_ЭНКОДЕРА_С, секунд + ЗАПАС_ЭНКОДЕРА_С) * 50))


def _энкодер(э, признаки: torch.Tensor) -> torch.Tensor:
    """WhisperEncoder.forward без проверки «ровно 3000 кадров»: те же свёртки, позиции (первые N), слои, норма."""
    х = nn.functional.gelu(э.conv1(признаки))
    х = nn.functional.gelu(э.conv2(х)).permute(0, 2, 1)
    х = х + э.embed_positions.weight[: х.shape[1]]
    for слой in э.layers:
        х = слой(х, None, layer_head_mask=None)[0]
    return э.layer_norm(х)


class РаспознавательСлов:
    def __init__(self, путь: str, потоков: int = 2, int8: bool = True, усечь: bool = True):
        from transformers import WhisperForConditionalGeneration, WhisperProcessor

        torch.set_num_threads(max(1, потоков))
        self._процессор = WhisperProcessor.from_pretrained(путь)
        модель = WhisperForConditionalGeneration.from_pretrained(путь).eval()
        if int8:
            модель = torch.ao.quantization.quantize_dynamic(модель, {torch.nn.Linear}, dtype=torch.qint8)
        self._модель = модель
        т = self._процессор.tokenizer
        self._начало = [т.convert_tokens_to_ids(x) for x in ПОДСКАЗКА]
        self._конец = т.convert_tokens_to_ids('<|endoftext|>')
        self._служебные = int(т.convert_tokens_to_ids('<|endoftext|>'))   # всё, что ≥ — служебные токены
        self._замок = threading.Lock()
        self._усечь = усечь

    @torch.inference_mode()
    def слова(self, волна: np.ndarray) -> list[str]:
        return self.распознать(волна, [])[0]

    @torch.inference_mode()
    def распознать(self, волна: np.ndarray, эталоны: list[list[str]]) -> tuple[list[str], list[list[float]]]:
        """Услышанные слова (жадно) и, для каждого эталона (слова без огласовок), средний логарифм вероятности токенов
        каждого слова при подстановке эталона в декодер (teacher forcing) — «прозвучало ли это слово». Энкодер — один
        на всё; проверка эталона — один проход декодера (дешевле жадного цикла)."""
        from transformers.cache_utils import DynamicCache, EncoderDecoderCache

        секунд = len(волна) / ЧАСТОТА
        предел = int(16 + 9 * секунд)
        т = self._процессор.tokenizer
        with self._замок:
            признаки = self._процессор(волна, sampling_rate=ЧАСТОТА, return_tensors='pt').input_features
            м = self._модель.model
            if self._усечь:
                код = _энкодер(м.encoder, признаки[:, :, : окно_энкодера(секунд)])
            else:
                код = м.encoder(признаки).last_hidden_state
            кэш = EncoderDecoderCache(DynamicCache(), DynamicCache())
            вход = torch.tensor([self._начало])
            выход: list[int] = []
            for _ in range(предел):
                о = м.decoder(input_ids=вход, encoder_hidden_states=код, past_key_values=кэш, use_cache=True)
                кэш = о.past_key_values
                логиты = self._модель.proj_out(о.last_hidden_state[:, -1])
                следующий = int(логиты.argmax(-1))
                if следующий == self._конец:
                    break
                выход.append(следующий)
                вход = torch.tensor([[следующий]])
            оценки: list[list[float]] = []
            for эталон in эталоны:
                ид = list(self._начало)
                границы: list[tuple[int, int]] = []
                for к, слово in enumerate(эталон):
                    токены = т.encode((' ' if к else '') + слово, add_special_tokens=False) or [self._конец]
                    границы.append((len(ид), len(ид) + len(токены)))
                    ид += токены
                if not границы:
                    оценки.append([])
                    continue
                о = м.decoder(input_ids=torch.tensor([ид]), encoder_hidden_states=код)
                лп = torch.log_softmax(self._модель.proj_out(о.last_hidden_state[0]).float(), -1)
                оценки.append([float(sum(лп[к - 1, ид[к]] for к in range(а, б)) / (б - а)) for а, б in границы])
        выход = [т_ for т_ in выход if т_ < self._служебные]
        текст = т.decode(выход, skip_special_tokens=True)
        return текст.split(), оценки
