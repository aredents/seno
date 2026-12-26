// Ilustrasi garis isometrik untuk layar kosong.
type Box = [x: number, y: number, z: number, w: number, d: number, h: number, ghost?: boolean]

const SCENES: Record<'tx' | 'chart' | 'budget' | 'target', Box[]> = {
  tx: [[0, 0, 0, 40, 30, 4], [0, 0, 13, 40, 30, 4], [0, 0, 26, 40, 30, 4, true]],
  chart: [[-4, -4, -4, 56, 20, 4], [0, 0, 0, 9, 12, 12], [13, 0, 0, 9, 12, 24], [26, 0, 0, 9, 12, 18], [39, 0, 0, 9, 12, 36]],
  budget: [[-4, -4, -4, 44, 44, 4], [0, 0, 0, 16, 16, 28], [20, 0, 0, 16, 16, 14], [0, 20, 0, 16, 16, 9], [20, 20, 0, 16, 16, 20, true]],
  target: [[0, 0, 0, 14, 18, 8], [17, 0, 0, 14, 18, 17], [34, 0, 0, 14, 18, 26], [34, 0, 32, 14, 18, 10, true]],
}
const at = (x: number, y: number, z: number) => `${((x - y) * .866).toFixed(1)} ${((x + y) / 2 - z).toFixed(1)}`
const face = (...p: [number, number, number][]) => 'M' + p.map(v => at(...v)).join('L') + 'Z'
const faces = ([x, y, z, w, d, h]: Box) => {
  const X = x + w, Y = y + d, Z = z + h
  return [face([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]), face([x, Y, Z], [X, Y, Z], [X, Y, z], [x, Y, z]), face([X, y, Z], [X, Y, Z], [X, Y, z], [X, y, z])]
}

export const Blank = ({ art, text }: { art: keyof typeof SCENES; text: string }) =>
  <div className="blank">
    <svg viewBox="-50 -48 100 104" aria-hidden="true">
      {SCENES[art].map((box, i) => <g key={i} className={box[6] ? 'ghost' : undefined} style={{ animationDelay: `${i * 60}ms` }}>
        {faces(box).map((d, f) => <path key={f} d={d} />)}
      </g>)}
    </svg>
    <p>{text}</p>
  </div>
