#!/usr/bin/env bash
# Gera modelos no Meshy (~30 créditos) e já reduz (remesh 5 créditos + texturas) -> assets/meshy/<nome>.glb
# uso: bash tools/gen_assets.sh "nome|poligonos|textura|descrição" ...
cd "$(dirname "$0")/.." || exit 1
STYLE="stylized hand-painted tropical adventure game asset, single object, clean silhouette"
one() {
  IFS='|' read -r name poly tex prompt <<< "$1"
  meshy make "$prompt, $STYLE" --max-credits 30 -o "assets/meshy/$name" --timeout 1200 --format json --no-update-check \
    > "assets/meshy/$name-make.json" 2> "assets/meshy/$name-make.log" || { echo "$name: geração falhou"; return; }
  bash tools/lod_all.sh "$name:$poly:$tex"
}
for spec in "$@"; do one "$spec" & done
wait
