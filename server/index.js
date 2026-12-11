// server/index.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { GameState } = require('./game/GameState');
const { CARD_DEFS, CARD_TYPES } = require('./game/cards');
const { canNormalSummon, canSetSpell, canActivateSpell, canAttack, canChangePosition } = require('./game/rules');
const { EFFECTS, getMonsterId } = require('./game/effects');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, '../client')));

const waitingPlayers = [];
const games = new Map();
const PLAYERS_PER_GAME = 3;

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
function getMonsterDef(monster) {
  const card = getMonsterCard(monster);
  if (!card) return 0;
  return card.def;
}
function getMonsterIdUtil(monster) {
  if (!monster) return null;
  return typeof monster === 'string' ? monster : monster.id;
}

// ===== Destruir monstruo =====
function destroyMonster(game, ownerId, zoneIndex) {
  const owner = game.players[ownerId];
  if (!owner) return;
  const monster = owner.monsters[zoneIndex];
  if (!monster) return;

  const cardId = getMonsterIdUtil(monster);
  const card = CARD_DEFS[cardId];
  owner.graveyard.push(cardId);
  owner.monsters[zoneIndex] = null;

  if (card && card.effectKey && card.effectKey.startsWith('on_destroy_')) {
    const fn = EFFECTS[card.effectKey];
    if (fn) {
      const oppId = game.opponentsOf(ownerId)[0];
      fn({ game, player: owner, opponent: game.players[oppId] });
    }
  }
}

// ===== Resolver ataque pendiente =====
function resolveAttack(game, roomId) {
  const atk = game.pendingAttack;
  if (!atk) return;

  if (atk.negated) {
    game.pendingAttack = null;
    checkGameEnd(game);
    broadcastState(game, roomId);
    return;
  }

  const me = game.players[atk.attackerId];
  const target = game.players[atk.targetPlayerId];
  
  const attackerMonster = me.monsters[atk.zoneIndex];
  // Si por alguna razón el atacante ya no está o está en defensa, cancelar
  if (!attackerMonster || attackerMonster.position === 'defense') {
    game.pendingAttack = null;
    return; 
  }

  const atkValue = getMonsterAtk(attackerMonster);

  if (atk.direct) {
    target.lp -= atkValue;
  } else {
    let targetMonster = target.monsters[atk.targetZoneIndex];
    
    // Si el monstruo defensor está boca abajo, se revela (cambia a defensa boca arriba)
    if (targetMonster.faceDown) {
      targetMonster.faceDown = false;
      targetMonster.position = 'defense';
    }

    const defValue = (targetMonster.position === 'defense') 
                     ? getMonsterDef(targetMonster) 
                     : getMonsterAtk(targetMonster);

    if (atkValue > defValue) {
      // El atacante gana (destruye al defensor)
      destroyMonster(game, atk.targetPlayerId, atk.targetZoneIndex);
      // Si el defensor estaba en ataque, hay daño de batalla
      if (targetMonster.position === 'attack') {
        target.lp -= (atkValue - defValue);
      }
    } else if (atkValue < defValue) {
      // El defensor gana (destruye al atacante)
      destroyMonster(game, atk.attackerId, atk.zoneIndex);
      // Si el defensor estaba en ataque, el atacante recibe daño
      if (targetMonster.position === 'attack') {
        me.lp -= (defValue - atkValue);
      }
    } else {
      // Empate (ambos mueren)
      destroyMonster(game, atk.attackerId, atk.zoneIndex);
      destroyMonster(game, atk.targetPlayerId, atk.targetZoneIndex);
    }
  }

  if (me.lp < 0) me.lp = 0;
  if (target.lp < 0) target.lp = 0;

  game.pendingAttack = null;
  checkGameEnd(game);
  broadcastState(game, roomId);
}

// ===== Comprobar fin de juego =====
function checkGameEnd(game) {
  if (game.winner) return;

  const finish = () => {
    const ranking = [...game.playerOrder].sort((a, b) => game.players[b].lp - game.players[a].lp);
    game.winner = ranking[0];
    game.ranking = ranking.map(id => ({ id, name: game.players[id].name, lp: game.players[id].lp }));
  };

  const alive = game.playerOrder.filter(id => game.players[id].lp > 0);
  if (alive.length <= 1) { finish(); return; }
  if (game.turnCount > game.maxTurns) { finish(); }
}

// ===== Broadcast del estado =====
function broadcastState(game, roomId) {
  if (!game || !roomId) return;
  const roomSockets = io.sockets.adapter.rooms.get(roomId);
  if (!roomSockets) return;

  game.playerOrder.forEach(pid => {
    const target = [...roomSockets].map(id => io.sockets.sockets.get(id)).find(s => s && s.id === pid);
    if (target) target.emit('state_update', game.viewFor(pid));
  });
}

// ===== Conexión Socket.IO =====
io.on('connection', (socket) => {
  console.log('Conectado:', socket.id);

  socket.on('join_queue', ({ name }) => {
    socket.playerName = name || 'Duelista';
    waitingPlayers.push(socket);
    socket.emit('queue_joined');
    tryMatch();
  });

  function tryMatch() {
    if (waitingPlayers.length >= PLAYERS_PER_GAME) {
      const players = waitingPlayers.splice(0, PLAYERS_PER_GAME);
      const roomId = `duel_${players.map(p => p.id).join('_')}`;
      players.forEach(p => p.join(roomId));

      const game = new GameState(players.map(p => ({ id: p.id, name: p.playerName })));
      games.set(roomId, game);

      players.forEach(p => {
        p.roomId = roomId;
        p.emit('match_found', { roomId, you: game.viewFor(p.id) });
      });
      broadcastState(game, roomId);
    } else {
      waitingPlayers.forEach(p => p.emit('waiting', { count: waitingPlayers.length, needed: PLAYERS_PER_GAME }));
    }
  }

  socket.on('start_turn', () => {
    const game = games.get(socket.roomId);
    if (!game || game.turnPlayer !== socket.id) return;

    const p = game.players[socket.id];
    const drawn = p.draw();
    if (drawn === null) {
      p.lp = 0;
      checkGameEnd(game);
      if (!game.winner) game.nextTurn();
      broadcastState(game, socket.roomId);
      return;
    }
    p.normalSummoned = false;
    game.phase = 'main1';
    broadcastState(game, socket.roomId);
  });

  // ===== Invocación (Ataque o Defensa) =====
  socket.on('normal_summon', ({ handIndex, zoneIndex, tributeZones = [], position = 'attack' }) => {
    const game = games.get(socket.roomId);
    if (!game) return;

    const check = canNormalSummon(game, socket.id, handIndex, tributeZones);
    if (!check.ok) return socket.emit('error_msg', check.msg);

    const p = game.players[socket.id];
    for (const z of tributeZones) destroyMonster(game, socket.id, z);

    const cardId = p.hand.splice(handIndex, 1)[0];
    
    // Guardamos el monstruo como objeto con posición
    p.monsters[zoneIndex] = { 
      id: cardId, 
      position: position, 
      faceDown: (position === 'defense'), // Si es defensa, va boca abajo
      summonedThisTurn: true 
    };
    p.normalSummoned = true;

    const card = CARD_DEFS[cardId];
    if (card.effectKey && card.effectKey.startsWith('on_summon_')) {
      const fn = EFFECTS[card.effectKey];
      if (fn) fn({ game, player: p, cardId, zoneIndex });
    }
    broadcastState(game, socket.roomId);
  });

  // ===== Cambiar Posición (Ataque <-> Defensa) =====
  socket.on('change_position', ({ zoneIndex }) => {
    const game = games.get(socket.roomId);
    if (!game) return;
    const check = canChangePosition(game, socket.id, zoneIndex);
    if (!check.ok) return socket.emit('error_msg', check.msg);

    const p = game.players[socket.id];
    const monster = p.monsters[zoneIndex];
    
    // Alternar posición
    monster.position = monster.position === 'attack' ? 'defense' : 'attack';
    // Si pasa a ataque, se revela
    if (monster.position === 'attack') monster.faceDown = false;
    // Si pasa a defensa, se oculta (opcional, clásico en Yu-Gi-Oh)
    else monster.faceDown = true; 
    
    monster.changedPositionThisTurn = true;
    broadcastState(game, socket.roomId);
  });

  socket.on('set_spell', ({ handIndex, zoneIndex }) => {
    const game = games.get(socket.roomId);
    if (!game) return;
    const check = canSetSpell(game, socket.id, handIndex, zoneIndex);
    if (!check.ok) return socket.emit('error_msg', check.msg);
    const p = game.players[socket.id];
    const cardId = p.hand.splice(handIndex, 1)[0];
    p.spells[zoneIndex] = cardId;
    const card = CARD_DEFS[cardId];
    if (card.type === CARD_TYPES.TRAP) p.trapSetThisTurn.push(zoneIndex);
    broadcastState(game, socket.roomId);
  });

  socket.on('activate_spell_from_hand', ({ handIndex, targetZoneIndex, targetPlayerId }) => {
    const game = games.get(socket.roomId);
    if (!game) return;
    if (game.turnPlayer !== socket.id) return socket.emit('error_msg', 'No es tu turno');
    if (!['main1', 'main2'].includes(game.phase)) return socket.emit('error_msg', 'Solo en Main 1 o Main 2');

    const p = game.players[socket.id];
    const cardId = p.hand[handIndex];
    if (!cardId) return socket.emit('error_msg', 'Carta inválida');
    const card = CARD_DEFS[cardId];
    if (card.type !== CARD_TYPES.SPELL) return socket.emit('error_msg', 'No es magia');

    const fn = EFFECTS[card.effectKey];
    if (!fn) return socket.emit('error_msg', 'Efecto no implementado');

    const result = fn({
      game, player: p,
      opponent: targetPlayerId ? game.players[targetPlayerId] : null,
      targetZoneIndex,
    });
    if (!result.ok) return socket.emit('error_msg', result.msg);
    p.hand.splice(handIndex, 1);
    p.graveyard.push(cardId);
    checkGameEnd(game);
    broadcastState(game, socket.roomId);
  });

  socket.on('activate_spell', ({ zoneIndex }) => {
    const game = games.get(socket.roomId);
    if (!game) return;
    const check = canActivateSpell(game, socket.id, zoneIndex);
    if (!check.ok) return socket.emit('error_msg', check.msg);

    const p = game.players[socket.id];
    const cardId = p.spells[zoneIndex];
    const card = CARD_DEFS[cardId];
    p.spells[zoneIndex] = null;

    const fn = EFFECTS[card.effectKey];
    if (fn) {
      const oppId = game.opponentsOf(socket.id)[0];
      fn({ game, player: p, opponent: game.players[oppId] });
    }
    p.graveyard.push(cardId);
    checkGameEnd(game);
    broadcastState(game, socket.roomId);
  });

  socket.on('change_phase', ({ phase }) => {
    const game = games.get(socket.roomId);
    if (!game || game.turnPlayer !== socket.id) return;
    game.phase = phase;
    broadcastState(game, socket.roomId);
  });

  socket.on('attack', ({ targetPlayerId, zoneIndex, targetZoneIndex, direct }) => {
    const game = games.get(socket.roomId);
    if (!game) return;
    const check = canAttack(game, socket.id, targetPlayerId, zoneIndex, targetZoneIndex, direct);
    if (!check.ok) return socket.emit('error_msg', check.msg);

    game.pendingAttack = {
      attackerId: socket.id, targetPlayerId, zoneIndex, targetZoneIndex, direct,
      defenderId: targetPlayerId, negated: false,
    };

    const defender = game.players[targetPlayerId];
    const activableTraps = defender.spells
      .map((cardId, idx) => ({ cardId, idx }))
      .filter(({ cardId, idx }) => {
        if (!cardId) return false;
        const c = CARD_DEFS[cardId];
        return c.type === CARD_TYPES.TRAP && !defender.trapSetThisTurn.includes(idx);
      });

    const roomSockets = io.sockets.adapter.rooms.get(socket.roomId);
    const defenderSocket = [...roomSockets].map(id => io.sockets.sockets.get(id)).find(s => s && s.id === targetPlayerId);

    if (defenderSocket) {
      defenderSocket.emit('attack_declared', {
        attackerId: socket.id, attackerName: game.players[socket.id].name, activableTraps,
      });
    }
    socket.emit('attack_waiting', { message: 'Esperando respuesta del rival...' });
  });

  socket.on('respond_trap', ({ zoneIndex }) => {
    const game = games.get(socket.roomId);
    if (!game || !game.pendingAttack) return;
    if (game.pendingAttack.defenderId !== socket.id) return;

    const defender = game.players[socket.id];
    const cardId = defender.spells[zoneIndex];
    if (!cardId) return socket.emit('error_msg', 'Zona vacía');
    const card = CARD_DEFS[cardId];
    if (card.type !== CARD_TYPES.TRAP) return socket.emit('error_msg', 'No es trampa');
    if (defender.trapSetThisTurn.includes(zoneIndex)) return socket.emit('error_msg', 'No puedes activar esta trampa este turno');

    const fn = EFFECTS[card.effectKey];
    if (fn) fn({ game, player: defender, attacker: game.players[game.pendingAttack.attackerId] });
    defender.spells[zoneIndex] = null;
    defender.graveyard.push(cardId);

    if (game.pendingAttack && game.pendingAttack.negated) {
      game.pendingAttack = null;
      checkGameEnd(game);
      broadcastState(game, socket.roomId);
    } else {
      resolveAttack(game, socket.roomId);
    }
  });

  socket.on('pass_response', () => {
    const game = games.get(socket.roomId);
    if (!game || !game.pendingAttack) return;
    if (game.pendingAttack.defenderId !== socket.id) return;
    resolveAttack(game, socket.roomId);
  });

  socket.on('end_turn', () => {
    const game = games.get(socket.roomId);
    if (!game || game.turnPlayer !== socket.id) return;
    game.nextTurn();
    checkGameEnd(game);
    broadcastState(game, socket.roomId);
  });

  socket.on('disconnect', () => {
    console.log('Desconectado:', socket.id);
    const idx = waitingPlayers.indexOf(socket);
    if (idx >= 0) waitingPlayers.splice(idx, 1);
    if (socket.roomId) {
      const game = games.get(socket.roomId);
      if (game) {
        const p = game.players[socket.id];
        if (p) p.lp = 0;
        checkGameEnd(game);
        broadcastState(game, socket.roomId);
        games.delete(socket.roomId);
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Duelo de Reinos en el puerto ${PORT}`));