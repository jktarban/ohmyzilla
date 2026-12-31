"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = fs.readFileSync(require.resolve("../game.js"),"utf8");
const recoil = src.slice(src.indexOf("  const recoilDuration"),src.indexOf("  const knockoutDuration"));
for (const fps of [15,30,60,120]) {
  const player = {hp:100,x:0,y:.2,z:0,facing:0,climbing:true,radius:1.45};
  let hits = 0, crashes = 0, props = 0;
  const tower = {x:4,z:0,w:2,d:2,layers:Array(8).fill(1)};
  const offPath = {...tower,z:5,layers:[1]};
  const world = {
    activeBuildings:[tower,offPath], getBuildingTopY:()=>21,
    activeProps:[{x:2,z:0,radius:.2},{x:5,z:0,radius:.3,kind:"bridge"}],
    destroyBuildingLayer(b,j){
      assert.equal(b,tower);
      assert.equal(j,b.layers.length-1);
      b.layers.pop();
      b.flattened = !b.layers.length;
      return {flattenedNow:b.flattened};
    },
    destroyProp(p){p.destroyed=true;return true;}
  };
  const ctx = {freeSteering:false,window:{},player,world,activeSuper:null,promoRecording:false,rescueUsed:false,camShake:0,
    spawnImpact(){},spawnDebrisBurst(){},updateHpHUD(){},hud:{flash(){}},
    audio:{playHit(){},playZillaHurt(){hits++;}},
    enemies:{wave:1,callbacks:{
      onEnemyDestroyLayer(r){assert.ok(r.flattenedNow);crashes++;},
      onEnemySmashProp(){props++;}
    }}
  };
  vm.runInNewContext(recoil,ctx);
  ctx.hurtPlayer(10,-1,1,0);
  assert.equal(player.invulnTimer,1.55);
  assert.equal(player.climbing,false);
  for(let i=0;i<fps && player.recoil>0;i++) ctx.advanceRecoil(1/fps);
  assert.ok(Math.abs(player.x-7)<1e-6 && player.z===0);
  assert.deepEqual([crashes,props],[1,2]);
  player.invulnTimer=.01;
  ctx.hurtPlayer(10,0,1,0);
  assert.deepEqual([hits,player.hp],[1,90]);
  player.invulnTimer=0;
  ctx.hurtPlayer(10,player.x,1,0);
  assert.equal(player.recoilZ,-1);
  player.y=24;
  ctx.advanceRecoil(.36);
  assert.equal(offPath.layers.length,1);
  ctx.freeSteering = true;
  Object.assign(player,{invulnTimer:0,climbing:true,vy:3,punchTimer:.2});
  const x = player.x;
  ctx.hurtPlayer(10,-1,1,0);
  assert.deepEqual([player.hp,player.invulnTimer,player.flinch,player.recoil],[70,1.55,.36,0]);
  assert.deepEqual([player.x,player.vy,player.climbing,player.punchTimer],[x,3,true,.2]);
}
const window = {};
let now=0;
vm.runInNewContext(fs.readFileSync(require.resolve("../audio.js"),"utf8"),{
  window,document:{addEventListener(){}},performance:{now:()=>now}
});
const audio=new window.KaijuAudio();
const sounds=[];
audio.playBuffer=name=>sounds.push(name);
audio.playPunchSwing();
audio.playHit();
audio.playHit();
now=100;
audio.playHit();
assert.deepEqual(sounds,["punch","impact"]);
now=125;
audio.playHit();
audio.playZillaHurt();
assert.deepEqual(sounds,["punch","impact","impact","zilla-hurt"]);
console.log("Knockback path, immunity, wall and prop collisions, swing and contact audio passed.");
