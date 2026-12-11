// Para los rivales:
$(`oppDeck_${i}`).textContent = opp.deckCount;
$(`oppGy_${i}`).textContent = opp.graveyard.length;
$(`oppExtra_${i}`).textContent = opp.extraDeckCount;

// Para ti:
$('yourDeck').textContent = me.deckCount;
$('yourGy').textContent = me.graveyard.length;
$('yourExtra').textContent = me.extraDeckCount;
$('yourLp').textContent = me.lp + ' LP';
$('oppLp_1').textContent = myState.opponents[0]?.lp + ' LP' || '0 LP';
$('oppLp_2').textContent = myState.opponents[1]?.lp + ' LP' || '0 LP';