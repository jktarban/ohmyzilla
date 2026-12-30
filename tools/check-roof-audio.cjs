"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
let now = 1000;
const window = {};
vm.runInNewContext(fs.readFileSync(require.resolve("../audio.js"),"utf8"),{
  window, document:{addEventListener(){}}, performance:{now:()=>now}
});
const audio = new window.KaijuAudio();
const played = [];
audio.playBuffer = (sound, options) => played.push([sound,options.gainScale]);
audio.playLayerSmash();
now += 10;
audio.playRoofStomp();
audio.playRoofStomp();
assert.deepEqual(played,[["layer-smash",.92],["roof-stomp",1.8]]);
now += 100;
audio.playRoofStomp();
assert.equal(played.length,3);
console.log("Rooftop stomp survives a recent smash and suppresses duplicate impacts.");
