import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { withoutEval } from './opencv-without-eval'

const opencv = path.resolve('node_modules/@techstark/opencv-js/dist/opencv.js')

describe('OpenCV without compiled strings', () => {
  it('replaces every use in the installed version', () => {
    const source = readFileSync(opencv, 'utf8')
    expect(source).toContain('new Function(')
    const code = withoutEval(source)
    expect(code).not.toMatch(/new Function\(|new_\(Function/)
  })

  it('stops the build when OpenCV looks different', () => {
    expect(() => withoutEval('var cv = {}')).toThrow('OpenCV.js changed')
  })
})
