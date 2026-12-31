"""銘柄数を30から225に増やしたときの試算(一時的なもの。公開ページは変えない)。
株価そのものは保存せず、日ごとの銘柄数の集計だけを trial_225.json に書く。"""
import json, re, time
from pathlib import Path
import pandas as pd
import yfinance as yf

here = Path(__file__).parent
root = here.parent.parent
all225 = (here / "codes.txt").read_text().strip().split(",")
src = (root / "scripts/fetch_data.py").read_text(encoding="utf-8")
s30 = re.findall(r'"(\d{4})\.T"', re.search(r"SAMPLE_TICKERS = \[(.*?)\]", src, re.S).group(1))
days = [r["date"] for r in json.loads((root / "public/fear-greed/data.json").read_text(encoding="utf-8"))["timeline"]]

started = time.time()
raw = yf.download([c + ".T" for c in all225], start="2025-01-20", auto_adjust=True, progress=False, threads=4)["Close"]
seconds = round(time.time() - started, 1)
raw.columns = [c.replace(".T", "") for c in raw.columns]
raw.index = pd.to_datetime(raw.index).tz_localize(None).normalize()
prices = {c: raw[c].dropna() for c in raw.columns if raw[c].notna().sum() >= 20}

def count(codes, day):
    t = pd.Timestamp(day)
    adv = flat = dec = high = low = ranged = 0
    for c in codes:
        s = prices.get(c)
        if s is None:
            continue
        s = s[s.index <= t]
        if len(s) < 20 or s.index[-1] != t:
            continue
        now, before = float(s.iloc[-1]), float(s.iloc[-2])
        adv += now > before
        dec += now < before
        flat += now == before
        year = s[s.index > t - pd.DateOffset(years=1)]
        lo, hi = float(year.min()), float(year.max())
        if hi > lo:
            pos = (now - lo) / (hi - lo)
            high += pos > 0.9
            low += pos < 0.1
            ranged += 1
    return [adv, flat, dec, high, low, ranged]

market = sorted({d.strftime("%Y-%m-%d") for d in raw.dropna(how="all").index if raw.loc[d].notna().sum() > 100})
first = max(0, market.index(next(d for d in market if d >= days[0])) - 10)
out = {
    "columns": ["値上がり", "変わらず", "値下がり", "高値圏", "安値圏", "高安の対象"],
    "download_seconds": seconds,
    "missing": [c for c in all225 if c not in prices],
    "short_history": {c: str(prices[c].index[0].date()) for c in prices if prices[c].index[0] > pd.Timestamp("2025-02-17")},
    "rows": {d: {"30": count(s30, d), "225": count(all225, d)} for d in market[first:]},
}
(here / "trial_225.json").write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding="utf-8")
print(seconds, "秒 / 取れなかった銘柄:", out["missing"], "/ 日数:", len(out["rows"]))
