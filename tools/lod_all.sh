#!/usr/bin/env bash
# Para cada modelo do Meshy: remesh (5 créditos) -> baixa -> comprime texturas -> assets/meshy/<nome>.glb
# uso: bash tools/lod_all.sh nome:poligonos[:textura] ...
cd "$(dirname "$0")/.." || exit 1
lod() {
  local name=$1 poly=$2 tex=${3:-1024}
  # id da geração: meta.json recém-baixado, ou o registro em assets/meshy/tasks.json
  local src; src=$(python -c "
import json,os
m='assets/meshy/$name/meta.json'
if os.path.exists(m): print(json.load(open(m))['task']['id'])
else: print(json.load(open('assets/meshy/tasks.json'))['$name'])") || { echo "$name: id da tarefa não encontrado"; return; }
  python -c "import json;p='assets/meshy/tasks.json';d=json.load(open(p)) if __import__('os').path.exists(p) else {};d['$name']='$src';json.dump(d,open(p,'w'),indent=1)"
  local id; id=$(meshy remesh create --input-task-id "$src" --topology triangle --target-polycount "$poly" --target-formats glb --async --format json --no-update-check | python -c "import json,sys;r=json.load(sys.stdin)['result'];print(r.get('task_id') or r.get('id') or r['task']['id'])") || { echo "$name: remesh falhou"; return; }
  meshy remesh wait "$id" -o "assets/meshy/$name-lod" --timeout 900 --format json --no-update-check > "assets/meshy/$name-lod.json" 2>&1 || { echo "$name: espera falhou ($id)"; return; }
  python tools/optimize_glb.py "assets/meshy/$name-lod/model.glb" "assets/meshy/$name.glb" "$tex"
}
for spec in "$@"; do IFS=: read -r n p t <<< "$spec"; lod "$n" "$p" "$t" & done
wait
