// server/game/rules.js
const { CARD_DEFS, CARD_TYPES } = require('./cards');

// ===== Utilidad =====
function getMonsterId(monster) {
  if (!monster) return null;
  return typeof monster === 'string' ? monster : monster.id;
}

// ===== Invocación Normal (con tributos) =====
function canNormalSummon(game, playerId, handIndex, tributeZones = []) {
  const p = game.players[playerId];
  if (!p) return { ok: false, msg: 'Jugador inválido' };
  if (game.turnPlayer !== playerId) return { ok: false, msg: 'No es tu turno' };
  if (game.phase !== 'main1' && game.phase !== 'main2')
    return { ok: false, msg: 'Solo puedes invocar en Main 1 o Main 2' };
  if (p.normalSummoned) return { ok: false, msg: 'Ya invocaste este turno' };

  const cardId = p.hand[handIndex];
  if (!cardId) return { ok: false, msg: 'Carta inválida' };
  const card = CARD_DEFS[cardId];
  if (!card) return { ok: false, msg: 'Carta desconocida' };
  if (card.type !== CARD_TYPES.MONSTER)
    return { ok: false, msg: 'No es un monstruo' };

  // Nivel 5-6: 1 tributo. Nivel 7+: 2 tributos.
  const required = card.level >= 7 ? 2 : card.level >= 5 ? 1 : 0;
  if (tributeZones.length !== required)
    return { ok: false, msg: `Necesitas ${required} tributo(s)` };

  for (const z of tributeZones) {
    if (!p.monsters[z]) return { ok: false, msg: 'Zona de tributo vacía' };
  }

  return { ok: true };
}

// ===== Colocar Magia o Trampa boca abajo =====
function canSetSpell(game, playerId, handIndex, zoneIndex) {
  const p = game.players[playerId];
  if (!p) return { ok: false, msg: 'Jugador inválido' };
  if (game.turnPlayer !== playerId) return { ok: false, msg: 'No es tu turno' };
  if (game.phase !== 'main1' && game.phase !== 'main2')
    return { ok: false, msg: 'Solo puedes colocar en Main 1 o Main 2' };

  const cardId = p.hand[handIndex];
  if (!cardId) return { ok: false, msg: 'Carta inválida' };
  const card = CARD_DEFS[cardId];
  if (!card) return { ok: false, msg: 'Carta desconocida' };
  if (card.type !== CARD_TYPES.SPELL && card.type !== CARD_TYPES.TRAP)
    return { ok: false, msg: 'No es magia ni trampa' };

  if (p.spells[zoneIndex]) return { ok: false, msg: 'Zona ocupada' };
  return { ok: true };
}

// ===== Activar una Magia/Trampa colocada =====
function canActivateSpell(game, playerId, zoneIndex) {
  const p = game.players[playerId];
  if (!p) return { ok: false, msg: 'Jugador inválido' };
  const cardId = p.spells[zoneIndex];
  if (!cardId) return { ok: false, msg: 'Zona vacía' };
  const card = CARD_DEFS[cardId];
  if (!card) return { ok: false, msg: 'Carta desconocida' };

  // Regla Power of Chaos: una trampa NO se puede activar el mismo turno que se coloca
  if (card.type === CARD_TYPES.TRAP && p.trapSetThisTurn.includes(zoneIndex))
    return { ok: false, msg: 'No puedes activar una trampa el mismo turno en que la colocaste' };

  return { ok: true };
}

// ===== Ataque (3 jugadores) =====
function canAttack(game, attackerId, targetPlayerId, zoneIndex, targetZoneIndex, direct) {
  const me = game.players[attackerId];
  const target = game.players[targetPlayerId];

  if (!me) return { ok: false, msg: 'Atacante inválido' };
  if (!target) return { ok: false, msg: 'Jugador objetivo inválido' };
  if (targetPlayerId === attackerId)
    return { ok: false, msg: 'No puedes atacarte a ti mismo' };
  if (target.lp <= 0)
    return { ok: false, msg: 'Ese jugador ya está eliminado' };
  if (game.turnPlayer !== attackerId)
    return { ok: false, msg: 'No es tu turno' };
  if (game.phase !== 'battle')
    return { ok: false, msg: 'No estás en fase de batalla' };

  const attacker = me.monsters[zoneIndex];
  if (!attacker) return { ok: false, msg: 'No hay monstruo atacante' };

  if (direct) {
    if (target.monsters.some(m => m !== null))
      return { ok: false, msg: 'El rival tiene monstruos en el campo' };
  } else {
    if (!target.monsters[targetZoneIndex])
      return { ok: false, msg: 'Zona objetivo vacía' };
  }

  return { ok: true };
}

module.exports = {
  canNormalSummon,
  canSetSpell,
  canActivateSpell,
  canAttack,
  getMonsterId,
};
function canChangePosition(game, playerId, zoneIndex) {
  const p = game.players[playerId];
  if (game.turnPlayer !== playerId) return { ok: false, msg: 'No es tu turno' };
  if (!['main1', 'main2'].includes(game.phase)) return { ok: false, msg: 'Solo en Main 1 o 2' };
  
  const monster = p.monsters[zoneIndex];
  if (!monster) return { ok: false, msg: 'No hay monstruo aquí' };

  // Si el monstruo se invocó este turno, no puede cambiar de posición
  if (monster.summonedThisTurn) return { ok: false, msg: 'Se invocó este turno, no puede cambiar' };
  if (monster.changedPositionThisTurn) return { ok: false, msg: 'Ya cambió de posición este turno' };

  return { ok: true };
}

module.exports = { canNormalSummon, canSetSpell, canActivateSpell, canAttack, getMonsterId, canChangePosition };