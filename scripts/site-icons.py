"""Gom icon các trang của tiện ích Tải video thành một ảnh gói trong app.

Chỉ chạy khi cần làm lại ảnh (có nhiều trang mới):
    python3 -m venv /tmp/py && /tmp/py/bin/pip install yt-dlp pillow
    /tmp/py/bin/python scripts/site-icons.py /tmp/site-icons
Thư mục tạm giữ icon đã tải để chạy lại không hỏi mạng nữa. Ra site-icons.webp và site-icons.json ở
src/renderer/src/assets/. Trang không có icon thì app vẽ ô chữ cái; trang người lớn cố ý để ô chữ cái.
"""
import io
import json
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageStat
from yt_dlp.extractor import gen_extractor_classes

CELL = 40
COLUMNS = 32
OUT = Path(__file__).parent.parent / 'src/renderer/src/assets'
cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)


def site_id(reader):
    """Giống siteId ở src/shared/video-sites.ts."""
    return re.sub(r'[\W_]', '', reader.split(':')[0].lower())


def tests_of(extractor):
    return [*(getattr(extractor, '_TESTS', None) or []), *([extractor._TEST] if getattr(extractor, '_TEST', None) else [])]


# Trang thường, chỉ có vài video giới hạn tuổi.
MIXED = (
    'youtube twitter reddit dailymotion bluesky kick cda vevo svt mxplayer niconico niconicouser '
    'niconicochannelplus newgrounds ondemandkorea ondemandkoreaprogram yandexvideo yandexvideopreview '
    'picarto mave generic'
).split()

hosts, adult = {}, set()
for extractor in gen_extractor_classes():
    key = site_id(extractor.IE_NAME or '')
    for test in tests_of(extractor):
        url = test.get('url', '')
        host = urlparse(url).hostname if url.startswith('http') else None
        if host and '.' in host and not re.fullmatch(r'[\d.]+', host):
            hosts.setdefault(key, host)
        if (test.get('info_dict') or {}).get('age_limit') == 18 and key not in MIXED:
            adult.add(key)


def get(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.read(400_000)
    except OSError:
        return None


def icon(key):
    saved = cache / f'{key}.png'
    if saved.exists():
        return key, saved.stat().st_size > 0
    host = hosts[key]
    names = [host] if host.count('.') == 1 else [host, '.'.join(host.split('.')[-2:])]
    best = None
    for name in names:
        for url in (
            f'https://www.google.com/s2/favicons?domain={name}&sz=64',
            f'https://icons.duckduckgo.com/ip3/{name}.ico',
        ):
            data = get(url)
            try:
                image = Image.open(io.BytesIO(data or b'')).convert('RGBA')
            except (OSError, ValueError):
                continue
            if best is None or image.width > best.width:
                best = image
            if best.width >= 32:
                break
        if best:
            break
    # Ảnh quá nhỏ hoặc trong suốt hết thì ô chữ cái đẹp hơn.
    if best is None or best.width < 16 or best.getextrema()[3][1] == 0:
        saved.write_bytes(b'')
        return key, False
    best.resize((CELL, CELL), Image.Resampling.LANCZOS).save(saved)
    return key, True


def backed(image):
    """Thêm nền đặc để thấy được ở cả ba theme: nét sáng thì nền tối, còn lại nền trắng."""
    alpha = image.getchannel('A')
    light = ImageStat.Stat(image.convert('L'), alpha.point(lambda a: 255 if a > 128 else 0)).mean[0] > 215
    clear = ImageStat.Stat(alpha).mean[0] < 170
    sheet = Image.new('RGBA', image.size, '#2b2f38' if light and clear else 'white')
    sheet.alpha_composite(image)
    return sheet.convert('RGB')


# Bộ đọc con (PornHubUser) không ghi tuổi, nên xét cả phần đầu tên.
adult |= {key for key in hosts if any(len(a) > 4 and key.startswith(a) for a in adult)}
with ThreadPoolExecutor(24) as pool:
    found = sorted(key for key, ok in pool.map(icon, sorted(set(hosts) - adult)) if ok)
sheet = Image.new('RGB', (COLUMNS * CELL, -(-len(found) // COLUMNS) * CELL), 'white')
for at, key in enumerate(found):
    sheet.paste(backed(Image.open(cache / f'{key}.png')), (at % COLUMNS * CELL, at // COLUMNS * CELL))
OUT.mkdir(exist_ok=True)
sheet.save(OUT / 'site-icons.webp', quality=82, method=6)
(OUT / 'site-icons.json').write_text(json.dumps({'columns': COLUMNS, 'ids': found}) + '\n')
print(f'{len(hosts)} trang có địa chỉ, {len(found)} có icon, {len(adult)} trang người lớn bỏ qua')
