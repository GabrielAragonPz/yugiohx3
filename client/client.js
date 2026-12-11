// Inside render()
const opp1 = myState.opponents[0];
const opp2 = myState.opponents[1];

if (opp1) {
    $('oppPanel_1').style.display = 'flex';
    $('oppName_1').textContent = opp1.name;
    $('oppLp_1').textContent = opp1.lp + ' LP';
    $('oppDeck_1').textContent = opp1.deckCount;
    $('oppGy_1').textContent = opp1.graveyard.length;
    $('oppExtra_1').textContent = opp1.extraDeckCount;
    // ... render zones
} else {
    $('oppPanel_1').style.display = 'none';
}
// same for opp2