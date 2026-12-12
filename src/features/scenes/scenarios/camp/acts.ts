// Le camp, the act of a group size (spike scenarios/camp.ts): one friend, two, three to five at the
// fire, six and more for the lost friend. Pure: (landmarks, group size, person, time) → state.
import { clamp } from '@/domain/motion'
import { duo, solo } from './acts-few'
import { fireAct, searchAct } from './acts-many'
import type { Marks } from './layout'
import type { St } from './state'

/** The act state of person `i` among `n` at `t`; feet kept on stage (the smallest stages squeeze the camp). */
export function act(L: Marks, n: number, i: number, t: number): St {
  const st = n <= 1 ? solo(L, t) : n === 2 ? duo(L, i, t) : n <= 5 ? fireAct(L, n, i, t) : searchAct(L, n, i, t)
  return { ...st, x: clamp(st.x, L.left, L.right) }
}
