"""Тесты слежения за чтением по словам (POST /v1/sled, aiustaz_speech/sled.py) — Whisper без таджвида.

Владелец 03.12.2026: «в Коране подключи обычный Whisper» (как в Tarteel). Здесь — чистое сопоставление и API с
подставным «слухом» (возвращает заданные слова). Настоящий Whisper — если задан MUGALIM_SPEECH_WHISPER_DIR.
Запуск: python -I -m pytest speech/tests -q
"""
import io
import json
import os
import sys

import numpy as np
import pytest
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from aiustaz_speech import sled  # noqa: E402

ФАТИХА = 'بسم الله الرحمن الرحيم الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين'.split()


def wav(сек=2.0, громкость=0.1, тихий_хвост=False):
    t = np.arange(int(сек * 16000)) / 16000
    в = (громкость * np.sin(2 * np.pi * 220 * t)).astype(np.float32)
    if тихий_хвост:
        в[-int(0.5 * 16000):] *= 0.01
    буфер = io.BytesIO()
    sf.write(буфер, в, 16000, format='WAV', subtype='PCM_16')
    return буфер.getvalue()


def test_скелет():
    assert sled.скелет('ٱلرَّحْمَـٰنِ') == sled.скелет('الرحمن')
    assert sled.скелет('ٱلْعَـٰلَمِينَ') == sled.скелет('العالمين')
    assert sled.сходство(sled.скелет('الصَّلَوٰةَ'), sled.скелет('الصلاة')) >= 0.6   # рисм «الصلوة»
    assert sled.сходство('', '') == 1.0 and sled.сходство('بسم', '') == 0.0


def test_окно_и_номера_слов():
    окно, якорь = sled.окно(1, 1, 1)
    assert якорь == 0 and окно[0].аят == 1 and окно[0].слово == 1
    # 67:1 — басмала перед сурой (аят 0), якорь на ней
    окно, якорь = sled.окно(67, 1, 1)
    assert якорь == 0 and окно[0].аят == 0 and окно[4].аят == 1
    # «يا أيها» (2:21) — два слова имляи, одно uthmani-слово
    слова = sled.слова_аята(2, 21)
    assert слова[0].слово == слова[1].слово == 1 and слова[2].слово == 2
    # слово больше, чем в аяте, — начало следующего
    окно, якорь = sled.окно(1, 2, 99)
    assert (окно[якорь].аят, окно[якорь].слово) == (3, 1)
    with pytest.raises(ValueError):
        sled.окно(1, 8, 1)


def test_сопоставление_фатихи():
    окно, якорь = sled.окно(1, 1, 1)
    с = sled.сопоставить(ФАТИХА, окно, якорь)
    assert [(окно[i].аят, окно[i].слово) for i in с.узнаны] == [
        (1, 1), (1, 2), (1, 3), (1, 4), (2, 1), (2, 2), (2, 3), (2, 4), (3, 1), (3, 2), (4, 1), (4, 2), (4, 3)]
    assert (окно[с.позиция].аят, окно[с.позиция].слово) == (5, 1)


def test_пропуск_и_лишнее():
    окно, якорь = sled.окно(1, 2, 1)
    # пропущено «رب», лишнее «ثم» — остальные узнаны, позиция дальше
    с = sled.сопоставить('الحمد لله ثم العالمين الرحمن الرحيم'.split(), окно, якорь)
    узнаны = [(окно[i].аят, окно[i].слово) for i in с.узнаны]
    assert (2, 3) not in узнаны and (2, 4) in узнаны and (3, 2) in узнаны


def test_одно_слово_далеко_не_засчитываем():
    окно, якорь = sled.окно(1, 1, 1)
    assert sled.сопоставить(['الدين'], окно, якорь).узнаны == []       # 1:4 — далеко от якоря 1:1
    assert sled.сопоставить(['بسم'], окно, якорь).узнаны == [0]
    assert sled.сопоставить(['قل', 'هو'], окно, якорь).узнаны == []    # чужие слова


def test_ограничить():
    assert sled.ограничить(ФАТИХА, 1.0) == ФАТИХА[:6]
    assert sled.ограничить(ФАТИХА, 0.0) == ФАТИХА[:1]


class Слух:
    def __init__(self, слова):
        self._слова = слова

    def слова(self, волна):
        return list(self._слова)


def клиент_с(слух):
    from fastapi.testclient import TestClient
    from aiustaz_speech import app as модуль
    from test_speech import ПодставноеЯдро
    модуль._состояние['слух'] = None
    return TestClient(модуль.создать(ПодставноеЯдро(), слух=слух))


def послать(клиент, сура, аят, слово, final=0, **wav_арг):
    return клиент.post('/v1/sled', files={'audio': ('a.wav', wav(**wav_арг), 'audio/wav')},
                       data={'sura': str(сура), 'aya': str(аят), 'word': str(слово), 'final': str(final)})


def test_api_слежение():
    with клиент_с(Слух(ФАТИХА[4:12])) as к:    # 1:2 и 1:3 + «مالك يوم»
        здоровье = к.get('/v1/zdorovye').json()
        assert здоровье['слова'] is True
        о = послать(к, 1, 2, 1, final=1, сек=3.0).json()
        assert о['статус'] == 'ок'
        assert о['слова'] == [[2, 1], [2, 2], [2, 3], [2, 4], [3, 1], [3, 2], [4, 1], [4, 2]]
        assert о['позиция'] == {'аят': 4, 'слово': 3} and о['конец'] is False
        # правило 8: ни услышанного текста, ни арабицы в ответе
        текст = json.dumps(о, ensure_ascii=False)
        assert not any('؀' <= ч <= 'ۿ' for ч in текст)
        # не окончательный кусок, хвост звучит — последнее слово придерживаем
        о = послать(к, 1, 2, 1, final=0, сек=3.0).json()
        assert о['слова'][-1] == [4, 1] and о['позиция'] == {'аят': 4, 'слово': 2}
        # …а если хвост тихий — слово договорено
        о = послать(к, 1, 2, 1, final=0, сек=3.0, тихий_хвост=True).json()
        assert о['слова'][-1] == [4, 2]
        # тишина и плохой эталон
        assert послать(к, 1, 2, 1, сек=1.0, громкость=0.0001).json()['статус'] == 'тишина'
        assert послать(к, 1, 9, 1).status_code == 400
        assert послать(к, 115, 1, 1).status_code == 400


def test_api_конец_отрывка_и_басмала():
    with клиент_с(Слух('بسم الله الرحمن الرحيم قل هو الله احد الله الصمد لم يلد ولم يولد ولم يكن له كفوا احد'.split())) as к:
        о = послать(к, 112, 1, 1, final=1, сек=8.0).json()
        assert о['слова'][0] == [1, 1] and [0, 1] not in о['слова']   # басмала наружу не отдаётся
        assert о['позиция'] == {'аят': 4, 'слово': 6} and о['конец'] is True


def test_api_без_модели_503(monkeypatch):
    from aiustaz_speech import app as модуль
    monkeypatch.setattr(модуль, 'ПУТЬ_WHISPER', '')
    with клиент_с(None) as к:
        assert к.get('/v1/zdorovye').json()['слова'] is False
        assert послать(к, 1, 1, 1).status_code == 503


@pytest.mark.skipif(not os.environ.get('MUGALIM_SPEECH_WHISPER_DIR'), reason='нет модели Whisper')
def test_настоящий_whisper_на_синусе_молчит():
    from aiustaz_speech.whisper import РаспознавательСлов
    р = РаспознавательСлов(os.environ['MUGALIM_SPEECH_WHISPER_DIR'], 2)
    from aiustaz_speech import audio
    волна, _ = audio.прочитать_запись(wav(2.0))
    окно, якорь = sled.окно(1, 1, 1)
    assert sled.сопоставить(sled.ограничить(р.слова(волна), 2.0), окно, якорь).узнаны == []
