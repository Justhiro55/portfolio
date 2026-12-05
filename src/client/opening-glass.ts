// Opening pattern "glass": a hand-drawn cursive "hello" written as a clear liquid-glass stroke on a plain page
// (three.js). Clear glass on white has almost nothing to show, so it is drawn by light, after Apple's notes on
// Liquid Glass: lights that move around the glass and trace its edges, highlights that follow the pointer, a light
// shadow with brighter light gathered inside it, and an exit where the glass stops bending light instead of fading.
// The cursive path is original, drawn for this site.

import {
	CanvasTexture,
	CatmullRomCurve3,
	Color,
	DataTexture,
	EquirectangularReflectionMapping,
	FloatType,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	NoToneMapping,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	RGBAFormat,
	Scene,
	SphereGeometry,
	SRGBColorSpace,
	TubeGeometry,
	Vector3,
	WebGLRenderer,
} from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import type { Ctx, Finish } from './opening'

// one continuous stroke, in a 520 × 240 box
export const HELLO_PATH = `M 28 182 C 58 182, 88 150, 104 112 C 118 80, 124 46, 112 34 C 100 24, 84 40, 82 76 C 80 112, 80 150, 80 184
 C 82 150, 96 118, 120 116 C 140 114, 146 134, 146 152 C 146 168, 148 182, 162 184 C 182 186, 198 166, 210 150
 C 220 138, 232 132, 238 124 C 246 112, 238 100, 226 104 C 210 110, 204 140, 210 164 C 216 184, 240 188, 258 176
 C 276 164, 290 130, 300 96 C 310 62, 312 30, 298 28 C 284 26, 278 56, 278 96 C 278 136, 280 170, 292 182
 C 304 192, 322 182, 334 160 C 348 130, 356 96, 360 70 C 364 42, 360 26, 348 28 C 334 30, 330 60, 330 100
 C 330 140, 334 172, 346 182 C 360 192, 380 180, 392 162 C 402 146, 410 128, 428 120 C 448 112, 466 128, 462 152
 C 458 176, 436 190, 418 186 C 400 182, 396 160, 408 140 C 418 124, 438 118, 452 126 C 466 134, 476 132, 496 118`
const BOX = { w: 520, h: 240, cx: 262, cy: 108 }
const STROKE = 26 // stroke width in path units

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const smooth = (a: number, b: number, x: number) => {
	const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
	return t * t * (3 - 2 * t)
}
// 1 inside [a, b], easing to 0 over `soft` outside it
const window1 = (a: number, b: number, soft: number, x: number) => smooth(a - soft, a, x) * (1 - smooth(b, b + soft, x))
const angleGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

// The room the glass reflects, painted straight into an HDR panorama (grey only, linear light).
// Where each part shows up on a round glass stroke follows from the mirror angle: a point on the stroke that
// turns θ away from the viewer reflects the direction 180° − 2θ away from "straight behind the word".
//   0–9° behind      → the very edge of each stroke: black, a crisp outline
//   13–21° behind    → just inside the edge: short bright arcs, the rim light that traces the outline
//   behind, sides    → the band along the edges: a grey sky over a dark floor with a sharp horizon between them
//                      (the line that makes a glass rod look like glass), and two tall strip lights for streaks
//   in front, above  → the face of the stroke: the room in the page's own lightness, so the glass stays clear
// Turning this room around the view axis moves the arcs and streaks around every stroke.
function studio(dark: boolean): DataTexture {
	const W = 1024
	const H = 512
	const data = new Float32Array(W * H * 4)
	const deg = 180 / Math.PI
	for (let j = 0; j < H; j++) {
		const lat = ((j + 0.5) / H - 0.5) * Math.PI
		for (let i = 0; i < W; i++) {
			const lon = ((i + 0.5) / W - 0.5) * 2 * Math.PI
			const x = Math.cos(lat) * Math.cos(lon)
			const y = Math.sin(lat)
			const z = Math.cos(lat) * Math.sin(lon)
			const behind = Math.acos(Math.max(-1, Math.min(1, -z))) * deg // 0 = straight behind the word
			const around = Math.atan2(y, x) * deg // around the view axis, 90 = up
			const front = dark ? 0.035 + 0.03 * y : 0.8 + 0.16 * y
			let v = front
			if (behind < 100) {
				const sky = 0.1 + 0.25 * Math.max(0, y)
				const floor = 0.012
				v = y > 0.02 ? sky : y < -0.02 ? floor : floor + (sky - floor) * smooth(-0.02, 0.02, y)
				v *= smooth(4, 9, behind) // the outline
				const arcs = 9 * smooth(60, 0, angleGap(around, 115)) + 4 * smooth(40, 0, angleGap(around, -60))
				v += arcs * window1(13, 21, 1.5, behind)
				v += 3 * window1(0.6, 0.7, 0.02, Math.abs(x)) * window1(-0.45, 0.55, 0.08, y) // strip lights
				v += (front - v) * smooth(78, 100, behind) // into the light room toward the front
			}
			v += 8 * smooth(0.8, 0.9, y) * smooth(-0.3, 0.1, z) // softbox overhead: the long highlight on top
			v += 30 * smooth(0.985, 0.995, -0.45 * x + 0.5 * y + 0.74 * z) // small key light, front left: glints
			const k = (j * W + i) * 4
			data[k] = data[k + 1] = data[k + 2] = v
			data[k + 3] = 1
		}
	}
	const tex = new DataTexture(data, W, H, RGBAFormat, FloatType)
	tex.mapping = EquirectangularReflectionMapping
	tex.needsUpdate = true
	return tex
}

const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp01 = (t: number) => Math.max(0, Math.min(1, t))

export async function glass({ root, el, wait, reveal }: Ctx): Promise<Finish> {
	const W = innerWidth
	const H = innerHeight
	const canvas = el('canvas', 'op-canvas', root)
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
	renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
	renderer.setSize(W, H, false)
	renderer.toneMapping = NoToneMapping // white stays white, also when seen through the glass
	renderer.outputColorSpace = SRGBColorSpace

	const pageColor = css('--bg') || '#ffffff'
	const scene = new Scene()
	scene.background = new Color(pageColor)
	const camera = new PerspectiveCamera(22, W / H, 0.1, 100)
	const dist = 12
	camera.position.set(0, 0, dist)

	const pmrem = new PMREMGenerator(renderer)
	const room = studio(new Color(pageColor).getHSL({ h: 0, s: 0, l: 0 }).l < 0.5)
	const env = pmrem.fromEquirectangular(room).texture
	room.dispose()
	scene.environment = env

	// size: the word spans about 62% of the width (84% on phones), in world units at z = 0
	const viewH = 2 * dist * Math.tan((camera.fov * Math.PI) / 360)
	const viewW = viewH * camera.aspect
	const scale = Math.min(viewW * (W < 640 ? 0.84 : 0.62), viewH * 1.25) / BOX.w

	// the stroke as points along its length, then a round glass tube through them
	const shapePath = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${HELLO_PATH}"/></svg>`).paths[0]
	const flat = shapePath.subPaths[0].getSpacedPoints(1400)
	const points = flat.map((p) => new Vector3((p.x - BOX.cx) * scale, -(p.y - BOX.cy) * scale, 0))
	const curve = new CatmullRomCurve3(points, false, 'centripetal')
	const SEGMENTS = 1400
	const RADIAL = 32
	const radius = (STROKE / 2) * scale
	const tube = new TubeGeometry(curve, SEGMENTS, radius, RADIAL, false)

	const THICKNESS = radius * 2.4
	const material = new MeshPhysicalMaterial({
		color: 0xffffff,
		metalness: 0,
		roughness: 0.02,
		transmission: 1,
		thickness: THICKNESS,
		ior: 1.5,
		dispersion: 0.6,
		clearcoat: 1,
		clearcoatRoughness: 0.02,
		attenuationColor: new Color('#f7f8fa'),
		attenuationDistance: radius * 14,
		envMapIntensity: 1,
	})

	// Light that enters near the edge of a round glass rod bends so far that it reflects inside and shows the
	// room instead of the page behind. So along the edges, swap what is seen through the glass for the room as
	// reflected there: a dark band with the moving rim light and streaks in it. `rod` scales this (0 = flat).
	const ROD = 0.72
	const rod = { value: ROD }
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uRod = rod
		shader.fragmentShader = `uniform float uRod;\n${shader.fragmentShader}`.replace(
			'#include <transmission_fragment>',
			`#include <transmission_fragment>
			#if defined( USE_TRANSMISSION ) && defined( USE_ENVMAP )
			{
				float ndv = saturate( dot( normal, geometryViewDir ) );
				float band = 1.0 - smoothstep( 0.5, 1.0, ndv ); // the outer third of each side
				vec3 inside = getIBLRadiance( geometryViewDir, normal, 0.05 );
				totalDiffuse = mix( totalDiffuse, inside, band * uRod );
			}
			#endif`,
		)
	}
	material.customProgramCacheKey = () => 'glass-rod'

	const word = new Group()
	scene.add(word)
	word.add(new Mesh(tube, material))
	// round ends: one where the pen starts, one that rides along with the pen
	const capGeo = new SphereGeometry(radius, RADIAL, 16)
	const startCap = new Mesh(capGeo, material)
	startCap.position.copy(points[0])
	const tip = new Mesh(capGeo, material)
	word.add(startCap, tip)
	// where the pen turns straight back (the foot of the h), the tube folds flat; a ball there keeps it round
	const joints: { mesh: Mesh; at: number }[] = []
	for (let i = 1; i < points.length - 1; i++) {
		const a = points[i].clone().sub(points[i - 1])
		const b = points[i + 1].clone().sub(points[i])
		if (a.angleTo(b) < Math.PI / 2 || (joints.length && i - joints[joints.length - 1].at * (points.length - 1) < 10)) continue
		const mesh = new Mesh(capGeo, material)
		mesh.position.copy(points[i])
		word.add(mesh)
		joints.push({ mesh, at: i / (points.length - 1) })
	}

	// The page behind the glass: an opaque plane in the page colour with the shadow drawn on it in 2D, written
	// along with the stroke. Being opaque, the glass refracts it, so the shadow shows bent inside the strokes.
	// It covers 3 × 3 word boxes at 1 px per path unit; past its edges the plain background has the same colour.
	const shadowCanvas = document.createElement('canvas')
	const SW = BOX.w * 3
	const SH = BOX.h * 3
	shadowCanvas.width = SW
	shadowCanvas.height = SH
	const sctx = shadowCanvas.getContext('2d')!
	const shape = new Path2D(HELLO_PATH)
	let pathLength = 0
	for (let i = 1; i < flat.length; i++) pathLength += flat[i].distanceTo(flat[i - 1])
	const shadowTex = new CanvasTexture(shadowCanvas)
	shadowTex.colorSpace = SRGBColorSpace
	const depth = radius * 5
	const grow = (dist + depth) / dist // so the shadow plane lines up under the glass despite perspective
	const shadowPlane = new Mesh(
		new PlaneGeometry(BOX.w * 3 * scale * grow, BOX.h * 3 * scale * grow),
		new MeshBasicMaterial({ map: shadowTex, toneMapped: false }),
	)
	shadowPlane.position.set(0, 0, -depth)
	word.add(shadowPlane)
	const drawShadow = (p: number, strength: number) => {
		sctx.fillStyle = pageColor
		sctx.fillRect(0, 0, SW, SH)
		shadowTex.needsUpdate = true
		if (p <= 0 || strength <= 0) return
		sctx.save()
		sctx.translate(BOX.w * 1.5 - BOX.cx, BOX.h * 1.5 - BOX.cy) // word box centre → canvas centre
		sctx.lineCap = 'round'
		sctx.lineJoin = 'round'
		sctx.setLineDash([pathLength * p, pathLength * 2])
		sctx.globalAlpha = strength
		// a light shadow (it is over a plain light page), below the light
		sctx.filter = 'blur(12px)'
		sctx.strokeStyle = 'rgba(20, 24, 32, 0.12)'
		sctx.lineWidth = STROKE * 1.2
		sctx.translate(4, 24)
		sctx.stroke(shape)
		// the light the rod gathers and lets through: a brighter line inside its own shadow
		sctx.filter = 'blur(3px)'
		sctx.globalAlpha = 0.85 * strength
		sctx.strokeStyle = pageColor
		sctx.lineWidth = STROKE * 0.26
		sctx.translate(0, -3)
		sctx.stroke(shape)
		sctx.restore()
	}

	// highlights follow the pointer a little, as if the lights were aware of where you are
	const pointer = { x: 0, y: 0, sx: 0, sy: 0 }
	const onMove = (e: PointerEvent) => {
		pointer.x = e.clientX / W - 0.5
		pointer.y = e.clientY / H - 0.5
	}
	addEventListener('pointermove', onMove, { passive: true })

	// timeline (seconds): write, linger while the lights travel around the glass, then the glass lets go of the
	// light (stops bending it, highlights dim) and is gone into the page
	const START = 0.25
	const WRITE = 2.5
	const HOLD = 1.0
	const LEAVE = 0.8
	const t0 = performance.now()
	// ?t=1.8 freezes the animation at that second (for checking the look on slow machines)
	const frozen = Number(new URLSearchParams(location.search).get('t'))
	let raf = 0
	let revealed = false
	let lastP = -1
	let lastLeave = -1

	const frame = (now: number) => {
		const t = frozen > 0 ? frozen : (now - t0) / 1000
		const p = easeInOutSine(clamp01((t - START) / WRITE))
		const linger = easeInOut(clamp01((t - START - WRITE) / HOLD))
		const leave = easeInOut(clamp01((t - START - WRITE - HOLD) / LEAVE))

		// write: show the tube up to p, and move the pen tip there
		const upto = Math.max(1, Math.floor(p * SEGMENTS))
		tube.setDrawRange(0, upto * RADIAL * 6)
		tip.position.copy(curve.getPointAt(Math.min(1, upto / SEGMENTS)))
		tip.visible = p > 0
		startCap.visible = p > 0
		for (const j of joints) j.mesh.visible = upto / SEGMENTS >= j.at
		if (Math.abs(p - lastP) > 0.002 || (p === 1 && lastP !== 1) || Math.abs(leave - lastLeave) > 0.01) {
			drawShadow(p, 1 - leave)
			lastP = p
			lastLeave = leave
		}

		// the lights travel around the glass the whole time, a longer sweep once it's written
		pointer.sx += (pointer.x - pointer.sx) * 0.06
		pointer.sy += (pointer.y - pointer.sy) * 0.06
		const travel = Math.min(t, START + WRITE + HOLD + LEAVE)
		scene.environmentRotation.z = -0.9 + 0.22 * travel + 1.1 * linger + pointer.sx * 1.4
		scene.environmentRotation.x = 0.08 * Math.sin(t * 0.9) + pointer.sy * 0.5
		scene.environmentRotation.y = pointer.sx * 0.4
		word.rotation.x = -0.1 * linger + 0.025 * Math.sin(t * 1.2) + pointer.sy * 0.08
		word.rotation.y = 0.08 * linger - 0.04 + pointer.sx * 0.1
		word.position.y = 0.04 * Math.sin(t * 1.4) + 0.25 * leave

		// leaving: the glass stops bending light and the highlights dim, so it melts into the page
		rod.value = ROD * (1 - leave)
		material.ior = 1.5 - 0.5 * leave
		material.thickness = THICKNESS * (1 - leave)
		material.envMapIntensity = 1 - leave
		material.clearcoat = Math.max(0.001, 1 - leave) // stays above 0 so the shader isn't rebuilt
		canvas.style.opacity = String(1 - smooth(0.6, 1, leave))

		if (!revealed && t > START + WRITE + HOLD + LEAVE * 0.4) {
			revealed = true
			reveal()
		}
		renderer.render(scene, camera)
		raf = requestAnimationFrame(frame)
	}
	canvas.style.opacity = '1'
	raf = requestAnimationFrame(frame)

	const total = frozen > 0 ? 600_000 : (START + WRITE + HOLD + LEAVE) * 1000
	try {
		await wait(total)
	} finally {
		removeEventListener('pointermove', onMove)
		// stop drawing once the opening ends (or is skipped)
		setTimeout(() => {
			cancelAnimationFrame(raf)
			tube.dispose()
			capGeo.dispose()
			material.dispose()
			shadowTex.dispose()
			env.dispose()
			pmrem.dispose()
			renderer.dispose()
		}, 600)
	}
	return 'fade'
}
