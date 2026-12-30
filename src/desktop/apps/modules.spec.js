import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCard, getCards } from '@/service/moduleCards'
import { forgetModuleCards, loadModuleCards } from './modules'

vi.mock('@/service/moduleCards', async importOriginal => ({ ...(await importOriginal()), getCards: vi.fn(), getCard: vi.fn() }))

const admin = { $store: { getters: { isAdmin: true }, state: { roleConfirmed: true } } }
const family = { $store: { getters: { isAdmin: false }, state: { roleConfirmed: true } } }
const entry = name => ({ name, title: `Title ${name}`, route: `/v1/${name.replace(/-/g, '_')}` })
const cardsAnswer = (...names) => ({ data: { data: { modules: names.map(entry) } } })
const http = status => Object.assign(new Error(`status ${status}`), { status, data: null })
const multipass = { schema: 1, title: 'Multipass', icon: 'computer-outline', status: { level: 'ok', text: '2 instances' }, link: { label: 'Open', path: '/' } }

beforeEach(() => {
	forgetModuleCards()
	getCards.mockReset()
	getCard.mockReset()
	getCards.mockResolvedValue(cardsAnswer('multipass'))
	getCard.mockResolvedValue({ data: multipass })
})
afterEach(() => {
	forgetModuleCards()
})

describe('the module cards the desktop reads', () => {
	it('keeps a module whose card is a valid one, with that card', async () => {
		const modules = await loadModuleCards(admin)
		expect(modules).toHaveLength(1)
		expect(modules[0]).toMatchObject({ name: 'multipass', route: '/v1/multipass' })
		expect(modules[0].view).toMatchObject({ title: 'Multipass', link: { url: '/v1/multipass/' } })
	})

	it('asks nothing for an account that is not the administrator', async () => {
		expect(await loadModuleCards(family)).toEqual([])
		expect(getCards).not.toHaveBeenCalled()
	})

	it('leaves out a module whose first card read is a 404', async () => {
		getCard.mockRejectedValue(http(404))
		expect(await loadModuleCards(admin)).toEqual([])
	})

	it('reads the list again only after five minutes, unless it was forgotten', async () => {
		await loadModuleCards(admin)
		await loadModuleCards(admin)
		expect(getCards).toHaveBeenCalledTimes(1)
		forgetModuleCards()
		await loadModuleCards(admin)
		expect(getCards).toHaveBeenCalledTimes(2)
	})
})
