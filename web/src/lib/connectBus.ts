// Shared state between the header's wallet button (which owns the CCC connector) and the setup panel.
type Listener = () => void;
let state: { name: string | null; address: string | null; balanceCkb?: number | null } = { name: null, address: null };
const listeners = new Set<Listener>();
export const connectBus = {
  open: null as null | (() => void),
  get: () => state,
  set(s: typeof state) { state = s; listeners.forEach((f) => f()); },
  subscribe(f: Listener) { listeners.add(f); return () => void listeners.delete(f); },
};
