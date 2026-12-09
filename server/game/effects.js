// server/game/effects.js
const { CARD_DEFS, CARD_TYPES } = require('./cards');

// ===== Utilidades de monstruos =====
function getMonsterCard(monster) {
  if (!monster) return null;
  const id = typeof monster === 'string' ? monster : monster.id;
  return CARD_DEFS[id];
}
function getMonsterAtk(monster) {
  const card = getMonsterCard(monster);
  if (!card) return 0;
  const bonus = (typeof monster === 'object' && monster.atkBonus) ? monster.atkBonus : 0;
  return card.atk + bonus;
}
function getMonsterId(monster) {
  if (!monster) return null;
  return typeof monster === 'string' ? monster : monster.id;
}

// ===== Efectos de monstruos =====

// Al invocarse: robar 1 carta (Mago Aprendiz)
function on_summon_draw_1({ player }) {
  player.draw();
  return { ok: true, msg: 'Robaste 1 carta por el efecto del monstruo' };
}

// Al invocarse: +500 ATK a sí mismo (Berserker de Sangre)
function on_summon_self_atk_up_500({ player, zoneIndex }) {
  const m = player.monsters[zoneIndex];
  if (m) {
    player.monsters[zoneIndex] = { id: getMonsterId(m), atkBonus: 500 };
  }
  return { ok: true, msg: 'Ganó 500 ATK por su efecto' };
}

// Al ser destruido: el rival pierde 500 LP (Espíritu Vengativo)
function on_destroy_burn_500({ opponent }) {
  if (!opponent) return { ok: false, msg: 'Sin rival' };
  opponent.lp -= 500;
  return { ok: true, msg: 'El rival perdió 500 LP' };
}

// ===== Efectos de magias =====

// +500 ATK a un monstruo tuyo (Filo Afilado)
function spell_atk_up_500({ player, targetZoneIndex }) {
  if (targetZoneIndex == null) return { ok: false, msg: 'Debes elegir un monstruo objetivo' };
  const m = player.monsters[targetZoneIndex];
  if (!m) return { ok: false, msg: 'Zona vacía' };
  const currentBonus = (typeof m === 'object' && m.atkBonus) ? m.atkBonus : 0;
  player.monsters[targetZoneIndex] = { id: getMonsterId(m), atkBonus: currentBonus + 500 };
  return { ok: true, msg: 'ATK aumentado en 500' };
}

// Destruye un monstruo del rival (Bola de Fuego)
function spell_destroy_monster({ opponent, targetZoneIndex }) {
  if (targetZoneIndex == null) return { ok: false, msg: 'Debes elegir un monstruo objetivo' };
  if (!opponent) return { ok: false, msg: 'Objetivo inválido' };
  if (!opponent.monsters[targetZoneIndex]) return { ok: false, msg: 'Zona vacía' };
  opponent.graveyard.push(getMonsterId(opponent.monsters[targetZoneIndex]));
  opponent.monsters[targetZoneIndex] = null;
  return { ok: true, msg: 'Monstruo destruido' };
}

// Robar 1 carta (Sabiduría Antigua)
function spell_draw_1({ player }) {
  player.draw();
  return { ok: true, msg: 'Robaste 1 carta' };
}

// 200 de daño al adversario (Chispa Arcana)
function spell_burn_200({ opponent }) {
  if (!opponent) return { ok: false, msg: 'Objetivo inválido' };
  opponent.lp -= 200;
  return { ok: true, msg: 'Infligiste 200 de daño' };
}

// ===== Efectos de trampas =====

// Niega un ataque (Escudo Espejo)
function trap_negate_attack({ game }) {
  if (game.pendingAttack) game.pendingAttack.negated = true;
  return { ok: true, msg: 'Ataque negado' };
}

// Destruye al atacante (Foso Trampa)
function trap_destroy_attacker({ game }) {
  if (!game.pendingAttack) return { ok: false, msg: 'No hay ataque pendiente' };
  const attacker = game.players[game.pendingAttack.attackerId];
  const z = game.pendingAttack.zoneIndex;
  const m = attacker.monsters[z];
  if (m) {
    attacker.graveyard.push(getMonsterId(m));
    attacker.monsters[z] = null;
  }
  game.pendingAttack.negated = true;
  return { ok: true, msg: 'Atacante destruido' };
}

// Ganar 1000 LP (Bendición)
function trap_gain_1000_lp({ player }) {
  player.lp += 1000;
  return { ok: true, msg: 'Ganaste 1000 LP' };
}

// ===== Registro de efectos =====
// La clave debe coincidir EXACTAMENTE con el effectKey de cards.js
const EFFECTS = {
  on_summon_draw_1,
  on_summon_self_atk_up_500,
  on_destroy_burn_500,
  spell_atk_up_500,
  spell_destroy_monster,
  spell_draw_1,
  spell_burn_200,
  trap_negate_attack,
  trap_destroy_attacker,
  trap_gain_1000_lp,
};

module.exports = { EFFECTS, getMonsterCard, getMonsterAtk, getMonsterId };