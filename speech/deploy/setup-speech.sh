#!/usr/bin/env bash
# Назначение: установить/обновить речевой сервис AI Ustaz на сервере (сейчас — сервер BATR, решение владельца 19.11.2026).
# Запуск НА СЕРВЕРЕ от root, из папки с исходниками mugalim:  sudo bash speech/deploy/setup-speech.sh
# Повторный запуск безопасен: обновляет код и зависимости, модель не перекачивает, если версия та же.
# Не трогает BATR: свой пользователь mugalim, свой каталог /opt/mugalim, своя служба mugalim-speech, порт 127.0.0.1:8032.
# В облачной сессии Claude Code не запускать (там нет ключей сервера — так задумано).
set -euo pipefail

SRC="$(cd "$(dirname "$0")/.." && pwd)"          # .../speech
APP=/opt/mugalim/speech
MODELS=/opt/mugalim/models
MODEL_REPO=obadx/muaalem-model-v3_2
MODEL_REV=01a1ef9fbe40d144ef845101e89ff924aed3fef5   # закреплено (QML: веса не меняем)
TORCH=2.15.0

id mugalim >/dev/null 2>&1 || useradd --system --home /opt/mugalim --shell /usr/sbin/nologin mugalim
mkdir -p "$APP" "$MODELS"
rsync -a --delete --exclude .venv --exclude .hf --exclude __pycache__ --exclude tests "$SRC/" "$APP/"

if [ ! -x "$APP/.venv/bin/python" ]; then python3 -m venv "$APP/.venv"; fi
"$APP/.venv/bin/pip" install -q --upgrade pip
"$APP/.venv/bin/pip" install -q --index-url https://download.pytorch.org/whl/cpu "torch==$TORCH"
"$APP/.venv/bin/pip" install -q -r "$APP/requirements.txt"

MODEL_DIR="$MODELS/muaalem-model-v3_2-${MODEL_REV:0:7}"
if [ ! -f "$MODEL_DIR/model.safetensors" ]; then
  "$APP/.venv/bin/python" -I -c "from huggingface_hub import snapshot_download; snapshot_download('$MODEL_REPO', revision='$MODEL_REV', local_dir='$MODEL_DIR')"
fi
# Слежение за чтением по словам (владелец 03.12.2026: «в Коране подключи обычный Whisper»). С 04.12.2026 —
# deepdml/whisper-small-ar-quran-mix-norm (Apache-2.0, whisper-small, дообучен на чтении Корана): на быстром чтении владельца
# узнаёт 14 слов из 16 против 4 у tarteel-ai/whisper-base-ar-quran (владелец: «Быстро… читаешь, он не может распознать»).
# Версия закреплена; веса — model.safetensors, sha256 сверяем. Папка base на сервере остаётся — откат: прежние четыре строки.
WHISPER_REPO=deepdml/whisper-small-ar-quran-mix-norm
WHISPER_REV=2d0929ee4d62cf3642e4184c16e9cb939d86ea78
WHISPER_SHA=50e6b2a1264d78b2189874c7e87e029c8e124e05facebfd047a3f15c6dd1e272
WHISPER_DIR="$MODELS/whisper-small-ar-quran-${WHISPER_REV:0:7}"
if [ ! -f "$WHISPER_DIR/model.safetensors" ]; then
  "$APP/.venv/bin/python" -I -c "from huggingface_hub import snapshot_download; snapshot_download('$WHISPER_REPO', revision='$WHISPER_REV', local_dir='$WHISPER_DIR', allow_patterns=['*.json', 'merges.txt', 'model.safetensors'])"
fi
echo "$WHISPER_SHA  $WHISPER_DIR/model.safetensors" | sha256sum -c --quiet
chown -R mugalim:mugalim /opt/mugalim

# Настройки: создаём, только если файла нет (секретов здесь нет, но права 600 — по правилу CLAUDE.md).
if [ ! -f /etc/mugalim.env ]; then
  cat > /etc/mugalim.env <<ENV
MUGALIM_SPEECH_MODEL_DIR=$MODEL_DIR
MUGALIM_SPEECH_THREADS=3
MUGALIM_SPEECH_MAX_SEC=20
MUGALIM_SPEECH_QUEUE=8
ENV
  chmod 600 /etc/mugalim.env
fi
# Нагрузка — по решению владельца 19.11.2026 (сервер BATR: 8 ядер, 16 ГБ): 2 процесса × 3 потока, очередь 8 на процесс. Эти два ключа
# выкатка ведёт сама и в уже созданном файле (и путь к Whisper); остальные настройки не трогает.
for kv in MUGALIM_SPEECH_THREADS=3 MUGALIM_SPEECH_QUEUE=8 "MUGALIM_SPEECH_WHISPER_DIR=$WHISPER_DIR"; do
  k="${kv%%=*}"
  if grep -q "^$k=" /etc/mugalim.env; then sed -i "s|^$k=.*|$kv|" /etc/mugalim.env; else echo "$kv" >> /etc/mugalim.env; fi
done

install -m 644 "$APP/deploy/mugalim-speech.service" /etc/systemd/system/mugalim-speech.service
systemctl daemon-reload
systemctl enable mugalim-speech >/dev/null
systemctl restart mugalim-speech

for i in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8032/v1/zdorovye >/dev/null 2>&1; then
    echo "OK: речевой сервис отвечает:"; curl -fsS http://127.0.0.1:8032/v1/zdorovye; echo; exit 0
  fi
  sleep 2
done
echo "ОШИБКА: сервис не ответил за 2 минуты — journalctl -u mugalim-speech -n 50"; exit 1
