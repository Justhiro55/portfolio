# Portfolio — Hiromichi Hagiwara

個人ポートフォリオサイト。つくったもの・これまでの記録・研究をまとめた1ページのサイトです。

- 公開URL: https://justhiro55.netlify.app/

## 技術スタック

Vite / TypeScript（フレームワークなし）

- HTML はビルド時に `src/data/cv.ts` から生成します（`vite.config.ts` のプラグイン）。JavaScript なしでも内容は読めます。

## 開発

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ に静的サイトを生成
npm run preview  # ビルド結果をローカルで確認
npm run check    # 型チェック
```

Node は `.nvmrc` のバージョン（24.22.3）を使用します。

## コンテンツの編集

| ファイル | 内容 |
| --- | --- |
| `src/data/cv.ts` | 職歴 / 学歴 / 論文 / プロジェクト / 受賞 |
| `src/settings.ts` | 名前、SNSリンク、サイトURL、OGP |
| `src/render/index.ts` | 冒頭の大きな文と情報欄、研究の説明、ページの組み立て |

- `time` は `2026年11月`、`2025年`、`2023年4月 - 2026年3月`、`2026年4月 - 現在` の形で書く。Index の並びと年の表示はこの値から決まります。
- プロジェクトの `title` は `名前 — 説明` の形にすると、名前と説明が分かれて表示されます。
- `image` のあるプロジェクトは Selected work に並びます（先頭が大きく出ます）。Index では行にカーソルを乗せると画像が出ます。画像は `public/images/projects/` に置く。
- 受賞の `link` が論文の `link` と同じなら、Index では論文側にまとめます。

## オープニング

最初に開いたときだけ短いアニメーションが流れます（`src/client/opening.ts`）。7つの型があり、標準は `glass` です。

| 名前 | 動き |
| --- | --- |
| `type` | 「hello」が1文字ずつ下から上がり、上へ抜ける（白黒） |
| `wipe` | 淡い色の層が下から重なり、上へ抜けてページが出る |
| `bloom` | 淡い色がにじむように広がり、文字がぼかしから浮かぶ |
| `shapes` | 丸・四角・三角・角丸が落ちて弾み、ぽんと消える |
| `tiles` | 淡い色のタイルが斜めに敷きつめられ、逆向きに外れる |
| `iris` | 小さな淡い丸が画面いっぱいに広がり、自己紹介の写真に縮んで収まる |
| `glass` | 白い画面に、ガラスの線で「hello」を筆記体で書く（three.js。WebGL が無いときは `type`） |

- 使う型は `opening.ts` の `DEFAULT` で決めます。
- 比べるときは `npm run dev` のあと http://localhost:5173/openings.html を開きます（7つが並びます）。`/?opening=tiles` のように付けると、その型を毎回流します。`openings.html` は本番のビルドには入りません。
- クリック・キー・スクロールで飛ばせます。同じタブでは2回目から出ません。動きを減らす設定の人には出ません。
- 淡い色は `main.css` の `--p-peach` などで、ダークモードでは暗めの色に変わります。

## 動きとガラス

- 自己紹介の文は、単語ごとにぼかしから浮かび上がります（Blur-in Words）。
- 作品や Index の行を押すと、詳細の画面が押した場所からまるごと広がり、閉じると戻ります（パソコン幅のとき。スマホでは下から出ます）。
- ヘッダーと詳細画面の操作ボタンは液体ガラスです（`src/client/glass.ts`）。Chrome では縁が後ろを曲げ、色が少しずれます。ほかのブラウザではすりガラスになります。曲げ方の考え方は [Glisse](https://github.com/0kzh/glisse)（MIT）を参考にしています。

## アイコン

Index の 3D アイコンは Microsoft の [Fluent Emoji](https://github.com/microsoft/fluentui-emoji)（MIT）を 96px に縮めて `public/icons/` に置いています。ライセンスは `public/icons/LICENSE-fluent-emoji.txt`。

## デプロイ

Netlify（`netlify.toml`）。`main` への push で自動デプロイされます。旧ページ（`/works/`、`/research/`、`/cv/`）はトップの各セクションへリダイレクトします。
