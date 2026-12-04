"""Adds the Cyrillic subset of each bundled theme font, for the Russian language (Dec 4 2026).
Reads the faces already in renderer/native/fonts.css (made by get_fonts.py, Latin only), asks Google Fonts for the same family,
style and weight, and keeps the `cyrillic` subset when the family has one (many display fonts have none; those fall back to the
system font for Cyrillic). Writes renderer/native/fonts/<Name>-cyr.woff2 and renderer/native/fonts-cyrillic.css, whose rules
carry a unicode-range, so they are only used for Cyrillic letters. Run again after get_fonts.py."""
import os, re, urllib.request, urllib.parse

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'renderer', 'native')
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=30).read()

faces = re.findall(r"font-family: '([^']+)'; font-style: (\w+); font-weight: ([0-9 ]+);", open(os.path.join(ROOT, 'fonts.css'), encoding='utf-8').read())
rules, files, total, none = [], {}, 0, set()
for fam, style, weight in dict.fromkeys(faces):
    w = weight.strip().split(' ')[0]
    axis = 'ital,wght@1,' + w if style == 'italic' else 'wght@' + w
    try:
        sheet = get('https://fonts.googleapis.com/css2?family=' + urllib.parse.quote(fam) + ':' + axis + '&display=swap').decode('utf-8')
    except Exception:
        try:  # single-weight families refuse an axis
            sheet = get('https://fonts.googleapis.com/css2?family=' + urllib.parse.quote(fam) + '&display=swap').decode('utf-8')
        except Exception as e:
            print('skip', fam, e); continue
    block = next((b for s, b in re.findall(r'/\*\s*([a-z0-9-]+)\s*\*/\s*(@font-face\s*\{[^}]*\})', sheet) if s == 'cyrillic'), None)
    if not block:
        none.add(fam); continue
    url = re.search(r'url\((https://fonts\.gstatic\.com/[^)]+)\)', block).group(1)
    rng = re.search(r'unicode-range:\s*([^;]+);', block).group(1).strip()
    if url not in files:
        data = get(url)
        if not data.startswith(b'wOF2'):
            print('skip (not woff2)', fam); continue
        name = re.sub(r'[^A-Za-z0-9]+', '', fam) + '-' + style + '-' + w + '-cyr.woff2'
        open(os.path.join(ROOT, 'fonts', name), 'wb').write(data)
        files[url] = name; total += len(data)
    rules.append("@font-face { font-family: '%s'; font-style: %s; font-weight: %s; font-display: swap; src: url('fonts/%s') format('woff2'); unicode-range: %s; }" % (fam, style, weight, files[url], rng))

open(os.path.join(ROOT, 'fonts-cyrillic.css'), 'w', encoding='utf-8').write(
    '/* Cyrillic subset of the bundled theme fonts, for Russian; made by scripts/get_cyrillic_fonts.py. Same licenses as fonts.css (fonts/LICENSES.txt). */\n' + '\n'.join(rules) + '\n')
print('cyrillic faces: %d, files: %d, %.2f MB' % (len(rules), len(files), total / 1048576))
print('no cyrillic (system font used):', ', '.join(sorted(none)))
