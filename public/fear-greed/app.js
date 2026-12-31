/* Fear & Greed Index 日本版 — data.json を読んで画面を描く。ライブラリは使わない。 */
(function () {
    'use strict';

    const LEVELS = [
        { max: 25, name: '極度の恐怖', range: '0〜25', headline: '強い不安が広がっています', text: '投資家が過度に悲観的。逆張りの買い機会の可能性' },
        { max: 45, name: '恐怖', range: '25〜45', headline: '不安のほうが勝っています', text: '投資家が慎重。市場に不安感が漂う' },
        { max: 55, name: '中立', range: '45〜55', headline: '不安と強気がつり合っています', text: '市場心理がバランスしている状態' },
        { max: 75, name: '貪欲', range: '55〜75', headline: '強気のほうが勝っています', text: '投資家が楽観的。リスク選好が高まる' },
        { max: 100, name: '極度の貪欲', range: '75〜100', headline: 'かなり過熱しています', text: '市場が過熱。調整リスクに注意' },
    ];
    const INK = '#2f4358';
    const $ = id => document.getElementById(id);
    const levelOf = score => LEVELS.findIndex(level => score <= level.max);
    const esc = value => String(value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const signed = value => `${value >= 0 ? '+' : '−'}${Math.abs(value)}%`;
    const num = value => Number(value).toLocaleString('ja-JP');

    // '2026-12-30' → '12月30日'
    function day(iso) {
        const [, month, date] = iso.split('-').map(Number);
        return `${month}月${date}日`;
    }

    /* 顔: スコアで顔色、口、眉、目が変わる */
    function face(score) {
        const level = levelOf(score);
        const mood = (score - 50) / 50;
        const line = `fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"`;
        const eyes = level === 4
            ? `<path d="M27 46q6-8 12 0M61 46q6-8 12 0" ${line}/>`
            : `<ellipse cx="34" cy="45" rx="3.6" ry="${level === 0 ? 5.6 : 4.6}" fill="${INK}"/><ellipse cx="66" cy="45" rx="3.6" ry="${level === 0 ? 5.6 : 4.6}" fill="${INK}"/>`;
        const brows = level < 2 ? `<path d="M26 ${35 - level}l12-${6 - level * 2}M74 ${35 - level}l-12-${6 - level * 2}" ${line}/>` : '';
        const mouth = level === 0
            ? `<path d="M34 71q5.3-7 10.6 0t10.6 0t10.6 0" ${line}/>`
            : level === 4
                ? `<path d="M31 60q19 5 38 0q-3 20-19 20t-19-20z" fill="#fff" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>`
                : `<path d="M33 ${66 - mood * 5}q17 ${(mood * 34).toFixed(1)} 34 0" ${line}/>`;
        const cheeks = level > 2 ? '<ellipse cx="23" cy="58" rx="6.5" ry="4.2" fill="#fff" opacity=".45"/><ellipse cx="77" cy="58" rx="6.5" ry="4.2" fill="#fff" opacity=".45"/>' : '';
        const sweat = level === 0 ? '<path d="M84 20q7 9 0 13q-7-4 0-13z" fill="#fff"/>' : '';
        return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="var(--l${level})"/>${cheeks}${brows}${eyes}${mouth}${sweat}</svg>`;
    }

    function renderHero(data) {
        const { score } = data.overall;
        const level = levelOf(score);
        $('hero').style.setProperty('--tint', `var(--t${level})`);
        $('hero-face').innerHTML = face(score);
        $('logo-face').innerHTML = face(score);
        $('headline').innerHTML = `<span>日本の株式市場は、</span><span>${LEVELS[level].headline}</span>`;
        $('score').textContent = score.toFixed(1);
        $('score-label').textContent = LEVELS[level].name;
        $('scale').innerHTML = [25, 20, 10, 20, 25].map((width, i) => `<i style="width:${width}%;--c:var(--l${i})"></i>`).join('')
            + `<b style="left:${score}%"></b><span style="left:0">0 恐怖</span><span style="left:50%">50</span><span style="left:100%">貪欲 100</span>`;
        $('basis').textContent = `${day(data.trading_day)}の株価で計算`;
        $('updated').textContent = data.updated;
        $('updated').setAttribute('datetime', data.updated_iso);
    }

    function renderPast(data) {
        const o = data.overall;
        const points = [
            ['1年前', o.year_ago, o.year_ago_date],
            ['1ヶ月前', o.month_ago, o.month_ago_date],
            ['1週間前', o.week_ago, o.week_ago_date],
            ['前の取引日', o.previous_close, o.previous_close_date],
        ].filter(([, score]) => typeof score === 'number'); // 記録がない期間は出さない
        $('past').innerHTML = points.map(([label, score, date]) =>
            `<li><span>${face(score)}</span><small>${label} <span>${day(date)}</span></small><b>${score.toFixed(1)}<em>${LEVELS[levelOf(score)].name}</em></b></li>`).join('');

        const markets = [['日経225', data.market.nikkei225], ['TOPIX連動ETF', data.market.topix_etf]];
        $('market').innerHTML = markets.filter(([, m]) => m && m.value).map(([name, m]) =>
            `<div><dt>${name}</dt><dd>${num(m.value)}</dd><dd>${signed(m.change_pct)}</dd></div>`).join('');
    }

    /* 折れ線。lines: [{ values, color, dash }]、onPick(i) で指した日を返す */
    function lineChart(svg, dates, lines, { min, max, ticks, bands, onPick }) {
        let picked = dates.length - 1;
        const pad = { left: 6, right: 14 + 8 * Math.max(...ticks.map(t => num(t).length)), top: 8, bottom: 28 };
        function draw() {
            const width = svg.clientWidth, height = svg.clientHeight;
            if (!width) return;
            const last = dates.length - 1;
            const x = i => pad.left + (width - pad.left - pad.right) * i / last;
            const y = v => pad.top + (height - pad.top - pad.bottom) * (1 - (v - min) / (max - min));
            const plotRight = width - pad.right;
            let out = (bands || []).map(([from, to, color]) =>
                `<rect x="${pad.left}" y="${y(to)}" width="${plotRight - pad.left}" height="${y(from) - y(to)}" fill="${color}"/>`).join('');
            out += ticks.map(t => (bands ? '' : `<line x1="${pad.left}" x2="${plotRight}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/>`)
                + `<text x="${plotRight + 8}" y="${y(t) + 4.5}">${num(t)}</text>`).join('');
            let month = dates[0].slice(0, 7), labelEnd = -60;
            const minGap = dates.length > 120 ? 74 : 52;
            dates.forEach((date, i) => {
                if (date.slice(0, 7) === month) return;
                month = date.slice(0, 7);
                if (x(i) - labelEnd < minGap || x(i) > plotRight - 26) return;
                labelEnd = x(i);
                out += `<text x="${x(i)}" y="${height - 7}">${Number(month.slice(5))}月</text>`;
            });
            lines.forEach(({ values, color, dash }) => {
                let path = '', pen = 'M';
                values.forEach((v, i) => {
                    if (v === null) { pen = 'M'; return; }
                    path += `${pen}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
                    pen = 'L';
                });
                out += `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"${dash ? ' stroke-dasharray="7 6"' : ''}/>`;
            });
            if (onPick) {
                const value = lines[0].values[picked];
                out += `<line x1="${x(picked)}" x2="${x(picked)}" y1="${pad.top}" y2="${height - pad.bottom}" stroke="${INK}" stroke-width="1.2"/>`
                    + `<circle cx="${x(picked)}" cy="${y(value)}" r="7" fill="var(--l${levelOf(value)})" stroke="${INK}" stroke-width="2.4"/>`;
                onPick(picked);
            }
            svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
            svg.innerHTML = out;
        }
        if (onPick) {
            const move = event => {
                const box = svg.getBoundingClientRect();
                const ratio = (event.clientX - box.left - pad.left) / (box.width - pad.left - pad.right);
                picked = Math.max(0, Math.min(dates.length - 1, Math.round(ratio * (dates.length - 1))));
                draw();
            };
            svg.onpointermove = move;
            svg.onpointerdown = move;
            svg.onpointerleave = () => { picked = dates.length - 1; draw(); };
        }
        if (svg.sizeWatcher) svg.sizeWatcher.disconnect();
        svg.sizeWatcher = new ResizeObserver(draw);
        svg.sizeWatcher.observe(svg);
        draw();
    }

    function renderTimeline(timeline) {
        const ranges = [['1ヶ月', 21], ['3ヶ月', 63], ['すべて', timeline.length]];
        let current = 2;
        const bands = [[0, 25, 'var(--t0)'], [25, 45, 'var(--t1)'], [45, 55, 'var(--t2)'], [55, 75, 'var(--t3)'], [75, 100, 'var(--t4)']];
        function show() {
            const rows = timeline.slice(-ranges[current][1]);
            $('ranges').querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === current)));
            lineChart($('history-chart'), rows.map(r => r.date), [{ values: rows.map(r => r.score), color: INK }], {
                min: 0, max: 100, ticks: [0, 25, 50, 75, 100], bands,
                onPick: i => { $('readout').innerHTML = `${day(rows[i].date)}　<b>${rows[i].score.toFixed(1)}</b>　${LEVELS[levelOf(rows[i].score)].name}`; },
            });
        }
        $('ranges').innerHTML = ranges.map(([label], i) => `<button type="button" id="range-${i}">${label}</button>`).join('');
        ranges.forEach((_, i) => { $(`range-${i}`).onclick = () => { current = i; show(); }; });
        show();
    }

    // いまの状態を、数字の入った短い文にする
    const FACTS = {
        momentum: d => `日経平均は、125日平均より${Math.abs(d.deviation)}%${d.deviation < 0 ? '低い' : '高い'}`,
        strength: d => `${d.total}銘柄のうち、高値に近いのが${d.highs}、安値に近いのが${d.lows}`,
        breadth: d => `${d.advances + d.declines}銘柄のうち、${d.advances}銘柄が値上がり`,
        put_call: d => `日経平均は直近5日、1日平均で${Math.abs(d.avg_5d_return).toFixed(2)}%の${d.avg_5d_return < 0 ? '下落' : '上昇'}`,
        volatility: d => `変動率は${d.current.toFixed(1)}%。50日平均の${d.ma50.toFixed(1)}%より${d.current < d.ma50 ? '小さい' : '大きい'}`,
        safe_haven: d => `20日間で、株は${signed(d.stock_20d_return)}、国内債券は${signed(d.bond_20d_return)}`,
        junk_bond: d => `20日間で、社債は${signed(d.corp_20d_return)}、国内債券は${signed(d.safe_20d_return)}`,
    };
    function fact(ind) {
        try {
            const text = FACTS[ind.id](ind.detail);
            if (!/undefined|NaN/.test(text)) return text;
        } catch (e) { /* 下の文を出す */ }
        return 'データを取得できなかったため、中立の50点で計算';
    }

    function niceTicks(values) {
        const low = Math.min(...values), high = Math.max(...values);
        const raw = (high - low) / 3, unit = 10 ** Math.floor(Math.log10(raw));
        const step = [1, 2, 5, 10].map(m => m * unit).find(s => s >= raw);
        const ticks = [];
        for (let t = Math.floor(low / step) * step; t < high + step; t += step) ticks.push(t);
        return ticks;
    }

    function renderIndicators(indicators) {
        $('indicator-list').innerHTML = indicators.map(ind => {
            const level = levelOf(ind.score);
            const main = ind.chart.close || ind.chart.volatility;
            return `<details id="ind-${esc(ind.id)}"><summary>${face(ind.score)}<span><h3>${esc(ind.name)}</h3><span class="fact">${esc(fact(ind))}</span></span>`
                + `<span class="meter">${Math.round(ind.score)}　${LEVELS[level].name}<span class="track"><i style="left:${ind.score}%;--c:var(--l${level})"></i></span></span><span class="arrow"></span></summary>`
                + `<div class="more"><p>${esc(ind.description)}</p>${main ? `<p class="keys"><span style="--k:${INK}">${ind.chart.close ? '日経平均' : '20日間の変動率（%）'}</span><span class="avg" style="--k:var(--l4)">${ind.chart.close ? '125日平均' : '50日平均'}</span></p><svg class="chart" role="img" aria-label="${esc(ind.name)}の1年間の推移"></svg>` : ''}</div></details>`;
        }).join('');
        indicators.forEach(ind => {
            const main = ind.chart.close || ind.chart.volatility;
            const average = ind.chart.ma125 || ind.chart.ma50;
            if (!main || !average) return;
            const box = $(`ind-${ind.id}`);
            box.addEventListener('toggle', () => {
                if (!box.open) return;
                const ticks = niceTicks([...main, ...average].filter(v => v !== null));
                lineChart(box.querySelector('.chart'), ind.chart.dates, [{ values: main, color: INK }, { values: average, color: 'var(--l4)', dash: true }],
                    { min: ticks[0], max: ticks[ticks.length - 1], ticks });
            });
        });
    }

    function renderGuide() {
        $('levels').innerHTML = LEVELS.map((level, i) =>
            `<li><span>${face([10, 35, 50, 65, 90][i])}</span><div><b>${level.name}</b><small>${level.range}</small><p>${level.text}</p></div></li>`).join('');
    }

    function showError(message) {
        $('headline').textContent = message;
        const button = document.createElement('button');
        button.className = 'retry';
        button.textContent = 'もう一度読み込む';
        button.onclick = () => location.reload();
        $('headline').after(button);
    }

    renderGuide();
    $('hero-face').innerHTML = $('logo-face').innerHTML = face(50);
    fetch('/fear-greed/data.json')
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(data => {
            renderHero(data);
            renderPast(data);
            renderTimeline(data.timeline);
            renderIndicators(data.indicators);
        })
        .catch(error => {
            console.error('Error loading data:', error);
            showError('データを読み込めませんでした');
        });
})();
