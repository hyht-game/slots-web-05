export interface LuckyBetEntry {
  amount: number
  game: string
  gameIcon: string
  highlight?: boolean
  id: string
  multiplier: number
  result: number
  user: string
  userAccent: string
  userLevelIcon: string
}

export const MOCK_LUCKY_BETS: LuckyBetEntry[] = [
  { id: 'bet-1', user: 'Mia***42', userAccent: '#F6A623', userLevelIcon: '/images/vip/level-icon/v5.webp', game: 'Fortune Tiger Fofo', gameIcon: '/icons/icon-slot.svg', amount: 1.25, multiplier: 2.40, result: 3.00, highlight: true },
  { id: 'bet-2', user: 'King***77', userAccent: '#A8B3FF', userLevelIcon: '/images/vip/level-icon/v8.webp', game: 'Sweet Bonanza', gameIcon: '/icons/icon-slot.svg', amount: 5.00, multiplier: 0, result: 5.00 },
  { id: 'bet-3', user: 'Jade***19', userAccent: '#FFD452', userLevelIcon: '/images/vip/level-icon/v3.webp', game: 'Speed Baccarat 1', gameIcon: '/icons/icon-live_dealers.svg', amount: 2.50, multiplier: 3.00, result: 7.50 },
  { id: 'bet-4', user: 'Ace***08', userAccent: '#3AA7FF', userLevelIcon: '/images/vip/level-icon/v6.webp', game: 'Gates of Olympus 1000', gameIcon: '/icons/icon-slot.svg', amount: 0.80, multiplier: 0, result: 0.80 },
  { id: 'bet-5', user: 'Nova***63', userAccent: '#B264FF', userLevelIcon: '/images/vip/level-icon/v9.webp', game: 'Plinko', gameIcon: '/icons/icon-originals.svg', amount: 1.00, multiplier: 12.50, result: 12.50 },
  { id: 'bet-6', user: 'Leo***31', userAccent: '#69E2FF', userLevelIcon: '/images/vip/level-icon/v4.webp', game: 'Baccarat 2', gameIcon: '/icons/icon-live_dealers.svg', amount: 10.00, multiplier: 1.50, result: 15.00 },
  { id: 'bet-7', user: 'Rose***90', userAccent: '#FF7EC7', userLevelIcon: '/images/vip/level-icon/v7.webp', game: 'Big Bass - Secrets of the Golden Lake', gameIcon: '/icons/icon-slot.svg', amount: 3.20, multiplier: 0, result: 3.20 },
  { id: 'bet-8', user: 'Cash***25', userAccent: '#5BFF77', userLevelIcon: '/images/vip/level-icon/v2.webp', game: 'Dice', gameIcon: '/icons/icon-originals.svg', amount: 0.60, multiplier: 4.18, result: 2.51 },
  { id: 'bet-9', user: 'Ruby***14', userAccent: '#FF4FA3', userLevelIcon: '/images/vip/level-icon/v6.webp', game: 'Buffalo King Megaways', gameIcon: '/icons/icon-slot.svg', amount: 2.00, multiplier: 0, result: 2.00 },
  { id: 'bet-10', user: 'Sky***58', userAccent: '#6F7DFF', userLevelIcon: '/images/vip/level-icon/v5.webp', game: 'Aviator', gameIcon: '/icons/icon-originals.svg', amount: 4.00, multiplier: 2.25, result: 9.00 },
  { id: 'bet-11', user: 'Lucky***88', userAccent: '#F6A623', userLevelIcon: '/images/vip/level-icon/v7.webp', game: 'Sugar Rush', gameIcon: '/icons/icon-slot.svg', amount: 1.60, multiplier: 6.75, result: 10.80 },
  { id: 'bet-12', user: 'Blue***71', userAccent: '#53C6FF', userLevelIcon: '/images/vip/level-icon/v1.webp', game: 'Keno', gameIcon: '/icons/icon-originals.svg', amount: 0.40, multiplier: 0, result: 0.40 },
  { id: 'bet-13', user: 'Fox***36', userAccent: '#FF7EC7', userLevelIcon: '/images/vip/level-icon/v8.webp', game: 'Zeus', gameIcon: '/icons/icon-slot.svg', amount: 6.50, multiplier: 1.92, result: 12.48 },
  { id: 'bet-14', user: 'Max***02', userAccent: '#8CFF6A', userLevelIcon: '/images/vip/level-icon/v4.webp', game: 'Speed Baccarat 5', gameIcon: '/icons/icon-live_dealers.svg', amount: 12.00, multiplier: 0, result: 12.00 },
  { id: 'bet-15', user: 'Sunny***45', userAccent: '#B264FF', userLevelIcon: '/images/vip/level-icon/v3.webp', game: 'Mines', gameIcon: '/icons/icon-originals.svg', amount: 0.75, multiplier: 18.40, result: 13.80 },
  { id: 'bet-16', user: 'Crown***11', userAccent: '#A8B3FF', userLevelIcon: '/images/vip/level-icon/v9.webp', game: 'Wild West Gold', gameIcon: '/icons/icon-slot.svg', amount: 8.00, multiplier: 0, result: 8.00 },
  { id: 'bet-17', user: 'Spin***29', userAccent: '#FFB45A', userLevelIcon: '/images/vip/level-icon/v2.webp', game: 'Speed Baccarat 3', gameIcon: '/icons/icon-originals.svg', amount: 3.00, multiplier: 2.00, result: 6.00 },
  { id: 'bet-18', user: 'Mint***67', userAccent: '#5BFF77', userLevelIcon: '/images/vip/level-icon/v5.webp', game: 'Dragon Tiger Luck', gameIcon: '/icons/icon-slot.svg', amount: 2.20, multiplier: 0, result: 2.20 },
]
