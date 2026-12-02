# Plano de implementação — O Chefe e balanceamento

## Direção

Manter a estética pixel-art de alto contraste e a leitura imediata durante hordas. O Chefe usa dourado/âmbar, verde-oliva e grafite para comunicar comando, arma balística e explosivos sem competir com os inimigos.

## Implementação

- Adicionar `chefe` ao catálogo de classes, com sprite e splash derivados das referências fornecidas.
- Adicionar `ak47` ao catálogo de armas com cinco níveis, cadência rápida, dano moderado, perfuração progressiva e máximo de duas armas ranged preservado pelo helper existente.
- Integrar clarão do cano, recuo curto, projétil visível e som sintetizado específico.
- Adicionar ultimate `c4Area`: três cargas posicionadas em torno do agrupamento mais denso, contagem regressiva visível, beep, área tracejada, dano com falloff e explosão limitada visualmente.
- Ajustar o Diabético para aura mais forte e cura de 35% da vida atual, sempre limitada ao HP máximo.
- Reutilizar o sistema de partículas, camera shake, AudioSynth, Pool de projéteis e fluxo de seleção/level-up existentes.

## Estrutura

`src/data/classes.js` e `src/data/weapons.js` guardam balanceamento; `src/entities/Player.js` concentra ativação, timers e desenho do jogador; `src/entities/Projectile.js` desenha balística; `src/main.js` resolve C4, dano e renderização; `src/engine/AudioSynth.js` fornece feedback sem assets sonoros adicionais; `public/assets/characters` e `public/assets/weapons` guardam os assets derivados.
