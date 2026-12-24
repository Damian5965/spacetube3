// Штурмовик-синтетик: гуманоид Quaternius UAL (CC0) с короткими клипами для боя, падений и подъёма.
import { io } from './lib.mjs'
import { simplify, weld } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'
const CLIPS = { Pistol_Idle_Loop: 'aim', Pistol_Shoot: 'shoot', Idle_Loop: 'idle', Walk_Loop: 'walk', Jog_Fwd_Loop: 'jog', Sprint_Loop: 'sprint', Crouch_Idle_Loop: 'crouch', PickUp_Table: 'pick', Punch_Cross: 'punch', Hit_Chest: 'hit', Pistol_Reload: 'reload', Sword_Attack: 'slash', Sword_Idle: 'blade', Spell_Simple_Shoot: 'cast', Dance_Loop: 'dance' }
export async function buildTrooper(ual, out, compress) {
  const doc = await io.read(ual), root = doc.getRoot()
  for (const a of root.listAnimations()) { const n = CLIPS[a.getName()]; if (!n) { a.dispose(); continue } a.setName(n); for (const c of a.listChannels()) if (c.getTargetPath() === 'scale' || (c.getTargetPath() === 'translation' && !/hips|root/.test(c.getTargetNode()?.getName() ?? ''))) c.dispose() }
  await MeshoptSimplifier.ready; await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.55, error: 0.003 }))
  await compress(doc, 512); await io.write(out, doc)
}
