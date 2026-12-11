// server/game/GameState.js
const { CARD_DEFS, buildStarterDeck } = require('./cards');

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

class Player {
  constructor(id, name) {
    this.id = id;
    this.name = name;
    this.lp = 8000;
    this.deck = shuffle(buildStarterDeck());
    this.hand = [];
    this.monsters = [null, null, null, null, null];
    this.spells = [null, null, null, null, null];
    this.graveyard = [];
    this.extraDeck = [];      // Zona extra
    this.field = [null];      // Zona campo
    this.normalSummoned = false;
    this.trapSetThisTurn = [];
  }

  draw() {
    if (this.deck.length === 0) return null;
    const card = this.deck.pop();
    this.hand.push(card);
    return card;
  }
}

class GameState {
  constructor(playerList) {
    this.players = {};
    playerList.forEach(({ id, name }) => {
      this.players[id] = new Player(id, name);
    });

    this.playerOrder = playerList.map(p => p.id);
    this.turnIndex = 0;
    this.turnPlayer = this.playerOrder[0];
    this.phase = 'draw';
    this.turnCount = 1;
    this.maxTurns = 60;
    this.winner = null;
    this.ranking = null;
    this.pendingAttack = null;

    for (let i = 0; i < 5; i++) {
      this.playerOrder.forEach(id => this.players[id].draw());
    }
  }

  opponentsOf(playerId) {
    return this.playerOrder.filter(id => id !== playerId);
  }

  nextTurn() {
    if (this.playerOrder.length === 0) return;
    let attempts = 0;
    do {
      this.turnIndex = (this.turnIndex + 1) % this.playerOrder.length;
      this.turnPlayer = this.playerOrder[this.turnIndex];
      attempts++;
    } while (this.players[this.turnPlayer].lp <= 0 && attempts < this.playerOrder.length);

    this.phase = 'draw';
    this.turnCount++;
    const p = this.players[this.turnPlayer];
    p.normalSummoned = false;
    p.trapSetThisTurn = [];

    // Limpiar banderas de los monstruos para el nuevo turno
    p.monsters.forEach(m => {
      if (m) {
        delete m.summonedThisTurn;
        delete m.changedPositionThisTurn;
      }
    });
  }

  viewFor(playerId) {
    const me = this.players[playerId];
    if (!me) return null;

    const opponents = this.opponentsOf(playerId).map(oppId => {
      const opp = this.players[oppId];
      return {
        id: opp.id, name: opp.name, lp: opp.lp, handCount: opp.hand.length,
        monsters: opp.monsters, spells: opp.spells, deckCount: opp.deck.length,
        graveyard: opp.graveyard, eliminated: opp.lp <= 0,
        extraDeckCount: opp.extraDeck.length,
        field: opp.field,
      };
    });

    return {
      you: {
        id: me.id, name: me.name, lp: me.lp, hand: me.hand,
        monsters: me.monsters, spells: me.spells, deckCount: me.deck.length,
        graveyard: me.graveyard,
        extraDeckCount: me.extraDeck.length,
        field: me.field,
      },
      opponents,
      turnPlayer: this.turnPlayer,
      phase: this.phase,
      turnCount: this.turnCount,
      maxTurns: this.maxTurns,
      winner: this.winner,
      ranking: this.ranking,
      playerOrder: this.playerOrder,
      cardDefs: CARD_DEFS,
    };
  }
}

module.exports = { GameState };