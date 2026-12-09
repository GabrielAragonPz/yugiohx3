const socket = io();
let myState = null;
let selectedHandIndex = null;
let selectedTributeZones = [];
let pendingAttack = null;
let pendingSpellTarget = null;

const CARD_BACK = '/img/card_back.png';
const $ = (id) => document.getElementById(id);

// ===== LOBBY =====
$('joinBtn').onclick = () => {
  const name = $('nameInput').value.trim() || 'Duelista';
  socket.emit('join_queue', { name });
  $('status').textContent = 'Buscando rivales...';
};

socket.on('waiting', ({ count, needed }) => {
  $('status').textContent = `Esperando jugadores... (${count}/${needed})`;
});

socket.on('match_found', ({ you }) => {
  $('lobby').classList.add('hidden');
  $('mainLayout').classList.remove('hidden'); // Mostramos el layout lado a lado
  myState = you;
  render();
  if (myState.turnPlayer === myState.you.id) socket.emit('start_turn');
});

socket.on('state_update', (state) => {
  myState = state;
  render();
  if (myState.turnPlayer === myState.you.id && myState.phase === 'draw') {
    socket.emit('start_turn');
  }
});

socket.on('error_msg', (msg) => {
  $('errorMsg').textContent = msg;
});

// ===== RENDER PRINCIPAL =====
function render() {
  if (!myState) return;
  const me = myState.you;
  const isMyTurn = myState.turnPlayer === me.id;

  $('yourName').textContent = me.name;
  $('yourLp').textContent = me.lp;
  $('yourDeck').textContent = me.deckCount;

  $('turnInfo').textContent = isMyTurn ? '⭐ TU TURNO' : '⏳ Turno del rival';
  $('phaseInfo').textContent = 'Fase: ' + (isMyTurn ? myState.phase : '—') +
    ` | Turno ${myState.turnCount}/${myState.maxTurns}`;

  // ===== Rivales =====
  const container = $('opponentsContainer');
  container.innerHTML = '';
  myState.opponents.forEach(opp => {
    const panel = document.createElement('div');
    panel.className = 'panel opponent-panel' + (opp.eliminated ? ' eliminated' : '');
    panel.innerHTML = `
      <div class="panel-header">
        <span>${opp.name} ${opp.eliminated ? '💀' : ''}</span>
        <span>LP: <strong>${opp.lp}</strong></span>
        <span>Mano: <strong>${opp.handCount}</strong></span>
        <span>Mazo: <strong>${opp.deckCount}</strong></span>
      </div>
      <div id="oppSpells_${opp.id}" class="zone-row small"></div>
      <div id="oppMonsters_${opp.id}" class="zone-row"></div>
    `;
    container.appendChild(panel);
    renderZoneRow(`oppMonsters_${opp.id}`, opp.monsters, 'monster',
      (i) => onOppMonsterClick(opp.id, i));
    renderZoneRow(`oppSpells_${opp.id}`, opp.spells, 'spell', null, true, true);
  });

  // ===== Mis zonas =====
  renderZoneRow('yourMonsters', me.monsters, 'monster', (i) => onMyMonsterClick(i));
  renderZoneRow('yourSpells', me.spells, 'spell', (i) => onMySpellClick(i), true);

  // ===== Mano =====
  const hand = $('hand');
  hand.innerHTML = '';
  me.hand.forEach((cardId, i) => {
    const def = myState.cardDefs[cardId];
    const c = document.createElement('div');
    c.className = 'card' + (selectedHandIndex === i ? ' selected' : '');
    c.dataset.type = def.type;

    const isImagePath = typeof def.image === 'string' && def.image.startsWith('/');
    const imgHtml = isImagePath
      ? `<img src="${def.image}" alt="${def.name}" class="card-img" />`
      : `<div class="card-emoji">${def.image || '❓'}</div>`;

    const stats = def.type === 'monster'
      ? `<div class="stats">ATK ${def.atk} / DEF ${def.def}<br>Nv ${def.level}</div>`
      : `<div class="stats">${def.type.toUpperCase()}</div>`;

    c.innerHTML = `
      <div class="card-frame">${imgHtml}</div>
      <div class="card-info">
        <div class="card-name">${def.name}</div>
        ${stats}
      </div>
    `;
    c.onclick = () => {
      selectHandCard(i);
      showCardViewer(cardId);
    };
    hand.appendChild(c);
  });

  // ===== Overlay de victoria =====
  if (myState.winner) {
    $('overlay').classList.remove('hidden');
    const won = myState.winner === me.id;
    $('overlayText').textContent = won ? '🏆 ¡GANASTE!' : '💀 DERROTA';
    const list = $('rankingList');
    list.innerHTML = '';
    if (myState.ranking) {
      myState.ranking.forEach((r, idx) => {
        const p = document.createElement('div');
        p.textContent = `${idx + 1}º ${r.name} — ${r.lp} LP` + (r.id === me.id ? ' (tú)' : '');
        list.appendChild(p);
      });
    }
  }
}

// ===== RENDER DE ZONAS =====
function renderZoneRow(elId, zones, kind, onClick, isSpellZone = false, faceDown = false) {
  const el = $(elId);
  if (!el) return;
  el.innerHTML = '';

  zones.forEach((cardId, i) => {
    const d = document.createElement('div');
    let classes = 'zone' + (isSpellZone ? ' small' : '');
    let inner = '—';

    if (cardId) {
      if (faceDown) {
        inner = `<img src="${CARD_BACK}" class="zone-img" alt="?" />`;
        classes += ' filled back';
      } else {
        const id = typeof cardId === 'string' ? cardId : cardId.id;
        const def = myState.cardDefs[id];
        const isImg = typeof def.image === 'string' && def.image.startsWith('/');
        const visual = isImg
          ? `<img src="${def.image}" class="zone-img" alt="${def.name}" />`
          : `<span>${def.image || '❓'}</span>`;
        inner = `${visual}<small>${def.name}</small>`;
        if (isSpellZone) {
          classes += ' filled ' + (def.type === 'trap' ? 'trap' : 'spell');
        } else {
          classes += ' filled monster';
        }
      }
    }

    d.className = classes;
    d.innerHTML = inner;
    if (onClick) {
      d.onclick = () => {
        onClick(i); // Hace la acción normal (invocar, atacar, etc)
        
        // Si la zona tiene una carta (y no está boca abajo), mostrarla en el visor
        if (cardId && !faceDown) {
          const id = typeof cardId === 'string' ? cardId : cardId.id;
          showCardViewer(id); // <-- ¡Magia! Se actualiza el visor fijo de la derecha
        }
      };
    }
    el.appendChild(d);
  });
}

// ===== SELECCIÓN DE CARTA =====
function selectHandCard(i) {
  selectedHandIndex = i;
  selectedTributeZones = [];
  pendingAttack = null;
  pendingSpellTarget = null;
  const def = myState.cardDefs[myState.you.hand[i]];
  if (def.type === 'spell') {
    $('errorMsg').textContent = `Magia: ${def.name}. Colócala boca abajo o actívala.`;
  } else if (def.type === 'trap') {
    $('errorMsg').textContent = `Trampa: ${def.name}. Elige zona pequeña para colocarla.`;
  } else {
    $('errorMsg').textContent = `Monstruo: ${def.name}. Elige zona para invocar.`;
  }
  render();
}

// ===== CLIC EN MI MONSTRUO =====
function onMyMonsterClick(zoneIndex) {
  if (pendingSpellTarget?.needsOwnTarget) {
    socket.emit('activate_spell_from_hand', {
      handIndex: pendingSpellTarget.handIndex,
      targetZoneIndex: zoneIndex,
    });
    pendingSpellTarget = null;
    selectedHandIndex = null;
    $('errorMsg').textContent = '';
    return;
  }

  if (selectedHandIndex !== null) {
    const cardId = myState.you.hand[selectedHandIndex];
    const card = myState.cardDefs[cardId];
    if (card.type !== 'monster') {
      $('errorMsg').textContent = 'Esa carta no es un monstruo.';
      return;
    }
    const required = card.level >= 7 ? 2 : card.level >= 5 ? 1 : 0;
    if (required > 0 && selectedTributeZones.length < required) {
      if (selectedTributeZones.includes(zoneIndex)) return;
      selectedTributeZones.push(zoneIndex);
      if (selectedTributeZones.length === required) {
        $('errorMsg').textContent = 'Tributos listos. Elige zona vacía para invocar.';
      } else {
        $('errorMsg').textContent = `Selecciona ${required - selectedTributeZones.length} tributo(s) más.`;
      }
      return;
    }
    socket.emit('normal_summon', {
      handIndex: selectedHandIndex,
      zoneIndex,
      tributeZones: selectedTributeZones,
    });
    selectedHandIndex = null;
    selectedTributeZones = [];
    $('errorMsg').textContent = '';
  } else if (myState.phase === 'battle' && myState.turnPlayer === myState.you.id) {
    pendingAttack = { zoneIndex, directPending: false };
    $('errorMsg').textContent = 'Selecciona un monstruo rival, o clic de nuevo aquí para atacar directo.';
  }
}

// ===== CLIC EN MONSTRUO RIVAL =====
function onOppMonsterClick(targetPlayerId, zoneIndex) {
  if (pendingSpellTarget?.needsTarget) {
    socket.emit('activate_spell_from_hand', {
      handIndex: pendingSpellTarget.handIndex,
      targetZoneIndex: zoneIndex,
      targetPlayerId,
    });
    pendingSpellTarget = null;
    selectedHandIndex = null;
    $('errorMsg').textContent = '';
    return;
  }

  if (pendingAttack) {
    socket.emit('attack', {
      targetPlayerId,
      zoneIndex: pendingAttack.zoneIndex,
      targetZoneIndex: zoneIndex,
      direct: false,
    });
    pendingAttack = null;
    $('errorMsg').textContent = '';
  }
}

// ===== CLIC EN MI ZONA DE MAGIA/TRAMPA =====
function onMySpellClick(zoneIndex) {
  const cardId = myState.you.spells[zoneIndex];
  if (!cardId) {
    if (selectedHandIndex !== null) {
      const def = myState.cardDefs[myState.you.hand[selectedHandIndex]];
      if (def.type === 'spell' || def.type === 'trap') {
        socket.emit('set_spell', { handIndex: selectedHandIndex, zoneIndex });
        selectedHandIndex = null;
        $('errorMsg').textContent = '';
      } else {
        $('errorMsg').textContent = 'Esa carta no es magia ni trampa.';
      }
    }
  } else {
    socket.emit('activate_spell', { zoneIndex });
  }
}

// ===== ATAQUE DIRECTO (segundo clic en mi monstruo) =====
document.addEventListener('click', (e) => {
  if (!pendingAttack) return;
  if (e.target.closest('.you-panel .zone.filled')) {
    const zones = [...document.querySelectorAll('.you-panel .zone')];
    const idx = zones.indexOf(e.target.closest('.zone'));
    if (idx === pendingAttack.zoneIndex && pendingAttack.directPending) {
      const alive = myState.opponents.filter(o => !o.eliminated);
      if (alive.length === 1) {
        socket.emit('attack', {
          targetPlayerId: alive[0].id,
          zoneIndex: idx,
          targetZoneIndex: -1,
          direct: true,
        });
        pendingAttack = null;
      } else {
        $('errorMsg').textContent = 'Haz clic en un monstruo rival para atacar.';
      }
    } else {
      pendingAttack = { zoneIndex: idx, directPending: true };
      $('errorMsg').textContent = 'Clic de nuevo en el mismo monstruo para atacar directo.';
    }
  }
});

// ===== BOTONES DE FASE Y TURNO =====
document.querySelectorAll('[data-phase]').forEach(btn => {
  btn.onclick = () => {
    if (myState && myState.turnPlayer === myState.you.id) {
      socket.emit('change_phase', { phase: btn.dataset.phase });
    }
  };
});

$('endTurnBtn').onclick = () => {
  if (myState && myState.turnPlayer === myState.you.id) {
    socket.emit('end_turn');
  }
};

// ===== RESPUESTA A ATAQUE (TRAMPAS) =====
socket.on('attack_declared', ({ attackerName, activableTraps }) => {
  const modal = $('responseModal');
  modal.classList.remove('hidden');
  const list = $('responseList');
  list.innerHTML = '';

  if (activableTraps.length === 0) {
    list.innerHTML = '<p>No tienes trampas activables.</p>';
  } else {
    activableTraps.forEach(({ cardId, idx }) => {
      const def = myState.cardDefs[cardId];
      const btn = document.createElement('button');
      btn.textContent = `Activar ${def.name}`;
      btn.onclick = () => {
        socket.emit('respond_trap', { zoneIndex: idx });
        modal.classList.add('hidden');
      };
      list.appendChild(btn);
    });
  }
});

$('passResponseBtn').onclick = () => {
  socket.emit('pass_response');
  $('responseModal').classList.add('hidden');
};

socket.on('attack_waiting', ({ message }) => {
  $('errorMsg').textContent = message;
});

// ===== VISOR DE CARTA GIGANTE (SIEMPRE VISIBLE) =====
function showCardViewer(cardId) {
  const def = myState.cardDefs[cardId];
  if (!def) return;

  // Ya NO quitamos la clase hidden, porque el visor siempre está en pantalla
  
  const isImg = typeof def.image === 'string' && def.image.startsWith('/');
  const frame = $('viewerImg').parentElement;
  
  // Limpiamos el marco y ponemos la nueva imagen o emoji
  frame.innerHTML = '';

  if (isImg) {
    const img = document.createElement('img');
    img.src = def.image;
    img.alt = def.name;
    img.className = 'viewer-img';
    frame.appendChild(img);
  } else {
    const emoji = document.createElement('div');
    emoji.className = 'viewer-emoji';
    emoji.textContent = def.image || '❓';
    frame.appendChild(emoji);
  }

  // Actualizamos los textos de la derecha
  $('viewerName').textContent = def.name || 'Carta';
  $('viewerType').textContent = 'Tipo: ' + (def.type || '—');

  if (def.type === 'monster') {
    $('viewerStats').textContent = `ATK ${def.atk} / DEF ${def.def} — Nivel ${def.level}`;
  } else {
    $('viewerStats').textContent = def.type === 'spell' ? 'Magia' : 'Trampa';
  }

  $('viewerDesc').textContent = def.description || 'Sin descripción.';
}