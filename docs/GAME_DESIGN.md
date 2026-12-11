# Ilha Náufraga — Design do mundo, sobrevivência e expansão oceânica

Documento vivo: atualizado a cada fase. Pilares: **coletar, pescar, sobreviver, fabricar, construir, explorar e progredir com sentido.**
Referências de *mecânica* (não de conteúdo): coleta/habilidades/plantio (Stranded II), jangada modular e coleta no mar (Raft), atmosfera tropical e mergulho em naufrágios (Stranded Deep). Nada de nomes, personagens, arte ou níveis desses jogos.

---

## 1. Auditoria do projeto (antes da Fase 1)

**Tecnologia:** navegador, Three.js 0.170 via CDN (importmap), JS puro sem build, `python -m http.server`. Testes: `node --test` (regras puras) + QA de ponta a ponta no navegador (`qa/playthrough.browser.js`). Sem dependências pagas.

| Módulo | Papel |
|---|---|
| `src/logic.js` | Regras puras: itens, receitas, nós de coleta, inventário, sobrevivência, pesca, plantio, XP, habilidades, Farol, capítulos. Testado. |
| `src/world.js` | Ilha determinística (altura, lago, rio, buraco azul), marcos, geração de nós (ordem estável = compatível com saves). |
| `src/visuals.js` | Texturas em canvas, água (Gerstner + espuma + absorção), céu, terreno com splat, folhagem com vento, grama instanciada, árvores com galhos. |
| `src/character.js` | Personagem do Meshy com esqueleto + animações (mixer) e corpo procedural de reserva; `packState/applyState` para rede. |
| `src/sealife.js` | Cardumes, tartarugas, golfinhos, gaivotas (decorativos). |
| `src/cave.js` | Interior da caverna (espaço separado). |
| `src/main.js` (~2,2 mil linhas) | Render, entrada, câmera 1ª/3ª pessoa, nado, interação, HUD, inventário, mapa, diário, salvar/carregar. **Maior dívida técnica: arquivo grande demais.** |

### Estado dos sistemas

| Sistema | Estado | Observações |
|---|---|---|
| Terreno / geração | Completo | Função de altura determinística, malha 440 m, splat de 4 texturas. Costa de ruído, serra única, lago, rio. |
| Vegetação | Completo, a melhorar | Árvores com galhos (3 variações), palmeiras, mata densa, decoração em blocos instanciados. Troncos com **listras horizontais** na textura; folhas de palmeira e grama **serrilhadas** (alphaTest sem suavização). |
| Controle do jogador / câmeras | Completo | 1ª/3ª pessoa (V), colisão simples por raio, nado/mergulho. |
| Inventário, hotbar, fabricação | Completo | 24 espaços, arrastar e soltar, dicas, categorias. Ícones ainda são emoji. Sem dividir pilhas. |
| Coleta | Completo, feedback fraco | Golpes com progresso, partículas, árvore cai e vira toras. Rocha não mostra dano. |
| Pesca | Funcional | Lançar, boia, mordida, tensão, 6 espécies, por bioma/noite. Sem isca, sem tipos de vara, sem diário de peixes. |
| Nado / mergulho | Completo | Fôlego, máscara, ostras/corais, buraco azul. Sem nadadeiras. |
| Plantio | Funcional | Canteiro, 5 frutas, crescimento por horas de jogo. Sem rega. |
| Sobrevivência | Completo | Vida, fome, sede, energia, fôlego; dormir no abrigo, rede. |
| Habilidades | Completo | 6 habilidades (1–10), bônus percentuais e alguns desbloqueios. |
| Construção | Básico | Fogueira, abrigo, canteiro, rede — só em terra, sem grade/remoção/reparo. |
| Farol / objetivos / final | Completo | 30 objetivos em 6 capítulos, 4 etapas do Farol, navio de resgate. |
| Salvar / carregar | Completo | localStorage v1, nós por índice (ordem de geração preservada). |
| Dia/noite, clima | Parcial | Ciclo de 10 min, sol/lua, nuvens, dias nublados. **Sem chuva/tempestade.** |
| Água | Completo | Oceano Gerstner, lago/rio, vista de baixo, cáusticas. |
| Áudio | Parcial | Sons sintetizados (WebAudio) por ação; ambiente quase mudo (um ruído de ondas eventual). **Sem áudio por bioma.** |
| Fauna | Parcial | Caranguejos (fogem), peixes/tartarugas/golfinhos/gaivotas decorativos, sem comportamento ou utilidade. |
| Jangada, gancho, recursos flutuantes, navegação | **Ausente** | Fase 2. |
| Arquipélago | **Ausente** | Fase 3/5. Terreno é uma malha única de 440 m. |
| Diário de peixes, receitas descobertas | **Ausente** | Fases 4/6. |
| Acessibilidade / remapeamento | **Ausente** | Fase 6. |

### Desempenho (linha de base, Chrome, 1920×889, escala 1,0)
Medido com `bench()` (lógica + render esperando a GPU, 30 quadros):

| Local | Lógica | Render | Draw calls | Triângulos |
|---|---|---|---|---|
| Praia do naufrágio | 0,75 ms | 11,4 ms | 545 | 1,21 M |
| Mata | 0,65 ms | 11,8 ms | 591 | 1,30 M |
| Lagoa Azul | 0,82 ms | 13,2 ms | 587 | 1,36 M |

Gargalos: número de draw calls (um InstancedMesh por tipo × bloco de 110 m × variação), sombras de 2048 com árvores em cartões, laço de colisão percorrendo todos os nós a cada quadro (O(n), ~1,6 mil nós — barato hoje, não escala para um arquipélago).

### Dívida técnica priorizada
1. `main.js` faz tudo — novos sistemas (clima, fauna, áudio, jangada) entram em **módulos próprios** e o main só orquestra.
2. Colisão e busca de alvo em O(n) — precisarão de grade espacial antes do arquipélago.
3. Mapa e altura limitados a ±220 m — arquipélago exige ilhas como *regiões* com função de altura própria e malha própria (streaming).
4. Save v1 por índice de nó — novas ilhas usarão IDs estáveis por ilha (`ilha:índice`) com migração.

---

## 2. Design da ilha principal (Ilha do Naufrágio)

### Rotas de exploração
- **Praia do Naufrágio (sul)** → kit inicial, gravetos, pedras, cocos. Rio a leste guia até o **lago**.
- **Clareira (centro-sul)** → área segura para base.
- **Lago + Cachoeira (centro-norte)** → água doce, pesca de água doce, cascata descendo da serra com esconderijo.
- **Serra do Norte** → caverna (ferro, cristais), **Mirante do Pico** no topo (revela o mapa e as ilhas distantes).
- **Mata fechada (leste/oeste)** → madeira dura, bananas, galinhas-do-mato e ninhos.
- **Acampamento abandonado (nordeste)** → história do faroleiro, suprimentos, pista do farol.
- **Farol (cabo nordeste)**, **Lagoa Azul + Buraco Azul (oeste)**, **Praia do Pôr do Sol (sudoeste)**, **Foz do rio com mangue (sudeste)**.

### Locais e propósito
| Local | Propósito de jogo | Identidade visual | História | Por que voltar |
|---|---|---|---|---|
| Praia do Naufrágio | Início, kit de sobrevivência | Navio encalhado, caixas | Garrafas com mensagens | Cocos/conchas reaparecem |
| Lagoa Azul / Buraco Azul | Descanso, mergulho, pérolas | Água turquesa rasa, poço azul | Rede de um náufrago anterior | Ostras reaparecem |
| Cachoeira (novo) | Água doce, esconderijo atrás da queda | Cascata com névoa e espuma | Bolsa escondida do faroleiro | Pesca no lago, água |
| Mirante do Pico (novo) | Revela o mapa, avista o arquipélago | Marco de pedras com bandeira | "Daqui eu via as outras ilhas" | Orientação |
| Acampamento abandonado (novo) | Suprimentos e páginas de diário | Barraca rasgada, fogueira fria, caixote | Diário do faroleiro | Ponto de descanso |
| Foz com mangue (novo) | Pesca de foz, caranguejos | Raízes em arco sobre a água | — | Caranguejos à noite |
| Farol | Objetivo principal | Torre listrada | Navio de resgate | Final / continuar |

### Ecologia viva (Fase 1)
- **Gaivotas:** planam de dia; algumas **circulam sobre cardumes** (dica de pesca: pescar ali morde mais rápido); outras pousam na areia e **levantam voo** quando o jogador chega perto; à noite pousam.
- **Borboletas** (dia) perto de plantas silvestres com fruta — indicam comida. **Vaga-lumes** (noite) na mata e no lago.
- **Galinhas-do-mato** na borda da mata: andam, ciscam, fogem do jogador. **Ninhos** com ovos (comida, assam na fogueira).
- **Peixinhos no raso** fogem quando o jogador entra na água; **caranguejos** já fogem e reaparecem.
- Simulação só perto da câmera (≤ 90 m), instanciada, sem alocação por quadro.

### Clima (Fase 1)
Estados por período do dia, determinísticos pelo dia: **limpo, nublado, chuva, tempestade**. Chuva: partículas em volta da câmera, céu escuro, som; tempestade: raios (clarão + trovão com atraso). Peixes mordem mais rápido com chuva.

### Áudio por bioma (Fase 1)
Camadas contínuas sintetizadas (sem arquivos): ondas (perto da costa), vento (altitude), floresta (pássaros de dia, insetos/sapos à noite), chuva, caverna, debaixo d'água (filtro abafado + bolhas). Volumes cruzados suavemente a cada 0,25 s.

---

## 3. Arquipélago (Fases 3 e 5)

| Ilha | Silhueta | Papel | Recursos exclusivos/abundantes | Desafio | Segredo |
|---|---|---|---|---|---|
| 1 Naufrágio (atual) | Serra ao norte, enseada leste | Início, base, farol | Básicos, água doce | — | Cachoeira, caverna |
| 2 Palmeiras | Baixa, alongada, banco de areia | 1ª expedição | Bambu, frutas, fibras, peixe de raso | Pouca água doce | Barco afundado no banco |
| 3 Selvagem | Morro de mata fechada | Coleta avançada | Madeira dura, ervas medicinais, fauna | Mata densa, chuva | Ruínas na mata |
| 4 Atol de Coral | Anel de recife com laguna | Mergulho | Pérolas, corais, peixes raros | Fôlego, profundidade | Naufrágio submerso |
| 5 Rochosa | Penhascos íngremes | Minérios | Ferro, cristais | Escalada, cavernas | Passagem subterrânea |
| 6 Estação abandonada | Plataforma/ilhota com antena | Mistério / fim de jogo | Peças mecânicas, equipamento | Mar aberto, tempestades | Registros da estação |

**Técnica:** cada ilha é uma *região* com centro fixo no mundo, função de altura própria, malha própria e nós com ID `ilha:n`; só a ilha atual (e vizinhas próximas, em baixa resolução) ficam ativas. Ilhas 2–3 são visíveis do Mirante do Pico como silhuetas (Fase 1, só visual).

---

## 4. Jangada e oceano (Fase 2) — arquitetura

- **Estado:** `raft = { x, z, yaw, vx, vz, w, tiles: Map<"i,j", {type, rot, hp, data}>, anchored }` em `src/raft.js`, regras puras testáveis (`canPlace`, `addTile`, `removeTile`, custo/reembolso, força de vela/remo/âncora).
- **Plataforma móvel:** o jogador em cima da jangada guarda posição *local* (coordenadas da jangada); a cada quadro o mundo é recalculado a partir da transformação da jangada → sem escorregar nem tremer. Objetos na jangada são filhos do `Group` da jangada.
- **Construção:** grade de 1,5 m, fantasma com validação (adjacência a fundação, sem sobreposição), rotação em 90°, remover com reembolso parcial, reparo com material.
- **Navegação:** remo (impulso), vela (vento × orientação da vela), leme, âncora (zera deriva), correnteza leve.
- **Recursos flutuantes:** pool fixo (ex.: 40 objetos) que nasce contra a corrente, longe do jogador, e some ao passar; gancho com arremesso por carga, corda visível, puxar.

## 5. Progressão (metas de ritmo)

- **10 min:** andar, coletar, beber, comer, machado.
- **30 min:** fogueira, vara, abrigo, explorar arredores (cachoeira, lago).
- **1–2 h:** gancho, jangada básica, chegar à Ilha das Palmeiras (Fase 2/3).
- **Intermediário:** ferramentas de ferro, mergulho, plantio, pesca avançada, jangada maior.
- **Avançado:** atol, ilha rochosa, estação; farol como ponto de virada (sinal → pistas da estação).

---

## 6. Roadmap

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 | Qualidade do mundo e ilha viva: visuais (troncos, folhas, luz, feixe do farol, espuma), clima com chuva/tempestade, áudio por bioma, fauna com comportamento, novos locais (cachoeira, mirante, acampamento, mangue, ilhas no horizonte), feedback de coleta | **Concluída** |
| 2 | Gancho, recursos flutuantes, jangada modular, remo/vela/âncora, plataforma móvel | **Concluída** (paredes, telhado, rede de coleta, purificador e leme ficam para a Fase 5) |
| 3 | Ilha das Palmeiras completa, navegação e retorno | **Concluída** (sem streaming: a ilha 2 é pequena e fica sempre carregada) |
| 4 | Pesca profunda (iscas, varas, rede, armadilha, diário de peixes), subaquático | **Concluída** (rede de pesca de arrasto ficou de fora: a rede de coleta da jangada cobre o papel) |
| 5 | Ilhas 3–6, materiais avançados, culinária/plantio expandidos, farol ligado ao arquipélago | **Concluída** (sem colisão nas paredes do prédio da estação; fundição de ferro não criada: o minério já serve às ferramentas) |
| 6 | Ícones próprios, HUD, acessibilidade, remapeamento, animações, polimento | **Concluída**, exceto ícones próprios (dependem de arte: ver §7) |

## 7. Requisitos de arte (pendentes)

- Ícones de itens próprios (hoje são emoji) — conjunto consistente 128 px, estilo pintado.
- Modelos: galinha-do-mato, barraca rasgada e marco do mirante são **provisórios em código** (primitivas).
- Jangada: fundação, piso, parede, vela, remo, leme, âncora (Fase 2) — Meshy ou modelagem.
- Variações de personagem para o multiplayer.
- Áudio: tudo sintetizado; trilha e ambiências gravadas são desejáveis.

## 8. Testes, desempenho e problemas conhecidos

### Fase 1 — resultado

**Implementado:** `src/weather.js` (chuva/raios), `src/ambience.js` (áudio por bioma), `src/wildlife.js` (borboletas, vaga-lumes, galinhas-do-mato), gaivotas com comportamento em `src/sealife.js`, clima determinístico e ovos/esconderijos/páginas em `src/logic.js`, cachoeira/mirante/acampamento/mangue/ilhas distantes e ninhos/esconderijos em `src/world.js` (`poiNodes`, anexado no fim → saves antigos continuam válidos).

**Testes automáticos:** `node --test` → 25/25 (3 novos: clima, ninho/esconderijo, locais sem mexer nos nós antigos).
**QA de ponta a ponta** (`qa/playthrough.browser.js`): coleta, árvore caindo, pesca, cozinhar/comer, salvar/carregar → passou.
**Validação manual no navegador (scriptada):** abrir os 3 esconderijos (itens + página no diário), ninho → 2 ovos, descobrir o Mirante (revela o mapa), salvar/carregar restaura páginas, ninho e esconderijo usados; tempestade visível com HUD "Tempestade"; galinhas fogem do jogador; farol aceso com feixe novo.
**Não verificado:** som audível (só confirmado que o áudio monta sem erro), bônus de pesca perto das gaivotas em jogo real (código e mensagem existem, não forcei uma pesca nesse ponto), FPS real em aba em primeiro plano.

**Desempenho** (mesmo método da linha de base; mediana de 3 rodadas): lógica 0,55–0,70 ms (antes 0,65–0,82); render 15–17 ms (antes 11–13); draw calls 573–630 (antes 545–591, +5–7%); triângulos +1–2%. **Ressalva:** na mesma sessão o mesmo ponto mediu de 9,7 a 15,4 ms — o ruído da GPU em aba automatizada é maior que a diferença; alpha-to-coverage e sombras macias medidos isoladamente custam < 1 ms. Medir com `F3` numa aba normal antes da Fase 2.

**Problemas conhecidos / próximos ajustes:**
- Galinha-do-mato, barraca, marco do mirante, borboletas: **provisórios em primitivas**.
- Cachoeira é uma cascata na encosta (o terreno não foi esculpido para não mudar a geração dos nós e quebrar saves).
- Modelo da caverna ainda mostra uma borda escura de longe (coberta em grande parte pelos rochedos).
- Ícones ainda são emoji (Fase 6).
- Ilhas do horizonte só visuais; navegação é Fase 2/3.

**Antes/depois:** `screenshots/*.png` (antes) e `screenshots/fase1/*.png` (depois, mesmas câmeras em 01, 02, 03, 06, 07).

### Fase 2 — resultado

**Implementado:** `src/raft.js` (regras puras: grade de fundações com conexão garantida, peças sobre fundação, limites, local↔mundo, vento do dia, física de vela/remo/âncora/correnteza, encalhe que permite sair remando), `src/seafaring.js` (jangada boiando nas ondas, destroços flutuantes em pool de 16 com deriva por correnteza+vento, gancho com voo, corda e puxada). Itens: Corda, Gancho, Remo, Fundação, Vela, Âncora, Baú da jangada, Sucata, Pano. Capítulo novo "Jangada" com 5 objetivos (saves antigos migrados: `objv` + `migrateObjIndex`).

**Controles:** gancho = segurar LMB (força) e soltar; segurar de novo puxa. Itens de jangada = fantasma na grade (verde/vermelho com motivo), LMB coloca. Na jangada: E na vela abre/recolhe, R aponta a vela, E na âncora lança/recolhe, E no baú abre (clique move a pilha), segurar E na fogueira assa, remo = LMB rema para onde olha, X desmonta e devolve a peça.

**Testes automáticos:** 30/30 (5 novos em `test/raft.test.js`).
**Validação no navegador (scriptada, pela mira real):** fabricar corda/gancho; destroços aparecem (tábua, pano, folhas); arremesso a 22 m fisga e puxa o pano até a mão (objetivo marcado); 1ª fundação na água rasa; mais 5 fundações e 4 peças pela mira; vela abre e leva a jangada 80 m em 79 s de jogo com **0,000 m de deslize do jogador em relação ao deck** e altura sempre igual ao deck; >100 m marca o objetivo; âncora em mar aberto para a jangada (0 m/s) e marca o objetivo; baú guarda e devolve; fogueira da jangada assa; salvar/carregar em cima da jangada restaura posição, direção, fundações, peças, baú e vela idênticos e o jogador no mesmo ponto do deck; X desmonta a âncora e devolve o item; QA de ponta a ponta continua passando.

**Desempenho** (mediana de 3, mesmo método): praia 14,6 ms / 573 draws; mata 18,0 / 636; lagoa 18,9 / 633; **em alto-mar na jangada 18,1 / 695**. Lógica < 1 ms em todos. Mesmas ressalvas de ruído da Fase 1.

**Não verificado / conhecido:**
- Remo testado só por código (impulso unitário), sem sessão longa remando.
- Vento a favor vs contra: coberto por teste de regra, não medido em jogo.
- Jangada é única (uma por jogo) e não sofre dano — reparo fica para quando houver ameaças (Fase 5).
- Modelos da jangada, vela, gancho e destroços são **provisórios em primitivas**.
- A ilha distante ainda não é alcançável: a Fase 3 cria a Ilha das Palmeiras como destino.

### Fase 3 — resultado

**Implementado:** Ilha das Palmeiras em (-560, -170), a ~325 m da costa oeste: ilha baixa e alongada, com plataforma rasa turquesa em volta, banco de areia apontando para casa e um **barco afundado** (página 31 do diário). O relevo é somado ao `heightAt` só dentro de ±230 m da ilha 2, então a ilha principal e os saves não mudam. Ela tem malha de terreno, mapa de altura e máscara de grama próprios (`HM2` nos shaders de água e grama) e 158 nós novos em `palmNodes()`, anexados no fim da lista: palmeiras, **bambu** (exclusivo), abacaxi, coco, conchas, ostras, arbustos e gravetos. A silhueta antiga no horizonte foi removida.
**Itens novos:** Bambu; **Vela de bambu** (nível 3, +60% de empuxo e velocidade máxima 40% maior); **Rede de coleta** (pega sozinha destroços a até 2,6 m e guarda no baú da jangada; sem baú, vai para a mochila).
**Navegação:** os limites de nado e da jangada se estendem até a ilha 2. A bússola mostra ❔ (ilha avistada do pico ou citada no diário), 🏠 (casa, quando longe) e 🛶 (jangada, quando fora dela).
**Progressão:** capítulo "Ilha das Palmeiras" com 4 objetivos (chegar, cortar bambu, vasculhar o barco, instalar a rede). Saves v1/v2 são migrados (`OBJ_VERSION 3`).

**Testes automáticos:** 31/31 (novo: vela de bambu mais rápida, bambu em terra, barco no raso, migração v2→v3).
**Validação no navegador:**
- Ida de jangada (vela simples, jogador a bordo): 195 s de jogo da costa até o banco, com 0,000 m de deslize.
- Ao desembarcar, "Banco de areia" e "Ilha das Palmeiras" foram descobertos.
- 4 touceiras de bambu cortadas com o machado: 16 de bambu.
- Barco vasculhado pela mira: página 3 e 4 de sucata.
- Rede e vela de bambu fabricadas pela UI e instaladas pela mira.
- A rede pegou um destroço e ele foi para o baú.
- Volta com a vela de bambu: 176 s até encalhar na costa da ilha principal.
- Os 4 objetivos do capítulo foram marcados.
- Salvar/carregar na ilha 2 manteve o bambu cortado e a posição; saves v1 (obj. 26) e v2 (obj. 30) caíram no objetivo certo ("Encontre o Farol").
- QA de ponta a ponta passou numa página recarregada. Rodado logo depois desses testes manuais, numa página já mexida, ele falhou em "mirar tora": é uma limitação do script de QA, não do jogo.
**Correções feitas durante a validação:** borda reta da água turquesa (o mapa de altura cobria pouco: ±160 → ±230 m); quadrado de areia no fundo do mar (a borda da malha da ilha 2 agora afunda); nós do bambu soltos das hastes (as hastes agora são retas); folhas do bambu quase pretas.

**Desempenho** (mediana de 3): praia 14,7 ms / 644 draws; mata 18,3 / 704; **na ilha 2: 6,8 ms / 63 draws**. A ilha 2 acrescentou ~70 draws na ilha principal, porque sua malha e a folhagem ficam sempre na cena. Ainda não há distância de corte por ilha: se pesar, esconder a ilha 2 quando o jogador estiver a mais de ~600 m.

**Não verificado / conhecido:**
- Remo, vento contra e chuva durante a travessia não foram testados em jogo.
- A rede não tem limite de coleta nem desgaste.
- Bambu, barco afundado e armação da rede são modelos **provisórios em primitivas**.
- Não há fauna própria na ilha 2 (caranguejos/aves da Fase 1 ficam na ilha principal).

### Fase 4 — resultado

**Implementado:**
- **Isca** (frutinha + fibra → 3): gasta uma por lançamento; mordida 40% mais rápida, raros ×2,5 e libera os peixes de mar fundo.
- **Vara de bambu**: tensão 25% menor, lançamento 40% mais longo, durabilidade 60.
- **4 espécies novas**: Peixe-papagaio (recife); Barracuda e Dourado (mar fundo ≥ 7 m, só com isca); Lagosta (só na armadilha).
- **Peso por peixe** (kg): a maioria perto da média, com troféus raros.
- **Armadilha de peixe**: colocada na água de 0,4 a 4 m, com gaiola no fundo e boia. Cada hora de jogo tem 35% de chance de pegar algo, até 3 peixes; E recolhe.
- **Diário de peixes** (aba "Peixes" da mochila): espécies vistas, quantidade, recorde e dicas de onde achar as que faltam.
- **Fundo do mar da Ilha das Palmeiras**: 26 corais e 5 caixotes afundados (sucata, corda, iscas, às vezes pano), em `palmSeaNodes()`, anexado no fim.
- **Capítulo "Pescador"** com 5 objetivos; saves v1–v3 migrados (`OBJ_VERSION 4`).

**Testes automáticos:** 36/36 (novo `test/fishing.test.js`: mar fundo só com isca e profundidade, a isca acelera, a armadilha enche até o limite, recorde do diário, receita com quantidade).

**Validação no navegador:**
- Isca, vara de bambu e armadilha fabricadas pela UI.
- Armadilha colocada pela mira a 0,45 m de profundidade; 12 h depois tinha 3 peixes, recolhidos com E e registrados no diário.
- Da jangada ancorada a 7,1 m de fundo, com isca e vara de bambu: o 1º lançamento fisgou uma garoupa de 14,9 kg e marcou "isca" e "mar fundo".
- Caixote afundado aberto mergulhando: 2 de sucata, 2 de corda, 4 iscas.
- O diário sobrevive a salvar/carregar.
- QA de ponta a ponta OK.

**Corrigido:** "undefined" na bússola para estruturas sem ícone (agora usa o ícone do item); caixote quase preto debaixo d'água (cores mais claras).

**Não verificado / conhecido:**
- Dourado e lagosta não foram pescados no teste: são aleatórios, e as regras deles estão cobertas por testes.
- Espécies novas reaproveitam modelos 3D de outras (marcado `ponytail:`). A lagosta não tem modelo nem salto.
- A linha clara no horizonte vista de baixo d'água deve ser a espuma da praia da ilha 2; não confirmado.

### Fase 5 — resultado

**Implementado:**
- **Ilhas 3–6** (`ISLES` em `world.js`), cada uma com formato próprio, malha, folhagem e nós próprios (`isleNodes()`, anexado no fim). As silhuetas antigas do horizonte foram removidas.
  - **Ilha Selvagem** (NE, 800 m): morro de mata fechada (90 árvores), **erva medicinal** (exclusiva), bananeiras, cogumelos e o **altar em ruínas** (pág. 34).
  - **Atol de Coral** (SE, 744 m): anel de areia com palmeiras e laguna turquesa de até 4,3 m. Tem 18 ostras, 30 corais e o **naufrágio da laguna** (pág. 40, pérolas).
  - **Ilha Rochosa** (NO, 868 m): paredões recortados de 28 m, com uma ravina que sobe até o topo (testado andando). Concentra ferro, cristais e ninhos.
  - **Estação abandonada** (S, 1,1 km): ilhota com antena treliçada (luz vermelha), prédio do rádio, 5 armários com **peças da estação** e a mesa do operador (registro final).
- **Streaming simples:** o mapa de altura detalhado (água rasa e grama) acompanha a ilha mais próxima e é recalculado só na troca (~0,1 s). Terreno e folhagem de cada ilha somem a mais de 1 km.
- **Farol ligado ao arquipélago:** nova etapa 5, **Rádio da estação** (3 peças + 2 cristais). Saves anteriores com o farol completo continuam completos (etapa 4 → 5 na carga).
- **Culinária e cura:** Curativo de ervas (+45 de vida), Caldeirada (+60 de fome, +25 de sede, +10 de vida); a comida pode curar (`hp`).
- **Plantio:** erva medicinal plantável (semente vem da erva e do altar).
- **Jangada:** Purificador de água (1 copo a cada 1h30 de jogo, até 3), útil para as viagens longas.
- **Limites:** mar navegável até 1,4 km, e nado livre perto de qualquer ilha.
- **Capítulo "Arquipélago"** com 7 objetivos, mais o objetivo "Abasteça o Farol". Saves v1–v4 migrados (`OBJ_VERSION 5`); o último objetivo continua sendo o último em todas as versões (teste).

**Testes automáticos:** 39/39 (novo `test/archipelago.test.js`; migração reforçada em `raft.test.js`).

**Validação no navegador:**
- As 4 ilhas são descobertas ao chegar.
- Ervas colhidas pela mira; curativo fabricado e usado (vida 30 → 75).
- 3 peças da estação e a página final coletadas.
- Farol: etapa 4 → 5 com as peças, aceso às 21h → resgate iniciado.
- Purificador encheu 2 copos em 3,2 h; beber deu +30 de sede.
- Save v4 com o farol na etapa 4 carrega na etapa 5 e no objetivo "acenda o farol".
- QA de ponta a ponta OK.

**Corrigido durante a validação:**
- As árvores da Ilha Selvagem e do Atol ficavam invisíveis: o código escondia como "caverna" tudo com x > 400. Agora a caverna é identificada pela altura, 140 m abaixo do mar.
- O aviso de correnteza aparecia cedo demais perto das ilhas.
- A Ilha Rochosa parecia um cilindro liso e não tinha acesso ao topo.
- A mata da Ilha Selvagem estava rala.

**Desempenho** (mediana de 3): praia 12,3 ms / 723 draws; mata 12,9 / 854; **Ilha Selvagem 8,9 / 97**. As ilhas a menos de 1 km somam ~80–150 draws na ilha principal (principalmente as do leste). Próximo passo, se pesar: esconder também os blocos de nós por ilha.

**Não verificado / conhecido:**
- Viagem real de jangada até cada ilha nova: só a ida à Ilha das Palmeiras foi feita navegando. A física é a mesma e as distâncias estão no alcance (1,4 km).
- Paredes do prédio da estação sem colisão.
- Fauna própria das ilhas novas não existe.
- Altar, armários, mesa, antena e prédio são **provisórios em primitivas**.

### Fase 6 — resultado

**Implementado:**
- **Remapeamento de teclas** (Pausa → Controles): clique na tecla e aperte a nova; Esc cancela. Se a tecla já estiver em uso, as duas trocam de lugar. Fica salvo nas configurações, e "Restaurar padrão" desfaz tudo. O ícone de tecla dos prompts mostra a tecla configurada.
- **Acessibilidade** (Pausa → Configurações → Jogo):
  - tamanho da interface de 80% a 150%;
  - alto contraste (painéis opacos e texto com contorno);
  - correr por alternância.
- **Animações em 1ª pessoa:** a troca de item abaixa e levanta a mão; a mão vazia ficou mais baixa e relaxada.
- **HUD:** a bússola mostra a distância só do marcador mirado (±12°), em km quando passa de 1 km. Antes, os números se sobrepunham.
- **Polimento:** o menu de pausa destacava dois itens ao mesmo tempo (Configurações e Personagem), um defeito antigo agora corrigido.

**Validação no navegador:**
- Remapeamento pela UI: "pular" → F trocou com "interagir" e o jogador pulou 0,8 m com F. Salvo; "Restaurar padrão" voltou ao padrão.
- Escala de 130% e alto contraste aplicados.
- A mão desce na troca de item (y −0,28 → −0,51 → −0,23).
- Prints em `screenshots/fase6/`.
- QA de ponta a ponta e 39/39 testes OK; sem erros no console (só o aviso de áudio do navegador automatizado).

**Corrigido durante a validação:**
- A lista de teclas esticava o menu para fora da tela (conflito de especificidade de CSS).
- Um comentário engoliu a chave de fechamento de um `if` (pego pelo `node --check`).

**Desempenho final** (mediana de 3): praia 18,1 ms / 727 draws; mata 21,7 / 850; lagoa 21,0 / 743. As chamadas de desenho são as mesmas da Fase 5, e lá a mesma cena deu 12–13 ms: a variação vem da máquina (mesmo ruído relatado desde a Fase 1). A lógica continua < 1 ms.

**Não feito / pendente (precisa de decisão ou de arte):**
- **Ícones próprios dos itens** (hoje emoji do sistema). Precisam de um conjunto pintado de ~100 ícones de 128 px, feito por artista ou gerado (Meshy gasta créditos pagos: precisa da sua aprovação).
- Modelos provisórios em primitivas: jangada e peças, gancho, bambu, barcos, caixotes, armadilha, estação, altar, galinha, barraca e marco do mirante.
- Modelos próprios para barracuda, dourado, peixe-papagaio e lagosta (hoje emprestados).
- Animações do personagem em 3ª pessoa para remar, lançar o gancho e mergulhar (o rig do Meshy só tem andar, correr e parado).
- Paredes da estação sem colisão; fauna das ilhas novas.
- Ainda há textos de ajuda com teclas fixas ("C: mergulhar", "R aponta a vela"); só o ícone principal de interação acompanha o remapeamento.
