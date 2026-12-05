// 3D icons: Fluent Emoji by Microsoft (MIT). Files live in public/icons.
export type Icon3D =
	| 'all'
	| 'app'
	| 'web'
	| 'tool'
	| 'extension'
	| 'other'
	| 'award'
	| 'paper'
	| 'research'
	| 'work'
	| 'study'

export function icon3d(name: Icon3D, size: number, className = 'icon-3d'): string {
	return `<img class="${className}" src="/icons/${name}.png" alt="" width="${size}" height="${size}" loading="lazy" decoding="async" />`
}

// Line icons for controls.
const stroke = (d: string, className = 'ui-icon') =>
	`<svg class="${className}" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`

export const ui = {
	chevronLeft: stroke('M10 3.5 5.5 8 10 12.5'),
	chevronRight: stroke('M6 3.5 10.5 8 6 12.5'),
	close: stroke('M4 4l8 8M12 4l-8 8'),
	out: stroke('M5.5 4.5h6v6M11.5 4.5 4.5 11.5', 'out-icon'),
	arrowRight: stroke('M3 8h10M9 4l4 4-4 4'),
	moon: stroke('M13 9.6A5.5 5.5 0 0 1 6.4 3 5.5 5.5 0 1 0 13 9.6Z'),
	sun: stroke(
		'M8 5.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4ZM8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9',
	),
}

export function faviconSvg(): string {
	return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='9' fill='%23111214'/><text x='16' y='22.5' text-anchor='middle' font-family='Helvetica, Arial, sans-serif' font-weight='700' font-size='17' fill='%23ffffff'>H</text></svg>`
}
