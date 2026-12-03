/**
 * Непрерывный микрофон — БРАУЗЕР: getUserMedia → AudioContext → ScriptProcessorNode → 16 кГц моно Float32.
 * Интерфейс и правила — speech/stream.ts. Владелец 03.12.2026: слежение за чтением Корана по словам (Whisper).
 *
 * Важно:
 * - ScriptProcessorNode (не AudioWorklet): работает во всех браузерах, включая Safari на iPhone, и не требует
 *   отдельного файла модуля (CSP script-src 'self'); узел подключён к выходу через усиление 0 — звука нет;
 * - частота контекста — какая есть у устройства (44,1/48 кГц); до 16 кГц — среднее по окну шага (простое сглаживание
 *   от наложения частот) и линейная интерполяция, состояние между блоками сохраняется;
 * - скрытие вкладки, уход со страницы, конец дорожки (звонок, отозван доступ) — поток закрывается сам
 *   (приОстановке), запись в фоне не идёт; закрыть() — дорожки стоп, контекст закрыт.
 */
import type * as Интерфейс from './stream';
import { ОшибкаПотока, понижатель } from './sledCore';

type КонструкторКонтекста = typeof AudioContext;

function конструкторКонтекста(): КонструкторКонтекста | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: КонструкторКонтекста; webkitAudioContext?: КонструкторКонтекста };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function видОшибки(ошибка: unknown): ОшибкаПотока['вид'] {
  switch ((ошибка as { name?: unknown } | null)?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'нет-доступа';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'нет-микрофона';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'занят';
    case 'NotSupportedError':
      return 'не-поддерживается';
    default:
      return 'неизвестно';
  }
}

export const потокПоддерживается: typeof Интерфейс.потокПоддерживается = () =>
  typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function' && конструкторКонтекста() !== null;

export const открытьПоток: typeof Интерфейс.открытьПоток = async ({ приОтсчётах, приОстановке }) => {
  if (typeof window !== 'undefined' && window.isSecureContext === false) throw new ОшибкаПотока('небезопасно');
  const Контекст = конструкторКонтекста();
  if (!потокПоддерживается() || !Контекст) throw new ОшибкаПотока('не-поддерживается');
  let поток: MediaStream;
  try {
    поток = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (е) {
    throw new ОшибкаПотока(видОшибки(е));
  }
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    for (const д of поток.getTracks()) д.stop();
    throw new ОшибкаПотока('занят');
  }
  let контекст: AudioContext;
  let узел: ScriptProcessorNode;
  try {
    контекст = new Контекст();
    const источник = контекст.createMediaStreamSource(поток);
    узел = контекст.createScriptProcessor(4096, 1, 1);
    const тихо = контекст.createGain();
    тихо.gain.value = 0;
    источник.connect(узел);
    узел.connect(тихо);
    тихо.connect(контекст.destination);
    if (контекст.state === 'suspended') await контекст.resume().catch(() => {});
  } catch {
    for (const д of поток.getTracks()) д.stop();
    throw new ОшибкаПотока('не-поддерживается');
  }
  const понизить = понижатель(контекст.sampleRate);
  let закрыт = false;

  function закрыть() {
    if (закрыт) return;
    закрыт = true;
    узел.onaudioprocess = null;
    try {
      узел.disconnect();
    } catch {
      // уже отключён
    }
    for (const д of поток.getTracks()) д.stop();
    void контекст.close().catch(() => {});
    document.removeEventListener('visibilitychange', приСкрытии);
    window.removeEventListener('pagehide', приУходе);
  }
  function остановлен(причина: Интерфейс.ПричинаОстановки) {
    if (закрыт) return;
    закрыть();
    приОстановке(причина);
  }
  function приСкрытии() {
    if (document.visibilityState === 'hidden') остановлен('скрыта');
  }
  function приУходе() {
    остановлен('скрыта');
  }
  document.addEventListener('visibilitychange', приСкрытии);
  window.addEventListener('pagehide', приУходе);
  for (const д of поток.getAudioTracks()) {
    д.onended = () => остановлен('микрофон');
  }
  узел.onaudioprocess = (событие) => {
    if (закрыт) return;
    try {
      приОтсчётах(понизить(событие.inputBuffer.getChannelData(0)));
    } catch {
      остановлен('ошибка');
    }
  };
  return { закрыть };
};
