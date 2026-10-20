#!/usr/bin/env python3
"""Sinh hình minh hoạ SVG cho bài viết theo một bộ quy tắc chung ("hình dựng bằng code của trang").

Mỗi phần tử mang TÊN LỚP (d-box, d-line, d-title...) để CSS của trang phủ font, màu, chế độ
tối và hiệu ứng vẽ dần khi hình được nhúng thẳng vào trang lúc build (src/lib/
remark-inline-diagrams.mjs nhận diện bằng thuộc tính data-diagram). Kèm thuộc tính màu/font dự
phòng để file vẫn xem được trong Obsidian hay khi mở riêng.

Quy tắc: khung rộng 1200, lưới 8px, nét 1.5px, bo 10px, một màu nhấn, chú thích nhỏ ở đầu
thay cho tiêu đề lớn, đường nối vuông góc bo góc. Nhóm d-step = một bước xuất hiện.

Chạy:  python3 scripts/make-diagrams.py <thư mục Knowledge của vault>
(hình ghi vào thư mục con trùng tên bài). Ảnh bìa không sinh ở đây: xem skill gtk-blog-publish.
"""
import math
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


# ================================================================ Bài: luồng CI/CD GoPaperless
# ---------------------------------------------------------------- c1. Ba nhánh, ba đường
def c1():
    rows = [
        (0, 'push dev', ['Build + test', 'deploy-self-hosted.yml'], ['Deploy prddev', 'tự động'], 'ok', None),
        (120, 'push prd', ['Build + test', 'deploy-self-hosted.yml'], ['Deploy prd', 'có thể chờ duyệt tay'], 'warn', None),
        (240, 'push master', ['Build + test', 'ci-linux.yml + config live'], ['Release vX.Y.Z', 'gắn file WAR'], 'accent',
         ['Máy live', 'tải WAR, cài tay']),
    ]
    parts = []
    for y, src, mid, out, kind, last in rows:
        cy = y + 36
        parts += [box(40, y, 200, 72, 'dark', [src]), edge([(240, cy), (296, cy)]),
                  box(300, y, 280, 72, 'plain', mid), edge([(580, cy), (636, cy)], 'ok' if kind == 'ok' else 'plain'),
                  box(640, y, 240, 72, kind, out)]
        if last:
            parts += [edge([(880, cy), (936, cy)], dashed=True), box(940, y, 220, 72, 'plain', last)]
    parts.append(step(text(40, 352, 'PR vào dev hoặc master: chỉ chạy kiểm tra, build và test, không giao gì đi đâu.', 'd-note', 15, MUTED, anchor='start')))
    return svg(360, 'Ba nhánh, ba đường đi khác nhau', nl(*parts))


# ---------------------------------------------------------------- c2. Công tắc CI_RUNNER
def c2():
    return svg(232, 'Một biến của repo quyết định job chạy ở đâu', nl(
        box(450, 0, 300, 64, 'dark', ['Biến CI_RUNNER', 'đặt trong cài đặt repo']),
        edge([(600, 64), (600, 96), (310, 96), (310, 132)], label=(455, 101, 'bỏ trống')),
        edge([(600, 64), (600, 96), (890, 96), (890, 132)], 'ok', label=(745, 101, 'self-hosted')),
        box(100, 136, 420, 96, 'plain', ['Máy ubuntu của GitHub', 'build + test được, không deploy', 'WAR không có config live']),
        box(680, 136, 420, 96, 'ok', ['Máy Windows ở công ty', 'với tới mạng nội bộ nên deploy được', 'WAR của master có config live']),
    ))


# ---------------------------------------------------------------- c3. Năm bước làm ra WAR live
def c3():
    steps = [(40, 'accent', ['1. Cài config', 'từ máy runner', 'đặt env=live']), (270, 'plain', ['2. Build lại WAR', 'config nằm trong WAR']),
             (500, 'plain', ['3. Kiểm WAR', 'so từng byte, env', 'danh sách jar']), (730, 'ok', ['4. Tạo release', 'gắn WAR + .sha256']),
             (960, 'plain', ['5. Xoá config', 'khỏi máy runner'])]
    parts = [box(x, 0, 200, 88, kind, lines) for x, kind, lines in steps]
    parts += [edge([(x + 200, 44), (x + 226, 44)], 'ok') for x, _, _ in steps[:-1]]
    parts += [edge([(600, 88), (600, 148)], 'accent', label=(600, 124, 'sai một chỗ')),
              box(380, 152, 440, 56, 'bad', ['Dừng ngay, không có release nào']),
              edge([(820, 180), (1060, 180), (1060, 92)], dashed=True, label=(940, 185, 'vẫn chạy'))]
    return svg(212, 'Push master: năm bước làm ra file WAR live', nl(*parts))


# ---------------------------------------------------------------- c4. Bẫy 1: workflow theo nhánh
def c4():
    dots = [(200, '25/9', FG, 'dark'), (470, '28/9', '#8A8278', 'mute'), (1000, '14/10', ACCENT, 'ok')]
    axis = step(rule(100, 108, 1100, 108, 'axis', width=2, col='#B9AE9F'),
                rule(470, 108, 1000, 108, 'gap', width=3, col=ACCENT),
                ''.join(f'<circle class="d-dot d-dot--{k}" cx="{x}" cy="108" r="7" fill="{c}"/>' + text(x, 138, s, 'd-label', 14, MUTED, mono=True) for x, s, c, k in dots))
    return svg(280, 'Tính năng có trên dev, nhưng master chưa từng nhận', nl(
        box(80, 0, 240, 68, 'dark', ['dev → master lần cuối', 'release v3.0.0']),
        box(350, 0, 240, 68, 'plain', ['dev thêm flow mới', 'WAR có config live']),
        box(860, 0, 280, 68, 'bad', ['Push master', 'vẫn chạy workflow cũ']),
        axis,
        box(300, 164, 600, 56, 'ok', ['Sửa: một PR riêng đưa phần CI sang master trước']),
        step(text(600, 268, 'GitHub luôn chạy file workflow nằm trong chính commit được push.', 'd-note', 16, FG)),
    ))


# ---------------------------------------------------------------- c5. Bẫy 2: bốn chỗ phải sửa
def c5():
    files = [(40, ['pom.xml', 'phiên bản thư viện'], 'plain'), (330, ['ci-linux.yml', 'tên bundle + sha256'], 'plain'),
             (620, ['vendor-libs.sha256', 'hash từng jar'], 'plain'), (910, ['expected-war-libs.txt', 'danh sách jar trong WAR'], 'warn')]
    parts = [box(400, 0, 400, 56, 'accent', ['Đổi SDK TBS 2.1.0 → 2.3.0'])]
    parts += [edge([(600, 56), (600, 88), (x + 125, 88), (x + 125, 116)]) for x, _, _ in files]
    parts += [box(x, 120, 250, 72, kind, lines) for x, lines, kind in files]
    parts.append(step(text(1160, 228, 'Quên file này: build và test vẫn xanh, chỉ bước kiểm WAR đỏ.', 'd-sub d-sub--accent', 15, ACCENT_TEXT, anchor='end')))
    return svg(236, 'Đổi một thư viện vendor: bốn file phải đổi cùng lúc', nl(*parts))


# ---------------------------------------------------------------- c6. Bẫy 4: script chỉ đọc 1 commit
def c6():
    recs = [('Merge pull request #229 …\\0', 'plain', 'tiêu đề: Merge pull request #229'),
            ('\\nfix(ci): count every commit …\\0', 'bad', 'tiêu đề: (rỗng)'),
            ('\\nfeat(billing): send TBS …\\0', 'bad', 'tiêu đề: (rỗng)')]
    parts = [tag(40, 14, 'GIT LOG TRẢ VỀ', 'accent'), tag(720, 14, 'SCRIPT ĐỌC RA', 'accent')]
    for i, (raw, kind, read) in enumerate(recs):
        y = 32 + i * 64
        parts += [box(40, y, 560, 48, 'dark', [raw], mono_lines=True), edge([(600, y + 24), (716, y + 24)]),
                  box(720, y, 440, 48, kind, [read])]
    parts += [edge([(940, 208), (940, 236)], 'accent'),
              box(720, 240, 440, 56, 'bad', ['Kết luận: không release, không WAR']),
              box(40, 240, 560, 56, 'ok', ['Sửa: bỏ \\n ở đầu mỗi bản ghi → ra v3.1.0']),
              step(text(40, 332, '\\0 là ký tự ngăn bản ghi; \\n là dấu xuống dòng git chèn thêm trước mỗi bản ghi sau.', 'd-note', 15, MUTED, anchor='start'))]
    return svg(340, 'Script tính phiên bản chỉ thấy commit trên cùng', nl(*parts))


# ================================================================ Bài: ELK trên PC công ty
# ---------------------------------------------------------------- e1. Đường đi của một dòng log
def e1():
    return svg(300, 'Đường đi của một dòng log: từ máy chủ prd tới màn hình tìm kiếm', nl(
        step(f'<rect class="d-shape" x="20" y="-12" width="520" height="96" rx="12" fill="none" stroke="{BORDER}" stroke-width="1.5" stroke-dasharray="6 5"/>'),
        tag(32, 100, 'PHÍA MÁY CHỦ PRD · CHỈ BỊ ĐỌC', 'accent'),
        box(40, 0, 200, 72, 'dark', ['Máy chủ prd', 'file log ứng dụng']),
        edge([(240, 36), (296, 36)]),
        box(300, 0, 220, 72, 'plain', ['Cổng SFTP chỉ đọc', 'khoá riêng, không shell']),
        edge([(520, 36), (596, 36)], 'ok', label=(558, 22, 'VPN')),
        box(600, 0, 240, 72, 'accent', ['Collector (WSL)', '30 giây/lượt, có checkpoint']),
        edge([(840, 36), (896, 36)]),
        box(900, 0, 260, 72, 'plain', ['Spool trên đĩa PC', 'bản tạm, ghi bền']),
        edge([(1030, 72), (1030, 112), (140, 112), (140, 136)]),
        box(40, 140, 200, 72, 'plain', ['Filebeat', 'đọc spool, gửi đi']),
        edge([(240, 176), (296, 176)]),
        box(300, 140, 240, 72, 'accent', ['Logstash', 'tách field, che dữ liệu, hàng đợi']),
        edge([(540, 176), (596, 176)]),
        box(600, 140, 240, 72, 'plain', ['Elasticsearch', 'lưu và lập chỉ mục, 7 ngày']),
        edge([(840, 176), (896, 176)], 'ok'),
        box(900, 140, 260, 72, 'ok', ['Kibana', 'màn hình tìm kiếm']),
        step(text(40, 256, 'Từ collector trở đi mọi thứ nằm trên PC công ty (WSL + Docker). MacBook chỉ mở Kibana để xem, không nằm trên đường thu.', 'd-note', 15, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- e2. Đẩy hay kéo
def e2():
    return svg(260, 'Hai chiều đã thử: prd đẩy ra PC, hay PC kéo từ prd', nl(
        tag(60, 14, 'ĐẨY (PUSH)', 'accent'),
        box(60, 36, 200, 64, 'dark', ['Máy chủ prd']),
        edge([(260, 68), (336, 68)], dashed=True, label=(298, 54, 'bị chặn')),
        box(340, 36, 220, 64, 'plain', ['PC công ty']),
        box(60, 132, 500, 72, 'bad', ['Không đi được ở tầng mạng', 'và cũng không muốn cài thêm gì trên prd']),
        tag(640, 14, 'KÉO (PULL)', 'ok'),
        box(640, 36, 220, 64, 'accent', ['PC công ty']),
        edge([(860, 68), (936, 68)], 'ok', label=(898, 22, 'VPN + SSH')),
        box(940, 36, 200, 64, 'dark', ['Máy chủ prd']),
        box(640, 132, 500, 72, 'ok', ['PC chủ động kéo, prd chỉ bị đọc', 'tài khoản chỉ đọc, không shell, giới hạn thư mục']),
        step(text(600, 248, 'Chốt chiều kéo sau khi thử cả hai chiều bằng lệnh thật, không chốt trên giấy.', 'd-note', 15, MUTED)),
    ))


# ---------------------------------------------------------------- e3. Ghi bền trước, ghi nhớ sau
def e3():
    steps = [(40, 'plain', ['1. Đọc phần mới', 'từ file log trên prd']), (340, 'accent', ['2. Ghi vào spool', 'ép xuống đĩa xong mới tính']),
             (640, 'plain', ['3. Cập nhật checkpoint', '“đã lấy tới byte này”']), (940, 'plain', ['4. Nghỉ 30 giây', 'rồi lặp lại'])]
    parts = [box(x, 0, 220, 80, kind, lines) for x, kind, lines in steps]
    parts += [edge([(x + 220, 40), (x + 296, 40)], 'ok') for x, _, _ in steps[:-1]]
    parts += [edge([(560, 80), (560, 132)], 'accent', label=(560, 110, 'sập ở đây?')),
              box(300, 136, 560, 72, 'ok', ['Lần sau đọc lại từ checkpoint cũ', 'dòng trùng bị Elasticsearch loại theo mã sự kiện, không mất dòng nào']),
              box(40, 236, 1120, 56, 'warn', ['Chuyện thật 18/09: collector sập liên tục 64 phút, checkpoint đứng yên, vá xong tự bù đủ log của 64 phút đó.'])]
    return svg(296, 'Một vòng lấy log: ghi bền trước, ghi nhớ tiến độ sau', nl(*parts))


# ---------------------------------------------------------------- e4. Ba nơi, ba luật dọn
def e4():
    conds = [(300, 'file đã đóng', 'không còn ai ghi thêm'), (560, 'ES xác nhận đủ từng ID', 'hỏi bằng tài khoản chỉ đọc'), (820, 'đã quá 1 giờ', 'kể từ lúc đóng')]
    parts = [box(40, 0, 220, 96, 'dark', ['Trên máy chủ prd', 'không bao giờ xoá', 'collector chỉ có quyền đọc']),
             box(300, 0, 560, 96, 'accent', ['Spool trên PC', 'chỉ xoá khi đủ cả ba điều kiện']),
             box(900, 0, 260, 96, 'plain', ['Elasticsearch', 'mỗi ngày một index mới', 'quá 7 ngày xoá cả cụm'])]
    for x, a, b in conds:
        parts += [edge([(x + 80, 96), (x + 80, 128)], 'accent'), box(x - 20, 132, 220, 64, 'warn', [a, b])]
    parts += [step(text(40, 244, 'Elasticsearch không trả lời chắc chắn thì giữ file lại. Không suy “đã đủ” từ tổng số dòng hay từ offset lớn nhất.', 'd-note', 15, MUTED, anchor='start'))]
    return svg(252, 'Ba nơi giữ dữ liệu, ba luật dọn khác nhau', nl(*parts))


# ---------------------------------------------------------------- e5. Cái gì lộ ra ngoài
def e5():
    inner = [(40, ['Elasticsearch :9200', 'chỉ trong WSL']), (340, ['Logstash :5044 / :5045', 'chỉ trong WSL']), (640, ['Collector + spool', 'chỉ trong WSL'])]
    parts = [step(f'<rect class="d-shape" x="20" y="-12" width="1160" height="176" rx="12" fill="none" stroke="{BORDER}" stroke-width="1.5" stroke-dasharray="6 5"/>'),
             tag(32, 180, 'BÊN TRONG PC CÔNG TY', 'ok')]
    parts += [box(x, 0, 260, 64, 'dark', lines) for x, lines in inner]
    parts += [box(940, 0, 220, 64, 'ok', ['Kibana :5601', 'có đăng nhập']),
              edge([(1050, 64), (1050, 96)], 'ok'),
              box(900, 100, 260, 52, 'ok', ['đường hầm ra Internet']),
              edge([(1050, 152), (1050, 216)], 'ok', label=(1050, 190, 'chỉ cổng này')),
              box(900, 220, 260, 56, 'accent', ['Người xem, ở bất kỳ đâu']),
              box(40, 212, 760, 64, 'warn', ['Nợ đang treo: Elasticsearch và Kibana trong WSL chưa bật lớp bảo mật riêng', 'lớp chắn hiện tại là đăng nhập Kibana và việc chỉ mở một cổng'])]
    return svg(280, 'Chỉ một cổng được mở ra ngoài', nl(*parts))


# ---------------------------------------------------------------- e6. Hai ngày đầu chạy thật
def e6():
    dots = [(140, '17/09 12:05', FG, 'dark'), (400, '17/09 18:00', '#8A8278', 'mute'), (640, '18/09 10:41', ACCENT, 'ok'), (860, '18/09 11:38', ACCENT, 'ok'), (1080, '18/09 11:45', OK, 'ok')]
    axis = step(rule(80, 150, 1140, 150, 'axis', width=2, col='#B9AE9F'),
                rule(640, 150, 1080, 150, 'gap', width=3, col=ACCENT),
                ''.join(f'<circle class="d-dot d-dot--{k}" cx="{x}" cy="150" r="7" fill="{c}"/>' + text(x, 180, s, 'd-label', 14, MUTED, mono=True) for x, s, c, k in dots))
    return svg(320, 'Hai ngày đầu chạy thật: hai lỗi, hai cách phát hiện', nl(
        box(40, 0, 220, 110, 'bad', ['Sửa bộ tách field', '75.436 dòng cũ bị', 'đánh dấu tách hỏng']),
        edge([(140, 110), (140, 142)]),
        box(300, 20, 220, 72, 'plain', ['Bật thêm luồng', 'services']),
        edge([(400, 92), (400, 142)]),
        box(540, 0, 220, 110, 'bad', ['Luồng im lặng', 'collector sập và', 'tự khởi động lại 653 lần']),
        edge([(640, 110), (640, 142)]),
        box(780, 20, 180, 72, 'warn', ['Có người để ý', 'ES không có dòng mới']),
        edge([(860, 92), (860, 142)]),
        box(980, 0, 200, 110, 'ok', ['Vá 2 dòng', 'khởi động lại', 'tự bù 64 phút log']),
        edge([(1080, 110), (1080, 142)], 'ok'),
        axis,
        box(40, 212, 1120, 60, 'warn', ['Bài học: báo cáo “0 lỗi” lần đầu đã đếm nhầm nhãn lỗi, và một lỗi ngủ 24 giờ mới nổ vì nó chỉ chạy khi có file đủ tuổi để dọn.']),
        step(text(600, 308, 'Giờ Việt Nam. Lỗi thứ hai không ai nhận cảnh báo, chỉ thấy khi có người mở Kibana.', 'd-note', 15, MUTED)),
    ))


NOTE_DIR = '2026-10-08-toi-uu-harness-doi-ai-agent'
CI_DIR = '2026-10-15-luong-ci-cd-gopaperless-tu-merge-den-war-live'
ELK_DIR = '2026-10-15-elk-pc-cong-ty-doc-log-production'

# ---------------------------------------------------------------- SỔ ANTI-PATTERN: 1. Trước / sau: reviewer đọc gì
AP_DIR = '2026-10-16-so-anti-pattern-tu-phinh-thanh-rulebook'


def a1():
    return svg(392, 'Reviewer AI nhận gì trước mỗi PR', nl(
        tag(60, 14, 'TRƯỚC', 'accent'),
        box(60, 44, 150, 60, 'plain', ['PR', '16 file sửa']),
        edge([(210, 74), (300, 74)]),
        box(300, 36, 240, 76, 'bad', ['Cả sổ', '940 dòng · 41 mục']),
        edge([(540, 74), (630, 74)], 'accent', label=(585, 60, 'nạp hết')),
        box(630, 44, 200, 60, 'plain', ['Reviewer AI', 'tự lọc trong đầu']),
        text(870, 80, '≈ 50 nghìn ký tự', 'd-big d-big--accent', 20, ACCENT_TEXT, 700, anchor='start'),
        rule(60, 140, 1140, 140),
        tag(60, 176, 'SAU', 'ok'),
        box(60, 206, 150, 60, 'plain', ['PR', '16 file sửa']),
        edge([(210, 236), (300, 236)]),
        box(300, 198, 240, 76, 'plain', ['Script nhắc', 'so file PR với paths']),
        edge([(420, 198), (420, 180), (700, 180), (700, 198)], dashed=True, label=(560, 174, 'đọc index 480 dòng')),
        edge([(540, 236), (630, 236)], 'ok', label=(585, 222, '4 mục khớp')),
        box(630, 206, 200, 60, 'ok', ['Reviewer AI', 'đọc đúng 4 mục']),
        edge([(830, 236), (900, 236)], dashed=True, label=(865, 222, 'khi cần')),
        box(900, 198, 240, 76, 'warn', ['File kể chuyện', 'một file mỗi mục, mở khi nhắc']),
        text(60, 330, 'Số liệu đo trên file của một PR thật: 41 mục trong sổ, 4 mục khớp paths sau khi thu hẹp glob.', 'd-note', 15, MUTED, anchor='start'),
    ))


# ---------------------------------------------------------------- SỔ ANTI-PATTERN: 2. Vòng đời một mục
def a2():
    return svg(420, 'Một finding đi đâu sau khi review nêu nó', nl(
        box(60, 120, 200, 64, 'plain', ['Finding trên PR', 'người, bot, CI, peer']),
        edge([(260, 152), (340, 152)]),
        box(340, 104, 260, 96, 'warn', ['Cổng nhập', '1. đã tới review?', '2. là lớp, không phải ca?']),
        edge([(470, 200), (470, 260), (340, 260)], label=(560, 236, 'không')),
        box(120, 236, 220, 56, 'plain', ['Kể trong PR', 'không ghi sổ']),
        edge([(600, 152), (690, 152)], 'ok', label=(645, 138, 'đủ cả hai')),
        box(690, 104, 240, 96, 'ok', ['Mục trong sổ', 'index ≈ 10 dòng', '+ file kể chuyện']),
        edge([(930, 152), (1010, 152)]),
        box(1010, 120, 130, 64, 'accent', ['CI nhắc', 'PR chạm paths']),
        edge([(810, 200), (810, 300)], dashed=True, label=(900, 250, 'mỗi ~10 PR: quét')),
        box(700, 304, 220, 60, 'dark', ['Người chủ sổ', 'thăng, giữ, hay loại']),
        edge([(920, 334), (1010, 334)], 'ok'),
        box(1010, 304, 130, 60, 'ok', ['Gate', 'test / lint']),
        edge([(700, 334), (610, 334)]),
        box(400, 304, 210, 60, 'plain', ['Lưu trữ', 'nguyên bản + lý do']),
        text(60, 398, 'Loại khi: ca đã bị thay thế, mục tự nhận không có cách kiểm máy, hoặc 30 ngày không có thiết kế gate.', 'd-note', 15, MUTED, anchor='start'),
    ))

# ================================================================ Bài: một repo, sáu harness
MH_DIR = '2026-10-20-mot-repo-sau-harness-gopaperless'


# ---------------------------------------------------------------- h1. Agent theo công cụ
def h1():
    x0, px = 260, 760 / 1150
    rows = [('Claude Code', 1150, 'bad'), ('Codex', 224, 'info'), ('Pi', 91, 'info'),
            ('Cursor', 11, 'mute'), ('Grok', 4, 'mute'), ('OpenCode', 1, 'mute')]
    parts = []
    for i, (name, n, kind) in enumerate(rows):
        y = i * 44
        w = max(4, round(n * px))
        parts.append(step(text(240, y + 21, name, 'd-row', 16, FG, 600, anchor='end'), bar(x0, y, w, 30, kind),
                          text(x0 + w + 12, y + 21, f'{n:,}'.replace(',', '.'), 'd-title', 16, FG, 600, anchor='start')))
    parts.append(step(text(40, 292, '528 agent trong số này làm việc ở repo GoPaperless. Đếm từ dữ liệu Paseo, 17/08 tới 20/10/2026.', 'd-note', 15, MUTED, anchor='start')))
    return svg(300, '1.481 agent đã chạy trên máy, chia theo công cụ', nl(*parts))


# ---------------------------------------------------------------- h2. Dòng thời gian của harness
def h2():
    ev = [('05/2026', ['Thêm Codex', 'chép nguyên bộ skill'], 'plain'), ('12/08', ['Grok vào', 'bộ cấu hình thứ ba'], 'plain'),
          ('17/08', ['ADR-0013', 'ba nguồn, adapter mỏng'], 'accent'), ('21/08', ['Khối khởi động', 'sinh tự động'], 'plain'),
          ('24/08', ['Skill thành symlink', 'gỡ ClaudeKit'], 'plain'), ('28/08', ['Luật thành con trỏ', '10.380 → 5.945 token'], 'ok'),
          ('16/10', ['Nạp tool khi cần', 'giới hạn danh sách skill'], 'plain'), ('19/10', ['GitNexus lên trước', '5/363 phiên từng dùng'], 'warn')]
    cxs = [152 + i * 128 for i in range(len(ev))]
    parts = [step(rule(40, 150, 1160, 150, 'axis', width=2, col='#B9AE9F'), rule(cxs[2], 150, cxs[5], 150, 'gap', width=3, col=ACCENT))]
    for i, ((date, lines, kind), cx) in enumerate(zip(ev, cxs)):
        dot = f'<circle class="d-dot d-dot--{"ok" if kind != "plain" else "dark"}" cx="{cx}" cy="150" r="7" fill="{ACCENT if kind == "accent" else FG}"/>'
        if i % 2 == 0:
            parts += [box(cx - 120, 0, 240, 76, kind, lines), edge([(cx, 76), (cx, 142)], head=False),
                      step(dot, text(cx, 180, date, 'd-label', 14, MUTED, mono=True))]
        else:
            parts += [box(cx - 120, 224, 240, 76, kind, lines), edge([(cx, 158), (cx, 224)], head=False),
                      step(dot, text(cx, 132, date, 'd-label', 14, MUTED, mono=True))]
    parts.append(step(text(40, 336, 'Đoạn đỏ trên trục: mười một ngày tháng 8 dựng lại harness. Khoảng cách trên trục không theo tỉ lệ thời gian.', 'd-note', 15, MUTED, anchor='start')))
    return svg(344, 'Từ chép tay sang một nguồn chân lý', nl(*parts))


# ---------------------------------------------------------------- h3. Ba nguồn, sáu adapter
def h3():
    srcs = [(60, ['Bộ nhớ dự án', 'docs/ai-memory · 18 ADR']), (440, ['Skill dùng chung', '.agents/skills · 22 skill']),
            (820, ['Lõi kiểm code', 'hooks/core · 59 luật'])]
    ads = [('Claude Code', 'CLAUDE.md', 'plain', '5 hook'), ('Codex', 'AGENTS.md', 'plain', '4 hook'),
           ('Grok', '.grok/', 'plain', '1 hook qua cầu'), ('OpenCode', 'opencode.json', 'plain', '1 plugin'),
           ('Pi', 'AGENTS.md', 'warn', 'chưa có hook'), ('Cursor', 'rule → AGENTS.md', 'plain', 'theo luật Codex')]
    parts = [tag(40, 10, 'VIẾT MỘT LẦN', 'accent')]
    parts += [box(x, 24, 320, 80, 'dark', lines) for x, lines in srcs]
    parts += [edge([(x + 160, 104), (x + 160, 150)], head=False) for x, _ in srcs]
    cxs = [140 + i * 184 for i in range(6)]
    parts.append(edge([(cxs[0], 150), (cxs[-1], 150)], head=False))
    parts += [edge([(cx, 150), (cx, 196)]) for cx in cxs]
    for cx, (name, entry, kind, hook) in zip(cxs, ads):
        parts += [box(cx - 85, 200, 170, 72, kind, [name, entry]),
                  step(text(cx, 300, hook, f'd-sub{" d-sub--accent" if kind == "warn" else ""}', 15, ACCENT_TEXT if kind == 'warn' else MUTED))]
    parts.append(step(text(40, 340, 'Sửa một luật ở hàng trên, cả sáu công cụ cùng thấy. Hàng dưới chỉ giữ phần riêng của công cụ, cộng con trỏ về hàng trên.', 'd-note', 15, MUTED, anchor='start')))
    return svg(348, 'Ba nguồn chân lý, sáu adapter mỏng', nl(*parts))


# ---------------------------------------------------------------- h4. Bốn lớp cổng
def h4():
    gates = [(196, ['1. Hook lúc sửa', 'chặn ngay trong phiên']), (442, ['2. Pre-commit', 'kiểm thứ sắp commit']),
             (688, ['3. CI', 'kiểm lại toàn bộ']), (934, ['4. AI review', 'chỉ đọc mục khớp PR'])]
    parts = [box(30, 0, 130, 72, 'dark', ['Agent', 'sửa một file']), edge([(160, 36), (192, 36)])]
    parts += [box(x, 0, 210, 72, 'accent' if i == 0 else 'plain', lines) for i, (x, lines) in enumerate(gates)]
    parts += [edge([(x + 210, 36), (x + 242, 36)]) for x, _ in gates[:-1]]
    unders = [(196, 'bad', ['Lách bằng shell?', 'cũng bị chặn']), (442, 'plain', ['Sửa luật chung?', 'kiểm khối khởi động']),
              (688, 'ok', ['Hôm nay', 'lệch 0/3 · sai 0/23'])]
    for x, kind, lines in unders:
        parts += [edge([(x + 105, 72), (x + 105, 146)], dashed=True), box(x, 150, 210, 64, kind, lines)]
    parts += [edge([(1039, 72), (1039, 146)], 'ok'), box(934, 150, 210, 64, 'ok', ['PR chờ người merge'])]
    parts.append(step(text(40, 252, 'Pi chưa có hook lúc sửa, nhưng code của nó vẫn phải qua cổng 2, 3 và 4 như mọi công cụ khác.', 'd-note', 15, MUTED, anchor='start')))
    return svg(260, 'Một lần sửa code đi qua bốn lớp cổng', nl(*parts))


# ---------------------------------------------------------------- h5. Cắt ngữ cảnh luôn-nạp
def h5():
    x0, full = 300, 700
    rows = [('CLAUDE.md', 426, 147, 'dòng', '−65%'), ('Bộ luật của Claude', 1972, 470, 'dòng', '−76%'),
            ('Token luật luôn-nạp', 10380, 5945, 'token', '−43%'), ('Khởi động Codex', 11606, 0, 'ký tự', '−100%')]
    fmt = lambda n: f'{n:,}'.replace(',', '.')
    parts = []
    for i, (name, before, after, unit, pct) in enumerate(rows):
        y = i * 84
        aw = max(4, round(after / before * full))
        parts.append(step(text(280, y + 35, name, 'd-row', 16, FG, 600, anchor='end'),
                          bar(x0, y, full, 26, 'mute', f'{fmt(before)} {unit}')))
        parts.append(step(bar(x0, y + 32, aw, 26, 'ok'),
                          text(x0 + aw + 12, y + 51, f'{fmt(after)} {unit}', 'd-title', 15, OK_TEXT, 600, anchor='start'),
                          text(1160, y + 40, pct, 'd-big d-big--ok', 20, OK_TEXT, 700, anchor='end')))
    parts.append(step(text(40, 352, 'Thanh xám là trước, thanh xanh là sau. Mỗi cặp vẽ theo thang riêng của nó.', 'd-note', 15, MUTED, anchor='start')))
    return svg(360, 'Ngữ cảnh nạp ở mọi phiên: cắt nhiều hơn thêm', nl(*parts))


# ---------------------------------------------------------------- h6. Bàn làm việc và chữ ký
def h6():
    inner = [(536, 48, 'Thư viện jar'), (708, 48, 'Cấu hình local'), (536, 128, 'Hook husky'), (708, 128, 'Danh tính bot')]
    parts = [box(40, 76, 180, 72, 'dark', ['Agent', 'nhận một việc']), edge([(220, 112), (256, 112)]),
             box(260, 76, 220, 72, 'plain', ['scripts/wt create', 'từ dev, tối đa 10']), edge([(480, 112), (516, 112)]),
             step(f'<rect class="d-shape" x="520" y="0" width="360" height="224" rx="12" fill="none" stroke="{BORDER}" stroke-width="1.5" stroke-dasharray="6 5"/>'),
             tag(536, 30, 'WORKTREE RIÊNG', 'ok')]
    parts += [box(x, y, 156, 64, 'ok' if s == 'Danh tính bot' else 'plain', [s]) for x, y, s in inner]
    parts += [box(260, 168, 220, 72, 'warn', ['Hook post-checkout', 'tạo kiểu khác vẫn nối']),
              edge([(480, 204), (516, 204)], dashed=True),
              edge([(880, 112), (916, 112)]),
              box(920, 76, 240, 72, 'plain', ['scripts/gh-bot', 'token sống khoảng 1 giờ']),
              edge([(1040, 148), (1040, 196)], 'ok'),
              box(920, 200, 240, 72, 'ok', ['PR mở bởi bot', 'CI + AI review chạy']),
              step(text(40, 304, 'Không nối thư viện và cấu hình thì worktree không build được; không nối hook thì cổng lúc commit không chạy.', 'd-note', 15, MUTED, anchor='start'))]
    return svg(312, 'Mỗi agent một bàn làm việc, một chữ ký', nl(*parts))


# ---------------------------------------------------------------- h7. Điều phối nhiều agent qua Paseo
def h7():
    peers = [(20, ['Engineer', 'GLM / DS Flash qua Pi', 'Sonnet khi phải khám phá']),
             (240, ['Reviewer', 'junior trước', 'Opus mức thấp khi rủi ro']),
             (460, ['Architect', 'Opus', 'Fable chỉ khi Opus hụt'])]
    parts = [box(450, 0, 300, 60, 'dark', ['Chủ (người)', 'quyết làm gì, vì sao']), edge([(600, 60), (600, 96)]),
             box(420, 100, 360, 68, 'accent', ['Điều phối · một phiên Claude', 'đóng khung việc, chọn đội hình']),
             edge([(600, 168), (600, 192), (345, 192), (345, 216)]),
             edge([(600, 168), (600, 192), (900, 192), (900, 216)], dashed=True, label=(760, 197, 'việc nhỏ')),
             box(215, 220, 260, 68, 'plain', ['Lead', 'chủ một việc, một worktree']),
             box(760, 220, 280, 68, 'warn', ['Lead solo', '≤ 10 file, tự làm, không Peer'])]
    for x, lines in peers:
        parts += [edge([(345, 288), (345, 312), (x + 105, 312), (x + 105, 336)]), box(x, 340, 210, 88, 'plain', lines)]
    parts += [box(700, 340, 460, 88, 'ok', ['Luật chung cho mọi tầng', 'xong thì báo bằng chuông có sẵn, không sleep', 'PR merge xong là dọn ngay trong cùng lượt']),
              step(text(40, 468, 'Tên agent theo tầng jarvis/<việc>/<vai>-<tên>, không có tầng thứ ba. Người làm không tự chấm bài của mình.', 'd-note', 15, MUTED, anchor='start'))]
    return svg(476, 'Nhiều agent, nhiều công cụ, một mặt phẳng điều phối', nl(*parts))


FILES = {
    f'{MH_DIR}/1-agent-theo-cong-cu.svg': h1, f'{MH_DIR}/2-dong-thoi-gian.svg': h2, f'{MH_DIR}/3-ba-nguon-sau-adapter.svg': h3,
    f'{MH_DIR}/4-bon-lop-cong.svg': h4, f'{MH_DIR}/5-cat-ngu-canh.svg': h5, f'{MH_DIR}/6-ban-lam-viec-chu-ky.svg': h6,
    f'{MH_DIR}/7-dieu-phoi-paseo.svg': h7,
    f'{NOTE_DIR}/1-so-do-doi-agent.svg': d1, f'{NOTE_DIR}/2-mot-tang-chay-test.svg': d2, f'{NOTE_DIR}/3-ngan-sach-test.svg': d3,
    f'{NOTE_DIR}/4-chuong-khong-ai-nghe.svg': d4, f'{NOTE_DIR}/5-pkill-n.svg': d5, f'{NOTE_DIR}/6-merge-chua-phai-chay.svg': d6,
    f'{CI_DIR}/1-ba-nhanh-ba-duong.svg': c1, f'{CI_DIR}/2-cong-tac-ci-runner.svg': c2, f'{CI_DIR}/3-nam-buoc-war-live.svg': c3,
    f'{CI_DIR}/4-workflow-theo-nhanh.svg': c4, f'{CI_DIR}/5-bon-file-vendor.svg': c5, f'{CI_DIR}/6-script-doc-mot-commit.svg': c6,
    f'{ELK_DIR}/1-duong-di-mot-dong-log.svg': e1, f'{ELK_DIR}/2-day-hay-keo.svg': e2, f'{ELK_DIR}/3-ghi-ben-truoc.svg': e3,
    f'{ELK_DIR}/4-ba-noi-ba-luat-don.svg': e4, f'{ELK_DIR}/5-mot-cong-mo-ra-ngoai.svg': e5, f'{ELK_DIR}/6-hai-ngay-dau.svg': e6,
    f'{AP_DIR}/1-truoc-sau-reviewer-doc-gi.svg': a1, f'{AP_DIR}/2-vong-doi-mot-muc.svg': a2,
}

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1])
    for name, fn in FILES.items():
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        (out / name).write_text(fn(), encoding='utf-8')
        print(f'wrote {out / name}')
