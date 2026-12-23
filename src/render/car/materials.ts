import * as THREE from 'three';
import { ACCENTS, PAINTS, type Look } from '../../looks';
import type { Team } from '../../sim/types';
import { TEAM_COLOR } from '../palette';
import type { Finish } from './shapes';

/** One material for each finish. Whatever glows shows the team, whatever the paint. */
export function finishes(team: Team, look: Look): Record<Finish, THREE.Material> {
  const color = TEAM_COLOR[team];
  const chosen = PAINTS[look.paint].color;
  const accent = ACCENTS[look.accent];
  const plain = look.accent === 'steel';
  const lacquer = (tone: number) => new THREE.MeshPhysicalMaterial({
    color: (chosen === null ? color.clone() : new THREE.Color(chosen)).multiplyScalar(tone),
    metalness: 0.6, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.36, envMapIntensity: 1.7,
  });
  return {
    paint: lacquer(0.6),
    shade: lacquer(0.24),
    // Seen from both sides, for thin parts and the insides of tubes and wheel wells.
    dark: new THREE.MeshStandardMaterial({ color: 0x0c0f16, metalness: 0.75, roughness: 0.38, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x05070c, metalness: 0.2, roughness: 0.04, clearcoat: 1, envMapIntensity: 2 }),
    accent: new THREE.MeshStandardMaterial({ color: accent.wing, metalness: plain ? 0.75 : 0.3, roughness: 0.38 }),
    neon: new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.8) }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.4, 3.8) }),
    beam: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.35, 1.5) }),
    tail: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.05, 0.08) }),
    tire: new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.85 }),
    spokes: new THREE.MeshStandardMaterial({ color: accent.spokes, metalness: plain ? 0.75 : 0.3, roughness: 0.4, envMapIntensity: plain ? 2.4 : 1 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa3b2, metalness: 0.8, roughness: 0.4, envMapIntensity: 1.6 }),
  };
}
