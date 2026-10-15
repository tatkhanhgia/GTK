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


NOTE_DIR = '2026-10-08-toi-uu-harness-doi-ai-agent'
CI_DIR = '2026-10-15-luong-ci-cd-gopaperless-tu-merge-den-war-live'
FILES = {
    f'{NOTE_DIR}/1-so-do-doi-agent.svg': d1, f'{NOTE_DIR}/2-mot-tang-chay-test.svg': d2, f'{NOTE_DIR}/3-ngan-sach-test.svg': d3,
    f'{NOTE_DIR}/4-chuong-khong-ai-nghe.svg': d4, f'{NOTE_DIR}/5-pkill-n.svg': d5, f'{NOTE_DIR}/6-merge-chua-phai-chay.svg': d6,
    f'{CI_DIR}/1-ba-nhanh-ba-duong.svg': c1, f'{CI_DIR}/2-cong-tac-ci-runner.svg': c2, f'{CI_DIR}/3-nam-buoc-war-live.svg': c3,
    f'{CI_DIR}/4-workflow-theo-nhanh.svg': c4, f'{CI_DIR}/5-bon-file-vendor.svg': c5, f'{CI_DIR}/6-script-doc-mot-commit.svg': c6,
}

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1])
    for name, fn in FILES.items():
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        (out / name).write_text(fn(), encoding='utf-8')
        print(f'wrote {out / name}')
