export interface PromotionHighlight {
  label: string
  text: string
}

export interface PromotionSidebarLink {
  id: string
  label: string
  path: string
  exact?: boolean
}

export interface Promotion {
  id: string
  slug: string
  title: string
  navLabel: string
  detailVariant?: 'text' | 'rules'
  detailImage?: string
  detailImageMobileAspectRatio?: string
  detailImageMobile?: string
  cardTitle: string
  cardSubtitle: string
  cardImage: string
  subtitle: string
  contentTitle: string
  highlightsTitle?: string
  paragraphs: string[]
  highlights: PromotionHighlight[]
  ctaLabel: string
  ctaPath: string
  featured: boolean
  showInSidebar?: boolean
}

export const LIVE_PROMOTION_SLUGS = ['daily-check-in', 'new-player-gift', 'savings-safari', 'treasure-vault', 'fortune-day-by-day', 'bonus-ladder', 'carnival-of-rewards'] as const

function isLivePromotionSlug(slug: string) {
  return (LIVE_PROMOTION_SLUGS as readonly string[]).includes(slug)
}

// 促销详情页统一从这里取内容，页面文件只负责各自独立的路由入口。
const ALL_PROMOTIONS: Promotion[] = [
  {
    id: 'promo-new-player-gift',
    slug: 'new-player-gift',
    title: 'New Player Gift',
    navLabel: 'New Player Gift',
    cardTitle: 'Perfect Start at {{brandName}}!',
    cardSubtitle: 'Pick Your Starter Boost!',
    cardImage: '/images/promos/all_promos/new_player_gift.webp',
    subtitle: 'Three welcome packs 🎁 One lucky first pick. Start brighter with extra value.',
    contentTitle: 'New Player Gift - Choose Your First Big Boost 🚀',
    paragraphs: [
      'Welcome in 🎉 New Player Gift is your first recharge celebration: three shiny starter packs, three different levels of value, and one perfect pick to kick off your {{brandName}} run.',
      'Take a quick look at the GC and free SC inside each pack, choose the boost that feels right, and turn your first top-up into a much stronger start ⚡',
      'This is a choose-one gift, so make the pick that matches your mood. Once you grab one pack, the other two New Player Gift options step aside.',
      'Ready to warm up the lobby? Choose your pack, complete the recharge, and jump in with extra coins, extra confidence, and a little more firepower from the very first spin 🎯',
    ],
    highlights: [
      { label: 'Pick your pack 🎁', text: 'Choose the welcome boost that feels best for your first move.' },
      { label: 'More start power ⚡', text: 'Each pack adds extra GC and free SC value to help your first sessions go further.' },
      { label: 'One lucky choice 🎯', text: 'Claim one New Player Gift pack and make that first pick count.' },
    ],
    ctaLabel: 'BUY NOW',
    ctaPath: '/recharge',
    featured: true,
  },
  {
    id: 'promo-24h-coinback',
    slug: 'coinback-24h',
    title: '24H Coinback',
    navLabel: '24H Coinback',
    detailVariant: 'rules',
    detailImage: '/images/promos/24h_coinback/page_image.webp',
    detailImageMobile: '/images/promos/24h_coinback/page_image_mobile.webp',
    cardTitle: 'Up to $1,000 coinback!',
    cardSubtitle: 'Up to 1000SC Rebate!',
    cardImage: '/images/promos/all_promos/free_redeem.webp',
    subtitle: 'Top up, play within 24 hours, and get a loss rebate on qualifying play.',
    contentTitle: 'Make Any Top-Up To Activate A 24-Hour Loss Rebate',
    highlightsTitle: 'How It Work?',
    paragraphs: [
      'Don\'t Just Play-Get Paid To Play. We\'re Turning Up The Heat And Fueling Your Next Big Win. For A Limited Time, We\'re Backing Your Play With A Massive Coinback Pool. Whether You\'re Hitting The Reels Or Chasing The Jackpot, We\'ve Got Your Back.',
    ],
    highlights: [
      { label: 'EPIC COINBACK REWARDS', text: 'Dominate The Leaderboard And Secure Up To 1,000 SC In Pure Coinback Rewards' },
      { label: 'THE 24-HOUR BLITZ', text: 'Wager On Your Favorite Slots Within 24 Hours Of Your Recharge. Every SC Spent From Your Deposit Contributes To Your Reward (Excludes Bonus SC, Unspent Balance, Or Redeemed Funds)' },
      { label: '72-HOUR CLAIM WINDOW', text: 'Your Coinback Will Be Ready Exactly 24 Hours After Your Session. Once It Hits, You Have A 72-Hour Window To Claim It. Don\'t Leave Your Loot On The Table!' },
      { label: 'ONE SHOT ONLY', text: 'This Is A One-Time Exclusive Offer. Make It Count-Once It\'s Gone, It\'s Gone' },
    ],
    ctaLabel: 'KNOW MORE',
    ctaPath: '/recharge',
    featured: true,
  },
  {
    id: 'promo-daily-check-in',
    slug: 'daily-check-in',
    title: 'Daily Check-In',
    navLabel: 'Daily Check-In',
    detailImage: '/images/promos/checkIn/page_image.webp',
    detailImageMobile: '/images/promos/checkIn/page_image_mobile.webp',
    cardTitle: 'Daily Check-In',
    cardSubtitle: 'Daily Surprises, Every Day! 🎁',
    cardImage: '/images/promos/all_promos/check_in.webp',
    subtitle: 'Good fortune arrives right on time every day at {{brandName}}.',
    contentTitle: 'Daily Surprises, Every Day! 🎁',
    paragraphs: [
      'At {{brandName}}, good fortune arrives right on time every day! ✨',
      'Massive coin rewards and exclusive prizes are waiting for you daily, bringing exciting benefits with every visit 🎁',
      'Participate continuously to unlock even greater rewards, grow your wealth, and enjoy even bigger surprises along the way 🚀',
      'If you miss a daily check-in, your progress will gently restart from Day 1, so remember to come back each day to unlock even richer rewards.',
      'Daily exclusive bonuses are available for a limited time, so don’t miss out on the rewards that belong to you. Luck and fortune are waiting at {{brandName}}! 🍀',
    ],
    highlights: [
      { label: 'Reward preview 🎁', text: 'The day’s reward is displayed in the activity popup.' },
      { label: 'GC days ✨', text: 'Most daily rewards bring GC to keep the balance growing.' },
      { label: 'Special SC moments 🔥', text: 'Selected reward days may include SC and extra value.' },
    ],
    ctaLabel: 'CHECK IN',
    ctaPath: '/',
    featured: true,
  },
  {
    id: 'promo-power-up-rewards',
    slug: 'power-up-rewards',
    title: 'Power Up Rewards',
    navLabel: 'Power Up Rewards',
    detailVariant: 'rules',
    detailImage: '/images/promos/power_up_rewwards/page_image.webp',
    detailImageMobileAspectRatio: '350 / 118',
    detailImageMobile: '/images/promos/power_up_rewwards/page_image_mobile.webp',
    cardTitle: 'Power Up Rewards',
    cardSubtitle: 'Take deals to keep unlocking thrills!',
    cardImage: '/images/promos/all_promos/power_up_rewards.webp',
    subtitle: 'Once Activated, All Net Losses Within 24 Hours Will Be Rebated, Up To 1000SC.',
    contentTitle: 'Make Any Top-Up To Activate A 24-Hour Loss Rebate',
    highlightsTitle: 'How It Work?',
    paragraphs: [
      'Don\'t Just Play-Get Paid To Play. We\'re Turning Up The Heat And Fueling Your Next Big Win. For A Limited Time, We\'re Backing Your Play With A Massive Coinback Pool. Whether You\'re Hitting The Reels Or Chasing The Jackpot, We\'ve Got Your Back.',
    ],
    highlights: [
      { label: 'EPIC COINBACK REWARDS', text: 'Dominate The Leaderboard And Secure Up To 1,000 SC In Pure Coinback Rewards' },
      { label: 'THE 24-HOUR BLITZ', text: 'Wager On Your Favorite Slots Within 24 Hours Of Your Recharge. Every SC Spent From Your Deposit Contributes To Your Reward (Excludes Bonus SC, Unspent Balance, Or Redeemed Funds)' },
      { label: '72-HOUR CLAIM WINDOW', text: 'Your Coinback Will Be Ready Exactly 24 Hours After Your Session. Once It Hits, You Have A 72-Hour Window To Claim It. Don\'t Leave Your Loot On The Table!' },
      { label: 'ONE SHOT ONLY', text: 'This Is A One-Time Exclusive Offer. Make It Count-Once It\'s Gone, It\'s Gone' },
    ],
    ctaLabel: 'KNOW MORE',
    ctaPath: '/recharge',
    featured: true,
  },
  {
    id: 'promo-savings-safari',
    slug: 'savings-safari',
    title: 'Savings Safari',
    navLabel: 'Savings Safari',
    detailVariant: 'rules',
    detailImage: '/images/promos/savings_safari/page_image.webp',
    detailImageMobileAspectRatio: '350 / 119',
    detailImageMobile: '/images/promos/savings_safari/page_image_mobile.webp',
    cardTitle: 'Savings Safari',
    cardSubtitle: 'Spend SC. Fill The Bar. Catch The Deal!',
    cardImage: '/images/promos/all_promos/savings_safari.webp',
    subtitle: 'Spend SC, power up the piggy bar, and unlock a better top-up deal.',
    contentTitle: 'Savings Safari - Chase The Piggy Deal 🐷',
    highlightsTitle: 'How It Work?',
    paragraphs: [
      'Savings Safari turns SC play into a little discount hunt 🐷 Spend SC, watch the piggy bar climb, and move closer to a better top-up deal.',
      'When the bar fills up, the safari prize is ready: a special recharge discount that adds extra SC value to the next top-up ✨',
      'The activity popup keeps the path clear with current progress, target reward, and the available offer. When the deal lights up, grab it and keep the safari rolling 🎯',
    ],
    highlights: [
      { label: 'Spend SC 🐷', text: 'Each SC spend helps push the Savings Safari bar forward.' },
      { label: 'Fill the bar 📈', text: 'Watch the piggy meter climb toward the discount prize.' },
      { label: 'Catch the deal 🎯', text: 'A full bar unlocks a special top-up discount.' },
      { label: 'More SC value ✨', text: 'Use the unlocked offer to make the next recharge go further.' },
    ],
    ctaLabel: 'KNOW MORE',
    ctaPath: '/recharge',
    featured: true,
  },
  {
    id: 'promo-treasure-vault',
    slug: 'treasure-vault',
    title: 'SC Treasure Vault',
    navLabel: 'SC Treasure Vault',
    detailVariant: 'rules',
    detailImage: '/images/promos/treasure_vault/page_image.webp',
    detailImageMobileAspectRatio: '350 / 118',
    detailImageMobile: '/images/promos/treasure_vault/page_image_mobile.webp',
    cardTitle: 'SC Treasure Vault',
    cardSubtitle: 'Open. Recharge. Claim SC.',
    cardImage: '/images/promos/all_promos/treasure_vault.webp',
    subtitle: 'Open the vault, unlock the SC pool, and turn future recharges into claimable SC.',
    contentTitle: 'SC Treasure Vault',
    highlightsTitle: 'How It Works',
    paragraphs: [
      'Open the vault, activate it with the activity recharge, and collect SC rebates from eligible future recharges.',
    ],
    highlights: [
      { label: 'Open and activate', text: 'Open the vault, then complete the activity recharge.' },
      { label: 'Claim rebate SC', text: 'Collect the SC generated by eligible recharges.' },
    ],
    ctaLabel: 'OPEN VAULT',
    ctaPath: '/recharge',
    featured: true,
  },
  {
    id: 'promo-fortune-day-by-day',
    slug: 'fortune-day-by-day',
    title: 'Fortune Day By Day',
    navLabel: 'Fortune Day By Day',
    detailVariant: 'rules',
    detailImage: '/images/promos/fortune_day_by_day/page_image.webp',
    detailImageMobileAspectRatio: '350 / 118',
    detailImageMobile: '/images/promos/fortune_day_by_day/page_image_mobile.webp',
    cardTitle: 'Fortune Day By Day',
    cardSubtitle: 'Log In Daily. Unlock More.',
    cardImage: '/images/promos/all_promos/fortune_day_by_day.webp',
    subtitle: 'Log in every day, collect free rewards, and unlock Premium or Deluxe tracks for richer daily value.',
    contentTitle: 'Fortune Day By Day - A 20-Day Reward Event',
    highlightsTitle: 'How It Works',
    paragraphs: [
      'Fortune Day By Day is a 20-day event featuring 15 days of rewards across Free, Premium, and Deluxe tracks.',
      'Log in each day to unlock that day\'s reward. The Free track is available to every eligible player, while Premium and Deluxe rewards can be unlocked with activity top-ups.',
      'Claim your available rewards anytime during the event. When the 20-day event ends, it will close automatically and any remaining rewards you are eligible to receive from unlocked tracks will be credited to your account.',
    ],
    highlights: [
      { label: 'Log in daily', text: 'Each daily login unlocks that day\'s available rewards.' },
      { label: 'Three reward tracks', text: 'Collect Free rewards, or unlock Premium and Deluxe for more value.' },
      { label: 'Automatic closeout', text: 'After 20 days, the event ends and any remaining eligible rewards from unlocked tracks are automatically credited to your account.' },
    ],
    ctaLabel: 'OPEN',
    ctaPath: '/recharge',
    featured: true,
  },
  {
    id: 'promo-bonus-ladder',
    slug: 'bonus-ladder',
    title: 'Bonus Ladder',
    navLabel: 'Bonus Ladder',
    detailVariant: 'rules',
    detailImage: '/images/promos/bouns_ladder/page_image.webp',
    detailImageMobileAspectRatio: '350 / 118',
    detailImageMobile: '/images/promos/bouns_ladder/page_image_mobile.webp',
    cardTitle: 'Bonus Ladder',
    cardSubtitle: 'Claim each stage. Unlock the next.',
    cardImage: '/images/promos/all_promos/bonus_ladder.webp',
    subtitle: 'Move through a limited-time reward path with free claims and exclusive activity offers.',
    contentTitle: 'Bonus Ladder - Claim Your Way to the Top',
    highlightsTitle: 'How It Works',
    paragraphs: [
      'Start with the first available stage, claim its rewards, and unlock the next step on the ladder.',
      'Some stages are free, while paid stages require an activity purchase before their rewards can be claimed. Completing a purchase marks that stage as paid; return to the ladder and claim it to continue.',
      'Follow the path in order before the event timer expires. Each completed stage brings you closer to the final bonus.',
    ],
    highlights: [
      { label: 'Follow the path', text: 'Claim each available stage to unlock the next one.' },
      { label: 'Free and paid stages', text: 'Free stages can be claimed immediately; paid stages unlock after the activity purchase is complete.' },
      { label: 'Claim after purchase', text: 'A successful purchase unlocks the stage, but you still need to tap Claim to receive its rewards.' },
    ],
    ctaLabel: 'OPEN LADDER',
    ctaPath: '/',
    featured: true,
  },
  {
    id: 'promo-carnival-of-rewards',
    slug: 'carnival-of-rewards',
    title: 'Carnival of Rewards',
    navLabel: 'Carnival of Rewards',
    detailVariant: 'rules',
    detailImage: '/images/promos/carnival_of_rewards/page_image.webp',
    detailImageMobileAspectRatio: '350 / 118',
    detailImageMobile: '/images/promos/carnival_of_rewards/page_image_mobile.webp',
    cardTitle: 'Carnival of Rewards',
    cardSubtitle: 'Play, progress, and spin for more.',
    cardImage: '/images/promos/all_promos/carnival_of_rewards.webp',
    subtitle: 'Build progress with qualifying SC wins, unlock spins, and collect rewards throughout the seven-day event.',
    contentTitle: 'Carnival of Rewards - Progress, Spin, Win',
    highlightsTitle: 'How It Works',
    paragraphs: [
      'Only winnings from SC bets count. Each completed progress milestone grants one standard spin, with up to seven standard spins available during the event.',
      'Paid prize tiers unlock at the required milestones and include higher-value fixed rewards plus one VIP spin. After payment, return to claim the fixed reward and use the VIP spin.',
      'Use earned spins before the timer ends. When the event closes, any earned but unused spins and paid rewards that remain unclaimed are settled automatically.',
    ],
    highlights: [
      { label: 'Build progress', text: 'Positive SC game wins advance the meter and unlock normal spins.' },
      { label: 'Spin for rewards', text: 'Each normal or premium spin awards SC, GC, or a mystery result.' },
      { label: 'Unlock premium stages', text: 'Reach a paid milestone before purchasing its fixed reward and premium spin.' },
      { label: 'Automatic settlement', text: 'Unused earned spins and eligible paid rewards are credited after the event ends.' },
    ],
    ctaLabel: 'OPEN CARNIVAL',
    ctaPath: '/',
    featured: true,
  },
]

export const MOCK_PROMOTIONS: Promotion[] = ALL_PROMOTIONS.filter(promotion => isLivePromotionSlug(promotion.slug))

export const PROMOTION_SIDEBAR_LINKS: PromotionSidebarLink[] = [
  ...MOCK_PROMOTIONS.filter(promotion => promotion.showInSidebar !== false).map(promotion => ({
    id: promotion.slug,
    label: promotion.navLabel,
    path: `/promotions/${promotion.slug}`,
  })),
  {
    id: 'all-promos',
    label: 'All Promos',
    path: '/promotions',
    exact: true,
  },
]

export function getPromotionBySlug(slug: string) {
  return MOCK_PROMOTIONS.find(promotion => promotion.slug === slug)
}
