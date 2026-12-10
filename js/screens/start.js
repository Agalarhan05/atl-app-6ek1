import { signIn, DEMO_USER, me } from '../model.js';
export function installGate() { return false; }
export function startFlow() { if (!me()) signIn(DEMO_USER); return Promise.resolve(); }
