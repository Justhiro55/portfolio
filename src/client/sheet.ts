// Project details in a dialog. Next / previous with the arrow keys or a horizontal swipe.
// Closing: click outside or Escape on wide screens; on phones, pull the sheet down. There are no buttons over
// the picture; a close button shows only when reached with the keyboard.
// On wide screens the whole dialog grows out of the card or row you clicked, as one piece,
// and shrinks back into it when closed. On phones it slides up from the bottom (CSS).

export function initSheet() {
	const dialog = document.querySelector<HTMLDialogElement>('[data-sheet]')
	const content = dialog?.querySelector<HTMLElement>('[data-sheet-content]')
	if (!dialog || !content) return

	const html = document.documentElement
	const reduced = matchMedia('(prefers-reduced-motion: reduce)')
	const wide = matchMedia('(min-width: 641px)')
	const templates = [...document.querySelectorAll<HTMLTemplateElement>('template[data-project-tpl]')]
	const order = templates.map((t) => t.dataset.projectTpl!)
	let index = 0

	// where the dialog grew from, so it can shrink back there
	let origin: { el: HTMLElement; slug: string } | null = null

	const show = (i: number) => {
		index = Math.max(0, Math.min(order.length - 1, i))
		content.replaceChildren(templates[index].content.cloneNode(true))
		content.scrollTop = 0
	}

	const zoomFrom = (el: HTMLElement) => {
		const box = el.getBoundingClientRect()
		const d = dialog.getBoundingClientRect()
		return {
			origin: `${box.left + box.width / 2 - d.left}px ${box.top + box.height / 2 - d.top}px`,
			scale: Math.min(0.9, Math.max(0.35, box.width / d.width)),
		}
	}
	const canZoom = (el?: HTMLElement | null) => !!el && wide.matches && !reduced.matches && el.isConnected

	// A work card turns into the dialog itself: card and dialog share one view-transition name, so the
	// browser grows the card's box into the dialog's box (picture on top in both, so it lines up) and
	// cross-fades the rest. Closing runs the same thing backwards, landing exactly on the card.
	const doc = document as Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } }
	const canMorph = (el?: HTMLElement | null) =>
		!!el && !!doc.startViewTransition && !reduced.matches && el.isConnected && el.classList.contains('work')
	const morph = (update: () => void, from: HTMLElement, to: () => HTMLElement) => {
		from.style.viewTransitionName = 'project'
		html.classList.add('is-morphing')
		const vt = doc.startViewTransition!(() => {
			from.style.viewTransitionName = ''
			update()
			to().style.viewTransitionName = 'project'
		})
		vt.finished.finally(() => {
			to().style.viewTransitionName = ''
			html.classList.remove('is-morphing')
		})
	}

	const open = (slug: string, trigger?: HTMLElement) => {
		const i = order.indexOf(slug)
		if (i < 0) return false
		if (!dialog.open && canMorph(trigger)) {
			origin = { el: trigger!, slug }
			morph(
				() => {
					show(i)
					dialog.showModal()
				},
				trigger!,
				() => dialog,
			)
			return true
		}
		const zoom = canZoom(trigger) && !dialog.open
		show(i)
		if (zoom) html.classList.add('sheet-zoom')
		if (!dialog.open) dialog.showModal()
		origin = zoom ? { el: trigger!, slug } : null
		if (zoom) {
			const z = zoomFrom(trigger!)
			dialog
				.animate(
					[
						{ transformOrigin: z.origin, transform: `scale(${z.scale})`, opacity: 0 },
						{ transformOrigin: z.origin, opacity: 1, offset: 0.35 },
						{ transformOrigin: z.origin, transform: 'none', opacity: 1 },
					],
					{ duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
				)
				.finished.finally(() => html.classList.remove('sheet-zoom'))
		}
		return true
	}

	const close = () => {
		if (!dialog.open) return
		// shrink back into the card only if we are still on the project it came from
		const same = origin && origin.slug === order[index] ? origin.el : null
		origin = null
		if (same && canMorph(same)) {
			const box = same.getBoundingClientRect()
			if (box.bottom > 0 && box.top < innerHeight) {
				morph(() => dialog.close(), dialog, () => same)
				return
			}
		}
		const back = same && canZoom(same) ? same : null
		if (!back) {
			dialog.close()
			return
		}
		html.classList.add('sheet-zoom')
		const z = zoomFrom(back)
		const anim = dialog.animate(
			[
				{ transformOrigin: z.origin, transform: 'none', opacity: 1 },
				{ transformOrigin: z.origin, opacity: 1, offset: 0.6 },
				{ transformOrigin: z.origin, transform: `scale(${z.scale})`, opacity: 0 },
			],
			{ duration: 260, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
		)
		anim.finished.finally(() => {
			dialog.close()
			anim.cancel()
			html.classList.remove('sheet-zoom')
		})
	}

	document.addEventListener('click', (e) => {
		if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
		const trigger = (e.target as Element).closest<HTMLElement>('[data-project]')
		if (!trigger || dialog.contains(trigger)) return
		if (open(trigger.dataset.project!, trigger)) e.preventDefault()
	})

	dialog.querySelector('[data-sheet-close]')?.addEventListener('click', close)

	// click outside (on the backdrop) closes
	dialog.addEventListener('click', (e) => {
		if (e.target === dialog) close()
	})

	dialog.addEventListener('keydown', (e) => {
		if (e.key === 'ArrowLeft') show(index - 1)
		else if (e.key === 'ArrowRight') show(index + 1)
		else if (e.key === 'Escape') {
			e.preventDefault()
			close()
		}
	})

	// horizontal swipe: next / previous project
	let sx = 0
	let sy = 0
	content.addEventListener(
		'touchstart',
		(e) => {
			sx = e.touches[0].clientX
			sy = e.touches[0].clientY
		},
		{ passive: true },
	)
	content.addEventListener(
		'touchend',
		(e) => {
			const dx = e.changedTouches[0].clientX - sx
			const dy = e.changedTouches[0].clientY - sy
			if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) show(index + (dx < 0 ? 1 : -1))
		},
		{ passive: true },
	)

	// Phones: pull the sheet down to close it, from the handle or from the content once it is scrolled to the
	// top. The sheet follows the finger (a little give upward, with rising resistance). Let go past a quarter of
	// its height, or with a flick, and it carries on down and closes; otherwise it settles back.
	const handle = dialog.querySelector<HTMLElement>('[data-sheet-handle]')
	const DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)'
	let touch: { x: number; y: number; lastY: number; lastT: number; fromHandle: boolean } | null = null
	let drag: { y0: number; t0: number; dy: number; v: number; py: number; pt: number } | null = null
	let settling = 0

	const place = (dy: number) => {
		dialog.style.transform = `translateY(${dy}px)`
		dialog.style.setProperty('--sheet-fade', String(1 - Math.min(1, Math.max(0, dy) / dialog.offsetHeight)))
	}
	const unplace = () => {
		dialog.style.transform = ''
		dialog.style.transition = ''
		dialog.style.removeProperty('--sheet-fade')
	}
	const settle = () => {
		dialog.style.transition = `transform 0.4s ${DRAWER}`
		place(0)
		settling = window.setTimeout(unplace, 420)
	}
	const dismiss = (from: number, v: number) => {
		origin = null
		html.classList.add('sheet-zoom') // the dialog's own CSS fade steps aside
		const finish = () => {
			dialog.close()
			unplace()
			html.classList.remove('sheet-zoom')
		}
		if (reduced.matches) return finish()
		const h = dialog.offsetHeight
		dialog.style.setProperty('--sheet-fade', '0')
		const anim = dialog.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${h + 24}px)` }], {
			// keep roughly the speed the finger had
			duration: Math.min(320, Math.max(160, (h - from) / Math.max(v, 1.4))),
			easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
			fill: 'forwards',
		})
		anim.finished.finally(() => {
			finish()
			anim.cancel()
		})
	}

	dialog.addEventListener(
		'touchstart',
		(e) => {
			touch = null
			if (wide.matches || e.touches.length > 1 || e.target === dialog || html.classList.contains('is-morphing')) return
			const t = e.touches[0]
			touch = { x: t.clientX, y: t.clientY, lastY: t.clientY, lastT: performance.now(), fromHandle: !!handle?.contains(e.target as Node) }
		},
		{ passive: true },
	)
	dialog.addEventListener(
		'touchmove',
		(e) => {
			if (!touch) return
			if (e.touches.length > 1) {
				// a second finger: let go of the drag rather than jump
				if (drag) settle()
				touch = drag = null
				return
			}
			const t = e.touches[0]
			const now = performance.now()
			if (!drag) {
				const movingDown = t.clientY > touch.lastY
				const atTop = touch.fromHandle || content.scrollTop <= 0
				const vertical = Math.abs(t.clientY - touch.y) > Math.abs(t.clientX - touch.x)
				// once the page has started scrolling the move can't be taken over, so wait for the next pull
				if (movingDown && atTop && vertical && e.cancelable) {
					clearTimeout(settling)
					drag = { y0: touch.lastY, t0: touch.lastT, dy: 0, v: 0, py: touch.lastY, pt: touch.lastT }
					dialog.style.transition = 'none'
				}
			}
			touch.lastY = t.clientY
			touch.lastT = now
			if (!drag) return
			e.preventDefault()
			const raw = t.clientY - drag.y0
			drag.dy = raw >= 0 ? raw : -14 * (1 - Math.exp(raw / 60))
			drag.v = 0.6 * ((t.clientY - drag.py) / Math.max(8, now - drag.pt)) + 0.4 * drag.v // px per ms
			drag.py = t.clientY
			drag.pt = now
			place(drag.dy)
		},
		{ passive: false },
	)
	const release = () => {
		const d = drag
		touch = drag = null
		if (!d) return
		const h = dialog.offsetHeight
		const now = performance.now()
		// a flick: fast on average over the whole pull, and still moving down when let go
		const avg = d.dy / Math.max(1, now - d.t0)
		const flick = avg > 0.4 && d.v > 0 && now - d.pt < 100 && d.dy > 20
		if (d.dy > Math.min(140, h * 0.25) || flick) dismiss(d.dy, Math.max(avg, d.v))
		else settle()
	}
	dialog.addEventListener('touchend', release)
	dialog.addEventListener('touchcancel', release)
}
