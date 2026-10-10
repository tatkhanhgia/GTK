#!/usr/bin/env python3
"""Sinh hình minh hoạ và ảnh bìa SVG cho bài viết theo một bộ quy tắc chung ("hình dựng bằng code của trang").

Mỗi phần tử mang TÊN LỚP (d-box, d-line, d-title...) để CSS của trang phủ font, màu, chế độ
tối và hiệu ứng vẽ dần khi hình được nhúng thẳng vào trang lúc build (src/lib/
remark-inline-diagrams.mjs nhận diện bằng thuộc tính data-diagram). Kèm thuộc tính màu/font dự
phòng để file vẫn xem được trong Obsidian hay khi mở riêng.

Quy tắc: khung rộng 1200, lưới 8px, nét 1.5px, bo 10px, một màu nhấn, chú thích nhỏ ở đầu
thay cho tiêu đề lớn, đường nối vuông góc bo góc. Nhóm d-step = một bước xuất hiện.

Chạy:  python3 scripts/make-diagrams.py <thư mục Knowledge của vault>
(hình trong bài ghi vào thư mục con của bài, ảnh bìa bia-*.svg ghi ở gốc Knowledge)
"""
import math
import re
import sys
from html import escape
from pathlib import Path

W = 1200
FG, MUTED, BORDER, CARD, CANVAS = '#141413', '#6B635C', '#DDD4C8', '#FFFFFF', '#FBF8F3'
ACCENT, ACCENT_TEXT, ACCENT_BG = '#D97757', '#B0502F', '#FCEDE6'
OK, OK_TEXT, OK_BG = '#5B8C5A', '#2F5A2E', '#EEF4EC'
SANS = "'Be Vietnam Pro', 'Helvetica Neue', Helvetica, Arial, sans-serif"
MONO = "'JetBrains Mono', ui-monospace, Menlo, monospace"

# kind -> (fill, stroke, màu tiêu đề, màu dòng phụ, nét đứt)
BOX = {
    'plain': (CARD, BORDER, FG, MUTED, False),
    'dark': (FG, FG, '#F5F0E8', '#B8AEA5', False),
    'accent': (ACCENT, ACCENT, '#FFFFFF', '#FFE9DF', False),
    'ok': (OK_BG, OK, OK_TEXT, '#4A6E49', False),
    'bad': (ACCENT_BG, ACCENT, ACCENT_TEXT, '#7A3B24', False),
    'warn': (CARD, ACCENT, FG, MUTED, True),
}
LINE = {'plain': '#8A8278', 'ok': OK, 'accent': ACCENT}
BAR = {'bad': ('#EBAA93', '#5A2414'), 'ok': ('#A9C8A7', '#1F3E1E'), 'mute': ('#D9D1C5', FG), 'info': ('#B9B0A3', FG), 'plain': (CARD, MUTED)}


def t(s):
    return escape(str(s), quote=False)


def text(x, y, s, cls, size, fill, weight=None, anchor='middle', mono=False, extra=''):
    w = f' font-weight="{weight}"' if weight else ''
    f = f' font-family="{MONO}"' if mono else ''
    return f'<text class="{cls}" x="{x}" y="{y}" text-anchor="{anchor}" font-size="{size}"{w}{f} fill="{fill}"{extra}>{t(s)}</text>'


def step(*parts, cls=''):
    c = f'd-step {cls}'.strip()
    return f'<g class="{c}">' + ''.join(parts) + '</g>'


def box(x, y, w, h, kind, lines, rx=10, mono_lines=False):
    """Hộp có 1..n dòng chữ căn giữa; dòng đầu là tiêu đề."""
    fill, stroke, c1, c2, dashed = BOX[kind]
    dash = ' stroke-dasharray="5 5"' if dashed else ''
    out = [f'<rect class="d-shape" x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{dash}/>']
    cx = x + w / 2
    n = len(lines)
    if n == 1:
        ys = [y + h / 2 + 6]
    else:
        gap = 24
        top = y + h / 2 - (n - 1) * gap / 2 + 4
        ys = [top + i * gap for i in range(n)]
    for i, (s, yy) in enumerate(zip(lines, ys)):
        if i == 0 and not mono_lines:
            out.append(text(cx, round(yy, 1), s, 'd-title', 20 if n > 1 else 18, c1, 600))
        elif mono_lines:
            out.append(text(cx, round(yy, 1), s, 'd-code', 15, c1, None, mono=True))
        else:
            out.append(text(cx, round(yy, 1), s, 'd-sub', 16, c2))
    return step(*out, cls=f'd-box d-box--{kind}')


def elbow(pts, r=8):
    d = f'M{pts[0][0]} {pts[0][1]}'
    for i in range(1, len(pts)):
        x, y = pts[i]
        if i == len(pts) - 1:
            d += f' L{x} {y}'
            break
        px, py = pts[i - 1]
        nx, ny = pts[i + 1]
        sgn = lambda v: (v > 0) - (v < 0)
        ax, ay = x - sgn(x - px) * r, y - sgn(y - py) * r
        bx, by = x + sgn(nx - x) * r, y + sgn(ny - y) * r
        d += f' L{ax} {ay} Q{x} {y} {bx} {by}'
    return d


def edge(pts, kind='plain', dashed=False, label=None, head=True):
    """Đường nối gấp khúc vuông góc + mũi tên mở; label = (x, y, chữ)."""
    col = LINE[kind]
    common = f'fill="none" stroke="{col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'
    if dashed:
        parts = [f'<path class="d-line" d="{elbow(pts)}" {common} stroke-dasharray="5 5"/>']
    else:
        parts = [f'<path class="d-line d-draw" pathLength="1" d="{elbow(pts)}" {common}/>']
    if head:
        (px, py), (x, y) = pts[-2], pts[-1]
        a = math.atan2(y - py, x - px)
        p = lambda s: f'{x - 9 * math.cos(a + s * 0.5):.1f} {y - 9 * math.sin(a + s * 0.5):.1f}'
        parts.append(f'<path class="d-line d-head" d="M{p(-1)} L{x} {y} L{p(1)}" {common}/>')
    if label:
        lx, ly, s = label
        wd = len(s) * 8.6 + 22
        parts.append(f'<rect class="d-chip" x="{lx - wd / 2:.0f}" y="{ly - 17}" width="{wd:.0f}" height="24" rx="12" fill="{CANVAS}"/>')
        parts.append(text(lx, ly, s, 'd-label', 14, OK_TEXT if kind == 'ok' else MUTED, mono=True))
    return step(*parts, cls=f'd-edge d-edge--{kind}')


def tag(x, y, s, kind):
    col = ACCENT_TEXT if kind == 'accent' else OK_TEXT
    return step(text(x, y, s, f'd-tag d-tag--{kind}', 14, col, 700, anchor='start', extra=' letter-spacing="1.5"'))


def bar(x, y, w, h, kind, label=None):
    fill, col = BAR[kind]
    stroke = f' stroke="{BORDER}" stroke-width="1.5"' if kind == 'plain' else ''
    out = [f'<rect class="d-bar d-bar--{kind}" x="{x}" y="{y}" width="{w}" height="{h}" rx="7" fill="{fill}"{stroke}/>']
    if label:
        out.append(text(x + w / 2, y + h / 2 + 5, label, f'd-bartext d-bartext--{kind}', 15, col, 600))
    return ''.join(out)


def rule(x1, y1, x2, y2, kind='rule', dashed=False, width=1.5, col=BORDER):
    dash = ' stroke-dasharray="6 5"' if dashed else ''
    return f'<line class="d-{kind}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{col}" stroke-width="{width}" stroke-linecap="round"{dash}/>'


def svg(height, caption, *parts):
    """Bọc hình: nền dự phòng, chú thích nhỏ ở đầu, nội dung dịch xuống dưới chú thích."""
    top = 52
    h = height + top + 20
    body = ''.join(parts)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" data-diagram="1" class="diagram" width="{W}" height="{h}" viewBox="0 0 {W} {h}" font-family="{SANS}">\n'
        f'<rect class="d-canvas" width="{W}" height="{h}" rx="16" fill="{CANVAS}"/>\n'
        + step(text(40, 34, caption, 'd-cap', 17, FG, 600, anchor='start')) + '\n'
        + f'<g transform="translate(0 {top})">\n{body}\n</g>\n</svg>\n'
    )


def nl(*parts):
    return '\n'.join(parts)


# ---------------------------------------------------------------- 1. Sơ đồ đội agent
def d1():
    return svg(448, 'Một đội AI agent trông như thế nào', nl(
        box(490, 0, 220, 64, 'dark', ['Sếp (bạn)', 'quyết cái gì, vì sao']),
        edge([(600, 64), (600, 104)]),
        box(460, 108, 280, 68, 'accent', ['Agent điều phối', 'giao việc, nghiệm thu đầu-cuối']),
        edge([(600, 176), (600, 200), (300, 200), (300, 228)]),
        box(170, 232, 260, 68, 'plain', ['Lead', 'chủ một việc, tự điều tra']),
        edge([(300, 300), (300, 324), (190, 324), (190, 352)]),
        edge([(300, 300), (300, 324), (410, 324), (410, 352)]),
        box(95, 356, 190, 60, 'plain', ['Engineer', 'viết code và test']),
        box(315, 356, 190, 60, 'plain', ['Reviewer', 'chỉ đọc, chỉ soi']),
        edge([(600, 176), (600, 200), (900, 200), (900, 228)], dashed=True, label=(750, 205, 'việc nhỏ')),
        box(750, 232, 300, 68, 'warn', ['Lead "solo"', 'việc nhỏ: tự làm, không cần Peer']),
        edge([(430, 264), (600, 264), (600, 384), (756, 384)], 'ok', label=(600, 330, 'mở PR, CI tự chạy')),
        edge([(900, 300), (900, 348)], 'ok'),
        box(760, 352, 280, 64, 'ok', ['CI trên GitHub', 'chạy toàn bộ test, khách quan']),
    ))


# ---------------------------------------------------------------- 2. Ai chạy test (trước / sau)
def d2():
    rows_before = [('Engineer', 220, 240, 'bad', 'cả suite · 12′'), ('Lead', 460, 240, 'bad', 'chạy lại cả suite · 12′'),
                   ('Điều phối', 700, 120, 'bad', 'chạy lại'), ('CI', 820, 240, 'ok', 'cả suite · 12′')]
    parts = [tag(60, 14, 'TRƯỚC', 'accent')]
    for i, (name, x, w, kind, label) in enumerate(rows_before):
        y = 34 + i * 42
        parts.append(step(text(60, y + 20, name, 'd-row', 16, FG, 600, anchor='start'), bar(x, y, w, 30, kind, label)))
    parts.append(step(text(1140, 180, '≈ 45′+', 'd-big d-big--accent', 22, ACCENT_TEXT, 700, anchor='end')))
    parts.append(step(rule(60, 214, 1140, 214)))
    parts.append(tag(60, 250, 'SAU', 'ok'))
    parts.append(step(text(60, 290, 'Engineer', 'd-row', 16, FG, 600, anchor='start'), bar(220, 270, 40, 30, 'mute'),
                      text(272, 290, 'test của file sửa, khoảng 1′, rồi nộp “biên nhận”', 'd-sub', 15, MUTED, anchor='start')))
    parts.append(step(bar(820, 270, 240, 30, 'ok', 'CI: cả suite · 12′')))
    parts.append(step(text(60, 332, 'Lead / Điều phối', 'd-row', 16, FG, 600, anchor='start'), bar(260, 312, 60, 30, 'plain'),
                      text(332, 332, 'đọc biên nhận + 1 phép thử đầu-cuối', 'd-sub', 15, MUTED, anchor='start')))
    parts.append(step(text(1140, 334, '≈ 15′', 'd-big d-big--ok', 22, OK_TEXT, 700, anchor='end')))
    parts.append(step(text(60, 378, 'Mỗi ô đỏ là một lần chạy cả 4.192 test (khoảng 12 phút). Số phút là ước lượng để minh hoạ.', 'd-note', 15, MUTED, anchor='start')))
    return svg(384, 'Một bản sửa 2 file: ai chạy test?', nl(*parts))


# ---------------------------------------------------------------- 3. Ngân sách test
def d3():
    x0, px = 260, 700 / 3000  # 3.000 dòng = 700px
    xs = [x0 + round(v * px) for v in (0, 1000, 2000, 3000)]
    grid = ''.join(rule(x, 8, x, 190, 'grid', col='#E9E1D6') for x in xs[1:]) + rule(x0, 8, x0, 190, 'axis', col='#B9AE9F')
    ticks = ''.join(text(x, 212, s, 'd-label', 14, MUTED, mono=True) for x, s in zip(xs, ['0', '1.000', '2.000', '3.000']))
    code_w, test_w, cap_x = round(1424 * px), round(2871 * px), x0 + round(2136 * px)
    return svg(352, 'Ngân sách test: một PR có thật', nl(
        step(grid, ticks),
        step(text(240, 54, 'Code thật', 'd-row', 17, FG, 600, anchor='end'), bar(x0, 28, code_w, 40, 'info'),
             text(x0 + code_w + 12, 54, '1.424 dòng', 'd-title', 17, FG, 600, anchor='start')),
        step(text(240, 134, 'Test', 'd-row', 17, FG, 600, anchor='end'), bar(x0, 108, test_w, 40, 'bad'),
             text(x0 + test_w + 12, 134, '2.871 dòng (2,0×)', 'd-big--accent d-title', 17, ACCENT_TEXT, 600, anchor='start')),
        step(rule(cap_x, 8, cap_x, 190, 'ceil', dashed=True, width=2, col=ACCENT),
             text(cap_x + 8, 20, 'trần 1,5× = 2.136', 'd-label d-label--accent', 14, ACCENT_TEXT, 600, anchor='start', mono=True)),
        step(text(x0, 240, 'Thang đo từ 0 tới 3.000 dòng. Vạch đứt là mức trần 1,5× số dòng code.', 'd-note', 15, MUTED, anchor='start')),
        box(60, 268, 350, 72, 'plain', ['Mỗi lỗi = 1 test chống tái phát', 'đặt ở chỗ gần lỗi nhất']),
        box(425, 268, 350, 72, 'plain', ['Ca biên phải đi nhánh code khác', 'đổi dữ liệu đầu vào không tính']),
        box(790, 268, 350, 72, 'bad', ['Code ≥ 50 dòng mà test > 1,5×', 'thì trả về để gộp hoặc cắt bớt']),
    ))


# ---------------------------------------------------------------- 4. Chuông không ai nghe
def d4():
    lanes = [(160, 'Peer', 'plain'), (600, 'Lead', 'plain'), (1040, 'Điều phối', 'accent')]
    head = ''.join(box(cx - 90, 0, 180, 44, kind, [name]) for cx, name, kind in lanes)
    life = step(''.join(rule(cx, 44, cx, 446, 'life', dashed=True, col='#CFC6B8') for cx, _, _ in lanes))
    return svg(470, 'Chuông kêu, nhưng không ai đứng nghe', nl(
        head, life,
        tag(40, 84, 'TRƯỚC', 'accent'),
        edge([(160, 110), (594, 110)], label=(378, 98, 'chuông “xong rồi” đánh thức Lead (lượt mới)')),
        box(612, 124, 350, 60, 'bad', ['Lượt mới chạy, nhưng điều phối', 'không hề “đăng ký nghe” lượt này']),
        box(470, 198, 260, 40, 'dark', ['ai đó bấm Stop, lượt tắt']),
        step(f'<rect class="d-chip" x="990" y="207" width="100" height="24" rx="12" fill="{CANVAS}"/>',
             text(1040, 224, 'ngủ quên', 'd-label', 14, MUTED, mono=True),
             text(820, 264, 'im lặng khoảng 12 giờ', 'd-big d-big--accent', 18, ACCENT_TEXT, 700)),
        step(rule(60, 288, 1140, 288)),
        tag(40, 320, 'SAU', 'ok'),
        box(556, 334, 540, 44, 'ok', ['1. hệ thống đăng ký “người nghe” cho lượt mới trước']),
        edge([(160, 408), (594, 408)], 'ok', label=(378, 396, '2. rồi mới rung chuông')),
        edge([(600, 440), (1034, 440)], 'ok', label=(818, 428, '3. lượt kết thúc kiểu gì cũng báo lên')),
        step(text(1140, 468, 'Đổi lại: thỉnh thoảng nghe thừa một tiếng chuông. Thừa còn hơn mất.', 'd-note', 15, MUTED, anchor='end')),
    ))


# ---------------------------------------------------------------- 5. pkill -n
def d5():
    cmd = step(
        f'<rect class="d-shape" x="140" y="0" width="920" height="60" rx="10" fill="{FG}" stroke="{FG}" stroke-width="1.5"/>',
        text(170, 38, '$ pkill -f "vitest/…/forks.js"', 'd-code', 20, '#F5F0E8', anchor='start', mono=True),
        f'<rect class="d-hl" x="556" y="12" width="56" height="36" rx="7" fill="{ACCENT}"/>',
        text(584, 38, '-n', 'd-code d-code--hl', 20, '#FFFFFF', 600, mono=True),
        cls='d-box d-box--dark')
    chips = [(60, 'agent … --plugin-dir-no-mcp', 'warn', '5 agent chết · exit 143', ACCENT_TEXT, 'accent'),
             (430, 'syncthing --no-browser', 'warn', 'bị khởi động lại', ACCENT_TEXT, 'accent'),
             (800, 'cloudflared --no-autoupdate', 'plain', 'may mắn thoát (chưa rõ vì sao)', MUTED, 'mute')]
    victims = [nl(box(x, 250, 340, 44, kind, [s], mono_lines=True),
                  step(text(x + 170, 316, note, f'd-sub d-sub--{nk}', 15, col))) for x, s, kind, note, col, nk in chips]
    return svg(396, 'Một chữ "-n" đặt sai chỗ, 5 agent ngã cùng lúc', nl(
        cmd,
        box(140, 88, 440, 108, 'plain', ['Người gõ nghĩ', '"-n" = chỉ tắt tiến trình mới nhất', 'dọn 1 tiến trình test treo']),
        box(620, 88, 440, 108, 'bad', ['macOS hiểu', 'sau mẫu đầu, "-n" là mẫu thứ hai', 'tắt mọi thứ có "-n" trong lệnh chạy']),
        step(text(600, 232, 'Ai có "-n" trong dòng lệnh?', 'd-title', 18, FG, 600)),
        *victims,
        box(220, 344, 760, 48, 'ok', ['Luật mới: chỉ kill PID mình tự tạo · test treo thì dùng timeout'], rx=24),
    ))


# ---------------------------------------------------------------- 6. Merge rồi chưa chắc đã chạy
def d6():
    dots = [(200, '23/9', FG, 'dark'), (470, '27/9', '#8A8278', 'mute'), (1000, '07/10', OK, 'ok')]
    axis = step(rule(100, 108, 1100, 108, 'axis', width=2, col='#B9AE9F'),
                rule(470, 108, 1000, 108, 'gap', width=3, col=ACCENT),
                ''.join(f'<circle class="d-dot d-dot--{k}" cx="{x}" cy="108" r="7" fill="{c}"/>' + text(x, 138, s, 'd-label', 14, MUTED, mono=True) for x, s, c, k in dots))
    return svg(280, 'Merge rồi chưa chắc đã chạy', nl(
        box(80, 0, 240, 68, 'dark', ['Build + cài bản chạy', '(chưa có luật test)']),
        box(350, 0, 240, 68, 'plain', ['Merge luật "test-value"', 'nằm trong code nguồn']),
        box(880, 0, 240, 68, 'ok', ['Build + cài lại', 'luật mới thật sự có hiệu lực']),
        axis,
        box(440, 160, 590, 68, 'bad', ['10 ngày “tưởng có luật” nhưng agent không hề nhận', 'grep chữ "test-value" trong bản cài = 0 kết quả']),
        step(text(600, 268, 'Mẹo: luôn so commit trong bản cài với commit mới nhất của main.', 'd-note', 16, FG)),
    ))


# ================================================================ ẢNH BÌA
# Quy tắc ảnh bìa: khung 1280x720 (16:9), MỘT chủ thể lớn chiếm ~70% khung, nét dày để còn rõ
# ở thumbnail 160px, không chữ (tối đa một từ rất lớn), không hình trang trí. Lớp c-* để trang
# phủ màu theo theme; thuộc tính dự phòng để file vẫn xem được riêng.
C_FALLBACK = {
    'c-bg': f'fill="#F6EEE6"', 'c-ink': f'fill="{FG}"', 'c-accent': f'fill="{ACCENT}"', 'c-ok': f'fill="{OK}"',
    'c-card': f'fill="{CARD}" stroke="{BORDER}"', 'c-soft': 'fill="#E2D9CD"', 'c-on-ink': 'fill="#F5F0E8"',
    'c-on-accent': 'fill="#FFFFFF"', 'c-tint': 'fill="#F3DACD"', 'c-tint-ink': 'fill="#E6DED3"',
    'c-line': 'fill="none" stroke="#8A8278"', 'c-ink-line': f'fill="none" stroke="{FG}"',
    'c-accent-line': f'fill="none" stroke="{ACCENT}"', 'c-ok-line': f'fill="none" stroke="{OK}"',
    'c-on-ok-line': 'fill="none" stroke="#FFFFFF"',
    # Đổi riêng màu viền của một hình có nền (đặt SAU lớp nền): c-card c-ink-stroke...
    'c-ink-stroke': f'stroke="{FG}"', 'c-ok-stroke': f'stroke="{OK}"',
}


def _fb(cls, extra=''):
    """Thuộc tính dự phòng của các lớp (lớp sau thắng lớp trước), trừ những cái `extra` tự khai."""
    given = set(re.findall(r'([\w-]+)=', extra))
    attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', ' '.join(C_FALLBACK[c] for c in cls.split() if c in C_FALLBACK)))
    return ' '.join(f'{k}="{v}"' for k, v in attrs.items() if k not in given)


def R(x, y, w, h, rx, cls, extra=''):
    return f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" {_fb(cls, extra)} {extra}/>'


def Ci(cx, cy, r, cls, extra=''):
    return f'<circle class="{cls}" cx="{cx}" cy="{cy}" r="{r}" {_fb(cls, extra)} {extra}/>'


def Pa(d, cls, extra=''):
    return f'<path class="{cls}" d="{d}" {_fb(cls, extra)} stroke-linecap="round" stroke-linejoin="round" {extra}/>'


def cover(*parts):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" data-diagram="cover" class="cover-svg" width="1280" height="720" '
        f'viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" font-family="{SANS}">\n'
        + R(0, 0, 1280, 720, 0, 'c-bg') + '\n' + '\n'.join(parts) + '\n</svg>\n'
    )


def bars(x, y, w, cls='c-soft', h=18, gap=16, widths=(1, 0.62)):
    return ''.join(R(x, y + i * (h + gap), round(w * k), h, h // 2, cls) for i, k in enumerate(widths))


def cover_harness():
    """Đội agent (sếp, điều phối, hai người làm) nằm trong một vòng "dây đai" nét đứt."""
    return cover(
        R(190, 60, 900, 600, 56, 'c-accent-line', 'stroke-width="7" stroke-dasharray="22 18"'),
        Pa('M640 205 V262', 'c-line', 'stroke-width="9"'),
        Pa('M640 372 V412 Q640 428 624 428 H436 Q420 428 420 444 V472', 'c-line', 'stroke-width="9"'),
        Pa('M640 372 V412 Q640 428 656 428 H844 Q860 428 860 444 V472', 'c-line', 'stroke-width="9"'),
        R(520, 112, 240, 92, 22, 'c-ink'), R(572, 148, 136, 20, 10, 'c-on-ink'),
        R(470, 262, 340, 110, 24, 'c-accent'), R(532, 296, 216, 22, 11, 'c-on-accent'), R(576, 332, 128, 14, 7, 'c-on-accent', 'opacity="0.7"'),
        R(290, 472, 260, 104, 22, 'c-card', 'stroke-width="5"'), bars(338, 502, 164),
        R(730, 472, 260, 104, 22, 'c-card', 'stroke-width="5"'), bars(778, 502, 164),
        Ci(1002, 470, 36, 'c-ok'), Pa('M986 470 L998 483 L1020 458', 'c-on-ok-line', 'stroke-width="8"'),
    )


def cover_owl():
    """Con cú (Cú-AI) lớn giữa khung, quanh là các bong bóng trao đổi."""
    def bubble(x, y, w, h, tail):
        # Bong bóng + đuôi là MỘT đường khép kín (không ghép hai hình -> không hở mối nối).
        r, tx = 30, x + (w - 60 if tail == 'r' else 60)
        tip = tx + (30 if tail == 'r' else -30)
        d = (f'M{x + r} {y} H{x + w - r} Q{x + w} {y} {x + w} {y + r} V{y + h - r} Q{x + w} {y + h} {x + w - r} {y + h} '
             f'H{tx + 20} L{tip} {y + h + 36} L{tx - 20} {y + h} H{x + r} Q{x} {y + h} {x} {y + h - r} V{y + r} Q{x} {y} {x + r} {y} Z')
        return Pa(d, 'c-card', 'stroke-width="5"') + bars(x + 40, y + 34, w - 80, h=18, gap=14)
    return cover(
        bubble(110, 130, 250, 118, 'r'), bubble(920, 190, 250, 118, 'l'),
        bubble(90, 430, 220, 110, 'r'), bubble(970, 440, 220, 110, 'l'),
        Pa('M478 214 L452 76 L592 150 Z', 'c-ink'), Pa('M802 214 L828 76 L688 150 Z', 'c-ink'),
        f'<ellipse class="c-ink" cx="640" cy="402" rx="214" ry="252" {_fb("c-ink")}/>',
        f'<ellipse class="c-accent" cx="640" cy="508" rx="118" ry="124" {_fb("c-accent")}/>',
        Ci(563, 300, 80, 'c-on-ink'), Ci(717, 300, 80, 'c-on-ink'),
        Ci(574, 306, 35, 'c-ink'), Ci(706, 306, 35, 'c-ink'), Ci(586, 294, 11, 'c-on-ink'), Ci(718, 294, 11, 'c-on-ink'),
        Pa('M612 344 L668 344 L640 384 Z', 'c-accent'),
    )


def cover_gates():
    """Một mốc giờ đi qua hai cổng dịch (JVM rồi JDBC) trên một trục thời gian."""
    def gate(cx, line, tint):
        arch = f'M{cx - 112} 540 V330 A112 112 0 0 1 {cx + 112} 330 V540'
        return (Pa(arch + ' Z', tint) + Pa(arch, line, 'stroke-width="15"')
                + Ci(cx, 206, 58, 'c-card c-ink-stroke', 'stroke-width="9"') + Pa(f'M{cx} 206 V168 M{cx} 206 L{cx + 26} 222', 'c-ink-line', 'stroke-width="9"'))
    return cover(
        gate(450, 'c-accent-line', 'c-tint'), gate(830, 'c-ink-line', 'c-tint-ink'),
        Pa('M228 430 H1004', 'c-line', 'stroke-width="9"'),
        R(70, 386, 160, 88, 44, 'c-card', 'stroke-width="5"'), R(108, 420, 84, 20, 10, 'c-soft'),
        R(1004, 386, 160, 88, 44, 'c-card c-ok-stroke', 'stroke-width="7"'), R(1042, 420, 84, 20, 10, 'c-soft'),
        Ci(1160, 380, 30, 'c-ok'), Pa('M1146 380 L1156 391 L1175 369', 'c-on-ok-line', 'stroke-width="7"'),
    )


def cover_api():
    """Bản hợp đồng API bị hai má kẹp TDD siết lại, chấm đỏ "red test" ở góc."""
    def plate(y, slot_y):
        return (R(330, y, 620, 172, 28, 'c-ink') + R(440, slot_y, 400, 12, 6, 'c-on-ink', 'opacity="0.28"')
                + Ci(384, y + 86, 13, 'c-on-ink', 'opacity="0.5"') + Ci(896, y + 86, 13, 'c-on-ink', 'opacity="0.5"'))
    return cover(
        R(560, 78, 160, 60, 18, 'c-ink'), plate(112, 152), plate(436, 556),
        R(350, 292, 580, 136, 18, 'c-card', 'stroke-width="5"'),
        f'<text class="c-word" x="640" y="404" text-anchor="middle" font-size="124" font-weight="700" letter-spacing="14" fill="{ACCENT}">API</text>',
        Ci(1016, 606, 44, 'c-accent'), Ci(1016, 606, 16, 'c-on-accent'),
    )


NOTE_DIR = '2026-10-08-toi-uu-harness-doi-ai-agent'
FILES = {
    f'{NOTE_DIR}/1-so-do-doi-agent.svg': d1, f'{NOTE_DIR}/2-mot-tang-chay-test.svg': d2, f'{NOTE_DIR}/3-ngan-sach-test.svg': d3,
    f'{NOTE_DIR}/4-chuong-khong-ai-nghe.svg': d4, f'{NOTE_DIR}/5-pkill-n.svg': d5, f'{NOTE_DIR}/6-merge-chua-phai-chay.svg': d6,
    'bia-toi-uu-harness.svg': cover_harness, 'bia-cu-ai-hop-nhom.svg': cover_owl,
    'bia-hai-cong-dich.svg': cover_gates, 'bia-mint-api.svg': cover_api,
}

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1])
    for name, fn in FILES.items():
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        (out / name).write_text(fn(), encoding='utf-8')
        print(f'wrote {out / name}')
