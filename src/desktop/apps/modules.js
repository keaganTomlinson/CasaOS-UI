// The cards of the installed modules, for the desktop: the same list and the same descriptions
// Classic and beta read (cardsMixin). The administrator's only. A module is kept only once its
// card was read and was a valid one; a first 401, 403 or 404 leaves it out. The list is read
// again every five minutes, and when a module is installed or removed.
import { cardList, cardView } from '@/components/moduleCards/moduleCards'
import { getCard, getCards, GONE } from '@/service/moduleCards'
import { onForget } from '../forget'

const CARDS_EVERY_MS = 5 * 60 * 1000

let cached = null
let inflight = null
let serial = 0

onForget(() => forgetModuleCards())

/** Drop the last reading, so the next one asks the box again. */
export function forgetModuleCards() {
	serial++
	cached = null
	inflight = null
}

function allowed(vm) {
	return vm.$store.getters.isAdmin === true && vm.$store.state?.roleConfirmed !== false
}

/**
 * @param {object} vm a component with $store
 * @returns {Promise<{ name: string, title: string, route: string, foreign: boolean, owner: string, view: object }[]>}
 *   the modules whose card was read, with that card's description
 */
export async function loadModuleCards(vm) {
	if (!allowed(vm))
		return []
	if (cached && Date.now() - cached.at < CARDS_EVERY_MS)
		return cached.modules
	if (inflight)
		return inflight
	const asked = serial
	inflight = readCards(asked).finally(() => {
		if (asked === serial)
			inflight = null
	})
	return inflight
}

async function readCards(asked) {
	let list
	try {
		list = cardList((await getCards()).data?.data)
	} catch {
		return cached?.modules || []
	}
	if (asked !== serial)
		return cached?.modules || []
	const previous = Object.fromEntries((cached?.modules || []).map(item => [item.name, item]))
	const found = await Promise.all(list.map(async (card) => {
		try {
			const view = cardView((await getCard(card.route)).data, card.route)
			// a refused description on a first read stays out; a later refusal keeps the last valid one
			return view ? { ...card, view } : previous[card.name] || null
		} catch (error) {
			if (GONE.includes(error?.status))
				return null
			return previous[card.name] || null
		}
	}))
	if (asked !== serial)
		return cached?.modules || []
	const modules = found.filter(Boolean)
	cached = { at: Date.now(), modules }
	return modules
}
