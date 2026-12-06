// A small person who walks along the line at the top of the footer. Now and then they stop, look at you (and
// sometimes wave), turn round and go on. The figure is a flat illustration bent like a puppet (puppet.ts); the
// outfits and the walk itself are in walker-cast.ts. The walking speed comes from the stride, so a foot on
// the ground never slides.
// It runs only while the line is on screen; with reduced motion the figure just stands there.
// walkers.html (dev only) shows every outfit side by side.

import { Puppet } from './puppet'
import { CAST, type Cast, type State } from './walker-cast'

export { CAST }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const rand = (a: number, b: number) => a + Math.random() * (b - a)

let slow = 1
/** Slow every walker down (1 = normal), for looking at the motion closely. */
export const setSlowMotion = (k: number) => (slow = k)

/**
 * Put a figure on a line. The host's top edge must sit on the line; range() gives the line's two ends in px from
 * the host's left edge at x = 0. size scales the figure.
 */
export function mountWalker(host: HTMLElement, cast: Cast, range: () => [number, number], size = 1) {
	const px = cast.px * size
	// on a dark page the figure gets a light edge, so its black hair and trousers still show; it is redrawn when
	// the theme changes
	const isDark = () => getComputedStyle(document.documentElement).colorScheme.includes('dark')
	let dark = isDark()
	const make = () => {
		const canvas = document.createElement('canvas')
		canvas.style.display = 'block'
		const p = new Puppet(canvas, cast.rig, px, dark ? '#d4d5d9' : null)
		host.replaceChildren(canvas)
		return p
	}
	let puppet = make()
	if (!puppet.ok) {
		host.replaceChildren()
		return { destroy() {} }
	}
	const [, y0, x1] = cast.rig.view
	host.style.top = `${y0 * px}px` // the figure's feet (y = 0) on the line
	const pose = cast.poser()
	const speed = (px * cast.stride) / (cast.stance * cast.cycle)

	let [minX, maxX] = range()
	let x = minX + (maxX - minX) * rand(0.15, 0.5)
	let facing = 1
	let mode: 'idle' | 'turn' | 'walk' = 'idle'
	let until = rand(0.8, 1.6)
	let target = x
	let next = x // where to go after this stop, picked on arrival so they know whether to turn round
	let turnNext = false
	let waveUntil = 0
	const st: State = { phase: 0, gait: 0, look: 0, blink: 1, wave: 0, time: 0, dt: 0 }
	let blinkAt = rand(1.5, 4)
	const TURN = 0.42

	const pickTarget = () => {
		const span = maxX - minX
		if (span < 60) return x
		if (Math.random() < 0.3) return x - minX > maxX - x ? minX : maxX
		let t = x
		for (let i = 0; i < 8 && Math.abs(t - x) < Math.min(180, span * 0.35); i++) t = rand(minX, maxX)
		return t
	}

	const plan = () => {
		next = pickTarget()
		turnNext = (Math.sign(next - x) || facing) !== facing
	}
	plan()

	const draw = () => {
		let flip = facing
		let sy = 1
		let dy = 0
		if (mode === 'turn') {
			// turning round: crouch, a small hop, swap sides at the top (still facing you, so the swap hardly
			// shows), and land with a little squash
			const u = 1 - until / TURN
			const crouch = u < 0.22 ? Math.sin((u / 0.22) * Math.PI) : u > 0.78 ? Math.sin(((u - 0.78) / 0.22) * Math.PI) : 0
			const air = u > 0.22 && u < 0.78 ? Math.sin(((u - 0.22) / 0.56) * Math.PI) : 0
			sy = 1 - 0.07 * crouch + 0.03 * air
			flip = (u < 0.5 ? facing : -facing) * (1 - 0.14 * Math.sin(Math.PI * u)) * (1 + 0.05 * crouch)
			dy = -3.4 * air
		}
		puppet.render(pose(st), flip, sy, dy)
		host.style.transform = `translate3d(${(x - x1 * px).toFixed(2)}px, 0, 0)`
	}

	// the stroll itself, without drawing: it also runs to catch up on the time spent off screen
	const update = (dt: number) => {
		st.dt = dt
		st.time += dt
		const t = st.time
		if (t > blinkAt + 0.14) blinkAt = t + (Math.random() < 0.2 ? 0.28 : rand(2.2, 5.5)) // sometimes twice
		st.blink = t >= blinkAt && t < blinkAt + 0.14 ? 0.1 : 1

		if (mode === 'idle') {
			st.gait += (0 - st.gait) * (1 - Math.exp(-dt * 7))
			until -= dt
			if (until <= 0) {
				target = next
				if (turnNext) {
					mode = 'turn'
					until = TURN
				} else mode = 'walk'
			}
		} else if (mode === 'turn') {
			until -= dt
			if (until <= 0) {
				facing = -facing
				mode = 'walk'
			}
		} else {
			const left = Math.abs(target - x)
			// slow into the stop: the last steps get shorter rather than the feet sliding
			const want = clamp(Math.sqrt(left / (14 * px * 2)), 0, 1)
			st.gait += (want - st.gait) * (1 - Math.exp(-dt * 4))
			const move = Math.min(left, speed * st.gait * dt)
			x += Math.sign(target - x) * move
			if (left - move < 0.3) {
				x = target
				mode = 'idle'
				until = rand(2.2, 4.6)
				plan()
				// sometimes a wave, once they have turned to look at you
				if (Math.random() < 0.45) waveUntil = t + 0.7 + 1.9
				else waveUntil = 0
			}
		}
		if (st.gait > 0.02 || mode === 'walk') st.phase = (st.phase + dt / cast.cycle) % 1

		// look at you a little after stopping, and ahead again before setting off; when turning round they keep
		// looking at you through the turn and only look ahead once walking the other way
		const looking = (mode === 'idle' && st.gait < 0.2 && (until > 0.5 || turnNext)) || mode === 'turn'
		st.look += ((looking ? 1 : 0) - st.look) * (1 - Math.exp(-dt * 5))
		const waving = mode === 'idle' && looking && st.look > 0.8 && t < waveUntil
		st.wave += ((waving ? 1 : 0) - st.wave) * (1 - Math.exp(-dt * (waving ? 7 : 5)))
	}

	const reduced = matchMedia('(prefers-reduced-motion: reduce)')
	let raf = 0
	let last = 0
	const frame = (now: number) => {
		const dt = last ? Math.min(0.05, (now - last) / 1000) * slow : 0
		last = now
		update(dt)
		draw()
		raf = requestAnimationFrame(frame)
	}
	// Off screen nothing is drawn, but the stroll goes on: coming back into view, they first catch up on the time
	// away, so you find them mid-walk rather than just setting off.
	let away = performance.now()
	const start = () => {
		if (raf || reduced.matches) return
		let left = Math.min(90, (performance.now() - away) / 1000) * slow
		while (left > 0) {
			const d = Math.min(0.05, left)
			update(d)
			left -= d
		}
		st.dt = 0
		draw()
		last = 0
		raf = requestAnimationFrame(frame)
	}
	const stop = () => {
		if (raf) away = performance.now()
		cancelAnimationFrame(raf)
		raf = 0
	}
	const still = () => {
		stop()
		st.gait = 0
		st.look = 0
		st.wave = 0
		st.dt = 0
		mode = 'idle'
		draw()
	}

	let visible = false
	const io = new IntersectionObserver(([e]) => {
		visible = e.isIntersecting
		if (visible) start()
		else stop()
	})
	io.observe(host.parentElement ?? host)
	const onMotion = () => (reduced.matches ? still() : visible && start())
	reduced.addEventListener('change', onMotion)
	const onResize = () => {
		;[minX, maxX] = range()
		x = clamp(x, minX, maxX)
		target = clamp(target, minX, maxX)
		next = clamp(next, minX, maxX)
		if (!raf) draw()
	}
	addEventListener('resize', onResize)
	const onTheme = () => {
		if (isDark() === dark) return
		dark = !dark
		puppet.destroy()
		puppet = make()
		draw()
	}
	const themeObs = new MutationObserver(onTheme)
	themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
	const scheme = matchMedia('(prefers-color-scheme: dark)')
	scheme.addEventListener('change', onTheme)
	if (reduced.matches) still()
	else {
		// already on their way somewhere when the page opens
		target = pickTarget()
		facing = Math.sign(target - x) || 1
		mode = 'walk'
		st.gait = 1
		draw()
	}

	return {
		destroy() {
			stop()
			io.disconnect()
			reduced.removeEventListener('change', onMotion)
			removeEventListener('resize', onResize)
			themeObs.disconnect()
			scheme.removeEventListener('change', onTheme)
			puppet.destroy()
			host.replaceChildren()
		},
	}
}

/** The footer's walker: the one in the cap. ?walker=<id> picks another outfit, for trying them on the real page. */
export function initWalker() {
	const host = document.querySelector<HTMLElement>('[data-walker]')
	const wrap = host?.parentElement
	if (!host || !wrap) return
	const id = new URLSearchParams(location.search).get('walker')
	const cast = CAST.find((c) => c.id === id) ?? CAST.find((c) => c.id === 'cap')!
	mountWalker(host, cast, () => {
		const line = getComputedStyle(wrap, '::before')
		return [(parseFloat(line.left) || 0) + 10, wrap.clientWidth - (parseFloat(line.right) || 0) - 10]
	})
}
