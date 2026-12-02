# A REBUNDACIA — relatório de implementação e verificação

Data de atualização: 2026-11-30

## Revisão 2026-11-27 — escala e splash normal do Noia

A seleção de personagens usa a splashart normal original do Noia (`noia-splash.png`); a forma SuperNoiajin e a aura aparecem apenas durante a Ultimate e desaparecem ao fim do timer. O tamanho base dos personagens foi aumentado nessa revisão, preservando a proporção de cada sprite e ajustando hitbox, limite visual e offsets de efeitos.

| Arquivo | Alteração registrada |
|---|---|
| `src/data/classes.js` | Splash do Noia apontada para a arte normal; a configuração da Ultimate mantém a referência ao sprite SuperNoiajin. |
| `src/entities/Player.js` | Escala visual e raio físico ampliados; forma alternativa/aura condicionadas ao estado ativo; limites da arena, partículas e efeitos d'O Diretor alinhados. |
| `src/engine/OfficeMap.js` | Resolução de colisão contra mesas mantida em passagens curtas para evitar sobreposição em cantos; mapa preservado. |
| `PROJECT_VERIFICATION.md` | Histórico de implementação e validações. |

Verificações anteriores confirmaram a troca de sprites do Noia ao ativar/encerrar a Ultimate, escala consistente das cinco classes, colisões e extensão dos efeitos. Resolução de colisão em 30.000 posições aleatórias sem sobreposição com mesas; `node --check` nos módulos alterados.

## Revisão 2026-11-30 — controle por Cursor

O menu pré-jogo oferece **Teclado — WASD / Setas** ou **Cursor — Mouse**, com teclado como padrão e opção persistida em `localStorage`. No modo Cursor, o ponteiro é convertido para coordenadas de mundo com câmera/tremor, há desaceleração e zona morta, e o jogador continua sujeito às colisões normais do escritório.

| Arquivo | Alteração registrada |
|---|---|
| `src/ui/MenuScreens.js` | Seletor no menu antes de iniciar a run; instruções e modo selecionado atualizados e persistidos. |
| `src/engine/SaveSystem.js` | `settings.controlMode` com padrão `keyboard`, compatível com saves existentes. |
| `src/engine/Input.js` | WASD/setas exclusivos do modo teclado; modo Cursor com conversão tela/mundo, roteamento de caminho, desaceleração e zona morta. Ações de Dash, Ultimate, pausa e mudo continuam separadas do movimento. |
| `src/entities/Player.js` | Movimento usa a escolha do jogador e mantém aceleração e resolução de colisões. |
| `src/engine/OfficeMap.js` | Grafo de visibilidade em torno de mesas/obstáculos expandidos pelo raio; destino dentro de mesa ajustado à borda segura; colisão física preservada. |
| `src/style.css` | Estilos do seletor de controle. |
| `PROJECT_VERIFICATION.md` | Registro dos testes e comportamento do modo Cursor. |

Testes em Node confirmaram teclado como padrão, leitura e persistência de Cursor em saves antigos, prioridade do cursor quando selecionado e funcionamento das teclas de movimento no modo teclado. Em simulação de 1.800 passos, o jogador contornou uma mesa até um destino visível, terminou a 5,72 px do cursor, não sobrepôs mesas e permaneceu estável; apontar para dentro de mesa levou à borda segura. O SHA-256 do ranking antes/depois permaneceu `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749`.

## Revisão 2026-11-30 — ranking, escala, Ultimates e ônibus do Cavado

| Arquivo | Alteração registrada |
|---|---|
| `server.mjs` | Ranking normalizado e deduplicado por IP; o melhor score é substituído apenas por pontuação maior. Identificação usa o IP do peer TCP, não cabeçalhos de encaminhamento fornecidos pelo cliente. |
| `src/services/NetworkProfile.js` | Cliente não envia pontuação menor ou igual ao recorde recebido; servidor permanece autoridade final. |
| `src/data/classes.js` | Cavado usa Ultimate temporizada `cavadoBus`; ajuste de configuração do Diabético sem deformação extra. |
| `src/entities/Player.js` | Transformações e timers de Ultimate; controle/cadência/velocidade do SuperNoiajin; hitbox orientada do ônibus e atropelamento; movimento do ComeGay por waypoint; sprites com aspect ratio natural. |
| `src/main.js` | ComeGay seleciona agrupamento mais concentrado e causa dano em contato; ônibus causa dano e feedback ao atropelar. Na revisão anterior, abates geravam 0,12 de carga e dash/Overclock, 0,15. |
| `src/engine/OfficeMap.js` | Colisão SAT para caixa orientada do ônibus, mantendo resolvedor circular e roteamento do escritório. |
| `src/engine/Input.js` | Cursor usa raio de rota apropriado ao ônibus; teclado e Cursor não conflitam. |
| `src/engine/AudioSynth.js` | Sons sintetizados de partida e impacto do ônibus com intervalo controlado. |
| `src/entities/Enemy.js` | Drag Queens convertidas pelo ComeGay são ampliadas sem alterar o raio físico. |
| `src/ui/HUD.js`, `index.html`, `src/style.css` | Timer central superior para Ultimates temporizadas. |
| `public/assets/characters/cavado-bus-pixel.png` | Sprite 8-bit transparente do ônibus. |
| `public/assets/characters/cavado-bus-driver-pixel.png` | Sprite 8-bit transparente do motorista. |

O ônibus recebeu pintura inspirada na referência da Viação Jacareí: carroceria branca, faixas azul-turquesa/azul-escuro, frente e janelas compatíveis. A perspectiva 3/4, o motorista, o enquadramento e o canal alfa foram mantidos. O asset é PNG RGBA 1536 × 2304 (proporção 2:3).

As validações anteriores incluíram colisões SAT em 6.000 posições/ângulos, testes de timers e direção do ônibus, aterrissagem dos controles Cursor/WASD, seleção de alvo e waypoints do ComeGay e testes temporários de deduplicação/upsert do ranking. Não foram feitos POSTs de teste ao ranking persistente real. O loopback foi identificado como `127.0.0.1`; cabeçalhos de IP falsificáveis são ignorados. `npm run online` recompilou e serviu `/`, `/healthz`, `/api/ranking`, `/api/profile` e assets conferidos com sucesso. Hash persistente do ranking: `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749`.

## Revisão 2026-11-30 — cura, progressão por waves e bosses

### Implementações

| Arquivo | Alteração |
|---|---|
| `src/entities/Pickup.js` | Tipo `heal` segue o fluxo padrão de atração/coleta; helper `restoreHealth()` limita a recuperação ao HP máximo. Os drops de XP 1/2 permanecem. |
| `public/assets/heal-pickup-pixel.png` | Ícone transparente de kit médico em pixel art 8-bit. |
| `src/main.js` | Cura recupera até 20 HP. Limite de 3 drops por run; chance de 2,4% em inimigos comuns e 70% em bosses, apenas quando faltam pelo menos 20 HP. Carga por abate reduzida de 0,12 para 0,05 (58,3%); `Player.chargeUltimate()` bloqueia toda carga enquanto uma Ultimate está ativa. XP fica retido nos marcos de nível 10, 20, 30 etc. até derrotar o boss correspondente; a vitória libera a parte e o XP armazenado. A wave é atualizada a cada passo e a verificação do boss acontece após coleta de XP. |
| `src/data/enemies.js` | Wave derivada do tempo e do nível; entrada progressiva de Corredores e Brutamontes; curva de HP/dano/velocidade e densidade com limites. Bosses nos níveis 10, 20, 30 e múltiplos de dez seguintes, com HP crescente e variação visual. |
| `src/entities/Enemy.js` | Movimento/animação, forma angular, aro e barra de vida dos bosses; novas silhuetas para inimigos avançados. Hitboxes permanecem baseadas no raio físico. |
| `src/entities/Player.js` | Escala base refinada de 5,6 para 5,3 e raio de 20 para 19. Ônibus acelera e desacelera suavemente, limita a virada a 5,2 rad/s e orienta a frente do sprite com o rumo; paleta branca/azul no fallback de desenho. |
| `src/ui/HUD.js`, `index.html`, `src/style.css` | HUD mostra Parte/Wave e parte desbloqueada após boss. Timer central da Ultimate ampliado a 20 px, usando `ui-monospace, Consolas, monospace` como os danos. Com 3 s ou menos, vinheta radial vermelha pulsa suavemente e tem `pointer-events: none`. |
| `PROJECT_VERIFICATION.md` | Este registro de revisão e validação. |

### Validação final

- `node --check` passou em `main.js`, `Player.js`, `Enemy.js`, `Pickup.js`, `enemies.js`, `HUD.js` e `server.mjs`.
- Testes em Node confirmaram cálculo de waves, variedades e escalas, bosses progressivos nos níveis 10/20/30, helper de cura com teto de HP, asset do kit, bloqueio de carga durante Ultimate e condução do ônibus pelo modo Cursor. Em simulação de 600 passos, movimento e direção foram estáveis, com virada limitada a 5,2 rad/s. Curva de XP: 174 pontos acumulados até nível 10 e 821 até nível 20.
- Revisão de integração corrigiu dois pontos antes da entrega: atualizar `world.wave` em toda simulação e chamar `checkBossMilestone()` após coleta, evitando que o gate de XP bloqueasse o boss e a progressão.
- `npm run online` compilou com Vite e iniciou em `0.0.0.0:4173`. `/`, `/api/ranking`, `/api/profile`, `/assets/heal-pickup-pixel.png`, o sprite do ônibus e o sprite do motorista responderam HTTP 200; `/healthz` retornou `{"ok":true}`. O servidor de teste foi encerrado.
- SHA-256 de `data/ranking.json` manteve-se `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749`; ranking real não alterado.

## Como executar

Extraia o ZIP, entre na pasta do projeto, execute `npm ci` e depois `npm run online`. O jogo inicia em `http://127.0.0.1:4173`; para acessar pela rede local, use o IP LAN do computador na porta 4173, conforme as regras do firewall.


## Revisão 2026-11-30 — escala uniforme e carga de Ultimate somente por Overclock

### Implementações

| Arquivo | Alteração |
|---|---|
| `src/entities/Player.js` | Escala visual padronizada de todos os personagens jogáveis reduzida de 5,3 para 4,8; raio de colisão reduzido de 19 para 18. SuperNoiajin compartilha exatamente a escala do sprite base, aura e offsets continuam proporcionais ao raio. Ônibus redimensionado para 64 × 96 px, hitbox orientada para 24 × 36 px por meia dimensão e sprite do motorista ajustado ao novo enquadramento. A regra que bloqueava carga durante Ultimate foi removida. |
| `src/entities/Enemy.js` | Drag Queens usam o recorte da área visível da arte, sem deformação, e a altura final é igual à escala visual padrão dos personagens (`raio × 4,8`). O raio físico original dos inimigos é preservado para não alterar o balanceamento da horda. |
| `src/main.js` | Removida por completo a chamada de carga por abate. A barra agora só recebe carga pelo Overclock ativado ao acertar um inimigo durante um dash; essa carga também pode ocorrer enquanto uma Ultimate está ativa. |
| `PROJECT_VERIFICATION.md` | Registro desta revisão e das validações. |

### Validação

- `node --check` passou em `main.js`, `Player.js` e `Enemy.js`; teste em Node confirmou o mesmo raio 18 e escala 4,8 nas cinco classes, carga de 0,15 por Overclock durante a Ultimate e ausência de chamada de carga no fluxo de abate.
- `npm run online` compilou com Vite e iniciou em `0.0.0.0:4173`. `/`, `/api/ranking`, `/api/profile`, o ícone de cura, o ônibus e a arte Drag Queen retornaram HTTP 200; `/healthz` retornou `{"ok":true}`. O processo foi encerrado após os testes.
- A validação online não enviou pontuação nem alterou dados do ranking persistente. Hash SHA-256 confirmado: `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749`.

## Revisão 2026-11-30 — menu responsivo, waves 1–10 e player de música

Esta revisão substitui as afirmações históricas de bloqueio/armazenamento de XP em marcos de nível e de boss acionado por nível: o XP e os level-ups agora permanecem livres durante o boss, e o único boss do fluxo é acionado na Wave 10, não pelo nível do jogador. A progressão termina após a derrota dele.

### Arquivos alterados e criados

| Arquivo | Alteração desta revisão |
|---|---|
| `src/main.js` | XP soma e processa todos os níveis alcançados sem condição por boss; escolhas de upgrade continuam abrindo durante a luta. O spawner usa quota finita e avança somente depois que todos os inimigos previstos daquela wave foram gerados e eliminados. A Wave 10 inicia apenas depois da limpeza da Wave 9, desativa hordas comuns e conclui o fluxo após a derrota do boss. HUD, toast, partículas, tremor e som sinalizam a chegada e conclusão. |
| `src/data/enemies.js` | Quotas finitas e escalonamento independente do nível: composição gradual de arquétipos, limite de inimigos simultâneos, intervalo e atributos ajustados por wave. `isBossWave` é verdadeiro somente na Wave 10. |
| `src/ui/HUD.js` | HUD mostra `Parte · Wave · eliminações/quota`, troca o progresso para `BOSS` no confronto e `CONCLUÍDA` após vencer a Wave 10. |
| `src/ui/MenuScreens.js` | Menu inicial reorganizado para incluir seleção/anterior/próxima faixa, ouvir/pausar, modo de repetição e controle de gameplay; mantém seleção de personagem e demais opções. |
| `src/style.css` | Escala fluida com `clamp()`, largura máxima, altura de painel limitada à viewport dinâmica e rolagem interna segura; grids quebram em resoluções estreitas e janelas baixas, com `image-rendering: pixelated` preservado. |
| `src/engine/MusicPlayer.js` *(novo)* | Carrega o catálogo JSON e decodifica os MP3 por Web Audio; navegação, faixa tema, loop único e sequência; fontes são agendadas com crossfade de 1,25 s e horizonte de 75 s para evitar corte seco entre faixas/loops. |
| `src/engine/AudioSynth.js` | Sons distintos de wave iniciada, wave limpa e chegada do boss; o boss tem aviso sintetizado próprio. |
| `src/engine/SaveSystem.js` | Persiste índice de faixa, modo de repetição e estado do player, preservando compatibilidade com saves antigos por merge de defaults. |
| `public/music/playlist.json` *(novo)* | Catálogo mapeável automaticamente pelo player, com títulos e caminhos relativos. |
| `public/music/pixel-rush-01.mp3` *(novo)* | Primeira faixa Pixel Rush extraída do pacote recebido. |
| `public/music/pixel-rush-02.mp3` *(novo)* | Segunda faixa Pixel Rush extraída do pacote recebido. |
| `public/music/roguelike-rush-01.mp3` *(novo)* | Primeira faixa Roguelike Rush extraída do pacote recebido. |
| `public/music/roguelike-rush-02.mp3` *(novo)* | Segunda faixa Roguelike Rush extraída do pacote recebido. |
| `PROJECT_VERIFICATION.md` | Histórico das alterações e validações. |

### Progressão das waves

As quotas das waves comuns 1–9 são, respectivamente, **20, 25, 31, 37, 43, 49, 56, 62 e 69 eliminações**. A wave 1 começa com a massa básica; quadrados entram na 2, corredores na 3 e brutamontes na 5, com pesos progressivos. O limite simultâneo cresce de 13 inimigos na Wave 1 para 28 na Wave 9, enquanto o intervalo de spawn cai de 0,92 s para 0,36 s. HP, dano e velocidade também aumentam gradualmente com limites, reduzindo saltos bruscos.

A Wave 10 tem quota de um e contém somente o boss. Ele surge após todos os inimigos da quota da Wave 9 serem abatidos; não há horda comum concorrendo durante o boss. A chegada exibe toast, partículas/anel, tremor de câmera e alerta sonoro dedicado. Ao derrotá-lo, a HUD marca a Wave 10 como concluída e nenhuma wave ou horda posterior é iniciada. XP coletado durante o boss continua subindo níveis e abrindo escolhas normalmente.

### Player de áudio

O menu permite escolher faixa, anterior/próxima, pré-escutar ou pausar, e selecionar **Repetir faixa atual (Loop único)** ou **Em sequência (Ordem)**. A preferência de faixa e repetição é persistida, e a faixa escolhida é usada na gameplay. O crossfade Web Audio de 1,25 s sobrepõe fontes e envelopes de ganho; não é um `loop=true` com reinício brusco. As quatro faixas recebidas são MP3 e entram pelo manifesto sem mapeamento manual adicional no código.

### Validação desta revisão

- `node --check` passou nos módulos JavaScript modificados e `npm run build` compilou com Vite.
- Testes Node confirmaram quotas crescentes, arquétipos progressivos, limites/intervalos, escalonamento, boss apenas na Wave 10 e agendamento simulado do player (quatro faixas, crossfade, loop único, sequência, seleção e pausa persistida).
- `npm run online` iniciou o servidor. `/`, `/healthz`, `/api/ranking`, `/api/profile`, `/music/playlist.json` e os quatro MP3 responderam HTTP 200; os tamanhos baixados corresponderam aos arquivos do catálogo. O teste de endpoints foi somente leitura, sem envio de pontuação.
- Hash SHA-256 de `data/ranking.json` manteve-se `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749`.
- O CSS foi inspecionado estaticamente para `1366×768`, `1920×1080`, viewport estreita e janela baixa: painel limitado à viewport e rolagem interna evitam recortes; não foi feita inspeção por screenshot/browser automatizado.
- `overclock-noia-atualizado.zip` foi criado com código, relatório e assets necessários; `ZipFile.testzip()` retornou `None`. O pacote contém os quatro MP3 e o manifesto, e exclui `node_modules`, `dist`, `.git`, caches e arquivos `.env*`/logs.


## Revisão final 2026-11-30 — progressão contínua, cenários, bosses, ranking e mixer

Esta revisão **corrige** a descrição antiga da seção “menu responsivo, waves 1–10”: o fluxo não termina na Wave 10. O boss aparece em todas as waves múltiplas de dez (10, 20, 30...), e sua derrota inicia automaticamente a wave seguinte. Também consolida o novo sistema de cenários, os ataques telegrafados, o mixer acessível na pausa e os dados de ranking por run.

### Implementação

- **Waves e bosses:** o boss só é acionado por wave, nunca pelo nível do jogador. A Wave 10 tem apenas o boss e inicia após a quota inteira da Wave 9 ser eliminada. O mesmo ocorre nos próximos marcos de dez; ao vencer o boss, capangas remanescentes são removidos e a progressão avança sem bloqueio. O jogador continua recebendo XP e escolhas de level-up durante a luta. Quotas comuns das Waves 1–9: **20, 25, 31, 37, 43, 49, 56, 62 e 69** inimigos. HP, dano, velocidade, raio e resistência a knockback dos bosses crescem por ciclo.
- **Ataques especiais:** investida direcionada, leque de projéteis, área de impacto/perseguição com aviso visual e invocação limitada de capangas. O dano de colisão corporal mantém uma única aplicação; projéteis e áreas também desativam/registram o impacto para impedir dano duplicado.
- **Cenários:** rotação em blocos de dez waves por Escritório, Secretaria de Saúde, Paço Municipal, Secretaria da Educação, Praça Pública, Almoxarifado/Patrimônio, Protocolo/Atendimento ao Cidadão, Departamento de Trânsito/Obras, Arquivo Público/RH e Câmara Municipal/Gabinete. Após a Wave 100, permanece o décimo cenário.
- **Mixer:** música e SFX têm sliders separados de 0–100%, barramentos independentes e valores persistentes; sliders e player de faixas ficam disponíveis tanto no menu como na pausa. O aviso sonoro dos ataques de boss também foi acrescentado.
- **Run e ranking:** tempo formatado como `MM:SS` e wave aparecem em cada registro; o servidor guarda metadados da última run sem substituir a pontuação máxima anterior por IP. A run é enviada em derrota e abandono. O cliente aguarda a leitura do perfil se a run terminar antes do carregamento do menu e informa corretamente quando o backend está indisponível.
- **Diabético:** “Pico de Insulina” mantém cura imediata de 10% do HP máximo (limitada ao HP faltante), ganho temporário de velocidade, seringa animada, partículas e piscada rítmica discreta. O splashart usa recorte `cover` com foco deslocado para manter a figura visível sem barras nem deformação.

### Arquivos alterados/criados

| Arquivo(s) | Responsabilidade nesta implementação |
|---|---|
| `src/main.js` | Progressão/limpeza de waves, criação do boss, callbacks de ataques e capangas, colisões, finalização de defeat/abandon e efeito visual da Ultimate. |
| `src/data/enemies.js` | Quotas/escalonamento das waves, critério de boss em múltiplos de 10 e atributos por tier. |
| `src/entities/Enemy.js` | Estados, telegrafia, investida, projéteis, área de impacto, invocação, renderização dos avisos e callbacks de boss. |
| `src/data/scenarios.js` *(novo)* | Catálogo das dez áreas com paletas, props e tipos de obstáculos. |
| `src/engine/OfficeMap.js` | Geração/renderização de cenário por wave e colisões navegáveis com os obstáculos; roteamento por cursor preservado. |
| `src/engine/AudioSynth.js` | Barramentos/volumes independentes de música e SFX e sinal sonoro de telegrafia do boss. |
| `src/engine/MusicPlayer.js`, `public/music/playlist.json`, `public/music/*.mp3` | Playlist, navegação, pré-escuta, repetição única/ordem, crossfade e quatro trilhas tema. |
| `src/engine/SaveSystem.js` | Defaults e persistência dos níveis de música/SFX compatíveis com saves antigos. |
| `src/data/classes.js`, `src/entities/Player.js` | Nome e comportamento do “Pico de Insulina”, cura, velocidade, seringa e visual. |
| `src/ui/MenuScreens.js`, `src/ui/HUD.js` | Mixers/player no menu e pausa, status de rede, tempo/wave do Game Over e HUD de progressão. |
| `src/services/NetworkProfile.js`, `server.mjs` | Envio robusto da run, apresentação de tempo/wave, validação e persistência de dados por IP. |
| `src/style.css` | Enquadramento do splashart do Diabético, tabela ampliada e estilos responsivos dos controles de áudio/pausa. |
| `PROJECT_VERIFICATION.md` | Histórico e evidências atualizadas, incluindo esta revisão. |

### Validação final

- `node --check` passou em `server.mjs` e nos módulos JavaScript de `src/`; `npm run build` compilou com Vite.
- Testes em Node confirmaram os dez cenários e o mapeamento por faixa de dez waves, bosses apenas nos marcos de dez, quota solo do boss, progressão de quotas 1–9, escalonamento dos bosses, resolução de colisões e dez rotas de cursor sem cruzar obstáculos. A simulação do boss de Wave 30 disparou sete avisos, uma área resolvida, invocações e 30 projéteis.
- `npm run online` foi executado em cópia isolada do projeto. `/`, `/healthz`, playlist, cadastro, envio de score e leitura do ranking foram testados; também se confirmou que score menor preserva o recorde enquanto atualiza os metadados da última run. O ranking real não recebeu POSTs de teste.
- O hash SHA-256 de `data/ranking.json` permaneceu `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749` antes e depois da validação.
- O pacote final `/home/ubuntu/work/overclock-noia-atualizado.zip` foi criado com 77 arquivos; o teste de integridade retornou `None`. O ZIP inclui código, relatório, dados/assets e playlist; exclui `node_modules`, `dist`, `.git`, `.env*`, logs e caches.


## Revisão final 2026-11-30 — TrueDev, armas ranged, XP e pressão de combate

### Implementação

A personagem **TrueDev** entrou no elenco como especialista em dano em cadeia. O visual usa sprite de gameplay PNG com canal alfa e splashart pixel-art própria, guiados pela foto de referência para paleta/silhueta sem reproduzir a identidade de uma pessoa específica. A arma inicial **Console.log / Print** lança blocos de código orientados pelo último rumo de movimento/olhar, perfura inimigos e aplica knockback leve. Seu estado **Loop Infinito** dispara cinco projéteis extras em sequência sem cooldown após o ciclo de ataques base; os níveis reduzem a frequência do gatilho de 5 para 4 e depois 3 ataques, e um medidor luminoso mostra o progresso/rajada.

A Ultimate **Stack Overflow** dura 8 s. Abates por projéteis durante o efeito e abates causados pelos próprios erros criam quatro ícones fatais em X; os erros ricocheteiam nas bordas da arena, causam 22 de dano-base em cada inimigo que atingem e continuam a cadeia. A simultaneidade foi limitada a 48 ícones para evitar crescimento sem controle; cada ícone tem até 4,8 s de vida e até 12 ricochetes.

### Parâmetros de balanceamento

- **XP:** `floor(10 + 4 × level + 0.36 × level²)`. Os requisitos dos níveis 1–10 passam a **14, 19, 25, 31, 39, 46, 55, 65, 75 e 86 XP**. O nível 10 exige 86 pontos (antes, 40); são 369 XP acumulados para alcançar o nível 10. Valores-base dos drops existentes foram preservados.
- **Armas:** máximo de **2 armas ranged** (tipos `linear` e `random`) e 6 armas totais. Ao atingir o limite, novas ranged são excluídas das escolhas; upgrades de armas já equipadas, passivas e armas de órbita continuam elegíveis.
- **Mobs:** máximo simultâneo `min(46, 14 + floor(wave × 2.4))` (16 na Wave 1 e 35 na Wave 9); intervalo de spawn `max(0.22, 0.86 − 0.08 × (wave−1))` (0,86 s → 0,22 s). Multiplicadores de velocidade crescem por tempo e wave até `1 + 0.20 + 0.85`; HP e dano também escalam progressivamente, com tetos de +0,75/+1,8 e +0,42/+1,6, respectivamente.
- **Bosses:** HP-base `round(1500 × 1.42^(tier−1))`, velocidade `min(196, 84 + 12 × tier)` e dano `min(88, 20 + 6 × tier)`, ainda multiplicados pelo escalonamento da wave. O primeiro padrão começa após 1,45 s; o cooldown entre padrões fica entre 1,9 e 3,5 s. Telegrafias continuam visíveis. Rajadas chegam a 26 projéteis por padrão; o slam cobre raio `152 + min(72, 5 × tier)` e causa 95% do dano do boss.

### Arquivos criados/alterados nesta revisão

| Arquivo | Registro |
|---|---|
| `public/assets/characters/truedev-pixel.png` | Sprite full-body com fundo transparente para o jogo; PNG RGBA, 1664 × 2496. |
| `public/assets/characters/truedev-splash.png` | Splashart para seleção; PNG, 2496 × 1664. |
| `src/data/classes.js` | Classe, estatísticas e Ultimate da TrueDev. |
| `src/data/weapons.js` | Arma e progressão de níveis; constantes/helpers para limite de ranged. |
| `src/data/enemies.js` | Curvas de pressão dos mobs e atributos escalonados dos bosses. |
| `src/entities/Player.js` | Curva de XP, rajada/medidor do Loop Infinito e ativação/visual da Ultimate. |
| `src/entities/Projectile.js` | Desenho e dimensão dos projéteis em blocos de código. |
| `src/entities/Enemy.js` | Cooldowns, telegrafias, dano, raios e cadência de ataques de bosses. |
| `src/main.js` | Filtro de novas armas ranged, cadeia de erros fatais, movimento, colisão, atualização e desenho dos ícones. |
| `PROJECT_VERIFICATION.md` | Histórico atualizado com implementação e validações. |

### Validação

- `node --check` passou nos sete módulos JavaScript tocados; `npm run build` compilou com Vite.
- Testes lógicos confirmaram thresholds de XP crescentes, classe/arma/Ultimate, teto ranged, escolha de arma orbitável com duas ranged já equipadas, direção de disparo e cinco frames consecutivos de rajada (primeira sequência nos frames 197–201 da simulação). TrueDev disparou 54 blocos em 20 s de simulação sem precisar de alvo próximo.
- O boss de Wave 10 iniciou três padrões em uma simulação de 12 s; bosses de tiers seguintes recebem mais HP. O multiplicador de velocidade dos mobs na Wave 9, aos 300 s, foi 1,823 contra 1,0 na Wave 1/tempo zero.
- `npm run online` foi executado numa cópia temporária isolada, em `127.0.0.1:4174`. `/`, `/healthz`, `/api/ranking`, `/api/profile` e os dois assets TrueDev retornaram HTTP 200. Nenhuma pontuação foi enviada. SHA-256 de `data/ranking.json` antes/depois: `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749` (inalterado).
- O sprite foi confirmado com canal alfa (RGBA) e sem pixel semitransparente isolado no canto; a splashart é RGB opaca por desenho. ZIP final a ser distribuído: `overclock-noia-truedev-atualizado.zip`, após teste de integridade.
- Pacote final `overclock-noia-truedev-atualizado.zip`: 79 arquivos; `ZipFile.testzip()` retornou `None`. Inclui os fontes, o relatório e os assets da TrueDev, excluindo `node_modules`, `dist`, `.git`, `.env*`, logs e caches.

### Ajuste visual da TrueDev
- Revisados `public/assets/characters/truedev-pixel.png` e `public/assets/characters/truedev-splash.png`: silhueta mais forte/atlética, cabelo mais curto, castanho-escuro/preto com mechas loiras/caramelo; a splashart preserva o escritório e o sprite mantém transparência. A lógica de jogo e os demais personagens não foram alterados.
- Após a troca, `node --check` nos sete módulos e `npm run build` passaram. `npm run online` em cópia isolada respondeu HTTP 200 em `/`, `/healthz`, `/api/ranking`, `/api/profile` e nos dois assets TrueDev; SHA-256 do ranking original permaneceu `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749`.

### Reforço muscular da TrueDev
A pedido, os braços, bíceps, tríceps e ombros foram ampliados e mais definidos no sprite e na splashart, usando a referência anexada somente para o porte muscular. Permanecem a identidade da TrueDev, o cabelo escuro com mechas, a roupa vermelha, o cenário de escritório e o fundo transparente do sprite; não houve mudanças de gameplay. `node --check` nos sete módulos, `npm run build` e conferência do alpha do sprite passaram.


## Revisão final 2026-11-30 — TrueDev: auto-aim e ricochete encadeado

### Implementação

A arma inicial **Console.log / Print** agora seleciona automaticamente o inimigo vivo mais próximo dentro do alcance e direciona cada bloco para ele, em vez de usar a direção do olhar. Os blocos mantêm o desenho original em código, reduzido a **50%**, com raio de hitbox **4 px** (metade do valor anterior de 8 px). Ao acertar, o projétil procura o inimigo vivo inédito mais próximo dentro do raio de salto; não repete alvos atingidos pelo mesmo disparo e termina a trajetória quando não há outro alvo válido ou ricochete restante. O tempo de vida aumenta conforme o número e a distância dos saltos para permitir completar a cadeia.

| Nível | Dano base | Ricochetes | Alcance inicial | Raio do ricochete | Velocidade | Knockback |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 9 | 1 | 520 px | 220 px | 520 px/s | 36 |
| 2 | 10 | 2 | 570 px | 240 px | 550 px/s | 38 |
| 3 | 11 | 3 | 620 px | 260 px | 580 px/s | 40 |
| 4 | 12 | 4 | 670 px | 280 px | 610 px/s | 42 |
| 5 | 13 | 5 | 720 px | 300 px | 640 px/s | 44 |

O dano por impacto é **100% no alvo inicial**, **80% no primeiro ricochete** e **65% em cada ricochete subsequente**. O Loop Infinito conserva a rajada de cinco disparos, iniciando-a sem cooldown extra; disparos pendentes esperam até haver alvo, e o cooldown normal recomeça após o quinto tiro. A cadência do gatilho permanece a cada **5/5/4/4/3 ataques** conforme o nível.

### Arquivos alterados

| Arquivo | Alteração |
|---|---|
| `src/data/weapons.js` | Dano e parâmetros por nível, alcance/velocidade, hitbox, escala, ricochetes, raio de salto, knockback e cadência do Loop. |
| `src/entities/Projectile.js` | Escala visual e raio, estado de cadeia, vida proporcional, busca por alvo inédito, direção do ricochete e multiplicador de dano. |
| `src/entities/Player.js` | Auto-aim, requisito de alvo válido, preservação da rajada enquanto não há alvo e retomada do cooldown normal. |
| `src/main.js` | Resolução dos impactos, aplicação do decaimento e redirecionamento/encerramento da cadeia sem alterar as outras armas. |
| `PROJECT_VERIFICATION.md` | Registro dos parâmetros e das verificações desta revisão. |

### Validação

- `node --check` passou em `weapons.js`, `Projectile.js`, `Player.js` e `main.js`; `npm run build` compilou com Vite.
- Testes em Node confirmaram mira na direção do alvo, espera sem consumo da rajada quando não há alvo, cinco disparos consecutivos e retorno do cooldown, raio/hitbox e escala, valores de todos os níveis, seleção de inimigos inéditos, término sem alvo e decaimento **1,00 / 0,80 / 0,65**.
- `npm run online` compilou e iniciou numa cópia temporária isolada em `127.0.0.1:4175`; `/`, `/healthz`, `/api/ranking`, `/api/profile` e `/music/playlist.json` responderam HTTP 200. Não foram enviados POSTs de pontuação. O SHA-256 de `data/ranking.json` no projeto e na cópia foi o mesmo: `372c7f0346d4e7ffa7c5bbe6bce91566546c2193a4a9685ab6330c86b2db8749`.
- O pacote `overclock-noia-truedev-atualizado.zip` foi recriado após esta revisão; o teste de integridade ZIP precisa retornar `None`. Excluem-se `node_modules`, `dist`, `.git`, `.env*`, logs e caches.
- Resultado do pacote desta revisão: `overclock-noia-truedev-atualizado.zip`, 79 arquivos e 79.519.188 bytes; `ZipFile.testzip()` retornou `None`, e os quatro módulos alterados e o relatório estão presentes no arquivo.

## Revisão final — O Chefe, AK-47, C4 e cura do Diabético

A classe **O Chefe** foi adicionada ao menu com assets derivados das referências fornecidas. A AK-47 é uma arma ranged linear com cinco níveis (dano 18→29, cooldown 0,25→0,16 s, perfuração a partir do nível 4), projéteis visíveis, clarão do cano, recuo curto e áudio balístico. O limite global de duas armas ranged foi preservado.

A Ultimate **Prefiro algo mais letal** posiciona três C4 ao redor do agrupamento mais denso, com fuse de 1,05 s + espaçamento de 0,16 s, raio de 155 px e dano-base 118 com falloff. O jogo mostra área tracejada, contagem regressiva, beeps, o ícone C4 derivado da referência, partículas e explosão com tremor moderado. A cura do Diabético passou a recuperar 35% do HP atual na ativação, limitada ao HP máximo, e sua aura foi reforçada.

`node --check` passou nos módulos alterados; `npm run build` compilou com Vite. O servidor online retornou HTTP 200 para `/`, `/healthz`, o sprite e splash do Chefe e o asset C4.


## Revisão visual — O Chefe redesenhado em pixel-art

Os assets anteriores derivados de recorte fotográfico foram substituídos por quatro artes originais geradas como pixel-art: sprite transparente do Chefe, splash-art opaca de seleção, AK-47 transparente e C4 transparente. As artes foram normalizadas numa grelha baixa por redução controlada, quantização de paleta e reampliação nearest-neighbor; não há foto bruta no canvas/menu. O catálogo da AK-47 agora referencia o sprite de arma independente para cards de upgrade, enquanto o gameplay conserva projéteis, clarão e recuo em Canvas com `imageSmoothingEnabled = false`. O C4 usa o sprite transparente no telegraph da ultimate. `image-rendering: pixelated` permanece aplicado no CSS do menu e dos cards.
