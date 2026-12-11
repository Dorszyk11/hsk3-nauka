#!/usr/bin/env bash
# Przycina czcionkę LXGW WenKai do znaków używanych w apce (dane + interfejs).
# Wymaga: pip install fonttools brotli; pełny plik TTF jako $1.
set -euo pipefail
cd "$(dirname "$0")/.."
FONT="${1:?ścieżka do LXGWWenKai-Medium.ttf}"
PYFT="${PYFTSUBSET:-pyftsubset}"
UI=$(python3 -c "
import pathlib,re
s=''.join(p.read_text() for p in pathlib.Path('src').rglob('*.ts*'))
print(''.join(sorted(set(re.findall(r'[\u2e80-\u2fdf\u3000-\u303f\u31c0-\u31ef\u3400-\u9fff\uff00-\uffef]', s)))), end='')
")
EXTRA='，。？！、：；“”‘’（）《》…・　'
printf '%s%s%s' "$(cat data-src/chars.txt)" "$UI" "$EXTRA" > /tmp/hsk3-chars-$$.txt
"$PYFT" "$FONT" --text-file=/tmp/hsk3-chars-$$.txt --flavor=woff2 --layout-features='*' --no-hinting --desubroutinize --output-file=src/assets/wenkai.woff2
rm -f /tmp/hsk3-chars-$$.txt
ls -la src/assets/wenkai.woff2
