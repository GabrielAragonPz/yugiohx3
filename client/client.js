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

  // --- Tu Información ---
  $('yourName').textContent = me.name;
  $('yourLp').textContent = me.lp + ' LP';
  $('yourDeck').textContent = me.deckCount;
  $('yourGy').textContent = me.graveyard.length;
  $('yourExtra').textContent = me.extraDeckCount;
  $('yourField').textContent = me.field[0] ? 'Activo' : 'Campo';

  // --- Panel Central ---
  $('turnInfo').textContent = isMyTurn ? '⭐ TU TURNO' : '⏳ Rival';
  $('phaseInfo').textContent = isMyTurn ? myState.phase.toUpperCase() : '—';

  // --- Rivales ---
  const opp1 = myState.opponents[0];
  const opp2 = myState.opponents[1];

  if (opp1) {
    $('oppPanel_1').style.display = 'flex';
    $('oppName_1').textContent = opp1.name + (opp1.eliminated ? ' 💀' : '');
    $('oppLp_1').textContent = opp1.lp + ' LP';
    $('oppDeck_1').textContent = opp1.deckCount;
    $('oppGy_1').textContent = opp1.graveyard.length;
    $('oppExtra_1').textContent = opp1.extraDeckCount;
    $('oppField_1').textContent = opp1.field[0] ? 'Activo' : 'Campo';
    
    renderZoneRow('oppMonsters_1', opp1.monsters, 'monster', (z) => onOppMonsterClick(opp1.id, z));
    renderZoneRow('oppSpells_1', opp1.spells, 'spell', null, true, true);
  } else {
    $('oppPanel_1').style.display = 'none';
  }

  if (opp2) {
    $('oppPanel_2').style.display = 'flex';
    $('oppName_2').textContent = opp2.name + (opp2.eliminated ? ' 💀' : '');
    $('oppLp_2').textContent = opp2.lp + ' LP';
    $('oppDeck_2').textContent = opp2.deckCount;
    $('oppGy_2').textContent = opp2.graveyard.length;
    $('oppExtra_2').textContent = opp2.extraDeckCount;
    $('oppField_2').textContent = opp2.field[0] ? 'Activo' : 'Campo';

    renderZoneRow('oppMonsters_2', opp2.monsters, 'monster', (z) => onOppMonsterClick(opp2.id, z));
    renderZoneRow('oppSpells_2', opp2.spells, 'spell', null, true, true);
  } else {
    $('oppPanel_2').style.display = 'none';
  }

  // --- Tus Zonas ---
  renderZoneRow('yourMonsters', me.monsters, 'monster', (z) => onMyMonsterClick(z));
  renderZoneRow('yourSpells', me.spells, 'spell', (z) => onMySpellClick(z), true);

  // --- Tu Mano ---
  const hand = $('hand');
  hand.innerHTML = '';
  me.hand.forEach((cardId, i) => {
    const def = myState.cardDefs[cardId];
    const c = document.createElement('div');
    c.className = 'card' + (selectedHandIndex === i ? ' selected' : '');
    
    const isImg = typeof def.image === 'string' && def.image.startsWith('/');
    const imgHtml = isImg
      ? `<img src="${def.image}" alt="${def.name}" class="card-img" style="width:100%;height:100%;object-fit:cover;" />`
      : `<div class="card-emoji" style="font-size:2rem;text-align:center;">${def.image || '❓'}</div>`;

    const stats = def.type === 'monster'
      ? `<div class="stats">ATK ${def.atk} / DEF ${def.def}</div>`
      : `<div class="stats">${def.type.toUpperCase()}</div>`;

    c.innerHTML = `
      <div class="card-frame">${imgHtml}</div>
      <div class="card-name">${def.name}</div>
      ${stats}
    `;
    c.onclick = () => {
      selectHandCard(i);
      showCardViewer(cardId);
    };
    hand.appendChild(c);
  });

  // --- Overlay de Victoria ---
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
      const id = typeof monster === 'string' ? monster : monster.id;
      const isFaceDown = typeof monster === 'object' ? monster.faceDown : faceDown;
      const position = typeof monster === 'object' ? monster.position : 'attack';
      
      const def = myState.cardDefs[id];

      if (isSpellZone && faceDown) {
        inner = `<img src="${CARD_BACK}" class="zone-img" alt="?" />`;
        classes += ' filled back';
      } else if (isFaceDown) {
        inner = `<img src="${CARD_BACK}" class="zone-img" alt="?" />`;
        classes += ' filled back defense'; // Se asume defensa si está boca abajo
      } else {
        const isImg = typeof def.image === 'string' && def.image.startsWith('/');
        const visual = isImg
          ? `<img src="${def.image}" class="zone-img" alt="${def.name}" />`
          : `<span style="font-size:1.5rem">${def.image || '❓'}</span>`;
        inner = `${visual}`;
        
        if (isSpellZone) {
          classes += ' filled ' + (def.type === 'trap' ? 'trap' : 'spell');
        } else {
          classes += ' filled monster';
          if (position === 'defense') classes += ' defense'; // Rotación CSS
        }
      }
    }

    d.className = classes;
    d.innerHTML = inner;
    if (onClick) {
      d.onclick = () => {
        onClick(i);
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
  $('errorMsg').textContent = `Seleccionado: ${def.name}`;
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

  // 1. Invocar monstruo
  if (selectedHandIndex !== null) {
    const cardId = myState.you.hand[selectedHandIndex];
    const card = myState.cardDefs[cardId];
    if (card.type !== 'monster') return; 

    const required = card.level >= 7 ? 2 : card.level >= 5 ? 1 : 0;
    if (required > 0 && selectedTributeZones.length < required) {
      if (selectedTributeZones.includes(zoneIndex)) return;
      selectedTributeZones.push(zoneIndex);
      return;
    }

    // Preguntar posición
    const isAttack = confirm(`¿Invocar a ${card.name} en posición de ATAQUE?\n\n(Aceptar = ATAQUE, Cancelar = DEFENSA)`);
    
    socket.emit('normal_summon', {
      handIndex: selectedHandIndex,
      zoneIndex,
      tributeZones: selectedTributeZones,
      position: isAttack ? 'attack' : 'defense'
    });
    
    selectedHandIndex = null;
    selectedTributeZones = [];
    $('errorMsg').textContent = '';
  } 
  // 2. Cambiar posición (Main 1 o 2)
  else if (myMonster && ['main1', 'main2'].includes(myState.phase)) {
    if (myState.turnPlayer === myState.you.id) {
      socket.emit('change_position', { zoneIndex });
    }
  }
  // 3. Atacar (Battle Phase)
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
    $('errorMsg').textContent = '';
  }
}

// ===== CLIC EN ZONA DE MAGIA/TRAMPA =====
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

// ===== ATAQUE DIRECTO =====
document.addEventListener('click', (e) => {
  if (!pendingAttack) return;
  if (e.target.closest('.you-player .zone.filled')) {
    const zones = [...document.querySelectorAll('#yourMonsters .zone')];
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
  ).join('') || '<p>No hay trampas activables.</p>';
});

$('passResponseBtn').onclick = () => { socket.emit('pass_response'); $('responseModal').classList.add('hidden'); };

function showCardViewer(cardId) {
  const def = myState.cardDefs[cardId]; if (!def) return;
  const frame = $('viewerImg').parentElement;
  frame.innerHTML = (typeof def.image === 'string' && def.image.startsWith('/')) 
    ? `<img src="${def.image}" class="viewer-img" />` : `<div style="font-size:6rem; text-align:center;">${def.image || '❓'}</div>`;
  $('viewerName').textContent = def.name;
  $('viewerType').textContent = 'Tipo: ' + def.type;
  $('viewerStats').textContent = def.type === 'monster' ? `ATK ${def.atk} / DEF ${def.def} — Nv ${def.level}` : def.type.toUpperCase();
  $('viewerDesc').textContent = def.description || 'Sin descripción.';
}