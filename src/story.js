import { smooth } from './util.js'

// The story in seconds. Every value is 0 before its first number and 1 after its second.
export const LENGTH = 31
export const T = {
  gather: [1.9, 4.2], // goodbyes from everywhere fly into one bud
  bloom: [4.4, 9.4], // six small flowers open and curl back
  threads: [7.6, 11], // the long stamens reach out
  ring: [11, 13.2], leave: [16.4, 18.6], // the words circle the flower, then let go
  field: [16.6, 22], // a whole river bank lights up
  fade: [22.8, 26.6], // the red goes out
  leaves: [23.6, 28.4], // only now do the leaves grow
}
export const at = (name, t) => smooth(...T[name], t)

export const LINES = [
  ['line1', 'some goodbyes only mean see you again', 12.2, 16.2],
  ['line1', 'the flower blooms alone', 19, 22.6],
  ['line1', "its leaves grow only after it's gone", 24.2, 99],
  ['line2', 'and still they share one root', 27, 99],
]
