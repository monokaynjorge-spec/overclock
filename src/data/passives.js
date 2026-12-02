// Aprimoramentos genéricos com nomenclatura de infraestrutura de T.I.
export const PASSIVES = {
  dano:       { id: 'dano', name: 'Antena de Alto Ganho', desc: '+10% de dano em todas as armas', max: 6, stat: 'damageMult', add: 0.10, color: '#ff9a1f', iconImage: '/assets/passives/antena-ganho-pixel.png' },
  cadencia:   { id: 'cadencia', name: 'Overclock (GHz)', desc: '+8% de cadência de tiro', max: 6, stat: 'fireRateBase', add: 0.08, color: '#00f0ff', iconImage: '/assets/passives/overclock-pixel.png' },
  velocidade: { id: 'velocidade', name: 'Fibra Óptica (1ms)', desc: '+8% de movimento e -3% na recarga do Dash', max: 5, stat: 'speedMult', add: 0.08, dashCdAdd: -0.03, color: '#7dff6a', iconImage: '/assets/passives/fibra-optica-pixel.png' },
  vida:       { id: 'vida', name: 'Gabinete Full Tower', desc: '+25 de vida máxima e cura 25', max: 5, stat: 'maxHp', add: 25, heal: 25, color: '#ff3b4e', iconImage: '/assets/passives/gabinete-full-pixel.png' },
  ima:        { id: 'ima', name: 'Backup Automático', desc: '+30% de alcance de coleta de XP', max: 5, stat: 'magnetMult', add: 0.30, color: '#b388ff', iconImage: '/assets/passives/backup-auto-pixel.png' },
  critico:    { id: 'critico', name: 'Reiniciar o PC', desc: '+0,45 HP regenerado por segundo (com soft cap)', max: 5, stat: 'regenRate', add: 0.45, color: '#ffe14a', iconImage: '/assets/passives/reiniciar-pc-pixel.png' },
  dash:       { id: 'dash', name: 'Dissipador', desc: '-12% na recarga do Dash', max: 4, stat: 'dashCdMult', mul: 0.88, color: '#ff2bd6', iconImage: '/assets/passives/dissipador-pixel.png' },
};
