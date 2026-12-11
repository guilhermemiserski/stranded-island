# Direção de arte: low-poly facetado

Um estilo só para tudo (terreno, água, vegetação, animais, personagem, objetos). Código em `src/style.js`.

| Eixo | Regra |
|------|-------|
| Forma | Poucos volumes grandes que leem de longe; facetas visíveis. Folhagem = blocos (icosaedro deformado) e tiras sólidas. |
| Cor | Só cores da paleta `PAL` (`src/style.js`), uma por face. Nada de textura fotográfica nem ruído. |
| Luz | `MeshLambertMaterial` com `flatShading`. Sem PBR, sem metal, sem mapa de ambiente. |
| Transparência | Evitar. Nada de folha recortada (alpha-test); só efeitos (fumaça, feixe do farol). |
| Água | Facetas das ondas, faixas de profundidade, espuma em faixas sólidas. |
| Detalhe | Adereço 50–800 triângulos; árvore até ~600; personagem até ~10k. |

## Paleta (papéis)
areia `#e6cf98` · grama `#6fae4a` · capim seco `#9dba57` · mata `#3f7d3a` · folha `#4f9a3e` / `#7cc251` · palmeira `#5aa84a`
casca `#7a5236` · rocha `#8e8d86` · terra `#9a7350` · água `#2f9fb4` → `#14567a` · espuma `#f2f6f2`
pele `#d09a72` · pano `#eeeae2` · madeira `#a57a4e` / `#6e4b31` · destaque vermelho `#c8463a` · amarelo `#e6b441`

## Assets novos
- **kiln** (`.claude/skills/kiln-3d-assets`): o estilo padrão dele já é este. Use as cores da paleta no `pal({...})` e não ligue `smooth`/`subdiv`.
- **Meshy**: pode continuar usando; `stylize()` troca a textura pintada por ~8 cores chapadas por face ao carregar (`loadModel`). Peça modelos com cores sólidas e poucas variações, senão as cores médias ficam barrentas.
- Qualquer `MeshStandardMaterial` criado em código entra no estilo sozinho (passada periódica do `stylize(scene)`), mas o certo é já criar com `flatMat()`.
