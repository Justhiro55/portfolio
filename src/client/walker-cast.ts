// The footer walkers: one small, big-headed character drawn in ink on white, in a few outfits (one touch of the
// accent colour each). Each is a puppet (see puppet.ts): drawn once standing, then bent every frame by the walk
// below.

import type { BonePose, BoneRest, Layer, Pose, Rig } from './puppet'

const PI = Math.PI
const TAU = PI * 2
const DEG = PI / 180
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export type State = {
	phase: number // 0…1 through two steps
	gait: number // 0 standing … 1 walking
	look: number // 0 looking ahead … 1 looking at you
	blink: number // 1 open … ~0 shut
	wave: number // 0 … 1 waving
	time: number
	dt: number
}

export type Cast = {
	id: string
	name: string
	note: string
	rig: Rig
	px: number // CSS px per unit in the footer
	stride: number
	cycle: number
	stance: number
	poser: () => (s: State) => Pose
}

// ---------- the skeleton (rest pose: standing, arms down, facing +x) ----------

const B: Record<string, BoneRest> = {
	pelvis: { x: 0, y: -20, a: -PI / 2, len: 6 },
	spine: { x: 0, y: -26, a: Math.atan2(-12, 0.6), len: 12 },
	head: { x: 0.6, y: -38, a: -PI / 2, len: 40 },
	face: { x: 13, y: -57, a: 0, len: 4 },
	thighN: { x: 2.2, y: -20, a: PI / 2, len: 9 },
	shinN: { x: 2.2, y: -11, a: PI / 2, len: 8.4 },
	footN: { x: 2.2, y: -2.6, a: 0, len: 6 },
	heelN: { x: 2.2, y: -2.6, a: PI, len: 4 },
	thighF: { x: -2.2, y: -20, a: PI / 2, len: 9 },
	shinF: { x: -2.2, y: -11, a: PI / 2, len: 8.4 },
	footF: { x: -2.2, y: -2.6, a: 0, len: 6 },
	heelF: { x: -2.2, y: -2.6, a: PI, len: 4 },
	upperN: { x: 3.6, y: -36, a: PI / 2, len: 7 },
	foreN: { x: 3.6, y: -29, a: PI / 2, len: 6.5 },
	handN: { x: 3.6, y: -22.5, a: PI / 2, len: 3.5 },
	upperF: { x: -2.6, y: -36, a: PI / 2, len: 7 },
	foreF: { x: -2.6, y: -29, a: PI / 2, len: 6.5 },
	handF: { x: -2.6, y: -22.5, a: PI / 2, len: 3.5 },
	// loose bits on the head: a ponytail, a tuft or a pompom
	bit1: { x: -13, y: -66, a: Math.atan2(7, -4), len: 8 },
	bit2: { x: -17, y: -59, a: Math.atan2(8, -0.6), len: 8 },
	bit3: { x: -17.6, y: -51, a: Math.atan2(7, 1.6), len: 7 },
	tuft: { x: 4, y: -79, a: -PI / 2, len: 8 },
}

const ANKLE = 2.6
const THIGH = 9
const SHIN = 8.4
const STRIDE = 10
const CYCLE = 0.66
const STANCE = 0.58
const LIFT = 4.2
const STAND = -19.8
const BOB: [number, number] = [-19.2, -19.95] // hip height walking: as a foot lands, as the legs pass
const SWING = 30

// ---------- drawing ----------

const INK = '#141517'
const WHITE = '#ffffff'
const ACCENT = '#d9481f'
const GREY = '#4a4c52' // the far leg, so crossing legs stay readable

type Ctx = CanvasRenderingContext2D
const shape = (c: Ctx, d: string, fill: string | null, lw = 1.9, stroke = INK) => {
	const p = new Path2D(d)
	if (fill) {
		c.fillStyle = fill
		c.fill(p)
	}
	if (lw > 0) {
		c.strokeStyle = stroke
		c.lineWidth = lw
		c.stroke(p)
	}
	return p
}
const line = (c: Ctx, d: string, color = INK, lw = 1.5) => shape(c, d, null, lw, color)
const ellipse = (x: number, y: number, rx: number, ry: number) =>
	`M ${x - rx} ${y} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`
const stripes = (c: Ctx, d: string, y0: number, y1: number, gap: number, band: number) => {
	const p = new Path2D(d)
	c.fillStyle = WHITE
	c.fill(p)
	c.save()
	c.clip(p)
	c.fillStyle = INK
	for (let y = y0; y < y1; y += gap) c.fillRect(-40, y, 80, band)
	c.restore()
	c.strokeStyle = INK
	c.lineWidth = 1.9
	c.stroke(p)
}

type Look = {
	hair: 'bowl' | 'bob' | 'spiky' | 'side' | 'bun'
	hat?: 'beanie' | 'cap' | 'phones'
	top: 'sweater' | 'tee' | 'cardigan' | 'stripe' | 'hoodie'
	bottom: 'pants' | 'shorts'
	pack?: boolean
	glasses?: boolean
	pony?: boolean
	tuft?: boolean
	pompom?: boolean
}

const leg = (k: Look, cx: number, far: boolean) => (c: Ctx) => {
	const P = far ? GREY : INK
	if (k.bottom === 'shorts') {
		shape(c, `M ${cx - 2.4} -14 L ${cx + 2.4} -14 L ${cx + 2.2} -3 L ${cx - 2.2} -3 Z`, WHITE, 1.6)
		line(c, `M ${cx - 2.3} -7.6 L ${cx + 2.3} -7.6`, INK, 1)
	}
	// shoe: a round black toe and a white line along the sole
	shape(c, `M ${cx - 4} 0 C ${cx - 5.4} 0 ${cx - 5.6} -3.2 ${cx - 3.4} -4.2 L ${cx + 1.6} -4.2 C ${cx + 5.2} -4 ${cx + 7.6} -2.8 ${cx + 7.6} -1.2 C ${cx + 7.6} -0.2 ${cx + 6.8} 0 ${cx + 5.8} 0 Z`, P, 1.2, P)
	line(c, `M ${cx - 3.6} -1.2 L ${cx + 6.2} -1.2`, WHITE, 0.8)
	if (k.bottom === 'shorts') shape(c, `M ${cx - 4.6} -22 L ${cx + 4.4} -22 L ${cx + 4.6} -13 C ${cx + 1.6} -12.2 ${cx - 1.6} -12.2 ${cx - 4.6} -13 Z`, P, 1.2, P)
	else shape(c, `M ${cx - 4.4} -22 L ${cx + 4.2} -22 C ${cx + 4.4} -15 ${cx + 4} -8 ${cx + 3.6} -3.4 L ${cx - 3.6} -3.4 C ${cx - 4} -8 ${cx - 4.4} -15 ${cx - 4.4} -22 Z`, P, 1.2, P)
}

const arm = (k: Look, ax: number, far: boolean) => (c: Ctx) => {
	const fill = k.top === 'cardigan' ? (far ? '#b53a18' : ACCENT) : WHITE
	shape(c, ellipse(ax + 0.2, -21.4, 2.5, 2.5), WHITE)
	const d = `M ${ax - 2.7} -37.4 C ${ax - 3.1} -33 ${ax - 2.9} -27 ${ax - 2.5} -23.2 L ${ax + 2.7} -23.2 C ${ax + 3.1} -27 ${ax + 3.3} -33 ${ax + 2.9} -37.6 C ${ax + 1.4} -39.6 ${ax - 1.2} -39.6 ${ax - 2.7} -37.4 Z`
	if (k.top === 'tee') {
		// short sleeve over a bare arm
		shape(c, `M ${ax - 2.3} -32 L ${ax + 2.5} -32 L ${ax + 2.3} -23.4 L ${ax - 2.1} -23.4 Z`, WHITE)
		shape(c, `M ${ax - 2.9} -37.4 C ${ax - 3.3} -35 ${ax - 3.3} -32.4 ${ax - 3} -30.6 L ${ax + 3.2} -30.6 C ${ax + 3.4} -32.6 ${ax + 3.4} -35 ${ax + 3} -37.6 C ${ax + 1.4} -39.6 ${ax - 1.2} -39.6 ${ax - 2.9} -37.4 Z`, WHITE)
	} else if (k.top === 'stripe') stripes(c, d, -38, -22, 3.2, 1.3)
	else shape(c, d, fill)
	if (far) shape(c, d, 'rgba(20,21,23,0.08)', 0)
}

const body = (k: Look) => (c: Ctx) => {
	const torso = 'M -7.6 -18.4 C -8.6 -25 -8.6 -32 -6.8 -36.4 C -3.8 -39.8 5.4 -40.2 8.4 -36.8 C 10.4 -32 10.8 -25 10.2 -18.4 C 4 -17.4 -2 -17.4 -7.6 -18.4 Z'
	if (k.top === 'hoodie') shape(c, 'M -9.4 -34.6 C -14 -38.6 -12.6 -45.6 -6 -46.4 L 1 -40 Z', WHITE)
	if (k.pack) {
		shape(c, 'M -13.8 -34.6 C -15 -29.6 -14.8 -23.6 -13.6 -20 C -11.2 -18.8 -8.4 -19 -7 -20.2 L -6.6 -35.4 C -8.6 -37.4 -12.2 -37 -13.8 -34.6 Z', ACCENT)
		line(c, 'M -13 -27.4 L -8 -27.6', INK, 1.2)
	}
	if (k.top === 'stripe') stripes(c, torso, -40, -17, 3.2, 1.3)
	else shape(c, torso, k.top === 'cardigan' ? ACCENT : WHITE)
	if (k.top === 'cardigan') {
		shape(c, 'M 5.6 -38.8 C 6.8 -32 7.2 -25 7.2 -18 L 10.2 -18.4 C 10.8 -25 10.4 -32 8.4 -36.8 Z', WHITE, 1.4)
		for (const y of [-33, -28, -23]) shape(c, ellipse(6.9 + (y + 33) * 0.03, y, 0.7, 0.7), INK, 0)
	}
	if (k.top === 'sweater' || k.top === 'hoodie') line(c, 'M -7.8 -21 C -2 -20 4 -20 10.4 -21', INK, 1.2) // the ribbed hem
	if (k.top === 'hoodie') line(c, 'M 4.2 -38.6 L 3.8 -33.4 M 6.4 -38.2 L 6.6 -33.2', INK, 1.1)
	if (k.pack) line(c, 'M -4.6 -38.8 C -3 -33 -3.2 -27 -4.2 -21.6', INK, 1.4)
}

/** The head is drawn round its centre at (3.4, -58), radius 18.5. */
const head = (k: Look) => (c: Ctx) => {
	if (k.hair === 'bob') shape(c, 'M -17.6 -43 C -21.6 -58 -17.4 -79.6 3.6 -80.6 C 22.6 -81.4 27 -68.4 25.2 -58 L 4 -60 C 0 -56 -2 -50 -3 -43 Z', INK)
	if (k.hair === 'bun') shape(c, ellipse(1.6, -81.6, 6.2, 5.8), INK)
	shape(c, ellipse(3.4, -58, 18.5, 18.5), WHITE)
	// ear at the back of the face (a bob covers it)
	if (k.hair !== 'bob') {
		shape(c, 'M -11 -61 C -16 -61.6 -16.4 -52.6 -10.8 -52.4', WHITE, 1.7)
		line(c, 'M -12 -58.6 q -2 1.6 0 3.4', INK, 1)
	}
	// smile and cheeks
	line(c, 'M 11.2 -49.4 q 2.6 2.4 5.2 0', INK, 1.6)
	shape(c, ellipse(7.2, -51.2, 2.4, 1.3), 'rgba(217,72,31,0.3)', 0)
	shape(c, ellipse(19.6, -51.6, 1.8, 1.2), 'rgba(217,72,31,0.3)', 0)

	switch (k.hair) {
		case 'bowl':
			shape(c, 'M -15.8 -49 C -19.6 -63 -14.6 -79.4 3.6 -80.2 C 20.4 -81 26.6 -70 24.8 -60.4 C 20.4 -64.4 14.4 -66 8.4 -65.4 L 7.2 -62.4 L 5 -65.2 C 0.4 -64.6 -3.8 -61.8 -6.4 -57.2 C -8.8 -53 -12 -49.2 -15.8 -49 Z', INK)
			break
		case 'bob':
			shape(c, 'M -17.4 -43.6 C -18.6 -58 -13 -79.6 3.6 -80.2 C 19.4 -80.8 26.2 -71 25 -61.6 C 18.4 -64.2 8.6 -64.6 0.6 -63.4 C -3 -60 -4.6 -52 -5 -44 C -9 -43 -13.6 -43 -17.4 -43.6 Z', INK)
			break
		case 'spiky':
			shape(c, 'M -16 -51 C -19.2 -60 -17.4 -70 -11.6 -75 L -9.8 -80.8 L -5.4 -77 L -1.4 -83 L 2.8 -78 L 8 -82.4 L 10.6 -77 C 18.4 -76.4 24.6 -70.4 24.6 -62 C 19.6 -66 12.6 -67.8 6.4 -66.6 C 0.4 -65.2 -5.6 -60.6 -8.8 -54.2 C -11 -51.6 -13.6 -50.4 -16 -51 Z', INK)
			break
		case 'side':
			shape(c, 'M -15.6 -52 C -18.6 -66 -12.4 -79.4 3.8 -80 C 18 -80.6 25.6 -72.6 25.2 -62 C 20 -67.6 11.4 -70.4 3 -68.4 C -2 -64.6 -6 -59 -8.6 -53 C -10.8 -51.6 -13.4 -51.2 -15.6 -52 Z', INK)
			break
		case 'bun':
			shape(c, 'M -15.6 -52 C -18.6 -66 -12.4 -79.4 3.8 -80 C 18 -80.6 25.6 -72.6 25.2 -62 C 19.6 -64.2 12 -65 5 -64 C 0 -62.6 -5 -58.6 -8.2 -53.2 C -10.6 -51.6 -13.4 -51.2 -15.6 -52 Z', INK)
			break
	}
	if (k.pony) shape(c, ellipse(-12.6, -66.4, 2.6, 3.4), ACCENT, 1.6)

	if (k.hat === 'beanie') {
		shape(c, 'M -15.8 -62.6 C -16.8 -77 -6 -86.4 4.6 -86.4 C 16 -86.4 24.4 -78 23.6 -64.4 Z', ACCENT)
		shape(c, 'M -16.4 -66.8 C -2 -69.6 10 -69.8 24 -67.8 L 23.6 -62.6 C 10 -64.8 -2 -64.6 -16 -62.2 Z', '#b53a18', 1.7)
		line(c, 'M -11 -67.6 l 0 4.4 M -5.6 -68.4 l 0 4.4 M 0 -68.8 l 0 4.4 M 5.6 -68.8 l 0 4.4 M 11.2 -68.6 l 0 4.4 M 16.8 -68.2 l 0 4.4', INK, 0.9)
	} else if (k.hat === 'cap') {
		shape(c, 'M 17.6 -67 C 24.4 -68.4 31 -67 33 -64 C 28 -62.2 22 -62.4 17.6 -63.6 Z', INK, 1.4)
		shape(c, 'M -15.6 -63.6 C -16.2 -77 -6.4 -84.8 4.4 -84.8 C 15.6 -84.8 22.6 -77.4 22.2 -65.6 Z', INK, 1.4)
		line(c, 'M 4.6 -84 C 3.8 -78 3.8 -71 4.6 -66', '#5b5e66', 1)
		shape(c, ellipse(4.4, -85.4, 1.8, 1.1), INK, 0)
	} else if (k.hat === 'phones') {
		line(c, 'M -10 -62 C -12.4 -80 4 -88.4 14.6 -84 C 21 -81.4 24 -74.4 23.2 -66', INK, 3)
		shape(c, 'M -9.6 -66.2 C -15.6 -66.6 -16.6 -52.4 -9.6 -52 C -6.6 -51.8 -5.4 -65.8 -9.6 -66.2 Z', ACCENT, 1.8)
	}
}

const face = (k: Look) => (c: Ctx) => {
	shape(c, ellipse(10, -56.8, 1.6, 2.4), INK, 0)
	shape(c, ellipse(17, -57.2, 1.6, 2.4), INK, 0)
	if (k.glasses) {
		line(c, `${ellipse(10, -56.8, 3.9, 3.9)} ${ellipse(17.2, -57.2, 3.6, 3.9)} M 13.9 -57.2 L 13.6 -57.2`, INK, 1.2)
		line(c, 'M 6.1 -57 L 2 -58.6', INK, 1.2)
	}
}

const pony = () => (c: Ctx) =>
	shape(c, 'M -11.2 -68.6 C -18 -68.4 -21.6 -61 -21 -53.6 C -20.6 -48.4 -18.4 -45.2 -16.2 -43.4 C -16 -47 -15.6 -51.6 -15 -55.4 C -14.4 -59.6 -12.6 -63.2 -10.2 -64.8 Z', INK)
const tuft = () => (c: Ctx) => line(c, 'M 4 -78.6 C 3.4 -83 6.6 -86.6 10.4 -85.4', INK, 1.8)
const pompom = () => (c: Ctx) => shape(c, ellipse(4.6, -88.4, 3.6, 3.4), ACCENT, 1.7)

function character(k: Look): Rig {
	const layers: Layer[] = [
		{ bones: ['spine', 'upperF', 'foreF', 'handF'], draw: arm(k, -2.6, true), cell: 1.2 },
		{ bones: ['pelvis', 'thighF', 'shinF', 'footF', 'heelF'], draw: leg(k, -2.2, true), cell: 1.2 },
		{ bones: ['pelvis', 'thighN', 'shinN', 'footN', 'heelN'], draw: leg(k, 2.2, false), cell: 1.2 },
		{ bones: ['pelvis', 'spine'], draw: body(k), cell: 1.6 },
	]
	if (k.pony) layers.push({ bones: ['head', 'bit1', 'bit2', 'bit3'], draw: pony(), cell: 1.2 })
	layers.push({ bones: ['head'], draw: head(k) }, { bones: ['face'], draw: face(k) })
	if (k.tuft) layers.push({ bones: ['head', 'tuft'], draw: tuft(), cell: 1 })
	if (k.pompom) layers.push({ bones: ['tuft'], draw: pompom() })
	layers.push({ bones: ['spine', 'upperN', 'foreN', 'handN'], draw: arm(k, 3.6, false), cell: 1.2 })
	return { view: [-40, -96, 40, 4], bones: B, layers }
}

// ---------- the walk ----------

/** Where a foot is at point p of its cycle: on the ground it slides back as fast as the body goes forward. */
function foot(p: number, s: number, lift: number, toe: number, heel: number) {
	let x: number
	let y: number
	let a: number
	if (p < STANCE) {
		const t = p / STANCE
		x = s / 2 - s * t
		y = 0
		a = -16 * (1 - t) ** 6 + 24 * t ** 6 // heel down as it lands, heel up as it pushes off
	} else {
		const t = (p - STANCE) / (1 - STANCE)
		x = -s / 2 + s * (0.5 - 0.5 * Math.cos(PI * t))
		y = -lift * Math.sin(PI * t ** 0.75)
		a = 24 * (1 - t) ** 2 - 16 * t ** 3
	}
	a *= s > 0.01 ? 1 : 0
	y -= a > 0 ? Math.sin(a * DEG) * toe : Math.sin(-a * DEG) * heel
	return { x, y, a }
}

function ik(hx: number, hy: number, tx: number, ty: number, l1: number, l2: number) {
	let dx = tx - hx
	let dy = ty - hy
	let d = Math.hypot(dx, dy)
	const reach = l1 + l2 - 0.05
	if (d > reach) {
		dx *= reach / d
		dy *= reach / d
		d = reach
	}
	d = Math.max(d, 0.001)
	const open = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1))
	const k = Math.atan2(dy, dx) - open // knee forward
	return [hx, hy, hx + l1 * Math.cos(k), hy + l1 * Math.sin(k), hx + dx, hy + dy]
}

/** A rest bone carried by its parent: the parent's turn since rest, plus an offset in the parent's frame. */
function carry(pr: BoneRest, pp: BonePose, cr: BoneRest, dx = 0, dy = 0): BonePose {
	const d = pp.a - pr.a
	const c = Math.cos(d)
	const s = Math.sin(d)
	const ox = cr.x - pr.x + dx
	const oy = cr.y - pr.y + dy
	return { x: pp.x + ox * c - oy * s, y: pp.y + ox * s + oy * c, a: cr.a + d }
}

class Spring {
	a = 0
	v = 0
	step(target: number, force: number, dt: number, k: number, c: number) {
		if (dt <= 0) return this.a
		this.v += (k * (target - this.a) - c * this.v + force) * dt
		this.a += this.v * dt
		return this.a
	}
}

function poser(k: Look) {
	return () => {
		const chain = [new Spring(), new Spring(), new Spring()]
		const nodSpring = new Spring()
		let lastY = Number.NaN
		let lastV = 0
		return (st: State): Pose => {
			const g = st.gait
			const s = STRIDE * g
			const lift = LIFT * g
			const ph = st.phase
			const breathe = (1 - g) * 0.22 * Math.sin((st.time * TAU) / 3.4)
			const mid = (BOB[0] + BOB[1]) / 2
			const amp = (BOB[0] - BOB[1]) / 2
			const wave = Math.cos(2 * TAU * (ph - 0.04)) // 1 as a foot lands, -1 as the legs pass
			const hipY = STAND + (mid + amp * wave - STAND) * g + breathe

			// how hard the body is bouncing, for the springy bits
			let acc = 0
			if (st.dt > 0) {
				if (!Number.isNaN(lastY)) {
					const v = (hipY - lastY) / st.dt
					acc = clamp((v - lastV) / st.dt, -300, 300)
					lastV = v
				}
				lastY = hipY
			}

			const P: Pose = {}
			P.pelvis = { x: 0, y: hipY, a: -PI / 2 + g * 2.5 * DEG * Math.sin(2 * TAU * (ph - 0.1)) }
			const sj = { x: 6 * Math.cos(P.pelvis.a), y: hipY + 6 * Math.sin(P.pelvis.a) }
			const lean = (g * (4 + 2 * Math.sin(2 * TAU * (ph - 0.12))) + (1 - g) * 0.8 * Math.sin((st.time * TAU) / 5.2)) * DEG
			// the body squashes a little as each foot lands and stretches as it rises
			const squash = 1 - 0.05 * g * Math.max(0, Math.cos(2 * TAU * (ph - 0.07)))
			P.spine = { x: sj.x, y: sj.y, a: B.spine.a + lean, sx: squash }
			const top = { x: sj.x + B.spine.len * squash * Math.cos(P.spine.a), y: sj.y + B.spine.len * squash * Math.sin(P.spine.a) }
			// the big head lags the bounce a little, and tips toward you when it looks at you
			const nod = nodSpring.step(0, acc * 0.01, st.dt, 160, 12)
			P.head = { x: top.x, y: top.y, a: -PI / 2 + lean * 0.3 + nod * DEG - st.look * 6 * DEG + st.wave * 4 * DEG }
			P.face = { ...carry(B.head, P.head, B.face, -3.4 * st.look, 0.3 * st.look), sy: st.blink }

			for (const [side, hx, p] of [
				['N', 2.2, ph],
				['F', -2.2, (ph + 0.5) % 1],
			] as const) {
				const f = foot(p, s, lift, 6, 3.4)
				const [x0, y0, kx, ky, ax, ay] = ik(hx, hipY, hx + f.x, -ANKLE + f.y, THIGH, SHIN)
				P[`thigh${side}`] = { x: x0, y: y0, a: Math.atan2(ky - y0, kx - x0) }
				P[`shin${side}`] = { x: kx, y: ky, a: Math.atan2(ay - ky, ax - kx) }
				P[`foot${side}`] = { x: ax, y: ay, a: f.a * DEG }
				P[`heel${side}`] = { x: ax, y: ay, a: f.a * DEG + PI }
			}

			for (const [side, p, rest] of [
				['N', ph, -4],
				['F', (ph + 0.5) % 1, -8],
			] as const) {
				const sh = carry(B.spine, P.spine, B[`upper${side}`])
				const swing = -SWING * g * Math.cos(TAU * (p - 0.06)) + rest * (1 - g) + (1 - g) * 2 * Math.sin((st.time * TAU) / 3.4)
				let ua = PI / 2 - swing * DEG
				let fa = ua - (12 + 0.5 * Math.max(0, swing)) * DEG
				if (side === 'N' && st.wave > 0) {
					// a small wave in front of the chest (the head is too big to wave beside): the upper arm
					// forward, the forearm up, the hand rocking from the elbow
					const w = st.wave
					const rock = Math.sin(st.time * TAU * 2.4) * 24 * DEG
					ua += (12 * DEG - ua) * w
					fa += (-72 * DEG + rock - fa) * w
				}
				const ex = sh.x + B.upperN.len * Math.cos(ua)
				const ey = sh.y + B.upperN.len * Math.sin(ua)
				const wx = ex + B.foreN.len * Math.cos(fa)
				const wy = ey + B.foreN.len * Math.sin(fa)
				P[`upper${side}`] = { x: sh.x, y: sh.y, a: ua }
				P[`fore${side}`] = { x: ex, y: ey, a: fa }
				P[`hand${side}`] = { x: wx, y: wy, a: fa }
			}

			const turned = P.head.a - B.head.a
			if (k.pony) {
				// the ponytail: three springs, swung back by the walk and bounced by the steps
				let j = carry(B.head, P.head, B.bit1)
				let bend = 0
				for (let i = 0; i < 3; i++) {
					bend += chain[i].step(g * (0.14 + i * 0.06), acc * 0.004 * (i + 1), st.dt, 120 - i * 25, 6)
					const r = B[`bit${i + 1}`]
					const a = r.a + turned + bend
					P[`bit${i + 1}`] = { x: j.x, y: j.y, a }
					j = { x: j.x + r.len * Math.cos(a), y: j.y + r.len * Math.sin(a), a }
				}
			}
			if (k.tuft || k.pompom) {
				const t = chain[0].step(-g * 0.12, acc * 0.006, st.dt, 140, 7)
				P.tuft = { ...carry(B.head, P.head, B.tuft), a: B.tuft.a + turned + t }
			}
			return P
		}
	}
}

// ---------- the cast ----------

const looks: { id: string; name: string; note: string; k: Look }[] = [
	{ id: 'beanie', name: 'ニット帽', note: '白いセーターに黒いパンツ。朱色のニット帽のぽんぽんが、歩くたびにゆれる。', k: { hair: 'side', hat: 'beanie', top: 'sweater', bottom: 'pants', pompom: true } },
	{ id: 'pony', name: 'ポニーテール', note: '白いTシャツ。朱色のゴムでまとめたポニーテールが、歩くたびに後ろへなびく。', k: { hair: 'side', top: 'tee', bottom: 'pants', pony: true } },
	{ id: 'glasses', name: 'メガネ', note: 'ボブに丸メガネ。朱色のカーディガン。', k: { hair: 'bob', top: 'cardigan', bottom: 'pants', glasses: true } },
	{ id: 'backpack', name: 'リュック', note: 'つんつん頭とはねた毛。白いTシャツに黒い半ズボン、朱色のリュック。', k: { hair: 'spiky', top: 'tee', bottom: 'shorts', pack: true, tuft: true } },
	{ id: 'cap', name: 'キャップ', note: '黒いキャップにボーダーの長袖。', k: { hair: 'bowl', hat: 'cap', top: 'stripe', bottom: 'pants' } },
	{ id: 'phones', name: 'ヘッドホン', note: 'おかっぱに朱色のヘッドホン。白いパーカー。', k: { hair: 'bowl', hat: 'phones', top: 'hoodie', bottom: 'pants' } },
]

export const CAST: Cast[] = looks.map(({ id, name, note, k }) => ({
	id,
	name,
	note,
	rig: character(k),
	px: 0.5,
	stride: STRIDE,
	cycle: CYCLE,
	stance: STANCE,
	poser: poser(k),
}))
