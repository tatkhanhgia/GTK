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
    inner = [(40, ['Elasticsearch :9200', 'chỉ 127.0.0.1, có đăng nhập']), (340, ['Logstash · 3 cổng nhận', 'chỉ 127.0.0.1']), (640, ['Collector + spool', 'chỉ trong WSL'])]
    parts = [step(f'<rect class="d-shape" x="20" y="-12" width="1160" height="176" rx="12" fill="none" stroke="{BORDER}" stroke-width="1.5" stroke-dasharray="6 5"/>'),
             tag(32, 180, 'BÊN TRONG PC CÔNG TY', 'ok')]
    parts += [box(x, 0, 260, 64, 'dark', lines) for x, lines in inner]
    parts += [box(940, 0, 220, 64, 'ok', ['Kibana :5601', 'có đăng nhập']),
              edge([(1050, 64), (1050, 96)], 'ok'),
              box(900, 100, 260, 52, 'ok', ['đường hầm ngrok']),
              edge([(1050, 152), (1050, 216)], 'ok', label=(1050, 190, 'chỉ cổng này')),
              box(900, 220, 260, 56, 'accent', ['Người xem, ở bất kỳ đâu']),
              box(40, 212, 760, 64, 'ok', ['Elasticsearch bật đăng nhập từ ngày đầu (16/09)', 'Kibana, Logstash, bộ dọn spool mỗi bên một tài khoản riêng'])]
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


# ---------------------------------------------------------------- e7. Một đêm: PC ngủ, log chờ
def e7():
    dots = [(120, '26/10 18:10', ACCENT, 'ok'), (400, '27/10 08:32', ACCENT, 'ok'), (640, '08:50 · 09:21', '#8A8278', 'mute'), (860, '09:38', OK, 'ok'), (1080, '09:45', OK, 'ok')]
    axis = step(rule(80, 150, 1140, 150, 'axis', width=2, col='#B9AE9F'),
                rule(120, 150, 860, 150, 'gap', width=3, col=ACCENT),
                ''.join(f'<circle class="d-dot d-dot--{k}" cx="{x}" cy="150" r="7" fill="{c}"/>' + text(x, 180, s, 'd-label', 14, MUTED, mono=True) for x, s, c, k in dots))
    return svg(320, 'Một đêm của luồng log: PC ngủ, log chờ trên prd', nl(
        box(20, 0, 200, 110, 'bad', ['PC đi ngủ', 'WSL, collector, VPN', 'cùng đứng yên']),
        edge([(120, 110), (120, 142)]),
        box(300, 0, 200, 110, 'warn', ['PC thức dậy', 'VPN không', 'tự nối lại']),
        edge([(400, 110), (400, 142)]),
        box(540, 0, 200, 110, 'plain', ['Watchdog', 'khởi động lại', 'collector 2 lần']),
        edge([(640, 110), (640, 142)]),
        box(760, 0, 200, 110, 'ok', ['Nối VPN', 'collector kéo bù', 'từ checkpoint cũ']),
        edge([(860, 110), (860, 142)], 'ok'),
        box(980, 0, 200, 110, 'ok', ['Bù xong', '15 giờ log', 'trễ còn dưới 1 phút']),
        edge([(1080, 110), (1080, 142)], 'ok'),
        axis,
        box(40, 212, 1120, 60, 'warn', ['Không mất dòng nào, nhưng suốt 15 giờ Kibana không có log mới, và không ai được báo.']),
        step(text(600, 308, 'Giờ Việt Nam. Giờ ngủ và thức lấy từ nhật ký nguồn điện của Windows; độ trễ đo bằng trường ingest_lag_ms.', 'd-note', 15, MUTED)),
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


# ================================================================ Bài: ArchUnit giữ ranh giới kiến trúc
ARCH_DIR = '2026-11-02-archunit-giu-ranh-gioi-kien-truc'


# ---------------------------------------------------------------- r1. Luật chỉ nằm trên giấy
def r1():
    return svg(258, 'Trước đây: luật kiến trúc chỉ nằm trên giấy', nl(
        box(40, 0, 280, 88, 'dark', ['Tài liệu kiến trúc', 'bảng tầng · 18 ADR']),
        edge([(320, 44), (476, 44)], dashed=True, label=(398, 49, 'đọc hay không?')),
        box(480, 0, 280, 88, 'plain', ['Viết code', 'người hoặc agent']),
        edge([(760, 44), (896, 44)]),
        box(900, 0, 260, 88, 'bad', ['Build xanh', 'vẫn merge được']),
        edge([(620, 88), (620, 136)], dashed=True),
        box(480, 140, 280, 72, 'warn', ['Hook nhắc nhở', 'chỉ nhắc, không chặn']),
        step(text(40, 250, 'Luật đúng, nhưng thứ duy nhất giữ nó là trí nhớ của người viết code.', 'd-note', 15, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- r2. ArchUnit kiểm bản vẽ
def r2():
    return svg(256, 'ArchUnit kiểm bản vẽ: class nào được gọi class nào', nl(
        box(40, 0, 220, 88, 'dark', ['~3.000 class', 'đã biên dịch']),
        edge([(260, 44), (296, 44)]),
        box(300, 0, 260, 88, 'plain', ['Bản đồ phụ thuộc', 'class nào gọi class nào']),
        edge([(560, 44), (596, 44)]),
        box(600, 0, 240, 88, 'accent', ['So với 10 luật', 'lấy từ bảng tầng']),
        edge([(720, 88), (720, 112), (400, 112), (400, 140)], 'ok', label=(560, 117, 'khớp luật')),
        edge([(720, 88), (720, 112), (1000, 112), (1000, 140)], 'accent', label=(860, 117, 'vi phạm')),
        box(250, 144, 300, 64, 'ok', ['Test xanh']),
        box(850, 144, 300, 64, 'bad', ['Test đỏ, CI đỏ', 'in tên luật + cặp class']),
        step(text(40, 248, 'Chạy cùng hơn 4.800 test khác trong mvn package; riêng ArchUnit mất khoảng 8 giây trên CI.', 'd-note', 15, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- r3. 1.251 vi phạm có sẵn
def r3():
    rows = [('1. DatabaseFactory ngoài micro', 14), ('2. Service, UseCase gọi tầng dưới', 328),
            ('3. Adapter gọi DatabaseFactory', 8), ('4. Micro sinh lỗi nghiệp vụ', 10),
            ('5. Port phụ thuộc Adapter', 0), ('6. Controller gọi domain khác', 6),
            ('7. Gọi chéo domain không qua cầu', 851), ('8. @Inject, Spring, JAX-RS', 13),
            ('9. utils phụ thuộc tầng trên', 19), ('10. Record đặt sai chỗ', 2)]
    x0, full, top = 380, 700, 851
    parts = []
    for i, (name, n) in enumerate(rows):
        y = i * 30
        aw = max(4, round(n / top * full))
        kind = 'bad' if n == top else ('ok' if n == 0 else 'mute')
        parts.append(step(text(360, y + 15, name, 'd-row', 15, FG, 600 if n == top else None, anchor='end'),
                          bar(x0, y, aw, 20, kind),
                          text(x0 + aw + 10, y + 15, f'{n:,}'.replace(',', '.'), 'd-label', 14, ACCENT_TEXT if n == top else MUTED, 600, anchor='start', mono=True)))
    parts.append(step(text(40, 330, 'Luật 7 chiếm 851 vi phạm, rải đều 24 domain: phần "dính nhau" của hệ thống giờ đã có số đo.', 'd-note', 15, MUTED, anchor='start')))
    return svg(338, 'Vi phạm có sẵn lúc bật luật: 1.251, dồn vào hai luật', nl(*parts))


# ---------------------------------------------------------------- r4. Sổ đóng băng: ba ngả
def r4():
    return svg(264, 'Sổ vi phạm đóng băng: mỗi vi phạm đi một trong ba ngả', nl(
        box(40, 0, 300, 72, 'dark', ['Vi phạm lần chạy này', 'tìm thấy trong code']),
        edge([(340, 36), (476, 36)], label=(408, 41, 'so với')),
        box(480, 0, 300, 72, 'plain', ['Sổ vi phạm', 'mỗi luật một file']),
        edge([(630, 72), (630, 96), (200, 96), (200, 126)], 'ok'),
        edge([(630, 72), (630, 96), (600, 96), (600, 126)], 'accent'),
        edge([(630, 72), (630, 96), (1000, 96), (1000, 126)], 'accent'),
        box(40, 130, 320, 88, 'ok', ['Đã có trong sổ', 'cho qua']),
        box(440, 130, 320, 88, 'bad', ['Vi phạm mới', 'test đỏ']),
        box(840, 130, 320, 88, 'warn', ['Có trong sổ, đã hết', 'test đỏ, xoá dòng khỏi sổ']),
        step(text(40, 256, 'Sổ khoá chỉ đọc: CI không tự ghi được. Ai sửa xong vi phạm cũ thì tự thu nhỏ sổ trên máy, commit kèm bản sửa.', 'd-note', 15, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- r5. Ba lớp chặn, ba thời điểm
def r5():
    return svg(244, 'Ba lớp chặn, ở ba thời điểm khác nhau', nl(
        box(40, 60, 180, 72, 'dark', ['Agent', 'sửa một file']),
        edge([(220, 96), (256, 96)]),
        box(260, 40, 260, 112, 'warn', ['1. Hook trên máy', 'record đặt sai chỗ', 'tự gắn label cho phép']),
        edge([(520, 96), (556, 96)]),
        box(560, 60, 160, 72, 'plain', ['Mở PR', 'hoặc push thêm']),
        edge([(720, 96), (740, 96), (740, 40), (776, 40)]),
        edge([(720, 96), (740, 96), (740, 152), (776, 152)]),
        box(780, 0, 380, 80, 'plain', ['2. Build & Test · ArchUnit', '10 luật, khoảng 8 giây']),
        box(780, 112, 380, 80, 'plain', ['3. Kiểm sổ vi phạm', 'sổ chỉ được ngắn đi, khoảng 12 giây']),
        step(text(40, 236, 'Lớp 1 chặn lúc viết. Lớp 2 bắt vi phạm mới trong code. Lớp 3 chặn việc lách lớp 2 bằng cách ghi thêm vào sổ.', 'd-note', 15, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- r6. Lỗ hổng 1: sổ bị ghi thêm
def r6():
    return svg(352, 'Lỗ hổng 1: PR tự ghi thêm vào sổ vi phạm', nl(
        tag(40, 10, 'TRƯỚC', 'accent'),
        box(40, 24, 320, 72, 'plain', ['PR thêm vi phạm mới', 'và thêm dòng vào sổ']),
        edge([(360, 60), (436, 60)]),
        box(440, 24, 320, 72, 'plain', ['ArchUnit đọc sổ', 'coi như vi phạm cũ']),
        edge([(760, 60), (836, 60)], 'accent'),
        box(840, 24, 320, 72, 'bad', ['Test xanh', 'vi phạm lọt vào']),
        tag(40, 138, 'SAU', 'ok'),
        box(440, 152, 320, 72, 'dark', ['Bước kiểm sổ', 'so từng dòng với dev']),
        edge([(600, 224), (600, 240), (200, 240), (200, 260)], 'accent'),
        edge([(600, 224), (600, 260)], 'ok'),
        edge([(600, 224), (600, 240), (1000, 240), (1000, 260)]),
        box(40, 264, 320, 80, 'bad', ['Thêm dòng vào sổ', 'CI đỏ, liệt kê từng dòng']),
        box(440, 264, 320, 80, 'ok', ['Chỉ xoá, đổi thứ tự', 'CI xanh']),
        box(840, 264, 320, 80, 'warn', ['Chủ repo gắn label', 'xanh, dòng thêm hiện cảnh báo']),
    ))


# ---------------------------------------------------------------- r7. Lỗ hổng 2: cùng một tài khoản
def r7():
    return svg(328, 'Lỗ hổng 2: GitHub không phân biệt được người với agent', nl(
        box(40, 0, 240, 72, 'plain', ['Chủ repo', 'gõ lệnh gh']),
        box(40, 104, 240, 72, 'dark', ['Agent', 'gõ lệnh gh, cùng máy']),
        edge([(280, 36), (320, 36), (320, 72), (356, 72)]),
        edge([(280, 140), (320, 140), (320, 104), (356, 104)]),
        box(360, 40, 320, 96, 'plain', ['gh trên máy', 'đăng nhập bằng', 'tài khoản chủ repo']),
        edge([(680, 88), (756, 88)], 'accent'),
        box(760, 40, 400, 96, 'bad', ['GitHub thấy cùng một tên', 'không biết ai thật sự gõ']),
        tag(40, 210, 'CÁCH BỊT', 'ok'),
        edge([(160, 176), (160, 220)], 'accent', dashed=True),
        box(40, 224, 560, 72, 'ok', ['Hook chặn lệnh của agent', 'nhắc tên label và gọi ra GitHub']),
        box(640, 224, 520, 72, 'ok', ['Chủ repo gắn label', 'bằng tay trên GitHub']),
        step(text(40, 324, 'Người và agent dùng chung một máy, một lần đăng nhập: phải chặn ở phía agent.', 'd-note', 15, MUTED, anchor='start')),
    ))


ARCH_FILES = {
    f'{ARCH_DIR}/1-luat-tren-giay.svg': r1, f'{ARCH_DIR}/2-archunit-kiem-ban-ve.svg': r2,
    f'{ARCH_DIR}/3-vi-pham-co-san.svg': r3, f'{ARCH_DIR}/4-so-dong-bang-ba-nga.svg': r4,
    f'{ARCH_DIR}/5-ba-lop-chan.svg': r5, f'{ARCH_DIR}/6-lo-hong-so-ghi-them.svg': r6,
    f'{ARCH_DIR}/7-lo-hong-cung-tai-khoan.svg': r7,
}

# ================================================================ Bài: VPN theo yêu cầu cho skill DB prd
VPN_DIR = '2026-11-04-vpn-theo-yeu-cau-cho-skill-db-prd'
VPN_QUERIES = [290, 470, 520, 760, 1010]


# ---------------------------------------------------------------- v1. Trước / sau
def v1():
    dots = lambda y: step(''.join(f'<circle class="d-dot d-dot--dark" cx="{x}" cy="{y}" r="5" fill="{FG}"/>' for x in VPN_QUERIES))
    return svg(300, 'VPN vào prd trong một ngày làm việc', nl(
        tag(60, 20, 'TRƯỚC', 'accent'),
        dots(30),
        step(bar(200, 44, 900, 36, 'bad', 'VPN bật cả ngày, chỉ dùng cho vài câu query')),
        rule(60, 112, 1140, 112),
        tag(60, 154, 'SAU', 'ok'),
        dots(164),
        step(rule(200, 196, 1100, 196, 'axis', width=2, col='#B9AE9F'),
             ''.join(bar(x - 12, 178, 24, 36, 'ok') for x in VPN_QUERIES)),
        step(text(200, 242, '9:00', 'd-label', 14, MUTED, mono=True),
             text(1100, 242, '18:00', 'd-label', 14, MUTED, mono=True)),
        step(text(60, 284, 'Mỗi chấm là một câu query. Cùng số query, VPN chỉ mở khoảng 6 giây quanh mỗi câu.', 'd-note', 16, FG, anchor='start')),
    ))


# ---------------------------------------------------------------- v2. Luồng dev_db.sh --target prd
def v2():
    return svg(330, 'dev_db.sh --target prd: VPN sống đúng một câu query', nl(
        box(40, 40, 200, 68, 'dark', ['Agent gọi skill', '--target prd']),
        edge([(240, 74), (290, 74)]),
        box(290, 32, 220, 84, 'warn', ['DB đã vào được?', 'thử cổng DB, 2 giây']),
        edge([(510, 74), (580, 74)], label=(545, 60, 'không')),
        box(580, 32, 200, 84, 'accent', ['Mở OpenVPN', 'sudo đúng 1 lệnh', 'chờ tối đa 30 giây']),
        edge([(780, 74), (840, 74)]),
        box(840, 40, 140, 68, 'plain', ['Chạy query', 'chỉ-đọc']),
        edge([(980, 74), (1040, 74)], 'ok'),
        box(1040, 32, 120, 84, 'ok', ['Đóng VPN', 'qua socket']),
        edge([(400, 116), (400, 196)], label=(400, 160, 'có')),
        box(290, 200, 220, 68, 'plain', ['Dùng VPN sẵn có', 'không mở, không đóng']),
        edge([(510, 234), (910, 234), (910, 108)], dashed=True),
        box(960, 200, 200, 68, 'warn', ['Lỗi hay Ctrl+C', 'trap EXIT vẫn đóng']),
        edge([(1100, 200), (1100, 116)], 'ok'),
        step(text(40, 312, 'Đo thật: một query ≈ 6,4 giây từ lúc mở tới lúc đóng VPN; query lỗi vẫn đóng VPN.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- v3. Ba khoá cho quyền root
def v3():
    cols = [
        (60, ['Sửa file .ovpn', 'chèn lệnh up chạy dưới root'],
         ['File do root sở hữu', '/etc/openvpn, quyền 600', 'script-security 1']),
        (440, ['Mượn sudo', 'chạy openvpn với tham số khác'],
         ['Luật sudo một dòng', 'đúng lệnh, đúng tham số', 'visudo -c trước khi cài']),
        (820, ['Thêm sudo kill', 'để tắt tiến trình root'],
         ['Socket điều khiển', 'gửi SIGTERM, không cần root', 'chỉ đúng user được nói']),
    ]
    parts = []
    for x, threat, guard in cols:
        cx = x + 160
        parts += [box(x, 0, 320, 76, 'bad', threat),
                  edge([(cx, 76), (cx, 140)], 'accent', label=(cx, 112, 'chặn bằng')),
                  box(x, 144, 320, 100, 'ok', guard)]
    parts.append(box(60, 280, 1080, 52, 'warn', ['Rủi ro còn lại: binary openvpn của Homebrew nằm trong thư mục user ghi được'], rx=24))
    return svg(340, 'Ba khoá để script chạy root không cần mật khẩu', nl(*parts))


# ---------------------------------------------------------------- v4. Hai phiên cùng gọi: trước / sau khoá
def v4():
    return svg(392, 'Hai phiên cùng query prd: trước và sau khi có khoá', nl(
        tag(60, 14, 'TRƯỚC', 'accent'),
        box(60, 36, 180, 56, 'plain', ['Phiên A', 'query lúc 16:05']),
        box(60, 108, 180, 56, 'plain', ['Phiên B', 'query lúc 16:09']),
        edge([(240, 64), (320, 64)]),
        edge([(240, 136), (320, 136)]),
        box(320, 36, 240, 56, 'bad', ['OpenVPN #1', 'mất socket, mồ côi']),
        box(320, 108, 240, 56, 'bad', ['OpenVPN #2', 'ghi đè socket']),
        edge([(560, 64), (640, 64), (640, 88), (680, 88)], 'accent'),
        edge([(560, 136), (640, 136), (640, 112), (680, 112)], 'accent'),
        box(680, 64, 460, 72, 'warn', ['Cùng một chứng chỉ', 'server đá qua đá lại, prd không vào được']),
        rule(60, 196, 1140, 196),
        tag(60, 232, 'SAU', 'ok'),
        box(60, 256, 180, 56, 'plain', ['Phiên A, B, C', 'gọi cùng lúc']),
        edge([(240, 284), (320, 284)]),
        box(320, 248, 240, 72, 'accent', ['Khoá /tmp', 'xếp hàng từng lượt']),
        edge([(560, 284), (680, 284)], 'ok', label=(620, 270, 'một lượt')),
        box(680, 248, 240, 72, 'ok', ['Đúng 1 OpenVPN', 'mở, query, đóng']),
        edge([(920, 284), (1000, 284)], 'ok'),
        box(1000, 248, 140, 72, 'plain', ['Lượt kế', 'vào tiếp']),
        step(text(60, 372, 'Đo thật sau khi sửa: 3 query song song chạy nối nhau trong 22 giây, lúc đông nhất chỉ 1 tiến trình OpenVPN.', 'd-note', 15, MUTED, anchor='start')),
    ))


VPN_FILES = {
    f'{VPN_DIR}/1-truoc-sau-vpn-mot-ngay.svg': v1,
    f'{VPN_DIR}/2-luong-vpn-mot-query.svg': v2,
    f'{VPN_DIR}/3-ba-khoa-quyen-root.svg': v3,
    f'{VPN_DIR}/4-hai-phien-cung-goi.svg': v4,
}


# ---------------------------------------------------------------- Bài đổi bộ nhớ agent: TDAI -> Hindsight
HS_DIR = '2026-11-16-doi-bo-nho-agent-tu-tdai-sang-hindsight'


def m1():
    return svg(410, 'Hệ trí nhớ của agent: trước và sau khi đổi', nl(
        tag(60, 14, 'TRƯỚC: TDAI', 'accent'),
        box(60, 36, 220, 64, 'plain', ['Agent', 'Claude Code, Codex']),
        edge([(280, 68), (340, 68)]),
        box(340, 36, 240, 64, 'plain', ['MCP tdai-memory', 'mỗi phiên một tiến trình']),
        edge([(580, 68), (640, 68)]),
        box(640, 36, 240, 64, 'plain', ['Backend TDAI', 'chạy trong Docker']),
        box(940, 36, 200, 64, 'warn', ['Hook cuối phiên', 'ghi một lần']),
        edge([(940, 68), (880, 68)]),
        rule(60, 140, 1140, 140),
        tag(60, 176, 'SAU: HINDSIGHT', 'ok'),
        box(60, 200, 220, 64, 'plain', ['Agent', 'pi, Claude Code, Codex']),
        edge([(280, 232), (340, 232)]),
        box(340, 192, 240, 80, 'accent', ['Hook mỗi lượt', 'tiêm trí nhớ, ghi lại']),
        edge([(580, 232), (640, 232)]),
        box(640, 192, 240, 80, 'ok', ['Hindsight server', 'Postgres nhúng, cổng 8888']),
        edge([(880, 232), (940, 232)]),
        box(940, 200, 200, 64, 'plain', ['LLM chắt fact', 'qua gói Codex']),
        box(340, 312, 240, 56, 'plain', ['MCP hindsight', 'tra cứu chủ động']),
        edge([(580, 340), (610, 340), (610, 256), (640, 256)]),
        box(640, 312, 240, 56, 'plain', ['Giao diện web', 'cổng 9999']),
        edge([(760, 312), (760, 272)]),
        step(text(60, 400, 'TDAI ghi một lần lúc đóng phiên. Hindsight ghi sau mỗi lượt và tách trí nhớ theo từng repo.', 'd-note', 16, MUTED, anchor='start')),
    ))


def m2():
    return svg(320, 'Một lượt hỏi đáp: bước nào gọi LLM', nl(
        box(40, 30, 200, 68, 'dark', ['Gõ prompt']),
        edge([(240, 64), (280, 64)]),
        box(280, 22, 220, 84, 'ok', ['Tìm trí nhớ', 'embedding + rerank', 'chạy trên máy']),
        edge([(500, 64), (550, 64)], 'ok'),
        box(550, 22, 230, 84, 'accent', ['Tổng hợp', 'reflect', '1 call LLM']),
        edge([(780, 64), (830, 64)]),
        box(830, 30, 330, 68, 'plain', ['Agent nhận prompt + trí nhớ']),
        box(40, 190, 200, 68, 'dark', ['Agent trả lời']),
        edge([(240, 224), (280, 224)]),
        box(280, 182, 220, 84, 'plain', ['Hook gửi hội thoại', 'chạy nền', 'khoảng 40 ms']),
        edge([(500, 224), (550, 224)]),
        box(550, 182, 230, 84, 'accent', ['Chắt fact', 'retain', 'từ 1 call LLM']),
        edge([(780, 224), (830, 224)], 'accent'),
        box(830, 182, 330, 84, 'accent', ['Gộp nhận định', 'consolidation', 'LLM, chạy nền']),
        step(text(40, 308, 'Xanh: chạy cục bộ, không tốn gì. Cam: gọi LLM. Đọc lại trí nhớ không cần LLM; ghi thì cần.', 'd-note', 16, MUTED, anchor='start')),
    ))


def m3():
    cells = [
        (60, 0, ['Job launchd', 'đang lỗi exit 1 mỗi lần chạy']),
        (430, 0, ['MCP server', 'còn khai ở Claude Code, Codex']),
        (800, 0, ['13 tiến trình MCP', 'mỗi phiên mở giữ một cái']),
        (60, 100, ['Hook cuối phiên', 'vẫn gửi hội thoại đi']),
        (430, 100, ['Hook đầu phiên', 'vẫn báo trạng thái TDAI']),
        (800, 100, ['Skill và file hướng dẫn', 'còn dạy agent gọi TDAI']),
    ]
    parts = [box(x, y, 340, 76, 'bad', lines) for x, y, lines in cells]
    parts.append(edge([(600, 176), (600, 212)], 'ok'))
    parts.append(box(60, 216, 1080, 52, 'ok', ['Gỡ hết trong một lượt, sao lưu cấu hình cũ, giữ nguyên repo và dữ liệu'], rx=24))
    return svg(280, 'Sáu chỗ TDAI còn bám trên máy sau sáu tuần "tạm ngưng"', nl(*parts))


def m4():
    cols = [
        (40, ['Gói Z.AI', 'qua proxy nội bộ'], 'bad', ['Hết quota', 'sau một đêm', 'lỗi 429 song song'], 'accent'),
        (266, ['OpenCode Go', 'có sẵn trong Hindsight'], 'bad', ['Key hết hạn', 'phải tạo key mới', 'chưa đo được'], 'accent'),
        (492, ['Model local 4B', 'qwen3.5-4b, llama.cpp'], 'warn', ['244 giây / lần', 'đúng 8 trên 9 fact', 'RAM 3,3 GB'], 'plain'),
        (718, ['Không LLM', 'chế độ none'], 'warn', ['Chỉ lưu thô', 'không chắt fact', 'không tự học'], 'plain'),
        (944, ['Gói ChatGPT', 'Codex, luna, medium'], 'ok', ['54 giây / lần', 'đúng 5 trên 5 fact', 'ăn hạn mức Codex'], 'ok'),
    ]
    parts = []
    for x, name, kind, verdict, ek in cols:
        cx = x + 108
        parts += [box(x, 0, 216, 68, 'plain', name), edge([(cx, 68), (cx, 112)], ek), box(x, 116, 216, 104, kind, verdict)]
    parts.append(step(text(40, 262, 'Đo trên MacBook Air M4 24 GB, mỗi phương án một đoạn hội thoại thử. Mẫu nhỏ: đủ để chọn hướng, chưa đủ để kết luận về chất lượng.', 'd-note', 15, MUTED, anchor='start')))
    return svg(272, 'Năm nguồn LLM đã thử cho việc ghi nhớ, theo thứ tự', nl(*parts))


def m5():
    rows = [
        (20, 'Chắt fact sau mỗi lượt trả lời', 760, 'bad', '250'),
        (84, 'Suy luận trước mỗi prompt', 91, 'info', '30'),
        (148, 'Gộp nhận định, chạy nền', 70, 'mute', '23'),
    ]
    parts = [step(text(60, y + 26, label, 'd-note', 16, FG, anchor='start'), bar(340, y, w, 40, kind, n)) for y, label, w, kind, n in rows]
    parts.append(step(text(60, 232, 'Mỗi lần gọi có ghi token trung bình khoảng 9.100 token. Con số 250 gồm cả các lần thử lại do lỗi quota.', 'd-note', 15, MUTED, anchor='start')))
    return svg(242, '303 lần gọi LLM trong 8 giờ, chỉ với vài phiên làm việc', nl(*parts))


HS_FILES = {
    f'{HS_DIR}/1-truoc-sau-kien-truc.svg': m1,
    f'{HS_DIR}/2-mot-luot-hoi-dap.svg': m2,
    f'{HS_DIR}/3-sau-cho-tdai-con-bam.svg': m3,
    f'{HS_DIR}/4-nam-phuong-an-llm.svg': m4,
    f'{HS_DIR}/5-cuoc-goi-trong-8-gio.svg': m5,
}


# ---------------------------------------------------------------- Bài tài liệu API tự dựng theo release
RD_DIR = '2026-11-17-tai-lieu-api-tu-dung-theo-release'


def rd1():
    return svg(330, 'Tài liệu API được làm ra thế nào: trước và sau', nl(
        tag(60, 14, 'TRƯỚC', 'accent'),
        box(60, 36, 220, 64, 'plain', ['Code đổi', 'merge vào master']),
        edge([(280, 68), (340, 68)]),
        box(340, 36, 240, 64, 'plain', ['CI build', 'ra file WAR']),
        edge([(580, 68), (640, 68)]),
        box(640, 36, 240, 64, 'plain', ['Release', 'chỉ có WAR']),
        box(940, 36, 200, 64, 'warn', ['File Word', 'sửa tay, gửi riêng']),
        rule(60, 140, 1140, 140),
        tag(60, 176, 'SAU', 'ok'),
        box(60, 200, 220, 64, 'plain', ['Code đổi', 'merge vào master']),
        edge([(280, 232), (330, 232)]),
        box(330, 192, 260, 80, 'accent', ['Build + dựng tài liệu', 'từ đúng commit đó']),
        edge([(590, 232), (640, 232)]),
        box(640, 192, 240, 80, 'ok', ['Release', 'WAR + tài liệu + mã kiểm']),
        edge([(880, 232), (940, 232)], 'ok'),
        box(940, 200, 200, 64, 'plain', ['Đối tác', 'tải cùng một chỗ']),
        step(text(60, 320, 'Trước: hai sản phẩm, hai nhịp, không ai biết file Word khớp bản nào. Sau: một commit sinh ra cả hai.', 'd-note', 16, MUTED, anchor='start')),
    ))


def rd2():
    return svg(330, 'Ba nguồn ghép thành một file Word', nl(
        box(60, 0, 340, 84, 'plain', ['openapi.yaml', 'nội dung từng API', 'lấy từ commit release']),
        box(60, 100, 340, 84, 'plain', ['doc-meta.yaml', 'bìa, giới thiệu, History', 'lấy từ commit release']),
        box(60, 200, 340, 84, 'dark', ['Engine v1.1.0', 'khung trình bày, kiểu chữ', 'ghim theo phiên bản']),
        edge([(400, 42), (450, 42), (450, 120), (500, 120)]),
        edge([(400, 142), (500, 142)]),
        edge([(400, 242), (450, 242), (450, 164), (500, 164)]),
        box(500, 92, 260, 100, 'accent', ['Bộ dựng', 'ghép ba nguồn']),
        edge([(760, 120), (810, 120), (810, 42), (860, 42)], 'ok'),
        edge([(760, 142), (860, 142)]),
        edge([(760, 164), (810, 164), (810, 242), (860, 242)]),
        box(860, 0, 300, 84, 'ok', ['File Word', 'GoPaperless-API-vX.Y.Z.docx']),
        box(860, 100, 300, 84, 'plain', ['Mã kiểm sha256', 'biết file có bị đổi không']),
        box(860, 200, 300, 84, 'plain', ['manifest.json', 'ghi nguồn gốc từng đầu vào']),
        step(text(60, 320, 'Đổi API thì sửa openapi.yaml. Đổi lời giới thiệu thì sửa doc-meta.yaml. Đổi cách trình bày thì nâng bản engine.', 'd-note', 16, MUTED, anchor='start')),
    ))


def rd3():
    steps = [
        ['Python riêng', 'cài 4 gói'], ['Kiểm tag', 'dạng vX.Y.Z'], ['Lấy 2 file', 'từ commit'],
        ['Lấy engine', 'bản đã ghim'], ['Dựng DOCX', '2 lệnh engine'], ['Kiểm file', 'mở được không'],
        ['Ghi kết quả', 'kèm mã kiểm'],
    ]
    stops = {1: ('bad', ['Dừng', 'tag sai dạng']), 2: ('bad', ['Dừng', 'thiếu doc-meta']), 4: ('bad', ['Dừng', 'engine lỗi']),
             5: ('bad', ['Dừng', 'file hỏng']), 6: ('ok', ['Chỉ ghi lại', 'lỗi định dạng'])}
    parts = []
    for i, lines in enumerate(steps):
        x = 38 + i * 164
        parts.append(box(x, 20, 140, 84, 'accent' if i == 4 else 'plain', lines))
        if i < len(steps) - 1:
            parts.append(edge([(x + 140, 62), (x + 164, 62)]))
        if i in stops:
            kind, sl = stops[i]
            parts.append(edge([(x + 70, 104), (x + 70, 148)], 'ok' if kind == 'ok' else 'accent'))
            parts.append(box(x, 152, 140, 72, kind, sl))
    parts.append(step(text(38, 266, 'Bốn ô "Dừng": lần dựng dừng hẳn, release không được tạo. Ô xanh: lỗi định dạng chỉ vào báo cáo, release vẫn ra.', 'd-note', 16, MUTED, anchor='start')))
    return svg(276, 'Một lần dựng đi qua bảy bước, bốn chỗ có thể dừng', nl(*parts))


def rd4():
    blocks = ['Engine chạy lỗi', 'Commit release thiếu doc-meta.yaml', 'File Word không mở được', 'Tag và commit không khớp']
    parts = [tag(60, 14, 'CHẶN RELEASE', 'accent'), tag(640, 14, 'CHỈ GHI LẠI', 'ok')]
    parts += [box(60, 36 + i * 68, 500, 56, 'bad', [s]) for i, s in enumerate(blocks)]
    parts += [
        box(640, 36, 500, 56, 'ok', ['Lỗi định dạng trong tài liệu']),
        box(640, 104, 500, 124, 'plain', ['Vì sao tách ra', 'lệch định dạng thì tài liệu vẫn dùng được', 'sai nội dung hay sai nguồn thì không']),
        box(640, 240, 500, 56, 'plain', ['Hiện tại: 0 lỗi, từng là 518']),
        step(text(60, 336, 'Thứ làm tài liệu sai hoặc không rõ nguồn gốc thì chặn. Thứ chỉ làm tài liệu kém đẹp thì báo cáo.', 'd-note', 16, MUTED, anchor='start')),
    ]
    return svg(346, 'Hai mức nghiêm khắc cho hai loại lỗi', nl(*parts))


def rd5():
    return svg(316, 'Workflow hằng tuần tự đề nghị nâng bản engine', nl(
        box(40, 20, 190, 84, 'dark', ['Thứ Hai', 'hằng tuần']),
        edge([(230, 62), (270, 62)]),
        box(270, 20, 220, 84, 'plain', ['Engine có', 'bản mới hơn?']),
        edge([(490, 62), (530, 62)], 'ok', label=(510, 44, 'có')),
        box(530, 20, 220, 84, 'accent', ['Dựng thử 2 lần', 'bản cũ và bản mới']),
        edge([(750, 62), (790, 62)]),
        box(790, 20, 180, 84, 'plain', ['Mở PR', 'kèm bảng so sánh']),
        edge([(970, 62), (1010, 62)]),
        box(1010, 20, 150, 84, 'ok', ['Người duyệt', 'rồi merge']),
        edge([(380, 104), (380, 160)], label=(380, 136, 'không')),
        box(270, 164, 220, 56, 'plain', ['Dừng, không làm gì']),
        edge([(880, 104), (880, 160)], dashed=True, head=False),
        box(600, 164, 560, 96, 'plain', ['Bảng so sánh gồm', 'bản engine và commit của nó, mã kiểm file Word', 'số lỗi định dạng, trạng thái dựng']),
        step(text(40, 306, 'Máy làm phần nhàm: canh bản mới, dựng thử, lập bảng. Người giữ phần quyết: có nâng hay không.', 'd-note', 16, MUTED, anchor='start')),
    ))


def rd6():
    return svg(326, 'Cùng một lỗi: test giả lập cho qua, lần diễn tập bắt được', nl(
        tag(60, 14, 'TEST GIẢ LẬP', 'ok'),
        box(60, 36, 260, 64, 'plain', ['Script dựng', 'truyền 4 cờ lạ']),
        edge([(320, 68), (380, 68)]),
        box(380, 36, 260, 64, 'warn', ['Engine giả', 'nhận gì cũng gật']),
        edge([(640, 68), (700, 68)], 'ok'),
        box(700, 36, 220, 64, 'ok', ['Test xanh']),
        rule(60, 140, 1140, 140),
        tag(60, 176, 'DIỄN TẬP TRÊN PR', 'accent'),
        box(60, 200, 260, 64, 'plain', ['Script dựng', 'truyền 4 cờ lạ']),
        edge([(320, 232), (380, 232)]),
        box(380, 200, 260, 64, 'dark', ['Engine thật', 'bản đã phát hành']),
        edge([(640, 232), (700, 232)], 'accent'),
        box(700, 200, 220, 64, 'bad', ['Thoát mã 2', 'không nhận 4 cờ đó']),
        edge([(920, 232), (980, 232)], 'accent'),
        box(980, 200, 180, 64, 'bad', ['PR đỏ']),
        step(text(60, 316, 'Test giả lập kiểm logic của chính mình. Chỉ lần chạy với engine thật mới kiểm được hai bên còn hiểu nhau.', 'd-note', 16, MUTED, anchor='start')),
    ))


RD_FILES = {
    f'{RD_DIR}/1-truoc-sau-tai-lieu.svg': rd1,
    f'{RD_DIR}/2-ba-nguon-mot-file-word.svg': rd2,
    f'{RD_DIR}/3-bay-buoc-bon-cho-dung.svg': rd3,
    f'{RD_DIR}/4-chan-hay-chi-ghi-lai.svg': rd4,
    f'{RD_DIR}/5-tu-de-nghi-nang-engine.svg': rd5,
    f'{RD_DIR}/6-test-gia-lap-va-dien-tap.svg': rd6,
}


# ---------------------------------------------------------------- Bài mở vault Obsidian cho agent máy khác
OV_DIR = '2026-11-30-mo-vault-obsidian-cho-agent-may-khac'


# ---------------------------------------------------------------- o1. Đường đi của một request
def o1():
    return svg(250, 'Một request đi từ máy kia tới vault', nl(
        box(40, 40, 170, 84, 'dark', ['Agent máy kia', 'Claude Code, Codex']),
        edge([(210, 82), (290, 82)], label=(250, 68, 'HTTPS')),
        box(290, 40, 210, 84, 'accent', ['Cloudflare Access', 'kiểm khóa trước cổng']),
        edge([(500, 82), (580, 82)], label=(540, 68, 'tunnel')),
        box(580, 40, 180, 84, 'plain', ['cloudflared', 'kiểm lại vé Access']),
        edge([(760, 82), (820, 82)]),
        box(820, 40, 170, 84, 'plain', ['MCP server', '127.0.0.1, chỉ đọc']),
        edge([(990, 82), (1050, 82)], 'ok'),
        box(1050, 40, 110, 84, 'ok', ['Vault', 'file .md']),
        step(rule(40, 160, 500, 160), text(270, 186, 'Internet', 'd-label', 14, MUTED, mono=True)),
        step(rule(580, 160, 1160, 160), text(870, 186, 'MacBook của tôi', 'd-label', 14, MUTED, mono=True)),
        step(text(40, 232, 'cloudflared tự nối ra Cloudflare. Máy không mở cổng nào để nhận kết nối từ ngoài.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- o2. Ba lớp khóa
def o2():
    cols = [
        (60, ['Lớp 1: Cloudflare Access', 'service token do tôi cấp', 'thu hồi được từng cái'],
         ['403 tại Cloudflare', 'chưa chạm tới máy tôi']),
        (440, ['Lớp 2: cloudflared', 'kiểm chữ ký vé Access', 'đúng ứng dụng mới cho qua'],
         ['Từ chối tại đường hầm', 'phòng khi cấu hình Access sai']),
        (820, ['Lớp 3: MCP server', 'bearer token riêng', 'so bằng phép so thời gian hằng'],
         ['401 tại server', 'service token đúng vẫn chưa đủ']),
    ]
    parts = []
    for x, guard, refusal in cols:
        cx = x + 160
        parts += [box(x, 0, 320, 100, 'ok', guard),
                  edge([(cx, 100), (cx, 164)], 'accent', label=(cx, 136, 'thiếu thì')),
                  box(x, 168, 320, 76, 'bad', refusal)]
    parts.append(step(text(60, 284, 'Đo thật qua địa chỉ công khai: thiếu khóa nào thì bị chặn đúng ở lớp đó. Đủ cả ba mới đọc được note.', 'd-note', 16, MUTED, anchor='start')))
    return svg(296, 'Ba lớp khóa, mỗi lớp chặn ở một nơi khác nhau', nl(*parts))


# ---------------------------------------------------------------- o3. Hai cách vào, một cửa
def o3():
    return svg(270, 'Hai loại client, một tên miền, một ứng dụng Access', nl(
        box(40, 20, 240, 72, 'dark', ['Claude Code, Codex', 'gửi được header tuỳ ý']),
        box(40, 148, 240, 72, 'dark', ['ChatGPT web', 'chỉ biết đăng nhập OAuth']),
        edge([(280, 56), (440, 56), (440, 104), (560, 104)], label=(360, 42, 'service token')),
        edge([(280, 184), (440, 184), (440, 136), (560, 136)], label=(360, 170, 'email + OAuth')),
        box(560, 70, 240, 100, 'accent', ['Cloudflare Access', 'một ứng dụng', 'hai policy']),
        edge([(800, 120), (880, 120)], 'ok'),
        box(880, 70, 280, 100, 'ok', ['MCP server', 'bearer, hoặc vé của đúng người', 'vẫn chỉ đọc']),
        step(text(40, 258, 'ChatGPT không gửi được bearer của server, nên server phải tự kiểm vé đăng nhập do Cloudflare ký.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- o4. Server quyết định cho ai qua
def o4():
    return svg(310, 'Server quyết định thế nào khi có hai loại vé', nl(
        box(40, 20, 240, 84, 'warn', ['Bearer đúng?', 'kiểm trước, không gọi mạng']),
        edge([(280, 62), (350, 62)], label=(315, 48, 'không')),
        box(350, 20, 240, 84, 'warn', ['Vé Access hợp lệ?', 'chữ ký, ứng dụng, hạn dùng']),
        edge([(590, 62), (660, 62)], label=(625, 48, 'có')),
        box(660, 20, 240, 84, 'warn', ['Là người thật?', 'có email, có danh tính']),
        edge([(900, 62), (970, 62)], label=(935, 48, 'có')),
        box(970, 20, 190, 84, 'warn', ['Email được phép?', 'trong danh sách']),
        edge([(160, 104), (160, 184)], 'ok', label=(160, 148, 'có')),
        box(40, 188, 240, 64, 'ok', ['Cho qua', 'đường CLI']),
        edge([(470, 104), (470, 184)], 'accent', label=(470, 148, 'không')),
        box(350, 188, 240, 64, 'bad', ['401', '503 khi không tải được khóa']),
        edge([(780, 104), (780, 184)], 'accent', label=(780, 148, 'không')),
        box(660, 188, 240, 64, 'bad', ['401', 'vé service token thiếu bearer']),
        edge([(1065, 104), (1065, 184)], 'ok', label=(1065, 148, 'có')),
        box(970, 188, 190, 64, 'ok', ['Cho qua', 'đường ChatGPT']),
        step(text(40, 294, 'Email không nằm trong danh sách nhận 403, không kèm lời mời gửi bearer.', 'd-note', 16, MUTED, anchor='start')),
    ))


OV_FILES = {
    f'{OV_DIR}/1-duong-di-mot-request.svg': o1,
    f'{OV_DIR}/2-ba-lop-khoa.svg': o2,
    f'{OV_DIR}/3-hai-cach-vao-mot-cua.svg': o3,
    f'{OV_DIR}/4-server-quyet-dinh.svg': o4,
}


# ================================================================ Bài mở quyền ghi vault (phần 2)
VW_DIR = '2026-12-14-mo-quyen-ghi-vault-obsidian-cho-agent'


# ---------------------------------------------------------------- vw1. Một key, một bộ quyền
def vw1():
    ids = [('Agent chỉ đọc', 'key riêng'), ('Agent ghi Inbox', 'key riêng'),
           ('Agent toàn quyền', 'key riêng'), ('ChatGPT web', 'đăng nhập email')]
    parts = []
    for i, lines in enumerate(ids):
        y = i * 88
        parts += [box(40, y, 250, 64, 'dark', list(lines)),
                  edge([(290, y + 32), (350, y + 32), (350, 160), (420, 160)])]
    parts += [
        box(420, 110, 300, 100, 'accent', ['Bảng quyền (ACL)', 'mỗi danh tính: thư mục + thao tác', 'đổi là có hiệu lực ngay']),
        edge([(720, 160), (770, 160), (770, 56), (820, 56)], 'ok'),
        box(820, 20, 340, 72, 'ok', ['Toàn vault hoặc vài thư mục', 'đọc, tạo, ghi thêm, sửa, xoá, dời']),
        edge([(720, 160), (820, 160)], 'ok'),
        box(820, 124, 340, 72, 'ok', ['Chỉ thấy công cụ được cấp', 'không có quyền ghi thì không thấy']),
        edge([(720, 160), (770, 160), (770, 264), (820, 264)], 'accent', dashed=True),
        box(820, 228, 340, 72, 'bad', ['Secret/', '"toàn vault" không bao gồm']),
        step(text(40, 380, 'Mất một máy thì thu hồi đúng key của máy đó. Các agent khác không bị ảnh hưởng.', 'd-note', 16, MUTED, anchor='start')),
    ]
    return svg(396, 'Mỗi agent cầm một key, mỗi key một bộ quyền', nl(*parts))


# ---------------------------------------------------------------- vw2. Một lần sửa note an toàn
def vw2():
    xs = [40, 330, 620, 910]
    top = [('dark', ['1. Đọc note', 'nhận revision của nó']),
           ('plain', ['2. Gửi bản sửa', 'kèm revision đã đọc']),
           ('warn', ['3. Revision còn khớp?', 'so với file trên đĩa']),
           ('bad', ['Từ chối', 'báo revision hiện tại'])]
    low = [('plain', ['4. Chép bản cũ', 'ra thư mục backup']),
           ('plain', ['5. Ghi file tạm', 'rồi đổi tên đè lên']),
           ('plain', ['6. Ghi nhật ký', 'ai, note nào, revision']),
           ('ok', ['Xong', 'trả revision mới'])]
    parts = []
    for x, (kind, lines) in zip(xs, top):
        parts.append(box(x, 0, 230, 84, kind, lines))
    parts += [edge([(270, 42), (330, 42)]), edge([(560, 42), (620, 42)]),
              edge([(850, 42), (910, 42)], 'accent', label=(880, 28, 'không'))]
    parts.append(edge([(735, 84), (735, 127), (155, 127), (155, 166)], 'ok', label=(735, 116, 'có')))
    for x, (kind, lines) in zip(xs, low):
        parts.append(box(x, 170, 230, 84, kind, lines))
    parts += [edge([(270, 212), (330, 212)]), edge([(560, 212), (620, 212)]), edge([(850, 212), (910, 212)], 'ok')]
    parts.append(step(text(40, 300, 'Hai agent sửa cùng một note: người đến sau bị từ chối và phải đọc lại, không ai ghi đè mất bản của người kia.', 'd-note', 16, MUTED, anchor='start')))
    return svg(316, 'Một lần sửa note đi qua sáu bước', nl(*parts))


# ---------------------------------------------------------------- vw3. Đổi quyền không cần khởi động lại
def vw3():
    return svg(306, 'Đổi quyền từ màn hình quản lý, server tự nạp lại', nl(
        box(40, 0, 200, 84, 'dark', ['Plugin Paseo', 'màn hình quản lý']),
        edge([(240, 42), (300, 42)]),
        box(300, 0, 220, 84, 'plain', ['Công cụ quản trị', 'kèm mã băm bản đã đọc']),
        edge([(520, 42), (580, 42)]),
        box(580, 0, 200, 84, 'accent', ['acl.json', 'ghi file mới, đổi tên']),
        edge([(780, 42), (840, 42)]),
        box(840, 0, 320, 84, 'warn', ['Server so file', 'trước mỗi request và mỗi 2 giây']),
        edge([(950, 84), (950, 127), (810, 127), (810, 166)], 'ok'),
        box(700, 170, 220, 72, 'ok', ['Hợp lệ', 'áp từ request kế tiếp']),
        edge([(1050, 84), (1050, 166)], 'accent'),
        box(940, 170, 220, 72, 'bad', ['Không hợp lệ', 'giữ bộ quyền cũ']),
        edge([(700, 206), (640, 206)], dashed=True),
        box(300, 170, 340, 72, 'plain', ['acl-status.json', 'server báo đang áp bản nào, lỗi gì']),
        edge([(410, 170), (410, 88)], dashed=True, label=(410, 132, 'đọc trước khi sửa')),
        step(text(40, 290, 'Hai lần sửa cùng lúc: lần thứ hai mang mã băm cũ nên bị từ chối, phải tải lại danh sách rồi sửa.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- vw4. Lịch sử ghi gì, không ghi gì
def vw4():
    keep = [['Ai', 'tên agent, không phải key'], ['Làm gì', 'đọc, liệt kê, tìm, tạo, sửa, xoá, dời'],
            ['Ở đâu', 'note hoặc thư mục'], ['Lúc nào', 'và được làm hay bị chặn']]
    drop = [['Nội dung note', 'kể cả lúc đọc'], ['Câu tìm kiếm', 'chỉ ghi thư mục được tìm'],
            ['Tên, key, email trong log server', 'log chỉ có mã trạng thái']]
    parts = [tag(60, 14, 'CÓ GHI', 'ok'), tag(640, 14, 'KHÔNG GHI', 'accent')]
    parts += [box(60, 30 + i * 80, 500, 64, 'ok', lines) for i, lines in enumerate(keep)]
    parts += [box(640, 30 + i * 80, 500, 64, 'bad', lines) for i, lines in enumerate(drop)]
    parts.append(step(text(60, 380, 'Lịch sử đọc giữ 30 ngày. Lịch sử ghi giữ lâu dài, kèm bản cũ để xem lại trước khi sửa.', 'd-note', 16, MUTED, anchor='start')))
    return svg(396, 'Lịch sử trả lời "ai làm gì ở đâu", không chép nội dung', nl(*parts))


VW_FILES = {
    f'{VW_DIR}/1-mot-key-mot-bo-quyen.svg': vw1,
    f'{VW_DIR}/2-mot-lan-sua-an-toan.svg': vw2,
    f'{VW_DIR}/3-doi-quyen-khong-khoi-dong-lai.svg': vw3,
    f'{VW_DIR}/4-lich-su-ghi-gi.svg': vw4,
}


# ================================================================ Lớp quyết định cho Hermes Agent
HR_DIR = '2026-12-06-lop-quyet-dinh-cho-hermes-agent'


# ---------------------------------------------------------------- hr1. Trước / sau
def hr1():
    return svg(330, 'Model nhỏ bớt một việc khó nhất', nl(
        tag(60, 14, 'TRƯỚC', 'accent'),
        box(60, 34, 220, 84, 'dark', ['Tin của Sir', 'prompt ~20k token']),
        edge([(280, 76), (340, 76)]),
        box(340, 34, 800, 84, 'bad', ['Qwen 3.5 4B tự làm cả bốn việc', 'hiểu ý · tự làm hay giao · chọn route · chọn tool']),
        step(rule(60, 150, 1140, 150)),
        tag(60, 186, 'SAU', 'ok'),
        box(60, 206, 220, 84, 'dark', ['Tin của Sir', 'không đổi']),
        edge([(280, 248), (340, 248)]),
        box(340, 206, 280, 84, 'accent', ['hermes-router', 'quyết: tự làm, giao hay hỏi']),
        edge([(620, 248), (740, 248)], label=(680, 234, 'chỉ thị')),
        box(740, 206, 400, 84, 'ok', ['Qwen 3.5 4B chỉ thi hành', 'hiểu ý · chọn tool']),
        step(text(60, 326, 'Bước định tuyến, chỗ model nhỏ yếu nhất, được tách ra cho một lớp rẻ và ổn định hơn quyết thay.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- hr2. Phễu bốn tầng
def hr2():
    rows = [
        (['Bộ lọc thô', 'chào hỏi, lệnh /, tin quá ngắn'], 'plain', ['Bỏ qua', '0 đồng, không chèn gì'], 'khớp', False),
        (['Chấm từ khoá', 'điểm từ 0,82 trở lên'], 'ok', ['Chốt route luôn', '0 đồng, không gọi mạng'], 'đủ điểm', False),
        (['Hỏi SubQ Snap', 'chỉ khi còn mơ hồ'], 'plain', ['Một request', '118–343 token input, 0,47–1,05 s'], 'gửi', True),
        (['Ngưỡng tin cậy', 'p ≥ 0,5 và hơn đáp án nhì 0,15'], 'warn', ['Dưới ngưỡng', 'không chèn gì, lượt chạy như cũ'], 'không đạt', False),
    ]
    parts = []
    for i, (left, rkind, right, lab, dashed) in enumerate(rows):
        y = i * 100
        parts.append(box(60, y, 400, 72, 'plain', left))
        parts.append(edge([(460, y + 36), (740, y + 36)], 'plain', dashed=dashed, label=(600, y + 22, lab)))
        parts.append(box(740, y, 400, 72, rkind, right))
        if i < len(rows) - 1:
            parts.append(edge([(260, y + 72), (260, y + 100)]))
    parts.append(edge([(260, 372), (260, 412)], 'ok', label=(340, 398, 'đủ chắc')))
    parts.append(box(60, 416, 400, 76, 'accent', ['Chèn chỉ thị vào tin của Sir', 'gợi ý hoặc ROUTING LOCK']))
    parts.append(step(text(500, 460, 'Chỉ chèn vào tin nhắn, không đụng system prompt, nên prompt cache không vỡ.', 'd-note', 16, MUTED, anchor='start')))
    return svg(496, 'Bốn tầng, tầng rẻ đứng trước', nl(*parts))


# ---------------------------------------------------------------- hr3. Một request Snap, hai câu hỏi
def hr3():
    return svg(410, 'Một request SubQ Snap, hai câu hỏi có kiểu', nl(
        box(40, 60, 240, 100, 'dark', ['Tin của Sir', '+ tóm tắt phiên']),
        edge([(280, 110), (360, 110)]),
        box(360, 40, 300, 140, 'accent', ['SubQ Snap', 'trả xác suất, không trả văn', 'chỉ tính token input']),
        edge([(660, 90), (710, 90), (710, 42), (760, 42)]),
        edge([(660, 130), (710, 130), (710, 178), (760, 178)]),
        box(760, 0, 400, 84, 'plain', ['needs_sir · kiểu noul', 'xác suất cần Sir xác nhận']),
        box(760, 136, 400, 84, 'plain', ['route · kiểu choice', 'direct, fast-local, deep-cloud, long-context']),
        edge([(960, 220), (960, 276)], 'plain'),
        edge([(960, 220), (960, 248), (600, 248), (600, 276)], 'plain'),
        edge([(960, 220), (960, 248), (210, 248), (210, 276)], 'plain'),
        box(40, 280, 340, 84, 'bad', ['ask', 'p(cần Sir) > 0,8: hỏi trước']),
        box(430, 280, 340, 84, 'ok', ['delegate', 'giao subagent theo route']),
        box(820, 280, 340, 84, 'plain', ['direct', 'tự làm, mặc định không chèn']),
        step(text(40, 402, 'Đo trên 8 câu tiếng Việt thật: đoán đúng 7/8. Ca sai có xác suất 0,47, hơn đáp án nhì 0,03, và bị ngưỡng lọc.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- hr4. Cổng duyệt cứng
def hr4():
    return svg(330, 'Cổng duyệt chạy trước mọi tool', nl(
        box(40, 40, 220, 84, 'dark', ['Model gọi tool', 'terminal, file, gửi tin']),
        edge([(260, 82), (320, 82)]),
        box(320, 40, 260, 84, 'accent', ['pre_tool_call', 'thuộc 6 nhóm rủi ro?']),
        edge([(580, 82), (640, 82)], label=(610, 68, 'có')),
        box(640, 40, 260, 84, 'warn', ['Sir cấp quyền chưa?', 'thường trực, hoặc vừa “đồng ý”']),
        edge([(900, 82), (960, 82)], 'ok', label=(930, 68, 'có')),
        box(960, 40, 200, 84, 'ok', ['Cho qua', 'quyền một lần thì hết']),
        edge([(450, 124), (450, 184)], 'ok', label=(450, 156, 'không')),
        box(320, 188, 260, 76, 'ok', ['Chạy', 'như thường']),
        edge([(770, 124), (770, 184)], 'accent', label=(770, 156, 'chưa')),
        box(640, 188, 260, 76, 'bad', ['block', 'model phải hỏi Sir']),
        step(text(40, 300, 'Dùng block chứ không dùng approve: approve đi qua smart approver, và đo thật thấy git push vẫn chạy.', 'd-note', 16, MUTED, anchor='start')),
        step(text(40, 326, 'Ngày chạy thử: 30 lần chặn, gồm 23 git push/merge, 6 xoá dữ liệu, 1 đổi cấu hình.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- hr5. Một ngày ledger
def hr5():
    rows = [
        ('Tự làm, không chèn chỉ thị', 34, 'mute'), ('Cổng duyệt chặn tool', 30, 'bad'),
        ('Chèn chỉ thị (hỏi hoặc giao)', 14, 'ok'), ('Ghi nhận quyền Sir cấp', 11, 'info'),
        ('Subagent bắt đầu / kết thúc', 10, 'info'), ('Bỏ qua: chào hỏi, tin ngắn', 5, 'plain'),
        ('Dưới ngưỡng, không chèn', 3, 'plain'), ('Sửa tham số option', 2, 'plain'),
    ]
    x0, px = 380, 18
    parts = []
    for i, (name, n, kind) in enumerate(rows):
        y = i * 40
        parts.append(step(text(60, y + 21, name, 'd-row', 16, FG, 600, anchor='start'),
                          bar(x0, y, n * px, 28, kind),
                          text(x0 + n * px + 12, y + 20, str(n), 'd-label', 15, MUTED, 600, anchor='start', mono=True)))
    parts.append(step(text(60, 356, 'Ledger JSONL ngày 6/12/2026, 02:13 đến 16:33: 109 dòng. Nguồn quyết định: 35 lần Snap, 11 lần DeepSeek, 5 lần từ khoá.', 'd-note', 15, MUTED, anchor='start')))
    return svg(362, 'Một ngày ledger: mỗi lượt và mỗi lần chặn là một dòng', nl(*parts))


HR_FILES = {
    f'{HR_DIR}/1-truoc-sau.svg': hr1,
    f'{HR_DIR}/2-pheu-bon-tang.svg': hr2,
    f'{HR_DIR}/3-mot-request-snap.svg': hr3,
    f'{HR_DIR}/4-cong-duyet-cung.svg': hr4,
    f'{HR_DIR}/5-mot-ngay-ledger.svg': hr5,
}


# ================================================================ PC nhà làm blog như MacBook
PC_DIR = '2026-12-08-pc-nha-lam-blog-nhu-macbook'


# ---------------------------------------------------------------- pc1. Ba thứ, ba đường
def pc1():
    rows = [
        (40, ['Vault Obsidian', '~/Documents/Obsidian/GTK'], 'accent', ['Syncthing', 'hai chiều, ngang hàng'],
         ['Vault Obsidian', 'D:\\Obsidian\\GTK'], 'đổi gì cũng sang', 'và ngược lại'),
        (150, ['Code site Astro', 'gtk-web'], 'plain', ['GitHub', 'repo GTK, nhánh main'],
         ['Code site Astro', 'MyProject\\GTKBlog'], 'push', 'pull'),
        (260, ['Skill viết blog', 'agent-skills (bản gốc)'], 'warn', ['Chép tay', 'một chiều'],
         ['Profile Hermes', 'blog-management-agent'], 'scp', 'vào profile'),
    ]
    parts = [step(text(170, 14, 'MacBook', 'd-label', 15, MUTED, 600, mono=True)),
             step(text(1030, 14, 'PC nhà (Windows)', 'd-label', 15, MUTED, 600, mono=True))]
    for y, mac, kind, mid, pc, l1, l2 in rows:
        cy = y + 36
        parts += [box(40, y, 260, 72, 'plain', mac),
                  edge([(300, cy), (480, cy)], 'ok' if kind == 'accent' else 'plain', label=(390, cy - 14, l1)),
                  box(480, y, 240, 72, kind, mid),
                  edge([(720, cy), (900, cy)], 'ok' if kind == 'accent' else 'plain', label=(810, cy - 14, l2)),
                  box(900, y, 260, 72, 'ok' if kind == 'accent' else 'plain', pc)]
    parts.append(step(text(40, 372, 'Lịch nhắc việc (launchd) chỉ chạy trên Mac: việc tự động đặt ở một máy để khỏi nhắc hai lần.', 'd-note', 16, MUTED, anchor='start')))
    return svg(384, 'Ba thứ phải có mặt ở PC, mỗi thứ đi một đường', nl(*parts))


# ---------------------------------------------------------------- pc2. Bước sync thừa
def pc2():
    return svg(330, 'Một bước build còn sót từ đời trước', nl(
        tag(40, 14, 'TRƯỚC', 'accent'),
        box(40, 34, 200, 100, 'dark', ['npm run build']),
        edge([(240, 84), (300, 84)]),
        box(300, 34, 400, 100, 'bad', ['sync-snapshot', 'chép ../GTK/snapshot vào src/data', 'không file nào của site đọc']),
        edge([(700, 84), (760, 84)]),
        box(760, 34, 400, 100, 'plain', ['astro build', 'đọc bài thẳng từ vault']),
        step(rule(40, 166, 1160, 166)),
        tag(40, 202, 'SAU', 'ok'),
        box(40, 222, 200, 72, 'dark', ['npm run build']),
        edge([(240, 258), (760, 258)], 'ok'),
        box(760, 222, 400, 72, 'ok', ['astro build', 'không cần thư mục GTK cũ']),
        step(text(40, 326, 'Build trên Mac trước và sau khi bỏ: 134 file trong dist trùng nội dung, chỉ 3 file nội bộ đổi tên băm.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- pc3. Hai lỗi chéo ổ đĩa
def pc3():
    return svg(330, 'Hai lỗi cùng một thông báo: "The URL must be of scheme file"', nl(
        tag(40, 14, 'LỖI 1: CHUỖI ĐƯỜNG DẪN', 'accent'),
        box(40, 34, 250, 84, 'plain', ['GTK_VAULT là chuỗi', 'D:\\Obsidian\\GTK']),
        edge([(290, 76), (340, 76)]),
        box(340, 34, 250, 84, 'plain', ['Astro dựng base', 'new URL(base, root)']),
        edge([(590, 76), (640, 76)]),
        box(640, 34, 250, 84, 'bad', ['"D:" thành scheme', 'build dừng']),
        edge([(890, 76), (940, 76)], 'ok'),
        box(940, 34, 220, 84, 'ok', ['Sửa: file:// URL', 'pathToFileURL']),
        tag(40, 158, 'LỖI 2: HAI Ổ ĐĨA', 'accent'),
        box(40, 178, 250, 84, 'plain', ['Site ở ổ C:', 'vault ở ổ D:']),
        edge([(290, 220), (340, 220)]),
        box(340, 178, 250, 84, 'plain', ['Không có đường', 'tương đối giữa hai ổ']),
        edge([(590, 220), (640, 220)]),
        box(640, 178, 250, 84, 'bad', ['Cùng thông báo', 'lần này trong Vite']),
        edge([(890, 220), (940, 220)], 'ok'),
        box(940, 178, 220, 84, 'ok', ['Sửa: junction', 'vault hiện trên ổ C:']),
        step(text(40, 302, 'Nguyên nhân lỗi 2 xác nhận bằng thí nghiệm: trỏ vault qua junction trên ổ C: thì build qua.', 'd-note', 16, MUTED, anchor='start')),
        step(text(40, 326, 'Dữ liệu thật và Syncthing vẫn ở D:\\Obsidian\\GTK.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- pc4. Profile Hermes riêng
def pc4():
    return svg(350, 'Một profile Hermes riêng, profile default không đổi', nl(
        box(40, 120, 260, 84, 'dark', ['blog-management-agent', 'gọi bằng alias']),
        edge([(300, 162), (330, 162), (330, 62), (360, 62)]),
        edge([(300, 162), (360, 162)]),
        edge([(300, 162), (330, 162), (330, 262), (360, 262)]),
        box(360, 20, 320, 84, 'plain', ['Skill gtk-blog-publish', 'không nạp bộ skill gốc']),
        box(360, 120, 320, 84, 'accent', ['Plugin Antigravity', 'gemini-4-neon, effort low']),
        box(360, 220, 320, 84, 'plain', ['.env của profile', 'GTK_VAULT']),
        edge([(680, 162), (760, 162)], 'ok'),
        box(760, 112, 400, 100, 'ok', ['agy CLI', '--model gemini-4-neon-low', '--effort low']),
        step(text(40, 346, 'Chạy thử một lượt: đọc skill, tự chạy check-note.py, exit 0; 39 giây, 4 lượt gọi model, khoảng 56 nghìn token.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- pc5. Plugin chọn effort
def pc5():
    return svg(200, 'Plugin chọn effort theo thứ tự, gặp cái nào trước thì dùng', nl(
        box(40, 20, 250, 84, 'plain', ['Tham số lúc gọi', 'nếu Hermes truyền']),
        edge([(290, 62), (340, 62)], label=(315, 48, 'không')),
        box(340, 20, 250, 84, 'plain', ['Hậu tố tên model', 'vd. gemini-4-neon-low']),
        edge([(590, 62), (640, 62)], label=(615, 48, 'không')),
        box(640, 20, 250, 84, 'accent', ['Config profile', 'agent.reasoning_effort']),
        edge([(890, 62), (940, 62)], label=(915, 48, 'không')),
        box(940, 20, 220, 84, 'plain', ['Mặc định', 'medium']),
        step(text(40, 150, 'Hermes cảnh báo không nhận ra khoá agent.reasoning_effort, nhưng plugin vẫn đọc nó:', 'd-note', 16, MUTED, anchor='start')),
        step(text(40, 176, 'lệnh agy thật lúc chạy mang --model gemini-4-neon-low --effort low.', 'd-note', 16, MUTED, anchor='start')),
    ))


PC_FILES = {
    f'{PC_DIR}/1-ba-thu-ba-duong.svg': pc1,
    f'{PC_DIR}/2-buoc-sync-thua.svg': pc2,
    f'{PC_DIR}/3-hai-loi-cheo-o-dia.svg': pc3,
    f'{PC_DIR}/4-profile-hermes-rieng.svg': pc4,
    f'{PC_DIR}/5-thu-tu-chon-effort.svg': pc5,
}


# ================================================================ Strata + Qwen4-35B-A3B trên RTX 5060 8GB
ST_DIR = '2026-12-07-chay-qwen4-35b-tren-rtx-5060-8gb-voi-strata'


# ---------------------------------------------------------------- st1. Dense 4B vs MoE 35B-A3B
def st1():
    return svg(316, 'Dense 4B so với MoE 35B-A3B: mỗi token tính bao nhiêu tham số?', nl(
        tag(40, 26, 'TRƯỚC · DENSE (QWEN 3.5 4B)', 'accent'),
        box(40, 40, 270, 84, 'plain', ['Qwen 3.5 4B', 'tổng 4B · kích hoạt 4B / token']),
        edge([(310, 82), (370, 82)]),
        box(370, 40, 350, 84, 'plain', ['Nằm gọn trong VRAM', 'chỉ tốn ~3–4 GB VRAM · gần như không ăn RAM']),
        edge([(720, 82), (780, 82)]),
        box(780, 40, 380, 84, 'warn', ['Rất nhanh (~100+ tok/s)', 'nhưng dễ hụt suy luận & code nhiều bước']),
        tag(40, 166, 'SAU · MOE TRÊN STRATA (QWEN4-35B-A3B COMPACT)', 'ok'),
        box(40, 180, 270, 84, 'accent', ['Qwen4-35B-A3B', 'tổng 35B · chỉ kích hoạt 3B / token']),
        edge([(310, 222), (370, 222)], 'ok'),
        box(370, 180, 350, 84, 'ok', ['Chia tầng VRAM + RAM', '7,07 GB VRAM + phần còn lại ở DDR5-6000']),
        edge([(720, 222), (780, 222)], 'ok'),
        box(780, 180, 380, 84, 'ok', ['Đo thật 33,6 tok/s (MTP 74%)', 'nhanh hơn tốc độ đọc · thông minh hơn hẳn 4B']),
        step(text(40, 304, 'Nhờ kiến trúc MoE chỉ kích hoạt ~3B tham số mỗi token, phần tính toán không nặng hơn 4B dù tổng kích thước gấp gần 9 lần.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- st2. Chia tầng bộ nhớ Strata trên PC nhà
def st2():
    return svg(340, 'Chia tầng bộ nhớ của Strata trên PC nhà (RTX 5060 8GB + 32GB DDR5)', nl(
        box(40, 40, 320, 116, 'accent', ['GPU · RTX 5060 (8 GB VRAM)', 'giữ attention + hot experts', 'đo thực tế: 7,07 / 8,15 GB']),
        edge([(360, 98), (440, 98)], 'ok', label=(400, 82, 'PCIe x8')),
        box(440, 40, 340, 116, 'ok', ['RAM · 32 GB DDR5-6000', 'giữ cold experts & KV cache', 'Ryzen 7 9700X phụ xử lý CPU']),
        edge([(860, 98), (780, 98)], 'plain', label=(820, 82, 'chỉ đọc')),
        box(860, 40, 300, 116, 'plain', ['NVMe SSD · gói 11,5 GB', 'nạp một lần lúc mở (~15 giây)', 'đọc không làm mòn TBW']),
        edge([(610, 156), (610, 220)], 'accent', dashed=True, label=(610, 192, 'chỉ xảy ra nếu RAM > 90%')),
        box(320, 224, 580, 72, 'bad', ['Ngưỡng cần tránh: tràn RAM sang pagefile.sys', 'giữ context 32K (thay vì 128K) và tắt Read pictures để không swap']),
        step(text(40, 330, 'Gói Compact chỉ 11,5 GB nên nằm gọn trong tổng 40 GB (8 GB VRAM + 32 GB RAM); chỉ khi để context 128K mới chạm ngưỡng 21 GB RAM.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- st3. Quy trình cài đặt & kiểm chứng an toàn
def st3():
    return svg(280, 'Bốn bước cài đặt và kiểm chứng trước khi mở chạy thật', nl(
        box(40, 40, 240, 96, 'dark', ['1. Soi nguồn tải', 'chỉ lấy Niko1221/Strata', 'tránh web giả mạo']),
        edge([(280, 88), (336, 88)]),
        box(336, 40, 248, 96, 'warn', ['2. Check chữ ký', 'SHA-256 + signed feed', 'không cần quyền Admin']),
        edge([(584, 88), (640, 88)], 'ok'),
        box(640, 40, 248, 96, 'ok', ['3. Cài engine + gói gọn', 'CUDA 13 (613 MB)', 'Compact 11,5 GB (không lấy 58 GB)']),
        edge([(888, 88), (944, 88)], 'ok'),
        box(944, 40, 216, 96, 'accent', ['4. Hai mặt quản lý', 'API 127.0.0.1:8080', 'Desktop App v0.2.28']),
        step(text(40, 186, 'Cảnh báo thật: vì Strata đang viral, đã xuất hiện web giả (kiểu strata-ai[.]net) phát tán mã độc Armorsteal.', 'd-note', 16, ACCENT_TEXT, anchor='start')),
        step(text(40, 220, 'Bản Terminal 0.1.75.2 và Desktop App v0.2.28 dùng chung thư mục %LOCALAPPDATA%\\Strata — tải model một lần, cả hai tự nhận.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- st4. Số đo thực tế & tinh chỉnh Desktop App
def st4():
    rows = [
        ('Prefill (đọc prompt)', 94.1, 100, '94,1 tok/s', 'info'),
        ('Decode (sinh chữ)', 33.6, 100, '33,6 tok/s', 'ok'),
        ('MTP draft chấp nhận', 74.2, 100, '74,2% (147/198)', 'ok'),
        ('VRAM chiếm dụng', 86.7, 100, '7,07 / 8,15 GB', 'bad'),
    ]
    x0, max_w = 280, 340
    parts = [tag(40, 26, 'ĐO THẬT TRÊN RTX 5060 8GB (CONTEXT 32K)', 'ok')]
    for i, (name, val, vmax, lbl, kind) in enumerate(rows):
        y = 48 + i * 48
        w = round(val / vmax * max_w)
        parts.append(step(
            text(40, y + 21, name, 'd-row', 16, FG, 600, anchor='start'),
            bar(x0, y, w, 28, kind),
            text(x0 + w + 12, y + 20, lbl, 'd-label', 15, MUTED, 600, anchor='start', mono=True),
        ))
    parts.append(tag(780, 26, 'TINH CHỈNH KHUYÊN DÙNG', 'accent'))
    parts.append(box(780, 44, 380, 64, 'plain', ['Context: 128K -> 32K (hoặc 16K)', 'tránh ngốn 21 GB RAM gây swap SSD']))
    parts.append(box(780, 120, 380, 64, 'plain', ['Read pictures: tắt nếu chỉ code/text', 'giảm RAM/VRAM, khỏi tải thêm mmproj']))
    parts.append(box(780, 196, 380, 64, 'warn', ['Thinking: hạ từ high xuống low / off', 'tránh đốt hết token vào suy luận dài']))
    parts.append(step(text(40, 294, 'Lần test đầu để max_tokens=256 với thinking=high: cả 256 token đều rơi vào reasoning_tokens, chưa kịp in câu trả lời.', 'd-note', 16, MUTED, anchor='start')))
    return svg(308, 'Số đo thực tế một lượt gọi API và ba mục nên chỉnh ngay trên Desktop App', nl(*parts))


ST_FILES = {
    f'{ST_DIR}/1-dense-4b-vs-moe-35b.svg': st1,
    f'{ST_DIR}/2-chia-tang-bo-nho-strata.svg': st2,
    f'{ST_DIR}/3-quy-trinh-cai-va-xac-thuc.svg': st3,
    f'{ST_DIR}/4-so-do-thuc-te-rtx5060.svg': st4,
}


# ================================================================ Guard General Policy prd -> live
PG_DIR = '2026-12-17-chan-deploy-khi-live-thieu-policy-cua-prd'


# ---------------------------------------------------------------- pg1. Trước / sau
def pg1():
    return svg(316, 'Một row policy có trên prd mà live chưa có: biết lúc nào?', nl(
        tag(40, 26, 'TRƯỚC', 'accent'),
        box(40, 40, 250, 84, 'plain', ['DB prd', 'đã thêm row policy mới']),
        edge([(290, 82), (330, 82)]),
        box(330, 40, 250, 84, 'plain', ['Release WAR lên live', 'code mới đọc row đó']),
        edge([(580, 82), (620, 82)]),
        box(620, 40, 250, 84, 'warn', ['DB live', 'chưa ai tạo row']),
        edge([(870, 82), (910, 82)], 'accent'),
        box(910, 40, 250, 84, 'bad', ['Tính năng báo lỗi', 'có khi vài ngày sau']),
        tag(40, 166, 'SAU', 'ok'),
        box(40, 180, 250, 84, 'plain', ['Snapshot tên key', 'chụp từ prd lúc release']),
        edge([(290, 222), (330, 222)], 'ok'),
        box(330, 180, 250, 84, 'plain', ['WAR mang snapshot', 'đóng gói cùng code']),
        edge([(580, 222), (620, 222)], 'ok'),
        box(620, 180, 250, 84, 'accent', ['Live khởi động', 'so snapshot với DB live']),
        edge([(870, 222), (910, 222)], 'ok'),
        box(910, 180, 250, 84, 'ok', ['Chặn deploy ngay', 'log ghi rõ row nào thiếu']),
        step(text(40, 306, 'Lỗi vẫn là lỗi, nhưng nó lộ ra lúc deploy, trước khi người dùng gọi tới tính năng.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- pg2. Lấy gì làm chuẩn
def pg2():
    return svg(300, 'So với cái gì: code hay prd?', nl(
        tag(40, 26, 'LẤY CODE LÀM CHUẨN: BÁO NHẦM', 'accent'),
        box(40, 40, 540, 64, 'bad', ['Có giá trị mặc định trong code', 'một section không có trên prd mà vẫn chạy đúng']),
        box(40, 116, 540, 64, 'bad', ['Khai báo nhưng gần như không ai đọc', 'thiếu cũng chẳng hỏng gì']),
        box(40, 192, 540, 64, 'bad', ['Đọc bằng chuỗi path("...")', 'quét class bằng reflection không thấy']),
        tag(620, 26, 'LẤY PRD LÀM CHUẨN', 'ok'),
        box(620, 40, 540, 216, 'ok', ['Hình dạng thật của prd', '24 row, 180 tên key', 'prd đang chạy đúng, nên', 'thứ prd có thì live cũng cần có']),
        step(text(40, 292, 'Code nói "có thể cần". Prd nói "đang dùng thật". Thứ cần bắt là live thiếu cái prd đang dùng.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- pg3. Chụp snapshot lúc release
def pg3():
    return svg(330, 'Chụp snapshot ở bước release: chỉ tên key, không giá trị', nl(
        box(40, 20, 250, 84, 'dark', ['Release, bước 5', 'trước commit và tag']),
        edge([(290, 62), (330, 62)]),
        box(330, 20, 250, 84, 'plain', ['Mở VPN, SELECT', 'chỉ đọc trên prd']),
        edge([(580, 62), (620, 62)]),
        box(620, 20, 250, 84, 'accent', ['Giữ tên key', 'bỏ mọi giá trị trong RAM']),
        edge([(870, 62), (910, 62)], 'ok'),
        box(910, 20, 250, 84, 'ok', ['policy-shape-prd.json', 'đóng vào WAR']),
        edge([(455, 104), (455, 176)], 'accent', dashed=True, label=(455, 146, 'không vào được')),
        box(330, 180, 250, 84, 'bad', ['Release dừng lại', 'hỏi tôi: chụp lại hay dùng bản cũ']),
        edge([(745, 104), (745, 176)], 'accent', dashed=True, label=(745, 146, 'tên key lạ')),
        box(620, 180, 250, 84, 'bad', ['Từ chối ghi file', 'chỉ báo ID của row']),
        step(text(40, 306, 'Tên key lạ (không giống tên một cài đặt) có thể là dữ liệu lọt vào chỗ tên. Thà dừng còn hơn ghi giá trị vào git.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- pg4. Lúc chạy: chặn, báo, hay cảnh báo
def pg4():
    cols = [(40, 'Lúc khởi động', 'bad', ['Chặn deploy', 'WildFly đánh dấu deploy hỏng', 'log ghi cách tắt guard']),
            (425, 'Retry sau khởi động', 'warn', ['Log ERROR', 'health báo FAIL', 'service vẫn chạy']),
            (810, 'POST /v1/system/reload', 'warn', ['Giữ policy mới', 'trả 500, mã -1.193', 'tên key chỉ nằm trong log'])]
    parts = [
        box(40, 10, 540, 64, 'bad', ['Thiếu row, hoặc ID đổi type', 'FAIL']),
        box(620, 10, 540, 64, 'warn', ['Thiếu một key con', 'WARN (thành FAIL ở mode strict)']),
        tag(40, 122, 'KHI CÓ FAIL', 'accent'),
    ]
    for x, head, kind, lines in cols:
        parts.append(box(x, 136, 350, 52, 'dark', [head]))
        parts.append(edge([(x + 175, 188), (x + 175, 228)], 'accent' if kind == 'bad' else 'plain'))
        parts.append(box(x, 232, 350, 100, kind, lines))
    parts.append(box(40, 356, 1120, 64, 'ok', ['DB chưa kết nối được lúc khởi động: không chặn', 'chưa đọc được gì thì chưa kết luận được gì; bộ retry sẽ kiểm lại sau']))
    parts.append(step(text(40, 452, 'Công tắc trong app.properties: default, warn, strict, off; đặt riêng được cho từng môi trường.', 'd-note', 16, MUTED, anchor='start')))
    return svg(462, 'Guard làm gì khi phát hiện thiếu, tuỳ thời điểm', nl(*parts))


PG_FILES = {
    f'{PG_DIR}/1-truoc-sau-thieu-policy.svg': pg1,
    f'{PG_DIR}/2-code-hay-prd-lam-chuan.svg': pg2,
    f'{PG_DIR}/3-chup-snapshot-luc-release.svg': pg3,
    f'{PG_DIR}/4-guard-luc-chay.svg': pg4,
}

# ================================================================ Agent Passport: Managed CDP Browser Broker
CB_DIR = '2026-12-21-agent-passport-managed-cdp-browser-cho-ai-agent'


# ---------------------------------------------------------------- cb1. Trước / sau: ai giữ trình duyệt
def cb1():
    return svg(316, 'Ai giữ trình duyệt: agent tự lo, hay Core lo?', nl(
        tag(40, 26, 'TRƯỚC: CLONE PROFILE', 'accent'),
        box(40, 40, 250, 84, 'plain', ['Edge cá nhân', 'User Data đã đăng nhập']),
        edge([(290, 82), (330, 82)]),
        box(330, 40, 250, 84, 'warn', ['Clone Profile', 'chép sang thư mục riêng']),
        edge([(580, 82), (620, 82)]),
        box(620, 40, 250, 84, 'plain', ['Agent tự mở Edge', 'tự cài Playwright, giữ lock']),
        edge([(870, 82), (910, 82)], 'accent'),
        box(910, 40, 250, 84, 'bad', ['Phiên không dùng được', 'cookie hỏng hoặc đụng lock']),
        tag(40, 166, 'SAU: MANAGED CDP BROKER', 'ok'),
        box(40, 180, 250, 84, 'plain', ['Agent gọi checkout', 'accounts.checkout qua MCP']),
        edge([(290, 222), (330, 222)], 'ok'),
        box(330, 180, 250, 84, 'accent', ['Agent Passport Core', 'CDPBroker giữ theo alias']),
        edge([(580, 222), (620, 222)], 'ok'),
        box(620, 180, 250, 84, 'plain', ['Edge headless riêng', 'profile riêng, cổng loopback']),
        edge([(870, 222), (910, 222)], 'ok'),
        box(910, 180, 250, 84, 'ok', ['Nhận cdp_ws_url', 'connectOverCDP là chạy']),
        step(text(40, 306, 'Agent chỉ cầm một địa chỉ CDP. Mở trình duyệt, giữ lock, dọn RAM là việc của Core.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- cb2. Bốn cái bẫy
def cb2():
    return svg(270, 'Bốn cái bẫy khi để agent tự lo trình duyệt', nl(
        box(40, 10, 540, 100, 'bad', ['1. Agent gõ nhầm cửa', 'gọi cổng API key cho một tài khoản web', 'nhận 404, quay sang đòi API key']),
        box(620, 10, 540, 100, 'bad', ['2. Cookie chép sang không dùng được', 'Windows khoá cookie theo thư mục gốc', 'Clone báo xong dù chưa có phiên đăng nhập']),
        box(40, 126, 540, 100, 'bad', ['3. Tín hiệu trạng thái sai nghĩa', 'báo "chưa có phiên" dù profile đã có', 'agent tìm sai chỗ file cookie rồi bỏ cuộc']),
        box(620, 126, 540, 100, 'bad', ['4. Mỗi agent tự lo trình duyệt', 'thiếu Playwright thì mở trình duyệt trắng', 'người và agent tranh nhau một profile']),
        step(text(40, 260, 'Gốc chung: việc quản lý trình duyệt bị đẩy sang agent, và agent không có tín hiệu rõ để làm đúng.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- cb3. Checkout và Sign In
def cb3():
    rows = [
        (40, ['Người đang đăng nhập', 'cửa sổ Sign In đang mở'], 'bad', ['Từ chối ngay (409)', 'nói rõ: người đang dùng profile']),
        (132, ['Trình duyệt ngầm còn chạy', 'vẫn trả lời qua CDP'], 'ok', ['Trả lại địa chỉ CDP cũ', 'tính lại giờ dùng gần nhất']),
        (224, ['Chưa chạy', 'chưa có tiến trình']  , 'accent', ['Mở trình duyệt ngầm', 'trên profile riêng, trả địa chỉ CDP']),
    ]
    parts = [
        tag(40, 26, 'AGENT GỌI accounts.checkout', 'ok'),
        box(40, 40, 240, 256, 'dark', ['Core xem phiên', 'của tài khoản này', 'đang ở trạng thái nào']),
    ]
    for y, cond, kind, res in rows:
        parts.append(edge([(280, y + 36), (360, y + 36)]))
        parts.append(box(360, y, 360, 72, 'plain', cond))
        parts.append(edge([(720, y + 36), (780, y + 36)], 'accent' if kind == 'bad' else 'ok'))
        parts.append(box(780, y, 380, 72, kind, res))
    parts += [
        tag(40, 344, 'NGƯỜI BẤM SIGN IN', 'accent'),
        box(40, 358, 250, 84, 'dark', ['Bấm Sign In', 'trên Admin UI']),
        edge([(290, 400), (330, 400)], 'accent'),
        box(330, 358, 250, 84, 'warn', ['Tắt trình duyệt ngầm', 'nhả lock profile trước']),
        edge([(580, 400), (620, 400)]),
        box(620, 358, 250, 84, 'plain', ['Mở cửa sổ thật', 'người tự đăng nhập']),
        edge([(870, 400), (910, 400)], 'ok'),
        box(910, 358, 250, 84, 'ok', ['Người đóng cửa sổ', 'agent dùng lại được ngay']),
        step(text(40, 478, 'Trình duyệt ngầm nhàn rỗi quá 10 phút tự bị tắt; Core dừng thì dọn hết tiến trình còn sót.', 'd-note', 16, MUTED, anchor='start')),
    ]
    return svg(488, 'Core xử lý một lần agent xin trình duyệt, và nhường chỗ khi người cần đăng nhập', nl(*parts))


# ---------------------------------------------------------------- cb4. Kiểm cookie thật
def cb4():
    outs = [(30, 'ok', ['ready', 'cookie khớp domain, hoặc session_data']),
            (122, 'warn', ['needs_signin', 'có profile, chưa có cookie']),
            (214, 'plain', ['not_initialized', 'chưa có thư mục profile'])]
    parts = [
        box(40, 112, 300, 84, 'plain', ['Đọc file cookie', 'chỉ đọc, trên profile riêng']),
        edge([(340, 154), (400, 154)]),
        box(400, 112, 300, 84, 'accent', ['Lọc theo domain', 'sketchfab.com lấy từ account.URL']),
    ]
    for y, kind, lines in outs:
        parts.append(edge([(700, 154), (750, 154), (750, y + 32), (800, y + 32)] if y != 122 else [(700, 154), (800, 154)], 'ok' if kind == 'ok' else 'plain'))
        parts.append(box(800, y, 360, 64, kind, lines))
    parts.append(step(text(40, 318, 'Agent nhận trạng thái rõ ràng kèm địa chỉ CDP và gợi ý đăng nhập, nên khỏi tự đi tìm file.', 'd-note', 16, MUTED, anchor='start')))
    return svg(328, 'Đọc cookie thật để báo trạng thái phiên, thay vì đoán', nl(*parts))


CB_FILES = {
    f'{CB_DIR}/1-truoc-sau-ai-giu-trinh-duyet.svg': cb1,
    f'{CB_DIR}/2-bon-cai-bay.svg': cb2,
    f'{CB_DIR}/3-checkout-va-sign-in.svg': cb3,
    f'{CB_DIR}/4-kiem-cookie-that.svg': cb4,
}


# ================================================================ Game 3D anime phần 2: đấu trường Guyun
GY_DIR = '2026-12-23-lam-game-3d-anime-bang-ai-phan-2-dau-truong-guyun'


# ---------------------------------------------------------------- gy1. Việc nào giao cho công cụ nào
def gy1():
    return svg(316, 'Mỗi loại vật thể đi một đường, gặp nhau ở Blender', nl(
        tag(40, 26, 'CÔNG TRÌNH RIÊNG CỦA GAME', 'accent'),
        box(40, 40, 230, 84, 'plain', ['Nano Banana', 'vẽ ảnh mẫu, trên cloud']),
        edge([(270, 82), (310, 82)]),
        box(310, 40, 250, 84, 'accent', ['Hunyuan 3D 2.1', 'dựng khối, chạy local']),
        edge([(560, 82), (600, 82), (600, 130), (640, 130)]),
        tag(40, 176, 'THIÊN NHIÊN', 'ok'),
        box(40, 190, 520, 84, 'ok', ['Poly Haven', 'đá, vách núi, cây, dương xỉ có sẵn, CC0']),
        edge([(560, 232), (600, 232), (600, 170), (640, 170)], 'ok'),
        box(640, 98, 250, 104, 'dark', ['Blender 5.3 CLI', 'giảm lưới, bake AO', 'nén Draco và WebP']),
        edge([(890, 150), (930, 150)]),
        box(930, 98, 230, 104, 'plain', ['Three.js', 'đặt vật thể, ánh sáng', 'biển, trời, cỏ, lá rơi']),
        step(text(40, 310, 'Ra 10 file .glb: 4 công trình do AI dựng khối và 6 mẫu thiên nhiên lấy từ kho miễn phí.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- gy2. Ba vòng của sân
def gy2():
    return svg(262, 'Ba vòng của sân, tính từ tâm ra', nl(
        tag(40, 26, 'TÂM SÂN', 'accent'),
        box(40, 40, 350, 128, 'accent', ['Vòng đánh', 'R = 0 đến 14 m', 'sàn phẳng, hoạ tiết nhạt', 'không vật thể nào thò vào']),
        edge([(390, 104), (425, 104)]),
        box(425, 40, 350, 128, 'plain', ['Vòng viền', 'R = 14,5 đến 18,5 m', 'lan can, cổng đá, cây', 'bỏ trống góc Nam cho camera']),
        edge([(775, 104), (810, 104)]),
        box(810, 40, 350, 128, 'ok', ['Trung cảnh và chân trời', 'R = 22 đến 220 m', 'đảo đá, đình, 14 đỉnh karst', 'biển và dãy núi mờ']),
        step(text(40, 214, 'Càng xa tâm càng được nhiều chi tiết. Trong vòng đánh, người chơi chỉ cần thấy', 'd-note', 16, MUTED, anchor='start')),
        step(text(40, 240, 'nhân vật và vòng cảnh báo chiêu.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- gy3. Đá tràn sân
def gy3():
    return svg(316, 'Cùng một tảng đá dẹt, hai cách chuẩn hoá kích thước', nl(
        tag(40, 26, 'THEO CHIỀU CAO', 'accent'),
        box(40, 40, 330, 84, 'plain', ['Ép cao đúng 2,8 m', 'đá rộng gấp khoảng 8 lần cao']),
        edge([(370, 82), (430, 82)], 'accent'),
        box(430, 40, 330, 84, 'warn', ['Bề ngang gần 25 m', 'sân đánh rộng 28 m']),
        edge([(760, 82), (820, 82)], 'accent'),
        box(820, 40, 340, 84, 'bad', ['Đá phủ kín sàn', 'nhân vật bị chôn nửa người']),
        tag(40, 176, 'THEO BỀ NGANG', 'ok'),
        box(40, 190, 330, 84, 'plain', ['Đo hộp bao bằng Box3', 'lấy cạnh lớn hơn của X và Z']),
        edge([(370, 232), (430, 232)], 'ok'),
        box(430, 190, 330, 84, 'plain', ['Ép ngang về 4,6 m', 'chiều cao tự theo tỷ lệ']),
        edge([(760, 232), (820, 232)], 'ok'),
        box(820, 190, 340, 84, 'ok', ['Đá nằm ngoài R = 17,5 m', 'sàn đánh trống']),
        step(text(40, 310, 'tsc và vite build đều xanh ở cả hai trường hợp; chỉ ảnh chụp mới thấy khác.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- gy4. Dung lượng trước / sau khi nâng texture
def gy4():
    x0, k = 240, 34  # 34 px mỗi MB
    lim = x0 + 8 * k
    tex = round(21.74 * k)
    rest = round(2.66 * k)
    return svg(262, 'Tổng 10 model: texture nét hơn làm gói tải vượt ngân sách', nl(
        step(rule(lim, 24, lim, 196, dashed=True, col=ACCENT),
             text(lim + 10, 32, 'ngân sách 8 MB', 'd-label', 14, ACCENT_TEXT, 600, anchor='start')),
        step(text(40, 73, 'Bản đầu', 'd-label', 16, FG, 600, anchor='start'),
             bar(x0, 44, round(7.18 * k), 48, 'ok', '7,18 MB')),
        step(text(40, 161, 'Bản nâng nét', 'd-label', 16, FG, 600, anchor='start'),
             bar(x0, 132, tex, 48, 'bad', 'texture 2048 px: 21,74 MB'),
             bar(x0 + tex + 2, 132, rest, 48, 'mute', '2,66 MB')),
        step(text(40, 230, 'Lưới và phần còn lại chỉ 2,66 MB trong tổng 24,40 MB. Muốn nhẹ thì giảm texture trước,', 'd-note', 16, MUTED, anchor='start')),
        step(text(40, 256, 'vì có giảm hết tam giác cũng chỉ bớt được tối đa chừng đó.', 'd-note', 16, MUTED, anchor='start')),
    ))


GY_FILES = {
    f'{GY_DIR}/1-chia-viec-cho-cong-cu.svg': gy1,
    f'{GY_DIR}/2-ba-vong-cua-san.svg': gy2,
    f'{GY_DIR}/3-da-tran-san.svg': gy3,
    f'{GY_DIR}/4-dung-luong-texture.svg': gy4,
}


# ================================================================ Game 3D anime phần 3a: chân trượt trên sàn
GT_DIR = '2026-12-24-lam-game-3d-anime-bang-ai-phan-3a-sua-chan-truot'


# ---------------------------------------------------------------- gt1. Vì sao một clip cố định làm chân trượt
def gt1():
    x0, k = 220, 296  # 296 px mỗi mét
    step_w, far_w = round(1.33 * k), round(3.15 * k)

    def row(y, name, *bars):
        return step(text(40, y + 26, name, 'd-row', 16, FG, 600, anchor='start'), *bars)

    return svg(308, 'Một chu kỳ đi bộ (hai bước): thân tiến bao xa, chân sải được bao xa', nl(
        tag(40, 26, 'THÂN ĐI 1,38 m/s, ĐÚNG TỐC ĐỘ CỦA SẢI CHÂN', 'ok'),
        row(40, 'Thân tiến', bar(x0, 40, step_w, 40, 'mute', '1,33 m')),
        row(86, 'Chân sải', bar(x0, 86, step_w, 40, 'ok', '1,33 m')),
        tag(40, 170, 'THÂN ĐI 3,26 m/s, VẪN SẢI CHÂN ĐÓ', 'accent'),
        row(184, 'Thân tiến', bar(x0, 184, far_w, 40, 'mute', '3,15 m')),
        row(230, 'Chân sải', bar(x0, 230, step_w, 40, 'ok', '1,33 m'),
            bar(x0 + step_w + 2, 230, far_w - step_w - 2, 40, 'bad', 'phần thiếu 1,82 m: chân phải trượt')),
        step(text(40, 304, 'Phép tính minh hoạ trên sải chân mới của Liora, mỗi chu kỳ 0,97 giây. Không phải số đo của clip cũ.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- gt2. Từ repo tới game và tới cổng kiểm
def gt2():
    return svg(316, 'Repo được dùng hai lần: làm nguyên liệu và làm thước đo', nl(
        tag(40, 26, 'NGUYÊN LIỆU', 'accent'),
        box(40, 40, 250, 84, 'plain', ['gait-motion-lab', 'sinh dáng đi và chạy mẫu']),
        edge([(290, 82), (330, 82)]),
        box(330, 40, 250, 84, 'plain', ['Tính sẵn một lần', 'ra file JSON 25 KB']),
        edge([(580, 82), (620, 82)]),
        box(620, 40, 250, 84, 'accent', ['Lắp vào bộ xương', 'chân mới, giữ thân trên']),
        edge([(870, 82), (910, 82)]),
        box(910, 40, 250, 84, 'dark', ['Game', 'bốn nhân vật có chân mới']),
        edge([(230, 124), (230, 186)], 'ok'),
        edge([(1035, 124), (1035, 156), (600, 156), (600, 186)], 'ok'),
        tag(40, 176, 'THƯỚC ĐO', 'ok'),
        box(40, 190, 250, 84, 'ok', ['Hai định nghĩa', 'chạm sàn và trượt']),
        edge([(290, 232), (330, 232)], 'ok'),
        box(330, 190, 540, 84, 'ok', ['Cổng đo bước chân', 'chạy code thật của game cho cả 7 nhân vật']),
        edge([(870, 232), (910, 232)], 'ok'),
        box(910, 190, 250, 84, 'plain', ['Mỗi pull request', 'vượt giới hạn là báo đỏ']),
        step(text(40, 310, 'Bước tính sẵn chỉ chạy lúc làm game. Khi người chơi mở game, không có gì gọi tới repo gốc.', 'd-note', 16, MUTED, anchor='start')),
    ))


# ---------------------------------------------------------------- gt3. Quãng trượt trước và sau
def gt3():
    k = 0.86  # px mỗi cm, chung cho cả hai khung
    panels = [
        (40, 'ĐI BỘ RỒI DỪNG', [('Liora', 281, 23), ('Sora', 317, 27), ('Miyu', 381, 25), ('Hisoka', 214, 31)]),
        (640, 'CHẠY RỒI DỪNG', [('Liora', 171, 17), ('Sora', 436, 34), ('Miyu', 387, 30), ('Hisoka', 285, 21)]),
    ]
    parts = [step(bar(40, 4, 18, 18, 'bad'), text(66, 18, 'Trước', 'd-label', 15, FG, anchor='start'),
                  bar(140, 4, 18, 18, 'ok'), text(166, 18, 'Sau', 'd-label', 15, FG, anchor='start'))]
    for x, name, rows in panels:
        parts.append(step(text(x, 58, name, 'd-label', 14, MUTED, 700, anchor='start', extra=' letter-spacing="1.5"')))
        for i, (hero, before, after) in enumerate(rows):
            y, b0 = 74 + i * 62, x + 84
            parts.append(step(
                text(x, y + 29, hero, 'd-row', 16, FG, 600, anchor='start'),
                bar(b0, y, round(before * k), 22, 'bad'), bar(b0, y + 24, round(after * k), 22, 'ok'),
                text(b0 + round(before * k) + 10, y + 17, f'{before} cm', 'd-label', 15, FG, anchor='start'),
                text(b0 + round(after * k) + 10, y + 41, f'{after} cm', 'd-label', 15, FG, 600, anchor='start')))
    parts.append(step(text(40, 348, 'Tổng quãng trượt của cả hai bàn chân trong một lần di chuyển. Hai khung dùng chung một tỷ lệ.', 'd-note', 16, MUTED, anchor='start')))
    return svg(354, 'Hai chân trượt bao nhiêu trên sàn, trước và sau khi sửa', nl(*parts))


GT_FILES = {
    f'{GT_DIR}/1-vi-sao-chan-truot.svg': gt1,
    f'{GT_DIR}/2-nguyen-lieu-va-thuoc-do.svg': gt2,
    f'{GT_DIR}/3-truot-truoc-sau.svg': gt3,
}


# ================================================================ Chief of Staff: một trợ lý điều phối Mac và PC
CS_DIR = '2026-12-26-tro-ly-dieu-phoi-mac-va-pc-qua-herdr'


# ---------------------------------------------------------------- cs1. Bốn lớp, hai kênh
def cs1():
    return svg(486, 'Một khuôn mặt trợ lý, hai kênh xuống PC Home', nl(
        box(440, 0, 320, 56, 'dark', ['Người dùng · giọng nói']),
        edge([(600, 56), (600, 88)]),
        box(410, 88, 380, 64, 'accent', ['Duet — bộ điều phối', 'claude.ai']),
        edge([(600, 152), (600, 186), (320, 186), (320, 212)]),
        edge([(600, 152), (600, 186), (880, 186), (880, 212)]),
        box(155, 212, 330, 60, 'plain', ['Claude Code trên Mac', 'cầu việc hệ thống']),
        box(710, 212, 340, 60, 'plain', ['Connector “Herdr PC”', 'giao thức MCP']),
        edge([(320, 272), (320, 300)]),
        edge([(880, 272), (880, 300)]),
        box(155, 300, 330, 52, 'plain', ['SSH qua Cloudflare']),
        box(710, 300, 340, 52, 'plain', ['herdr-bridge · cổng 8790']),
        edge([(320, 352), (320, 380)]),
        edge([(880, 352), (880, 380)]),
        box(155, 380, 330, 64, 'dark', ['PC Home', 'lệnh hệ thống']),
        box(700, 380, 360, 72, 'dark', ['Herdr', 'opencode · antigravity · hermes']),
        step(text(600, 476, 'Việc hệ thống đi kênh trái, có người duyệt. Nhắn việc cho agent đi kênh phải, qua cầu nối hẹp.', 'd-note', 15, MUTED)),
    ))


# ---------------------------------------------------------------- cs2. Đường đi một yêu cầu
def cs2():
    lanes = [(200, 'Người', 'plain'), (600, 'Duet', 'accent'), (1000, 'Agent trong Herdr', 'plain')]
    head = ''.join(box(cx - 100, 0, 200, 44, kind, [name]) for cx, name, kind in lanes)
    life = step(''.join(rule(cx, 44, cx, 452, 'life', dashed=True, col='#CFC6B8') for cx, _, _ in lanes))
    return svg(476, 'Đường đi của một yêu cầu, từ giọng nói tới agent', nl(
        head, life,
        edge([(200, 96), (594, 96)], label=(397, 84, 'nói yêu cầu')),
        box(470, 120, 260, 40, 'plain', ['xem danh sách · chọn agent']),
        edge([(606, 206), (994, 206)], label=(800, 194, 'gửi tin qua cầu nối')),
        box(838, 230, 324, 52, 'plain', ['tự sửa file · chạy lệnh', 'theo quyền của agent']),
        box(838, 300, 324, 44, 'bad', ['gặp lệnh cần quyền: dừng hỏi']),
        edge([(994, 374), (206, 374)], 'accent', label=(600, 362, 'người bấm đồng ý trên PC')),
        edge([(994, 426), (606, 426)], 'ok', label=(800, 414, 'trả kết quả')),
        step(text(1160, 470, 'Mỗi lệnh người duyệt một lần, dù đang trước máy hay ngoài đường.', 'd-note', 15, MUTED, anchor='end')),
    ))


# ---------------------------------------------------------------- cs3. Cầu nối làm được gì
def cs3():
    yrows = [40, 112, 184]
    can = ['Xem danh sách agent, trạng thái, thư mục', 'Đọc màn hình của một agent', 'Gửi một tin nhắn rồi chờ kết quả']
    cant = ['Tự chạy lệnh trên PC', 'Mở/đóng ô, đọc file trên PC', 'Bấm đồng ý khi agent hỏi quyền']
    parts = [tag(40, 22, 'CẦU NỐI LÀM ĐƯỢC', 'ok'), tag(640, 22, 'KHÔNG LÀM ĐƯỢC', 'accent')]
    parts += [box(40, y, 520, 60, 'ok', [s]) for y, s in zip(yrows, can)]
    parts += [box(640, y, 520, 60, 'bad', [s]) for y, s in zip(yrows, cant)]
    parts.append(step(text(40, 292, 'Agent luôn ở chế độ hỏi quyền. Ai có khoá cũng chỉ nhắn được việc, không điều khiển thẳng PC.', 'd-note', 15, MUTED, anchor='start')))
    return svg(304, 'Cây cầu cố tình làm hẹp: làm được gì, không làm được gì', nl(*parts))


# ---------------------------------------------------------------- cs4. Lối vào qua Cloudflare
def cs4():
    flow = [
        box(30, 30, 250, 64, 'plain', ['claude.ai', 'trợ lý Duet']),
        edge([(280, 62), (330, 62)]),
        box(330, 30, 260, 64, 'accent', ['Đường hầm Cloudflare', 'lối vào duy nhất']),
        edge([(590, 62), (640, 62)]),
        box(640, 30, 270, 64, 'plain', ['herdr-bridge :8790', 'chỉ nghe loopback']),
        edge([(910, 62), (960, 62)]),
        box(960, 30, 210, 64, 'dark', ['Herdr']),
    ]
    gates = [
        tag(40, 150, 'BỐN CHỐT KIỂM', 'accent'),
        box(30, 166, 270, 64, 'ok', ['Khoá API (Bearer)']),
        box(320, 166, 270, 64, 'warn', ['Chỉ dải IP Anthropic', 'khác thì báo 403']),
        box(610, 166, 270, 64, 'bad', ['Chặn tin “!” và “/lệnh”']),
        box(900, 166, 270, 64, 'plain', ['Khoá chỉ trong ô kết nối', 'không vào chat']),
    ]
    note = [step(text(40, 272, 'Lỗi hay gặp: 401 khoá sai · 403 sai dải IP · 502 hoặc 530 là hầm hoặc cầu nối tắt.', 'd-note', 15, MUTED, anchor='start'))]
    return svg(284, 'Lối vào qua Cloudflare, và bốn chốt kiểm', nl(*flow, *gates, *note))


CS_FILES = {
    f'{CS_DIR}/1-bon-lop-dieu-phoi.svg': cs1,
    f'{CS_DIR}/2-duong-di-mot-yeu-cau.svg': cs2,
    f'{CS_DIR}/3-cau-noi-lam-gi.svg': cs3,
    f'{CS_DIR}/4-duong-vao-cloudflare.svg': cs4,
}


FILES = {
    **CS_FILES,
    **GT_FILES,
    **GY_FILES,
    **CB_FILES,
    **PG_FILES,
    **PC_FILES,
    **ST_FILES,
    **HR_FILES,
    **OV_FILES,
    **VW_FILES,
    **RD_FILES,
    **HS_FILES,
    **ARCH_FILES,
    **VPN_FILES,
    f'{MH_DIR}/1-agent-theo-cong-cu.svg': h1, f'{MH_DIR}/2-dong-thoi-gian.svg': h2, f'{MH_DIR}/3-ba-nguon-sau-adapter.svg': h3,
    f'{MH_DIR}/4-bon-lop-cong.svg': h4, f'{MH_DIR}/5-cat-ngu-canh.svg': h5, f'{MH_DIR}/6-ban-lam-viec-chu-ky.svg': h6,
    f'{MH_DIR}/7-dieu-phoi-paseo.svg': h7,
    f'{NOTE_DIR}/1-so-do-doi-agent.svg': d1, f'{NOTE_DIR}/2-mot-tang-chay-test.svg': d2, f'{NOTE_DIR}/3-ngan-sach-test.svg': d3,
    f'{NOTE_DIR}/4-chuong-khong-ai-nghe.svg': d4, f'{NOTE_DIR}/5-pkill-n.svg': d5, f'{NOTE_DIR}/6-merge-chua-phai-chay.svg': d6,
    f'{CI_DIR}/1-ba-nhanh-ba-duong.svg': c1, f'{CI_DIR}/2-cong-tac-ci-runner.svg': c2, f'{CI_DIR}/3-nam-buoc-war-live.svg': c3,
    f'{CI_DIR}/4-workflow-theo-nhanh.svg': c4, f'{CI_DIR}/5-bon-file-vendor.svg': c5, f'{CI_DIR}/6-script-doc-mot-commit.svg': c6,
    f'{ELK_DIR}/1-duong-di-mot-dong-log.svg': e1, f'{ELK_DIR}/2-day-hay-keo.svg': e2, f'{ELK_DIR}/3-ghi-ben-truoc.svg': e3,
    f'{ELK_DIR}/4-ba-noi-ba-luat-don.svg': e4, f'{ELK_DIR}/5-mot-cong-mo-ra-ngoai.svg': e5, f'{ELK_DIR}/6-hai-ngay-dau.svg': e6,
    f'{ELK_DIR}/7-mot-dem-pc-ngu.svg': e7,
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
