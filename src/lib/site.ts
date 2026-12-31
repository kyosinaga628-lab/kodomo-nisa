// サイトの住所はここだけに書く。ほかのファイルはこの値を読む。
// 例外は public/fear-greed/index.html（Next を通らない静的ページなので、同じ住所を直接書いている）。

// 新しいドメインが決まるまでの仮の値。決まったら、この行と public/fear-greed/index.html の 4 か所を書き換える。
export const SITE_URL = "https://www.new-domain.example";

// 新しいドメインの "/" は一覧ページ（enepen リポジトリ）が使うため、こどもNISA研究所のトップは下の住所に置く。
export const SITE_HOME_PATH = "/kodomo-nisa";
export const SITE_HOME_URL = `${SITE_URL}${SITE_HOME_PATH}`;

// 転送元になる、これまでのドメイン（2027-01-31 に期限が切れる）
export const OLD_HOSTS = ["www.kodomo-nisa.jp", "kodomo-nisa.jp"];
