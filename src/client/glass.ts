// Liquid-glass edge for the floating dock.
// An SVG displacement map bends the page behind the dock near its rim, like a thick glass lens.
// Only Chromium supports SVG filters in backdrop-filter, so other browsers keep the plain frosted blur.

const SVG_NS = 'http://www.w3.org/2000/svg'

function isChromium() {
	const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands
	return !!brands?.some((b) => /Chromium/i.test(b.brand))
}

/** Signed distance to a rounded rectangle centered at the origin (negative inside). */
function sdRoundRect(px: number, py: number, hw: number, hh: number, r: number) {
	const qx = Math.abs(px) - (hw - r)
	const qy = Math.abs(py) - (hh - r)
	return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

function displacementMap(w: number, h: number, bezel: number, maxShift: number) {
	const canvas = document.createElement('canvas')
	canvas.width = w
	canvas.height = h
	const ctx = canvas.getContext('2d')!
	const img = ctx.createImageData(w, h)
	const hw = w / 2
	const hh = h / 2
	const r = Math.min(hw, hh)
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const px = x + 0.5 - hw
			const py = y + 0.5 - hh
			const d = -sdRoundRect(px, py, hw, hh, r) // depth from the rim
			let dx = 0
			let dy = 0
			if (d > 0 && d < bezel) {
				// outward normal from the distance field gradient
				const e = 0.5
				const nx = sdRoundRect(px + e, py, hw, hh, r) - sdRoundRect(px - e, py, hw, hh, r)
				const ny = sdRoundRect(px, py + e, hw, hh, r) - sdRoundRect(px, py - e, hw, hh, r)
				const len = Math.hypot(nx, ny) || 1
				const k = 1 - d / bezel // 1 at the rim, 0 inside
				const mag = maxShift * (1 - Math.sqrt(1 - k * k)) // steep near the rim, like a rounded lens
				// sample from further inside, so the rim magnifies what is under the dock
				dx = (-nx / len) * mag
				dy = (-ny / len) * mag
			}
			const i = (y * w + x) * 4
			img.data[i] = 128 + (dx / maxShift) * 127
			img.data[i + 1] = 128 + (dy / maxShift) * 127
			img.data[i + 2] = 128
			img.data[i + 3] = 255
		}
	}
	ctx.putImageData(img, 0, 0)
	return canvas.toDataURL()
}

let glassCount = 0

export function initGlass(el: HTMLElement) {
	if (!isChromium()) return
	if (matchMedia('(prefers-reduced-transparency: reduce)').matches) return

	const id = `glass-${++glassCount}`
	const svg = document.createElementNS(SVG_NS, 'svg')
	svg.setAttribute('aria-hidden', 'true')
	svg.setAttribute('width', '0')
	svg.setAttribute('height', '0')
	svg.style.position = 'absolute'
	// Each colour is bent by a slightly different amount (red the most), then the three are added back
	// together, so the rim splits colour a little, like real glass. (Idea and numbers from Glisse, MIT.)
	const channel = (name: string, matrix: string) => `
			<feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G" data-split="${name}" result="${name}-bent" />
			<feColorMatrix in="${name}-bent" type="matrix" values="${matrix}" result="${name}" />`
	svg.innerHTML = `
		<filter id="${id}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0">
			<feImage result="map" x="0" y="0" preserveAspectRatio="none" />
			${channel('r', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0')}
			${channel('g', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0')}
			${channel('b', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0')}
			<feBlend in="r" in2="g" mode="screen" result="rg" />
			<feBlend in="rg" in2="b" mode="screen" />
		</filter>`
	document.body.append(svg)

	const filter = svg.querySelector('filter')!
	const image = svg.querySelector('feImage')!
	const splits = [...svg.querySelectorAll<SVGFEDisplacementMapElement>('[data-split]')]
	const SPREAD: Record<string, number> = { r: 1.12, g: 1, b: 0.9 }

	let last = ''
	const build = () => {
		const w = Math.round(el.offsetWidth)
		const h = Math.round(el.offsetHeight)
		if (!w || !h || `${w}x${h}` === last) return
		last = `${w}x${h}`
		for (const node of [filter, image]) {
			node.setAttribute('width', String(w))
			node.setAttribute('height', String(h))
		}
		// the bent rim is three tenths of the shorter side, 36px at most, and bends about as far as it is wide
		const bezel = Math.min(Math.min(w, h) * 0.3, 36)
		const shift = bezel
		image.setAttribute('href', displacementMap(w, h, bezel, shift))
		for (const node of splits) node.setAttribute('scale', String(shift * 2 * SPREAD[node.dataset.split!]))
		el.style.setProperty('backdrop-filter', `url(#${id}) blur(5px) saturate(1.8) brightness(1.04)`)
		el.classList.add('is-liquid')
	}
	new ResizeObserver(build).observe(el)
	build()
}
