// server/game/cards.js

const CARD_TYPES = { MONSTER: 'monster', SPELL: 'spell', TRAP: 'trap' };

const CARD_DEFS = {
  // ===== Monstruos sin efecto =====
  golem_arcilla: {
    name: 'Gólem de Arcilla', type: 'monster', atk: 1200, def: 2000, level: 4,
    attribute: 'EARTH', race: 'ROCK', effectKey: null,
    image: '🗿',
    description: 'Un gólem hecho de arcilla endurecida. Lento pero resistente.',
  },
  lobo_sombra: {
    name: 'Lobo de Sombra', type: 'monster', atk: 1800, def: 1200, level: 4,
    attribute: 'DARK', race: 'BEAST', effectKey: null,
    image: '/img/lobo_sombra.png',
    description: 'Un lobo que acecha desde las sombras. Rápido y letal.',
  },
  guardian_roca: {
    name: 'Guardián de Roca', type: 'monster', atk: 1500, def: 1800, level: 4,
    attribute: 'EARTH', race: 'ROCK', effectKey: null,
    image: '🪨',
    description: 'Un guardián inmóvil que protege su territorio.',
  },
  hada_bosque: {
    name: 'Hada del Bosque', type: 'monster', atk: 1000, def: 1400, level: 3,
    attribute: 'LIGHT', race: 'FAIRY', effectKey: null,
    image: '🧚',
    description: 'Un hada que cuida el bosque y a sus criaturas.',
  },
  espectro_menor: {
    name: 'Espectro Menor', type: 'monster', atk: 800, def: 600, level: 2,
    attribute: 'DARK', race: 'ZOMBIE', effectKey: null,
    image: '👻',
    description: 'Un espíritu débil que vaga sin descanso.',
  },
  dragon_ceniza: {
    name: 'Dragón de Ceniza', type: 'monster', atk: 1600, def: 1000, level: 3,
    attribute: 'FIRE', race: 'DRAGON', effectKey: null,
    image: '🐉',
    description: 'Un dragón que renace de sus propias cenizas.',
  },
  titan_hierro: {
    name: 'Titán de Hierro', type: 'monster', atk: 2400, def: 2000, level: 6,
    attribute: 'EARTH', race: 'MACHINE', effectKey: null,
    image: '⚙️',
    description: 'Un coloso de metal forjado para la guerra. Requiere 1 tributo.',
  },
  serpiente_mar: {
    name: 'Serpiente Marina', type: 'monster', atk: 2200, def: 1600, level: 5,
    attribute: 'WATER', race: 'SEA_SERPENT', effectKey: null,
    image: '🐍',
    description: 'Una serpiente gigante que emerge de las profundidades. Requiere 1 tributo.',
  },
  alfa_guerrero_magnetico: {
    name: 'Alfa, el Guerrero Magnético', type: 'monster', atk: 1800, def: 1500, level: 4,
    attribute: 'EARTH', race: 'WARRIOR', effectKey: null,
    image: '/img/Alfa_el_Guerrero_Magnetico.png',
    description: 'Un guerrero magnético que atrae la energía del campo.',
  },

  // ===== Monstruos con efecto =====
  mago_aprendiz: {
    name: 'Mago Aprendiz', type: 'monster', atk: 1000, def: 800, level: 3,
    attribute: 'LIGHT', race: 'SPELLCASTER', effectKey: 'on_summon_draw_1',
    image: '🧙',
    description: 'Al ser invocado, roba 1 carta.',
  },
  berserker_sangre: {
    name: 'Berserker de Sangre', type: 'monster', atk: 1700, def: 1000, level: 4,
    attribute: 'FIRE', race: 'WARRIOR', effectKey: 'on_summon_self_atk_up_500',
    image: '⚔️',
    description: 'Al ser invocado, gana 500 ATK.',
  },
  espiritu_vengativo: {
    name: 'Espíritu Vengativo', type: 'monster', atk: 1200, def: 1200, level: 4,
    attribute: 'DARK', race: 'ZOMBIE', effectKey: 'on_destroy_burn_500',
    image: '💀',
    description: 'Al ser destruido, inflige 500 LP de daño al rival.',
  },

  // ===== Magias =====
  filo_afilado: {
    name: 'Filo Afilado', type: 'spell', effectKey: 'spell_atk_up_500',
    image: '🗡️',
    description: 'Equipa a un monstruo tuyo y le da +500 ATK.',
  },
  bola_fuego: {
    name: 'Bola de Fuego', type: 'spell', effectKey: 'spell_destroy_monster',
    image: '🔥',
    description: 'Destruye un monstruo del rival.',
  },
  sabiduria: {
    name: 'Sabiduría Antigua', type: 'spell', effectKey: 'spell_draw_1',
    image: '📜',
    description: 'Roba 1 carta.',
  },
  chispa_arcana: {
    name: 'Chispa Arcana', type: 'spell', effectKey: 'spell_burn_200',
    image: '✨',
    description: 'Inflige 200 puntos de daño al adversario.',
  },

  // ===== Trampas =====
  escudo_espejo: {
    name: 'Escudo Espejo', type: 'trap', effectKey: 'trap_negate_attack',
    image: '🛡️',
    description: 'Niega un ataque del rival.',
  },
  foso_trampa: {
    name: 'Foso Trampa', type: 'trap', effectKey: 'trap_destroy_attacker',
    image: '🕳️',
    description: 'Destruye al monstruo atacante.',
  },
  bendicion: {
    name: 'Bendición', type: 'trap', effectKey: 'trap_gain_1000_lp',
    image: '💚',
    description: 'Ganas 1000 LP.',
  },
};

function buildStarterDeck() {
  const deck = [];
  const add = (id, qty) => { for (let i = 0; i < qty; i++) deck.push(id); };
  add('golem_arcilla', 2);
  add('lobo_sombra', 2);
  add('alfa_guerrero_magnetico', 3);   // ← tu carta con imagen
  add('guardian_roca', 2);
  add('hada_bosque', 2);
  add('espectro_menor', 1);
  add('dragon_ceniza', 2);
  add('titan_hierro', 1);
  add('serpiente_mar', 1);
  add('mago_aprendiz', 2);
  add('berserker_sangre', 2);
  add('espiritu_vengativo', 2);
  add('filo_afilado', 2);
  add('bola_fuego', 2);
  add('sabiduria', 1);
  add('chispa_arcana', 2);
  add('escudo_espejo', 1);
  add('foso_trampa', 1);
  add('bendicion', 1);
  return deck; // total: 32
}

module.exports = { CARD_DEFS, CARD_TYPES, buildStarterDeck };