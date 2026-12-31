#!/usr/bin/env python3
"""
Fear & Greed Index 日本版 - データ取得スクリプト
yfinance を用いて日本市場の7指標を取得しスコアリングする。
出力: data.json

エラーハンドリング:
- 各指標は独立して計算。1つが失敗しても他は正常に動作。
- 日経225が取得できないときは data.json に触れずに終了する。
- 取得した株価が記録済みの取引日より古いときも data.json を上書きしない。

過去のスコア:
- data.json の timeline は「実際に出したスコア」の記録。毎回、同じ取引日の行を
  置き換えるか末尾に足すだけで、過去の行は計算し直さない。
- 前の取引日・1週間前・1ヶ月前・1年前は、すべてこの記録から引く。
- ネットワークエラー時はリトライ。
"""

import json
import os
import sys
import time
import datetime
import traceback
import numpy as np
import yfinance as yf

# ============================================================
# 設定
# ============================================================

MAX_RETRIES = 3
RETRY_DELAY = 5  # 秒
OUTPUT_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "fear-greed", "data.json")
JST = datetime.timezone(datetime.timedelta(hours=9))  # 実行環境(GitHub Actions)は UTC
TIMELINE_BASIS = "recorded"  # timeline が実績の記録であることを示す印

# ============================================================
# ユーティリティ
# ============================================================

def clamp(v, lo=0, hi=100):
    return max(lo, min(hi, v))

def score_label(score):
    if score <= 25:
        return "極度の恐怖"
    elif score <= 45:
        return "恐怖"
    elif score <= 55:
        return "中立"
    elif score <= 75:
        return "貪欲"
    else:
        return "極度の貪欲"

def get_close(df):
    """yfinance の MultiIndex DataFrame から Close の Series を取得"""
    close = df['Close']
    if hasattr(close, 'columns'):
        close = close.iloc[:, 0]
    return close.dropna()

def safe_series(series):
    """NaN を除去して list に変換"""
    s = series.dropna()
    return [round(float(s.iloc[i]), 2) for i in range(len(s))]

def aligned_series(series):
    """日付と同じ長さの list に変換。値がまだない日(移動平均の最初など)は None"""
    return [None if np.isnan(v) else round(float(v), 2) for v in series]

def date_str(dt):
    if hasattr(dt, 'strftime'):
        return dt.strftime('%Y-%m-%d')
    return str(dt)[:10]

def download_with_retry(ticker, period="1y", **kwargs):
    """リトライ付きでyfinanceからダウンロード"""
    last_error = None
    for attempt in range(MAX_RETRIES):
        try:
            data = yf.download(ticker, period=period, progress=False,
                               auto_adjust=True, **kwargs)
            if data is not None and not data.empty:
                return data
            if attempt < MAX_RETRIES - 1:
                print(f"    ⚠ {ticker}: データ空。リトライ中... ({attempt + 1}/{MAX_RETRIES})")
                time.sleep(RETRY_DELAY)
        except Exception as e:
            last_error = e
            if attempt < MAX_RETRIES - 1:
                print(f"    ⚠ {ticker}: エラー発生 ({e})。リトライ中... ({attempt + 1}/{MAX_RETRIES})")
                time.sleep(RETRY_DELAY)
    print(f"    ✗ {ticker}: データ取得に失敗 (最終エラー: {last_error})")
    return None

def now_jst():
    return datetime.datetime.now(JST)

def load_timeline():
    """記録済みのスコアを data.json から読む。

    読めないまま続けると記録を消してしまうため、ファイルがあるのに
    読めない・記録の印がない場合は例外で止める。
    """
    if not os.path.exists(OUTPUT_PATH):
        return []
    with open(OUTPUT_PATH, "r", encoding="utf-8") as f:
        existing = json.load(f)
    if existing.get("timeline_basis") != TIMELINE_BASIS:
        raise RuntimeError("data.json の timeline が実績の記録ではありません")
    return existing["timeline"]

def upsert_timeline(timeline, entry):
    """同じ取引日の行を置き換え、なければ足す(日付順)"""
    rows = [row for row in timeline if row["date"] != entry["date"]]
    rows.append(entry)
    return sorted(rows, key=lambda row: row["date"])

def months_before(day, months):
    index = day.year * 12 + day.month - 1 - months
    year, month = divmod(index, 12)
    last_day = (datetime.date(year + (month == 11), (month + 1) % 12 + 1, 1)
                - datetime.timedelta(days=1)).day
    return datetime.date(year, month + 1, min(day.day, last_day))

def score_on_or_before(timeline, target, max_gap_days=14):
    """target 以前でいちばん近い取引日の記録。離れすぎていれば None"""
    rows = [row for row in timeline if row["date"] <= target.isoformat()]
    if not rows:
        return None
    gap = (target - datetime.date.fromisoformat(rows[-1]["date"])).days
    return rows[-1] if gap <= max_gap_days else None

def build_history(timeline, trading_day):
    """画面に出す過去のスコア。記録がない期間は None"""
    points = {
        "previous_close": trading_day - datetime.timedelta(days=1),
        "week_ago": trading_day - datetime.timedelta(days=7),
        "month_ago": months_before(trading_day, 1),
        "year_ago": months_before(trading_day, 12),
    }
    result = {}
    for key, target in points.items():
        row = score_on_or_before(timeline, target)
        result[key] = row["score"] if row else None
        result[f"{key}_date"] = row["date"] if row else None
    return result

# ============================================================
# 指標 1: 市場モメンタム (日経225 vs 125日移動平均)
# ============================================================

def calc_market_momentum(nikkei_close):
    close = nikkei_close
    if len(close) < 126:
        return 50, {}, {}

    ma125 = close.rolling(125).mean()
    current = float(close.iloc[-1])
    ma_val = float(ma125.iloc[-1])

    # 乖離率ベースでスコア算出: -10%→0, 0%→50, +10%→100
    deviation = (current - ma_val) / ma_val
    score = clamp(50 + deviation * 500)

    dates = [date_str(d) for d in close.index[-252:]]
    chart_close = safe_series(close[-252:])
    chart_ma = safe_series(ma125[-252:])

    return round(score, 1), {
        "dates": dates,
        "close": chart_close,
        "ma125": chart_ma
    }, {
        "current": round(current, 2),
        "ma125": round(ma_val, 2),
        "deviation": round(deviation * 100, 2)
    }

# ============================================================
# 指標 2: 株価の強さ (52週高値/安値比率)
# ============================================================

SAMPLE_TICKERS = [
    "7203.T", "6758.T", "9984.T", "8306.T", "6861.T",
    "7267.T", "6902.T", "4063.T", "9433.T", "8035.T",
    "6501.T", "7974.T", "4502.T", "6367.T", "3382.T",
    "2914.T", "8058.T", "9432.T", "6098.T", "4661.T",
    "6762.T", "7751.T", "8766.T", "4519.T", "6954.T",
    "8001.T", "5401.T", "6301.T", "2802.T", "9020.T",
]

def calc_stock_strength():
    highs = 0
    lows = 0
    total = 0
    failed = 0

    for t in SAMPLE_TICKERS:
        try:
            hist = download_with_retry(t, period="1y")
            if hist is None or hist.empty or len(hist) < 20:
                failed += 1
                continue
            close = get_close(hist)
            if len(close) < 20:
                failed += 1
                continue
            current = float(close.iloc[-1])
            high_52 = float(close.max())
            low_52 = float(close.min())

            range_52 = high_52 - low_52
            if range_52 == 0:
                continue

            pos = (current - low_52) / range_52
            if pos > 0.9:
                highs += 1
            elif pos < 0.1:
                lows += 1
            total += 1
        except Exception:
            failed += 1
            continue

    if total == 0:
        return None, {}, {}

    ratio = (highs - lows) / total
    score = clamp(50 + ratio * 50)

    return round(score, 1), {}, {
        "highs": highs,
        "lows": lows,
        "total": total,
        "ratio": round(ratio, 3)
    }

# ============================================================
# 指標 3: 値上がり銘柄の割合 (主要30銘柄、前日比)
# ============================================================

def calc_breadth():
    advances = 0
    declines = 0
    failed = 0

    for t in SAMPLE_TICKERS:
        try:
            hist = download_with_retry(t, period="5d")
            if hist is None or hist.empty or len(hist) < 2:
                failed += 1
                continue
            close = get_close(hist)
            if len(close) < 2:
                failed += 1
                continue
            if float(close.iloc[-1]) > float(close.iloc[-2]):
                advances += 1
            else:
                declines += 1
        except Exception:
            failed += 1
            continue

    total = advances + declines
    if total == 0:
        return None, {}, {}

    ratio = advances / total
    score = clamp(ratio * 100)

    return round(score, 1), {}, {
        "advances": advances,
        "declines": declines,
        "ratio": round(ratio, 3)
    }

# ============================================================
# 指標 4: 短期の値動き (日経225の直近5日)
# ============================================================

def calc_short_term(nikkei_close):
    """直近5日の日経225の平均騰落率。オプションのデータは使っていない。"""
    close = nikkei_close
    if len(close) < 6:
        return None, {}, {}

    returns_5d = []
    for i in range(-5, 0):
        if i - 1 >= -len(close):
            r = float(close.iloc[i]) / float(close.iloc[i - 1]) - 1
            returns_5d.append(r)

    if not returns_5d:
        return None, {}, {}

    avg_ret = np.mean(returns_5d)
    # 下落 → 恐怖, 上昇 → 貪欲
    score = clamp(50 + avg_ret * 2000)

    return round(score, 1), {}, {
        "avg_5d_return": round(float(avg_ret) * 100, 3)
    }

# ============================================================
# 指標 5: 値動きの荒さ (日経225の20日間の変動率)
# ============================================================

def calc_volatility():
    # 日経VIは取得できないため、日経225の過去の値動きから計算する
    nk = download_with_retry("^N225", period="1y")
    if nk is None:
        return None, {}, {}
    vol = get_close(nk).pct_change().rolling(20).std() * np.sqrt(252) * 100
    close = vol.dropna()

    if len(close) < 51:
        return None, {}, {}

    ma50 = close.rolling(50).mean()
    current = float(close.iloc[-1])
    ma_val = float(ma50.iloc[-1])

    # 荒い → 恐怖, 落ち着いている → 貪欲  (逆相関)
    deviation = (current - ma_val) / ma_val if ma_val != 0 else 0
    score = clamp(50 - deviation * 250)

    dates = [date_str(d) for d in close.index[-252:]]
    chart_vol = aligned_series(close[-252:])
    chart_ma = aligned_series(ma50[-252:])

    return round(score, 1), {
        "dates": dates,
        "volatility": chart_vol,
        "ma50": chart_ma
    }, {
        "current": round(current, 2),
        "ma50": round(ma_val, 2),
        "deviation": round(deviation * 100, 2)
    }

# ============================================================
# 指標 6: 安全資産需要 (国内債券ETF vs 日経225ETF の20日リターン)
# ============================================================

def calc_safe_haven():
    bond_ticker = "2510.T"
    stock_ticker = "1321.T"

    bond = download_with_retry(bond_ticker, period="6mo")
    stock = download_with_retry(stock_ticker, period="6mo")

    if bond is None or stock is None:
        return None, {}, {}

    bond_close = get_close(bond)
    stock_close = get_close(stock)

    if len(bond_close) < 21 or len(stock_close) < 21:
        return None, {}, {}

    bond_ret = float(bond_close.iloc[-1]) / float(bond_close.iloc[-21]) - 1
    stock_ret = float(stock_close.iloc[-1]) / float(stock_close.iloc[-21]) - 1

    diff = stock_ret - bond_ret
    score = clamp(50 + diff * 800)

    return round(score, 1), {}, {
        "bond_20d_return": round(bond_ret * 100, 2),
        "stock_20d_return": round(stock_ret * 100, 2),
        "diff": round(diff * 100, 2)
    }

# ============================================================
# 指標 7: 米ドル建て社債の強さ (投資適格社債ETF vs 国内債券ETF)
# ============================================================

def calc_junk_bond():
    corp_ticker = "1496.T"
    safe_ticker = "2510.T"

    corp = download_with_retry(corp_ticker, period="6mo")
    safe = download_with_retry(safe_ticker, period="6mo")

    if corp is None or safe is None:
        return None, {}, {}

    corp_close = get_close(corp)
    safe_close = get_close(safe)

    if len(corp_close) < 21 or len(safe_close) < 21:
        return None, {}, {}

    corp_ret = float(corp_close.iloc[-1]) / float(corp_close.iloc[-21]) - 1
    safe_ret = float(safe_close.iloc[-1]) / float(safe_close.iloc[-21]) - 1

    diff = corp_ret - safe_ret
    score = clamp(50 + diff * 1000)

    return round(score, 1), {}, {
        "corp_20d_return": round(corp_ret * 100, 2),
        "safe_20d_return": round(safe_ret * 100, 2),
        "diff": round(diff * 100, 2)
    }

# ============================================================
# メイン
# ============================================================

def main():
    print("📊 Fear & Greed Index 日本版 - データ取得中...")
    print(f"   開始時刻: {now_jst().strftime('%Y-%m-%d %H:%M:%S')}")
    errors = []
    timeline = load_timeline()

    # 日経225 ヒストリカルデータ取得
    print("  日経225データ取得中...")
    nikkei = download_with_retry("^N225", period="2y")
    if nikkei is None:
        print("  ✗ 致命的エラー: 日経225データを取得できませんでした。")
        sys.exit(1)

    nk_close_series = get_close(nikkei)
    trading_day = datetime.date.fromisoformat(date_str(nk_close_series.index[-1]))

    # 夜間の実行では、すでに出した取引日より古い株価が返ることがある
    if timeline and trading_day.isoformat() < timeline[-1]["date"]:
        print(f"  ℹ 取得できた株価は {trading_day}、記録済みは {timeline[-1]['date']}。古いので更新しません。")
        return

    # TOPIX連動ETF (1306.T)。指数そのものは取得できない
    print("  TOPIX連動ETFデータ取得中...")
    topix = download_with_retry("1306.T", period="5d")
    topix_close = get_close(topix) if topix is not None else None

    # --- 各指標を計算（各指標のエラーは独立） ---

    indicator_results = []
    indicator_configs = [
        {
            "id": "momentum", "name": "市場モメンタム",
            "name_en": "Market Momentum",
            "description": "日経平均株価と125日移動平均線の乖離率を測定します。株価が移動平均線を上回っていると強気シグナル、下回っていると弱気シグナルとなります。",
            "calc": lambda: calc_market_momentum(nk_close_series),
        },
        {
            "id": "strength", "name": "高値に近い銘柄",
            "name_en": "Stock Price Strength",
            "description": "主要30銘柄のうち、過去1年の高値に近い銘柄と安値に近い銘柄の数を比べます。高値に近い銘柄が多いほど貪欲、安値に近い銘柄が多いほど恐怖を示します。",
            "calc": lambda: calc_stock_strength(),
        },
        {
            "id": "breadth", "name": "値上がり銘柄の割合",
            "name_en": "Stock Price Breadth",
            "description": "主要30銘柄のうち、前日より値上がりした銘柄の割合です。東証全体の銘柄数で計算する「騰落レシオ」とは別の数字です。",
            "calc": lambda: calc_breadth(),
        },
        {
            "id": "put_call", "name": "短期の値動き",
            "name_en": "5-Day Price Move",
            "description": "日経平均株価の直近5日の平均騰落率です。上昇が続くほど貪欲、下落が続くほど恐怖を示します。オプション市場のデータは使っていません。",
            "calc": lambda: calc_short_term(nk_close_series),
        },
        {
            "id": "volatility", "name": "値動きの荒さ",
            "name_en": "Realized Volatility",
            "description": "日経平均株価の過去20日間の値動きの荒さ（年率換算）を、その50日移動平均と比べます。ふだんより荒いほど恐怖、落ち着いているほど貪欲を示します。先行きの予想を表す「日経VI」とは別の数字です。",
            "calc": lambda: calc_volatility(),
        },
        {
            "id": "safe_haven", "name": "安全資産需要",
            "name_en": "Safe Haven Demand",
            "description": "国内債券ETFと日経平均連動ETFの直近20日間のリターンを比べます。債券が株式を上回るほど、投資家が安全資産へ移っていること（恐怖）を示します。",
            "calc": lambda: calc_safe_haven(),
        },
        {
            "id": "junk_bond", "name": "米ドル建て社債の強さ",
            "name_en": "US Dollar Corporate Bonds",
            "description": "米ドル建て投資適格社債ETF（為替ヘッジあり）と国内債券ETFの直近20日間のリターンを比べます。社債が上回るほど、リスクを取る動き（貪欲）を示します。",
            "calc": lambda: calc_junk_bond(),
        },
    ]

    for i, config in enumerate(indicator_configs, 1):
        print(f"  指標{i}: {config['name']}...")
        try:
            score, chart, detail = config["calc"]()
            if score is None:
                print(f"    ⚠ {config['name']}: データ不足のためスコア50（中立）で代替")
                score = 50
                errors.append(f"{config['name']}: データ不足")

            indicator_results.append({
                "id": config["id"],
                "name": config["name"],
                "name_en": config["name_en"],
                "score": score,
                "label": score_label(score),
                "description": config["description"],
                "chart": chart if chart else {},
                "detail": detail if detail else {},
            })
        except Exception as e:
            print(f"    ✗ {config['name']}: エラー発生 ({e})")
            traceback.print_exc()
            errors.append(f"{config['name']}: {e}")
            indicator_results.append({
                "id": config["id"],
                "name": config["name"],
                "name_en": config["name_en"],
                "score": 50,
                "label": "中立",
                "description": config["description"],
                "chart": {},
                "detail": {"error": "データ取得失敗"},
            })

    # 総合スコア
    scores = [ind["score"] for ind in indicator_results]
    overall = round(sum(scores) / len(scores), 1)

    # 実際に出したスコアを記録する
    timeline = upsert_timeline(timeline, {
        "date": trading_day.isoformat(),
        "score": overall,
        "indicators": {ind["id"]: ind["score"] for ind in indicator_results},
    })

    # 日経225 / TOPIX連動ETF 現在値
    nikkei_current = round(float(nk_close_series.iloc[-1]), 2)
    nikkei_prev = round(float(nk_close_series.iloc[-2]), 2) if len(nk_close_series) > 1 else nikkei_current
    nikkei_change = round(nikkei_current - nikkei_prev, 2)
    nikkei_change_pct = round((nikkei_change / nikkei_prev) * 100, 2) if nikkei_prev else 0

    if topix_close is not None and len(topix_close) > 0:
        topix_current = round(float(topix_close.iloc[-1]), 2)
        topix_prev = round(float(topix_close.iloc[-2]), 2) if len(topix_close) > 1 else topix_current
        topix_change = round(topix_current - topix_prev, 2)
        topix_change_pct = round((topix_change / topix_prev) * 100, 2) if topix_prev else 0
    else:
        topix_current = 0
        topix_prev = 0
        topix_change = 0
        topix_change_pct = 0
        errors.append("TOPIX連動ETF: データ取得失敗")

    now = now_jst()

    data = {
        "updated": now.strftime("%Y年%m月%d日 %H:%M"),
        "updated_iso": now.isoformat(timespec="seconds"),
        "trading_day": trading_day.isoformat(),
        "overall": {
            "score": overall,
            "label": score_label(overall),
            **build_history(timeline, trading_day),
        },
        "market": {
            "nikkei225": {
                "value": nikkei_current,
                "change": nikkei_change,
                "change_pct": nikkei_change_pct
            },
            "topix_etf": {
                "value": topix_current,
                "change": topix_change,
                "change_pct": topix_change_pct
            }
        },
        "indicators": indicator_results,
        "timeline_basis": TIMELINE_BASIS,
        "timeline": timeline
    }

    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"\n✅ データ出力完了: {OUTPUT_PATH}")
    print(f"   総合スコア: {overall} ({score_label(overall)})")
    for ind in data["indicators"]:
        print(f"   {ind['name']}: {ind['score']} ({ind['label']})")

    if errors:
        print(f"\n⚠ 警告 ({len(errors)}件):")
        for err in errors:
            print(f"   - {err}")

    print(f"\n   完了時刻: {now_jst().strftime('%Y-%m-%d %H:%M:%S')}")

if __name__ == "__main__":
    main()
