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
  socket.emit('join_queue', { name: $('nameInput').value.trim() || 'Duelista' });
  $('status').textContent = 'Buscando rivales...';
};

socket.on('waiting', ({ count, needed }) => {
  $('status').textContent = `Esperando jugadores... (${count}/${needed})`;
});

socket.on('match_found', ({ you }) => {
  $('lobby').classList.add('hidden');
  $('mainLayout').classList.remove('hidden');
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

  // Info tuya
  $('yourName').textContent = me.name;
  $('yourLp').textContent = me.lp;
  $('yourDeck').textContent = me.deckCount;
  $('yourGy').textContent = me.graveyard.length;
  $('yourExtra').textContent = me.extraDeckCount;
  $('yourField').textContent = me.field[0] ? 'Activo' : 'Campo';

  // Centro
  $('turnInfo').textContent = isMyTurn ? '⭐ TU TURNO' : '⏳ Rival';
  $('phaseInfo').textContent = isMyTurn ? myState.phase.toUpperCase() : '—';

  // Rivales (Asumiendo que hay exactamente 2)
  myState.opponents.forEach((opp, index) => {
    const i = index + 1; // 1 o 2
    const panel = $(`oppPanel_${i}`);
    if (panel) {
      panel.classList.toggle('eliminated', opp.eliminated);
      $(`oppName_${i}`).textContent = opp.name + (opp.eliminated ? ' 💀' : '');
      $(`oppLp_${i}`).textContent = opp.lp;
      $(`oppDeck_${i}`).textContent = opp.deckCount;
      $(`oppGy_${i}`).textContent = opp.graveyard.length;
      $(`oppExtra_${i}`).textContent = opp.extraDeckCount;
      $(`oppField_${i}`).textContent = opp.field[0] ? 'Activo' : 'Campo';

      renderZoneRow(`oppMonsters_${i}`, opp.monsters, 'monster', (z) => onOppMonsterClick(opp.id, z));
      renderZoneRow(`oppSpells_${i}`, opp.spells, 'spell', null, true, true);
    }
  });

  // Tus zonas
  renderZoneRow('yourMonsters', me.monsters, 'monster', (z) => onMyMonsterClick(z));
  renderZoneRow('yourSpells', me.spells, 'spell', (z) => onMySpellClick(z), true);

  // Mano
  const hand = $('hand');
  hand.innerHTML = '';
  me.hand.forEach((cardId, i) => {
    const def = myState.cardDefs[cardId];
    const c = document.createElement('div');
    c.className = 'card' + (selectedHandIndex === i ? ' selected' : '');
    c.dataset.type = def.type;

    const isImg = typeof def.image === 'string' && def.image.startsWith('/');
    const imgHtml = isImg
      ? `<img src="${def.image}" alt="${def.name}" class="card-img" />`
      : `<div class="card-emoji">${def.image || '❓'}</div>`;

    const stats = def.type === 'monster'
      ? `<div class="stats">ATK ${def.atk} / DEF ${def.def}</div>`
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

  // Overlay Victoria
  if (myState.winner) {
    $('overlay').classList.remove('hidden');
    const won = myState.winner === me.id;
    $('overlayText').textContent = won ? '🏆 ¡GANASTE!' : '💀 DERROTA';
    const list = $('rankingList'); list.innerHTML = '';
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

  zones.forEach((monster, i) => {
    const d = document.createElement('div');
    let classes = 'zone' + (isSpellZone ? ' small' : '');
    let inner = '—';

    if (monster) {
      // Si es un objeto (monstruo en campo), extraemos la info
      const id = typeof monster === 'string' ? monster : monster.id;
      const isFaceDown = typeof monster === 'object' ? monster.faceDown : faceDown;
      const position = typeof monster === 'object' ? monster.position : 'attack';
      
      const def = myState.cardDefs[id];

      if (isSpellZone && faceDown) {
        inner = `<img src="${CARD_BACK}" class="zone-img" alt="?" />`;
        classes += ' filled back';
      } else if (isFaceDown) {
        // Monstruo en defensa boca abajo (para el rival o para ti)
        inner = `<img src="${CARD_BACK}" class="zone-img" alt="?" />`;
        classes += ' filled back defense';
      } else {
        const isImg = typeof def.image === 'string' && def.image.startsWith('/');
        const visual = isImg
          ? `<img src="${def.image}" class="zone-img" alt="${def.name}" />`
          : `<span>${def.image || '❓'}</span>`;
        inner = `${visual}`;
        
        if (isSpellZone) {
          classes += ' filled ' + (def.type === 'trap' ? 'trap' : 'spell');
        } else {
          classes += ' filled monster';
          // Si el monstruo está en posición de defensa, le ponemos la clase
          if (position === 'defense') classes += ' defense';
        }
      }
    }

    d.className = classes;
    d.innerHTML = inner;
    if (onClick) {
      d.onclick = () => {
        onClick(i);
        // Mostrar en el visor si hay carta
        if (monster && !faceDown && (typeof monster === 'object' ? !monster.faceDown : true)) {
          const id = typeof monster === 'string' ? monster : monster.id;
          showCardViewer(id);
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
    $('errorMsg').textContent = `Magia: ${def.name}. Elige zona para colocarla.`;
  } else if (def.type === 'trap') {
    $('errorMsg').textContent = `Trampa: ${def.name}. Elige zona para colocarla.`;
  } else {
    $('errorMsg').textContent = `Monstruo: ${def.name}. Elige zona para invocar.`;
  }
  render();
}

// ===== CLIC EN MI MONSTRUO / ZONA =====
function onMyMonsterClick(zoneIndex) {
  if (pendingSpellTarget?.needsOwnTarget) {
    socket.emit('activate_spell_from_hand', { handIndex: pendingSpellTarget.handIndex, targetZoneIndex: zoneIndex });
    pendingSpellTarget = null; selectedHandIndex = null;
    return;
  }

  const myMonster = myState.you.monsters[zoneIndex];

  // 1. Si tengo una carta seleccionada de la mano, quiero invocar/colocar
  if (selectedHandIndex !== null) {
    const cardId = myState.you.hand[selectedHandIndex];
    const card = myState.cardDefs[cardId];
    
    if (card.type !== 'monster') return; // Si es magia/trampa se maneja en onMySpellClick

    // Manejo de tributos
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

    // Preguntar posición (Ataque o Defensa)
    // Usamos un confirm clásico para mantenerlo simple
    const isAttack = confirm(`¿Invocar a ${card.name} en posición de ATAQUE?\n\n(Aceptar = ATAQUE, Cancelar = DEFENSA)`);
    const pos = isAttack ? 'attack' : 'defense';

    socket.emit('normal_summon', {
      handIndex: selectedHandIndex,
      zoneIndex,
      tributeZones: selectedTributeZones,
      position: pos
    });
    
    selectedHandIndex = null;
    selectedTributeZones = [];
    $('errorMsg').textContent = '';
  } 
  // 2. Si hago clic en un monstruo mío ya en el campo (y estoy en Main 1 o 2), quiero cambiar su posición
  else if (myMonster && ['main1', 'main2'].includes(myState.phase)) {
    if (myState.turnPlayer === myState.you.id) {
      socket.emit('change_position', { zoneIndex });
    }
  }
  // 3. Si estoy en Batalla y no tengo nada seleccionado, preparo ataque
  else if (myState.phase === 'battle' && myState.turnPlayer === myState.you.id) {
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
    pendingSpellTarget = null; selectedHandIndex = null;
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
      } else {
        $('errorMsg').textContent = 'Esa carta no es magia ni trampa.';
      }
    }
  } else {
    socket.emit('activate_spell', { zoneIndex });
  }
}

// ===== ATAQUE DIRECTO =====
document.addEventListener('click', (e) => {
  if (!pendingAttack) return;
  if (e.target.closest('.you-panel .zone.filled')) {
    const zones = [...document.querySelectorAll('.you-panel .zone')];
    const idx = zones.indexOf(e.target.closest('.zone'));
    if (idx === pendingAttack.zoneIndex && pendingAttack.directPending) {
      const alive = myState.opponents.filter(o => !o.eliminated);
      if (alive.length === 1) {
        socket.emit('attack', { targetPlayerId: alive[0].id, zoneIndex: idx, targetZoneIndex: -1, direct: true });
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

// ===== BOTONES Y VISOR =====
document.querySelectorAll('[data-phase]').forEach(btn => {
  btn.onclick = () => {
    if (myState && myState.turnPlayer === myState.you.id) {
      socket.emit('change_phase', { phase: btn.dataset.phase });
    }
  };
});

$('endTurnBtn').onclick = () => {
  if (myState && myState.turnPlayer === myState.you.id) socket.emit('end_turn');
};

socket.on('attack_declared', ({ activableTraps }) => {
  $('responseModal').classList.remove('hidden');
  $('responseList').innerHTML = activableTraps.map(({cardId, idx}) => 
    `<button onclick="socket.emit('respond_trap', {zoneIndex:${idx}}); document.getElementById('responseModal').classList.add('hidden')">Activar ${myState.cardDefs[cardId].name}</button>`
  ).join('') || '<p>No hay trampas.</p>';
});

$('passResponseBtn').onclick = () => { socket.emit('pass_response'); $('responseModal').classList.add('hidden'); };

function showCardViewer(cardId) {
  const def = myState.cardDefs[cardId]; if (!def) return;
  const frame = $('viewerImg').parentElement;
  frame.innerHTML = (typeof def.image === 'string' && def.image.startsWith('/')) 
    ? `<img src="${def.image}" class="viewer-img" />` : `<div style="font-size:6rem">${def.image || '❓'}</div>`;
  $('viewerName').textContent = def.name;
  $('viewerType').textContent = 'Tipo: ' + def.type;
  $('viewerStats').textContent = def.type === 'monster' ? `ATK ${def.atk} / DEF ${def.def} — Nv ${def.level}` : def.type.toUpperCase();
  $('viewerDesc').textContent = def.description || 'Sin descripción.';
}