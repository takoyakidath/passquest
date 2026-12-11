# 問題データ（questions.json）の作り方

IPA が公開している ITパスポート試験の問題冊子・解答例（PDF）から `questions.json` と `public/figures/*.webp` を作るためのスクリプトとデータです。

## ふだんの直し方

問題文の修正は次のファイルに書き、`build.py` を実行し直します。`questions.json` を直接書き換えると、次に組み立て直したときに消えます。

| ファイル | 中身 |
|---|---|
| `fixtext.py` | 既存の問題の文字化けの修正（問題文の置換と、選択肢の差し替え） |
| `fixfig.py` | 図の画像を付ける既存の問題の、文面の書き直し |
| `new_questions/r01.py`〜`r08.py` | 元のデータになかった問題（年度ごと） |
| `data/base.json` | 元にした問題データ（文字認識したもの） |
| `data/official.json` | 公式の正解（年度 → 問番号 → ア〜エ） |

```sh
python3 tools/questions/build.py
```

`build.py` は次の順に処理して `questions.json` を書き出します。

1. `data/base.json` を読み、番号の読み違いを直す。
2. `fixtext.py` と `fixfig.py` の修正を当てる。
3. `new_questions/` の問題を足す。
4. 全800問の正解が `data/official.json` と一致するか確かめる。
5. `digitfix.py` で、数字の読み違いを問題冊子の文字認識と見比べて直す。
6. 使っていない図の画像を `public/figures/` から消す。

問題を足したり消したりしたときは、`api/private/qids.json`（サーバ側の問題 ID 一覧）も作り直してサーバに上げてください。

## 図の画像を作り直すとき

`data/crops.json` に、問題ごとの切り抜き範囲 `[ページ番号(0始まり), x0, y0, x1, y1]` が入っています。座標は 200dpi のグレースケールのページ画像のものです。

```sh
cd tools/questions
mkdir -p work/pdf work/pages
# IPA のサイトから問題冊子を work/pdf/<コード>_qs.pdf として保存する（例: 2026r08_qs.pdf）
for e in 2026r08 2025r07 2024r06 2023r05 2022r04 2021r03 2020r02o 2019r01a; do
  pdftoppm -r 200 -gray -png work/pdf/${e}_qs.pdf work/pages/$e
done
python3 export_figures.py   # Pillow が必要
```

`work/` は Git に入れません。

## 文字認識をやり直すとき

`data/ocr/*.json` は、ページ画像を macOS の Vision で文字認識した結果です（`ocr.swift`）。

```sh
swiftc -O ocr.swift -o work/ocr
for e in 2026r08 2025r07 2024r06 2023r05 2022r04 2021r03 2020r02o 2019r01a; do
  work/ocr work/pages/$e-*.png > data/ocr/$e.json
done
```
