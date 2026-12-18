import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import type { TimedClick } from '@/domain/motion'
import { castOf, SIZE_NAMES, SIZES } from './scene-harness'
import { direct, instanced, jumps, spots } from './spin-jam-harness'

// 006 T112: the five click reactions of Le spin jam (throw, fumble, cartwheel, early collapse,
// wriggle), what each one does, and that none of them puts a foot off the stage, a head in the bars
// band or a jump between frames, on every stage size (the cartwheel and the throw move people sideways,
// and the 90 px stage is where the edge matters).

/** One click case per reaction: the cast size and the clicks that start it at medium width. */
const REACTIONS: readonly (readonly [string, number, readonly TimedClick[]])[] = [
  ['throw', 2, [{ id: 'p0', time: 2.3 }]],
  ['fumble', 1, [{ id: 'p0', time: 3.0 }]],
  ['fumble while walking', 1, [{ id: 'p0', time: 6.6 }]],
  ['cartwheel', 8, [{ id: 'p7', time: 3.0 }]],
  ['cartwheel at the prop box', 1, [{ id: 'p0', time: 13.6 }]],
  ['early collapse', 8, [{ id: 'p1', time: 5.0 }]],
  ['wriggle on the pyramid', 8, [{ id: 'p5', time: 7.55 }]],
  ['wriggle on the slackline', 4, [{ id: 'p3', time: 11.0 }]],
]

describe('clicks', () => {
  // Given two friends passing clubs and a click on the first at 2.3
  // When posed during the throw and long after
  // Then the pose differs while the club flies, and the act is back once the reaction ends
  test('a throw to the nearest friend, then the act resumes', () => {
    const plain = direct(castOf(2), SIZES.medium)
    const clicked = direct(castOf(2), SIZES.medium)
    const clicks = [{ id: 'p0', time: 2.3 }]
    plain.pose(2.9)
    clicked.pose(2.9, clicks)
    expect(spots(clicked.characters)).not.toEqual(spots(plain.characters))
    plain.pose(8)
    clicked.pose(8, clicks)
    expect(spots(clicked.characters)).toEqual(spots(plain.characters))
  })

  // Given a lone juggler clicked at 3.0
  // When posed after the fumble started
  // Then three props lie on the ground near it, and it hides its face where it stood
  test('alone: fumbles everything where it stood', () => {
    const d = direct(castOf(1), SIZES.medium)
    d.pose(3.0)
    const x = d.characters[0].root.position.x
    d.pose(4.0, [{ id: 'p0', time: 3.0 }])
    expect(d.characters[0].root.position.x).toBeCloseTo(x, 5)
    const balls = instanced(d.root, 'spin-balls')
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    let low = 0
    for (let i = 0; i < balls.count; i++) if (p.setFromMatrixPosition(balls.getMatrixAt(i, m)).y < 0.2) low++
    expect(low).toBe(3)
  })

  // Given eight friends and a click on a spotter (empty hands) at 3.0
  // When posed through the cartwheel
  // Then it turns upside down, and is dizzy on its feet afterwards
  test('empty hands: a cartwheel and a dizzy spell', () => {
    const d = direct(castOf(8), SIZES.medium)
    const clicks = [{ id: 'p7', time: 3.0 }]
    let most = 0
    for (let t = 3.3; t < 4.0; t += 0.05) {
      d.pose(t, clicks)
      most = Math.max(most, Math.abs(Math.sin(d.characters[7].root.rotation.z / 2)))
    }
    expect(most).toBeGreaterThan(0.95)
    d.pose(5.3, clicks)
    expect(Math.abs(d.characters[7].root.rotation.z)).toBeLessThan(0.01)
  })

  // Given eight friends on the built pyramid and a click on a base member at 5.0
  // When posed a little later
  // Then the pyramid has come down earlier than without the click
  test('a structure click brings it down early', () => {
    const plain = direct(castOf(8), SIZES.medium)
    const clicked = direct(castOf(8), SIZES.medium)
    plain.pose(6.6)
    clicked.pose(6.6, [{ id: 'p1', time: 5.0 }])
    expect(clicked.characters[5].root.position.y).toBeLessThan(plain.characters[5].root.position.y - 0.2)
  })

  // Given eight friends and a click on the top of the pyramid during its last wobble
  // When posed
  // Then it wriggles where it is, still up high (never standing on the ground at once)
  test('up high: wriggles in place', () => {
    const plain = direct(castOf(8), SIZES.medium)
    const clicked = direct(castOf(8), SIZES.medium)
    plain.pose(7.6)
    clicked.pose(7.6, [{ id: 'p5', time: 7.55 }])
    expect(clicked.characters[5].root.position.y).toBeCloseTo(plain.characters[5].root.position.y, 5)
    expect(clicked.characters[5].armL.rotation.z).not.toBeCloseTo(plain.characters[5].armL.rotation.z, 3)
  })

  // Given eight friends, a click on a spotter at 3.0 and one on a base member at 5.0
  // When posed just after the second click
  // Then the first one is still in its cartwheel (a click on someone else never snaps it out)
  test('a click on another friend does not cut a running reaction', () => {
    const one = direct(castOf(8), SIZES.medium)
    const two = direct(castOf(8), SIZES.medium)
    one.pose(5.05, [{ id: 'p7', time: 3.0 }])
    two.pose(5.05, [
      { id: 'p7', time: 3.0 },
      { id: 'p1', time: 5.0 },
    ])
    expect(two.characters[7].root.position.x).toBeCloseTo(one.characters[7].root.position.x, 5)
    expect(two.characters[7].root.rotation.z).toBeCloseTo(one.characters[7].root.rotation.z, 5)
  })

  // Given a click on someone who is not in the cast, and later two clicks
  // When posed
  // Then nothing throws and the latest click wins
  test('unknown ids are ignored; the latest click wins', () => {
    const plain = direct(castOf(8), SIZES.medium)
    const d = direct(castOf(8), SIZES.medium)
    d.pose(4, [{ id: 'nobody', time: 3 }])
    plain.pose(4)
    expect(spots(d.characters)).toEqual(spots(plain.characters))
    d.pose(4.4, [
      { id: 'p6', time: 3.0 },
      { id: 'p7', time: 4.0 },
    ])
    plain.pose(4.4)
    expect(d.characters[7].root.position.x).not.toBeCloseTo(plain.characters[7].root.position.x, 2)
  })

  // Given each of the five reactions (and its variants), on every stage size
  // When posed 60 times a second from the click until well after the reaction ends
  // Then the clicked one reacts, every foot stays on stage, every head under the bars, nobody jumps
  test.each(REACTIONS)('%s stays on stage and under the bars at every size', (_, n, clicks) => {
    const found: string[] = []
    const at = clicks[0].time
    for (const name of SIZE_NAMES) {
      const d = direct(castOf(n), SIZES[name])
      const plain = direct(castOf(n), SIZES[name])
      const who = Number(clicks[0].id.slice(1))
      let reacted = false
      for (let t = at + 0.1; t < at + 1.5 && !reacted; t += 0.1) {
        d.pose(t, clicks)
        plain.pose(t)
        reacted = JSON.stringify(spots(d.characters)[who]) !== JSON.stringify(spots(plain.characters)[who]) || d.characters[who].armL.rotation.z !== plain.characters[who].armL.rotation.z
      }
      if (!reacted) found.push(`${name}: no reaction`)
      found.push(...jumps(d, at - 0.2, at + 4.5, name, clicks, at - 0.2))
    }
    expect(found.slice(0, 8)).toEqual([])
  })
})
