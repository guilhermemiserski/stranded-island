<div align="center">

# 🏝️ Ilha Náufraga

**Sobrevivência em um arquipélago tropical, direto no navegador — Three.js puro, sem etapa de build.**

Colete, fabrique, pesque, plante, construa uma jangada, explore ilhas e cavernas e reacenda o farol para ser resgatado. Com modo online para jogar com amigos no mesmo mundo.

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![WebAudio](https://img.shields.io/badge/WebAudio-synth-FF6F00?style=flat-square)
![Node.js](https://img.shields.io/badge/Node.js-WebSocket-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![No build](https://img.shields.io/badge/build-none-success?style=flat-square)
![Meshy](https://img.shields.io/badge/3D_assets-Meshy_AI-7B61FF?style=flat-square)

<img src="screenshots/01-ilha-vista-aerea.png" alt="Vista aérea da ilha" width="85%">

</div>

---

## ✨ Destaques

- 🌊 **Oceano com ondas de Gerstner**, espuma e fresnel; céu, nuvens, chuva e raios, tudo gerado por código.
- 🧍 **Personagem com animação procedural** (andar, nadar, golpear, pescar, deitar) e modelo riggado gerado no Meshy.
- 🛶 **Jangada modular** com vela, âncora, remo e baú — dá para andar nela em movimento.
- 🗺️ **Arquipélago** com várias ilhas, estação abandonada, caverna, recifes para mergulho e um farol como final.
- 🎣 **Pesca, plantio, culinária e 6 habilidades** com progressão por XP.
- 🌐 **Modo online**: recursos, construções, hora do dia e clima compartilhados via WebSocket.
- ⚡ **Resolução dinâmica** e culling por blocos para manter o FPS.

## 📸 Screenshots

| | | |
|---|---|---|
| <img src="screenshots/02-lagoa-azul.png" width="260"> | <img src="screenshots/05-buraco-azul-mergulho.png" width="260"> | <img src="screenshots/07-farol-aceso-noite.png" width="260"> |
| <img src="screenshots/04-praia-do-por-do-sol.png" width="260"> | <img src="screenshots/08-hud-terceira-pessoa.png" width="260"> | <img src="screenshots/10-hud-inventario-fabricacao.png" width="260"> |

## 🚀 Rodando

```bash
python tools/serve.py 5173     # servidor sem cache → http://localhost:5173
node --test                    # testes das regras do jogo
```

Online (mundo compartilhado):

```bash
npm install
npm run online                 # servidor + WebSocket em http://localhost:5173
```

QA de ponta a ponta: abra `http://localhost:5173/?debug` e rode no console `(await import('/qa/playthrough.browser.js')).run()`.

## 🗂️ Código

QA de ponta a ponta: abra `http://localhost:5173/?debug` e rode no console
`(await import('/qa/playthrough.browser.js')).run()`.

- `src/logic.js` — regras puras: itens, receitas (com nível), coleta, sobrevivência, pesca, plantação, XP, objetivos.
- `src/world.js` — ilha determinística: altura, lago, rio, marcos, recursos e frutas silvestres.
- `src/visuals.js` — assets gerados por código: texturas em canvas, oceano (Gerstner, espuma, fresnel), céu, nuvens, terreno com splat, folhagem com vento, grama.
- `src/main.js` — renderização, entrada, HUD, mapa, árvores caindo, canteiros, nado/mergulho, farol, salvar/carregar (localStorage, F5/F9).
- `src/character.js` — personagem com juntas e animação procedural (andar, correr, pular, nadar, golpear, pescar, comer, deitar). `packState()`/`applyState()` serializam a pose para o multiplayer; `game.remotePlayer(id, estado, aparência)` cria e move jogadores remotos.
- Personagem do Meshy: `assets/meshy/castaway_anim.glb` (modelo com esqueleto + Idle, Jump_Run, Charged_Axe_Chop, Male_Bend_Over_Pick_Up, Lie_on_Chair_Sunbathe_and_Sleep) e `castaway_walk.glb`/`castaway_run.glb` (só esqueleto + clipe). Gerado com `meshy make` → `remesh` 10k → `rigging` → `animate --action-ids 0,13,237,276,272`; texturas comprimidas com `tools/optimize_glb.py`.
- `src/sealife.js` — cardumes, tartarugas, golfinhos e gaivotas (pousam, fogem, circulam cardumes = dica de pesca).
- `src/wildlife.js` — borboletas (perto de frutas), vaga-lumes (noite), galinhas-do-mato (fogem; ninhos com ovos).
- `src/weather.js` / `src/ambience.js` — chuva e raios; áudio por bioma sintetizado.
- `docs/GAME_DESIGN.md` — auditoria, design do mundo/arquipélago, jangada, roadmap e resultados por fase.
- `assets/meshy/*.glb` — modelos gerados no Meshy e otimizados (17 arquivos, ~11 MB). Se faltar algum, o jogo usa o provisório.

## Progressão
- XP por coletar, cortar, pescar, cozinhar, plantar, colher, fabricar e descobrir lugares. Nível n→n+1 custa `40 + 40·n` XP.
- Receitas: machado, vara e fogueira (nível 1); picareta, abrigo e canteiro (nível 2).
- Frutas (planta silvestre → fruta + semente → canteiro): Frutinhas nv1 (12 h), Abacaxi nv2 (18 h, praia), Banana nv3 (24 h, floresta), Manga nv4 (30 h, perto do lago), Melancia nv5 (36 h, margem do rio). Horas = tempo de jogo; 1 dia = 10 min.
- Reaparecimento: arbustos 1 dia, árvores/palmeiras/abacaxi/banana 2, rochas/manga/melancia/itens soltos 3.

## Habilidades
Coleta, Pesca, Construção, Plantio, Culinária e Natação (nível 1–10, XP por ação, `K` abre o painel). Bônus: recurso extra, tensão menor e atum (Pesca 5), etapas do Farol, crescimento mais rápido, assar mais rápido/comida rende mais, fôlego e velocidade de nado.

## Mar
Dá para nadar em volta da ilha (`C` mergulha, `Espaço` sobe; fôlego limitado, a Máscara de mergulho dá +60%). Buraco Azul no meio da Lagoa Azul (8 m) e recife leste: ostras (conchas + pérola por chance) e corais.

## Capítulos e final
Os objetivos são agrupados em 6 capítulos. O último: reconstruir o Farol em ruínas no cabo nordeste (4 etapas, cada uma com recursos de outra região e um nível de Construção) e acendê-lo à noite: um navio vem buscar o jogador.

## Mar e jangada
Corda (4 fibras) → **Gancho**: segure LMB para mirar, solte para lançar, segure de novo para puxar tábuas, folhas, cordas, panos, sucata, barris e caixotes que flutuam com a correnteza.
**Fundação de jangada**: a primeira vai na água; as outras encostam nas existentes (grade de 1,5 m). Peças: **Vela** (E abre, R aponta), **Âncora** (E), **Baú** (E), **Fogueira** (segure E para assar), **Remo** (LMB rema). **X** desmonta e devolve. O jogador anda na jangada em movimento sem escorregar; tudo é salvo.

## Ilha das Palmeiras
A oeste, ~325 m da costa (o pico e a página 27 do diário apontam). Vá de jangada até o banco de areia. Lá tem **bambu** (só lá) para a **Vela de bambu** (mais rápida) e a **Rede de coleta** (pega destroços sozinha e guarda no baú), e um barco afundado com a página 31 do diário. A bússola mostra o caminho de casa 🏠 e da jangada 🛶.

## Arquipélago
- **Ilha Selvagem** (NE): mata fechada, ervas medicinais (curativo e caldeirada), altar em ruínas.
- **Atol de Coral** (SE): laguna para mergulho, ostras, corais e o naufrágio.
- **Ilha Rochosa** (NO): ferro e cristais; suba pela ravina.
- **Estação abandonada** (S, a mais distante): peças do rádio. Leve-as ao Farol (etapa 5) e acenda à noite.
Para viagens longas: Purificador de água na jangada.

## Pesca
Isca (frutinha + fibra → 3) acelera a mordida e atrai peixes raros; no mar fundo (> 7 m) só com isca aparecem barracuda e dourado. A Vara de bambu tem a linha mais forte. A Armadilha de peixe enche sozinha na água rasa. Aba **Peixes** na mochila: espécies e recordes.

## Opções
Pausa → Controles: troque qualquer tecla (clique e aperte a nova). Pausa → Configurações → Jogo: tamanho da interface, alto contraste e correr alternando.

## Caverna
Entrada na Serra do Norte (`E — Entrar na caverna`). O interior fica num espaço separado (`src/cave.js`, `W.CAVE`): salão, lago subterrâneo com peixes, gruta de cristais e câmara do baú.
Veios de ferro e cristais (picareta), cogumelos, baú com sementes e XP. Ferro libera Machado e Picareta de ferro (nível 4, golpe vale 2, 120 de durabilidade).

## Desempenho
- Resolução dinâmica: a escala de render cai até 50% abaixo de 50 FPS e sobe até 150% acima de 58 FPS.
- Árvores, rochas e plantas desenhadas em blocos de 110 m (só o que a câmera vê); sombra atualizada a cada 2 quadros.
- `V` alterna 1ª/3ª pessoa. `F3` mostra FPS, escala de render, draw calls e triângulos.

## Novos assets no Meshy
`bash tools/gen_assets.sh "nome|poligonos|textura|descrição"` gera (~30 créditos), reduz a malha (`meshy remesh`, 5 créditos) e comprime as texturas (`tools/optimize_glb.py`, local) para `assets/meshy/nome.glb`.

## Arte ainda provisória
- Ícones de itens são emoji.
- Sons sintetizados via WebAudio.

## Modo online (mundo compartilhado)
```
npm install          # uma vez (biblioteca ws)
npm run online       # servidor do jogo + WebSocket em http://localhost:5173
```
- Abrindo o jogo por esse servidor, você entra online sozinho (selo "🌐 Online" no canto). Com `npm start` (servidor simples) o jogo é solo.
- **Mesma rede:** os amigos abrem `http://<IP do seu PC>:5173` (libere o Node no Firewall do Windows na primeira vez).
- **Pela internet:** um túnel para a porta 5173, ex. `cloudflared tunnel --url http://localhost:5173` (gera um link https).
- **Compartilhado:** recursos (cortar, quebrar, coletar e o renascimento), construções, hora do dia e clima. **De cada um:** inventário, status, progresso (no save local).
- O mundo fica em `server/world.json` (salvo a cada 20 s e ao fechar). Apague o arquivo para recomeçar a ilha.
- Nome: menu de pausa → botão "🌐 … · trocar nome".
- Ainda não sincroniza: jangada, toras que caem da árvore (ficam para quem cortou), animais.
