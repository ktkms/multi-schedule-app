import type { Movie } from './model';
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const ink = '#191536',
  white = '#faf9ff',
  purple = '#6046ef',
  lime = '#dcff72',
  colors = ['#b4e7ff', '#ffc1dc', lime, '#ffb58b'];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3;
function pop(x: number) {
  const z = clamp(x) - 1;
  return 1 + 2.45 * z ** 3 + 1.45 * z ** 2;
}
export function draw(
  c: Context,
  m: Movie,
  t: number,
  logo: ImageBitmap | null,
  reducedMotion = false,
) {
  const { events, year, months, answered, made, total, size } = m,
    n = events.length;
  const scene = m.scenes.find((s) => t < s.start + s.length) ?? m.scenes[m.scenes.length - 1];
  const { kind, offset, start } = scene;
  // 動きを減らす場合は、各シーンの情報がすべて出揃った位置で固定する。
  const u = reducedMotion ? Math.min(scene.length - 0.05, 1.5) : t - start;
  const ending = kind === 'end',
    list = kind === 'list',
    bright = list || kind === 'responses';
  const fg = bright ? ink : white;
  const box = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  const text = (v: string | number, y: number, s: number, color = fg, x = 360, max = 618) => {
    c.font = 'bold ' + s + 'px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(String(v), x, y, max);
  };
  // 省略するのはイベント名だけ。集計値は単位まで表示する。
  const shortTitle = (title: string) => {
    const chars = Array.from(title);
    return chars.length > 26 ? chars.slice(0, 25).join('') + '…' : title;
  };
  const star = (x: number, y: number, r: number, a: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const b = a + (i * Math.PI) / 5,
        d = i % 2 ? r * 0.51 : r;
      c.lineTo(x + d * Math.cos(b), y + d * Math.sin(b));
    }
    c.closePath();
    c.fill();
  };
  const stamp = (y: number, w: number) => {
    if (logo) c.drawImage(logo, 360 - w / 2, y - w / 2, w, w);
    else star(360, y, w * 0.35, -1.57, purple);
  };
  box(
    0,
    0,
    720,
    1280,
    0,
    list
      ? colors[(offset / size) % 4]
      : kind === 'responses'
        ? lime
        : kind === 'count'
          ? purple
          : ink,
  );
  if (kind === 'intro' || ending || kind === 'count') {
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10 + 0.4 * ease(u / 0.85) + u * 0.08,
        r = (i % 2 ? 1.08 : 1) * (0.72 + 0.28 * pop(u / 0.6));
      star(
        360 + 359 * r * Math.cos(a),
        634 + 490 * r * Math.sin(a),
        ((i % 3) * 7 + 13) * (ending ? 1 - ease((u - 1.6) / 0.9) : 1),
        a + u,
        colors[i % 4],
      );
    }
  }
  if (kind === 'intro' || ending) {
    stamp(346 + 220 * (1 - ease(u / 0.45)), 195 * pop(u / 0.38));
    text('DaySynth', 474, 46);
    if (ending) {
      text(year + '年の記録', 590, 36);
      text('イベント ' + n + '件', 677, 44, lime, 360, 550);
      text(
        total
          ? '集まった回答 ' + total + '件'
          : '活動した月 ' + months.filter(Boolean).length + 'か月',
        750,
        44,
        lime,
        360,
        550,
      );
      if (u > 0.35) text('次は何をしよう？', 880 + 55 * (1 - pop((u - 0.35) / 0.4)), 56);
      box(0, 0, 720, 1280, 0, 'rgba(25,21,54,' + clamp((u - 2) / 0.46) + ')');
    } else {
      if (u > 0.28) text(year, 670, Math.max(1, 173 * pop((u - 0.28) / 0.4)), lime);
      if (u > 0.8) text('一年を振り返ろう', 845 + 60 * (1 - pop((u - 0.8) / 0.34)), 46);
    }
    return;
  }
  text('DaySynth', 102, 31, fg, 140);
  text(year + '   /   RECAP', 102, 24, fg, 560);
  if (kind === 'count') {
    text(year + '年', 351, 66);
    text(
      made && answered ? '関わったイベント' : made ? '作成したイベント' : '回答したイベント',
      451,
      41,
    );
    text(
      Math.round(n * ease((u + 0.04) / 0.42)),
      661,
      298 * pop((u + 0.06) / 0.31),
      lime,
      360,
      520,
    );
    text('件', 863, 56);
  } else if (list) {
    const page = events.slice(offset, offset + size),
      solo = size === 1;
    const month = Number(page[0].date.slice(5, 7)),
      last = Number(page[page.length - 1].date.slice(5, 7));
    text(
      (month === last ? month : month + '〜' + last) + '月',
      size > 4 ? 220 : 300,
      80,
      ink,
      241,
      390,
    );
    star(568, size > 4 ? 220 : 300, 78 * pop(u / 0.25), u + ease(u / 0.35) * 2, white);
    star(568, size > 4 ? 220 : 300, 49 * pop(u / 0.25), u + ease(u / 0.35) * 2, purple);
    const gap = size > 4 ? 100 : 151;
    page.forEach((e, i) => {
      const x = 50 + 680 * (1 - ease((u - i * 0.024) / 0.19)),
        y = 702 + (i - (page.length - 1) / 2) * gap,
        h = solo ? 335 : gap - 16;
      box(x, y - h / 2 + 6, 620, h, 24, ink);
      box(x, y - h / 2, 620, h, 24, white);
      text(
        e.date.slice(5).replace('-', '/'),
        solo ? y - 86 : y,
        solo ? 42 : 28,
        purple,
        x + (solo ? 310 : 78),
      );
      text(
        shortTitle(e.title),
        solo ? y + 36 : y,
        solo ? 54 : 37,
        ink,
        x + (solo ? 310 : 375),
        solo ? 560 : 452,
      );
      if (solo) text(e.made && e.answered ? '作成 ＋ 回答' : e.made ? '作成' : '回答', 981, 34);
    });
    text(
      offset +
        1 +
        (page.length > 1 ? '〜' + (offset + page.length) : '') +
        '件目   /   全' +
        n +
        '件',
      1151,
      26,
    );
  } else if (kind === 'chart') {
    const peak = Math.max(...months),
      ties = months.filter((v) => v === peak).length;
    text('最もイベントが多かった月', 282, 45);
    text(
      ties === 1 ? months.indexOf(peak) + 1 + '月' : '同率で' + ties + 'か月',
      450,
      Math.max(1, 149 * pop(u / 0.32)),
      lime,
    );
    text((ties > 1 ? '各' : '') + peak + '件', 602, 50);
    months.forEach((v, i) => {
      const x = 74 + i * 52,
        h = ((262 * v) / peak) * pop((u - 0.025 * i) / 0.38),
        color = v === peak ? lime : '#a59aff';
      box(x - 19, 987 - h, 38, h + 5, 10, color);
      text(i + 1, 1037, 23, white, x);
      if (v) text(v, 959 - h, 25, color, x, 50);
    });
    text('月別のイベント数', 1110, 25);
  } else if (kind === 'memory') {
    text('イベントに関わった月', 255, 45);
    text(months.filter(Boolean).length + 'か月', 413, Math.max(1, 132 * pop(u / 0.28)), lime);
    months.forEach((v, i) => {
      const x = 74 + i * 52;
      box(x - 21, 523, 42, 42, 21, v ? lime : '#423b6d');
      text(i + 1, 544, 20, v ? ink : white, x);
    });
    [events[0], events[n - 1]].forEach((e, i) => {
      const x = 50 + 700 * (1 - ease((u - 0.12 - 0.17 * i) / 0.24)),
        y = 750 + 210 * i;
      box(x, y - 90, 620, 180, 24, colors[i * 2]);
      text(
        (i ? '最後' : '最初') + 'の1件   /   ' + e.date.slice(5).replace('-', '/'),
        y - 41,
        29,
        ink,
        x + 310,
      );
      text(shortTitle(e.title), y + 33, 43, ink, x + 310, 550);
    });
  } else if (kind === 'roles') {
    text('あなたの一年', 269, 60);
    [answered, made].forEach((v, i) => {
      const x = 54 + 690 * (1 - ease((u - 0.16 * i) / 0.25)),
        y = 480 + 237 * i;
      box(x, y - 101, 612, 202, 32, colors[2 * i]);
      text(i ? '作成したイベント' : '回答したイベント', y, 35, ink, x + 194, 320);
      text(v + '件', y, 75, ink, x + 477, 211);
    });
    const both = made + answered - n;
    text(both ? 'うち' + both + '件は作成と回答の両方' : '合わせて' + n + '件', 948, 35);
  } else {
    const own = events.filter((e) => e.made),
      best = own.reduce((a, b) => ((b.responses ?? 0) > (a.responses ?? 0) ? b : a));
    const unique = own.filter((e) => e.responses === best.responses).length === 1;
    text('あなたの企画に集まった回答', 265, 43);
    text(Math.round(total * ease(u / 0.38)), 469, 228 * pop((u + 0.04) / 0.4), purple);
    text(made > 1 ? '件（延べ）' : '件', 652, 39);
    const x = 50 + 700 * (1 - ease((u - 0.33) / 0.26));
    box(x, 752, 620, 256, 31, ink);
    text(
      made === 1
        ? '作成したイベント'
        : unique
          ? '最多の回答   /   ' + best.responses + '件'
          : '回答が集まったイベント',
      824,
      32,
      lime,
      x + 310,
    );
    text(
      unique
        ? shortTitle(best.title)
        : own.filter((e) => e.responses).length + '件  /  全' + made + '件',
      922,
      49,
      white,
      x + 310,
      555,
    );
  }
  box(0, 1269, (720 * (reducedMotion ? start : t)) / m.duration, 11, 0, fg);
}
