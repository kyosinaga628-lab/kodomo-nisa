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
    const INK = '#29455f';
    // 0〜100のスコアの色。style.css の --ramp と同じ値にする
    const RAMP = [[0, 0x2b, 0x63, 0x9c], [25, 0x6f, 0xa3, 0xcc], [45, 0xc5, 0xd9, 0xe3], [50, 0xf1, 0xe6, 0xcb], [55, 0xf6, 0xd9, 0xb4], [75, 0xe9, 0x8b, 0x62], [100, 0xbf, 0x3f, 0x35]];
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

    function colorOf(score) {
        const i = Math.max(1, RAMP.findIndex(stop => score <= stop[0]));
        const [low, high] = [RAMP[i - 1], RAMP[i]];
        const t = (score - low[0]) / (high[0] - low[0]);
        return `rgb(${[1, 2, 3].map(k => Math.round(low[k] + (high[k] - low[k]) * t)).join(',')})`;
    }

    /* 30銘柄と225銘柄の比較。本体の表示とは別に読み、失敗しても他に影響させない */
    function renderCheck(check) {
        lineChart($('check-chart'), check.dates, [{ values: check.n30, color: INK }, { values: check.n225, color: '#c4473b', dash: true }],
            { min: 0, max: 100, ticks: [0, 25, 50, 75, 100] });
    }

    function renderHero(data) {
        const { score } = data.overall;
        const level = LEVELS[levelOf(score)];
        $('headline').innerHTML = `<span>日本の株式市場は、</span><span>${level.headline}</span>`;
        $('score').textContent = score.toFixed(1);
        $('score-label').textContent = level.name;
        $('scale').innerHTML = `<i style="left:${score}%"></i><span>0 恐怖</span><span>50</span><span>貪欲 100</span>`;
        $('basis').textContent = `${day(data.trading_day)}の株価で計算`;
        $('updated').textContent = data.updated;
        $('updated').setAttribute('datetime', data.updated_iso);
        $('fact-day').textContent = day(data.trading_day);
        $('fact-time').textContent = data.updated;
        $('fact-days').textContent = `${data.timeline.length}取引日`;
    }

    /* 1日1本の色の帯。右端がいちばん新しい日 */
    function renderStripes(timeline) {
        const box = $('stripes');
        const last = timeline.length - 1;
        const show = i => {
            const row = timeline[i];
            $('stripe-readout').textContent = `${day(row.date)}　${row.score.toFixed(1)}　${LEVELS[levelOf(row.score)].name}`;
            box.querySelector('b').style.left = `${(i + 0.5) / timeline.length * 100}%`;
        };
        box.innerHTML = `<svg viewBox="0 0 ${timeline.length} 1" preserveAspectRatio="none" shape-rendering="crispEdges">${timeline.map((row, i) =>
            `<rect x="${i}" width="1.05" height="1" fill="${colorOf(row.score)}"/>`).join('')}</svg><b></b>`;
        const pick = event => {
            const area = box.getBoundingClientRect();
            show(Math.max(0, Math.min(last, Math.floor((event.clientX - area.left) / area.width * timeline.length))));
        };
        box.onpointermove = pick;
        box.onpointerdown = pick;
        box.onpointerleave = () => show(last);
        show(last);
    }

    function renderPast(data) {
        const o = data.overall;
        const scores = [
            ['前の取引日', o.previous_close, o.previous_close_date],
            ['1週間前', o.week_ago, o.week_ago_date],
            ['1ヶ月前', o.month_ago, o.month_ago_date],
            ['1年前', o.year_ago, o.year_ago_date],
        ].filter(([, score]) => typeof score === 'number') // 記録がない期間は出さない
            .map(([label, score, date]) => [`${label}<small>${day(date)}</small>`, score.toFixed(1), `<i style="background:${colorOf(score)}"></i>${LEVELS[levelOf(score)].name}`]);
        const markets = [['日経225', data.market.nikkei225], ['TOPIX連動ETF', data.market.topix_etf]].filter(([, m]) => m && m.value)
            .map(([name, m]) => [`${name}<small>前日比</small>`, num(m.value), signed(m.change_pct)]);
        $('past').innerHTML = [...scores, ...markets].map(([term, value, note]) => `<div><dt>${term}</dt><dd>${value}</dd><dd>${note}</dd></div>`).join('');
    }

    /* 折れ線。lines: [{ values, color, dash }]、onPick(i) で指した日を返す */
    function lineChart(svg, dates, lines, { min, max, ticks, onPick }) {
        let picked = dates.length - 1;
        const pad = { left: 0, right: 16 + 8 * Math.max(...ticks.map(t => num(t).length)), top: 8, bottom: 28 };
        function draw() {
            const width = svg.clientWidth, height = svg.clientHeight;
            if (!width) return;
            const last = dates.length - 1;
            const x = i => pad.left + (width - pad.left - pad.right) * i / last;
            const y = v => pad.top + (height - pad.top - pad.bottom) * (1 - (v - min) / (max - min));
            const plotRight = width - pad.right;
            let out = ticks.map(t => `<line x1="${pad.left}" x2="${plotRight}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/>`
                + `<text x="${plotRight + 10}" y="${y(t) + 4.5}">${num(t)}</text>`).join('');
            let month = dates[0].slice(0, 7), labelEnd = -60;
            const minGap = dates.length > 120 ? 74 : 52;
            // 1ヶ月の表示では月の変わり目がほとんど入らないので、5取引日ごとに日付を出す
            const short = dates.length <= 31;
            dates.forEach((date, i) => {
                if (short) {
                    if (i % 5 || x(i) > plotRight - 40) return;
                    out += `<text x="${x(i)}" y="${height - 7}">${day(date)}</text>`;
                    return;
                }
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
                out += `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"${dash ? ' stroke-dasharray="5 5"' : ''}/>`;
            });
            if (onPick) {
                const value = lines[0].values[picked];
                out += `<line x1="${x(picked)}" x2="${x(picked)}" y1="${pad.top}" y2="${height - pad.bottom}" stroke="${INK}" stroke-width="1"/>`
                    + `<circle cx="${x(picked)}" cy="${y(value)}" r="6" fill="${colorOf(value)}" stroke="#fff" stroke-width="2"/>`;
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
        function show() {
            const rows = timeline.slice(-ranges[current][1]);
            $('ranges').querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === current)));
            lineChart($('history-chart'), rows.map(r => r.date), [{ values: rows.map(r => r.score), color: INK }], {
                min: 0, max: 100, ticks: [0, 25, 50, 75, 100],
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
            const main = ind.chart.close || ind.chart.volatility;
            return `<details id="ind-${esc(ind.id)}"><summary><span><h3>${esc(ind.name)}</h3><span class="fact">${esc(fact(ind))}</span></span>`
                + `<span class="meter"><b>${Math.round(ind.score)}</b>${LEVELS[levelOf(ind.score)].name}</span><span class="track"><i style="left:${ind.score}%;background:${colorOf(ind.score)}"></i></span><span class="sign"></span></summary>`
                + `<div class="more"><p>${esc(ind.description)}</p>${main ? `<p class="keys"><span style="--k:${INK}">${ind.chart.close ? '日経平均' : '20日間の変動率（%）'}</span><span class="avg" style="--k:#cf5a44">${ind.chart.close ? '125日平均' : '50日平均'}</span></p><svg class="chart" role="img" aria-label="${esc(ind.name)}の1年間の推移"></svg>` : ''}</div></details>`;
        }).join('');
        indicators.forEach(ind => {
            const main = ind.chart.close || ind.chart.volatility;
            const average = ind.chart.ma125 || ind.chart.ma50;
            if (!main || !average) return;
            const box = $(`ind-${ind.id}`);
            box.addEventListener('toggle', () => {
                if (!box.open) return;
                const ticks = niceTicks([...main, ...average].filter(v => v !== null));
                lineChart(box.querySelector('.chart'), ind.chart.dates, [{ values: main, color: INK }, { values: average, color: '#cf5a44', dash: true }],
                    { min: ticks[0], max: ticks[ticks.length - 1], ticks });
            });
        });
    }

    function renderGuide() {
        $('levels').innerHTML = LEVELS.map((level, i) =>
            `<li style="--c:${colorOf([10, 35, 50, 65, 90][i])}"><b>${level.name}</b><small>${level.range}</small><p>${level.text}</p></li>`).join('');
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
    fetch('/fear-greed-next/check-225.json')
        .then(response => response.json())
        .then(renderCheck)
        .catch(error => console.error('Error loading check:', error));
    fetch('/fear-greed/data.json')
        .then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        })
        .then(data => {
            renderHero(data);
            renderStripes(data.timeline);
            renderPast(data);
            renderTimeline(data.timeline);
            renderIndicators(data.indicators);
        })
        .catch(error => {
            console.error('Error loading data:', error);
            showError('データを読み込めませんでした');
        });
})();
