// The opening that plays once per visit, before the page settles in.
// Six patterns; pick one with ?opening=<name> (that also replays it every time, for comparing).
// Every pattern can be skipped with a click, key, wheel or touch, and none play with reduced motion.

export type Finish = 'fade' | 'done' // 'fade': clear the opening by fading it; 'done': the pattern already revealed the page

export interface Ctx {
	root: HTMLElement
	el: <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement) => HTMLElementTagNameMap[K]
	word: (parent: HTMLElement, text?: string, className?: string) => { p: HTMLElement; letters: HTMLElement[] }
	play: (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => Promise<unknown>
	wait: (ms: number) => Promise<void>
	reveal: () => void // start the page's own entrance
}

const EASE_IN_OUT = 'cubic-bezier(0.65, 0, 0.35, 1)'
const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const EASE_IN = 'cubic-bezier(0.55, 0, 1, 0.45)'
const BACK_OUT = 'cubic-bezier(0.34, 1.4, 0.64, 1)'
const PASTELS = ['var(--p-peach)', 'var(--p-butter)', 'var(--p-mint)', 'var(--p-sky)', 'var(--p-lilac)']

// 1. type: "hello" rises letter by letter from below its baseline, then slips out upward. Black and white.
async function type({ root, word, play, wait }: Ctx): Promise<Finish> {
	const { letters } = word(root, 'hello', 'is-masked')
	await wait(200)
	letters.forEach((l, i) =>
		play(l, [{ transform: 'translateY(110%)' }, { transform: 'translateY(-5%)', offset: 0.7 }, { transform: 'none' }], {
			duration: 760,
			delay: i * 70,
			easing: EASE_OUT,
		}),
	)
	await wait(760 + 4 * 70 + 520)
	letters.forEach((l, i) =>
		play(l, [{ transform: 'none' }, { transform: 'translateY(-110%)' }], { duration: 440, delay: i * 40, easing: EASE_IN }),
	)
	await wait(300)
	return 'fade'
}

// 2. wipe: pale layers sweep up one after another, "hello" sits on the last, then they sweep away.
async function wipe({ root, el, word, play, wait, reveal }: Ctx): Promise<Finish> {
	const colors = [PASTELS[0], PASTELS[1], PASTELS[2], PASTELS[4]]
	const panels = colors.map((c) => {
		const d = el('div', 'op-panel', root)
		d.style.background = c
		return d
	})
	const { p } = word(root, 'hello', 'is-front')
	p.style.opacity = '0'
	await wait(150)
	await Promise.all(
		panels.map((d, i) =>
			play(d, [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 760, delay: i * 120, easing: EASE_IN_OUT }),
		),
	)
	root.style.background = 'transparent' // the layers cover the page now
	await play(p, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: EASE_OUT })
	await wait(620)
	reveal()
	play(p, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-18px)' }], { duration: 320, easing: EASE_IN })
	await Promise.all(
		[...panels]
			.reverse()
			.map((d, i) =>
				play(d, [{ transform: 'none' }, { transform: 'translateY(-100%)' }], { duration: 700, delay: 80 + i * 90, easing: EASE_IN_OUT }),
			),
	)
	return 'done'
}

// 3. bloom: soft pale colours open up like ink in water, "hello" comes into focus, then it all spreads out and fades.
async function bloom({ root, el, word, play, wait, reveal }: Ctx): Promise<Finish> {
	const spots: [string, string, string][] = [
		[PASTELS[0], '-16%', '-8%'],
		[PASTELS[2], '15%', '5%'],
		[PASTELS[1], '2%', '16%'],
	]
	const blobs = spots.map(([c, x, y]) => {
		const b = el('div', 'op-blob', root)
		b.style.setProperty('--c', c)
		b.style.setProperty('--x', x)
		b.style.setProperty('--y', y)
		return b
	})
	const { p } = word(root, 'hello', 'is-front')
	p.style.opacity = '0'
	blobs.forEach((b, i) =>
		play(b, [{ opacity: 0, transform: 'scale(0.2)' }, { opacity: 1, transform: 'scale(1)' }], {
			duration: 1500,
			delay: i * 170,
			easing: EASE_OUT,
		}),
	)
	await wait(520)
	play(
		p,
		[
			{ opacity: 0, filter: 'blur(14px)', transform: 'scale(0.97)' },
			{ opacity: 1, filter: 'blur(0px)', transform: 'none' },
		],
		{ duration: 950, easing: EASE_OUT },
	)
	await wait(1550)
	reveal()
	play(p, [{ opacity: 1, filter: 'blur(0px)' }, { opacity: 0, filter: 'blur(8px)' }], { duration: 420, easing: EASE_IN })
	blobs.forEach((b) =>
		play(b, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.4)' }], { duration: 900, easing: EASE_IN_OUT }),
	)
	await wait(160)
	return 'fade'
}

// 4. shapes: a circle, a square, a triangle and a pill drop in and bounce, "hello" appears, then they pop away.
async function shapes({ root, el, word, play, wait, reveal }: Ctx): Promise<Finish> {
	const group = el('div', 'op-shapes', root)
	const row = el('div', 'op-shape-row', group)
	const kinds = ['circle', 'square', 'triangle', 'pill']
	const items = kinds.map((k, i) => {
		const s = el('span', `op-shape is-${k}`, row)
		s.style.background = [PASTELS[0], PASTELS[2], PASTELS[1], PASTELS[4]][i]
		return s
	})
	const { p } = word(group, 'hello', 'is-small')
	p.style.opacity = '0'
	// a fall under gravity: speeds up, squashes on landing, two smaller bounces
	const fall = (tilt: number): Keyframe[] => [
		{ transform: `translateY(-70vh) rotate(${tilt}deg)`, easing: EASE_IN },
		{ transform: 'translateY(0) rotate(0deg) scale(1.18, 0.82)', offset: 0.52, easing: 'cubic-bezier(0, 0.55, 0.45, 1)' },
		{ transform: 'translateY(-42px) scale(0.96, 1.04)', offset: 0.7, easing: EASE_IN },
		{ transform: 'translateY(0) scale(1.08, 0.92)', offset: 0.84, easing: 'cubic-bezier(0, 0.55, 0.45, 1)' },
		{ transform: 'translateY(-9px)', offset: 0.92, easing: EASE_IN },
		{ transform: 'none' },
	]
	await wait(150)
	items.forEach((s, i) => play(s, fall([-40, 25, -15, 35][i]), { duration: 1150, delay: i * 130, easing: 'linear' }))
	await wait(1150 + 3 * 130 - 200)
	await play(p, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: EASE_OUT })
	await wait(520)
	reveal()
	items.forEach((s, i) =>
		play(s, [{ transform: 'none' }, { transform: 'scale(1.18)', offset: 0.35 }, { transform: 'scale(0)' }], {
			duration: 380,
			delay: i * 70,
			easing: EASE_IN_OUT,
		}),
	)
	play(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 120 })
	await wait(420)
	return 'fade'
}

// 5. tiles: pale tiles fill the screen in a diagonal wave, then fall away the other way to show the page.
async function tiles({ root, el, word, play, wait, reveal }: Ctx): Promise<Finish> {
	const cols = innerWidth < 600 ? 5 : 9
	const size = innerWidth / cols
	const rows = Math.ceil(innerHeight / size)
	const grid = el('div', 'op-tiles', root)
	grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`
	grid.style.gridAutoRows = `${size}px`
	const cells: { t: HTMLElement; r: number; c: number }[] = []
	for (let r = 0; r < rows; r++)
		for (let c = 0; c < cols; c++) {
			const t = el('span', 'op-tile', grid)
			t.style.background = PASTELS[(r * 3 + c * 2) % PASTELS.length]
			cells.push({ t, r, c })
		}
	const { p } = word(root, 'hello', 'is-front')
	p.style.opacity = '0'
	await wait(120)
	await Promise.all(
		cells.map(({ t, r, c }) =>
			play(t, [{ transform: 'scale(0)', borderRadius: '50%' }, { transform: 'scale(1.02)', borderRadius: '0%' }], {
				duration: 460,
				delay: (r + c) * 45,
				easing: EASE_OUT,
			}),
		),
	)
	root.style.background = 'transparent'
	await play(p, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: EASE_OUT })
	await wait(600)
	reveal()
	play(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: EASE_IN })
	await Promise.all(
		cells.map(({ t, r, c }) =>
			play(t, [{ transform: 'scale(1.02)', opacity: 1 }, { transform: 'scale(0.4)', opacity: 0 }], {
				duration: 380,
				delay: (rows - 1 - r + (cols - 1 - c)) * 35,
				easing: EASE_IN,
			}),
		),
	)
	return 'done'
}

// 6. iris: a small pale circle grows to fill the screen, then shrinks exactly into the photo in the intro.
async function iris({ root, el, word, play, wait, reveal }: Ctx): Promise<Finish> {
	const fill = el('div', 'op-iris', root)
	const { p } = word(fill, 'hello')
	p.style.opacity = '0'
	const center = 'at 50% 50%'
	await wait(150)
	await play(fill, [{ clipPath: `circle(0px ${center})` }, { clipPath: `circle(26px ${center})` }], { duration: 440, easing: BACK_OUT })
	await play(fill, [{ transform: 'none' }, { transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 420, easing: EASE_IN_OUT })
	play(fill, [{ clipPath: `circle(26px ${center})` }, { clipPath: `circle(150vmax ${center})` }], { duration: 900, easing: EASE_IN_OUT })
	await wait(420)
	await play(p, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: EASE_OUT })
	await wait(560)

	// shrink into the photo; the page shows around the circle as it goes
	const avatar = document.querySelector<HTMLElement>('.intro-avatar')
	const box = avatar?.getBoundingClientRect()
	const lift = document.documentElement.classList.contains('is-loaded') ? 0 : 12 // the photo sits 12px low until it settles
	const target = box ? `circle(${box.width / 2}px at ${box.left + box.width / 2}px ${box.top - lift + box.height / 2}px)` : `circle(0px ${center})`
	reveal()
	root.style.background = 'transparent'
	play(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: EASE_IN })
	await play(fill, [{ clipPath: `circle(150vmax ${center})` }, { clipPath: target }], { duration: 900, easing: EASE_IN_OUT })
	await play(fill, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease' })
	return 'done'
}

// 7. glass: "hello" written by hand as a liquid-glass stroke on the plain page, ending in glass grains that
// scatter and fade (three.js, loaded only for this one)
async function glass(ctx: Ctx): Promise<Finish> {
	let mod: typeof import('./opening-glass')
	try {
		mod = await import('./opening-glass')
	} catch {
		return type(ctx)
	}
	try {
		return await mod.glass(ctx)
	} catch (e) {
		if (e instanceof Error && e.message === 'skip') throw e
		return type(ctx) // no WebGL: fall back to the plain one
	}
}

export const OPENINGS = { type, wipe, bloom, shapes, tiles, iris, glass }
export type OpeningName = keyof typeof OPENINGS
const DEFAULT: OpeningName = 'glass'

export function playOpening(): Promise<void> {
	const html = document.documentElement
	const root = document.querySelector<HTMLElement>('[data-splash]')
	if (!html.classList.contains('has-splash') || !root) {
		root?.remove()
		return Promise.resolve()
	}

	const asked = new URLSearchParams(location.search).get('opening') as OpeningName | null
	const name: OpeningName = asked && asked in OPENINGS ? asked : DEFAULT
	root.dataset.opening = name

	const running = new Set<Animation>()
	let cancelled = false
	let revealed = false
	let finish!: () => void
	const finished = new Promise<void>((r) => (finish = r))
	const reveal = () => {
		if (revealed) return
		revealed = true
		finish()
	}

	const ctx: Ctx = {
		root,
		el(tag, className, parent = root) {
			const node = document.createElement(tag)
			node.className = className
			parent.append(node)
			return node
		},
		word(parent, text = 'hello', className = '') {
			const p = ctx.el('p', `op-word ${className}`.trim(), parent)
			const letters = [...text].map((ch) => {
				const holder = className.includes('is-masked') ? ctx.el('span', 'op-mask', p) : p
				const span = ctx.el('span', 'op-ch', holder)
				span.textContent = ch
				return span
			})
			return { p, letters }
		},
		play(el, frames, options) {
			const anim = el.animate(frames, { fill: 'forwards', ...options })
			running.add(anim)
			return anim.finished.finally(() => running.delete(anim))
		},
		wait: (ms) => new Promise((resolve, reject) => setTimeout(() => (cancelled ? reject(new Error('skip')) : resolve()), ms)),
		reveal,
	}

	const clear = (fade: boolean) => {
		if (root.classList.contains('is-leaving')) return
		cancelled = true
		try {
			sessionStorage.setItem('opening', '1')
		} catch {}
		reveal()
		root.classList.add('is-leaving')
		if (fade) root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease', fill: 'forwards' })
		setTimeout(
			() => {
				running.forEach((a) => a.cancel())
				html.classList.remove('has-splash')
				root.remove()
			},
			fade ? 440 : 20,
		)
	}

	const skip = () => clear(true)
	root.addEventListener('click', skip)
	addEventListener('keydown', skip, { once: true })
	addEventListener('wheel', skip, { once: true, passive: true })
	addEventListener('touchstart', skip, { once: true, passive: true })

	OPENINGS[name](ctx)
		.then((how) => clear(how === 'fade'))
		.catch(() => {})
	return finished
}
