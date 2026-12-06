// Puppet warp: a flat illustration bent like a puppet, in WebGL.
// The character is drawn once, in a rest pose, as a few layers (far arm, far leg, near leg, body, head, near
// arm…). Each layer gets a fine triangle mesh over its drawing, and every vertex is tied to the layer's bones
// (pins) by how close it is to each of them, so a joint bends softly across the cloth around it instead of
// breaking at a hinge. Each frame the bones are posed and every vertex follows its bones by those weights
// (linear blend skinning); the layers are drawn back to front in one call.
// Units: y points down, the ground is y = 0, the character faces +x.

export type BoneRest = { x: number; y: number; a: number; len: number } // joint, direction (radians), length
export type BonePose = { x: number; y: number; a: number; sx?: number; sy?: number }
export type Pose = Record<string, BonePose>

export type Layer = {
	bones: string[] // one bone: the layer moves rigidly with it
	draw: (c: CanvasRenderingContext2D) => void // in rest pose, in character units
	cell?: number // mesh cell size (units)
	falloff?: number // how sharply a vertex prefers its nearest bone
}

export type Rig = {
	view: [number, number, number, number] // x0, y0, x1, y1 in units; x0 = -x1 so the figure can flip about x = 0
	bones: Record<string, BoneRest>
	layers: Layer[]
}

const TEX = 4 // texture pixels per unit

const VS = `#version 300 es
in vec2 aPos;
in vec2 aUv;
uniform vec4 uView; // scale x, scale y, offset x, offset y
out vec2 vUv;
void main() {
	vUv = aUv;
	gl_Position = vec4(aPos * uView.xy + uView.zw, 0.0, 1.0);
}`

const FS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
out vec4 color;
void main() {
	color = texture(uTex, vUv);
}`

type Influence = { bone: string; w: number; ux: number; uy: number }

function segDist(px: number, py: number, b: BoneRest) {
	const ex = Math.cos(b.a) * b.len
	const ey = Math.sin(b.a) * b.len
	const t = Math.max(0, Math.min(1, ((px - b.x) * ex + (py - b.y) * ey) / (ex * ex + ey * ey || 1)))
	return Math.hypot(px - (b.x + ex * t), py - (b.y + ey * t))
}

export class Puppet {
	readonly ok: boolean
	private gl!: WebGL2RenderingContext
	private pos!: Float32Array
	private infl: Influence[][] = []
	private posBuf!: WebGLBuffer
	private uView!: WebGLUniformLocation
	private count = 0
	private rig: Rig

	constructor(
		readonly canvas: HTMLCanvasElement,
		rig: Rig,
		readonly px: number, // CSS px per unit
		private halo: string | null = null, // a light edge round each part, so dark parts show on a dark page
	) {
		this.rig = rig
		const [x0, y0, x1, y1] = rig.view
		const dpr = Math.min(2, devicePixelRatio || 1)
		canvas.style.width = `${(x1 - x0) * px}px`
		canvas.style.height = `${(y1 - y0) * px}px`
		canvas.width = Math.round((x1 - x0) * px * dpr)
		canvas.height = Math.round((y1 - y0) * px * dpr)
		const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true })
		this.ok = !!gl
		if (!gl) return
		this.gl = gl
		this.build()
	}

	private build() {
		const { gl, rig } = this
		const [x0, y0, x1, y1] = rig.view
		const W = Math.ceil((x1 - x0) * TEX)
		const H = Math.ceil((y1 - y0) * TEX)

		// draw each layer on its own canvas, then pack the drawn parts into one texture, one under another
		const parts = rig.layers.map((layer) => {
			const cv = document.createElement('canvas')
			cv.width = W
			cv.height = H
			const c = cv.getContext('2d', { willReadFrequently: true })!
			c.setTransform(TEX, 0, 0, TEX, -x0 * TEX, -y0 * TEX)
			c.lineJoin = 'round'
			c.lineCap = 'round'
			layer.draw(c)
			if (this.halo) {
				// stamp the part in a ring of offsets, colour that, and put the part back on top
				const h = document.createElement('canvas')
				h.width = W
				h.height = H
				const hc = h.getContext('2d')!
				const r = 1.1 * TEX
				for (let i = 0; i < 12; i++) hc.drawImage(cv, Math.cos((i / 12) * Math.PI * 2) * r, Math.sin((i / 12) * Math.PI * 2) * r)
				hc.globalCompositeOperation = 'source-in'
				hc.fillStyle = this.halo
				hc.fillRect(0, 0, W, H)
				hc.globalCompositeOperation = 'source-over'
				hc.drawImage(cv, 0, 0)
				c.setTransform(1, 0, 0, 1, 0, 0)
				c.clearRect(0, 0, W, H)
				c.drawImage(h, 0, 0)
			}
			const data = c.getImageData(0, 0, W, H).data
			let bx0 = W
			let by0 = H
			let bx1 = 0
			let by1 = 0
			for (let y = 0; y < H; y++)
				for (let x = 0; x < W; x++)
					if (data[(y * W + x) * 4 + 3] > 0) {
						if (x < bx0) bx0 = x
						if (x > bx1) bx1 = x
						if (y < by0) by0 = y
						if (y > by1) by1 = y
					}
			if (bx1 < bx0) return null
			bx0 = Math.max(0, bx0 - 2)
			by0 = Math.max(0, by0 - 2)
			bx1 = Math.min(W - 1, bx1 + 2)
			by1 = Math.min(H - 1, by1 + 2)
			return { layer, cv, data, bx0, by0, bw: bx1 - bx0 + 1, bh: by1 - by0 + 1, row: 0 }
		})
		const live = parts.filter((p) => p !== null)
		const AW = Math.max(...live.map((p) => p.bw))
		let AH = 0
		for (const p of live) {
			p.row = AH
			AH += p.bh + 2
		}
		const atlas = document.createElement('canvas')
		atlas.width = AW
		atlas.height = AH
		const ac = atlas.getContext('2d')!
		for (const p of live) ac.drawImage(p.cv, p.bx0, p.by0, p.bw, p.bh, 0, p.row, p.bw, p.bh)

		// a mesh for each layer: cells over its drawing, each vertex weighted to the layer's bones
		const verts: number[] = []
		const uvs: number[] = []
		const idx: number[] = []
		const toUnit = (px: number, py: number) => [px / TEX + x0, py / TEX + y0]
		for (const p of live) {
			const { layer } = p
			const bones = layer.bones.map((id) => [id, rig.bones[id]] as const)
			const weigh = (ux: number, uy: number): Influence[] => {
				if (bones.length === 1) return [this.local(bones[0][0], bones[0][1], ux, uy, 1)]
				const k = layer.falloff ?? 4
				const raw = bones.map(([id, b]) => ({ id, b, w: 1 / (segDist(ux, uy, b) + 1) ** k }))
				const sum = raw.reduce((s, r) => s + r.w, 0)
				return raw.filter((r) => r.w / sum > 0.004).map((r) => this.local(r.id, r.b, ux, uy, r.w / sum))
			}
			const addVert = (px: number, py: number) => {
				const [ux, uy] = toUnit(px, py)
				verts.push(ux, uy)
				uvs.push((px - p.bx0) / AW, (py - p.by0 + p.row) / AH)
				this.infl.push(weigh(ux, uy))
				return verts.length / 2 - 1
			}
			if (layer.bones.length === 1) {
				// rigid: one quad
				const a = addVert(p.bx0, p.by0)
				const b = addVert(p.bx0 + p.bw, p.by0)
				const c = addVert(p.bx0 + p.bw, p.by0 + p.bh)
				const d = addVert(p.bx0, p.by0 + p.bh)
				idx.push(a, b, c, a, c, d)
				continue
			}
			const step = (layer.cell ?? 3) * TEX
			const nx = Math.ceil(p.bw / step)
			const ny = Math.ceil(p.bh / step)
			const node = new Map<number, number>()
			const at = (i: number, j: number) => {
				const key = j * (nx + 1) + i
				let v = node.get(key)
				if (v === undefined) {
					v = addVert(p.bx0 + Math.min(i * step, p.bw), p.by0 + Math.min(j * step, p.bh))
					node.set(key, v)
				}
				return v
			}
			const filled = (i: number, j: number) => {
				// any drawn pixel in the cell or right next to it
				const sx = Math.max(0, Math.floor(p.bx0 + i * step - 2))
				const sy = Math.max(0, Math.floor(p.by0 + j * step - 2))
				const ex = Math.min(W, Math.ceil(p.bx0 + (i + 1) * step + 2))
				const ey = Math.min(H, Math.ceil(p.by0 + (j + 1) * step + 2))
				for (let y = sy; y < ey; y++) for (let x = sx; x < ex; x++) if (p.data[(y * W + x) * 4 + 3] > 0) return true
				return false
			}
			for (let j = 0; j < ny; j++)
				for (let i = 0; i < nx; i++) {
					if (!filled(i, j)) continue
					const a = at(i, j)
					const b = at(i + 1, j)
					const c = at(i + 1, j + 1)
					const d = at(i, j + 1)
					idx.push(a, b, c, a, c, d)
				}
		}
		this.count = idx.length
		this.pos = new Float32Array(verts)

		const prog = gl.createProgram()!
		for (const [type, src] of [
			[gl.VERTEX_SHADER, VS],
			[gl.FRAGMENT_SHADER, FS],
		] as const) {
			const sh = gl.createShader(type)!
			gl.shaderSource(sh, src)
			gl.compileShader(sh)
			gl.attachShader(prog, sh)
		}
		gl.linkProgram(prog)
		gl.useProgram(prog)
		this.uView = gl.getUniformLocation(prog, 'uView')!

		const vao = gl.createVertexArray()
		gl.bindVertexArray(vao)
		this.posBuf = gl.createBuffer()!
		gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf)
		gl.bufferData(gl.ARRAY_BUFFER, this.pos, gl.DYNAMIC_DRAW)
		const aPos = gl.getAttribLocation(prog, 'aPos')
		gl.enableVertexAttribArray(aPos)
		gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
		const uvBuf = gl.createBuffer()
		gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf)
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW)
		const aUv = gl.getAttribLocation(prog, 'aUv')
		gl.enableVertexAttribArray(aUv)
		gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0)
		const ib = gl.createBuffer()
		gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib)
		gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW)

		const tex = gl.createTexture()
		gl.bindTexture(gl.TEXTURE_2D, tex)
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
		gl.generateMipmap(gl.TEXTURE_2D)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

		gl.enable(gl.BLEND)
		gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
		gl.viewport(0, 0, this.canvas.width, this.canvas.height)
	}

	/** A vertex in a bone's own frame, so the bone can carry it anywhere. */
	private local(bone: string, b: BoneRest, x: number, y: number, w: number): Influence {
		const c = Math.cos(-b.a)
		const s = Math.sin(-b.a)
		const dx = x - b.x
		const dy = y - b.y
		return { bone, w, ux: dx * c - dy * s, uy: dx * s + dy * c }
	}

	/**
	 * Draw the figure in a pose. flip scales x (1 facing right, -1 left); sy scales it up from the ground and dy
	 * lifts it (units, up is negative), for a hop or a squash.
	 */
	render(pose: Pose, flip = 1, sy = 1, dy = 0) {
		if (!this.ok) return
		const { gl, pos, infl } = this
		const cache: Record<string, [number, number, number, number, number, number]> = {}
		for (const id in pose) {
			const p = pose[id]
			cache[id] = [p.x, p.y, Math.cos(p.a), Math.sin(p.a), p.sx ?? 1, p.sy ?? 1]
		}
		for (let i = 0; i < infl.length; i++) {
			let x = 0
			let y = 0
			for (const f of infl[i]) {
				const t = cache[f.bone]
				if (!t) continue
				const lx = f.ux * t[4]
				const ly = f.uy * t[5]
				x += f.w * (t[0] + lx * t[2] - ly * t[3])
				y += f.w * (t[1] + lx * t[3] + ly * t[2])
			}
			pos[i * 2] = x
			pos[i * 2 + 1] = y
		}
		gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf)
		gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos)
		const [, y0, x1, y1] = this.rig.view
		const hh = (y1 - y0) / 2
		gl.uniform4f(this.uView, flip / x1, -sy / hh, 0, ((y0 + y1) / 2 - dy) / hh)
		gl.clearColor(0, 0, 0, 0)
		gl.clear(gl.COLOR_BUFFER_BIT)
		gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0)
	}

	destroy() {
		this.gl?.getExtension('WEBGL_lose_context')?.loseContext()
	}
}
