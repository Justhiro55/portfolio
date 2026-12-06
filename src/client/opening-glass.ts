// Opening pattern "glass": a hand-drawn cursive "hello" written as a clear liquid-glass stroke on a plain page
// (three.js). Clear glass on white has almost nothing to show, so it is drawn by light, after Apple's notes on
// Liquid Glass: lights that move around the glass and trace its edges, highlights that follow the pointer, and a
// light shadow with brighter light gathered inside it. At the end the glass crumbles into fine glass grains that
// rise and drift away.
// The cursive path is original, drawn for this site.

import {
	BufferGeometry,
	CanvasTexture,
	CatmullRomCurve3,
	Color,
	DataTexture,
	EquirectangularReflectionMapping,
	Float32BufferAttribute,
	FloatType,
	Group,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	NoToneMapping,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Points,
	RGBAFormat,
	Scene,
	ShaderMaterial,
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

// The dissolve: each point of the glass goes at its own moment, mostly in writing order (from the start of the h to
// the end of the o) and broken up by noise so it crumbles rather than wipes. The same field is worked out here (for
// where the grains start) and in the shader (for which bits of glass are gone), with an integer hash so both
// give the same numbers.
const hash3 = (x: number, y: number, z: number) => {
	let h = (Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801) ^ Math.imul(z, 2798796415)) >>> 0
	h = Math.imul(h ^ (h >>> 16), 2246822519) >>> 0
	h = (h ^ (h >>> 13)) >>> 0
	return h / 4294967295
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const valueNoise = (x: number, y: number, z: number) => {
	const ix = Math.floor(x)
	const iy = Math.floor(y)
	const iz = Math.floor(z)
	const s = (t: number) => t * t * (3 - 2 * t)
	const fx = s(x - ix)
	const fy = s(y - iy)
	const fz = s(z - iz)
	const plane = (z0: number) =>
		lerp(lerp(hash3(ix, iy, z0), hash3(ix + 1, iy, z0), fx), lerp(hash3(ix, iy + 1, z0), hash3(ix + 1, iy + 1, z0), fx), fy)
	return lerp(plane(iz), plane(iz + 1), fz)
}
// `along` is 0..1 along the stroke, p is in units of the stroke radius
const dissolveField = (along: number, x: number, y: number, z: number) => {
	const n = 0.75 * valueNoise(x * 0.35 + 1000, y * 0.35 + 1000, z * 0.35 + 1000) + 0.25 * valueNoise(x * 0.9 + 1000, y * 0.9 + 1000, z * 0.9 + 1000)
	return 0.6 * along + 0.4 * smooth(0.15, 0.85, n)
}
const DISSOLVE_GLSL = /* glsl */ `
float hash3( uvec3 v ) {
	uint h = ( v.x * 1597334673u ) ^ ( v.y * 3812015801u ) ^ ( v.z * 2798796415u );
	h = ( h ^ ( h >> 16u ) ) * 2246822519u;
	h ^= h >> 13u;
	return float( h ) / 4294967295.0;
}
float valueNoise( vec3 p ) {
	vec3 i = floor( p );
	vec3 f = p - i;
	f = f * f * ( 3.0 - 2.0 * f );
	uvec3 c = uvec3( i );
	return mix(
		mix( mix( hash3( c ), hash3( c + uvec3( 1, 0, 0 ) ), f.x ), mix( hash3( c + uvec3( 0, 1, 0 ) ), hash3( c + uvec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( hash3( c + uvec3( 0, 0, 1 ) ), hash3( c + uvec3( 1, 0, 1 ) ), f.x ), mix( hash3( c + uvec3( 0, 1, 1 ) ), hash3( c + uvec3( 1, 1, 1 ) ), f.x ), f.y ),
		f.z );
}
float dissolveField( float along, vec3 p ) {
	float n = 0.75 * valueNoise( p * 0.35 + 1000.0 ) + 0.25 * valueNoise( p * 0.9 + 1000.0 );
	return 0.6 * along + 0.4 * smoothstep( 0.15, 0.85, n );
}
`
// Just ahead of the dissolve the glass melts into the page (over this much of the field), so there is no hard edge.
const MELT = 0.16
const GRAIN_LIFE = 0.42 // how long a grain lives, in steps of the dissolve (which runs from 0 to 1 over the glass)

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

// The grains: tiny glass beads (a clear middle, a rim, a glint). Each lets go when the glass under it breaks and
// scatters outward in every direction (away from the glass it came from, mixed with a random direction), fast at
// first and then slowing, shrinking and fading until it is gone.
const grainShaders = {
	vertexShader: /* glsl */ `
		uniform float uCut;
		uniform float uSize;
		uniform float uRise;
		attribute float aField;
		attribute float aSeed;
		attribute vec3 aDir;
		varying float vAlpha;
		void main() {
			float age = ( uCut - aField ) / ${GRAIN_LIFE.toFixed(2)};
			if ( age <= 0.0 || age >= 1.0 ) {
				gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
				gl_PointSize = 0.0;
				vAlpha = 0.0;
				return;
			}
			float turn = aSeed * 81.68;
			vec2 random = vec2( cos( turn ), sin( turn ) );
			vec2 dir = normalize( ( length( aDir.xy ) > 0.05 ? normalize( aDir.xy ) : random ) + random * 0.9 );
			float ease = 1.0 - pow( 1.0 - age, 3.0 ); // leaves quickly, then drifts to a stop
			float reach = uRise * ( 0.35 + 0.9 * fract( aSeed * 7.31 ) );
			vec3 p = position + vec3( dir * reach, aDir.z * reach * 0.3 ) * ease;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
			gl_PointSize = uSize * ( 0.4 + 1.2 * pow( fract( aSeed * 3.17 ), 2.0 ) ) * mix( 1.0, 0.3, age ); // mostly small, a few larger
			vAlpha = smoothstep( 0.0, 0.12, age ) * pow( 1.0 - age, 1.4 );
		}`,
	fragmentShader: /* glsl */ `
		uniform vec3 uBody;
		uniform vec3 uRim;
		varying float vAlpha;
		void main() {
			vec2 c = gl_PointCoord * 2.0 - 1.0;
			float r = length( c );
			if ( r > 1.0 ) discard;
			float rim = smoothstep( 0.4, 0.9, r );
			float glint = 1.0 - smoothstep( 0.0, 0.45, length( c - vec2( -0.35, -0.35 ) ) );
			vec3 col = mix( mix( uBody, uRim, rim ), vec3( 1.0 ), glint * 0.85 );
			gl_FragColor = vec4( col, vAlpha * ( 1.0 - smoothstep( 0.85, 1.0, r ) ) * ( 0.75 + 0.25 * rim ) );
			#include <colorspace_fragment>
		}`,
}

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
	// how far along the stroke each vertex is (0..1), for the dissolve
	const along = (geo: BufferGeometry, at: (i: number) => number) => {
		const n = geo.attributes.position.count
		geo.setAttribute('along', new Float32BufferAttribute(Float32Array.from({ length: n }, (_, i) => at(i)), 1))
		return geo
	}
	along(tube, (i) => Math.floor(i / (RADIAL + 1)) / SEGMENTS)

	const material = new MeshPhysicalMaterial({
		color: 0xffffff,
		metalness: 0,
		roughness: 0.02,
		transmission: 1,
		thickness: radius * 2.4,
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
	const rod = { value: 0.72 }
	// the dissolve: glass with a field below `cut` is gone; just above it, a thin edge picks up a tint
	const dark = new Color(pageColor).getHSL({ h: 0, s: 0, l: 0 }).l < 0.5
	const cut = { value: -1 }
	const wordInverse = { value: new Matrix4() }
	const noiseScale = 1 / radius
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uRod = rod
		shader.uniforms.uCut = cut
		shader.uniforms.uWordInverse = wordInverse
		shader.uniforms.uPage = { value: new Color(pageColor) }
		shader.vertexShader = `attribute float along;\nvarying float vAlong;\n${shader.vertexShader}`.replace(
			'#include <begin_vertex>',
			'#include <begin_vertex>\n\tvAlong = along;',
		)
		shader.fragmentShader = `uniform float uRod;\nuniform float uCut;\nuniform mat4 uWordInverse;\nuniform vec3 uPage;\nvarying float vAlong;\n${DISSOLVE_GLSL}\n${shader.fragmentShader}`
			.replace(
				'#include <clipping_planes_fragment>',
				`#include <clipping_planes_fragment>
			float melt = 1.0;
			#ifdef USE_TRANSMISSION
			{
				vec3 wp = ( uWordInverse * vec4( vWorldPosition, 1.0 ) ).xyz * ${noiseScale.toFixed(5)};
				float field = dissolveField( vAlong, wp );
				if ( field < uCut ) discard;
				melt = smoothstep( 0.0, ${MELT.toFixed(2)}, field - uCut ); // 0 at the edge: the glass has already faded into the page
			}
			#endif`,
			)
			.replace('#include <opaque_fragment>', 'outgoingLight = mix( uPage, outgoingLight, melt );\n\t#include <opaque_fragment>')
			.replace(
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
	material.customProgramCacheKey = () => 'glass-rod-dissolve'

	const word = new Group()
	scene.add(word)
	word.add(new Mesh(tube, material))
	// round ends: one where the pen starts, one that rides along with the pen (each knows where on the stroke it is)
	const caps: BufferGeometry[] = []
	const cap = (u: number) => {
		const geo = along(new SphereGeometry(radius, RADIAL, 16), () => u)
		caps.push(geo)
		return new Mesh(geo, material)
	}
	const startCap = cap(0)
	startCap.position.copy(points[0])
	const tip = cap(1)
	word.add(startCap, tip)
	// where the pen turns straight back (the foot of the h), the tube folds flat; a ball there keeps it round
	const joints: { mesh: Mesh; at: number }[] = []
	for (let i = 1; i < points.length - 1; i++) {
		const a = points[i].clone().sub(points[i - 1])
		const b = points[i + 1].clone().sub(points[i])
		if (a.angleTo(b) < Math.PI / 2 || (joints.length && i - joints[joints.length - 1].at * (points.length - 1) < 10)) continue
		const at = i / (points.length - 1)
		const mesh = cap(at)
		mesh.position.copy(points[i])
		word.add(mesh)
		joints.push({ mesh, at })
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
	// A soft stroke, blurred by the canvas shadow rather than ctx.filter: Safari ignores filter on a canvas that
	// isn't in the page, which left a hard-edged band on iPhones. The stroke itself goes off the canvas; only its
	// shadow lands here (shadow offsets ignore the transform, and the canvas is 1 px per unit).
	const OFF = SW * 2
	const soft = (color: string, width: number, blur: number) => {
		sctx.shadowColor = color
		sctx.shadowBlur = blur * 2 // shadowBlur is twice the blur radius
		sctx.shadowOffsetX = OFF
		sctx.strokeStyle = '#000'
		sctx.lineWidth = width
		sctx.translate(-OFF, 0)
		sctx.stroke(shape)
		sctx.translate(OFF, 0)
	}
	const drawShadow = (p: number, strength: number, from = 0) => {
		sctx.fillStyle = pageColor
		sctx.fillRect(0, 0, SW, SH)
		shadowTex.needsUpdate = true
		if (p <= from || strength <= 0) return
		sctx.save()
		sctx.translate(BOX.w * 1.5 - BOX.cx, BOX.h * 1.5 - BOX.cy) // word box centre → canvas centre
		sctx.lineCap = 'round'
		sctx.lineJoin = 'round'
		// only the part from `from` to `p` along the stroke (the rest isn't written yet, or has crumbled away)
		sctx.setLineDash([pathLength * (p - from), pathLength * 3])
		sctx.lineDashOffset = -pathLength * from
		sctx.globalAlpha = strength
		// a light shadow (it is over a plain light page), below the light
		sctx.translate(4, 24)
		soft('rgba(20, 24, 32, 0.07)', STROKE * 1.2, 12)
		// the light the rod gathers and lets through: a brighter line inside its own shadow
		sctx.globalAlpha = 0.85 * strength
		sctx.translate(0, -3)
		soft(pageColor, STROKE * 0.26, 3)
		sctx.restore()
	}

	// The grains: points on the surface of the stroke. Each lets go when the dissolve reaches it, rises and drifts a
	// little to the right as it fades, like dust off glass. Tiny glass beads: a clear middle, a rim, a glint.
	const GRAINS = W < 640 ? 1400 : 2600
	const gPos = new Float32Array(GRAINS * 3)
	const gField = new Float32Array(GRAINS)
	const gSeed = new Float32Array(GRAINS)
	const gDir = new Float32Array(GRAINS * 3)
	const around = new Vector3()
	for (let i = 0; i < GRAINS; i++) {
		const u = Math.random()
		const k = Math.round(u * SEGMENTS)
		const a = Math.random() * Math.PI * 2
		around.copy(tube.normals[k]).multiplyScalar(Math.cos(a)).addScaledVector(tube.binormals[k], Math.sin(a))
		const p = curve.getPointAt(u).addScaledVector(around, radius)
		p.toArray(gPos, i * 3)
		around.toArray(gDir, i * 3)
		gField[i] = dissolveField(k / SEGMENTS, p.x * noiseScale, p.y * noiseScale, p.z * noiseScale)
		gSeed[i] = Math.random()
	}
	const grainGeo = new BufferGeometry()
	grainGeo.setAttribute('position', new Float32BufferAttribute(gPos, 3))
	grainGeo.setAttribute('aField', new Float32BufferAttribute(gField, 1))
	grainGeo.setAttribute('aSeed', new Float32BufferAttribute(gSeed, 1))
	grainGeo.setAttribute('aDir', new Float32BufferAttribute(gDir, 3))
	const grainMat = new ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: {
			uCut: cut,
			uSize: { value: 4.2 * renderer.getPixelRatio() },
			uRise: { value: radius * 4 },
			uBody: { value: new Color().setScalar(dark ? 0.16 : 0.8) },
			uRim: { value: new Color().setScalar(dark ? 0.6 : 0.4) },
		},
		...grainShaders,
	})
	const grains = new Points(grainGeo, grainMat)
	grains.frustumCulled = false
	word.add(grains)

	// highlights follow the pointer a little, as if the lights were aware of where you are
	const pointer = { x: 0, y: 0, sx: 0, sy: 0 }
	const onMove = (e: PointerEvent) => {
		pointer.x = e.clientX / W - 0.5
		pointer.y = e.clientY / H - 0.5
	}
	addEventListener('pointermove', onMove, { passive: true })

	// timeline (seconds): write, linger while the lights travel around the glass, then crumble into grains
	const START = 0.25
	const WRITE = 2.5
	const HOLD = 0.9
	const LEAVE = 2.2
	// The opening hands over to the page as soon as the glass is gone (the dissolve at HANDOVER): the cover fades
	// while the last grains are still fading, and the intro starts coming in just before, so there is no gap.
	const SPAN = 1 + MELT + GRAIN_LIFE + 0.02 // the dissolve runs from -MELT to here
	const HANDOVER = 1.08
	const leaveEnd = Math.acos(1 - (2 * (HANDOVER + MELT)) / SPAN) / Math.PI // where in LEAVE the dissolve reaches HANDOVER
	const t0 = performance.now()
	// ?t=1.8 freezes the animation at that second (for checking the look on slow machines)
	const frozen = Number(new URLSearchParams(location.search).get('t'))
	let raf = 0
	let revealed = false
	let lastP = -1
	let lastShade = -1

	const frame = (now: number) => {
		const t = frozen > 0 ? frozen : (now - t0) / 1000
		const p = easeInOutSine(clamp01((t - START) / WRITE))
		const linger = easeInOut(clamp01((t - START - WRITE) / HOLD))
		const leave = clamp01((t - START - WRITE - HOLD) / LEAVE)
		// the dissolve runs a little past 1 so the last grains can finish
		const c = leave > 0 ? -MELT + SPAN * easeInOutSine(leave) : -1
		cut.value = c

		// write: show the tube up to p, and move the pen tip there
		const upto = Math.max(1, Math.floor(p * SEGMENTS))
		tube.setDrawRange(0, upto * RADIAL * 6)
		tip.position.copy(curve.getPointAt(Math.min(1, upto / SEGMENTS)))
		tip.visible = p > 0
		startCap.visible = p > 0
		for (const j of joints) j.mesh.visible = upto / SEGMENTS >= j.at
		// the shadow goes with the glass: from the start of the stroke onward, and lighter overall
		const shade = 1 - smooth(0.3, 1, c)
		const gone = clamp01((c - 0.15) / 0.6)
		if (Math.abs(p - lastP) > 0.002 || (p === 1 && lastP !== 1) || Math.abs(shade - lastShade) > 0.01) {
			drawShadow(p, shade, gone)
			lastP = p
			lastShade = shade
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
		word.position.y = 0.04 * Math.sin(t * 1.4)
		word.updateMatrixWorld()
		wordInverse.value.copy(word.matrixWorld).invert()

		if (!revealed && c > HANDOVER - 0.12) {
			revealed = true
			reveal()
		}
		renderer.render(scene, camera)
		raf = requestAnimationFrame(frame)
	}
	canvas.style.opacity = '1'
	raf = requestAnimationFrame(frame)

	const total = frozen > 0 ? 600_000 : (START + WRITE + HOLD + LEAVE * leaveEnd) * 1000
	try {
		await wait(total)
	} finally {
		removeEventListener('pointermove', onMove)
		// stop drawing once the opening ends (or is skipped)
		setTimeout(() => {
			cancelAnimationFrame(raf)
			tube.dispose()
			for (const geo of caps) geo.dispose()
			material.dispose()
			grainGeo.dispose()
			grainMat.dispose()
			shadowTex.dispose()
			env.dispose()
			pmrem.dispose()
			renderer.dispose()
		}, 600)
	}
	return 'fade'
}
