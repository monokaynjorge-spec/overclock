# TODO — Alterações solicitadas

## Novo personagem: O Chefe

- [x] O Chefe aparece no menu com avatar/splash e sprite em jogo derivados das referências fornecidas e integrados à estética pixel-art.
- [x] O visual integra AK-47 em personagem, projéteis, clarão do cano e recuo subtil.
- [x] A arma inicial é a AK-47, com cadência rápida/consistente, dano calibrado e cinco níveis de upgrade.
- [x] O limite máximo de 2 armas ranged equipadas simultaneamente continua aplicado.
- [x] A ultimate “Prefiro algo mais letal” posiciona três cargas de C4, exibe contagem/área de detonação e causa dano AoE alto com falloff.
- [x] A explosão é pixel-art/partículas com tremor moderado e leitura preservada contra hordas e bosses.

## Ultimate do Diabético

- [x] A ativação deixa o personagem brilhante com aura visível durante a duração.
- [x] A cura é 35% da vida atual no momento da ativação e respeita o teto de vida máxima.

## Balanceamento e estabilidade

- [x] O Chefe recebe HP, velocidade, dano, frequência de C4 e carga de ultimate calibrados para controle de grupo sem invalidar as outras classes.
- [x] Sintaxe dos módulos alterados e build Vite passam.

## Corrida procedural, áudio e deploy

- [x] Personagens usam somente o sprite original, com `defaultFacing`, `moveDir`, pulo/escala/inclinação procedurais e poeira vetorial; referências a sprites `_walk2`/`_run` foram removidas.
- [x] `src/audio/xpAudio.js` usa Web Audio API, sintetizador 8-bit, compressor, escala pentatônica crescente, janela de 450 ms e intervalo mínimo de 35 ms; a coleta chama `xpAudio.playCollect()`.
- [x] Waves 15/20+ combinam wave, tempo e nível médio para HP, dano e velocidade, com resistência progressiva a knockback de 75–85% nas waves 20+.
- [x] Upgrades de armas mantêm os níveis 1–3 e aplicam retorno decrescente de dano/cadência a partir do nível 4.
- [x] Frontend aceita `VITE_SERVER_URL` com fallback para host local/LAN atual; servidor usa `PORT` e `CLIENT_URL` do ambiente.
