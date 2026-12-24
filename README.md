# Random Evolution Shogi (#RanEvoShogi)

敵陣3段で成ると王以外の全9駒種（歩・香・桂・銀・金・角・飛・馬・竜）からランダムに進化する、単一HTML完結型のブラウザ将棋ゲームです。

## 現行バージョン
- **Latest**: `v3464.0` (`index.html` / `random_evolution_shogi_ranevoshogi_v3464_0.html` — 6,471,536 B / 65,461 lines)
- **依存ライブラリ**: Tailwind CSS (CDN) / PeerJS 1.5.4 (CDN) / Google Fonts

## 遊び方・起動方法
- ローカルで `index.html`（または `random_evolution_shogi_ranevoshogi_v3464_0.html`）をブラウザでそのまま開くだけで動作します。
- GitHub Pages を `main` ブランチのルートで有効化すると、そのままWeb公開できます。

## ファイル構成
- `index.html` — 現行最新ビルド（`v3464.0` と同一内容・GitHub Pages エントリポイント）
- `random_evolution_shogi_ranevoshogi_v3464_0.html` — 現行最新ビルド（バージョン明記版）
- `RanEvoShogi_Complete_List_v3412.md` — 機能・仕様一覧ドキュメント
- `random_evolution_shogi_v1_stable.docx` — v1 安定版の初期仕様・UI文言リファレンス
- `.gitignore` — バックアップ・一時ファイル除外設定

## 開発方針
- 新規の 0→1 機能追加よりも、既存機能の **1→10（不具合修正・安定性強化・軽量化・バランス調整）** を優先します。
- UI修正時は対象要素のみにスコープを限定した最小差分（minimal-diff）で行い、無関係な画面やグローバルCSSへの波及を避けます。
- 変更後は `node --check` による全インラインJS構文検証および回帰・カオスファズテストを実施します。
