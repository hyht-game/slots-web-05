export interface Game {
  accentColor: string
  banner?: string
  category: GameCategory
  description?: string
  id: string
  launchUrl?: string
  name: string
  provider: string
  providerId?: string
  providerName?: string
  rank?: number
  remoteColor?: string
  remoteIcon?: string
  slug: string
  sortEntries?: Array<{
    order: number
    tag: string
  }>
  sortOrderMap?: Record<string, number>
  sortTags?: string[]
  thumbnail: string
  rtp: number
  volatility: 'low' | 'medium' | 'high'
  minBet: string
  maxBet: string
  isHot?: boolean
  isNew?: boolean
  isFavorited?: boolean
  tags: string[]
}

export type GameCategory =
  | 'slots'
  | 'live'
  | 'table'
  | 'jackpot'
  | 'arcade'
  | 'puzzle'
  | 'card'
  | 'roulette'
  | 'blackjack'
  | 'poker'
  | 'baccarat'
  | 'originals'
  | 'game_show'

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  slots: 'Slots',
  table: 'Table Games',
  live: 'Live Dealers',
  jackpot: 'Jackpot',
  arcade: 'Arcade',
  puzzle: 'Puzzle',
  card: 'Card Games',
  roulette: 'Roulette',
  blackjack: 'Blackjack',
  poker: 'Poker',
  baccarat: 'Baccarat',
  originals: 'Originals',
  game_show: 'Game Shows',
}
