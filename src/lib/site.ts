// サイトの住所はここだけに書く。ほかのファイルはこの値を読む。
// 例外は public/fear-greed/index.html（Next を通らない静的ページ）。ビルドのときに
// scripts/apply-site-url.mjs が同じ住所に書き換える。

const OLD_SITE_URL = "https://www.kodomo-nisa.jp";

// 新しいドメインへ移すときは、Vercel の環境変数 NEXT_PUBLIC_SITE_URL に "https://www.…" を入れて公開し直す。
// 環境変数がなければ、これまでの住所のまま何も変わらない。戻すときは環境変数を消して公開し直す。
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || OLD_SITE_URL).replace(/\/+$/, "");

export const HAS_MOVED = SITE_URL !== OLD_SITE_URL;

// 新しいドメインの "/" は一覧ページ（enepen リポジトリ）が使うため、移したあとのトップは下の住所になる。
export const MOVED_HOME_PATH = "/kodomo-nisa";
export const SITE_HOME_PATH = HAS_MOVED ? MOVED_HOME_PATH : "/";
export const SITE_HOME_URL = HAS_MOVED ? `${SITE_URL}${MOVED_HOME_PATH}` : SITE_URL;

// 転送元になる、これまでのドメイン（2027-01-31 に期限が切れる）
export const OLD_HOSTS = ["www.kodomo-nisa.jp", "kodomo-nisa.jp"];
