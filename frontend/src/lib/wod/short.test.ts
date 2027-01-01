import { expect, it } from 'vitest'
import { shortName } from './short.ts'

it('writes names the way a box does', () => {
  const all = { 'Dumbbell Hang Power Clean': 'DB Hang Power Clean', 'Bar Muscle-Ups': 'BMU', 'muscle up en barra (BMU)': 'BMU', 'Ring muscle up': 'RMU', 'Toes to bar': 'T2B', 'Chest-to-bar pull-ups': 'C2B',
    'Remo con mancuernas': 'Remo DB', 'Swing con kettlebell': 'Swing KB', 'Sentadilla con barra': 'Sentadilla BB', 'Kettlebell clean and jerk': 'KB C&J', 'Overhead squat': 'OHS', 'Overhead walking lunges': 'OH walking lunges', 'Burpees over the bar': 'Burpees over the bar', 'Flexiones en pino': 'HSPU' }
  for (const [from, to] of Object.entries(all)) expect(shortName(from), from).toBe(to)
})
