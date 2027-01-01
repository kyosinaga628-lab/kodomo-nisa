// Fear & Greed の静的ページに、サイトの住所を書き込む。npm run build の最初に動く。
// NEXT_PUBLIC_SITE_URL がなければ何もしない。
import { readFileSync, writeFileSync } from "node:fs";

const url = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
if (url) {
    if (!/^https:\/\/www\.[a-z0-9.-]+$/.test(url)) {
        throw new Error(`NEXT_PUBLIC_SITE_URL は https://www.… の形で指定してください: ${url}`);
    }
    const file = new URL("../public/fear-greed/index.html", import.meta.url);
    writeFileSync(file, readFileSync(file, "utf8").replaceAll("https://www.kodomo-nisa.jp", url));
}
